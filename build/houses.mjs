// Gebäude je Ort: Mehrfamilienhaus (MFH) oder Einfamilienhaus (EFH) aus OpenStreetMap.
// Ausgabe je Ort: <dir>/houses.json = [[lat, lon, typ, gebiet, strassenIndex], ...]
//   typ: 1 = MFH, 0 = EFH, 2 = unbekannt
import fs from 'node:fs';

const UA = 'BlacklineSales-Gebietskarten/1.0 (github.com/Blacklinesales/gebiete)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const towns = [
  { dir: '.', name: 'Bönnigheim', plz: '74357' },
  { dir: 'loechgau', name: 'Löchgau', plz: '74369' },
  ...JSON.parse(fs.readFileSync('towns.json', 'utf8')).map(t => ({ dir: t.slug, name: t.name, plz: t.plz })),
];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;

const EFH = new Set(['house', 'detached', 'semidetached_house', 'terrace', 'terraced', 'bungalow', 'farm', 'villa', 'cabin']);
const MFH = new Set(['apartments', 'dormitory', 'residential_home']);
const NOWOHN = /^(garage|garages|carport|shed|roof|industrial|commercial|retail|warehouse|barn|farm_auxiliary|hut|greenhouse|service|transformer_tower|church|chapel|cathedral|school|kindergarten|university|public|civic|government|office|hospital|construction|ruins|stable|cowshed|sty|static_caravan|bunker|toilets|parking|hangar|silo|storage_tank|water_tower|tower|container|kiosk|supermarket|sports_hall|train_station|fire_station|manufacture|hotel)$/;

async function post(q) {
  for (const ep of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
    for (let i = 0; i < 1; i++) {
      try {
        const r = await fetch(ep, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: 'data=' + encodeURIComponent(q) });
        if (r.ok) { const j = await r.json(); if (j.elements) return j.elements; }
        console.log('  HTTP', r.status, ep);
      } catch (e) { console.log('  Fehler', e.message); }
      await sleep(5000);
    }
  }
  throw new Error('Overpass nicht erreichbar');
}

