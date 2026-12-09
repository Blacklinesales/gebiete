// Treffpunkte für den Teamleiter: Bäckereien (Sitzplätze innen + Parkplatz) und Supermärkte (kostenlose Parkplätze)
// Quelle: OpenStreetMap (Overpass). Ergebnis: poi.json
// Aufruf: node build/poi.mjs   (ONLY=ort1,ort2 für einzelne Orte)
import fs from 'node:fs';

const T = JSON.parse(fs.readFileSync('team/daten.js', 'utf8').match(/window.TOWNS=(\{.*\});/)[1]);
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const out = fs.existsSync('poi.json') ? JSON.parse(fs.readFileSync('poi.json', 'utf8')) : {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EP = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];

async function overpass(q) {
  for (let round = 0; round < 3; round++) for (const ep of EP) {
    try {
      const r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'blackline-gebiete/1.0' }, body: 'data=' + encodeURIComponent(q) });
      if (r.ok) { const j = await r.json(); if (j && j.elements) return j.elements; }
      console.log('  ', ep, r.status);
    } catch (e) { console.log('  ', ep, e.message); }
    await sleep(3000);
  }
  return null;
}

const dist = (a, b) => { const k = Math.cos(a[0] * Math.PI / 180) * 111320; return Math.hypot((a[0] - b[0]) * 110540, (a[1] - b[1]) * k); };
const pos = e => e.lat !== undefined ? [e.lat, e.lon] : e.center ? [e.center.lat, e.center.lon] : null;

