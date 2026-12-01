const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '..');
const SP = process.env.PRUEBAS_TMP || path.join(require('os').tmpdir(), 'facturas-pruebas');
const OUT = path.join(SP, 'test-meses');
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
const ymOff = (k) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + k); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const CUR = ymOff(0), PREV = ymOff(-1), PREV2 = ymOff(-2);
const NAME = (ym) => { const t = new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric' }).format(new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1, 1)); return t.charAt(0).toUpperCase() + t.slice(1); };
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })();

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/facturas/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to fetch|net::/.test(m.text())) problems.push('consola: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('error de página: ' + e.message));
  await page.goto(BASE);
  await page.waitForSelector('.empty h2');
  const I = await page.evaluate(async (d) => {
    const db = RT.db;
    await db.doc('settings/general').set({ company: 'SUCRE B. LANTIGUA CONSTRUCTORA, S.R.L.', companyRnc: '104595114', preparedBy: 'A. Robles' });
    const e = db.collection('projects').doc(); await e.set({ name: 'ENZO', createdAt: '2026-01-01T10:00:00.000Z' });
    const ord = async (x) => { const r = db.collection('orders').doc(); await r.set({ projectId: e.id, department: 'Obra', place: 'ENZO', requestedBy: 'Ing. Pérez', neededDate: '', notes: '', items: [{ qty: 10, unit: 'Funda', desc: 'Cemento gris', price: null }], createdAt: '2026-01-02T10:00:00.000Z', ...x }); return r.id; };
    const add = async (x) => { const r = db.collection('invoices').doc(); await r.set({ projectId: e.id, rnc: '', concept: 'Materiales', ref: '', buyerRnc: '104595114', notInvoice: false, fileId: null, ai: 'off', currency: 'DOP', itbis: 0, createdAt: '2026-01-03T10:00:00.000Z', ...x }); return r.id; };
    const o1 = await ord({ number: 1, date: d.p2 + '-10', supplier: 'Ferretería Gama', status: 'autorizada' });
    const o2 = await ord({ number: 2, date: d.p1 + '-05', supplier: 'Ferretería Gama', status: 'autorizada' });
    const o3 = await ord({ number: 3, date: d.p1 + '-10', supplier: 'Ferretería Gama', status: 'autorizada' });
    const o4 = await ord({ number: 4, date: d.p1 + '-20', supplier: 'Ferretería Ochoa', status: 'borrador' });
    const o5 = await ord({ number: 5, date: d.c + '-01', supplier: 'Bloques del Norte', status: 'enviada' });
    const i1 = await add({ supplier: 'Ferretería Gama', number: 'B0100000101', date: d.p2 + '-12', amount: 1000, orderId: o1 });
    const i2 = await add({ supplier: 'Ferretería Ochoa', number: 'B0100000202', date: d.p2 + '-20', amount: 2000 });
    const i3 = await add({ supplier: 'Ferretería Gama', number: 'B0100000303', date: d.p1 + '-07', amount: 3000, orderId: o2 });
    const i4 = await add({ supplier: 'Ferretería Ochoa', number: 'B0100000404', date: d.p1 + '-25', amount: 4000 });
    const i5 = await add({ supplier: 'Materiales Duarte', number: 'B0100000505', date: d.c + '-01', amount: 5000 });
    return { e: e.id, o1, o2, o3, o4, o5, i1, i2, i3, i4, i5 };
  }, { c: CUR, p1: PREV, p2: PREV2 });
  await page.reload();
  await page.waitForSelector('#f-list .month');
  await page.click('#f-seg [data-f="todas"]');
  await settle(page);
  const months = () => page.evaluate(() => [...document.querySelectorAll('#f-list .month')].map((s) => [s.dataset.m, s.classList.contains('closed'), [...s.querySelector('.month-h').children].map((c) => c.textContent.trim()).join(' '), s.querySelectorAll('[data-act="open-inv"]').length > 0]));
  let ms = await months();
  console.log('     meses:', JSON.stringify(ms.map((x) => x[2])));
  check(ms.map((x) => x[0]).join() === [CUR, PREV, PREV2].join() && ms.every((x) => !x[1] && x[3]), 'Facturas sale dividida por mes, el más nuevo arriba (diciembre, noviembre, octubre)');
  check(new RegExp(`^${NAME(CUR)} Este mes 1 factura · RD\\$ ?5,000\\.00 Entregar$`).test(ms[0][2]) && new RegExp(`^${NAME(PREV)} Por entregar 2 facturas · RD\\$ ?7,000\\.00 Entregar$`).test(ms[1][2]), 'cada mes dice cuántas facturas, cuánto suman y si está por entregar');
  await page.screenshot({ path: path.join(OUT, 'facturas-por-mes.png') });
  let todo = await txt(page, '#todo');
  console.log('     para hacer:', todo.slice(0, 260));
  check(new RegExp(`2\\s*2 meses sin entregar \\(de ${NAME(PREV2).toLowerCase()} a ${NAME(PREV).toLowerCase()}\\)\\s*Entregar`).test(todo), '«Para hacer» avisa los meses pasados sin entregar');
  if (!/órdenes por firmar/.test(todo)) { await page.click('[data-act="todo-all"]').catch(() => {}); todo = await txt(page, '#todo'); }
  check(/3\s*3 facturas sin orden de compra/.test(todo) && /3\s*3 órdenes sin factura: te faltan esas facturas/.test(todo) && /2\s*2 órdenes por firmar/.test(todo), 'antes de entregar: 3 facturas sin orden, 3 órdenes sin factura y 2 por firmar');

  // Entregar noviembre (y octubre, que tampoco se había marcado).
  await page.click('#todo [data-act="ent-open"]');
  await page.waitForSelector('#ent-form');
  const st = await sheetTxt(page);
  console.log('     entrega:', st.slice(0, 420));
  check(new RegExp(`Entregar ${NAME(PREV).toLowerCase()}`).test(st) && /Se entregan 3 órdenes de compra y 2 facturas\s*RD\$ ?7,000\.00/.test(st), 'la hoja dice qué se entrega: 3 órdenes y 2 facturas de noviembre');
  check(/2 órdenes sin factura\s*OC-0003 · Ferretería Gama · ENZO\s*OC-0004 · Ferretería Ochoa · ENZO/.test(st) && /1 factura sin orden de compra\s*B0100000404 · Ferretería Ochoa · RD\$ ?4,000\.00/.test(st) && /1 orden sin firmar\s*OC-0004/.test(st), 'y lo que se entrega sin completar (órdenes sin factura, facturas sin orden, sin firmar)');
  check(await page.isChecked('#ent-before') && new RegExp(`Marcar también como entregado ${NAME(PREV2).toLowerCase()}`).test(st), 'ofrece marcar también octubre, que sigue sin marcar');
  await page.fill('#ent-to', 'Contabilidad');
  await settle(page, 700);
  await page.screenshot({ path: path.join(OUT, 'entregar.png') });
  await page.click('#ent-save');
  await page.waitForSelector('#ent-form', { state: 'detached' });
  const ents = await waitUntil(async () => { const x = await docs(page, 'entregas'); return x.length === 2 ? x : null; }, 5000);
  const eNov = ents && ents.find((x) => x.month === PREV), eOct = ents && ents.find((x) => x.month === PREV2);
  check(!!eNov && !!eOct && eNov.to === 'Contabilidad' && eNov.date === today && eNov.orderIds.length === 3 && eNov.invoiceIds.length === 2 && eNov.left.sinFactura.length === 2 && eNov.left.sinOrden.length === 1 && eOct.invoiceIds.length === 2 && eOct.orderIds.length === 1, 'quedan guardadas las dos entregas, con lo que llevó cada una');
  await settle(page, 600);
  todo = await txt(page, '#todo');
  if (!/por firmar|sin orden/.test(todo)) { await page.click('[data-act="todo-all"]').catch(() => {}); todo = await txt(page, '#todo'); }
  console.log('     después:', todo.slice(0, 260));
  check(!/meses sin entregar|sin entregar:/.test(todo) && /1\s*1 factura sin orden de compra/.test(todo) && /1\s*1 orden sin factura: te falta esa factura/.test(todo) && /1\s*1 orden por firmar/.test(todo), 'después de entregar solo queda lo de diciembre: 1 factura sin orden, 1 orden sin factura y 1 por firmar');
  ms = await months();
  check(ms.map((x) => x[0]).join() === [CUR, PREV, PREV2].join() && !ms[0][1] && ms[1][1] && ms[2][1] && !ms[1][3] && !ms[2][3], 'los meses entregados quedan recogidos');
  check(new RegExp(`^${NAME(PREV)} Entregado el \\d+ \\w+ 2 facturas · RD\\$ ?7,000\\.00 Ver$`).test(ms[1][2]), 'y dicen cuándo se entregaron, con «Ver»');
  await page.click(`#f-list .month[data-m="${PREV}"] [data-act="month-toggle"]`);
  await settle(page);
  ms = await months();
  const i4card = await txt(page, `#f-list [data-act="open-inv"][data-id="${I.i4}"]`);
  check(ms[1][3] && /Le falta: mandarla a la digitadora · pagarla/.test(i4card) && !/orden de compra/.test(i4card), '«Ver» lo abre; la factura que se entregó sin orden ya no dice que le falta la orden (sigue por pagar)');
  await page.screenshot({ path: path.join(OUT, 'mes-entregado.png') });
  await page.click(`#f-list [data-act="open-inv"][data-id="${I.i4}"]`);
  await page.waitForSelector('#inv-form');
  const it = await sheetTxt(page);
  check(new RegExp(`Se entregó con ${NAME(PREV).toLowerCase()} el .* a Contabilidad\\. Se entregó sin orden de compra: ya no sale como pendiente\\.`).test(it) && !/Esta factura no tiene orden de compra/.test(it), 'la factura dice con qué mes se entregó y que ya no le falta la orden');
  await page.click('.sheet-h [data-act="sheet-close"]');

  // Órdenes: divididas por mes; «Sin factura» ya no trae las de los meses entregados.
  await tab(page, 'ordenes');
  await page.waitForSelector('#o-seg [data-f="sinfactura"]');
  const segN2 = async (f) => Number(await page.textContent(`#o-seg [data-f="${f}"] .n`));
  check(await segN2('sinfactura') === 1 && await segN2('todas') === 5, '«Sin factura» solo cuenta la de diciembre (1); «Todas», las 5');
  await page.click('#o-seg [data-f="sinfactura"]');
  await settle(page);
  let ol = await page.evaluate(() => [...document.querySelectorAll('#o-list [data-act="open-order"]')].map((b) => b.dataset.id).filter((v, k, a) => a.indexOf(v) === k));
  check(ol.join() === I.o5, 'en «Sin factura» solo queda la orden de diciembre');
  await page.click('#o-seg [data-f="todas"]');
  await settle(page);
  const om = await page.evaluate(() => [...document.querySelectorAll('#o-list .month')].map((s) => [s.dataset.m, s.classList.contains('closed'), [...s.querySelector('.month-h').children].map((c) => c.textContent.trim()).join(' ')]));
  console.log('     órdenes:', JSON.stringify(om.map((x) => x[2])));
  check(om.map((x) => x[0]).join() === [CUR, PREV, PREV2].join() && !om[0][1] && om[1][1] && om[2][1] && new RegExp(`^${NAME(PREV)} Entregado el \\d+ \\w+ 3 órdenes Ver$`).test(om[1][2]), 'Órdenes también sale por mes, con noviembre y octubre entregados');
  await page.screenshot({ path: path.join(OUT, 'ordenes-por-mes.png') });
  await page.click(`#o-list .month[data-m="${PREV}"] [data-act="month-toggle"]`);
  await settle(page);
  await page.click(`#o-list [data-act="open-order"][data-id="${I.o3}"]`);
  await page.waitForSelector('#order-form');
  check(new RegExp(`Se entregó con ${NAME(PREV).toLowerCase()} el .* a Contabilidad, sin factura: ya no sale como pendiente\\.`).test(await sheetTxt(page)), 'la orden dice que se entregó sin factura');
  await page.click('.sheet-h [data-act="sheet-close"]');

  // Una factura de noviembre que llega después de entregado: va con diciembre (y sí es pendiente).
  await tab(page, 'facturas');
  const i6 = await page.evaluate(async (x) => { const r = RT.db.collection('invoices').doc(); await r.set({ projectId: x.e, supplier: 'Ferretería Ochoa', number: 'B0100000606', date: x.d, amount: 600, rnc: '', concept: 'Materiales', ref: '', buyerRnc: '104595114', notInvoice: false, fileId: null, ai: 'off', currency: 'DOP', itbis: 0, createdAt: new Date().toISOString() }); return r.id; }, { e: I.e, d: PREV + '-28' });
  await waitUntil(async () => (await page.$(`#f-list .month[data-m="${CUR}"] [data-act="open-inv"][data-id="${i6}"]`)) !== null, 5000);
  check(!!(await page.$(`#f-list .month[data-m="${CUR}"] [data-act="open-inv"][data-id="${i6}"]`)), 'una factura de noviembre que llega después de entregado va con diciembre');
  todo = await txt(page, '#todo');
  if (!/sin orden de compra/.test(todo)) { await page.click('[data-act="todo-all"]').catch(() => {}); todo = await txt(page, '#todo'); }
  check(/2\s*2 facturas sin orden de compra/.test(todo), 'y sí cuenta como pendiente (2 facturas sin orden)');

  // Una factura nueva de Ferretería Gama no se le pone a una orden de noviembre que ya se entregó sin factura.
  const i7 = await page.evaluate(async (x) => { const r = RT.db.collection('invoices').doc(); await r.set({ projectId: x.e, supplier: 'Ferretería Gama', number: 'B0100000707', date: x.d, amount: 700, rnc: '', concept: 'Materiales', ref: '', buyerRnc: '104595114', notInvoice: false, fileId: null, ai: 'off', currency: 'DOP', itbis: 0, createdAt: new Date().toISOString() }); return r.id; }, { e: I.e, d: CUR + '-01' });
  await waitUntil(async () => (await page.$(`#f-list [data-act="open-inv"][data-id="${i7}"]`)) !== null, 5000);
  await page.click(`#f-list [data-act="open-inv"][data-id="${i7}"]`);
  await page.waitForSelector('#inv-form');
  check(!(await page.$(`.sheet [data-act="link-order"][data-order="${I.o3}"]`)) && /Esta factura no tiene orden de compra/.test(await sheetTxt(page)), 'una factura nueva no se sugiere para una orden de un mes ya entregado');
  await page.click('.sheet-h [data-act="sheet-close"]');

  // Buscar encuentra también lo de los meses entregados.
  await page.fill('#f-search', 'B0100000202');
  await settle(page);
  check(!!(await page.$(`#f-list [data-act="open-inv"][data-id="${I.i2}"]`)), 'el buscador encuentra facturas de meses entregados');
  await page.fill('#f-search', '');
  await settle(page);

  // Deshacer: noviembre vuelve a estar por entregar.
  await page.click(`#f-list .month[data-m="${PREV}"] [data-act="ent-open"]`);
  await page.waitForSelector('[data-act="ent-undo"]');
  const es = await sheetTxt(page);
  console.log('     entrega hecha:', es.slice(0, 400));
  check(new RegExp(`Entrega de ${NAME(PREV).toLowerCase()}`).test(es) && /a Contabilidad: 3 órdenes de compra y 2 facturas\./.test(es) && /Órdenes que se entregaron sin factura\s*OC-0003 · Ferretería Gama · ENZO\s*OC-0004 · Ferretería Ochoa · ENZO/.test(es) && /Facturas que se entregaron sin orden de compra\s*B0100000404/.test(es), 'la entrega se puede ver: cuándo, a quién y qué se entregó sin completar');
  await page.click('[data-act="ent-undo"]');
  await page.click('[data-act="ent-undo-yes"]');
  await page.waitForSelector('[data-act="ent-undo"]', { state: 'detached' });
  await waitUntil(async () => (await docs(page, 'entregas')).length === 1, 5000);
  await settle(page, 600);
  todo = await txt(page, '#todo');
  check(new RegExp(`!\\s*${NAME(PREV)} sin entregar: 3 órdenes de compra y 3 facturas\\s*Entregar`).test(todo), 'con «Deshacer la entrega», noviembre vuelve a estar por entregar (y la que llegó tarde vuelve a noviembre)');
  ms = await months();
  check(ms.find((x) => x[0] === PREV) && !ms.find((x) => x[0] === PREV)[1] && ms.find((x) => x[0] === PREV2)[1], 'noviembre abierto; octubre sigue entregado');

  console.log('problemas:', problems.length ? problems : 'ninguno');
  await browser.close();
  server.close();
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); console.log('problemas:', problems); process.exit(1); });