async function osmApi(bb) {
  // Rückfall: OSM-API in Kacheln, Ergebnis im Overpass-Format (Gebäude mit Mittelpunkt, Adressknoten)
  const [s, w, n, e] = bb.split(',').map(Number); const N = new Map(), ways = new Map(), nodes = [];
  async function tile(w0, s0, e0, n0, d = 0) {
    let j = null;
    for (let i = 0; i < 3 && !j; i++) { try { const r = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${w0},${s0},${e0},${n0}`, { headers: { 'User-Agent': UA } }); if (r.ok) j = await r.json(); else if (r.status === 400) break; else await sleep(3000); } catch (x) { await sleep(3000); } }
    if (!j) { if (d < 3) { const mx = (w0 + e0) / 2, my = (s0 + n0) / 2; for (const b of [[w0, s0, mx, my], [mx, s0, e0, my], [w0, my, mx, n0], [mx, my, e0, n0]]) await tile(...b, d + 1); } else console.log('  Kachel fehlt', w0, s0); return; }
    for (const el of j.elements) { if (el.type === 'node') { N.set(el.id, [el.lat, el.lon]); if (el.tags && el.tags['addr:housenumber'] && el.tags['addr:street']) nodes.push(el); } else if (el.type === 'way' && el.tags && el.tags.building) ways.set(el.id, el); }
  }
  for (let x = w; x < e; x += 0.02) for (let y = s; y < n; y += 0.015) await tile(+x.toFixed(4), +y.toFixed(4), +Math.min(e, x + 0.02).toFixed(4), +Math.min(n, y + 0.015).toFixed(4));
  const out = []; const seen = new Set();
  for (const nd of nodes) { if (seen.has('n' + nd.id)) continue; seen.add('n' + nd.id); out.push({ type: 'node', id: nd.id, lat: nd.lat, lon: nd.lon, tags: nd.tags }); }
  for (const wy of ways.values()) { const ps = wy.nodes.map(i => N.get(i)).filter(Boolean); if (!ps.length) continue; out.push({ type: 'way', id: wy.id, tags: wy.tags, area: area(ps), center: { lat: ps.reduce((a, p) => a + p[0], 0) / ps.length, lon: ps.reduce((a, p) => a + p[1], 0) / ps.length } }); }
  console.log('  OSM-API:', out.length);
  return out;
}

function area(ps) {
  if (!ps || ps.length < 3) return 0;
  const la = ps[0][0], kx = Math.cos(la * Math.PI / 180) * 111320, ky = 110540; let a = 0;
  for (let i = 0; i < ps.length; i++) { const p = ps[i], q = ps[(i + 1) % ps.length]; a += (p[1] * kx) * (q[0] * ky) - (q[1] * kx) * (p[0] * ky); }
  return Math.abs(a / 2);
}

const stats = {};
for (const t of towns) {
  if (only && !only.includes(t.dir)) continue;
  const ST = JSON.parse(fs.readFileSync(`${t.dir}/data.json`, 'utf8'));
  let s = 90, n = -90, w = 180, e = -180;
  for (const u of ST) { for (const p of [u.c, ...u.l.flat()]) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); } }
  const bb = [s - 0.002, w - 0.003, n + 0.002, e + 0.003].map(v => v.toFixed(5)).join(',');
  console.log('==', t.name, bb);
  let els = null;
  try { els = await post(`[out:json][timeout:240][bbox:${bb}];
way["building"]; out geom tags;
node["addr:housenumber"]["addr:street"]; out;`); } catch (x) { console.log('  Overpass aus, nehme OSM-API'); els = await osmApi(bb); }
  await sleep(3000);
  const lat0 = (s + n) / 2, kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110540;
  const P = (la, lo) => [la * ky, lo * kx];
  const inTown = tg => String(t.plz).split(',').includes(tg['addr:postcode']) || (!tg['addr:postcode'] && new RegExp(t.name.split(' ')[0], 'i').test(tg['addr:city'] || ''));
  // Gebäude
  const B = [];
  for (const el of els) {
    if (el.type === 'node') continue;
    if (!el.center && el.geometry) { const ps = el.geometry.filter(Boolean).map(g => [g.lat, g.lon]); if (!ps.length) continue; el.center = { lat: ps.reduce((a, p) => a + p[0], 0) / ps.length, lon: ps.reduce((a, p) => a + p[1], 0) / ps.length }; el.area = area(ps); }
    if (!el.center) continue;
    const tg = el.tags || {}; const b = tg.building;
    if (!b || NOWOHN.test(b)) continue;
    B.push({ la: el.center.lat, lo: el.center.lon, p: P(el.center.lat, el.center.lon), b, area: el.area || 0, lev: parseFloat(tg['building:levels']) || 0, flats: parseInt(tg['building:flats'] || tg['flats'] || '0') || 0, street: tg['addr:street'] && inTown(tg) ? tg['addr:street'] : null, nums: new Set(tg['addr:housenumber'] && inTown(tg) ? String(tg['addr:housenumber']).split(/[;,]/).map(x => x.trim()) : []) });
  }
  // Adressknoten dem nächsten Gebäude zuordnen (Raster für Geschwindigkeit)
  const grid = new Map(), cell = 40, key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
  B.forEach((h, i) => { const k = key(...h.p); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const loose = [];
  for (const el of els) {
    if (el.type !== 'node') continue; const tg = el.tags || {}; if (!inTown(tg)) continue;
    const q = P(el.lat, el.lon); let best = -1, bd = 25 * 25;
    const cx = Math.floor(q[0] / cell), cy = Math.floor(q[1] / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const i of grid.get((cx + dx) + ',' + (cy + dy)) || []) { const d = (B[i].p[0] - q[0]) ** 2 + (B[i].p[1] - q[1]) ** 2; if (d < bd) { bd = d; best = i; } }
    if (best >= 0) { const h = B[best]; h.street = h.street || tg['addr:street']; h.nums.add(tg['addr:housenumber']); }
    else if (el.lat === undefined) continue; loose.push({ la: el.lat, lo: el.lon, p: q, b: 'yes', area: 0, lev: 0, flats: 0, street: tg['addr:street'], nums: new Set([tg['addr:housenumber']]) });
  }
  const H = [...B.filter(h => h.street && h.nums.size), ...loose];
  // Einstufen
  // Einstufung: 1 = MFH, 0 = EFH, 2 = unbekannt, 3 = Gewerbe/sehr groß; zweiter Wert 1 = nur aus der Grundfläche geschätzt
  const cls = h => {
    if (h.flats >= 3 || MFH.has(h.b)) return [1, 0];
    if (h.flats > 0 && h.flats <= 2) return [0, 0];
    if (EFH.has(h.b)) return h.lev >= 4 || h.area >= 350 ? [1, 1] : [0, 0];
    if (h.lev >= 3) return [1, 0];
    if (h.area >= 2000) return [3, 1];
    if (h.area >= 230) return [1, 1];
    if (h.area > 0) return h.lev > 0 ? [0, 0] : [0, 1];
    if (h.nums.size >= 3) return [1, 1];
    return [2, 1];
  };
  // Gebiet und Straße zuordnen: nächste Straßeneinheit gleichen Namens
  const byName = {}; ST.forEach((u, i) => { const nm = u.n.replace(/ \([^)]*\)$/, ''); (byName[nm] = byName[nm] || []).push(i); });
  const out = []; const c = [0, 0, 0, 0];
  for (const h of H) {
    const cand = byName[h.street]; if (!cand) continue;
    let bi = cand[0], bd = Infinity; for (const i of cand) { const q = P(...ST[i].c); const d = (q[0] - h.p[0]) ** 2 + (q[1] - h.p[1]) ** 2; if (d < bd) { bd = d; bi = i; } }
    const [k, est] = cls(h); c[k] = (c[k] || 0) + 1;
    // Wohneinheiten schätzen: MFH aus Fläche × Stockwerke (ca. 85 m² Brutto je Wohnung), sonst Anzahl Hausnummern
    let we;
    if (h.flats > 0) we = h.flats;
    else if (k === 1) we = h.area > 0 ? Math.max(3, Math.min(30, Math.round(h.area * (h.lev || 2.5) * 0.8 / 100))) : 5;
    else if (k === 3) we = 1;
    else we = Math.max(1, Math.min(2, h.nums.size));
    out.push([+h.la.toFixed(5), +h.lo.toFixed(5), k, ST[bi].t, bi, est, we]);
  }
  fs.writeFileSync(`${t.dir}/houses.json`, JSON.stringify(out));
  const tags = {}; H.forEach(h => tags[h.b] = (tags[h.b] || 0) + 1);
  stats[t.dir] = { name: t.name, gebaeude: out.length, wohneinheiten: out.reduce((a, x) => a + x[6], 0), EFH: c[0], MFH: c[1], unbekannt: c[2], gewerbe: c[3], geschaetzt: out.filter(x => x[5]).length, mit_stockwerken: H.filter(h => h.lev > 0).length, typen: Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 8) };
  console.log('  ', JSON.stringify(stats[t.dir]));
}
fs.writeFileSync('houses-summary.json', JSON.stringify(stats, null, 1));
