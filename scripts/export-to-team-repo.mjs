/*
 * Copies the website and the backend into a clone of the team's GitHub repository:
 *
 *   node scripts/export-to-team-repo.mjs <folder of the clone>
 *
 * apps/web -> frontend/   packages/shared -> frontend/shared/   backend/ -> README.md and server/
 * It only changes files. Look at them with "git status", then commit and push them yourself.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const target = process.argv[2] && resolve(process.argv[2])
const stop = message => { console.error(message); process.exit(1) }
const git = (folder, ...args) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8' })

if (!target) stop('Give the folder of the clone: node scripts/export-to-team-repo.mjs ../vacuum-in-the-void')
if (!existsSync(join(target, '.git')) || !existsSync(join(target, 'server/app.js'))) stop(`${target} is not a clone of the team repository.`)
if (git(target, 'status', '--porcelain').trim()) stop('The clone has changes that are not committed. Commit or undo them first.')

/** Files git knows or would add, so node_modules, .env and build files never come along. */
const filesIn = folder => git(root, 'ls-files', '-co', '--exclude-standard', '--', folder).split('\n').filter(file => file && existsSync(join(root, file)))
function copy(from, to) {
  for (const file of filesIn(from)) {
    const destination = join(target, to, file.slice(from.length + 1))
    mkdirSync(dirname(destination), { recursive: true })
    copyFileSync(join(root, file), destination)
  }
}

// Only files that git tracks are removed, so an installed node_modules stays.
for (const file of git(target, 'ls-files', '--', 'frontend').split('\n').filter(Boolean)) if (file !== 'frontend/package-lock.json') rmSync(join(target, file), { force: true })
copy('apps/web', 'frontend')
copy('packages/shared', 'frontend/shared')
copy('backend', '.')

const file = join(target, 'frontend/package.json')
const settings = JSON.parse(readFileSync(file, 'utf8'))
settings.dependencies['@vacuum/shared'] = 'file:./shared'
writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`)

// The backend stands next to the website there, so the rules of Red vs Blue go to another folder.
const rules = join(target, 'frontend/scripts/battle-rules.json')
writeFileSync(rules, readFileSync(rules, 'utf8').replace('../../../backend/server/', '../../server/'))

for (const [own, copied] of [['xp.json', 'labXp.json'], ['regions.json', 'regions.json']]) {
  if (readFileSync(join(root, 'packages/shared', own), 'utf8') !== readFileSync(join(target, 'server/services', copied), 'utf8')) stop(`backend/server/services/${copied} is older than packages/shared/${own}. Copy it over first.`)
}
console.log('Done. Next, in the clone: cd frontend && npm install && npm run build')
