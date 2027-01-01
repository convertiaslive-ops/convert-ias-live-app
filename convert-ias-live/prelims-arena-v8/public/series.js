'use strict';
// Find a test, My Progress, Analytics and the report on one test.
const PAPER = { gs: 'GS Paper I', csat: 'CSAT Paper II' }, LEN = { short: 'Short test', half: 'Half-length', full: 'Full-length' };
const MAIN5 = ['Polity', 'Economy', 'History', 'Geography', 'Environment'], CSAT5 = ['Comprehension', 'Reasoning', 'Numeracy'];
const FT0 = { cov: '', st: '', q: '' };
let FT = { p: store.get('arena_paper') === 'csat' ? 'csat' : 'gs', for: '', keep: false, ...FT0 }, AN = { view: 'all', p: 'gs', cov: '', q: '' }, moreS = false, want = null;
const covName = (c) => (c === 'mixed' ? 'Mixed mocks' : c), n1 = (n) => (n == null ? '–' : (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '') + '%'), marks2 = (n) => String(Math.round(n * 100) / 100);
const mins = (ms) => (ms < 6e4 ? Math.round(ms / 1000) + ' sec' : Math.round(ms / 6e4) + ' min');
const pbar = (pc, cls) => h('div', { class: 'pb ' + (cls || '') }, h('i', { style: 'width:' + Math.max(0, Math.min(100, pc || 0)) + '%' }));
// The heading of a page. On a phone the page name is already in the bar at the top, so `mt` replaces it there.
const phead = (o) => h('div', { class: 'phead' + (o.mt === null && !o.right ? ' lap' : '') }, h('div', { class: 'grow' }, o.back && h('a', { class: 'crumb lap', href: o.back[0], 'data-nav': true }, '‹  ' + o.back[1]), h('h1', { class: o.mt === undefined ? '' : 'lap' }, o.t), o.sub && h('p', { class: 'sub1' + (o.mt === undefined ? '' : ' lap') }, o.sub), o.mt && [h('h1', { class: 'mob' }, o.mt), o.msub && h('p', { class: 'sub1 mob' }, o.msub)]), o.right);
const pick = (list, cur, set, cls) => h('div', { class: 'picks ' + (cls || ''), role: 'group' }, list.map(([k, t]) => h('button', { type: 'button', class: 'pk' + (cur === k ? ' on' : ''), 'aria-pressed': String(cur === k), onclick: () => { set(k); render(); } }, h('i', { class: 'dot', 'aria-hidden': 'true' }), h('span', {}, t))));
const papers2 = (cur, set) => pick(Object.entries(PAPER), cur, set);
const search = (o, ph, save) => h('label', { class: 'srch' }, svg(IC.find), h('input', { type: 'search', placeholder: ph, 'aria-label': ph, value: o.q, oninput: (e) => { o.q = e.target.value; render(); } }));
const pill = (t, c) => h('span', { class: 'pill ' + (c || '') }, t);
function covers(p, conf, rows) { // subjects offered as filters: the main ones first, the rest behind "More subjects"
  const here = new Set(rows.filter((r) => r.paper === p).map((r) => r.cov)), base = p === 'csat' ? CSAT5 : MAIN5, rest = [...new Set([...(p === 'csat' ? [] : conf || []), ...here])].filter((s) => s !== 'mixed' && !base.includes(s) && !/csat/i.test(s));
  return { base: base.map((s) => [s, s]).concat([['mixed', 'Mixed mocks']]), rest: rest.map((s) => [s, s]) };
}
const covPick = (o, C, all, cls, more, set) => { const open = moreS || C.rest.some(([k]) => k === o.cov); return [pick([['', all], ...C.base, ...(open ? C.rest : [])], o.cov, set, cls), C.rest.length > 0 && h('button', { type: 'button', class: 'txtb', 'aria-expanded': String(open), onclick: () => { moreS = !open; if (open && C.rest.some(([k]) => k === o.cov)) set(''); render(); } }, open ? 'Fewer subjects −' : more)]; };
const matches = (r, q) => !q.trim() || q.toLowerCase().trim().split(/\s+/).every((w) => [r.title, r.topic, r.ser, covName(r.cov), PAPER[r.paper], LEN[r.len]].join(' ').toLowerCase().includes(w));

