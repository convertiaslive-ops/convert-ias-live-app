'use strict';
const app = document.getElementById('app');
const testOnly = new URLSearchParams(location.search).get('w') === 'test';
let cfg = null, me = null, signedOut = false, page = null, err = '', busy = false, pickS = '';
// live class
let net = null, code = '', st = null, gone = null, pending = null, note = '', split = Number(store.get('mcq_split')) || 50, blocked = false, reloads = 0, askOpen = false;

/* ---------- moving between pages ---------- */
const where = () => { const [, a, b] = location.pathname.split('/'); return { a: a || 'home', b }; };
function go(path) { if (path !== location.pathname) history.pushState(null, '', path); scrollTo(0, 0); load(); }
addEventListener('popstate', () => load());
addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[data-nav]'); if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); go(a.getAttribute('href')); } });
async function get(url) {
  const r = await fetch(url), b = await r.json().catch(() => ({}));
  if (r.status === 401) { signedOut = true; throw Object.assign(new Error(), { quiet: true }); }
  if (!r.ok) throw new Error(b.error || 'Something went wrong. Reload the page.');
  return b;
}
const post = async (url, data) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b.error || 'Something went wrong. Try again.'); return b; };
const API = { home: '/api/my/home', analysis: '/api/my/analysis', mistakes: '/api/my/mistakes', profile: '/api/my/home' };
let turn = 0;
async function load(quiet) {
  const w = where(), mine = ++turn;
  if (net && (w.a !== 'c' || w.b.toUpperCase() !== code)) { net.stop(); net = null; st = null; gone = null; clock.set(null); }
  if (!quiet) { err = ''; if (page && page.for !== location.pathname) page = null; render(); }
  try {
    if (!cfg) cfg = await get('/api/config');
    const d = await get(w.a === 'review' ? '/api/my/review/' + w.b : API[w.a] || API.home);
    if (mine !== turn) return;
    me = d.me; signedOut = false; page = { for: location.pathname, d };
    if (w.a === 'c' && me.asked && !net) enter(w.b.toUpperCase());
  } catch (e) { if (mine !== turn) return; if (!e.quiet) err = e.message === 'Failed to fetch' ? 'No connection. Check your internet and reload.' : e.message; }
  render();
}
setInterval(() => { if (!document.hidden && me && where().a === 'home') load(true); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && me && where().a === 'home') load(true); });

