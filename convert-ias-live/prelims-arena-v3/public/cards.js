'use strict';
// Play cards: decks, the scrolling row of cards, swipe revision, and reminders.
const tint = (name) => { let n = 0; for (const c of name) n = (n * 31 + c.charCodeAt(0)) % 997; return 't' + (n % 5); };
const nextText = (n, today) => { if (n.due <= today) return n.rev ? 'Revise today' : 'New card'; const d = Math.round((Date.parse(n.due) - Date.parse(today)) / 864e5); return 'Back in ' + d + (d === 1 ? ' day' : ' days'); };
let deckOpen = null, sw = null, renaming = null;
const deckList = (notes, today) => { const m = new Map(); for (const n of notes) { const d = m.get(n.deck) || { name: n.deck, kind: n.kind || 'o', n: 0, due: 0 }; d.n++; if (n.due <= today) d.due++; m.set(n.deck, d); } return [...m.values()].sort((a, b) => b.due - a.due || a.name.localeCompare(b.name)); };
const startSwipe = (notes, title, back) => { sw = { q: notes.map((n) => ({ ...n })), total: notes.length, known: 0, seen: 0, missed: new Set(), title, back, today: null }; scrollTo(0, 0); render(); };

const playCard = (n, today) => h('article', { class: 'pcard ' + tint(n.deck), key: n.id }, h('div', { class: 'pct' }, h('span', {}, n.deck), h('span', {}, nextText(n, today))), h('div', { class: 'pcb' }, n.head && h('h3', {}, n.head), rich(n.text)), h('div', { class: 'pcf' }, h('span', { class: 'hint' }, n.from && n.from !== n.deck ? 'From ' + n.from : ''), h('button', { class: 'btn plainb', onclick: () => { editing = { ...n }; render(); } }, 'Edit'), sure2('dn' + n.id, 'Delete', () => saveNote({ id: n.id, del: true }, 'Card deleted'))));
const cardForm = (n, d) => { // write or edit a card
  n.opts = n.opts || { subject: '', test: '', decks: deckList(d.notes, d.today) }; if (n.deck === undefined) { n.deck = deckOpen || (n.opts.decks[0] || {}).name || ''; n.kind = 'o'; if (!n.deck) n.fresh = true; }
  return h('form', { class: 'qc', key: 'cf' + (n.id || 'new'), onsubmit: (e) => { e.preventDefault(); saveNote({ ...(n.id ? { id: n.id } : {}), text: n.text, deck: n.deck, kind: n.kind }, 'Card saved'); } }, h('h2', {}, n.id ? 'Edit card' : 'New card'), h('label', {}, 'What do you want to remember?', h('textarea', { rows: 5, required: true, maxlength: 8000, value: n.text || '', oninput: (e) => { n.text = e.target.value; render(); } })), deckPicker(n),
    h('div', { class: 'acts' }, h('button', { class: 'btn main', disabled: !(n.text || '').trim() || !(n.deck || '').trim() }, 'Save card'), h('button', { class: 'btn', type: 'button', onclick: () => { editing = null; render(); } }, 'Cancel')));
};
function cardsTab(d) {
  const due = d.notes.filter((n) => n.due <= d.today), D = deckList(d.notes, d.today), f = nbFind.toLowerCase();
  if (editing) return cardForm(editing, d);
  if (!d.notes.length) return h('div', { class: 'qc' }, h('h2', {}, 'No cards yet'), h('p', {}, 'Open any solution and press “Make a card”. Highlight what matters, choose a deck, and it becomes a card you can swipe through.'), h('div', {}, h('button', { class: 'btn', onclick: () => { editing = {}; render(); } }, 'Write a card yourself')));
  if (deckOpen && !D.some((x) => x.name === deckOpen)) deckOpen = null;
  if (deckOpen) {
    const list = d.notes.filter((n) => n.deck === deckOpen), dq = list.filter((n) => n.due <= d.today);
    return [h('div', {}, h('button', { class: 'btn plainb back', onclick: () => { deckOpen = null; renaming = null; render(); } }, 'All decks')),
      renaming !== null ? h('form', { class: 'codef wide1', onsubmit: (e) => { e.preventDefault(); const to = renaming.trim(), from = deckOpen; if (!to) return; renaming = null; deckOpen = to; saveNote({ rename: { from, to } }, 'Deck renamed'); } }, h('input', { 'aria-label': 'Deck name', maxlength: 80, value: renaming, oninput: (e) => { renaming = e.target.value; } }), h('button', { class: 'btn main' }, 'Save')) : h('div', { class: 'chead' }, h('h2', {}, deckOpen), h('button', { class: 'btn plainb', onclick: () => { renaming = deckOpen; render(); } }, 'Rename'), h('button', { class: 'btn', onclick: () => { editing = {}; render(); } }, 'Add a card')),
      h('div', { class: 'acts' }, h('button', { class: 'btn main', onclick: () => startSwipe(dq.length ? dq : list, deckOpen) }, dq.length ? 'Swipe ' + dq.length + ' due today' : 'Swipe all ' + list.length)),
      h('div', { class: 'prow', key: 'pr' + deckOpen, tabindex: 0, 'aria-label': 'Cards in ' + deckOpen }, list.map((n) => playCard(n, d.today))), list.length > 1 && h('p', { class: 'hint' }, 'Scroll sideways to see all ' + list.length + ' cards.')];
  }
  const hits = f ? d.notes.filter((n) => (n.text + ' ' + n.deck + ' ' + (n.head || '')).toLowerCase().includes(f)) : null;
  const group = (t, k) => { const l = D.filter((x) => (x.kind === 's' || x.kind === 't' ? x.kind : 'o') === k); return l.length > 0 && h('section', { class: 'dg', key: k }, h('h2', {}, t), h('div', { class: 'decks' }, l.map((x) => h('button', { class: 'deck ' + tint(x.name), key: x.name, onclick: () => { deckOpen = x.name; scrollTo(0, 0); render(); } }, h('b', {}, x.name), h('span', {}, x.n + (x.n === 1 ? ' card' : ' cards')), x.due > 0 && h('span', { class: 'dueb' }, x.due + ' due'))))); };
  return [h('section', { class: 'hero' }, h('div', { class: 'grow' }, h('h2', {}, due.length ? due.length + (due.length === 1 ? ' card' : ' cards') + ' to swipe today' : 'All caught up for today'), h('p', {}, due.length ? 'Swipe left if you remember it, right if you do not.' : 'Cards come back just before you would forget them. You can still go through any deck.')), h('button', { class: 'btn' + (due.length ? ' main big' : ''), onclick: () => startSwipe(due.length ? d.due.map((id) => d.notes.find((n) => n.id === id)).filter(Boolean) : [...d.notes].sort((a, b) => (a.last || 0) - (b.last || 0)), due.length ? 'Due today' : 'All cards') }, due.length ? 'Start swiping' : 'Swipe all cards')),
    h('div', { class: 'rowb' }, h('input', { type: 'search', class: 'find', placeholder: 'Search your cards', 'aria-label': 'Search your cards', oninput: (e) => { nbFind = e.target.value; render(); } }), h('button', { class: 'btn', onclick: () => { editing = {}; render(); } }, 'Write a card')),
    hits ? (hits.length ? h('div', { class: 'prow', key: 'hits' }, hits.slice(0, 60).map((n) => playCard(n, d.today))) : h('p', {}, 'No card has those words.')) : [group('By subject', 's'), group('By test', 't'), group('My decks', 'o')]];
}

