'use strict';
// Small shared toolkit: element builder, in-place redraw, maths text, live connection, timer ticks.
const LET = 'ABCDEF';

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  el._on = [];
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) { el[k] = v; el._on.push(k); }
    else if (k === 'value' || k === 'checked') el['_' + k] = v;
    else if (k === 'raw') el._raw = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(9)) if (kid != null && kid !== false && kid !== '') el.append(kid.nodeType ? kid : String(kid));
  if ('_value' in el) el.value = el._value;
  if ('_checked' in el) el.checked = el._checked;
  return el;
}
// Redraw without replacing elements, so a click or half-typed text is never lost
// when answers stream in.
function morph(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || (a.nodeType === 1 && (a.getAttribute('key') !== b.getAttribute('key') || a._raw !== b._raw))) { a.replaceWith(b); return; }
  if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(name === 'style' && a._drag) && !(a.nodeName === 'DETAILS' && name === 'open')) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  for (const k of a._on || []) if (!(b._on || []).includes(k)) a[k] = null;
  for (const k of b._on || []) a[k] = b[k];
  a._on = b._on;
  if (a._raw === undefined) {
    const A = [...a.childNodes], B = [...b.childNodes];
    for (let i = 0; i < B.length; i++) if (A[i]) morph(A[i], B[i]); else a.append(B[i]);
    for (let i = B.length; i < A.length; i++) A[i].remove();
  }
  if ('_value' in b && document.activeElement !== a && (a._value !== b._value || a.nodeName === 'SELECT')) a.value = b._value;
  if ('_value' in b) a._value = b._value;
  if ('_checked' in b) a.checked = b._checked;
}
function draw(root, ...kids) {
  const next = root.cloneNode(false);
  next.append(...kids.flat(9).filter(Boolean));
  morph(root, next);
  clock.tick();
}

// Text with $maths$, $$display maths$$, **bold** and [i]italic[/i]. Text is never treated as HTML.
function inline(el, text) {
  const re = /\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)|\*\*(?!\s)([\s\S]+?)(?<!\s)\*\*(?!\*)|\[i\]([\s\S]+?)\[\/i\]/g;
  let i = 0, m;
  while ((m = re.exec(text))) {
    el.append(text.slice(i, m.index).replace(m[1] ? /\n$/ : /^$/, ''));
    if (m[3] || m[4]) el.append(inline(document.createElement(m[3] ? 'b' : 'i'), m[3] || m[4]));
    else {
      const s = document.createElement('span');
      try { katex.render(m[1] || m[2], s, { displayMode: !!m[1], throwOnError: false, trust: false, maxSize: 20, maxExpand: 200 }); } catch { s.textContent = m[0]; }
      el.append(s);
    }
    i = re.lastIndex;
    if (m[1] && text[i] === '\n') i++;
  }
  el.append(text.slice(i));
  return el;
}
const rich = (text, cls) => inline(h('div', { class: 'rich ' + (cls || ''), raw: text || '' }), text || '');
const unmark = (t) => (t || '').replace(/\*\*(?!\s)([\s\S]+?)(?<!\s)\*\*/g, '$1').replace(/\[\/?i\]/g, '').replace(/\u2003/g, '');

// Lays a longer text out as the paper had it: paragraphs, bullets, indents and simple tables.
const POINT = /^(\u2003*)((?:[•●▪■◦➢✓❖–-]|\(?(?:\d{1,2}|[a-zA-Z]|[ivx]{1,4}|[IVX]{1,4})[.)])\s+)(?=\S)(?![A-Z]\.)/;
function layout(text, cls, strong) { // strong(line, i, lines) says whether a line is set in bold
  const el = h('div', { class: 'rich flow ' + (cls || ''), raw: (strong ? 'q' : 's') + (text || '') }), L = (text || '').split(/(\$\$[\s\S]+?\$\$)|\n/).filter((x) => x !== undefined), cells = (x) => (x.includes('   ') ? x.split(/ {3,}|\t+/).map((c) => c.trim()).filter(Boolean) : []);
  for (let i = 0; i < L.length; i++) {
    const x = L[i], n = cells(x).length; if (!x.trim()) { if (el.lastChild) el.lastChild.classList.add('gap'); continue; }
    let j = i; if (n > 1) while (j < L.length && cells(L[j]).length === n) j++;
    if (j - i > 1) { el.append(h('div', { class: 'tblw' }, h('table', { class: 'tbl' }, h('tbody', {}, L.slice(i, j).map((r, k) => h('tr', {}, cells(r).map((c) => inline(document.createElement(k ? 'td' : 'th'), c)))))))); i = j - 1; continue; }
    const m = POINT.exec(x), p = h('div', { class: (m ? 'pt' : '') + (strong && strong(x, i, L) ? ' dir' : '') || null });
    if (m) { p.style.marginLeft = m[1].length * 1.4 + 'em'; const r = x.slice(m[0].length); p.append(h('span', { class: 'mk' }, m[2].trim()), inline(h('span', { class: 'grow' }), r)); } else inline(p, x);
    el.append(p);
  }
  return el;
}
const solve = (text) => layout(text, 'doc');

