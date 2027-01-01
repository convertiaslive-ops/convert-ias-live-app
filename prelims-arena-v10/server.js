'use strict';
// Prelims Arena, by Convert IAS. One Node process, one dependency (ws), data in a JSON file.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');
const { verifyGoogle } = require('./accounts.js');

const PORT = Number(process.env.PORT) || 3000;
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const IMG = path.join(DATA, 'images');
const DB_FILE = path.join(DATA, 'db.json');
const PUB = path.join(__dirname, 'public');
const GRACE = 700; // ms: accept answers that were in flight when time ran out
const MAX_STUDENTS = 1000;

fs.mkdirSync(IMG, { recursive: true });
const uid = (n = 9) => crypto.randomBytes(n).toString('base64url');
const now = () => Date.now();
const str = (v, max) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);
const num = (v, lo, hi, d) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const fail = (m) => { const e = new Error(m); e.user = true; throw e; };

/* ---------- storage ---------- */
let db;
if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
else db = { secret: uid(32), sets: [require('./sample.js')], sessions: [] };
if (!process.env.ADMIN_PASSWORD && !db.password) db.password = uid(7);
const PASSWORD = process.env.ADMIN_PASSWORD || db.password;

// Settings and tests live in db.json; each class has its own file, so an answer
// only rewrites the class it belongs to, however many old classes there are.
const SESS = path.join(DATA, 'classes');
fs.mkdirSync(SESS, { recursive: true });
const sessFile = (id) => path.join(SESS, id + '.json');
db.sessions = db.sessions || []; // older versions kept classes inside db.json
const migrate = [...db.sessions];
for (const f of fs.readdirSync(SESS)) if (f.endsWith('.json')) {
  try { const s = JSON.parse(fs.readFileSync(path.join(SESS, f), 'utf8')); db.sessions = db.sessions.filter((x) => x.id !== s.id); db.sessions.push(s); }
  catch (e) { console.error('Skipped a damaged class file:', f, e.message); }
}
const USERS = path.join(DATA, 'students.json');
db.users = fs.existsSync(USERS) ? JSON.parse(fs.readFileSync(USERS, 'utf8')) : {};
const SUBJECTS = ['Polity', 'History', 'Art and Culture', 'Geography', 'Economy', 'Environment', 'Science and Technology', 'Current Affairs', 'International Relations', 'CSAT'];
function cleanConf(o) {
  o = o || {}; const d = o.defaults || {};
  const id = str(o.clientId, 200).trim();
  if (id && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) fail('That is not a Google client ID. It ends with .apps.googleusercontent.com');
  const subjects = [...new Set((Array.isArray(o.subjects) ? o.subjects : SUBJECTS).map((x) => str(x, 60).trim()).filter(Boolean))].slice(0, 40);
  const sub = o.sub || {}, link = httpsUrl(sub.link); if (str(sub.link, 1000).trim() && !link) fail('Check the subscribe link. It should look like https://example.com');
  return { clientId: id, sub: { text: str(sub.text, 600).trim(), link, button: str(sub.button, 40).trim() }, subjects: subjects.length ? subjects : SUBJECTS, defaults: { time: Math.round(num(d.time, 0, 3600, 60)), marks: num(d.marks, 0, 100, 2), neg: num(d.neg, 0, 100, 0.66) } };
}
db.conf = cleanConf(db.conf);
const clientId = () => db.conf.clientId || process.env.GOOGLE_CLIENT_ID || '';
function write(f, o) { fs.writeFileSync(f + '.tmp', JSON.stringify(o)); fs.renameSync(f + '.tmp', f); }
let D = null, BK = null; // the question bank, and daily tests and notebooks, set up below
let saveTimer = null, mainDirty = false, usersDirty = false;
const sessDirty = new Set();
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  for (const s of [...sessDirty]) { if (db.sessions.includes(s)) write(sessFile(s.id), s); sessDirty.delete(s); }
  if (mainDirty) { const { sessions, users, ...main } = db; write(DB_FILE, main); mainDirty = false; }
  if (usersDirty) { write(USERS, db.users); usersDirty = false; }
  if (BK) BK.flush();
  if (D) D.flush();
}
function save(s) {
  if (s) sessDirty.add(s); else mainDirty = true;
  if (!saveTimer) saveTimer = setTimeout(trySave, 500);
}
const saveUsers = () => { usersDirty = true; if (!saveTimer) saveTimer = setTimeout(trySave, 500); };
function trySave() {
  try { saveNow(); } catch (e) { console.error('Could not save data, trying again:', e.message); saveTimer = setTimeout(trySave, 3000); }
}
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { saveNow(); } catch (e) { console.error(e.message); } process.exit(0); });
migrate.forEach((s) => sessDirty.add(s)); mainDirty = true; saveNow();

/* ---------- teacher sign-in ---------- */
const KEY = crypto.createHash('sha256').update(db.secret + '|' + PASSWORD).digest();
const sign = (exp) => exp + '.' + crypto.createHmac('sha256', KEY).update(String(exp)).digest('base64url');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const T = require('./staff.js')({ db, uid, str, fail, saveMain: () => save(),
  drop: (id) => { for (const c of wss.clients) if (c.who && c.who.id === id) c.close(); },
  orphan: (id) => { for (const s of db.sessions) if (s.teacher === id) { s.teacher = null; save(s); } } });
const MASTER = { id: 'admin', role: 'admin', name: 'Master admin' };
function whoIs(req) { // the master admin, a team member, or nobody
  const m = /(?:^|;\s*)mcq_admin=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const exp = Number(m[1].split('.')[0]);
  return exp > now() && same(m[1], sign(exp)) ? MASTER : T.fromCookie(m[1]);
}
const A = require('./access.js')({ db, str, fail, uid, saveMain: () => save(), testsIn: (id) => D.testsIn(id), triesIn: (id) => D.triesIn(id), dropTests: (id) => D.dropTests(id), moved: () => D.stale() });
const owns = (who, s) => who.role === 'admin' || (who.role === 'teacher' && s.teacher === who.id);
/* ---------- student sign-in ---------- */
const UKEY = crypto.createHash('sha256').update(db.secret + '|student').digest();
const DAYS = 90;
const signU = (id, exp) => { const b = id + '.' + exp; return b + '.' + crypto.createHmac('sha256', UKEY).update(b).digest('base64url'); };
function userOf(req) {
  const m = /(?:^|;\s*)mcq_user=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const p = m[1].split('.');
  if (p.length !== 3 || !(Number(p[1]) > now()) || !same(m[1], signU(p[0], p[1]))) return null;
  if (p[0][0] === 't' && clientId()) return null; // practice accounts stop working once Google sign-in is on
  return Object.hasOwn(db.users, p[0]) ? db.users[p[0]] : null;
}
function signIn(req, res, id, info) {
  let u = Object.hasOwn(db.users, id) ? db.users[id] : null;
  if (u && u.blocked) return json(res, 403, { error: 'Your account has been blocked by your teacher.' });
  const fresh = !u;
  if (!u) u = db.users[id] = { id, name: str(info.name, 60).replace(/\s+/g, ' ').trim(), phone: '', year: '', createdAt: now() };
  u.email = str(info.email, 200); u.photo = info.photo || ''; u.lastSeen = now();
  saveUsers(); if (fresh) pushBank();
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  json(res, 200, { ok: true, fresh }, { 'Set-Cookie': `mcq_user=${signU(id, now() + DAYS * 864e5)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure}` });
}
const tries = new Map();
const ipOf = (req) => { const f = String(req.headers['x-forwarded-for'] || '').split(','); return f[0].trim() || req.socket.remoteAddress; };

