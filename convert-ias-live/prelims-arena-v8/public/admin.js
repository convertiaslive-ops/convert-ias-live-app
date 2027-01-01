'use strict';
const app = document.getElementById('app');
let net = null, authed = null, loginErr = '', bank = null, live = null, watching = null, rep = null, draft = null, openQ = null, saveState = '', saveT = null, busy = false;
let dform = null, post = null, drep = null, studs = null, stud = null, sortS = 'lastSeen', findU = '', onlyBad = false, bulk = {}, pdf = null, dash = false;
let imp = null, quick = { count: 4, correct: null, time: 60 }, showQuick = false, showSettings = false, tab = 'q', findS = '', confirmKey = null, confirmT = null, newErr = '';
let bf = null, bres = null, bseq = 0, bT = null, bsel = new Set(), btarget = '', bopen = null, bform = '', uses = {}, clash = '', newbie = null, tform = null, pform = null, sform = null, aform = null, accE = '', accF = '', findA = '', upKind = '', ytp = null;
const TOK = Math.random().toString(36).slice(2), STAFF = location.pathname !== '/admin', ROLE = { admin: 'Master admin', editor: 'Question team', teacher: 'Teacher' };
const boss = () => bank.role === 'admin';
const route = () => location.hash.replace(/^#\/?/, '').split('/');

fetch('/api/me').then((r) => { authed = r.ok; if (authed) start(); render(); }).catch(() => { loginErr = 'Could not reach the portal. Reload the page.'; authed = false; render(); });
function start() {
  net = connect('admin', {
    up() { if (watching) net.call('watch', { id: watching }).catch((e) => { if (net.up) { toast(e.message, true); live = null; location.hash = '#/'; } }); render(); },
    down() { render(); fetch('/api/me').then((r) => { if (r.status === 401) location.reload(); }).catch(() => {}); },
    msg(m) {
      if (m.t === 'bank') bank = m;
      if (m.t === 'live' && m.id === watching) { live = m; clock.set(m.round); }
      render();
    },
  });
}
const act = async (op, m) => { try { return await net.call(op, m); } catch (e) { toast(e.message, true); return undefined; } };
const L = (op, m) => act(op, { id: live.id, ...m });
// Destructive buttons ask for a second press instead of opening a dialog.
const sure = (key, label, ask, fn, cls) => h('button', { class: 'btn ' + (cls || '') + (confirmKey === key ? ' danger' : ''), onclick: () => {
  if (confirmKey === key) { confirmKey = null; fn(); } else { confirmKey = key; clearTimeout(confirmT); confirmT = setTimeout(() => { confirmKey = null; render(); }, 4000); }
  render();
} }, confirmKey === key ? ask : label);
const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg); } catch { prompt('Copy this:', t); } };
const link = (c) => location.origin + '/c/' + c;
const secs = (t) => (!t ? 'No limit' : t < 60 || t % 60 ? t + ' s' : t / 60 + ' min');
const ready = (q) => q.correct !== null && q.options.every((o) => o.trim()) && !!(q.text.trim() || q.image);
const missing = (q) => [!(q.text.trim() || q.image) && 'question', !q.options.every((o) => o.trim()) && 'options', q.correct === null && 'correct answer'].filter(Boolean).join(', ');

addEventListener('hashchange', () => { if (saveT) saveDraft(); openQ = null; imp = null; rep = null; drep = null; dform = null; post = null; studs = null; stud = null; onlyBad = false; bulk = {}; pdf = null; newbie = null; tform = null; pform = null; sform = null; aform = null; accE = ''; accF = ''; findA = ''; ytp = null; bopen = null; bform = ''; if (route()[0] !== 'bank') { btarget = ''; bsel.clear(); bres = null; } confirmKey = null; scrollTo(0, 0); render(); });

