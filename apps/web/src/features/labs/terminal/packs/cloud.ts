import { fail, ok, option, out, table, type CommandPack, type Emit, type ShellLine } from '@/features/labs/terminal/shell'

interface SgRule { port: string; cidr: string; note: string }
const GOOD_RESOURCE = 'arn:aws:s3:::acme-reports/reports/*'

export function createCloudPack(): CommandPack {
  let actions = ['s3:*', 's3:GetObject', 's3:DeleteBucket']
  let resource = '*'
  let blockPublic = false
  let acl = 'public-read'
  let sg: SgRule[] = [
    { port: '443', cidr: '0.0.0.0/0', note: 'public website' },
    { port: '22', cidr: '0.0.0.0/0', note: 'admin SSH' },
    { port: '5432', cidr: '10.0.0.0/16', note: 'app → database' },
  ]

  const iamFixed = () => actions.length === 1 && actions[0] === 's3:GetObject' && resource === GOOD_RESOURCE
  const bucketFixed = () => blockPublic && acl === 'private'
  const sgFixed = () => !sg.some(rule => rule.port === '22' && rule.cidr === '0.0.0.0/0') && sg.some(rule => rule.port === '443' && rule.cidr === '0.0.0.0/0')
  const check = (emit: Emit) => {
    if (iamFixed()) emit('fix:iam')
    if (bucketFixed()) emit('fix:bucket')
    if (sgFixed()) emit('fix:sg')
  }
  const policy = () => JSON.stringify({ Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: actions.length === 1 ? actions[0] : actions, Resource: resource }] }, null, 2)
  const sgTable = () => table([['PROTO', 'PORT', 'SOURCE', 'DESCRIPTION'], ...sg.map(rule => ['tcp', rule.port, rule.cidr, rule.note])])

  function iam(op: string | undefined, argv: string[], emit: Emit): ShellLine[] {
    if (op === 'list-roles') return out(table([['RoleName', 'Arn'], ['reporting-role', 'arn:aws:iam::111122223333:role/reporting-role'], ['app-role', 'arn:aws:iam::111122223333:role/app-role']]))
    const role = option(argv, '--role-name')
    if (op === 'get-role-policy' || op === 'put-role-policy') {
      if (role !== 'reporting-role') return fail('An error occurred (NoSuchEntity): use --role-name reporting-role')
    }
    if (op === 'get-role-policy') return out(`{\n  "RoleName": "reporting-role",\n  "PolicyName": "reports-access",\n  "PolicyDocument": ${policy().replace(/\n/g, '\n  ')}\n}`)
    if (op === 'put-role-policy') {
      const document = option(argv, '--policy-document')
      if (document) {
        try {
          const parsed = JSON.parse(document) as { Statement?: Array<{ Action?: string | string[]; Resource?: string }> }
          const statement = parsed.Statement?.[0]
          if (!statement?.Action || !statement.Resource) return fail('MalformedPolicyDocument: Statement[0] needs Action and Resource')
          actions = Array.isArray(statement.Action) ? statement.Action : [statement.Action]
          resource = statement.Resource
        } catch {
          return fail('MalformedPolicyDocument: the policy is not valid JSON (wrap it in single quotes)')
        }
      } else {
        const actionArg = option(argv, '--action', '--actions')
        const resourceArg = option(argv, '--resource')
        if (!actionArg || !resourceArg) return fail('usage: aws iam put-role-policy --role-name reporting-role --action s3:GetObject --resource "arn:aws:s3:::acme-reports/reports/*"\n   or: --policy-document \'{"Statement":[{"Effect":"Allow","Action":"s3:GetObject","Resource":"…"}]}\'')
        actions = actionArg.split(',').map(item => item.trim()).filter(Boolean)
        resource = resourceArg
      }
      check(emit)
      return iamFixed() ? ok('Policy updated. reporting-role can now only read objects under reports/.') : out(`Policy updated.\n${policy()}\n\n[!] Still broader than needed: ${actions.includes('s3:*') || actions.length > 1 ? 'extra actions' : ''}${resource !== GOOD_RESOURCE ? ' · resource not scoped to reports/*' : ''}`)
    }
    return fail('Supported: aws iam list-roles | get-role-policy | put-role-policy')
  }

  function s3api(op: string | undefined, argv: string[], emit: Emit): ShellLine[] {
    if (option(argv, '--bucket') !== 'acme-reports') return fail('An error occurred (NoSuchBucket): use --bucket acme-reports')
    switch (op) {
      case 'get-public-access-block': return out(`{\n  "BlockPublicAcls": ${blockPublic},\n  "IgnorePublicAcls": ${blockPublic},\n  "BlockPublicPolicy": ${blockPublic},\n  "RestrictPublicBuckets": ${blockPublic}\n}`)
      case 'put-public-access-block': {
        const config = option(argv, '--public-access-block-configuration') ?? 'BlockPublicAcls=true'
        blockPublic = !/=false/i.test(config)
        check(emit)
        return ok(`Public access block ${blockPublic ? 'enabled' : 'disabled'} for acme-reports.`)
      }
      case 'get-bucket-acl': return out(`Owner: acme-admin\nGrants:\n  acme-admin  FULL_CONTROL${acl === 'public-read' ? '\n  AllUsers    READ   <-- anyone on the Internet' : acl === 'authenticated-read' ? '\n  AuthenticatedUsers  READ   <-- any AWS account' : ''}`)
      case 'put-bucket-acl': {
        const value = option(argv, '--acl')
        if (!value || !['private', 'public-read', 'authenticated-read'].includes(value)) return fail('usage: aws s3api put-bucket-acl --bucket acme-reports --acl private')
        acl = value
        check(emit)
        return ok(`ACL for acme-reports set to ${value}.`)
      }
      default: return fail('Supported: get-public-access-block, put-public-access-block, get-bucket-acl, put-bucket-acl')
    }
  }

  function ec2(op: string | undefined, argv: string[], emit: Emit): ShellLine[] {
    const group = option(argv, '--group-id', '--group-ids')
    if (group !== 'sg-web') return fail('An error occurred (InvalidGroup.NotFound): use sg-web')
    if (op === 'describe-security-groups') return out(`sg-web · inbound rules\n${sgTable()}`)
    const port = option(argv, '--port')
    const cidr = option(argv, '--cidr')
    if (!port || !cidr) return fail(`usage: aws ec2 ${op ?? 'revoke-security-group-ingress'} --group-id sg-web --protocol tcp --port 22 --cidr 0.0.0.0/0`)
    if (op === 'revoke-security-group-ingress') {
      const before = sg.length
      sg = sg.filter(rule => !(rule.port === port && rule.cidr === cidr))
      if (sg.length === before) return fail('InvalidPermission.NotFound: no rule matches that port and CIDR.')
      check(emit)
      if (port === '443') return fail(`Rule removed. Warning: the public website is now unreachable.\n${sgTable()}`)
      return ok(`Rule removed.\n${sgTable()}`)
    }
    if (op === 'authorize-security-group-ingress') {
      if (sg.some(rule => rule.port === port && rule.cidr === cidr)) return fail('InvalidPermission.Duplicate: rule already exists.')
      sg = [...sg, { port, cidr, note: port === '22' ? 'admin SSH via VPN' : 'added' }]
      check(emit)
      return ok(`Rule added.\n${sgTable()}`)
    }
    return fail('Supported: describe-security-groups, revoke-security-group-ingress, authorize-security-group-ingress')
  }

  return {
    user: 'student', host: 'cloudshell', cwd: '~',
    banner: 'AWS CloudShell · sandbox account 111122223333 (no real AWS calls). Type "help".',
    help: [
      'Identity',
      '  aws sts get-caller-identity',
      '  aws iam list-roles',
      '  aws iam get-role-policy --role-name reporting-role',
      '  aws iam put-role-policy --role-name reporting-role --action s3:GetObject --resource "arn:aws:s3:::acme-reports/reports/*"',
      'Storage',
      '  aws s3 ls [s3://acme-reports]',
      '  aws s3api get-bucket-acl | get-public-access-block --bucket acme-reports',
      '  aws s3api put-public-access-block --bucket acme-reports',
      '  aws s3api put-bucket-acl --bucket acme-reports --acl private',
      '  curl https://acme-reports.storage.example/q3.pdf      test anonymous access',
      'Network',
      '  aws ec2 describe-security-groups --group-ids sg-web',
      '  aws ec2 revoke-security-group-ingress --group-id sg-web --protocol tcp --port 22 --cidr 0.0.0.0/0',
      '  aws ec2 authorize-security-group-ingress --group-id sg-web --protocol tcp --port 22 --cidr 10.8.0.0/16',
      'Review',
      '  prowler                        run a security audit',
      '',
      'Shell: ls, cat <file>, history, clear',
    ].join('\n'),
    files: { 'findings-from-audit.txt': 'Last quarter\'s audit flagged:\n- reporting-role has wildcard permissions\n- a reports bucket is readable by the public\n- SSH open to the world on the web tier\n\nCompany VPN range: 10.8.0.0/16' },
    commands: ['aws', 'curl', 'prowler'],
    words: ['iam', 's3', 's3api', 'ec2', 'sts', 'get-caller-identity', 'list-roles', 'get-role-policy', 'put-role-policy', '--role-name', 'reporting-role', '--action', '--resource', GOOD_RESOURCE, 'get-bucket-acl', 'put-bucket-acl', 'get-public-access-block', 'put-public-access-block', '--bucket', 'acme-reports', '--acl', 'private', 'describe-security-groups', 'revoke-security-group-ingress', 'authorize-security-group-ingress', '--group-id', '--group-ids', 'sg-web', '--protocol', 'tcp', '--port', '--cidr', '0.0.0.0/0', '10.8.0.0/16'],
    run(argv, _raw, emit) {
      const [cmd, service, op] = argv
      if (cmd === 'curl') {
        const url = argv.slice(1).find(arg => !arg.startsWith('-')) ?? ''
        if (!url.includes('acme-reports')) return fail('This sandbox can only reach https://acme-reports.storage.example/…')
        const open = !blockPublic && acl !== 'private'
        return open ? [{ text: 'HTTP/1.1 200 OK\nContent-Type: application/pdf\n\n%PDF-1.7 … Q3 financial results (CONFIDENTIAL)', tone: 'error' }] : ok('HTTP/1.1 403 Forbidden\n<Error><Code>AccessDenied</Code></Error>')
      }
      if (cmd === 'prowler' || cmd === 'audit') {
        emit('audit:run')
        const rows = [
          [iamFixed() ? 'PASS' : 'FAIL', 'iam', iamFixed() ? 'reporting-role is read-only on reports/*' : 'reporting-role grants wildcard actions or resources'],
          [bucketFixed() ? 'PASS' : 'FAIL', 's3', bucketFixed() ? 'acme-reports is private' : 'acme-reports is publicly readable'],
          [sgFixed() ? 'PASS' : 'FAIL', 'ec2', sgFixed() ? 'SSH restricted, HTTPS public' : sg.some(rule => rule.port === '443') ? 'sg-web allows SSH from 0.0.0.0/0' : 'HTTPS closed: website down'],
        ]
        const clean = rows.every(row => row[0] === 'PASS')
        if (clean) emit('audit:clean')
        return [{ text: `Prowler 4 · account 111122223333\n${table([['STATUS', 'SERVICE', 'CHECK'], ...rows])}`, tone: clean ? 'ok' : undefined }]
      }
      if (cmd !== 'aws') return undefined
      switch (service) {
        case 'sts': return out('{\n  "UserId": "AIDASTUDENT",\n  "Account": "111122223333",\n  "Arn": "arn:aws:iam::111122223333:user/student"\n}')
        case 'iam': return iam(op, argv, emit)
        case 's3': return argv.includes('s3://acme-reports') ? out('2026-10-01 09:12  1204 objects\n  reports/q1.pdf\n  reports/q2.pdf\n  reports/q3.pdf\n  …') : out('2025-03-14 acme-reports\n2025-06-02 acme-app-logs')
        case 's3api': return s3api(op, argv, emit)
        case 'ec2': return ec2(op, argv, emit)
        case undefined: return fail('usage: aws <service> <operation> [options]. Type "help".')
        default: return fail(`aws: ${service} is not available in this sandbox. Try iam, s3, s3api, ec2 or sts.`)
      }
    },
  }
}
