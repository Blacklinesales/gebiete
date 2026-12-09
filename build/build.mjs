// Baut Gebietskarten aus OpenStreetMap-Daten.
// Eingabe: towns.json  [{slug, name, plz, k?}]   (k = Anzahl Gebiete, sonst ca. 390 Adressen je Gebiet)
// Ausgabe: <slug>/index.html, <slug>/data.json, summary.json
import fs from 'node:fs';
import { partition, toUnits } from './partition.mjs';

const UA = 'BlacklineSales-Gebietskarten/1.0 (github.com/Blacklinesales/gebiete)';
const PER = 390;
const towns = JSON.parse(fs.readFileSync('towns.json', 'utf8'));
const tpl = fs.readFileSync('build/template.html', 'utf8');
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getJSON(url, opt = {}, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...opt, headers: { 'User-Agent': UA, ...(opt.headers || {}) } });
      if (r.ok) return await r.json();
      console.log('  HTTP', r.status, url.slice(0, 80));
    } catch (e) { console.log('  Fehler', e.message); }
    await sleep(4000 * (i + 1));
  }
  return null;
}

async function bbox(t) {
  const multi = String(t.plz).includes(',');
  const q = multi ? new URLSearchParams({ city: t.name, country: 'Germany', format: 'jsonv2', limit: '1' }) : new URLSearchParams({ city: t.name, postalcode: t.plz, country: 'Germany', format: 'jsonv2', limit: '1' });
  let j = await getJSON('https://nominatim.openstreetmap.org/search?' + q);
  if (!j || !j.length) j = await getJSON('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q: `${String(t.plz).split(',')[0]} ${t.name}`, format: 'jsonv2', limit: '1' }));
  if (!j || !j.length) throw new Error('Ort nicht gefunden: ' + t.name);
  const [s, n, w, e] = j[0].boundingbox.map(Number);
  const pad = 0.01;
  return [s - pad, w - pad, n + pad, e + pad];
}

async function overpass(b) {
  const q = `[out:json][timeout:240][bbox:${b.join(',')}];
nwr["addr:housenumber"]["addr:street"];out center tags;
way["highway"]["name"];out geom tags;`;
  for (const ep of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
    const j = await getJSON(ep, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: 'data=' + encodeURIComponent(q) }, 2);
    if (j && j.elements) { console.log('  Overpass ok:', ep, j.elements.length); return j.elements; }
  }
  return null;
}