/* ---------- signing in ---------- */
let gReady = false;
function google() {
  if (gReady || !cfg || !cfg.clientId) return;
  gReady = true;
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = () => {
    window.google.accounts.id.initialize({ client_id: cfg.clientId, callback: async (r) => { busy = true; err = ''; render(); try { await post('/api/auth/google', { credential: r.credential }); await load(); } catch (e) { err = e.message; } busy = false; render(); } });
    const el = document.querySelector('.gbtn'); if (el) window.google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 300 });
  };
  s.onerror = () => { gReady = false; err = 'Google sign-in could not load. Check your internet, turn off any ad blocker for this page, and reload.'; render(); };
  document.head.append(s);
}
const inApp = /FBAN|FBAV|Instagram|Telegram|LinkedInApp|; wv\)/i.test(navigator.userAgent);
function signIn() {
  setTimeout(google, 0);
  return h('main', { class: 'door' }, h('div', { class: 'doorl' }, LOGO(), h('h1', {}, h('b', {}, 'LIVE'), ' Solving'), h('p', {}, 'Solve each question with your teacher, against the clock, and see where you stand in every subject.')),
    h('div', { class: 'doorr' }, h('h2', {}, where().a === 'c' ? 'Sign in to join the class' : 'Student sign in'),
      inApp && h('p', { class: 'warn' }, 'Google does not allow sign-in inside this app. Open the menu (⋮) and choose “Open in Chrome” or “Open in browser”.'),
      cfg && cfg.clientId ? h('div', { class: 'gbtn', raw: 'g' }) : cfg && h('form', { onsubmit: practice }, h('p', { class: 'note' }, 'Practice mode. Google sign-in has not been set up yet.'), h('label', {}, 'Your name', h('input', { name: 'name', required: true, maxlength: 60, autocomplete: 'name' })), h('label', {}, 'Email', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })), h('button', { class: 'btn main', disabled: busy }, 'Continue')),
      busy && h('p', { role: 'status' }, 'Signing you in…'), err && h('p', { class: 'warn', role: 'alert' }, err),
      h('p', { class: 'small' }, 'Your teacher can see your name, email and results. We use them only to run your classes and show your progress. ', h('a', { href: '/privacy.html' }, 'Privacy policy'))));
}
async function practice(e) { e.preventDefault(); const f = new FormData(e.target); busy = true; err = ''; render(); try { await post('/api/auth/practice', { name: f.get('name'), email: f.get('email') }); await load(); } catch (x) { err = x.message; } busy = false; render(); }
async function saveProfile(e) {
  e.preventDefault(); const f = new FormData(e.target), first = !me.asked; busy = true; err = ''; render();
  try { await post('/api/my/profile', { name: f.get('name'), phone: f.get('phone'), year: f.get('year') }); if (!first) toast('Saved'); await load(true); } catch (x) { err = x.message; }
  busy = false; render();
}
const profileForm = (label) => h('form', { onsubmit: saveProfile, key: 'pf' }, h('label', {}, 'Name', h('input', { name: 'name', required: true, maxlength: 60, value: me.name, autocomplete: 'name' })), h('label', {}, 'WhatsApp number ', h('span', { class: 'small' }, '(optional)'), h('input', { name: 'phone', type: 'tel', maxlength: 20, value: me.phone, autocomplete: 'tel' })), h('label', {}, 'Attempt year ', h('span', { class: 'small' }, '(optional)'), h('input', { name: 'year', inputmode: 'numeric', maxlength: 4, placeholder: '2027', value: me.year })), err && h('p', { class: 'warn', role: 'alert' }, err), h('button', { class: 'btn main', disabled: busy }, label));

