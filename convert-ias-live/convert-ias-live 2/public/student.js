'use strict';
const app = document.getElementById('app');
const testOnly = new URLSearchParams(location.search).get('w') === 'test';
let cfg = null, me = null, signedOut = false, page = null, err = '', busy = false, pickS = '';
let open = [], T = null, rv = { i: 0 }, run = null, nbTab = 'notes', nbFind = '', editing = null, flash = null, src = '', rk = 'day', sureDel = false, installer = null;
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
const API = { home: '/api/my/home', tests: '/api/my/tests', ranks: '/api/my/ranks', notebook: '/api/my/notebook', mistakes: '/api/my/notebook', profile: '/api/my/home' };
const urlFor = (w) => (w.a === 'review' ? '/api/my/review/' + w.b : w.a === 'test' ? '/api/my/test/' + w.b : w.a === 'analysis' ? '/api/my/analysis?src=' + src : API[w.a] || API.home);
let turn = 0;
async function load(quiet) {
  const w = where(), mine = ++turn;
  if (net && (w.a !== 'c' || w.b.toUpperCase() !== code)) { net.stop(); net = null; st = null; gone = null; clock.set(null); }
  if (!quiet) { T = null; run = null; flash = null; editing = null; rv = { i: 0 }; sureDel = false; if (w.a === 'mistakes') nbTab = 'mistakes'; err = ''; if (page && page.for !== location.pathname) page = null; render(); }
  try {
    if (!cfg) cfg = await get('/api/config');
    const d = await get(urlFor(w));
    if (mine !== turn) return;
    me = d.me; signedOut = false; page = { for: location.pathname, d }; if (d.open) open = d.open; else if (w.a !== 'c') now();
    if (w.a === 'c' && me.asked && !net) enter(w.b.toUpperCase());
  } catch (e) { if (mine !== turn) return; if (!e.quiet) err = e.message === 'Failed to fetch' ? 'No connection. Check your internet and reload.' : e.message; }
  render();
}
async function now() { try { open = (await get('/api/my/now')).open; render(); } catch {} }
const tidy = () => { if (document.hidden || !me || signedOut || where().a === 'c') return; if (where().a === 'home') load(true); else now(); };
setInterval(tidy, 30000);
document.addEventListener('visibilitychange', tidy);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; render(); });
addEventListener('appinstalled', () => { installer = null; toast('Installed. Look for it on your home screen.'); render(); });

/* ---------- signing in ---------- */
const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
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
  return h('main', { class: 'door' }, h('div', { class: 'doorl' }, LOGO(), h('h1', {}, 'Everything for ', h('b', {}, 'Prelims')), h('p', {}, 'Daily tests, live solving with your teacher, and a notebook of everything you want to remember. All in one place for Prelims.')),
    h('div', { class: 'doorr' }, h('h2', {}, where().a === 'c' ? 'Sign in to join the class' : 'Student sign in'),
      inApp && h('p', { class: 'warn' }, 'Google does not allow sign-in inside this app. Open the menu (⋮) and choose “Open in Chrome” or “Open in browser”.'),
      cfg && cfg.clientId ? h('div', { class: 'gbtn', raw: 'g' }) : cfg && h('form', { onsubmit: practice }, h('p', { class: 'note' }, 'Practice mode. Google sign-in has not been set up yet.'), h('label', {}, 'Your name', h('input', { name: 'name', required: true, maxlength: 60, autocomplete: 'name' })), h('label', {}, 'Email', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })), h('button', { class: 'btn main', disabled: busy }, 'Continue')),
      busy && h('p', { role: 'status' }, 'Signing you in…'), err && h('p', { class: 'warn', role: 'alert' }, err),
      h('p', { class: 'small' }, 'Your teacher can see your name, email and results. We use them only to run your classes and show your progress. ', h('a', { href: '/privacy.html' }, 'Privacy policy'))));
}
async function practice(e) { e.preventDefault(); const f = new FormData(e.target); busy = true; err = ''; render(); try { await post('/api/auth/practice', { name: f.get('name'), email: f.get('email') }); await load(); } catch (x) { err = x.message; } busy = false; render(); }
async function saveProfile(e) {
  e.preventDefault(); const f = new FormData(e.target), first = !me.asked; busy = true; err = ''; render();
  try { await post('/api/my/profile', { name: f.get('name'), phone: f.get('phone'), year: f.get('year'), state: f.get('state'), ok: !!f.get('ok') }); if (!first) toast('Saved'); await load(true); } catch (x) { err = x.message; }
  busy = false; render();
}
const profileForm = (label) => h('form', { onsubmit: saveProfile, key: 'pf' }, h('label', {}, 'Name', h('input', { name: 'name', required: true, maxlength: 60, value: me.name, autocomplete: 'name' })), h('label', {}, 'WhatsApp number ', h('span', { class: 'small' }, '(optional)'), h('input', { name: 'phone', type: 'tel', maxlength: 20, value: me.phone, autocomplete: 'tel' })), h('label', {}, 'Attempt year ', h('span', { class: 'small' }, '(optional)'), h('input', { name: 'year', inputmode: 'numeric', maxlength: 4, placeholder: '2027', value: me.year })), h('label', {}, 'State ', h('span', { class: 'small' }, '(optional)'), h('select', { name: 'state', value: me.state || '' }, h('option', { value: '' }, 'Choose'), STATES.map((x) => h('option', { value: x }, x)))), !me.asked && h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'ok', required: true }), h('span', {}, 'I am 18 or older, and I agree that Convert IAS saves my details and results as described in the ', h('a', { href: '/privacy.html', target: '_blank' }, 'privacy policy'), '.')), err && h('p', { class: 'warn', role: 'alert' }, err), h('button', { class: 'btn main', disabled: busy }, label));

