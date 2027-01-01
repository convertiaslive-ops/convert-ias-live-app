'use strict';
// The test series on sale, and who may open each one. The master admin lists email addresses and picks chosen series,
// or all of them, for each. A test or class marked free is open to every student.
const PAPERS = ['gs', 'csat', 'both'];
const OLD = { 'old-series-gs': ['Prelims Test Series', 'gs'], 'old-mock-gs': ['Mock Tests', 'gs'], 'old-series-csat': ['CSAT Test Series', 'csat'], 'old-mock-csat': ['CSAT Mock Tests', 'csat'] }; // for tests published before there were several series
module.exports = function (C) {
  const { db, str, fail, uid } = C;
  db.access = db.access && typeof db.access === 'object' && !Array.isArray(db.access) ? db.access : {};
  db.series = Array.isArray(db.series) ? db.series : []; // in the order students see them
  const day = () => new Date(Date.now() + 198e5).toISOString().slice(0, 10); // Indian date
  const okDay = (v) => typeof v === 'string' && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)), okId = (v) => typeof v === 'string' && /^[\w-]{4,40}$/.test(v) && !['live', 'mock', 'series', 'daily'].includes(v);
  const get = (id) => db.series.find((x) => x.id === id) || null, S = (id) => get(id) || fail('That test series was not found.');
  const https = (v) => { try { const u = new URL(str(v, 500).trim()); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
  function key(email) { // Gmail ignores dots and anything after a plus sign, so the same inbox always matches
    const e = str(email, 200).trim().toLowerCase(), i = e.lastIndexOf('@'); if (i < 1) return '';
    let a = e.slice(0, i), d = e.slice(i + 1); if (d === 'googlemail.com') d = 'gmail.com';
    if (d === 'gmail.com') a = a.split('+')[0].replace(/\./g, '');
    return a + '@' + d;
  }
  const find = (v) => [...new Set((str(v, 400000).match(/[^\s,;<>()"']+@[^\s,;<>()"']+\.[^\s,;<>()"']+/g) || []).map((x) => x.replace(/[.]+$/, '').toLowerCase()))];
  const rowOf = (u) => { const k = u && key(u.email), r = k && Object.hasOwn(db.access, k) ? db.access[k] : null; return r && (!r.until || r.until >= day()) ? r : null; };
  // A series can run in batches. Each batch is a record of its own, tied to the series by `of`, with its own tests and students.
  // Name, paper, link and visibility belong to the series. The newest batch that has started is the one on offer.
  const rootOf = (s) => (s && s.of && get(s.of)) || s, begin = (s) => Number(s.start) || 0, groupOf = (s) => { const r = rootOf(s); return db.series.filter((x) => x === r || x.of === r.id).sort((a, b) => begin(a) - begin(b) || a.at - b.at); };
  const at = (s, t) => { const g = groupOf(s); return g.filter((x) => begin(x) <= t).pop() || g[0]; }, current = (s) => at(s, Date.now()), label = (s) => s.batch || 'Batch 1', multi = (s) => groupOf(s).length > 1;
  // "All test series" means the batch running when access was given, and the first batch of any series launched later.
  const may = (u, sec) => { const r = rowOf(u); if (!r || !sec) return false; if (sec === 'live') return !!r.live; if ((r.ser || []).includes(sec)) return true; const s = r.all && get(sec); return !!s && at(s, r.allAt || r.at || 0) === s; };
  const on = (s) => !!s && rootOf(s).on !== false;
  // A student sees only the batch they are in. Everyone else sees only the newest one.
  const sees = (u, id) => { const s = get(id); return on(s) && (may(u, id) || (current(s) === s && !groupOf(s).some((x) => may(u, x.id)))); };
  const full = (s) => rootOf(s).name + (multi(s) ? ', ' + label(s) : '');
  const known = (l) => [...new Set((Array.isArray(l) ? l : []).filter((x) => get(x)))];
  function old(id) { if (!get(id)) { const at = Object.keys(OLD).indexOf(id), i = db.series.findIndex((x) => Object.keys(OLD).indexOf(x.id) > at), x = { id, name: OLD[id][0], about: '', paper: OLD[id][1], link: '', on: true, at: Date.now() }; if (i < 0) db.series.push(x); else db.series.splice(i, 0, x); } return id; }
  return {
    may, get, series: () => db.series, sees, rootOf, groupOf, current, label, multi, nameOf: (id) => { const s = get(id); return s ? full(s) : 'Test series'; },
    view: () => db.series.map((x) => { const r = rootOf(x); return { ...x, root: r.id, name: r.name, about: r.about, paper: r.paper, link: r.link, on: r.on, label: label(x), multi: multi(x), cur: current(x) === x }; }),
    addBatch(r, batch, start) { const x = { id: 's' + uid(), of: r.id, name: r.name, paper: r.paper, batch, start, at: Date.now() }; db.series.splice(db.series.indexOf(groupOf(r).sort((a, b) => db.series.indexOf(a) - db.series.indexOf(b)).pop()) + 1, 0, x); return x; },
    paperOf: (id) => { const s = rootOf(get(id)); return s && s.paper !== 'both' ? s.paper : ''; }, home: (kind, paper) => old('old-' + (kind === 'mock' ? 'mock' : 'series') + '-' + (paper === 'csat' ? 'csat' : 'gs')),
    any: (u) => db.series.some((s) => on(s) && may(u, s.id)),
    upgrade() { // access given as "Prelims series" and "Mock tests" becomes access to the series those tests are now in, and to nothing more
      for (const r of Object.values(db.access)) if (!Array.isArray(r.ser)) {
        r.ser = []; for (const k of ['series', 'mock']) if (r[k]) { old('old-' + k + '-gs'); r.ser.push(...Object.keys(OLD).filter((id) => id.startsWith('old-' + k) && get(id))); }
        r.all = !!r.all; delete r.series; delete r.mock;
      }
      for (const r of Object.values(db.access)) if (r.all && !r.allAt) r.allAt = r.at || Date.now();
      for (const x of db.series) if (x.of && !get(x.of)) { delete x.of; x.name = str(x.name, 60) + ' ' + label(x); }
    },
    list() { const who = new Map(Object.values(db.users).map((u) => [key(u.email), u])); return Object.entries(db.access).map(([k, r]) => ({ key: k, ...r, over: !!r.until && r.until < day(), name: who.has(k) ? who.get(k).name : '' })).sort((a, b) => b.at - a.at || a.email.localeCompare(b.email)); },
    ops: {
      seriesSave(m) {
        const name = str(m.name, 80).replace(/\s+/g, ' ').trim(), link = https(m.link); if (!name) fail('Enter a name for the test series.');
        if (!PAPERS.includes(m.paper)) fail('Choose GS, CSAT or both.'); if (str(m.link, 500).trim() && !link) fail('Check the link. It should look like https://example.com');
        if (m.id && S(m.id).of) fail('Change the series, not one of its batches.'); if (db.series.some((x) => !x.of && x.id !== m.id && x.name.toLowerCase() === name.toLowerCase())) fail('Another test series already has this name.');
        const v = { name, about: str(m.about, 300).trim(), paper: m.paper, link, on: m.on !== false }; let s;
        if (m.id) s = Object.assign(S(m.id), v); else { if (db.series.filter((x) => !x.of).length >= 100) fail('You can have up to 100 test series.'); s = { id: 's' + uid(), ...v, at: Date.now() }; db.series.push(s); }
        C.saveMain(); C.moved(); return { id: s.id };
      },
      seriesMove(m) { // batches travel with their series
        const s = rootOf(S(m.id)), roots = db.series.filter((x) => !x.of && x !== s), to = Math.max(0, Math.min(roots.length, Math.round(Number(m.to)) || 0)); roots.splice(to, 0, s);
        db.series = roots.flatMap((r) => [r, ...db.series.filter((x) => x.of === r.id)]); C.saveMain();
      },
      batchSave(m) {
        const s = S(m.id), name = str(m.batch, 40).replace(/\s+/g, ' ').trim(), t = Number(m.start); if (!name) fail('Enter a name for the batch.');
        if (groupOf(s).some((x) => x !== s && label(x).toLowerCase() === name.toLowerCase())) fail('Another batch of this series already has this name.');
        if (s.of && m.start != null) { if (!Number.isFinite(t) || t < 1.5e12 || t > 4e12) fail('Choose when this batch is shown.'); s.start = t; } s.batch = name; C.saveMain(); C.moved();
      },
      seriesDelete(m) {
        const s = S(m.id); if (!s.of && groupOf(s).length > 1) fail('Delete the newer batches of this series first.');
        if (s.of) { if (C.triesIn(s.id)) fail('Students have already taken tests in this batch, so it cannot be deleted.'); C.dropTests(s.id); } else if (C.testsIn(s.id)) fail('This series still has tests. Move or remove them first, or hide the series.');
        db.series = db.series.filter((x) => x !== s); for (const r of Object.values(db.access)) if (r.ser) r.ser = r.ser.filter((x) => x !== s.id); C.saveMain(); C.moved();
      },
      accessAdd(m) {
        const l = find(m.emails), ser = known(m.ser), all = m.all === true, live = m.live === true;
        if (!l.length) fail('No email address was found. Paste one or more, like asha@gmail.com');
        if (!ser.length && !all && !live) fail('Choose at least one test series, or live sessions.');
        if (m.until && !okDay(m.until)) fail('Choose a valid last date.');
        if (l.length + Object.keys(db.access).length > 20000) fail('That is more addresses than this list can hold.');
        let fresh = 0;
        for (const e of l) { const k = key(e); if (!k || k === '__proto__@') continue; const had = Object.hasOwn(db.access, k); if (!had) fresh++; const r = had ? db.access[k] : { email: e, ser: [], all: false, live: false, until: '' }; r.ser = [...new Set([...(r.ser || []), ...ser])]; if (all && !r.all) r.allAt = Date.now(); r.all = !!r.all || all; r.live = !!r.live || live; if (m.until) r.until = m.until; r.at = Date.now(); db.access[k] = r; }
        C.saveMain(); return { n: l.length, fresh };
      },
      accessSet(m) { const r = Object.hasOwn(db.access, m.key) ? db.access[m.key] : fail('That address is not on the list.'); for (const s of ['all', 'live']) if (typeof m[s] === 'boolean') { if (s === 'all' && m.all && !r.all) r.allAt = Date.now(); r[s] = m[s]; } if (Array.isArray(m.ser)) r.ser = known(m.ser); if ('until' in m) { if (m.until && !okDay(m.until)) fail('Choose a valid last date.'); r.until = m.until || ''; } C.saveMain(); },
      accessDrop(m) { for (const k of (Array.isArray(m.keys) ? m.keys : []).slice(0, 20000)) if (Object.hasOwn(db.access, k)) delete db.access[k]; C.saveMain(); },
    },
    restore(o, list) {
      for (const s of Array.isArray(list) ? list : []) if (s && okId(s.id) && !get(s.id) && str(s.name, 80).trim() && db.series.length < 1000) db.series.push({ ...(okId(s.of) ? { of: s.of } : {}), ...(s.batch ? { batch: str(s.batch, 40) } : {}), ...(Number(s.start) ? { start: Number(s.start) } : {}), id: s.id, name: str(s.name, 80).trim(), about: str(s.about, 300), paper: PAPERS.includes(s.paper) ? s.paper : 'gs', link: https(s.link), on: s.on !== false, at: Number(s.at) || Date.now() });
      for (const r of Object.values(o && typeof o === 'object' ? o : {})) if (r && key(r.email) && !Object.hasOwn(db.access, key(r.email))) db.access[key(r.email)] = { email: str(r.email, 200), live: !!r.live, ...(Array.isArray(r.ser) ? { ser: known(r.ser), all: !!r.all, ...(r.all ? { allAt: Number(r.allAt) || Number(r.at) || Date.now() } : {}) } : { series: !!r.series, mock: !!r.mock }), until: okDay(r.until) ? r.until : '', at: Number(r.at) || Date.now() };
    },
  };
};