/* ---------- data shapes ---------- */
function httpsUrl(v) { v = str(v, 1000).trim(); if (!v) return ''; if (!/^[a-z]+:\/\//i.test(v)) v = 'https://' + v; try { const u = new URL(v.replace(/^http:/i, 'https:')); return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : ''; } catch { return ''; } }
const okId = (v) => typeof v === 'string' && /^[\w-]{4,40}$/.test(v);
const imgOk = (v) => (/^\/img\/[a-f0-9]{40}\.(png|jpg|webp|gif)$/.test(v) ? v : '');
function cleanQuestion(q) {
  q = q || {};
  const options = (Array.isArray(q.options) ? q.options : []).slice(0, 6).map((o) => str(o, 2000));
  while (options.length < 2) options.push('');
  const c = Number.isInteger(q.correct) && q.correct >= 0 && q.correct < options.length ? q.correct : null;
  return {
    id: okId(q.id) ? q.id : uid(), bid: okId(q.bid) ? q.bid : '', tags: [...new Set((Array.isArray(q.tags) ? q.tags : []).map((x) => str(x, 40).replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 12), text: str(q.text, 8000), image: imgOk(q.image), options, correct: c,
    subject: str(q.subject, 60).trim(), kind: q.kind === 's' || q.kind === 'c' ? q.kind : '', source: httpsUrl(q.source), check: str(q.check, 200),
    solution: str(q.solution, 8000), solutionImage: imgOk(q.solutionImage),
    time: Math.round(num(q.time, 0, 3600, 60)), marks: num(q.marks, 0, 100, db.conf.defaults.marks), neg: num(q.neg, 0, 100, db.conf.defaults.neg),
  };
}
const cleanSet = (s) => ({ id: okId(s.id) ? s.id : uid(), title: str(s.title, 200).trim() || 'Untitled test', updatedAt: now(), questions: (Array.isArray(s.questions) ? s.questions : []).slice(0, 500).map(cleanQuestion) });

function cleanVideo(url, embed) {
  url = str(url, 1000).trim();
  if (!url) return { url: '', embed: false };
  if (!/^[a-z]+:\/\//i.test(url)) url = 'https://' + url;
  let u; try { u = new URL(url); } catch { fail('That class link does not look right. Paste the full link, like https://meet.google.com/abc-defg-hij'); }
  if (u.protocol !== 'https:') fail('The class link must start with https://');
  const host = u.hostname.replace(/^www\./, '');
  if (host === 'meet.google.com' || /(^|\.)zoom\.us$/.test(host)) return { url: u.href, embed: false }; // both refuse to load inside other sites
  let yt = null;
  if (host === 'youtu.be') yt = u.pathname.slice(1);
  else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) yt = u.searchParams.get('v') || (/^\/(?:live|embed|video|shorts)\/([\w-]+)/.exec(u.pathname) || [])[1];
  if (yt !== null) {
    if (!/^[\w-]{11}$/.test(yt || '')) fail('That is a YouTube channel or page, not one live stream. Open your stream, press Share and paste that link.');
    return { url: 'https://www.youtube.com/watch?v=' + yt, embed: !!embed, yt: true, src: `https://www.youtube.com/embed/${yt}?autoplay=1&playsinline=1&rel=0` };
  }
  return { url: u.href, embed: !!embed };
}
const cleanSettings = (o, b = {}) => {
  const r = { autoReveal: false, autoClose: false, allowChange: true, locked: false, doubts: true, listed: true, ...b };
  for (const k of Object.keys(r)) if (typeof (o || {})[k] === 'boolean') r[k] = o[k];
  return r;
};

function upgrade(s) { // classes saved by an earlier version
  s.doubts = Array.isArray(s.doubts) ? s.doubts : []; s.settings = cleanSettings(null, s.settings);
  try { s.video = cleanVideo(s.video.url, s.video.embed); } catch { s.video = { url: '', embed: false }; }
}
const ytId = (url) => { const v = cleanVideo(url, true); return v.yt ? v.url.slice(-11) : fail('Paste the YouTube link of the recording.'); };
const S = (id) => db.sessions.find((s) => s.id === id) || fail('That class no longer exists.');
const setOf = (s) => db.sets.find((x) => x.id === s.setId) || { id: null, title: '', questions: [] };
const cur = (s) => (s.cur ? s.rounds.find((r) => r.id === s.cur) : null) || null;
const ready = (q) => q.options.filter((o) => o.trim()).length === q.options.length && q.correct !== null && !!(q.text.trim() || q.image);

function newCode() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  for (;;) {
    const c = Array.from({ length: 6 }, () => A[crypto.randomInt(A.length)]).join('');
    if (!db.sessions.some((s) => s.code === c)) return c;
  }
}

/* ---------- scoring ---------- */
const scored = (s) => s.rounds.filter((r) => !r.void && r.status === 'revealed' && r.q.correct !== null);
function board(s) {
  const rounds = scored(s);
  const rows = Object.values(s.students).filter((x) => !x.removed).map((st) => {
    let score = 0, right = 0, wrong = 0, ms = 0;
    for (const r of rounds) {
      const a = r.answers[st.id];
      if (!a) continue;
      if (a.choice === r.q.correct) { score += r.q.marks; right++; ms += a.ms; } else { score -= r.q.neg; wrong++; }
    }
    return { id: st.id, name: st.name, roll: st.roll, score: Math.round(score * 100) / 100, right, wrong, skipped: rounds.length - right - wrong, ms };
  });
  rows.sort((a, b) => b.score - a.score || b.right - a.right || a.ms - b.ms || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { const p = rows[i - 1]; r.rank = p && p.score === r.score && p.right === r.right && p.ms === r.ms ? p.rank : i + 1; });
  return rows;
}
// An ended class no longer changes, so its ranking is worked out once.
const boards = new WeakMap();
function finalBoard(s) {
  if (!s.ended) return board(s);
  if (!boards.has(s)) boards.set(s, board(s));
  return boards.get(s);
}
const keyOf = (s, r) => 'L:' + s.id + ':' + r.id;
const reviewOf = (s, id) => { const out = []; for (const h of D.history(id, 'live', s.id)) out.push(D.item(h)); return out; };
const canLive = (u, s) => s.free !== false || A.may(u, 'live');
const joined = (s, uidv) => Object.hasOwn(s.students, uidv) && !s.students[uidv].removed;
const counts = (r) => { const c = r.q.options.map(() => 0); for (const a of Object.values(r.answers)) c[a.choice]++; return c; };

/* ---------- live connections ---------- */
const students = new Map(); // session id -> Map(student id -> Set(ws))
const watchers = new Set(); // teacher control rooms and presentation screens
const timers = new Map();
const send = (ws, m) => { if (ws.readyState === 1) ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
const online = (s, id) => !!(students.get(s.id) && students.get(s.id).get(id));

const remaining = (r) => (r.status === 'paused' ? r.left : r.endsAt == null ? null : Math.max(0, r.endsAt - now()));

// Everything a student or the shared screen may see. The answer key and solution
// are only added once the teacher reveals them.
function publicRound(s, r) {
  if (!r) return null;
  const rev = r.status === 'revealed';
  const o = {
    id: r.id, n: s.rounds.filter((x) => !x.void).indexOf(r) + 1, status: r.status, remaining: remaining(r), duration: r.duration,
    q: { text: r.q.text, image: r.q.image, options: r.q.options, marks: r.q.marks, neg: r.q.neg, subject: r.q.subject },
  };
  if (rev) { o.correct = r.q.correct; o.counts = counts(r); o.hasSolution = !!(r.q.solution || r.q.solutionImage); }
  if (rev && r.showSolution) { o.solution = r.q.solution; o.solutionImage = r.q.solutionImage; o.source = r.q.source || ''; }
  return o;
}
function publicState(s, rows) {
  const st = { t: 'state', title: s.title, code: s.code, phase: s.ended ? 'ended' : s.view, allowChange: s.settings.allowChange, doubts: s.settings.doubts, asked: scored(s).length };
  if (st.phase === 'question') st.round = publicRound(s, cur(s));
  if (st.phase === 'board' || st.phase === 'ended') st.board = rows.slice(0, 10).map(({ name, score, right, rank }) => ({ name, score, right, rank }));
  return st;
}
function studentState(s, id, base, rows) {
  const me = rows.find((r) => r.id === id);
  const st = { ...base, video: s.video, me: { name: s.students[id].name, score: me ? me.score : 0, rank: me ? me.rank : null, of: rows.length, right: me ? me.right : 0, wrong: me ? me.wrong : 0 } };
  st.prog = s.rounds.filter((r) => !r.void).map((r) => { const a = r.answers[id]; return r.status !== 'revealed' || r.q.correct === null ? 'n' : !a ? 's' : a.choice === r.q.correct ? 'r' : 'w'; }).join('');
  if (base.round) {
    const r = cur(s), a = r.answers[id], k = keyOf(s, r);
    st.round = { ...base.round, mine: a ? a.choice : null, conf: a ? a.conf || null : null, sent: !!(a && a.sub), skipped: !!(r.skips && r.skips[id]) };
    if (r.status === 'revealed') { st.round.key = k; st.round.ms = a ? a.ms : null; st.round.mark = D.markOf(id, k); }
  }
  if (s.ended) st.review = reviewOf(s, id);
  return st;
}
function pushStudents(s) {
  const m = students.get(s.id);
  if (!m) return;
  const rows = board(s), base = publicState(s, rows);
  for (const [id, set] of m) { const j = JSON.stringify(studentState(s, id, base, rows)); for (const ws of set) send(ws, j); }
}
function presentState(s) {
  const st = publicState(s, board(s)), r = cur(s);
  const active = Object.values(s.students).filter((x) => !x.removed);
  st.t = 'present'; st.onlineCount = active.filter((x) => online(s, x.id)).length;
  if (st.round) st.round.answered = Object.keys(r.answers).length;
  st.next = nextAction(s);
  const d = s.doubts.find((x) => x.id === s.shownDoubt); if (d) st.doubt = { name: d.name, text: d.text };
  return st;
}
function liveState(s, teacher) {
  const r = cur(s), rows = board(s).map((x) => (teacher ? { ...x, roll: '' } : x)), set = setOf(s); // teachers see names, not emails
  return {
    t: 'live', id: s.id, title: s.title, code: s.code, setId: s.setId, setTitle: set.title, video: s.video, settings: s.settings,
    view: s.view, ended: !!s.ended, nextTime: s.nextTime, next: nextAction(s), doubts: s.doubts.filter((d) => !d.done), shownDoubt: s.shownDoubt || null,
    round: r && { ...publicRound(s, r), qid: r.q.id, correct: r.q.correct, solution: r.q.solution, solutionImage: r.q.solutionImage, showSolution: !!r.showSolution, counts: counts(r) },
    listed: s.settings.listed, startsAt: s.startsAt || null, teacher: s.teacher || null, free: s.free !== false, rec: teacher || !s.ended ? null : recState(s), removed: Object.values(s.students).filter((x) => x.removed).map((x) => ({ id: x.id, name: x.name })),
    students: rows.map((x) => ({ ...x, online: online(s, x.id), answer: r && r.answers[x.id] ? r.answers[x.id] : null })),
    queue: set.questions.map((q) => {
      const done = [...s.rounds].reverse().find((x) => !x.void && x.q.id === q.id);
      const c = done && counts(done);
      return { id: q.id, text: q.text, image: !!q.image, time: q.time, ready: ready(q), asked: !!done, pct: done && done.status === 'revealed' && done.q.correct !== null ? pct(c[done.q.correct], c.reduce((a, b) => a + b, 0)) : null };
    }),
  };
}
// The admin's view of a recording: each question in the order the teacher sent it, and its place in the video.
const recState = (s) => ({ yt: s.rec ? s.rec.yt : '', on: !!s.rec && s.rec.on !== false, set: Object.keys((s.rec && s.rec.marks) || {}), rounds: D.timeline(s).map(({ r, at }) => ({ id: r.id, at, text: r.q.text, image: !!r.q.image })) });
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

const dirty = new Map();
function pushWatchers(s) { // batched, so a hundred answers in a second do not become a hundred redraws
  if (dirty.has(s.id)) return;
  dirty.set(s.id, setTimeout(() => {
    dirty.delete(s.id);
    if (!db.sessions.includes(s)) return;
    let live, mine, pres;
    for (const ws of watchers) if (ws.sid === s.id) send(ws, ws.role === 'present' ? (pres = pres || JSON.stringify(presentState(s))) : ws.who.role === 'teacher' ? (mine = mine || JSON.stringify(liveState(s, true))) : (live = live || JSON.stringify(liveState(s))));
  }, 120));
}
const changed = (s) => { boards.delete(s); save(s); pushStudents(s); pushWatchers(s); };
const sessRow = (s) => ({ id: s.id, code: s.code, title: s.title, setId: s.setId, setTitle: setOf(s).title, teacher: s.teacher || null, video: !!s.video.url, free: s.free !== false, rec: D.hasRec(s), count: setOf(s).questions.length, createdAt: s.createdAt, startsAt: s.startsAt || null, ended: !!s.ended, students: Object.values(s.students).filter((x) => !x.removed).length, asked: s.rounds.filter((r) => !r.void).length });
const newestFirst = (l) => [...l].sort((a, b) => b.createdAt - a.createdAt).map(sessRow);
// What each role's portal is told. Anything not listed for a role never leaves the server.
function bank(who = MASTER) {
  const me = { t: 'bank', role: who.role, me: who.name }, conf = { subjects: db.conf.subjects, defaults: db.conf.defaults };
  if (who.role === 'teacher') return { ...me, conf, sets: [], daily: [], papers: [], posts: [], sessions: newestFirst(db.sessions.filter((s) => s.teacher === who.id)) };
  if (who.role === 'editor') return { ...me, ...D.bank(), posts: [], conf, sets: setRows(), qCount: BK.size(), sessions: [] };
  return {
    ...me, ...D.bank(), qCount: BK.size(), access: A.list(), staff: T.list(), sets: setRows(), conf: { ...db.conf, envClientId: !db.conf.clientId && !!process.env.GOOGLE_CLIENT_ID }, userCount: Object.keys(db.users).length, sessions: newestFirst(db.sessions),
  };
}
const setRows = () => db.sets.map((x) => ({ id: x.id, title: x.title, updatedAt: x.updatedAt, by: x.by || '', count: x.questions.length, bad: x.questions.filter((q) => !ready(q) || q.check).length }));
const pushBank = () => { const made = new Map(); for (const ws of watchers) if (ws.role === 'admin') { const k = ws.who.role === 'teacher' ? ws.who.id : ws.who.role; if (!made.has(k)) made.set(k, JSON.stringify(bank(ws.who))); send(ws, made.get(k)); } };

/* ---------- running a question ---------- */
function arm(s) {
  clearTimeout(timers.get(s.id)); timers.delete(s.id);
  const r = cur(s);
  if (!r || s.ended || r.status !== 'open' || r.endsAt == null) return;
  timers.set(s.id, setTimeout(() => { if (cur(s) === r && r.status === 'open') { closeRound(s, r); changed(s); } }, Math.max(0, r.endsAt - now()) + GRACE));
}
function closeRound(s, r) {
  r.status = 'closed'; r.endsAt = null; r.closedAt = now();
  if (s.settings.autoReveal && r.q.correct !== null) { r.status = 'revealed'; r.revealedAt = r.revealedAt || now(); }
  arm(s);
}
function nextQuestion(s) {
  const qs = setOf(s).questions, live = s.rounds.filter((r) => !r.void);
  const asked = new Set(live.map((r) => r.q.id));
  let from = -1;
  for (const r of live) { const i = qs.findIndex((q) => q.id === r.q.id); if (i >= 0) from = i; }
  const left = (q) => !asked.has(q.id) && ready(q);
  return qs.slice(from + 1).find(left) || qs.find(left) || null;
}
function nextAction(s) {
  if (s.ended) return null;
  const r = cur(s);
  if (r && (r.status === 'open' || r.status === 'paused')) return { op: 'close' };
  if (r && r.status === 'closed') return r.q.correct === null ? { op: 'key' } : { op: 'reveal' };
  if (r && !r.showSolution && (r.q.solution || r.q.solutionImage)) return { op: 'solution' };
  const q = nextQuestion(s);
  if (q) return { op: 'launch', qid: q.id, n: setOf(s).questions.indexOf(q) + 1, time: s.nextTime == null ? q.time : s.nextTime };
  return r && s.view !== 'board' ? { op: 'board' } : null;
}

const when = (v) => { const n = Number(v); return v && Number.isFinite(n) && n > 1.5e12 && n < 4e12 ? n : null; };
function removeUser(id) { // removes the person; anonymous answers stay so class results still add up
  const u = Object.hasOwn(db.users, id) ? db.users[id] : fail('That student was not found.');
  for (const c of wss.clients) if (c.user === u) { send(c, { t: 'gone', msg: 'This account has been removed.' }); c.close(); }
  delete db.users[id]; saveUsers(); D.drop(id);
  for (const s of db.sessions) if (Object.hasOwn(s.students, id)) {
    const nid = 'x' + uid(), st = s.students[id];
    delete s.students[id]; s.students[nid] = { id: nid, name: 'Deleted student', roll: '', joinedAt: st.joinedAt, ...(st.removed ? { removed: true } : {}) };
    for (const r of s.rounds) if (r.answers[id]) { r.answers[nid] = r.answers[id]; delete r.answers[id]; }
    s.doubts = s.doubts.filter((d) => d.sid !== id); changed(s);
  }
}
function refreshAll(set) { // a changed subject or static/current mark also reaches classes already held, so analysis is right
  D.refresh(set); const by = new Map(set.questions.map((q) => [q.id, q]));
  for (const s of db.sessions) if (s.setId === set.id) { let ch = false; for (const r of s.rounds) { const q = by.get(r.q.id); if (q && (r.q.kind !== q.kind || r.q.subject !== q.subject)) { r.q.kind = q.kind; r.q.subject = q.subject; ch = true; } } if (ch) save(s); }
}
const teacherId = (v) => { const p = v && T.get(v); return p && p.role === 'teacher' ? p.id : null; };
const needLive = (s) => { if (s.ended) fail('This class has ended. Reopen it to ask more questions.'); return s; };
const needRound = (s) => cur(needLive(s)) || fail('No question is on screen yet.');
const ops = {
  saveSet(m, ws) {
    const set = cleanSet(m.set || {}), i = db.sets.findIndex((x) => x.id === set.id), old = db.sets[i];
    // Two people editing one test: the later save must not wipe out the earlier one.
    if (old && m.base && old.updatedAt !== m.base && !(m.tok && old.tok === m.tok)) fail('CHANGED:' + (old.by || 'Someone else'));
    if (old && set.updatedAt <= old.updatedAt) set.updatedAt = old.updatedAt + 1;
    set.by = ws.who.name; set.tok = str(m.tok, 40);
    const got = BK.learn(set, old);
    if (i >= 0) db.sets[i] = set; else db.sets.unshift(set);
    refreshAll(set); save(); pushBank();
    for (const s of db.sessions) if (s.setId === set.id && !s.ended) pushWatchers(s);
    return { id: set.id, ...got, updatedAt: set.updatedAt };
  },
  getSet(m) { return db.sets.find((x) => x.id === m.id) || fail('That test no longer exists.'); },
  copySet(m, ws) { const a = ops.getSet(m), set = cleanSet({ title: a.title + ' (copy)', questions: a.questions.map(({ id, ...q }) => q) }); set.by = ws.who.name; BK.learn(set); db.sets.unshift(set); save(); pushBank(); return { id: set.id }; },
  deleteSet(m, ws) {
    if (ws.who.role !== 'admin' && (D.days().some((d) => d.setId === m.id) || db.sessions.some((s) => s.setId === m.id && !s.ended))) fail('This test is used in a daily test or a live class. Ask the master admin to delete it.');
    db.sets = db.sets.filter((x) => x.id !== m.id); save(); pushBank();
  },
  createSession(m) {
    const s = { id: uid(), code: newCode(), free: m.free !== false, teacher: teacherId(m.teacher), title: str(m.title, 200).trim() || 'Live class', setId: db.sets.some((x) => x.id === m.setId) ? m.setId : null, video: cleanVideo(m.url, m.embed), startsAt: when(m.startsAt), createdAt: now(), ended: null, view: 'lobby', cur: null, nextTime: null, students: {}, rounds: [], doubts: [], settings: cleanSettings(m.settings) };
    db.sessions.push(s); save(s); pushBank();
    return { id: s.id };
  },
  updateSession(m, ws) {
    const s = S(m.id);
    if (ws.who.role !== 'admin') { const { title, setId, teacher, free, ...x } = m; m = x; } // the master admin decides these
    if ('teacher' in m) {
      s.teacher = teacherId(m.teacher);
      for (const w of watchers) if (w.sid === s.id && !owns(w.who, s)) w.close();
    }
    if (typeof m.free === 'boolean') s.free = m.free;
    if ('title' in m) s.title = str(m.title, 200).trim() || s.title;
    if ('url' in m) s.video = cleanVideo(m.url, m.embed);
    if ('startsAt' in m) { const x = when(m.startsAt); if (x !== s.startsAt) s.told = false; s.startsAt = x; }
    if ('setId' in m && db.sets.some((x) => x.id === m.setId)) s.setId = m.setId;
    if (m.settings) s.settings = cleanSettings(m.settings, s.settings);
    changed(s); pushBank();
  },
  setRec(m) { // the recording of a class that is over
    const s = S(m.id); if (!s.ended) fail('End the class first, then add its recording.');
    if ('url' in m) { if (!str(m.url, 1000).trim()) s.rec = null; else { const yt = ytId(m.url); s.rec = { ...(s.rec && s.rec.yt === yt ? s.rec : { marks: {} }), yt, on: true }; } }
    if (m.round) {
      if (!s.rec) fail('Add the YouTube link first.'); if (!s.rounds.some((r) => r.id === m.round)) fail('That question was not found.');
      if (m.at === null) delete s.rec.marks[m.round]; else { const at = num(m.at, 0, 86400, null); if (at === null) fail('Enter the time like 12:35.'); s.rec.marks[m.round] = Math.round(at * 10) / 10; }
    }
    if (typeof m.on === 'boolean' && s.rec) s.rec.on = m.on;
    save(s); pushWatchers(s); pushBank();
  },
  deleteSession(m) {
    const s = S(m.id); if (BK) BK.keepUse('live', s.id);
    clearTimeout(timers.get(s.id));
    db.sessions = db.sessions.filter((x) => x !== s);
    for (const set of (students.get(s.id) || new Map()).values()) for (const ws of set) { send(ws, { t: 'gone', msg: 'This class has been closed.' }); ws.close(); }
    fs.rmSync(sessFile(s.id), { force: true }); pushBank();
  },
  end(m) { const s = S(m.id), r = cur(s); if (r && (r.status === 'open' || r.status === 'paused')) { r.status = 'closed'; r.endsAt = null; r.closedAt = now(); } s.ended = now(); arm(s); changed(s); pushBank(); },
  reopen(m) { const s = S(m.id); s.ended = null; s.view = cur(s) ? 'question' : 'lobby'; changed(s); pushBank(); },
  watch(m, ws) { const s = S(m.id); ws.sid = s.id; send(ws, ws.role === 'present' ? presentState(s) : liveState(s, ws.who.role === 'teacher')); },

  launch(m) {
    const s = needLive(S(m.id)), old = cur(s);
    if (old && (old.status === 'open' || old.status === 'paused') && !m.force) fail('Close the current question first.');
    let q;
    if (m.quick) {
      const n = num(m.quick.count, 2, 6, 4);
      q = cleanQuestion({ text: m.quick.text, options: Array.from({ length: n }, (_, i) => 'Option ' + 'ABCDEF'[i]), correct: m.quick.correct, time: m.quick.time, subject: m.quick.subject, marks: m.quick.marks, neg: m.quick.neg });
      if (!q.text.trim()) q.text = 'Answer the question your teacher is showing in the class.';
    } else {
      q = setOf(s).questions.find((x) => x.id === m.qid) || fail('That question is not in this test any more.');
      if (!ready(q)) fail('This question needs its text, all options and a correct answer before you can send it.');
      q = JSON.parse(JSON.stringify(q));
      for (const r of s.rounds) if (r.q.id === q.id) r.void = true; // asking again replaces the first attempt
    }
    if (old && old.status !== 'revealed') { if (Object.keys(old.answers).length === 0) old.void = true; else { if (old.status !== 'closed') old.closedAt = now(); old.status = 'closed'; } old.endsAt = null; }
    const d = m.quick ? q.time : s.nextTime == null ? q.time : s.nextTime;
    s.nextTime = null;
    const r = { id: uid(), q, startedAt: now(), duration: d ? d * 1000 : null, endsAt: d ? now() + d * 1000 : null, pausedMs: 0, status: 'open', answers: {}, skips: {}, showSolution: false };
    s.rounds.push(r); s.cur = r.id; s.view = 'question';
    arm(s); changed(s); pushBank();
  },
  addTime(m) {
    const s = S(m.id), r = needRound(s), add = num(m.sec, -600, 3600, 0) * 1000;
    if (r.status === 'open' && r.endsAt != null) r.endsAt = Math.max(now(), r.endsAt + add);
    else if (r.status === 'paused' && r.left != null) r.left = Math.max(0, r.left + add);
    else if (r.status === 'closed' && add > 0) { r.status = 'open'; r.endsAt = now() + add; r.duration = add; s.view = 'question'; }
    else fail('Time can only be changed before the answer is shown.');
    if (r.duration != null) r.duration = Math.max(r.duration, remaining(r) || 0);
    arm(s); changed(s);
  },
  pause(m) { const s = S(m.id), r = needRound(s); if (r.status !== 'open') fail('The question is not running.'); r.left = remaining(r); r.status = 'paused'; r.pausedAt = now(); arm(s); changed(s); },
  resume(m) { const s = S(m.id), r = needRound(s); if (r.status !== 'paused') fail('The question is not paused.'); r.pausedMs += now() - r.pausedAt; r.endsAt = r.left == null ? null : now() + r.left; r.status = 'open'; arm(s); changed(s); },
  close(m) { const s = S(m.id), r = needRound(s); if (r.status !== 'open' && r.status !== 'paused') fail('This question is already closed.'); closeRound(s, r); changed(s); },
  key(m) {
    const s = S(m.id), r = needRound(s);
    if (!Number.isInteger(m.correct) || !(m.correct in r.q.options)) fail('Pick one of the options.');
    r.q.correct = m.correct; changed(s);
  },
  reveal(m) {
    const s = S(m.id), r = needRound(s);
    if (r.q.correct === null) fail('Mark the correct option first.');
    if (r.status !== 'closed' && r.status !== 'revealed') r.closedAt = now();
    r.status = 'revealed'; r.endsAt = null; r.revealedAt = r.revealedAt || now(); s.view = 'question'; arm(s); changed(s);
  },
  solution(m) { const s = S(m.id), r = needRound(s); if (r.status !== 'revealed') fail('Show the answer first.'); r.showSolution = m.on !== false; if (r.showSolution) r.solAt = r.solAt || now(); s.view = 'question'; changed(s); },
  board(m) { const s = needLive(S(m.id)), r = cur(s); if (r && (r.status === 'open' || r.status === 'paused')) fail('Close the current question first.'); s.view = m.on === false ? (r ? 'question' : 'lobby') : 'board'; changed(s); },
  nextTime(m) { const s = S(m.id); s.nextTime = m.sec == null ? null : Math.round(num(m.sec, 0, 3600, 60)); save(s); pushWatchers(s); },
  advance(m) {
    const s = S(m.id), a = nextAction(s);
    if (m.expect && (!a || a.op !== m.expect || (a.op === 'launch' && a.qid !== m.qid))) return; // a double click, or another device got there first
    if (!a) fail('That was the last question.');
    if (a.op === 'key') fail('Mark the correct option in the control room first.');
    ops[a.op]({ id: s.id, qid: a.qid });
  },
  doubtDone(m) { const s = S(m.id), d = s.doubts.find((x) => x.id === m.doubt); if (d) d.done = true; if (s.shownDoubt === m.doubt) s.shownDoubt = null; save(s); pushWatchers(s); },
  doubtShow(m) { const s = S(m.id); s.shownDoubt = m.doubt && s.doubts.some((x) => x.id === m.doubt) ? m.doubt : null; save(s); pushWatchers(s); },
  unkick(m) { const s = S(m.id), st = s.students[m.student]; if (st) delete st.removed; changed(s); },
  saveConf(m) { db.conf = cleanConf({ ...db.conf, ...m.conf }); save(); pushBank(); },
  blockUser(m) {
    const u = Object.hasOwn(db.users, m.student) ? db.users[m.student] : fail('That student was not found.');
    u.blocked = !!m.on; saveUsers();
    if (u.blocked) for (const c of wss.clients) if (c.user === u) { send(c, { t: 'gone', msg: 'Your account has been blocked by your teacher.' }); c.close(); }
  },
  deleteUser(m) { removeUser(m.student); pushBank(); },
  kick(m) {
    const s = S(m.id), st = s.students[m.student] || fail('That student has already left.');
    st.removed = true;
    const set = students.get(s.id) && students.get(s.id).get(st.id);
    if (set) for (const ws of [...set]) { send(ws, { t: 'gone', msg: 'Your teacher removed you from this class.' }); ws.close(); }
    changed(s);
  },
};

D = require('./daily.js')({ DATA, db, write, uid, str, num, fail, imgOk, httpsUrl, scored, joined, ready, finalBoard, cleanQuestion, access: A, keepUse: (k, id) => BK && BK.keepUse(k, id), poke: () => { if (!saveTimer) saveTimer = setTimeout(trySave, 500); }, saveMain: save, saveClass: save });
setInterval(() => D.tick().catch((e) => console.error('Reminders:', e.message)), Number(process.env.TICK_MS) || 30000).unref();
for (const [k, f] of Object.entries(D.ops)) ops[k] = (m) => { const o = f(m); pushBank(); return o; };
BK = require('./bank.js')({ DATA, db, write, uid, str, fail, cleanQuestion, ready, days: D.days, isOut: D.isOut, where: D.where, refresh: refreshAll, poke: () => { if (!saveTimer) saveTimer = setTimeout(trySave, 500); }, saveMain: () => save() });
for (const [k, f] of Object.entries(BK.ops)) ops[k] = (m, ws) => { const o = f(m, ws.who.name); if (!['bankFind', 'setUses'].includes(k)) pushBank(); return o; };
for (const [k, f] of Object.entries(A.ops)) ops[k] = (m) => { const o = f(m); pushBank(); return o; };
for (const [k, f] of Object.entries(T.ops)) ops[k] = async (m) => { const o = await f(m); pushBank(); return o; };
const removeDay = ops.dailyDelete;
ops.dailyDelete = (m, ws) => { if (ws.who.role !== 'admin' && [...D.bank().daily, ...D.bank().papers].some((x) => (x.date || x.id) === m.date && x.tries)) fail('Students have already taken this test. Ask the master admin to remove it.'); return removeDay(m); };
// Every request from a control room passes here: is this role allowed, and is it their class?
async function run(ws, m) {
  const who = ws.who;
  if (who.role !== 'admin' && T.get(who.id) !== who) fail('Sign in again.');
  if (!T.may(who, m.op) || (ws.role === 'present' && !['watch', 'advance'].includes(m.op))) fail('Your login does not allow this.');
  if (who.role === 'teacher' && !owns(who, S(m.id))) fail('This class is not assigned to you.');
  return ops[m.op](m, ws);
}

/* ---------- student messages ---------- */
function settle(s, r, st) {
  save(s);
  const a = r.answers[st.id];
  for (const w of students.get(s.id).get(st.id)) send(w, { t: 'saved', round: r.id, choice: a ? a.choice : null, conf: a ? a.conf || null : null, sent: !!(a && a.sub), skipped: !!r.skips[st.id] });
  pushWatchers(s);
  if (s.settings.autoClose && [...students.get(s.id).keys()].every((id) => (r.answers[id] && r.answers[id].sub) || r.skips[id])) { closeRound(s, r); changed(s); }
}
function attach(ws, s, st) {
  detach(ws);
  if (!students.has(s.id)) students.set(s.id, new Map());
  const m = students.get(s.id);
  if (!m.has(st.id)) m.set(st.id, new Set());
  m.get(st.id).add(ws);
  ws.s = s; ws.st = st;
}
function detach(ws) {
  if (!ws.st) return;
  const m = students.get(ws.s.id), set = m && m.get(ws.st.id);
  if (set) { set.delete(ws); if (!set.size) m.delete(ws.st.id); }
  const s = ws.s; ws.s = ws.st = null;
  pushWatchers(s);
}
const sOps = {
  join(ws, m) {
    const u = ws.user;
    if (!u) return send(ws, { t: 'login' });
    if (u.blocked) return send(ws, { t: 'gone', msg: 'Your account has been blocked by your teacher.' });
    const s = db.sessions.find((x) => x.code === str(m.code, 12).toUpperCase());
    if (!s) return send(ws, { t: 'nofind' });
    let st = Object.hasOwn(s.students, u.id) ? s.students[u.id] : null;
    if (st && st.removed) return send(ws, { t: 'gone', msg: 'Your teacher removed you from this class.' });
    if (!st && s.ended && D.hasRec(s)) return send(ws, { t: 'gone', msg: 'This class is over. You can watch the recording and answer the same questions as they come up.', replay: s.id });
    if (!canLive(u, s) && !s.ended) return send(ws, { t: 'gone', locked: true, msg: 'This live test is part of Prelims Arena Plus.' });
    if (!st) {
      if (s.ended) return send(ws, { t: 'gone', msg: 'This class has already ended.' });
      if (s.settings.locked) return send(ws, { t: 'gone', msg: 'Your teacher has closed entry to this class. Ask them to let you in, then reload this page.' });
      if (Object.keys(s.students).length >= MAX_STUDENTS) return send(ws, { t: 'gone', msg: 'This class is full.' });
      st = s.students[u.id] = { id: u.id, joinedAt: now() };
    }
    st.name = u.name; st.roll = u.email;
    u.lastSeen = now(); saveUsers(); save(s);
    attach(ws, s, st);
    const rows = s.ended ? finalBoard(s) : board(s);
    send(ws, studentState(s, st.id, publicState(s, rows), rows));
    pushWatchers(s);
  },
  doubt(ws, m) {
    const s = ws.s, st = ws.st, text = str(m.text, 300).trim();
    if (!st || st.removed || !text) return;
    const mine = s.doubts.filter((d) => d.sid === st.id), last = mine[mine.length - 1];
    const no = !s.settings.doubts || s.ended ? 'Your teacher is not taking doubts right now.' : last && now() - last.at < 5000 ? 'Wait a few seconds before sending another.' : mine.filter((d) => !d.done).length >= 5 ? 'Your teacher still has 5 doubts from you. Wait for those first.' : mine.length >= 50 ? 'You have reached the limit for this class.' : '';
    if (no) return send(ws, { t: 'doubtno', msg: no });
    s.doubts.push({ id: uid(), sid: st.id, name: st.name, text, at: now(), done: false });
    save(s); send(ws, { t: 'doubtok' }); pushWatchers(s);
  },
  answer(ws, m) {
    const s = ws.s, st = ws.st;
    if (!st || st.removed) return;
    const r = cur(s), no = (msg) => { send(ws, { t: 'refused', round: m.round, msg }); };
    if (s.ended || !r || r.id !== m.round) return no('That question is over.');
    if (r.status === 'paused') return no('Your teacher has paused this question.');
    if (r.status !== 'open' || (r.endsAt != null && now() > r.endsAt + GRACE)) return no('Time is up. This answer was not counted.');
    if (!Number.isInteger(m.choice) || !(m.choice in r.q.options)) return;
    const old = r.answers[st.id]; r.skips = r.skips || {};
    if (old && old.sub && !s.settings.allowChange && old.choice !== m.choice) return no('Your answer is already submitted for this question.');
    // A tapped option is kept at once, so it still counts if time runs out before Submit
    const a = r.answers[st.id] = { choice: m.choice, ms: old && old.choice === m.choice ? old.ms : Math.max(0, now() - r.startedAt - r.pausedMs) };
    if (m.conf === 'guess') a.conf = 'guess';
    if (m.sub || (old && old.sub && old.choice === m.choice)) a.sub = true;
    delete r.skips[st.id];
    settle(s, r, st);
  },
  skip(ws, m) {
    const s = ws.s, st = ws.st, r = s && cur(s);
    if (!st || st.removed || !r || r.id !== m.round || r.status !== 'open' || s.ended) return;
    if (r.answers[st.id] && r.answers[st.id].sub && !s.settings.allowChange) return;
    delete r.answers[st.id]; (r.skips = r.skips || {})[st.id] = 1;
    settle(s, r, st);
  },
};

/* ---------- http ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const HEAD = {
  'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups', 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client https://www.youtube.com; worker-src 'self'; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: blob: https://*.googleusercontent.com; connect-src 'self' ws: wss: https://accounts.google.com/gsi/; frame-src https:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const json = (res, code, o, h = {}) => {
  let b = JSON.stringify(o); const gz = res.gz && b.length > 1500;
  if (gz) b = zlib.gzipSync(b, { level: 4 });
  res.writeHead(code, { ...HEAD, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(gz ? { 'Content-Encoding': 'gzip' } : {}), ...h }); res.end(b);
};
const zipped = new Map();
function file(res, f, cache) {
  const gz = res.gz && /\.(m?js|css|html)$/.test(f) && f.startsWith(PUB);
  fs.readFile(f, (e, b) => {
    if (e) { res.writeHead(404, { ...HEAD, 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { ...HEAD, 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': cache || 'no-cache', Vary: 'Accept-Encoding', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
    if (gz) { if (!zipped.has(f)) zipped.set(f, zlib.gzipSync(b)); b = zipped.get(f); }
    res.end(b);
  });
}
const body = (req, max) => new Promise((ok, no) => {
  const parts = []; let n = 0;
  req.on('data', (c) => { n += c.length; if (n > max) { no(Object.assign(new Error('That file is too large.'), { user: true })); req.destroy(); } else parts.push(c); });
  req.on('end', () => ok(Buffer.concat(parts))); req.on('error', no);
});
function sniff(b) {
  if (b.length < 12) return null;
  if (b.readUInt32BE(0) === 0x89504e47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b.toString('latin1', 0, 4) === 'GIF8') return 'gif';
  return null;
}
function storeImage(b) {
  const ext = sniff(b) || fail('Use a PNG, JPG, WebP or GIF picture.');
  const name = crypto.createHmac('sha256', db.secret).update(b).digest('hex').slice(0, 40) + '.' + ext;
  fs.writeFileSync(path.join(IMG, name), b);
  return '/img/' + name;
}
const cell = (v) => { if (typeof v === 'number') return String(v); v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
function csv(s) {
  const rounds = scored(s), L = (i) => 'ABCDEF'[i];
  const out = [['Rank', 'Name', 'Email', 'Score', 'Right', 'Wrong', 'Not answered', ...rounds.map((_, i) => 'Q' + (i + 1))]];
  out.push(['', 'Answer key', '', '', '', '', '', ...rounds.map((r) => L(r.q.correct))]);
  for (const x of board(s)) out.push([x.rank, x.name, x.roll, x.score, x.right, x.wrong, x.skipped, ...rounds.map((r) => (r.answers[x.id] ? L(r.answers[x.id].choice) : ''))]);
  return '\ufeff' + out.map((r) => r.map(cell).join(',')).join('\r\n');
}
function report(s) {
  return { id: s.id, title: s.title, code: s.code, createdAt: s.createdAt, board: board(s), questions: scored(s).map((r) => { const a = Object.values(r.answers); return { q: r.q, counts: counts(r), avg: a.length ? Math.round(a.reduce((t, x) => t + x.ms, 0) / a.length) : null }; }) };
}

const server = http.createServer(async (req, res) => {
  res.gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (req.method === 'GET') {
      if (p === '/healthz') return json(res, 200, { ok: true });
      if (/^\/(?:|analysis|analytics(?:\/[\w-]{1,40})?|progress|tests|daily|series(?:\/[\w-]{1,40})?|mock|live|ranks|notebook|revise|mistakes|profile|test\/[\w-]{9,20}|replay\/[\w-]{1,40}|c\/[\w-]{1,12}|review\/[\w-]{1,40})$/.test(p)) return file(res, path.join(PUB, 'student.html'));
      if (p === '/admin' || p === '/teacher' || p === '/team') return file(res, path.join(PUB, 'admin.html'));
      if (/^\/present\/[\w-]+$/.test(p)) return file(res, path.join(PUB, 'present.html'));
      if (imgOk(p)) return file(res, path.join(IMG, p.slice(5)), 'private, max-age=31536000, immutable');
      if (p === '/api/config') return json(res, 200, { clientId: clientId(), sub: db.conf.sub });
      if (p.startsWith('/api/my/')) {
        const u = userOf(req);
        if (!u) return json(res, 401, { error: 'Sign in first.' });
        if (u.blocked) return json(res, 403, { error: 'Your account has been blocked by your teacher.' });
        const me = { id: u.id, name: u.name, email: u.email, photo: u.photo, phone: u.phone, year: u.year, state: u.state || '', asked: !!u.asked };
        const open = () => db.sessions.filter((s) => !s.ended && (s.settings.listed || joined(s, u.id)) && !(s.students[u.id] || {}).removed && (!s.settings.locked || joined(s, u.id)))
          .map((s) => ({ code: s.code, title: s.title, free: s.free !== false, locked: !canLive(u, s), startsAt: s.startsAt || null, live: s.view !== 'lobby', soon: !s.startsAt || s.startsAt < now() + 6e5, online: students.has(s.id) ? students.get(s.id).size : 0 }))
          .sort((a, b) => b.live - a.live || b.soon - a.soon || (a.startsAt || 0) - (b.startsAt || 0));
        if (p === '/api/my/now') return json(res, 200, { me, open: open().slice(0, 5) });
        if (p === '/api/my/home') return json(res, 200, { me, open: open().slice(0, 5), ...D.home(u) });
        if (p === '/api/my/live') return json(res, 200, { me, open: open().slice(0, 50), access: A.may(u, 'live'), sub: db.conf.sub, past: D.past(u) });
        if (p === '/api/my/analysis') { const src = new URL(req.url, 'http://x').searchParams.get('src'); return json(res, 200, { me, streak: D.streak(u.id), ...D.analyse(u.id, src, true) }); }
        const mine = D.api(p, u, null, new URL(req.url, 'http://x').searchParams); if (mine) return json(res, 200, { me, ...mine });
        const rv = /^\/api\/my\/review\/([\w-]+)$/.exec(p);
        if (rv) { const s = db.sessions.find((x) => x.id === rv[1]); return s && s.ended && joined(s, u.id) ? json(res, 200, { me, title: s.title, at: s.createdAt, items: reviewOf(s, u.id), rec: D.hasRec(s) ? s.id : null }) : json(res, 404, { error: 'That class was not found, or it has not ended yet.' }); }
        return json(res, 404, { error: 'Not found' });
      }
      if (p.startsWith('/api/')) {
        const who = whoIs(req), no = () => json(res, 403, { error: 'Your login does not allow this.' });
        if (!who) return json(res, 401, { error: 'Sign in first.' });
        if (p === '/api/me') return json(res, 200, { ok: true, role: who.role });
        let m = /^\/api\/report\/([\w-]+?)(\.csv)?$/.exec(p);
        if (m) {
          const s = S(m[1]);
          if (!owns(who, s) || (m[2] && who.role !== 'admin')) return no();
          if (who.role !== 'admin') { const x = report(s); return json(res, 200, { ...x, board: x.board.map((r) => ({ ...r, id: '', roll: '' })) }); }
          if (!m[2]) return json(res, 200, report(s));
          res.writeHead(200, { ...HEAD, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="results-${s.code}.csv"` });
          return res.end(csv(s));
        }
        const eday = who.role === 'editor' && /^\/api\/daily\/([\w-]{9,20})$/.exec(p); // how each question did, without student names
        if (eday) { const x = D.report(eday[1]); return json(res, 200, { ...x, board: x.board.map((r) => ({ score: r.score })), late: [] }); }
        if (who.role !== 'admin') return no(); // everything below holds student details
        if (p === '/api/students' || p === '/api/students.csv') {
          const rows = Object.values(db.users).map((u) => { const a = D.analyse(u.id), c = a.classes; return { id: u.id, name: u.name, email: u.email, photo: u.photo, phone: u.phone, year: u.year, createdAt: u.createdAt, lastSeen: u.lastSeen, blocked: !!u.blocked, state: u.state || '', classes: c.filter((x) => x.src === 'live').length, tests: c.filter((x) => x.src !== 'live').length, streak: D.streak(u.id).cur, score: a.total.score, max: a.total.max, attempted: a.total.attempted, accuracy: a.total.accuracy, weak: (a.subjects.filter((x) => x.attempted >= 5).sort((x, y) => x.accuracy - y.accuracy)[0] || {}).name || '' }; });
          if (p === '/api/students') return json(res, 200, { students: rows });
          res.writeHead(200, { ...HEAD, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="students.csv"' });
          const d = (t) => new Date(t + 198e5).toISOString().slice(0, 10); // dates in Indian time
          return res.end('\ufeff' + [['Name', 'Email', 'Phone', 'Attempt year', 'State', 'Joined on', 'Last seen', 'Live classes', 'Tests', 'Streak', 'Score', 'Out of', 'Attempted', 'Accuracy %', 'Weakest subject'], ...rows.map((x) => [x.name, x.email, x.phone, x.year, x.state, d(x.createdAt), d(x.lastSeen), x.classes, x.tests, x.streak, x.score, x.max, x.attempted, x.accuracy == null ? '' : x.accuracy, x.weak])].map((r) => r.map(cell).join(',')).join('\r\n'));
        }
        const su = /^\/api\/students\/([\w-]+)$/.exec(p);
        if (su) { const u = Object.hasOwn(db.users, su[1]) && db.users[su[1]]; return u ? json(res, 200, { me: u, ...D.analyse(u.id) }) : json(res, 404, { error: 'That student was not found.' }); }
        const dr = /^\/api\/daily\/([\w-]{9,20})(\.csv)?$/.exec(p);
        if (dr) {
          const x = D.report(dr[1]);
          if (!dr[2]) return json(res, 200, x);
          res.writeHead(200, { ...HEAD, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="daily-${dr[1]}.csv"` });
          return res.end('\ufeff' + [['Rank', 'Name', 'Email', 'Score', 'Right', 'Wrong', 'Seconds'], ...x.board.map((r) => [r.rank, r.name, r.email, r.score, r.right, r.wrong, Math.round(r.ms / 1000)])].map((r) => r.map(cell).join(',')).join('\r\n'));
        }
        if (p === '/api/backup') {
          const images = {};
          for (const f of fs.readdirSync(IMG)) images['/img/' + f] = fs.readFileSync(path.join(IMG, f)).toString('base64');
          return json(res, 200, { kind: 'live-mcq-backup', sets: db.sets, questions: BK.dump(), staff: db.staff, access: db.access, series: db.series, sessions: db.sessions, users: db.users, conf: db.conf, posts: db.posts, ...D.dump(), images }, { 'Content-Disposition': `attachment; filename="prelims-arena-backup-${new Date().toISOString().slice(0, 10)}.json"` });
        }
        return json(res, 404, { error: 'Not found' });
      }
      const f = path.normalize(path.join(PUB, p));
      if (!f.startsWith(PUB + path.sep)) return json(res, 404, {});
      return file(res, f, p.startsWith('/vendor/') ? 'public, max-age=604800' : 'no-cache');
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'Not allowed' });
    if (p === '/api/login') {
      const ip = ipOf(req), t = tries.get(ip) || { n: 0, at: now() };
      if (now() - t.at > 600000) { t.n = 0; t.at = now(); }
      if (t.n >= 10) return json(res, 429, { error: 'Too many wrong passwords. Try again in 10 minutes.' });
      const b = JSON.parse((await body(req, 2000)).toString() || '{}');
      const login = str(b.login, 60).trim(), p2 = login ? await T.check(login, str(b.password, 500)) : null;
      if (login ? !p2 : !same(str(b.password, 500), PASSWORD)) {
        t.n++; tries.set(ip, t);
        await new Promise((r) => setTimeout(r, 400));
        return json(res, 401, { error: login ? 'That user ID or password is not right.' : 'That password is not right.' });
      }
      tries.delete(ip); if (p2) { p2.lastSeen = now(); save(); }
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      return json(res, 200, { ok: true }, { 'Set-Cookie': `mcq_admin=${p2 ? T.cookie(p2, now() + T.DAYS * 864e5) : sign(now() + 14 * 864e5)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=1209600${secure}` });
    }
    if (p === '/api/auth/google' || p === '/api/auth/practice' || p.startsWith('/api/my/')) {
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 400, { error: 'Bad request' });
      const b = JSON.parse((await body(req, 60000)).toString() || '{}');
      if (p === '/api/my/logout') return json(res, 200, { ok: true }, { 'Set-Cookie': 'mcq_user=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
      if (p === '/api/auth/google') {
        if (!clientId()) return json(res, 400, { error: 'Google sign-in is not set up yet.' });
        let g; try { g = await verifyGoogle(b.credential, clientId()); } catch (e) { console.error(e.message); return json(res, 502, { error: 'Could not reach Google. Try again in a moment.' }); }
        return g ? signIn(req, res, 'g' + g.sub, g) : json(res, 401, { error: 'Google could not confirm this sign-in. Try again.' });
      }
      if (p === '/api/auth/practice') { // only until a Google client ID is saved
        if (clientId()) return json(res, 403, { error: 'Sign in with Google.' });
        const email = str(b.email, 200).trim().toLowerCase(), name = str(b.name, 60).trim();
        if (!name || !/^\S+@\S+\.\S+$/.test(email)) return json(res, 400, { error: 'Enter your name and a valid email.' });
        return signIn(req, res, 't' + crypto.createHash('sha256').update(email).digest('hex').slice(0, 24), { name, email });
      }
      const u = userOf(req);
      if (!u) return json(res, 401, { error: 'Sign in first.' });
      if (u.blocked) return json(res, 403, { error: 'Your account has been blocked by your teacher.' });
      if (p === '/api/my/delete') { removeUser(u.id); pushBank(); return json(res, 200, { ok: true }, { 'Set-Cookie': 'mcq_user=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' }); }
      if (p !== '/api/my/profile') { const o = D.api(p, u, b); return o ? json(res, 200, o) : json(res, 404, { error: 'Not found' }); }
      const name = str(b.name, 60).replace(/\s+/g, ' ').trim(), phone = str(b.phone, 20).trim(), year = str(b.year, 4).trim();
      if (!name) fail('Enter your name.');
      if (phone && !/^\+?[\d\s-]{8,18}$/.test(phone)) fail('That phone number does not look right.');
      if (year && !/^20\d\d$/.test(year)) fail('Enter the year as four digits, like 2027.');
      if (!u.asked && !b.ok) fail('Tick the box to agree before continuing.');
      Object.assign(u, { name, phone, year, state: str(b.state, 60).trim(), asked: true }); saveUsers(); D.renamed();
      return json(res, 200, { ok: true });
    }
    const who = whoIs(req);
    if (!who) return json(res, 401, { error: 'Sign in first.' });
    if (p === '/api/logout') return json(res, 200, { ok: true }, { 'Set-Cookie': 'mcq_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' });
    if (who.role === 'teacher') return json(res, 403, { error: 'Your login does not allow this.' });
    if (p === '/api/image') return json(res, 200, { url: storeImage(await body(req, 6e6)) });
    if (who.role !== 'admin') return json(res, 403, { error: 'Your login does not allow this.' });
    if (p === '/api/restore') {
      let b; try { b = JSON.parse((await body(req, 2e8)).toString()); } catch (e) { if (e.user) throw e; fail('That is not a backup file from this portal.'); }
      if (!b || b.kind !== 'live-mcq-backup' || !Array.isArray(b.sets)) fail('That is not a backup file from this portal.');
      for (const [k, v] of Object.entries(b.images || {})) if (imgOk(k)) { const buf = Buffer.from(String(v), 'base64'); if (sniff(buf)) fs.writeFileSync(path.join(IMG, k.slice(5)), buf); }
      const sets = b.sets.map(cleanSet);
      db.sets = [...sets, ...db.sets.filter((x) => !sets.some((y) => y.id === x.id))];
      const okS = (Array.isArray(b.sessions) ? b.sessions : []).filter((s) => s && okId(s.id) && s.code && s.students && Array.isArray(s.rounds) && s.settings && s.video && !db.sessions.some((x) => x.id === s.id || x.code === s.code));
      okS.forEach(upgrade); db.sessions.push(...okS); okS.forEach((s) => save(s)); save();
      if (b.users && typeof b.users === 'object') for (const [k, v] of Object.entries(b.users)) if (/^[gt][\w-]{4,60}$/.test(k) && v && v.id === k && !Object.hasOwn(db.users, k)) db.users[k] = { id: k, name: str(v.name, 60), email: str(v.email, 200), photo: str(v.photo, 500), phone: str(v.phone, 20), year: str(v.year, 4), state: str(v.state, 60), createdAt: Number(v.createdAt) || now(), lastSeen: Number(v.lastSeen) || now(), asked: !!v.asked, blocked: !!v.blocked };
      if (b.conf && !db.conf.clientId) try { db.conf = cleanConf(b.conf); } catch {}
      T.restore(b.staff); A.restore(b.access, b.series);
      const nd = D.restore(b); BK.restore(b.questions); usersDirty = true; mainDirty = true; saveNow(); pushBank();
      return json(res, 200, { sets: sets.length, sessions: okS.length, daily: nd });
    }
    json(res, 404, { error: 'Not found' });
  } catch (e) {
    if (!e.user && !(e instanceof URIError) && !(e instanceof SyntaxError)) console.error(e);
    if (!res.headersSent) json(res, e.locked ? 403 : e.user ? 400 : 500, { ...(e.locked ? { locked: e.locked } : {}), error: e.user ? e.message : 'Something went wrong. Try again.' });
  }
});

/* ---------- websockets ---------- */
const wss = new WebSocketServer({ noServer: true, maxPayload: 8e6 });
server.on('upgrade', (req, sock, head) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname !== '/ws') return sock.destroy();
  const role = u.searchParams.get('role');
  const who = role ? whoIs(req) : null;
  if (role && !who) { sock.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return sock.destroy(); }
  wss.handleUpgrade(req, sock, head, (ws) => {
    ws.role = role === 'admin' || role === 'present' ? role : 'student';
    ws.who = who; ws.user = ws.role === 'student' ? userOf(req) : null;
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    if (ws.role !== 'student') { watchers.add(ws); if (ws.role === 'admin') send(ws, bank(who)); }
    ws.on('close', () => { watchers.delete(ws); detach(ws); });
    ws.on('message', (raw) => {
      ws.alive = true;
      if (ws.role === 'student' && raw.length > 4096) return ws.close();
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hb') return send(ws, { t: 'hb' });
      if (ws.role === 'student') { if (Object.hasOwn(sOps, m.t)) sOps[m.t](ws, m); return; }
      if (!Object.hasOwn(ops, m.op)) return;
      run(ws, m).then((o) => send(ws, { t: 'ok', rid: m.rid, data: o || null })).catch((e) => { if (!e.user) console.error(e); send(ws, { t: 'fail', rid: m.rid, msg: e.user ? e.message : 'Something went wrong. Try again.' }); });
    });
  });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 25000).unref();

for (const s of db.sessions) upgrade(s);
for (const s of db.sessions) arm(s); // pick up a running question after a restart
server.listen(PORT, () => {
  console.log(`\nPrelims Arena is running\n  Students: http://localhost:${PORT}/\n  Admin:    http://localhost:${PORT}/admin`);
  if (!process.env.ADMIN_PASSWORD) console.log(`  Admin password: ${PASSWORD}`);
  console.log('');
});
