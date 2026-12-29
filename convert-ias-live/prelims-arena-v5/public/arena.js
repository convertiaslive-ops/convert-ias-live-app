'use strict';
// The first page, the four sections, starting a test, test mode, ranks and class recordings.
const svg = (d, cls) => { const e = h('span', { class: 'ic ' + (cls || ''), 'aria-hidden': 'true', raw: d }); e.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; return e; };
const IC = {
  daily: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.8V6.500M16 2.800V6.500M9 15l2 2 4-4"/>', series: '<path d="M12 3 3 7.500l9 4.5 9-4.500z"/><path d="m3 12 9 4.5 9-4.500M3 16.5 12 21l9-4.5"/>',
  live: '<rect x="2.5" y="5" width="13.5" height="14" rx="3"/><path d="m16 10 5.5-3v10L16 14"/>', mock: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.500v4l2.5 1.800M9.5 2.500h5M12 2.500V6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>', flame: '<path d="M12 2.500c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 .9-3.4 2-4.5.2 1.5.9 2.3 1.7 2.600C10 8.5 10 5.5 12 2.500z"/>', play: '<path d="M8 5.500v13l10.5-6.500z"/>',
};
const SECT = {
  daily: { t: 'Daily Test', href: '/daily', d: 'A short test every day, free for everyone.' },
  series: { t: 'Prelims Test Series', href: '/series', d: 'Full sectional and subject tests for Prelims.', get: ['Every test in the Prelims Test Series, as each one opens', 'Practice mode with instant answers, or test mode like the exam', 'Detailed solutions, and your rank in every test'] },
  live: { t: 'Live Test', href: '/live', d: 'Solve questions with your teacher, live.', get: ['Every live test, solved question by question with your teacher', 'Recordings of classes you miss, with the same questions at the same moments', 'Your rank in each live test'] },
  mock: { t: 'Mock Test', href: '/mock', d: 'The full exam, against the clock.', get: ['Full-length mock tests with exam timing', 'Your score, solutions and rank as soon as you submit', 'Static and current affairs analysis after each mock'] },
};
const PLUS = 'Prelims Arena Plus';
const nTests = (n, w) => n + ' ' + (w || 'test') + (n === 1 ? '' : 's');

/* ---------- the first page ---------- */
function home(d) {
  const t = d.test, c = open[0], s = d.streak.cur, X = [];
  const tile = (k, line, pill, tone, cta, on) => X.push(h('a', { class: 'tile t-' + k + (on ? ' on' : ''), href: k === 'daily' && t && t.today ? '/test/' + t.date : k === 'live' && on ? '/c/' + c.code : SECT[k].href, 'data-nav': true, key: k }, h('div', { class: 'tileh' }, svg(IC[k]), pill && h('span', { class: 'pill ' + (tone || '') }, pill === 'Locked' && svg(IC.lock, 'sm'), pill)), h('h2', {}, SECT[k].t), h('p', {}, line), h('span', { class: 'go' }, cta)));
  tile('daily', !t ? 'The first test appears here soon.' : t.today ? (t.state === 'done' ? 'Done. You scored ' + t.score + ' of ' + t.max + '.' : t.state === 'going' ? t.title + ', ' + t.answered + ' of ' + t.n + ' answered.' : t.title + ', ' + t.n + ' questions.') : 'Today’s test is not out yet. Past tests are open.', 'Free', 'ok', !t || !t.today ? 'See all tests' : t.state === 'done' ? 'See my result' : t.state === 'going' ? 'Continue' : 'Start test');
  const paidTile = (k) => { const x = d[k], lock = !x.open && !x.free; tile(k, x.todo ? nTests(x.todo) + (x.open ? ' waiting for you.' : ' open to everyone right now.') : x.next ? 'Next: ' + x.next.title + ', ' + when(x.next.opens) + '.' : x.n && x.open ? 'You are up to date.' : SECT[k].d, lock ? 'Locked' : !x.open ? 'Free test open' : '', lock ? '' : 'ok', lock ? 'See what is inside' : 'Open'); };
  paidTile('series');
  const on = c && (c.live || c.soon) && !c.locked, missed = d.live.missed;
  tile('live', c ? c.title + (c.live ? ' is on now.' : c.soon ? ' is open.' : ', ' + when(c.startsAt) + '.') : missed ? nTests(missed, 'recording') + ' to catch up on.' : SECT.live.d, c && c.live ? 'On now' : c && c.locked ? 'Locked' : c && c.free ? 'Free class' : !d.live.open && !missed ? 'Locked' : '', c && c.live ? 'hot' : c && c.locked ? '' : 'ok', on ? 'Join now' : 'Open', on);
  paidTile('mock');
  return [h('div', { class: 'hello' }, h('h1', {}, 'Hello, ' + me.name.split(' ')[0]), h('div', { class: 'streak' + (s ? ' lit' : ''), role: 'img', 'aria-label': s + ' day streak' }, svg(IC.flame), h('b', {}, s), h('span', {}, 'day streak'))), h('div', { class: 'tiles' }, X)];
}

