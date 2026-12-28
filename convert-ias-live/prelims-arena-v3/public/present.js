'use strict';
// The screen the teacher shares in the class. Never shows the answer before it is revealed.
const app = document.getElementById('app'), sid = location.pathname.split('/')[2];
let st = null, tool = null, color = '#c93434', white = false, strokes = [], stroke = null, key = null, signedOut = false;
fetch('/api/me').then((r) => { if (!r.ok) { signedOut = true; net.stop(); render(); } });
const net = connect('present', {
  up: () => net.call('watch', { id: sid }).catch((e) => { toast(e.message, true); }),
  down: () => render(),
  msg(m) {
    if (m.t !== 'present') return;
    const k = m.round ? m.round.id : m.phase;
    if (k !== key) { key = k; strokes = []; white = false; }
    st = m; clock.set(m.round); render(); paint();
  },
});
const ink = h('canvas', { id: 'ink' });
document.body.append(ink);
const paint = () => {
  const d = devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  if (ink.width !== W * d || ink.height !== H * d) { ink.width = W * d; ink.height = H * d; }
  const c = ink.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
  if (white) { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); }
  c.lineCap = c.lineJoin = 'round';
  for (const s of strokes) {
    if (s.white !== white) continue;
    c.strokeStyle = s.color; c.lineWidth = s.w; c.beginPath();
    s.p.forEach(([x, y], i) => (i ? c.lineTo(x * W, y * H) : c.moveTo(x * W, y * H)));
    if (s.p.length === 1) c.lineTo(s.p[0][0] * W + 0.1, s.p[0][1] * H);
    c.stroke();
  }
  ink.className = (tool ? 'on' : '') + (white ? ' white' : '');
};
const at = (e) => [e.clientX / innerWidth, e.clientY / innerHeight];
ink.onpointerdown = (e) => { ink.setPointerCapture(e.pointerId); stroke = { color, w: tool === 'mark' ? 18 : 3.5, p: [at(e)], white }; if (tool === 'mark') stroke.color = 'rgba(255,205,40,.4)'; strokes.push(stroke); paint(); };
ink.onpointermove = (e) => { if (!stroke) return; for (const v of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) stroke.p.push(at(v)); paint(); };
ink.onpointerup = ink.onpointercancel = () => { stroke = null; };
addEventListener('resize', paint);
addEventListener('keydown', (e) => {
  if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); if (!e.repeat) net.call('advance', { id: sid, expect: st && st.next ? st.next.op : undefined, qid: st && st.next ? st.next.qid : undefined }).catch((x) => toast(x.message, true)); }
  if (e.key === 'Escape') { tool = null; render(); paint(); }
  if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) { strokes.pop(); paint(); }
});
const tb = (label, on, fn) => h('button', { class: on ? 'on' : '', 'aria-pressed': String(!!on), onclick: () => { fn(); render(); paint(); } }, label);
const tools = () => h('div', { class: 'tools', key: 'tools' },
  tb('Pen', tool === 'pen', () => { tool = tool === 'pen' ? null : 'pen'; }), tb('Highlight', tool === 'mark', () => { tool = tool === 'mark' ? null : 'mark'; }),
  tool === 'pen' && ['#c93434', '#5a53ff', '#292931'].map((c, i) => h('button', { class: 'dot' + (color === c ? ' on' : ''), style: 'background:' + c, 'aria-label': ['Red', 'Indigo', 'Black'][i] + ' ink', onclick: () => { color = c; render(); } })),
  tb('Whiteboard', white, () => { white = !white; if (white && !tool) tool = 'pen'; }),
  tb('Undo', false, () => { const i = strokes.map((s) => s.white).lastIndexOf(white); if (i >= 0) strokes.splice(i, 1); }), tb('Clear', false, () => { strokes = strokes.filter((s) => s.white !== white); }),
  tb('Full screen', false, () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }));

function render() {
  if (signedOut) return draw(app, h('main', { class: 'card' }, h('h1', {}, 'Sign in first'), h('p', {}, 'Open this screen from the control room.'), h('a', { class: 'btn main', href: '/teacher' }, 'Teacher sign in'), h('a', { class: 'btn', href: '/admin' }, 'Admin sign in')));
  if (!st) return draw(app, h('main', { class: 'card' }, h('p', {}, 'Connecting…')));
  let c; const r = st.round;
  if (st.phase === 'question' && r) {
    const rev = r.status === 'revealed', total = rev ? r.counts.reduce((a, b) => a + b, 0) : 0, long = r.q.text.length > 320 || r.q.image || r.q.options.some((o) => o.length > 90);
    c = h('div', { class: 'stage' + (long ? ' long' : '') + (r.solution || r.solutionImage ? ' withsol' : ''), key: r.id },
      h('div', { class: 'qhead' }, h('span', { class: 'qn' }, 'Question ' + r.n), h('span', { class: 'marks' }, '+' + r.q.marks + (r.q.neg ? ' / −' + r.q.neg : '')), h('span', { class: 'ans' }, h('b', {}, r.answered), ' of ' + st.onlineCount + ' answered'),
        r.status === 'paused' && h('span', { class: 'state' }, 'Paused'), r.status === 'closed' && h('span', { class: 'state' }, 'Time is up'), LOGO('corner'), ring()),
      h('div', { class: 'cols' }, h('div', { class: 'left' }, h('div', { class: 'qbody' }, rich(r.q.text, 'qtext'), pic(r.q.image)),
        h('div', { class: 'opts' }, r.q.options.map((o, i) => { const p = total ? Math.round((r.counts[i] / total) * 100) : 0; return h('div', { class: 'opt' + (rev && i === r.correct ? ' right' : ''), style: rev ? '--p:' + p + '%' : null }, h('span', { class: 'bub' }, LET[i]), rich(o, 'otext'), rev && h('span', { class: 'share' }, p + '%')); }))),
        (r.solution || r.solutionImage) && h('div', { class: 'sol' }, h('h3', {}, 'Solution'), rich(r.solution), pic(r.solutionImage))));
  } else if (st.phase === 'board' || st.phase === 'ended') c = h('div', { class: 'stage', key: 'b' }, LOGO('corner'), h('h1', {}, st.phase === 'ended' ? 'Final result' : 'Leaderboard'), boardTable(st.board));
  else c = h('div', { class: 'stage lobby', key: 'l' }, brand(), h('h1', {}, st.title), h('p', {}, 'Join at'), h('p', { class: 'url' }, location.host), h('p', {}, 'with class code'), h('p', { class: 'bigcode' }, st.code), h('p', {}, h('b', {}, st.onlineCount), st.onlineCount === 1 ? ' student has joined' : ' students have joined'));
  draw(app, c, st.doubt && h('div', { class: 'pdoubt', key: 'd' }, h('b', {}, st.doubt.name + ' asks'), rich(st.doubt.text)), !net.up && h('div', { class: 'offline' }, 'Reconnecting…'), tools());
}
render();
