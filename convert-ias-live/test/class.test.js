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
  s2[0].send({ t: 'answer', round: r4.id, choice: 0 }); await sleep(80); s2[0].send({ t: 'answer', round: r4.id, choice: 1 }); await sleep(80); assert.match(s2[0].last.refused.msg, /final/);
  s2[1].send({ t: 'answer', round: r4.id, choice: 1 }); s2[2].send({ t: 'answer', round: r4.id, choice: 1 }); await sleep(250);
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
  assert.equal((await my('Asha', 'review/' + id)).items.length, 4); assert.equal((await my('Asha', 'mistakes')).items.length, 1);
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
  assert.deepEqual(await (await fetch(B + '/api/restore', { method: 'POST', body: bk, headers: { cookie } })).json(), { sets: 2, sessions: 1 });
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
  await fetch(B + '/api/my/profile', { method: 'POST', headers: { ...J, cookie: c }, body: '{"name":"Asha R","phone":"+91 98765 43210","year":"2027"}' }); await go(jwt(base)); // signing in again keeps her details
  const again = (await (await fetch(B + '/api/my/home', { headers: { cookie: c } })).json()).me; assert.deepEqual([again.name, again.year], ['Asha R', '2027']); a.ws.terminate();
});
