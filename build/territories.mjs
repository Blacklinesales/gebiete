// Zusammenhängende, getrennte Gebiete.
// 1. Abgelegene Einzelhöfe (kleine Hausgruppen weit weg vom Rest) fallen weg.
// 2. Straßen werden an großen Lücken und bei großer Länge in Abschnitte geteilt,
//    leere Straßenstücke ohne Häuser werden abgeschnitten.
// 3. Getrennte Ortsteile werden nie in ein Gebiet gemischt (außer sehr kleine, die nah liegen).
// 4. Innerhalb eines Ortsteils: jedes Gebiet ist ein zusammenhängendes Stück,
//    möglichst rund, mit etwa gleich vielen Wohneinheiten.
// Aufruf: node build/territories.mjs [write]
import fs from 'node:fs';
import { partition } from './partition.mjs';

const P = {
  DROP_LINK: 120,   // Häuser, die näher als 120 m beieinander liegen, gehören zusammen
  DROP_GAP: 200,    // kleine Hausgruppe weiter als 200 m vom Rest -> abgelegen
  DROP_MAXH: 5, DROP_MAXWE: 15,
  SPLIT_GAP: 150,   // Straße mit Häuserlücke > 150 m wird geteilt
  LONG: 450, PART: 300, // lange Straßen in Abschnitte von ca. 300 m
  CLIP: 90,         // Straßenstück ohne Haus im Umkreis von 90 m fällt weg
  ADJ: 60,          // Straßenabschnitte bis 60 m Abstand gelten als benachbart
  SETTLE: 100,      // Blöcke mit Lücke bis 100 m gehören zusammen; weiter getrennte Ortsteile werden nie gemischt
  SMALL: 300, SMALL_GAP: 400, TINY: 40, // kleiner Ortsteil (<300 WE) bis 400 m entfernt wird angehängt
  TARGET: 600, TOL: 0.15,
};
const dirs = process.env.ONLY ? process.env.ONLY.split(',') : ['.', 'loechgau', 'sinsheim', 'neuenstadt', 'eberstadt', 'oedheim', 'neudenau', 'gundelsheim', 'hassmersheim'];
const write = process.argv[2] === 'write';

function UF(n) { const p = Array.from({ length: n }, (_, i) => i); const f = x => { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; }; return { f, u: (a, b) => { a = f(a); b = f(b); if (a !== b) p[a] = b; return a !== b; } }; }
function grid(pts, cell) { const g = new Map(); pts.forEach((p, i) => { const k = Math.floor(p.x / cell) + ',' + Math.floor(p.y / cell); (g.get(k) || g.set(k, []).get(k)).push(i); }); return g; }
function pairsWithin(pts, r, cb) {
  const g = grid(pts, r), r2 = r * r;
  for (const [k, list] of g) {
    const [cx, cy] = k.split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const o = g.get((cx + dx) + ',' + (cy + dy)); if (!o) continue;
      for (const i of list) for (const j of o) if (i < j) { const d = (pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2; if (d <= r2) cb(i, j, Math.sqrt(d)); }
    }
  }
}