/* ---------- swiping ---------- */
let flying = false;
async function judge(known, el) { // left: remembered. right: not yet, so it comes round again in this session
  const n = sw.q[0]; if (!n || flying) return; flying = true;
  if (el && !matchMedia('(prefers-reduced-motion:reduce)').matches) { el._drag = true; el.style.transition = 'transform .22s ease-in, opacity .22s'; el.style.transform = 'translateX(' + (known ? -130 : 130) + '%) rotate(' + (known ? -14 : 14) + 'deg)'; el.style.opacity = '0'; await new Promise((r) => setTimeout(r, 200)); }
  if (navigator.vibrate) navigator.vibrate(known ? 12 : [18, 40, 18]);
  sw.q.shift(); sw.seen++;
  if (known) sw.known++; else { sw.missed.add(n.id); sw.q.splice(Math.min(3, sw.q.length), 0, { ...n, again: true }); }
  flying = false; render();
  try { const x = await post('/api/my/note', { id: n.id, known }); if (sw) { sw.goal = x.goal; sw.streak = x.streak; if (x.first) toast('Daily card goal done. ' + x.streak.cur + '-day streak!'); if (sw.q.length === 0) render(); } } catch (e) { toast(e.message, true); }
}
function drag(e) {
  const el = e.currentTarget; if (flying || e.target.closest('button,a')) return;
  const x0 = e.clientX, y0 = e.clientY, t0 = Date.now(); let dx = 0, on = false;
  el.onpointermove = (v) => { dx = v.clientX - x0; if (!on && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(v.clientY - y0)) { on = true; el._drag = true; el.setPointerCapture(v.pointerId); } if (!on) return; el.style.transition = 'none'; el.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 22 + 'deg)'; el.dataset.side = dx < -40 ? 'yes' : dx > 40 ? 'no' : ''; };
  const end = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; if (!on) return; const fast = Math.abs(dx) / (Date.now() - t0) > 0.6 && Math.abs(dx) > 40; if (Math.abs(dx) > 100 || fast) return judge(dx < 0, el); el.style.transition = 'transform .2s'; el.style.transform = ''; el.dataset.side = ''; setTimeout(() => { el._drag = false; }, 220); };
  el.onpointerup = end; el.onpointercancel = end;
}
addEventListener('keydown', (e) => { if (!sw || !sw.q.length || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); judge(e.key === 'ArrowLeft', document.querySelector('.swipe .top1')); } });
function swiper() {
  const n = sw.q[0], end = () => { const b = sw.back; sw = null; if (b) go(b); else load(true); };
  if (!n) {
    const m = sw.missed.size;
    return [h('section', { class: 'hero res', key: 'swd' }, h('div', { class: 'grow' }, h('span', { class: 'pill ok' }, 'Deck done'), h('h1', {}, sw.total + (sw.total === 1 ? ' card' : ' cards')), h('p', {}, (sw.total - m) + ' remembered first time' + (m ? ', ' + m + ' needed another look.' : '.') + ' Each card comes back tomorrow, then less and less often as you keep remembering it.' + (sw.streak && sw.streak.cur ? ' You are on a ' + sw.streak.cur + '-day streak.' : ''))), h('div', { class: 'rowb' }, h('button', { class: 'btn main big', onclick: end }, 'Done'), m > 0 && h('button', { class: 'btn', onclick: () => { const ids = sw.missed, all = page.d.notes || []; startSwipe(all.filter((x) => ids.has(x.id)), sw.title, sw.back); } }, 'Swipe the hard ones again'))), remindCard()];
  }
  return h('div', { class: 'swipe', key: 'sw' }, h('div', { class: 'spread' }, h('button', { class: 'btn plainb back', onclick: end }, 'Stop'), h('b', {}, sw.title), h('span', { class: 'hint' }, sw.q.length + ' left')), h('div', { class: 'pbar' }, h('i', { style: 'width:' + Math.round((sw.known / (sw.known + sw.q.length)) * 100) + '%' })),
    h('div', { class: 'pile' }, sw.q[2] && h('div', { class: 'pcard back2', 'aria-hidden': 'true', key: 'b2' }), sw.q[1] && h('div', { class: 'pcard back1', 'aria-hidden': 'true', key: 'b1' }),
      h('article', { class: 'pcard top1 ' + tint(n.deck), key: n.id + ':' + sw.seen, onpointerdown: drag }, h('span', { class: 'stamp yes' }, 'I remember'), h('span', { class: 'stamp no' }, 'Not yet'), h('div', { class: 'pct' }, h('span', {}, n.deck), n.again && h('span', {}, 'Once more')), h('div', { class: 'pcb' }, n.head && h('h3', {}, n.head), rich(n.text)))),
    h('div', { class: 'swb' }, h('button', { class: 'btn yes', onclick: () => judge(true, document.querySelector('.swipe .top1')) }, '← I remember'), h('button', { class: 'btn no', onclick: () => judge(false, document.querySelector('.swipe .top1')) }, 'Not yet →')), h('p', { class: 'hint ctr' }, 'Swipe left if you remember it, right if you do not.'));
}