/* ---------- the four sections ---------- */
function lockCard(k, email) {
  const s = (cfg && cfg.sub) || {}, x = SECT[k];
  return h('section', { class: 'qc lockc', key: 'lock' }, h('div', { class: 'qch' }, svg(IC.lock), h('h2', {}, x.t + ' is part of ' + PLUS)), s.text && h('p', { class: 'pre' }, s.text), h('ul', { class: 'gets' }, x.get.map((g) => h('li', {}, g))),
    s.link ? h('div', {}, h('a', { class: 'btn main', href: s.link, target: '_blank', rel: 'noopener' }, s.button || 'Get ' + PLUS)) : h('p', {}, h('b', {}, 'To get ' + PLUS + ', contact Convert IAS.')),
    h('p', { class: 'hint' }, 'Already have ' + PLUS + '? You are signed in as ' + (email || me.email) + '. Access works only with the email address you gave us.'));
}
function row(t) {
  const act = t.locked ? h('span', { class: 'pill' }, svg(IC.lock, 'sm'), 'Locked') : !t.out ? h('span', { class: 'pill amb' }, 'Opens ' + when(t.opens)) : h('a', { class: 'btn' + (t.state === 'done' ? '' : ' main'), href: '/test/' + t.date, 'data-nav': true }, t.state === 'done' ? 'Review' : t.state === 'going' ? 'Continue' : 'Start');
  return h('li', { key: t.date, class: t.locked ? 'lockd' : '' }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, t.title), h('span', { class: 'small' }, [t.kind === 'daily' ? nice(t.date) : t.out && day(t.opens), nTests(t.n, 'question'), t.mins && t.mins + ' minutes'].filter(Boolean).join(', '))), t.kind !== 'daily' && t.free && h('span', { class: 'pill ok' }, 'Free'), t.state === 'done' && h('div', { class: 'scr' }, h('b', {}, t.score), h('span', { class: 'small' }, 'of ' + t.max)), act);
}
function section(d) {
  const k = d.kind, x = SECT[k], L = d.tests, today = k === 'daily' && L[0] && L[0].date === istToday() ? L[0] : null, rest = L.filter((t) => t !== today), can = rest.filter((t) => !t.locked), lock = rest.filter((t) => t.locked);
  return [h('h1', {}, x.t), today && h('section', { class: 'hero' }, h('div', { class: 'grow' }, h('span', { class: 'pill' }, 'Today'), h('h2', {}, today.title), h('p', {}, today.state === 'done' ? 'You scored ' + today.score + ' of ' + today.max + '.' : nTests(today.n, 'question') + (today.state === 'going' ? ', ' + today.answered + ' answered so far.' : '.'))), h('a', { class: 'btn main big', href: '/test/' + today.date, 'data-nav': true }, today.state === 'done' ? 'See my result' : today.state === 'going' ? 'Continue' : 'Start test')),
    !d.open && can.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'Open to everyone'), h('ul', { class: 'list' }, can.map(row))), !d.open && lockCard(k, d.email),
    d.open && rest.length > 0 && h('section', { class: 'qc' }, k === 'daily' && h('h2', {}, today ? 'Earlier tests' : 'Tests so far'), h('ul', { class: 'list' }, can.map(row))), !d.open && lock.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'Inside'), h('ul', { class: 'list' }, lock.map(row))),
    !L.length && h('div', { class: 'qc' }, h('p', {}, k === 'daily' ? 'No tests yet. The first one will appear here on its day.' : 'No tests here yet. New ones will appear on this page.'))];
}
const istToday = () => new Date(Date.now() + 198e5).toISOString().slice(0, 10);
function livePage(d) {
  const up = d.open, miss = d.past.filter((x) => !x.attended && x.rec && !x.locked && x.state !== 'done'), lock = d.past.filter((x) => x.locked), been = d.past.filter((x) => !x.locked && !miss.includes(x));
  const info = (x) => [day(x.at), nTests(x.n, 'question')].join(', ');
  return [h('h1', {}, SECT.live.t),
    up.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'Now and next'), h('ul', { class: 'list' }, up.map((x) => h('li', { key: x.code, class: x.locked ? 'lockd' : '' }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title), h('span', { class: 'small' }, x.live ? 'On now' + (x.online ? ', ' + x.online + ' inside' : '') : x.soon ? 'Open now' : when(x.startsAt) + ', ' + until(x.startsAt))), !d.access && x.free && h('span', { class: 'pill ok' }, 'Free'), x.locked ? h('span', { class: 'pill' }, svg(IC.lock, 'sm'), 'Locked') : h('a', { class: 'btn' + (x.live || x.soon ? ' main' : ''), href: '/c/' + x.code, 'data-nav': true }, x.live || x.soon ? 'Join now' : 'Open waiting room'))))),
    miss.length > 0 && h('section', { class: 'qc' }, h('div', {}, h('h2', {}, 'Classes you missed'), h('p', { class: 'hint' }, 'Watch the recording. Each question comes up when the teacher asked it, just like in the class.')), h('ul', { class: 'list' }, miss.map((x) => h('li', { key: x.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title), h('span', { class: 'small' }, info(x))), h('a', { class: 'btn main', href: '/replay/' + x.id, 'data-nav': true }, svg(IC.play, 'sm'), x.state === 'going' ? 'Continue' : 'Watch and solve'))))),
    !d.access && (up.some((x) => x.locked) || lock.length || !up.length) && lockCard('live'),
    been.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'Classes you have done'), h('ul', { class: 'list' }, been.map((x) => h('li', { key: x.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title), h('span', { class: 'small' }, info(x) + (x.attended ? '' : ', recording'))), x.rec && h('a', { class: 'btn', href: '/replay/' + x.id, 'data-nav': true }, 'Recording'), x.attended && h('a', { class: 'btn', href: '/review/' + x.id, 'data-nav': true }, 'Review'))))),
    lock.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'Past classes in ' + PLUS), h('ul', { class: 'list' }, lock.map((x) => h('li', { key: x.id, class: 'lockd' }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title), h('span', { class: 'small' }, info(x))), h('span', { class: 'pill' }, svg(IC.lock, 'sm'), 'Locked'))))),
    d.access && !up.length && !d.past.length && h('div', { class: 'qc' }, h('p', {}, 'No live test is planned yet. The next one will appear here.')),
    h('div', { class: 'codel' }, h('span', {}, 'Have a class code?'), codeForm())];
}

