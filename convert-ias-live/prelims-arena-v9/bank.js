'use strict';
// The question bank: every question on its own, whichever test it came in with.
// A test keeps its own copy of a question; `bid` on that copy points back here.
const fs = require('fs'), path = require('path');

module.exports = function (C) {
  const { db, uid, str, fail, cleanQuestion, ready } = C, FILE = path.join(C.DATA, 'questions.json');
  const items = new Map(); // id -> { id, q, at, from, off }
  const byText = new Map(); // wording -> id, so the same question uploaded twice is recognised
  let dirty = false;
  const flush = () => { if (dirty) { C.write(FILE, [...items.values()]); dirty = false; } };
  const touch = () => { dirty = true; C.poke(); };

  const flat = (t) => t.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\p{M}]+/gu, '');
  function wording(q) {
    const t = flat(q.text), o = q.options.map(flat).sort().join('|');
    return t.length + o.length < 14 && !q.image ? '' : t + '#' + o + '#' + (q.image || '');
  }
  const body = (q) => { const { id, bid, check, ...x } = q; return x; };
  const plain = (q) => JSON.stringify(Object.entries(body(q)).filter(([k, v]) => !(v === '' || (k === 'tags' && !v.length))).sort((a, b) => (a[0] < b[0] ? -1 : 1))), sameBody = (a, b) => plain(a) === plain(b);
  const full = (q) => !!(q.text.trim() || q.image) && q.options.some((o) => o.trim());
  const index = (it) => { const w = wording(it.q); if (w && !byText.has(w)) byText.set(w, it.id); };
  const unindex = (it) => { const w = wording(it.q); if (byText.get(w) === it.id) byText.delete(w); };
  function put(q, from, id) { const it = { id: id || uid(), q: body(q), at: Date.now(), from: str(from, 200) }; items.set(it.id, it); index(it); touch(); return it; }

  // Called whenever a test is saved. Returns how many questions were already in the bank.
  function learn(set, old) {
    const before = new Map(((old && old.questions) || []).map((q) => [q.id, q])), here = new Set(), fixed = {}; let seen = 0;
    for (const q of set.questions) {
      const was = before.get(q.id);
      if (!q.bid && was && was.bid) q.bid = was.bid;
      if (q.bid && here.has(q.bid)) q.bid = ''; // a duplicate inside one test becomes its own question once it differs
      if (!q.bid) {
        if (!full(q)) continue;
        const hit = byText.get(wording(q)), it = hit && items.get(hit);
        if (it && here.has(hit)) continue;
        if (it) { q.bid = hit; if (it.off) { it.off = false; touch(); } if (!was) seen++; fill(q, it); fixed[q.id] = { kind: q.kind, subject: q.subject, solution: q.solution, solutionImage: q.solutionImage, tags: q.tags }; } else q.bid = put(q, set.title).id;
      } else if (!items.has(q.bid)) put(q, set.title, q.bid);
      else if (was && !sameBody(was, q)) { const it = items.get(q.bid); if (full(q)) { unindex(it); it.q = body(q); index(it); touch(); } } // a correction in a test corrects the bank
      here.add(q.bid);
    }
    return { seen, fixed };
  }
  // The same question uploaded again: each copy keeps what it has and borrows what it lacks.
  function fill(q, it) {
    const b = it.q; let ch = false;
    const tags = [...new Set([...(q.tags || []), ...(b.tags || [])])].slice(0, 12);
    if (!q.subject && b.subject) q.subject = b.subject; else if (q.subject && !b.subject) { b.subject = q.subject; ch = true; }
    if (!q.solution && !q.solutionImage && (b.solution || b.solutionImage)) { q.solution = b.solution; q.solutionImage = b.solutionImage; } else if (q.solution && !b.solution && !b.solutionImage) { b.solution = q.solution; ch = true; }
    if (b.correct === null && q.correct !== null) { b.correct = q.options.indexOf(q.options[q.correct]) >= 0 ? b.options.findIndex((o) => flat(o) === flat(q.options[q.correct])) : null; if (b.correct < 0) b.correct = null; ch = true; }
    if (/csat/i.test(q.subject || '')) q.kind = ''; else if (!q.kind && b.kind) q.kind = b.kind; else if (q.kind && !b.kind) { b.kind = q.kind; ch = true; }
    if (q.solution !== b.solution && /\*\*|\[i\]|\n/.test(q.solution) && flat(q.solution.replace(/\[\/?i\]/g, '')) === flat(b.solution.replace(/\[\/?i\]/g, ''))) { b.solution = q.solution; ch = true; } // same words, now with the paper's formatting
    if (tags.length !== (b.tags || []).length) { b.tags = tags; ch = true; }
    q.tags = [...tags]; if (ch) touch();
  }

  // A record of where a question was used, kept even after that test or class is deleted.
  function keepUse(k, id) {
    const U = uses(); for (const [bid, l] of U) for (const u of l) if (u.k === k && u.id === id && !u.gone) { const it = items.get(bid); it.log = [...(it.log || []).filter((x) => !(x.k === k && x.id === id)), { ...u, gone: true }].slice(-50); touch(); }
  }
  // Where each question sits and where students have already met it.
  function uses() {
    const m = new Map(), byQid = new Map(), add = (id, u) => { if (!items.has(id)) return; if (!m.has(id)) m.set(id, []); const l = m.get(id); if (!l.some((x) => x.k === u.k && x.id === u.id)) l.push(u); };
    for (const s of db.sets) for (const q of s.questions) if (q.bid) { byQid.set(s.id + q.id, q.bid); add(q.bid, { k: 'set', id: s.id, t: s.title, at: s.updatedAt }); }
    const find = (q, setId) => q.bid || byQid.get(setId + q.id) || byText.get(wording(q));
    for (const d of C.days()) for (const q of d.questions) { const b = find(q, d.setId); if (b) add(b, { k: 'day', id: d.date, t: d.title, at: d.opens || Date.parse(d.date + 'T00:00:00+05:30'), where: C.where(d), ...(C.isOut(d) ? {} : { plan: true }) }); }
    for (const s of db.sessions) for (const r of s.rounds) if (!r.void) { const b = find(r.q, s.setId); if (b) add(b, { k: 'live', id: s.id, t: s.title, at: r.startedAt, where: 'Live Test' }); }
    for (const it of items.values()) for (const u of it.log || []) add(it.id, u);
    for (const l of m.values()) l.sort((a, b) => (a.k === 'set') - (b.k === 'set') || !!a.plan - !!b.plan || b.at - a.at); // the most recent test students took comes first
    return m;
  }
  const given = (l) => !!l && l.some((x) => x.k !== 'set');
  const newest = () => [...items.values()].filter((x) => !x.off);

  function match(f) {
    const U = uses(), words = str(f.find, 100).toLowerCase().split(/\s+/).filter(Boolean), tags = Array.isArray(f.tags) ? f.tags : [];
    const list = newest().filter((it) => {
      const q = it.q, u = U.get(it.id);
      if (f.subject && (f.subject === '-' ? q.subject : q.subject !== f.subject)) return false;
      if (f.kind && (f.kind === '-' ? q.kind : q.kind !== f.kind)) return false;
      if (tags.length && !tags.every((t) => (q.tags || []).includes(t))) return false;
      if (f.used === 'new' && given(u)) return false;
      if (f.used === 'given' && !given(u)) return false;
      if (f.used === 'loose' && u) return false;
      if (f.set && !(u || []).some((x) => x.k === 'set' && x.id === f.set)) return false;
      if (f.skip && (u || []).some((x) => x.k === 'set' && x.id === f.skip)) return false; // already in the test being filled
      if (!words.length) return true;
      const hay = (q.text + ' ' + q.options.join(' ') + ' ' + (q.tags || []).join(' ')).toLowerCase(); return words.every((w) => hay.includes(w));
    }).reverse();
    return { list, U };
  }
  const get = (ids) => [...new Set(Array.isArray(ids) ? ids : [])].slice(0, 500).map((i) => items.get(i)).filter((x) => x && !x.off);
  const cleanTags = (v) => [...new Set((Array.isArray(v) ? v : []).map((x) => str(x, 40).replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 12);

  const ops = {
    bankFind(m) {
      const { list, U } = match(m), tally = (f) => { const c = new Map(); for (const it of newest()) for (const k of f(it.q)) c.set(k, (c.get(k) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
      return { total: list.length, all: newest().length, ids: list.map((x) => x.id), subjects: tally((q) => [q.subject || '-']), kinds: Object.fromEntries(tally((q) => [q.kind || '-'])), tags: tally((q) => q.tags || []).slice(0, 200),
        rows: list.slice(0, Math.min(500, Number(m.show) || 40)).map((it) => ({ id: it.id, q: it.q, ready: ready(it.q), uses: U.get(it.id) || [] })) };
    },
    bankTag(m) { // subject and tags for many questions at once, in the bank and in the tests that hold them
      const list = get(m.ids), addT = cleanTags(m.add), drop = cleanTags(m.drop), hit = new Set(list.map((x) => x.id));
      const fix = (q) => { if (typeof m.subject === 'string') q.subject = str(m.subject, 60).trim(); if (['s', 'c', ''].includes(m.kind)) q.kind = m.kind; q.tags = cleanTags([...(q.tags || []).filter((t) => !drop.includes(t)), ...addT]); };
      for (const it of list) fix(it.q);
      const sets = db.sets.filter((s) => { const l = s.questions.filter((q) => hit.has(q.bid)); l.forEach(fix); return l.length; });
      for (const s of sets) { s.updatedAt = Math.max(Date.now(), s.updatedAt + 1); s.tok = ''; C.refresh(s); }
      touch(); C.saveMain(); return { n: list.length };
    },
    bankDrop(m) {
      const U = uses(), list = get(m.ids), go = list.filter((x) => !(U.get(x.id) || []).some((u) => u.k === 'set'));
      if (!go.length) fail('These questions are still in a test. Remove them from the test first.');
      for (const x of go) x.off = true; touch(); return { n: go.length, kept: list.length - go.length };
    },
    bankMake(m, by) { // a new test, or more questions for one that exists
      const list = get(m.ids); if (!list.length) fail('Choose some questions first.');
      let set = m.setId ? db.sets.find((x) => x.id === m.setId) || fail('That test no longer exists.') : null;
      const have = new Set(set ? set.questions.map((q) => q.bid) : []), add = list.filter((x) => !have.has(x.id));
      if (set && set.questions.length + add.length > 500) fail('A test can hold up to 500 questions.');
      const qs = add.map((x) => cleanQuestion({ ...JSON.parse(JSON.stringify(x.q)), id: '', bid: x.id }));
      if (set) { set.questions.push(...qs); set.updatedAt = Math.max(Date.now(), set.updatedAt + 1); set.tok = ''; set.by = by; C.refresh(set); }
      else { set = { id: uid(), title: str(m.title, 200).trim() || 'New test', updatedAt: Date.now(), by, questions: qs }; db.sets.unshift(set); }
      C.saveMain(); return { id: set.id, n: qs.length, skipped: list.length - add.length };
    },
    setUses(m) { // for one test: which of its questions students or other tests already have
      const s = db.sets.find((x) => x.id === m.id), U = uses(), o = {};
      if (s) for (const q of s.questions) { const l = (U.get(q.bid) || []).filter((u) => !(u.k === 'set' && u.id === s.id) && !(u.k === 'day' && (C.days().find((d) => d.date === u.id) || {}).setId === s.id) && !(u.k === 'live' && (db.sessions.find((x) => x.id === u.id) || {}).setId === s.id)); if (l.length) o[q.id] = l; }
      return o;
    },
  };

  if (fs.existsSync(FILE)) for (const it of JSON.parse(fs.readFileSync(FILE, 'utf8'))) { items.set(it.id, it); index(it); }
  function adopt() { // tests saved before the bank existed, or restored from a backup
    let n = 0; for (const s of [...db.sets].reverse()) { const miss = s.questions.some((q) => !q.bid || !items.has(q.bid)); if (miss) { learn(s, s); n++; } }
    for (const d of C.days()) for (const q of d.questions) if (!q.bid && full(q) && !byText.has(wording(q))) put(q, d.title); // the test itself was deleted since
    if (n) C.saveMain();
  }
  adopt();
  return { flush, learn, ops, keepUse, adopt, cleanTags, size: () => newest().length, dump: () => [...items.values()],
    restore(l) { for (const it of Array.isArray(l) ? l : []) if (it && /^[\w-]{4,40}$/.test(it.id) && it.q && !items.has(it.id)) { const { id, bid, check, ...q } = cleanQuestion(it.q); const x = { id: it.id, q, at: Number(it.at) || Date.now(), from: str(it.from, 200), off: !!it.off, ...(Array.isArray(it.log) ? { log: it.log.slice(-50).map((u) => ({ k: u.k === 'live' ? 'live' : 'day', id: str(u.id, 40), t: str(u.t, 200), at: Number(u.at) || 0, where: str(u.where, 40), gone: true })) } : {}) }; items.set(x.id, x); index(x); dirty = true; } adopt(); } };
};