function render() {
  if (authed === null) return;
  if (!authed) return draw(app, h('main', { class: 'card' }, LOGO(), h('h1', {}, STAFF ? 'Team sign in' : 'Admin sign in'), h('form', { onsubmit: login },
    STAFF && h('label', {}, 'User ID', h('input', { name: 'login', required: true, autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', autofocus: true })),
    h('label', {}, 'Password', h('input', { type: 'password', name: 'password', required: true, autocomplete: 'current-password', autofocus: !STAFF })), loginErr && h('p', { class: 'warn', role: 'alert' }, loginErr), h('button', { class: 'btn main', disabled: busy }, 'Sign in')),
    h('p', { class: 'small' }, STAFF ? 'Forgot your password? Ask the master admin for a new one.' : h('a', { href: '/teacher' }, 'I am a teacher or on the question team')), h('p', { class: 'small' }, h('a', { href: '/' }, 'I am a student'))));
  if (!bank) return draw(app, h('main', { class: 'card' }, h('p', {}, 'Loading…')));
  const [a, id] = route();
  if (a !== 'class') { watching = null; live = null; }
  if (a !== 'test') draft = null;
  const PAGES = { class: () => classPage(id), results: () => resultsPage(id), test: () => testPage(id), tests: testsPage, bank: bankPage, daily: dailyPage, series: () => (id && serOf(id) ? papersPage(serOf(id)) : seriesPage()), mock: seriesPage, access: accessPage, day: () => dayPage(id), posts: postsPage, classes: classesPage, students: studentsPage, student: () => studentPage(id), team: teamPage, settings: settingsPage };
  const MAY = { teacher: ['class', 'results'], editor: ['test', 'tests', 'bank', 'daily', 'series', 'mock', 'day'] }[bank.role];
  const page = ((!MAY || MAY.includes(a)) && PAGES[a]) || { teacher: teacherHome, editor: editorHome }[bank.role] || todayPage;
  const tab = (k, t, on) => h('a', { href: '#/' + k, class: on.includes(a) ? 'on' : '' }, t);
  const dk = a === 'day' ? (/^\d{4}-/.test(id) ? 'daily' : 'series') : '';
  const T = { series: () => tab('series', 'Test series', ['series', 'mock', dk === 'series' ? 'day' : '-']), access: () => tab('access', 'Access', ['access']), today: () => tab('', 'Today', ['']), mine: () => tab('', 'My classes', ['', 'class', 'results']), daily: () => tab('daily', 'Daily tests', ['daily', dk === 'daily' ? 'day' : '-']), live: () => tab('classes', 'Live tests', ['classes', 'class', 'results']), tests: () => tab('tests', 'Tests', ['tests', 'test']), bank: () => tab('bank', 'Question bank', ['bank']), studs: () => tab('students', 'Students', ['students', 'student']), posts: () => tab('posts', 'Posts', ['posts']), team: () => tab('team', 'Team', ['team']), set: () => tab('settings', 'Settings', ['settings']) };
  const nav = { teacher: ['mine'], editor: ['today', 'daily', 'series', 'tests', 'bank'] }[bank.role] || ['today', 'daily', 'series', 'live', 'tests', 'bank', 'studs', 'access', 'posts', 'team', 'set'];
  document.title = { teacher: 'Teacher', editor: 'Question team' }[bank.role] ? ROLE[bank.role] + ' | Prelims Arena' : 'Admin | Prelims Arena';
  draw(app, h('div', { class: 'adm' }, h('header', { class: 'side' }, brand('#/'), h('nav', { 'aria-label': ROLE[bank.role] }, nav.map((k) => T[k]())),
    h('div', { class: 'sidef' }, !net.up && h('span', { class: 'off', role: 'status' }, 'Reconnecting…'), !boss() && h('span', { class: 'whoami' }, h('b', {}, bank.me), h('span', { class: 'small' }, ROLE[bank.role])), h('button', { class: 'btn plainb', onclick: async () => { await fetch('/api/logout', { method: 'POST' }); location.reload(); } }, 'Sign out'))), page()));
}
async function login(e) {
  e.preventDefault(); busy = true; render();
  try {
    const r = await fetch('/api/login', { method: 'POST', body: JSON.stringify({ login: new FormData(e.target).get('login') || '', password: new FormData(e.target).get('password') }) }), b = await r.json();
    if (r.ok) { authed = true; start(); } else loginErr = b.error;
  } catch { loginErr = 'Could not reach the portal. Check your connection.'; }
  busy = false; render();
}

/* ---------- classes ---------- */
function videoFields(v) {
  return [h('label', {}, 'Class video link', h('input', { name: 'url', value: v.url, placeholder: 'https://youtube.com/live/…', onchange: () => {}, oninput: (e) => { if (/youtu\.?be/i.test(e.target.value)) e.target.form.elements.embed.checked = true; }, inputmode: 'url', autocomplete: 'off' })),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'embed', checked: v.embed }), h('span', {}, 'Show the video inside the page', h('span', { class: 'small' }, ' Works with YouTube Live and Jitsi. If students see “Video unavailable”, untick this and the video opens in its own window beside the test. Google Meet and Zoom always do.')))];
}
const teacherName = (id) => ((bank.staff || []).find((x) => x.id === id) || {}).name || '';
const teacherField = (v) => h('label', {}, 'Teacher ', h('span', { class: 'small' }, '(only this teacher sees the class)'), h('select', { name: 'teacher', value: v || '' }, h('option', { value: '' }, 'I will take it myself'), bank.staff.filter((x) => x.role === 'teacher' && (!x.off || x.id === v)).map((x) => h('option', { value: x.id }, x.name))));
const freeField = (v, on, what) => h('fieldset', { class: 'freef' }, h('legend', {}, 'Who can open it?'), [[true, 'Free', 'Every student can open it.'], [false, 'Paid', 'Only the email addresses on the Access page.']].map(([k, t, d]) => h('label', { class: 'pickc' + (v === k ? ' on' : '') }, h('input', { type: 'radio', name: 'free', value: String(k), required: true, checked: v === k, onchange: () => on && on(k) }), h('span', {}, h('b', {}, t), h('span', { class: 'small' }, d)))), what);
let clsFree = null;
const localIn = (t) => (t ? new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const startField = (v) => h('label', {}, 'Starts at ', h('span', { class: 'small' }, '(optional, students see it on their home page)'), h('input', { type: 'datetime-local', name: 'startsAt', value: localIn(v) }));
const stamp = (v) => (v ? new Date(v).getTime() : null);
function setup() {
  const steps = [[!!(bank.conf.clientId || bank.conf.envClientId), 'Turn on Google sign-in', 'Until then students get in with any name and email.', '#/settings'], [bank.sets.some((x) => !/^Sample test/.test(x.title) && x.count), 'Upload your first test', 'Drop in a PDF and the questions are read for you.', '#/tests'], [bank.daily.length > 0, 'Schedule your first daily test', 'Pick a test and a date. It opens for students by itself.', '#/daily'], [bank.sessions.length > 0, 'Create your first live class', 'It shows at the top of every student’s page.', '#/classes']];
  if (steps.every((x) => x[0])) return null;
  return h('section', { class: 'steps', key: 'steps' }, h('h2', {}, 'Finish setting up'), h('ol', {}, steps.map(([ok, t, d, href], i) => h('li', { class: ok ? 'ok' : '' }, h('span', { class: 'bub' + (ok ? ' fill ok' : '') }, ok ? '✓' : i + 1), h('div', { class: 'grow' }, h('b', {}, t), h('span', { class: 'small' }, d)), !ok && href && h('a', { class: 'btn', href }, 'Do this')))));
}
function classesPage() {
  const go = async (e) => {
    e.preventDefault(); const f = new FormData(e.target); newErr = '';
    try { const r = await net.call('createSession', { title: f.get('title'), setId: f.get('setId'), teacher: f.get('teacher'), free: f.get('free') === 'true', url: f.get('url'), embed: !!f.get('embed'), startsAt: stamp(f.get('startsAt')) }); clsFree = null; location.hash = '#/class/' + r.id; } catch (x) { newErr = x.message; render(); }
  };
  const open = bank.sessions.filter((s) => !s.ended), past = bank.sessions.filter((s) => s.ended);
  const info = (s) => [s.free ? 'Free' : 'Paid', teacherName(s.teacher), s.startsAt && !s.ended ? 'Starts ' + when(s.startsAt) : when(s.createdAt), s.students + (s.students === 1 ? ' student' : ' students'), s.asked + (s.asked === 1 ? ' question asked' : ' questions asked')].filter(Boolean).join(', ');
  return h('main', { class: 'page two', key: 'classes' },
    h('div', { class: 'stack' }, h('h1', {}, 'Live tests'),
      h('section', {}, h('h2', {}, 'Open'), !open.length && h('p', { class: 'empty' }, 'No open classes. Create one and it appears on every student’s home page.'),
        open.map((s) => h('div', { class: 'opencard', key: s.id }, h('div', { class: 'grow' }, h('h2', {}, s.title), h('p', { class: 'small' }, info(s))), h('button', { class: 'btn', onclick: () => copy(link(s.code), 'Student link copied') }, 'Copy link'), h('a', { class: 'btn main', href: '#/class/' + s.id }, 'Open control room')))),
      past.length > 0 && h('section', {}, h('h2', {}, 'Past classes'), h('ul', { class: 'list' }, past.map((s) => h('li', { key: s.id }, h('div', { class: 'grow' }, h('a', { class: 'ttl', href: '#/results/' + s.id }, s.title), h('span', { class: 'small' }, info(s))), h('a', { class: 'btn' + (s.rec ? '' : ' main'), href: '#/class/' + s.id }, s.rec ? 'Recording added' : 'Add recording'), h('a', { class: 'btn', href: '#/results/' + s.id }, 'Results'), sure('ds' + s.id, 'Delete', 'Delete with all results?', () => act('deleteSession', { id: s.id }), 'plainb')))))),
    h('section', { class: 'panel' }, h('h2', {}, 'New class'), h('form', { onsubmit: go },
      h('label', {}, 'Class name', h('input', { name: 'title', required: true, maxlength: 200, placeholder: 'Polity: Fundamental Rights' })),
      h('label', {}, 'Test to use', h('select', { name: 'setId' }, bank.sets.map((s) => h('option', { value: s.id }, s.title + ' (' + s.count + ')')), h('option', { value: '' }, 'None, I will send quick questions'))), teacherField(''), freeField(clsFree, (k) => { clsFree = k; render(); }),
      startField(null), videoFields({ url: '', embed: false }), newErr && h('p', { class: 'warn', role: 'alert' }, newErr), h('button', { class: 'btn main' }, 'Create class'))));
}

/* ---------- today, daily tests, posts ---------- */
const nice = (d) => new Date(d + 'T00:00:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const waText = (d) => 'Today’s Prelims Arena test is ready: ' + d.title + '\n' + d.n + ' questions, UPSC marking.\nTake it here: ' + location.origin + '/test/' + d.date;
const wa = (d) => h('a', { class: 'btn', href: 'https://wa.me/?text=' + encodeURIComponent(waText(d)), target: '_blank', rel: 'noopener' }, 'Share on WhatsApp');
const freeDay = () => { let d = bank.today; while (bank.daily.some((x) => x.date === d)) d = plus(d, 1); return d; };
const schedule = (setId) => { dform = { date: freeDay(), setId: setId || (bank.sets[0] || {}).id || '', title: '', mins: '' }; if (route()[0] !== 'daily') { const f = dform; location.hash = '#/daily'; setTimeout(() => { dform = f; render(); }, 30); } render(); };
function todayPage() {
  const d = bank.daily.find((x) => x.date === bank.today), nextD = [...bank.daily].reverse().find((x) => x.date > bank.today), open = bank.sessions.filter((s) => !s.ended).sort((a, b) => (a.startsAt || 0) - (b.startsAt || 0));
  return h('main', { class: 'page', key: 'today' }, h('h1', {}, 'Today'), setup(),
    h('section', { class: 'hero' }, h('div', { class: 'grow' }, h('span', { class: 'pill' + (d ? ' ok' : ' amb') }, d ? 'Daily test is live' : 'No daily test today'), h('h2', {}, d ? d.title : 'Today’s test is not up yet'), h('p', {}, d ? d.n + ' questions. ' + d.played + (d.played === 1 ? ' student has' : ' students have') + ' finished' + (d.avg != null ? ', average ' + d.avg + ' marks.' : '.') : nextD ? 'The next one is on ' + nice(nextD.date) + '.' : 'Pick one of your tests, or upload a PDF first.')), h('div', { class: 'rowb' }, d ? [h('a', { class: 'btn main', href: '#/day/' + d.date }, 'See results'), wa(d)] : h('button', { class: 'btn main', onclick: () => schedule() }, 'Add today’s test'))),
    h('section', { class: 'panel' }, h('div', { class: 'chead' }, h('h2', {}, 'Live tests'), h('a', { class: 'btn', href: '#/classes' }, 'New class')), !open.length ? h('p', { class: 'small' }, 'No class is open or planned. When you create one, students see it at the top of every page.') : h('ul', { class: 'list' }, open.map((s) => h('li', { key: s.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, s.title), h('span', { class: 'small' }, [teacherName(s.teacher), s.startsAt ? when(s.startsAt) : 'No start time set'].filter(Boolean).join(', '))), h('a', { class: 'btn main', href: '#/class/' + s.id }, 'Open control room'))))),
    h('div', { class: 'figs' }, [[bank.userCount, 'Students'], [bank.daily.filter((x) => x.date <= bank.today).length, 'Daily tests given'], [bank.sessions.filter((x) => x.ended).length, 'Live classes held']].map(([v, l]) => h('div', { class: 'fig' }, h('b', {}, v), h('span', {}, l)))));
}
function dailyPage() {
  const f = dform, save = async (e) => { e.preventDefault(); const r = await act('dailySave', dform); if (r) { toast(r.date <= bank.today ? 'The test is live' : 'Scheduled for ' + nice(r.date)); dform = null; render(); } };
  const up = bank.daily.filter((x) => x.date > bank.today).reverse(), past = bank.daily.filter((x) => x.date <= bank.today);
  const row = (d) => h('li', { key: d.date }, h('div', { class: 'grow' }, h('a', { class: 'ttl', href: '#/day/' + d.date }, d.title), h('span', { class: 'small' }, nice(d.date) + ', ' + d.n + ' questions' + (d.date <= bank.today ? ', ' + d.played + ' finished' + (d.avg != null ? ', average ' + d.avg : '') : ''))), h('span', { class: 'tag ' + (d.date === bank.today ? 'good' : '') }, d.date === bank.today ? 'Live today' : d.date > bank.today ? 'Scheduled' : 'Past'), d.date <= bank.today && wa(d), h('button', { class: 'btn', onclick: () => { dform = { date: d.date, from: d.date, setId: d.setId || '', title: d.title, mins: d.mins || '' }; scrollTo(0, 0); render(); } }, 'Change'), sure('dd' + d.date, 'Remove', d.tries ? 'Remove with ' + d.tries + ' results?' : 'Remove it?', () => act('dailyDelete', { date: d.date }), 'plainb'));
  return h('main', { class: 'page', key: 'daily' }, h('div', { class: 'chead' }, h('h1', {}, 'Daily tests'), !f && h('button', { class: 'btn main', onclick: () => schedule() }, 'Schedule a test')),
    f && h('section', { class: 'panel', key: 'df' }, h('h2', {}, f.from ? 'Change this daily test' : 'Schedule a daily test'), !bank.sets.length ? h('p', {}, 'You have no tests yet. ', h('a', { href: '#/tests' }, 'Upload a PDF first')) : h('form', { onsubmit: save },
      h('label', {}, 'Test', h('select', { value: f.setId, onchange: (e) => { f.setId = e.target.value; render(); } }, !bank.sets.some((x) => x.id === f.setId) && h('option', { value: f.setId }, 'The original was deleted'), bank.sets.map((x) => h('option', { value: x.id }, x.title + ' (' + x.count + (x.bad ? ', ' + x.bad + ' to check' : '') + ')')))),
      h('div', { class: 'nums' }, h('label', {}, 'Date', h('input', { type: 'date', required: true, value: f.date, oninput: (e) => { f.date = e.target.value; } })), h('label', { style: 'grid-column:span 2' }, 'Name students see ', h('span', { class: 'small' }, '(optional)'), h('input', { maxlength: 150, value: f.title, placeholder: (bank.sets.find((x) => x.id === f.setId) || {}).title || '', oninput: (e) => { f.title = e.target.value; } })), h('label', {}, 'Minutes in test mode ', h('span', { class: 'small' }, '(optional)'), h('input', { type: 'number', min: 0, max: 600, value: f.mins, placeholder: 'No limit', oninput: (e) => { f.mins = e.target.value; } }))),
      h('p', { class: 'small' }, 'Daily tests are free for every student, who choose practice mode or test mode when they start. It opens at midnight, Indian time, on that date. Corrections you make under Tests reach this test too, and scores update by themselves.'),
      h('div', { class: 'rowb' }, h('button', { class: 'btn main' }, f.date > bank.today ? 'Schedule' : 'Publish now'), h('button', { class: 'btn', type: 'button', onclick: () => { dform = null; render(); } }, 'Cancel')))),
    !bank.daily.length && !f && h('p', { class: 'empty' }, 'No daily tests yet. Schedule one, or a whole week in advance.'),
    up.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Coming up'), h('ul', { class: 'list' }, up.map(row))), past.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Live and past'), h('ul', { class: 'list' }, past.map(row))));
}
const PAPERN = { gs: 'GS Paper I', csat: 'CSAT Paper II' }, LENN = { short: 'Short', half: 'Half-length', full: 'Full-length' };
const serOf = (id) => bank.series.find((x) => x.id === id), SPAPER = { gs: 'GS', csat: 'CSAT', both: 'GS and CSAT' };
function coverFields(f) { // how students find this test. Left on Automatic, each one is read from the questions
  const S = serOf(f.series) || { paper: 'both' }, csat = (S.paper === 'both' ? f.paper || (f.is && f.is.paper) : S.paper) === 'csat', subs = csat ? ['Comprehension', 'Reasoning', 'Numeracy'] : bank.conf.subjects.filter((x) => !/csat/i.test(x)), is = f.is, sel = (k, label, opts, auto) => h('label', {}, label, h('select', { value: f[k] || '', onchange: (e) => { f[k] = e.target.value; if (k === 'paper') f.cov = ''; render(); } }, h('option', { value: '' }, 'Automatic' + (auto ? ' (' + auto + ')' : '')), f[k] && !opts.some(([v]) => v === f[k]) && h('option', { value: f[k] }, f[k]), opts.map(([v, t]) => h('option', { value: v }, t))));
  return h('fieldset', { class: 'coverf' }, h('legend', {}, 'How students find this test'), h('div', { class: 'nums' }, S.paper === 'both' && sel('paper', 'Paper', Object.entries(PAPERN), is && PAPERN[is.paper]), sel('cov', 'Subject or mixed', [...subs.map((x) => [x, x]), ['mixed', 'Mixed mock']], is && (is.cov === 'mixed' ? 'Mixed mock' : is.cov)), sel('len', 'Length', Object.entries(LENN), is && LENN[is.len])),
    h('label', {}, 'Topic ', h('span', { class: 'small' }, '(optional, shown under the name)'), h('input', { maxlength: 120, value: f.topic || '', placeholder: (is && is.topic) || 'For example, Fiscal policy and budgeting', oninput: (e) => { f.topic = e.target.value; } })), h('p', { class: 'small' }, 'Automatic works these out from the questions: one subject if most questions are on it, and the length from the number of questions.'));
}
function seriesPage() { // every test series, in the order students see them
  const f = sform, L2 = bank.series, all = bank.access || [], has = (id) => all.filter((x) => !x.over && (x.all || (x.ser || []).includes(id))).length, n = (id) => bank.papers.filter((x) => x.series === id).length;
  const save = async (e) => { e.preventDefault(); if (!f.paper) return toast('Choose GS, CSAT or both.', true); const r = await act('seriesSave', f); if (r) { toast(f.id ? 'Saved' : 'Test series created. Now add tests to it.'); sform = null; if (!f.id) location.hash = '#/series/' + r.id; else render(); } };
  const move = (x, to) => act('seriesMove', { id: x.id, to }), up = (k) => (e) => { f[k] = e.target.value; };
  return h('main', { class: 'page', key: 'series' }, h('div', { class: 'chead' }, h('h1', {}, 'Test series'), boss() && !f && h('button', { class: 'btn main', onclick: () => { sform = { name: '', about: '', paper: '', link: '', on: true }; render(); } }, 'Create a test series')),
    h('p', {}, boss() ? 'Students see their own series first, then the others. Both follow the order you set here: number 1 is shown at the top.' : 'Open a series to add tests to it.'),
    f && h('section', { class: 'panel', key: 'sf' }, h('h2', {}, f.id ? 'Change this series' : 'Create a test series'), h('form', { onsubmit: save }, h('label', {}, 'Name', h('input', { required: true, maxlength: 80, value: f.name, placeholder: 'For example, Prelims 2027 Sectional Series', oninput: up('name') })), h('label', {}, 'Short description ', h('span', { class: 'small' }, '(optional, students see it)'), h('input', { maxlength: 300, value: f.about, placeholder: 'For example, 20 subject tests and 10 full mocks', oninput: up('about') })),
      h('fieldset', { class: 'freef' }, h('legend', {}, 'Which paper is it for?'), [['gs', 'GS', 'Shown under GS Paper I.'], ['csat', 'CSAT', 'Shown under CSAT Paper II.'], ['both', 'Both', 'Shown under GS and CSAT.']].map(([k, t, d]) => h('label', { class: 'pickc' + (f.paper === k ? ' on' : '') }, h('input', { type: 'radio', name: 'sp', required: true, checked: f.paper === k, onchange: () => { f.paper = k; render(); } }), h('span', {}, h('b', {}, t), h('span', { class: 'small' }, d))))),
      h('label', {}, 'Link to subscribe ', h('span', { class: 'small' }, '(optional, for the Subscribe button. If empty, the link in Settings is used)'), h('input', { value: f.link, placeholder: 'https://', inputmode: 'url', oninput: up('link') })), h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: f.on, onchange: (e) => { f.on = e.target.checked; } }), h('span', {}, 'Show to students', h('span', { class: 'small' }, ' Turn off while you prepare it. Hidden series are not shown to anyone.'))),
      h('div', { class: 'rowb' }, h('button', { class: 'btn main' }, f.id ? 'Save changes' : 'Create series'), h('button', { class: 'btn', type: 'button', onclick: () => { sform = null; render(); } }, 'Cancel')))),
    !L2.length ? !f && h('p', { class: 'empty' }, 'No test series yet.' + (boss() ? ' Create the first one.' : ' Ask the master admin to create one.')) : h('section', { class: 'panel' }, h('ul', { class: 'list serl' }, L2.map((x, i) => h('li', { key: x.id, class: x.on === false ? 'off3' : '' }, boss() ? h('div', { class: 'ordr' }, h('select', { 'aria-label': 'Position of ' + x.name, value: String(i), onchange: (e) => move(x, Number(e.target.value)) }, L2.map((_, k) => h('option', { value: String(k) }, k + 1))), h('button', { class: 'btn', disabled: i === 0, 'aria-label': 'Move ' + x.name + ' up', onclick: () => move(x, i - 1) }, '↑'), h('button', { class: 'btn', disabled: i === L2.length - 1, 'aria-label': 'Move ' + x.name + ' down', onclick: () => move(x, i + 1) }, '↓')) : h('span', { class: 'bub' }, i + 1),
      h('div', { class: 'grow' }, h('a', { class: 'ttl', href: '#/series/' + x.id }, x.name), h('span', { class: 'small' }, [n(x.id) + (n(x.id) === 1 ? ' test' : ' tests'), boss() && has(x.id) + (has(x.id) === 1 ? ' student has access' : ' students have access'), x.about].filter(Boolean).join(', '))), h('span', { class: 'tag pen' }, SPAPER[x.paper]), x.on === false && h('span', { class: 'tag amb' }, 'Hidden'), h('a', { class: 'btn main', href: '#/series/' + x.id }, 'Open'),
      boss() && h('button', { class: 'btn', onclick: () => { sform = { ...x, on: x.on !== false }; scrollTo(0, 0); render(); } }, 'Change'), boss() && !n(x.id) && sure('sx' + x.id, 'Delete', 'Delete it?', () => act('seriesDelete', { id: x.id }), 'plainb'))))));
}
function papersPage(S) { // one series: its tests, when each opens, and whether it is free
  const f = pform, L2 = bank.papers.filter((x) => x.series === S.id), now = Date.now(), up = L2.filter((x) => x.opens > now).reverse(), out = L2.filter((x) => x.opens <= now);
  const open = (o) => { pform = { kind: 'series', series: S.id, setId: (bank.sets[0] || {}).id || '', title: '', opens: Date.now(), mins: '', free: null, paper: '', cov: '', len: '', topic: '', ...o }; scrollTo(0, 0); render(); };
  const save = async (e) => { e.preventDefault(); if (f.free === null) return toast('Choose free or paid.', true); const r = await act('paperSave', f); if (r) { toast((f.opens > Date.now() ? 'Scheduled for ' + when(f.opens) : 'The test is open') + (f.series !== S.id ? ' in ' + (serOf(f.series) || {}).name : '')); pform = null; render(); } };
  const row = (d) => h('li', { key: d.id }, h('div', { class: 'grow' }, h('a', { class: 'ttl', href: '#/day/' + d.id }, d.title), h('span', { class: 'small' }, [d.opens > now ? 'Opens ' + when(d.opens) : 'Open since ' + day(d.opens), S.paper === 'both' && PAPERN[d.is.paper], d.is.cov === 'mixed' ? 'Mixed' : d.is.cov, LENN[d.is.len], d.n + ' questions', d.mins && d.mins + ' minutes', d.kind === 'mock' && 'test mode only', d.opens <= now && d.played + ' finished' + (d.avg != null ? ', average ' + d.avg : '')].filter(Boolean).join(', '))),
    h('span', { class: 'tag ' + (d.free ? 'good' : 'pen') }, d.free ? 'Free' : 'Paid'), h('button', { class: 'btn', onclick: () => act('paperSave', { ...d, free: !d.free }).then((r) => r && toast(d.free ? 'Now only students with access can open it' : 'Now open to every student')) }, d.free ? 'Make it paid' : 'Make it free'), h('button', { class: 'btn', onclick: () => open({ id: d.id, kind: d.kind, series: d.series, setId: d.setId, title: d.title, opens: d.opens, mins: d.mins || '', free: d.free, paper: d.paper, cov: d.cov, len: d.len, topic: d.topic, is: d.is, tries: d.tries }) }, 'Change'), sure('dp' + d.id, 'Remove', d.tries ? 'Remove with ' + d.tries + ' results?' : 'Remove it?', () => act('dailyDelete', { date: d.id }), 'plainb'));
  return h('main', { class: 'page', key: 'ser' + S.id }, h('p', { class: 'small' }, h('a', { href: '#/series' }, 'All test series')), h('div', { class: 'chead' }, h('h1', {}, S.name), h('span', { class: 'tag pen' }, SPAPER[S.paper]), S.on === false && h('span', { class: 'tag amb' }, 'Hidden from students'), !f && h('button', { class: 'btn main', onclick: () => open() }, 'Add a test')), h('p', {}, 'Paid tests open only for students who have this series', boss() && [' on the ', h('a', { href: '#/access' }, 'Access page')], '. Tests marked Free open for everyone.'),
    f && h('section', { class: 'panel', key: 'pf' }, h('h2', {}, f.id ? 'Change this test' : 'Add a test'), !bank.sets.length ? h('p', {}, 'You have no tests yet. ', h('a', { href: '#/tests' }, 'Upload a PDF first')) : h('form', { onsubmit: save },
      h('label', {}, 'Test', h('select', { value: f.setId, onchange: (e) => { f.setId = e.target.value; render(); } }, !bank.sets.some((x) => x.id === f.setId) && h('option', { value: f.setId }, 'The original was deleted'), bank.sets.map((x) => h('option', { value: x.id }, x.title + ' (' + x.count + (x.bad ? ', ' + x.bad + ' to check' : '') + ')')))),
      bank.series.length > 1 && h('label', {}, 'Test series', h('select', { value: f.series, onchange: (e) => { f.series = e.target.value; render(); } }, bank.series.map((x) => h('option', { value: x.id }, x.name)))),
      freeField(f.free, (k) => { f.free = k; render(); }),
      h('fieldset', { class: 'freef' }, h('legend', {}, 'How do students take it?'), [['series', 'Practice or test mode', 'Each student chooses.'], ['mock', 'Test mode only', 'Like the real exam. Best for full mocks.']].map(([k, t, d]) => h('label', { class: 'pickc' + (f.kind === k ? ' on' : '') }, h('input', { type: 'radio', name: 'how', checked: f.kind === k, disabled: !!f.tries, onchange: () => { f.kind = k; if (k === 'mock' && !f.mins) f.mins = 120; render(); } }), h('span', {}, h('b', {}, t), h('span', { class: 'small' }, d))))),
      h('div', { class: 'nums' }, h('label', {}, 'Opens at', h('input', { type: 'datetime-local', required: true, value: localIn(f.opens), oninput: (e) => { f.opens = stamp(e.target.value); } })), h('label', {}, 'Name students see ', h('span', { class: 'small' }, '(optional)'), h('input', { maxlength: 150, value: f.title, placeholder: (bank.sets.find((x) => x.id === f.setId) || {}).title || '', oninput: (e) => { f.title = e.target.value; } })), h('label', {}, 'Minutes allowed ', h('span', { class: 'small' }, '(test mode)'), h('input', { type: 'number', min: 0, max: 600, value: f.mins, placeholder: 'No limit', oninput: (e) => { f.mins = e.target.value; } }))),
      coverFields(f), h('div', { class: 'rowb' }, h('button', { class: 'btn main' }, f.id ? 'Save changes' : f.opens > now + 6e4 ? 'Schedule' : 'Publish'), h('button', { class: 'btn', type: 'button', onclick: () => { pform = null; render(); } }, 'Cancel')))),
    !L2.length && !f && h('p', { class: 'empty' }, 'No tests in this series yet.'), up.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Coming up'), h('ul', { class: 'list' }, up.map(row))), out.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Open'), h('ul', { class: 'list' }, out.map(row))));
}

