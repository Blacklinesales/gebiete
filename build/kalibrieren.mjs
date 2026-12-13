// Wohneinheiten und Haustyp mit dem Zensus 2022 (100-m-Gitter) abgleichen.
// Pro Zelle: Zahl der Wohnungen exakt wie im Zensus; die größten Gebäude der Zelle werden zu MFH
// (so viele, wie der Zensus Häuser mit 3+ Wohnungen zählt), dann ZFH/EFH; übrige Gebäude = kein Wohnhaus (Gewerbe, 0 WE).
// Zensus-Wohnungen in Zellen ohne Gebäude aus der Karte, die nah an einer Straße des Orts liegen, werden als Ergänzung angehängt.
// houses.json: [lat, lon, typ(0 EFH,1 MFH,2 unbekannt,3 kein Wohnhaus), gebiet, strasse, quelle(4 = Zensus, 5 = Zensus-Ergänzung ohne Gebäude), WE]
// Aufruf: IN=dir OUT=dir ONLY=a,b node build/kalibrieren.mjs
import fs from 'node:fs';
import { laea } from './zensus.mjs';

const Z = JSON.parse(fs.readFileSync('zensus/zellen.json', 'utf8'));
const num = v => (/^\d+$/.test(v || '') ? +v : 0);
const cellId = (la, lo) => { const [x, y] = laea(la, lo); return (Math.floor(x / 100) * 100 + 50) + '_' + (Math.floor(y / 100) * 100 + 50); };
const cellCenter = id => { const [x, y] = id.split('_').map(Number); return { x, y }; };
// EPSG:3035 -> lat/lon (Newton über die Vorwärtsformel)
function inv(x, y, la0, lo0) { let la = la0, lo = lo0; for (let i = 0; i < 6; i++) { const [x0, y0] = laea(la, lo), [x1] = laea(la, lo + 1e-4), [, y2] = laea(la + 1e-4, lo); la += (y - y0) / ((y2 - y0) / 1e-4); lo += (x - x0) / ((x1 - x0) / 1e-4); } return [+la.toFixed(5), +lo.toFixed(5)]; }

