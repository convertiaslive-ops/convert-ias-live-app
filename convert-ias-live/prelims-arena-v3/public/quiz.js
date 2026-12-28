'use strict';
// The question card and everything around it. Used by live classes, daily tests, practice and review.
const WHYS = ['Concept gap', 'Could not apply concept', 'Calculation error', 'Misread question', 'Time pressure', 'Wrong strategy', 'Guess', 'Careless error', 'Other'];
const CONFS = [['sure', 'Sure'], ['unsure', 'Unsure'], ['guess', 'Guess']];
const confName = (c) => (CONFS.find((x) => x[0] === c) || [, 'Not recorded'])[1];
const secText = (ms) => (ms == null ? 'Not answered' : ms < 600000 ? Math.round(ms / 1000) + 's' : Math.round(ms / 60000) + ' min');
const post = async (url, data) => { let r; try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); } catch { throw new Error('No connection. Check your internet and try again.'); } const b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b.error || 'Something went wrong. Try again.'); return b; };

// o: head, pill, timed, q, pick, conf, set, setConf, submit, skip, locked, busy, shown {correct, counts, mine}, line, tone, extra
function qcard(o) {
  const s = o.shown, tot = s && s.counts ? s.counts.reduce((a, b) => a + b, 0) : 0;
  return h('section', { class: 'qc', key: o.key },
    h('div', { class: 'qch' }, h('h2', {}, o.head), o.timed && h('span', { class: 'secs', 'data-clock': '1', raw: 'clock', role: 'timer' }), o.pill && h('span', { class: 'pill' }, o.pill)),
    o.timed && h('div', { class: 'tbar', raw: 'tbar', 'aria-hidden': 'true' }, h('i')),
    rich(o.q.text, 'qtext'), pic(o.q.image),
    h('div', { class: 'opts', role: 'group', 'aria-label': 'Options' }, o.q.options.map((t, i) => {
      const c = ['opt', !s && o.pick === i && 'sel', s && i === s.correct && 'right', s && s.mine === i && i !== s.correct && 'wrong'].filter(Boolean).join(' ');
      return h('button', { class: c, 'aria-pressed': String((s ? s.mine : o.pick) === i), disabled: !!s || o.locked, onclick: () => o.set(i) }, h('span', { class: 'bub' }, LET[i]), rich(t, 'otext'), s && tot > 0 && h('span', { class: 'share' }, Math.round((s.counts[i] / tot) * 100) + '%'));
    })),
    !s && !o.locked && o.setConf && h('div', { class: 'confs' }, h('p', { class: 'hint' }, 'How confident are you? Optional, before the answer is revealed.'), h('div', { class: 'chips' }, CONFS.map(([k, t]) => h('button', { class: 'chip' + (o.conf === k ? ' on' : ''), 'aria-pressed': String(o.conf === k), onclick: () => o.setConf(o.conf === k ? null : k) }, t)))),
    o.line && h('p', { class: 'line ' + (o.tone || ''), role: 'status' }, o.line),
    !s && !o.locked && o.submit && h('div', { class: 'acts' }, h('button', { class: 'btn main', disabled: o.pick == null || o.busy || o.sent, onclick: o.submit }, o.sent ? 'Submitted' : 'Submit answer'), o.skip && h('button', { class: 'btn', disabled: o.busy || o.skipped || o.sent, onclick: o.skip }, o.skipped ? 'Skipped' : 'Skip')),
    o.extra);
}
// list: r right, w wrong, s skipped, a answered (not revealed), n not reached
function progress(title, list, cur, jump, extra) {
  const names = { r: 'correct', w: 'incorrect', s: 'skipped', a: 'answered', n: 'not answered' };
  return h('section', { class: 'qc prog', key: 'prog' }, h('h2', {}, title), h('div', { class: 'sq' }, list.map((x, i) => h(jump ? 'button' : 'span', { class: 'q-' + x + (i === cur ? ' here' : ''), 'aria-label': 'Question ' + (i + 1) + ', ' + names[x], 'aria-current': i === cur ? 'true' : null, onclick: jump ? () => jump(i) : null }, i + 1))), h('p', { class: 'hint' }, 'Green: correct. Red: incorrect. Grey: skipped.'), extra);
}

