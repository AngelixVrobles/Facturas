const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '..');
const SP = process.env.PRUEBAS_TMP || path.join(require('os').tmpdir(), 'facturas-pruebas');
const OUT = path.join(SP, 'test-hora');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const file = path.join(ROOT, decodeURIComponent(u.pathname.replace(/^\/facturas\//, '')) || 'index.html');
  if (!u.pathname.startsWith('/facturas/') || !file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
const problems = [];
const check = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) problems.push(msg); };
const pdfText = (f) => execFileSync('pdftotext', ['-layout', f, '-']).toString();
const settle = (page, ms = 450) => page.waitForTimeout(ms);
const txt = async (page, sel) => ((await page.textContent(sel).catch(() => '')) || '').replace(/\s+/g, ' ').trim();
async function waitUntil(fn, ms = 20000, step = 250) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return v; await new Promise((r) => setTimeout(r, step)); } }
async function docs(page, coll) {
  return page.evaluate((c) => new Promise((r) => { const un = RT.db.collection(c).onSnapshot((s) => { un(); r(s.docs.map((d) => ({ id: d.id, ...d.data() }))); }); }), coll);
}
async function download(page, clickSel, name) {
  await page.click(clickSel);
  await page.waitForSelector('[data-act="ready-save"]', { timeout: 60000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="ready-save"]')]);
  const f = path.join(OUT, name);
  await dl.saveAs(f);
  await page.click('.sheet-h [data-act="sheet-close"]');
  return f;
}
const inv = async (page, id) => (await docs(page, 'invoices')).find((i) => i.id === id);
const segN = async (page, f) => Number(await page.textContent(`#f-seg [data-f="${f}"] .n`));
const BLANK = { es_factura: true, tipo_documento: 'factura', proveedor: '', rnc_proveedor: '', ncf: '', ncf_vence: '', fecha: '', itbis: '', total: '', total_corregido: '', tachados: [], cambio_de: '', condicion_pago: '', moneda: 'DOP', concepto: '', proyecto: '', rnc_cliente: '104595114', referencia: '', conduces: '', conduce_numero: '', material: '', cantidad: '', viajes: '' };
const answers = [];
const pad = (n) => String(n).padStart(2, '0');
const sheetTxt = (page) => txt(page, '.sheet');
const tab = (page, t) => page.evaluate((x) => document.querySelector(`.tabs [data-tab="${x}"]`).click(), t);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/facturas/`;
  const browser = await chromium.launch();
  // Con la hora de República Dominicana (UTC-4), como en los teléfonos de la obra.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'America/Santo_Domingo', locale: 'es-DO' });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to fetch|net::/.test(m.text())) problems.push('consola: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('error de página: ' + e.message));
  await page.goto(BASE);
  await page.waitForSelector('.empty h2');
  const I = await page.evaluate(async () => {
    const db = RT.db;
    await db.doc('settings/general').set({ company: 'SUCRE B. LANTIGUA CONSTRUCTORA, S.R.L.', companyRnc: '104595114', preparedBy: 'A. Robles' });
    const e = db.collection('projects').doc(); await e.set({ name: 'ENZO', createdAt: '2026-01-01T10:00:00.000Z' });
    const ord = async (x) => { const r = db.collection('orders').doc(); await r.set({ projectId: e.id, department: 'Obra', place: 'ENZO', requestedBy: 'Ing. Pérez', neededDate: '', notes: '', supplier: 'Ferretería Gama', status: 'enviada', items: [{ qty: 10, unit: 'Funda', desc: 'Cemento gris', price: null }], ...x }); return r.id; };
    // 10:35 a. m. en Santo Domingo son las 14:35 UTC; 8:10 a. m., las 12:10; y 1:05 p. m., las 17:05.
    const o1 = await ord({ number: 1, date: '2026-11-16', createdAt: '2026-11-16T14:35:00.000Z' });
    const o2 = await ord({ number: 2, date: '2026-11-14', createdAt: '2026-11-18T17:05:00.000Z' });
    const o3 = await ord({ number: 3, date: '2026-11-20' });
    const o4 = await ord({ number: 4, date: '2026-11-16', createdAt: '2026-11-16T12:10:00.000Z' });
    return { e: e.id, o1, o2, o3, o4 };
  });
  await page.reload();
  await page.waitForSelector('#f-list');
  await tab(page, 'ordenes');
  await page.waitForSelector('#o-list [data-act="open-order"]');
  await page.click('#o-seg [data-f="todas"]');
  await settle(page);
  const card = (id) => txt(page, `#o-list .ord[data-id="${id}"]`);
  const c1 = await card(I.o1), c2 = await card(I.o2), c3 = await card(I.o3);
  console.log('     tarjetas:', c1, '|', c2, '|', c3);
  check(/Cemento gris16 nov de 2026, 10:35 a\. m\. · /.test(c1), 'la tarjeta de la orden dice su fecha y la hora en que se hizo (16 nov de 2026, 10:35 a. m.)');
  check(/14 nov de 2026 · hecha el 18 nov de 2026, 1:05 p\. m\. · /.test(c2), 'si se hizo otro día que el de su fecha, dice también ese día');
  check(/20 nov de 2026/.test(c3) && !/[ap]\. m\.|hecha/.test(c3), 'la orden que no tiene la hora guardada sale solo con su fecha');
  await page.screenshot({ path: path.join(OUT, 'tarjetas.png') });

  // En la orden, debajo de la fecha.
  for (const [id, re, msg] of [[I.o1, /^Se hizo el 16 nov de 2026 a las 10:35 a\. m\.$/, 'la orden dice «Se hizo el 16 nov de 2026 a las 10:35 a. m.»'], [I.o2, /^Se hizo el 18 nov de 2026 a la 1:05 p\. m\.$/, 'y a la 1: «a la 1:05 p. m.»']]) {
    await page.click(`#o-list [data-act="open-order"][data-id="${id}"]`);
    await page.waitForSelector('#order-form');
    const made = await txt(page, '#o-made');
    console.log('     en la orden:', made);
    check(re.test(made), msg);
    await page.click('.sheet-h [data-act="sheet-close"]');
  }
  await page.click(`#o-list [data-act="open-order"][data-id="${I.o3}"]`);
  await page.waitForSelector('#order-form');
  check(!(await page.$('#o-made')), 'la que no tiene la hora guardada no inventa una');
  await page.click('.sheet-h [data-act="sheet-close"]');

  // En la computadora: la hora debajo de la fecha, y al ordenar por fecha también va por la hora.
  await page.setViewportSize({ width: 1280, height: 900 });
  await settle(page, 600);
  const tbl = await txt(page, '#o-list .ord-tbl');
  check(/16 nov de 2026\s*10:35 a\. m\./.test(tbl) && /14 nov de 2026\s*hecha el 18 nov de 2026, 1:05 p\. m\./.test(tbl), 'en la tabla de la computadora, la hora sale debajo de la fecha');
  const rowIds = () => page.evaluate(() => [...document.querySelectorAll('#o-list .ord-tbl tbody tr[data-id]')].map((tr) => tr.dataset.id));
  await page.click('#o-list .ord-tbl [data-act="sort"][data-k="date"]');
  await settle(page);
  const ids = await rowIds();
  check(ids.join() === [I.o3, I.o1, I.o4, I.o2].join(), 'al ordenar por fecha, las del mismo día van por la hora (la de 10:35 antes que la de 8:10)');
  await page.screenshot({ path: path.join(OUT, 'tabla.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, 600);

  // Una orden nueva guarda la hora en que se hizo.
  await page.click('#o-new');
  await page.waitForSelector('#order-form');
  await page.selectOption('#o-proj', I.e);
  await page.fill('#o-sup', 'Ferretería Gama');
  await page.locator('#o-items [data-row] [data-f="qty"]').first().fill('5');
  await page.locator('#o-items [data-row] [data-f="desc"]').first().fill('Varilla 3/8');
  await page.click('#order-form button[type="submit"]');
  await page.waitForSelector('#order-form', { state: 'detached' });
  const o5 = await waitUntil(async () => (await docs(page, 'orders')).find((o) => Number(o.number) === 5), 5000);
  check(!!o5 && !Number.isNaN(Date.parse(o5.createdAt)), 'la orden nueva guarda la hora en que se hizo');
  await waitUntil(async () => (await page.$(`#o-list .ord[data-id="${o5.id}"]`)) !== null, 5000);
  const c5 = await card(o5.id);
  check(/\d+ \w+ de \d{4}, \d{1,2}:\d{2} [ap]\. m\./.test(c5), 'y su tarjeta ya sale con la hora (' + c5.slice(0, 60) + ')');

  console.log('problemas:', problems.length ? problems : 'ninguno');
  await browser.close();
  server.close();
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); console.log('problemas:', problems); process.exit(1); });