/* ---------- access to paid sections ---------- */
function serPick(v, on) { // tick all series at once, or choose them one by one. v = { all, ser, live }
  const box = (k, t, d, checked, set, off) => h('label', { class: 'pickc' + (checked ? ' on' : '') + (off ? ' off2' : ''), key: k }, h('input', { type: 'checkbox', checked, disabled: !!off, onchange: (e) => set(e.target.checked) }), h('span', {}, h('b', {}, t), d && h('span', { class: 'small' }, d)));
  return [h('fieldset', { class: 'freef serp' }, h('legend', {}, 'Test series'), box('all', 'All test series', 'Also every new series you launch later.', v.all, (c) => on({ all: c })), bank.series.map((x) => box(x.id, x.name, SPAPER[x.paper] + (x.on === false ? ', hidden' : ''), v.all || v.ser.includes(x.id), (c) => on({ ser: c ? [...v.ser, x.id] : v.ser.filter((y) => y !== x.id) }), v.all))),
    h('fieldset', { class: 'freef serp' }, h('legend', {}, 'Live sessions'), box('live', 'Paid live sessions', 'Joining, and the recordings.', v.live, (c) => on({ live: c })))];
}
function accessPage() {
  const f = aform || (aform = { emails: '', all: false, ser: [], live: false, until: '' }), q = findA.toLowerCase(), names = (x) => (x.all ? ['All test series'] : (x.ser || []).map((id) => (serOf(id) || {}).name).filter(Boolean));
  const L2 = bank.access.filter((x) => (!q || (x.email + ' ' + x.name).toLowerCase().includes(q)) && (!accF || (accF === 'all' ? x.all : accF === 'live' ? x.live : x.all || (x.ser || []).includes(accF)))), n = (f.emails.match(/[^\s,;<>()"']+@[^\s,;<>()"']+\.[^\s,;<>()"']+/g) || []).length, some = f.all || f.live || f.ser.length;
  const add = async (e) => { e.preventDefault(); const r = await act('accessAdd', f); if (r) { toast(r.n + (r.n === 1 ? ' address has' : ' addresses have') + ' access' + (r.n > r.fresh ? ', ' + (r.n - r.fresh) + ' already on the list were updated' : '')); aform = null; render(); } };
  return h('main', { class: 'page', key: 'access' }, h('h1', {}, 'Access'), h('p', {}, 'Add the email addresses of students who have paid, and choose what each one can open. It opens when they sign in with that Google account. Tests and sessions marked Free are open to everyone.'),
    !(bank.conf.clientId || bank.conf.envClientId) && h('p', { class: 'note' }, 'Google sign-in is off, so anyone could type a paid student’s email address. Turn it on in Settings before you sell access.'),
    h('section', { class: 'panel' }, h('h2', {}, 'Give access'), h('form', { onsubmit: add }, h('label', {}, 'Email addresses ', h('span', { class: 'small' }, '(paste as many as you like, from Excel or WhatsApp)'), h('textarea', { rows: 4, value: f.emails, placeholder: 'asha@gmail.com\nravi@gmail.com', oninput: (e) => { f.emails = e.target.value; render(); } })),
      !bank.series.length && h('p', { class: 'note' }, 'You have no test series yet. ', h('a', { href: '#/series' }, 'Create one first')), serPick(f, (o) => { Object.assign(f, o); render(); }),
      h('label', { class: 'short' }, 'Last date ', h('span', { class: 'small' }, '(optional)'), h('input', { type: 'date', value: f.until, oninput: (e) => { f.until = e.target.value; } })), h('p', { class: 'small' }, 'If an address is already on the list, this is added to what it has.'), h('div', {}, h('button', { class: 'btn main', disabled: !n || !some }, n > 1 ? 'Give access to ' + n + ' addresses' : 'Give access')))),
    h('section', { class: 'panel' }, h('div', { class: 'chead' }, h('h2', {}, bank.access.length + (bank.access.length === 1 ? ' student has access' : ' students have access'))), bank.access.length > 0 && h('div', { class: 'rowb accf' }, h('input', { type: 'search', class: 'grow', placeholder: 'Find an email or name', 'aria-label': 'Find an email or name', value: findA, oninput: (e) => { findA = e.target.value; render(); } }), h('select', { 'aria-label': 'Show students with', value: accF, onchange: (e) => { accF = e.target.value; render(); } }, h('option', { value: '' }, 'Everyone'), h('option', { value: 'all' }, 'Has all test series'), bank.series.map((x) => h('option', { value: x.id }, 'Has ' + x.name)), h('option', { value: 'live' }, 'Has live sessions'))),
      !bank.access.length ? h('p', { class: 'empty' }, 'Nobody yet. Add addresses above.') : !L2.length ? h('p', { class: 'empty' }, 'No student matches.') : h('ul', { class: 'list accl' }, L2.slice(0, 300).map((x) => h('li', { key: x.key, class: x.over ? 'off3' : '' }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.email), h('span', { class: 'small' }, x.over ? 'Access has ended' : x.name ? 'Signed in as ' + x.name : 'Has not signed in yet'), h('span', { class: 'rowb tagsr' }, names(x).map((t) => h('span', { class: 'tag pen' }, t)), x.live && h('span', { class: 'tag good' }, 'Live sessions'), !names(x).length && !x.live && h('span', { class: 'tag amb' }, 'Nothing open'))),
        h('label', { class: 'dlab' }, h('span', { class: 'small' }, 'Last date'), h('input', { type: 'date', class: 'dateb', 'aria-label': 'Last date for ' + x.email, value: x.until || '', onchange: (e) => act('accessSet', { key: x.key, until: e.target.value }) })), h('button', { class: 'btn', 'aria-expanded': String(accE === x.key), onclick: () => { accE = accE === x.key ? '' : x.key; render(); } }, accE === x.key ? 'Done' : 'Change'), sure('ax' + x.key, 'Remove', 'Remove?', () => act('accessDrop', { keys: [x.key] }), 'plainb'),
        accE === x.key && h('div', { class: 'accx' }, serPick({ all: !!x.all, ser: x.ser || [], live: !!x.live }, (o) => act('accessSet', { key: x.key, ...o })))))), L2.length > 300 && h('p', { class: 'small' }, 'Showing the first 300. Search to find others.')));
}
function dayPage(date) {
  if (!drep || drep.want !== date) { drep = { want: date }; load('/api/daily/' + date, (b) => { drep = { want: date, ...b }; }); }
  const x = drep;
  if (x.error) return h('main', { class: 'page' }, h('p', { class: 'warn' }, x.error));
  if (!x.board) return h('main', { class: 'page' }, h('p', { class: 'small' }, 'Loading…'));
  return h('main', { class: 'page', key: 'day' + date }, h('p', { class: 'small' }, h('a', { href: x.series ? '#/series/' + x.series : '#/daily' }, x.series ? (serOf(x.series) || {}).name : 'Daily tests')), h('div', { class: 'chead' }, h('div', {}, h('h1', {}, x.title), h('p', { class: 'small' }, (x.opens ? 'Opened ' + when(x.opens) : nice(date)) + ', out of ' + x.max + ' marks')), boss() && h('a', { class: 'btn main', href: '/api/daily/' + date + '.csv', download: true }, 'Download for Excel')),
    !x.board.length ? h('p', { class: 'empty' }, x.opens ? 'No student has finished this test yet.' : 'No student has finished this test on its day yet.') : !boss() ? h('p', {}, x.board.length + (x.board.length === 1 ? ' student has' : ' students have') + ' finished. The average is ' + Math.round((x.board.reduce((n, y) => n + y.score, 0) / x.board.length) * 100) / 100 + ' marks.') : h('section', { class: 'panel' }, h('h2', {}, x.board.length + (x.board.length === 1 ? ' student' : ' students')), h('div', { class: 'scroll' }, h('table', { class: 'board' }, h('thead', {}, h('tr', {}, ['Rank', 'Name', 'Email', 'Score', 'Right', 'Wrong', 'Time'].map((t, i) => h('th', { class: i > 2 ? 'n' : '' }, t)))), h('tbody', {}, x.board.slice(0, 500).map((r) => h('tr', { key: r.id }, h('td', {}, r.rank), h('td', {}, h('a', { href: '#/student/' + r.id }, r.name)), h('td', {}, r.email), [r.score, r.right, r.wrong, Math.floor(r.ms / 60000) + ':' + String(Math.round(r.ms / 1000) % 60).padStart(2, '0')].map((v) => h('td', { class: 'n' }, v)))))))),
    x.late.length > 0 && h('p', { class: 'small' }, x.late.length + ' more took it after its day: ' + x.late.map((r) => r.name + ' (' + r.score + ')').join(', ') + '.'),
    questionStats(x.questions.map((r) => ({ ...r, avg: null }))));
}
const questionStats = (qs) => { const rows = subjectSummary(qs.filter((r) => r.counts.some(Boolean))); return [rows.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'How students did in each subject'), h('div', { class: 'subs' }, rows.map((s) => h('div', { class: 'sub', key: s.name }, h('b', {}, s.name), h('div', { class: 'meter' }, h('i', { style: 'width:' + s.acc + '%' })), h('span', { class: 'pc' }, s.acc + '%'), h('span', { class: 'small det' }, s.n + (s.n === 1 ? ' question' : ' questions')))))),
  h('section', { class: 'panel' }, h('h2', {}, 'Question by question'), qs.map((r, i) => { const t = r.counts.reduce((a, b) => a + b, 0); return h('div', { class: 'rq' }, h('p', { class: 'small' }, 'Question ' + (i + 1) + ', ' + t + ' answered' + (r.avg != null ? ', ' + (r.avg / 1000).toFixed(1) + ' s on average' : '')), qbody(r.q.text), pic(r.q.image), h('div', { class: 'opts bars' }, r.q.options.map((o, k) => { const p = t ? Math.round((r.counts[k] / t) * 100) : 0; return h('div', { class: 'opt' + (k === r.q.correct ? ' right' : ''), style: '--p:' + p + '%' }, h('span', { class: 'bub' }, LET[k]), rich(o, 'otext'), h('span', { class: 'share' }, r.counts[k] + ' (' + p + '%)')); }))); }))]; };