/* ---------- pages ---------- */
function shell(...kids) {
  const w = where().a, tab = (href, k, t) => h('a', { href, 'data-nav': true, class: w === k ? 'on' : '', 'aria-current': w === k ? 'page' : null }, t);
  return h('div', { class: 'shell' }, h('header', { class: 'top' }, h('a', { href: '/', 'data-nav': true, class: 'brand' }, LOGO(), h('span', { class: 'prod' }, h('b', {}, 'LIVE'), ' Solving')), h('nav', { 'aria-label': 'Pages' }, tab('/', 'home', 'Home'), tab('/analysis', 'analysis', 'My analysis'), tab('/mistakes', 'mistakes', 'My mistakes')), h('a', { class: 'who', href: '/profile', 'data-nav': true, 'aria-label': 'My profile' }, avatar(me))), h('main', { class: 'page', key: w }, kids));
}
const openCard = (c) => h('div', { class: 'opencard', key: c.code }, h('div', { class: 'grow' }, h('span', { class: 'state' }, c.live ? 'Solving now' : c.startsAt && c.startsAt > Date.now() ? 'Starts ' + when(c.startsAt) : 'Open'), h('h2', {}, c.title), c.online > 0 && h('p', { class: 'small' }, c.online + (c.online === 1 ? ' student is' : ' students are') + ' inside')), h('a', { class: 'btn main big', href: '/c/' + c.code, 'data-nav': true }, c.live ? 'Join now' : 'Enter class'));
const codeForm = () => h('form', { class: 'codef', onsubmit: (e) => { e.preventDefault(); const c = new FormData(e.target).get('code').trim(); if (/^[A-Za-z0-9]{1,12}$/.test(c)) go('/c/' + c.toUpperCase()); } }, h('input', { name: 'code', required: true, maxlength: 12, 'aria-label': 'Class code', placeholder: 'Class code', autocomplete: 'off' }), h('button', { class: 'btn' }, 'Join'));
function home(d) {
  return [h('h1', {}, 'Hello, ' + me.name.split(' ')[0]),
    d.open.length ? h('div', { class: 'opens' }, d.open.map(openCard)) : h('div', { class: 'blank' }, h('h2', {}, 'No class is open right now'), h('p', {}, 'It will appear here as soon as your teacher opens one. If you were given a code, enter it below.')),
    h('div', { class: 'codel' }, h('span', {}, 'Have a class code?'), codeForm()),
    d.total.asked > 0 && h('section', {}, h('div', { class: 'chead' }, h('h2', {}, 'So far'), h('a', { href: '/analysis', 'data-nav': true }, 'See my analysis')), h('div', { class: 'figs' }, [[(d.total.accuracy == null ? 0 : d.total.accuracy) + '%', 'Accuracy'], [d.total.score, 'Score out of ' + d.total.max], [d.total.attempted, 'Questions attempted']].map(([v, l]) => h('div', { class: 'fig' }, h('b', {}, v), h('span', {}, l))))),
    d.classes.length > 0 && h('section', {}, h('h2', {}, 'Recent classes'), h('ul', { class: 'list' }, d.classes.map((c) => classRow(c, true))))];
}
function mistakes(d) {
  const subs = [...new Set(d.items.map((x) => x.q.subject || 'Other'))], items = d.items.filter((x) => !pickS || (x.q.subject || 'Other') === pickS);
  if (!d.items.length) return [h('h1', {}, 'My mistakes'), h('div', { class: 'blank' }, h('h2', {}, 'No mistakes saved yet'), h('p', {}, 'Every question you get wrong in a class is kept here with its solution, so you can revise it later.'))];
  return [h('h1', {}, 'My mistakes'), h('p', {}, 'Every question you got wrong, newest first. Open one to see the solution.'), h('div', { class: 'rowb seg' }, ['', ...subs].map((s) => h('button', { class: 'btn' + (pickS === s ? ' on' : ''), 'aria-pressed': String(pickS === s), onclick: () => { pickS = s; render(); } }, s || 'All (' + d.items.length + ')'))), h('div', { key: 'm' + pickS }, items.map((r, n) => reviewItem(r, pickS + n, r.title + ', ' + day(r.at))))];
}
function render() {
  const w = where(), d = page && page.for === location.pathname ? page.d : null;
  if (signedOut) return draw(app, signIn());
  if (!me) return draw(app, h('main', { class: 'card' }, LOGO(), err ? h('p', { class: 'warn' }, err) : h('p', {}, 'Opening…')));
  if (!me.asked) return draw(app, h('main', { class: 'card' }, LOGO(), h('h1', {}, 'Welcome, ' + me.name.split(' ')[0]), h('p', {}, 'Check your details once. You will not be asked again.'), profileForm('Continue')));
  if (w.a === 'c') return classPage();
  if (err) return draw(app, shell(h('p', { class: 'warn' }, err)));
  if (!d) return draw(app, shell(h('p', { class: 'small' }, 'Loading…')));
  draw(app, shell(w.a === 'analysis' ? [h('h1', {}, 'My analysis'), analysisView(d, true)] : w.a === 'mistakes' ? mistakes(d)
    : w.a === 'review' ? [h('a', { href: '/analysis', 'data-nav': true, class: 'small' }, 'Back to my analysis'), h('h1', {}, d.title), h('p', { class: 'small' }, day(d.at)), h('div', {}, d.items.map((r, n) => reviewItem(r, n, 'Question ' + (n + 1))))]
    : w.a === 'profile' ? [h('h1', {}, 'My profile'), h('p', { class: 'small' }, me.email), h('div', { class: 'narrowf' }, profileForm('Save')), h('button', { class: 'btn', onclick: async () => { await post('/api/my/logout', {}); if (window.google) window.google.accounts.id.disableAutoSelect(); location.href = '/'; } }, 'Sign out')]
    : home(d)));
}