/* ---------- a list of tests: a table on a laptop, cards on a phone ---------- */
const STP = { done: ['✓ Completed', 'ok'], going: ['In progress', 'amb'], new: ['Not attempted', 'grey'] }, CTA = { done: 'View result', going: 'Resume test', new: 'Start test' };
function testRow(t, named) {
  const daily = t.kind === 'daily', st = !t.out ? ['Opens ' + new Date(t.opens).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), 'grey'] : t.locked ? [[svg(IC.lock, 'sm'), 'Locked'], ''] : STP[t.state], quiz = (s) => (daily ? s.replace('test', 'quiz') : s);
  return h('div', { class: 'ttr', key: t.date }, h('div', { class: 'c-t' }, h('b', {}, t.title), h('span', {}, [daily ? '' : t.topic || covName(t.cov), named === true && t.ser, !daily && t.free && 'Free'].filter(Boolean).join(' · '))),
    h('div', { class: 'c-l' + (daily ? ' plainl' : '') }, h('b', {}, daily ? nice(t.date) : LEN[t.len]), h('span', { class: 'lap' }, t.mins ? t.mins + ' min' : 'No time limit')), h('div', { class: 'c-q' }, t.n, h('span', { class: 'mob' }, ' Qs' + (t.mins ? ' · ' + t.mins + ' min' : ''))),
    h('div', { class: 'c-s' }, pill(st[0], st[1])), h('div', { class: 'c-a' }, t.out && h('a', { class: 'btn act', href: '/test/' + t.date, 'data-nav': true }, t.locked ? 'Unlock' : quiz(CTA[t.state]))));
}
const table = (heads, rows, cls) => h('div', { class: 'tt ' + (cls || '') }, h('div', { class: 'tth lap', 'aria-hidden': 'true' }, heads.map((x) => h('span', {}, x))), rows);