function postsPage() {
  const p = post, up = (k) => (e) => { p[k] = e.target.value; render(); }, live = (x) => x.on && (!x.until || x.until >= bank.today);
  const card = (x) => h('section', { class: 'qc post' }, x.image && pic(x.image, x.title), x.title && h('h2', {}, x.title), x.text && h('p', { class: 'pre' }, x.text), x.link && h('div', {}, h('span', { class: 'btn main' }, x.button || 'Know more')));
  const save = (on) => async () => { if ((await act('postSave', { post: { ...p, on } })) !== undefined) { toast(on ? 'Saved. Students see it after their daily test.' : 'Saved, hidden from students'); post = null; render(); } };
  return h('main', { class: 'page', key: 'posts' }, h('div', { class: 'chead' }, h('h1', {}, 'Posts'), !p && h('button', { class: 'btn main', onclick: () => { post = { title: '', text: '', image: '', link: '', button: 'Know more', until: '' }; render(); } }, 'New post')), h('p', {}, 'Students see the newest three on the screen after a daily test. Use them for your courses and announcements.'),
    p && h('section', { class: 'panel ebody', key: 'pf' }, h('div', { class: 'eform' }, h('label', {}, 'Heading', h('input', { value: p.title, maxlength: 120, oninput: up('title') })), h('label', {}, 'Text', h('textarea', { rows: 4, maxlength: 1200, value: p.text, oninput: up('text') })), picField(p, 'image', 'Add a picture'), h('label', {}, 'Link', h('input', { value: p.link, placeholder: 'https://', oninput: up('link') })), h('label', {}, 'Button text', h('input', { value: p.button, maxlength: 40, oninput: up('button') })), h('label', {}, 'Show until ', h('span', { class: 'small' }, '(optional)'), h('input', { type: 'date', value: p.until, oninput: up('until') })),
      h('div', { class: 'rowb' }, h('button', { class: 'btn main', onclick: save(true) }, 'Save and show'), h('button', { class: 'btn', onclick: save(false) }, 'Save hidden'), h('button', { class: 'btn plainb', onclick: () => { post = null; render(); } }, 'Cancel'))), h('div', {}, h('p', { class: 'small' }, 'What students will see'), card(p))),
    !bank.posts.length && !p && h('p', { class: 'empty' }, 'No posts yet.'),
    bank.posts.length > 0 && h('ul', { class: 'list' }, bank.posts.map((x) => h('li', { key: x.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.title || x.text.slice(0, 60) || 'Picture'), h('span', { class: 'small' }, x.until ? 'Until ' + nice(x.until) : 'No end date')), h('span', { class: 'tag ' + (live(x) ? 'good' : '') }, live(x) ? 'Showing' : x.on ? 'Ended' : 'Hidden'), h('button', { class: 'btn', onclick: () => act('postSave', { post: { ...x, on: !x.on } }) }, x.on ? 'Hide' : 'Show'), h('button', { class: 'btn', onclick: () => { post = { ...x }; scrollTo(0, 0); render(); } }, 'Edit'), sure('dp' + x.id, 'Delete', 'Delete it?', () => act('postDelete', { post: x.id }), 'plainb')))));
}