// A question: the instruction ("Consider the following statements…", "Which of the above…") stands out; statements stay regular.
const ITEM = /^\s*(?:\(?\d{1,2}\s*[.)]|\(?[ivxIVX]{1,4}\s*[.)]|[A-Fa-f]\s*[.)]\s|\([a-fA-F]\)|[•●▪■◦➢✓❖–-]\s|(?:statement|assertion|reason|pair)\b\s*[-–]?\s*\(?(?:[IVX]{1,4}|\d|[AR])?\)?\s*[:.\-–]|\(?[AR]\)?\s*:|list\s*[-–]?\s*(?:I|1)\b)/i;
const ASK = /\?\s*$|:\s*$|^\s*(?:consider|which|how many|select|choose|what|who|with reference|in the context|match|arrange|codes?\b|the correct|identify|find)\b|\b(?:following|given (?:above|below)|correct answer)\b/i, ASKHI = /निम्नलिखित|उपर्युक्त|कौन|कितने|कीजिए|चुनिए|सही उत्तर/;
function spread(t) { // "…statements: 1. one 2. two Which of…" typed on one line
  return t.split('\n').map((x) => { if (!/(?:following|statements?|pairs?)\b.*?[:?.]\s+1\s*[.)]\s.+?\s2\s*[.)]\s/i.test(x)) return x; let n = 1, out = x.replace(/\s+(\d)\s*[.)]\s+(?=\S)/g, (m, d) => (Number(d) === n ? (n++, '\n' + d + '. ') : m)); return out.replace(/([.;]?)\s+(?=(?:Which|How many|Select|Choose)\b[^\n]*$)/, '$1\n'); }).join('\n');
}
function qbody(text, cls) {
  const t = spread(text || ''), L = t.split('\n'), first = L.findIndex((x) => ITEM.test(x) || /\S {3,}\S/.test(x)); let last = -1; L.forEach((x, i) => { if (ITEM.test(x) || /\S {3,}\S/.test(x)) last = i; });
  const real = L.filter((x) => x.trim()).length, ask = (x) => ASK.test(x) || ASKHI.test(x);
  return layout(t, 'qtext ' + (cls || ''), (x, i, all) => real > 1 && !ITEM.test(x) && !/\S {3,}\S/.test(x) && (first < 0 ? all.slice(i + 1).every((y) => !y.trim()) && ask(x) : (i < first && ask(x)) || (i > last && ask(x))));
}
const pic = (url, alt) => (url ? h('img', { class: 'qimg', src: url, alt: alt || 'Picture for this question' }) : null);

function toast(msg, bad) {
  let t = document.getElementById('toast');
  if (!t) document.body.append((t = h('div', { id: 'toast', role: 'status' })));
  t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(t._t); t._t = setTimeout(() => { t.className = ''; }, 4200);
}

