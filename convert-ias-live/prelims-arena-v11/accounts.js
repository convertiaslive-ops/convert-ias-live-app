'use strict';
// Checks a "Sign in with Google" token against Google's published keys.
const crypto = require('crypto');
const CERTS = process.env.GOOGLE_CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs';
let keys = new Map(), until = 0, last = 0;
async function key(kid) {
  if ((!keys.has(kid) || Date.now() > until) && Date.now() - last > 10000) {
    const r = await fetch(CERTS, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('Google keys: HTTP ' + r.status);
    last = Date.now();
    const age = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
    until = Date.now() + (age ? Number(age[1]) : 3600) * 1000;
    keys = new Map((await r.json()).keys.map((k) => [k.kid, crypto.createPublicKey({ key: k, format: 'jwk' })]));
  }
  return keys.get(kid);
}
async function verifyGoogle(token, clientId) {
  const p = String(token || '').split('.');
  if (p.length !== 3) return null;
  let head, c;
  try { head = JSON.parse(Buffer.from(p[0], 'base64url')); c = JSON.parse(Buffer.from(p[1], 'base64url')); } catch { return null; }
  if (head.alg !== 'RS256') return null;
  const k = await key(head.kid);
  if (!k || !crypto.verify('RSA-SHA256', Buffer.from(p[0] + '.' + p[1]), k, Buffer.from(p[2], 'base64url'))) return null;
  const t = Date.now() / 1000;
  if (c.aud !== clientId || !['accounts.google.com', 'https://accounts.google.com'].includes(c.iss) || !(c.exp > t - 60) || !c.sub || !c.email || c.email_verified === false) return null;
  return { sub: String(c.sub), email: String(c.email).toLowerCase(), name: String(c.name || c.email.split('@')[0]), photo: /^https:\/\/lh\d\.googleusercontent\.com\//.test(c.picture) ? c.picture : '' };
}
module.exports = { verifyGoogle };