/* ---------- live control room ---------- */
const NEXT = { close: 'Stop answers now', reveal: 'Show the answer', solution: 'Show the solution', board: 'Show leaderboard', key: 'Mark the correct option above' };
function classPage(id) {
  if (watching !== id) { watching = id; live = null; act('watch', { id }).then((r) => { if (r === undefined) location.hash = '#/classes'; }); }
  if (!live) return h('main', { class: 'page' }, h('p', {}, 'Loading class…'));
  const s = live, r = s.round, on = s.students.filter((x) => x.online).length, running = r && (r.status === 'open' || r.status === 'paused');
  const n = s.next, primary = !n ? null : n.op === 'launch' ? 'Send question ' + n.n + ' (' + secs(n.time) + ')' : NEXT[n.op];
  return h('main', { class: 'live tab-' + tab, key: 'live' },
    h('div', { class: 'lhead' }, h('div', { class: 'grow' }, h('h1', {}, s.title), h('span', { class: 'small' }, 'Class code ', h('b', { class: 'code' }, s.code))),
      h('button', { class: 'btn', onclick: () => copy(link(s.code), 'Student link copied') }, 'Copy student link'),
      s.video.url && !s.ended && h('a', { class: 'btn', href: s.video.url, target: '_blank', rel: 'noopener' }, 'Open video'),
      h('a', { class: 'btn', href: '/present/' + s.id, target: 'mcq_present' }, 'Open class screen'),
      h('button', { class: 'btn', 'aria-expanded': String(showSettings), onclick: () => { showSettings = !showSettings; render(); } }, 'Settings'),
      s.ended ? h('button', { class: 'btn', onclick: () => L('reopen') }, 'Reopen class') : sure('end', 'End class', 'End for everyone?', () => L('end'))),
    showSettings && settings(s),
    s.ended && h('p', { class: 'note' }, 'This class has ended. Students can see their result and go through the questions. ', h('a', { href: '#/results/' + s.id }, 'See results')),
    boss() && s.ended && s.rec && recPanel(s),
    h('div', { class: 'tabs' }, [['q', 'Now'], ['list', 'Questions'], ['st', 'Students (' + on + ')' + (s.doubts.length ? ', ' + s.doubts.length + (s.doubts.length === 1 ? ' doubt' : ' doubts') : '')]].map(([k, t]) => h('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; render(); } }, t))),
    h('div', { class: 'cols3' },
      h('section', { class: 'colq' }, h('div', { class: 'chead' }, h('h2', {}, 'Questions'), boss() && s.setId && h('a', { href: '#/test/' + s.setId, class: 'small' }, 'Edit')),
        !s.queue.length && h('p', { class: 'empty' }, boss() ? 'No questions in this test. Add some under Tests, or send a quick question.' : 'No questions have been added yet. Ask your admin, or send a quick question.'),
        h('ol', { class: 'queue' }, s.queue.map((q, i) => h('li', { key: q.id, class: (r && r.qid === q.id ? 'cur ' : '') + (n && n.qid === q.id ? 'nxt ' : '') + (q.asked ? 'done' : '') },
          h('span', { class: 'bub' }, i + 1), h('div', { class: 'grow' }, rich(q.text || (q.image ? 'Picture question' : 'Empty question'), 'clamp'), h('span', { class: 'small' }, !q.ready ? 'Not ready yet' : q.pct != null ? q.pct + '% got it right' : q.asked ? 'Asked' : secs(q.time))),
          !s.ended && q.ready && !running && (q.asked ? sure('again' + q.id, 'Ask again', 'Replace answers?', () => L('launch', { qid: q.id })) : h('button', { class: 'btn', onclick: () => { tab = 'q'; L('launch', { qid: q.id }); } }, 'Send')))))),
      h('section', { class: 'colm' },
        !s.ended && h('div', { class: 'controls remote' },
          primary ? h('button', { class: 'btn main big', disabled: n.op === 'key', onclick: () => L('advance', { expect: n.op, qid: n.qid }) }, primary) : h('p', { class: 'small' }, s.queue.length ? 'All questions have been asked.' : 'Send a quick question to begin.'),
          running && h('div', { class: 'rowb' }, h('button', { class: 'btn', onclick: () => L(r.status === 'paused' ? 'resume' : 'pause') }, r.status === 'paused' ? 'Resume' : 'Pause'), r.remaining != null && [-10, 10, 30, 60].map((x) => h('button', { class: 'btn', onclick: () => L('addTime', { sec: x }) }, (x > 0 ? '+' : '−') + Math.abs(x) + ' s'))),
          r && r.status === 'closed' && h('div', { class: 'rowb' }, h('button', { class: 'btn', onclick: () => L('addTime', { sec: 15 }) }, 'Give 15 s more'), h('button', { class: 'btn', onclick: () => L('addTime', { sec: 30 }) }, 'Give 30 s more')),
          r && r.status === 'revealed' && h('div', { class: 'rowb' }, (r.solution || r.solutionImage) && h('button', { class: 'btn', onclick: () => L('solution', { on: !r.showSolution }) }, r.showSolution ? 'Hide solution' : 'Show solution'), h('button', { class: 'btn', onclick: () => L('board', { on: s.view !== 'board' }) }, s.view === 'board' ? 'Back to question' : 'Show leaderboard'))),
        r && s.view !== 'lobby' ? nowCard(s, r, on) : h('div', { class: 'now idle' }, h('h2', {}, on ? on + (on === 1 ? ' student is' : ' students are') + ' in the class' : 'Waiting for students'), h('p', {}, 'Send the student link to your class. Show the class screen in your video so everyone sees the question. Then send the first question.')),
        !s.ended && h('div', { class: 'controls' },
          h('div', { class: 'nexttime' }, h('span', {}, 'Time for the next question'), h('div', { class: 'rowb seg' }, [[null, 'As set'], [15], [30], [45], [60], [90], [120], [180], [0]].map(([v, t]) => h('button', { class: 'btn' + (s.nextTime === v ? ' on' : ''), 'aria-pressed': String(s.nextTime === v), onclick: () => L('nextTime', { sec: v }) }, t || secs(v))),
            h('input', { type: 'number', min: 1, max: 3600, 'aria-label': 'Custom seconds', placeholder: 'Other', onchange: (e) => { if (e.target.value) L('nextTime', { sec: Number(e.target.value) }); e.target.value = ''; } }))),
          h('button', { class: 'btn plainb', 'aria-expanded': String(showQuick), onclick: () => { showQuick = !showQuick; render(); } }, showQuick ? 'Hide quick question' : 'Send a quick question'),
          showQuick && quickForm(running))),
      h('section', { class: 'cols' }, s.doubts.length > 0 && h('div', { class: 'doubts' }, h('h2', {}, 'Doubts (' + s.doubts.length + ')'), h('ul', {}, s.doubts.map((d) => h('li', { key: d.id }, h('b', {}, d.name), rich(d.text), h('div', { class: 'rowb' }, h('button', { class: 'btn' + (s.shownDoubt === d.id ? ' on' : ''), onclick: () => L('doubtShow', { doubt: s.shownDoubt === d.id ? null : d.id }) }, s.shownDoubt === d.id ? 'Hide from class screen' : 'Show on class screen'), h('button', { class: 'btn', onclick: () => L('doubtDone', { doubt: d.id }) }, 'Done')))))), h('div', { class: 'chead' }, h('h2', {}, 'Students'), h('span', { class: 'small' }, on + ' online of ' + s.students.length)),
        s.students.length > 12 && h('input', { type: 'search', placeholder: 'Find a student', 'aria-label': 'Find a student', oninput: (e) => { findS = e.target.value.toLowerCase(); render(); } }),
        h('ul', { class: 'studs' }, s.students.filter((x) => !findS || (x.name + ' ' + x.roll).toLowerCase().includes(findS)).map((x) => {
          const a = x.answer, rev = r && r.correct != null;
          return h('li', { key: x.id, class: x.online ? '' : 'gone' }, h('span', { class: 'bub' + (a ? ' fill' + (rev ? (a.choice === r.correct ? ' ok' : ' no') : '') : '') }, a ? LET[a.choice] : ''), h('div', { class: 'grow' }, h('span', {}, x.name), h('span', { class: 'small' }, [x.roll, !x.online && 'offline', a && (a.ms / 1000).toFixed(1) + ' s'].filter(Boolean).join(', '))), h('b', { title: 'Score' }, x.score), sure('k' + x.id, 'Remove', 'Remove?', () => L('kick', { student: x.id }), 'plainb'));
        })))));
}
// The recording: paste the YouTube link, then tell the portal when question 1 appears in it. The rest follow the class's own timing.
const mmss = (t) => { t = Math.round(t); const h1 = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = String(t % 60).padStart(2, '0'); return h1 ? h1 + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
const unTime = (v) => { const p = String(v).trim().split(':').map(Number); return !p.length || p.length > 3 || p.some((x) => !Number.isFinite(x) || x < 0) || !String(v).trim() ? null : p.reduce((a, b) => a * 60 + b, 0); };
function ytAdmin(yt) {
  if (ytp && ytp.yt === yt) return; const mine = ytp = { yt, player: null, ready: false, bad: false };
  requestAnimationFrame(() => { const box = document.getElementById('ytadm'); if (!box) { ytp = null; return; }
    const go = () => { if (ytp !== mine) return; const el = document.createElement('div'); box.replaceChildren(el); mine.player = new window.YT.Player(el, { videoId: yt, width: '100%', height: '100%', playerVars: { rel: 0, playsinline: 1, origin: location.origin }, events: { onReady: () => { mine.ready = true; render(); }, onError: () => { mine.bad = true; render(); } } }); };
    if (window.YT && window.YT.Player) return go(); window.onYouTubeIframeAPIReady = go;
    if (!document.getElementById('ytapi')) { const x = document.createElement('script'); x.id = 'ytapi'; x.src = 'https://www.youtube.com/iframe_api'; x.onerror = () => { x.remove(); mine.bad = true; render(); }; document.head.append(x); } });
}
function recPanel(s) {
  const c = s.rec, guess = !c.yt && s.video.yt ? s.video.url : c.yt ? 'https://www.youtube.com/watch?v=' + c.yt : ''; if (c.yt) ytAdmin(c.yt);
  const at = (round, v) => L('setRec', { round, at: v }), first = c.rounds[0], set = (x) => c.set.includes(x.id), cue = () => { try { return ytp && ytp.ready ? ytp.player.getCurrentTime() : null; } catch { return null; } };
  return h('section', { class: 'panel recp', key: 'rec' }, h('div', { class: 'chead' }, h('h2', {}, 'Recording for students who missed it'), c.yt && h('span', { class: 'tag ' + (!c.set.length ? 'amb' : c.on ? 'good' : '') }, !c.set.length ? 'Set question 1' : c.on ? 'Students can watch it' : 'Hidden')),
    !c.rounds.length ? h('p', {}, 'No questions were asked in this class, so there is nothing to play along with.') : [
      h('form', { class: 'rowb', key: 'rf', onsubmit: async (e) => { e.preventDefault(); if ((await L('setRec', { url: new FormData(e.target).get('url') })) !== undefined) toast('Recording saved'); } }, h('input', { name: 'url', class: 'grow', required: true, value: guess, 'aria-label': 'YouTube link of the recording', placeholder: 'https://youtube.com/watch?v=…', inputmode: 'url' }), h('button', { class: 'btn main' }, c.yt ? 'Change link' : 'Add recording')),
      !c.yt && h('p', { class: 'small' }, 'If you taught on YouTube Live, the same link becomes the recording after the class.' ),
      c.yt && h('div', { class: 'recg' }, h('div', {}, h('div', { id: 'ytadm', class: 'ytbox', raw: 'ya' + c.yt }), ytp && ytp.bad && h('p', { class: 'warn' }, 'The video could not load here. Check the link, and that embedding is allowed in YouTube Studio. You can still type the times.')),
        h('div', { class: 'stack2' }, h('p', {}, h('b', {}, 'Play the video to the moment you sent question 1, then press the button.'), ' Every other question is placed from the timing of your class. If the video was edited, correct a time below and the questions after it move too.'),
          h('div', {}, h('button', { class: 'btn main', disabled: !(ytp && ytp.ready), onclick: () => { const t = cue(); if (t != null) at(first.id, t); } }, 'Question 1 is sent now')),
          h('ol', { class: 'reclist' }, c.rounds.map((x, i) => h('li', { key: x.id }, h('span', { class: 'bub' }, i + 1), h('div', { class: 'grow' }, rich(unmark(x.text) || 'Picture question', 'clamp')), h('input', { class: 'recin' + (set(x) ? ' on' : ''), 'aria-label': 'Time of question ' + (i + 1), value: mmss(x.at), onchange: (e) => { const v = unTime(e.target.value); if (v == null) { toast('Enter the time like 12:35.', true); e.target.value = mmss(x.at); } else at(x.id, v); } }), h('button', { class: 'btn plainb', disabled: !(ytp && ytp.ready), onclick: () => { try { ytp.player.seekTo(x.at, true); } catch {} } }, 'Check'), set(x) && i > 0 && h('button', { class: 'btn plainb', onclick: () => at(x.id, null) }, 'Reset')))),
          h('div', { class: 'rowb' }, h('button', { class: 'btn', onclick: () => L('setRec', { on: !c.on }) }, c.on ? 'Hide from students' : 'Show to students'), sure('recx', 'Remove recording', 'Remove it?', () => { ytp = null; L('setRec', { url: '' }); }, 'plainb'))))]);
}
function nowCard(s, r, on) {
  const tot = r.counts.reduce((a, b) => a + b, 0), pickKey = r.correct == null;
  const label = { open: 'Answering', paused: 'Paused', closed: 'Answers stopped, key hidden', revealed: 'Answer shown' }[r.status];
  return h('div', { class: 'now', key: r.id }, h('div', { class: 'qhead' }, h('span', { class: 'qn' }, 'Question ' + r.n), h('span', { class: 'state s-' + r.status }, s.view === 'board' ? 'Leaderboard on screen' : label), r.q.subject && h('span', { class: 'marks' }, r.q.subject), h('span', { class: 'ans' }, h('b', {}, tot), ' of ' + on + ' answered'), ring()),
    qbody(r.q.text), pic(r.q.image),
    pickKey && h('p', { class: 'warn' }, 'Tap the correct option so answers can be marked.'),
    h('div', { class: 'opts bars' }, r.q.options.map((o, i) => { const p = tot ? Math.round((r.counts[i] / tot) * 100) : 0; return h(pickKey ? 'button' : 'div', { class: 'opt' + (r.correct === i ? ' right' : ''), style: '--p:' + p + '%', onclick: pickKey ? () => L('key', { correct: i }) : null }, h('span', { class: 'bub' }, LET[i]), rich(o, 'otext'), h('span', { class: 'share' }, r.counts[i] + ' (' + p + '%)')); })),
    !pickKey && h('p', { class: 'small keyline' }, 'Only you can see the green mark until you show the answer. ', h('span', {}, 'Wrong key? Change it to '), r.q.options.map((_, i) => i !== r.correct && h('button', { class: 'linkb', onclick: () => L('key', { correct: i }) }, LET[i]))),
    (r.solution || r.solutionImage) && h('details', { class: 'mysol' }, h('summary', {}, r.showSolution ? 'Solution (students can see it)' : 'Solution (only you can see it)'), solve(r.solution), pic(r.solutionImage)));
}
function quickForm(running) {
  return h('div', { class: 'quick' }, h('p', { class: 'small' }, 'For a question you are showing on your slides or whiteboard. Students get only the option buttons.'),
    h('label', {}, 'Question text (optional)', h('textarea', { rows: 2, value: quick.text || '', oninput: (e) => { quick.text = e.target.value; } })),
    h('label', {}, 'Subject', h('select', { value: quick.subject || '', onchange: (e) => { quick.subject = e.target.value; } }, h('option', { value: '' }, 'Not set'), bank.conf.subjects.map((x) => h('option', { value: x }, x)))),
    h('div', { class: 'rowb' }, h('span', {}, 'Options'), [2, 3, 4, 5, 6].map((n) => h('button', { class: 'btn' + (quick.count === n ? ' on' : ''), onclick: () => { quick.count = n; if (quick.correct >= n) quick.correct = null; render(); } }, n))),
    h('div', { class: 'rowb' }, h('span', {}, 'Correct'), Array.from({ length: quick.count }, (_, i) => h('button', { class: 'bub' + (quick.correct === i ? ' fill' : ''), 'aria-pressed': String(quick.correct === i), onclick: () => { quick.correct = quick.correct === i ? null : i; render(); } }, LET[i])), h('span', { class: 'small' }, 'or mark it later')),
    h('div', { class: 'rowb' }, h('span', {}, 'Time'), [15, 30, 60, 120, 0].map((n) => h('button', { class: 'btn' + (quick.time === n ? ' on' : ''), onclick: () => { quick.time = n; render(); } }, secs(n)))),
    h('button', { class: 'btn main', disabled: running, onclick: async () => { const r = await L('launch', { quick: { ...quick, marks: bank.conf.defaults.marks, neg: bank.conf.defaults.neg } }); if (r !== undefined) { quick = { ...quick, correct: null, text: '' }; showQuick = false; render(); } } }, running ? 'Stop the current question first' : 'Send quick question'));
}
function settings(s) {
  const t = (k, label, sub) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.settings[k], onchange: (e) => L('updateSession', { settings: { [k]: e.target.checked } }) }), h('span', {}, label, h('span', { class: 'small' }, ' ' + sub)));
  return h('div', { class: 'panel settings', key: 'set' }, h('div', {}, t('autoReveal', 'Show the answer as soon as time is up', 'Otherwise you press a button to show it.'), t('autoClose', 'Stop when every online student has answered', 'Saves waiting for the timer.'), t('allowChange', 'Students can change their answer', 'Until time runs out.'), t('doubts', 'Students can send doubts', 'Only you see them.'), t('listed', 'Show on every student’s home page', 'Turn off to let in only those with the link.'), t('locked', 'Close entry', 'No new students can join.'), s.removed.length > 0 && h('div', {}, h('p', {}, 'Removed from this class'), s.removed.map((x) => h('div', { class: 'rowb', key: x.id }, h('span', {}, x.name), h('button', { class: 'btn plainb', onclick: () => L('unkick', { student: x.id }) }, 'Let back in'))))),
    h('form', { onsubmit: async (e) => { e.preventDefault(); const f = new FormData(e.target); if ((await L('updateSession', { ...(boss() ? { title: f.get('title'), setId: f.get('setId'), teacher: f.get('teacher'), free: f.get('free') === 'true' } : {}), url: f.get('url'), embed: !!f.get('embed'), startsAt: stamp(f.get('startsAt')) })) !== undefined) toast('Class updated'); } },
      boss() && teacherField(s.teacher), boss() && freeField(s.free), boss() && h('label', {}, 'Class name', h('input', { name: 'title', required: true, value: s.title })), boss() && h('label', {}, 'Test', h('select', { name: 'setId', value: s.setId || '' }, !s.setId && h('option', { value: '' }, 'None'), bank.sets.map((x) => h('option', { value: x.id }, x.title)))), startField(s.startsAt), videoFields(s.video), h('button', { class: 'btn' }, 'Save')));
}

/* ---------- tests ---------- */
const isCsat = (q) => /csat/i.test(q.subject || ''), csatName = () => bank.conf.subjects.find((x) => /csat/i.test(x)) || 'CSAT', CSATM = { marks: 2.5, neg: 0.83 }; // the UPSC pattern: 80 questions, 200 marks, a third cut
async function readPapers(files) {
  files = [...files].filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  if (!files.length) return toast('Choose a PDF file.', true);
  const def = { ...bank.conf.defaults, subjects: bank.conf.subjects, kind: upKind === 's' || upKind === 'c' ? upKind : '', ...(upKind === 'x' ? CSATM : {}) };
  pdf = { msg: 'Opening ' + files[0].name }; render();
  try {
    const got = [];
    for (const f of files.slice(0, 4)) { const r = await readPdf(f, (p, n) => { pdf = { msg: 'Reading page ' + p + ' of ' + n + ' in ' + f.name, pct: Math.round((p / n) * 100) }; render(); }); got.push({ f, ...r, ...parsePaper(r.lines, def) }); }
    got.sort((a, b) => b.questions.filter((q) => q.options.length === 4).length - a.questions.filter((q) => q.options.length === 4).length); // the paper has the most questions; any other file is its answers
    const main = got[0];
    if (!main.questions.length) throw new Error('No questions were found. The paper needs numbered questions (1. or Q.1) with options marked (a), (b), (c), (d).');
    for (const g of got.slice(1)) mergeAnswers(main.questions, g.lines, def);
    if (main.garbled) toast('Some letters in this PDF came out garbled. Check the questions carefully.', true);
    const qs = main.questions.map(({ num, ...q }) => (upKind === 'x' ? { ...q, subject: csatName(), kind: '' } : q));
    if (main.missing.length) { const at = main.questions.findIndex((q) => q.num > main.missing[0]); const near = qs[Math.max(0, at < 0 ? qs.length - 1 : at)]; if (!near.check) near.check = 'Question ' + main.missing.slice(0, 12).join(', ') + ' could not be read. Add ' + (main.missing.length > 1 ? 'them' : 'it') + ' by hand, or paste the text.'; }
    pdf = { msg: 'Saving ' + qs.length + ' questions' }; render();
    const r = await net.call('saveSet', { set: { title: main.f.name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').slice(0, 150), questions: qs } });
    pdf = null; location.hash = '#/test/' + r.id;
    toast(qs.length + ' questions saved.' + (r.seen ? ' ' + r.seen + (r.seen === 1 ? ' was' : ' were') + ' already in the question bank.' : ''));
  } catch (e) { pdf = { err: e.message || 'This PDF could not be read.' }; render(); }
}
async function addAnswers(files) {
  const f = files[0]; if (!f || !draft) return;
  try {
    const def = { ...bank.conf.defaults, subjects: bank.conf.subjects }, { lines } = await readPdf(f), qs = draft.questions.map((q, i) => ({ q, num: i + 1, options: q.options, correct: q.correct, solution: q.solution, subject: q.subject }));
    const n = mergeAnswers(qs, lines, def);
    for (const x of qs) { x.q.correct = x.correct; x.q.solution = x.solution; x.q.subject = x.subject; }
    touch(); toast(n ? n + ' answers added. Question 1 in the test was matched to answer 1 in the PDF, and so on.' : 'No answers were found in that PDF.', !n);
  } catch (e) { toast(e.message, true); }
}
const kindPick = (v, on, more = []) => h('div', { class: 'segm', role: 'group', 'aria-label': 'Static or current affairs' }, [['s', 'Static'], ['c', 'Current Affairs'], ...more].map(([k, t]) => h('button', { type: 'button', class: v === k ? 'on' : '', 'aria-pressed': String(v === k), onclick: () => on(k) }, t)));
const dropZone = () => h('section', { class: 'upbox', key: 'upbox' }, h('div', { class: 'upk' }, h('b', {}, '1. What is in this paper?'), kindPick(upKind, (k) => { upKind = k; render(); }, [['m', 'Mixed'], ['x', 'CSAT']]), upKind === 'm' && h('span', { class: 'small' }, 'Lines like “Type: Static” or a heading “Current Affairs” in the paper are read. You can mark the rest after uploading.'), upKind === 'x' && h('span', { class: 'small' }, 'Every question is saved under CSAT with 2.5 marks and 0.83 cut for a wrong answer. You can change this after uploading.')), h('b', {}, '2. Add the PDF'), !upKind ? h('p', { class: 'drop off2' }, h('span', { class: 'small' }, 'First choose what is in the paper.')) : dropBox());
const dropBox = () => h('label', { class: 'drop' + (dash ? ' over' : ''), key: 'drop', ondragover: (e) => { e.preventDefault(); if (!dash) { dash = true; render(); } }, ondragleave: () => { dash = false; render(); }, ondrop: (e) => { e.preventDefault(); dash = false; readPapers(e.dataTransfer.files); } },
  h('input', { type: 'file', accept: '.pdf,application/pdf', multiple: true, class: 'hide', disabled: !!(pdf && pdf.msg), onchange: (e) => { const f = [...e.target.files]; e.target.value = ''; readPapers(f); } }),
  pdf && pdf.msg ? [h('b', { role: 'status' }, pdf.msg), h('div', { class: 'meter' }, h('i', { style: 'width:' + (pdf.pct || 5) + '%' }))] : [h('b', {}, 'Drop your test PDF here, or click to choose'), h('span', { class: 'small' }, 'Saved as a test, and each question also goes into the question bank. If the answers are in a second PDF, choose both files together.'), pdf && pdf.err && h('span', { class: 'warn', role: 'alert' }, pdf.err)]);
function testsPage() {
  return h('main', { class: 'page', key: 'tests' }, h('div', { class: 'chead' }, h('h1', {}, 'Tests'), h('button', { class: 'btn', onclick: async () => { const r = await act('saveSet', { set: { title: 'New test', questions: [] } }); if (r) location.hash = '#/test/' + r.id; } }, 'Start an empty test')), dropZone(),
    !bank.sets.length && h('p', { class: 'empty' }, 'No tests yet.'),
    h('ul', { class: 'list' }, bank.sets.map((s) => h('li', { key: s.id }, h('div', { class: 'grow' }, h('a', { class: 'ttl', href: '#/test/' + s.id }, s.title), h('span', { class: 'small' }, s.count + (s.count === 1 ? ' question' : ' questions') + ', changed ' + day(s.updatedAt) + (s.by ? ' by ' + s.by : ''))), s.count > 0 && h('span', { class: 'tag ' + (s.bad ? 'amb' : 'good') }, s.bad ? s.bad + ' to check' : 'Ready'), h('a', { class: 'btn', href: '#/test/' + s.id }, 'Open'), h('button', { class: 'btn plainb', onclick: () => act('copySet', { id: s.id }) }, 'Duplicate'), sure('dt' + s.id, 'Delete', 'Delete for good?', () => act('deleteSet', { id: s.id }), 'plainb')))));
}
const touch = () => { saveState = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(saveDraft, 600); render(); };
async function saveDraft() {
  clearTimeout(saveT); saveT = null;
  const d = draft; if (!d || clash) return;
  try {
    const r = await net.call('saveSet', { set: d, base: d.updatedAt, tok: TOK }); d.updatedAt = r.updatedAt;
    for (const q of d.questions) { const f = r.fixed[q.id]; if (f) { if (!q.subject) q.subject = f.subject; if (!q.kind) q.kind = f.kind; if (!q.solution && !q.solutionImage) { q.solution = f.solution; q.solutionImage = f.solutionImage; } if (!(q.tags || []).length) q.tags = f.tags; } }
    if (r.seen) loadUses(d.id);
    if (!saveT) saveState = 'All changes saved';
  } catch (e) {
    if (/^CHANGED:/.test(e.message)) { clash = e.message.slice(8); saveState = 'Not saved'; }
    else { saveState = 'Not saved. Trying again…'; if (draft === d) saveT = setTimeout(saveDraft, 2500); }
  }
  render();
}
const loadUses = (id) => net.call('setUses', { id }).then((u) => { uses = u || {}; render(); }).catch(() => {});
addEventListener('beforeunload', (e) => { if (saveT) { e.preventDefault(); } });
const blank = () => { const l = draft.questions[draft.questions.length - 1]; return { id: 'q' + Math.random().toString(36).slice(2, 12), subject: l ? l.subject : '', kind: l ? l.kind || '' : '', check: '', tags: [], text: '', image: '', options: ['', '', '', ''], correct: null, solution: '', solutionImage: '', time: l ? l.time : bank.conf.defaults.time, marks: l ? l.marks : bank.conf.defaults.marks, neg: l ? l.neg : bank.conf.defaults.neg }; };
async function upload(file, q, k) {
  if (!file) return;
  try {
    const bmp = await createImageBitmap(file), z = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * z)); c.height = Math.max(1, Math.round(bmp.height * z));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.9));
    const r = await fetch('/api/image', { method: 'POST', body: blob }), b = await r.json();
    if (!r.ok) throw new Error(b.error);
    q[k] = b.url; if (q === post) render(); else touch();
  } catch (e) { toast(e.message && !/decod|source image/i.test(e.message) ? e.message : 'That picture could not be read. Use a PNG or JPG.', true); }
}
const pasteImg = (q, k) => (e) => { const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); upload(f, q, k); } };
const picField = (q, k, label) => h('div', { class: 'rowb' }, q[k] && h('img', { class: 'thumb', src: q[k], alt: 'Added picture' }), h('label', { class: 'btn' }, q[k] ? 'Change picture' : label, h('input', { type: 'file', accept: 'image/*', class: 'hide', onchange: (e) => { upload(e.target.files[0], q, k); e.target.value = ''; } })), q[k] && h('button', { class: 'btn', onclick: () => { q[k] = ''; if (q === post) render(); else touch(); } }, 'Remove picture'));

