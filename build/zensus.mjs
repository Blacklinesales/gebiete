// Zensus 2022 (Statistisches Bundesamt), 100-m-Gitter: Gebäude nach Anzahl der Wohnungen und Wohnungen nach Gebäudetyp.
// Lädt die Zip-Dateien, schneidet sie auf die Orte der App zu und speichert zensus/zellen.json.
// Gitter: ETRS89-LAEA (EPSG:3035), Zellmittelpunkte x_mp_100m / y_mp_100m.
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const SRC = {
  geb: 'https://www.destatis.de/static/DE/zensus/gitterdaten/Gebaeude_nach_Anzahl_der_Wohnungen_im_Gebaeude.zip',
  whg: 'https://www.destatis.de/static/DE/zensus/gitterdaten/Wohnungen_nach_Gebaeudetyp_Groesse.zip',
};

// lat/lon (Grad) -> EPSG:3035
export function laea(lat, lon) {
  const a = 6378137, e2 = 0.0066943800229, e = Math.sqrt(e2), r = Math.PI / 180;
  const q = p => { const s = Math.sin(p); return (1 - e2) * (s / (1 - e2 * s * s) - (1 / (2 * e)) * Math.log((1 - e * s) / (1 + e * s))); };
  const p0 = 52 * r, l0 = 10 * r, qp = q(Math.PI / 2), b0 = Math.asin(q(p0) / qp), Rq = a * Math.sqrt(qp / 2);
  const D = a * (Math.cos(p0) / Math.sqrt(1 - e2 * Math.sin(p0) ** 2)) / (Rq * Math.cos(b0));
  const p = lat * r, l = lon * r, b = Math.asin(q(p) / qp);
  const B = Rq * Math.sqrt(2 / (1 + Math.sin(b0) * Math.sin(b) + Math.cos(b0) * Math.cos(b) * Math.cos(l - l0)));
  return [4321000 + B * D * Math.cos(b) * Math.sin(l - l0), 3210000 + (B / D) * (Math.cos(b0) * Math.sin(b) - Math.sin(b0) * Math.cos(b) * Math.cos(l - l0))];
}

if ((process.argv[1] || '').endsWith('zensus.mjs')) {
  const T = JSON.parse(fs.readFileSync('team/daten.js', 'utf8').match(/window.TOWNS=(\{.*\});/)[1]);
  const boxes = [];
  for (const k of Object.keys(T)) {
    const dir = k === 'boennigheim' ? '.' : k;
    const ST = JSON.parse(fs.readFileSync(`${dir}/data.json`, 'utf8'));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const u of ST) for (const p of [u.c, ...u.l.flat()]) { const [x, y] = laea(p[0], p[1]); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    boxes.push([k, x0 - 300, y0 - 300, x1 + 300, y1 + 300]);
  }
  fs.mkdirSync('zensus', { recursive: true });
  const out = { quelle: 'Zensus 2022, Statistisches Bundesamt (Destatis), Datenlizenz Deutschland – Namensnennung – Version 2.0', spalten: {}, zellen: {} };
  for (const [key, url] of Object.entries(SRC)) {
    console.log('== lade', url);
    execSync(`curl -sSL --fail -o /tmp/${key}.zip "${url}"`, { stdio: 'inherit' });
    execSync(`rm -rf /tmp/${key} && mkdir -p /tmp/${key} && unzip -oq /tmp/${key}.zip -d /tmp/${key}`, { stdio: 'inherit' });
    const files = execSync(`find /tmp/${key} -type f`).toString().trim().split('\n');
    console.log(files.join('\n'));
    const f = files.find(x => /100m/i.test(x) && /\.csv$/i.test(x));
    if (!f) { console.log('keine 100m-CSV gefunden'); continue; }
    const lines = fs.readFileSync(f, 'latin1').split(/\r?\n/);
    const sep = lines[0].includes(';') ? ';' : ',';
    const head = lines[0].split(sep).map(s => s.replace(/"/g, '').trim());
    console.log('Spalten:', head.join(' | '));
    console.log('Beispiel:', lines[1]);
    const ix = head.findIndex(h => /^x_mp/i.test(h)), iy = head.findIndex(h => /^y_mp/i.test(h));
    out.spalten[key] = head.filter((h, j) => j !== ix && j !== iy && !/GITTER/i.test(h));
    let n = 0;
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue;
      const c = lines[i].split(sep).map(s => s.replace(/"/g, '').trim());
      const x = +c[ix], y = +c[iy];
      const b = boxes.find(b => x >= b[1] && x <= b[3] && y >= b[2] && y <= b[4]);
      if (!b) continue;
      const id = x + '_' + y;
      (out.zellen[id] = out.zellen[id] || {})[key] = c.filter((_, j) => j !== ix && j !== iy && !/GITTER/i.test(head[j]));
      n++;
    }
    console.log(key, 'Zellen in den Orten:', n);
  }
  fs.writeFileSync('zensus/zellen.json', JSON.stringify(out));
}
