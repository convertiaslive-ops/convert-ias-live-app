'use strict';
// The first page, the four sections, starting a test, test mode, ranks and class recordings.
const svg = (d, cls) => { const e = h('span', { class: 'ic ' + (cls || ''), 'aria-hidden': 'true', raw: d }); e.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; return e; };
const IC = {
  daily: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.8V6.500M16 2.800V6.500M9 15l2 2 4-4"/>', series: '<path d="M12 3 3 7.500l9 4.5 9-4.500z"/><path d="m3 12 9 4.5 9-4.500M3 16.5 12 21l9-4.5"/>',
  live: '<rect x="2.5" y="5" width="13.5" height="14" rx="3"/><path d="m16 10 5.5-3v10L16 14"/>', mock: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.500v4l2.5 1.800M9.5 2.500h5M12 2.500V6"/>',
  flag: '<path d="M6 21V4M6 4.500h11.500l-2.500 4 2.500 4H6"/>', find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.500 15.500 5 5"/>', home: '<path d="M3.500 11.500 12 4l8.500 7.500M6 10v10h12V10"/>', book: '<rect x="5" y="4" width="14" height="16.5" rx="2"/><path d="M9 4v16.500"/>', bars: '<path d="M4.500 12.500h3.500v8H4.500zM10.250 4h3.500v16.500h-3.500zM16 9h3.500v11.500H16z"/>', line: '<path d="M3.500 20.500h17M5 15.500l4.500-4 3.500 2.500L19.500 5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>', flame: '<path d="M12 2.500c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 .9-3.4 2-4.5.2 1.5.9 2.3 1.7 2.600C10 8.5 10 5.5 12 2.500z"/>', play: '<path d="M8 5.500v13l10.5-6.500z"/>',
};
const SERIES_GETS = ['Every subject test and full mock in the series, as each one opens', 'Practice mode with instant answers, or test mode like the exam', 'Detailed solutions, your rank, and topic-wise analytics for every test'];
const SECT = {
  daily: { t: 'Daily Current Affairs Test', href: '/daily' },  series: { t: 'Prelims Test Series', href: '/series', get: SERIES_GETS },   live: { t: 'Live sessions', href: '/live', get: ['Every live session, solved question by question with your teacher', 'Recordings of sessions you miss, with the same questions at the same moments', 'Your rank in each live session'] },
};
const PLUS = 'Prelims Arena Plus';
const backOf = (d) => (d.ser ? ['/series/' + d.ser.id, d.ser.name] : [SECT.daily.href, SECT.daily.t]); // where a test belongs
const nTests = (n, w) => n + ' ' + (w || 'test') + (n === 1 ? '' : 's');

