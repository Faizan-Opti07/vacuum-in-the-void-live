// Which helper servers a call may use. The secrets stay here: a browser only gets a login that ends after a few hours.
//   STUN_URLS                                       lets two networks find a direct way to each other
//   TURN_URLS + TURN_SECRET                         your own relay, such as coturn with use-auth-secret
//   CLOUDFLARE_TURN_KEY_ID + CLOUDFLARE_TURN_TOKEN  the relay of Cloudflare
// With a relay, both people see only the address of the relay and not each other's.
const { createHmac } = require('node:crypto');

const SECONDS = 4 * 60 * 60; // as long as a room can be open
const list = (value) => (value || '').split(',').map((item) => item.trim()).filter(Boolean);
// Without any STUN server a browser only knows its own local address, so calls work only inside one Wi-Fi.
// These free public servers are used when STUN_URLS is not set. STUN_URLS=none turns them off.
const PUBLIC_STUN = 'stun:stun.l.google.com:19302,stun:stun.cloudflare.com:3478';

async function iceServers(userId, env = process.env, now = Date.now()) {
  const servers = [];
  let relay = false;
  const stun = env.STUN_URLS === 'none' ? [] : list(env.STUN_URLS ?? PUBLIC_STUN);
  if (stun.length) servers.push({ urls: stun });
  if (list(env.TURN_URLS).length && env.TURN_SECRET) {
    const username = `${Math.floor(now / 1000) + SECONDS}:${userId}`;
    servers.push({ urls: list(env.TURN_URLS), username, credential: createHmac('sha1', env.TURN_SECRET).update(username).digest('base64') });
    relay = true;
  } else if (env.CLOUDFLARE_TURN_KEY_ID && env.CLOUDFLARE_TURN_TOKEN) {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.CLOUDFLARE_TURN_KEY_ID)}/credentials/generate-ice-servers`, {
      method: 'POST', signal: AbortSignal.timeout(5000),
      headers: { Authorization: `Bearer ${env.CLOUDFLARE_TURN_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: SECONDS }),
    });
    if (!res.ok) throw new Error(`Cloudflare TURN answered ${res.status}`);
    const answer = await res.json();
    // Browsers block port 53 and would wait for it
    servers.push(...[answer.iceServers].flat().map((item) => ({ ...item, urls: [item.urls].flat().filter((url) => !/:53(\?|$)/.test(url)) })));
    relay = true;
  }
  return { iceServers: servers, relayOnly: relay && env.CALL_HIDE_ADDRESS !== 'false' };
}

module.exports = { iceServers };