/* ---------- solution, and making a card from it ---------- */
const making = new Map(); // question key -> the card being made
const ABBR = /(?:^|[\s(“"'])(?:[A-Za-z]|Dr|Mr|Mrs|Ms|St|Sr|Jr|Prof|Gen|Col|Lt|Capt|Hon|Rs|No|Nos|Art|Arts|Sec|Cl|Sch|Fig|Vol|Ch|Pt|Ltd|Co|Inc|Govt|Dept|viz|vs|etc|cf|al|approx|i\.e|e\.g|(?:[A-Za-z]\.)+[A-Za-z])\.$/;
// Finds where sentences end inside a paragraph, for highlighting only. The text itself is never cut up or re-ordered.
function sentences(p) {
  const out = []; let cur = '', dollars = 0;
  for (const w of p.split(/(?<=\s)/)) {
    cur += w; dollars += (w.match(/\$/g) || []).length;
    const t = cur.trimEnd(), rest = p.slice(out.join('').length + cur.length);
    if (dollars % 2 === 0 && /[.!?।]["”’)]*$/.test(t) && !ABBR.test(t) && /^["“‘(]*[A-Z\u0900-\u097F\d]/.test(rest) && t.length > (/\.["”’)]*$/.test(t) ? 12 : 3)) { out.push(cur); cur = ''; }
  }
  if (cur) out.push(cur);
  return out;
}
const paras = (t) => ((t || '').match(/\$\$[\s\S]+?\$\$|[^\n]+/g) || []).filter((x) => x.trim()).map((p) => (p.startsWith('$$') ? [p] : sentences(p)));
const composed = (P, on) => P.map((ss, i) => ss.filter((_, j) => on.has(i + ':' + j)).join('').replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
let picked = ''; // words the student has highlighted with a finger or the mouse
document.addEventListener('selectionchange', () => { const g = getSelection(), n = g.anchorNode && (g.anchorNode.nodeType === 1 ? g.anchorNode : g.anchorNode.parentElement), t = n && n.closest('.marker') ? String(g).replace(/\s+/g, ' ').trim() : ''; if (t === picked) return; if (!t) { setTimeout(() => { if (!String(getSelection()).trim() && picked) { picked = ''; render(); } }, 400); return; } picked = t; clearTimeout(render._s); render._s = setTimeout(render, 250); });
async function startCard(it) {
  const m = { on: new Set(), text: '', deck: '', kind: 's', own: false, opts: null }; making.set(it.key, m); render();
  try { m.opts = await (await fetch('/api/my/decks/' + it.key)).json(); } catch { m.opts = { subject: it.q.subject || '', test: '', decks: [] }; }
  const o = m.opts, last = store.get('arena_kind');
  [m.deck, m.kind] = last === 't' && o.test ? [o.test, 't'] : o.subject ? [o.subject, 's'] : o.test ? [o.test, 't'] : ['General', 'o'];
  render();
}
function deckPicker(m) {
  const o = m.opts || { subject: '', test: '', decks: [] }, set = (deck, kind) => () => { Object.assign(m, { deck, kind, fresh: false }); render(); }, chip = (label, deck, kind) => h('button', { type: 'button', class: 'chip' + (!m.fresh && m.deck === deck ? ' on' : ''), 'aria-pressed': String(!m.fresh && m.deck === deck), onclick: set(deck, kind) }, label);
  return h('div', { class: 'dpick' }, h('b', {}, 'Keep this card in'), h('div', { class: 'chips' }, o.subject && chip('Subject: ' + o.subject, o.subject, 's'), o.test && chip((o.live ? 'Class: ' : 'Test: ') + o.test, o.test, 't'), (o.decks || []).filter((d) => d.name !== o.subject && d.name !== o.test).slice(0, 8).map((d) => chip(d.name, d.name, d.kind)), h('button', { type: 'button', class: 'chip' + (m.fresh ? ' on' : ''), onclick: () => { m.fresh = true; m.deck = ''; m.kind = 'o'; render(); const i = document.querySelector('.dpick input'); if (i) i.focus(); } }, '+ New deck')),
    m.fresh && h('input', { maxlength: 80, 'aria-label': 'Name of the new deck', placeholder: 'For example, Important Articles', value: m.deck, oninput: (e) => { m.deck = e.target.value; render(); } }));
}
function solutionCard(it, after) {
  if (!it.solution && !it.solutionImage && !it.source) return null;
  const m = making.get(it.key), P = m ? paras(it.solution) : null, can = it.key && (it.solution || '').trim();
  const flip = (k, s) => () => { if (String(getSelection()).trim()) return; const was = m.on.has(k); was ? m.on.delete(k) : m.on.add(k); if (!m.own) m.text = composed(P, m.on); else if (!was) m.text = (m.text.trimEnd() + ' ' + s.trim()).trim(); else m.text = m.text.replace(s.trim(), '').replace(/ {2,}/g, ' ').trim(); render(); };
  const save = async () => { try { const x = await post('/api/my/note', { key: it.key, text: m.text, deck: m.deck, kind: m.kind }); if (m.kind !== 'o') store.set('arena_kind', m.kind); making.delete(it.key); picked = ''; toast(x.added ? 'Card added to ' + m.deck : 'That card is already in ' + m.deck); if (after) after(); } catch (e) { toast(e.message, true); } render(); };
  return h('section', { class: 'qc sol', key: 'sol' + it.key }, h('div', { class: 'qch' }, h('h2', {}, 'Solution'), can && !m && h('button', { class: 'btn sm', onclick: () => startCard(it) }, 'Make a card')),
    m ? [h('p', { class: 'hint' }, 'Tap a sentence to highlight it, or select any words. Your card is built below, and you can edit it.'),
      h('div', { class: 'marker' }, P.map((ss, i) => h('p', {}, ss.map((s, j) => { const k = i + ':' + j; return h('span', { role: 'button', tabindex: 0, class: m.on.has(k) ? 'on' : '', 'aria-pressed': String(m.on.has(k)), onclick: flip(k, s), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(k, s)(); } } }, rich(s, 'seg')); })))),
      picked && h('div', {}, h('button', { class: 'btn', onpointerdown: (e) => { e.preventDefault(); m.text = (m.text ? m.text.trimEnd() + '\n' : '') + picked; m.own = true; picked = ''; getSelection().removeAllRanges(); render(); } }, 'Add the selected words')),
      h('label', {}, 'Your card', h('textarea', { rows: 4, maxlength: 8000, placeholder: 'Highlight above, or write in your own words', value: m.text, oninput: (e) => { m.text = e.target.value; m.own = true; render(); } })), deckPicker(m),
      h('div', { class: 'acts' }, h('button', { class: 'btn main', disabled: !m.text.trim() || !m.deck.trim(), onclick: save }, 'Save card'), h('button', { class: 'btn', onclick: () => { P.forEach((ss, i) => ss.forEach((_, j) => m.on.add(i + ':' + j))); m.text = composed(P, m.on); m.own = false; render(); } }, 'Highlight all'), h('button', { class: 'btn plainb', onclick: () => { making.delete(it.key); render(); } }, 'Cancel'))]
      : rich(it.solution),
    pic(it.solutionImage, 'Picture for the solution'), it.source && h('a', { href: it.source, target: '_blank', rel: 'noopener' }, 'Read the source'));
}
const factsCard = (it, given, line) => h('section', { class: 'qc', key: 'facts' }, h('div', { class: 'tr' }, h('span', {}, 'Your time'), h('b', {}, secText(it.ms))), given ? h('div', { class: 'tr' }, h('span', {}, 'Recommended'), h('b', {}, given + 's')) : null, h('p', { class: 'hint' }, 'Confidence before the answer: ' + (it.conf ? confName(it.conf) : 'Not recorded') + '.' + (line ? ' ' + line : '')));

/* ---------- why did you miss it ---------- */
async function setMark(it, change, msg) {
  try { const r = await post('/api/my/mark', { key: it.key, ...change }); it.mark = r.mark; if (msg) toast(msg); } catch (e) { toast(e.message, true); }
  render();
}
function whyCard(it) {
  const m = it.mark || {}, done = !!(m.why || m.todo);
  return h('section', { class: 'qc', key: 'why' + it.key }, h('h2', {}, it.mine != null && it.mine === it.correct ? 'Did you struggle with this one?' : 'Why did you miss or struggle?'), h('p', { class: 'hint' }, 'Your own reason. You can change it any time, and it is not shown to your teacher or classmates.'),
    h('div', { class: 'chips' }, WHYS.map((w) => h('button', { class: 'chip' + (m.why === w ? ' on' : ''), 'aria-pressed': String(m.why === w), onclick: () => setMark(it, { why: m.why === w ? null : w }) }, w))),
    h('form', { onsubmit: (e) => { e.preventDefault(); setMark(it, { todo: new FormData(e.target).get('todo') }, 'Note saved'); } }, h('label', {}, h('span', { class: 'hint' }, 'Optional note'), h('textarea', { name: 'todo', rows: 2, maxlength: 1000, placeholder: 'What will you do differently?', value: m.todo || '' })),
      h('div', { class: 'spread' }, h('span', { class: 'pill' + (done ? ' ok' : '') }, done ? 'Reviewed' : 'Not reviewed'), h('button', { class: 'btn' }, 'Save note'))));
}
const saveBtn = (it) => { const on = !!(it.mark && it.mark.saved); return h('button', { class: 'btn' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: () => setMark(it, { saved: !on }, on ? 'Removed from saved questions' : 'Saved. Find it in your notebook.') }, on ? 'Saved' : 'Save question'); };
const resultLine = (it, q) => (it.mine == null ? ['You left this blank. The right answer is ' + LET[it.correct] + '.', ''] : it.mine === it.correct ? ['Correct. +' + q.marks + ' marks', 'good'] : ['Not this time. The right answer is ' + LET[it.correct] + '.' + (q.neg ? ' −' + q.neg + ' marks' : ''), 'badt']);
const classLine = (counts, correct) => { const n = (counts || []).reduce((a, b) => a + b, 0); return n < 5 ? '' : Math.round((counts[correct] / n) * 100) + '% of students got this right.'; };

// Goes through a finished set one question at a time. st = { i, missed }
function reviewer(items, st, title, back) {
  st.i = Math.min(st.i || 0, items.length - 1);
  const it = items[st.i], go = (i) => { st.i = i; scrollTo(0, 0); const s = document.querySelector('.sheet'); if (s) s.scrollTop = 0; render(); }, code = (x) => (x.mine == null ? 's' : x.mine === x.correct ? 'r' : 'w');
  if (!it) return h('p', { class: 'small' }, 'No answers were shown in this one.');
  const [line, tone] = resultLine(it, it.q), miss = items.findIndex((x, i) => i > st.i && code(x) !== 'r'), next = miss >= 0 ? miss : items.findIndex((x) => code(x) !== 'r');
  return h('div', { class: 'qstack', key: 'rv' + it.key },
    qcard({ key: it.key, head: 'Question ' + (st.i + 1), pill: it.q.subject, q: it.q, shown: it, line, tone, extra: h('div', { class: 'acts' }, st.i > 0 && h('button', { class: 'btn', onclick: () => go(st.i - 1) }, 'Previous'), st.i < items.length - 1 ? h('button', { class: 'btn main', onclick: () => go(st.i + 1) }, 'Next question') : back, saveBtn(it)) }),
    solutionCard(it), factsCard(it, it.q.time, classLine(it.counts, it.correct)), whyCard(it),
    progress('Jump to question', items.map(code), st.i, go, next >= 0 && next !== st.i && h('button', { class: 'btn', onclick: () => go(next) }, 'Go to the next missed question')));
}