/* ---------- pages ---------- */
const nice = (d) => new Date(d + 'T00:00:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
function until(t) { const m = Math.round((t - Date.now()) / 60000); return m < 1 ? 'any moment now' : m < 60 ? 'in ' + m + ' min' : m < 1440 ? 'in ' + Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : 'in ' + Math.round(m / 1440) + (Math.round(m / 1440) === 1 ? ' day' : ' days'); }
function strip() { // the live class, or the next one, at the top of every page
  const c = open[0]; if (!c) return null;
  const on = c.live || c.soon;
  return h('a', { class: 'strip' + (on ? ' on' : ''), href: '/c/' + c.code, 'data-nav': true, key: 'strip' }, h('span', { class: 'dotl', 'aria-hidden': 'true' }), h('span', { class: 'grow' }, h('b', {}, c.live ? 'LIVE Solving is on now' : on ? 'LIVE Solving is open' : 'Next LIVE Solving'), h('span', {}, c.title + (on || !c.startsAt ? '' : ', ' + when(c.startsAt)))), h('span', { class: 'go' }, on ? 'Join now' : 'Starts ' + until(c.startsAt)));
}
function shell(...kids) {
  const w = where().a, tab = (href, k, t) => h('a', { href, 'data-nav': true, class: k.includes(w) ? 'on' : '', 'aria-current': k.includes(w) ? 'page' : null }, t);
  return h('div', { class: 'shell' }, h('header', { class: 'top' }, h('a', { href: '/', 'data-nav': true, class: 'brand', 'aria-label': 'Convert IAS home' }, LOGO()), h('nav', { 'aria-label': 'Pages' }, tab('/', ['home'], 'Home'), tab('/tests', ['tests', 'test'], 'Tests'), tab('/notebook', ['notebook', 'mistakes'], 'Notebook'), tab('/ranks', ['ranks'], 'Ranks'), tab('/analysis', ['analysis', 'review'], 'Analysis')), h('a', { class: 'who', href: '/profile', 'data-nav': true, 'aria-label': 'My profile' }, avatar(me))), strip(), h('main', { class: 'page', key: w + (where().b || '') }, kids));
}
const codeForm = () => h('form', { class: 'codef', onsubmit: (e) => { e.preventDefault(); const c = new FormData(e.target).get('code').trim(); if (/^[A-Za-z0-9]{1,12}$/.test(c)) go('/c/' + c.toUpperCase()); } }, h('input', { name: 'code', required: true, maxlength: 12, 'aria-label': 'Class code', placeholder: 'Class code', autocomplete: 'off' }), h('button', { class: 'btn' }, 'Join'));
const weekStrip = (d) => h('div', { class: 'wk' }, h('div', {}, h('b', { class: 'big' }, d.streak.cur), h('span', {}, d.streak.cur === 1 ? ' test in a row' : ' tests in a row'), h('span', { class: 'hint blk' }, 'Best ' + d.streak.best + '. One missed test a week is forgiven.')), h('div', { class: 'wkd' }, d.strip.map((x) => h('a', { href: '/test/' + x.date, 'data-nav': true, class: (x.hit ? 'hit' : '') + (x.today ? ' here' : ''), 'aria-label': nice(x.date) + (x.hit ? ', taken' : ', not taken') }, h('b', {}, x.hit ? '✓' : Number(x.date.slice(8))), h('span', {}, new Date(x.date + 'T00:00:00').toLocaleDateString([], { month: 'short' }))))));
function home(d) {
  const t = d.test, c = open[0];
  return [h('h1', {}, 'Hello, ' + me.name.split(' ')[0]),
    t ? h('section', { class: 'hero' }, h('div', { class: 'grow' }, h('span', { class: 'pill' }, t.today ? 'Today’s test' : 'Latest test, ' + nice(t.date)), h('h2', {}, t.title), h('p', {}, t.state === 'done' ? 'You scored ' + t.score + ' of ' + t.max + '.' : t.n + ' questions' + (t.secs ? ', about ' + Math.max(1, Math.round(t.secs / 60)) + ' minutes' : '') + (t.state === 'going' ? '. ' + t.answered + ' done so far.' : '.'))), h('a', { class: 'btn main big', href: '/test/' + t.date, 'data-nav': true }, t.state === 'done' ? 'See my result' : t.state === 'going' ? 'Continue the test' : 'Start the test'))
      : h('section', { class: 'hero' }, h('div', { class: 'grow' }, h('h2', {}, 'The first daily test is not out yet'), h('p', {}, 'It will appear here as soon as your teacher publishes it.'))),
    open.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'LIVE Solving'), h('ul', { class: 'list' }, open.map((x) => h('li', { key: x.code }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title), h('span', { class: 'small' }, x.live ? 'Solving now' + (x.online ? ', ' + x.online + ' inside' : '') : x.soon ? 'Open now' : when(x.startsAt) + ', ' + until(x.startsAt))), h('a', { class: 'btn' + (x.live || x.soon ? ' main' : ''), href: '/c/' + x.code, 'data-nav': true }, x.live || x.soon ? 'Join now' : 'Open waiting room'))))),
    h('div', { class: 'tiles' }, h('a', { href: '/notebook', 'data-nav': true, onclick: () => { nbTab = 'notes'; } }, h('b', {}, d.notes), d.notes === 1 ? 'note to revise' : 'notes to revise'), h('a', { href: '/notebook', 'data-nav': true, onclick: () => { nbTab = 'mistakes'; } }, h('b', {}, d.mistakes), d.mistakes === 1 ? 'mistake to fix' : 'mistakes to fix', d.noWhy > 0 && h('span', { class: 'hint blk' }, d.noWhy + ' without a reason'))),
    d.strip.length > 0 && h('section', { class: 'qc' }, weekStrip(d)), installCard(),
    h('div', { class: 'codel' }, h('span', {}, 'Have a class code?'), codeForm())];
}
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function installCard(always) {
  if (matchMedia('(display-mode:standalone)').matches || navigator.standalone || (!always && store.get('mcq_noinstall')) || !(installer || ios)) return null;
  return h('section', { class: 'qc inst' }, h('div', { class: 'grow' }, h('h2', {}, 'Keep this on your phone'), h('p', { class: 'hint' }, installer ? 'Open it from your home screen like an app.' : 'In Safari, tap the Share button, then “Add to Home Screen”.')), h('div', { class: 'rowb' }, installer && h('button', { class: 'btn main', onclick: () => installer.prompt() }, 'Install'), !always && h('button', { class: 'btn', onclick: () => { store.set('mcq_noinstall', '1'); render(); } }, 'Not now')));
}
function tests(d) {
  return [h('h1', {}, 'Daily tests'), !d.tests.length ? h('div', { class: 'qc' }, h('p', {}, 'No tests yet. The first one will appear here on its day.')) : h('section', { class: 'qc' }, h('ul', { class: 'list' }, d.tests.map((t) => h('li', { key: t.date }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, t.title), h('span', { class: 'small' }, nice(t.date) + ', ' + t.n + ' questions')), t.state === 'done' && h('div', { class: 'scr' }, h('b', {}, t.score), h('span', { class: 'small' }, 'of ' + t.max)), h('a', { class: 'btn' + (t.state === 'done' ? '' : ' main'), href: '/test/' + t.date, 'data-nav': true }, t.state === 'done' ? 'Review' : t.state === 'going' ? 'Continue' : 'Start')))))];
}