// Reconnecting live connection
function connect(role, on) {
  let ws, wait = 700, last = Date.now(), dead = false, rid = 0;
  const pend = new Map();
  const api = {
    get up() { return !!ws && ws.readyState === 1; },
    send(m) { if (!api.up) return false; ws.send(JSON.stringify(m)); return true; },
    call(op, m) {
      return new Promise((ok, no) => {
        const id = ++rid;
        if (!api.send({ ...m, op, rid: id })) return no(new Error('Not connected. Trying to reconnect…'));
        pend.set(id, { ok, no });
      });
    },
    stop() { dead = true; if (ws) ws.close(); },
  };
  const open = () => {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws' + (role ? '?role=' + role : ''));
    const mine = ws;
    ws.onopen = () => { wait = 700; last = Date.now(); on.up && on.up(); };
    ws.onmessage = (e) => {
      last = Date.now();
      const m = JSON.parse(e.data);
      if (m.t === 'hb') return;
      if (m.t === 'ok' || m.t === 'fail') { const p = pend.get(m.rid); pend.delete(m.rid); if (p) m.t === 'ok' ? p.ok(m.data) : p.no(new Error(m.msg)); return; }
      on.msg(m);
    };
    ws.onclose = () => {
      if (mine !== ws) return;
      for (const p of pend.values()) p.no(new Error('The connection dropped. Check the screen and try again.'));
      pend.clear();
      on.down && on.down();
      if (!dead) setTimeout(open, wait + Math.random() * 500);
      wait = Math.min(8000, wait * 1.7);
    };
  };
  open();
  setInterval(() => { if (!api.up) return; if (Date.now() - last > 45000) ws.close(); else api.send({ t: 'hb' }); }, 15000);
  return api;
}

// Timer. The server sends time left; each screen counts down from when it heard.
const clock = {
  end: null, left: null, total: null, on: false,
  set(r) {
    this.on = !!r && (r.status === 'open' || r.status === 'paused') && r.remaining != null;
    this.total = r ? r.duration : null;
    this.end = r && r.status === 'open' && r.remaining != null ? performance.now() + r.remaining : null;
    this.left = r ? r.remaining : null;
    this.tick();
  },
  ms() { return this.end != null ? Math.max(0, this.end - performance.now()) : this.left; },
  tick() {
    const ms = this.ms();
    for (const el of document.querySelectorAll('[data-clock]')) {
      const s = ms == null ? null : Math.ceil(ms / 1000);
      const txt = !this.on || s == null ? '' : s < 60 ? String(s) : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      if (el.textContent !== txt) el.textContent = txt;
    }
    for (const el of document.querySelectorAll('.tbar')) { const f = this.on && this.total ? Math.min(1, ms / this.total) : 0; el.firstChild.style.width = f * 100 + '%'; el.classList.toggle('low', this.on && ms <= 10000); }
    const f = this.on && this.total ? Math.min(1, ms / this.total) : 0;
    for (const el of document.querySelectorAll('.ring')) {
      el.classList.toggle('off', !this.on || ms == null);
      el.classList.toggle('low', this.on && ms <= 10000);
      const [, arc, tip] = el.firstChild.children;
      arc.style.strokeDashoffset = 100 - f * 100; tip.style.transform = 'rotate(' + f * 360 + 'deg)';
    }
  },
};
setInterval(() => clock.tick(), 100);
// The countdown is the ring and arrow from the logo, unwinding as time runs out.
function ring(cls) {
  const el = h('div', { class: 'ring off ' + (cls || ''), role: 'timer', raw: 'ring' });
  el.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="trk" cx="50" cy="50" r="40"/><circle class="arc" cx="50" cy="50" r="40" pathLength="100"/><g class="tip"><path d="M50 -4 L69 10 L50 24 Z"/></g></svg><span data-clock></span>';
  return el;
}
const LOGO = (cls) => h('img', { src: '/logo.png', alt: 'Convert IAS', class: 'logo ' + (cls || ''), width: 465, height: 118 });
const brand = (href) => h(href ? 'a' : 'div', { class: 'brand', href }, LOGO(), h('span', { class: 'prod' }, 'Prelims ', h('b', {}, 'Arena')));
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const boardTable = (rows, meName) => h('table', { class: 'board' }, h('thead', {}, h('tr', {}, h('th', {}, 'Rank'), h('th', {}, 'Name'), h('th', { class: 'n' }, 'Right'), h('th', { class: 'n' }, 'Score'))),
  h('tbody', {}, rows.map((r) => h('tr', { class: r.rank <= 3 ? 'lead' : '' }, h('td', {}, r.rank), h('td', {}, r.name), h('td', { class: 'n' }, r.right), h('td', { class: 'n' }, r.score)))));