const nSelect = (v, first, fn, props) => h('select', { ...props, value: v || '', onchange: (e) => fn(e.target.value) }, h('option', { value: '' }, first), v && !bank.conf.subjects.includes(v) && h('option', { value: v }, v), bank.conf.subjects.map((x) => h('option', { value: x }, x)));
let loadingSet = null;
function testPage(id) {
  if (!draft || draft.id !== id) {
    if (loadingSet !== id) { loadingSet = id; net.call('getSet', { id }).then((s) => { if (route()[1] === id) { draft = s; saveState = ''; clash = ''; uses = {}; loadUses(id); } }).catch((e) => { toast(e.message, true); location.hash = '#/tests'; }).finally(() => { loadingSet = null; render(); }); }
    return h('main', { class: 'page', key: 'tl' }, h('p', { class: 'small' }, 'Loading test…'));
  }
  const Q = draft.questions, move = (i, d) => { const [q] = Q.splice(i, 1); Q.splice(i + d, 0, q); touch(); }, bad = Q.filter((q) => !ready(q) || q.check), noAns = Q.filter((q) => q.correct === null).length, noSub = Q.filter((q) => !q.subject).length, noKind = Q.filter((q) => !q.kind && !isCsat(q)).length;
  if (!bad.length) onlyBad = false;
  const apply = () => { const bt = splitTags(bulk.tags); for (const q of Q) { if (bulk.subject) q.subject = bulk.subject; if (bulk.kind) q.kind = bulk.kind; if (bt.length) q.tags = [...new Set([...(q.tags || []), ...bt])].slice(0, 12); for (const k of ['time', 'marks', 'neg']) if (bulk[k] !== undefined && bulk[k] !== '') q[k] = Number(bulk[k]); } toast('Applied to all ' + Q.length + ' questions'); bulk = {}; touch(); };
  const nb = (k, label) => h('label', {}, label, h('input', { type: 'number', min: 0, step: 'any', placeholder: 'No change', value: bulk[k] === undefined ? '' : bulk[k], oninput: (e) => { bulk[k] = e.target.value; render(); } }));
  return h('main', { class: 'page', key: 't' + id }, h('p', { class: 'small' }, h('a', { href: '#/tests' }, 'Tests')),
    h('div', { class: 'chead' }, h('input', { class: 'title', 'aria-label': 'Test name', value: draft.title, oninput: (e) => { draft.title = e.target.value; touch(); } }), h('span', { class: 'small', role: 'status' }, saveState)),
    clash && h('div', { class: 'note rowb', role: 'alert' }, h('span', { class: 'grow' }, clash + ' changed this test while you had it open, so your last change was not saved. Load the new version, then make it again.'), h('button', { class: 'btn main', onclick: () => { draft = null; clash = ''; render(); } }, 'Load the new version')),
    Q.length > 0 && h('div', { class: 'sumline' }, h('span', { class: 'tag ' + (bad.length ? 'amb' : 'good') }, bad.length ? bad.length + ' of ' + Q.length + ' to check' : 'All ' + Q.length + ' questions ready'), !bad.length && h('span', { class: 'rowb pubs' }, h('span', { class: 'small' }, 'Use it as a'), h('button', { class: 'btn main', onclick: () => schedule(id) }, 'Daily test'), h('button', { class: 'btn', onclick: () => { const to = bank.series[0]; if (!to) { location.hash = '#/series'; return toast('Create a test series first.', true); } location.hash = '#/series/' + to.id; setTimeout(() => { pform = { kind: 'series', series: to.id, setId: id, title: '', opens: Date.now(), mins: '', free: null, paper: '', cov: '', len: '', topic: '' }; render(); }, 30); } }, 'Test in a series')), noSub > 0 && h('span', { class: 'small' }, noSub + ' have no subject, so they will show as “Other” in student analysis.'), bad.length > 0 && h('button', { class: 'btn' + (onlyBad ? ' on' : ''), 'aria-pressed': String(onlyBad), onclick: () => { onlyBad = !onlyBad; render(); } }, onlyBad ? 'Show all' : 'Show only these')),
    noKind > 0 && h('div', { class: 'note rowb', key: 'nk' }, h('span', { class: 'grow' }, noKind + (noKind === 1 ? ' question is' : ' questions are') + ' not marked static or current affairs. Mark ' + (noKind === 1 ? 'it' : 'all of them') + ' as:'), kindPick('', (k) => { for (const q of Q) if (!q.kind && !isCsat(q)) q.kind = k; touch(); toast('Marked. You can change any single question by opening it.'); })),
    noAns > 0 && h('div', { class: 'note rowb' }, h('span', { class: 'grow' }, noAns + (noAns === 1 ? ' question has' : ' questions have') + ' no answer marked. If you have the answers in a PDF, add it here.'), h('label', { class: 'btn' }, 'Add answers PDF', h('input', { type: 'file', accept: '.pdf', class: 'hide', onchange: (e) => { const f = [...e.target.files]; e.target.value = ''; addAnswers(f); } }))),
    Q.length > 1 && h('details', { class: 'panel bulk' }, h('summary', {}, 'Change all questions at once'), h('div', { class: 'bulkg' }, h('label', {}, 'Subject', nSelect(bulk.subject, 'No change', (v) => { bulk.subject = v; render(); })), h('label', {}, 'Static or current', h('select', { value: bulk.kind || '', onchange: (e) => { bulk.kind = e.target.value; render(); } }, h('option', { value: '' }, 'No change'), h('option', { value: 's' }, 'Static'), h('option', { value: 'c' }, 'Current affairs'))), h('label', {}, 'Add tags', h('input', { value: bulk.tags || '', placeholder: 'No change', list: 'taglist', oninput: (e) => { bulk.tags = e.target.value; render(); } })), nb('time', 'Seconds'), nb('marks', 'Marks if right'), nb('neg', 'Marks cut if wrong'), h('button', { class: 'btn main', disabled: !Object.values(bulk).some((v) => v !== '' && v !== undefined), onclick: apply }, 'Apply to all'))),
    !Q.length && !imp && h('p', { class: 'empty' }, 'No questions yet. Add one, or paste many at once.'),
    h('ol', { class: 'edit' }, Q.map((q, i) => (onlyBad && ready(q) && !q.check && openQ !== q.id ? null : h('li', { key: q.id, class: openQ === q.id ? 'open' : '' },
      h('div', { class: 'erow' }, h('button', { class: 'eopen', 'aria-expanded': String(openQ === q.id), onclick: () => { openQ = openQ === q.id ? null : q.id; render(); } }, h('span', { class: 'bub' }, i + 1), h('span', { class: 'grow' }, rich(q.text || (q.image ? 'Picture question' : 'New question'), 'clamp'), h('span', { class: 'small' }, [q.subject || 'No subject', { s: 'Static', c: 'Current affairs' }[q.kind], ...(q.tags || []), secs(q.time), q.correct !== null && 'answer ' + LET[q.correct]].filter(Boolean).join(', ')), uses[q.id] && useTags(uses[q.id], uses[q.id][0].k === 'set' ? 'Also in ' : 'Last used in ')), !ready(q) ? h('span', { class: 'tag badt' }, 'Needs ' + missing(q)) : q.check ? h('span', { class: 'tag amb' }, 'Check') : null)),
      openQ === q.id && editor(q, i, Q.length, move))))),
    h('div', { class: 'rowb' }, h('button', { class: 'btn main', onclick: () => { const q = blank(); Q.push(q); openQ = q.id; touch(); requestAnimationFrame(() => { const t = document.querySelector('li.open textarea'); if (t) { t.focus(); t.scrollIntoView({ block: 'center' }); } }); } }, 'Add a question'), h('button', { class: 'btn', onclick: async () => { if (saveT) await saveDraft(); location.hash = '#/bank'; setTimeout(() => { btarget = id; bf = { ...FRESH }; findBank(); }, 30); } }, 'Add from question bank'), h('button', { class: 'btn', onclick: () => { imp = imp ? null : { text: '', found: [] }; render(); } }, imp ? 'Close paste box' : 'Paste many questions')), imp && importer());
}
function editor(q, i, n, move) {
  const nf = (k, label, max) => h('label', {}, label, h('input', { type: 'number', min: 0, max, step: k === 'time' ? 1 : 'any', value: q[k], oninput: (e) => { q[k] = Number(e.target.value) || 0; touch(); } }));
  return h('div', { class: 'ebody' }, h('div', { class: 'eform' },
    q.check && h('div', { class: 'note rowb' }, h('span', { class: 'grow' }, q.check), h('button', { class: 'btn', onclick: () => { q.check = ''; touch(); } }, 'It is fine now')),
    h('div', { class: 'rowb' }, h('label', { class: 'grow' }, 'Subject', nSelect(q.subject, 'Not set', (v) => { q.subject = v; touch(); })), i < n - 1 && q.subject && h('button', { class: 'btn', style: 'align-self:end', onclick: () => { for (const x of draft.questions.slice(i + 1)) x.subject = q.subject; toast(q.subject + ' set for this and every question below'); touch(); } }, 'Use for all below')),
    !isCsat(q) && h('div', {}, h('b', { class: 'lb' }, 'Static or current affairs'), kindPick(q.kind, (k) => { q.kind = q.kind === k ? '' : k; touch(); })),
    h('label', {}, 'Tags ', h('span', { class: 'small' }, '(separate with commas)'), h('input', { value: (q.tags || []).join(', '), placeholder: 'Fundamental Rights, 2024', list: 'taglist', onchange: () => {}, oninput: (e) => { q.tags = splitTags(e.target.value); touch(); } })),
    h('label', {}, 'Question', h('textarea', { rows: 3, value: q.text, onpaste: pasteImg(q, 'image'), oninput: (e) => { q.text = e.target.value; touch(); } })), picField(q, 'image', 'Add a picture (or paste a screenshot above)'),
    h('fieldset', {}, h('legend', {}, 'Options. Tap the letter of the correct one.'), q.options.map((o, k) => h('div', { class: 'eopt' }, h('button', { class: 'bub' + (q.correct === k ? ' fill ok' : ''), 'aria-label': 'Mark ' + LET[k] + ' as correct', 'aria-pressed': String(q.correct === k), onclick: () => { q.correct = k; touch(); } }, LET[k]), h('input', { 'aria-label': 'Option ' + LET[k], value: o, oninput: (e) => { q.options[k] = e.target.value; touch(); } }), q.options.length > 2 && h('button', { class: 'btn plainb', 'aria-label': 'Remove option ' + LET[k], onclick: () => { q.options.splice(k, 1); q.correct = q.correct === k ? null : q.correct > k ? q.correct - 1 : q.correct; touch(); } }, 'Remove'))),
      q.options.length < 6 && h('button', { class: 'btn plainb', onclick: () => { q.options.push(''); touch(); } }, 'Add option')),
    h('div', { class: 'nums' }, nf('time', 'Seconds (0 = no limit)', 3600), nf('marks', 'Marks if right', 100), nf('neg', 'Marks cut if wrong', 100)),
    h('div', { class: 'rowb fmtb' }, h('b', { class: 'grow' }, 'Solution'), [['Bold', '**', '**'], ['Italic', '[i]', '[/i]']].map(([t, a, b]) => h('button', { type: 'button', class: 'btn sm', onpointerdown: (e) => { e.preventDefault(); const x = document.getElementById('sol' + q.id), i = x.selectionStart, j = x.selectionEnd; if (i === j) return toast('Select some words in the solution first.'); x.value = x.value.slice(0, i) + a + x.value.slice(i, j) + b + x.value.slice(j); q.solution = x.value; touch(); } }, t))),
    h('label', {}, h('textarea', { id: 'sol' + q.id, 'aria-label': 'Solution', rows: 7, value: q.solution, onpaste: pasteImg(q, 'solutionImage'), oninput: (e) => { q.solution = e.target.value; touch(); } })), picField(q, 'solutionImage', 'Add a solution picture'), h('label', {}, 'Source link ', h('span', { class: 'small' }, '(optional, for example a PIB release)'), h('input', { value: q.source || '', inputmode: 'url', placeholder: 'https://', oninput: (e) => { q.source = e.target.value; touch(); } })),
    h('div', { class: 'rowb' }, i > 0 && h('button', { class: 'btn', onclick: () => move(i, -1) }, 'Move up'), i < n - 1 && h('button', { class: 'btn', onclick: () => move(i, 1) }, 'Move down'), h('button', { class: 'btn', onclick: () => { const c = { ...JSON.parse(JSON.stringify(q)), id: blank().id }; draft.questions.splice(i + 1, 0, c); openQ = c.id; touch(); } }, 'Duplicate'), sure('dq' + q.id, 'Delete question', 'Delete it?', () => { draft.questions.splice(draft.questions.indexOf(q), 1); touch(); }))),
    h('div', { class: 'eprev' }, h('p', { class: 'small' }, 'How students see it. Write maths between dollar signs, like $x^2 + \\frac{1}{x}$'), qbody(q.text), pic(q.image), h('div', { class: 'opts' }, q.options.map((o, k) => h('div', { class: 'opt' + (q.correct === k ? ' right' : '') }, h('span', { class: 'bub' }, LET[k]), rich(o, 'otext')))), (q.solution || q.solutionImage) && h('div', { class: 'sol' }, h('h3', {}, 'Solution'), solve(q.solution), pic(q.solutionImage))));
}
function importer() {
  const f = imp.found, bad = f.filter((q) => q.correct === null).length;
  return h('div', { class: 'panel', key: 'imp' }, h('label', {}, 'Paste your questions', h('textarea', { rows: 12, class: 'mono', value: imp.text, placeholder: '1. What is the capital of India?\nA) Mumbai\nB) New Delhi\nC) Kolkata\nD) Chennai\nAnswer: B\nSolution: New Delhi has been the capital since 1931.\nSubject: History\nType: Static\nTags: Modern India, Capitals\nLink: https://www.pib.gov.in/\n\n2. Next question…', oninput: (e) => { imp.text = e.target.value; imp.found = parseQuestions(imp.text, { ...bank.conf.defaults, subjects: bank.conf.subjects }); render(); } })),
    h('p', { class: 'small' }, 'Answer, Solution, Subject, Type (Static or Current), Tags, Time and Link lines are optional.'),
    h('div', { class: 'rowb' }, h('button', { class: 'btn main', disabled: !f.length, onclick: () => { draft.questions.push(...f.map(({ num, ...q }) => ({ ...q, id: blank().id }))); imp = null; touch(); toast(f.length + (f.length === 1 ? ' question added' : ' questions added')); } }, f.length ? 'Add ' + f.length + (f.length === 1 ? ' question' : ' questions') : 'Nothing found yet'), f.length > 0 && bad > 0 && h('span', { class: 'warn' }, bad + ' have no answer marked. You can mark them after adding.')));
}

