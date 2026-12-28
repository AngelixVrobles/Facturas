// La nómina completa: sale del pase de lista, los trabajos aparte (con la foto de la visita), los avances de los maestros,
// los pagos fijos, la aprobación con firma, los cobros, el efectivo, el cierre con candado, lo que queda para la próxima,
// el PDF, el Excel y el respaldo. Los montos que se esperan están sacados a mano, no con el código de la app.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '..');
const SP = process.env.PRUEBAS_TMP || path.join(require('os').tmpdir(), 'facturas-pruebas');
const OUT = path.join(SP, 'test-nomina');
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
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (s, n) => { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// Dos quincenas: la que terminó el sábado pasado (Q2) y la de antes (Q1).
const now = new Date(), SAT = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 1) % 7 || 7)));
const Q2 = plus(SAT, -13), Q1 = plus(Q2, -14), d1 = (k) => plus(Q1, k);
const PEOPLE = [['juan', 'Juan Peralta', 'Ayudante', 1100], ['pedro', 'Pedro Almonte', 'Terminador', 2500], ['luis', 'Luis Féliz', 'Ayudante', 1100], ['ramon', 'Ramón Castro', 'Albañil', 2200], ['wilkin', 'Wilkin Rosario', 'Carpintero', 2400], ['manuel', 'Manuel Disla', 'Ayudante', 1100], ['santo', 'Santo Encarnación', 'Ayudante', 1100]];

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/facturas/`;
  const browser = await chromium.launch();
  const mk = async (name, o) => {
    const ctx = await browser.newContext({ locale: 'es-DO', timezoneId: 'America/Santo_Domingo', acceptDownloads: true, ...o });
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(8000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) problems.push(name + ' consola: ' + m.text()); });
    pg.on('pageerror', (e) => problems.push(name + ' error de página: ' + e.message));
    await pg.goto(BASE);
    await pg.waitForSelector('.empty h2');
    return pg;
  };
  const page = await mk('teléfono', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.evaluate(async ({ PEOPLE, Q1, Q2 }) => {
    const db = RT.db;
    await db.doc('settings/general').set({ company: 'CONSTRUCTORA DEMO, S.R.L.', preparedBy: 'Oficina' });
    await db.doc('projects/palmas').set({ name: 'Residencial Las Palmas', createdAt: '2026-09-01T10:00:00.000Z', budget: 1000000 });
    await db.doc('projects/mirador').set({ name: 'Torre Mirador', createdAt: '2026-09-02T10:00:00.000Z' });
    let seq = 0;
    for (const [id, name, role, pay] of PEOPLE) await db.doc('workers/' + id).set({ projectId: 'palmas', name, role, pay, active: true, seq: ++seq, createdAt: '2026-09-01T10:00:00.000Z', ...(id === 'manuel' ? { fixed: 8000, fixedFor: 'Sereno' } : {}) });
    await db.doc('workers/otro').set({ projectId: 'mirador', name: 'LUIS FELIZ', role: 'Ayudante', pay: 1100, active: true, seq: 1, createdAt: '2026-09-01T10:00:00.000Z' });
    await db.doc('workers/domingo').set({ projectId: 'palmas', kind: 'maestro', name: 'Domingo Reyes', role: 'Varillero', pay: null, active: true, seq: 20, createdAt: '2026-09-01T10:00:00.000Z', jobs: [{ id: 'jv', what: 'Varilla de los 4 niveles', agreed: 850000, before: 340000, retPct: 10 }] });
    await db.doc('workers/alexis').set({ projectId: 'palmas', kind: 'maestro', name: 'Alexis Marte', role: 'Electricista', pay: null, active: true, seq: 21, createdAt: '2026-09-01T10:00:00.000Z', jobs: [{ id: 'je', what: 'Instalación eléctrica', agreed: 420000, before: 126000, retPct: 0 }] });
    const ids = PEOPLE.map((p) => p[0]);
    // Lunes a sábado; Pedro, Ramón y Manuel no trabajan los sábados.
    const sheet = (start, change) => { const marks = {}; ids.forEach((id, i) => { marks[id] = {}; for (let d = 0; d < 14; d++) if (d % 7 && !(d % 7 === 6 && i % 2)) marks[id][d] = { e: 'ok', p: 'ok', s: 'ok' }; }); change(marks); return { projectId: 'palmas', start, days: 14, workers: ids, marks, surprise: {}, entryLimit: '7:30', exitFrom: '5:00', createdAt: '2026-09-01T10:00:00.000Z' }; };
    await db.doc('asistencia/q1').set(sheet(Q1, (m) => { m.juan[3] = { e: 'x' }; m.luis[8] = { e: 't', p: 'ok', s: 'ok' }; m.santo[4] = { e: 'ok', p: 'ok', s: 'x' }; m.wilkin[2] = { e: 'ok', p: 'ok', s: 'cc' }; m.pedro[5] = { e: 'ok', p: 'ok' }; }));
    await db.doc('asistencia/q2').set(sheet(Q2, (m) => { m.luis[2] = { e: 't', p: 'ok', s: 'ok' }; m.ramon[5] = { e: 'x' }; m.santo[10] = { e: 'ok', p: 'x', s: 'x' }; }));
    await db.doc('asistencia/m1').set({ projectId: 'mirador', start: Q1, days: 14, workers: ['otro'], marks: { otro: { 1: { e: 'ok', p: 'ok', s: 'ok' } } }, surprise: {}, createdAt: '2026-09-01T10:00:00.000Z' });
  }, { PEOPLE, Q1, Q2 });
  await page.waitForTimeout(300);
  await page.click('[data-act="backup-later"]', { timeout: 1500 }).catch(() => {});

  const V = '#v-nominas ';
  const wait = (ms = 60) => page.waitForTimeout(ms);
  const nom = (id = 'q1', pg = page) => pg.evaluate(async (i) => (await RT.db.doc('nominas/' + i).get()).data(), id);
  const view = async (pg = page) => clean(await pg.textContent('#v-nominas'));
  const sheetText = async () => clean(await page.textContent('#sheet-root'));
  const toast = async () => clean(await page.textContent('#toast'));
  const closed = () => page.waitForFunction(() => document.querySelector('#sheet-root').hidden);
  const esc = async () => { await page.keyboard.press('Escape'); await closed(); };
  const total = async (pg = page) => clean(await pg.textContent(V + '.bigtotal b'));
  const warns = async () => clean((await page.textContent(V + '.nom-warns').catch(() => '')) || '');
  const go = (t) => page.evaluate((x) => document.querySelector(`.tabs [data-tab="${x}"]`).click(), t);
  const until = async (fn, ms = 6000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v || Date.now() - t0 > ms) return v; await wait(50); } };
  const seg = (act, v) => page.click(`[data-act="${act}"][data-v="${v}"]`);
  // Una foto inventada, chiquita, de un color distinto cada vez.
  let nPhoto = 0;
  const photo = async (pg = page) => Buffer.from(await pg.evaluate((k) => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); g.fillStyle = `hsl(${k * 47} 45% 55%)`; g.fillRect(0, 0, 640, 480); g.fillStyle = '#222'; g.font = '80px sans-serif'; g.fillText('foto ' + k, 180, 260); return c.toDataURL('image/jpeg', 0.8).split(',')[1]; }, ++nPhoto), 'base64');
  const snap = async (sel) => { const buffer = await photo(); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(sel)]); await fc.setFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer }); };
  const hasFile = (id, pg = page) => pg.evaluate((i) => RT.assets.get(i).then((b) => (b ? b.size : 0)), id);
  const sign = async (sel) => {
    const el = page.locator(sel); await el.scrollIntoViewIfNeeded(); await wait(120);
    const b = await el.boundingBox(), x = b.x + b.width * 0.2, y = b.y + b.height * 0.6;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 14; i++) await page.mouse.move(x + (b.width * 0.6 * i) / 14, y + Math.sin(i) * b.height * 0.25);
    await page.mouse.up();
  };
  // Llena la hoja de un trabajo aparte (sin guardarla).
  const fillJob = async (o) => {
    await page.click(V + '[data-act="nom-add-job"]'); await page.waitForSelector('#nj-form');
    await page.selectOption('#nj-wid', o.w); await page.fill('#nj-day', o.d);
    if (o.to) { await page.click('[data-act="nj-more"]'); await page.fill('#nj-to', o.to); }
    if (o.time) await seg('nj-time', o.time);
    await page.fill('#nj-what', o.what); await page.fill('#nj-place', o.place || '2do nivel, baño del 2A'); await page.fill('#nj-qty', o.qty || ''); await page.fill('#nj-by', 'Ing. Residente');
    if (o.price) await page.fill('#nj-price', String(o.price));
    if (o.amount) { if (o.time !== 'fuera') await seg('nj-way', 'monto'); await page.fill('#nj-amount', String(o.amount)); }
    if (o.rep) await page.check('#nj-rep');
  };
  const saveJob = async () => { await page.click('#nj-form button[type=submit]'); await closed(); await wait(); };
  const adv = async (o) => { await page.click(V + '[data-act="nom-add-ma"]'); await page.waitForSelector('#na-form'); await page.selectOption('#na-wid', o.w); await page.waitForSelector('#na-job'); await page.fill('#na-pct', String(o.pct)); await page.fill('#na-gross', String(o.gross)); if (o.m) await page.selectOption('#na-method', o.m); };
  const download = async (sel, name) => { await page.click(sel); await page.waitForSelector('[data-act="ready-save"]', { timeout: 30000 }); const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="ready-save"]')]); const f = path.join(OUT, name); await dl.saveAs(f); await page.click('.sheet-h [data-act="sheet-close"]'); return f; };

  /* ---------- 1. Empezarla: sale del pase de lista ---------- */
  await go('nominas');
  await page.waitForSelector(V + '.nom-make');
  check((await page.$$(V + '[data-act="nom-new"]')).length === 3, 'salen para hacer las quincenas que tienen días marcados');
  await page.click(V + '[data-act="nom-new"][data-id="q1"]'); await page.waitForSelector('#nn-form');
  await page.fill('#nn-no', '12'); await page.click('#nn-form button[type=submit]'); await page.waitForSelector(V + '.nsteps');
  check(clean(await page.textContent('#title')) === 'Nómina 12', 'la primera pregunta el número, para seguir la cuenta que ya traían');
  // Juan 11, Pedro 10, Luis 11.5, Ramón 10, Wilkin 12.5, Manuel 10, Santo 11.5 = 76.5 días = RD$125,400; más RD$8,000 del sereno.
  check((await total()) === 'RD$133,400.00', 'junta los días del pase de lista y el pago fijo del sereno: ' + (await total()));
  let n = await nom();
  check(n.lines.length === 1 && n.lines[0].id === 'fijo-manuel' && n.lines[0].amount === 8000 && n.lines[0].note === 'Sereno', 'quien está en el pase de lista y además cobra un fijo (el sereno) entra con las dos cosas');
  await page.click(V + '[data-act="nom-person"][data-id="manuel"]'); await page.waitForSelector('.nd-days');
  let t = await sheetText();
  check(/RD\$19,000\.00/.test(t) && /10 días × RD\$1,100\.00/.test(t) && /Pago fijo: Sereno/.test(t), 'su desglose: 10 días y el fijo, RD$19,000 en total');
  await esc();
  t = await warns();
  check(/1 día tiene la entrada marcada pero no la salida \(Pedro Almonte\)/.test(t), 'avisa si falta marcar una salida');
  check(/Sin foto en su ficha: Juan Peralta, Pedro Almonte, Luis Féliz y 4 más/.test(t), 'avisa quién no tiene foto en su ficha');
  check(new RegExp('Luis Féliz está marcado también en Torre Mirador el lunes').test(t), 'avisa si la misma persona sale el mismo día en otra obra (aunque esté escrita distinto)');

  /* ---------- 2. Trabajos aparte ---------- */
  await fillJob({ w: 'juan', d: d1(3), what: 'Picar pared', qty: '6 metros', price: 2500 });
  await page.click('#nj-form button[type=submit]'); await wait();
  check(/El pase de lista dice que no vino/.test(await toast()) && !(await page.$eval('#sheet-root', (e) => e.hidden)), 'no deja anotar un trabajo en un día que la persona no vino');
  await page.fill('#nj-day', d1(2)); await page.fill('#nj-price', '1000');
  check(/El precio de ese oficio no pasa de su día normal/.test(await page.textContent('#nj-res')), 'ni un oficio que no se paga mejor que su día');
  await page.fill('#nj-price', '2500');
  check(clean(await page.textContent('#nj-res')) === 'RD$2,500.00 − RD$1,100.00 (su día) = RD$1,400.00, además de su día normal.', 'saca solo el completivo: 2,500 − 1,100 = 1,400');
  await page.click('#nj-seen [data-act="seen"][data-k="start"]');
  check(/se guarda al agregarlo/.test(await page.textContent('#nj-sb-start')) && (await page.getAttribute('#nj-sb-start .seen', 'aria-pressed')) === 'true', '«Lo vi antes de empezar» se puede anotar al escribir el trabajo');
  await snap('#nj-seen [data-act="seen-photo"][data-k="start"]'); await page.waitForSelector('#nj-sb-start .preview img');
  check((await page.inputValue('#nj-what')) === 'Picar pared' && (await page.inputValue('#nj-price')) === '2500', 'tomar la foto no borra lo que se estaba escribiendo');
  await page.fill('#nj-qty', ''); await saveJob();
  n = await nom();
  let juan = n.lines.find((l) => l.t === 'aparte');
  check(juan && juan.seen.start && juan.seen.start.photoId && juan.seen.start.thumbId && juan.seen.start.at && (await hasFile(juan.seen.start.photoId)) > 1000, 'la foto de antes queda guardada con su hora');
  check(/falta anotar cuánto hizo/.test(await view()) && (await page.isDisabled(V + '[data-act="nom-send"]')), 'sin decir cuánto hizo se puede anotar, pero no mandar a aprobar');
  await page.click(V + `[data-act="nom-line"][data-id="${juan.id}"]`); await page.waitForSelector('#nj-form'); await page.fill('#nj-qty', '6 metros'); await saveJob();
  check(!(await page.isDisabled(V + '[data-act="nom-send"]')) && (await total()) === 'RD$134,800.00', 'con eso ya entra: RD$1,400 más');
  await fillJob({ w: 'juan', d: d1(2), what: 'Otro', qty: '1', price: 2500 });
  check(/Ese día ya se le paga completo en otro trabajo aparte/.test(await page.textContent('#nj-res')), 'el mismo día no se paga dos veces');
  await page.fill('#nj-day', d1(1)); await seg('nj-time', 'medio'); await page.fill('#nj-what', 'Pegar bloques'); await page.fill('#nj-qty', '40 bloques');
  check(/× 0\.5 días = RD\$700\.00/.test(clean(await page.textContent('#nj-res'))), 'medio día en otro oficio: la mitad del completivo');
  await saveJob();
  await fillJob({ w: 'luis', d: d1(4), to: d1(5), what: 'Muro del patio', place: 'Patio norte', qty: '12 metros', amount: 5000, rep: true });
  check(/Se le paga RD\$5,000\.00 en lugar de su día normal \(RD\$2,200\.00 menos en los días\)/.test(clean(await page.textContent('#nj-res'))), 'un trabajo por un solo precio que le tomó dos días: se le quitan esos dos días');
  await saveJob();
  await fillJob({ w: 'santo', d: d1(4), time: 'fuera', what: 'Vaciar columna', place: '4to nivel, eje C', qty: '1 columna', amount: 1500 }); await saveJob();
  await fillJob({ w: 'wilkin', d: d1(2), time: 'fuera', what: 'Desencofrar', place: '4to nivel', qty: '1 losa', amount: 2000 }); await saveJob();
  await fillJob({ w: 'ramon', d: d1(6), what: 'Limpieza', place: 'Sótano', qty: '1 vez', amount: 900 }); await saveJob();
  t = await warns();
  check(/Santo Encarnación cobra un trabajo después de la salida, pero el pase de lista dice que se fue antes el jueves/.test(t), 'avisa si cobra algo después de la salida y ese día se fue antes');
  check(/Wilkin Rosario tiene día y medio el martes .* y además un trabajo después de la salida/.test(t), 'avisa si ya tiene día y medio y además un trabajo después de la salida');
  check(/Ramón Castro cobra un trabajo además de su día, pero el pase de lista dice que no está marcado el sábado/.test(t), 'avisa si cobra un trabajo en un día que no está marcado');
  check(/6 trabajos aparte que nadie ha visto terminados/.test(t), 'y cuántos trabajos no ha visto nadie terminados');
  n = await nom();
  const jobOf = (w, what) => n.lines.find((l) => l.t === 'aparte' && l.wid === w && (!what || l.what === what));
  // 125,400 − 2,200 de los dos días de Luis + 8,000 + (1,400 + 700 + 5,000 + 1,500 + 2,000 + 900)
  check((await total()) === 'RD$142,700.00', 'el total hasta aquí: ' + (await total()));

  /* ---------- 3. Maestros, pago fijo y ajustes ---------- */
  await adv({ w: 'domingo', pct: 45, gross: 40000 });
  check((await page.inputValue('#na-ret')).replace(/,/g, '') === '4000' && /Se le entregan RD\$36,000\.00/.test(await page.textContent('#na-res')), 'el avance del maestro retiene solo su 10 %');
  check(/Acordado RD\$850,000\.00 · pagado hasta ahora RD\$340,000\.00 · falta RD\$510,000\.00/.test(await page.textContent('#na-acc')), 'y dice cuánto se acordó, cuánto se ha pagado y cuánto falta');
  await page.click('#na-form button[type=submit]'); await closed(); await wait();
  await adv({ w: 'alexis', pct: 20, gross: 42000, m: 'transferencia' });
  check(/va pagado el 40 % y va hecho el 20 %/.test(await page.textContent('#na-res')), 'avisa si se le va a pagar más de lo que va hecho');
  await page.fill('#na-gross', '300000');
  check(/se le paga más de lo acordado: RD\$426,000\.00 de RD\$420,000\.00/.test(await page.textContent('#na-res')), 'y si pasa de lo acordado');
  await page.fill('#na-gross', '42000'); await page.click('#na-form button[type=submit]'); await closed(); await wait();
  await page.click(V + '[data-act="nom-line"][data-id="fijo-manuel"]'); await page.waitForSelector('#nf-form'); await page.fill('#nf-amount', '9000'); await page.click('#nf-form button[type=submit]'); await closed(); await wait();
  t = await warns();
  check(/Manuel Disla: aquí se le ponen RD\$9,000\.00 de pago fijo \(Sereno\) y lo acordado es RD\$8,000\.00/.test(t), 'avisa si el pago fijo no es el acordado');
  check(/A Alexis Marte se le ha pagado el 40 % de «Instalación eléctrica» y va hecho el 20 %/.test(t), 'el aviso del maestro queda en la nómina, para quien aprueba');
  await page.click(V + '[data-act="nom-line"][data-id="fijo-manuel"]'); await page.waitForSelector('#nf-form'); await page.fill('#nf-amount', '8000'); await page.click('#nf-form button[type=submit]'); await closed(); await wait();
  const adjust = async (w, sg, amount, why) => { await page.click(V + '[data-act="nom-add-aj"]'); await page.waitForSelector('#nx-form'); await page.selectOption('#nx-wid', w); await seg('nx-sign', sg); await page.fill('#nx-amount', String(amount)); await page.fill('#nx-why', why); await page.click('#nx-form button[type=submit]'); };
  await adjust('ramon', '-', 30000, 'Adelanto'); await closed(); await wait();
  check(/Ramón Castro queda en negativo \(-RD\$7,100\.00\)/.test(await view()) || /Ramón Castro queda en negativo/.test(await view()), 'no deja descontar más de lo que la persona gana');
  n = await nom();
  await page.click(V + `[data-act="nom-line"][data-id="${n.lines.find((l) => l.t === 'ajuste').id}"]`); await page.waitForSelector('#nx-form'); await page.fill('#nx-amount', '2000'); await page.click('#nx-form button[type=submit]'); await closed(); await wait();
  // 123,200 de los días + 11,500 aparte + 8,000 fijo + 78,000 de maestros − 2,000 del adelanto
  check((await total()) === 'RD$218,700.00', 'el total completo: ' + (await total()));
  check(/efectivo RD\$176,700\.00 · transferencia o cheque RD\$42,000\.00/.test(await view()), 'separa lo que se paga en efectivo de lo que va por transferencia');
  // Con esta todavía sin mandar, en la siguiente no se puede poner un trabajo de estos días.
  const openNom = async (id) => { await go('nominas'); if (await page.$(V + '.nsteps')) await page.click('#back'); await page.click(V + `[data-act="nom-open"][data-id="${id}"]`); await page.waitForSelector(V + '.nsteps'); };
  await page.click('#back'); await page.click(V + '[data-act="nom-new"][data-id="q2"]'); await page.waitForSelector(V + '.nsteps');
  await fillJob({ w: 'juan', d: d1(13), what: 'Cargar bloques', qty: '1', price: 2500 });
  check(/Ese día va en la Nómina 12, que todavía no se ha mandado/.test(await page.textContent('#nj-res')), 'un trabajo de la quincena anterior no entra en la siguiente mientras aquella no se haya mandado');
  await esc(); await page.click(V + '[data-act="nom-del"]'); await page.click(V + '[data-act="nom-del-yes"]'); await until(async () => !(await nom('q2'))); await openNom('q1');

  /* ---------- 4. Mandarla, devolverla y aprobarla con firma ---------- */
  await page.click(V + '[data-act="nom-send"]'); await page.waitForSelector(V + '[data-act="nom-sign"]');
  check(!(await page.$(V + '[data-act="nom-add-job"]')) && !(await page.$(V + '[data-act="nom-pay"]')), 'mandada a aprobar ya no se le agrega nada, y todavía no se puede pagar');
  await page.click(V + '[data-act="nom-return"]'); await page.fill('#nom-ret-note', 'Falta decir quién autorizó el muro.'); await page.click('[data-act="nom-return-yes"]'); await page.waitForSelector(V + '[data-act="nom-send"]');
  check(/La devolvieron .*«Falta decir quién autorizó el muro\.»/.test(await view()), 'el dueño la puede devolver con una nota');
  await page.click(V + '[data-act="nom-send"]'); await page.waitForSelector(V + '[data-act="nom-sign"]');
  await page.click(V + '[data-act="nom-sign"]'); await page.waitForSelector('#ns-pad');
  check(await page.isDisabled('#ns-go'), 'sin firma no se aprueba');
  await sign('#ns-pad'); await page.click('#ns-go'); await wait();
  check(/Escribe el nombre de quien la aprueba/.test(await toast()), 'ni sin el nombre de quien firma');
  await page.fill('#ns-name', 'Sr. Prueba'); await page.click('#ns-go'); await page.waitForSelector(V + '[data-act="nom-pay"]');
  n = await nom();
  const code = n.hash;
  check(n.status === 'aprobada' && n.approval.total === 218700 && n.approval.hash === code && /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{3}$/.test(code) && n.approval.sign.d.length > 40, 'aprobada con firma, monto y código de control ' + code);
  check(/Aprobada por Sr\. Prueba .*Efectivo para sacar: RD\$176,700\.00/.test(await view()), 'dice quién la aprobó y cuánto efectivo sacar');

  // Lo aprobado no cambia aunque cambien el pase de lista o el pago de alguien.
  await page.evaluate(async () => { const r = RT.db.doc('asistencia/q1'), s = JSON.parse(JSON.stringify((await r.get()).data())); s.marks.juan[3] = { e: 'ok', p: 'ok', s: 'ok' }; s.marks.pedro[5].s = 'ok'; await r.update({ marks: s.marks }); await RT.db.doc('workers/santo').update({ pay: 9999 }); });
  await until(async () => /El pase de lista cambió después de mandarla/.test(await view()));
  t = await view();
  check((await total()) === 'RD$218,700.00' && /El pase de lista cambió después de mandarla \(Juan Peralta \+1\)\. Lo aprobado no cambia/.test(t), 'si después cambian el pase de lista o el pago de alguien, lo aprobado no se mueve y se dice');

  /* ---------- 5. La foto de después, tomada en la visita desde el pase de lista ---------- */
  await go('asistencia'); await page.waitForSelector('#v-asistencia [data-act="att-day"]');
  await page.evaluate(() => { const b = document.querySelector('#v-asistencia [data-act="att-prev"]') || [...document.querySelectorAll('#v-asistencia button')].find((x) => x.textContent.trim() === '‹'); b.click(); });
  await wait(150); await page.evaluate(() => [...document.querySelectorAll('#v-asistencia [data-act="att-day"]')].find((x) => x.dataset.k === '2').click());
  await page.waitForSelector('#v-asistencia .aj');
  check(/Trabajos aparte de este día/.test(await page.textContent('#v-asistencia .att-jobs')) && (await page.$$('#v-asistencia .aj')).length === 2, 'en el pase de lista salen los trabajos aparte de ese día');
  const A = `#v-asistencia [data-id="${juan.id}"]`;
  await snap(A + '[data-act="seen-photo"][data-k="end"]');
  await until(async () => ((await nom()).lines.find((l) => l.id === juan.id).seen.end || {}).photoId);
  let first = (await nom()).lines.find((l) => l.id === juan.id).seen.end;
  check(!!first.photoId && (await hasFile(first.photoId)) > 1000 && !!first.by, 'la foto de después se toma ahí mismo, aunque la nómina ya esté aprobada');
  await until(async () => await page.$(A + '[data-act="seen-view"][data-k="end"]'));
  await snap(A + '[data-act="seen-photo"][data-k="end"]');
  await until(async () => ((await nom()).lines.find((l) => l.id === juan.id).seen.end || {}).photoId !== first.photoId);
  let second = (await nom()).lines.find((l) => l.id === juan.id).seen.end;
  await until(async () => !(await hasFile(first.photoId)));
  check(second.photoId !== first.photoId && (await hasFile(second.photoId)) > 1000 && !(await hasFile(first.photoId)), '«Tomar otra» cambia la foto y borra la anterior');
  const other = `#v-asistencia [data-id="${jobOf('wilkin').id}"]`;
  await snap(other + '[data-act="seen-photo"][data-k="end"]'); await until(async () => await page.$(other + '[data-act="seen-view"][data-k="end"]'));
  const wp = (await nom()).lines.find((l) => l.wid === 'wilkin').seen.end.photoId;
  await page.click(other + '[data-act="seen"][data-k="end"]'); await wait(150);
  check(/Toca otra vez/.test(await page.textContent(other + '[data-act="seen"][data-k="end"]')) && !!(await nom()).lines.find((l) => l.wid === 'wilkin').seen.end.photoId, 'para quitar una visita con foto hay que tocar dos veces');
  await page.click(other + '[data-act="seen"][data-k="end"]'); await until(async () => !(await hasFile(wp)));
  check((await nom()).lines.find((l) => l.wid === 'wilkin').seen.end.off === true && !(await hasFile(wp)), 'y entonces se borra');
  await page.click(`#v-asistencia [data-act="nom-open"][data-id="q1"]`); await page.waitForSelector(V + '[data-act="nom-pay"]');
  n = await nom();
  check(n.hash === code && !/no es igual/.test(await view()) && (await page.$$(V + `[data-act="nom-line"][data-id="${juan.id}"] .nl-ph img`)).length === 2, 'las fotos salen en la nómina (antes y después) y no cambian el código de control');
  check(/5 trabajos aparte que nadie ha visto terminados/.test(await warns()), 'el que ya se vio terminado no sale más para revisar');

  // El último sábado, con la nómina ya aprobada, alguien hace otro trabajo: se anota ese día, con su foto, para la próxima.
  await go('asistencia'); await page.waitForSelector('#v-asistencia [data-act="att-day"]'); await page.evaluate(() => [...document.querySelectorAll('#v-asistencia [data-act="att-day"]')].find((x) => x.dataset.k === '13').click());
  await page.click('#v-asistencia [data-act="att-job"]'); await page.waitForSelector('#nj-form');
  check(/La Nómina 12 ya se mandó: este trabajo queda anotado y sale para agregarlo en la próxima/.test(await sheetText()) && (await page.inputValue('#nj-day')) === d1(13), 'con la nómina ya aprobada, un trabajo nuevo de esos días queda anotado para la próxima');
  await page.selectOption('#nj-wid', 'juan'); await page.fill('#nj-what', 'Cargar bloques'); await page.fill('#nj-place', 'Patio'); await page.fill('#nj-qty', '200 bloques'); await page.fill('#nj-by', 'Ing. Residente'); await page.fill('#nj-price', '2500');
  await snap('#nj-seen [data-act="seen-photo"][data-k="end"]'); await page.waitForSelector('#nj-sb-end .preview img'); await saveJob();
  check(/Cargar bloques.*RD\$1,400\.00 · para la próxima nómina/.test(clean(await page.textContent('#v-asistencia .att-jobs'))), 'y sale en ese día del pase de lista');
  await openNom('q1'); t = await view();
  const lateId = (await nom()).lines.find((l) => l.what === 'Cargar bloques').id;
  check(/Para la próxima nómina Se anotó cuando esta ya se había mandado: no está en lo aprobado/.test(t.replace(/nóminaSe/, 'nómina Se')) && (await total()) === 'RD$218,700.00' && (await nom()).hash === code && !/no es igual/.test(t), 'lo aprobado no cambia: ni el total ni el código');

  /* ---------- 6. Los cobros ---------- */
  const openPay = async (pk) => { await page.click(V + `[data-act="nom-pay"][data-id="${pk}"]`); await page.waitForSelector('.nompay'); };
  await openPay('juan');
  t = await sheetText();
  check(/RD\$14,200\.00/.test(t) && /11 días × RD\$1,100\.00/.test(t) && /Picar pared/.test(t) && /Pegar bloques/.test(t) && /No tiene foto en su ficha/.test(t), 'al pagar se ve cuánto y de qué, y avisa si no tiene foto');
  check(await page.isDisabled('#np-go'), 'sin firma no se anota el cobro');
  await sign('#np-pad'); await page.click('#np-go'); await page.waitForSelector('[data-act="np-undo"]');
  n = await nom();
  check(n.pays.juan.how === 'firma' && n.pays.juan.amount === 14200 && n.pays.juan.sign.d.length > 40, 'firma en la pantalla y queda guardado con la hora');
  await page.click('[data-act="np-undo"]'); await wait(); check(!!(await nom()).pays.juan.how, 'deshacer un cobro pide dos toques');
  await page.click('[data-act="np-undo"]'); await page.waitForSelector('#np-pad'); check((await nom()).pays.juan.off === true, 'y con el segundo se deshace');
  await sign('#np-pad'); await page.click('#np-go'); await page.waitForSelector('[data-act="np-undo"]');
  // Los que siguen, con el botón «Siguiente».
  await page.click('.sheet-f [data-act="nom-pay"]'); await page.waitForSelector('#np-pad');
  check(clean(await page.textContent('.sheet-h h2')) === 'Pedro Almonte', '«Siguiente» lleva a la próxima persona');
  await sign('#np-pad'); await page.click('#np-go'); await page.waitForSelector('[data-act="np-undo"]'); await esc();
  await openPay('luis'); await page.click('#np-other summary'); await page.click('[data-act="np-paper"]'); await page.waitForSelector('[data-act="np-undo"]'); await esc();
  await openPay('wilkin'); await page.click('#np-other summary'); await page.click('[data-act="np-none"]'); await wait(); await page.click('[data-act="np-none"]'); await page.waitForSelector('[data-act="np-undo"]'); await esc();
  await openPay('alexis:transferencia'); check(!(await page.$('#np-pad')), 'por transferencia no se firma: se pide el número');
  await page.click('[data-act="np-bank"]'); await wait(); check(/Escribe el número de la transferencia/.test(await toast()), 'y sin el número no se anota');
  await page.fill('#np-ref', 'TRF-100'); await page.click('[data-act="np-bank"]'); await page.waitForSelector('[data-act="np-undo"]'); await esc();
  for (const pk of ['ramon', 'manuel', 'santo', 'domingo']) { await openPay(pk); await sign('#np-pad'); await page.click('#np-go'); await page.waitForSelector('[data-act="np-undo"]'); await esc(); }
  check(/Cobros\s*9 de 9/.test(await view()), 'todos anotados');
  check(!(await page.$(V + '[data-act="nom-reopen"]')), 'con gente que ya cobró no se puede volver a abrir para corregir');

  /* ---------- 7. El efectivo y el cierre ---------- */
  check(await page.isDisabled(V + '[data-act="nom-close"]') && /Falta anotar el efectivo que salió/.test(await view()) && /Falta la foto de la hoja firmada/.test(await view()), 'no se cierra sin el efectivo ni la hoja que firmó quien no firmó en la pantalla');
  const cash = async (o) => { await page.click(V + '[data-act="nom-cash"]'); await page.waitForSelector('#nc-form'); for (const [k, v] of Object.entries(o)) await page.fill('#nc-' + k, v); };
  await cash({ outby: 'Ana Prueba', back: '31500', backto: 'Oficina' });
  // Salieron 176,700; se entregaron 144,700 (Wilkin no cobró sus 32,000).
  check((await page.inputValue('#nc-out')).replace(/,/g, '') === '176700' && clean(await page.textContent('#nc-due')) === 'RD$32,000.00' && /Faltan RD\$500\.00/.test(await page.textContent('#nc-res')), 'dice cuánto tiene que volver y si falta dinero');
  await page.click('#nc-form button[type=submit]'); await wait(); check(/Escribe por qué no cuadra/.test(await toast()), 'si no cuadra hay que escribir por qué');
  await page.fill('#nc-back', '32000'); await page.click('#nc-form button[type=submit]'); await closed(); await wait();
  check(/El efectivo cuadra/.test(await view()) && /incluye lo de 1 persona que no cobró: RD\$32,000\.00/.test(await view()), 'cuadra: lo de quien no cobró vuelve a la oficina');
  await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 60; c.height = 80; const b = await new Promise((r) => c.toBlob(r, 'image/jpeg')); const up = await RT.assets.upload(b, { type: 'image/jpeg' }); await RT.db.doc('nominas/q1').update({ signedFileId: up.id, signedFileType: 'image/jpeg', signedThumbId: null, signedAt: '2026-01-05T10:00:00.000Z' }); });
  await until(async () => /es de antes de corregirla/.test(await view()));
  check(/La hoja firmada es de antes de corregirla: falta la nueva/.test(await view()) && (await page.isDisabled(V + '[data-act="nom-close"]')), 'una hoja firmada de antes de la última aprobación no sirve para cerrar');
  await snap(V + '[data-act="nom-signed"]'); await until(async () => /La hoja firmada está adjunta/.test(await view()));
  const old = await page.evaluate(async () => { window.respaldoViejo = await RT.exportAll(); return window.respaldoViejo.docs.find((d) => d.path === 'nominas/q1').data.status; });
  check(old === 'aprobada', 'se guarda un respaldo antes de cerrarla (para probar el candado)');
  await page.click(V + '[data-act="nom-close"]'); await page.waitForSelector(V + '[data-act="nom-close-yes"]'); await page.click(V + '[data-act="nom-close-yes"]');
  await until(async () => (await nom()).status === 'cerrada'); await wait(150);
  n = await nom();
  check(n.status === 'cerrada' && !!n.closedAt && /Cerrada .*Ya no se puede cambiar ni borrar/.test(await view()), 'cerrada');

  /* ---------- 8. El candado ---------- */
  const lock = await page.evaluate(async () => {
    const r = RT.db.doc('nominas/q1'), was = JSON.stringify((await r.get()).data()), tries = {};
    for (const [k, f] of Object.entries({ cambiar: () => r.update({ status: 'armando' }), reemplazar: () => r.set({ status: 'cerrada', lines: [] }), borrar: () => r.delete() })) { try { await f(); tries[k] = 'pasó'; } catch (e) { tries[k] = e.code; } }
    return { tries, same: JSON.stringify((await r.get()).data()) === was };
  });
  check(lock.same && Object.values(lock.tries).every((x) => x === 'sealed'), 'no se puede cambiar, reemplazar ni borrar por ningún lado: ' + JSON.stringify(lock.tries));
  const acts = await page.$$eval(V + '[data-act]', (bs) => [...new Set(bs.filter((b) => !b.disabled).map((b) => b.dataset.act))]);
  check(!acts.some((a) => /add|send|reopen|cash|signed$|close|del|num|pend/.test(a)), 'en la pantalla no queda ningún botón para cambiarla (' + acts.join(', ') + ')');
  await page.click(V + `[data-act="nom-line"][data-id="${juan.id}"]`); await page.waitForSelector('#nj-form');
  check((await page.isDisabled('#nj-what')) && (await page.isDisabled('#nj-sb-end .seen')) && !(await page.$('#nj-form [data-act="seen-photo"]')) && !!(await page.$('#nj-sb-end .preview')), 'el trabajo se puede ver con sus fotos, pero no cambiar');
  await esc();
  await page.click(V + `[data-act="nom-line"][data-id="${lateId}"]`); await page.waitForSelector('#nj-form'); check(await page.isDisabled('#nj-what'), 'lo que quedó para la próxima tampoco se cambia desde la cerrada'); await esc();
  await page.evaluate(async () => { await RT.importAll(window.respaldoViejo); });
  await wait(300);
  n = await nom();
  check(n.status === 'cerrada' && (await hasFile(second.photoId)) > 1000 && (await hasFile(n.signedFileId)) > 100, 'restaurar un respaldo de antes de cerrarla no la abre, y conserva sus fotos');
  await page.evaluate(async () => { await RT.importDocs(window.respaldoViejo.docs.filter((d) => !d.path.startsWith('nominas/'))); });
  await wait(300);
  check((await nom() || {}).status === 'cerrada', 'ni un respaldo de la nube que no la tenía la borra');

  /* ---------- 9. PDF y Excel ---------- */
  if (!(await page.$(V + '[data-act="nom-pdf"]'))) { await go('nominas'); await page.click(V + '[data-act="nom-open"][data-id="q1"]'); await page.waitForSelector(V + '[data-act="nom-pdf"]'); }
  const pdf = await download(V + '[data-act="nom-pdf"]', 'nomina.pdf'), px = clean(execFileSync('pdftotext', ['-layout', pdf, '-']).toString());
  check(/Nómina 12/.test(px) && /218,700\.00/.test(px) && px.includes(code) && /Sr\. Prueba/.test(px), 'el PDF lleva el total, quién la aprobó y el código de control');
  check(PEOPLE.every((p) => px.includes(p[1])) && /Domingo Reyes/.test(px) && /Alexis Marte/.test(px) && /TRF-100/.test(px), 'y a cada persona con su cobro');
  check(/Fotos de los trabajos aparte/.test(px) && execFileSync('pdfimages', ['-list', pdf]).toString().split(' image ').length - 1 === 3, 'y las fotos de antes y después');
  check(/Firmó en la hoja de papel/.test(px) && /La hoja firmada en papel Adjunta desde el/.test(px) && /NO COBRÓ/.test(px), 'dice quién firmó en papel y quién no cobró, y trae esa hoja al final');
  check(/Cerrada el \d{1,2} \S+ de \d{4}, \d{1,2}:\d\d [ap]\. m\./.test(px), 'y arriba, cuándo se cerró, con la hora completa');
  const xl = await download(V + '[data-act="nom-xlsx"]', 'nomina.xlsx');
  const X = JSON.parse(execFileSync('python3', ['-c', `
import openpyxl, sys, json
wb = openpyxl.load_workbook(sys.argv[1])
print(json.dumps({ws.title: [[c.value for c in r] for r in ws.iter_rows()] for ws in wb.worksheets}, default=str))`, xl]).toString());
  const look = JSON.parse(execFileSync('python3', ['-c', `
import openpyxl, sys, json
wb = openpyxl.load_workbook(sys.argv[1])
days = [c for r in wb['Nómina'].iter_rows(min_row=6, max_row=5 + int(sys.argv[2]), min_col=4, max_col=17) for c in r if c.value is not None]
print(json.dumps({'x': [[c.alignment.horizontal, c.font.color.rgb if c.font.color else ''] for c in days if c.value == 'x'], 'mid': all(c.alignment.horizontal == 'center' for c in days), 'why': wb['Cobros']['D6'].alignment.wrap_text, 'pay': [wb['Cobros']['E6'].number_format, wb['Cobros']['E6'].alignment.vertical]}))`, xl, String(PEOPLE.length)]).toString());
  const flat = JSON.stringify(X);
  check(Object.keys(X).length >= 4 && PEOPLE.every((p) => flat.includes(p[1])) && flat.includes('218700') && flat.includes('176700') && flat.includes('con foto'), 'el Excel trae sus hojas (' + Object.keys(X).join(', ') + ')');
  check(look.mid && look.x.length > 0 && look.x.every((c) => c[0] === 'center' && c[1] === 'FFB42318') && look.why === true && /RD\$/.test(look.pay[0]) && look.pay[1] === 'top', 'los días van centrados, la «x» en rojo, y los textos largos bajan de línea en vez de cortarse');

  /* ---------- 10. La siguiente: lo que quedó de antes ---------- */
  await page.click('#back'); await page.waitForSelector(V + '[data-act="nom-new"][data-id="q2"]');
  await page.click(V + '[data-act="nom-new"][data-id="q2"]'); await page.waitForSelector(V + '.nsteps');
  check(clean(await page.textContent('#title')) === 'Nómina 13', 'la segunda sigue sola el número');
  await page.evaluate(() => RT.db.doc('workers/santo').update({ pay: 1100 })); await wait(150);
  // Juan 12, Pedro 10, Luis 11.5, Ramón 9, Wilkin 12, Manuel 10, Santo 11.5 = RD$123,100; más el fijo.
  check((await total()) === 'RD$131,100.00', 'la segunda, con su propio pase de lista: ' + (await total()));
  t = await view();
  const pend = () => page.$$eval(V + '.nom-pend li', (xs) => xs.map((x) => [...x.children].slice(0, 3).map((c) => c.textContent.trim()).join(' | ')).join('\n'));
  let q = await pend();
  check(/^Juan Peralta \| RD\$1,100\.00 \| Le faltó 1 día en la Nómina 12 \(el pase de lista se marcó después\)$/m.test(q), 'propone el día que se marcó después de aprobada la anterior');
  check(/^Wilkin Rosario \| RD\$32,000\.00 \| No cobró en la Nómina 12$/m.test(q), 'y lo que alguien no cobró');
  check(/^Juan Peralta \| RD\$1,400\.00 \| Aparte, sábado .*: Cargar bloques, Patio\. Se anotó cuando la Nómina 12 ya se había mandado$/m.test(q), 'y el trabajo que se anotó tarde');
  check(/Quedó de antes ?RD\$34,500\.00/.test(t), 'con lo que suma todo eso');
  await page.click(V + `[data-act="nom-pend"][data-id="linea:q1:${lateId}"]`); await until(async () => (await nom('q2')).lines.some((l) => l.id === lateId));
  n = await nom('q2'); const lateJob = n.lines.find((l) => l.id === lateId);
  await until(async () => /es de la quincena anterior/.test(await warns()));
  check(lateJob.t === 'aparte' && lateJob.day === d1(13) && (await hasFile(lateJob.seen.end.photoId)) > 1000 && /1 trabajo aparte es de la quincena anterior y no entró en la Nómina 12: Juan Peralta \(sábado .*\)/.test(await warns()), 'se agrega como trabajo aparte, con su foto, y avisa que es de la quincena anterior');
  await until(async () => await page.$(V + '[data-act="nom-pend"]:not([data-id])')); await page.click(V + '[data-act="nom-pend"]:not([data-id])'); await until(async () => !(await page.$(V + '[data-act="nom-pend"]')));
  // 131,100 + 1,100 del día + 32,000 de Wilkin + 1,400 del trabajo
  check((await total()) === 'RD$165,600.00' && !/Quedó de antes/.test(await view()), '«Agregar todo» pone lo demás, una sola vez: ' + (await total()));
  await openNom('q1'); check(!/Para la próxima nómina/.test(await view()), 'y en la anterior ya no sale como pendiente'); await openNom('q2');

  // Trabajos de la quincena anterior, escritos directamente en esta.
  await fillJob({ w: 'santo', d: d1(-1), what: 'Muro del patio', place: 'Patio sur', qty: '4 metros', amount: 3000, rep: true });
  check(/Ese día no es de esta quincena/.test(await page.textContent('#nj-res')), 'un día de más atrás no entra');
  await page.fill('#nj-day', d1(13)); await page.click('[data-act="nj-more"]'); await page.fill('#nj-to', plus(Q2, 1));
  check(/Esos días son de dos quincenas: anótalo en dos partes/.test(await page.textContent('#nj-res')), 'ni un trabajo a caballo entre dos quincenas');
  await page.fill('#nj-to', ''); check(/Se le paga RD\$3,000\.00 en lugar de su día normal\. Si ese día ya se le pagó, sale en «Quedó de antes» para descontárselo\. Es de la quincena anterior/.test(clean(await page.textContent('#nj-res'))), 'uno que quita el día normal: el día ya pagado se descuenta aparte');
  await saveJob(); await until(async () => /Se le pagó de más 1 día/.test(await pend()));
  check((await pend()) === 'Santo Encarnación | -RD$1,100.00 | Se le pagó de más 1 día en la Nómina 12 (va como trabajo aparte)', 'y propone descontar ese día, que ya se le había pagado');
  await page.click(V + '[data-act="nom-pend"]'); await until(async () => !(await page.$(V + '[data-act="nom-pend"]')));
  check((await total()) === 'RD$167,500.00', 'el total: ' + (await total()));
  const drop = async (id, k) => { await page.click(V + `[data-act="nom-line"][data-id="${id}"]`); await page.waitForSelector(k); await page.click('[data-act="nom-line-del"]'); await page.click('[data-act="nom-line-del"]'); await closed(); await wait(); };
  // Si se quita ese trabajo, el descuento también se deshace: que a nadie le falte un día.
  await drop((await nom('q2')).lines.find((l) => l.wid === 'santo' && l.t === 'aparte').id, '#nj-form'); await until(async () => /Se deshace/.test(await pend()));
  check((await pend()) === 'Santo Encarnación | RD$1,100.00 | Se deshace el ajuste de 1 día de la Nómina 12: quedó como estaba', 'si después se quita el trabajo, propone devolverle el día');
  // «No va»: con dos toques; queda anotado, no se propone más y se puede volver a poner.
  await page.click(V + '[data-act="nom-skip"]'); check(!Object.keys((await nom('q2')).skip || {}).length, '«No va» pide dos toques');
  await page.click(V + '[data-act="nom-skip"]'); await until(async () => !!(await page.$(V + '[data-act="nom-unskip"]')));
  check((await page.$$(V + '[data-act="nom-pend"]')).length === 0 && /No va\. Se deshace el ajuste/.test(await pend()) && /Dijo que no va, de lo que quedó de antes: Santo Encarnación, RD\$1,100\.00/.test((await nom('q2')).hist.map((h) => h.what).join('\n')), 'y queda anotado en el historial');
  await page.click(V + '[data-act="nom-send"]'); await page.waitForSelector(V + '[data-act="nom-sign"]');
  check(/Quedó de antes, pero se dijo que no va: Santo Encarnación \(RD\$1,100\.00: Se deshace/.test(await warns()), 'quien aprueba ve lo que se dejó fuera');
  await page.click(V + '[data-act="nom-reopen"]'); await page.waitForSelector(V + '[data-act="nom-unskip"]'); await page.click(V + '[data-act="nom-unskip"]'); await until(async () => !!(await page.$(V + '[data-act="nom-pend"]')));
  check(/^Santo Encarnación \| RD\$1,100\.00 \| Se deshace/.test(await pend()), 'y se puede volver a poner');
  await fillJob({ w: 'santo', d: d1(13), what: 'Muro del patio', place: 'Patio sur', qty: '4 metros', amount: 3000, rep: true }); await saveJob(); await until(async () => !(await page.$(V + '[data-act="nom-pend"]')));
  check((await total()) === 'RD$167,500.00', 'con el trabajo otra vez, el día ya estaba descontado: no se descuenta dos veces');
  await fillJob({ w: 'luis', d: d1(5), what: 'Limpieza', place: 'Sótano', qty: '1', amount: 500 }); await saveJob();
  check(/Luis Féliz ya tiene un trabajo aparte de esos días en la Nómina 12 \(Muro del patio, RD\$5,000\.00\): revisa que no sea el mismo/.test(await warns()), 'avisa si en esos días ya se le pagó otro trabajo');
  await drop((await nom('q2')).lines.find((l) => l.wid === 'luis').id, '#nj-form');

  // Si después de aprobada cambia la marca de un día con completivo, se proponen las dos cosas: el día y el completivo.
  const mark = (id, w, k, m) => page.evaluate(async ([i, w1, k1, m1]) => { const d = RT.db.doc('asistencia/' + i), x = JSON.parse(JSON.stringify((await d.get()).data())); x.marks[w1][k1] = m1; await d.update({ marks: x.marks }); }, [id, w, k, m]);
  await mark('q1', 'juan', 2, { e: 'x' }); await until(async () => /Cambió su trabajo aparte/.test(await pend())); q = await pend();
  check(/^Juan Peralta \| -RD\$1,100\.00 \| Se le pagó de más 1 día en la Nómina 12 \(el pase de lista se marcó después\)$/m.test(q) && /^Juan Peralta \| -RD\$1,400\.00 \| Cambió su trabajo aparte de la Nómina 12, martes .* \(el pase de lista dice que no vino\)$/m.test(q), 'si después resulta que ese día no vino, propone descontar el día y el completivo');
  await page.click(V + '[data-act="nom-send"]'); await page.waitForSelector(V + '[data-act="nom-sign"]');
  check(/Quedó de antes y no está en esta nómina: Juan Peralta \(-RD\$1,100\.00\) y Juan Peralta \(-RD\$1,400\.00\)/.test(await warns()), 'y si se manda sin agregarlo, quien aprueba lo ve');
  await page.click(V + '[data-act="nom-reopen"]'); await page.waitForSelector(V + '[data-act="nom-send"]'); await mark('q1', 'juan', 2, { e: 'ok', p: 'ok', s: 'ok' }); await until(async () => !(await page.$(V + '[data-act="nom-pend"]')));

  // Si cambian lo acordado con un maestro (o lo que se le había pagado), se dice.
  const agree = (agreed, before) => page.evaluate(async ([a, b]) => { const d = RT.db.doc('workers/domingo'), j = JSON.parse(JSON.stringify((await d.get()).data().jobs)); Object.assign(j[0], { agreed: a, before: b }); await d.update({ jobs: j }); }, [agreed, before]);
  await adv({ w: 'domingo', pct: 45, gross: 6000 }); await page.click('#na-form button[type=submit]'); await closed(); await wait();
  // Otro avance del mismo trabajo, puesto a la vez en otro teléfono (en uno solo no se puede).
  await page.evaluate(async () => { const d = RT.db.doc('nominas/q2'), n = JSON.parse(JSON.stringify((await d.get()).data())), l = n.lines.find((x) => x.t === 'maestro'); await d.update({ lines: [...n.lines, { ...l, id: 'otro', gross: 4000 }] }); }); await until(async () => (await page.$$(V + '[data-act="nom-line"][data-id="otro"]')).length === 1);
  check(!/lo acordado|se le había pagado/.test(await view()), 'dos avances del mismo trabajo no se toman por un cambio');
  await agree(900000, 330000); await wait(); t = await view();
  check(/Subió lo acordado: Domingo Reyes, Varilla de los 4 niveles: RD\$850,000\.00 → RD\$900,000\.00/.test(t) && /Cambió lo que se le había pagado: Domingo Reyes, Varilla de los 4 niveles: RD\$380,000\.00 → RD\$370,000\.00/.test(t), 'si subieron lo acordado con un maestro o cambiaron lo que se le había pagado, sale en lo que cambió');
  for (const l of (await nom('q2')).lines.filter((x) => x.t === 'maestro')) await drop(l.id, '#na-form'); await agree(850000, 340000); await wait();

  // Dos teléfonos sin señal pueden poner lo mismo en dos nóminas y mandar las dos: se avisa en las dos.
  await page.click(V + '[data-act="nom-send"]'); await page.waitForSelector(V + '[data-act="nom-sign"]');
  await page.evaluate(async () => { const n = JSON.parse(JSON.stringify((await RT.db.doc('nominas/q2').get()).data())); await RT.db.doc('nominas/otra').set({ ...n, number: 99, sheetId: 'otra', projectId: 'otra' }); }); await until(async () => /no se pague dos veces/.test(await warns()));
  check(/Esto está también en la Nómina 99, que no se pague dos veces: Wilkin Rosario, RD\$32,000\.00/.test(await warns()), 'si lo mismo está en dos nóminas mandadas, avisa');
  await page.evaluate(() => RT.db.doc('nominas/otra').delete()); await until(async () => !/no se pague dos veces/.test(await warns()));
  await page.click(V + '[data-act="nom-reopen"]'); await page.waitForSelector(V + '[data-act="nom-send"]');
  check(/Qué cambió desde la Nómina 12/.test(await view()) && /Trabajos aparteRD\$4,400\.00/.test(await view()) && /Ya no están: .*Domingo Reyes/.test(await view()), 'y la compara con la anterior');
  await go('proyectos'); await page.waitForSelector('#v-proyectos .list, #v-proyectos [data-act="open-project"], #v-proyectos button'); await wait(150);
  // 218,700 + 167,500 − 32,000 que ya se había contado en la 12.
  check(/35 % del presupuesto \(RD\$354,200\.00 de RD\$1,000,000\.00\)/.test(clean(await page.textContent('#v-proyectos'))), 'las dos entran en lo gastado de la obra, sin contar dos veces lo que no se cobró');

  /* ---------- 11. Borrar, recuperar y no mover las fechas ---------- */
  await go('nominas'); if (await page.$(V + '[data-act="nom-open"][data-id="q2"]')) await page.click(V + '[data-act="nom-open"][data-id="q2"]'); await page.waitForSelector(V + '[data-act="nom-del"]');
  await page.click(V + '[data-act="nom-del"]'); await page.click(V + '[data-act="nom-del-yes"]'); await until(async () => !(await nom('q2')));
  check(!(await nom('q2')) && /Nómina movida a la papelera/.test(await toast()), 'una nómina sin aprobar se puede borrar y va a la papelera');
  await page.click('#toast button'); await until(async () => !!(await nom('q2')));
  check((await nom('q2')).lines.length === 6, '«Deshacer» la trae de vuelta completa');
  await go('proyectos'); await wait(150); await page.click('#v-proyectos :is([data-id="palmas"])'); await page.waitForSelector('[data-act="proj-del"]'); await page.click('[data-act="proj-del"]');
  check(/Este proyecto tiene 2 nóminas: no se puede eliminar/.test(clean(await page.textContent('#proj-del-box'))) && !(await page.$('[data-act="proj-del-yes"]')), 'una obra con nóminas no se puede eliminar');
  await esc();
  await go('asistencia'); await wait(150); await page.click('#v-asistencia [data-act="att-start"]'); await page.waitForSelector('#att-start-d'); await page.fill('#att-start-d', plus(Q2, 3)); await wait();
  check(/La Nómina 12 .* ya se aprobó con esas fechas: esa quincena no se puede mover/.test(clean(await page.textContent('#att-start-msg'))) && (await page.isDisabled('#att-start-go')), 'y las fechas de una quincena aprobada no se mueven');
  await esc();

  /* ---------- 12. En otro aparato, con el respaldo ---------- */
  const pc = await mk('computadora', { viewport: { width: 1440, height: 900 } });
  const bk = await page.evaluate(async () => { const d = await RT.exportAll(), b64 = (buf) => { let s = ''; for (const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s); }; return { docs: d.docs, files: d.files.map((f) => ({ ...f, buf: b64(f.buf) })) }; });
  await pc.evaluate(async (d) => { await RT.importAll({ docs: d.docs, files: d.files.map((f) => ({ ...f, buf: Uint8Array.from(atob(f.buf), (c) => c.charCodeAt(0)).buffer })) }); }, bk);
  await pc.waitForTimeout(300); await pc.click('[data-act="backup-later"]', { timeout: 1500 }).catch(() => {});
  await pc.click('.tabs [data-tab="nominas"]'); await pc.click(V + '[data-act="nom-open"][data-id="q1"]'); await pc.waitForSelector(V + '.nom-tbl');
  check((await total(pc)) === 'RD$218,700.00' && !/no es igual/.test(await view(pc)) && (await hasFile(second.photoId, pc)) > 1000, 'en la computadora, con el respaldo: la misma nómina, con sus fotos y su código');
  const luis = await pc.$$eval(V + '.nom-tbl tbody tr', (rs) => rs.map((r) => [...r.children].map((c) => c.textContent.trim())).find((r) => /Luis/.test(r[0])));
  check(luis.filter((x) => x === 'Ap').length === 2 && luis.includes('0.5') && luis.includes('9.5') && luis.includes('RD$10,450.00'), 'la tabla de los 14 días: los dos del muro salen como «Ap» y no se pagan otra vez');
  check(await pc.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'cabe en la pantalla de la computadora');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth); check(wide <= 390, 'y en la del teléfono (' + wide + ' px)');

  await browser.close();
  server.close();
  console.log(problems.length ? 'problemas:\n- ' + problems.join('\n- ') : 'problemas: ninguno');
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error((e.stack || e.message).slice(0, 1500)); process.exit(1); });