/* ---------- the first page ---------- */
function home(d) {
  const t = d.test, now = t && t.today ? t : null, s = d.streak.cur, x = d.series, c = open[0], on = c && (c.live || c.soon) && !c.locked, mine = (k) => open.some((o) => (o.live || o.soon) && !!o.free === (k === 'daily'));
  const card = (k, icon, tag, tone, title, text, inner, cta) => h('section', { class: 'pcardh t-' + k, key: k }, h('div', { class: 'tileh' }, svg(IC[icon]), h('div', { class: 'rowb' }, mine(k) && h('span', { class: 'pill hot' }, 'LIVE'), h('span', { class: 'pill ' + tone }, tag))), h('h2', {}, title), h('p', {}, text), h('div', { class: 'inset' }, inner), h('a', { class: 'btn act wideb', href: SECT[k].href, 'data-nav': true }, cta, h('span', { class: 'arr', 'aria-hidden': 'true' }, '→')));
  const state = !t ? 'The first quiz appears here soon' : !now ? 'Not released yet · Previous quizzes available' : now.state === 'done' ? 'Completed · You scored ' + now.score + ' of ' + now.max : now.state === 'going' ? now.answered + ' of ' + now.n + ' answered' : nTests(now.n, 'question') + ' · ' + now.title;
  const missed = d.live.missed;
  return [h('div', { class: 'phead hello' }, h('div', { class: 'grow' }, h('h1', {}, 'Hello, ' + me.name.split(' ')[0]), h('p', { class: 'sub1' }, 'Choose what you want to practise today.')), h('div', { class: 'streak' }, h('b', {}, s), ' day streak')),
    h('h2', { class: 'sec' }, 'Your tests'),
    h('div', { class: 'pair' }, card('daily', 'daily', 'FREE', 'ok', SECT.daily.t, 'Practise current affairs every day with a short quiz.', [h('div', { class: 'grow' }, h('b', {}, 'Today’s quiz'), h('span', {}, state)), now && h('a', { class: 'txtb', href: '/test/' + now.date, 'data-nav': true }, now.state === 'done' ? 'View result' : now.state === 'going' ? 'Resume' : 'Start now')], 'View daily quizzes'),
      card('series', 'series', x.open ? 'Subscribed' : 'Subscription', 'pl', SECT.series.t, [h('span', { class: 'lap' }, 'Prepare for Prelims with sectional tests and full exam mocks.'), h('span', { class: 'mob' }, 'Sectional tests and full exam mocks.')], x.have ? [h('div', { class: 'num' }, h('b', {}, x.have), h('span', {}, 'Subscribed series')), h('div', { class: 'num' }, h('b', {}, x.mine), h('span', {}, x.mine === 1 ? 'Test open to you' : 'Tests open to you'))] : [h('div', { class: 'num' }, h('b', {}, x.all), h('span', {}, 'Test series')), h('div', { class: 'num' }, h('b', {}, x.n), h('span', {}, x.n === 1 ? 'Test' : 'Tests'))], 'Explore test series')),
    h('a', { class: 'lives1' + (on ? ' on' : ''), href: on ? '/c/' + c.code : '/live', 'data-nav': true }, h('span', { class: 'pill hot' }, 'LIVE'), h('span', { class: 'grow' }, h('b', {}, c && !c.locked ? c.title : 'Live sessions'), h('span', {}, on ? (c.live ? 'On now with your teacher' : 'Open now. Starts shortly') : c && !c.locked ? 'Starts ' + when(c.startsAt) : missed ? nTests(missed, 'recording') + ' of sessions you missed' : [h('span', { class: 'lap' }, 'Look for the LIVE label on individual quizzes and tests to join sessions with faculty.'), h('span', { class: 'mob' }, 'Look for the LIVE label on individual tests.')])), h('span', { class: on ? 'btn main' : 'chev' }, on ? 'Join now' : '›'))];
}

/* ---------- the four sections ---------- */
function lockCard(k, email) {
  const s = (cfg && cfg.sub) || {}, one = typeof k === 'object', x = one ? { t: k.name, get: SERIES_GETS } : SECT[k], link = (one && k.link) || s.link;
  return h('section', { class: 'qc lockc', key: 'lock' }, h('div', { class: 'qch' }, svg(IC.lock), h('h2', {}, one ? 'Subscribe to ' + x.t : x.t + ' is part of ' + PLUS)), one && k.about && h('p', {}, k.about), s.text && h('p', { class: 'pre' }, s.text), h('ul', { class: 'gets' }, x.get.map((g) => h('li', {}, g))),
    link ? h('div', {}, h('a', { class: 'btn main', href: link, target: '_blank', rel: 'noopener' }, one && k.link ? 'Subscribe' : s.button || 'Get ' + PLUS)) : h('p', {}, h('b', {}, 'To get ' + (one ? 'this series' : PLUS) + ', contact Convert IAS.')),
    h('p', { class: 'hint' }, 'Already ' + (one ? 'subscribed' : 'have ' + PLUS) + '? You are signed in as ' + (email || me.email) + '. Access works only with the email address you gave us.'));
}
const istToday = () => new Date(Date.now() + 198e5).toISOString().slice(0, 10);
function livePage(d) {
  const up = d.open, miss = d.past.filter((x) => !x.attended && x.rec && !x.locked && x.state !== 'done'), lock = d.past.filter((x) => x.locked), been = d.past.filter((x) => !x.locked && !miss.includes(x));
  const info = (x) => [day(x.at), nTests(x.n, 'question')].join(', ');
  return [phead({ back: ['/', 'Home'], t: SECT.live.t, sub: 'Solve questions with your teacher, live, or catch up on a recording.', mt: null }),
    up.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'Now and next'), h('ul', { class: 'list' }, up.map((x) => h('li', { key: x.code, class: x.locked ? 'lockd' : '' }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title), h('span', { class: 'small' }, x.live ? 'On now' + (x.online ? ', ' + x.online + ' inside' : '') : x.soon ? 'Open now' : when(x.startsAt) + ', ' + until(x.startsAt))), !d.access && x.free && h('span', { class: 'pill ok' }, 'Free'), x.locked ? h('span', { class: 'pill' }, svg(IC.lock, 'sm'), 'Locked') : h('a', { class: 'btn' + (x.live || x.soon ? ' main' : ''), href: '/c/' + x.code, 'data-nav': true }, x.live || x.soon ? 'Join now' : 'Open waiting room'))))),
    miss.length > 0 && h('section', { class: 'qc' }, h('div', {}, h('h2', {}, 'Sessions you missed'), h('p', { class: 'hint' }, 'Watch the recording. Each question comes up when the teacher asked it, just like in the class.')), h('ul', { class: 'list' }, miss.map((x) => h('li', { key: x.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title), h('span', { class: 'small' }, info(x))), h('a', { class: 'btn main', href: '/replay/' + x.id, 'data-nav': true }, svg(IC.play, 'sm'), x.state === 'going' ? 'Continue' : 'Watch and solve'))))),
    !d.access && (up.some((x) => x.locked) || lock.length || !up.length) && lockCard('live'),
    been.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'Sessions you have done'), h('ul', { class: 'list' }, been.map((x) => h('li', { key: x.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title), h('span', { class: 'small' }, info(x) + (x.attended ? '' : ', recording'))), x.rec && h('a', { class: 'btn', href: '/replay/' + x.id, 'data-nav': true }, 'Recording'), x.attended && h('a', { class: 'btn', href: '/review/' + x.id, 'data-nav': true }, 'Review'))))),
    lock.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'Past classes in ' + PLUS), h('ul', { class: 'list' }, lock.map((x) => h('li', { key: x.id, class: 'lockd' }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title), h('span', { class: 'small' }, info(x))), h('span', { class: 'pill' }, svg(IC.lock, 'sm'), 'Locked'))))),
    d.access && !up.length && !d.past.length && h('div', { class: 'qc' }, h('p', {}, 'No live session is planned yet. The next one will appear here.')),
    h('div', { class: 'codel' }, h('span', {}, 'Have a class code?'), codeForm())];
}