/* ---------- question bank ---------- */
const splitTags = (t) => [...new Set(String(t || '').split(',').map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
const FRESH = { find: '', subject: '', kind: '', tags: [], used: '', set: '', show: 40 };
async function findBank() {
  const n = ++bseq; try { const r = await net.call('bankFind', { ...bf, skip: btarget }); if (n === bseq) bres = r; } catch (e) { toast(e.message, true); } render();
}
const shortDay = (d) => new Date(d + 'T00:00:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const useName = (u) => (u.k === 'set' ? u.t : (u.where || 'Test') + ': ' + u.t);
const useDay = (u) => new Date(u.at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
// Only the most recent test is shown; the full history opens with the question.
const useTags = (l, pre) => { const u = l[0], last = u.k !== 'set' && !u.plan; return h('span', { class: 'uses' }, h('span', { class: 'tag' + (last ? ' amb' : '') }, last ? (pre ? pre : 'Last used in ') + useName(u) + ', ' + useDay(u) : u.plan ? 'Scheduled in ' + useName(u) + ', ' + useDay(u) : (pre || 'Not given yet. In ') + u.t)); };
const useAll = (l) => h('div', { class: 'useall' }, h('h3', {}, 'Every test with this question'), h('ul', {}, l.map((u) => h('li', {}, u.k === 'set' ? 'In your test “' + u.t + '”' : useName(u) + ', ' + useDay(u) + (u.plan ? ' (scheduled)' : '')))));
function bankPage() {
  if (!bf) bf = { ...FRESH };
  if (!bres) { bres = { rows: [], ids: [], subjects: [], tags: [], wait: true }; findBank(); }
  const set = (o, late) => { bf = { ...bf, show: 40, ...o }; clearTimeout(bT); if (late) bT = setTimeout(findBank, 250); else findBank(); render(); };
  const R = bres, target = bank.sets.find((x) => x.id === btarget), some = bf.find || bf.subject || bf.kind || bf.tags.length || bf.used || bf.set, n = bsel.size, left = R.ids.filter((x) => !bsel.has(x));
  const done = (msg) => { bsel.clear(); bform = ''; toast(msg); findBank(); };
  const make = async (o) => { const r = await act('bankMake', { ids: [...bsel], ...o }); if (!r) return; toast(r.n + (r.n === 1 ? ' question added' : ' questions added') + (r.skipped ? '. ' + r.skipped + ' were already in it.' : '')); bsel.clear(); bform = ''; location.hash = '#/test/' + r.id; };
  const chip = (t, on, fn) => h('button', { class: 'btn fchip' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: fn }, t);
  const bar = n > 0 && h('div', { class: 'selbar', key: 'bar' }, h('div', { class: 'rowb' }, h('b', { class: 'grow' }, n + (n === 1 ? ' question chosen' : ' questions chosen')),
    target ? h('button', { class: 'btn main', onclick: () => make({ setId: btarget }) }, 'Add to ' + target.title) : h('button', { class: 'btn main', onclick: () => { bform = bform === 'new' ? '' : 'new'; render(); } }, 'Make a new test'),
    !target && h('button', { class: 'btn', onclick: () => { bform = bform === 'old' ? '' : 'old'; render(); } }, 'Add to a test'), h('button', { class: 'btn', onclick: () => { bform = bform === 'tag' ? '' : 'tag'; render(); } }, 'Subject and tags'), sure('bdrop', 'Delete', 'Delete from the bank?', async () => { const r = await act('bankDrop', { ids: [...bsel] }); if (r) done(r.n + ' deleted.' + (r.kept ? ' ' + r.kept + ' are still in a test, so they stay.' : '')); }, 'plainb'), h('button', { class: 'btn plainb', onclick: () => { bsel.clear(); bform = ''; render(); } }, 'Clear')),
    bform === 'new' && h('form', { class: 'rowb', key: 'fn', onsubmit: (e) => { e.preventDefault(); make({ title: new FormData(e.target).get('title') }); } }, h('input', { name: 'title', class: 'grow', required: true, maxlength: 200, 'aria-label': 'Name of the new test', placeholder: 'Name of the new test' }), h('button', { class: 'btn main' }, 'Create test')),
    bform === 'old' && h('form', { class: 'rowb', key: 'fo', onsubmit: (e) => { e.preventDefault(); make({ setId: new FormData(e.target).get('setId') }); } }, h('select', { name: 'setId', class: 'grow', 'aria-label': 'Test' }, bank.sets.map((x) => h('option', { value: x.id }, x.title + ' (' + x.count + ')'))), h('button', { class: 'btn main' }, 'Add to this test')),
    bform === 'tag' && h('form', { class: 'rowb', key: 'ft', onsubmit: async (e) => { e.preventDefault(); const f = new FormData(e.target), o = { ids: [...bsel], add: splitTags(f.get('add')), drop: splitTags(f.get('drop')) }; if (f.get('subject')) o.subject = f.get('subject'); if (f.get('kind')) o.kind = f.get('kind'); const r = await act('bankTag', o); if (r) done('Changed ' + r.n + (r.n === 1 ? ' question' : ' questions')); } }, h('select', { name: 'subject', 'aria-label': 'Subject' }, h('option', { value: '' }, 'Keep subject'), bank.conf.subjects.map((x) => h('option', { value: x }, x))), h('select', { name: 'kind', 'aria-label': 'Static or current affairs' }, h('option', { value: '' }, 'Keep type'), h('option', { value: 's' }, 'Static'), h('option', { value: 'c' }, 'Current affairs')), h('input', { name: 'add', class: 'grow', list: 'taglist', 'aria-label': 'Tags to add', placeholder: 'Tags to add, with commas' }), h('input', { name: 'drop', class: 'grow', list: 'taglist', 'aria-label': 'Tags to remove', placeholder: 'Tags to remove' }), h('button', { class: 'btn main' }, 'Apply')));
  return h('main', { class: 'page', key: 'bank' }, h('div', { class: 'chead' }, h('h1', {}, target ? 'Add questions to ' + target.title : 'Question bank'), target ? h('a', { class: 'btn', href: '#/test/' + btarget }, 'Back to the test') : h('a', { class: 'btn', href: '#/tests' }, 'Upload a paper')),
    !target && h('p', {}, 'Every question you upload is kept here on its own. Filter, choose the ones you want, and make a new test.'),
    h('datalist', { id: 'taglist' }, R.tags.map(([t]) => h('option', { value: t }))),
    h('section', { class: 'panel filters' }, h('div', { class: 'fgrid' },
      h('label', {}, 'Search', h('input', { type: 'search', value: bf.find, placeholder: 'Words in the question', oninput: (e) => set({ find: e.target.value }, true) })),
      h('label', {}, 'Subject', h('select', { value: bf.subject, onchange: (e) => set({ subject: e.target.value }) }, h('option', { value: '' }, 'All subjects'), R.subjects.map(([s, c]) => h('option', { value: s }, (s === '-' ? 'No subject' : s) + ' (' + c + ')')))),
      h('label', {}, 'Type', h('select', { value: bf.kind, onchange: (e) => set({ kind: e.target.value }) }, h('option', { value: '' }, 'All'), [['s', 'Static'], ['c', 'Current affairs'], ['-', 'Not marked']].map(([k, t]) => h('option', { value: k }, t + ' (' + ((R.kinds || {})[k] || 0) + ')')))),
      h('label', {}, 'Used before', h('select', { value: bf.used, onchange: (e) => set({ used: e.target.value }) }, h('option', { value: '' }, 'Any'), h('option', { value: 'new' }, 'Never given or scheduled'), h('option', { value: 'given' }, 'Given or scheduled'), h('option', { value: 'loose' }, 'Not in any test'))),
      h('label', {}, 'In test', h('select', { value: bf.set, onchange: (e) => set({ set: e.target.value }) }, h('option', { value: '' }, 'Any test'), bank.sets.map((x) => h('option', { value: x.id }, x.title))))),
      R.tags.length > 0 && h('div', { class: 'tagrow' }, h('span', { class: 'small' }, 'Tags'), [...new Set([...bf.tags, ...R.tags.slice(0, 24).map((x) => x[0])])].map((t) => chip(t, bf.tags.includes(t), () => set({ tags: bf.tags.includes(t) ? bf.tags.filter((x) => x !== t) : [...bf.tags, t] })))),
      some && h('div', {}, h('button', { class: 'btn plainb', onclick: () => set({ ...FRESH }) }, 'Clear filters'))),
    !R.wait && (R.total ? h('div', { class: 'rowb' }, h('b', { class: 'grow' }, R.total + (R.total === 1 ? ' question' : ' questions') + (some ? ' of ' + R.all : '')),
      h('form', { class: 'rowb', onsubmit: (e) => { e.preventDefault(); const k = Math.min(500 - n, Number(new FormData(e.target).get('k')) || 0, left.length), p = [...left]; for (let i = 0; i < k; i++) { const j = i + Math.floor(Math.random() * (p.length - i)); [p[i], p[j]] = [p[j], p[i]]; bsel.add(p[i]); } render(); } }, h('span', {}, 'Pick'), h('input', { name: 'k', type: 'number', min: 1, max: 500, value: 10, class: 'knum', 'aria-label': 'How many to pick' }), h('button', { class: 'btn', disabled: !left.length }, 'at random')),
      R.total <= 500 && h('button', { class: 'btn', disabled: !left.length, onclick: () => { for (const x of left) if (bsel.size < 500) bsel.add(x); render(); } }, 'Choose all ' + R.total)) : h('p', { class: 'empty' }, some ? 'No question matches these filters.' : target ? 'Every question in the bank is already in this test.' : 'No questions yet. Upload a paper and each question is saved here.')),
    h('ul', { class: 'qlist' }, R.rows.map((x) => h('li', { key: x.id, class: bsel.has(x.id) ? 'on' : '' }, h('label', { class: 'pickq' }, h('input', { type: 'checkbox', checked: bsel.has(x.id), 'aria-label': 'Choose this question', onchange: (e) => { if (e.target.checked && bsel.size < 500) bsel.add(x.id); else bsel.delete(x.id); render(); } })),
      h('div', { class: 'grow' }, h('button', { class: 'eopen', 'aria-expanded': String(bopen === x.id), onclick: () => { bopen = bopen === x.id ? null : x.id; render(); } }, bopen === x.id && x.q.text ? qbody(x.q.text) : rich(x.q.text || 'Picture question', 'clamp')),
        bopen === x.id && h('div', { class: 'bq' }, x.uses.length > 0 && useAll(x.uses), pic(x.q.image), h('div', { class: 'opts' }, x.q.options.map((o, k) => h('div', { class: 'opt' + (x.q.correct === k ? ' right' : '') }, h('span', { class: 'bub' }, LET[k]), rich(o, 'otext')))), (x.q.solution || x.q.solutionImage) && h('div', { class: 'sol' }, h('h3', {}, 'Solution'), solve(x.q.solution), pic(x.q.solutionImage)), (x.uses.find((u) => u.k === 'set')) && h('div', {}, h('button', { class: 'btn', onclick: () => { location.hash = '#/test/' + x.uses.find((u) => u.k === 'set').id; } }, 'Open its test to edit'))),
        h('span', { class: 'uses' }, h('span', { class: 'tag ' + (x.q.subject ? 'good' : '') }, x.q.subject || 'No subject'), x.q.kind && h('span', { class: 'tag' }, x.q.kind === 's' ? 'Static' : 'Current affairs'), (x.q.tags || []).map((t) => h('span', { class: 'tag pen' }, t)), !x.ready && h('span', { class: 'tag badt' }, 'Not ready'), x.uses.length > 0 && useTags(x.uses)))))),
    R.total > R.rows.length && h('div', {}, h('button', { class: 'btn', onclick: () => set({ show: R.rows.length + 40 }) }, 'Show more')), bar);
}

/* ---------- the question team and teachers ---------- */
function editorHome() {
  const d = bank.daily.find((x) => x.date === bank.today), bad = bank.sets.filter((s) => s.bad), next = [1, 2, 3, 4, 5, 6].map((i) => plus(bank.today, i)).filter((x) => !bank.daily.some((y) => y.date === x));
  return h('main', { class: 'page', key: 'ehome' }, h('h1', {}, 'Hello, ' + bank.me.split(' ')[0]),
    h('section', { class: 'hero' }, h('div', { class: 'grow' }, h('span', { class: 'pill' + (d ? ' ok' : ' amb') }, d ? 'Daily test is live' : 'No daily test today'), h('h2', {}, d ? d.title : 'Today’s test is not up yet'), h('p', {}, next.length ? 'Next day without a test: ' + nice(next[0]) + '.' : 'The next six days are all scheduled.')), h('div', { class: 'rowb' }, h('button', { class: 'btn main', onclick: () => schedule() }, d ? 'Schedule the next one' : 'Add today’s test'))), dropZone(),
    bad.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'To review'), h('ul', { class: 'list' }, bad.map((s) => h('li', { key: s.id }, h('div', { class: 'grow' }, h('a', { class: 'ttl', href: '#/test/' + s.id }, s.title), h('span', { class: 'small' }, s.count + ' questions')), h('span', { class: 'tag amb' }, s.bad + ' to check'), h('a', { class: 'btn', href: '#/test/' + s.id }, 'Review'))))),
    h('p', { class: 'small' }, h('a', { href: '#/bank' }, bank.qCount + (bank.qCount === 1 ? ' question' : ' questions') + ' in the question bank')));
}
function teacherHome() {
  const open = bank.sessions.filter((s) => !s.ended).sort((a, b) => (a.startsAt || 9e15) - (b.startsAt || 9e15)), past = bank.sessions.filter((s) => s.ended);
  return h('main', { class: 'page', key: 'thome' }, h('h1', {}, 'Hello, ' + bank.me.split(' ')[0]),
    h('section', { class: 'stack' }, h('h2', {}, 'Your classes'), !open.length && h('p', { class: 'empty' }, 'No class is assigned to you right now. When your admin gives you one, it appears here.'),
      open.map((s) => h('div', { class: 'opencard', key: s.id }, h('div', { class: 'grow' }, h('h2', {}, s.title), h('p', { class: 'small' }, [s.startsAt ? 'Starts ' + when(s.startsAt) : 'No start time set', s.count + (s.count === 1 ? ' question ready' : ' questions ready'), !s.video && 'add your class video link in Settings'].filter(Boolean).join(', '))), h('button', { class: 'btn', onclick: () => copy(link(s.code), 'Student link copied') }, 'Copy student link'), h('a', { class: 'btn main', href: '#/class/' + s.id }, s.asked ? 'Continue class' : 'Open class')))),
    past.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Past classes'), h('ul', { class: 'list' }, past.map((s) => h('li', { key: s.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, s.title), h('span', { class: 'small' }, when(s.createdAt) + ', ' + s.students + (s.students === 1 ? ' student' : ' students'))), h('a', { class: 'btn', href: '#/results/' + s.id }, 'Results'))))));
}

/* ---------- team (master admin) ---------- */
function teamPage() {
  const door = (r) => location.origin + (r === 'teacher' ? '/teacher' : '/team');
  const text = (p) => 'Prelims Arena, ' + ROLE[p.role] + ' login\nOpen: ' + door(p.role) + '\nUser ID: ' + p.login + '\nPassword: ' + p.password;
  const add = async (e) => { e.preventDefault(); const f = new FormData(e.target), o = { name: f.get('name'), role: f.get('role'), login: f.get('login') }, r = await act('staffAdd', o); if (r) { newbie = { ...o, login: o.login.trim().toLowerCase(), password: r.password }; tform = null; scrollTo(0, 0); render(); } };
  const group = (role, none) => { const l = bank.staff.filter((x) => x.role === role); return h('section', { class: 'panel' }, h('h2', {}, role === 'teacher' ? 'Teachers' : 'Question team'), h('p', { class: 'small' }, role === 'teacher' ? 'They see only the live classes you assign to them.' : 'They upload, review and schedule questions. They cannot see students, access, live classes, posts, team or settings.'), !l.length ? h('p', { class: 'empty' }, none) : h('ul', { class: 'list' }, l.map((x) => h('li', { key: x.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, x.name), h('span', { class: 'small' }, 'User ID ' + x.login + ', ' + (x.lastSeen ? 'last signed in ' + when(x.lastSeen) : 'has not signed in yet'))), x.off && h('span', { class: 'tag badt' }, 'Login off'),
    sure('sr' + x.id, 'New password', 'Replace the old one?', async () => { const r = await act('staffReset', { staff: x.id }); if (r) { newbie = { ...x, password: r.password }; scrollTo(0, 0); render(); } }), h('button', { class: 'btn', onclick: () => act('staffOff', { staff: x.id, on: !x.off }) }, x.off ? 'Turn login on' : 'Turn login off'), sure('sd' + x.id, 'Remove', 'Remove ' + x.name + '?', () => act('staffDelete', { staff: x.id }), 'plainb'))))); };
  return h('main', { class: 'page', key: 'team' }, h('div', { class: 'chead' }, h('h1', {}, 'Team'), !tform && h('button', { class: 'btn main', onclick: () => { tform = { role: 'teacher' }; newbie = null; render(); } }, 'Add a person')),
    newbie && h('section', { class: 'panel newbie', key: 'nb' }, h('h2', {}, 'Login for ' + newbie.name), h('p', {}, 'Copy this now and send it to them privately. The password is not shown again.'), h('dl', { class: 'creds' }, [['Open', door(newbie.role)], ['User ID', newbie.login], ['Password', newbie.password]].map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])), h('div', { class: 'rowb' }, h('button', { class: 'btn main', onclick: () => copy(text(newbie), 'Login details copied') }, 'Copy login details'), h('button', { class: 'btn', onclick: () => { newbie = null; render(); } }, 'Done'))),
    tform && h('section', { class: 'panel', key: 'tf' }, h('h2', {}, 'Add a person'), h('form', { onsubmit: add }, h('div', { class: 'nums' }, h('label', {}, 'Name', h('input', { name: 'name', required: true, maxlength: 60, autocomplete: 'off' })), h('label', {}, 'Role', h('select', { name: 'role', value: tform.role }, h('option', { value: 'teacher' }, 'Teacher'), h('option', { value: 'editor' }, 'Question team'))), h('label', {}, 'User ID', h('input', { name: 'login', required: true, minlength: 3, maxlength: 30, autocomplete: 'off', autocapitalize: 'none', placeholder: 'ravi.polity' }))), h('p', { class: 'small' }, 'They sign in with this ID. A password is made for them in the next step.'), h('div', { class: 'rowb' }, h('button', { class: 'btn main' }, 'Create login'), h('button', { class: 'btn', type: 'button', onclick: () => { tform = null; render(); } }, 'Cancel')))),
    group('teacher', 'No teachers yet.'), group('editor', 'Nobody on the question team yet.'));
}