/* ---------- starting a test ---------- */
function intro(d) {
  const go = (mode) => async () => { if (T && T.busy) return; T = { busy: true, wait: mode }; render(); try { const n = await post('/api/my/start', { date: d.date, mode }); page.d = { ...n, me }; T = null; scrollTo(0, 0); if (n.left != null) examClock(n); } catch (e) { T = null; toast(e.message, true); } render(); };
  const M = { p: ['Practice mode', 'Learn as you go', ['The right answer and solution appear as soon as you mark each question', 'Your first answer is final', 'No overall time limit'], 'Start in practice mode', IC.play], t: ['Test mode', 'Like the real exam', ['Answers, solutions and your score appear only after you submit the whole test', 'Move around and change answers until you submit', d.mins ? d.mins + ' minutes in all. It submits by itself when time runs out' : 'No overall time limit'], 'Start in test mode', IC.mock] };
  return h('div', { class: 'intro', key: 'intro' }, h('div', {}, h('p', { class: 'small' }, h('a', { href: SECT[d.kind].href, 'data-nav': true }, SECT[d.kind].t)), h('h1', {}, d.title), h('p', { class: 'hint' }, [nTests(d.n, 'question'), d.max + ' marks', '+' + d.marks + ' for right' + (d.neg ? ', −' + d.neg + ' for wrong' : '')].join('  ·  '))),
    d.modes.length > 1 && h('h2', {}, 'How do you want to take it?'),
    h('div', { class: 'modes' + (d.modes.length > 1 ? '' : ' one') }, d.modes.map((k) => { const [t, s, pts, cta, ic] = M[k]; return h('section', { class: 'mode m-' + k, key: k }, svg(ic), h('div', {}, h('h3', {}, t), h('p', { class: 'hint' }, s)), h('ul', {}, pts.map((p) => h('li', {}, p))), h('button', { class: 'btn main', disabled: !!(T && T.busy), onclick: go(k) }, T && T.wait === k ? 'Starting…' : cta)); })),
    h('p', { class: 'hint' }, 'You take each test once, and that attempt is ranked' + (d.modes.length > 1 ? ' in either mode.' : '.')));
}

