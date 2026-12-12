// Las ventanas (hojas y visor) para el teclado y el lector de pantalla: dicen su nombre, el foco entra al abrirlas
// (también en el teléfono), con Tab no se sale a la pantalla de atrás y al cerrarlas el foco vuelve a lo que las abrió.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '..');
const SP = process.env.PRUEBAS_TMP || path.join(require('os').tmpdir(), 'facturas-pruebas');
const OUT = path.join(SP, 'test-ventanas');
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
const problems = [];
const check = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) problems.push(msg); };
const settle = (page, ms = 350) => page.waitForTimeout(ms);
// Lo que tiene el foco: si está en la hoja, en el visor o detrás.
const active = (page) => page.evaluate(() => {
  const e = document.activeElement;
  if (!e) return {};
  return { id: e.id, tag: e.tagName, cls: String(e.className || ''), act: (e.dataset && e.dataset.act) || '', did: (e.dataset && e.dataset.id) || '', inSheet: !!e.closest('#sheet-root'), inViewer: !!e.closest('#viewer') };
});
// El nombre que dice el lector de pantalla al abrir la ventana (por aria-labelledby).
const dialog = (page, sel) => page.evaluate((s) => {
  const d = document.querySelector(s);
  if (!d) return {};
  const t = document.getElementById(d.getAttribute('aria-labelledby') || '');
  return { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), name: t ? t.textContent.replace(/\s+/g, ' ').trim() : '' };
}, sel);
// Lo de atrás: el encabezado, la pantalla, el botón de agregar, las pestañas y la barra de lo marcado.
const back = (page) => page.evaluate(() => ['body > .top', '#main', '#fab', 'body > .tabs', '#sel-bar'].map((s) => !!document.querySelector(s).inert));
const allTrue = (l) => l.every(Boolean), noneTrue = (l) => !l.some(Boolean);
// Pulsa Tab (o Mayús+Tab) varias veces y cuenta cuántas veces el foco cayó fuera de la ventana.
async function tabs(page, n, inside, shift) {
  let out = 0, seen = new Set();
  for (let k = 0; k < n; k++) {
    await page.keyboard.press(shift ? 'Shift+Tab' : 'Tab');
    const a = await page.evaluate((sel) => { const e = document.activeElement; return { out: !!e && !/^(BODY|HTML)$/.test(e.tagName) && !e.closest(sel), key: e ? e.tagName + '#' + e.id + '.' + ((e.dataset && e.dataset.act) || '') + (e.getAttribute('name') || '') : '' }; }, inside);
    if (a.out) out++;
    seen.add(a.key);
  }
  return { out, distintos: seen.size };
}
const center = (page, sel) => page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/facturas/`;
  const browser = await chromium.launch();
  const mk = async (name, phone) => {
    const ctx = await browser.newContext({ ...(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }), timezoneId: 'America/Santo_Domingo', locale: 'es-DO' });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to fetch|net::|Failed to load resource/.test(m.text())) problems.push(name + ' consola: ' + m.text()); });
    page.on('pageerror', (e) => problems.push(name + ' error de página: ' + e.message));
    await page.goto(BASE);
    await page.waitForSelector('.empty h2');
    // Datos inventados: una obra y dos facturas, una con su foto.
    const I = await page.evaluate(async () => {
      const db = RT.db;
      const p = db.collection('projects').doc(); await p.set({ name: 'Obra de prueba', createdAt: '2026-12-01T10:00:00.000Z' });
      const png = await new Promise((r) => { const c = document.createElement('canvas'); c.width = 60; c.height = 80; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 60, 80); x.fillStyle = '#000'; x.fillText('FACTURA', 5, 20); c.toBlob(r, 'image/png'); });
      const img = await RT.assets.upload(png, { type: 'image/png' });
      const base = { projectId: p.id, concept: '', ref: '', buyerRnc: '', notInvoice: false, noOrder: true, fileId: null, ai: 'off', currency: 'DOP', itbis: 0 };
      const add = async (x) => { const r = db.collection('invoices').doc(); await r.set({ ...base, ...x }); return r.id; };
      const foto = await add({ supplier: 'Ferretería Las Palmas', rnc: '131000101', number: 'B0100000101', date: '2026-12-01', amount: 2500, fileId: img.id, fileType: 'image/png', thumbId: null, pages: 1, createdAt: '2026-12-01T14:00:00.000Z' });
      const sola = await add({ supplier: 'Bloques del Este', rnc: '131000102', number: 'B0100000102', date: '2026-12-02', amount: 1800, createdAt: '2026-12-02T14:00:00.000Z' });
      return { p: p.id, foto, sola };
    });
    await page.reload();
    await page.waitForSelector('#f-list [data-act="open-inv"]');
    await page.click('[data-act="backup-later"]', { timeout: 1500 }).catch(() => {});
    await settle(page);
    return { page, I };
  };

  // ---------- teléfono ----------
  const { page: t, I } = await mk('teléfono', true);
  const card = (id) => `#f-list [data-act="open-inv"][data-id="${id}"]`;
  check(noneTrue(await back(t)), 'sin ventanas abiertas, la pantalla se puede usar toda');
  await center(t, card(I.sola));
  await t.tap(card(I.sola));
  await t.waitForSelector('#inv-form');
  await settle(t);
  let d = await dialog(t, '#sheet-root .sheet'), ae = await active(t);
  check(d.role === 'dialog' && d.modal === 'true' && d.name === 'Factura', `la hoja de la factura dice su nombre al lector de pantalla («${d.name}»)`);
  check(await t.getByRole('dialog', { name: 'Factura' }).count() === 1, 'y se encuentra como «diálogo Factura»');
  check(ae.inSheet && /\bsheet\b/.test(ae.cls), 'en el teléfono el foco entra a la hoja al abrirla');
  check(allTrue(await back(t)), 'lo de atrás (encabezado, pantalla, botón de agregar, pestañas) queda bloqueado');
  check(!(await t.evaluate(() => !!document.querySelector('#toast').closest('[inert]'))), 'el aviso de abajo (con su «Deshacer») sigue funcionando');
  let r = await tabs(t, 40, '#sheet-root');
  check(r.out === 0 && r.distintos > 5, `con Tab el foco no sale de la hoja (${r.out} de 40 fuera, ${r.distintos} lugares distintos)`);
  await t.tap('.sheet-h [data-act="sheet-close"]');
  await t.waitForSelector('#sheet-root', { state: 'hidden' });
  ae = await active(t);
  check(noneTrue(await back(t)), 'al cerrarla, la pantalla se puede usar otra vez');
  check(ae.act === 'open-inv' && ae.did === I.sola, `y el foco vuelve a la factura que la abrió (${ae.act} ${ae.did === I.sola ? 'la misma' : ae.did})`);

  // Si se estaba escribiendo en la búsqueda, al cerrar no se vuelve a ella: abriría el teclado del teléfono.
  await t.focus('#f-search');
  await t.evaluate((s) => document.querySelector(s).click(), card(I.sola));
  await t.waitForSelector('#inv-form');
  await settle(t, 250);
  ae = await active(t);
  check(ae.inSheet, 'abierta desde la búsqueda, el foco también entra a la hoja');
  await t.evaluate(() => document.querySelector('.sheet-h [data-act="sheet-close"]').click());
  await t.waitForSelector('#sheet-root', { state: 'hidden' });
  ae = await active(t);
  check(ae.id !== 'f-search', 'al cerrarla no se vuelve a la búsqueda (no sale el teclado)');

  // El menú «Más» también es una ventana con nombre.
  await t.tap('[data-act="more-menu"]');
  await t.waitForSelector('#sheet-root:not([hidden]) .sheet');
  await settle(t, 250);
  d = await dialog(t, '#sheet-root .sheet');
  ae = await active(t);
  check(d.name === 'Más' && ae.inSheet, `el menú «Más» dice su nombre y recibe el foco («${d.name}»)`);
  await t.tap('.sheet-h [data-act="sheet-close"]');
  await t.waitForSelector('#sheet-root', { state: 'hidden' });
  ae = await active(t);
  check(ae.act === 'more-menu', 'al cerrarlo, el foco vuelve a «Más»');

  // El visor de la foto: encima de la hoja, con su nombre, el foco adentro y la hoja de atrás bloqueada.
  await center(t, card(I.foto));
  await t.tap(card(I.foto));
  await t.waitForSelector('#inv-form [data-act="inv-view"]');
  await center(t, '#inv-form [data-act="inv-view"]');
  await t.tap('#inv-form [data-act="inv-view"]');
  await t.waitForSelector('#viewer:not([hidden])');
  await settle(t);
  d = await dialog(t, '#viewer');
  ae = await active(t);
  check(d.role === 'dialog' && d.modal === 'true' && d.name === 'Ferretería Las Palmas', `el visor dice el nombre del archivo («${d.name}»)`);
  check(ae.inViewer, 'el foco entra al visor');
  check(await t.evaluate(() => document.querySelector('#sheet-root').inert) && allTrue(await back(t)), 'la hoja y la pantalla de atrás quedan bloqueadas mientras se ve la foto');
  r = await tabs(t, 12, '#viewer');
  check(r.out === 0, `con Tab el foco no sale del visor (${r.out} de 12 fuera)`);
  await t.tap('#viewer [data-act="viewer-close"]');
  await t.waitForSelector('#viewer', { state: 'hidden' });
  ae = await active(t);
  check(!(await t.evaluate(() => document.querySelector('#sheet-root').inert)) && allTrue(await back(t)), 'al cerrar el visor, la hoja se puede usar otra vez y lo de atrás sigue bloqueado');
  check(ae.act === 'inv-view', 'y el foco vuelve a la foto de la factura');
  await t.screenshot({ path: path.join(OUT, 'telefono.png') });
  await t.tap('.sheet-h [data-act="sheet-close"]');
  await t.waitForSelector('#sheet-root', { state: 'hidden' });

  // ---------- computadora ----------
  const { page: c, I: J } = await mk('computadora', false);
  await c.focus(`#f-list .row-btn[data-id="${J.sola}"]`);
  await c.keyboard.press('Enter');
  await c.waitForSelector('#inv-form');
  await settle(c);
  d = await dialog(c, '#sheet-root .sheet');
  ae = await active(c);
  check(d.name === 'Factura' && ae.inSheet, 'en la computadora el panel dice su nombre y recibe el foco');
  r = await tabs(c, 80, '#sheet-root');
  check(r.out === 0 && r.distintos > 8, `con Tab el foco no sale del panel (${r.out} de 80 fuera)`);
  r = await tabs(c, 40, '#sheet-root', true);
  check(r.out === 0, `con Mayús+Tab tampoco (${r.out} de 40 fuera)`);
  await c.keyboard.press('Escape');
  await c.waitForSelector('#sheet-root', { state: 'hidden' });
  ae = await active(c);
  check(ae.act === 'open-inv' && ae.did === J.sola && noneTrue(await back(c)), 'Esc lo cierra, la pantalla se puede usar y el foco vuelve a la fila');

  // Otra hoja: la orden de compra nueva.
  await c.evaluate(() => document.querySelector('.tabs [data-tab="ordenes"]').click());
  await c.waitForSelector('#o-new');
  await c.focus('#o-new');
  await c.keyboard.press('Enter');
  await c.waitForSelector('#order-form');
  await settle(c);
  d = await dialog(c, '#sheet-root .sheet');
  ae = await active(c);
  check(d.name === 'Nueva orden de compra' && ae.inSheet, `la orden nueva dice su nombre («${d.name}») y recibe el foco`);
  r = await tabs(c, 60, '#sheet-root');
  check(r.out === 0, `con Tab el foco no sale de la orden (${r.out} de 60 fuera)`);
  await c.keyboard.press('Escape');
  await c.waitForSelector('#sheet-root', { state: 'hidden' });
  ae = await active(c);
  check(ae.id === 'o-new', 'Esc la cierra y el foco vuelve a «Nueva orden»');
  await c.screenshot({ path: path.join(OUT, 'computadora.png') });

  console.log('problemas:', problems.length ? problems : 'ninguno');
  await browser.close();
  server.close();
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); console.log('problemas:', problems); process.exit(1); });
