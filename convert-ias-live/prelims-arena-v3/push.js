'use strict';
// Phone reminders (Web Push). The push itself carries no text: the phone wakes up and asks
// the portal what to show, so nothing personal passes through Google's or Apple's servers.
const crypto = require('crypto');
const HOSTS = /^(?:fcm\.googleapis\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)*push\.services\.mozilla\.com|(?:[\w-]+\.)*notify\.windows\.com)$/;
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function makeKeys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }), j = publicKey.export({ format: 'jwk' });
  return { pub: Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64url'), key: privateKey.export({ format: 'jwk' }) };
}
const goodEndpoint = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname) && String(v).length < 1000; } catch { return false; } };
function headers(endpoint, keys, contact, t = Date.now()) {
  const body = b64({ typ: 'JWT', alg: 'ES256' }) + '.' + b64({ aud: new URL(endpoint).origin, exp: Math.floor(t / 1000) + 12 * 3600, sub: contact });
  const sig = crypto.sign('sha256', Buffer.from(body), { key: crypto.createPrivateKey({ key: keys.key, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return { Authorization: `vapid t=${body}.${sig}, k=${keys.pub}`, TTL: '7200', Urgency: 'normal', 'Content-Length': '0' };
}
async function send(endpoint, keys, contact) { // 'gone' means the phone unsubscribed
  try {
    const r = await fetch(process.env.PUSH_TEST_URL || endpoint, { method: 'POST', headers: headers(endpoint, keys, contact), signal: AbortSignal.timeout(10000) });
    return r.ok ? 'ok' : r.status === 404 || r.status === 410 ? 'gone' : 'fail ' + r.status;
  } catch (e) { return 'fail ' + e.message; }
}
module.exports = { makeKeys, goodEndpoint, headers, send };
