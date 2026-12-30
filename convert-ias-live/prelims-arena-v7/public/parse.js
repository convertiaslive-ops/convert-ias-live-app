'use strict';
// Turns the text of a question paper (PDF or pasted) into questions.
(function (root) {
  const NUM = /^\s*(?:Q(?:uestion|ues)?\s*[.:]?\s*(?:No\.?\s*)?)?(\d{1,3})\s*[.):]+\s*(.*)$/i, QN = /^\s*Q(?:uestion|ues)?\s*[.:]?\s*(?:No\.?\s*)?(\d{1,3})\b\s*[.):\-]*\s*(.*)$/i, Q = /^\s*Q(?:uestion|ues)?\s*[.):]\s*(\D.*)$/i;
  const OPT = /^\s*[([]?([A-Fa-f])\s*[).\]:]\s*(.*)$/;
  const LETTER = '(?:option\\s*)?[(\\[]?\\s*([A-Fa-f1-6])\\s*(?:[)\\].,:]|\\s|$)';
  const ANS = new RegExp('^\\s*(?:(?:correct|right)\\s+)?(?:answer|ans|key|correct|उत्तर)(?:\\s*key|\\s+is|\\s+option)?\\s*[:.\\-–=)]*\\s*' + LETTER + '\\s*(.*)$', 'i');
  const OPTIS = /^\s*(?:(?:explanation|exp|solution|sol)\s*[:.)\-–]*\s*)?option\s*[(\[]?([a-f])[)\]]?\s+is\s+(?:the\s+)?(?:correct|right)\b(.*)$/i;
  const SOL = /^\s*(?:solution|explanation|sol|exp|हल|व्याख्या)\s*[:.)\-–]+\s*(.*)$/i, SOLBARE = /^\s*(?:solution|explanation|व्याख्या)\s*$/i;
  const TIME = /^\s*time\s*[:\-=]?\s*(\d+)\s*(m)?/i, MARK = /^\s*marks?\s*[:\-=]?\s*\+?(\d+(?:\.\d+)?)(?:\s*[,/]\s*[-−]?(\d+(?:\.\d+)?))?/i;
  const SUBJ = /^\s*(?:subject|topic|section)\s*[:.)\-–]+\s*(.+)$/i, META = /^\s*(?:source|sub-?theme|theme|relevance|reference|difficulty|type|level)\s*[:.)\-–]+/i;
  const TAGS = /^\s*(?:tags?|keywords?|topic|sub-?topic|theme|sub-?theme)\s*[:.)\-–]+\s*(.+)$/i;
  const KIND = /^\s*(?:type|nature|category|question\s*type)\s*[:.)\-–]+\s*(static|current)\b/i, KINDH = /^\s*(?:(?:part|section)\s*[-–:]?\s*[A-D0-9IVX]*\s*[-–:.)]*\s*)?(static|current)(?:\s+affairs)?(?:\s+(?:part|portion|section|questions?))?\s*:?\s*$/i;
  const LINK = /^\s*(?:(?:pib\s*)?(?:link|source|url)\s*[:.)\-–]+\s*)?(https?:\/\/\S+)\s*$/i;
  const MARKER = /^\s*(?:\d{1,2}\s*[.)]|[(\[]?(?:i{1,3}|iv|v|vi{0,3})[.)\]]|[•●▪■◦➢✓❖\-–]\s|statement|assertion|reason|which|select|how many|choose|what|codes?\b|in the context|with reference|given|list|pairs?)/i;
  const idx = (c) => (/\d/.test(c) ? Number(c) - 1 : c.toUpperCase().charCodeAt(0) - 65);
  const ALIAS = [[/polit|constitution|governance/i, /polit|constitution|governance/i], [/econom/i, /econom/i], [/geograph/i, /geograph/i], [/environ|ecolog|biodivers/i, /environ|ecolog/i], [/art|culture/i, /art|culture/i], [/histor|modern india|medieval|ancient|freedom struggle/i, /histor/i], [/science|s\s*&\s*t|technolog/i, /science/i], [/current|affairs/i, /current/i], [/international|\bIR\b/i, /international/i], [/csat|aptitude|reasoning|comprehension/i, /csat/i]];
  function subjectOf(text, subjects) {
    const t = text.trim().toLowerCase();
    const hit = subjects.find((s) => s.toLowerCase() === t) || subjects.find((s) => t.length < 60 && t.includes(s.toLowerCase()));
    if (hit) return hit;
    for (const [a, b] of ALIAS) if (a.test(text)) { const s = subjects.find((x) => b.test(x)); if (s) return s; }
    return '';
  }

  // Puts back the bold and italic of the paper around a piece of a line. **bold**, [i]italic[/i]
  function fmt(l, tail) {
    const at = l.z ? l.t.lastIndexOf(tail) : -1; if (at < 0 || !tail) return tail;
    let out = '', i = 0;
    while (i < tail.length) {
      const c = l.z[at + i] || '0'; let j = i; while (j < tail.length && ((l.z[at + j] || '0') === c || /\s/.test(tail[j]))) j++;
      const raw = tail.slice(i, j), s = raw.trim(), a = raw.slice(0, raw.length - raw.trimStart().length), b = raw.slice(raw.trimEnd().length);
      out += c === '0' || !s ? raw : a + s.split(/( {3,})/).map((x) => (/^ *$/.test(x) ? x : (c & 1 ? '**' : '') + (c & 2 ? '[i]' + x + '[/i]' : x) + (c & 1 ? '**' : ''))).join('') + b; // each table cell keeps its own
      i = j;
    }
    return out;
  }
  // One more line of a solution, keeping its paragraphs, bullets and indents.
  const grow = (s, l, t) => (!s ? '' : s + (l.gap ? '\n\n' : l.wrap && !MARKER.test(l.t) ? ' ' : '\n')) + (l.ind && /^\s*(?:[•●▪■◦➢✓❖\-–]\s|\(?[a-z0-9]{1,3}[.)]\s)/i.test(t) ? '\u2003'.repeat(Math.min(3, l.ind)) : '') + fmt(l, t);
  function tidy(s) { // joins bold that ran over a line end, and drops the indent every bullet shares
    s = s.replace(/\*\*( ?)\*\*/g, '$1').replace(/\[\/i\]( ?)\[i\]/g, '$1').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
    const w = [...s.matchAll(/(?:^|\n)(\u2003*)(?=[•●▪■◦➢✓❖\-–(a-z0-9])/gi)].filter((m) => /^\n?\u2003*(?:[•●▪■◦➢✓❖\-–]\s|\(?[a-z0-9]{1,3}[.)]\s)/i.test(s.slice(m.index))).map((m) => m[1].length), k = w.length ? Math.min(...w) : 0;
    return (k ? s.replace(new RegExp('(^|\\n)\\u2003{' + k + '}', 'g'), '$1') : s).trim();
  }

  // "1. (b)  2. (c)  3. (a)" or a row of numbers above a row of letters
  const PAIR = /(?:Q\.?\s*)?(\d{1,3})\s*[.):\-–]*\s*[(\[]?([a-dA-D])[)\]]?(?=[\s,;|]|$)/g;
  function takeKey(lines) {
    const key = new Map(), used = new Set(), cand = [];
    lines.forEach((l, i) => {
      const t = l.t, got = [...t.matchAll(PAIR)], cover = got.reduce((n, m) => n + m[0].replace(/\s/g, '').length, 0) / Math.max(1, t.replace(/[\s,;|]/g, '').length);
      if (got.length && cover > 0.85) return cand.push({ i, pairs: got.map((m) => [Number(m[1]), idx(m[2])]) });
      const nums = /^\D{0,12}((?:\d{1,3}\s+){3,}\d{1,3})\s*$/.exec(t), next = lines[i + 1];
      if (nums && next) { const L = next.t.match(/(?<![A-Za-z])[(\[]?([a-dA-D])[)\]]?(?![A-Za-z])/g) || [], N = nums[1].trim().split(/\s+/); if (L.length === N.length) cand.push({ i, also: i + 1, pairs: N.map((n, k) => [Number(n), idx(L[k].replace(/[^A-Za-z]/g, ''))]) }); }
    });
    let run = [];
    const flush = () => { if (run.reduce((n, c) => n + c.pairs.length, 0) >= 4) for (const c of run) { used.add(c.i); if (c.also) used.add(c.also); for (const [n, a] of c.pairs) if (!key.has(n)) key.set(n, a); } run = []; };
    for (const c of cand) { const p = run[run.length - 1]; if (p && c.i - (p.also || p.i) > 3) flush(); run.push(c); }
    flush();
    return { key, rest: lines.filter((l, i) => !used.has(i) && !(key.size && /^\s*(?:answer\s*keys?|answers|q\.?\s*no\.?.*ans.*)\s*:?\s*$/i.test(l.t))) };
  }

  function parsePaper(input, def) {
    const subjects = def.subjects || [], { key, rest: lines } = takeKey(input), out = [];
    let q = null, mode = '', gap = false, section = '', source = '', kind = def.kind || '';
    const start = (n, t) => { q = { num: n, text: t, options: [], correct: null, subject: section, kind, tags: [], solution: '', source, image: '', solutionImage: '', check: '', time: def.time, marks: def.marks, neg: def.neg }; out.push(q); mode = 'text'; };
    const PRE = /^\s*Q(?:uestion|ues)?\s*[.:]?\s*(?:No\.?\s*)?\d{1,3}\b/i, prefixed = lines.filter((l) => PRE.test(l.t)).length >= 5;
    const isStart = (i) => { // a numbered line starts a question only if options follow it
      const m = QN.exec(lines[i].t) || NUM.exec(lines[i].t), plain = !m && Q.exec(lines[i].t);
      if (!m && !plain) return null;
      const n = m ? Number(m[1]) : null, pre = /^\s*Q/i.test(lines[i].t);
      if (prefixed && !pre) return null;
      if (q && q.num != null && n != null && !pre && n !== 1 && (n <= q.num || n > q.num + 5)) return null;
      for (let j = i + 1, list = 0; j < lines.length && j < i + 60; j++) {
        const o = OPT.exec(lines[j].t);
        if (o && o[1].toUpperCase() === 'A') return m ? [n, m[2]] : [null, plain[1]];
        if (PRE.test(lines[j].t)) return null;
        const k = !pre && NUM.exec(lines[j].t);
        if (k && Number(k[1]) === list + 1) list++; // statements 1, 2, 3 inside the question
        else if (k && (Number(k[1]) === n || (q && n === 1 && !list))) return null; // the real question is further down
      }
      return null;
    };
    const add = (s, l, t) => (!s ? t : s + (l.wrap && !MARKER.test(l.t) ? ' ' : '\n') + t);
    lines.forEach((l, i) => {
      const ln = l.t;
      if (gap && !l.z && !l.gap && ln.trim()) l = { ...l, gap: true };
      if (!ln.trim()) { gap = true; return; }
      const wasGap = gap; gap = false;
      let m;
      if (!q || q.options.length >= 2) { const s = isStart(i); if (s) return start(s[0], s[1].trim()); }
      if ((m = LINK.exec(ln))) { if (q && q.options.length) q.source = m[1]; else if (!q) source = m[1]; return; }
      if (def.loose && !q && /^\s*title\s*:/i.test(ln)) return;
      if ((m = KIND.exec(ln))) { const k = m[1].toLowerCase()[0]; if (q && q.options.length >= 2) q.kind = k; else if (!q) kind = k; return; }
      if ((!q || q.options.length >= 2) && (m = KINDH.exec(ln))) { kind = m[1].toLowerCase()[0]; section = kind === 'c' ? subjectOf('current affairs', subjects) : ''; mode = 'done'; return; }
      if ((m = SUBJ.exec(ln)) && ln.length < 90) { const s = subjectOf(m[1], subjects) || (def.loose && m[1].trim().length < 40 ? m[1].trim() : ''); if (s) { if (q && q.options.length) q.subject = s; if (!q || /section/i.test(ln)) section = s; return; } }
      if (q && q.options.length >= 2 && ln.length < 160 && (m = TAGS.exec(ln))) { q.tags = [...new Set([...q.tags, ...m[1].split(/[,;|]/).map((x) => x.trim().slice(0, 40)).filter(Boolean)])].slice(0, 12); return; }
      if ((!q || q.options.length >= 2) && ln.trim().length < 40 && subjects.some((s) => s.toLowerCase() === ln.trim().toLowerCase())) { section = subjectOf(ln, subjects); mode = 'done'; return; }
      if (q && q.options.length >= 2) {
        if ((m = OPTIS.exec(ln))) { const c = idx(m[1]); if (q.correct === null && c < q.options.length) q.correct = c; mode = 'sol'; const t = m[2].replace(/^[\s.:,)\-–]*(?:answer|option)?[\s.:,)\-–]*/i, ''); if (t) q.solution = grow(q.solution, l, t); return; }
        if (q.correct === null && (m = ANS.exec(ln))) { const c = idx(m[1]); if (c < q.options.length) { q.correct = c; mode = 'ans'; const t = m[2].replace(/^(?:solution|explanation|sol|exp)\s*[:.)\-–]*\s*/i, '').trim(); if (t.length > 3) { q.solution = fmt(l, t); mode = 'sol'; } return; } }
        if ((m = SOL.exec(ln)) || (SOLBARE.test(ln) && (m = ['', '']))) {
          const a = q.correct === null && /^[(\[]?([a-fA-F])\s*[)\].:]\s*(.*)$/.exec(m[1]);
          let t = m[1]; if (a && idx(a[1]) < q.options.length) { q.correct = idx(a[1]); t = a[2]; }
          mode = 'sol'; if (t) q.solution = grow(q.solution, l, t); return;
        }
        if (mode !== 'sol' && (m = TIME.exec(ln))) { q.time = Math.min(3600, Number(m[1]) * (m[2] ? 60 : 1)); return; }
        if (mode !== 'sol' && (m = MARK.exec(ln))) { q.marks = Number(m[1]); if (m[2]) q.neg = Number(m[2]); return; }
        if (META.test(ln)) { mode = 'skip'; return; }
        // List I / List II items look like options; the real ones come after them
        if (mode === 'opt' && (m = OPT.exec(ln)) && idx(m[1]) === 0 && q.options.length >= 3 && q.correct === null) { q.text = add(q.text, { t: '1.', wrap: false }, q.options.map((o, k) => 'ABCDEF'[k] + '. ' + o).join('\n')) + (q.after ? '\n' + q.after : ''); q.options = []; q.after = ''; }
      }
      if (q && (mode === 'text' || mode === 'opt') && (m = OPT.exec(ln)) && idx(m[1]) === q.options.length) {
        let t = m[2]; mode = 'opt';
        for (;;) { // several options on one line
          const nx = 'ABCDEF'[q.options.length + 1], k = nx && new RegExp('\\s+(?:[(\\[](?:' + nx + '|' + nx.toLowerCase() + ')\\s*[)\\]]|(?:' + nx + '|' + nx.toLowerCase() + ')\\s*[).])\\s*').exec(' ' + t);
          if (!k) break;
          q.options.push(t.slice(0, Math.max(0, k.index - 1)).trim()); t = (' ' + t).slice(k.index + k[0].length);
        }
        const e = /\s+(?:ans(?:wer)?)\s*[:.)\-–]+\s*[(\[]?([a-f])[)\]]?\s*$/i.exec(t);
        if (e) { t = t.slice(0, e.index); q.correct = idx(e[1]); }
        q.options.push(t.trim()); return;
      }
      if (!q) { if (def.loose) start(null, ln.trim()); return; }
      if (def.loose && wasGap && q.options.length >= 2 && mode !== 'sol' && mode !== 'ans') return start(null, ln.trim());
      const t = ln.trim();
      if (mode === 'text') q.text = add(q.text, l, t);
      else if (mode === 'opt') {
        if (q.options.length >= 3 && !l.wrap && /^(?:codes?|select|choose|which)\b/i.test(t)) q.after = add(q.after || '', l, t); // heading between List I and the options
        else q.options[q.options.length - 1] = (q.options[q.options.length - 1] + ' ' + t).trim();
      } else if (mode === 'sol' || mode === 'ans') { q.solution = grow(q.solution, l, t); mode = 'sol'; }
    });
    const good = out.filter((x) => x.options.length >= 2);
    for (const x of good) {
      delete x.after;
      if (x.correct === null && key.has(x.num) && key.get(x.num) < x.options.length) x.correct = key.get(x.num);
      x.text = x.text.replace(/\n{2,}/g, '\n').trim(); x.solution = tidy(x.solution);
      if (x.options.some((o) => !o)) x.check = 'An option came out empty. Compare with the PDF.';
      else if (x.options.length !== 4) x.check = 'Found ' + x.options.length + ' options. Compare with the PDF.';
      else if (/\b(?:following|given|above|below)\s+(?:map|figure|diagram|graph|image|picture|chart)\b|\b(?:map|figure|diagram|graph|image|picture|chart)\s+(?:given|shown|above|below)\b/i.test(x.text)) x.check = 'This question seems to need a picture. Paste a screenshot of it.';
      else if (x.text.length > 1800 || x.options.some((o) => o.length > 400)) x.check = 'This one is unusually long. Two questions may have joined together.';
    }
    const nums = good.map((x) => x.num).filter((n) => n != null), missing = [];
    if (nums.length > 2) { const have = new Set(nums), hi = Math.max(...nums, ...[...key.keys()].filter((n) => n <= Math.max(...nums) + 10)); for (let n = Math.min(...nums); n <= hi; n++) if (!have.has(n)) missing.push(n); }
    return { questions: good, missing, key };
  }

  // A separate answers file: "1. (b) explanation", "Q 1.B", "Q.1) Ans) c"
  function parseAnswers(input) {
    const { key } = takeKey(input), out = new Map([...key].map(([n, c]) => [n, { correct: c, solution: '' }]));
    let last = 0, cur = null;
    const A = /^\s*(?:Q(?:uestion|ues)?\s*\.?\s*(?:[Nn]o\.?\s*)?)?(\d{1,3})\s*[.):\-–]*\s*(?:(?:[Cc]orrect\s+)?(?:[Aa]nswer|[Aa]ns|ANS|[Ss]olution|[Ss]ol|[Oo]ption)\s*[:.)\-–]*\s*)?[(\[]?([a-dA-D])[)\]]?(?:\s*$|\s*[.:)\-–]+\s*|\s+(?=[A-Z•●]))(.*)$/, BARE = /^\s*(?:Q(?:uestion|ues)?\s*\.?\s*)?(\d{1,3})\s*[.)]*\s*$/i;
    for (const l of input) {
      if (!l.t.trim() || [...l.t.matchAll(PAIR)].length > 1) continue;
      let m = A.exec(l.t);
      if (m && Number(m[1]) > last && Number(m[1]) <= last + 6) { last = Number(m[1]); cur = { correct: idx(m[2]), solution: fmt(l, m[3].replace(/^(?:explanation|exp|solution|sol)\s*[:.)\-–]*\s*/i, '')) }; out.set(last, cur); continue; }
      if ((m = BARE.exec(l.t)) && Number(m[1]) === last + 1) { last++; cur = { correct: null, solution: '' }; out.set(last, cur); continue; }
      if (!cur) continue;
      if (cur.correct === null && (m = ANS.exec(l.t))) { cur.correct = idx(m[1]); cur.solution = fmt(l, m[2]); continue; }
      if (META.test(l.t) || SUBJ.test(l.t)) continue;
      const s = SOL.exec(l.t), t = s ? s[1] : SOLBARE.test(l.t) ? '' : l.t.trim();
      if (t) cur.solution = grow(cur.solution, l, t);
    }
    return out;
  }
  function mergeAnswers(questions, input, def) {
    const full = new Map(parsePaper(input, def).questions.map((q) => [q.num, q])), ans = parseAnswers(input);
    let n = 0;
    for (const q of questions) for (const a of [full.get(q.num), ans.get(q.num)]) {
      if (!a) continue;
      if (q.correct === null && a.correct != null && a.correct < q.options.length) { q.correct = a.correct; n++; }
      if (!q.solution && a.solution) q.solution = tidy(a.solution);
      if (!q.subject && a.subject) q.subject = a.subject;
    }
    return n;
  }
  const fromText = (text) => text.replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').map((t) => ({ t, wrap: false }));
  const api = { parsePaper, mergeAnswers, parseQuestions: (text, def) => parsePaper(fromText(text), { ...def, loose: true }).questions, fromText };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(this);