export function kalibriere(ST, H, name) {
  const cells = new Map();
  H.forEach((h, i) => { const id = cellId(h[0], h[1]); (cells.get(id) || cells.set(id, []).get(id)).push(i); });
  const st = { zellen: cells.size, ohneZensus: 0, gewerbe: 0, mfh: 0, efh: 0, ergaenzt: 0, ergaenztWE: 0 };
  for (const [id, idx] of cells) {
    const z = Z.zellen[id];
    const g = z && z.geb ? z.geb.map(num) : [0, 0, 0, 0, 0, 0];
    const w = z && z.whg ? z.whg.map(num) : Array(11).fill(0);
    const total = w[0];
    if (!z || total === 0) { for (const i of idx) { H[i][2] = 3; H[i][6] = 0; H[i][5] = 4; } st.ohneZensus++; st.gewerbe += idx.length; continue; }
    // Klassen: [Anzahl Gebäude, Wohnungen gesamt, Typ]
    const cls = [
      [g[5], w[9], 1], [g[4], w[8], 1], [g[3], w[7], 1],
      [g[2], w[4] + w[5] + w[6], 0], [g[1], w[1] + w[2] + w[3], 0],
    ].map(([n, we, typ], k) => { const mid = [16, 9, 4.5, 2, 1][k]; if (!n && we) n = Math.max(1, Math.round(we / mid)); return { n, we, typ }; });
    // Gebäude nach Größe sortieren (bisherige Schätzung aus Grundfläche × Stockwerken)
    // Nicht-Wohngebäude (typ 3, z. B. laut Kataster) kommen zuletzt; sonst nach Größe
    const ord = [...idx].sort((a, b) => ((H[a][2] === 3) - (H[b][2] === 3)) || (H[b][6] - H[a][6]) || ([1, 0, 2, 3].indexOf(H[a][2]) - [1, 0, 2, 3].indexOf(H[b][2])));
    let p = 0;
    for (const c of cls) {
      const take = ord.slice(p, p + c.n); p += take.length;
      take.forEach((i, j) => { H[i][2] = c.typ; H[i][5] = 4; H[i][6] = take.length ? Math.floor(c.we / take.length) + (j < c.we % take.length ? 1 : 0) : 0; });
      c.got = take.length;
    }
    const rest = ord.slice(p);
    rest.forEach(i => { H[i][2] = 3; H[i][6] = 0; H[i][5] = 4; });
    // Wohnungen in anderen Gebäudetypen und solche aus Klassen ohne passendes Gebäude: auf die Wohnhäuser der Zelle verteilen
    let sum = idx.reduce((s, i) => s + H[i][6], 0), diff = total - sum;
    const res = ord.slice(0, p).filter(i => H[i][6] > 0);
    const pool = res.length ? res : rest.length ? rest : ord;
    for (let k = 0; diff > 0; k++, diff--) { const i = pool[k % pool.length]; H[i][6]++; if (H[i][2] === 3) H[i][2] = 0; }
    st.gewerbe += rest.length;
  }
  // Zensus-Wohnungen ohne Gebäude in der Karte: an die nächste Straße bis 70 m anhängen
  const lat0 = ST[0].c[0], lon0 = ST[0].c[1];
  const pts = [];
  ST.forEach((u, k) => { for (const l of u.l) for (const q of l) { const [x, y] = laea(q[0], q[1]); pts.push({ x, y, k }); } if (!u.l.length) { const [x, y] = laea(u.c[0], u.c[1]); pts.push({ x, y, k }); } });
  const grid = new Map(); pts.forEach((q, i) => { const key = Math.floor(q.x / 100) + ',' + Math.floor(q.y / 100); (grid.get(key) || grid.set(key, []).get(key)).push(i); });
  for (const [id, z] of Object.entries(Z.zellen)) {
    if (cells.has(id) || !z.whg) continue; const we = num(z.whg[0]); if (!we) continue;
    const c = cellCenter(id); let best = -1, bd = 70 * 70;
    const cx = Math.floor(c.x / 100), cy = Math.floor(c.y / 100);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const i of grid.get((cx + dx) + ',' + (cy + dy)) || []) { const d = (pts[i].x - c.x) ** 2 + (pts[i].y - c.y) ** 2; if (d < bd) { bd = d; best = i; } }
    if (best < 0) continue;
    const k = pts[best].k, [la, lo] = inv(c.x, c.y, lat0, lon0);
    H.push([la, lo, we >= 3 ? 1 : 0, ST[k].t, k, 5, we]); st.ergaenzt++; st.ergaenztWE += we;
  }
  // Haustyp nach Zahl der Wohnungen: ab 3 = MFH, 1–2 = EFH/ZFH, 0 = kein Wohnhaus
  H.forEach(h => { h[2] = h[6] >= 3 ? 1 : h[6] >= 1 ? 0 : 3; });
  // Wohneinheiten je Straße neu
  const hw = ST.map(() => 0), hc = ST.map(() => 0); H.forEach(h => { hw[h[4]] += h[6]; hc[h[4]]++; });
  ST.forEach((u, i) => { u.we = hw[i] + (hc[i] ? 0 : u.a); });
  H.forEach(h => { if (h[2] === 1) st.mfh++; else if (h[2] === 0) st.efh++; });
  st.we = ST.reduce((s, u) => s + u.we, 0);
  return st;
}

if ((process.argv[1] || '').endsWith('kalibrieren.mjs')) {
  const IN = process.env.IN, OUT = process.env.OUT;
  for (const d of process.env.ONLY.split(',')) {
    const ST = JSON.parse(fs.readFileSync(`${IN}/${d}/data.json`, 'utf8')), H = JSON.parse(fs.readFileSync(`${IN}/${d}/houses.json`, 'utf8'));
    const st = kalibriere(ST, H, d);
    fs.mkdirSync(`${OUT}/${d}`, { recursive: true });
    fs.writeFileSync(`${OUT}/${d}/data.json`, JSON.stringify(ST)); fs.writeFileSync(`${OUT}/${d}/houses.json`, JSON.stringify(H));
    console.log(`${d.padEnd(22)} WE ${String(st.we).padStart(6)}  MFH ${String(st.mfh).padStart(5)}  EFH ${String(st.efh).padStart(5)}  kein Wohnhaus ${String(st.gewerbe).padStart(5)}  ergänzt ${st.ergaenzt} Zellen (${st.ergaenztWE} WE)`);
  }
}
