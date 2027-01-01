'use strict';
// Team logins. The master admin signs in with the portal password; everyone else gets
// a user ID and a password made here, and can do only what their role lists below.
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);
const ROLES = { editor: 'Question team', teacher: 'Teacher' };
const DAYS = 14;

const CAN = {
  editor: new Set(['getSet', 'saveSet', 'copySet', 'deleteSet', 'dailySave', 'dailyDelete', 'paperSave', 'papersSave', 'bankFind', 'bankTag', 'bankDrop', 'bankMake', 'setUses']),
  teacher: new Set(['watch', 'launch', 'addTime', 'pause', 'resume', 'close', 'key', 'reveal', 'solution', 'board', 'nextTime', 'advance', 'end', 'reopen', 'doubtDone', 'doubtShow', 'kick', 'unkick', 'updateSession']),
};

module.exports = function (C) {
  const { db, uid, str, fail } = C;
  db.staff = Array.isArray(db.staff) ? db.staff : [];
  const KEY = crypto.createHash('sha256').update(db.secret + '|staff').digest();
  const mac = (b) => crypto.createHmac('sha256', KEY).update(b).digest('base64url');
  const hash = async (pw, salt) => (await scrypt(pw.normalize('NFKC'), salt, 32)).toString('base64url');
  const newPass = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', p = Array.from({ length: 12 }, () => A[crypto.randomInt(A.length)]).join(''); return p.slice(0, 4) + '-' + p.slice(4, 8) + '-' + p.slice(8); };
  const S = (id) => db.staff.find((x) => x.id === id) || fail('That person was not found.');
  const face = ({ salt, hash: _, ver, ...x }) => x;
  async function setPass(p) { const pw = newPass(), salt = uid(16); const hs = await hash(pw, salt); p.salt = salt; p.hash = hs; p.ver = (p.ver || 0) + 1; return pw; }

  return {
    ROLES, DAYS, list: () => db.staff.map(face), get: (id) => db.staff.find((x) => x.id === id) || null,
    may: (who, op) => who.role === 'admin' || (!!CAN[who.role] && CAN[who.role].has(op)),
    async check(login, pw) {
      const p = db.staff.find((x) => x.login === login.trim().toLowerCase()), h = await hash(pw, p ? p.salt : 'nobody');
      return p && !p.off && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(p.hash)) ? p : null;
    },
    cookie: (p, exp) => { const b = 's' + p.id + '.' + p.ver + '.' + exp; return b + '.' + mac(b); },
    fromCookie(v) {
      const a = v.split('.'); if (a.length !== 4 || a[0][0] !== 's' || !(Number(a[2]) > Date.now())) return null;
      const m = mac(a.slice(0, 3).join('.')); if (m.length !== a[3].length || !crypto.timingSafeEqual(Buffer.from(m), Buffer.from(a[3]))) return null;
      const p = db.staff.find((x) => x.id === a[0].slice(1)); return p && !p.off && String(p.ver) === a[1] ? p : null;
    },
    ops: {
      async staffAdd(m) {
        const name = str(m.name, 60).replace(/\s+/g, ' ').trim(), login = str(m.login, 30).trim().toLowerCase();
        if (!name) fail('Enter a name.');
        if (!Object.hasOwn(ROLES, m.role)) fail('Choose a role.');
        if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(login)) fail('The user ID needs 3 to 30 letters or numbers, with no spaces.');
        const free = () => { if (db.staff.some((x) => x.login === login)) fail('That user ID is already taken. Choose another.'); if (db.staff.length >= 200) fail('You can have up to 200 team members.'); };
        free(); const p = { id: uid(), login, name, role: m.role, off: false, createdAt: Date.now(), lastSeen: null }, password = await setPass(p);
        free(); db.staff.push(p); C.saveMain(); return { id: p.id, password };
      },
      async staffReset(m) { const p = S(m.staff), password = await setPass(p); C.saveMain(); C.drop(p.id); return { id: p.id, password }; },
      staffOff(m) { const p = S(m.staff); p.off = !!m.on; C.saveMain(); if (p.off) C.drop(p.id); },
      staffDelete(m) { const p = S(m.staff); db.staff = db.staff.filter((x) => x !== p); C.saveMain(); C.drop(p.id); C.orphan(p.id); },
    },
    restore(l) { for (const p of Array.isArray(l) ? l : []) if (p && /^[\w-]{4,40}$/.test(p.id) && Object.hasOwn(ROLES, p.role) && /^[a-z0-9][a-z0-9._-]{2,29}$/.test(p.login) && typeof p.salt === 'string' && /^[\w-]{43}$/.test(p.hash) && !db.staff.some((x) => x.id === p.id || x.login === p.login)) db.staff.push({ id: p.id, login: p.login, name: str(p.name, 60), role: p.role, off: !!p.off, salt: p.salt, hash: p.hash, ver: Number(p.ver) || 1, createdAt: Number(p.createdAt) || Date.now(), lastSeen: null }); },
  };
};