/* ---------- Prelims Test Series: find a test ---------- */
function liveBlock(kind, recs) { // LIVE is a label on a session inside the daily quizzes or the series, not a separate product
  const up = (Array.isArray(open) ? open : []).filter((c) => !!c.free === (kind === 'daily'));
  const row = (key, tag, tone, t, s, href, cta, main) => h('div', { class: 'lrow', key }, pill(tag, tone), h('div', { class: 'grow' }, h('b', {}, t), h('span', {}, s)), h('a', { class: 'btn' + (main ? ' main' : ' act'), href, 'data-nav': true }, cta));
  const miss = (recs || []).filter((x) => x.state !== 'done').slice(0, 2);
  return up.length + miss.length ? h('section', { class: 'lives', key: 'lb' }, up.map((c) => row(c.code, 'LIVE', 'hot', c.title, c.live ? 'On now with your teacher' : c.soon ? 'Open now. Starts shortly' : when(c.startsAt), '/c/' + c.code, c.locked ? 'Unlock' : c.live || c.soon ? 'Join now' : 'Open', !c.locked && (c.live || c.soon))), miss.map((x) => row(x.id, 'Recording', '', x.title, day(x.at) + ' · ' + nTests(x.n, 'question'), '/replay/' + x.id, x.locked ? 'Unlock' : x.state === 'going' ? 'Continue' : 'Watch and solve')), h('a', { class: 'txtb', href: '/live', 'data-nav': true }, 'All live sessions and recordings')) : null;
}
const setPaper = (p) => { FT.p = p; FT.cov = ''; store.set('arena_paper', p); };
function planBar(d) {
  const x = d.series; if (x.have) return null; const s = d.sub || {}, link = x.link || s.link, free = d.tests.some((t) => t.free && t.out);
  return h('section', { class: 'plan', key: 'plan' }, svg(IC.lock), h('div', { class: 'grow' }, h('b', {}, 'You have not subscribed to this test series'), h('span', {}, [free && 'Tests marked Free are open to you.', !link && 'To get the full series, contact Convert IAS. You are signed in as ' + d.email + '.'].filter(Boolean).join(' ') || 'Subscribe to open every test in it.')), link && h('a', { class: 'btn main', href: link, target: '_blank', rel: 'noopener' }, x.link ? 'Subscribe' : s.button || 'Subscribe'));
}
function seriesPage(d) { // every test series: GS or CSAT first, then the student's own series, then the others
  const L = d.series.filter((x) => x.paper === FT.p || x.paper === 'both'), have = L.filter((x) => x.have), rest = L.filter((x) => !x.have), P = FT.p === 'csat' ? 'CSAT' : 'GS';
  const card = (x) => { const pc = x.n ? Math.round((x.done / x.n) * 100) : 0, all = !x.have && x.n > 0 && x.free === x.n; return h('a', { class: 'scard' + (x.have ? ' own' : ''), key: x.id, href: '/series/' + x.id, 'data-nav': true }, h('div', { class: 'sctop' }, h('h3', {}, x.name), x.have ? pill('Subscribed', 'ok') : all ? pill('Free', 'ok') : pill([svg(IC.lock, 'sm'), 'Locked'], 'grey')), x.about && h('p', { class: 'scabout' }, x.about),
    h('p', { class: 'hint' }, [x.n ? nTests(x.n) : 'First test coming soon', x.paper === 'both' && 'GS and CSAT', !x.have && !all && x.free > 0 && nTests(x.free) + ' free', x.next && 'Next opens ' + new Date(x.next.opens).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')),
    (x.have || x.done > 0) && x.n > 0 && h('div', { class: 'scprog' }, pbar(pc), h('span', {}, x.done + ' of ' + x.n + ' completed')), h('span', { class: 'scgo' }, x.have || all ? (x.going ? 'Continue' : 'Open test series') : 'View test series', h('span', { class: 'arr', 'aria-hidden': 'true' }, '→'))); };
  return [phead({ back: ['/', 'Home'], t: 'Prelims Test Series', sub: 'Choose GS or CSAT, then open a test series.', mt: null, right: null }),
    h('div', { class: 'gsbar', key: 'gs' }, h('div', { class: 'tabs2 big', role: 'tablist' }, Object.entries(PAPER).map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(FT.p === k), class: FT.p === k ? 'on' : '', onclick: () => { setPaper(k); render(); } }, t))), h('a', { class: 'btn act prg', href: '/progress', 'data-nav': true }, svg(IC.bars, 'sm'), 'My Progress')), liveBlock('series', d.recs),
    have.length > 0 && [h('div', { class: 'spread sec' }, h('h2', {}, 'Your test series'), have.length > 1 && h('a', { class: 'txtb', href: '/series/all', 'data-nav': true }, 'See all my tests')), h('div', { class: 'scards', key: 'own' }, have.map(card))],
    rest.length > 0 && [h('h2', { class: 'sec' }, have.length ? 'Other test series' : P + ' test series'), h('div', { class: 'scards', key: 'rest' }, rest.map(card))],
    !L.length && h('div', { class: 'box none' }, h('b', {}, 'No ' + P + ' test series yet'), h('p', { class: 'hint' }, d.series.length ? 'Choose ' + (P === 'GS' ? 'CSAT' : 'GS') + ' above to see the other series.' : 'New test series appear here as soon as they are launched.'))];
}
function findTest(d) { // one series: find a test in it
  const x = d.series, both = x.paper === 'both'; if (FT.for !== x.id) { if (!FT.keep) Object.assign(FT, FT0); FT.for = x.id; } FT.keep = false; const p = both ? FT.p : x.paper;
  const P = d.tests.filter((t) => t.paper === p), base = P.filter((t) => (!FT.cov || t.cov === FT.cov) && matches(t, FT.q)), out = base.filter((t) => t.out), done = out.filter((t) => t.state === 'done').length, pc = out.length ? Math.round((done / out.length) * 100) : 0;
  const show = base.filter((t) => !FT.st || (FT.st === 'left' ? t.out && t.state !== 'done' : t.out && t.state === FT.st)), C = covers(p, d.subjects, d.tests), title = FT.cov ? (FT.cov === 'mixed' ? 'Mixed mocks' : FT.cov + ' tests') : 'All ' + (p === 'csat' ? 'CSAT' : 'GS') + ' tests', any = FT.cov || FT.st || FT.q;
  const clear = () => h('button', { type: 'button', class: 'txtb', disabled: !any, onclick: () => { Object.assign(FT, FT0); render(); } }, 'Clear all');
  return [phead({ back: ['/series', 'All test series'], t: x.name, sub: x.about || 'Find a test by subject or topic.', mt: 'Find a test', msub: 'Choose a subject or topic.', right: h('a', { class: 'btn act prg', href: '/progress', 'data-nav': true }, svg(IC.bars, 'sm'), 'My Progress') }),
    search(FT, 'Search subjects, topics or tests'), planBar(d),
    h('div', { class: 'find2', key: 'find' }, h('aside', { class: 'filt' }, h('div', { class: 'fh lap' }, h('h2', {}, 'Filters'), clear()), both && [h('h3', { class: 'fl' }, 'Paper'), pick(Object.entries(PAPER), p, setPaper, 'rad'), h('hr', { class: 'lap' })], h('div', { class: 'fh' }, h('h3', { class: 'fl' }, 'Subject / coverage'), h('span', { class: 'mob' }, clear())), covPick(FT, C, [h('span', { class: 'mob' }, 'All'), h('span', { class: 'lap' }, 'All subjects')], 'rad', 'More subjects +', (k) => { FT.cov = k; })),
      h('div', { class: 'fmain' }, h('h2', { class: 'g-h' }, title), h('select', { class: 'g-s', 'aria-label': 'Status', value: FT.st, onchange: (e) => { FT.st = e.target.value; render(); } }, [['', 'All statuses'], ['new', 'Not attempted'], ['going', 'In progress'], ['done', 'Completed'], ['left', 'All pending']].map(([k, t]) => h('option', { value: k }, t))),
        h('section', { class: 'box prog1' }, h('div', { class: 'spread' }, h('b', {}, done + ' of ' + nTests(out.length) + ' completed'), h('b', { class: 'pen' }, pc + '%')), pbar(pc)),
        show.length ? table(['Test', 'Length', 'Questions', 'Status', 'Action'], show.map((t) => testRow(t, x.id === 'all'))) : h('div', { class: 'box none' }, h('b', {}, any && P.length ? 'No tests match' : 'No ' + PAPER[p] + ' tests here yet'), h('p', { class: 'hint' }, any && P.length ? 'Change a filter, or clear them all.' : 'New tests appear here as soon as they are released.')),
        show.length > 0 && h('p', { class: 'hint' }, 'Showing ' + show.length + ' of ' + nTests(base.length))))];
}
function quizPage(d) {
  const today = d.tests[0] && d.tests[0].date === istToday() ? d.tests[0] : null, rest = d.tests.filter((t) => t !== today);
  return [phead({ back: ['/', 'Home'], t: 'Daily Current Affairs Test', sub: 'A short current affairs quiz every day, free for everyone.', mt: 'Choose a quiz', msub: 'A short current affairs quiz every day.' }), liveBlock('daily', d.recs),
    h('h2', { class: 'sec' }, 'Today’s quiz'), today ? h('section', { class: 'box today', key: 'td' }, h('div', { class: 'grow' }, h('b', { class: 'big1' }, today.title), h('span', { class: 'hint' }, [nTests(today.n, 'question'), today.mins && today.mins + ' min in test mode', today.state === 'done' ? 'You scored ' + marks2(today.score) + ' of ' + today.max : today.state === 'going' && today.answered + ' answered so far'].filter(Boolean).join(' · '))), pill(...STP[today.state]), h('a', { class: 'btn ' + (today.state === 'done' ? 'act' : 'main'), href: '/test/' + today.date, 'data-nav': true }, CTA[today.state].replace('test', 'quiz'))) : h('section', { class: 'box none' }, h('b', {}, 'Not released yet'), h('p', { class: 'hint' }, rest.length ? 'You can take any earlier quiz below.' : 'The first quiz will appear here on its day.')),
    rest.length > 0 && [h('h2', { class: 'sec' }, 'Previous quizzes'), table(['Quiz', 'Date', 'Questions', 'Status', 'Action'], rest.map((t) => testRow(t)))]];
}