for (const [k, t] of Object.entries(T)) {
  if (only && !only.includes(k)) continue;
  const dir = k === 'boennigheim' ? '.' : k;
  const ST = JSON.parse(fs.readFileSync(`${dir}/data.json`, 'utf8'));
  let s = 90, n = -90, w = 180, e = -180;
  for (const u of ST) for (const p of [u.c, ...u.l.flat()]) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
  const bb = [s - 0.004, w - 0.006, n + 0.004, e + 0.006].map(v => v.toFixed(5)).join(',');
  console.log('==', t.name, bb);
  const q = `[out:json][timeout:180][bbox:${bb}];
(nwr["shop"~"^(bakery|pastry|supermarket)$"];nwr["amenity"="cafe"]["cuisine"~"bakery|cake",i];)->.p;
.p out center tags;
nwr(around.p:160)["amenity"="parking"];out center tags;
nwr(around.p:60)["addr:housenumber"];out center tags;`;
  const els = await overpass(q);
  if (!els) { console.log('  Overpass nicht erreichbar, übersprungen'); continue; }
  const P = [], park = [], adr = [];
  for (const el of els) {
    const tg = el.tags || {}, p = pos(el); if (!p) continue;
    if (tg.amenity === 'parking') park.push({ p, tg });
    else if (tg.shop === 'supermarket' || ((tg.shop === 'bakery' || tg.shop === 'pastry' || (tg.amenity === 'cafe' && (/bakery/i.test(tg.cuisine || '') || /b[äa]ck|konditor/i.test(tg.name || '')))) && !/shisha|schokolad|klinik|krankenhaus|tankstelle|aral|shell/i.test((tg.name || '') + ' ' + (tg.cuisine || '')))) P.push({ p, tg, id: el.type + el.id });
    if (tg['addr:housenumber'] && tg['addr:street']) adr.push({ p, tg });
  }
  const seen = new Set();
  const items = [];
  for (const x of P) {
    if (seen.has(x.id)) continue; seen.add(x.id);
    const tg = x.tg;
    const name = tg.name || tg.brand || (tg.shop === 'supermarket' ? 'Supermarkt' : 'Bäckerei');
    // Adresse: eigene Tags, sonst nächste Hausnummer bis 60 m
    let a = tg['addr:street'] ? tg : null;
    if (!a) { let bd = 60; for (const q of adr) { const d = dist(x.p, q.p); if (d < bd) { bd = d; a = q.tg; } } }
    const strasse = a ? `${a['addr:street']} ${a['addr:housenumber'] || ''}`.trim() : '';
    const ort = a ? `${a['addr:postcode'] || ''} ${a['addr:city'] || t.name}`.trim() : t.name;
    // Parkplatz: nächster öffentlich oder für Kunden nutzbarer Parkplatz bis 160 m
    let pk = null;
    for (const q of park) {
      const acc = q.tg.access || 'yes'; if (/^(private|no|permit|residents)$/.test(acc)) continue;
      const d = dist(x.p, q.p); if (d > 160) continue;
      const frei = q.tg.fee === 'no' ? true : q.tg.fee === 'yes' ? false : null;
      const sc = (frei === true ? 2 : frei === null ? 1 : 0) - d / 160;
      if (!pk || sc > pk.sc) pk = { d: Math.round(d), frei, kunden: acc === 'customers', plaetze: +q.tg.capacity || null, sc };
    }
    if (tg.parking || tg['parking:fee']) { const frei = tg['parking:fee'] === 'no' || tg['parking:fee'] === undefined ? true : null; if (!pk || pk.d > 20) pk = { d: 0, frei, kunden: true, plaetze: null, sc: 2 }; }
    const bakery = tg.shop !== 'supermarket';
    let sitz = null;
    if (tg.indoor_seating === 'yes' || tg.seats || tg.amenity === 'cafe' || /caf[eé]/i.test(tg.cuisine || '') || /caf[eé]/i.test(name)) sitz = true;
    if (tg.indoor_seating === 'no') sitz = false;
    const it = { n: name, s: strasse, o: ort, lat: +x.p[0].toFixed(6), lon: +x.p[1].toFixed(6), typ: bakery ? 'b' : 'm', sitz, aussen: tg.outdoor_seating === 'yes' || null, park: pk ? { d: pk.d, frei: pk.frei, kunden: pk.kunden, plaetze: pk.plaetze } : null, oh: tg.opening_hours || null, web: tg.website || tg['contact:website'] || null, tel: tg.phone || tg['contact:phone'] || null, kette: !!tg.brand };
    // Bewertung für die Reihenfolge
    if (bakery) it.score = (sitz === true ? 4 : sitz === false ? -4 : 0) + (pk ? (pk.d <= 60 ? 2.5 : 1.5) + (pk.frei === true ? 1.5 : pk.frei === false ? -1.5 : 0) : -1) + (tg.opening_hours ? 0.5 : 0) + (tg.outdoor_seating === 'yes' ? 0.3 : 0) + (strasse ? 0.3 : -0.5);
    else it.score = (pk ? (pk.frei === true ? 3 : pk.frei === null ? 1.5 : -3) + (pk.kunden ? 1 : 0) + (pk.d <= 60 ? 1 : 0) + (pk.plaetze ? Math.min(1, pk.plaetze / 80) : 0) : -5) + (strasse ? 0.3 : -0.5);
    it.score = +it.score.toFixed(2);
    items.push(it);
  }
  // doppelte (gleicher Name, < 40 m) zusammenfassen
  const uniq = [];
  for (const it of items.sort((a, b) => b.score - a.score)) if (!uniq.some(u => u.n === it.n && dist([u.lat, u.lon], [it.lat, it.lon]) < 40)) uniq.push(it);
  const b = uniq.filter(x => x.typ === 'b').slice(0, 12), m = uniq.filter(x => x.typ === 'm' && x.park && x.park.frei !== false).slice(0, 15);
  out[k] = { b, m, stand: new Date().toISOString().slice(0, 10) };
  console.log(`  Bäcker ${uniq.filter(x => x.typ === 'b').length} (mit Sitzplätzen ${uniq.filter(x => x.typ === 'b' && x.sitz).length}), Supermärkte ${uniq.filter(x => x.typ === 'm').length} (mit Parkplatz ${m.length})`);
  fs.writeFileSync('poi.json', JSON.stringify(out));
  await sleep(2500);
}
fs.writeFileSync('poi.json', JSON.stringify(out));