/* ---------- taking a daily test ---------- */
const spent = (date) => { try { return JSON.parse(store.get('mcq_el_' + date) || '{}'); } catch { return {}; } };
function openQ(d, i) {
  const q = d.questions[i], e = spent(d.date);
  T = { ...(T || {}), date: d.date, i, pick: null, conf: null, t0: Date.now(), had: e[q.id] || 0 };
  const total = q.q.time * 1000;
  clock.set(q.open || !total ? null : { status: 'open', remaining: Math.max(0, total - T.had), duration: total });
  scrollTo(0, 0); render();
}
function bank(d) { const q = d.questions[T.i]; if (q.open) return T.had; const ms = T.had + Math.min(9e5, Date.now() - T.t0), e = spent(d.date); e[q.id] = ms; store.set('mcq_el_' + d.date, JSON.stringify(e)); return ms; }
async function send(d, url, data, then) {
  T.busy = true; render();
  try { const n = await post(url, { date: d.date, ...data }); page.d = { ...n, me, questions: n.done ? n.questions : d.questions.map((q) => n.questions.find((x) => x.id === q.id) || q) }; T.busy = false; then(page.d); }
  catch (e) { T.busy = false; toast(e.message, true); render(); }
}
function test(d) {
  if (d.done && !(T && T.look)) return result(d);
  if (d.done) return [h('button', { class: 'btn plainb back', onclick: () => { T = null; clock.set(null); render(); } }, 'Back to my result'), reviewer(d.questions, rv, d.title, h('button', { class: 'btn main', onclick: () => { T = null; render(); } }, 'Done'))];
  if (!T) { const i = d.questions.findIndex((q) => !q.open && !q.skipped); setTimeout(() => { if (!T) openQ(d, Math.max(0, i)); }); return h('p', { class: 'small' }, 'Opening the test…'); }
  const Q = d.questions, q = Q[T.i], left = Q.filter((x) => !x.open).length, nxt = () => { for (let k = 1; k <= Q.length; k++) { const j = (T.i + k) % Q.length; if (!Q[j].open && !Q[j].skipped) return j; } return -1; }, to = nxt();
  const finish = () => { if (left && !T.sure) { T.sure = true; setTimeout(() => { if (T) { T.sure = false; render(); } }, 4000); return render(); } bank(d); send(d, '/api/my/finish', {}, () => { store.set('mcq_el_' + d.date, null); T = null; clock.set(null); scrollTo(0, 0); render(); }); };
  const fin = h('button', { class: 'btn' + (to < 0 ? ' main' : ''), disabled: T.busy, onclick: finish }, T.sure ? left + ' not answered. Finish anyway?' : to < 0 ? 'See my score' : 'Finish test');
  const [line, tone] = q.open ? resultLine(q, q.q) : [q.skipped ? 'You skipped this. You can still answer it.' : '', ''];
  return h('div', { class: 'qstack', key: q.key },
    qcard({ key: q.key, head: 'Question ' + (T.i + 1), pill: q.q.subject, timed: !q.open && q.q.time > 0, q: q.q, pick: T.pick, conf: T.conf, set: (i) => { T.pick = i; render(); }, setConf: (c) => { T.conf = c; render(); }, busy: T.busy, shown: q.open ? q : null, line, tone,
      submit: () => { const ms = bank(d); send(d, '/api/my/answer', { q: q.id, choice: T.pick, conf: T.conf, ms }, (n) => { clock.set(null); if (navigator.vibrate) navigator.vibrate(n.questions[T.i].mine === n.questions[T.i].correct ? 15 : [25, 50, 25]); render(); }); },
      skip: () => { bank(d); send(d, '/api/my/answer', { q: q.id, choice: null }, (n) => { const j = n.questions.findIndex((x, k) => k > T.i && !x.open && !x.skipped); if (j >= 0) openQ(n, j); else { toast('That was the last question. Go back to any grey one, or see your score.'); render(); } }); },
      extra: q.open && h('div', { class: 'acts' }, to >= 0 ? h('button', { class: 'btn main', onclick: () => openQ(d, to) }, 'Next question') : fin, saveBtn(q)) }),
    q.open && solutionCard(q), q.open && factsCard(q, q.q.time, classLine(q.counts, q.correct)), q.open && whyCard(q),
    progress('Session progress', Q.map((x) => (x.open ? (x.mine === x.correct ? 'r' : 'w') : x.skipped ? 's' : 'n')), T.i, (i) => { bank(d); openQ(d, i); }, h('div', { class: 'acts' }, (to >= 0 || !q.open) && fin)));
}
function result(d) {
  const r = d.result, p = r.max ? r.score / r.max : 0, no = d.questions.filter((q) => q.mine !== q.correct && !(q.mark && q.mark.why)).length;
  return [h('section', { class: 'hero res' }, h('div', { class: 'grow' }, h('span', { class: 'pill' }, nice(d.date)), h('h1', {}, r.score + ' of ' + r.max), h('p', {}, p >= 0.8 ? 'Excellent attempt.' : p >= 0.5 ? 'Good attempt.' : 'Go through the solutions, then try the next one.', r.rank ? ' Rank ' + r.rank + ' of ' + r.of + '.' : ' Taken after its day, so it is not ranked.')), h('div', { class: 'rowb' }, h('button', { class: 'btn main big', onclick: () => { T = { look: true }; rv = { i: 0 }; scrollTo(0, 0); render(); } }, 'Go through the solutions'), h('button', { class: 'btn', onclick: () => share(d) }, 'Share my score'))),
    h('div', { class: 'figs' }, [[r.right, 'Right'], [r.wrong, 'Wrong'], [r.skipped, 'Blank'], [Math.floor(r.ms / 60000) + ':' + String(Math.round(r.ms / 1000) % 60).padStart(2, '0'), 'Time']].map(([v, l]) => h('div', { class: 'fig' }, h('b', {}, v), h('span', {}, l)))),
    no > 0 && h('p', { class: 'note' }, 'Record why you missed ' + (no === 1 ? 'one question' : no + ' questions') + '. Your analysis will then show what is costing you marks.'),
    (d.posts || []).map((x) => h('section', { class: 'qc post', key: x.id }, x.image && pic(x.image, x.title), x.title && h('h2', {}, x.title), x.text && h('p', { class: 'pre' }, x.text), x.link && h('div', {}, h('a', { class: 'btn main', href: x.link, target: '_blank', rel: 'noopener' }, x.button)))),
    progress('Your answers', d.questions.map((x) => (x.mine == null ? 's' : x.mine === x.correct ? 'r' : 'w')), -1, (i) => { T = { look: true }; rv = { i }; scrollTo(0, 0); render(); })];
}
async function share(d) { // the score as a picture for WhatsApp
  const r = d.result, c = document.createElement('canvas'), g = c.getContext('2d'), n = d.questions.length, F = 'Inter, sans-serif'; c.width = 1080; c.height = 1080;
  await document.fonts.load('700 40px Inter').catch(() => {});
  const im = new Image(); im.src = '/logo.png'; await im.decode().catch(() => {});
  const tx = (s, y, f, col) => { g.font = f + ' ' + F; g.fillStyle = col; g.textAlign = 'center'; g.fillText(s, 540, y, 940); };
  g.fillStyle = '#5a53ff'; g.fillRect(0, 0, 1080, 1080); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(50, 50, 980, 980, 48); g.fill();
  if (im.width) g.drawImage(im, 540 - 233, 110, 466, 118);
  tx(d.title + ', ' + nice(d.date), 330, '500 36px', '#62616f'); tx(r.score + ' / ' + r.max, 500, '700 150px', '#292931'); tx(r.right + ' right, ' + r.wrong + ' wrong' + (r.rank ? ', rank ' + r.rank : ''), 575, '500 40px', '#292931');
  const per = Math.min(10, n), w = Math.min(80, 860 / per - 12), rows = Math.min(4, Math.ceil(n / per));
  d.questions.slice(0, per * rows).forEach((q, i) => { const k = Math.floor(i / per), m = Math.min(per, n - k * per), x = 540 - (m * (w + 12) - 12) / 2 + (i % per) * (w + 12), y = 640 + k * (Math.min(w, 58) + 12); g.fillStyle = q.mine == null ? '#e6e5f0' : q.mine === q.correct ? '#117a52' : '#c93434'; g.beginPath(); g.roundRect(x, y, w, Math.min(w, 58), 14); g.fill(); });
  tx('Can you beat me?', 985, '700 42px', '#5a53ff');
  const text = 'I scored ' + r.score + ' of ' + r.max + ' in today’s Convert IAS daily test. Can you beat me?\n' + location.origin;
  try {
    const f = new File([await new Promise((ok) => c.toBlob(ok, 'image/png'))], 'convert-ias-score.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f], text });
    if (navigator.share) return await navigator.share({ text });
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  } catch (e) { if (e.name !== 'AbortError') toast('Could not open sharing. Take a screenshot instead.', true); }
}

/* ---------- notebook ---------- */
const reload = () => load(true);
async function saveNote(data, msg) { try { await post('/api/my/note', data); editing = null; if (msg) toast(msg); await load(true); } catch (e) { toast(e.message, true); } }
const noteForm = (n) => h('form', { class: 'qc', key: 'nf' + (n.id || 'new'), onsubmit: (e) => { e.preventDefault(); const f = new FormData(e.target); saveNote({ ...(n.id ? { id: n.id } : {}), subject: f.get('subject'), head: f.get('head'), text: f.get('text') }, 'Note saved'); } },
  h('h2', {}, n.id ? 'Edit note' : 'New note'), h('label', {}, 'Heading ', h('span', { class: 'small' }, '(optional)'), h('input', { name: 'head', maxlength: 200, value: n.head || '' })), h('label', {}, 'Subject', h('input', { name: 'subject', maxlength: 60, list: 'subl', value: n.subject || '' })), h('label', {}, 'Note', h('textarea', { name: 'text', rows: 6, required: true, maxlength: 8000, value: n.text || '' })),
  h('div', { class: 'acts' }, h('button', { class: 'btn main' }, 'Save note'), h('button', { class: 'btn', type: 'button', onclick: () => { editing = null; render(); } }, 'Cancel')));
const chips = (list, cur, set) => h('div', { class: 'chips' }, list.map(([k, t]) => h('button', { class: 'chip' + (cur === k ? ' on' : ''), 'aria-pressed': String(cur === k), onclick: () => { set(k); render(); } }, t)));
let nbWhy = '';
function notebook(d) {
  if (run) return practise(d);
  if (flash) return flashcards(d);
  const wrong = d.items.filter((x) => x.mine != null && x.mine !== x.correct), saved = d.items.filter((x) => x.mark && x.mark.saved), todo = wrong.filter((x) => !(x.mark && x.mark.fixed));
  const list = nbTab === 'notes' ? d.notes : nbTab === 'saved' ? saved : todo, subj = (x) => (x.q ? x.q.subject : x.subject) || 'Other', subs = [...new Set(list.map(subj))].sort();
  if (pickS && !subs.includes(pickS)) pickS = '';
  const f = nbFind.toLowerCase(), show = list.filter((x) => (!pickS || subj(x) === pickS) && (nbTab !== 'mistakes' || !nbWhy || (nbWhy === '-' ? !(x.mark && x.mark.why) : x.mark && x.mark.why === nbWhy)) && (!f || (x.q ? x.q.text + ' ' + x.solution : x.head + ' ' + x.text + ' ' + x.subject).toLowerCase().includes(f)));
  const whys = [...new Set(todo.map((x) => (x.mark && x.mark.why) || '-'))];
  return [h('div', { class: 'chead' }, h('h1', {}, 'Notebook'), nbTab === 'notes' && !editing && h('button', { class: 'btn', onclick: () => { editing = {}; render(); } }, 'Write a note')),
    h('div', { class: 'segm', role: 'tablist' }, [['notes', 'Notes', d.notes.length], ['mistakes', 'Mistakes', todo.length], ['saved', 'Saved', saved.length]].map(([k, t, n]) => h('button', { role: 'tab', 'aria-selected': String(nbTab === k), class: nbTab === k ? 'on' : '', onclick: () => { nbTab = k; pickS = ''; nbWhy = ''; render(); } }, t + ' (' + n + ')'))),
    h('datalist', { id: 'subl' }, [...new Set([...d.notes.map((n) => n.subject), ...d.items.map((x) => x.q.subject)].filter(Boolean))].map((x) => h('option', { value: x }))),
    editing && !editing.id && noteForm(editing),
    list.length > 0 && [h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search the notebook', oninput: (e) => { nbFind = e.target.value; render(); } }), subs.length > 1 && chips([['', 'All subjects'], ...subs.map((x) => [x, x])], pickS, (k) => { pickS = k; }), nbTab === 'mistakes' && whys.length > 1 && chips([['', 'Any reason'], ...whys.map((x) => [x, x === '-' ? 'No reason yet' : x])], nbWhy, (k) => { nbWhy = k; })],
    show.length > 0 && h('div', { class: 'acts' }, nbTab === 'notes' ? h('button', { class: 'btn main', onclick: () => { flash = { ids: [...show].sort((a, b) => (b.again ? 1 : 0) - (a.again ? 1 : 0) || (a.last || 0) - (b.last || 0)).map((n) => n.id), i: 0, open: false }; scrollTo(0, 0); render(); } }, 'Revise ' + (show.length === 1 ? 'this note' : 'these ' + show.length + ' notes')) : h('button', { class: 'btn main', onclick: () => { run = { items: show, i: 0, pick: null, shown: false, res: [] }; scrollTo(0, 0); render(); } }, 'Practise ' + (show.length === 1 ? 'this question' : 'these ' + show.length + ' questions'))),
    !list.length ? h('div', { class: 'qc' }, h('h2', {}, { notes: 'No notes yet', mistakes: 'No mistakes to fix', saved: 'No saved questions' }[nbTab]), h('p', {}, { notes: 'When you see a solution, press “Add to notebook” and tap the parts you want to remember. They collect here, sorted by subject.', mistakes: 'Questions you get wrong in daily tests and live classes are kept here until you answer them correctly in practice.', saved: 'Press “Save question” after answering to keep a question here.' }[nbTab]))
      : !show.length ? h('p', {}, 'Nothing matches. Clear the search or the filters.') : nbTab === 'notes' ? show.map((n) => (editing && editing.id === n.id ? noteForm(n) : h('section', { class: 'qc', key: n.id }, h('div', { class: 'qch' }, h('div', { class: 'grow' }, n.head && h('h3', { class: 'clamp' }, n.head), h('span', { class: 'hint' }, [n.subject, 'updated ' + day(n.up), n.rev ? 'revised ' + n.rev + (n.rev === 1 ? ' time' : ' times') : 'not revised yet'].filter(Boolean).join(', '))), n.again && h('span', { class: 'pill amb' }, 'Revise again')), rich(n.text), h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: () => { editing = n; render(); } }, 'Edit'), sure2('dn' + n.id, 'Delete', () => saveNote({ id: n.id, del: true }, 'Note deleted'))))))
        : h('div', { class: 'qstack' }, show.slice(0, 100).map((it) => h('details', { class: 'qc rev', key: it.key }, h('summary', {}, h('span', { class: 'grow' }, rich(it.q.text || 'Picture question', 'clamp'), h('span', { class: 'hint' }, [it.q.subject, it.title, day(it.at)].filter(Boolean).join(', '))), h('span', { class: 'pill' + (it.mark && it.mark.why ? '' : ' amb') }, it.mark && it.mark.why ? it.mark.why : it.mine !== it.correct && it.mine != null ? 'Add a reason' : 'Saved')), h('div', { class: 'revb' }, qcard({ key: 'c' + it.key, head: 'Question', pill: it.q.subject, q: it.q, shown: it, line: resultLine(it, it.q)[0], tone: resultLine(it, it.q)[1], extra: h('div', { class: 'acts' }, saveBtn(it)) }), solutionCard(it, reload), whyCard(it)))))];
}
let sure2k = null;
const sure2 = (k, t, fn) => h('button', { class: 'btn plainb' + (sure2k === k ? ' danger' : ''), onclick: () => { if (sure2k === k) { sure2k = null; fn(); } else { sure2k = k; setTimeout(() => { if (sure2k === k) { sure2k = null; render(); } }, 4000); render(); } } }, sure2k === k ? 'Delete for good?' : t);
function flashcards(d) {
  const n = d.notes.find((x) => x.id === flash.ids[flash.i]), end = () => { flash = null; load(true); };
  if (!n) return h('section', { class: 'qc' }, h('h1', {}, 'Revision done'), h('p', {}, 'You went through ' + flash.ids.length + (flash.ids.length === 1 ? ' note.' : ' notes.')), h('div', {}, h('button', { class: 'btn main', onclick: end }, 'Back to my notebook')));
  const mk = async (v) => { const id = n.id; flash.i++; flash.open = false; scrollTo(0, 0); render(); try { await post('/api/my/note', { id, revised: v }); } catch (e) { toast(e.message, true); } };
  return [h('button', { class: 'btn plainb back', onclick: end }, 'Stop revising'), h('section', { class: 'qc flash', key: n.id }, h('div', { class: 'qch' }, h('h2', {}, 'Note ' + (flash.i + 1) + ' of ' + flash.ids.length), n.subject && h('span', { class: 'pill' }, n.subject)), h('div', { class: 'pbar' }, h('i', { style: 'width:' + ((flash.i + 1) / flash.ids.length) * 100 + '%' })), h('h3', {}, n.head || 'What do you remember?'),
    flash.open ? [rich(n.text, 'qtext'), h('div', { class: 'acts' }, h('button', { class: 'btn main', onclick: () => mk('ok') }, 'I remember this'), h('button', { class: 'btn', onclick: () => mk('again') }, 'Revise again'))] : [h('p', { class: 'hint' }, 'Try to recall it first.'), h('div', { class: 'acts' }, h('button', { class: 'btn main', onclick: () => { flash.open = true; render(); } }, 'Show the note'))])];
}
function practise() { // not scored; getting a mistake right takes it off the list
  const it = run.items[run.i], end = () => { run = null; load(true); };
  if (!it) { const ok = run.res.filter((x) => x === 'r').length; return h('section', { class: 'qc' }, h('h1', {}, ok + ' of ' + run.items.length + ' right'), h('p', {}, nbTab === 'mistakes' && ok ? 'The ones you got right have been taken off your mistakes list.' : 'Practice does not change your scores.'), h('div', {}, h('button', { class: 'btn main', onclick: end }, 'Back to my notebook'))); }
  const shown = run.shown ? { correct: it.correct, mine: run.pick } : null, [line, tone] = shown ? (run.pick === it.correct ? ['Correct.', 'good'] : ['Not this time. The right answer is ' + LET[it.correct] + '.', 'badt']) : ['', ''];
  const next = (c) => { run.res[run.i] = c; run.i++; run.pick = null; run.shown = false; scrollTo(0, 0); render(); };
  return [h('button', { class: 'btn plainb back', onclick: end }, 'Stop practising'), h('div', { class: 'qstack', key: 'p' + it.key }, qcard({ key: 'p' + it.key, head: 'Question ' + (run.i + 1), pill: it.q.subject, q: it.q, pick: run.pick, set: (i) => { run.pick = i; render(); }, shown, line, tone, submit: () => { run.shown = true; if (run.pick === it.correct && it.mine !== it.correct) setMark(it, { fixed: true }); render(); }, skip: () => next('s'), extra: shown && h('div', { class: 'acts' }, h('button', { class: 'btn main', onclick: () => next(run.pick === it.correct ? 'r' : 'w') }, run.i + 1 < run.items.length ? 'Next question' : 'Finish')) }), shown && solutionCard(it), progress('Practice progress', run.items.map((_, i) => run.res[i] || (i === run.i && shown ? (run.pick === it.correct ? 'r' : 'w') : 'n')), run.i))];
}

