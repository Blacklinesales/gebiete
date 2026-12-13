// OSM-Häuser mit amtlichen Gebäuden (ALKIS, LGL-BW) abgleichen und danach mit dem Zensus 2022 kalibrieren.
// - Haus ↔ nächstes Katastergebäude (≤ 20 m): Nutzung, Grundfläche, Geschosse
// - Katastergebäude ohne Wohnnutzung -> kein Wohnhaus (zählt nicht als Wohnung)
// - Wohngebäude aus dem Kataster, die in OSM fehlen (≥ 40 m², ≤ 50 m von einer Straße des Orts) -> neu dazu
// Aufruf: IN=dir OUT=dir ONLY=a,b node build/amtlich.mjs
import fs from 'node:fs';
import { kalibriere } from './kalibrieren.mjs';

const R = new Set(['residential', 'individualResidence', 'collectiveResidence', 'oneDwelling', 'twoDwellings', 'moreThanTwoDwellings', 'residenceForCommunities']);
const FL = { oneDwelling: 1.6, twoDwellings: 2, individualResidence: 1.8, moreThanTwoDwellings: 3, collectiveResidence: 3, residenceForCommunities: 3, residential: 2 };
const kx = 73000, ky = 111000;
const key = (la, lo, c) => Math.floor(la * ky / c) + ',' + Math.floor(lo * kx / c);

export function amtlich(ST, H, A) {
  const st = { gebaeude: A.length, zugeordnet: 0, keinWohn: 0, neu: 0 };
  const g = new Map(); A.forEach((a, i) => { const k = key(a[0], a[1], 20); (g.get(k) || g.set(k, []).get(k)).push(i); });
  const near = (la, lo, r) => { const cx = Math.floor(la * ky / 20), cy = Math.floor(lo * kx / 20); let b = -1, bd = r * r; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const i of g.get((cx + dx) + ',' + (cy + dy)) || []) { const d = ((A[i][0] - la) * ky) ** 2 + ((A[i][1] - lo) * kx) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
  const used = new Set();
  for (const h of H) {
    const i = near(h[0], h[1], 20); if (i < 0) continue;
    const [, , area, use, fl] = A[i]; used.add(i); st.zugeordnet++;
    h[7] = 1; // mit Kataster abgeglichen
    if (use && !R.has(use)) { h[2] = 3; h[6] = 0; st.keinWohn++; continue; }
    const size = area * (fl || FL[use] || 2);
    h[6] = Math.round(size * (use === 'moreThanTwoDwellings' || use === 'collectiveResidence' ? 3 : use === 'oneDwelling' ? 0.6 : 1));
    h[2] = use === 'moreThanTwoDwellings' || use === 'collectiveResidence' ? 1 : use === 'oneDwelling' || use === 'twoDwellings' ? 0 : 2;
  }
  // fehlende Wohngebäude ergänzen
  const pts = []; ST.forEach((u, k) => { for (const l of u.l) for (const q of l) pts.push([q[0], q[1], k]); if (!u.l.length) pts.push([u.c[0], u.c[1], k]); });
  const pg = new Map(); pts.forEach((q, i) => { const k = key(q[0], q[1], 50); (pg.get(k) || pg.set(k, []).get(k)).push(i); });
  const hg = new Map(); H.forEach((h, i) => { const k = key(h[0], h[1], 12); (hg.get(k) || hg.set(k, []).get(k)).push(i); });
  A.forEach((a, i) => {
    if (used.has(i) || !R.has(a[3]) || a[2] < 40) return;
    const cx = Math.floor(a[0] * ky / 12), cy = Math.floor(a[1] * kx / 12); let close = false;
    for (let dx = -1; dx <= 1 && !close; dx++) for (let dy = -1; dy <= 1 && !close; dy++) for (const j of hg.get((cx + dx) + ',' + (cy + dy)) || []) if (((H[j][0] - a[0]) * ky) ** 2 + ((H[j][1] - a[1]) * kx) ** 2 < 144) { close = true; break; }
    if (close) return;
    const px = Math.floor(a[0] * ky / 50), py = Math.floor(a[1] * kx / 50); let b = -1, bd = 50 * 50;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of pg.get((px + dx) + ',' + (py + dy)) || []) { const d = ((pts[j][0] - a[0]) * ky) ** 2 + ((pts[j][1] - a[1]) * kx) ** 2; if (d < bd) { bd = d; b = j; } }
    if (b < 0) return;
    const k = pts[b][2], size = a[2] * (a[4] || FL[a[3]] || 2);
    H.push([+a[0].toFixed(5), +a[1].toFixed(5), a[3] === 'moreThanTwoDwellings' ? 1 : 0, ST[k].t, k, 4, Math.round(size), 1]); st.neu++;
  });
  return st;
}

if ((process.argv[1] || '').endsWith('amtlich.mjs')) {
  const IN = process.env.IN, OUT = process.env.OUT;
  for (const d of process.env.ONLY.split(',')) {
    const ST = JSON.parse(fs.readFileSync(`${IN}/${d}/data.json`, 'utf8')), H = JSON.parse(fs.readFileSync(`${IN}/${d}/houses.json`, 'utf8'));
    const A = fs.existsSync(`alkis/${d}.json`) ? JSON.parse(fs.readFileSync(`alkis/${d}.json`, 'utf8')) : [];
    const sa = amtlich(ST, H, A);
    const sz = kalibriere(ST, H, d);
    H.forEach(h => { h[5] = h[7] ? 7 : h[5]; h.length = 7; });
    fs.mkdirSync(`${OUT}/${d}`, { recursive: true });
    fs.writeFileSync(`${OUT}/${d}/data.json`, JSON.stringify(ST)); fs.writeFileSync(`${OUT}/${d}/houses.json`, JSON.stringify(H));
    console.log(`${d.padEnd(22)} Kataster ${String(sa.gebaeude).padStart(6)}  zugeordnet ${String(sa.zugeordnet).padStart(6)}  kein Wohngeb. ${String(sa.keinWohn).padStart(5)}  neu ${String(sa.neu).padStart(4)}  | WE ${sz.we}  MFH ${sz.mfh}  EFH ${sz.efh}  ohne Wohnung ${sz.gewerbe}`);
  }
}
