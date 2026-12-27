/** Simulated vulnerable web app (training.local) shared by the request workbench and the terminal's curl. */
export interface SimResponse { status: number; statusText: string; headers: string; body: string; events: string[] }

export const IN_SCOPE_HOSTS = ['training.local', '10.10.24.18']

const users: Record<string, { name: string; email: string; role: string }> = {
  '1': { name: 'Ayesha Admin', email: 'admin@training.local', role: 'admin' },
  '2': { name: 'Bilal Support', email: 'support@training.local', role: 'support' },
  '7': { name: 'Student', email: 'student@training.local', role: 'user' },
}

export function parseCookies(headers: string) {
  const line = headers.split('\n').find(row => row.toLowerCase().startsWith('cookie:'))
  const cookies: Record<string, string> = {}
  line?.slice(7).split(';').forEach(pair => {
    const [key, ...value] = pair.trim().split('=')
    if (key) cookies[key.trim().toLowerCase()] = value.join('=').trim()
  })
  return cookies
}

export function hostOf(headers: string) {
  return headers.split('\n').find(row => row.toLowerCase().startsWith('host:'))?.slice(5).trim().toLowerCase() ?? ''
}

const json = (value: unknown) => JSON.stringify(value, null, 2)
const reply = (status: number, statusText: string, body: string, events: string[] = [], type = 'application/json'): SimResponse => ({ status, statusText, headers: `Content-Type: ${type}\nServer: nginx\nX-Lab: isolated`, body, events })

export function route(method: string, rawPath: string, headers: string): SimResponse {
  const cookies = parseCookies(headers)
  const mark = rawPath.indexOf('?')
  const path = mark < 0 ? rawPath : rawPath.slice(0, mark)
  const query = new URLSearchParams(mark < 0 ? '' : rawPath.slice(mark + 1)).get('q') ?? ''
  const loggedIn = cookies.session === 'student-7'

  if (path === '/robots.txt') return reply(200, 'OK', 'User-agent: *\nDisallow: /admin\nDisallow: /backup/', ['path:/robots.txt'], 'text/plain')
  if (path === '/' || path === '/index.html') return reply(200, 'OK', '<h1>Training Bank</h1>\n<a href="/account/profile">My profile</a>\n<form action="/search"><input name="q"></form>', [], 'text/html')
  if (path === '/login' && method === 'POST') return reply(401, 'Unauthorized', json({ error: 'invalid credentials' }))
  if (!loggedIn && (path.startsWith('/account') || path.startsWith('/api'))) return reply(401, 'Unauthorized', json({ error: 'missing or invalid session cookie' }))
  if (path === '/account/profile') return reply(200, 'OK', json({ id: 7, ...users['7'], api: '/api/users/7' }))
  const userMatch = path.match(/^\/api\/users\/(\d+)$/)
  if (userMatch) {
    const record = users[userMatch[1]]
    if (!record) return reply(404, 'Not Found', json({ error: 'user not found' }))
    return reply(200, 'OK', json({ id: Number(userMatch[1]), ...record, resetToken: userMatch[1] === '7' ? undefined : 'rt_9f2c…' }), userMatch[1] === '7' ? [] : ['vuln:idor'])
  }
  if (path === '/admin') {
    if (cookies.role === 'admin') return reply(200, 'OK', '<h1>Admin console</h1>\n<ul><li>Users (3)</li><li>Export database</li><li>Reset any password</li></ul>\n<!-- authorization decided by client cookie "role" -->', ['vuln:access'], 'text/html')
    return reply(403, 'Forbidden', '<h1>403 Forbidden</h1>\n<p>Admins only. Your role: ' + (cookies.role ?? 'none') + '</p>', [], 'text/html')
  }
  if (path === '/backup/') return reply(403, 'Forbidden', 'Directory listing denied', [], 'text/plain')
  if (path === '/search') {
    // Checked before the quote test: XSS payloads such as alert('x') contain quotes too.
    if (/<\s*script|onerror=|<img/i.test(query)) return reply(200, 'OK', `<p>Results for ${query}</p>\n<!-- input reflected without encoding -->`, ['vuln:xss'], 'text/html')
    if (query.includes("'")) return reply(500, 'Internal Server Error', `SQLSTATE[42000]: Syntax error near '${query}'\nQuery: SELECT * FROM products WHERE name LIKE '%${query}%'`, ['vuln:sqli'], 'text/plain')
    return reply(200, 'OK', json({ query, results: query ? [`${query} savings account`] : [] }))
  }
  return reply(404, 'Not Found', json({ error: `no route for ${method} ${path}` }))
}

/** Paths a directory brute-forcer would find. */
export const discoverablePaths = [
  { path: '/admin', status: 403 },
  { path: '/api/users/7', status: 401 },
  { path: '/account/profile', status: 401 },
  { path: '/backup/', status: 403 },
  { path: '/robots.txt', status: 200 },
  { path: '/search', status: 200 },
]

export const findingClasses = [
  { id: 'access', label: 'Broken access control', fix: 'authz' },
  { id: 'idor', label: 'Insecure direct object reference', fix: 'ownership' },
  { id: 'sqli', label: 'SQL injection', fix: 'params' },
  { id: 'xss', label: 'Reflected XSS', fix: 'encode' },
]

export const fixes = [
  { id: 'hide', label: 'Hide the link in the UI' },
  { id: 'authz', label: 'Enforce authorization on the server; never trust a client role cookie' },
  { id: 'ownership', label: 'Check object ownership server-side on every request' },
  { id: 'params', label: 'Use parameterized queries (prepared statements)' },
  { id: 'encode', label: 'Context-aware output encoding plus a Content Security Policy' },
  { id: 'waf', label: 'Only add a WAF rule for the payload' },
]