/* ---------- live class ---------- */
function enter(c) {
  code = c; st = null; gone = null; pending = null; note = '';
  const mine = net = connect('', {
    up() { mine0().send({ t: 'join', code }); render(); },
    down: () => render(),
    msg(m) {
      if (mine !== net && net) return;
      if (m.t === 'login') { signedOut = true; net.stop(); net = null; }
      else if (m.t === 'nofind') { gone = 'There is no class with the code ' + code + '. Check it with your teacher.'; net.stop(); }
      else if (m.t === 'gone') { gone = m.msg; net.stop(); }
      else if (m.t === 'doubtok') { const f = document.querySelector('.ask form'); if (f) f.reset(); askOpen = false; toast('Sent to your teacher'); }
      else if (m.t === 'doubtno') toast(m.msg, true);
      else if (m.t === 'saved') { if (st && st.round && st.round.id === m.round) { st.round.mine = m.choice; pending = null; note = ''; } }
      else if (m.t === 'refused') { pending = null; note = m.msg; }
      else if (m.t === 'state') {
        const newQ = m.round && (!st || !st.round || st.round.id !== m.round.id);
        if (newQ) { pending = null; note = ''; }
        st = m; document.title = m.title; clock.set(m.round);
        // an answer tapped while the connection was down is sent again if there is still time
        if (pending && m.round && m.round.id === pending.round && m.round.status === 'open') net.send({ t: 'answer', ...pending });
        if (newQ) { render(); const q = document.querySelector('.sheet'); if (q) q.scrollTop = 0; return; }
      }
      render();
    },
  });
}
const mine0 = () => net;
function choose(i) {
  const r = st.round;
  if (r.status !== 'open' || clock.ms() === 0) return;
  if (r.mine != null && !st.allowChange) return;
  if (r.mine === i && !pending) return;
  pending = { round: r.id, choice: i }; note = '';
  net.send({ t: 'answer', ...pending });
  if (navigator.vibrate) navigator.vibrate(8);
  render();
}
const NEED = () => 'mcq_needvideo_' + code;
const half = (right) => { const w = Math.floor(screen.availWidth / 2); return `popup=yes,width=${w},height=${screen.availHeight},left=${(screen.availLeft || 0) + (right ? w : 0)},top=${screen.availTop || 0}`; };
// Browsers often allow only one new window per click. If the video window is
// blocked, the test window asks for the second click, so neither ends up hidden.
function openPair() {
  store.set(NEED(), null);
  const a = window.open(location.pathname + '?w=test', 'mcq_test_' + code, half(true));
  const b = a && window.open(st.video.url, 'mcq_video_' + code, half(false));
  if (a && !b) store.set(NEED(), '1');
  blocked = !a; render();
}
function openVideo() { if (window.open(st.video.url, 'mcq_video_' + code, half(false))) store.set(NEED(), null); render(); }
if (testOnly) addEventListener('storage', () => st && render());