/* ---------- My Progress: what is done and what is left. How well it went is in Analytics ---------- */
function progressPage(d) {
  const set = setPaper;
  return [phead({ back: ['/series', 'Prelims Test Series'], t: 'My Progress', sub: 'All your completed and remaining tests, subject by subject.', mt: 'Prelims Test Series', msub: 'Track what you have completed.', right: h('div', { class: 'lap' }, papers2(FT.p, set)) }), h('div', { class: 'mob' }, papers2(FT.p, set)), progBody(d.tests, FT.p)];
}
function progBody(tests, p) { // shown on its own page and as a tab in Analytics
  const T1 = tests.filter((t) => t.out && !t.locked && t.paper === p), done = (l) => l.filter((t) => t.state === 'done').length, n = T1.length, k = done(T1), pc = (a, b) => (b ? Math.round((a / b) * 100) : 0), order = p === 'csat' ? CSAT5 : MAIN5;
  const by = [...new Set(T1.map((t) => t.cov))].sort((a, b) => (a === 'mixed') - (b === 'mixed') || (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b)).map((c) => { const l = T1.filter((t) => t.cov === c); return { c, n: l.length, k: done(l) }; });
  const see = (c) => () => { Object.assign(FT, FT0, { cov: c, st: 'left', keep: true, for: '' }); setPaper(p); FT.cov = c; go('/series/all'); };
  return [
    h('section', { class: 'box lap', key: 'pl' }, h('div', { class: 'four' }, [[n, 'Total tests', ''], [k, 'Completed', 'good'], [n - k, 'Remaining', ''], [pc(k, n) + '%', 'Completion', 'pen']].map(([v, l, c]) => h('div', { class: 'stat' }, h('b', { class: c }, v), h('span', {}, l)))), pbar(pc(k, n))),
    h('section', { class: 'box mob', key: 'pm' }, h('h3', { class: 'fl' }, 'Overall completion'), h('div', { class: 'done1' }, h('b', {}, k + ' / ' + n), h('span', { class: 'pen' }, pc(k, n) + '% completed')), h('p', { class: 'hint' }, nTests(n - k) + ' remaining'), pbar(pc(k, n))),
    h('h2', { class: 'sec' }, 'Progress by subject'),
    by.length ? h('div', { class: 'tt sub2' }, h('div', { class: 'tth lap', 'aria-hidden': 'true' }, ['Subject', 'Completed', 'Total', 'Remaining', 'Progress', ''].map((x) => h('span', {}, x))), by.map((x) => h('button', { class: 'ttr', key: x.c, onclick: see(x.c), 'aria-label': covName(x.c) + ', ' + x.k + ' of ' + x.n + ' completed. Open pending tests' }, h('b', { class: 's-n' }, covName(x.c)), h('b', { class: 'good s-k lap' }, x.k), h('span', { class: 's-t lap' }, x.n), h('b', { class: 's-r lap' }, x.n - x.k), h('span', { class: 's-m mob' }, x.n - x.k + ' remaining'), h('b', { class: 's-d good mob' }, x.k + '/' + x.n + ' done'), h('div', { class: 's-b' }, pbar(pc(x.k, x.n)), h('span', { class: 'lap' }, pc(x.k, x.n) + '%')), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')))) : h('div', { class: 'box none' }, h('b', {}, 'No ' + PAPER[p] + ' tests yet'), h('p', { class: 'hint' }, 'They will be counted here as they are released.')),
    by.length > 0 && h('p', { class: 'hint' }, 'Tap a subject to see its pending tests. Only tests open to you are counted, each once.')];
}

/* ---------- Analytics ---------- */
const statBox = (v, l, c) => h('div', { class: 'box stat' }, h('b', { class: c || '' }, v), h('span', {}, l));
const tabs2 = () => h('div', { class: 'tabs2', role: 'tablist' }, [['all', 'Overall'], ['test', 'Test-wise'], ['prog', 'My Progress']].map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(AN.view === k), class: AN.view === k ? 'on' : '', onclick: () => { AN.view = k; render(); } }, t, k !== 'prog' && h('span', { class: 'lap' }, '\u00a0Analytics'))));
function analyticsPage(d) {
  const set = (o) => { Object.assign(AN, o); load(true); }, rows = d.rows, fine = d.paper === AN.p;
  const top = [phead({ t: 'Analytics', sub: AN.view === 'all' ? 'Understand where you stand and what to improve.' : AN.view === 'prog' ? 'Your completed and remaining tests in the Prelims Test Series.' : 'Review the performance of any completed test.', mt: null }), h('div', { class: 'anbar' }, tabs2(), papers2(AN.p, (k) => set({ p: k, cov: '' })))];
  if (!fine) return [...top, h('p', { class: 'hint' }, 'Loading…')];
  if (AN.view === 'prog') return [...top, progBody(d.prog, AN.p)];
  if (!rows.length) return [...top, h('div', { class: 'box none' }, h('b', {}, 'No completed ' + PAPER[AN.p] + ' tests yet'), h('p', { class: 'hint' }, 'Finish a daily quiz or a test from the series. Your analytics build up here.'), h('div', { class: 'acts' }, h('a', { class: 'btn main', href: '/series', 'data-nav': true }, 'Find a test'), h('a', { class: 'btn act', href: '/daily', 'data-nav': true }, 'Daily quizzes')))];
  if (AN.view === 'test') {
    const l = rows.filter((r) => matches(r, AN.q)), acc = (r) => (r.right + r.wrong ? n1((r.right / (r.right + r.wrong)) * 100) : '–');
    return [...top, search(AN, 'Search completed tests'), h('div', { class: 'spread sec' }, h('h2', {}, 'Completed tests'), h('span', { class: 'hint' }, nTests(l.length))),
      l.length ? h('div', { class: 'tt an1' }, h('div', { class: 'tth lap', 'aria-hidden': 'true' }, ['Test', 'Net score', 'Accuracy', 'Rank', 'Action'].map((x) => h('span', {}, x))), l.map((r) => h('a', { class: 'ttr', key: r.id, href: '/analytics/' + r.id, 'data-nav': true }, h('div', { class: 'c-t' }, h('b', {}, r.title), h('span', {}, [r.rec ? 'Recording' : r.src === 'live' ? 'Live session' : r.src === 'daily' ? 'Daily quiz' : r.cov === 'mixed' ? 'Mixed mock' : LEN[r.len], nTests(r.n, 'Q'), PAPER[r.paper], day(r.at)].join(' · '))), h('div', { class: 'c-n' }, h('b', {}, marks2(r.score) + ' / ' + r.max), h('span', { class: 'mob' }, 'Net score')), h('div', { class: 'c-c lap' }, acc(r)), h('div', { class: 'c-r lap' }, r.rank ? r.rank + ' / ' + r.of : 'Not ranked'), h('div', { class: 'c-s mob' }, pill('✓ Completed', 'ok')), h('div', { class: 'c-a' }, h('span', { class: 'btn act' }, 'View analytics', h('span', { 'aria-hidden': 'true', class: 'arr' }, '→')))))) : h('div', { class: 'box none' }, h('b', {}, 'No completed test matches'), h('p', { class: 'hint' }, 'Search by subject, topic or test name.'))];
  }
  const l = rows.filter((r) => (!AN.cov || r.cov === AN.cov)), sum = (L, f) => L.reduce((n, r) => n + f(r), 0), att = (r) => r.right + r.wrong, rate = (a, b) => (b ? (a / b) * 100 : null);
  const m = l.filter((r) => r.med), ma = m.filter((r) => r.med.acc != null), you = { acc: rate(sum(ma, (r) => r.right), sum(ma, att)), net: rate(sum(m, (r) => r.score), sum(m, (r) => r.max)) }, peer = { acc: rate(sum(ma, (r) => (r.med.acc / 100) * att(r)), sum(ma, att)), net: rate(sum(m, (r) => r.med.score), sum(m, (r) => r.max)) };
  const C = covers(AN.p, d.subjects, rows), name = AN.cov ? covName(AN.cov) : 'Overall';
  const G = d.detail.conf.guess || { right: 0, wrong: 0 }, stats = [statBox(l.length, 'Tests completed'), statBox(n1(rate(sum(l, (r) => r.right), sum(l, att))), 'Accuracy'), statBox(n1(rate(sum(l, (r) => r.score), sum(l, (r) => r.max))), 'Net score %', 'pen'), statBox(n1(rate(sum(l, att), sum(l, (r) => att(r) + r.skipped))), 'Attempt rate'), statBox(G.right + G.wrong ? n1(rate(G.right, G.right + G.wrong)) : '–', 'Guesses that were right')];
  return [...top, h('section', { class: 'box anf' }, h('h3', { class: 'fl' }, 'Subject / coverage'), h('div', { class: 'covr' }, covPick(AN, C, 'All', '', 'More subjects +', (k) => set({ cov: k })))),
    h('div', { class: 'spread sec' }, h('h2', {}, name + ' performance'), h('span', { class: 'hint' }, 'First attempts only')),
    !l.length ? h('div', { class: 'box none' }, h('b', {}, 'No completed ' + covName(AN.cov) + ' tests yet'), h('p', { class: 'hint' }, 'Choose another subject, or All.')) : [h('div', { class: 'stats five' }, stats),
      h('div', { class: 'two3' }, h('section', { class: 'box' }, h('h3', { class: 'h3b' }, 'Performance trend'), h('p', { class: 'hint' }, 'Net score %, recent matching tests'), trend(l.slice(0, 6).reverse())),
        h('section', { class: 'box cmpb' }, h('h3', { class: 'h3b' }, 'You vs matched cohort'), h('p', { class: 'hint' }, m.length === l.length ? 'Same tests, weighted the same way' : m.length ? 'On the ' + nTests(m.length) + ' that enough students have taken' : 'Same tests, weighted the same way'), m.length ? compare([['Accuracy', n1(you.acc), n1(peer.acc)], ['Net score %', n1(you.net), n1(peer.net)]], 'Peer benchmark') : h('p', {}, 'This appears once at least three students have taken the same tests.'), h('button', { class: 'soft', onclick: () => { AN.view = 'test'; scrollTo(0, 0); render(); } }, 'Select any individual test to view exact rank and percentile.'))),
      analysisView(d.detail, true, true)],
    h('p', { class: 'hint foot' }, 'Accuracy = correct ÷ attempted. Net score % = net marks ÷ maximum marks. The peer benchmark is the middle student on each of the same tests. Completed and remaining tests are under My Progress.')];
}
const compare = (rows, peer) => h('table', { class: 'cmp' }, h('thead', {}, h('tr', {}, h('th', {}, h('span', { class: 'hide' }, 'Measure')), h('th', { class: 'pen' }, 'You'), h('th', {}, peer))), h('tbody', {}, rows.map(([l, a, b]) => h('tr', {}, h('td', {}, l), h('td', {}, h('b', { class: 'pen' }, a)), h('td', {}, b)))));
function trend(l) { // net score % on each test, and the middle student on the same test
  const W = 560, H = 210, L = 58, R = 14, x = (i) => (l.length === 1 ? (L + W - R) / 2 : L + 22 + (i * (W - L - R - 44)) / (l.length - 1)), y = (v) => 14 + (1 - Math.max(0, Math.min(100, v)) / 100) * (H - 48), me = l.map((r) => (r.score / r.max) * 100), pe = l.map((r) => (r.med ? (r.med.score / r.max) * 100 : null)), S = (t, a, ...k) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const [n, v] of Object.entries(a)) e.setAttribute(n, v); e.append(...k); return e; };
  const line = (v, c) => { const out = []; for (let i = 1; i < v.length; i++) if (v[i] != null && v[i - 1] != null) out.push(S('line', { class: 'ln ' + c, x1: x(i - 1), y1: y(v[i - 1]), x2: x(i), y2: y(v[i]) })); v.forEach((n, i) => { if (n != null) out.push(S('circle', { class: 'pt1 ' + c, cx: x(i), cy: y(n), r: 5 }, S('title', {}, l[i].title + ': ' + (c === 'me' ? 'you ' : 'peers ') + n1(n)))); }); return out; };
  const g = S('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Net score by test: ' + l.map((r, i) => r.title + ' ' + n1(me[i])).join(', ') }, ...[100, 50, 0].flatMap((v) => [S('line', { class: 'gr', x1: L, x2: W - R, y1: y(v), y2: y(v) }), S('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, v + '%')]), ...line(pe, 'pe'), ...line(me, 'me'), ...l.map((r, i) => S('text', { x: x(i), y: H - 8, 'text-anchor': 'middle' }, new Date(r.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))));
  return h('div', { class: 'chart', raw: 'tr' + l.map((r, i) => r.id + me[i] + '/' + pe[i]).join() }, g, h('div', { class: 'leg' }, h('span', {}, h('i'), 'You'), pe.some((v) => v != null) && h('span', {}, h('i', { class: 'pe' }), 'Matched peer benchmark')));
}

/* ---------- the report on one test: after submitting, and from Test-wise Analytics ---------- */
const kindName = (r) => (r.src === 'live' ? (r.rec ? 'Recording' : 'Live session') : r.src === 'daily' ? 'Daily quiz' : LEN[r.len]);
function groupTable(title, first, rows, coh) {
  return [h('div', { class: 'spread sec' }, h('h2', {}, title), coh && h('div', { class: 'leg' }, h('span', {}, h('i'), 'You'), h('span', {}, h('i', { class: 'pe' }), 'Cohort median'))),
    h('div', { class: 'tt grp' + (coh ? '' : ' solo1') }, h('div', { class: 'tth lap', 'aria-hidden': 'true' }, [first, 'Correct / attempted', 'Skipped', 'Accuracy' + (coh ? ' comparison' : ''), coh ? 'You / cohort' : 'Accuracy'].map((x) => h('span', {}, x))), rows.map((g) => { const low = g.coh != null && g.acc != null && g.acc < g.coh, w = (v) => (v == null ? '–' : Math.round(v) + '%'); return h('div', { class: 'ttr', key: g.name }, h('div', { class: 'c-t' }, h('b', {}, g.name), h('span', { class: 'mob' }, g.right + '/' + g.attempted + ' correct · ' + g.skipped + ' skipped')), h('span', { class: 'lap' }, g.right + ' / ' + g.attempted), h('span', { class: 'lap' }, g.skipped), h('div', { class: 'cb lap' }, pbar(g.acc), coh && pbar(g.coh, 'pe')), h('b', { class: low ? 'bad' : 'pen' }, w(g.acc) + (coh ? ' / ' + w(g.coh) : ''))); }))];
}
function reportView(r, look) { // look(i): open the solutions at a question
  const f = r.focus, solo = r.of < 3;
  return [h('div', { class: 'stats' }, statBox(marks2(r.score) + ' / ' + r.max, 'Net score'), statBox(n1(r.acc), 'Accuracy'), statBox(r.rank ? r.rank + ' / ' + r.of : '–', r.rank ? 'Rank' : r.rec ? 'Rank. Recordings are not ranked' : 'Rank. Only same-day quizzes are ranked'), statBox(r.pct == null ? '–' : r.pct.toFixed(1), 'Percentile', 'pen')),
    h('div', { class: 'two3' }, h('section', { class: 'box four cnt' }, [[r.right, 'Correct', 'good'], [r.wrong, 'Wrong', 'bad'], [r.skipped, 'Skipped', 'mut'], [mins(r.ms), 'Time', '']].map(([v, l, c]) => h('div', { class: 'stat' }, h('b', { class: c }, v), h('span', {}, l)))),
      h('section', { class: 'box' }, h('h3', { class: 'h3b' }, 'You vs cohort median'), solo ? h('p', { class: 'hint' }, 'This appears once at least three students have taken this test.') : compare([['Score', marks2(r.score), marks2(r.med.score)], ['Accuracy', n1(r.acc), n1(r.med.acc)], ['Time taken', mins(r.ms), mins(r.med.ms || 0)]], 'Cohort median'))),
    r.groups.length > 0 && groupTable(r.by === 'topic' ? 'Topic-wise performance' : 'Subject-wise performance', r.by === 'topic' ? 'Topic' : 'Subject', r.groups, !solo), r.kinds.length > 0 && groupTable('Static and current affairs', 'Type', r.kinds, !solo),
    f && h('button', { class: 'soft', onclick: () => look(f.i) }, 'Focus next: ' + f.name + '. ' + [f.wrong && f.wrong + ' wrong', f.skipped && f.skipped + ' skipped', f.below && 'below cohort median'].filter(Boolean).join(', ') + '. ', h('u', {}, 'Review mistakes'))];
}
const reportHead = (r, back) => phead({ back, t: r.title, sub: [PAPER[r.paper], kindName(r), nTests(r.n, 'question'), r.rec ? 'Watched later' : 'First attempt'].join(' · '), right: h('div', { class: 'rstat' }, pill('✓ Completed', 'ok'), h('span', { class: 'hint' }, r.of + (r.of === 1 ? ' participant' : ' participants'))) });
function reportPage(r) {
  const look = (i) => { if (r.src === 'live') return go((r.rec ? '/replay/' : '/review/') + r.id); want = { id: r.id, i }; go('/test/' + r.id); };
  return [reportHead(r, ['/analytics', 'Back to completed tests']), reportView(r, look), h('div', { class: 'acts' }, h('button', { class: 'btn main', onclick: () => look(0) }, 'Go through the solutions')), h('p', { class: 'hint foot' }, 'First attempts on the same test. Accuracy = correct ÷ attempted.')];
}
