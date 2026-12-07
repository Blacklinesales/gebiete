// Kompakte, ausgeglichene Gebietsaufteilung.
// Jede Straße (Einheit) hat ein Gewicht (Adressen) und einen Mittelpunkt.
// Ziel: K Gebiete mit etwa gleich vielen Adressen (±TOL), die möglichst rund
// um einen Mittelpunkt liegen (gewichtete Quadratsumme der Abstände minimal).

export function partition(units, K, { tol = 0.1, restarts = 12, iters = 60 } = {}) {
  // units: [{x, y, w}] in Metern
  const n = units.length;
  const W = units.reduce((s, u) => s + u.w, 0);
  const avg = W / K, lo = avg * (1 - tol), hi = avg * (1 + tol);
  if (K <= 1) return new Array(n).fill(0);
  const d2 = (u, c) => (u.x - c.x) ** 2 + (u.y - c.y) ** 2;

  function assign(centers) {
    const own = new Array(n).fill(-1), load = new Array(K).fill(0);
    // Einheiten nach "Bedauern" ordnen: wer nur zu einem Zentrum gut passt, zuerst
    const order = units.map((u, i) => {
      const ds = centers.map(c => d2(u, c)).sort((a, b) => a - b);
      return { i, r: (ds[1] ?? ds[0]) - ds[0], w: u.w };
    }).sort((a, b) => b.r - a.r || b.w - a.w);
    for (const { i } of order) {
      const u = units[i];
      const cand = centers.map((c, k) => [k, d2(u, c)]).sort((a, b) => a[1] - b[1]);
      let pick = cand.find(([k]) => load[k] + u.w <= hi);
      if (!pick) pick = cand.reduce((b, x) => (load[x[0]] < load[b[0]] ? x : b), cand[0]);
      own[i] = pick[0]; load[pick[0]] += u.w;
    }
    return { own, load };
  }
  function centersOf(own) {
    const c = Array.from({ length: K }, () => ({ x: 0, y: 0, w: 0 }));
    units.forEach((u, i) => { const k = own[i]; c[k].x += u.x * u.w; c[k].y += u.y * u.w; c[k].w += u.w; });
    return c.map((v, k) => v.w ? { x: v.x / v.w, y: v.y / v.w } : { ...units[Math.floor(Math.random() * n)] });
  }
  const cost = (own, cs) => units.reduce((s, u, i) => s + u.w * d2(u, cs[own[i]]), 0);

  // Feinschliff: einzelne Einheiten verschieben oder tauschen, wenn es kompakter wird und ausgeglichen bleibt
  function improve(own) {
    let cs = centersOf(own), load = new Array(K).fill(0);
    units.forEach((u, i) => load[own[i]] += u.w);
    for (let pass = 0; pass < 25; pass++) {
      let changed = 0;
      for (let i = 0; i < n; i++) {
        const u = units[i], a = own[i];
        let best = null, gain = 0;
        for (let b = 0; b < K; b++) {
          if (b === a) continue;
          const g = u.w * (d2(u, cs[a]) - d2(u, cs[b]));
          if (g <= gain) continue;
          if (load[a] - u.w >= lo && load[b] + u.w <= hi) { best = { b }; gain = g; continue; }
          // Tausch mit einer Einheit aus b, die besser in a liegt
          for (let j = 0; j < n; j++) {
            if (own[j] !== b) continue;
            const v = units[j];
            const g2 = g + v.w * (d2(v, cs[b]) - d2(v, cs[a]));
            const la = load[a] - u.w + v.w, lb = load[b] + u.w - v.w;
            if (g2 > gain && la >= lo && la <= hi && lb >= lo && lb <= hi) { best = { b, j }; gain = g2; }
          }
        }
        if (best) {
          const b = best.b; own[i] = b; load[a] -= u.w; load[b] += u.w;
          if (best.j !== undefined) { own[best.j] = a; load[b] -= units[best.j].w; load[a] += units[best.j].w; }
          changed++;
        }
      }
      cs = centersOf(own);
      if (!changed) break;
    }
    return own;
  }

  // Ausgleich: zu kleine Gebiete holen sich die günstigsten Randstraßen der Nachbarn
  // Liegt Einheit i direkt am Gebiet k (eine Straße von k ist höchstens NEAR Meter entfernt)?
  const NEAR = 350;
  const near = (i, k, own) => { const u = units[i]; for (let j = 0; j < n; j++) if (own[j] === k && (u.x - units[j].x) ** 2 + (u.y - units[j].y) ** 2 < NEAR * NEAR) return true; return false; };
  function repair(own) {
    const load = new Array(K).fill(0); units.forEach((u, i) => load[own[i]] += u.w);
    for (let guard = 0; guard < n * 4; guard++) {
      const k = load.findIndex(l => l < lo);
      if (k < 0) break;
      const cs = centersOf(own);
      let best = -1, bc = Infinity;
      for (let i = 0; i < n; i++) {
        const a = own[i], u = units[i];
        if (a === k || load[a] - u.w < lo || load[k] + u.w > hi) continue;
        if (!near(i, k, own)) continue;
        const dc = u.w * (d2(u, cs[k]) - d2(u, cs[a]));
        if (dc < bc) { bc = dc; best = i; }
      }
      if (best < 0) break;
      load[own[best]] -= units[best].w; own[best] = k; load[k] += units[best].w;
    }
    // zu große Gebiete geben ab
    for (let guard = 0; guard < n * 4; guard++) {
      const k = load.findIndex(l => l > hi);
      if (k < 0) break;
      const cs = centersOf(own);
      let best = -1, to = -1, bc = Infinity;
      for (let i = 0; i < n; i++) {
        if (own[i] !== k) continue; const u = units[i];
        for (let b = 0; b < K; b++) { if (b === k || load[b] + u.w > hi || !near(i, b, own)) continue; const dc = u.w * (d2(u, cs[b]) - d2(u, cs[k])); if (dc < bc) { bc = dc; best = i; to = b; } }
      }
      if (best < 0) break;
      load[k] -= units[best].w; own[best] = to; load[to] += units[best].w;
    }
    return own;
  }

  // Startzentren: am weitesten voneinander entfernt (deterministisch je Neustart)
  function seed(r) {
    const byW = [...units].sort((a, b) => b.w - a.w);
    const cs = [byW[r % Math.min(n, 12)]];
    while (cs.length < K) {
      let best = null, bd = -1;
      for (const u of units) { const d = Math.min(...cs.map(c => d2(u, c))) * Math.sqrt(u.w); if (d > bd) { bd = d; best = u; } }
      cs.push(best);
    }
    return cs.map(c => ({ x: c.x, y: c.y }));
  }

  let bestOwn = null, bestCost = Infinity;
  for (let r = 0; r < restarts; r++) {
    let cs = seed(r), own = null;
    for (let it = 0; it < iters; it++) {
      const a = assign(cs); const ncs = centersOf(a.own);
      const moved = ncs.reduce((s, c, k) => s + Math.hypot(c.x - cs[k].x, c.y - cs[k].y), 0);
      own = a.own; cs = ncs; if (moved < 1) break;
    }
    own = improve(repair(improve(own)));
    const c = cost(own, centersOf(own));
    const load = new Array(K).fill(0); units.forEach((u, i) => load[own[i]] += u.w);
    const pen = load.reduce((s, l) => s + (l > hi ? (l - hi) : l < lo ? (lo - l) : 0), 0);
    const total = c * (1 + pen / avg);
    if (total < bestCost) { bestCost = total; bestOwn = [...own]; }
  }

  // Nummerieren: von Nordwest nach Südost in Streifen von ca. 1 km
  const cs = centersOf(bestOwn);
  const order = cs.map((c, k) => ({ k, band: Math.round(c.y / 1000), x: c.x })).sort((a, b) => a.band - b.band || a.x - b.x);
  const map = new Array(K); order.forEach((o, i) => map[o.k] = i);
  return bestOwn.map(k => map[k]);
}

export function toUnits(ST) {
  const lat0 = ST.reduce((s, u) => s + u.c[0], 0) / ST.length;
  const kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110540;
  return ST.map(s => ({ x: s.c[1] * kx, y: -s.c[0] * ky, w: s.a }));
}
