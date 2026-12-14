// Automatischer Test der Team-App: läuft bei jeder Änderung auf GitHub (Workflow "App testen").
// Die Datenbank wird durch tests/stub.js ersetzt – es werden keine echten Daten gelesen oder geändert.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const stub = fs.readFileSync(path.join(root, 'tests/stub.js'), 'utf8');
const OUT = path.join(root, 'tests/out'); fs.mkdirSync(OUT, { recursive: true });
const CT = { '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json' };
const LOCAL_LEAFLET = process.env.LEAFLET_DIR; // lokal ohne Internet: Leaflet aus Ordner
let fails = 0;
const ok = (cond, text) => { console.log((cond ? '✓ ' : '✗ ') + text); if (!cond) fails++; };

async function open(browser, { uid = 'u-tl', mobile = false, seed = null } = {}) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e))); pg.on('dialog', d => d.accept());
  await pg.addInitScript(`window.__uid=${JSON.stringify(uid)};` + (seed ? `window.__seed=${JSON.stringify(seed)};` : ''));
  await pg.route('**/*', r => {
    const u = r.request().url();
    if (u.includes('supabase-js')) return r.fulfill({ body: stub, contentType: 'text/javascript' });
    if (/tile\.openstreetmap|fonts\.(googleapis|gstatic)|wa\.me|google\.com/.test(u)) return r.fulfill({ status: 404, body: '' });
    if (LOCAL_LEAFLET && u.includes('leaflet')) return r.fulfill({ body: fs.readFileSync(path.join(LOCAL_LEAFLET, u.endsWith('.js') ? 'leaflet.js' : 'leaflet.css')), contentType: u.endsWith('.js') ? 'text/javascript' : 'text/css' });
    if (u.startsWith('http://t/')) {
      const f = path.join(root, decodeURIComponent(u.slice(9).split('?')[0]));
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ body: fs.readFileSync(f), contentType: CT[path.extname(f)] || 'text/plain' });
      return r.fulfill({ status: 404, body: '' });
    }
    return r.continue();
  });
  await pg.goto('http://t/team/index.html'); await pg.waitForTimeout(1500);
  return { pg, errs, ctx };
}
async function circle(pg, fx, fy, rf) {
  await pg.evaluate(() => document.getElementById('kmap').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(400);
  const [x, y, w, h] = await pg.$eval('#kmap', e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  const cx = x + w * fx, cy = y + h * fy, r = Math.min(w, h) * rf;
  const pts = Array.from({ length: 31 }, (_, a) => [cx + r * Math.cos(a / 30 * 2 * Math.PI), cy + r * Math.sin(a / 30 * 2 * Math.PI)]);
  await pg.mouse.move(...pts[0]); await pg.mouse.down();
  for (const p of pts.slice(1)) await pg.mouse.move(p[0], p[1], { steps: 2 });
  await pg.mouse.up(); await pg.waitForTimeout(900);
}

const browser = await chromium.launch();
try {
  // Teamleiter am PC
  {
    const { pg, errs } = await open(browser);
    const tabs = await pg.$$eval('[data-tab]', bs => bs.map(b => b.dataset.tab));
    ok(tabs.join(',') === 'heute,plan,gebiete,mehr', 'Teamleiter hat 4 Reiter: ' + tabs.join(', '));
    for (const t of tabs) { await pg.click(`[data-tab="${t}"]`); await pg.waitForTimeout(1500); ok((await pg.$('#tm .skel')) === null, `Reiter ${t} ist fertig geladen`); }
    await pg.click('[data-tab="mehr"]'); await pg.waitForTimeout(600);
    for (const s of ['team', 'treff', 'sich']) { await pg.click(`[data-sub="${s}"]`); await pg.waitForTimeout(1200); ok((await pg.innerText('#tmx')).length > 20, `Mehr › ${s} zeigt Inhalt`); }
    await pg.click('[data-tab="gebiete"]'); await pg.waitForTimeout(2000);
    await pg.click('#ocur'); await pg.click('.otile[data-town="oedheim"]'); await pg.waitForTimeout(2500);
    await pg.click('#mx'); await pg.waitForTimeout(800); await circle(pg, .5, .5, .15);
    ok(/Straßen/.test(await pg.innerText('#ka')), 'Gebiet einkreisen zeigt Straßen und Wohnungen');
    await pg.selectOption('#pab', 'u-david'); await pg.click('#pago'); await pg.waitForTimeout(2000);
    ok(/vergeben und freigegeben/.test(await pg.innerText('#kmsg')), 'Gebiet vergeben und freigegeben');
    ok(!!(await pg.$('#kmsg a.wa')), 'WhatsApp-Knopf nach dem Vergeben');
    ok((await pg.$$('.glabel')).length === 1, 'Eingekreistes Gebiet auf der Karte beschriftet');
    await pg.screenshot({ path: path.join(OUT, 'tl-gebiete.png') });
    const db = await pg.evaluate(() => window.__db); fs.writeFileSync(path.join(OUT, 'db.json'), JSON.stringify(db));
    ok(errs.length === 0, 'Teamleiter am PC ohne Fehler' + (errs.length ? ': ' + errs.join(' | ') : ''));
  }
  // Teamleiter am Handy
  {
    const { pg, errs } = await open(browser, { mobile: true });
    ok(await pg.$eval('.tabs', e => getComputedStyle(e).position) === 'fixed', 'Handy: Leiste unten');
    await pg.click('[data-tab="plan"]'); await pg.waitForTimeout(1500);
    ok(await pg.isVisible('.dview'), 'Handy: Wochenplan als Tagesansicht');
    await pg.screenshot({ path: path.join(OUT, 'tl-handy-planen.png') });
    ok(errs.length === 0, 'Teamleiter am Handy ohne Fehler' + (errs.length ? ': ' + errs.join(' | ') : ''));
  }
  // Berater am Handy
  {
    const seed = JSON.parse(fs.readFileSync(path.join(OUT, 'db.json'), 'utf8'));
    const { pg, errs } = await open(browser, { uid: 'u-david', mobile: true, seed });
    await pg.waitForTimeout(1500);
    ok(!!(await pg.$('#hstart')), 'Berater sieht großen Startknopf');
    ok(await pg.isVisible('#hroute'), 'Berater sieht „Route zum Start“');
    ok((await pg.$$('[data-tab]')).length === 0, 'Berater hat keine Teamleiter-Reiter');
    await pg.click('#hstart'); await pg.waitForTimeout(2000);
    ok(!!(await pg.$('#mv')), 'Karte öffnet sich');
    ok((await pg.$('#mkmfh, #mhmfh')) === null, 'Berater sieht keine MFH/EFH-Knöpfe');
    await pg.screenshot({ path: path.join(OUT, 'berater-karte.png') });
    ok(errs.length === 0, 'Berater ohne Fehler' + (errs.length ? ': ' + errs.join(' | ') : ''));
  }
} finally { await browser.close(); }
console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen` : '\nAlle Prüfungen bestanden');
process.exit(fails ? 1 : 0);
