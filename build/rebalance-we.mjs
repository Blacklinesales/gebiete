// Gebiete eines oder mehrerer Orte nach geschätzten Wohneinheiten (houses.json) ausgleichen.
// Aufruf aus dem Repo-Ordner: node build/rebalance-we.mjs write
import fs from 'node:fs';
import { partition, toUnits } from './partition.mjs';
const dirs = ['.', 'loechgau', 'sinsheim', 'neuenstadt', 'eberstadt', 'oedheim', 'neudenau', 'gundelsheim', 'hassmersheim'];
const write = process.argv[2] === 'write';
for (const d of dirs) {
  const ST = JSON.parse(fs.readFileSync(`${d}/data.json`, 'utf8'));
  const H = JSON.parse(fs.readFileSync(`${d}/houses.json`, 'utf8'));
  // Hinweis: houses.mjs schätzt die WE schon kalibriert – hier nur gewichten und neu aufteilen

  const we = ST.map(() => 0), cnt = ST.map(() => 0);
  H.forEach(h => { we[h[4]] += h[6]; cnt[h[4]]++; });
  ST.forEach((s, i) => { s.we = Math.max(1, we[i] + Math.max(0, s.a - cnt[i])); });
  const K = Math.max(...ST.map(s => s.t)); const total = ST.reduce((a, s) => a + s.we, 0);
  const U = toUnits(ST).map((u, i) => ({ ...u, w: ST[i].we }));
  const own = partition(U, K);
  ST.forEach((s, i) => s.t = own[i] + 1);
  H.forEach(h => h[3] = ST[h[4]].t);
  const sums = Array(K).fill(0), adr = Array(K).fill(0); ST.forEach(s => { sums[s.t - 1] += s.we; adr[s.t - 1] += s.a; });
  console.log(d.padEnd(13), 'K', K, 'WE gesamt', total, 'je Gebiet Ziel', Math.round(total / K), 'min', Math.min(...sums), 'max', Math.max(...sums), 'Tage', [...new Set(sums.map(x => Math.ceil(x / 200)))].sort().join('/'));
  if (write) { fs.writeFileSync(`${d}/data.json`, JSON.stringify(ST)); fs.writeFileSync(`${d}/houses.json`, JSON.stringify(H)); }
}