/* ---------- test mode ---------- */
let queue = Promise.resolve();
const examClock = (d) => clock.set(d.left == null ? null : { status: 'open', remaining: d.left, duration: d.left > (d.full || 0) ? (d.full = d.left) : d.full });
function submitExam(d) {
  bankTime(d); T = { ...T, busy: true, ask: false }; render();
  queue = queue.then(() => post('/api/my/finish', { date: d.date })).then((n) => { store.set('mcq_el_' + d.date, null); T = null; clock.set(null); page.d = { ...n, me }; scrollTo(0, 0); render(); }).catch((e) => { if (T) T.busy = false; toast(e.message, true); render(); });
}
function bankTime(d) { const q = d.questions[T.i], e = spent(d.date), ms = T.had + Math.min(9e5, Date.now() - T.t0); e[q.id] = ms; store.set('mcq_el_' + d.date, JSON.stringify(e)); T.had = ms; T.t0 = Date.now(); return ms; }
function examGo(d, i) { if (T && T.i != null) bankTime(d); T = { i, t0: Date.now(), had: spent(d.date)[d.questions[i].id] || 0 }; scrollTo(0, 0); render(); }
function exam(d) {
  const Q = d.questions;
  if (!T || T.i == null) { setTimeout(() => { if (page && page.d === d && (!T || T.i == null)) { examGo(d, Math.max(0, Q.findIndex((q) => q.picked == null))); if (d.left != null) examClock(d); } }); return h('p', { class: 'small' }, 'Opening the test…'); }
  const i = T.i, q = Q[i], done = Q.filter((x) => x.picked != null).length, left = Q.length - done;
  const save = (c) => { const was = q.picked; if (c === was || T.busy) return; q.picked = c; const ms = bankTime(d); render();
    queue = queue.then(() => post('/api/my/answer', c == null ? { date: d.date, q: q.id, choice: null, clear: true } : { date: d.date, q: q.id, choice: c, ms })).then((n) => { if (n.done) { T = null; clock.set(null); page.d = { ...n, me }; toast('Time is up. Your test has been submitted.'); render(); } }).catch((e) => { q.picked = was; toast('That answer was not saved. ' + e.message, true); render(); }); };
  return h('div', { class: 'qstack', key: 'ex' + q.id },
    d.left != null && h('div', { class: 'exbar' }, h('span', {}, 'Time left'), h('b', { 'data-clock': '1', raw: 'clock', role: 'timer' }), h('span', { class: 'hint' }, done + ' of ' + Q.length + ' answered')),
    qcard({ key: 'e' + q.id, head: 'Question ' + (i + 1) + ' of ' + Q.length, pill: q.q.subject, q: q.q, pick: q.picked, locked: false, set: (k) => save(k), extra: h('div', { class: 'acts' }, h('button', { class: 'btn', disabled: i === 0, onclick: () => examGo(d, i - 1) }, 'Previous'), i < Q.length - 1 ? h('button', { class: 'btn main', onclick: () => examGo(d, i + 1) }, q.picked == null ? 'Skip for now' : 'Next question') : h('button', { class: 'btn main', disabled: T.busy, onclick: () => { T.ask = true; render(); } }, 'Submit test'), q.picked != null && h('button', { class: 'btn plainb', onclick: () => save(null) }, 'Clear answer')) }),
    T.ask && h('section', { class: 'qc ask2', key: 'ask', role: 'alert' }, h('h2', {}, 'Submit the test?'), h('p', {}, left ? 'You have answered ' + done + ' of ' + Q.length + '. ' + left + (left === 1 ? ' is' : ' are') + ' still blank.' : 'You have answered all ' + Q.length + ' questions.', ' You cannot change answers after this.'), h('div', { class: 'acts' }, h('button', { class: 'btn main', disabled: T.busy, onclick: () => submitExam(d) }, 'Submit now'), h('button', { class: 'btn', onclick: () => { T.ask = false; render(); } }, 'Keep working'))),
    progress('All questions', Q.map((x) => (x.picked != null ? 'a' : 'n')), i, (k) => examGo(d, k), !T.ask && h('div', { class: 'acts' }, h('button', { class: 'btn', disabled: T.busy, onclick: () => { T.ask = true; render(); const a = document.querySelector('.ask2'); if (a) a.scrollIntoView({ block: 'center' }); } }, 'Submit test')), 'Purple: answered. White: not answered. Nothing is marked right or wrong until you submit.'));
}
setInterval(() => { const d = page && page.for === location.pathname && where().a === 'test' ? page.d : null; if (d && d.mode === 't' && !d.done && d.left != null && T && T.i != null && !T.busy && clock.on && clock.ms() === 0) { toast('Time is up. Submitting your test.'); submitExam(d); } }, 500);