const avatar = (u) => (u.photo ? h('img', { class: 'av', src: u.photo, alt: '', referrerpolicy: 'no-referrer' }) : h('span', { class: 'av', 'aria-hidden': 'true' }, (u.name || '?')[0].toUpperCase()));
const day = (t) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
let anaKind = '';
const SRC = { live: 'Live session', daily: 'Daily quiz', series: 'Prelims Test Series', mock: 'Mock test' };
// Analysis, shared by the student's page and the admin's view of a student
function analysisView(a, mine, bits) { // bits: only the parts below the main figures
  const t = a.total;
  if (!t.asked) return h('div', { class: 'qc' }, h('h2', {}, 'Nothing to analyse yet'), h('p', {}, mine ? 'Take a daily test or join a live class. Your subject-wise accuracy will build up here.' : 'This student has not finished a test or class yet.'));
  const fig = (v, l, s) => h('div', { class: 'fig' }, h('b', {}, v), h('span', {}, l), s && h('span', { class: 'small' }, s));
  const meter = (name, pc, label, det) => h('div', { class: 'sub', key: name }, h('b', {}, name), h('div', { class: 'meter', role: 'img', 'aria-label': name + ' ' + label }, h('i', { style: 'width:' + (pc || 0) + '%' })), h('span', { class: 'pc' }, label), det && h('span', { class: 'small det' }, det));
  const enough = a.subjects.filter((s) => s.attempted >= 5 && s.name !== 'Other').sort((x, y) => y.accuracy - x.accuracy), hi = enough[0], lo = enough[enough.length - 1], they = mine ? 'you' : 'they';
  const tr = (a.classes || []).filter((c) => c.accuracy != null).slice(0, 12).reverse(), w = a.why, C = a.conf || {}, cf = [['sure', 'Sure'], ['unsure', 'Unsure'], ['guess', 'Guess']].filter(([k]) => C[k]);
  const K = a.kinds, side = (k, n, note) => { const x = K[k]; return h('div', { class: 'side2 ' + (k === 's' ? 'st' : 'ca') }, h('h3', {}, n), h('p', { class: 'hint' }, note), x.asked ? [h('div', { class: 'bigp' }, h('b', {}, x.accuracy == null ? 'None' : x.accuracy + '%'), h('span', {}, 'accuracy')), h('div', { class: 'meter', role: 'img', 'aria-label': n + ' accuracy ' + (x.accuracy || 0) + '%' }, h('i', { style: 'width:' + (x.accuracy || 0) + '%' })), h('p', {}, x.right + ' right, ' + x.wrong + ' wrong, ' + x.skipped + ' blank'), h('p', {}, h('b', {}, x.score), ' of ' + x.max + ' marks')] : h('p', {}, 'No questions yet.')); };
  const split = K && (K.s.asked || K.c.asked) ? h('section', { class: 'qc' }, h('h2', {}, 'Static and current affairs'), h('div', { class: 'two2' }, side('s', 'Static', 'Standard syllabus and textbooks'), side('c', 'Current affairs', 'News of the past year')), K.none > 0 && h('p', { class: 'hint' }, K.none + (K.none === 1 ? ' question is' : ' questions are') + ' not marked as either yet, so ' + (K.none === 1 ? 'it is' : 'they are') + ' left out here.')) : null;
  const rows = split && anaKind ? K[anaKind].subjects : a.subjects;
  const sg = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
  const more = [split, h('section', { class: 'qc' }, h('div', { class: 'spread' }, h('h2', {}, 'Subject by subject'), split && h('div', { class: 'segm' }, [['', 'All'], ['s', 'Static'], ['c', 'Current affairs']].map(([k, n]) => h('button', { class: anaKind === k ? 'on' : '', 'aria-pressed': String(anaKind === k), onclick: () => { anaKind = k; render(); } }, n)))), h('p', { class: 'hint' }, 'Accuracy counts only the questions ' + they + ' attempted.'), !rows.length ? h('p', {}, 'No questions of this kind yet.') : h('div', { class: 'subs' }, rows.map((s) => meter(s.name, s.accuracy, s.accuracy == null ? 'None' : s.accuracy + '%', s.right + ' right, ' + s.wrong + ' wrong, ' + s.skipped + ' blank. Score ' + s.score + ' of ' + s.max)))),
    w && h('section', { class: 'qc' }, h('h2', {}, 'Why you miss questions'), !w.list.length ? h('p', {}, 'After a solution, choose why you missed the question. The reasons add up here, so you can see what to fix first.') : [h('p', {}, 'Your most common reason is ', h('b', {}, w.list[0].name.toLowerCase()), w.list[0].subs.length ? ', mostly in ' + w.list[0].subs[0][0] + '.' : '.'), h('div', { class: 'subs' }, w.list.map((y) => meter(y.name, (y.n / w.list.reduce((n, x) => n + x.n, 0)) * 100, String(y.n), (y.lost ? y.lost + ' marks lost. ' : '') + y.subs.map(([s, n]) => s + ' ' + n).join(', '))))],
      w.wrong > w.logged && h('p', { class: 'hint' }, (w.wrong - w.logged) + ' of your ' + w.wrong + ' wrong answers have no reason yet. ', h('a', { href: '/mistakes', 'data-nav': true }, 'Add them in your notebook'))),
    cf.length > 0 && h('section', { class: 'qc' }, h('h2', {}, 'How well ' + they + ' judge ' + (mine ? 'yourself' : 'themselves')), h('div', { class: 'subs' }, cf.map(([k, n]) => { const c = C[k], pc = Math.round((c.right / (c.right + c.wrong)) * 100); return meter(n, pc, pc + '%', c.right + ' right, ' + c.wrong + ' wrong. ' + sg(c.marks) + ' marks'); })),
      C.guess && h('p', {}, C.guess.marks > 0 ? 'Guessing gained ' + C.guess.marks + ' marks.' : C.guess.marks < 0 ? 'Guessing cost ' + Math.abs(C.guess.marks) + ' marks.' : 'Guessing made no difference to the marks.'), C.sure && C.sure.wrong > 0 && h('p', {}, C.sure.wrong + (C.sure.wrong === 1 ? ' answer was' : ' answers were') + ' sure but wrong. Revise those first.'))];
  if (bits) return h('div', { class: 'ana', key: 'bits' }, more);
  return h('div', { class: 'ana' },
    h('div', { class: 'figs' }, fig(t.accuracy == null ? 'None' : t.accuracy + '%', 'Accuracy', t.right + ' right of ' + t.attempted + ' attempted'), fig(t.score, 'Score', 'out of ' + t.max), fig(t.attempted, 'Attempted', t.skipped + ' left blank')),
    hi && lo && hi !== lo && h('p', { class: 'tipline' }, 'Strongest in ', h('b', {}, hi.name), ' (' + hi.accuracy + '%). Needs the most work in ', h('b', {}, lo.name), ' (' + lo.accuracy + '%).'),
    more,
    tr.length > 1 && h('section', { class: 'qc' }, h('h2', {}, 'Accuracy over time'), h('div', { class: 'trend' }, tr.map((c) => h('div', { class: 'col', key: c.src + c.id, title: c.title + ': ' + c.accuracy + '%' }, h('b', {}, c.accuracy + '%'), h('i', { style: 'height:' + Math.max(2, c.accuracy * 1.3) + 'px' }), h('span', { class: 'small' }, new Date(c.at).toLocaleDateString([], { day: 'numeric', month: 'short' })))))),
    h('section', { class: 'qc' }, h('h2', {}, 'Tests and classes'), h('ul', { class: 'list' }, a.classes.map((c) => h('li', { key: c.src + c.id }, h('div', { class: 'grow' }, h('span', { class: 'ttl' }, c.title), h('span', { class: 'small' }, (c.rec ? 'Recording' : SRC[c.src]) + ', ' + day(c.at) + '. ' + c.right + ' right, ' + c.wrong + ' wrong, ' + c.skipped + ' blank.' + (c.of ? ' Average ' + c.avg + '.' : ''))), h('div', { class: 'scr' }, h('b', {}, c.score), h('span', { class: 'small' }, 'of ' + c.max + (c.rank ? ', rank ' + c.rank + ' of ' + c.of : ''))), mine && c.ended && h('a', { class: 'btn', href: (c.src === 'live' ? '/review/' : '/test/') + c.id, 'data-nav': true }, 'Review'))))));
}