function videoPane() {
  const v = st.video;
  if (v.embed) return h('section', { class: 'video', key: 'v' }, h('iframe', { key: 'f' + reloads, src: v.src || v.url, title: 'Class video', allow: 'camera; microphone; fullscreen; display-capture; autoplay; clipboard-write; picture-in-picture', allowfullscreen: true }));
  return h('section', { class: 'video launch', key: 'v' }, h('div', { class: 'launchbox' }, h('h2', {}, 'Watch the class here'),
    h('p', { class: 'wide' }, 'Your class opens on the left half of the screen and the test on the right half, side by side.'),
    h('button', { class: 'btn main wide', onclick: openPair }, 'Open class and test side by side'),
    blocked && h('p', { class: 'warn wide' }, 'Your browser blocked the windows. Choose “Always allow pop-ups” in the address bar, then press the button again.'),
    h('a', { class: 'btn narrow main', href: v.url, target: '_blank', rel: 'noopener' }, 'Open class video'),
    h('p', { class: 'narrow small' }, 'Then come back to this page, or use split screen, to answer.'),
    h('p', { class: 'small wide' }, 'Or ', h('a', { href: v.url, target: '_blank', rel: 'noopener' }, 'open only the class'), ' and keep the test on this page.')));
}
function question() {
  const r = st.round, open = r.status === 'open', rev = r.status === 'revealed';
  const pick = pending && pending.round === r.id ? pending.choice : r.mine;
  let line, tone = '';
  if (rev) {
    if (r.correct == null) line = 'This question has no answer key.';
    else if (r.mine == null) line = 'You left this blank. The right answer is ' + LET[r.correct] + '.';
    else if (r.mine === r.correct) { line = 'Correct. +' + r.q.marks + ' marks'; tone = 'good'; }
    else { line = 'Not this time. The right answer is ' + LET[r.correct] + '.' + (r.q.neg ? ' −' + r.q.neg + ' marks' : ''); tone = 'badt'; }
  } else if (note) { line = note; tone = 'badt'; }
  else if (pending) line = net && net.up ? 'Saving…' : 'No connection. Your answer will be sent when you are back online.';
  else if (r.status === 'paused') line = 'Paused by your teacher.';
  else if (!open) line = r.mine == null ? 'Time is up. No answer was saved.' : 'Time is up. Your answer ' + LET[r.mine] + ' is saved.';
  else if (r.mine != null) line = 'Answer ' + LET[r.mine] + ' saved.' + (st.allowChange ? ' You can change it until time runs out.' : '');
  else line = st.allowChange ? 'Tap an option to answer.' : 'Tap an option to answer. Your first answer is final.';
  const total = rev ? r.counts.reduce((a, b) => a + b, 0) : 0;
  return h('div', { class: 'qwrap', key: r.id },
    h('div', { class: 'qhead' }, h('div', { class: 'grow' }, h('span', { class: 'qn' }, 'Question ' + r.n), h('span', { class: 'marks' }, [r.q.subject, '+' + r.q.marks + (r.q.neg ? ' / −' + r.q.neg : '')].filter(Boolean).join(', '))), ring()),
    h('div', { class: 'qbody' }, rich(r.q.text, 'qtext'), pic(r.q.image)),
    h('div', { class: 'opts', role: 'group', 'aria-label': 'Options' }, r.q.options.map((o, i) => {
      const cls = ['opt', pick === i && 'sel', rev && i === r.correct && 'right', rev && r.mine === i && i !== r.correct && 'wrong'].filter(Boolean).join(' ');
      return h('button', { class: cls, 'aria-pressed': String(pick === i), disabled: !open || (r.mine != null && !st.allowChange), onclick: () => choose(i) }, h('span', { class: 'bub' }, LET[i]), rich(o, 'otext'), rev && h('span', { class: 'share' }, (total ? Math.round((r.counts[i] / total) * 100) : 0) + '%'));
    })),
    h('p', { class: 'line ' + tone, role: 'status' }, line), solution(r));
}
const askBox = () => st.doubts && st.phase !== 'ended' && h('div', { class: 'ask', key: 'ask' }, askOpen
  ? h('form', { onsubmit: (e) => { e.preventDefault(); const text = new FormData(e.target).get('text'); if (!net.send({ t: 'doubt', text })) toast('No connection. Try again in a moment.', true); } }, h('input', { name: 'text', required: true, maxlength: 300, placeholder: 'Type your doubt', 'aria-label': 'Your doubt', autocomplete: 'off' }), h('button', { class: 'btn main' }, 'Send'), h('button', { class: 'btn', type: 'button', onclick: () => { askOpen = false; render(); } }, 'Close'))
  : h('button', { class: 'btn', onclick: () => { askOpen = true; render(); document.querySelector('.ask input').focus(); } }, 'Ask a doubt'));