/* ---------- ranks ---------- */
let rkKind = 'daily', rkView = 'all', rkTest = '';
const RKN = { daily: 'Daily tests', live: 'Live tests', series: 'Prelims series', mock: 'Mock tests' };
function ranks(d) {
  const to = (o) => { ({ kind: rkKind = rkKind, view: rkView = rkView, test: rkTest = '' } = o); load(true); render(); };
  const table = (b, tests) => [b.me && h('div', { class: 'myrank' }, h('span', {}, 'Your rank'), h('b', {}, b.me.rank), h('span', {}, 'of ' + b.of + ', with ' + b.me.score + ' marks')), h('table', { class: 'board' }, h('thead', {}, h('tr', {}, h('th', {}, 'Rank'), h('th', {}, 'Name'), tests && h('th', { class: 'n' }, 'Tests'), h('th', { class: 'n' }, tests ? 'Total marks' : 'Marks'))), h('tbody', {}, b.rows.map((r) => h('tr', { class: r.me ? 'me' : r.rank <= 3 ? 'lead' : '' }, h('td', {}, r.rank), h('td', {}, r.name + (r.me ? ' (you)' : '')), tests && h('td', { class: 'n' }, r.tests), h('td', { class: 'n' }, r.score)))))];
  const o = d.overall, more = d.need - d.given;
  return [h('h1', {}, 'Ranks'), h('div', { class: 'segm' }, d.kinds.map((k) => h('button', { class: d.kind === k ? 'on' : '', 'aria-pressed': String(d.kind === k), onclick: () => to({ kind: k, view: 'all' }) }, RKN[k]))),
    h('div', { class: 'chips' }, [['all', 'Overall rank'], ['test', 'Test-wise rank']].map(([k, t]) => h('button', { class: 'chip' + (rkView === k ? ' on' : ''), 'aria-pressed': String(rkView === k), onclick: () => to({ view: k }) }, t))),
    rkView === 'all' ? h('section', { class: 'qc', key: 'all' + d.kind }, h('div', {}, h('h2', {}, 'Overall rank, ' + RKN[d.kind].toLowerCase()), h('p', { class: 'hint' }, 'Total marks from every ' + SRC[d.kind].toLowerCase() + ', for students who have taken at least ' + d.need + '.')), more > 0 && h('p', { class: 'note' }, d.given ? 'You have taken ' + nTests(d.given) + '. Take ' + more + ' more to get an overall rank.' : 'Take ' + d.need + ' tests to get an overall rank.', ' Your rank in each test is under Test-wise rank.'), o.rows.length ? table(o, true) : h('p', {}, 'Nobody has taken ' + d.need + ' tests yet.'))
      : d.test ? h('section', { class: 'qc', key: 'one' + d.test.id }, h('div', {}, h('button', { class: 'btn plainb back', onclick: () => to({ view: 'test' }) }, 'Back to all tests')), h('div', {}, h('h2', {}, d.test.title), h('p', { class: 'hint' }, day(d.test.at))), d.test.rows.length ? table(d.test) : h('p', {}, 'No scores yet.'))
        : h('section', { class: 'qc', key: 'tests' + d.kind }, !d.tests.length ? h('p', {}, 'No ' + SRC[d.kind].toLowerCase() + ' has a result yet.') : h('ul', { class: 'list' }, d.tests.map((t) => h('li', { key: t.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, t.title), h('span', { class: 'small' }, day(t.at) + ', ' + nTests(t.of, 'student'))), t.rank && h('div', { class: 'scr' }, h('b', {}, 'Rank ' + t.rank), h('span', { class: 'small' }, t.score + ' marks')), h('button', { class: 'btn', onclick: () => to({ view: 'test', test: t.id }) }, 'See ranks'))))),
    h('p', { class: 'hint' }, d.kind === 'daily' ? 'Daily tests are ranked when taken on their own day.' : d.kind === 'live' ? 'Ranks are for students who were in the live class, not those who watched the recording.' : 'Every student who submits the test is ranked.')];
}