async function osmApi(b) {
  // Rückfall: OSM-API in Kacheln
  const [s, w, n, e] = b; const N = new Map(); const ways = []; const out = [];
  const dx = 0.02, dy = 0.015;
  async function tile(w0, s0, e0, n0, d = 0) {
    const j = await getJSON(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${w0},${s0},${e0},${n0}`, {}, 2);
    if (!j) { if (d < 2) { const mx = (w0 + e0) / 2, my = (s0 + n0) / 2; for (const bb of [[w0, s0, mx, my], [mx, s0, e0, my], [w0, my, mx, n0], [mx, my, e0, n0]]) await tile(...bb, d + 1); } return; }
    for (const el of j.elements) { if (el.type === 'node') { N.set(el.id, [el.lat, el.lon]); if (el.tags && el.tags['addr:street'] && el.tags['addr:housenumber']) out.push({ type: 'node', id: el.id, lat: el.lat, lon: el.lon, tags: el.tags }); } else if (el.type === 'way') ways.push(el); }
  }
  for (let x = w; x < e; x += dx) for (let y = s; y < n; y += dy) await tile(+x.toFixed(4), +y.toFixed(4), +Math.min(e, x + dx).toFixed(4), +Math.min(n, y + dy).toFixed(4));
  const seen = new Set();
  for (const wy of ways) {
    if (seen.has(wy.id)) continue; seen.add(wy.id);
    const pts = wy.nodes.map(id => N.get(id)).filter(Boolean);
    if (!pts.length) continue;
    const t = wy.tags || {};
    if (t['addr:street'] && t['addr:housenumber']) out.push({ type: 'way', id: wy.id, center: { lat: pts.reduce((a, p) => a + p[0], 0) / pts.length, lon: pts.reduce((a, p) => a + p[1], 0) / pts.length }, tags: t });
    if (t.highway && t.name) out.push({ type: 'way', id: wy.id, tags: t, geometry: pts.map(p => ({ lat: p[0], lon: p[1] })) });
  }
  console.log('  OSM-API ok:', out.length);
  return out;
}

function build(t, els) {
  const lat0 = els.find(e => e.lat || e.center)?.lat || 49;
  const kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110540;
  const M = p => [p[0] * ky, p[1] * kx];
  const city = new RegExp(t.name.split(' ')[0], 'i');
  const seen = new Set(), A = [];
  for (const e of els) {
    const tg = e.tags || {};
    if (!tg['addr:street'] || !tg['addr:housenumber']) continue;
    const key = e.type + e.id; if (seen.has(key)) continue; seen.add(key);
    if (!(String(t.plz).split(',').includes(tg['addr:postcode']) || (!tg['addr:postcode'] && city.test(tg['addr:city'] || '')))) continue;
    const p = e.lat ? [e.lat, e.lon] : e.center ? [e.center.lat, e.center.lon] : null; if (!p) continue;
    A.push({ s: tg['addr:street'], sub: tg['addr:suburb'] || '', p, hn: tg['addr:housenumber'] });
  }
  // doppelte Hausnummern (Gebäude + Eingang) zusammenfassen
  const uniq = new Map(); for (const a of A) { const k = a.s + '|' + a.hn; if (!uniq.has(k)) uniq.set(k, a); }
  const AD = [...uniq.values()];
  const by = {}; AD.forEach(a => (by[a.s] = by[a.s] || []).push(M(a.p)));
  const near = (name, p, th) => { const P = by[name] || []; const q = M(p); for (const r of P) if (Math.hypot(r[0] - q[0], r[1] - q[1]) < th) return true; return false; };
  const units = new Map();
  for (const a of AD) { const k = a.s + '|' + a.sub; if (!units.has(k)) units.set(k, { n: a.s + (a.sub && a.sub !== t.name ? ' (' + a.sub + ')' : ''), s: a.s, a: 0, ps: [], l: [] }); const u = units.get(k); u.a++; u.ps.push(a.p); }
  const U = [...units.values()]; U.forEach(u => u.c = [u.ps.reduce((s, p) => s + p[0], 0) / u.ps.length, u.ps.reduce((s, p) => s + p[1], 0) / u.ps.length]);
  const HW = /^(primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|service|track|footway|path|steps)$/;
  const wseen = new Set();
  for (const e of els) {
    const tg = e.tags || {}; if (e.type !== 'way' || !e.geometry || !tg.highway || !HW.test(tg.highway) || !tg.name || !by[tg.name]) continue;
    if (wseen.has(e.id)) continue; wseen.add(e.id);
    const pts = e.geometry.map(g => [g.lat, g.lon]); if (pts.length < 2) continue;
    if (!pts.some(p => near(tg.name, p, 60))) continue;
    const pieces = [];
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], c = pts[i]; const len = Math.hypot((c[0] - a[0]) * ky, (c[1] - a[1]) * kx); const n = Math.max(1, Math.ceil(len / 15)); for (let j = 0; j < n; j++) { const p0 = [a[0] + (c[0] - a[0]) * j / n, a[1] + (c[1] - a[1]) * j / n], p1 = [a[0] + (c[0] - a[0]) * (j + 1) / n, a[1] + (c[1] - a[1]) * (j + 1) / n]; pieces.push({ p0, p1, k: near(tg.name, [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], 45) ? 1 : 0 }); } }
    for (let i = 0; i < pieces.length; i++) { if (!pieces[i].k) { let j = i; while (j < pieces.length && !pieces[j].k) j++; if (i > 0 && j < pieces.length && j - i <= 2) for (let q = i; q < j; q++) pieces[q].k = 1; i = j; } }
    let cur = null; const lines = [];
    for (const pc of pieces) { if (pc.k) { if (!cur) { cur = [pc.p0]; lines.push(cur); } cur.push(pc.p1); } else cur = null; }
    for (const ln of lines) {
      const mid = ln[Math.floor(ln.length / 2)]; let best = null, bd = 1e18;
      for (const u of U) if (u.s === tg.name) { const d = Math.hypot((u.c[0] - mid[0]) * ky, (u.c[1] - mid[1]) * kx); if (d < bd) { bd = d; best = u; } }
      if (best) best.l.push(ln);
    }
  }
  const dp = (pts, tol) => { if (pts.length < 3) return pts; const P0 = M(pts[0]), P1 = M(pts[pts.length - 1]); const dx = P1[0] - P0[0], dy = P1[1] - P0[1], L = Math.hypot(dx, dy) || 1; let dm = 0, ix = 0; for (let i = 1; i < pts.length - 1; i++) { const P = M(pts[i]); const d = Math.abs(dy * (P[0] - P0[0]) - dx * (P[1] - P0[1])) / L; if (d > dm) { dm = d; ix = i; } } if (dm > tol) { const l = dp(pts.slice(0, ix + 1), tol), r = dp(pts.slice(ix), tol); return l.slice(0, -1).concat(r); } return [pts[0], pts[pts.length - 1]]; };
  const r5 = v => +v.toFixed(5);
  const ST = U.map(u => ({ n: u.n, a: u.a, c: [r5(u.c[0]), r5(u.c[1])], l: u.l.map(pl => dp(pl, 3).map(p => [r5(p[0]), r5(p[1])])).filter(pl => pl.length > 1) })).sort((a, b) => a.n.localeCompare(b.n, 'de'));
  // Aufteilung
  const tot = ST.reduce((s, u) => s + u.a, 0);
  const K = Math.max(1, t.k || Math.round(tot / PER));
  const X = ST.map(s => [s.a, s.c[1] * kx, -s.c[0] * ky]);
  const NB = X.map((u, i) => X.map((v, j) => [j, Math.hypot(u[1] - v[1], u[2] - v[2])]).filter(x => x[0] !== i && x[1] < 300).sort((a, b) => a[1] - b[1]).slice(0, 6).map(x => x[0]));
  const own = new Array(X.length).fill(0);
  const rec = (ids, k, off) => {
    if (k === 1 || ids.length <= 1) { ids.forEach(i => own[i] = off); return; }
    let sw = 0; for (const i of ids) sw += X[i][0]; const k1 = Math.floor(k / 2), target = sw * k1 / k, inS = new Set(ids); let best = null;
    for (let a = 0; a < 180; a += 15) {
      const r = a * Math.PI / 180, cx = Math.cos(r), cy = Math.sin(r); const srt = [...ids].sort((p, q) => (X[p][1] * cx + X[p][2] * cy) - (X[q][1] * cx + X[q][2] * cy));
      let cum = 0, cut = 1; for (let j = 0; j < srt.length; j++) { const n = cum + X[srt[j]][0]; if (n >= target) { cut = (n - target < target - cum) ? j + 1 : j; break; } cum = n; } cut = Math.max(1, Math.min(srt.length - 1, cut));
      const L = new Set(srt.slice(0, cut)); let cost = 0, lw = 0; L.forEach(i => lw += X[i][0]); for (const i of ids) for (const j of NB[i]) if (inS.has(j) && L.has(i) !== L.has(j)) cost++;
      const sc = cost + Math.abs(lw - target) / sw * 400; if (!best || sc < best.s) best = { s: sc, l: srt.slice(0, cut), r: srt.slice(cut) };
    }
    rec(best.l, k1, off); rec(best.r, k - k1, off + k1);
  };
  rec(X.map((_, i) => i), K, 0);
  const avg = tot / K, tol = .07 * avg, sum = Array(K).fill(0); own.forEach((g, i) => sum[g] += X[i][0]);
  for (let it = 0; it < 8; it++) { let ch = 0; for (let i = 0; i < X.length; i++) { const nb = NB[i]; if (!nb.length) continue; const c = Array(K).fill(0); nb.forEach(j => c[own[j]]++); const b = c.indexOf(Math.max(...c)), g = own[i], w = X[i][0]; if (b !== g && c[b] > c[g] + 1 && c[b] >= nb.length / 2 && sum[g] - w >= avg - tol && sum[b] + w <= avg + tol) { sum[g] -= w; sum[b] += w; own[i] = b; ch++; } } if (!ch) break; }
  // kompakte, ausgeglichene Aufteilung (ersetzt die Halbierung oben)
  const comp = partition(toUnits(ST), K);
  ST.forEach((s, i) => s.t = comp[i] + 1);
  const sums = Array(K).fill(0); ST.forEach(s => sums[s.t - 1] += s.a);
  const subs = [...new Set(AD.map(a => a.sub).filter(Boolean))];
  return { ST, tot, K, sums, streets: ST.length, subs };
}

const summary = fs.existsSync('summary.json') ? JSON.parse(fs.readFileSync('summary.json', 'utf8')) : {};
for (const t of towns) {
  if (only && !only.includes(t.slug)) continue;
  if (!process.env.FORCE && !only && fs.existsSync(`${t.slug}/data.json`)) { console.log('== vorhanden, übersprungen:', t.name); continue; }
  console.log('==', t.name, t.plz);
  try {
    const b = await bbox(t); console.log('  bbox', b.map(v => v.toFixed(3)).join(','));
    await sleep(1500);
    let els = await overpass(b);
    if (!els) els = await osmApi(b);
    const r = build(t, els);
    if (!r.tot) throw new Error('keine Adressen gefunden');
    fs.mkdirSync(t.slug, { recursive: true });
    fs.writeFileSync(`${t.slug}/data.json`, JSON.stringify(r.ST));
    fs.writeFileSync(`${t.slug}/index.html`, tpl.replace('__DATA__', () => JSON.stringify(r.ST)).replaceAll('__TOWN__', t.name));
    summary[t.slug] = { name: t.name, plz: t.plz, adressen: r.tot, gebiete: r.K, je_gebiet: r.sums, strassen: r.streets, ortsteile: r.subs, stand: new Date().toISOString().slice(0, 10) };
    console.log('  Adressen', r.tot, 'Gebiete', r.K, r.sums.join(' '), 'Ortsteile', r.subs.join(', '));
  } catch (e) { console.log('  FEHLER', e.message); summary[t.slug] = { name: t.name, plz: t.plz, fehler: e.message }; }
  await sleep(2000);
}
fs.writeFileSync('summary.json', JSON.stringify(summary, null, 1));
// alle Seiten aus ihren Daten neu zeichnen (ohne neu zu rechnen)
const pages = [{ dir: '.', name: 'Bönnigheim' }, { dir: 'loechgau', name: 'Löchgau' }, ...towns.map(t => ({ dir: t.slug, name: t.name }))];
for (const pg of pages) { const f = `${pg.dir}/data.json`; if (!fs.existsSync(f)) continue; fs.writeFileSync(`${pg.dir}/index.html`, tpl.replace('__DATA__', () => fs.readFileSync(f, 'utf8')).replaceAll('__TOWN__', pg.name)); }
