// Sign-up accepts only addresses that can really receive mail: no throwaway services, and the domain must have a mail server (MX).
// Runs in production only (Render and Docker set NODE_ENV=production), so tests and local work can use made-up addresses.
const dns = require('node:dns').promises;
const DISPOSABLE = new Set([
  '10minutemail.com', 'dispostable.com', 'emailondeck.com', 'fakeinbox.com', 'getnada.com', 'guerrillamail.com',
  'guerrillamail.net', 'mailinator.com', 'maildrop.cc', 'mailnesia.com', 'mohmal.com', 'sharklasers.com', 'tempail.com',
  'temp-mail.org', 'tempmail.com', 'tempmail.net', 'throwawaymail.com', 'trashmail.com', 'yopmail.com', 'mintemail.com',
  'example.com', 'example.org', 'example.net', 'test.com',
]);
const NO_DOMAIN = new Set(['ENOTFOUND', 'ENODATA', 'ENONAME', 'NXDOMAIN']);
/** Resolves to an error message, or null when the address is fine. */
async function emailProblem(email, env = process.env) {
  if (env.NODE_ENV !== 'production' || env.EMAIL_DOMAIN_CHECK === 'false') return null;
  const domain = email.split('@').pop().toLowerCase();
  if (DISPOSABLE.has(domain)) return 'Please use your real email, not a throwaway address.';
  try {
    const mx = await Promise.race([dns.resolveMx(domain), new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('slow'), { code: 'ETIMEOUT' })), 4000))]);
    // A "null MX" (one record with an empty exchange) means the domain refuses all mail.
    if (!mx.length || mx.every((record) => !record.exchange || record.exchange === '.')) return 'This email domain cannot receive mail. Please check the address.';
    return null;
  } catch (err) {
    if (NO_DOMAIN.has(err.code)) return 'This email domain does not exist. Please check the address.';
    return null; // DNS was slow or failed: let the person in rather than block a real address
  }
}
module.exports = { emailProblem, DISPOSABLE };