/* ---------- results ---------- */
function subjectSummary(qs) {
  const m = new Map();
  for (const r of qs) { const k = r.q.subject || 'Other', x = m.get(k) || { name: k, n: 0, right: 0, all: 0 }; x.n++; x.right += r.counts[r.q.correct]; x.all += r.counts.reduce((a, b) => a + b, 0); m.set(k, x); }
  return [...m.values()].map((x) => ({ ...x, acc: x.all ? Math.round((x.right / x.all) * 100) : 0 })).sort((a, b) => a.acc - b.acc);
}
function resultsPage(id) {
  if (!rep || rep.want !== id) { rep = { want: id }; fetch('/api/report/' + encodeURIComponent(id)).then(async (r) => { const b = await r.json(); rep = r.ok ? { want: id, ...b } : { want: id, error: b.error }; render(); }).catch(() => { rep = { want: id, error: 'Could not load results. Reload the page.' }; render(); }); }
  if (rep.error) return h('main', { class: 'page' }, h('p', { class: 'warn' }, rep.error));
  if (!rep.board) return h('main', { class: 'page' }, h('p', {}, 'Loading results…'));
  return h('main', { class: 'page', key: 'res' }, h('p', { class: 'small' }, h('a', { href: '#/class/' + id }, 'Open the control room')), h('div', { class: 'chead' }, h('h1', {}, rep.title + ' results'), boss() && h('a', { class: 'btn main', href: '/api/report/' + id + '.csv', download: true }, 'Download for Excel')),
    !rep.questions.length ? h('p', { class: 'empty' }, 'No answers have been shown yet. A question counts once you show its answer.') : [
      h('div', { class: 'scroll' }, h('table', { class: 'board' }, h('thead', {}, h('tr', {}, ['Rank', 'Name', 'Email', 'Score', 'Right', 'Wrong', 'Not answered'].map((x, i) => x === 'Email' && !boss() ? null : h('th', { class: i > 2 ? 'n' : '' }, x)))), h('tbody', {}, rep.board.map((x) => h('tr', {}, h('td', {}, x.rank), h('td', {}, /^[gt]/.test(x.id) ? h('a', { href: '#/student/' + x.id }, x.name) : x.name), boss() && h('td', {}, x.roll), [x.score, x.right, x.wrong, x.skipped].map((v) => h('td', { class: 'n' }, v))))))),
      questionStats(rep.questions)]);
}

/* ---------- students ---------- */
const load = (url, fn) => fetch(url).then(async (r) => { const b = await r.json(); if (!r.ok) throw new Error(b.error); fn(b); render(); }).catch((e) => { fn({ error: e.message === 'Failed to fetch' ? 'No connection. Reload the page.' : e.message }); render(); });
function studentsPage() {
  if (!studs) { studs = { wait: true }; load('/api/students', (b) => { studs = b; }); }
  if (studs.error) return h('main', { class: 'page' }, h('p', { class: 'warn' }, studs.error));
  const rows = (studs.students || []).filter((x) => !findU || (x.name + ' ' + x.email + ' ' + x.phone).toLowerCase().includes(findU)).sort((a, b) => (sortS === 'name' ? a.name.localeCompare(b.name) : (b[sortS] == null ? -1 : b[sortS]) - (a[sortS] == null ? -1 : a[sortS])));
  const th = (k, t, n) => h('th', { class: n ? 'n' : '' }, h('button', { class: 'thb' + (sortS === k ? ' on' : ''), onclick: () => { sortS = k; render(); } }, t));
  return h('main', { class: 'page', key: 'studs' }, h('div', { class: 'chead' }, h('h1', {}, 'Students'), h('a', { class: 'btn', href: '/api/students.csv', download: true }, 'Download for Excel')),
    studs.wait ? h('p', { class: 'small' }, 'Loading…') : !studs.students.length ? h('div', { class: 'blank' }, h('h2', {}, 'No students yet'), h('p', {}, 'Everyone who signs in on the student portal is saved here, with their results.')) : [
      h('input', { type: 'search', class: 'find', placeholder: 'Find by name, email or phone', 'aria-label': 'Find a student', oninput: (e) => { findU = e.target.value.toLowerCase(); render(); } }),
      h('p', { class: 'small' }, rows.length + ' of ' + studs.students.length + ' students'),
      h('div', { class: 'scroll' }, h('table', { class: 'board' }, h('thead', {}, h('tr', {}, th('name', 'Name'), h('th', {}, 'Phone'), th('tests', 'Daily tests', 1), th('classes', 'Live classes', 1), th('streak', 'Streak', 1), th('accuracy', 'Accuracy', 1), th('score', 'Score', 1), h('th', {}, 'Weakest subject'), th('lastSeen', 'Last seen'))),
        h('tbody', {}, rows.slice(0, 500).map((x) => h('tr', { key: x.id }, h('td', {}, h('a', { href: '#/student/' + x.id, class: 'ttl' }, x.name), x.blocked && h('span', { class: 'tag badt' }, 'Blocked'), h('span', { class: 'small blk' }, x.email)), h('td', {}, x.phone), h('td', { class: 'n' }, x.tests), h('td', { class: 'n' }, x.classes), h('td', { class: 'n' }, x.streak), h('td', { class: 'n' }, x.accuracy == null ? '' : x.accuracy + '%'), h('td', { class: 'n' }, x.score), h('td', {}, x.weak), h('td', {}, day(x.lastSeen))))))), rows.length > 500 && h('p', { class: 'small' }, 'Showing the first 500. Search to find others.')]);
}
function studentPage(id) {
  if (!stud || stud.want !== id) { stud = { want: id }; load('/api/students/' + encodeURIComponent(id), (b) => { stud = { want: id, ...b }; }); }
  if (stud.error) return h('main', { class: 'page' }, h('p', { class: 'warn' }, stud.error));
  if (!stud.me) return h('main', { class: 'page' }, h('p', { class: 'small' }, 'Loading…'));
  const u = stud.me;
  return h('main', { class: 'page', key: 'st' + id }, h('p', { class: 'small' }, h('a', { href: '#/students' }, 'All students')),
    h('div', { class: 'chead' }, avatar(u), h('div', { class: 'grow' }, h('h1', {}, u.name), h('span', { class: 'small' }, [u.email, u.phone, u.year && 'attempt ' + u.year, u.state, 'joined ' + day(u.createdAt)].filter(Boolean).join(', '))),
      h('button', { class: 'btn', onclick: async () => { if ((await act('blockUser', { student: id, on: !u.blocked })) !== undefined) { u.blocked = !u.blocked; toast(u.blocked ? u.name + ' can no longer sign in' : u.name + ' can sign in again'); render(); } } }, u.blocked ? 'Unblock' : 'Block'),
      sure('du' + id, 'Delete student', 'Erase for good?', async () => { if ((await act('deleteUser', { student: id })) !== undefined) { studs = null; location.hash = '#/students'; } })),
    u.blocked && h('p', { class: 'note' }, 'This student is blocked and cannot sign in or join classes.'), analysisView(stud, false));
}

/* ---------- settings ---------- */
function settingsPage() {
  const c = bank.conf, on = c.clientId || c.envClientId;
  const saveC = (conf, msg) => async (e) => { e.preventDefault(); const v = conf(new FormData(e.target)); if ((await act('saveConf', { conf: v })) !== undefined) toast(msg); };
  return h('main', { class: 'page slim', key: 'settings' }, h('h1', {}, 'Settings'),
    h('section', {}, h('div', { class: 'chead' }, h('h2', {}, 'Google sign-in'), h('span', { class: 'tag ' + (on ? 'good' : 'amb') }, on ? 'On' : 'Not set up')),
      h('p', {}, on ? 'Students sign in with their Google account.' : 'Until this is set up, students can enter any name and email, so anyone could pose as someone else. Set it up before your first real class.'),
      h('p', { class: 'small' }, 'In Google Cloud, use this exact address as the “Authorised JavaScript origin”:'), h('div', { class: 'rowb' }, h('code', {}, location.origin), h('button', { class: 'btn', onclick: () => copy(location.origin, 'Address copied') }, 'Copy')),
      h('form', { onsubmit: saveC((f) => ({ clientId: f.get('clientId') }), 'Google sign-in saved') }, h('label', {}, 'Google client ID', h('input', { name: 'clientId', value: c.clientId, autocomplete: 'off', placeholder: '1234567890-abc.apps.googleusercontent.com' })), h('button', { class: 'btn main' }, 'Save client ID'))),
    h('section', {}, h('h2', {}, 'Prelims Arena Plus'), h('p', { class: 'small' }, 'The name of your paid plan. Students without access see this message on a locked section.'), h('form', { onsubmit: saveC((f) => ({ sub: { text: f.get('text'), link: f.get('link'), button: f.get('button') } }), 'Saved') }, h('label', {}, 'Message', h('textarea', { name: 'text', rows: 3, maxlength: 600, value: c.sub.text, placeholder: 'What Prelims Arena Plus includes and what it costs' })), h('div', { class: 'nums' }, h('label', {}, 'Link', h('input', { name: 'link', value: c.sub.link, inputmode: 'url', placeholder: 'https://wa.me/91…' })), h('label', {}, 'Button text', h('input', { name: 'button', maxlength: 40, value: c.sub.button, placeholder: 'Get Prelims Arena Plus' }))), h('button', { class: 'btn main' }, 'Save message'))),
    h('section', {}, h('h2', {}, 'Subjects'), h('p', { class: 'small' }, 'One on each line. Student analysis is grouped by these.'), h('form', { onsubmit: saveC((f) => ({ subjects: f.get('subjects').split('\n') }), 'Subjects saved') }, h('textarea', { name: 'subjects', rows: 10, 'aria-label': 'Subjects', value: c.subjects.join('\n') }), h('button', { class: 'btn main' }, 'Save subjects'))),
    h('section', {}, h('h2', {}, 'Marks and time for new questions'), h('p', { class: 'small' }, 'Used when you upload a PDF. The Prelims pattern is 2 marks with 0.66 cut for a wrong answer.'), h('form', { onsubmit: saveC((f) => ({ defaults: { time: f.get('time'), marks: f.get('marks'), neg: f.get('neg') } }), 'Saved') }, h('div', { class: 'nums' }, [['time', 'Seconds'], ['marks', 'Marks if right'], ['neg', 'Marks cut if wrong']].map(([k, t]) => h('label', {}, t, h('input', { type: 'number', name: k, min: 0, step: 'any', required: true, value: c.defaults[k] })))), h('button', { class: 'btn main' }, 'Save'))),
    h('section', {}, h('h2', {}, 'Backup'), h('p', {}, 'One file with every test, question, class, result, student and team login, and the access list. It holds personal details, so keep it private.'), h('div', { class: 'rowb' }, h('a', { class: 'btn', href: '/api/backup', download: true }, 'Download backup'), h('label', { class: 'btn' }, 'Restore from a file', h('input', { type: 'file', accept: '.json', class: 'hide', onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const r = await fetch('/api/restore', { method: 'POST', body: f }), b = await r.json(); r.ok ? toast('Restored ' + b.sets + ' tests, ' + b.daily + ' daily tests and ' + b.sessions + ' classes') : toast(b.error, true); } })))));
}
