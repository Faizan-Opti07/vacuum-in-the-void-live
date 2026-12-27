/** Phishing analysis. The company, sender and domains are invented and use reserved names. */
export const mail = {
  from: 'NovaTech IT Support <it-support@novatech.example>',
  to: 'sara@novatech.example',
  subject: 'Action needed: your mailbox closes today',
  body: ['Dear user,', 'We found a problem with your mailbox. To keep your emails, confirm your password within 2 hours. After that, all messages will be deleted.'],
  linkText: 'https://mail.novatech.example/keep-my-mailbox',
  linkTarget: 'https://mail.novatech.example.account-check.example/login?u=sara',
  sign: 'NovaTech IT Support Team',
  attachment: 'Mailbox_Policy.pdf.html',
}

export const headers = [
  { id: 'date', name: 'Date', value: 'Tue, 01 Dec 2026 08:11:32 +0000', bad: false, why: 'A normal date during working hours.' },
  { id: 'from', name: 'From', value: 'NovaTech IT Support <it-support@novatech.example>', bad: false, why: 'This is only what the sender typed. It proves nothing by itself, so look for a header that contradicts it.' },
  { id: 'return', name: 'Return-Path', value: '<bounce-7718@bulk.account-check.example>', bad: true, why: 'Replies and errors go to a different domain than the one in From.' },
  { id: 'spf', name: 'Received-SPF', value: 'fail (198.51.100.41 is not allowed to send for novatech.example)', bad: true, why: 'NovaTech publishes a list of its mail servers, and this address is not on it.' },
  { id: 'dmarc', name: 'Authentication-Results', value: 'dkim=none; dmarc=fail (p=none)', bad: true, why: 'No valid signature, and DMARC failed. The policy p=none is why the mail was still delivered.' },
  { id: 'mime', name: 'MIME-Version', value: '1.0', bad: false, why: 'Every email has this line.' },
]

export const domainChoices = [
  { id: 'mail', text: 'mail.novatech.example', right: false, why: 'That part is only a subdomain the attacker chose. Read the name from right to left.' },
  { id: 'novatech', text: 'novatech.example', right: false, why: 'It appears in the name, but it is not at the end. Anyone can put it in front of their own domain.' },
  { id: 'check', text: 'account-check.example', right: true, why: 'Correct. The owner is whoever registered the last two parts, just before the first slash.' },
]

export const responses = [
  { id: 'report', text: 'Report it to the security team', right: true },
  { id: 'reply', text: 'Reply and ask if it is real', right: false, why: 'The reply goes to the attacker and confirms that the mailbox is active.' },
  { id: 'block', text: 'Block the domain and remove the mail from every mailbox', right: true },
  { id: 'open', text: 'Open the link to see what happens', right: false, why: 'Never on your own computer. Analysts use an isolated machine.' },
  { id: 'reset', text: 'Reset the password of anyone who typed it in', right: true },
  { id: 'blame', text: 'Send everyone the name of the person who clicked', right: false, why: 'People who are shamed stop reporting. Thank them for telling you quickly.' },
]
