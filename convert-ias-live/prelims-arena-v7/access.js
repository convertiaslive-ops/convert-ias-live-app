'use strict';
// Who may open the paid sections. The master admin lists the email addresses; a test or class marked free is open to all.
const SECS = ['series', 'live', 'mock'];
module.exports = function (C) {
  const { db, str, fail } = C;
  db.access = db.access && typeof db.access === 'object' && !Array.isArray(db.access) ? db.access : {};
  const day = () => new Date(Date.now() + 198e5).toISOString().slice(0, 10); // Indian date
  const okDay = (v) => typeof v === 'string' && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
  function key(email) { // Gmail ignores dots and anything after a plus sign, so the same inbox always matches
    const e = str(email, 200).trim().toLowerCase(), i = e.lastIndexOf('@'); if (i < 1) return '';
    let a = e.slice(0, i), d = e.slice(i + 1); if (d === 'googlemail.com') d = 'gmail.com';
    if (d === 'gmail.com') a = a.split('+')[0].replace(/\./g, '');
    return a + '@' + d;
  }
  const find = (v) => [...new Set((str(v, 400000).match(/[^\s,;<>()"']+@[^\s,;<>()"']+\.[^\s,;<>()"']+/g) || []).map((x) => x.replace(/[.]+$/, '').toLowerCase()))];
  const rowOf = (u) => { const k = u && key(u.email); return k && Object.hasOwn(db.access, k) ? db.access[k] : null; };
  const may = (u, sec) => { if (sec === 'daily') return true; const r = rowOf(u); return !!(r && r[sec] && (!r.until || r.until >= day())); };
  return {
    SECS, may, mine: (u) => Object.fromEntries(SECS.map((s) => [s, may(u, s)])),
    list() { const who = new Map(Object.values(db.users).map((u) => [key(u.email), u])); return Object.entries(db.access).map(([k, r]) => ({ key: k, ...r, over: !!r.until && r.until < day(), name: who.has(k) ? who.get(k).name : '' })).sort((a, b) => b.at - a.at || a.email.localeCompare(b.email)); },
    ops: {
      accessAdd(m) {
        const l = find(m.emails), secs = SECS.filter((s) => (m.secs || []).includes(s));
        if (!l.length) fail('No email address was found. Paste one or more, like asha@gmail.com');
        if (!secs.length) fail('Choose at least one section to open.');
        if (m.until && !okDay(m.until)) fail('Choose a valid last date.');
        if (l.length + Object.keys(db.access).length > 20000) fail('That is more addresses than this list can hold.');
        let fresh = 0;
        for (const e of l) { const k = key(e); if (!k || k === '__proto__@') continue; const had = Object.hasOwn(db.access, k); if (!had) fresh++; const r = had ? db.access[k] : { email: e }; for (const s of SECS) r[s] = secs.includes(s) || (had && !!r[s]); r.until = m.until || ''; r.at = Date.now(); db.access[k] = r; }
        C.saveMain(); return { n: l.length, fresh };
      },
      accessSet(m) { const r = Object.hasOwn(db.access, m.key) ? db.access[m.key] : fail('That address is not on the list.'); for (const s of SECS) if (typeof m[s] === 'boolean') r[s] = m[s]; if ('until' in m) { if (m.until && !okDay(m.until)) fail('Choose a valid last date.'); r.until = m.until || ''; } C.saveMain(); },
      accessDrop(m) { for (const k of (Array.isArray(m.keys) ? m.keys : []).slice(0, 20000)) if (Object.hasOwn(db.access, k)) delete db.access[k]; C.saveMain(); },
    },
    restore(o) { for (const r of Object.values(o && typeof o === 'object' ? o : {})) if (r && key(r.email) && !Object.hasOwn(db.access, key(r.email))) db.access[key(r.email)] = { email: str(r.email, 200), series: !!r.series, live: !!r.live, mock: !!r.mock, until: okDay(r.until) ? r.until : '', at: Number(r.at) || Date.now() }; },
  };
};
