'use strict';
// Reads the text of a PDF in the browser, in reading order. The file never leaves the computer.
async function readPdf(file, onPage) {
  const lib = await import('/vendor/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  let doc;
  try { doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, fontExtraProperties: true }).promise; }
  catch (e) { throw new Error(/password/i.test(e.name + e.message) ? 'This PDF has a password. Save a copy without one and try again.' : 'This file could not be opened as a PDF.'); }
  const pages = []; let chars = 0, odd = 0;
  for (let p = 1; p <= doc.numPages; p++) {
    onPage && onPage(p, doc.numPages);
    const page = await doc.getPage(p), W = page.getViewport({ scale: 1 }).width, x0 = page.view[0];
    await page.getOperatorList().catch(() => {}); // loads the fonts, which say what is bold or italic
    const items = (await page.getTextContent()).items.filter((i) => i.str && i.str.trim() && Math.abs(i.transform[1]) < 0.1 * Math.abs(i.transform[0]))
      .map((i) => ({ s: glyphs(i.str), ...look(page, i.fontName), x: i.transform[4] - x0, y: i.transform[5], w: i.width, h: Math.hypot(i.transform[2], i.transform[3]) || i.height || 10 })).filter((i) => i.h < 40);
    for (const i of items) { chars += i.s.length; odd += (i.s.match(/[\uFFFD\uE000-\uF8FF]/g) || []).length; }
    pages.push(pageLines(items, W));
    page.cleanup();
  }
  if (chars < 60 * doc.numPages) throw new Error('This PDF is made of scanned pictures, so there is no text to read. Use the original PDF from Word or your designer, not a scan.');
  // running headers and footers repeat on many pages
  const seen = new Map(), norm = (t) => t.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim(), edge = (L) => { const y = [...L].sort((a, b) => b.y - a.y); return new Set([...y.slice(0, 3), ...y.slice(-3)]); };
  const keep = (t) => /^\s*[(\[]?[A-Fa-f]\s*[).\]]|^\s*(?:Q\.?\s*)?\d{1,3}\s*[.)]\s*\S/.test(t);
  for (const L of pages) for (const k of new Set([...edge(L)].map((l) => norm(l.t)))) seen.set(k, (seen.get(k) || 0) + 1);
  const need = Math.max(2, Math.ceil(pages.length * 0.4)), out = [];
  for (const L of pages) { const E = edge(L); for (const l of L) if (!(E.has(l) && (/^\W*(?:page\s*)?\d{1,3}(?:\s*(?:of|\/|\|)\s*\d{1,3})?\W*$/i.test(l.t) || (!keep(l.t) && seen.get(norm(l.t)) >= need)))) out.push(l); }
  return { lines: out, pages: doc.numPages, garbled: odd > chars * 0.02 };
}
const glyphs = (s) => s.replace(/[\uF0B7\uF0A7\uF0D8\uF0FC\uF076\uF0A8\uF06E]/g, (c) => ({ '\uF0B7': '•', '\uF0A7': '▪', '\uF0D8': '➢', '\uF0FC': '✓', '\uF076': '❖', '\uF0A8': '◦', '\uF06E': '▪' })[c]); // Word's bullet symbols
function look(page, name) {
  let f = null; try { f = page.commonObjs.has(name) ? page.commonObjs.get(name) : null; } catch {}
  const n = (f && f.name) || '';
  return { b: !!(f && (f.black || f.bold)) || /bold|black|heavy|semibold|demi(?!light)|[-,](?:bd|b)(?:$|[^a-z])/i.test(n), i: !!(f && f.italic) || /italic|oblique|[-,](?:it|bi)(?:$|[^a-z])/i.test(n) };
}
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻' }, SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋' };
function pageLines(items, W) {
  if (!items.length) return [];
  // two columns: a clear gutter near the middle with text on both sides
  let best = null;
  for (let c = 0.38; c <= 0.62; c += 0.01) { const x = W * c, cross = items.filter((i) => i.x < x - 2 && i.x + i.w > x + 2).length; if (!best || cross < best.cross || (cross === best.cross && Math.abs(c - 0.5) < Math.abs(best.c - 0.5))) best = { c, x, cross }; }
  const len = (a) => a.reduce((n, i) => n + i.s.length, 0), total = len(items);
  const L = items.filter((i) => i.x + i.w <= best.x + 2), R = items.filter((i) => i.x >= best.x - 2), X = items.filter((i) => !L.includes(i) && !R.includes(i));
  const starts = new Map(); for (const i of R) { const k = Math.round(i.x / 6); starts.set(k, (starts.get(k) || 0) + 1); }
  const two = len(X) < total * 0.12 && len(L) > total * 0.2 && len(R) > total * 0.15 && len(R) / R.length > 6;
  if (!two) return group(items);
  const top = Math.max(...L.concat(R).map((i) => i.y)), hi = X.filter((i) => i.y >= top - 40), lo = X.filter((i) => i.y < top - 40);
  return [...group(hi), ...group(L), ...group(R), ...group(lo)];
}
function group(items) {
  if (!items.length) return [];
  const rows = [];
  for (const i of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) { const r = rows[rows.length - 1]; if (r && r.y - i.y < 0.5 * Math.max(r.h, i.h)) { r.i.push(i); if (i.h > r.h) { r.h = i.h; r.y = i.y; } } else rows.push({ y: i.y, h: i.h, i: [i] }); }
  const right = [...rows].map((r) => Math.max(...r.i.map((i) => i.x + i.w))).sort((a, b) => a - b), left = Math.min(...items.map((i) => i.x)), R = right[Math.floor((right.length - 1) * 0.95)];
  const step = rows.slice(1).map((r, i) => rows[i].y - r.y).filter((d) => d > 0).sort((a, b) => a - b), usual = step.length ? step[Math.floor((step.length - 1) * 0.4)] : 0; // the normal distance between lines
  // where table columns begin, so a narrow gap that lines up with a column is still read as one
  const cols = []; for (const r of rows) { let e = null; for (const i of [...r.i].sort((a, b) => a.x - b.x)) { if (e !== null && i.x - e > 1.5 * r.h) cols.push(i.x); e = i.x + i.w; } }
  let prev = null;
  return rows.map((r) => {
    let t = '', z = '', end = null, last = null;
    for (const i of r.i.sort((a, b) => a.x - b.x)) {
      if (last && i.s === last.s && Math.abs(i.x - last.x) < 1.5) { z = z.slice(0, t.length - last.n) + z.slice(t.length - last.n).replace(/\d/g, (c) => c | 1); continue; } // doubled text used for fake bold
      let s = i.s;
      if (t && i.h < r.h * 0.87 && /^[\d+\-−]{1,3}$/.test(s.trim())) { const m = i.y > r.y + r.h * 0.15 ? SUP : i.y < r.y - r.h * 0.05 ? SUB : null; if (m) s = [...s.trim()].map((c) => m[c] || c).join(''); }
      if (end !== null && i.x - end > 0.18 * r.h && !/\s$/.test(t)) t += i.x - end > 1.5 * r.h || (i.x - end > 0.6 * r.h && cols.some((c) => Math.abs(c - i.x) < 1.5)) ? '   ' : ' ';
      z = z.padEnd(t.length, z.slice(-1) || '0') + String((i.b ? 1 : 0) + (i.i ? 2 : 0)).repeat(s.length); i.n = s.length;
      t += s; end = i.x + i.w; last = i;
    }
    const wrap = !!prev && prev.end > R - 0.14 * (R - left) && prev.y - r.y < 2.3 * Math.max(r.h, prev.h);
    const gap = !!prev && usual > 0 && prev.y - r.y > 1.4 * usual, x = Math.min(...r.i.map((i) => i.x));
    prev = { end, y: r.y, h: r.h };
    return { t: t.replace(/\u00a0/g, ' ').replace(/^o(?=\s+\S)/, '◦'), z, wrap: wrap && !gap, gap, ind: Math.max(0, Math.round((x - left) / 16)), y: r.y };
  });
}
