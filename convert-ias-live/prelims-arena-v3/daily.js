'use strict';
// Daily tests, the notebook, mistake reasons, posts, and the student history they share with live classes.
const fs = require('fs');
const path = require('path');
const push = require('./push.js');

const WHY = ['Concept gap', 'Could not apply concept', 'Calculation error', 'Misread question', 'Time pressure', 'Wrong strategy', 'Guess', 'Careless error', 'Other'];
const CONF = ['sure', 'unsure', 'guess'];
const istDay = (t = Date.now()) => new Date(t + 198e5).toISOString().slice(0, 10); // the test day follows Indian time
const weekOf = (day) => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const isDate = (v) => typeof v === 'string' && /^20\d\d-[01]\d-[0-3]\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const plusDay = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const GAPS = [1, 3, 7, 14, 30, 60]; // days until a remembered card comes back
const GOAL = 10; // cards a day
const r2 = (n) => Math.round(n * 100) / 100;

module.exports = (C) => {
  const { DATA, db, write, uid, str, num, fail, imgOk, httpsUrl, scored, joined, ready, poke } = C;
  const DAY = path.join(DATA, 'daily'), WORK = path.join(DATA, 'work');
  const load = (dir) => { fs.mkdirSync(dir, { recursive: true }); const m = new Map(); for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) try { m.set(f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))); } catch (e) { console.error('Skipped a damaged file:', f, e.message); } return m; };
  const days = load(DAY), works = load(WORK), dDirty = new Set(), wDirty = new Set(), boards = new Map();
  db.posts = db.posts || [];
  const work = (id) => works.get(id) || { a: {}, m: {}, n: [] };
  const own = (id) => { if (!works.has(id)) works.set(id, { a: {}, m: {}, n: [] }); wDirty.add(id); poke(); return works.get(id); };
  const saveDay = (d) => { dDirty.add(d.date); poke(); };
  function flush() {
    for (const k of [...dDirty]) { if (days.has(k)) write(path.join(DAY, k + '.json'), days.get(k)); dDirty.delete(k); }
    for (const k of [...wDirty]) { if (works.has(k)) write(path.join(WORK, k + '.json'), works.get(k)); wDirty.delete(k); }
  }
  const dates = () => [...days.keys()].sort();
  const openDays = () => { const t = istDay(); return dates().filter((x) => x <= t); };

  /* ---------- daily tests ---------- */
  function tally(d, a) { // the score is worked out from the answers, so correcting a key corrects every score
    const t = { right: 0, wrong: 0, skipped: 0, score: 0, max: 0, ms: 0, total: d.questions.length };
    for (const q of d.questions) {
      const x = a.ans[q.id]; t.max += q.marks;
      if (!x) { t.skipped++; continue; }
      t.ms += x.ms;
      if (x.c === q.correct) { t.right++; t.score += q.marks; } else { t.wrong++; t.score -= q.neg; }
    }
    t.score = r2(t.score); t.max = r2(t.max);
    return t;
  }
  const onTime = (date, a) => istDay(a.at) === date;
  function rank(rows) {
    rows.sort((x, y) => y.score - x.score || x.ms - y.ms || x.name.localeCompare(y.name));
    rows.forEach((r, i) => { const p = rows[i - 1]; r.rank = p && p.score === r.score && p.ms === r.ms ? p.rank : i + 1; });
    return rows;
  }
  function dayBoard(date) { // only students who took it on its own day are ranked
    if (boards.has(date)) return boards.get(date);
    const d = days.get(date), rows = [];
    if (d) for (const [id, w] of works) { const a = w.a[date], u = db.users[id]; if (a && a.done && u && onTime(date, a)) { const t = tally(d, a); rows.push({ id, name: u.name, score: t.score, right: t.right, wrong: t.wrong, ms: t.ms }); } }
    boards.set(date, rank(rows));
    return rows;
  }
  function weekBoard(wk) {
    const m = new Map();
    for (const date of dates()) if (weekOf(date) === wk) for (const r of dayBoard(date)) { const x = m.get(r.id) || { id: r.id, name: r.name, score: 0, ms: 0, tests: 0 }; x.score = r2(x.score + r.score); x.ms += r.ms; x.tests++; m.set(r.id, x); }
    return rank([...m.values()]);
  }
  function activeDays(id) { // a day counts if the student finished that day's test, met the card goal or answered in a live class
    const w = work(id), on = new Set(Object.entries(w.c || {}).filter(([, c]) => c.goal).map(([d]) => d));
    for (const [date, a] of Object.entries(w.a)) if (a.done && onTime(date, a)) on.add(date);
    for (const s of db.sessions) if (joined(s, id)) for (const r of s.rounds) if (!r.void && r.answers[id]) on.add(istDay(r.startedAt));
    return on;
  }
  function streak(id, on = activeDays(id)) { // one missed day a week is forgiven
    const t = istDay(), first = [...on].sort()[0]; let cur = 0, best = 0, free = '', missed = false;
    for (let d = first; d && d <= t; d = plusDay(d, 1)) {
      if (on.has(d)) { cur++; best = Math.max(best, cur); missed = false; }
      else if (d === t) continue;
      else if (cur && !missed && free !== weekOf(d)) { free = weekOf(d); missed = true; }
      else { cur = 0; missed = true; }
    }
    return { cur, best };
  }
  const tries = (date) => { let n = 0; for (const w of works.values()) if (w.a[date]) n++; return n; };
  const copyQs = (set) => JSON.parse(JSON.stringify(set.questions)).map((q) => { delete q.check; return q; });
  function refresh(set) { // edits to a test reach the days that use it
    for (const d of days.values()) if (d.setId === set.id) {
      const same = d.questions.length === set.questions.length && d.questions.every((q) => { const n = set.questions.find((x) => x.id === q.id); return n && n.options.length === q.options.length; });
      if (set.questions.length && set.questions.every(ready) && (same || !tries(d.date))) { d.questions = copyQs(set); boards.delete(d.date); saveDay(d); }
    }
  }
  const seen = (q, x) => ({ correct: q.correct, solution: q.solution, solutionImage: q.solutionImage, source: q.source || '', mine: x ? x.c : null, ms: x ? x.ms : null, conf: x ? x.conf || null : null });
  const face = (q) => ({ text: q.text, image: q.image, options: q.options, subject: q.subject, marks: q.marks, neg: q.neg, time: q.time });
  const dKey = (date, q) => 'D:' + date + ':' + q.id;
  function testOut(d, id, only) { // only: send back just the question that was answered
    const w = work(id), a = w.a[d.date], done = !!(a && a.done);
    const o = { date: d.date, title: d.title, today: d.date === istDay(), done, started: !!a, questions: d.questions.filter((q) => !only || q.id === only).map((q) => {
      const x = a && a.ans[q.id], key = dKey(d.date, q), st = d.stats[q.id];
      return { id: q.id, key, q: face(q), skipped: !!(a && a.skip.includes(q.id)), ...(x || done ? { ...seen(q, x), open: true, mark: w.m[key] || null, counts: st || q.options.map(() => 0) } : {}) };
    }) };
    if (done) {
      const b = dayBoard(d.date), me = b.find((r) => r.id === id);
      o.result = { ...tally(d, a), rank: me ? me.rank : null, of: b.length };
      const t = istDay(); o.posts = db.posts.filter((p) => p.on && (!p.until || p.until >= t)).slice(0, 3);
    }
    return o;
  }
  const visible = (date) => (days.has(date) && date <= istDay() ? days.get(date) : fail('That test is not available.'));
  function answer(id, b) {
    const d = visible(b.date), q = d.questions.find((x) => x.id === b.q) || fail('That question is not in this test any more. Reload the page.');
    const w = own(id), a = (w.a[d.date] = w.a[d.date] || { at: Date.now(), ans: {}, skip: [] });
    if (a.done || a.ans[q.id]) return testOut(d, id, a.done ? null : q.id); // the first answer counts
    a.skip = a.skip.filter((x) => x !== q.id);
    if (b.choice === null) { a.skip.push(q.id); return testOut(d, id, q.id); }
    if (!Number.isInteger(b.choice) || b.choice < 0 || b.choice >= q.options.length) fail('Choose one of the options.');
    a.ans[q.id] = { c: b.choice, ms: Math.round(num(b.ms, 0, 36e5, 0)), ...(CONF.includes(b.conf) ? { conf: b.conf } : {}) };
    const s = (d.stats[q.id] = d.stats[q.id] || q.options.map(() => 0)); s[b.choice] = (s[b.choice] || 0) + 1; saveDay(d);
    return testOut(d, id, q.id);
  }
  function finish(id, b) {
    const d = visible(b.date), w = own(id), a = (w.a[d.date] = w.a[d.date] || { at: Date.now(), ans: {}, skip: [] });
    if (!a.done) { a.done = Date.now(); boards.delete(d.date); }
    return testOut(d, id);
  }

  /* ---------- everything a student has answered, live and daily ---------- */
  function* history(id, src, only) {
    const w = work(id);
    if (src !== 'daily') for (const s of db.sessions) {
      if ((only && s.id !== only) || !joined(s, id)) continue;
      const st = s.students[id];
      for (const r of scored(s)) {
        const a = r.answers[id];
        if (!a && r.startedAt + (r.duration || 0) < st.joinedAt) continue; // asked before they joined
        const key = 'L:' + s.id + ':' + r.id;
        yield { key, src: 'live', group: s.id, title: s.title, at: r.startedAt, q: r.q, x: a ? { c: a.choice, ms: a.ms, conf: a.conf } : null, given: r.duration ? r.duration / 1000 : 0, mark: w.m[key] };
      }
    }
    if (src !== 'live') for (const [date, a] of Object.entries(w.a)) {
      const d = days.get(date); if (!d || !a.done) continue;
      for (const q of d.questions) { const key = dKey(date, q); yield { key, src: 'daily', group: date, title: d.title, at: a.at, q, x: a.ans[q.id] || null, given: q.time, mark: w.m[key] }; }
    }
  }
  const zero = () => ({ asked: 0, right: 0, wrong: 0, skipped: 0, score: 0, max: 0, ms: 0 });
  const add = (t, h) => { t.asked++; t.max += h.q.marks; if (!h.x) t.skipped++; else { t.ms += h.x.ms; if (h.x.c === h.q.correct) { t.right++; t.score += h.q.marks; } else { t.wrong++; t.score -= h.q.neg; } } };
  const fin = (t) => { const n = t.right + t.wrong; return { ...t, score: r2(t.score), max: r2(t.max), attempted: n, accuracy: n ? Math.round((t.right / n) * 100) : null, avgMs: n ? Math.round(t.ms / n) : null }; };
  function analyse(id, src, priv) {
    const total = zero(), subs = new Map(), groups = new Map(), conf = {}, why = new Map(); let wrong = 0, logged = 0, slow = 0, timed = 0;
    for (const h of history(id, src)) {
      const name = h.q.subject || 'Other';
      if (!subs.has(name)) subs.set(name, zero());
      if (!groups.has(h.src + h.group)) groups.set(h.src + h.group, { src: h.src, id: h.group, title: h.title, at: h.at, t: zero() });
      const g = groups.get(h.src + h.group); g.at = Math.min(g.at, h.at);
      add(total, h); add(subs.get(name), h); add(g.t, h);
      if (h.x && h.given) { timed++; if (h.x.ms > h.given * 1000) slow++; }
      if (h.x && h.x.conf) { const c = (conf[h.x.conf] = conf[h.x.conf] || { right: 0, wrong: 0, marks: 0 }); if (h.x.c === h.q.correct) { c.right++; c.marks = r2(c.marks + h.q.marks); } else { c.wrong++; c.marks = r2(c.marks - h.q.neg); } }
      if (h.x && h.x.c !== h.q.correct) { wrong++; if (h.mark && h.mark.why) logged++; }
      if (h.mark && h.mark.why) { const y = why.get(h.mark.why) || { name: h.mark.why, n: 0, lost: 0, subs: {} }; y.n++; if (!h.x || h.x.c !== h.q.correct) y.lost = r2(y.lost + h.q.marks + (h.x ? h.q.neg : 0)); y.subs[name] = (y.subs[name] || 0) + 1; why.set(h.mark.why, y); }
    }
    const list = [...groups.values()].sort((a, b) => b.at - a.at).map((g) => {
      const o = { src: g.src, id: g.id, title: g.title, at: g.at, ...fin(g.t), rank: null, of: 0, avg: 0, ended: true };
      if (g.src === 'live') { const s = db.sessions.find((x) => x.id === g.id), b = C.finalBoard(s), me = b.find((x) => x.id === id); o.ended = !!s.ended; o.rank = me ? me.rank : null; o.of = b.length; o.avg = b.length ? r2(b.reduce((n, x) => n + x.score, 0) / b.length) : 0; }
      else { const b = dayBoard(g.id), me = b.find((x) => x.id === id); o.rank = me ? me.rank : null; o.of = b.length; o.avg = b.length ? r2(b.reduce((n, x) => n + x.score, 0) / b.length) : 0; o.late = !me; }
      return o;
    });
    const out = { total: fin(total), subjects: [...subs].map(([name, t]) => ({ name, ...fin(t) })).sort((a, b) => b.asked - a.asked), classes: list, conf, pace: { slow, timed } };
    if (priv) out.why = { list: [...why.values()].map((y) => ({ name: y.name, n: y.n, lost: y.lost, subs: Object.entries(y.subs).sort((a, b) => b[1] - a[1]).slice(0, 3) })).sort((a, b) => b.n - a.n), wrong, logged };
    return out;
  }
  const item = (h) => ({ key: h.key, src: h.src, title: h.title, at: h.at, q: { ...face(h.q), time: h.given }, ...seen(h.q, h.x), mark: h.mark || null });
  // Cards. Notes saved by an earlier version get a deck the first time they are read.
  const cards = (id) => {
    const w = work(id);
    for (const n of w.n) if (!n.deck) {
      n.deck = n.subject || 'General'; n.kind = 's'; n.lvl = 0; n.due = istDay(n.at);
      if (n.key) { n.from = titleOf(n.key); n.head = ''; }
      delete n.subject; delete n.again;
    }
    return w.n;
  };
  const titleOf = (key) => { const p = String(key).split(':'), x = p[0] === 'D' ? days.get(p[1]) : db.sessions.find((s) => s.id === p[1]); return x ? x.title : ''; };
  const dueNow = (id) => { const t = istDay(); return cards(id).filter((n) => n.due <= t).sort((a, b) => a.due.localeCompare(b.due) || (a.last || 0) - (b.last || 0)); };
  function notebook(id) {
    const items = [];
    for (const h of history(id)) if ((h.x && h.x.c !== h.q.correct) || (h.mark && (h.mark.saved || h.mark.why || h.mark.todo))) items.push(item(h));
    items.sort((a, b) => b.at - a.at);
    return { today: istDay(), notes: [...cards(id)].sort((a, b) => b.up - a.up), due: dueNow(id).map((n) => n.id), items: items.slice(0, 500), goal: goalOf(id) };
  }
  const goalOf = (id) => { const c = (work(id).c || {})[istDay()] || { n: 0 }; return { n: c.n, goal: GOAL, done: !!c.goal }; };
  function decks(id, key) { // where a new card can go
    const m = new Map(); for (const n of [...cards(id)].sort((a, b) => b.up - a.up)) if (!m.has(n.deck)) m.set(n.deck, n.kind || 'o');
    const q = key ? find(id, key) : null;
    return { subject: q ? q.subject || '' : '', test: q ? titleOf(key) : '', live: !!key && key[0] === 'L', decks: [...m].map(([name, kind]) => ({ name, kind })) };
  }
  function find(id, key) { // the question behind a key, only if this student has already been shown its answer
    const p = String(key).split(':'), w = work(id);
    if (p[0] === 'D' && p.length === 3) { const d = days.get(p[1]), a = w.a[p[1]], q = d && d.questions.find((x) => x.id === p[2]); if (q && a && (a.done || a.ans[q.id])) return q; }
    if (p[0] === 'L' && p.length === 3) { const s = db.sessions.find((x) => x.id === p[1]), r = s && joined(s, id) && scored(s).find((x) => x.id === p[2]); if (r) return r.q; }
    return fail('That question was not found. It may have been removed.');
  }
  function mark(id, b) {
    find(id, b.key);
    const w = own(id), m = { ...(w.m[b.key] || {}) };
    if ('why' in b) { if (b.why === null) delete m.why; else if (WHY.includes(b.why)) m.why = b.why; }
    if ('todo' in b) { const t = str(b.todo, 1000).trim(); if (t) m.todo = t; else delete m.todo; }
    for (const k of ['saved', 'fixed', 'reviewed']) if (k in b) { if (b[k]) m[k] = true; else delete m[k]; }
    m.at = Date.now();
    if (Object.keys(m).length > 1) w.m[b.key] = m; else delete w.m[b.key];
    return { mark: w.m[b.key] || null };
  }
  function note(id, b) {
    cards(id);
    const w = own(id), t = Date.now(), today = istDay(); let n = b.id ? w.n.find((x) => x.id === b.id) || fail('That card was not found.') : null;
    if (b.rename) {
      const from = str(b.rename.from, 80), to = str(b.rename.to, 80).trim(); if (!to) fail('Give the deck a name.');
      for (const x of w.n) if (x.deck === from) { x.deck = to; x.kind = 'o'; } return { ok: true };
    }
    if (n && b.del) { w.n = w.n.filter((x) => x !== n); return { ok: true }; }
    if (n && typeof b.known === 'boolean') { // a swipe: remembered cards come back after longer and longer gaps
      n.lvl = b.known ? Math.min(GAPS.length, (n.lvl || 0) + 1) : 0; n.due = b.known ? plusDay(today, GAPS[n.lvl - 1]) : today; n.last = t; n.rev = (n.rev || 0) + 1;
      w.c = w.c || {}; const c = (w.c[today] = w.c[today] || { n: 0 }); c.n++;
      const left = dueNow(id).length, was = c.goal; if (c.n >= GOAL || !left) c.goal = true;
      return { note: n, left, goal: goalOf(id), first: !was && !!c.goal, streak: streak(id) };
    }
    const text = str(b.text, 8000).trim(), deck = str(b.deck, 80).replace(/\s+/g, ' ').trim();
    if (!text) fail('Choose or write something for the card first.');
    if (!deck) fail('Choose which deck this card goes in.');
    const kind = ['s', 't', 'o'].includes(b.kind) ? b.kind : 'o';
    if (n) { Object.assign(n, { text, deck, up: t }, n.deck === deck ? {} : { kind }); return { note: n }; }
    if (w.n.some((x) => x.deck === deck && x.text === text)) return { added: 0 };
    if (w.n.length >= 3000) fail('Your notebook is full. Delete some old cards first.');
    let from = ''; if (b.key) { find(id, b.key); from = titleOf(b.key); }
    n = { id: uid(), ...(b.key ? { key: b.key, from } : {}), deck, kind, head: '', text, at: t, up: t, rev: 0, lvl: 0, due: today };
    w.n.push(n);
    return { note: n, added: 1 };
  }

  /* ---------- reminders ---------- */
  if (!db.vapid) { db.vapid = push.makeKeys(); C.saveMain(); }
  const CONTACT = process.env.RENDER_EXTERNAL_URL || 'https://convert-ias-live.onrender.com';
  const remind = (id) => { const w = work(id); return { on: !!(w.p && w.p.length), time: (w.r && w.r.time) || '19:00', key: db.vapid.pub }; };
  function setRemind(id, b) {
    const w = own(id); w.r = w.r || { time: '19:00' };
    if (b.time !== undefined) { if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(b.time)) fail('Choose a time.'); w.r.time = b.time; }
    if (b.endpoint) { if (!push.goodEndpoint(b.endpoint)) fail('This browser cannot receive reminders.'); w.p = [...new Set([...(w.p || []), b.endpoint])].slice(-5); w.r.last = nowTime() >= w.r.time ? istDay() : ''; }
    if (b.off) w.p = (w.p || []).filter((x) => b.off !== true && x !== b.off);
    return remind(id);
  }
  const nowTime = () => new Date(Date.now() + 198e5).toISOString().slice(11, 16);
  function nudgeFor(id) { // what is worth coming back for today, or nothing
    const o = openDays(), t = istDay(), a = o.includes(t) ? work(id).a[t] : null, test = o.includes(t) && !(a && a.done), due = dueNow(id).length, on = activeDays(id), s = streak(id, on).cur;
    if (on.has(t) && !due && !test) return null;
    const keep = s > 1 && !on.has(t) ? 'Keep your ' + s + '-day streak alive' : '';
    if (test) return { title: keep || 'Today’s test is open', body: days.get(t).title + ', ' + days.get(t).questions.length + ' questions.' + (due ? ' ' + due + (due === 1 ? ' card is' : ' cards are') + ' waiting too.' : ''), url: '/test/' + t };
    if (due) return { title: keep || due + (due === 1 ? ' card to swipe' : ' cards to swipe'), body: keep ? 'Swipe through ' + Math.min(GOAL, due) + ' cards. It takes about two minutes.' : '“' + dueNow(id)[0].text.replace(/\s+/g, ' ').slice(0, 90) + '” Do you still remember the rest?', url: '/revise' };
    return keep ? { title: keep, body: 'Take a past test or add a card to your notebook.', url: '/' } : null;
  }
  async function deliver(list) { // list of [student id, message]
    const q = [...list], one = async () => { for (let x; (x = q.shift());) { const [id, msg] = x, w = own(id); w.nd = msg; for (const e of [...(w.p || [])]) { const r = await push.send(e, db.vapid, CONTACT); if (r === 'gone') w.p = w.p.filter((y) => y !== e); else if (r !== 'ok') console.error('Reminder not sent:', r); } } };
    await Promise.all(Array.from({ length: 15 }, one));
  }
  async function tick() {
    const t = istDay(), hm = nowTime(), out = [], subs = [...works].filter(([id, w]) => w.p && w.p.length && db.users[id] && !db.users[id].blocked);
    for (const [id, w] of subs) if (w.r && w.r.last !== t && hm >= w.r.time) {
      own(id).r.last = t;
      if (Number(hm.slice(0, 2)) - Number(w.r.time.slice(0, 2)) > 2) continue; // the server was off at that time; do not send it hours late
      const m = nudgeFor(id); if (m) out.push([id, m]);
    }
    for (const s of db.sessions) if (!s.ended && !s.told && s.startsAt && s.startsAt > Date.now() && s.startsAt - Date.now() < 6e5) {
      s.told = true; C.saveClass(s);
      for (const [id] of subs) if ((s.settings.listed || joined(s, id)) && !(s.students[id] || {}).removed) out.push([id, { title: 'Live class in ' + Math.max(1, Math.round((s.startsAt - Date.now()) / 60000)) + ' minutes', body: s.title, url: '/c/' + s.code }]);
    }
    if (out.length) await deliver(out);
    return out.length;
  }

  /* ---------- student pages ---------- */
  function card(id, date) { const d = days.get(date), a = work(id).a[date]; return { date, title: d.title, n: d.questions.length, secs: d.questions.reduce((s, q) => s + (q.time || 0), 0), state: !a ? 'new' : a.done ? 'done' : 'going', answered: a ? Object.keys(a.ans).length + a.skip.length : 0, ...(a && a.done ? { score: tally(d, a).score, max: tally(d, a).max } : {}) }; }
  function home(id) {
    const w = work(id), o = openDays(), last = o[o.length - 1], t = istDay(); let mistakes = 0, noWhy = 0;
    for (const h of history(id)) if (h.x && h.x.c !== h.q.correct && !(h.mark && h.mark.fixed)) { mistakes++; if (!(h.mark && h.mark.why)) noWhy++; }
    const on = activeDays(id), due = dueNow(id), g = goalOf(id), live = db.sessions.some((s) => joined(s, id) && s.rounds.some((r) => r.answers[id] && istDay(r.startedAt) === t));
    return { test: last ? { ...card(id, last), today: last === t } : null, streak: streak(id, on), strip: Array.from({ length: 7 }, (_, i) => plusDay(t, i - 6)).map((date) => ({ date, hit: on.has(date), today: date === t })), notes: w.n.length, due: due.length, top: due[0] ? { text: due[0].text.slice(0, 220), deck: due[0].deck } : null, goal: g, live, remind: remind(id), mistakes, noWhy };
  }
  function ranks(id) {
    const o = openDays(), last = o[o.length - 1], pack = (rows) => { const me = rows.find((r) => r.id === id); return { rows: rows.slice(0, 20).map((r) => ({ name: r.name, score: r.score, ms: r.ms, tests: r.tests, rank: r.rank, me: r.id === id })), me: me ? { rank: me.rank, score: me.score } : null, of: rows.length }; };
    return { date: last || null, title: last ? days.get(last).title : '', day: pack(last ? dayBoard(last) : []), week: pack(last ? weekBoard(weekOf(last)) : []) };
  }
  function api(p, u, b) { // returns undefined when the address is not one of these
    let m;
    if (!b) {
      if (p === '/api/my/tests') return { tests: openDays().reverse().slice(0, 200).map((d) => card(u.id, d)), streak: streak(u.id) };
      if ((m = /^\/api\/my\/test\/([\d-]{10})$/.exec(p))) return testOut(visible(m[1]), u.id);
      if (p === '/api/my/notebook') return { ...notebook(u.id), whys: WHY };
      if (p === '/api/my/decks') return decks(u.id);
      if ((m = /^\/api\/my\/decks\/([\w:-]{5,120})$/.exec(p))) return decks(u.id, m[1]);
      if (p === '/api/my/nudge') return work(u.id).nd || nudgeFor(u.id) || {};
      if (p === '/api/my/remind') return remind(u.id);
      if (p === '/api/my/ranks') return ranks(u.id);
      return undefined;
    }
    if (p === '/api/my/answer') return answer(u.id, b);
    if (p === '/api/my/finish') return finish(u.id, b);
    if (p === '/api/my/mark') return mark(u.id, b);
    if (p === '/api/my/note') return note(u.id, b);
    if (p === '/api/my/remind') return setRemind(u.id, b);
    return undefined;
  }

  /* ---------- admin ---------- */
  const avg = (rows) => (rows.length ? r2(rows.reduce((n, x) => n + x.score, 0) / rows.length) : null);
  const bank = () => ({ today: istDay(), daily: dates().reverse().slice(0, 400).map((x) => { const d = days.get(x), b = dayBoard(x); return { date: x, title: d.title, setId: d.setId, n: d.questions.length, played: b.length, tries: tries(x), avg: avg(b) }; }), posts: db.posts });
  function report(date) {
    const d = days.get(date) || fail('There is no test on that day.'), late = [];
    for (const [id, w] of works) { const a = w.a[date]; if (a && a.done && !onTime(date, a) && db.users[id]) late.push({ id, name: db.users[id].name, ...tally(d, a) }); }
    const max = r2(d.questions.reduce((n, q) => n + q.marks, 0));
    return { date, title: d.title, max, board: dayBoard(date).map((r) => ({ ...r, email: (db.users[r.id] || {}).email || '' })), late, questions: d.questions.map((q) => ({ q, counts: d.stats[q.id] || q.options.map(() => 0) })) };
  }
  const ops = {
    dailySave(m) {
      if (!isDate(m.date)) fail('Choose a date.');
      const set = db.sets.find((x) => x.id === m.setId) || fail('Choose a test.');
      if (!set.questions.length) fail('That test has no questions yet.');
      const bad = set.questions.filter((q) => !ready(q)).length; if (bad) fail(bad + (bad === 1 ? ' question in that test still needs' : ' questions in that test still need') + ' an answer or an option. Fix that first.');
      const old = days.get(m.date);
      if (m.from && m.from !== m.date) { if (!days.has(m.from)) fail('That test was not found.'); if (tries(m.from)) fail('Students have already taken this test, so its date cannot change.'); }
      if (old && m.from !== m.date) fail('There is already a test on that day. Choose another date, or remove that one first.');
      if (old && old.setId !== set.id && tries(m.date)) fail('Students have already taken this test, so it cannot be swapped.');
      if (m.from && m.from !== m.date) { days.delete(m.from); fs.rmSync(path.join(DAY, m.from + '.json'), { force: true }); boards.delete(m.from); }
      const d = { date: m.date, setId: set.id, title: str(m.title, 150).trim() || set.title, questions: old && old.setId === set.id && tries(m.date) ? old.questions : copyQs(set), stats: old && old.setId === set.id ? old.stats : {}, at: old ? old.at : Date.now() };
      days.set(m.date, d); boards.delete(m.date); saveDay(d);
      return { date: m.date };
    },
    dailyDelete(m) { if (!days.has(m.date)) return; days.delete(m.date); boards.delete(m.date); fs.rmSync(path.join(DAY, m.date + '.json'), { force: true }); for (const [id, w] of works) if (w.a[m.date]) { delete w.a[m.date]; wDirty.add(id); } poke(); },
    postSave(m) {
      const p = m.post || {}, link = httpsUrl(p.link), old = db.posts.find((x) => x.id === p.id);
      if (str(p.link, 1000).trim() && !link) fail('Check the link. It should look like https://example.com');
      const x = { id: old ? old.id : uid(), title: str(p.title, 120).trim(), text: str(p.text, 1200).trim(), image: imgOk(p.image), link, button: str(p.button, 40).trim() || 'Know more', until: isDate(p.until) ? p.until : '', on: !!p.on };
      if (!x.title && !x.text && !x.image) fail('Add a heading, some text or a picture.');
      if (old) Object.assign(old, x); else db.posts.unshift(x);
      C.saveMain();
    },
    postDelete(m) { db.posts = db.posts.filter((x) => x.id !== m.post); C.saveMain(); },
  };
  return {
    days: () => [...days.values()], flush, api, ops, tick, nudgeFor, bank, report, refresh, home, analyse, history, item, streak, dayBoard, WHY, CONF, istDay,
    markOf: (id, key) => work(id).m[key] || null,
    drop(id) { works.delete(id); wDirty.delete(id); boards.clear(); fs.rmSync(path.join(WORK, id + '.json'), { force: true }); },
    renamed: () => boards.clear(),
    dump: () => ({ daily: Object.fromEntries(days), work: Object.fromEntries(works) }),
    restore(b) {
      let n = 0;
      for (const [k, d] of Object.entries(b.daily || {})) if (isDate(k) && !days.has(k) && d && Array.isArray(d.questions)) { days.set(k, { date: k, setId: d.setId || null, title: str(d.title, 150), questions: d.questions.map(C.cleanQuestion), stats: d.stats || {}, at: d.at || Date.now() }); dDirty.add(k); n++; }
      for (const [k, w] of Object.entries(b.work || {})) if (/^[gt][\w-]{4,60}$/.test(k) && !works.has(k) && w && w.a && w.m && Array.isArray(w.n)) { works.set(k, w); wDirty.add(k); }
      if (Array.isArray(b.posts) && !db.posts.length) db.posts = b.posts;
      boards.clear(); return n;
    },
  };
};
module.exports.istDay = istDay;
