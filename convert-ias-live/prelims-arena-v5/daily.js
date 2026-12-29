'use strict';
// Daily tests, the notebook, mistake reasons, posts, and the student history they share with live classes.
const fs = require('fs');
const path = require('path');
const push = require('./push.js');

const WHY = ['Concept error', 'Guess', 'Careless error'], CALC = 'Calculation error'; // calculation error is only for CSAT
const whyFor = (q) => (/csat/i.test((q && q.subject) || '') ? [...WHY, CALC] : WHY);
const OLDWHY = { 'Concept gap': 'Concept error', 'Could not apply concept': 'Concept error', 'Misread question': 'Careless error' }; // reasons offered by an earlier version
const CONF = ['sure', 'unsure', 'guess'];
const istDay = (t = Date.now()) => new Date(t + 198e5).toISOString().slice(0, 10); // the test day follows Indian time
const weekOf = (day) => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const PAPER = /^p[\w-]{8,16}$/; // the id of a Prelims Test Series or mock test; a daily test's id is its date
const KINDS = { series: 'Prelims Test Series', mock: 'Mock Test' };
const isDate = (v) => typeof v === 'string' && /^20\d\d-[01]\d-[0-3]\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const plusDay = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const GAPS = [1, 3, 7, 14, 30, 60]; // days until a remembered card comes back
const GOAL = 10; // cards a day
const r2 = (n) => Math.round(n * 100) / 100;