function ranks(d) {
  const b = d[rk], mm = (ms) => Math.floor(ms / 60000) + ':' + String(Math.round(ms / 1000) % 60).padStart(2, '0');
  return [h('h1', {}, 'Ranks'), h('div', { class: 'segm' }, [['day', 'Latest test'], ['week', 'This week']].map(([k, t]) => h('button', { class: rk === k ? 'on' : '', 'aria-pressed': String(rk === k), onclick: () => { rk = k; render(); } }, t))),
    h('section', { class: 'qc', key: rk }, rk === 'day' && d.title && h('h2', {}, d.title), !b.rows.length ? h('p', {}, 'No scores yet. Finish the latest test on its day to be the first.') : [b.me && h('p', {}, 'You are ', h('b', {}, 'rank ' + b.me.rank), ' of ' + b.of + ' with ' + b.me.score + ' marks.'), h('table', { class: 'board' }, h('thead', {}, h('tr', {}, h('th', {}, 'Rank'), h('th', {}, 'Name'), h('th', { class: 'n' }, rk === 'day' ? 'Time' : 'Tests'), h('th', { class: 'n' }, 'Marks'))), h('tbody', {}, b.rows.map((r) => h('tr', { class: r.me ? 'me' : r.rank <= 3 ? 'lead' : '' }, h('td', {}, r.rank), h('td', {}, r.name + (r.me ? ' (you)' : '')), h('td', { class: 'n' }, rk === 'day' ? mm(r.ms) : r.tests), h('td', { class: 'n' }, r.score))))), h('p', { class: 'hint' }, 'Ties go to the faster student. Only tests taken on their own day are ranked.')])];
}
function render() {
  const w = where(), d = page && page.for === location.pathname ? page.d : null;
  if (signedOut) return draw(app, signIn());
  if (!me) return draw(app, h('main', { class: 'card' }, LOGO(), err ? h('p', { class: 'warn' }, err) : h('p', {}, 'Opening…')));
  if (!me.asked) return draw(app, h('main', { class: 'card' }, LOGO(), h('h1', {}, 'Welcome, ' + me.name.split(' ')[0]), h('p', {}, 'Check your details once. You will not be asked again.'), profileForm('Continue')));
  if (w.a === 'c') return classPage();
  if (err) return draw(app, shell(h('p', { class: 'warn' }, err)));
  if (!d) return draw(app, shell(h('p', { class: 'small' }, 'Loading…')));
  draw(app, shell(w.a === 'analysis' ? [h('h1', {}, 'My analysis'), chips([['', 'Everything'], ['daily', 'Daily tests'], ['live', 'LIVE Solving']], src, (k) => { src = k; load(true); }), analysisView(d, true)]
    : w.a === 'tests' ? tests(d) : w.a === 'test' ? test(d) : w.a === 'ranks' ? ranks(d) : w.a === 'notebook' || w.a === 'mistakes' ? notebook(d)
    : w.a === 'review' ? [h('div', {}, h('h1', {}, d.title), h('p', { class: 'small' }, day(d.at))), reviewer(d.items, rv, d.title, h('a', { class: 'btn main', href: '/analysis', 'data-nav': true }, 'See my analysis'))]
    : w.a === 'profile' ? [h('h1', {}, 'My profile'), h('section', { class: 'qc' }, h('p', { class: 'small' }, me.email), profileForm('Save')), installCard(true), h('section', { class: 'qc' }, h('div', { class: 'spread' }, h('button', { class: 'btn', onclick: async () => { await post('/api/my/logout', {}); if (window.google) window.google.accounts.id.disableAutoSelect(); location.href = '/'; } }, 'Sign out'), !sureDel && h('button', { class: 'btn plainb', onclick: () => { sureDel = true; render(); } }, 'Delete my account')),
        sureDel && h('div', { class: 'note' }, h('p', {}, 'This permanently deletes your profile, scores, notebook and ranks.'), h('div', { class: 'acts' }, h('button', { class: 'btn danger', onclick: async () => { try { await post('/api/my/delete', {}); location.href = '/'; } catch (e) { toast(e.message, true); } } }, 'Delete everything'), h('button', { class: 'btn', onclick: () => { sureDel = false; render(); } }, 'Keep my account'))))]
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
      else if (m.t === 'saved') { if (st && st.round && st.round.id === m.round) { Object.assign(st.round, { mine: m.choice, conf: m.conf, sent: m.sent, skipped: m.skipped }); pending = null; note = ''; } }
      else if (m.t === 'refused') { pending = null; note = m.msg; }
      else if (m.t === 'state') {
        const newQ = m.round && (!st || !st.round || st.round.id !== m.round.id);
        if (newQ) { pending = null; note = ''; lconf = null; }
        if (m.round && st && st.round && st.round.id === m.round.id && m.round.mark === undefined) m.round.mark = st.round.mark;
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
function sendAns(change) { // a tapped option is saved at once, so it counts even if time runs out before Submit
  const r = st.round, p = pending && pending.round === r.id ? pending : null;
  if (r.status !== 'open' || clock.ms() === 0) return;
  const n = { choice: p ? p.choice : r.mine, conf: p ? p.conf : r.conf || lconf, sub: false, ...change };
  if ('conf' in change) lconf = change.conf;
  if (n.choice == null) return render();
  if (r.sent && !st.allowChange && n.choice !== r.mine) return;
  pending = { round: r.id, ...n }; note = '';
  net.send({ t: 'answer', ...pending });
  if (navigator.vibrate) navigator.vibrate(8);
  render();
}
let lconf = null;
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
  const r = st.round, open = r.status === 'open', rev = r.status === 'revealed', p = pending && pending.round === r.id ? pending : null, pick = p ? p.choice : r.mine, sent = p ? p.sub : r.sent;
  let line = '', tone = '';
  if (rev) [line, tone] = r.correct == null ? ['This question has no answer key.', ''] : resultLine(r, r.q);
  else if (note) { line = note; tone = 'badt'; }
  else if (p && !(net && net.up)) line = 'No connection. Your answer will be sent when you are back online.';
  else if (r.status === 'paused') line = 'Paused by your teacher.';
  else if (!open) line = pick == null ? 'Time is up. No answer was saved.' : 'Time is up. Your answer ' + LET[pick] + ' is saved.';
  else if (sent) line = 'Answer ' + LET[pick] + ' submitted.' + (st.allowChange ? ' You can still change it.' : '');
  else if (pick != null) line = LET[pick] + ' selected. It counts even if time runs out.';
  else if (r.skipped) line = 'Skipped. You can still answer until time runs out.';
  const lock = !open || (sent && !st.allowChange), n = st.prog.length;
  return h('div', { class: 'qstack', key: r.id },
    qcard({ key: r.id, head: 'Question ' + r.n, pill: [r.q.subject, '+' + r.q.marks + (r.q.neg ? ' / −' + r.q.neg : '')].filter(Boolean).join(', '), timed: !rev && r.duration != null, q: r.q, pick, conf: p ? p.conf : r.conf || lconf, locked: lock, set: (i) => sendAns({ choice: i }), setConf: (c) => sendAns({ conf: c, sub: sent }), sent, skipped: r.skipped, submit: () => sendAns({ sub: true }), skip: () => { pending = null; lconf = null; net.send({ t: 'skip', round: r.id }); }, shown: rev ? r : null, line, tone, extra: rev && r.key && h('div', { class: 'acts' }, saveBtn(r)) }),
    rev && (r.solution || r.solutionImage) && solutionCard(r), rev && r.key && factsCard(r, r.duration ? Math.round(r.duration / 1000) : 0, classLine(r.counts, r.correct)), rev && r.key && whyCard(r),
    n > 1 && progress('Session progress', [...st.prog].map((x, i) => (x === 'n' && i === n - 1 && pick != null ? 'a' : x)), n - 1));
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
  else if (st.phase === 'board') c = h('div', { class: 'qstack', key: 'b' }, h('section', { class: 'qc' }, h('h2', {}, 'Leaderboard'), boardTable(st.board)));
  else if (st.phase === 'ended') c = h('div', { class: 'qstack', key: 'e' }, h('section', { class: 'hero res' }, h('div', { class: 'grow' }, h('span', { class: 'pill' }, 'Class over'), h('h1', {}, st.asked ? st.me.score + ' marks' : st.title), st.asked > 0 && h('p', {}, 'Rank ' + st.me.rank + ' of ' + st.me.of + '. ' + st.me.right + ' right, ' + st.me.wrong + ' wrong, ' + (st.asked - st.me.right - st.me.wrong) + ' blank.')), h('a', { class: 'btn main', href: '/analysis', 'data-nav': true }, 'See my subject analysis')),
    st.review.length > 0 && reviewer(st.review, rv, st.title, null), st.board.length > 0 && st.asked > 0 && h('section', { class: 'qc' }, h('h2', {}, 'Leaderboard'), boardTable(st.board)));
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
