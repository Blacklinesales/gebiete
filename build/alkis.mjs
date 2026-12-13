// Amtliche Gebäude aus ALKIS (INSPIRE-WFS BW Gebäude ALKIS, LGL-BW, Datenlizenz Deutschland – Namensnennung 2.0)
// Je Ort: alkis/<ort>.json = [[lat, lon, grundflaeche_m2, nutzung, geschosse], ...]
// nutzung: Kürzel aus INSPIRE CurrentUseValue (z. B. residential, oneDwelling, moreThanTwoDwellings, commerceAndServices, agriculture ...)
import fs from 'node:fs';
const U = 'https://owsproxy.lgl-bw.de/owsproxy/wfs/WFS_INSP_BW_Gebaeude_ALKIS';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// UTM Zone 32N (EPSG:25832) -> lat/lon
function utm2ll(E, N) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2), x = E - 500000, y = N;
  const M = y / k0, mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu);
  const N1 = a / Math.sqrt(1 - e2 * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = ep2 * Math.cos(p1) ** 2, R1 = a * (1 - e2) / (1 - e2 * Math.sin(p1) ** 2) ** 1.5, D = x / (N1 * k0);
  const lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
  return [lat * 180 / Math.PI, 9 + lon * 180 / Math.PI];
}

async function get(q) {
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(U + '?' + q, { headers: { 'User-Agent': 'blackline-gebiete/1.0' } }); if (r.ok) return await r.text(); console.log('  HTTP', r.status); } catch (e) { console.log('  Fehler', e.message); }
    await sleep(4000 * (i + 1));
  }
  return null;
}

const T = JSON.parse(fs.readFileSync('team/daten.js', 'utf8').match(/window.TOWNS=(\{.*\});/)[1]);
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
fs.mkdirSync('alkis', { recursive: true });
const stat = {};
for (const k of Object.keys(T)) {
  if (only && !only.includes(k)) continue;
  if (fs.existsSync(`alkis/${k}.json`) && !process.env.FORCE) { console.log('vorhanden', k); continue; }
  const dir = k === 'boennigheim' ? '.' : k;
  const ST = JSON.parse(fs.readFileSync(`${dir}/data.json`, 'utf8'));
  let s = 90, n = -90, w = 180, e = -180;
  for (const u of ST) for (const p of [u.c, ...u.l.flat()]) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
  // in Kacheln von ca. 1,5 km abfragen
  const out = [], seen = new Set(), uses = {};
  let floors = 0;
  for (let la = s - 0.002; la < n + 0.002; la += 0.014) for (let lo = w - 0.003; lo < e + 0.003; lo += 0.02) {
    for (let start = 0; ; start += 2000) {
      const q = `SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=bu-core2d:Building&COUNT=2000&STARTINDEX=${start}&BBOX=${la.toFixed(5)},${lo.toFixed(5)},${(la + 0.014).toFixed(5)},${(lo + 0.02).toFixed(5)},urn:ogc:def:crs:EPSG::4258`;
      const t = await get(q); if (!t) { console.log('  Kachel übersprungen'); break; }
      const mem = t.split('<wfs:member>').slice(1);
      for (const m of mem) {
        const id = (m.match(/gml:id="([^"]+)"/) || [])[1]; if (!id || seen.has(id)) continue; seen.add(id);
        const u = [...m.matchAll(/CurrentUseValue\/([A-Za-z]+)/g)].map(x => x[1]);
        const fl = (m.match(/<bu-base:numberOfFloorsAboveGround[^>]*>(\d+)</) || [])[1];
        const pl = (m.match(/<gml:posList[^>]*>([^<]+)</) || [])[1]; if (!pl) continue;
        const c = pl.trim().split(/\s+/).map(Number); let A = 0, cx = 0, cy = 0;
        for (let i = 0; i + 3 < c.length; i += 2) { const x0 = c[i], y0 = c[i + 1], x1 = c[i + 2], y1 = c[i + 3], cr = x0 * y1 - x1 * y0; A += cr; cx += (x0 + x1) * cr; cy += (y0 + y1) * cr; }
        if (!A) continue; cx /= 3 * A; cy /= 3 * A;
        const [lat, lon] = utm2ll(cx, cy);
        const use = u.length ? u[u.length - 1] : '';
        uses[use] = (uses[use] || 0) + 1; if (fl) floors++;
        out.push([+lat.toFixed(6), +lon.toFixed(6), Math.round(Math.abs(A) / 2), use, fl ? +fl : 0]);
      }
      if (mem.length < 2000) break;
    }
    await sleep(300);
  }
  fs.writeFileSync(`alkis/${k}.json`, JSON.stringify(out));
  stat[k] = { gebaeude: out.length, mitGeschossen: floors, nutzung: uses };
  console.log('==', T[k].name, out.length, 'Gebäude, Geschosse bei', floors, JSON.stringify(uses));
}
if (!process.env.ONLY) fs.writeFileSync('alkis/stand.json', JSON.stringify({ quelle: 'LGL-BW (2026) Datenlizenz Deutschland - Namensnennung - Version 2.0, www.lgl-bw.de', stand: new Date().toISOString().slice(0, 10), orte: stat }, null, 1));
