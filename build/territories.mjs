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
  const ST = JSON.parse(fs.readFileSync(`${dir}/data.json`, 'utf8'));
  const H = JSON.parse(fs.readFileSync(`${dir}/houses.json`, 'utf8'));
  if (ST.some(u => u.we === undefined)) { const hw = ST.map(() => 0), hc = ST.map(() => 0); H.forEach(h => { hw[h[4]] += h[6]; hc[h[4]]++; }); ST.forEach((u, i) => u.we = hw[i] + Math.max(0, u.a - hc[i])); }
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
  const byUnit = ST.map(() => []); H.forEach((h, i) => { if (!drop.has(i)) byUnit[h[4]].push(i); });
  const cntAll = ST.map(() => 0); H.forEach(h => cntAll[h[4]]++);
  const parts = [];
  let droppedUnits = 0;
  ST.forEach((s, u) => {
    const hs = byUnit[u], extra = Math.max(0, s.a - cntAll[u]);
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
      const cx = g.reduce((t, i) => t + hp[i].x * H[i][6], 0) / g.reduce((t, i) => t + H[i][6], 0), cy = g.reduce((t, i) => t + hp[i].y * H[i][6], 0) / g.reduce((t, i) => t + H[i][6], 0);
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
    // Grenzen zwischen den Häusern ziehen: jedes Haus gehört zum nächsten Gebietskern
    // (gewichtete Voronoi-Zellen mit Ausgleich der Wohneinheiten). Die Flächen überschneiden sich so nicht.
    const HH = [];
    for (const k of members) { const pt = parts[k]; pt.H.forEach(i => HH.push({ i, p: hp[i], w: H[i][6], k })); if (pt.extra || !pt.H.length) HH.push({ i: -1, p: XY(...pt.c), w: pt.extra || Math.max(1, pt.we), k }); }
    const C = Array.from({ length: Kc }, (_, d) => ({ x: D[d].S[1] / D[d].S[0], y: D[d].S[2] / D[d].S[0] }));
    const B = new Array(Kc).fill(0), asg = new Array(HH.length).fill(0), tgt = Wc / Kc;
    const assign = () => { const load = new Array(Kc).fill(0); let md = 0; HH.forEach((h, j) => { let bd = Infinity, bk = 0; for (let d = 0; d < Kc; d++) { const v = (h.p.x - C[d].x) ** 2 + (h.p.y - C[d].y) ** 2 - B[d]; if (v < bd) { bd = v; bk = d; } } asg[j] = bk; load[bk] += h.w; md += (h.p.x - C[bk].x) ** 2 + (h.p.y - C[bk].y) ** 2; }); return { load, md: md / HH.length }; };
    for (let it = 0; it < 400; it++) {
      const { load, md } = assign();
      const dev = Math.max(...load.map(l => Math.abs(l - tgt) / tgt));
      if (it > 150 && dev < 0.04) break;
      const step = md * (it < 150 ? 0.25 : 0.1);
      for (let d = 0; d < Kc; d++) B[d] += step * (tgt - load[d]) / tgt;
      if (it % 8 === 7 && it < 150) { const sx = new Array(Kc).fill(0), sy = new Array(Kc).fill(0), sw = new Array(Kc).fill(0); HH.forEach((h, j) => { const d = asg[j]; sx[d] += h.p.x * h.w; sy[d] += h.p.y * h.w; sw[d] += h.w; }); for (let d = 0; d < Kc; d++) if (sw[d]) { C[d].x = sx[d] / sw[d]; C[d].y = sy[d] / sw[d]; } }
    }
    assign();
    // Straßenstücke je Gebiet; winzige Reststücke (bis 2 Häuser) bleiben bei der Mehrheit der Straße
    const byPart = new Map(); HH.forEach((h, j) => { (byPart.get(h.k) || byPart.set(h.k, []).get(h.k)).push(j); });
    for (const [k, js] of byPart) {
      const grp = new Map(); js.forEach(j => { (grp.get(asg[j]) || grp.set(asg[j], []).get(asg[j])).push(j); });
      if (grp.size > 1) { const maj = [...grp.entries()].sort((a, b) => b[1].reduce((s, j) => s + HH[j].w, 0) - a[1].reduce((s, j) => s + HH[j].w, 0))[0][0]; for (const [d, g] of grp) if (d !== maj && g.length <= 2 && g.reduce((s, j) => s + HH[j].w, 0) <= 6) { g.forEach(j => asg[j] = maj); } }
      const grp2 = new Map(); js.forEach(j => { (grp2.get(asg[j]) || grp2.set(asg[j], []).get(asg[j])).push(j); });
      if (grp2.size === 1) { own[k] = K + [...grp2.keys()][0]; continue; }
      const pt = parts[k]; pt.gone = true;
      const hj = js.filter(j => HH[j].i >= 0);
      const nearest = q => { let b = -1, bd = Infinity; for (const j of hj) { const d = (HH[j].p.x - q.x) ** 2 + (HH[j].p.y - q.y) ** 2; if (d < bd) { bd = d; b = j; } } return b < 0 ? -1 : asg[b]; };
      const runs = new Map();
      for (const line of pt.l) {
        const dense = []; for (let i = 0; i < line.length; i++) { const q = XY(...line[i]); if (i) { const o = dense[dense.length - 1]; const L = Math.hypot(q.x - o.x, q.y - o.y), st = Math.ceil(L / 15); for (let t = 1; t < st; t++) dense.push({ x: o.x + (q.x - o.x) * t / st, y: o.y + (q.y - o.y) * t / st }); } dense.push(q); }
        let cur = -2, buf = [];
        const flush = () => { if (cur >= 0 && buf.length >= 2) (runs.get(cur) || runs.set(cur, []).get(cur)).push(buf); buf = []; };
        for (const q of dense) { const d = nearest(q); if (d !== cur) { const last = buf[buf.length - 1]; flush(); cur = d; if (last) buf.push(last); } buf.push(q); }
        flush();
      }
      const totH = hj.length || 1;
      for (const [d, g] of grp2) {
        const hs2 = g.filter(j => HH[j].i >= 0).map(j => HH[j].i), ex = g.filter(j => HH[j].i < 0).reduce((s, j) => s + HH[j].w, 0);
        const we = g.reduce((s, j) => s + HH[j].w, 0);
        let s0 = 0, sx = 0, sy = 0, s2 = 0; g.forEach(j => { const h = HH[j]; s0 += h.w; sx += h.p.x * h.w; sy += h.p.y * h.w; s2 += (h.p.x ** 2 + h.p.y ** 2) * h.w; });
        parts.push({ n: pt.n, a: Math.max(1, Math.round((pt.a - pt.extra) * hs2.length / totH)) + (ex ? pt.extra : 0), we, c: LL({ x: sx / s0, y: sy / s0 }), l: (runs.get(d) || []).map(r => simplify(r).map(LL)), H: hs2, extra: ex ? pt.extra : 0, S: [s0, sx, sy, s2], w: we });
        own.push(K + d);
      }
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