/* ---------- reminders ---------- */
let rem = null, remBusy = false;
const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, standalone = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
const time12 = (t) => new Date('2020-01-01T' + t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
async function remindOn(time) {
  remBusy = true; render();
  try {
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked for this site. Allow them in your browser settings, then try again.');
    const reg = await navigator.serviceWorker.ready, key = Uint8Array.from(atob(rem.key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const s = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    rem = await post('/api/my/remind', { endpoint: s.endpoint, time }); toast('Done. We will remind you at ' + time12(rem.time) + '.');
  } catch (e) { toast(e.name === 'AbortError' ? 'This browser could not turn on reminders. Try Chrome.' : e.message, true); }
  remBusy = false; render();
}
function remindCard(always) {
  if (!rem) return null;
  if (rem.on && !always) return null;
  if (!always && store.get('arena_noremind')) return null;
  if (!canPush) return ios && !standalone() ? h('section', { class: 'qc', key: 'rem' }, h('h2', {}, 'Get a daily reminder'), h('p', {}, 'On iPhone, first add Prelims Arena to your home screen: tap the Share button, then “Add to Home Screen”. Open it from there and turn on reminders.')) : always ? h('section', { class: 'qc', key: 'rem' }, h('h2', {}, 'Daily reminder'), h('p', {}, 'This browser cannot show reminders. Try Chrome on Android, or your computer.')) : null;
  const pick = rem.pick || rem.time, set = async (t) => { rem.pick = t; if (rem.on) try { rem = await post('/api/my/remind', { time: t }); toast('Reminder moved to ' + time12(t)); } catch (e) { toast(e.message, true); } render(); };
  return h('section', { class: 'qc', key: 'rem' }, h('h2', {}, rem.on ? 'Daily reminder is on' : 'Never lose your streak'), h('p', {}, 'One short reminder a day, only when a test or cards are waiting, and one 10 minutes before a live class.'), h('div', { class: 'chips' }, ['07:00', '13:00', '19:00', '21:30'].map((t) => h('button', { class: 'chip' + (pick === t ? ' on' : ''), 'aria-pressed': String(pick === t), onclick: () => set(t) }, time12(t))), h('input', { type: 'time', class: 'timein', 'aria-label': 'Another time', value: pick, onchange: (e) => { if (e.target.value) set(e.target.value); } })),
    h('div', { class: 'acts' }, rem.on ? h('button', { class: 'btn', onclick: async () => { try { rem = await post('/api/my/remind', { off: true }); toast('Reminders are off'); } catch (e) { toast(e.message, true); } render(); } }, 'Turn off') : h('button', { class: 'btn main', disabled: remBusy, onclick: () => remindOn(pick) }, 'Remind me at ' + time12(pick)), !rem.on && !always && h('button', { class: 'btn plainb', onclick: () => { store.set('arena_noremind', '1'); render(); } }, 'No thanks')));
}

/* ---------- today in the Arena ---------- */
function goals(d) {
  const t = d.test && d.test.today ? d.test : null, g = d.goal, want = g.done ? g.n : Math.min(g.goal, g.n + d.due), rows = [];
  if (t) rows.push([t.state === 'done', 'Take today’s test', t.state === 'done' ? t.score + ' of ' + t.max : t.n + ' questions', '/test/' + t.date]);
  if (d.notes) rows.push([g.done || !d.due, 'Swipe your cards', g.done ? g.n + ' swiped today' : d.due ? g.n + ' of ' + want : 'None due today', '/revise']); else rows.push([false, 'Make your first card', 'From any solution', t ? '/test/' + t.date : '/tests']);
  if (d.mistakes) rows.push([false, 'Fix a mistake', d.mistakes + ' waiting', '/mistakes']);
  if (d.live) rows.push([true, 'Live class', 'Attended', '/analysis']);
  const s = d.streak.cur, safe = d.strip[6].hit;
  return h('section', { class: 'qc goals' }, h('div', { class: 'wk' }, h('div', {}, h('b', { class: 'big' }, s), h('span', {}, s === 1 ? ' day streak' : ' day streak'), h('span', { class: 'hint blk' }, safe ? 'Today is counted. Best ' + d.streak.best + '.' : s ? 'Finish one thing today to keep it.' : 'Finish one thing today to start it.')), h('div', { class: 'wkd' }, d.strip.map((x) => h('span', { class: (x.hit ? 'hit' : '') + (x.today ? ' here' : ''), role: 'img', 'aria-label': nice(x.date) + (x.hit ? ', done' : ', not done') }, h('b', {}, x.hit ? '✓' : Number(x.date.slice(8))), h('span', {}, new Date(x.date + 'T00:00:00').toLocaleDateString([], { weekday: 'short' })))))),
    h('ul', { class: 'todo' }, rows.map(([ok, a, b, href]) => h('li', { key: a }, h('a', { href, 'data-nav': true, class: ok ? 'ok' : '' }, h('span', { class: 'tick' }, ok ? '✓' : ''), h('b', { class: 'grow' }, a), h('span', { class: 'hint' }, b))))));
}
const cardTease = (d) => d.top && h('a', { class: 'tease', href: '/revise', 'data-nav': true }, h('div', { class: 'pcard ' + tint(d.top.deck) }, h('div', { class: 'pct' }, h('span', {}, d.top.deck), h('span', {}, d.due + ' due')), h('div', { class: 'pcb' }, rich(d.top.text, 'clamp3'))), h('span', { class: 'btn main' }, 'Still remember this? Start swiping'));