// Reloading a live player always starts it at the live point.
const bar = () => h('div', { class: 'mybar' }, h('a', { href: '/', 'data-nav': true, class: 'mk', 'aria-label': 'Home' }, h('img', { src: '/icon.png', alt: 'Convert IAS', width: 34, height: 34 })), h('span', { class: 'who' }, st.me.name),
  st.asked > 0 && h('span', {}, 'Score ', h('b', {}, st.me.score)), st.asked > 0 && st.me.rank && h('span', {}, 'Rank ', h('b', {}, st.me.rank), ' of ' + st.me.of),
  st.video.yt && st.video.embed && !testOnly && st.phase !== 'ended' && h('button', { class: 'vid', onclick: () => { reloads++; render(); } }, 'Jump to live'),
  testOnly && st.video.url && !st.video.embed && st.phase !== 'ended' && h('button', { class: 'vid' + (store.get(NEED()) ? ' need' : ''), onclick: openVideo }, store.get(NEED()) ? 'Now open the class on the left' : 'Open class video'), !(net && net.up) && h('span', { class: 'off' }, 'Reconnecting…'));
function testPane() {
  let c;
  if (st.phase === 'question' && st.round) c = question();
  else if (st.phase === 'board') c = h('div', { class: 'qwrap', key: 'b' }, h('h2', {}, 'Leaderboard'), boardTable(st.board));
  else if (st.phase === 'ended') c = h('div', { class: 'qwrap', key: 'e' }, h('h1', {}, 'Class over'),
    st.asked > 0 && h('div', { class: 'figs' }, [[st.me.score, 'Score'], [st.me.rank, 'Rank of ' + st.me.of], [st.me.right, 'Right'], [st.me.wrong, 'Wrong'], [st.asked - st.me.right - st.me.wrong, 'Blank']].map(([v, l]) => h('div', { class: 'fig' }, h('b', {}, v), h('span', {}, l)))),
    h('div', {}, h('a', { class: 'btn main', href: '/analysis', 'data-nav': true }, 'See my subject analysis')),
    st.board.length > 0 && st.asked > 0 && boardTable(st.board),
    st.review.length > 0 && h('h2', {}, 'Go through the questions again'), h('div', {}, st.review.map((r, n) => reviewItem(r, n, 'Question ' + (n + 1)))));
  else c = h('div', { class: 'wait', key: 'w' }, h('img', { src: '/icon.png', alt: '', width: 84, height: 84, class: 'spin' }), h('h2', {}, 'You are in'), h('p', {}, 'The first question will appear here when your teacher sends it.'));
  return h('section', { class: 'sheet', key: 't' }, bar(), c, askBox());
}
function classPage() {
  if (gone) return draw(app, h('main', { class: 'card' }, LOGO(), h('h1', {}, 'You are not in this class'), h('p', {}, gone), h('a', { class: 'btn main', href: '/', 'data-nav': true }, 'Go to home')));
  if (!st) return draw(app, h('main', { class: 'card' }, LOGO(), h('p', {}, err || 'Joining the class…')));
  const both = !testOnly && st.video.url && (st.phase !== 'ended' || st.video.embed); // keep the player: the goodbye and the recording come after the class ends
  if (!both) return draw(app, h('div', { class: 'solo' }, testPane()));
  draw(app, h('div', { class: 'split ' + (st.video.embed ? 'emb' : 'ext'), style: '--w:' + split + '%' }, videoPane(), h('div', { class: 'grip', onpointerdown: grip, role: 'separator', 'aria-label': 'Drag to resize' }), testPane()));
}
function grip(e) {
  const g = e.currentTarget, box = g.parentNode; g.setPointerCapture(e.pointerId); box.classList.add('drag');
  g.onpointermove = (ev) => { split = Math.round(Math.min(75, Math.max(25, (ev.clientX / innerWidth) * 100))); box.style.setProperty('--w', split + '%'); };
  g.onpointerup = () => { g.onpointermove = g.onpointerup = null; box.classList.remove('drag'); store.set('mcq_split', split); };
}
load();
