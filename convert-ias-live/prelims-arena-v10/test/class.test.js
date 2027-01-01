'use strict';
// Plays a whole class against a real server: teacher, students, timer, secrecy, scoring, restart.
const test = require('node:test'), assert = require('node:assert'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), WebSocket = require('ws');
const parse = require('../public/parse.js').parseQuestions, http = require('http'), crypto = require('crypto');
const J = { 'content-type': 'application/json' };
const practice = async (name) => (await fetch(B + '/api/auth/practice', { method: 'POST', headers: J, body: JSON.stringify({ name, email: name.toLowerCase() + '@x.in' }) })).headers.get('set-cookie').split(';')[0];
const PORT = 4571, B = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcq-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let proc, cookie;
async function boot() { proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATA_DIR: dir, ADMIN_PASSWORD: 'secret-pw', GOOGLE_CERTS_URL: 'http://localhost:4572/' }, stdio: 'inherit' }); for (let i = 0; i < 50; i++) { try { await fetch(B + '/healthz'); return; } catch { await sleep(100); } } throw new Error('no start'); }
const halt = () => new Promise((r) => { proc.on('exit', r); proc.kill('SIGTERM'); });
function client(role, uc) {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws${role ? '?role=' + role : ''}`, { headers: uc ? { cookie: uc } : role && cookie ? { cookie } : {} }), c = { ws, all: [], last: {} }; let n = 0; const p = new Map();
  ws.on('message', (d) => { const m = JSON.parse(d); c.all.push(String(d)); c.last[m.t] = m; if (p.has(m.rid)) p.get(m.rid)(m); });
  c.send = (m) => ws.send(JSON.stringify(m)); c.call = (op, m) => new Promise((r) => { p.set(++n, r); c.send({ op, rid: n, ...m }); });
  c.ready = new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); }); return c;
}
test('a full class', async (t) => {
  await boot(); t.after(() => proc.kill());
  assert.equal((await fetch(B + '/api/backup')).status, 401);
  assert.equal((await fetch(B + '/api/login', { method: 'POST', body: '{"password":"nope"}' })).status, 401);
  await assert.rejects(client('admin').ready, 'control room needs sign-in');
  cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0];
  for (const p of ['/../server.js', '/%2e%2e/server.js', '/..%2fdata/db.json']) assert.equal((await fetch(B + p)).status, 404);

  const a = client('admin'); await a.ready;
  const q = (id, correct, time) => ({ id, text: id, options: ['w', 'x', 'y', 'z'], correct, time, marks: 4, neg: 1, solution: 'SECRET-SOLUTION', subject: 'Polity' });
  const set = (await a.call('saveSet', { set: { title: 'T', questions: [q('ques1', 2, 60), q('ques2', 0, 1), q('ques3', null, 30), q('ques4', 1, 60)] } })).data.id;
  const two = [await a.call('saveSet', { set: { title: 'N', questions: [{ text: 'a' }, { text: 'b' }] } }), await a.call('saveSet', { set: { title: 'N' } })].map((x) => x.data.id); assert.ok(two[0] && two[0] !== two[1] && two[0] !== 'undefined'); const qs = (await a.call('getSet', { id: two[0] })).data.questions; assert.notEqual(qs[0].id, qs[1].id); for (const x of two) await a.call('deleteSet', { id: x });
  assert.equal((await a.call('createSession', { title: 'C', setId: set, url: 'javascript:alert(1)' })).t, 'fail');
  const id = (await a.call('createSession', { title: 'C', setId: set, url: 'meet.google.com/abc-defg-hij', embed: true })).data.id;
  await a.call('watch', { id }); await sleep(50);
  const code = a.last.live.code; assert.deepEqual(a.last.live.video, { url: 'https://meet.google.com/abc-defg-hij', embed: false });
  const anon = client(); await anon.ready; anon.send({ t: 'join', code }); await sleep(80); assert.ok(anon.last.login && !anon.last.state); anon.ws.terminate();
  const uc = {}; const st = []; for (const n of ['Asha', 'Ravi', 'Meena']) { uc[n] = await practice(n); const c = client(null, uc[n]); await c.ready; c.send({ t: 'join', code }); st.push(c); }
  const pr = client('present'); await pr.ready; await pr.call('watch', { id }); await sleep(250);
  assert.equal(a.last.live.students.filter((x) => x.online).length, 3);
  st[0].send({ op: 'reveal', id, t: 'reveal' }); st[0].send({ t: 'constructor' }); // a student cannot use teacher commands

  // doubts reach only the teacher, until put on the class screen
  st[0].send({ t: 'doubt', text: 'Why km/h?' }); st[0].send({ t: 'doubt', text: 'again' }); await sleep(250);
  assert.equal(a.last.live.doubts.length, 1); assert.ok(st[0].last.doubtok && st[0].last.doubtno); assert.ok(!pr.last.present.doubt);
  await a.call('doubtShow', { id, doubt: a.last.live.doubts[0].id }); await sleep(200); assert.equal(pr.last.present.doubt.text, 'Why km/h?');
  await a.call('doubtDone', { id, doubt: a.last.live.doubts[0].id }); await sleep(200); assert.ok(!pr.last.present.doubt); assert.ok(!st[1].all.some((m) => m.includes('Why km/h')));
  for (const u of ['https://youtu.be/dQw4w9WgXcQ?si=x', 'https://www.youtube.com/live/dQw4w9WgXcQ?feature=share', 'https://studio.youtube.com/video/dQw4w9WgXcQ/livestreaming', 'youtube.com/watch?v=dQw4w9WgXcQ']) { await a.call('updateSession', { id, url: u, embed: true }); await sleep(180); assert.equal(a.last.live.video.src.slice(0, 41), 'https://www.youtube.com/embed/dQw4w9WgXcQ'); }
  assert.equal((await a.call('updateSession', { id, url: 'https://youtube.com/@mychannel/live', embed: true })).t, 'fail');

  await a.call('advance', { id }); await sleep(200);
  const r1 = st[0].last.state.round; assert.equal(r1.status, 'open'); assert.ok(r1.remaining > 58000);
  st[0].send({ t: 'answer', round: r1.id, choice: 1 }); await sleep(50);
  st[0].send({ t: 'answer', round: r1.id, choice: 2 }); st[1].send({ t: 'answer', round: r1.id, choice: 0 }); st[2].send({ t: 'answer', round: r1.id, choice: 9 }); await sleep(250);
  assert.equal(st[0].last.saved.choice, 2); assert.deepEqual(a.last.live.round.counts, [1, 0, 1, 0]); assert.equal(pr.last.present.round.answered, 2);
  await a.call('pause', { id }); await sleep(100); st[2].send({ t: 'answer', round: r1.id, choice: 2 }); await sleep(100); assert.match(st[2].last.refused.msg, /paused/);
  const left = st[0].last.state.round.remaining; await sleep(300); await a.call('resume', { id }); await a.call('addTime', { id, sec: 10 }); await sleep(100);
  assert.ok(Math.abs(st[0].last.state.round.remaining - left - 10000) < 300, 'pause holds the clock and +10 adds ten seconds');
  await a.call('advance', { id, expect: 'close' }); await a.call('advance', { id, expect: 'close' }); await sleep(200); // stop answers; the double click does nothing
  assert.equal(st[0].last.state.round.status, 'closed'); st[2].send({ t: 'answer', round: r1.id, choice: 2 }); await sleep(100); assert.match(st[2].last.refused.msg, /Time is up/);
  for (const c of [...st, pr]) for (const m of c.all) assert.ok(!/"correct"|SECRET|"counts"/.test(m), 'nothing leaks before the answer is shown');
  assert.equal(st[0].last.state.me.score, 0);
  await a.call('advance', { id }); await sleep(200);
  assert.equal(st[0].last.state.round.correct, 2); assert.ok(!st.some((c) => c.all.some((m) => m.includes('SECRET'))));
  assert.deepEqual(st.map((c) => c.last.state.me.score), [4, -1, 0]); assert.deepEqual(st.map((c) => c.last.state.me.rank), [1, 3, 2]);
  await a.call('advance', { id }); await sleep(150); assert.equal(st[0].last.state.round.solution, 'SECRET-SOLUTION');

  // question 2 runs out by itself after 1 second
  await a.call('advance', { id }); await sleep(100); const r2 = st[1].last.state.round; assert.equal(r2.n, 2); await sleep(2000); assert.equal(st[1].last.state.round.status, 'closed');
  assert.equal((await a.call('launch', { id, qid: 'ques3' })).t, 'fail', 'no answer key, not sendable');
  await a.call('reveal', { id }); await a.call('key', { id, correct: 3 }); await a.call('nextTime', { id, sec: 7 });
  await a.call('updateSession', { id, settings: { autoClose: true, autoReveal: true, allowChange: false } });
  await a.call('launch', { id, qid: 'ques4' }); await sleep(150); const r4 = st[0].last.state.round; assert.ok(r4.remaining <= 7000);
  // restart in the middle of a question
  await halt(); await boot(); const a2 = client('admin'); await a2.ready; await a2.call('watch', { id });
  const s2 = []; for (const n of ['Asha', 'Ravi', 'Meena']) { const d = client(null, uc[n]); await d.ready; d.send({ t: 'join', code }); s2.push(d); } await sleep(200);
  assert.equal(s2[0].last.state.round.id, r4.id); assert.equal(s2[0].last.state.round.status, 'open');
  s2[0].send({ t: 'answer', round: r4.id, choice: 1 }); await sleep(40); s2[0].send({ t: 'answer', round: r4.id, choice: 0, conf: 'guess', sub: true }); await sleep(80); s2[0].send({ t: 'answer', round: r4.id, choice: 1 }); await sleep(80); assert.match(s2[0].last.refused.msg, /already submitted/);
  s2[1].send({ t: 'answer', round: r4.id, choice: 1, sub: true }); s2[2].send({ t: 'answer', round: r4.id, choice: 1 }); await sleep(150); assert.equal(s2[2].last.state.round.status, 'open', 'waits for Submit'); s2[2].send({ t: 'answer', round: r4.id, choice: 1, sub: true }); await sleep(250);
  assert.equal(s2[1].last.state.round.status, 'revealed', 'closes and shows the answer once everyone has answered');
  assert.deepEqual(s2.map((c) => c.last.state.me.score), [3, 3, 4]);
  await a2.call('launch', { id, quick: { count: 4, time: 0, marks: 4, neg: 1, subject: 'Economy' } }); await sleep(150); const rq = s2[0].last.state.round; assert.equal(rq.remaining, null);
  s2[0].send({ t: 'answer', round: rq.id, choice: 3 }); await sleep(100); await a2.call('close', { id }); assert.equal((await a2.call('reveal', { id })).t, 'fail'); await a2.call('key', { id, correct: 3 }); await a2.call('reveal', { id }); await sleep(200);
  assert.equal(s2[0].last.state.me.score, 7);
  await a2.call('kick', { id, student: a2.last.live.students.find((x) => x.name === 'Ravi').id }); await sleep(100); assert.ok(s2[1].last.gone);
  await a2.call('updateSession', { id, settings: { locked: true } }); const late = client(null, await practice('Late')); await late.ready; late.send({ t: 'join', code }); await sleep(100); assert.match(late.last.gone.msg, /closed entry/);
  const back = client(null, uc.Ravi); await back.ready; back.send({ t: 'join', code }); await sleep(80); assert.match(back.last.gone.msg, /removed/); await a2.call('unkick', { id, student: a2.last.live.removed[0].id }); back.send({ t: 'join', code }); await sleep(300); assert.ok(back.last.state); await a2.call('kick', { id, student: a2.last.live.students.find((x) => x.name === 'Ravi').id }); back.ws.terminate();
  const my = async (n, p) => { const r = await fetch(B + '/api/my/' + p, { headers: n ? { cookie: uc[n] } : {} }); return { s: r.status, ...(await r.json()) }; };
  assert.equal((await my('Asha', 'review/' + id)).s, 404, 'no review before the class ends');
  await a2.call('end', { id }); await sleep(150); assert.equal(s2[0].last.state.review.length, 4);
  const csv = await (await fetch(`${B}/api/report/${id}.csv`, { headers: { cookie } })).text(); assert.match(csv, /1,"Asha","asha@x.in",7,2,1,1,"C","","A","D"/);
  const an = await my('Asha', 'analysis'); assert.deepEqual([an.total.score, an.total.right, an.total.wrong, an.total.skipped, an.total.accuracy], [7, 2, 1, 1, 67]);
  assert.deepEqual(an.subjects.map((x) => [x.name, x.asked, x.accuracy]), [['Polity', 3, 50], ['Economy', 1, 100]]); assert.equal(an.classes[0].rank, 1);
  assert.equal((await my('Asha', 'review/' + id)).items.length, 4); const nb = await my('Asha', 'notebook'); assert.equal(nb.items.length, 1); assert.equal(nb.items[0].conf, 'guess'); assert.deepEqual(an.conf, { guess: { right: 0, wrong: 1, marks: -1 } });
  assert.equal((await my(null, 'analysis')).s, 401); uc.Forged = uc.Asha.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')).replace(/=t./, '=tz'); assert.equal((await my('Forged', 'analysis')).s, 401);
  uc.Late = await practice('Late'); assert.equal((await my('Late', 'review/' + id)).s, 404, 'only those who attended');
  assert.equal((await fetch(B + '/api/students', { headers: { cookie: uc.Asha } })).status, 401, 'students cannot open admin data');
  const sts = (await (await fetch(B + '/api/students', { headers: { cookie } })).json()).students; assert.equal(sts.length, 4); assert.equal(sts.find((x) => x.name === 'Asha').accuracy, 67);
  await a2.call('blockUser', { student: sts.find((x) => x.name === 'Meena').id, on: true }); assert.equal((await my('Meena', 'home')).s, 403);
  await a2.call('deleteUser', { student: sts.find((x) => x.name === 'Meena').id }); assert.equal((await my('Meena', 'home')).s, 401); assert.ok(!(await (await fetch(B + '/api/backup', { headers: { cookie } })).text()).includes('meena@'));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const up = await (await fetch(B + '/api/image', { method: 'POST', body: png, headers: { cookie } })).json(); assert.equal((await fetch(B + up.url)).headers.get('content-type'), 'image/png');
  assert.equal((await fetch(B + '/api/image', { method: 'POST', body: '<svg onload=alert(1)></svg>', headers: { cookie } })).status, 400);
  const bk = await (await fetch(B + '/api/backup', { headers: { cookie } })).text(); await a2.call('deleteSession', { id }); await a2.call('deleteSet', { id: set });
  assert.deepEqual(await (await fetch(B + '/api/restore', { method: 'POST', body: bk, headers: { cookie } })).json(), { sets: 2, sessions: 1, daily: 0 });
  for (const c of [a2, ...s2, late, pr, a, ...st]) c.ws.terminate();
});
test('150 students answering at once', async (t) => {
  await sleep(300); await boot(); t.after(() => proc.kill()); const a = client('admin'); await a.ready;
  const id = (await a.call('createSession', { title: 'Big' })).data.id; await a.call('watch', { id }); await sleep(50); const code = a.last.live.code;
  const st = await Promise.all(Array.from({ length: 150 }, async (_, i) => { const c = client(null, await practice('S' + i)); await c.ready; c.send({ t: 'join', code }); return c; })); await sleep(400);
  await a.call('launch', { id, quick: { count: 4, time: 30, correct: 1 } }); await sleep(300); const t0 = Date.now(); let done = 0;
  await Promise.all(st.map((c, i) => new Promise((r) => { c.ws.on('message', (d) => { if (JSON.parse(d).t === 'saved') { done++; r(); } }); c.send({ t: 'answer', round: c.last.state.round.id, choice: i % 4 }); })));
  const ms = Date.now() - t0; console.log('150 answers saved in ' + ms + ' ms'); assert.equal(done, 150); assert.ok(ms < 2000); await sleep(300); assert.equal(a.last.live.round.counts.reduce((x, y) => x + y), 150);
  for (const c of [a, ...st]) c.ws.terminate();
});
test('pasted questions', () => {
  const d = { time: 60, marks: 4, neg: 1 };
  const r = parse('1. Capital of India?\nA) Mumbai\nB) New Delhi\nC) Kolkata\nD) Chennai\nAnswer: B\nSolution: Steps:\n1. first\n2. second\nTime: 30\n\n2) Which are true?\n1. one\n2. two\n(a) 1 only (b) 2 only (c) both (d) neither\nAns. (c)\nTime: 2 min\n\nQ3. Pick\na. x\nb. y\nKey - A', d);
  assert.equal(r.length, 3); assert.equal(r[0].correct, 1); assert.match(r[0].solution, /2\. second/); assert.deepEqual(r[1].options, ['1 only', '2 only', 'both', 'neither']); assert.match(r[1].text, /2\. two/); assert.equal(r[1].correct, 2); assert.equal(r[1].time, 120); assert.equal(r[2].correct, 0);
});

test('google sign-in', async (t) => {
  await sleep(300);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), bad = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const certs = http.createServer((q, r) => { r.setHeader('cache-control', 'max-age=1000'); r.end(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] })); }).listen(4572);
  await boot(); t.after(() => { proc.kill(); certs.close(); });
  const pc = await practice('Fake'), a = client('admin'); await a.ready; const id = '123-abc.apps.googleusercontent.com';
  assert.equal((await a.call('saveConf', { conf: { clientId: 'nonsense' } })).t, 'fail'); await a.call('saveConf', { conf: { clientId: id } });
  assert.equal((await fetch(B + '/api/my/home', { headers: { cookie: pc } })).status, 401, 'practice accounts stop working'); assert.equal((await fetch(B + '/api/auth/practice', { method: 'POST', headers: J, body: '{"name":"a","email":"a@b.c"}' })).status, 403);
  const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 600, base = { iss: 'https://accounts.google.com', aud: id, sub: '998', email: 'Asha@gmail.com', email_verified: true, name: 'Asha Rao', exp };
  const jwt = (c, k = privateKey, h = { alg: 'RS256', kid: 'k1' }) => { const b = e(h) + '.' + e(c); return b + '.' + crypto.sign('RSA-SHA256', Buffer.from(b), k).toString('base64url'); };
  const go = (credential) => fetch(B + '/api/auth/google', { method: 'POST', headers: J, body: JSON.stringify({ credential }) });
  for (const x of [jwt(base, bad), jwt({ ...base, aud: 'other' }), jwt({ ...base, exp: exp - 9999 }), jwt({ ...base, iss: 'evil' }), jwt({ ...base, email_verified: false }), e({ alg: 'none' }) + '.' + e(base) + '.', jwt(base).slice(0, -6) + 'AAAAAA', '', 'x.y.z']) assert.equal((await go(x)).status, 401);
  const ok = await go(jwt(base)); assert.equal(ok.status, 200); const c = ok.headers.get('set-cookie').split(';')[0], me = (await (await fetch(B + '/api/my/home', { headers: { cookie: c } })).json()).me; assert.equal(me.email, 'asha@gmail.com');
  await fetch(B + '/api/my/profile', { method: 'POST', headers: { ...J, cookie: c }, body: '{"name":"Asha R","phone":"+91 98765 43210","year":"2027","ok":true}' }); await go(jwt(base)); // signing in again keeps her details
  const again = (await (await fetch(B + '/api/my/home', { headers: { cookie: c } })).json()).me; assert.deepEqual([again.name, again.year], ['Asha R', '2027']); a.ws.terminate();
});

test('daily tests, notebook and reasons', async (t) => {
  await sleep(300); fs.rmSync(path.join(dir, 'db.json')); await boot(); t.after(() => proc.kill());
  cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0];
  const a = client('admin'); await a.ready; const D = require('../daily.js').istDay(), later = require('../daily.js').istDay(Date.now() + 864e5), before = require('../daily.js').istDay(Date.now() - 864e5);
  const q = (id, correct) => ({ id, text: id, options: ['w', 'x', 'y', 'z'], correct, time: 60, marks: 2, neg: 0.66, solution: 'HIDDEN one.\nPart two.', subject: 'Polity', source: 'pib.gov.in/x' }), qs = [q('qqq1', 0), q('qqq2', 1), q('qqq3', 2)];
  const set = (await a.call('saveSet', { set: { title: 'Day one', questions: qs } })).data.id, half = (await a.call('saveSet', { set: { title: 'Half', questions: [q('qqq9', null)] } })).data.id;
  assert.equal((await a.call('dailySave', { date: D, setId: half })).t, 'fail'); assert.equal((await a.call('dailySave', { date: '2026-13-40', setId: set })).t, 'fail');
  for (const d of [before, D, later]) assert.equal((await a.call('dailySave', { date: d, setId: set })).t, 'ok'); assert.equal((await a.call('dailySave', { date: D, setId: set })).t, 'fail', 'one test a day');
  const one = await practice('One'), two = await practice('Two');
  const get = async (c, p) => { const r = await fetch(B + '/api/my/' + p, { headers: { cookie: c } }); return { s: r.status, ...(await r.json()) }; }, put = async (c, p, b) => { const r = await fetch(B + '/api/my/' + p, { method: 'POST', headers: { ...J, cookie: c }, body: JSON.stringify(b) }); return { s: r.status, ...(await r.json()) }; };
  assert.equal((await get(one, 'test/' + later)).s, 400, 'tomorrow is closed'); const raw = JSON.stringify(await get(one, 'test/' + D)); assert.ok(!/HIDDEN|"correct"|pib/.test(raw), 'no answers before answering');
  assert.equal((await put(one, 'note', { key: 'D:' + D + ':qqq1', parts: ['x'] })).s, 400, 'no notes on unseen solutions');
  let x = await put(one, 'answer', { date: D, q: 'qqq1', choice: 0, conf: 'sure', ms: 5000 }); assert.equal(x.questions[0].correct, 0); assert.equal(x.questions[0].source, 'https://pib.gov.in/x'); assert.equal(x.questions.length, 1, 'only the answered question comes back');
  x = await put(one, 'answer', { date: D, q: 'qqq1', choice: 1, ms: 1 }); assert.equal(x.questions[0].mine, 0, 'first answer counts'); assert.equal((await put(one, 'answer', { date: D, q: 'qqq2', choice: 7 })).s, 400);
  await put(one, 'answer', { date: D, q: 'qqq2', choice: 3, conf: 'guess', ms: 70000 }); await put(one, 'answer', { date: D, q: 'qqq3', choice: null });
  assert.equal((await get(one, 'analysis')).total.asked, 0, 'unfinished tests are not analysed'); x = await put(one, 'finish', { date: D }); assert.deepEqual([x.result.score, x.result.skipped, x.result.rank], [1.34, 1, 1]);
  await put(two, 'answer', { date: D, q: 'qqq1', choice: 0, ms: 9000 }); await put(two, 'answer', { date: D, q: 'qqq2', choice: 1, ms: 9000 }); await put(two, 'finish', { date: D }); await put(two, 'finish', { date: before });
  const rk = await get(one, 'ranks?p=gs&t=' + D); assert.deepEqual(rk.test.top.map((r) => [r.name, r.score, r.me, r.pct]), [['Two', 4, false, null], ['One', 1.34, true, null]]); assert.deepEqual([rk.test.of, rk.overall.n, rk.overall.waiting, rk.need], [2, 0, 1, 3], 'no percentile until three students have taken it'); assert.ok(!JSON.stringify(rk).includes('two@'));
  const k = 'D:' + D + ':qqq2'; assert.equal((await put(one, 'mark', { key: k, why: 'Careless error', todo: 'Read twice' })).mark.why, 'Careless error'); assert.equal((await put(one, 'mark', { key: k, why: 'Calculation error' })).mark.why, 'Careless error', 'calculation error is only for CSAT'); assert.equal((await put(one, 'mark', { key: 'D:' + later + ':qqq2', saved: true })).s, 400);
  const dk = await get(one, 'decks/' + k); assert.deepEqual([dk.subject, dk.test, dk.decks], ['Polity', 'Day one', []]); assert.equal((await get(one, 'decks/D:' + later + ':qqq1')).s, 400);
  assert.equal((await put(one, 'note', { key: k, text: 'x' })).s, 400, 'a deck must be chosen'); let n = await put(one, 'note', { key: k, text: 'Art. 19 vs. Art. 21.', deck: 'Day one', kind: 't' }); assert.deepEqual([n.note.from, n.note.head, n.note.due], ['Day one', '', D]);
  assert.equal((await put(one, 'note', { key: k, text: 'Art. 19 vs. Art. 21.', deck: 'Day one', kind: 't' })).added, 0); const n2 = (await put(one, 'note', { text: 'Own', deck: 'My list' })).note; assert.equal((await put(two, 'note', { id: n.note.id, text: 'steal', deck: 'x' })).s, 400); assert.equal((await put(two, 'note', { id: n.note.id, known: true })).s, 400);
  assert.equal((await get(one, 'home')).due, 2); let sw = await put(one, 'note', { id: n.note.id, known: false }); assert.deepEqual([sw.left, sw.note.lvl, sw.goal.done], [2, 0, false]); sw = await put(one, 'note', { id: n.note.id, known: true }); assert.equal(sw.note.due, later); sw = await put(one, 'note', { id: n2.id, known: true }); assert.deepEqual([sw.left, sw.goal.done, sw.first], [0, true, true]);
  await put(one, 'note', { rename: { from: 'My list', to: 'Articles' } }); await put(one, 'note', { id: n2.id, del: true }); assert.equal((await get(one, 'nudge')).title, undefined, 'nothing pending, no reminder');
  const nb = await get(one, 'notebook'); assert.equal(nb.notes.length, 1); assert.deepEqual(nb.items.map((i) => [i.key, i.mark.todo]), [[k, 'Read twice']]);
  const an = await get(one, 'analysis?src=daily'); assert.deepEqual(an.why.list, [{ name: 'Careless error', n: 1, lost: 2.66, subs: [['Polity', 1]] }]); assert.deepEqual([an.conf.guess.marks, an.streak.cur], [-0.66, 1]);
  const sid = (await (await fetch(B + '/api/students', { headers: { cookie } })).json()).students.find((s) => s.name === 'One').id, adm = await (await fetch(B + '/api/students/' + sid, { headers: { cookie } })).text(); assert.ok(!/Careless|Read twice/.test(adm), 'reasons stay with the student');
  await a.call('saveSet', { set: { id: set, title: 'Day one', questions: [qs[0], { ...qs[1], correct: 3 }, qs[2]] } }); assert.equal((await get(one, 'ranks?t=' + D)).test.top[0].name, 'One', 'a corrected key corrects the ranks');
  await a.call('saveSet', { set: { id: set, title: 'Day one', questions: [qs[0]] } }); assert.equal((await get(one, 'test/' + D)).questions.length, 3, 'a taken test keeps its questions');
  const bk = await (await fetch(B + '/api/backup', { headers: { cookie } })).text(); await halt(); await boot(); assert.equal((await get(one, 'home')).streak.cur, 1, 'kept after a restart');
  assert.equal((await put(one, 'delete', {})).s, 200); assert.equal((await get(one, 'home')).s, 401); assert.equal((await get(two, 'ranks?t=' + D)).test.top.length, 1);
  const b2 = client('admin'); await b2.ready; await b2.call('dailyDelete', { date: D }); assert.equal((await (await fetch(B + '/api/restore', { method: 'POST', body: bk, headers: { cookie } })).json()).daily, 1); assert.equal((await get(one, 'notebook')).notes.length, 1);
  for (const c of [a, b2]) c.ws.terminate();
});
test('reminders, streak and older notes', async (t) => {
  await sleep(300); const push = require('../push.js'), hits = [], srv = http.createServer((q, r) => { hits.push(q.headers); q.resume(); r.statusCode = hits.length === 1 ? 201 : 410; r.end(); }).listen(4573);
  for (const [u, ok] of [['https://fcm.googleapis.com/fcm/send/abc', 1], ['https://web.push.apple.com/x', 1], ['https://updates.push.services.mozilla.com/wpush/v2/x', 1], ['http://fcm.googleapis.com/x', 0], ['https://evil.com/fcm.googleapis.com', 0], ['https://fcm.googleapis.com.evil.com/', 0], ['https://localhost/x', 0], ['https://169.254.169.254/', 0]]) assert.equal(push.goodEndpoint(u), !!ok, u);
  const K = push.makeKeys(), hd = push.headers('https://fcm.googleapis.com/a', K, 'https://a.in'), [, tk, pk] = /^vapid t=(.+), k=(.+)$/.exec(hd.Authorization), [h0, p0, g0] = tk.split('.'), raw = Buffer.from(pk, 'base64url'); assert.equal(raw.length, 65);
  assert.ok(crypto.verify('sha256', Buffer.from(h0 + '.' + p0), { key: crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(g0, 'base64url'))); assert.equal(JSON.parse(Buffer.from(p0, 'base64url')).aud, 'https://fcm.googleapis.com');
  process.env.PUSH_TEST_URL = 'http://localhost:4573/'; process.env.TICK_MS = '300'; await boot(); t.after(() => { proc.kill(); srv.close(); delete process.env.PUSH_TEST_URL; delete process.env.TICK_MS; });
  const c = await practice('Nudge'), put = async (p, b) => { const r = await fetch(B + '/api/my/' + p, { method: 'POST', headers: { ...J, cookie: c }, body: JSON.stringify(b) }); return { s: r.status, ...(await r.json()) }; }, get = async (p) => (await fetch(B + '/api/my/' + p, { headers: { cookie: c } })).json();
  const id = (await get('home')).me.id; for (let i = 0; i < 12; i++) await put('note', { text: 'card ' + i, deck: 'A' });
  assert.equal((await put('remind', { endpoint: 'https://evil.com/x' })).s, 400); assert.equal((await put('remind', { time: '25:00' })).s, 400); assert.equal((await put('remind', { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', time: '23:59' })).on, true); await sleep(700); assert.equal(hits.length, 0, 'not before its time');
  await sleep(700); await halt(); const f = path.join(dir, 'work', id + '.json'), w = JSON.parse(fs.readFileSync(f)), D = require('../daily.js'), T = D.istDay(), ago = (n) => D.istDay(Date.now() - n * 864e5), hm = new Date(Date.now() + 198e5).toISOString().slice(11, 16);
  w.r = { time: hm, last: '' }; w.c = { [ago(1)]: { n: 10, goal: true }, [ago(2)]: { n: 10, goal: true }, [ago(4)]: { n: 10, goal: true } }; w.n.push({ id: 'oldnote1', key: 'D:2026-01-01:zz', subject: 'Economy', head: 'Consider the following', text: 'Old text', at: Date.now() - 864e5, up: 1, rev: 2, again: true }); fs.writeFileSync(f, JSON.stringify(w)); await boot(); await sleep(900);
  assert.equal(hits.length, 1, 'one reminder, once'); assert.equal(hits[0]['content-length'], '0'); const nd = await get('nudge'); assert.match(nd.title, /Keep your \d-day streak alive/); assert.equal(nd.url, '/test/' + T);
  const nb = await get('notebook'), old = nb.notes.find((x) => x.id === 'oldnote1'); assert.deepEqual([old.deck, old.kind, old.head, old.text], ['Economy', 's', '', 'Old text']); assert.equal((await get('home')).streak.cur, 3, 'one missed day forgiven');
  cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0]; const a = client('admin'); await a.ready; await a.call('createSession', { title: 'Soon', startsAt: Date.now() + 5 * 6e4 }); await sleep(900); assert.equal(hits.length, 2, 'live class reminder, once'); assert.equal((await get('nudge')).body, 'Soon'); assert.equal((await get('remind')).on, false, 'a phone that is gone is forgotten'); a.ws.terminate();
});
test('sentences are found without breaking on abbreviations', () => {
  const src = fs.readFileSync(path.join(__dirname, '../public/quiz.js'), 'utf8'), a = src.indexOf('const ABBR'), b = src.indexOf('let picked'), { paras, composed } = new Function(src.slice(a, b) + 'return { paras, composed };')();
  const T = 'Art. 19 is a right. Dr. B. R. Ambedkar chaired it on 29.8.1947. The U.S. model has 2.5 parts, e.g. No. 7. It costs Rs. 500 vs. Rs. 20.\n1. Article 280 provides for it.\nIf $x. Y$ then so. यह सही है। दूसरा वाक्य।', P = paras(T);
  assert.deepEqual(P[0].map((x) => x.trim()), ['Art. 19 is a right.', 'Dr. B. R. Ambedkar chaired it on 29.8.1947.', 'The U.S. model has 2.5 parts, e.g. No. 7.', 'It costs Rs. 500 vs. Rs. 20.']); assert.deepEqual(P[1], ['1. Article 280 provides for it.']); assert.equal(P.map((x) => x.join('')).join('\n'), T, 'nothing lost or moved');
  assert.equal(composed(P, new Set(['0:0', '0:1', '1:0'])), 'Art. 19 is a right. Dr. B. R. Ambedkar chaired it on 29.8.1947.\n1. Article 280 provides for it.');
});
test('old daily test paste format', () => {
  const r = parse('Title: Today\nLink: https://www.pib.gov.in/a\nQ1. Consider:\n1. First.\n2. Second.\nWhich?\na) 1 only\nb) 2 only\nc) Both\nd) Neither\nAnswer: c\nExplanation: Because.\nTopic: Schemes\n\nQ2. Pick\na) x\nb) y\nc) z\nd) w\nAnswer: a', { time: 60, marks: 2, neg: 0.66, subjects: ['Polity'] });
  assert.equal(r.length, 2); assert.deepEqual([r[0].subject, r[0].solution, r[0].correct, r[1].source], ['Schemes', 'Because.', 2, 'https://www.pib.gov.in/a']);
});
test('each role can do only its own work', async (t) => {
  await boot(); t.after(() => proc.kill());
  const login = async (o) => { const r = await fetch(B + '/api/login', { method: 'POST', body: JSON.stringify(o) }); return r.ok ? r.headers.get('set-cookie').split(';')[0] : r.status; };
  cookie = await login({ password: 'secret-pw' }); const a = client('admin'); await a.ready;
  const mk = async (name, role, id) => (await a.call('staffAdd', { name, role, login: id })).data;
  const ravi = await mk('Ravi', 'teacher', 'Ravi.P'), sita = await mk('Sita', 'teacher', 'sita'), qt = await mk('Neha', 'editor', 'neha');
  assert.equal((await a.call('staffAdd', { name: 'X', role: 'teacher', login: 'ravi.p' })).t, 'fail'); assert.equal((await a.call('staffAdd', { name: 'X', role: 'admin', login: 'boss' })).t, 'fail');
  assert.ok(!/"hash"|"salt"/.test(a.all.join('')), 'password hashes stay on the server');
  assert.equal(await login({ login: 'sita', password: 'secret-pw' }), 401); assert.equal(await login({ login: 'nobody', password: 'x' }), 401);
  const ck = await login({ login: 'ravi.p', password: ravi.password }), ce = await login({ login: 'neha', password: qt.password }), cs = await login({ login: 'sita', password: sita.password });
  const forged = ck.replace(/s[\w-]+\./, 's' + qt.id + '.'); assert.equal((await fetch(B + '/api/me', { headers: { cookie: forged } })).status, 401);
  const mine = (await a.call('createSession', { title: 'Ravi class', setId: 'sample-set', teacher: ravi.id })).data.id, other = (await a.call('createSession', { title: 'Other class', setId: 'sample-set' })).data.id;
  await sleep(100); const st = await practice('Zoya'); await fetch(B + '/api/my/profile', { method: 'POST', headers: { ...J, cookie: st }, body: '{"name":"Zoya","ok":true}' });
  const code = a.last.bank.sessions.find((x) => x.id === mine).code, z = client('', st); await z.ready; z.send({ t: 'join', code }); await sleep(100);
  const T = client('admin', ck), E = client('admin', ce), S2 = client('admin', cs); await Promise.all([T.ready, E.ready, S2.ready]); await sleep(100);
  assert.deepEqual(T.last.bank.sessions.map((x) => x.id), [mine]); for (const k of ['sets', 'daily', 'posts']) assert.equal(T.last.bank[k].length, 0); assert.equal(S2.last.bank.sessions.length, 0);
  assert.ok(!('staff' in T.last.bank) && !('userCount' in T.last.bank) && !('clientId' in T.last.bank.conf));
  assert.ok(E.last.bank.sets.length && !E.last.bank.sessions.length && !('staff' in E.last.bank) && !('userCount' in E.last.bank) && !('clientId' in E.last.bank.conf));
  assert.equal((await T.call('watch', { id: mine })).t, 'ok'); assert.equal((await T.call('watch', { id: other })).t, 'fail'); assert.equal((await S2.call('launch', { id: mine, qid: 'sample-1' })).t, 'fail');
  assert.equal((await T.call('launch', { id: mine, qid: 'sample-1' })).t, 'ok'); await sleep(200); assert.ok(T.last.live.students.some((x) => x.name === 'Zoya')); assert.ok(!T.all.join('').includes('zoya@x.in'), 'teachers never receive emails');
  // everything a role is not given is refused, including actions added later
  const every = [...new Set([...require('fs').readFileSync(path.join(__dirname, '../server.js'), 'utf8').matchAll(/^ {2}(\w+)\(m(?:, ws)?\) \{/gm)].map((x) => x[1]))].concat(['dailySave', 'dailyDelete', 'postSave', 'postDelete', 'staffAdd', 'staffReset', 'staffOff', 'staffDelete', 'bankFind', 'bankTag', 'bankDrop', 'bankMake', 'setUses', 'paperSave', 'seriesSave', 'seriesMove', 'seriesDelete', 'accessAdd', 'accessSet', 'accessDrop']);
  const okT = ['watch', 'launch', 'addTime', 'pause', 'resume', 'close', 'key', 'reveal', 'solution', 'board', 'nextTime', 'advance', 'end', 'reopen', 'doubtDone', 'doubtShow', 'kick', 'unkick', 'updateSession'], okE = ['paperSave', 'getSet', 'saveSet', 'copySet', 'deleteSet', 'dailySave', 'dailyDelete', 'bankFind', 'bankTag', 'bankDrop', 'bankMake', 'setUses']; assert.ok(every.length > 35);
  for (const op of every) { if (!okT.includes(op)) assert.match((await T.call(op, { id: mine })).msg || 'ALLOWED', /does not allow/, 'teacher ' + op); if (!okE.includes(op)) assert.match((await E.call(op, { id: mine })).msg || 'ALLOWED', /does not allow/, 'editor ' + op); }
  await T.call('updateSession', { id: mine, title: 'Hacked', teacher: sita.id, setId: null, url: 'https://youtu.be/dQw4w9WgXcQ' }); await sleep(200); const row = a.last.bank.sessions.find((x) => x.id === mine); assert.ok(row.title === 'Ravi class' && row.teacher === ravi.id && row.video);
  for (const c of [ck, ce]) for (const p of ['/api/students', '/api/students.csv', '/api/backup', '/api/report/' + other, '/api/report/' + mine + '.csv']) assert.equal((await fetch(B + p, { headers: { cookie: c } })).status, 403, p);
  assert.equal((await fetch(B + '/api/restore', { method: 'POST', headers: { cookie: ce }, body: '{}' })).status, 403); assert.equal((await fetch(B + '/api/image', { method: 'POST', headers: { cookie: ck }, body: 'x' })).status, 403);
  await T.call('close', { id: mine }); await T.call('reveal', { id: mine }); const rp = await (await fetch(B + '/api/report/' + mine, { headers: { cookie: ck } })).text(); assert.ok(rp.includes('Zoya') && !rp.includes('zoya@x.in'));
  // moving a class away, a new password and turning a login off all take effect at once
  const shut = (c) => new Promise((r) => c.ws.on('close', r)); let p = shut(T); await a.call('updateSession', { id: mine, teacher: sita.id }); await p;
  assert.equal((await fetch(B + '/api/me', { headers: { cookie: ck } })).status, 200); const fresh = (await a.call('staffReset', { staff: ravi.id })).data.password; assert.equal((await fetch(B + '/api/me', { headers: { cookie: ck } })).status, 401); assert.equal(await login({ login: 'ravi.p', password: ravi.password }), 401); assert.match(await login({ login: 'ravi.p', password: fresh }), /mcq_admin/);
  p = shut(E); await a.call('staffOff', { staff: qt.id, on: true }); await p; assert.equal((await fetch(B + '/api/me', { headers: { cookie: ce } })).status, 401);
  await a.call('staffDelete', { staff: sita.id }); await sleep(100); assert.equal(a.last.bank.sessions.find((x) => x.id === mine).teacher, null);
  const bk = await (await fetch(B + '/api/backup', { headers: { cookie } })).json(); assert.ok(bk.staff.length === 2 && bk.questions.length);
  for (const c of [a, z]) c.ws.terminate(); await halt(); await boot(); assert.match(await login({ login: 'ravi.p', password: fresh }), /mcq_admin/, 'logins survive a restart');
});
test('the question bank', async (t) => {
  if (proc.exitCode === null && !proc.killed) await halt(); await boot(); t.after(() => proc.kill());
  cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0]; const a = client('admin'); await a.ready; const f = async (o) => (await a.call('bankFind', o || {})).data;
  const base = (await f()).all, q = (i, x) => ({ id: 'zq' + i + 'aa', text: 'Zebra question number ' + i + ' about rivers?', options: ['one', 'two', 'three', 'four'], correct: 1, subject: 'Geography', ...x });
  const s1 = (await a.call('saveSet', { set: { title: 'Paper one', questions: [q(1, { tags: ['Rivers', 'Rivers', ' PYQ  2024 '] }), q(2), q(3, { subject: 'Polity' }), { text: '', options: ['', ''] }] } })).data;
  let r = await f({ find: 'zebra' }); assert.equal(r.total, 3); assert.equal(r.all, base + 3, 'an empty question is not kept'); assert.deepEqual(r.rows.find((x) => x.q.text.includes('number 1')).q.tags, ['Rivers', 'PYQ 2024']); assert.equal(r.rows[0].uses[0].t, 'Paper one');
  // the same paper, worded with different spacing and capitals, is recognised
  const s2 = (await a.call('saveSet', { set: { title: 'Paper two', questions: [q(1, { id: 'other1', text: 'ZEBRA question  number 1 about rivers' }), q(9)] } })).data; assert.equal(s2.seen, 1); assert.deepEqual(s2.fixed.other1.tags, ['Rivers', 'PYQ 2024']); r = await f({ find: 'zebra' }); assert.equal(r.total, 4); assert.deepEqual(r.rows.find((x) => x.q.text.toLowerCase().includes('number 1')).uses.map((x) => x.t).sort(), ['Paper one', 'Paper two']);
  assert.equal(Object.values((await a.call('setUses', { id: s2.id })).data)[0][0].t, 'Paper one');
  // filters
  assert.equal((await f({ tags: ['Rivers'] })).total, 1); assert.equal((await f({ find: 'zebra', subject: 'Polity' })).total, 1); assert.equal((await f({ set: s2.id })).total, 2); assert.equal((await f({ find: 'zebra', skip: s2.id })).total, 2);
  // a daily test marks its questions as seen by students
  const day = '2031-01-05'; assert.equal((await f({ find: 'zebra', used: 'given' })).total, 0); await a.call('dailySave', { date: day, setId: s2.id }); r = await f({ find: 'zebra', used: 'given' }); assert.equal(r.total, 2); assert.ok(r.rows[0].uses.some((x) => x.k === 'day' && x.id === day)); assert.equal((await f({ find: 'zebra', used: 'new' })).total, 2);
  // a new test from chosen questions, then more added; repeats inside one test are skipped
  const ids = (await f({ find: 'zebra' })).ids, mk = (await a.call('bankMake', { title: 'Mixed', ids: ids.slice(0, 3) })).data; assert.equal(mk.n, 3); const more = (await a.call('bankMake', { setId: mk.id, ids })).data; assert.deepEqual([more.n, more.skipped], [1, 3]);
  let mixed = (await a.call('getSet', { id: mk.id })).data; assert.equal(mixed.questions.length, 4); assert.equal(new Set(mixed.questions.map((x) => x.id)).size, 4);
  // correcting an answer in a test corrects the bank; an untouched copy elsewhere does not undo it
  const fix = mixed.questions.find((x) => x.text.includes('number 2')); fix.correct = 3; assert.equal((await a.call('saveSet', { set: mixed, base: mixed.updatedAt, tok: 'me' })).t, 'ok'); await a.call('saveSet', { set: (await a.call('getSet', { id: s1.id })).data }); assert.equal((await f({ find: 'number 2' })).rows[0].q.correct, 3); assert.equal((await f({ find: 'zebra' })).total, 4);
  // two people editing the same test
  assert.match((await a.call('saveSet', { set: mixed, base: mixed.updatedAt, tok: 'someone' })).msg, /^CHANGED:/); assert.equal((await a.call('saveSet', { set: mixed, base: mixed.updatedAt, tok: 'me' })).t, 'ok', 'a save whose reply was lost can be repeated');
  // tags for many at once reach the tests too; questions still in a test cannot be deleted
  await a.call('bankTag', { ids, add: ['Revision'], drop: ['Rivers'], subject: 'Environment' }); assert.equal((await f({ tags: ['Revision'], subject: 'Environment' })).total, 4); mixed = (await a.call('getSet', { id: mk.id })).data; assert.ok(mixed.questions.every((x) => x.tags.includes('Revision') && !x.tags.includes('Rivers') && x.subject === 'Environment'));
  assert.equal((await a.call('bankDrop', { ids })).t, 'fail'); for (const id of [s1.id, mk.id]) await a.call('deleteSet', { id }); assert.equal((await f({ find: 'zebra' })).total, 4, 'questions stay when their test is deleted'); assert.equal((await f({ find: 'zebra', used: 'loose' })).total, 2);
  assert.deepEqual((await a.call('bankDrop', { ids })).data, { n: 2, kept: 2 }); assert.equal((await f({ find: 'zebra' })).total, 2);
  const again = (await a.call('saveSet', { set: { title: 'Back', questions: [q(2)] } })).data; assert.equal(again.seen, 1); assert.equal((await f({ find: 'zebra' })).total, 3, 'uploading a deleted question brings it back');
  a.ws.terminate(); await halt(); await boot(); const b = client('admin'); await b.ready; r = (await b.call('bankFind', { find: 'zebra' })).data; assert.equal(r.total, 3); assert.ok(r.rows.some((x) => x.uses.some((u) => u.k === 'day'))); b.ws.terminate();
  assert.deepEqual(parse('1. Longest river in India, by length?\nA) Ganga\nB) Yamuna\nC) Kosi\nD) Son\nAnswer: A\nTags: Rivers, PYQ 2024', { time: 60, marks: 2, neg: 0.66, subjects: ['Geography'] })[0].tags, ['Rivers', 'PYQ 2024']);
});

test('sections, access, modes, ranks and recordings', async (t) => {
  if (proc.exitCode === null && !proc.killed) await halt(); await boot(); t.after(() => proc.kill());
  cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0]; const a = client('admin'); await a.ready; const D = require('../daily.js').istDay();
  const get = async (c, p) => { const r = await fetch(B + '/api/my/' + p, { headers: { cookie: c } }); return { s: r.status, ...(await r.json()) }; }, put = async (c, p, b) => { const r = await fetch(B + '/api/my/' + p, { method: 'POST', headers: { ...J, cookie: c }, body: JSON.stringify(b) }); return { s: r.status, ...(await r.json()) }; };
  const q = (n, c, x) => ({ id: 'sec' + n + 'q', text: 'Section question ' + n + ' text?', options: ['one', 'two', 'three', 'four'], correct: c, marks: 2, neg: 0.66, solution: 'HIDDENKEY', subject: 'Polity', time: 60, ...x });
  const set = (await a.call('saveSet', { set: { title: 'Sec', questions: [q(1, 0, { kind: 's' }), q(2, 1, { kind: 'c' }), q(3, 2, { subject: 'Current Affairs' })] } })).data.id;
  assert.equal((await a.call('paperSave', { kind: 'series', setId: set, opens: Date.now() - 1e3 })).t, 'fail', 'free or paid must be chosen'); assert.equal((await a.call('paperSave', { kind: 'x', free: true, setId: set, opens: Date.now() })).t, 'fail');
  const mk = async (o) => (await a.call('paperSave', { setId: set, opens: Date.now() - 1e3, ...o })).data.id, paid = await mk({ kind: 'series', free: false, title: 'Paid one' }), free = await mk({ kind: 'series', free: true, title: 'Free one' }), mock = await mk({ kind: 'mock', free: false, mins: 1 }), soon = await mk({ kind: 'mock', free: true, opens: Date.now() + 36e5 });
  const p1 = await practice('Pay.One'), p2 = await practice('Nopay');
  let l = await get(p2, 'tests/series'); assert.deepEqual([l.open, l.tests.find((x) => x.date === paid).locked, l.tests.find((x) => x.date === free).locked], [false, true, false]); let x = await get(p2, 'test/' + paid); assert.deepEqual([x.s, x.locked, x.questions], [403, { id: 'old-series-gs', name: 'Prelims Test Series', about: '', link: '' }, undefined]);
  for (const [p, b] of [['start', { date: paid, mode: 'p' }], ['answer', { date: paid, q: 'sec1q', choice: 0 }], ['finish', { date: paid }]]) assert.equal((await put(p2, p, b)).s, 403, p); assert.equal((await get(p2, 'home')).series.free, 1);
  assert.equal((await a.call('accessAdd', { emails: 'nothing here', all: true })).t, 'fail'); let g = (await a.call('accessAdd', { emails: 'Name <PAY.one@x.in>;  other@gmail.com\nother@gmail.com', ser: ['old-series-gs', 'old-mock-gs', 'nonsense'] })).data; assert.equal(g.n, 2); assert.equal((await a.call('accessAdd', { emails: 'x@y.in', ser: ['nonsense'] })).t, 'fail');
  assert.equal((await get(p1, 'test/' + paid)).s, 200); assert.equal((await get(p1, 'tests/series')).open, true); assert.equal((await get(p1, 'live')).access, false, 'only the sections that were ticked'); assert.equal((await get(p2, 'test/' + paid)).s, 403); assert.equal((await get(p1, 'test/' + soon)).s, 400, 'not open yet');
  // test mode: nothing leaks, answers can change, everything appears after submitting
  x = await get(p1, 'test/' + mock); assert.deepEqual([x.started, x.modes, x.questions], [false, ['t'], []]); x = await put(p1, 'start', { date: mock, mode: 'p' }); assert.equal(x.mode, 't', 'a mock is always in test mode'); assert.ok(x.left > 58000 && x.left <= 60000);
  x = await put(p1, 'answer', { date: mock, q: 'sec1q', choice: 3, ms: 5 }); assert.equal(x.questions[0].picked, 3); await put(p1, 'answer', { date: mock, q: 'sec1q', choice: 0, ms: 9 }); await put(p1, 'answer', { date: mock, q: 'sec2q', choice: 0, ms: 9 }); await put(p1, 'answer', { date: mock, q: 'sec3q', choice: 1 }); x = await put(p1, 'answer', { date: mock, q: 'sec3q', choice: null, clear: true }); assert.equal(x.questions[0].picked, null);
  const raw = JSON.stringify(await get(p1, 'test/' + mock)); assert.ok(!/HIDDENKEY|"correct"|"counts"|"result"/.test(raw)); assert.equal((await put(p1, 'note', { key: 'D:' + mock + ':sec1q', text: 'x', deck: 'y' })).s, 400, 'no solutions through the notebook either');
  x = await put(p1, 'finish', { date: mock }); assert.deepEqual([x.result.score, x.result.right, x.result.wrong, x.result.skipped, x.result.rank, x.result.of], [1.34, 1, 1, 1, 1, 1]); assert.equal(x.questions[1].correct, 1); assert.deepEqual(x.questions[0].counts, [1, 0, 0, 0]); assert.equal((await put(p1, 'answer', { date: mock, q: 'sec2q', choice: 1 })).questions[1].mine, 0, 'closed after submitting');
  // static and current affairs
  const an = await get(p1, 'analysis?src=mock'); assert.deepEqual([an.kinds.s.right, an.kinds.c.asked, an.kinds.c.wrong, an.kinds.none], [1, 2, 1, 0]); assert.ok(!('pace' in an));
  // practice mode shows each answer at once
  await put(p1, 'start', { date: free, mode: 'p' }); x = await put(p1, 'answer', { date: free, q: 'sec1q', choice: 0 }); assert.equal(x.questions[0].correct, 0);
  // time runs out: submitted by itself
  const p3 = await practice('Slow'); await a.call('accessAdd', { emails: 'slow@x.in', ser: ['old-mock-gs'], until: '2020-01-01' }); assert.equal((await get(p3, 'test/' + mock)).s, 403, 'access has ended'); await a.call('accessSet', { key: 'slow@x.in', until: '' }); await put(p3, 'start', { date: mock }); await put(p3, 'answer', { date: mock, q: 'sec1q', choice: 0 }); const uid3 = (await get(p3, 'home')).me.id; await sleep(700); await halt(); const wf = path.join(dir, 'work', uid3 + '.json'), w = JSON.parse(fs.readFileSync(wf)); w.a[mock].at -= 120000; fs.writeFileSync(wf, JSON.stringify(w)); await boot(); x = await get(p3, 'test/' + mock); assert.deepEqual([x.done, x.result.score, x.result.rank], [true, 2, 1]);
  // overall rank needs three tests, and each kind is separate
  const c = client('admin'); await c.ready; const more = []; for (let i = 0; i < 2; i++) more.push((await c.call('paperSave', { kind: 'mock', free: true, setId: set, opens: Date.now() - 1e3, title: 'M' + i })).data.id); for (const m of more) { await put(p3, 'start', { date: m }); await put(p3, 'answer', { date: m, q: 'sec1q', choice: 0 }); await put(p3, 'finish', { date: m }); } await sleep(3100);
  let rk = await get(p3, 'ranks?p=gs&t=' + mock); assert.deepEqual([rk.overall.n, rk.overall.waiting, rk.tests.length, rk.test.of, rk.test.top[0].name], [0, 3, 3, 2, 'Slow']); rk = await get(p2, 'ranks?p=gs&t=' + mock); assert.equal(rk.test, null, 'a test not taken has no result to show');
  // the bank keeps every use and puts the latest first, even after the test is removed
  let u = (await c.call('bankFind', { find: 'Section question 1' })).data.rows[0].uses; assert.ok(u.length >= 6); assert.equal(u[0].k, 'day'); assert.equal((await c.call('bankFind', { find: 'Section', kind: 's' })).data.total, 1); const n0 = u.length; await c.call('dailyDelete', { date: free }); u = (await c.call('bankFind', { find: 'Section question 1' })).data.rows[0].uses; assert.equal(u.length, n0);
  // a live class: paid, then played again as a recording
  const sid = (await c.call('createSession', { title: 'Rec class', setId: set, free: false })).data.id; await c.call('watch', { id: sid }); await sleep(100); const code = c.last.live.code; const z = client('', p2); await z.ready; z.send({ t: 'join', code }); await sleep(100); assert.equal(z.last.gone.locked, true); assert.equal((await get(p2, 'live')).open.find((o) => o.code === code).locked, true);
  await c.call('accessAdd', { emails: 'pay.one@x.in', live: true }); const y = client('', p1); await y.ready; y.send({ t: 'join', code }); await sleep(100); assert.ok(y.last.state);
  for (const id of ['sec3q', 'sec1q']) { await c.call('launch', { id: sid, qid: id }); await sleep(1100); if (id === 'sec3q') y.send({ t: 'answer', round: y.last.state.round.id, choice: 2 }); await sleep(100); await c.call('close', { id: sid }); await c.call('reveal', { id: sid }); await sleep(100); }
  assert.equal((await c.call('setRec', { id: sid, url: 'https://youtu.be/dQw4w9WgXcQ' })).t, 'fail', 'only after the class'); await c.call('end', { id: sid }); await c.call('updateSession', { id: sid, free: true }); assert.equal((await get(p2, 'replay/' + sid)).s, 400, 'no recording yet');
  assert.equal((await c.call('setRec', { id: sid, url: 'https://vimeo.com/1' })).t, 'fail'); await c.call('setRec', { id: sid, url: 'https://youtu.be/dQw4w9WgXcQ' }); await sleep(200); const R = c.last.live.rec.rounds; assert.match(R[0].text, /question 3/); assert.match(R[1].text, /question 1/, 'the order the teacher used'); await c.call('setRec', { id: sid, round: R[0].id, at: 300 }); 
  let rp = await get(p2, 'replay/' + sid); assert.equal(rp.questions[0].at, 300); assert.ok(Math.abs(rp.questions[1].at - 301.3) < 0.4, 'the next one follows the class timing'); assert.ok(!/HIDDENKEY|"correct"/.test(JSON.stringify(rp))); assert.equal((await get(p2, 'live')).past.find((o) => o.id === sid).attended, false); assert.equal((await get(p2, 'home')).live.missed, 1);
  await put(p2, 'replay', { id: sid, r: R[0].id, choice: 1, ms: 900 }); x = await put(p2, 'replay', { id: sid, r: R[0].id, show: true }); assert.deepEqual([x.mine, x.correct, x.solution], [1, 2, 'HIDDENKEY']); x = await put(p2, 'replay', { id: sid, r: R[0].id, choice: 2 }); assert.equal(x.mine, 1, 'no changing after the answer is shown'); assert.ok((await get(p2, 'notebook')).items.some((i) => i.key === 'L:' + sid + ':' + R[0].id));
  rp = await put(p2, 'replay', { id: sid, done: true }); assert.equal(rp.done, true); assert.equal(rp.questions[1].correct, 0); assert.equal((await get(p2, 'home')).live.missed, 0); const cl = (await get(p2, 'analysis?src=live')).classes[0]; assert.deepEqual([cl.rec, cl.rank, cl.score], [true, null, -0.66]); assert.equal((await get(p2, 'ranks?t=' + sid)).test, null, 'recordings are not ranked'); assert.deepEqual((await get(p1, 'ranks?t=' + sid)).test.top.map((r) => r.name), ['Pay.One']);
  rp = await get(p1, 'replay/' + sid); assert.deepEqual([rp.attended, rp.questions[0].mine], [true, 2]);
  await c.call('updateSession', { id: sid, free: false }); assert.equal((await get(p3, 'replay/' + sid)).s, 403); assert.equal((await get(p2, 'replay/' + sid)).s, 200, 'a recording already begun stays open');
  const bk = await (await fetch(B + '/api/backup', { headers: { cookie } })).json(); assert.ok(bk.access['pay.one@x.in'].live && bk.daily[mock].kind === 'mock');
  await halt(); await boot(); assert.equal((await get(p1, 'test/' + mock)).done, true); assert.equal((await get(p2, 'replay/' + sid)).done, true); for (const k of [a, c, y, z]) k.ws.terminate();
});
test('reasons from the longer list move to the short one', async (t) => {
  if (proc.exitCode === null && !proc.killed) await halt(); await boot(); t.after(() => proc.kill()); cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0]; const a = client('admin'); await a.ready; const c = await practice('Whyer'), post = async (p, b) => (await fetch(B + '/api/my/' + p, { method: 'POST', headers: { ...J, cookie: c }, body: JSON.stringify(b) })).json(), get = async (p) => (await fetch(B + '/api/my/' + p, { headers: { cookie: c } })).json();
  const q = (n, subject) => ({ id: 'why' + n + 'q', text: 'Reason question ' + n + '?', options: ['a1', 'b1', 'c1', 'd1'], correct: 0, subject }), set = (await a.call('saveSet', { set: { title: 'W', questions: [q(1, 'CSAT'), q(2, 'Polity'), q(3, 'Polity'), q(4, 'Polity')] } })).data.id, id = (await a.call('paperSave', { kind: 'series', free: true, setId: set, opens: Date.now() - 1e3 })).data.id, k = (n) => 'D:' + id + ':why' + n + 'q';
  for (const n of [1, 2, 3, 4]) await post('answer', { date: id, q: 'why' + n + 'q', choice: 1 }); await post('finish', { date: id }); assert.equal((await post('mark', { key: k(1), why: 'Calculation error' })).mark.why, 'Calculation error'); const me = (await get('home')).me.id; await sleep(700); await halt();
  const f = path.join(dir, 'work', me + '.json'), w = JSON.parse(fs.readFileSync(f)); w.m[k(2)] = { why: 'Concept gap', at: 1 }; w.m[k(3)] = { why: 'Calculation error', at: 1 }; w.m[k(4)] = { why: 'Time pressure', todo: 'keep me', at: 1 }; fs.writeFileSync(f, JSON.stringify(w)); await boot();
  const m = Object.fromEntries((await get('notebook')).items.map((x) => [x.key, x.mark])); assert.deepEqual([m[k(1)].why, m[k(2)].why, m[k(3)].why, m[k(4)].why, m[k(4)].todo], ['Calculation error', 'Concept error', 'Careless error', undefined, 'keep me']); a.ws.terminate();
});
test('question and solution layout', () => {
  const lines = (rows) => rows.map(([t, z, o]) => ({ t, z: z || '0'.repeat(t.length), wrap: false, gap: false, ind: 0, ...o })), P = require('../public/parse.js').parsePaper;
  const r = P(lines([['Type: Current Affairs'], ['1. Consider the following statements:'], ['1. First one.'], ['2. Second one.'], ['Which of the statements given above is/are correct?'], ['(a) 1 only'], ['(b) 2 only'], ['(c) Both'], ['(d) Neither'], ['Answer: (b)', '11111110000'], ['Solution: Article 280 is key.', '1111111110' + '11111111111' + '00000000'], ['It says', '', { gap: true }], ['• the body is advisory', '', { ind: 1 }], ['◦ not binding', '', { ind: 2 }], ['and it reports to the President', '0'.repeat(22) + '2'.repeat(9)]]), { time: 60, marks: 2, neg: 0.66, subjects: [] }).questions[0];
  assert.deepEqual([r.correct, r.kind], [1, 'c']); assert.equal(r.solution, '**Article 280** is key.\n\nIt says\n• the body is advisory\n\u2003◦ not binding\nand it reports to the [i]President[/i]');
});

test('find a test, progress, analytics and the report on one test', async (t) => {
  if (proc.exitCode === null && !proc.killed) await halt(); await boot(); t.after(() => proc.kill());
  cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0]; const a = client('admin'); await a.ready;
  const get = async (c, p) => { const r = await fetch(B + '/api/my/' + p, { headers: { cookie: c } }); return { s: r.status, ...(await r.json()) }; }, put = async (c, p, b) => { const r = await fetch(B + '/api/my/' + p, { method: 'POST', headers: { ...J, cookie: c }, body: JSON.stringify(b) }); return { s: r.status, ...(await r.json()) }; };
  let k = 0; const qs = (n, subject, tag) => Array.from({ length: n }, (_, i) => ({ id: 'an' + ++k + 'qq', text: 'Analytics question ' + k + '?', options: ['one', 'two', 'three', 'four'], correct: 0, marks: 2, neg: 0.66, solution: 'HIDDENKEY', subject, tags: tag ? [tag(i)] : [], time: 60 }));
  const paper = async (questions, o) => { const setId = (await a.call('saveSet', { set: { title: 'T' + k, questions } })).data.id; return (await a.call('paperSave', { kind: 'series', free: true, setId, opens: Date.now() - 1e3, ...o })).data.id; };
  const eco = await paper(qs(50, 'Economy', (i) => (i < 25 ? 'Budget' : 'Banking')), { title: 'Eco 1' }), mix = await paper([...qs(40, 'Polity'), ...qs(40, 'History')], { title: 'Mock 1', kind: 'mock' }), cs = await paper(qs(40, 'CSAT'), { title: 'CSAT 1' }), set2 = await paper(qs(5, 'Polity'), { title: 'Own', len: 'half', cov: 'Economy', topic: '  External   sector ', paper: 'gs' });
  const A = await practice('Ana'), others = [await practice('Bea'), await practice('Cyd'), await practice('Dev')], of = (l, id) => { const x = l.tests.find((y) => y.date === id); return [x.paper, x.cov, x.len, x.topic]; };
  let l = await get(A, 'tests/series'); assert.deepEqual(of(l, eco), ['gs', 'Economy', 'half', 'Budget, Banking']); assert.deepEqual(of(l, mix), ['gs', 'mixed', 'full', '']); assert.deepEqual(of(l, cs), ['csat', 'mixed', 'half', '']); assert.deepEqual(of(l, set2), ['gs', 'Economy', 'half', 'External sector']); assert.ok(!/HIDDENKEY/.test(JSON.stringify(l)));
  // turning a test from free to paid keeps what the team set
  const row = (await new Promise((r) => setTimeout(() => r(a.last.bank), 300))).papers.find((x) => x.id === set2); await a.call('paperSave', { ...row, free: false }); await a.call('paperSave', { id: set2, setId: row.setId, title: 'Own', opens: row.opens, free: true }); assert.deepEqual(of(await get(A, 'tests/series'), set2), ['gs', 'Economy', 'half', 'External sector']);
  const Q = (id) => require('fs').readFileSync(path.join(dir, 'daily', id + '.json'), 'utf8'); await sleep(700); const ids = JSON.parse(Q(eco)).questions.map((q) => q.id);
  assert.equal((await get(A, 'report/' + eco)).s, 400, 'no report before the test is finished');
  await put(A, 'start', { date: eco, mode: 't' }); await put(A, 'flag', { date: eco, q: ids[0], on: true }); await put(A, 'flag', { date: eco, q: ids[1], on: true }); await put(A, 'flag', { date: eco, q: ids[1], on: false }); await put(A, 'answer', { date: eco, q: ids[0], choice: 0, ms: 1000 });
  assert.deepEqual((await get(A, 'test/' + eco)).questions.filter((q) => q.flag).map((q) => q.id), [ids[0]], 'a marked question stays marked after it is answered');
  const take = async (c, right, wrong) => { await put(c, 'start', { date: eco, mode: 't' }); for (let i = 0; i < right + wrong; i++) await put(c, 'answer', { date: eco, q: ids[i], choice: i < right ? 0 : 1, ms: 1000 }); return put(c, 'finish', { date: eco }); };
  await take(A, 10, 2); let r = await get(A, 'report/' + eco); assert.deepEqual([r.score, r.acc, r.rank, r.of, r.med, r.skipped], [18.68, 83.3, 1, 1, null, 38]);
  const x = await take(others[0], 20, 0); assert.equal(x.report.rank, 1); await take(others[1], 5, 5); await take(others[2], 12, 0);
  r = await get(A, 'report/' + eco); assert.deepEqual([r.rank, r.of, r.pct, r.by, r.paper, r.len], [3, 4, 25, 'topic', 'gs', 'half']); assert.deepEqual(r.med, { score: 21.34, acc: 91.65, ms: 12000 }); const g = r.groups.find((y) => y.name === 'Budget'); assert.deepEqual([g.right, g.attempted, g.skipped, g.acc, g.coh], [10, 12, 13, 83.3, 91.65]); assert.deepEqual([r.focus.name, r.focus.below, r.focus.i], ['Budget', true, 10]);
  assert.ok(!/Bea|Cyd|Dev/.test(JSON.stringify(r)), 'no other student is named');
  let n = await get(A, 'analytics?p=gs'); assert.deepEqual(n.rows.map((y) => [y.id, y.score, y.of]), [[eco, 18.68, 4]]); assert.equal(n.detail.total.right, 10); assert.equal((await get(A, 'analytics?p=csat')).rows.length, 0, 'GS and CSAT stay apart'); assert.equal((await get(A, 'analytics?p=gs&cov=Polity')).detail.total.asked, 0);
  l = await get(A, 'home'); assert.equal(typeof l.series.sectional, 'number'); const rk = await get(A, 'ranks?p=csat'); assert.deepEqual([rk.paper, rk.tests.length], ['csat', 0]); assert.ok((await get(A, 'ranks?p=gs')).tests.some((y) => y.id === eco));
  for (const p of ['/analytics', '/analytics/' + eco, '/progress', '/series', '/analysis']) assert.equal((await fetch(B + p)).status, 200, p);
});

test('several test series: order, access to chosen ones or all, and data from before', async (t) => {
  if (proc.exitCode === null && !proc.killed) await halt(); const fs = require('fs'); await boot(); t.after(() => proc.kill());
  cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0]; let a = client('admin'); await a.ready;
  const get = async (c, p) => { const r = await fetch(B + '/api/my/' + p, { headers: { cookie: c } }); return { s: r.status, ...(await r.json()) }; }, put = async (c, p, b) => { const r = await fetch(B + '/api/my/' + p, { method: 'POST', headers: { ...J, cookie: c }, body: JSON.stringify(b) }); return { s: r.status, ...(await r.json()) }; };
  const mk = async (o) => (await a.call('seriesSave', { about: '', link: '', on: true, ...o })).data.id, names = async (c) => (await get(c, 'series')).series.filter((x) => /^Z/.test(x.name)).map((x) => x.name + (x.have ? '*' : ''));
  for (const bad of [{ name: '', paper: 'gs' }, { name: 'Z', paper: '' }, { name: 'Z', paper: 'gs', link: 'javascript:alert(1)' }]) assert.equal((await a.call('seriesSave', bad)).t, 'fail');
  const s1 = await mk({ name: 'Z1', paper: 'gs' }), s2 = await mk({ name: 'Z2', paper: 'csat' }), s3 = await mk({ name: 'Z3', paper: 'gs' }), s4 = await mk({ name: 'Z4', paper: 'both', on: false }); assert.equal((await a.call('seriesSave', { name: 'z1', paper: 'gs' })).t, 'fail', 'names differ');
  const set = (await a.call('saveSet', { set: { title: 'Zset', questions: [1, 2].map((n) => ({ id: 'zser' + n, text: 'Series question ' + n + '?', options: ['a1', 'b1', 'c1', 'd1'], correct: 0, marks: 2, neg: 0.66, subject: 'Polity', solution: 'HIDDENKEY' })) } })).data.id, test = async (series, o) => (await a.call('paperSave', { kind: 'series', series, setId: set, opens: Date.now() - 1e3, free: false, ...o })).data.id;
  const t1 = await test(s1), t2 = await test(s2), t3 = await test(s3), t4 = await test(s4, { free: true }), f3 = await test(s3, { free: true }); assert.equal((await a.call('paperSave', { kind: 'series', series: 'nope', setId: set, opens: Date.now(), free: true })).t, 'fail');
  const one = await practice('Serone'), all = await practice('Serall'), none = await practice('Sernone'); await a.call('accessAdd', { emails: 'serone@x.in', ser: [s3] }); await a.call('accessAdd', { emails: 'serall@x.in', all: true });
  // the student's own series come first; the admin's order decides the rest, and a hidden series is not shown
  assert.deepEqual(await names(one), ['Z3*', 'Z1', 'Z2']); assert.deepEqual(await names(all), ['Z1*', 'Z2*', 'Z3*']); assert.deepEqual(await names(none), ['Z1', 'Z2', 'Z3']);
  await a.call('seriesMove', { id: s3, to: 0 }); assert.deepEqual(await names(all), ['Z3*', 'Z1*', 'Z2*']); await a.call('seriesMove', { id: s2, to: 0 }); assert.deepEqual(await names(one), ['Z3*', 'Z2', 'Z1']);
  // a series opens only its own tests
  assert.equal((await get(one, 'test/' + t3)).s, 200); let x = await get(one, 'test/' + t1); assert.deepEqual([x.s, x.locked.name], [403, 'Z1']); for (const id of [t1, t2, t3]) assert.equal((await get(all, 'test/' + id)).s, 200); assert.equal((await get(none, 'test/' + f3)).s, 200, 'free'); assert.equal((await get(all, 'test/' + t4)).s, 400, 'hidden');
  x = await get(one, 'series/' + s3); assert.deepEqual([x.series.have, x.tests.length, x.tests.every((y) => !y.locked)], [true, 2, true]); x = await get(one, 'series/' + s1); assert.deepEqual([x.series.have, x.tests.map((y) => y.locked)], [false, [true]]); assert.equal((await get(one, 'series/' + s4)).s, 400); assert.ok((await get(one, 'series/all')).tests.every((y) => !y.locked)); assert.equal((await get(all, 'series/' + s2)).tests[0].paper, 'csat', 'the series decides the paper');
  const later = await mk({ name: 'Z5', paper: 'gs' }), t5 = await test(later); assert.equal((await get(all, 'test/' + t5)).s, 200, 'all includes series added later'); assert.equal((await get(one, 'test/' + t5)).s, 403);
  // adding a second series keeps the first and its last date; taking one away closes it
  await a.call('accessSet', { key: 'serone@x.in', until: '2099-01-01' }); await a.call('accessAdd', { emails: 'serone@x.in', ser: [s1] }); await sleep(100); let row = a.last.bank.access.find((r) => r.key === 'serone@x.in'); assert.deepEqual([row.ser, row.until, row.all], [[s3, s1], '2099-01-01', false]);
  await a.call('accessSet', { key: 'serone@x.in', ser: [s1] }); assert.equal((await get(one, 'test/' + t3)).s, 403); assert.equal((await get(one, 'test/' + t1)).s, 200);
  // ranks are kept for each series; a guess is saved in test mode and can be taken back
  await put(all, 'start', { date: t1, mode: 't' }); await put(all, 'answer', { date: t1, q: 'zser1', choice: 0, conf: 'guess' }); assert.equal((await get(all, 'test/' + t1)).questions[0].conf, 'guess'); await put(all, 'answer', { date: t1, q: 'zser2', choice: 1, conf: 'guess' }); await put(all, 'answer', { date: t1, q: 'zser2', choice: 1, conf: null }); await put(all, 'finish', { date: t1 });
  assert.deepEqual((await get(all, 'analytics?p=gs')).detail.conf, { guess: { right: 1, wrong: 0, marks: 2 } }); assert.deepEqual((await get(all, 'ranks?p=gs')).tests.map((y) => y.id), [t1]);
  assert.equal((await a.call('seriesDelete', { id: s1 })).t, 'fail', 'it still has a test'); await a.call('dailyDelete', { date: t5 }); assert.equal((await a.call('seriesDelete', { id: later })).t, 'ok');
  // everything comes back from a backup on an empty portal
  const back = await (await fetch(B + '/api/backup', { headers: { cookie } })).json(); assert.equal(back.series[0].name, 'Z2');
  // data saved before there were several series: tests find a home and nobody gains access
  await sleep(700); await halt(); const f = path.join(dir, 'db.json'), db = JSON.parse(fs.readFileSync(f)); db.series = []; db.access = { 'serone@x.in': { email: 'serone@x.in', series: true, mock: false, live: true, until: '', at: 1 }, 'serall@x.in': { email: 'serall@x.in', series: false, mock: true, live: false, until: '', at: 1 } }; fs.writeFileSync(f, JSON.stringify(db));
  for (const [id, kind] of [[t1, 'series'], [t3, 'mock']]) { const g = path.join(dir, 'daily', id + '.json'), d = JSON.parse(fs.readFileSync(g)); delete d.series; d.kind = kind; fs.writeFileSync(g, JSON.stringify(d)); }
  await boot(); assert.equal((await get(one, 'test/' + t1)).s, 200); assert.equal((await get(one, 'test/' + t3)).s, 403); assert.equal((await get(all, 'test/' + t3)).s, 200); assert.equal((await get(one, 'live')).access, true); assert.equal((await get(all, 'live')).access, false);
  a = client('admin'); await a.ready; await sleep(150); row = a.last.bank.access.find((r) => r.key === 'serone@x.in'); assert.deepEqual([row.all, 'series' in row, row.live], [false, false, true]); assert.ok(row.ser.includes('old-series-gs')); assert.ok(a.last.bank.papers.every((y) => a.last.bank.series.some((z) => z.id === y.series)));
  assert.equal((await fetch(B + '/series/' + s1)).status, 200);
});

test('batches: sister tests on new dates, and each student sees only their own batch', async (t) => {
  if (proc.exitCode === null && !proc.killed) await halt(); await boot(); t.after(() => proc.kill());
  cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0]; const a = client('admin'); await a.ready;
  const get = async (c, p) => { const r = await fetch(B + '/api/my/' + p, { headers: { cookie: c } }); return { s: r.status, ...(await r.json()) }; }, put = async (c, p, b) => { const r = await fetch(B + '/api/my/' + p, { method: 'POST', headers: { ...J, cookie: c }, body: JSON.stringify(b) }); return { s: r.status, ...(await r.json()) }; }, ok = async (op, m) => { const r = await a.call(op, m); assert.equal(r.t, 'ok', op + ' ' + JSON.stringify(r)); return r.data; }, no = async (op, m) => assert.equal((await a.call(op, m)).t, 'fail', op);
  const S = (await ok('seriesSave', { name: 'Batch series', paper: 'gs', about: '', link: '', on: true })).id, mine = async (c) => (await get(c, 'series')).series.filter((x) => x.name === 'Batch series').map((x) => [x.id, x.batch, x.have, x.all]);
  const set = (await ok('saveSet', { set: { title: 'Bset', questions: [1, 2].map((n) => ({ id: 'bat' + n, text: 'Batch question ' + n + '?', options: ['a1', 'b1', 'c1', 'd1'], correct: 0, marks: 2, neg: 0.66, subject: 'Polity' })) } })).id, row = (o) => ({ kind: 'series', series: S, setId: set, free: false, ...o }), H = 36e5, D = 864e5, now = Date.now();
  // one Save for several tests: all of them, or none
  await no('papersSave', { rows: [row({ title: 'P1', opens: now - H }), row({ title: 'P2', opens: 0 })] }); assert.equal((await mine(await practice('Bnobody')))[0][3], 0); await ok('papersSave', { rows: [row({ title: 'P1', opens: now - H }), row({ title: 'P2', opens: now + D }), row({ title: 'P3', opens: now + 40 * D, free: true })] }); await sleep(100);
  const P = a.last.bank.papers.filter((x) => x.series === S).sort((x, y) => x.opens - y.opens), old = await practice('Bold'), ev = await practice('Bevery'), fresh = await practice('Bfresh'), none = await practice('Bnone'); await ok('accessAdd', { emails: 'bold@x.in', ser: [S] }); await ok('accessAdd', { emails: 'bevery@x.in', all: true });
  assert.deepEqual((await get(old, 'series/' + S)).plan.map((x) => [x.title, x.out]), [['P1', true], ['P2', false], ['P3', false]], 'the whole schedule, in date order'); assert.deepEqual(await mine(old), [[S, '', true, 3]]); await put(old, 'start', { date: P[0].id, mode: 'p' }); await put(old, 'answer', { date: P[0].id, q: 'bat1', choice: 0 }); await put(old, 'finish', { date: P[0].id });
  await no('batchLaunch', { of: S, batch: '', rows: [{ from: P[0].id, opens: now }] }); await no('batchLaunch', { of: S, batch: 'batch 1', rows: [{ from: P[0].id, opens: now }] }); await no('batchLaunch', { of: S, batch: 'Batch 2', rows: [] }); await no('batchLaunch', { of: S, batch: 'Batch 2', rows: [{ from: P[0].id, opens: 'x' }] });
  // a batch that starts later changes nothing yet
  const late = (await ok('batchLaunch', { of: S, batch: 'March', start: now + 5 * D, rows: [{ from: P[0].id, opens: now + 6 * D }] })).id; assert.deepEqual(await mine(none), [[S, 'Batch 1', false, 3]]); await ok('seriesDelete', { id: late }); assert.ok(!(await mine(none)).some((x) => x[0] === late));
  const B2 = await ok('batchLaunch', { of: S, batch: 'Batch 2', rows: P.map((x, i) => ({ from: x.id, opens: i ? now + i * D : now - H })) }); assert.equal(B2.n, 3); await sleep(100); const Q = a.last.bank.papers.filter((x) => x.series === B2.id).sort((x, y) => x.opens - y.opens); assert.deepEqual(Q.map((x) => [x.title, x.sis, x.free, x.tries]), P.map((x) => [x.title, x.id, x.free, 0]), 'sister tests start with no results');
  await ok('accessAdd', { emails: 'bfresh@x.in', ser: [B2.id] }); assert.deepEqual(await mine(old), [[S, 'Batch 1', true, 3]]); assert.deepEqual(await mine(ev), [[S, 'Batch 1', true, 3]], '“all series” keeps the batch it was given for'); assert.deepEqual(await mine(fresh), [[B2.id, 'Batch 2', true, 3]]); assert.deepEqual(await mine(none), [[B2.id, 'Batch 2', false, 3]]);
  for (const [c, yes, not] of [[old, P[0].id, Q[0].id], [fresh, Q[0].id, P[0].id]]) { assert.equal((await get(c, 'test/' + yes)).s, 200); assert.notEqual((await get(c, 'test/' + not)).s, 200); assert.notEqual((await put(c, 'start', { date: not, mode: 'p' })).s, 200); } assert.equal((await get(fresh, 'series/' + S)).s, 400); assert.equal((await get(none, 'test/' + Q[0].id)).s, 403);
  assert.ok((await get(old, 'test/' + P[0].id)).result, 'results of the first batch stay'); await no('seriesDelete', { id: S }); await ok('batchSave', { id: B2.id, batch: 'Feb batch', start: now - H }); assert.equal((await mine(fresh))[0][1], 'Feb batch'); await ok('seriesSave', { id: S, name: 'Renamed', paper: 'gs', about: '', link: '', on: false }); assert.equal((await get(fresh, 'series')).series.filter((x) => x.id === B2.id).length, 0, 'hiding the series hides every batch');
  // a backup brings batches back with the same access
  const back = await (await fetch(B + '/api/backup', { headers: { cookie } })).json(); assert.deepEqual(back.series.filter((x) => x.of === S).map((x) => x.batch), ['Feb batch']); assert.ok(back.access['bevery@x.in'].allAt < back.series.find((x) => x.id === B2.id).start + 2 * H);
});
test('ranks: percentile inside one test, and the average of the latest five', async (t) => {
  if (proc.exitCode === null && !proc.killed) await halt(); await boot(); t.after(() => proc.kill());
  cookie = (await fetch(B + '/api/login', { method: 'POST', body: '{"password":"secret-pw"}' })).headers.get('set-cookie').split(';')[0]; const a = client('admin'); await a.ready;
  const get = async (c, p) => (await fetch(B + '/api/my/' + p, { headers: { cookie: c } })).json(), put = (c, p, b) => fetch(B + '/api/my/' + p, { method: 'POST', headers: { ...J, cookie: c }, body: JSON.stringify(b) });
  const S = (await a.call('seriesSave', { name: 'Rank series', paper: 'gs', on: true })).data.id, set = (await a.call('saveSet', { set: { title: 'Rset', questions: [1, 2, 3].map((n) => ({ id: 'rnk' + n, text: 'Rank question ' + n + '?', options: ['a1', 'b1', 'c1', 'd1'], correct: 0, marks: 2, neg: 0, subject: 'Economy' })) } })).data.id;
  const who = []; for (const n of ['Ra', 'Rb', 'Rc', 'Rd']) who.push(await practice(n)); const ids = [], take = async (i, right) => { const c = who[i], d = ids[ids.length - 1]; await put(c, 'start', { date: d, mode: 't' }); for (let q = 1; q <= 3; q++) await put(c, 'answer', { date: d, q: 'rnk' + q, choice: q <= right ? 0 : 1 }); await put(c, 'finish', { date: d }); };
  const plan = [[3, 2, 1, 1], [0, 1, 2, 3], [3, 2, 1, 0], [3, 2, 1, 0], [3, 2, 1, 0], [3, 2, 1, 0]]; // the first student comes first, last, then first four times
  for (const [k, marks] of plan.entries()) { ids.push((await a.call('paperSave', { kind: 'series', series: S, setId: set, free: true, opens: Date.now() - 1e3, title: 'R' + k })).data.id); for (const [i, r] of marks.entries()) await take(i, r);
    if (k === 0) { const r = await get(who[0], 'ranks?p=gs'); assert.deepEqual([r.overall.n, r.overall.pct], [1, 75]); const l = await get(who[3], 'ranks?p=gs&t=' + ids[0]); assert.deepEqual([l.test.pct, l.test.top.map((x) => x.pct)], [0, [75, 50, 0, 0]], 'equal marks, equal percentile'); } if (k === 1) assert.deepEqual((await get(who[0], 'ranks?p=gs')).overall.pct, 37.5); }
  const r = await get(who[0], 'ranks?p=gs&t=' + ids[1]); assert.deepEqual([r.overall.n, r.overall.pct, r.tests.length], [5, 60, 6], 'the oldest of six is left out'); assert.deepEqual([r.test.score, r.test.max, r.test.sub, r.test.pct], [0, 6, 'Economy', 0]); assert.deepEqual((await get(who[0], 'ranks?p=csat')).tests, []);
});
test('a pasted schedule is read and matched to the right tests', () => {
  const { readSchedule: rd, matchSchedule: mt } = require('../public/builder.js'), T = ['Polity Test 1', 'Polity Test 2', 'Economy Test 1', 'Full Mock 10'].map((title, i) => ({ from: 'f' + i, title })), g = (text) => { const m = mt(rd(text, 2027), T); return [Object.fromEntries([...m.got].map(([k, x]) => [k, x.date + (x.time && ' ' + x.time)])), m.lost.length]; };
  assert.deepEqual(g('S.No\tDate\tTest\n1\t12/01/2027\tEconomy Test 1\n2\t15/01/2027\tPolity Test 02\n3\t18/01/27\tPolity test-1'), [{ f2: '2027-01-12', f1: '2027-01-15', f0: '2027-01-18' }, 0]);
  assert.deepEqual(g('12 Jan 2027, 6 PM, Polity Test 1\nFri, 15th January 6:30 pm – Polity Test 2\nFull Mock 10: Feb 3, 2027 09:30\nGeography Test 1 - 1 March'), [{ f0: '2027-01-12 18:00', f1: '2027-01-15 18:30', f3: '2027-02-03 09:30' }, 1]);
  assert.deepEqual(g('20 Dec\n30 Dec\n2 Jan\n2028-01-09'), [{ f0: '2027-12-20', f1: '2027-12-30', f2: '2028-01-02', f3: '2028-01-09' }, 0], 'dates only go in order, across the new year'); assert.deepEqual(g('31/02/2027 Polity Test 1\nhello'), [{}, 0]);
});
