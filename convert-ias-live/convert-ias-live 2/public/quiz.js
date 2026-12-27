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

/* ---------- solution, with parts that can be kept in the notebook ---------- */
const picking = new Map(); // question key -> chosen parts
const isDevanagari = '\u0900-\u097F';
function splitParts(t) {
  const out = [];
  for (const l of (t || '').match(/\$\$[\s\S]+?\$\$|[^\n]+/g) || []) { if (!l.trim()) continue; if (l.length < 140 || l.includes('$')) out.push(l.trim()); else out.push(...l.trim().split(new RegExp('(?<=[.!?।])\\s+(?=[A-Z“"(' + isDevanagari + '])'))); }
  return out;
}
function solutionCard(it, after) {
  if (!it.solution && !it.solutionImage && !it.source) return null;
  const parts = splitParts(it.solution), on = picking.get(it.key), can = it.key && parts.length > 0;
  const keep = async (list) => { try { const r = await post('/api/my/note', { key: it.key, parts: list }); picking.delete(it.key); toast(r.added ? 'Added to your notebook' : 'Those parts are already in your notebook'); if (after) after(); } catch (e) { toast(e.message, true); } render(); };
  return h('section', { class: 'qc sol', key: 'sol' + it.key }, h('div', { class: 'qch' }, h('h2', {}, 'Solution'), can && !on && h('button', { class: 'btn sm', onclick: () => { picking.set(it.key, new Set()); render(); } }, 'Add to notebook')),
    on ? [h('p', { class: 'hint' }, 'Tap the parts you want to remember.'), h('div', { class: 'parts' }, parts.map((p, i) => h('button', { class: on.has(i) ? 'on' : '', 'aria-pressed': String(on.has(i)), onclick: () => { on.has(i) ? on.delete(i) : on.add(i); render(); } }, h('span', { class: 'tick', 'aria-hidden': 'true' }, on.has(i) ? '✓' : '+'), rich(p)))),
      h('div', { class: 'acts' }, h('button', { class: 'btn main', disabled: !on.size, onclick: () => keep([...on].sort((a, b) => a - b).map((i) => parts[i])) }, on.size ? 'Save ' + on.size + (on.size === 1 ? ' part' : ' parts') : 'Save'), h('button', { class: 'btn', onclick: () => keep(parts) }, 'Save all'), h('button', { class: 'btn plainb', onclick: () => { picking.delete(it.key); render(); } }, 'Cancel'))]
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
