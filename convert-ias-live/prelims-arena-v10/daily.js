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
  const canOpen = (u, d) => !paid(d) || access.may(u, d.series);
  const stale = (k) => { if (k) { boards.delete(k); if (cohorts.has(k)) cohorts.get(k).old = true; } else { boards.clear(); cohorts.clear(); liveRows.clear(); } totals.clear(); };
  const cohorts = new Map(), liveRows = new Map();
  const totals = new Map();
  /* ---------- what a test covers: paper, subject or mixed, length and topic. The team can set each one; otherwise it is read from the questions ---------- */
  const PAPERS = ['gs', 'csat'], LENS = ['short', 'half', 'full'];
  const isCsat = (q) => /csat/i.test(q.subject || '');
  const tallyOf = (l) => { const m = new Map(); for (const x of l) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  function metaOf(Q, o = {}) {
    const n = Q.length, sp = o.series ? access.paperOf(o.series) : '', paper = sp ? sp : PAPERS.includes(o.paper) ? o.paper : Q.filter(isCsat).length * 2 > n ? 'csat' : 'gs';
    const len = LENS.includes(o.len) ? o.len : paper === 'csat' ? (n >= 65 ? 'full' : n >= 30 ? 'half' : 'short') : n >= 80 ? 'full' : n >= 40 ? 'half' : 'short';
    const [top] = tallyOf(Q.map((q) => q.subject || '')), cov = o.cov || (o.kind !== 'mock' && paper === 'gs' && top && top[0] && top[1] >= n * 0.8 ? top[0] : 'mixed');
    const topic = o.topic || tallyOf(Q.flatMap((q) => q.tags || [])).filter(([, k]) => k >= Math.max(2, n * 0.15)).slice(0, 2).map(([t]) => t).join(', ');
    return { paper, cov, len, topic };
  }
  const readMeta = (m, old = {}) => { const o = {}; for (const [k, f] of Object.entries({ paper: (v) => (PAPERS.includes(v) ? v : ''), len: (v) => (LENS.includes(v) ? v : ''), cov: (v) => str(v, 60).trim(), topic: (v) => str(v, 120).replace(/\s+/g, ' ').trim() })) { const v = f(k in m ? m[k] : old[k]); if (v) o[k] = v; } return o; };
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
  const liveBoard = (s) => C.finalBoard(s).filter((r) => r.right + r.wrong > 0);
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
  const kindQ = (q) => (isCsat(q) ? '' : q.kind === 's' || q.kind === 'c' ? q.kind : /current/i.test(q.subject || '') ? 'c' : ''); // static, current affairs, or not marked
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
    const o = { date: d.date, kind: kindOf(d), day: isDaily(d) ? d.date : istDay(d.opens), title: d.title, ser: isDaily(d) ? null : { id: d.series, name: access.nameOf(d.series) }, ...metaOf(d.questions, d), today: d.date === istDay(), done, started: !!a, mode: a ? a.mode || 'p' : null, left: left == null ? null : Math.max(0, left), n: d.questions.length };
    if (!a) return { ...o, modes: modesOf(d), mins: d.mins || 0, max: r2(d.questions.reduce((n, q) => n + q.marks, 0)), marks: d.questions[0] ? d.questions[0].marks : 0, neg: d.questions[0] ? d.questions[0].neg : 0, questions: [] };
    o.questions = d.questions.filter((q) => !only || q.id === only).map((q) => {
      const x = a.ans[q.id], key = dKey(d.date, q), st = d.stats[q.id], b = { id: q.id, key, q: face(q), skipped: a.skip.includes(q.id), flag: (a.flag || []).includes(q.id) };
      if (exam) return { ...b, picked: x ? x.c : null, conf: x ? x.conf || null : null };
      return { ...b, ...(x || done ? { ...seen(q, x), open: true, mark: w.m[key] || null, counts: st || q.options.map(() => 0) } : {}) };
    });
    if (done) {
      const b = dayBoard(d.date), me = b.find((r) => r.id === id);
      o.result = { ...tally(d, a), rank: me ? me.rank : null, of: b.length };
      if (!only) o.report = study(id, d.date);
      const t = istDay(); o.posts = db.posts.filter((p) => p.on && (!p.until || p.until >= t)).slice(0, 3);
    }
    return o;
  }
  const lockOf = (id) => { const s = access.rootOf(access.get(id)) || {}; return { id, name: access.nameOf(id), about: s.about || '', link: s.link || '' }; };
  const visible = (key, u) => { // a test the student has already begun stays open to them
    const d = days.has(key) && isOut(days.get(key)) && (isDaily(days.get(key)) || access.sees(u, days.get(key).series) || work(u.id).a[key]) ? days.get(key) : fail('That test is not available.');
    if (!canOpen(u, d) && !work(u.id).a[key]) { const e = new Error('This test is part of Prelims Arena Plus.'); e.user = true; e.locked = lockOf(d.series); throw e; }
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
    a.ans[q.id] = { c: b.choice, ms: Math.round(num(b.ms, 0, 36e5, 0)), ...(b.conf === 'guess' ? { conf: 'guess' } : {}) };
    if (!exam && a.flag) a.flag = a.flag.filter((x) => x !== q.id);
    if (!exam) { const s = (d.stats[q.id] = d.stats[q.id] || q.options.map(() => 0)); s[b.choice] = (s[b.choice] || 0) + 1; saveDay(d); }
    return testOut(d, id, q.id);
  }
  function flag(u, b) { // marked for review: a reminder for the student, with no effect on the score
    const d = visible(b.date, u), q = d.questions.find((x) => x.id === b.q) || fail('That question is not in this test any more. Reload the page.'), a = work(u.id).a[d.date];
    if (!a || a.done) return { ok: true }; const w = own(u.id).a[d.date]; w.flag = (w.flag || []).filter((x) => x !== q.id); if (b.on) w.flag.push(q.id); return { ok: true };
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
      if (b.choice != null) { if (!Number.isInteger(b.choice) || !(b.choice in r.q.options)) fail('Choose one of the options.'); v.a[r.id] = { c: b.choice, ms: Math.round(num(b.ms, 0, 36e5, 0)), ...(b.conf === 'guess' ? { conf: 'guess' } : {}) }; }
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
  function analyse(id, src, priv, pick) {
    const total = zero(), subs = new Map(), groups = new Map(), conf = {}, why = new Map(), kinds = { s: { t: zero(), m: new Map() }, c: { t: zero(), m: new Map() }, '': { t: zero(), m: new Map() } }; let wrong = 0, logged = 0;
    for (const h of history(id, src)) {
      if (pick && !pick(h.src, h.group)) continue;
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

  /* ---------- one test in detail, beside the other students who took the same test ---------- */
  const PEERS = 3; // a middle score means little with fewer students than this
  const median = (l) => { if (!l.length) return null; const a = [...l].sort((x, y) => x - y), k = a.length >> 1; return r2(a.length % 2 ? a[k] : (a[k - 1] + a[k]) / 2); };
  const r1 = (n) => Math.round(n * 10) / 10, pc = (r, n) => (n ? r1((r / n) * 100) : null);
  function eventOf(key) { // a paper or an ended class, seen the same way
    const d = days.get(key);
    if (d) return { key, src: kindOf(d), title: d.title, Q: d.questions, meta: metaOf(d.questions, d), mins: d.mins || 0, board: () => dayBoard(key), ans: (id) => { const a = work(id).a[key]; return (i) => (a && a.ans[d.questions[i].id]) || null; } };
    const s = db.sessions.find((x) => x.id === key); if (!s || !s.ended) return null;
    const L = scored(s), Q = L.map((r) => r.q);
    return { key, src: 'live', s, L, title: s.title, Q, meta: metaOf(Q), mins: 0, board: () => liveKept(s), ans: (id) => (i) => { const a = L[i].answers[id]; return a ? { c: a.choice, ms: a.ms } : null; } };
  }
  function groupsOf(e) { // by topic when the test is on one subject and its questions are tagged; otherwise by subject
    const n = e.Q.length, all = new Map(tallyOf(e.Q.flatMap((q) => q.tags || []))), own = (q) => (q.tags || []).filter((t) => all.get(t) <= n * 0.8 && all.get(t) > 1).sort((a, b) => all.get(b) - all.get(a))[0] || '';
    const tags = e.Q.map(own), many = new Set(e.Q.map((q) => q.subject || '')).size > 1, use = (e.meta.cov !== 'mixed' || e.meta.paper === 'csat' || !many) && tags.filter(Boolean).length >= n * 0.5 && new Set(tags.filter(Boolean)).size > 1;
    return { by: use ? 'topic' : 'subject', of: use ? tags.map((t) => t || 'Other topics') : e.Q.map((q) => q.subject || 'Other') };
  }
  const split = (e, names, get, keep) => { const m = new Map(); names.forEach((g, i) => { if (!g || (keep && !keep(i))) return; const t = m.get(g) || { name: g, total: 0, right: 0, attempted: 0 }, x = get(i); t.total++; if (x) { t.attempted++; if (x.c === e.Q[i].correct) t.right++; } m.set(g, t); }); return m; };
  const sides = (e) => e.Q.map((q) => ({ s: 'Static', c: 'Current affairs' })[kindQ(q)] || '');
  const midOf = new WeakMap(); // a class that is over changes rarely, so its board is kept for half a minute
  const liveKept = (s) => { const hit = liveRows.get(s.id); if (hit && Date.now() - hit.at < 3e4) return hit.b; const b = liveBoard(s); liveRows.set(s.id, { at: Date.now(), b }); return b; };
  function mids(e) { const b = e.board(), hit = midOf.get(b); if (hit) return hit; const o = { of: b.length, score: median(b.map((r) => r.score)), acc: median(b.filter((r) => r.right + r.wrong).map((r) => pc(r.right, r.right + r.wrong))), ms: median(b.map((r) => r.ms)) }; midOf.set(b, o); return o; }
  function cohort(e) { // kept for a few seconds, so a whole batch submitting together stays quick
    const hit = cohorts.get(e.key), age = hit ? Date.now() - hit.at : 0; if (hit && (e.src === 'live' ? age < 3e4 : !hit.old || (hit.val.of > 50 && age < 5000))) return hit.val;
    const val = { ...mids(e) }, G = groupsOf(e), S = sides(e), acc = new Map(), kin = new Map(), put = (m, one) => { for (const t of one.values()) if (t.attempted) { if (!m.has(t.name)) m.set(t.name, []); m.get(t.name).push(pc(t.right, t.attempted)); } };
    for (const r of e.board()) { const get = e.ans(r.id); put(acc, split(e, G.of, get)); put(kin, split(e, S, get)); }
    val.groups = new Map([...acc].map(([k, l]) => [k, median(l)])); val.kinds = new Map([...kin].map(([k, l]) => [k, median(l)]));
    cohorts.set(e.key, { at: Date.now(), val }); return val;
  }
  function study(id, key) {
    const e = eventOf(key) || fail('That test was not found.'), w = work(id); let get, keep = null, rec = false, at = 0;
    if (e.s) {
      const v = (w.v || {})[key], st = e.s.students[id]; at = e.s.startsAt || e.s.createdAt;
      if (joined(e.s, id)) { get = e.ans(id); keep = (i) => !!get(i) || e.L[i].startedAt + (e.L[i].duration || 0) >= st.joinedAt; }
      else if (v && v.done) { rec = true; at = v.at; const m = new Map(e.L.map((r, i) => [i, v.a[r.id]])); get = (i) => { const x = m.get(i); return x && x.c != null ? x : null; }; keep = (i) => !!(m.get(i) && m.get(i).seen); }
      else fail('Finish this one first. Its analytics appear here afterwards.');
    } else { const a = w.a[key]; if (!a || !a.done) fail('Finish this test first. Its analytics appear here afterwards.'); get = e.ans(id); at = a.at; }
    const t = zero(); e.Q.forEach((q, i) => { if (!keep || keep(i)) add(t, { q, x: get(i) }); });
    const c = cohort(e), me = e.board().find((r) => r.id === id), ok = c.of >= PEERS, G = groupsOf(e), row = (x, m) => ({ ...x, skipped: x.total - x.attempted, wrong: x.attempted - x.right, acc: pc(x.right, x.attempted), coh: ok ? m.get(x.name) ?? null : null });
    const groups = [...split(e, G.of, get, keep).values()].map((x) => row(x, c.groups)).sort((a, b) => (a.name === 'Other topics' || a.name === 'Other') - (b.name === 'Other topics' || b.name === 'Other') || b.total - a.total), kinds = [...split(e, sides(e), get, keep).values()].map((x) => row(x, c.kinds)).sort((a) => (a.name === 'Static' ? -1 : 1));
    const miss = groups.filter((x) => x.wrong + x.skipped), below = miss.filter((x) => x.coh != null && x.acc != null && x.acc < x.coh).sort((a, b) => b.coh - b.acc - (a.coh - a.acc))[0], f = below || [...miss].sort((a, b) => b.wrong + b.skipped - a.wrong - a.skipped)[0];
    const firstOf = (test) => e.Q.findIndex((q, i) => G.of[i] === f.name && (!keep || keep(i)) && test(get(i), q)), bad = f ? firstOf((x, q) => x && x.c !== q.correct) : -1;
    return { id: key, src: e.src, rec, title: e.title, at, ...e.meta, mins: e.mins, n: e.Q.length, right: t.right, wrong: t.wrong, skipped: t.skipped, score: r2(t.score), max: r2(t.max), ms: t.ms, acc: pc(t.right, t.right + t.wrong), rank: me ? me.rank : null, of: c.of, pct: me && c.of > 1 ? r1(((c.of - me.rank) / c.of) * 100) : null, med: ok ? { score: c.score, acc: c.acc, ms: c.ms } : null, by: G.by, groups, kinds: kinds.length > 1 ? kinds : [], focus: f ? { name: f.name, wrong: f.wrong, skipped: f.skipped, below: !!below, i: bad >= 0 ? bad : firstOf((x) => !x) } : null };
  }
  function analytics(u, qs) { // GS and CSAT are never mixed. The figures at the top are added up in the page, from these rows
    const id = u.id, g = (k) => (qs && qs.get(k)) || '', paper = g('p') === 'csat' ? 'csat' : 'gs', cov = g('cov'), len = g('len'), src = g('src'), meta = new Map(), all = analyse(id, '', false).classes.filter((c) => c.ended);
    const rows = all.map((c) => { const e = eventOf(c.id); if (!e) return null; const m = mids(e); meta.set(c.id, e.meta); return { id: c.id, src: c.src === 'mock' ? 'series' : c.src, rec: c.rec, title: c.title, at: c.at, ...e.meta, n: e.Q.length, right: c.right, wrong: c.wrong, skipped: c.skipped, score: c.score, max: c.max, ms: c.ms, rank: c.rank, of: c.of, med: m.of >= PEERS ? { score: m.score, acc: m.acc } : null }; }).filter((r) => r && r.paper === paper);
    const has = new Set(rows.filter((r) => (!cov || r.cov === cov) && (!len || r.len === len) && (!src || r.src === src)).map((r) => r.id)), d = analyse(id, '', true, (s, k) => has.has(k));
    return { paper, rows, prog: forStudent(u).map((x) => { const c = card(u, x.date); return { paper: c.paper, cov: c.cov, out: c.out, state: c.state, locked: c.locked }; }), subjects: db.conf.subjects, detail: { total: d.total, subjects: d.subjects, kinds: d.kinds, conf: d.conf, why: d.why } };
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
    return { date: key, kind: kindOf(d), series: d.series || '', ser: isDaily(d) ? '' : access.nameOf(d.series), title: d.title, ...metaOf(d.questions, d), n: d.questions.length, mins: d.mins || 0, opens: isDaily(d) ? null : d.opens, out, free: !paid(d), locked: !canOpen(u, d) && !a, state: !a ? 'new' : a.done ? 'done' : 'going', mode: a ? a.mode || 'p' : null, answered: a ? Object.keys(a.ans).length + (a.mode === 't' ? 0 : a.skip.length) : 0, ...(t ? { score: t.score, max: t.max } : {}) };
  }
  const forStudent = (u) => papers().filter((d) => access.sees(u, d.series)).filter((d) => isOut(d) || d.opens - Date.now() < 14 * 864e5);
  function home(u) { // the first page: the streak and the four sections, nothing else
    const id = u.id, o = openDays(), last = o[o.length - 1], t = istDay(), rows = seriesRows(u);
    const l = forStudent(u).map((d) => card(u, d.date)), out = l.filter((x) => x.out), mixed = out.filter((x) => x.cov === 'mixed');
    return { test: last ? { ...card(u, last), today: last === t } : null, streak: streak(id), series: { open: access.any(u), have: rows.filter((x) => x.have).length, all: rows.length, n: out.length, mine: out.filter((x) => !x.locked).length, sectional: out.length - mixed.length, mixed: mixed.length, done: out.filter((x) => x.state === 'done').length, free: out.filter((x) => x.free && x.state === 'new').length, next: l.filter((x) => !x.out).map((x) => ({ title: x.title, opens: x.opens })).pop() || null }, list: rows, live: { open: access.may(u, 'live'), missed: db.sessions.filter((s) => watchable(u, s) && !joined(s, id) && !((work(id).v || {})[s.id] || {}).done).length }, due: dueNow(id).length };
  }
  function past(u) { // classes that are over: go through what was asked, or watch the recording
    return db.sessions.filter((s) => s.ended && !(s.students[u.id] || {}).removed && (joined(s, u.id) || (hasRec(s) && s.settings.listed))).sort((a, b) => (b.startsAt || b.createdAt) - (a.startsAt || a.createdAt)).slice(0, 200)
      .map((s) => { const v = (work(u.id).v || {})[s.id]; return { id: s.id, title: s.title, at: s.startsAt || s.createdAt, n: recRounds(s).length, attended: joined(s, u.id), rec: hasRec(s), free: s.free !== false, locked: !watchable(u, s) && !joined(s, u.id) && !v, state: v ? (v.done ? 'done' : 'going') : 'new' }; });
  }
  // The student's own series first, then the rest, each in the order the admin has set.
  function seriesRows(u) {
    const by = new Map(); for (const d of forStudent(u)) { if (!by.has(d.series)) by.set(d.series, []); by.get(d.series).push(card(u, d.date)); }
    return access.series().filter((s) => access.sees(u, s.id)).map((s) => { const r = access.rootOf(s), all = papers().filter((d) => d.series === s.id).length, l = by.get(s.id) || [], out = l.filter((x) => x.out), next = l.filter((x) => !x.out).pop(); return { id: s.id, name: r.name, batch: access.multi(s) ? access.label(s) : '', about: r.about, paper: r.paper, all, have: access.may(u, s.id), n: out.length, soon: l.length - out.length, free: out.filter((x) => x.free).length, done: out.filter((x) => x.state === 'done').length, going: out.filter((x) => x.state === 'going').length, next: next ? { title: next.title, opens: next.opens } : null }; }).sort((a, b) => b.have - a.have);
  }
  const recsFor = (u, kind) => past(u).filter((x) => x.free === (kind === 'daily') && x.rec && !x.attended).slice(0, 50);
  function oneSeries(u, id) { // one series, or every test the student can open
    const s = id === 'all' ? { id, name: 'All my tests', about: '', paper: 'both' } : access.get(id), have = id === 'all' || (!!s && access.may(u, id)); if (!s || (id !== 'all' && !access.sees(u, id))) fail('That test series is not available.');
    const r = access.rootOf(s), plan = id === 'all' ? [] : papers().filter((d) => d.series === id).reverse().map((d) => { const a = work(u.id).a[d.date], m = metaOf(d.questions, d); return { id: d.date, title: d.title, paper: m.paper, cov: m.cov, topic: m.topic, len: m.len, n: d.questions.length, mins: d.mins || 0, opens: d.opens, out: isOut(d), free: !paid(d), state: !a ? 'new' : a.done ? 'done' : 'going' }; });
    return { kind: 'series', plan, series: { id: s.id, name: r.name, batch: id !== 'all' && access.multi(s) ? access.label(s) : '', about: r.about, paper: r.paper, link: r.link || '', have }, sub: db.conf.sub, email: u.email, subjects: db.conf.subjects, tests: forStudent(u).filter((d) => id === 'all' || d.series === id).map((d) => card(u, d.date)).filter((x) => id !== 'all' || !x.locked).slice(0, 600) };
  }
  // The two products a student sees. Mock tests are part of the Prelims Test Series. A free class belongs with the daily quizzes, a paid one with the series.
  const section = (u, kind) => ({ kind, sub: db.conf.sub, open: kind === 'daily' || access.any(u), email: u.email, subjects: db.conf.subjects, recs: recsFor(u, kind), tests: (kind === 'daily' ? openDays().reverse().map((x) => days.get(x)) : forStudent(u)).slice(0, 400).map((d) => card(u, d.date)) });
  // Standing: in each test, the share of students this student did better than. Students are compared only within one test.
  // Overall is the average of the latest five tests of the test series; daily quizzes and live sessions count only until there is one.
  const LAST = 5, pctOf = (b, r) => r1((b.filter((x) => x.score < r.score).length / b.length) * 100);
  function ranks(u, paper, test) {
    const id = u.id, w = work(id), p = paper === 'csat' ? 'csat' : 'gs', list = [];
    for (const key of [...Object.keys(w.a).filter((k) => w.a[k].done && days.has(k)), ...db.sessions.filter((s) => s.ended && joined(s, id)).map((s) => s.id)]) {
      const e = eventOf(key); if (!e || e.meta.paper !== p) continue; const b = e.board(), me = b.find((r) => r.id === id); if (!me) continue;
      const d = days.get(key); list.push({ id: key, sub: e.src === 'daily' || e.src === 'live' ? e.src : e.meta.cov, title: e.title, len: e.meta.len, n: e.Q.length, max: r2(e.Q.reduce((n, q) => n + (q.marks ?? 1), 0)), at: d ? w.a[key].done : e.s.startsAt || e.s.createdAt, of: b.length, pct: b.length >= PEERS ? pctOf(b, me) : null, score: me.score });
    }
    list.sort((a, b) => b.at - a.at); const ok = list.filter((x) => x.pct != null), own = ok.filter((x) => x.sub !== 'daily' && x.sub !== 'live'), use = (own.length ? own : ok).slice(0, LAST), one = test && list.find((x) => x.id === test);
    const top = one ? eventOf(one.id).board().slice(0, 5).map((r, _, l) => ({ name: r.name, score: r.score, pct: one.pct == null ? null : pctOf(eventOf(one.id).board(), r), me: r.id === id })) : [];
    return { paper: p, need: PEERS, overall: { n: use.length, pct: use.length ? r1(use.reduce((n, x) => n + x.pct, 0) / use.length) : null, series: own.length > 0, waiting: list.length - ok.length }, tests: list.slice(0, 400), test: one ? { ...one, top } : null };
  }
  function api(p, u, b, qs) { // returns undefined when the address is not one of these
    let m;
    if (!b) {
      if ((m = /^\/api\/my\/tests(?:\/(series|mock))?$/.exec(p))) return section(u, m[1] ? 'series' : 'daily');
      if (p === '/api/my/series') return { series: seriesRows(u), sub: db.conf.sub, email: u.email, recs: recsFor(u, 'series') };
      if ((m = /^\/api\/my\/series\/([\w-]{1,40})$/.exec(p))) return oneSeries(u, m[1]);
      if (p === '/api/my/analytics') return analytics(u, qs);
      if ((m = /^\/api\/my\/report\/([\w-]{1,40})$/.exec(p))) return study(u.id, m[1]);
      if ((m = /^\/api\/my\/test\/([\w-]{9,20})$/.exec(p))) return testOut(visible(m[1], u), u.id);
      if ((m = /^\/api\/my\/replay\/([\w-]{1,40})$/.exec(p))) return replay(u, m[1]);
      if (p === '/api/my/notebook') return { ...notebook(u.id), whys: WHY };
      if (p === '/api/my/decks') return decks(u.id);
      if ((m = /^\/api\/my\/decks\/([\w:-]{5,120})$/.exec(p))) return decks(u.id, m[1]);
      if (p === '/api/my/nudge') return work(u.id).nd || nudgeFor(u.id) || {};
      if (p === '/api/my/remind') return remind(u.id);
      if (p === '/api/my/ranks') return ranks(u, qs && qs.get('p'), qs && qs.get('t'));
      return undefined;
    }
    if (p === '/api/my/flag') return flag(u, b);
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
  const bank = () => ({ today: istDay(), series: access.view(), daily: dates().reverse().slice(0, 400).map((x) => { const d = days.get(x), b = dayBoard(x); return { date: x, title: d.title, setId: d.setId, n: d.questions.length, played: b.length, tries: tries(x), avg: avg(b), mins: d.mins || 0 }; }), papers: papers().slice(0, 3000).map((d) => { const b = dayBoard(d.date); return { id: d.date, sis: d.sis || '', kind: d.kind, series: d.series, title: d.title, setId: d.setId, n: d.questions.length, opens: d.opens, free: d.free !== false, mins: d.mins || 0, paper: d.paper || '', cov: d.cov || '', len: d.len || '', topic: d.topic || '', is: metaOf(d.questions, d), played: b.length, tries: tries(d.date), avg: avg(b) }; }), posts: db.posts });
  function report(date) {
    const d = days.get(date) || fail('There is no test on that day.'), late = [];
    for (const [id, w] of works) { const a = w.a[date]; if (a && a.done && !onTime(date, a) && db.users[id]) late.push({ id, name: db.users[id].name, ...tally(d, a) }); }
    const max = r2(d.questions.reduce((n, q) => n + q.marks, 0));
    return { date, kind: kindOf(d), series: d.series || '', opens: d.opens || null, title: d.title, max, board: dayBoard(date).map((r) => ({ ...r, email: (db.users[r.id] || {}).email || '' })), late, questions: d.questions.map((q) => ({ q, counts: d.stats[q.id] || q.options.map(() => 0) })) };
  }
  function paperOf(m) { // checks one test of a series and returns it ready to save
      const old = m.id ? days.get(m.id) : null; if (m.id && (!old || isDaily(old))) fail('That test was not found.');
      const kind = old && (tries(old.date) || !Object.hasOwn(KINDS, m.kind)) ? old.kind : m.kind; if (!Object.hasOwn(KINDS, kind)) fail('Choose how students take this test.');
      if (m.series && !access.get(m.series)) fail('Choose a test series.');
      if (typeof m.free !== 'boolean') fail('Choose whether this test is free or paid.');
      const set = db.sets.find((x) => x.id === m.setId) || (old && old.setId === m.setId ? null : fail('Choose a test.')), opens = Number(m.opens);
      if (set) { if (!set.questions.length) fail('That test has no questions yet.'); const bad = set.questions.filter((q) => !ready(q)).length; if (bad) fail(bad + (bad === 1 ? ' question in that test still needs' : ' questions in that test still need') + ' an answer or an option. Fix that first.'); }
      if (!Number.isFinite(opens) || opens < 1.5e12 || opens > 4e12) fail('Choose when the test opens.');
      const n = old ? tries(old.date) : 0, same = old && old.setId === m.setId; if (n && !same) fail('Students have already taken this test, so it cannot be swapped.');
      const series = m.series || (old && old.series) || access.home(kind, metaOf((set || old).questions, { kind, paper: m.paper }).paper), id = old ? old.date : 'p' + uid(), d = { date: id, kind, series, ...(old && old.sis ? { sis: old.sis } : {}), setId: m.setId, title: str(m.title, 150).trim() || (set || old).title, opens, free: m.free, ...readMeta(m, old || {}), mins: Math.round(num(m.mins, 0, 600, 0)), questions: (n && same) || !set ? old.questions : copyQs(set), stats: same ? old.stats : {}, at: old ? old.at : Date.now() };
      return d;
  }
  const putPaper = (d) => { days.set(d.date, d); stale(d.date); saveDay(d); };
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
    paperSave(m) { const d = paperOf(m); putPaper(d); return { id: d.date }; },
    papersSave(m) { // everything changed in one series, saved together or not at all
      const l = Array.isArray(m.rows) ? m.rows.slice(0, 300) : []; if (!l.length) fail('There is nothing to save.');
      const out = l.map((r) => { try { return paperOf(r); } catch (e) { if (e.user && r.title) e.message = str(r.title, 80) + ': ' + e.message; throw e; } }); out.forEach(putPaper); return { n: out.length };
    },
    batchLaunch(m) { // a new batch: a sister of each chosen test, opening on the new dates
      const r = access.rootOf(access.get(m.of)) || fail('That test series was not found.'), name = str(m.batch, 40).replace(/\s+/g, ' ').trim(), start = Number(m.start) || Date.now(), l = Array.isArray(m.rows) ? m.rows.slice(0, 300) : [];
      if (!name) fail('Enter a name for the batch.'); if (access.groupOf(r).some((x) => access.label(x).toLowerCase() === name.toLowerCase())) fail('This series already has a batch with this name.'); if (access.groupOf(r).length >= 100) fail('This series has too many batches.');
      if (start < 1.5e12 || start > 4e12) fail('Choose when the new batch is shown.'); if (!l.length) fail('Choose at least one test for the new batch.');
      const src = l.map((x) => { const d = days.get(x.from), t = Number(x.opens); if (!d || isDaily(d) || access.rootOf(access.get(d.series)) !== r) fail('One of these tests is not in this series any more. Reload the page.'); if (!Number.isFinite(t) || t < 1.5e12 || t > 4e12) fail('Choose a date for ' + d.title + '.'); return [d, t, str(x.title, 150).trim()]; });
      const s = access.addBatch(r, name, start);
      for (const [d, t, title] of src) { const set = db.sets.find((x) => x.id === d.setId), fresh = set && set.questions.length && set.questions.every(ready); putPaper({ date: 'p' + uid(), kind: d.kind, series: s.id, sis: d.date, setId: d.setId, title: title || d.title, opens: t, free: d.free !== false, ...readMeta(d), mins: d.mins || 0, questions: fresh ? copyQs(set) : structuredClone(d.questions), stats: {}, at: Date.now() }); }
      C.saveMain(); return { id: s.id, n: src.length };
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
  function adopt() { // every published test belongs to a series; tests from before there were several get one of their own kind
    for (const d of papers()) if (!d.series || !access.get(d.series)) { delete d.series; d.series = access.home(d.kind, metaOf(d.questions, d).paper); dDirty.add(d.date); }
    access.upgrade(); C.saveMain(); poke();
  }
  adopt();
  return {
    triesIn: (id) => papers().filter((d) => d.series === id).reduce((n, d) => n + tries(d.date), 0), dropTests: (id) => papers().filter((d) => d.series === id).forEach((d) => ops.dailyDelete({ date: d.date })),
    testsIn: (id) => papers().filter((d) => d.series === id).length, where: (d) => (isDaily(d) ? 'Daily Test' : access.nameOf(d.series)),
    days: () => [...days.values()], isOut, streak: (id) => streak(id), past, replay, timeline, hasRec, watchable, stale, KINDS, flush, api, ops, tick, nudgeFor, bank, report, refresh, home, analyse, history, item, dayBoard, WHY, CONF, istDay,
    markOf: (id, key) => work(id).m[key] || null,
    drop(id) { works.delete(id); wDirty.delete(id); stale(); fs.rmSync(path.join(WORK, id + '.json'), { force: true }); },
    renamed: () => stale(),
    dump: () => ({ daily: Object.fromEntries(days), work: Object.fromEntries(works) }),
    restore(b) {
      let n = 0;
      for (const [k, d] of Object.entries(b.daily || {})) if ((isDate(k) || (PAPER.test(k) && d && Object.hasOwn(KINDS, d.kind) && Number(d.opens))) && !days.has(k) && d && Array.isArray(d.questions)) { days.set(k, { date: k, ...(isDate(k) ? {} : { kind: d.kind, opens: Number(d.opens), free: d.free !== false, series: str(d.series, 40), ...(d.sis ? { sis: str(d.sis, 40) } : {}), ...readMeta(d) }), setId: d.setId || null, title: str(d.title, 150), mins: Math.round(num(d.mins, 0, 600, 0)), questions: d.questions.map(C.cleanQuestion), stats: d.stats || {}, at: d.at || Date.now() }); dDirty.add(k); n++; }
      for (const [k, w] of Object.entries(b.work || {})) if (/^[gt][\w-]{4,60}$/.test(k) && !works.has(k) && w && w.a && w.m && Array.isArray(w.n)) { works.set(k, w); wDirty.add(k); }
      if (Array.isArray(b.posts) && !db.posts.length) db.posts = b.posts;
      newWhy(); adopt(); stale(); return n;
    },
  };
};
module.exports.istDay = istDay;