/* ---------- recordings ---------- */
let R = null; // the recording being watched
function ytReady() { return new Promise((ok, no) => { if (window.YT && window.YT.Player) return ok(); const old = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { if (old) old(); ok(); }; if (!document.getElementById('ytapi')) { const s = document.createElement('script'); s.id = 'ytapi'; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { s.remove(); no(new Error('blocked')); }; document.head.append(s); } setTimeout(() => no(new Error('slow')), 12000); }); }
function openReplay(d) {
  R = { id: d.id, i: -1, ph: '', pick: null, conf: null, seen: 0, base: null }; const mine = R;
  const by = () => { if (R === mine && !R.ready) { R.manual = true; render(); } }; // the video cannot report its time, so the student moves the questions along
  requestAnimationFrame(() => { const box = document.getElementById('yt'); if (!box) return;
    ytReady().then(() => { if (R !== mine) return; const el = document.createElement('div'); box.replaceChildren(el);
      R.player = new window.YT.Player(el, { videoId: d.video.yt, width: '100%', height: '100%', playerVars: { rel: 0, playsinline: 1, origin: location.origin, start: Math.max(0, Math.floor(Number(store.get('arena_rp_' + d.id)) || 0)) }, events: { onReady: () => { if (R === mine) { R.ready = true; R.manual = false; render(); } }, onError: () => { if (R === mine) { R.ready = false; R.bad = true; R.manual = true; render(); } }, onStateChange: () => rpTick(true) } }); setTimeout(by, 12000); }).catch(by); });
}
function rpTime() {
  if (!R) return null; if (R.manual) return R.base == null ? null : R.base + (Date.now() - R.t0) / 1000;
  try { return R.ready ? R.player.getCurrentTime() : null; } catch { return null; }
}
const rpPlaying = () => { if (R.manual) return true; try { return R.player.getPlayerState() === 1; } catch { return false; } };
function rpTick(force) {
  const d = page && page.for === location.pathname && where().a === 'replay' ? page.d : null; if (!d || !R || R.id !== d.id || R.over) return;
  let t = rpTime(); if (t == null) return; const Q = d.questions;
  let i = -1; for (let k = 0; k < Q.length; k++) if (Q[k].at <= t + 0.05) i = k; if (R.manual) i = Math.min(i, R.mi);
  const q = Q[i], off = q ? t - q.at : 0, ph = !q ? 'wait' : off < q.close ? 'open' : off < q.show ? 'closed' : 'show', play = rpPlaying(), left = q ? (q.close - off) * 1000 : 0;
  if (Math.abs(t - R.seen) > 4) { store.set('arena_rp_' + d.id, String(Math.floor(t))); R.seen = t; }
  const moved = i !== R.i || ph !== R.ph; if (!moved && !force && play === R.play && (ph !== 'open' || Math.abs((clock.ms() || 0) - left) < 900)) return;
  if (i !== R.i) { R.pick = q && q.picked != null ? q.picked : null; R.conf = null; const s = document.querySelector('.sheet'); if (s) s.scrollTop = 0; }
  R.i = i; R.ph = ph; R.play = play; clock.set(ph === 'open' && q.timed ? { status: play ? 'open' : 'paused', remaining: left, duration: q.close * 1000 } : null);
  if (ph === 'show' && q && !q.open && !q.busy) { q.busy = true; queue = queue.then(() => post('/api/my/replay', { id: d.id, r: q.id, show: true, ...(q.picked != null ? { choice: q.picked, conf: q.conf, ms: q.ms } : {}) })).then((n) => { Object.assign(q, n); q.busy = false; render(); }).catch(() => { setTimeout(() => { q.busy = false; R && (R.ph = ''); }, 3000); }); }
  render();
}
setInterval(rpTick, 250);
async function rpDone(d, again) { try { const n = await post('/api/my/replay', { id: d.id, done: true }); if (R && R.player && R.player.pauseVideo) try { R.player.pauseVideo(); } catch {} if (!n.ok) page.d = { ...n, me }; R = { ...(R || {}), id: d.id, over: true }; clock.set(null); rv = { i: 0 }; scrollTo(0, 0); } catch (e) { toast(e.message, true); } render(); }
function rpAnswer(d, q, c, conf) { q.picked = c; R.pick = c; q.conf = conf; q.ms = Math.max(0, Math.round((rpTime() - q.at) * 1000)); render(); queue = queue.then(() => post('/api/my/replay', { id: d.id, r: q.id, choice: c, conf, ms: q.ms })).catch(() => {}); }
function replayPage(d) {
  const Q = d.questions;
  if ((d.done && !R) || (R && R.over)) {
    const g = Q.filter((q) => q.open), ok = g.filter((q) => q.mine === q.correct), no = g.filter((q) => q.mine != null && q.mine !== q.correct), sc = Math.round((ok.reduce((n, q) => n + q.q.marks, 0) - no.reduce((n, q) => n + q.q.neg, 0)) * 100) / 100;
    return draw(app, shell(h('section', { class: 'hero res' }, h('div', { class: 'grow' }, h('span', { class: 'pill' }, 'Recording, ' + day(d.at)), h('h1', {}, sc + ' marks'), h('p', {}, d.title + '. ' + ok.length + ' right, ' + no.length + ' wrong, ' + (Q.length - ok.length - no.length) + ' blank. ' + (d.attended ? 'These are your answers from the live class.' : 'Recordings count in your analysis, not in the ranks.'))), h('button', { class: 'btn', onclick: () => { store.set('arena_rp_' + d.id, null); openReplay(d); render(); } }, 'Watch again')), g.length > 0 && reviewer(g, rv, d.title, h('a', { class: 'btn main', href: '/live', 'data-nav': true }, 'Back to live tests'))));
  }
  if (!R || R.id !== d.id) openReplay(d);
  const q = Q[R.i], n = Q[R.i + 1], codes = Q.map((x, k) => (x.open && (k < R.i || (k === R.i && R.ph === 'show') || !d.attended) ? (x.mine == null ? 's' : x.mine === x.correct ? 'r' : 'w') : x.picked != null && !d.attended ? 'a' : 'n')), clockText = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const next = (k) => { if (R.manual) { R.mi = k; R.base = Q[k].at; R.t0 = Date.now(); } else { R.player.seekTo(Math.max(0, Q[k].at - 1), true); } R.i = -2; rpTick(true); };
  let c;
  if (!q) c = h('div', { class: 'wait', key: 'w' }, h('img', { src: '/icon.png', alt: '', width: 84, height: 84, class: 'spin' }), h('h2', {}, R.manual ? 'Ready when you are' : 'Press play to begin'), h('p', {}, R.manual ? 'Play the video, and show each question when the teacher asks it.' : Q.length ? 'The first question comes up at ' + clockText(Q[0].at) + ' in the video.' : ''), R.manual ? h('button', { class: 'btn main', onclick: () => next(0) }, 'Show question 1') : R.ready && h('button', { class: 'btn', onclick: () => next(0) }, 'Go to the first question'));
  else {
    const shown = R.ph === 'show' && q.open ? q : null, old = q.open && !shown, [line, tone] = shown ? resultLine(q, q.q) : [R.ph === 'open' ? (old ? (q.picked == null ? 'You left this blank earlier.' : 'You answered ' + LET[q.picked] + ' earlier.') : q.picked != null ? LET[q.picked] + ' selected. You can change it until time runs out.' : '') : q.picked == null ? 'Time is up. No answer was saved.' : 'Time is up. Your answer ' + LET[q.picked] + ' is saved.', ''];
    c = h('div', { class: 'qstack', key: q.id }, qcard({ key: q.id, head: 'Question ' + q.n, pill: q.q.subject, timed: R.ph === 'open' && q.timed, q: q.q, pick: q.picked, conf: q.conf, locked: R.ph !== 'open' || q.open, set: (k) => rpAnswer(d, q, k, q.conf), setConf: (v) => { if (q.picked != null) rpAnswer(d, q, q.picked, v); else { q.conf = v; render(); } }, shown, line, tone, extra: shown && h('div', { class: 'acts' }, saveBtn(q)) }), shown && solutionCard(q), shown && whyCard(q));
  }
  draw(app, h('div', { class: 'split emb', style: '--w:' + split + '%' }, h('section', { class: 'video', key: 'v' }, R.bad ? h('div', { class: 'launchbox badv' }, h('h2', {}, 'The video cannot play here'), h('a', { class: 'btn main', href: d.video.url, target: '_blank', rel: 'noopener' }, 'Open it on YouTube')) : h('div', { id: 'yt', class: 'ytbox', raw: 'yt' + d.id })), h('div', { class: 'grip', onpointerdown: grip, role: 'separator', 'aria-label': 'Drag to resize' }),
    h('section', { class: 'sheet', key: 't' }, h('div', { class: 'mybar' }, h('a', { href: '/live', 'data-nav': true, class: 'mk', 'aria-label': 'Back to live tests' }, h('img', { src: '/icon.png', alt: 'Prelims Arena', width: 34, height: 34 })), h('span', { class: 'who' }, d.title), h('span', { class: 'pill' }, 'Recording')), c,
      h('div', { class: 'qstack rpend' }, progress('Questions in this class', codes, R.i, R.manual ? null : (k) => next(k), h('div', { class: 'acts' }, R.manual && q && n && h('button', { class: 'btn main', onclick: () => next(R.i + 1) }, 'Show question ' + n.n), !d.attended && h('button', { class: 'btn' + (q && !n && R.ph === 'show' ? ' main' : ''), onclick: () => rpDone(d) }, 'Finish and see my score')), R.manual ? 'Green: correct. Red: incorrect. Grey: blank.' : 'Tap a number to jump to that moment in the video.')))));
}