module.exports = (C) => {
  const { DATA, db, write, uid, str, num, fail, imgOk, httpsUrl, scored, joined, ready, poke, access } = C;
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
  const kindOf = (d) => (d && d.kind) || 'daily', isDaily = (d) => kindOf(d) === 'daily';
  const dates = () => [...days].filter(([, d]) => isDaily(d)).map(([k]) => k).sort();
  const papers = (kind) => [...days.values()].filter((d) => (kind ? d.kind === kind : !isDaily(d))).sort((a, b) => b.opens - a.opens || b.at - a.at);
  const isOut = (d) => (isDaily(d) ? d.date <= istDay() : d.opens <= Date.now());
  const paid = (d) => !isDaily(d) && d.free === false;
  const canOpen = (u, d) => !paid(d) || access.may(u, kindOf(d));
  const stale = (k) => { if (k) boards.delete(k); else boards.clear(); totals.clear(); };
  const totals = new Map();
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
  const onTime = (date, a) => !isDaily(days.get(date)) || istDay(a.at) === date; // series and mock tests are ranked whenever they are taken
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
  // Every finished test or class of one kind, newest first, with its board.
  const NEED = 3; // tests before a student gets an overall rank
  const liveBoard = (s) => C.finalBoard(s).filter((r) => r.right + r.wrong > 0);
  const events = (kind) => (kind === 'live' ? db.sessions.filter((s) => s.ended && scored(s).length).sort((a, b) => b.createdAt - a.createdAt).map((s) => ({ id: s.id, title: s.title, at: s.startsAt || s.createdAt, board: () => liveBoard(s) }))
    : (kind === 'daily' ? dates().reverse().map((k) => days.get(k)) : papers(kind)).filter(isOut).map((d) => ({ id: d.date, title: d.title, at: isDaily(d) ? Date.parse(d.date + 'T00:00:00+05:30') : d.opens, board: () => dayBoard(d.date) })));
  function overall(kind) { // total marks across every test of this kind, for students with at least three
    const hit = totals.get(kind); if (hit && Date.now() - hit.at < 3000) return hit;
    const m = new Map();
    for (const e of events(kind)) for (const r of e.board()) { const x = m.get(r.id) || { id: r.id, name: r.name, score: 0, ms: 0, tests: 0 }; x.score = r2(x.score + r.score); x.ms += r.ms; x.tests++; m.set(r.id, x); }
    const o = { at: Date.now(), all: m, rows: rank([...m.values()].filter((x) => x.tests >= NEED)) };
    totals.set(kind, o); return o;
  }
  function activeDays(id) { // a day counts if the student finished that day's test, met the card goal or answered in a live class
    const w = work(id), on = new Set(Object.entries(w.c || {}).filter(([, c]) => c.goal).map(([d]) => d));
    for (const [date, a] of Object.entries(w.a)) if (a.done && days.has(date)) { if (!isDaily(days.get(date))) on.add(istDay(a.done)); else if (onTime(date, a)) on.add(date); }
    for (const v of Object.values(w.v || {})) if (v.done) on.add(istDay(v.done));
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
      if (set.questions.length && set.questions.every(ready) && (same || !tries(d.date))) { d.questions = copyQs(set); stale(d.date); saveDay(d); }
    }
  }
  const seen = (q, x) => ({ correct: q.correct, solution: q.solution, solutionImage: q.solutionImage, source: q.source || '', mine: x ? x.c : null, ms: x ? x.ms : null, conf: x ? x.conf || null : null });
  const kindQ = (q) => (q.kind === 's' || q.kind === 'c' ? q.kind : /current/i.test(q.subject || '') ? 'c' : ''); // static, current affairs, or not marked
  const face = (q) => ({ text: q.text, image: q.image, options: q.options, subject: q.subject, kind: kindQ(q), marks: q.marks, neg: q.neg, time: q.time });
  function newWhy() { // moves reasons chosen from the longer list; one with no match is kept aside in `was`
    const qOf = (key) => { const p = key.split(':'); if (p[0] === 'D') return ((days.get(p[1]) || {}).questions || []).find((q) => q.id === p[2]); const s = db.sessions.find((x) => x.id === p[1]), r = s && s.rounds.find((x) => x.id === p[2]); return r && r.q; };
    for (const [id, w] of works) for (const [key, m] of Object.entries(w.m)) if (m.why && !WHY.includes(m.why)) {
      if (m.why === CALC && whyFor(qOf(key)).includes(CALC)) continue;
      const to = m.why === CALC ? 'Careless error' : OLDWHY[m.why]; m.was = m.why; if (to) m.why = to; else delete m.why; wDirty.add(id);
    }
    if (wDirty.size) poke();
  }
  const dKey = (date, q) => 'D:' + date + ':' + q.id;
  // Practice mode ('p') shows each answer straight away. Test mode ('t') shows nothing until the whole test is submitted.
  const modesOf = (d) => (d.kind === 'mock' ? ['t'] : ['p', 't']);
  const timeUp = (d, a) => (a && a.mode === 't' && a.mins ? a.at + a.mins * 6e4 - Date.now() : null);
  function close(d, a) { // the attempt is over: test-mode answers now count in the class figures
    a.done = Math.min(Date.now(), a.mode === 't' && a.mins ? a.at + a.mins * 6e4 : Infinity);
    if (a.mode === 't') { for (const q of d.questions) { const x = a.ans[q.id]; if (x) { const s = (d.stats[q.id] = d.stats[q.id] || q.options.map(() => 0)); s[x.c] = (s[x.c] || 0) + 1; } } saveDay(d); }
    stale(d.date);
  }
  function testOut(d, id, only) { // only: send back just the question that was answered
    const w = work(id), a = w.a[d.date]; if (a && !a.done && a.mode === 't' && a.mins && timeUp(d, a) < -15000) { own(id); close(d, a); only = null; }
    const done = !!(a && a.done), exam = !!a && a.mode === 't' && !done, left = done ? null : timeUp(d, a);
    const o = { date: d.date, kind: kindOf(d), day: isDaily(d) ? d.date : istDay(d.opens), title: d.title, today: d.date === istDay(), done, started: !!a, mode: a ? a.mode || 'p' : null, left: left == null ? null : Math.max(0, left), n: d.questions.length };
    if (!a) return { ...o, modes: modesOf(d), mins: d.mins || 0, max: r2(d.questions.reduce((n, q) => n + q.marks, 0)), marks: d.questions[0] ? d.questions[0].marks : 0, neg: d.questions[0] ? d.questions[0].neg : 0, questions: [] };
    o.questions = d.questions.filter((q) => !only || q.id === only).map((q) => {
      const x = a.ans[q.id], key = dKey(d.date, q), st = d.stats[q.id], b = { id: q.id, key, q: face(q), skipped: a.skip.includes(q.id) };
      if (exam) return { ...b, picked: x ? x.c : null };
      return { ...b, ...(x || done ? { ...seen(q, x), open: true, mark: w.m[key] || null, counts: st || q.options.map(() => 0) } : {}) };
    });
    if (done) {
      const b = dayBoard(d.date), me = b.find((r) => r.id === id);
      o.result = { ...tally(d, a), rank: me ? me.rank : null, of: b.length };
      const t = istDay(); o.posts = db.posts.filter((p) => p.on && (!p.until || p.until >= t)).slice(0, 3);
    }
    return o;
  }
  const visible = (key, u) => { // a test the student has already begun stays open to them
    const d = days.has(key) && isOut(days.get(key)) ? days.get(key) : fail('That test is not available.');
    if (!canOpen(u, d) && !work(u.id).a[key]) { const e = new Error('This test is part of Prelims Arena Plus.'); e.user = true; e.locked = kindOf(d); throw e; }
    return d;
  };
  function start(u, b) {
    const d = visible(b.date, u), w = own(u.id);
    if (!w.a[d.date]) { const mode = modesOf(d).includes(b.mode) ? b.mode : modesOf(d)[0]; w.a[d.date] = { at: Date.now(), mode, ans: {}, skip: [], ...(mode === 't' && d.mins ? { mins: d.mins } : {}) }; }
    return testOut(d, u.id);
  }
  function answer(u, b) {
    const d = visible(b.date, u), id = u.id, q = d.questions.find((x) => x.id === b.q) || fail('That question is not in this test any more. Reload the page.');
    if (!work(id).a[d.date]) start(u, { date: b.date, mode: 'p' });
    const w = own(id), a = w.a[d.date], exam = a.mode === 't';
    if (a.done || (!exam && a.ans[q.id])) return testOut(d, id, a.done ? null : q.id); // in practice mode the first answer counts
    if (exam && a.mins && timeUp(d, a) < -5000) { close(d, a); return testOut(d, id); }
    if (b.choice !== null && (!Number.isInteger(b.choice) || b.choice < 0 || b.choice >= q.options.length)) fail('Choose one of the options.');
    a.skip = a.skip.filter((x) => x !== q.id);
    if (b.choice === null) { delete a.ans[q.id]; if (!b.clear) a.skip.push(q.id); return testOut(d, id, q.id); }
    a.ans[q.id] = { c: b.choice, ms: Math.round(num(b.ms, 0, 36e5, 0)), ...(CONF.includes(b.conf) ? { conf: b.conf } : {}) };
    if (!exam) { const s = (d.stats[q.id] = d.stats[q.id] || q.options.map(() => 0)); s[b.choice] = (s[b.choice] || 0) + 1; saveDay(d); }
    return testOut(d, id, q.id);
  }
  function finish(u, b) {
    const d = visible(b.date, u); if (!work(u.id).a[d.date]) start(u, { date: b.date, mode: b.mode || 'p' });
    const a = own(u.id).a[d.date];
    if (!a.done) close(d, a);
    return testOut(d, u.id);
  }

  /* ---------- recordings: a past class, played again with its questions in the teacher's order ---------- */
  const recRounds = (s) => s.rounds.filter((r) => !r.void && r.q.correct !== null);
  const hasRec = (s) => !!(s.ended && s.rec && s.rec.yt && s.rec.on !== false && recRounds(s).length);
  function timeline(s) { // when each question starts in the recording, in seconds, and what happens after it
    const R = recRounds(s), marks = (s.rec && s.rec.marks) || {}, at = [], k0 = R.findIndex((r) => Number.isFinite(marks[r.id]));
    R.forEach((r, i) => { at[i] = Number.isFinite(marks[r.id]) ? marks[r.id] : k0 < 0 ? (r.startedAt - R[0].startedAt) / 1000 : i < k0 ? marks[R[k0].id] - (R[k0].startedAt - r.startedAt) / 1000 : at[i - 1] + (r.startedAt - R[i - 1].startedAt) / 1000; });
    return R.map((r, i) => {
      const next = R[i + 1] ? Math.max(4, at[i + 1] - at[i]) : Infinity, off = (t) => (t - r.startedAt) / 1000;
      let close = r.closedAt ? off(r.closedAt) : r.duration ? r.duration / 1000 : 60, show = r.revealedAt ? off(r.revealedAt) : close + 2;
      close = Math.max(3, Math.min(close, next - 1)); show = Math.max(close, Math.min(show, next - 0.5));
      const sol = Math.max(show, Math.min(r.solAt ? off(r.solAt) : show, next - 0.5));
      return { r, at: r2(Math.max(0, at[i])), close: r2(close), show: r2(show), sol: r2(sol), timed: !!r.duration };
    });
  }
  const watchable = (u, s) => hasRec(s) && !(s.students[u.id] || {}).removed && (joined(s, u.id) || (s.settings.listed && (s.free !== false || access.may(u, 'live'))));
  function sessFor(u, sid) {
    const s = db.sessions.find((x) => x.id === sid); if (!s || !hasRec(s) || (s.students[u.id] || {}).removed) fail('That recording is not available.');
    if (!watchable(u, s) && !(work(u.id).v || {})[s.id]) { const e = new Error('This recording is part of Prelims Arena Plus.'); e.user = true; e.locked = 'live'; throw e; }
    return s;
  }
  const seenIn = (id, s, r) => { const v = (work(id).v || {})[s.id]; return !!v && Object.hasOwn(v.a, r.id) && !!v.a[r.id].seen; };
  function replay(u, sid) {
    const s = sessFor(u, sid), id = u.id, was = joined(s, id), v = (work(id).v || {})[s.id];
    return { id: s.id, title: s.title, at: s.startsAt || s.createdAt, video: { yt: s.rec.yt, url: 'https://www.youtube.com/watch?v=' + s.rec.yt }, attended: was, done: !!(v && v.done),
      questions: timeline(s).map(({ r, at, close, show, sol, timed }, i) => { const key = 'L:' + s.id + ':' + r.id, x = was ? r.answers[id] && { c: r.answers[id].choice, ms: r.answers[id].ms, conf: r.answers[id].conf } : v && v.a[r.id] && v.a[r.id].c != null ? v.a[r.id] : null, open = was || seenIn(id, s, r); return { id: r.id, n: i + 1, key, at, close, show, sol, timed, q: face(r.q), picked: x ? x.c : null, ...(open ? { ...seen(r.q, x), open: true, mark: work(id).m[key] || null, counts: recCounts(r) } : {}) }; }) };
  }
  const recCounts = (r) => { const c = r.q.options.map(() => 0); for (const a of Object.values(r.answers)) c[a.choice]++; return c; };
  function replayDo(u, b) {
    const s = sessFor(u, b.id), id = u.id; if (joined(s, id)) return { ok: true }; // they were in the class, so their live answers stand
    const w = own(id); w.v = w.v || {}; const v = (w.v[s.id] = w.v[s.id] || { at: Date.now(), a: {} });
    if (b.done) { for (const r of recRounds(s)) v.a[r.id] = { ...(v.a[r.id] || { c: null }), seen: true }; if (!v.done) v.done = Date.now(); return replay(u, s.id); }
    const r = recRounds(s).find((x) => x.id === b.r) || fail('That question was not found.'), old = v.a[r.id];
    if (!(old && old.seen)) {
      if (b.choice != null) { if (!Number.isInteger(b.choice) || !(b.choice in r.q.options)) fail('Choose one of the options.'); v.a[r.id] = { c: b.choice, ms: Math.round(num(b.ms, 0, 36e5, 0)), ...(CONF.includes(b.conf) ? { conf: b.conf } : {}) }; }
      if (b.show) v.a[r.id] = { ...(v.a[r.id] || { c: null }), seen: true };
    }
    const x = v.a[r.id], key = 'L:' + s.id + ':' + r.id;
    return { id: r.id, picked: x ? x.c : null, ...(x && x.seen ? { ...seen(r.q, x.c != null ? x : null), open: true, mark: w.m[key] || null, counts: recCounts(r) } : {}) };
  }

  /* ---------- everything a student has answered, live and daily ---------- */
  function* history(id, src, only) {
    const w = work(id);
    if (!src || src === 'live') for (const s of db.sessions) {
      if (only && s.id !== only) continue;
      const v = !joined(s, id) && w.v && w.v[s.id]; // seen as a recording
      if (v) for (const r of recRounds(s)) if (v.a[r.id] && v.a[r.id].seen) { const key = 'L:' + s.id + ':' + r.id, x = v.a[r.id]; yield { key, src: 'live', rec: true, group: s.id, title: s.title, at: v.at, q: r.q, x: x.c != null ? x : null, given: r.duration ? r.duration / 1000 : 0, mark: w.m[key] }; }
      if (!joined(s, id)) continue;
      const st = s.students[id];
      for (const r of scored(s)) {
        const a = r.answers[id];
        if (!a && r.startedAt + (r.duration || 0) < st.joinedAt) continue; // asked before they joined
        const key = 'L:' + s.id + ':' + r.id;
        yield { key, src: 'live', group: s.id, title: s.title, at: r.startedAt, q: r.q, x: a ? { c: a.choice, ms: a.ms, conf: a.conf } : null, given: r.duration ? r.duration / 1000 : 0, mark: w.m[key] };
      }
    }
    if (src !== 'live') for (const [date, a] of Object.entries(w.a)) {
      const d = days.get(date); if (!d || !a.done || (src && src !== kindOf(d))) continue;
      for (const q of d.questions) { const key = dKey(date, q); yield { key, src: kindOf(d), group: date, title: d.title, at: a.at, q, x: a.ans[q.id] || null, given: q.time, mark: w.m[key] }; }
    }
  }
  const zero = () => ({ asked: 0, right: 0, wrong: 0, skipped: 0, score: 0, max: 0, ms: 0 });
  const add = (t, h) => { t.asked++; t.max += h.q.marks; if (!h.x) t.skipped++; else { t.ms += h.x.ms; if (h.x.c === h.q.correct) { t.right++; t.score += h.q.marks; } else { t.wrong++; t.score -= h.q.neg; } } };
  const fin = (t) => { const n = t.right + t.wrong; return { ...t, score: r2(t.score), max: r2(t.max), attempted: n, accuracy: n ? Math.round((t.right / n) * 100) : null, avgMs: n ? Math.round(t.ms / n) : null }; };
  function analyse(id, src, priv) {
    const total = zero(), subs = new Map(), groups = new Map(), conf = {}, why = new Map(), kinds = { s: { t: zero(), m: new Map() }, c: { t: zero(), m: new Map() }, '': { t: zero(), m: new Map() } }; let wrong = 0, logged = 0;
    for (const h of history(id, src)) {
      const name = h.q.subject || 'Other';
      if (!subs.has(name)) subs.set(name, zero());
      if (!groups.has(h.src + h.group)) groups.set(h.src + h.group, { src: h.src, rec: !!h.rec, id: h.group, title: h.title, at: h.at, t: zero() });
      const g = groups.get(h.src + h.group); g.at = Math.min(g.at, h.at);
      add(total, h); add(subs.get(name), h); add(g.t, h);
      const kd = kinds[kindQ(h.q)]; if (!kd.m.has(name)) kd.m.set(name, zero()); add(kd.t, h); add(kd.m.get(name), h);
      if (h.x && h.x.conf) { const c = (conf[h.x.conf] = conf[h.x.conf] || { right: 0, wrong: 0, marks: 0 }); if (h.x.c === h.q.correct) { c.right++; c.marks = r2(c.marks + h.q.marks); } else { c.wrong++; c.marks = r2(c.marks - h.q.neg); } }
      if (h.x && h.x.c !== h.q.correct) { wrong++; if (h.mark && h.mark.why) logged++; }
      if (h.mark && h.mark.why) { const y = why.get(h.mark.why) || { name: h.mark.why, n: 0, lost: 0, subs: {} }; y.n++; if (!h.x || h.x.c !== h.q.correct) y.lost = r2(y.lost + h.q.marks + (h.x ? h.q.neg : 0)); y.subs[name] = (y.subs[name] || 0) + 1; why.set(h.mark.why, y); }
    }
    const list = [...groups.values()].sort((a, b) => b.at - a.at).map((g) => {
      const o = { src: g.src, rec: g.rec, id: g.id, title: g.title, at: g.at, ...fin(g.t), rank: null, of: 0, avg: 0, ended: true };
      if (g.src === 'live') { const s = db.sessions.find((x) => x.id === g.id), b = C.finalBoard(s), me = b.find((x) => x.id === id); o.ended = !!s.ended; o.rank = me ? me.rank : null; o.of = me ? b.length : 0; o.avg = b.length ? r2(b.reduce((n, x) => n + x.score, 0) / b.length) : 0; }
      else { const b = dayBoard(g.id), me = b.find((x) => x.id === id); o.rank = me ? me.rank : null; o.of = b.length; o.avg = b.length ? r2(b.reduce((n, x) => n + x.score, 0) / b.length) : 0; o.late = !me; }
      return o;
    });
    const table = (m) => [...m].map(([name, t]) => ({ name, ...fin(t) })).sort((a, b) => b.asked - a.asked), side = (k) => ({ ...fin(kinds[k].t), subjects: table(kinds[k].m) });
    const out = { total: fin(total), subjects: table(subs), kinds: { s: side('s'), c: side('c'), none: kinds[''].t.asked }, classes: list, conf };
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
    if (p[0] === 'D' && p.length === 3) { const d = days.get(p[1]), a = w.a[p[1]], q = d && d.questions.find((x) => x.id === p[2]); if (q && a && (a.done || (a.mode !== 't' && a.ans[q.id]))) return q; }
    if (p[0] === 'L' && p.length === 3) { const s = db.sessions.find((x) => x.id === p[1]), r = s && (joined(s, id) ? scored(s).concat(hasRec(s) ? recRounds(s) : []).find((x) => x.id === p[2]) : s.rounds.find((x) => x.id === p[2] && seenIn(id, s, x))); if (r) return r.q; }
    return fail('That question was not found. It may have been removed.');
  }
  function mark(id, b) {
    const q = find(id, b.key);
    const w = own(id), m = { ...(w.m[b.key] || {}) };
    if ('why' in b) { if (b.why === null) delete m.why; else if (whyFor(q).includes(b.why)) m.why = b.why; }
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

  newWhy();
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
      for (const [id] of subs) if ((s.settings.listed || joined(s, id)) && !(s.students[id] || {}).removed && (s.free !== false || access.may(db.users[id], 'live'))) out.push([id, { title: 'Live class in ' + Math.max(1, Math.round((s.startsAt - Date.now()) / 60000)) + ' minutes', body: s.title, url: '/c/' + s.code }]);
    }
    if (out.length) await deliver(out);
    return out.length;
  }

  /* ---------- student pages ---------- */
  function card(u, key) {
    const d = days.get(key), a = work(u.id).a[key], out = isOut(d), t = a && a.done ? tally(d, a) : null;
    return { date: key, kind: kindOf(d), title: d.title, n: d.questions.length, mins: d.mins || 0, opens: isDaily(d) ? null : d.opens, out, free: !paid(d), locked: !canOpen(u, d) && !a, state: !a ? 'new' : a.done ? 'done' : 'going', mode: a ? a.mode || 'p' : null, answered: a ? Object.keys(a.ans).length + (a.mode === 't' ? 0 : a.skip.length) : 0, ...(t ? { score: t.score, max: t.max } : {}) };
  }
  const forStudent = (kind) => papers(kind).filter((d) => isOut(d) || d.opens - Date.now() < 14 * 864e5);
  function home(u) { // the first page: the streak and the four sections, nothing else
    const id = u.id, o = openDays(), last = o[o.length - 1], t = istDay(), my = access.mine(u);
    const sec = (kind) => { const l = forStudent(kind).map((d) => card(u, d.date)), out = l.filter((x) => x.out); return { open: my[kind], n: out.length, todo: out.filter((x) => !x.locked && x.state !== 'done').length, free: out.filter((x) => x.free && x.state === 'new').length, next: l.filter((x) => !x.out).map((x) => ({ title: x.title, opens: x.opens })).pop() || null }; };
    return { test: last ? { ...card(u, last), today: last === t } : null, streak: streak(id), series: sec('series'), mock: sec('mock'), live: { open: my.live, missed: db.sessions.filter((s) => watchable(u, s) && !joined(s, id) && !((work(id).v || {})[s.id] || {}).done).length }, due: dueNow(id).length };
  }
  function past(u) { // classes that are over: go through what was asked, or watch the recording
    return db.sessions.filter((s) => s.ended && !(s.students[u.id] || {}).removed && (joined(s, u.id) || (hasRec(s) && s.settings.listed))).sort((a, b) => (b.startsAt || b.createdAt) - (a.startsAt || a.createdAt)).slice(0, 200)
      .map((s) => { const v = (work(u.id).v || {})[s.id]; return { id: s.id, title: s.title, at: s.startsAt || s.createdAt, n: recRounds(s).length, attended: joined(s, u.id), rec: hasRec(s), free: s.free !== false, locked: !watchable(u, s) && !joined(s, u.id) && !v, state: v ? (v.done ? 'done' : 'going') : 'new' }; });
  }
  const section = (u, kind) => ({ kind, sub: db.conf.sub, open: access.may(u, kind), email: u.email, tests: (kind === 'daily' ? openDays().reverse().map((x) => days.get(x)) : forStudent(kind)).slice(0, 200).map((d) => card(u, d.date)) });
  // Overall first; then any one test the student picks. Each kind of test has its own ranking.
  function ranks(u, kind, test) {
    const id = u.id, KS = ['daily', 'live', 'series', 'mock'], k = KS.includes(kind) ? kind : 'daily', ev = events(k).filter((e) => k === 'daily' || k === 'live' || canOpen(u, days.get(e.id)) || work(id).a[e.id]);
    const pack = (rows) => { const me = rows.find((r) => r.id === id); return { rows: rows.slice(0, 50).map((r) => ({ name: r.name, score: r.score, tests: r.tests, rank: r.rank, me: r.id === id })), me: me ? { rank: me.rank, score: me.score } : null, of: rows.length }; };
    const tests = ev.map((e) => { const b = e.board(), me = b.find((r) => r.id === id); return { id: e.id, title: e.title, at: e.at, of: b.length, rank: me ? me.rank : null, score: me ? me.score : null }; }).filter((x) => x.of), o = overall(k), mine = o.all.get(id), pick = test && ev.find((e) => e.id === test);
    return { kind: k, kinds: KS.filter((x) => x === 'daily' || x === 'live' || events(x).length), need: NEED, given: mine ? mine.tests : 0, overall: pack(o.rows), tests: tests.slice(0, 200), test: pick ? { id: pick.id, title: pick.title, at: pick.at, ...pack(pick.board()) } : null };
  }
  function api(p, u, b, qs) { // returns undefined when the address is not one of these
    let m;
    if (!b) {
      if ((m = /^\/api\/my\/tests(?:\/(series|mock))?$/.exec(p))) return section(u, m[1] || 'daily');
      if ((m = /^\/api\/my\/test\/([\w-]{9,20})$/.exec(p))) return testOut(visible(m[1], u), u.id);
      if ((m = /^\/api\/my\/replay\/([\w-]{1,40})$/.exec(p))) return replay(u, m[1]);
      if (p === '/api/my/notebook') return { ...notebook(u.id), whys: WHY };
      if (p === '/api/my/decks') return decks(u.id);
      if ((m = /^\/api\/my\/decks\/([\w:-]{5,120})$/.exec(p))) return decks(u.id, m[1]);
      if (p === '/api/my/nudge') return work(u.id).nd || nudgeFor(u.id) || {};
      if (p === '/api/my/remind') return remind(u.id);
      if (p === '/api/my/ranks') return ranks(u, qs && qs.get('k'), qs && qs.get('t'));
      return undefined;
    }
    if (p === '/api/my/answer') return answer(u, b);
    if (p === '/api/my/start') return start(u, b);
    if (p === '/api/my/finish') return finish(u, b);
    if (p === '/api/my/replay') return replayDo(u, b);
    if (p === '/api/my/mark') return mark(u.id, b);
    if (p === '/api/my/note') return note(u.id, b);
    if (p === '/api/my/remind') return setRemind(u.id, b);
    return undefined;
  }

  /* ---------- admin ---------- */
  const avg = (rows) => (rows.length ? r2(rows.reduce((n, x) => n + x.score, 0) / rows.length) : null);
  const bank = () => ({ today: istDay(), daily: dates().reverse().slice(0, 400).map((x) => { const d = days.get(x), b = dayBoard(x); return { date: x, title: d.title, setId: d.setId, n: d.questions.length, played: b.length, tries: tries(x), avg: avg(b), mins: d.mins || 0 }; }), papers: papers().slice(0, 400).map((d) => { const b = dayBoard(d.date); return { id: d.date, kind: d.kind, title: d.title, setId: d.setId, n: d.questions.length, opens: d.opens, free: d.free !== false, mins: d.mins || 0, played: b.length, tries: tries(d.date), avg: avg(b) }; }), posts: db.posts });
  function report(date) {
    const d = days.get(date) || fail('There is no test on that day.'), late = [];
    for (const [id, w] of works) { const a = w.a[date]; if (a && a.done && !onTime(date, a) && db.users[id]) late.push({ id, name: db.users[id].name, ...tally(d, a) }); }
    const max = r2(d.questions.reduce((n, q) => n + q.marks, 0));
    return { date, kind: kindOf(d), opens: d.opens || null, title: d.title, max, board: dayBoard(date).map((r) => ({ ...r, email: (db.users[r.id] || {}).email || '' })), late, questions: d.questions.map((q) => ({ q, counts: d.stats[q.id] || q.options.map(() => 0) })) };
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
      if (m.from && m.from !== m.date) { days.delete(m.from); fs.rmSync(path.join(DAY, m.from + '.json'), { force: true }); stale(m.from); }
      const d = { date: m.date, setId: set.id, title: str(m.title, 150).trim() || set.title, questions: old && old.setId === set.id && tries(m.date) ? old.questions : copyQs(set), stats: old && old.setId === set.id ? old.stats : {}, at: old ? old.at : Date.now(), mins: Math.round(num(m.mins, 0, 600, 0)) };
      days.set(m.date, d); stale(m.date); saveDay(d);
      return { date: m.date };
    },
    paperSave(m) { // a Prelims Test Series test or a mock test
      const old = m.id ? days.get(m.id) : null; if (m.id && (!old || isDaily(old))) fail('That test was not found.');
      const kind = old ? old.kind : m.kind; if (!Object.hasOwn(KINDS, kind)) fail('Choose where this test goes.');
      if (typeof m.free !== 'boolean') fail('Choose whether this test is free or paid.');
      const set = db.sets.find((x) => x.id === m.setId) || (old && old.setId === m.setId ? null : fail('Choose a test.')), opens = Number(m.opens);
      if (set) { if (!set.questions.length) fail('That test has no questions yet.'); const bad = set.questions.filter((q) => !ready(q)).length; if (bad) fail(bad + (bad === 1 ? ' question in that test still needs' : ' questions in that test still need') + ' an answer or an option. Fix that first.'); }
      if (!Number.isFinite(opens) || opens < 1.5e12 || opens > 4e12) fail('Choose when the test opens.');
      const n = old ? tries(old.date) : 0, same = old && old.setId === m.setId; if (n && !same) fail('Students have already taken this test, so it cannot be swapped.');
      const id = old ? old.date : 'p' + uid(), d = { date: id, kind, setId: m.setId, title: str(m.title, 150).trim() || (set || old).title, opens, free: m.free, mins: Math.round(num(m.mins, 0, 600, 0)), questions: (n && same) || !set ? old.questions : copyQs(set), stats: same ? old.stats : {}, at: old ? old.at : Date.now() };
      days.set(id, d); stale(id); saveDay(d); return { id };
    },
    dailyDelete(m) { if (!days.has(m.date)) return; if (C.keepUse) C.keepUse('day', m.date); days.delete(m.date); stale(m.date); fs.rmSync(path.join(DAY, m.date + '.json'), { force: true }); for (const [id, w] of works) if (w.a[m.date]) { delete w.a[m.date]; wDirty.add(id); } poke(); },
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
    days: () => [...days.values()], isOut, streak: (id) => streak(id), past, replay, timeline, hasRec, watchable, stale, KINDS, flush, api, ops, tick, nudgeFor, bank, report, refresh, home, analyse, history, item, dayBoard, WHY, CONF, istDay,
    markOf: (id, key) => work(id).m[key] || null,
    drop(id) { works.delete(id); wDirty.delete(id); stale(); fs.rmSync(path.join(WORK, id + '.json'), { force: true }); },
    renamed: () => stale(),
    dump: () => ({ daily: Object.fromEntries(days), work: Object.fromEntries(works) }),
    restore(b) {
      let n = 0;
      for (const [k, d] of Object.entries(b.daily || {})) if ((isDate(k) || (PAPER.test(k) && d && Object.hasOwn(KINDS, d.kind) && Number(d.opens))) && !days.has(k) && d && Array.isArray(d.questions)) { days.set(k, { date: k, ...(isDate(k) ? {} : { kind: d.kind, opens: Number(d.opens), free: d.free !== false }), setId: d.setId || null, title: str(d.title, 150), mins: Math.round(num(d.mins, 0, 600, 0)), questions: d.questions.map(C.cleanQuestion), stats: d.stats || {}, at: d.at || Date.now() }); dDirty.add(k); n++; }
      for (const [k, w] of Object.entries(b.work || {})) if (/^[gt][\w-]{4,60}$/.test(k) && !works.has(k) && w && w.a && w.m && Array.isArray(w.n)) { works.set(k, w); wDirty.add(k); }
      if (Array.isArray(b.posts) && !db.posts.length) db.posts = b.posts;
      newWhy(); stale(); return n;
    },
  };
};
module.exports.istDay = istDay;