function run(dir) {
  const ST = JSON.parse(fs.readFileSync(`${process.env.IN || "."}/${dir}/data.json`, 'utf8'));
  const H = JSON.parse(fs.readFileSync(`${process.env.IN || "."}/${dir}/houses.json`, 'utf8'));
  if (ST.some(u => u.we === undefined)) {
    // Rohdaten: mehr Gebäude als Adressen an einer Straße -> überzählige Gebäude unbekannten Typs (Scheunen, Garagen) entfernen
    const cnt = ST.map(() => 0); H.forEach(h => cnt[h[4]]++);
    const over = ST.map((u, i) => Math.max(0, cnt[i] - u.a)); let weg = 0;
    for (let i = H.length - 1; i >= 0; i--) { const h = H[i]; if (h[2] === 2 && over[h[4]] > 0) { over[h[4]]--; H.splice(i, 1); weg++; } }
    if (weg) console.log(`${dir}: ${weg} Nebengebäude ohne eigene Adresse entfernt`); const hw = ST.map(() => 0), hc = ST.map(() => 0); H.forEach(h => { hw[h[4]] += h[6]; hc[h[4]]++; }); ST.forEach((u, i) => u.we = hw[i] + Math.max(0, u.a - hc[i])); }
  const lat0 = ST.reduce((s, u) => s + u.c[0], 0) / ST.length;
  const kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110540;
  const XY = (la, lo) => ({ x: lo * kx, y: -la * ky });
  const LL = p => [+(-p.y / ky).toFixed(5), +(p.x / kx).toFixed(5)];
  const W0 = ST.reduce((s, u) => s + u.we, 0);

  // ---------- 1. abgelegene Häuser ----------
  const hp = H.map(h => XY(h[0], h[1]));
  const uf = UF(H.length); pairsWithin(hp, P.DROP_LINK, (i, j) => uf.u(i, j));
  const cl = new Map(); H.forEach((h, i) => { const r = uf.f(i); const c = cl.get(r) || cl.set(r, { idx: [], we: 0 }).get(r); c.idx.push(i); c.we += h[6]; });
  const drop = new Set();
  const small = [...cl.values()].filter(c => c.idx.length < P.DROP_MAXH && c.we < P.DROP_MAXWE);
  if (small.length) {
    const g = grid(hp, P.DROP_GAP);
    for (const c of small) {
      const mine = new Set(c.idx); let near = false;
      for (const i of c.idx) {
        const cx = Math.floor(hp[i].x / P.DROP_GAP), cy = Math.floor(hp[i].y / P.DROP_GAP);
        for (let dx = -1; dx <= 1 && !near; dx++) for (let dy = -1; dy <= 1 && !near; dy++) for (const j of g.get((cx + dx) + ',' + (cy + dy)) || []) if (!mine.has(j) && Math.hypot(hp[i].x - hp[j].x, hp[i].y - hp[j].y) <= P.DROP_GAP) { near = true; break; }
        if (near) break;
      }
      if (!near) c.idx.forEach(i => drop.add(i));
    }
  }

  // ---------- 2. Straßen in Abschnitte ----------
  const KAL = H.some(h => h[5] >= 4);
  const byUnit = ST.map(() => []); H.forEach((h, i) => { if (!drop.has(i)) byUnit[h[4]].push(i); });
  const cntAll = ST.map(() => 0); H.forEach(h => cntAll[h[4]]++);
  const parts = [];
  let droppedUnits = 0;
  ST.forEach((s, u) => {
    // Bei Zensus-abgeglichenen Daten sind alle Wohnungen schon in den Gebäuden enthalten
    const hs = byUnit[u], extra = (KAL && cntAll[u]) ? 0 : Math.max(0, s.a - cntAll[u]);
    if (!hs.length) {
      if (cntAll[u] > 0) { droppedUnits++; return; } // alle Häuser abgelegen
      parts.push({ n: s.n, a: s.a, we: s.we, c: s.c, l: s.l, H: [], extra: s.a, pc: [XY(...s.c)] }); return;
    }
    // Häuser der Straße an Lücken gruppieren
    const pts = hs.map(i => hp[i]); const u2 = UF(hs.length); pairsWithin(pts, P.SPLIT_GAP, (i, j) => u2.u(i, j));
    const groups = new Map(); hs.forEach((h, k) => { const r = u2.f(k); (groups.get(r) || groups.set(r, []).get(r)).push(h); });
    let segs = [];
    for (const g of groups.values()) {
      // Hauptachse
      const mx = g.reduce((s, i) => s + hp[i].x, 0) / g.length, my = g.reduce((s, i) => s + hp[i].y, 0) / g.length;
      let sxx = 0, syy = 0, sxy = 0; g.forEach(i => { const dx = hp[i].x - mx, dy = hp[i].y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
      const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ex = Math.cos(ang), ey = Math.sin(ang);
      const pr = g.map(i => (hp[i].x - mx) * ex + (hp[i].y - my) * ey); const mn = Math.min(...pr), mxp = Math.max(...pr);
      const m = mxp - mn > P.LONG ? Math.max(2, Math.round((mxp - mn) / P.PART)) : 1;
      if (m === 1) { segs.push(g); continue; }
      // gleich viele Häuser je Abschnitt entlang der Achse
      const ord = g.map((h, k) => [h, pr[k]]).sort((a, b) => a[1] - b[1]);
      for (let k = 0; k < m; k++) segs.push(ord.slice(Math.round(k * ord.length / m), Math.round((k + 1) * ord.length / m)).map(x => x[0]));
    }
    segs = segs.filter(x => x.length);
    const segOf = new Map(); segs.forEach((g, k) => g.forEach(h => segOf.set(h, k)));
    // Linien verdichten und den Abschnitten zuordnen
    const runs = segs.map(() => []);
    const hg = grid(pts, P.CLIP);
    const nearestHouse = p => { const cx = Math.floor(p.x / P.CLIP), cy = Math.floor(p.y / P.CLIP); let b = -1, bd = P.CLIP * P.CLIP; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of hg.get((cx + dx) + ',' + (cy + dy)) || []) { const d = (pts[j].x - p.x) ** 2 + (pts[j].y - p.y) ** 2; if (d < bd) { bd = d; b = j; } } return b < 0 ? -1 : segOf.get(hs[b]); };
    for (const line of s.l) {
      const dense = [];
      for (let i = 0; i < line.length; i++) {
        const p = XY(...line[i]);
        if (i) { const q = dense[dense.length - 1]; const L = Math.hypot(p.x - q.x, p.y - q.y), st = Math.ceil(L / 20); for (let t = 1; t < st; t++) dense.push({ x: q.x + (p.x - q.x) * t / st, y: q.y + (p.y - q.y) * t / st }); }
        dense.push(p);
      }
      let cur = -1, buf = [];
      const flush = () => { if (cur >= 0 && buf.length >= 2) runs[cur].push(buf); buf = []; };
      for (const p of dense) {
        const k = nearestHouse(p);
        if (k !== cur) { const last = buf[buf.length - 1]; flush(); cur = k; if (k >= 0 && last) buf.push(last); }
        if (k >= 0) buf.push(p);
      }
      flush();
    }
    const big = segs.reduce((b, g, k) => g.length > segs[b].length ? k : b, 0);
    segs.forEach((g, k) => {
      const we = g.reduce((t, i) => t + H[i][6], 0) + (k === big ? extra : 0);
      const wt = i => H[i][6] || 0.01; // Gebäude ohne Wohnung zählen nur für die Lage
      const cx = g.reduce((t, i) => t + hp[i].x * wt(i), 0) / g.reduce((t, i) => t + wt(i), 0), cy = g.reduce((t, i) => t + hp[i].y * wt(i), 0) / g.reduce((t, i) => t + wt(i), 0);
      const l = runs[k].map(r => simplify(r).map(LL));
      parts.push({ n: s.n, a: Math.max(1, Math.round((s.a - extra) * g.length / cntAll[u])) + (k === big ? extra : 0), we, c: LL({ x: cx, y: cy }), l, H: g, extra: k === big ? extra : 0, pc: [...g.map(i => hp[i]), ...runs[k].flat()] });
    });
  });

  // Schwerpunkt-Summen je Abschnitt (für die Rundheit)
  parts.forEach(p => {
    let s0 = 0, sx = 0, sy = 0, s2 = 0;
    const add = (q, w) => { s0 += w; sx += q.x * w; sy += q.y * w; s2 += (q.x * q.x + q.y * q.y) * w; };
    p.H.forEach(i => add(hp[i], H[i][6])); if (p.extra) add(XY(...p.c), p.extra);
    if (!s0) add(XY(...p.c), Math.max(1, p.we));
    p.S = [s0, sx, sy, s2]; p.w = p.we;
  });

  // ---------- 3. Nachbarschaft und Ortsteile ----------
  const n = parts.length;
  const rep = []; parts.forEach((p, k) => { const seen = new Set(); for (const q of p.pc) { const key = Math.floor(q.x / 15) + ',' + Math.floor(q.y / 15); if (seen.has(key)) continue; seen.add(key); rep.push({ x: q.x, y: q.y, k }); } });
  const adj = Array.from({ length: n }, () => new Set());
  pairsWithin(rep, P.ADJ, (i, j) => { const a = rep[i].k, b = rep[j].k; if (a !== b) { adj[a].add(b); adj[b].add(a); } });
  const u3 = UF(n); for (let a = 0; a < n; a++) for (const b of adj[a]) u3.u(a, b);
  // Abstände zwischen den Teilstücken
  const subOf = parts.map((_, k) => u3.f(k));
  const best = new Map(); // "s1|s2" -> [d, a, b]
  pairsWithin(rep, P.SMALL_GAP, (i, j, d) => { const a = rep[i].k, b = rep[j].k; const s1 = subOf[a], s2 = subOf[b]; if (s1 === s2) return; const key = s1 < s2 ? s1 + '|' + s2 : s2 + '|' + s1; const o = best.get(key); if (!o || d < o[0]) best.set(key, [d, a, b]); });
  const cand = [...best.values()].sort((x, y) => x[0] - y[0]);
  const u4 = UF(n); for (let k = 0; k < n; k++) u4.u(k, subOf[k]);
  const weOf = new Map(); parts.forEach((p, k) => { const r = u4.f(k); weOf.set(r, (weOf.get(r) || 0) + p.w); });
  const link = (d, a, b) => { const ra = u4.f(a), rb = u4.f(b); if (ra === rb) return; const w = weOf.get(ra) + weOf.get(rb); u4.u(a, b); weOf.set(u4.f(a), w); adj[a].add(b); adj[b].add(a); };
  // nah beieinander (bis 100 m) = derselbe Block; kleine Blöcke (<300 WE) an den nächsten Block bis 400 m anhängen
  for (const [d, a, b] of cand) if (d <= P.SETTLE) link(d, a, b);
  for (const [d, a, b] of cand) { const ra = u4.f(a), rb = u4.f(b); const m = Math.min(weOf.get(ra), weOf.get(rb)); if (ra !== rb && m < P.SMALL && (m >= P.TINY || d <= P.DROP_GAP)) link(d, a, b); }
  const settle = new Map(); parts.forEach((p, k) => { const r = u4.f(k); (settle.get(r) || settle.set(r, []).get(r)).push(k); });
  // winzige, abgelegene Ortsteile (unter 40 WE) fallen ganz weg
  let tinyWE = 0, tinyN = 0;
  for (const [r, m] of [...settle]) { const w = m.reduce((s, k) => s + parts[k].w, 0); if (w < P.TINY) { settle.delete(r); tinyWE += w; tinyN++; m.forEach(k => { parts[k].gone = true; }); } }

  // ---------- 4. Gebiete je Ortsteil ----------
  const own = new Array(n).fill(-1); let K = 0;
  const inertia = S => S[0] ? S[3] - (S[1] * S[1] + S[2] * S[2]) / S[0] : 0;
  for (const members of settle.values()) {
    const Wc = members.reduce((s, k) => s + parts[k].w, 0);
    const Kc = Wc < 1.5 * P.TARGET ? 1 : Math.round(Wc / P.TARGET);
    if (Kc === 1) { members.forEach(k => own[k] = K); K++; continue; }
    const avg = Wc / Kc, lo = avg * (1 - P.TOL), hi = avg * (1 + P.TOL);
    const U = members.map(k => ({ x: parts[k].S[1] / parts[k].S[0], y: parts[k].S[2] / parts[k].S[0], w: parts[k].w }));
    const init = partition(U, Kc, { tol: P.TOL, restarts: 8 });
    const loc = new Map(members.map((k, i) => [k, init[i]]));
    const D = Array.from({ length: Kc }, () => ({ S: [0, 0, 0, 0], set: new Set() }));
    const addTo = (k, d, sgn) => { const S = parts[k].S; for (let t = 0; t < 4; t++) D[d].S[t] += sgn * S[t]; sgn > 0 ? D[d].set.add(k) : D[d].set.delete(k); };
    members.forEach(k => addTo(k, loc.get(k), 1));
    const viol = L => Math.max(0, lo - L, L - hi);
    const score = d => inertia(D[d].S) + 1e5 * viol(D[d].S[0]) ** 2;
    const pieces = (d, without = -1) => { const set = D[d].set, seen = new Set(), out = []; for (const s of set) { if (s === without || seen.has(s)) continue; const comp = [s]; seen.add(s); for (let q = 0; q < comp.length; q++) for (const t of adj[comp[q]]) if (t !== without && set.has(t) && !seen.has(t)) { seen.add(t); comp.push(t); } out.push(comp); } return out; };
    const moveGain = (k, a, b) => { const before = score(a) + score(b); addTo(k, a, -1); addTo(k, b, 1); const after = score(a) + score(b); addTo(k, b, -1); addTo(k, a, 1); return before - after; };
    // zusammenhängend machen
    for (let guard = 0; guard < 50; guard++) {
      let fixed = false;
      for (let d = 0; d < Kc; d++) {
        const ps = pieces(d); if (ps.length < 2) continue;
        ps.sort((x, y) => y.reduce((s, k) => s + parts[k].w, 0) - x.reduce((s, k) => s + parts[k].w, 0));
        for (const pc of ps.slice(1)) {
          const nb = new Map(); for (const k of pc) for (const t of adj[k]) { const b = loc.get(t); if (b !== d && b !== undefined) nb.set(b, (nb.get(b) || 0) + 1); }
          if (!nb.size) continue;
          const b = [...nb.keys()].sort((x, y) => nb.get(y) - nb.get(x))[0];
          pc.forEach(k => { addTo(k, d, -1); addTo(k, b, 1); loc.set(k, b); }); fixed = true;
        }
      }
      if (!fixed) break;
    }
    // ausgleichen und runder machen: Randabschnitte verschieben, ohne ein Gebiet zu zerreißen
    for (let pass = 0; pass < 200; pass++) {
      let moved = 0;
      for (const k of members) {
        const a = loc.get(k); if (D[a].set.size <= 1) continue;
        const nbs = new Set(); for (const t of adj[k]) { const b = loc.get(t); if (b !== a && b !== undefined) nbs.add(b); }
        let bb = -1, bg = 1e-6;
        for (const b of nbs) { const g = moveGain(k, a, b); if (g > bg) { bg = g; bb = b; } }
        if (bb < 0) continue;
        if (pieces(a, k).length !== 1) continue;
        addTo(k, a, -1); addTo(k, bb, 1); loc.set(k, bb); moved++;
      }
      if (!moved) break;
    }
    // Straßenabschnitte von ca. 80 m (beide Straßenseiten zusammen) sind die kleinste Einheit.
    // Jeder Abschnitt geht als Ganzes an den nächsten Gebietskern (gewichtete Voronoi-Zellen mit Ausgleich).
    // So kann eine Grenze nur quer über eine Straße laufen, nie an ihr entlang.
    const CH = 80, items = [];
    for (const k of members) {
      const pt = parts[k];
      const lines = pt.l.map(line => { const d = []; let cum = 0; for (let i = 0; i < line.length; i++) { const q = XY(...line[i]); if (i) { const o = d[d.length - 1]; const L = Math.hypot(q.x - o.x, q.y - o.y), st = Math.max(1, Math.ceil(L / 8)); for (let t = 1; t <= st; t++) { cum = o.c + L * t / st; d.push({ x: o.x + (q.x - o.x) * t / st, y: o.y + (q.y - o.y) * t / st, c: cum }); } } else d.push({ x: q.x, y: q.y, c: 0 }); } return d; }).filter(d => d.length >= 2);
      const chunkOf = (li, c) => { const L = lines[li][lines[li].length - 1].c, n = Math.max(1, Math.round(L / CH)); return li + ':' + Math.min(n - 1, Math.floor(c / (L / n))); };
      const mine = new Map(); const get = key => mine.get(key) || mine.set(key, { k, key, H: [], extra: 0, runs: [], pts: [] }).get(key);
      if (!lines.length) { const it = get('x'); it.H = [...pt.H]; it.extra = pt.extra; it.pts = [XY(...pt.c)]; }
      else {
        for (const i of pt.H) { let bl = 0, bc = 0, bd = Infinity; lines.forEach((d, li) => { for (const q of d) { const dd = (q.x - hp[i].x) ** 2 + (q.y - hp[i].y) ** 2; if (dd < bd) { bd = dd; bl = li; bc = q.c; } } }); get(chunkOf(bl, bc)).H.push(i); }
        lines.forEach((d, li) => { let cur = null, buf = []; for (const q of d) { const key = chunkOf(li, q.c); if (key !== cur) { const last = buf[buf.length - 1]; if (cur && buf.length >= 2) get(cur).runs.push(buf); buf = last ? [last] : []; cur = key; } buf.push(q); get(key).pts.push(q); } if (cur && buf.length >= 2) get(cur).runs.push(buf); });
        if (pt.extra) [...mine.values()].sort((x, y) => y.H.length - x.H.length)[0].extra = pt.extra;
      }
      for (const it of mine.values()) {
        it.w = it.H.reduce((t, i) => t + H[i][6], 0) + it.extra;
        let sw = 0, sx = 0, sy = 0; it.H.forEach(i => { sw += H[i][6]; sx += hp[i].x * H[i][6]; sy += hp[i].y * H[i][6]; });
        if (!sw) { it.pts.forEach(q => { sw++; sx += q.x; sy += q.y; }); }
        it.p = { x: sx / sw, y: sy / sw }; items.push(it);
      }
    }
    const C = Array.from({ length: Kc }, (_, d) => ({ x: D[d].S[1] / D[d].S[0], y: D[d].S[2] / D[d].S[0] }));
    const B = new Array(Kc).fill(0), asg = new Array(items.length).fill(0), tgt = Wc / Kc;
    const assign = () => { const load = new Array(Kc).fill(0); let md = 0, mw = 0; items.forEach((h, j) => { let bd = Infinity, bk = 0; for (let d = 0; d < Kc; d++) { const v = (h.p.x - C[d].x) ** 2 + (h.p.y - C[d].y) ** 2 - B[d]; if (v < bd) { bd = v; bk = d; } } asg[j] = bk; load[bk] += h.w; md += ((h.p.x - C[bk].x) ** 2 + (h.p.y - C[bk].y) ** 2) * h.w; mw += h.w; }); return { load, md: md / (mw || 1) }; };
    let bestDev = Infinity, bestAsg = null;
    for (let it = 0; it < 600; it++) {
      const { load, md } = assign();
      const dev = Math.max(...load.map(l => Math.abs(l - tgt) / tgt));
      if (it > 150 && dev < bestDev) { bestDev = dev; bestAsg = [...asg]; }
      if (it > 150 && dev < 0.05) break;
      const step = md * (it < 150 ? 0.25 : 0.08);
      for (let d = 0; d < Kc; d++) B[d] += step * (tgt - load[d]) / tgt;
      if (it % 8 === 7 && it < 150) { const sx = new Array(Kc).fill(0), sy = new Array(Kc).fill(0), sw = new Array(Kc).fill(0); items.forEach((h, j) => { const d = asg[j], w = h.w || 0.1; sx[d] += h.p.x * w; sy[d] += h.p.y * w; sw[d] += w; }); for (let d = 0; d < Kc; d++) if (sw[d]) { C[d].x = sx[d] / sw[d]; C[d].y = sy[d] / sw[d]; } }
    }
    if (bestAsg) bestAsg.forEach((v, j) => asg[j] = v);
    // Glätten: ein Abschnitt, dessen Häuser überwiegend an Häuser eines anderen Gebiets grenzen, wechselt dorthin
    {
      const hpts = []; items.forEach((it, j) => { it.H.forEach(i => hpts.push({ x: hp[i].x, y: hp[i].y, j })); if (!it.H.length) it.pts.filter((_, q) => q % 3 === 0).forEach(q => hpts.push({ x: q.x, y: q.y, j })); });
      const nbr = items.map(() => new Map());
      pairsWithin(hpts, 40, (a, b, d) => { const ja = hpts[a].j, jb = hpts[b].j; if (ja === jb) return; const w = 1 / (1 + d / 15); nbr[ja].set(jb, (nbr[ja].get(jb) || 0) + w); nbr[jb].set(ja, (nbr[jb].get(ja) || 0) + w); });
      // parallel dicht nebeneinander laufende Straßenlinien (bis 8 m) gehören fest zusammen
      const lpts = []; items.forEach((it, j) => it.pts.forEach(q => lpts.push({ x: q.x, y: q.y, j })));
      pairsWithin(lpts, 8, (a, b) => { const ja = lpts[a].j, jb = lpts[b].j; if (ja === jb) return; nbr[ja].set(jb, (nbr[ja].get(jb) || 0) + 2); nbr[jb].set(ja, (nbr[jb].get(ja) || 0) + 2); });
      const load = new Array(Kc).fill(0); items.forEach((it, j) => load[asg[j]] += it.w);
      const lo2 = tgt * (1 - (+process.env.ST || 0.15)), hi2 = tgt * (1 + (+process.env.ST || 0.15));
      for (let pass = 0; pass < 30; pass++) {
        let moved = 0;
        items.forEach((it, j) => {
          const a = asg[j], c = new Map(); for (const [jb, w] of nbr[j]) c.set(asg[jb], (c.get(asg[jb]) || 0) + w);
          const own0 = c.get(a) || 0; let bd = -1, bw = own0 * (+process.env.SM || 1.3);
          for (const [d, w] of c) if (d !== a && w > bw) { bw = w; bd = d; }
          if (bd < 0) return;
          const okBal = it.w === 0 || ((load[a] - it.w >= lo2 || load[a] - it.w >= load[bd] + it.w) && (load[bd] + it.w <= hi2 || load[bd] + it.w <= load[a] - it.w));
          if (!okBal) return;
          asg[j] = bd; load[a] -= it.w; load[bd] += it.w; moved++;
        });
        if (!moved) break;
      }
    }
    // neue Straßenstücke je Gebiet bilden
    const byPart = new Map(); items.forEach((it, j) => { const key = it.k + '|' + asg[j]; (byPart.get(key) || byPart.set(key, []).get(key)).push(it); });
    const splitParts = new Set(); { const cnt = new Map(); for (const key of byPart.keys()) { const k = +key.split('|')[0]; cnt.set(k, (cnt.get(k) || 0) + 1); } for (const [k, c] of cnt) if (c > 1) splitParts.add(k); }
    for (const [key, its] of byPart) {
      const [k, d] = key.split('|').map(Number); const pt = parts[k];
      if (!splitParts.has(k)) { own[k] = K + d; continue; }
      pt.gone = true;
      const hs2 = its.flatMap(it => it.H), ex = its.reduce((t, it) => t + it.extra, 0), we = its.reduce((t, it) => t + it.w, 0);
      const totH = pt.H.length || 1;
      let s0 = 0, sx = 0, sy = 0, s2 = 0; hs2.forEach(i => { const w = H[i][6]; s0 += w; sx += hp[i].x * w; sy += hp[i].y * w; s2 += (hp[i].x ** 2 + hp[i].y ** 2) * w; });
      if (!s0) { its.forEach(it => { s0 += 1; sx += it.p.x; sy += it.p.y; s2 += it.p.x ** 2 + it.p.y ** 2; }); }
      parts.push({ n: pt.n, a: hs2.length ? Math.max(1, Math.round((pt.a - pt.extra) * hs2.length / totH)) + ex : (ex || 0), we, c: LL({ x: sx / s0, y: sy / s0 }), l: its.flatMap(it => it.runs).map(r => simplify(r).map(LL)), H: hs2, extra: ex, S: [s0, sx, sy, s2], w: we });
      own.push(K + d);
    }
    K += Kc;
  }

  // gleichnamige Abschnitte im selben Gebiet wieder zusammenfassen
  const merged = new Map();
  parts.forEach((p, k) => { if (p.gone) return; const key = own[k] + '|' + p.n; const m = merged.get(key); if (!m) merged.set(key, { ...p, g: own[k], H: [...p.H], l: [...p.l] }); else { m.H.push(...p.H); m.l.push(...p.l); m.a += p.a; m.we += p.we; m.extra += p.extra; for (let t = 0; t < 4; t++) m.S[t] = m.S[t] + p.S[t]; } });
  const units = [...merged.values()];
  units.forEach(u => { if (u.H.length) u.c = LL({ x: u.S[1] / u.S[0], y: u.S[2] / u.S[0] }); });

  // Nummerieren: Nordwest -> Südost in Streifen von ca. 1 km
  const cen = Array.from({ length: K }, () => [0, 0, 0]);
  units.forEach(u => { const c = cen[u.g]; c[0] += u.S[0]; c[1] += u.S[1]; c[2] += u.S[2]; });
  const order = cen.map((c, g) => ({ g, band: Math.round(c[2] / c[0] / 1000), x: c[1] / c[0] })).sort((a, b) => a.band - b.band || a.x - b.x);
  const num = new Array(K); order.forEach((o, i) => num[o.g] = i + 1);

  const outST = units.map(u => ({ n: u.n, a: u.a, t: num[u.g], c: u.c, l: u.l, we: u.we }))
    .sort((a, b) => a.t - b.t || a.n.localeCompare(b.n, 'de'));
  const idx = new Map(); units.forEach(u => idx.set(u, outST.findIndex(s => s.n === u.n && s.t === num[u.g])));
  const outH = [];
  units.forEach(u => u.H.forEach(i => { const h = [...H[i]]; h[3] = num[u.g]; h[4] = idx.get(u); outH.push(h); }));

  // Prüfung: Ausdehnung je Gebiet
  const we = Array(K).fill(0), adr = Array(K).fill(0); outST.forEach(s => { we[s.t - 1] += s.we; adr[s.t - 1] += s.a; });
  const rad = Array(K).fill(0); const cc = Array.from({ length: K }, () => [0, 0, 0]);
  outH.forEach(h => { const p = XY(h[0], h[1]); const c = cc[h[3] - 1]; c[0]++; c[1] += p.x; c[2] += p.y; });
  outH.forEach(h => { const p = XY(h[0], h[1]); const c = cc[h[3] - 1]; rad[h[3] - 1] = Math.max(rad[h[3] - 1], Math.hypot(p.x - c[1] / c[0], p.y - c[2] / c[0])); });
  const dropWE = [...drop].reduce((s, i) => s + H[i][6], 0);
  console.log(`${dir.padEnd(13)} Gebiete ${String(K).padStart(2)}  Ortsteile ${settle.size}  WE ${W0}->${we.reduce((a, b) => a + b, 0)}  weg: ${drop.size} Häuser (${dropWE} WE), ${droppedUnits} Straßen, ${tinyN} Mini-Orte (${tinyWE} WE)  WE min ${Math.min(...we)} max ${Math.max(...we)}  Radius max ${Math.round(Math.max(...rad))} m  Tage ${JSON.stringify(we.map(x => Math.max(1, Math.round(x / 200))).reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {}))}`);
  if (process.env.OUT) { fs.mkdirSync(process.env.OUT+"/"+dir,{recursive:true}); fs.writeFileSync(`${process.env.OUT}/${dir}/data.json`, JSON.stringify(outST)); fs.writeFileSync(`${process.env.OUT}/${dir}/houses.json`, JSON.stringify(outH)); }
  if (write) { fs.writeFileSync(`${dir}/data.json`, JSON.stringify(outST)); fs.writeFileSync(`${dir}/houses.json`, JSON.stringify(outH)); }
  return { K, we, adr };
}

function simplify(pts, eps = 2) {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const A = pts[a], B = pts[b], L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((B.x - A.x) * (A.y - pts[i].y) - (A.x - pts[i].x) * (B.y - A.y)) / L; if (d > md) { md = d; mi = i; } }
    if (md > eps) { keep[mi] = true; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const res = {};
for (const d of dirs) res[d] = run(d);
if (write) fs.writeFileSync('/tmp/territories-result.json', JSON.stringify(res));