/* ---------- starting a test ---------- */
function intro(d) {
  const go = (mode) => async () => { if (T && T.busy) return; T = { busy: true, wait: mode }; render(); try { const n = await post('/api/my/start', { date: d.date, mode }); page.d = { ...n, me }; T = null; scrollTo(0, 0); if (n.left != null) examClock(n); } catch (e) { T = null; toast(e.message, true); } render(); };
  const M = { p: ['Practice mode', 'Learn as you go', ['The right answer and solution appear as soon as you mark each question', 'Your first answer is final', 'No overall time limit'], 'Start in practice mode', IC.play], t: ['Test mode', 'Like the real exam', ['Answers, solutions and your score appear only after you submit the whole test', 'Move around, mark questions for review and change answers until you submit', 'Screenshots, copying and printing are not allowed', d.mins ? d.mins + ' minutes in all. It submits by itself when time runs out' : 'No overall time limit'], 'Start in test mode', IC.mock] };
  return h('div', { class: 'intro', key: 'intro' }, h('div', { class: 'phead' }, h('div', { class: 'grow' }, h('a', { class: 'crumb lap', href: backOf(d)[0], 'data-nav': true }, '‹  ' + backOf(d)[1]), h('h1', {}, d.title), h('p', { class: 'sub1' }, [d.kind !== 'daily' && PAPER[d.paper], nTests(d.n, 'question'), d.max + ' marks', '+' + d.marks + ' for right' + (d.neg ? ', −' + d.neg + ' for wrong' : '')].filter(Boolean).join(' · ')))),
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
  const i = T.i, q = Q[i], done = Q.filter((x) => x.picked != null).length, left = Q.length - done, marked = Q.filter((x) => x.flag).length, both = Q.filter((x) => x.flag && x.picked != null).length, toMark = () => { for (let k = 1; k <= Q.length; k++) if (Q[(i + k) % Q.length].flag) return examGo(d, (i + k) % Q.length); };
  const save = (c) => { const was = q.picked; if (c === was || T.busy) return; q.picked = c; if (c == null) q.conf = null; keep(q, was); };
  const guess = (v) => { q.conf = v; if (q.picked != null) keep(q, q.picked); else render(); };
  const keep = (q, was) => { const c = q.picked, ms = bankTime(d); render();
    queue = queue.then(() => post('/api/my/answer', c == null ? { date: d.date, q: q.id, choice: null, clear: true } : { date: d.date, q: q.id, choice: c, ms, conf: q.conf })).then((n) => { if (n.done) { T = null; clock.set(null); page.d = { ...n, me }; toast('Time is up. Your test has been submitted.'); render(); } }).catch((e) => { q.picked = was; toast('That answer was not saved. ' + e.message, true); render(); }); };
  return h('div', { class: 'qstack', key: 'ex' + q.id },
    d.left != null && h('div', { class: 'exbar' }, h('span', {}, 'Time left'), h('b', { 'data-clock': '1', raw: 'clock', role: 'timer' }), h('span', { class: 'hint' }, done + ' of ' + Q.length + ' answered')),
    qcard({ key: 'e' + q.id, head: 'Question ' + (i + 1) + ' of ' + Q.length, pill: q.q.subject, q: q.q, pick: q.picked, locked: false, set: (k) => save(k), conf: q.conf, setConf: guess, extra: h('div', { class: 'acts' }, h('button', { class: 'btn', disabled: i === 0, onclick: () => examGo(d, i - 1) }, 'Previous'), i < Q.length - 1 ? h('button', { class: 'btn main', onclick: () => examGo(d, i + 1) }, q.picked == null ? 'Skip for now' : 'Next question') : h('button', { class: 'btn main', disabled: T.busy, onclick: () => { T.ask = true; render(); } }, 'Submit test'), flagBtn(d, q), q.picked != null && h('button', { class: 'btn plainb', onclick: () => save(null) }, 'Clear answer')) }),
    T.ask && h('section', { class: 'qc ask2', key: 'ask', role: 'alert' }, h('h2', {}, 'Submit the test?'), h('p', {}, left ? 'You have answered ' + done + ' of ' + Q.length + '. ' + left + (left === 1 ? ' is' : ' are') + ' still blank.' : 'You have answered all ' + Q.length + ' questions.', ' You cannot change answers after this.'), marked > 0 && h('p', {}, h('b', {}, marked + (marked === 1 ? ' question is' : ' questions are') + ' marked for review.'), ' Marked questions that you answered are scored like any other.'), h('div', { class: 'acts' }, h('button', { class: 'btn main', disabled: T.busy, onclick: () => submitExam(d) }, 'Submit now'), marked > 0 && h('button', { class: 'btn act', onclick: toMark }, 'Go to a marked question'), h('button', { class: 'btn', onclick: () => { T.ask = false; render(); } }, 'Keep working'))),
    progress('All questions', Q.map((x) => (x.flag ? (x.picked != null ? 'am' : 'm') : x.picked != null ? 'a' : 'n')), i, (k) => examGo(d, k), !T.ask && h('div', { class: 'acts' }, h('button', { class: 'btn', disabled: T.busy, onclick: () => { T.ask = true; render(); const a = document.querySelector('.ask2'); if (a) a.scrollIntoView({ block: 'center' }); } }, 'Submit test')), legend([['a', 'Answered', done - both], ['n', 'Not answered', left - (marked - both)], ['m', 'Marked for review', marked - both], ['am', 'Answered and marked', both]])));
}
setInterval(() => { const d = page && page.for === location.pathname && where().a === 'test' ? page.d : null; if (d && d.mode === 't' && !d.done && d.left != null && T && T.i != null && !T.busy && clock.on && clock.ms() === 0) { toast('Time is up. Submitting your test.'); submitExam(d); } }, 500);

/* ---------- protecting the questions in test mode ----------
   A web page cannot switch off the screenshot function of a phone or computer. So the questions are hidden the moment screenshot keys are pressed or another window or app comes to the front. */
const guarding = () => { const d = page && page.for === location.pathname && where().a === 'test' ? page.d : null; return !!(d && d.started && d.mode === 't' && !d.done); };
let cover = null, held = {};
function guardNow() { // called after every redraw
  const on = guarding(); document.body.classList.toggle('guard', on);
  if (!on) { document.body.classList.remove('hid'); return; }
  if (!cover) {
    const go = document.createElement('button'), t = document.createElement('h2'), p = document.createElement('p'), b = document.createElement('div'); cover = document.createElement('div');
    cover.className = 'cover'; b.className = 'qc'; go.className = 'btn main'; go.textContent = 'Continue the test'; t.textContent = 'Questions hidden'; p.textContent = 'Screenshots are not allowed in test mode. The questions are also hidden when you leave this window. Your answers are saved and the time is still running.';
    go.onclick = () => { held = {}; document.body.classList.remove('hid'); }; b.append(t, p, go); cover.append(b); document.body.append(cover);
  }
}
const hideQ = () => { if (guarding()) { document.body.classList.add('hid'); const b = cover && cover.querySelector('button'); if (b) b.focus({ preventScroll: true }); } };
addEventListener('blur', hideQ); addEventListener('beforeprint', hideQ); document.addEventListener('visibilitychange', () => { if (document.hidden) hideQ(); });
addEventListener('keydown', (e) => { if (!guarding()) return; held[e.key] = true; const k = (e.key || '').toLowerCase();
  if (((held.Meta || e.metaKey) && (held.Shift || e.shiftKey)) || k === 'printscreen') hideQ(); // Mac: Cmd+Shift+3, 4 or 5. Windows: Win+Shift+S
  if ((e.metaKey || e.ctrlKey) && ['p', 's', 'c', 'x', 'a', 'u'].includes(k)) e.preventDefault(); }, true);
addEventListener('keyup', (e) => { delete held[e.key]; if (e.key === 'PrintScreen' && guarding()) { hideQ(); try { navigator.clipboard.writeText('Screenshots are not allowed in Prelims Arena tests.').catch(() => {}); } catch {} } }, true);
for (const t of ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart']) document.addEventListener(t, (e) => { if (guarding()) e.preventDefault(); });

/* ---------- ranks: how a student did against others in the same test ---------- */
let rkView = 'all', rkTest = '', rkPaper = store.get('arena_paper') === 'csat' ? 'csat' : 'gs', rkSub = '';
const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'), two = (n) => (Math.round(n * 100) / 100).toFixed(2), pctl = (p) => (p == null ? '–' : p >= 99 ? '99+' : nth(Math.round(p))), subName = (k) => ({ daily: 'Daily quizzes', live: 'Live sessions' }[k] || covName(k));
function ranks(d) {
  const seg = (list, cur, set, cls) => h('div', { class: 'rseg ' + cls, role: 'group' }, list.map(([k, t]) => h('button', { type: 'button', class: cur === k ? 'on' : '', 'aria-pressed': String(cur === k), onclick: () => set(k) }, t)));
  const ready = d.paper === rkPaper, T = ready ? d.tests.filter((t) => !rkSub || t.sub === rkSub) : [], subs = [...new Set(d.tests.map((t) => t.sub))].sort((a, b) => ['mixed', 'daily', 'live'].indexOf(a) - ['mixed', 'daily', 'live'].indexOf(b) || a.localeCompare(b));
  const show = (o) => { ({ paper: rkPaper = rkPaper, view: rkView = rkView, sub: rkSub = rkSub, test: rkTest = '' } = o); if (rkView === 'test' && !rkTest && (o.paper ?? d.paper) === d.paper) { const l = d.tests.filter((t) => !rkSub || t.sub === rkSub); rkTest = (l.find((t) => t.sub !== 'daily' && t.sub !== 'live') || l[0] || {}).id || ''; } load(true); render(); };
  const o = d.overall, t = d.test && d.test.id === rkTest ? d.test : null, cur = T.find((x) => x.id === rkTest);
  if (ready && rkView === 'test' && !rkTest && T.length) setTimeout(() => { if (rkView === 'test' && !rkTest) show({ view: 'test' }); });
  const pair = (x) => [LEN[x.len], x.n + (x.n === 1 ? ' question' : ' questions'), x.max + ' marks'].filter(Boolean).join(' · '), body = () => {
    if (!ready) return h('p', { class: 'hint', key: 'w' }, 'Loading…');
    if (rkView === 'all') return [h('section', { class: 'box rstand', key: 'st' + d.paper }, h('h2', {}, 'Your overall standing'), o.n ? [h('span', { class: 'rbase' }, o.n === 5 ? 'Last 5 tests' : 'Based on ' + nTests(o.n)), h('b', { class: 'rbig' }, o.pct.toFixed(1) + '%'), h('p', { class: 'rlab' }, o.n > 1 ? 'Average percentile' : 'Percentile'), h('p', { class: 'rsay' }, o.n > 1 ? 'On average, you performed better' : 'You performed better', h('b', {}, 'than ' + o.pct.toFixed(1) + '% of students in ' + (o.n > 1 ? 'your last ' + o.n + ' tests.' : 'this test.'))), h('p', { class: 'hint' }, o.n === 1 ? 'Early estimate · More tests improve the picture' : 'Based on your ' + o.n + ' most recent ranked ' + (o.series ? 'tests' : 'quizzes'))]
      : [h('span', { class: 'rbase' }, 'No ranked test yet'), h('p', { class: 'rsay' }, o.waiting ? 'Your standing appears when at least ' + d.need + ' students have taken a test you took.' : 'Take a ' + PAPER[d.paper] + ' test to see where you stand.'), !o.waiting && h('a', { class: 'btn main', href: '/series', 'data-nav': true }, 'Choose a test')]), o.n > 0 && h('p', { class: 'hint rfoot' }, 'First attempts · Compared within each test')];
    if (!d.tests.length) return h('section', { class: 'box rstand', key: 'no' }, h('h2', {}, 'No tests yet'), h('p', { class: 'rsay' }, 'Finish a ' + PAPER[d.paper] + ' test and your rank in it appears here.'), h('a', { class: 'btn main', href: '/series', 'data-nav': true }, 'Choose a test'));
    return [h('div', { class: 'rpick', key: 'pk' }, h('label', { class: 'rsel' }, h('span', {}, 'Subject'), h('select', { value: rkSub, 'aria-label': 'Subject', onchange: (e) => show({ sub: e.target.value }) }, h('option', { value: '' }, 'All subjects'), subs.map((s) => h('option', { value: s }, subName(s))))),
        h('label', { class: 'rsel rtest' }, h('span', { class: 'rt2', 'aria-hidden': 'true' }, h('b', {}, cur ? cur.title : 'Choose a test'), cur && h('span', {}, pair(cur))), h('select', { value: rkTest, 'aria-label': 'Test', onchange: (e) => show({ test: e.target.value }) }, T.map((x) => h('option', { value: x.id }, x.title + ' (' + day(x.at) + ')'))))),
      !t ? h('p', { class: 'hint', key: 'w2' }, 'Loading…') : [h('section', { class: 'rme', key: 'me' + t.id }, h('div', {}, h('h2', {}, 'Your percentile'), h('b', { class: 'rpc' }, pctl(t.pct)), h('p', {}, t.pct == null ? 'Shown when ' + d.need + ' students have taken it' : 'Compared with same-test peers')), h('div', { class: 'rnet' }, h('h3', {}, 'Net score'), h('b', {}, two(t.score) + ' / ' + t.max))),
        h('section', { class: 'box rtop', key: 'tp' + t.id }, h('h2', {}, 'Top ' + (t.top.length > 4 ? '5 ' : '') + 'performers'), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'Net score'), h('th', {}, 'Percentile'))), h('tbody', {}, t.top.map((r, i) => h('tr', { key: i, class: r.me ? 'me' : '' }, h('td', {}, r.name + (r.me ? ' (you)' : '')), h('td', {}, two(r.score)), h('td', {}, r.pct == null ? '–' : r.pct >= 99 ? '99+' : String(Math.round(r.pct)))))))), h('p', { class: 'hint rfoot', key: 'ft' }, 'First attempts' + (t.sub === 'daily' ? ' · Taken on the day of the quiz' : ''))]];
  };
  return [h('h1', { class: 'rh lap' }, 'Ranks'), seg(Object.entries(PAPER), rkPaper, (k) => { setPaper(k); show({ paper: k, sub: '' }); }, 'rpap'), seg([['all', 'Overall Standing'], ['test', 'Test-wise Rank']], rkView, (k) => show({ view: k }), 'rview'), body()];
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
    return draw(app, shell(h('section', { class: 'hero res' }, h('div', { class: 'grow' }, h('span', { class: 'pill' }, 'Recording, ' + day(d.at)), h('h1', {}, sc + ' marks'), h('p', {}, d.title + '. ' + ok.length + ' right, ' + no.length + ' wrong, ' + (Q.length - ok.length - no.length) + ' blank. ' + (d.attended ? 'These are your answers from the live class.' : 'Recordings count in your analysis, not in the ranks.'))), h('button', { class: 'btn', onclick: () => { store.set('arena_rp_' + d.id, null); openReplay(d); render(); } }, 'Watch again')), g.length > 0 && reviewer(g, rv, d.title, h('a', { class: 'btn main', href: '/live', 'data-nav': true }, 'Back to live sessions'))));
  }
  if (!R || R.id !== d.id) openReplay(d);
  const q = Q[R.i], n = Q[R.i + 1], codes = Q.map((x, k) => (x.open && (k < R.i || (k === R.i && R.ph === 'show') || !d.attended) ? (x.mine == null ? 's' : x.mine === x.correct ? 'r' : 'w') : x.picked != null && !d.attended ? 'a' : 'n')), clockText = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const next = (k) => { if (R.manual) { R.mi = k; R.base = Q[k].at; R.t0 = Date.now(); } else { R.player.seekTo(Math.max(0, Q[k].at - 1), true); } R.i = -2; rpTick(true); };
  let c;
  if (!q) c = h('div', { class: 'wait', key: 'w' }, h('img', { src: '/icon.png', alt: '', width: 84, height: 84, class: 'spin' }), h('h2', {}, R.manual ? 'Ready when you are' : 'Press play to begin'), h('p', {}, R.manual ? 'Play the video, and show each question when the teacher asks it.' : Q.length ? 'The first question comes up at ' + clockText(Q[0].at) + ' in the video.' : ''), R.manual ? h('button', { class: 'btn main', onclick: () => next(0) }, 'Show question 1') : R.ready && h('button', { class: 'btn', onclick: () => next(0) }, 'Go to the first question'));
  else {
    const shown = R.ph === 'show' && q.open ? q : null, old = q.open && !shown, [line, tone] = shown ? resultLine(q, q.q) : [R.ph === 'open' ? (old ? (q.picked == null ? 'You left this blank earlier.' : 'You answered ' + LET[q.picked] + ' earlier.') : q.picked != null ? LET[q.picked] + ' selected. You can change it until time runs out.' : '') : q.picked == null ? 'Time is up. No answer was saved.' : 'Time is up. Your answer ' + LET[q.picked] + ' is saved.', ''];
    c = h('div', { class: 'qstack', key: q.id }, qcard({ key: q.id, head: 'Question ' + q.n, pill: q.q.subject, timed: R.ph === 'open' && q.timed, q: q.q, pick: q.picked, conf: q.conf, locked: R.ph !== 'open' || q.open, set: (k) => rpAnswer(d, q, k, q.conf), setConf: (v) => { if (q.picked != null) rpAnswer(d, q, q.picked, v); else { q.conf = v; render(); } }, shown, line, tone, extra: shown && h('div', { class: 'acts' }, saveBtn(q)) }), shown && solutionCard(q));
  }
  draw(app, h('div', { class: 'split emb', style: '--w:' + split + '%' }, h('section', { class: 'video', key: 'v' }, R.bad ? h('div', { class: 'launchbox badv' }, h('h2', {}, 'The video cannot play here'), h('a', { class: 'btn main', href: d.video.url, target: '_blank', rel: 'noopener' }, 'Open it on YouTube')) : h('div', { id: 'yt', class: 'ytbox', raw: 'yt' + d.id })), h('div', { class: 'grip', onpointerdown: grip, role: 'separator', 'aria-label': 'Drag to resize' }),
    h('section', { class: 'sheet', key: 't' }, h('div', { class: 'mybar' }, h('a', { href: '/live', 'data-nav': true, class: 'mk', 'aria-label': 'Back to live tests' }, h('img', { src: '/icon.png', alt: 'Prelims Arena', width: 34, height: 34 })), h('span', { class: 'who' }, d.title), h('span', { class: 'pill' }, 'Recording')), c,
      h('div', { class: 'qstack rpend' }, progress('Questions in this class', codes, R.i, R.manual ? null : (k) => next(k), h('div', { class: 'acts' }, R.manual && q && n && h('button', { class: 'btn main', onclick: () => next(R.i + 1) }, 'Show question ' + n.n), !d.attended && h('button', { class: 'btn' + (q && !n && R.ph === 'show' ? ' main' : ''), onclick: () => rpDone(d) }, 'Finish and see my score')), R.manual ? 'Green: correct. Red: incorrect. Grey: blank.' : 'Tap a number to jump to that moment in the video.')))));
}
