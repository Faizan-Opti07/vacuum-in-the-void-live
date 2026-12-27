/** Three small bugs. `bad` is the index of the vulnerable line. */
export interface CodeChallenge {
  id: 'sqli' | 'xss' | 'idor'
  label: string
  file: string
  attack: string
  lines: string[]
  bad: number
  lineHint: string
  result: { before: string; after: string }
  fixes: Array<{ id: string; code: string; right: boolean; why: string }>
}

export const challenges: CodeChallenge[] = [
  {
    id: 'sqli', label: 'Login', file: 'login.js', attack: "email = ' OR '1'='1",
    lines: ['app.post("/login", async (req, res) => {', '  const { email } = req.body', '  const sql = "SELECT * FROM users WHERE email = \'" + email + "\'"', '  const user = await db.query(sql)', '  res.json(user)', '})'],
    bad: 2, lineHint: 'Where does the visitor’s text become part of a command?',
    result: { before: 'Returned all 3,204 users', after: 'No user found' },
    fixes: [
      { id: 'escape', code: 'email.replace("\'", "")', right: false, why: 'This removes only the first quote, and other tricks still work. Filtering bad characters is a race you lose.' },
      { id: 'params', code: 'const sql = { text: "SELECT * FROM users WHERE email = $1", values: [email] }', right: true, why: 'The database gets the command and the data separately. The input can never become SQL.' },
      { id: 'length', code: 'if (email.length > 50) return', right: false, why: 'The attack is only 11 characters long.' },
    ],
  },
  {
    id: 'xss', label: 'Comments', file: 'comments.js', attack: 'comment = <img src=x onerror=steal()>',
    lines: ['function showComment(comment) {', '  const box = document.createElement("p")', '  box.className = "comment"', '  box.innerHTML = comment.text', '  list.append(box)', '}'],
    bad: 3, lineHint: 'Which line lets the browser treat text as HTML?',
    result: { before: 'Script ran in every visitor’s browser', after: 'Shown as harmless text' },
    fixes: [
      { id: 'script', code: 'comment.text.replace("<script>", "")', right: false, why: 'The attack does not use a script tag at all. An image with onerror is enough.' },
      { id: 'text', code: 'box.textContent = comment.text', right: true, why: 'textContent never creates HTML, so there is nothing to run.' },
      { id: 'hide', code: 'box.style.display = "none"', right: false, why: 'The code still runs when it is hidden, and nobody can read the comment.' },
    ],
  },
  {
    id: 'idor', label: 'Invoices', file: 'invoices.js', attack: 'GET /invoices/1042 (belongs to someone else)',
    lines: ['app.get("/invoices/:id", requireLogin, async (req, res) => {', '  const invoice = await db.invoices.find(req.params.id)', '  if (!invoice) return res.sendStatus(404)', '  res.json(invoice)', '})'],
    bad: 1, lineHint: 'The user is logged in. But is the invoice theirs? Where should that be checked?',
    result: { before: 'Showed another customer’s invoice', after: '404 not found' },
    fixes: [
      { id: 'uuid', code: 'use long random ids instead of 1042', right: false, why: 'Harder to guess, but links get shared and logged. It hides the problem and does not check who is asking.' },
      { id: 'button', code: 'hide the button for other customers', right: false, why: 'The attacker does not use your buttons. They send the request directly.' },
      { id: 'owner', code: 'const invoice = await db.invoices.find({ id: req.params.id, ownerId: req.user.id })', right: true, why: 'The server looks only among this user’s own invoices, every time.' },
    ],
  },
]
