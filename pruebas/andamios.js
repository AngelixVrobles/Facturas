// Los andamios son de uno de los socios y él paga esos días: «And» en el pase de lista (todo el día o medio), fuera de los días
// y del pago; la lista de quién y qué días en la pantalla, el PDF y el Excel; y en la nómina, cuánto fue y quién estuvo, para que
// lo sepa quien manda el dinero, sin que sume en el total ni nadie lo cobre dos veces.
// Los montos que se esperan están sacados a mano, no con el código de la app.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '..');
const SP = process.env.PRUEBAS_TMP || path.join(require('os').tmpdir(), 'facturas-pruebas');
const OUT = path.join(SP, 'test-andamios');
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
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const pdfText = (f) => clean(execFileSync('pdftotext', ['-layout', f, '-']).toString());

// Hoy es el lunes 2 de noviembre de 2026. Q1 va del domingo 4 al sábado 17 de octubre; Q2, del 18 al 31.
const NOW = '2026-11-02T12:00:00', Q1 = '2026-10-04', Q2 = '2026-10-18';
const PEOPLE = [['juan', 'Juan Peralta', 'Ayudante', 1100], ['luis', 'Luis Féliz', 'Ayudante', 1100], ['santo', 'Santo Encarnación', 'Ayudante', 1100], ['ramon', 'Ramón Castro', 'Albañil', 2200], ['wilkin', 'Wilkin Rosario', 'Carpintero', 2400]];

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/facturas/`;
  const browser = await chromium.launch();
  const mk = async (name, o) => {
    const ctx = await browser.newContext({ locale: 'es-DO', timezoneId: 'America/Santo_Domingo', acceptDownloads: true, ...o });
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(8000);
    await pg.clock.setFixedTime(new Date(NOW + '-04:00'));
    pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) problems.push(name + ' consola: ' + m.text()); });
    pg.on('pageerror', (e) => problems.push(name + ' error de página: ' + e.message));
    await pg.goto(BASE);
    await pg.waitForSelector('.empty h2');
    return pg;
  };
  const page = await mk('teléfono', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.evaluate(async ({ PEOPLE, Q1 }) => {
    const db = RT.db, ok = { e: 'ok', p: 'ok', s: 'ok' }, at = '2026-09-01T10:00:00.000Z';
    await db.doc('settings/general').set({ company: 'CONSTRUCTORA DEMO, S.R.L.', preparedBy: 'Oficina' });
    await db.doc('projects/palmas').set({ name: 'Residencial Las Palmas', createdAt: at });
    await db.doc('projects/mirador').set({ name: 'Torre Mirador', createdAt: '2026-09-02T10:00:00.000Z' });
    let seq = 0;
    for (const [id, name, role, pay] of PEOPLE) await db.doc('workers/' + id).set({ projectId: 'palmas', name, role, pay, active: true, seq: ++seq, createdAt: at });
    await db.doc('workers/otro').set({ projectId: 'mirador', name: 'LUIS FELIZ', role: 'Ayudante', pay: 1000, active: true, seq: 1, createdAt: at });
    // De lunes a viernes, todos menos Ramón, que esa quincena no tiene nada marcado.
    const marks = {};
    for (const [id] of PEOPLE) { marks[id] = {}; if (id !== 'ramon') for (const k of [1, 2, 3, 4, 5, 8, 9, 10, 11, 12]) marks[id][k] = { ...ok }; }
    await db.doc('asistencia/q1').set({ projectId: 'palmas', start: Q1, days: 14, workers: PEOPLE.map((p) => p[0]), marks, surprise: {}, entryLimit: '7:30', exitFrom: '5:00', createdAt: at });
    // En la otra obra: medio día en los andamios el jueves 8 y, el lunes 12 (feriado, medio día para todos), todo ese rato.
    await db.doc('asistencia/m1').set({ projectId: 'mirador', start: Q1, days: 14, workers: ['otro'], marks: { otro: { 4: { ...ok, a: 'half' }, 8: { ...ok, a: 'all' } } }, surprise: {}, half: { 8: true }, createdAt: at });
  }, { PEOPLE, Q1 });
  await page.waitForTimeout(300);
  await page.click('[data-act="backup-later"]', { timeout: 1500 }).catch(() => {});

  const V = '#v-nominas ', A = '#v-asistencia ';
  const wait = (ms = 60) => page.waitForTimeout(ms);
  const until = async (fn, ms = 6000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v || Date.now() - t0 > ms) return v; await wait(50); } };
  const go = (t, pg = page) => pg.evaluate((x) => document.querySelector(`.tabs [data-tab="${x}"]`).click(), t);
  const day = (k, pg = page) => pg.evaluate((x) => [...document.querySelectorAll('#v-asistencia .att-days [data-act="att-day"]')].find((b) => b.dataset.k === String(x)).click(), k);
  const row = (name, pg = page) => pg.locator('.att-row', { hasText: name });
  const val = async (name) => clean(await row(name).locator('.att-val').textContent());
  const chip = (name) => row(name).locator('.am-and');
  const part = (name, v) => row(name).locator(`.att-and [data-act="att-and"][data-v="${v}"]`);
  const mark = (name, f, v) => row(name).locator(`[data-act="att-mark"][data-f="${f}"][data-v="${v}"]`).click();
  // Lo que quedó guardado de un día (la app guarda un momento después de tocar).
  const saved = async (wid, k, id = 'q1') => { await wait(450); return page.evaluate(async ([i, w, d]) => ((((await RT.db.doc('asistencia/' + i).get()).data() || {}).marks || {})[w] || {})[d], [id, wid, k]); };
  const nom = (id = 'q1') => page.evaluate(async (i) => (await RT.db.doc('nominas/' + i).get()).data(), id);
  const text = async (sel, pg = page) => clean(await pg.textContent(sel).catch(() => ''));
  const view = (pg = page) => text('#v-nominas', pg);
  const total = (pg = page) => text(V + '.bigtotal b', pg);
  const warns = () => text(V + '.nom-warns');
  const closed = () => page.waitForFunction(() => document.querySelector('#sheet-root').hidden);
  const esc = async () => { await page.keyboard.press('Escape'); await closed(); };
  // Las filas de un cuadro de la nómina: «nombre | texto | monto».
  const sec = (title, pg = page) => pg.$$eval('#v-nominas .nom-sec', (xs, t) => { const s = xs.find((x) => x.querySelector('h2').textContent.trim() === t); return s ? { total: (s.querySelector('.nom-h b') || {}).textContent || '', all: s.textContent.replace(/\s+/g, ' ').trim(), rows: [...s.querySelectorAll('.nl')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()) } : null; }, title);
  const download = async (sel, name) => { await page.click(sel); await page.waitForSelector('[data-act="ready-save"]', { timeout: 30000 }); const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="ready-save"]')]); const f = path.join(OUT, name); await dl.saveAs(f); await page.click('.sheet-h [data-act="sheet-close"]'); return f; };
  const book = (f) => JSON.parse(execFileSync('python3', ['-I', '-c', `
import openpyxl, sys, json
wb = openpyxl.load_workbook(sys.argv[1])
print(json.dumps({ws.title: [[[c.value, c.fill.fgColor.rgb if c.fill.fill_type == 'solid' else ''] for c in r] for r in ws.iter_rows()] for ws in wb.worksheets}, default=str))`, f], { maxBuffer: 3e7 }).toString());
  const rowOf = (sheet, name) => sheet.find((r) => r.some((c) => c[0] === name)) || [];

  /* ---------- 1. Marcarlo en el pase de lista ---------- */
  await go('asistencia'); await page.waitForSelector('.att-row');
  let pdf = pdfText(await download(A + '[data-act="att-pdf"]', 'sin-andamios.pdf')), xl = book(await download(A + '[data-act="att-xlsx"]', 'sin-andamios.xlsx'));
  check(!/And\b|andamio/i.test(pdf) && !/andamio/i.test(JSON.stringify(xl)) && !/andamio/i.test(await text('#att-sum')), 'si nadie estuvo en los andamios, el resumen, el PDF y el Excel salen como siempre');
  await day(4); await wait();
  check(await page.locator('.am-and').count() === 5 && await chip('Luis Féliz').getAttribute('aria-pressed') === 'false' && await val('Luis Féliz') === '1' && !(await page.$('.att-and')), 'cada persona tiene su «And», sin marcar');
  await chip('Luis Féliz').click(); await wait();
  check(await val('Luis Féliz') === '0' && await chip('Luis Féliz').getAttribute('aria-pressed') === 'true' && /En los andamios: lo paga el socio/.test(await row('Luis Féliz').textContent()) && await part('Luis Féliz', 'all').getAttribute('aria-pressed') === 'true', 'con «And» ese día no suma, y dice que lo paga el socio');
  let m = await saved('luis', 4);
  check(JSON.stringify(m) === JSON.stringify({ e: 'ok', p: 'ok', s: 'ok', a: 'all' }), 'se guarda sin tocar la entrada, el pase ni la salida: ' + JSON.stringify(m));
  await part('Luis Féliz', 'half').click(); await wait();
  check(await val('Luis Féliz') === '0.5' && (await saved('luis', 4)).a === 'half', '«Medio día»: la otra mitad sí cuenta');
  await part('Luis Féliz', 'all').click(); await wait(); check(await val('Luis Féliz') === '0' && (await saved('luis', 4)).a === 'all', 'y se puede volver a «Todo el día»');
  await chip('Luis Féliz').click(); await wait(); m = await saved('luis', 4);
  check(await val('Luis Féliz') === '1' && !(await page.$('.att-and')) && !('a' in m), 'tocar «And» otra vez lo quita, sin dejar nada guardado');
  await day(6); await wait(); await chip('Santo Encarnación').click(); await wait(); m = await saved('santo', 6);
  check(m.e === 'ok' && m.a === 'all' && await val('Santo Encarnación') === '0', 'en un día sin marcar, «And» marca también la entrada: el que estuvo en los andamios vino');
  await page.click(A + '[data-act="att-all"][data-f="s"]'); await wait(); check((await saved('santo', 6)).a === 'all' && (await saved('santo', 6)).s === 'ok', '«Salida: todos ✓» no lo borra');
  await mark('Santo Encarnación', 'e', 'x'); await wait(); m = await saved('santo', 6);
  check(m.e === 'x' && !('a' in m) && await chip('Santo Encarnación').getAttribute('aria-pressed') === 'false', 'si se marca que no vino, «And» se quita solo');
  await chip('Santo Encarnación').click(); await wait(); check((await saved('santo', 6)).e === 'ok', 'y ponerle «And» a quien decía que no vino lo pone como que vino');
  // Ese sábado queda como estaba: sin nada.
  await page.evaluate(async () => { const r = RT.db.doc('asistencia/q1'), x = JSON.parse(JSON.stringify((await r.get()).data())); for (const w of Object.keys(x.marks)) delete x.marks[w][6]; await r.update({ marks: x.marks }); }); await wait(150);
  // Lo de esta quincena: Luis, jueves 8 y viernes 9; Santo, medio jueves; Ramón, solo lunes 5 y martes 6, los dos en los andamios.
  await day(4); await wait(); await chip('Luis Féliz').click(); await chip('Santo Encarnación').click(); await part('Santo Encarnación', 'half').click();
  await day(5); await wait(); await chip('Luis Féliz').click();
  await day(1); await wait(); await chip('Ramón Castro').click(); await day(2); await wait(); await chip('Ramón Castro').click(); await saved('ramon', 2);

  /* ---------- 2. El resumen, el PDF y el Excel del pase de lista ---------- */
  const sum = async () => page.$$eval('#att-sum table.sum tr', (xs) => xs.map((x) => [...x.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' | ')).join('\n'));
  let t = await sum();
  // Luis 8 × 1,100; Santo 9.5 × 1,100; Juan 10 × 1,100; Wilkin 10 × 2,400; Ramón, nada.
  check(/^Luis Féliz2 días en andamios \| 8 \| RD\$8,800\.00$/m.test(t) && /^Santo Encarnación0\.5 días en andamios \| 9\.5 \| RD\$10,450\.00$/m.test(t) && /^Ramón Castro2 días en andamios \| 0 \| RD\$0\.00$/m.test(t) && /^Total \| 37\.5 \| RD\$54,250\.00$/m.test(t), 'el resumen: los días en los andamios aparte, y sin sumar en los días ni en el pago');
  t = await text('#att-sum');
  check(t.includes('En los andamios: Luis Féliz, jueves 8 oct y viernes 9 oct; Santo Encarnación, jueves 8 oct (medio día); Ramón Castro, lunes 5 oct y martes 6 oct. Esos días no suman aquí: los paga el socio dueño de los andamios.'), 'y dice quién estuvo y qué días');
  check(!/pero no la salida/.test(t), 'a quien estuvo todo el día en los andamios no se le pide la salida');
  const f = await download(A + '[data-act="att-pdf"]', 'planilla.pdf'); pdf = pdfText(f);
  check((pdf.match(/½ And\b/g) || []).length === 2 && (pdf.match(/(?<!½ )\bAnd\b/g) || []).length === 6 && /And = ese día trabajó en los andamios: no suma en «Días» ni en «Pago», lo paga el socio \(½ And = solo medio día\)/.test(pdf) && /Total a pagar: RD\$54,250\.00/.test(pdf), 'el PDF de la planilla lleva «And» en esos días, su columna y la nota');
  execFileSync('pdftoppm', ['-r', '80', '-png', '-singlefile', f, path.join(OUT, 'planilla')]);
  xl = book(await download(A + '[data-act="att-xlsx"]', 'planilla.xlsx'));
  const head = xl.Resumen[4].map((c) => c[0]), col = head.indexOf('En los andamios (lo paga el socio)');
  check(col === 11 && rowOf(xl.Resumen, 'Luis Féliz')[col][0] === '2 días: jueves 8 oct y viernes 9 oct' && rowOf(xl.Resumen, 'Santo Encarnación')[col][0] === '0.5 días: jueves 8 oct (medio día)' && !rowOf(xl.Resumen, 'Juan Peralta')[col][0] && rowOf(xl.Resumen, 'Luis Féliz')[2][0] === 8 && xl.Resumen[xl.Resumen.length - 1][10][0] === 54250, 'el Excel lo trae en su columna');
  // En la hoja «Planilla» cada día ocupa tres casillas a partir de la cuarta.
  const shade = (name) => { const r = rowOf(xl.Planilla, name), out = []; for (let k = 0; k < 14; k++) { const c = [0, 1, 2].filter((q) => r[3 + k * 3 + q][1] === 'FFD5E0F0').length; if (c) out.push(k + ':' + c); } return out.join(' '); };
  check(shade('Luis Féliz') === '4:3 5:3' && shade('Santo Encarnación') === '4:3' && shade('Ramón Castro') === '1:3 2:3' && shade('Juan Peralta') === '' && /Sombreado = ese día trabajó en los andamios/.test(JSON.stringify(xl.Planilla)), 'y en la planilla esas casillas van sombreadas, con su nota');
  pdf = pdfText(await download(A + '[data-act="att-blank"]', 'en-blanco.pdf'));
  check(/And = ese día trabajó en los andamios: no suma en la nómina, lo paga el socio\./.test(pdf), 'la planilla en blanco explica «And», para anotarlo a mano');

  /* ---------- 3. La nómina no los paga, pero los enseña ---------- */
  await go('nominas'); await page.waitForSelector(V + '.nom-make');
  await page.click(V + '[data-act="nom-new"][data-id="q1"]'); await page.waitForSelector('#nn-form'); await page.fill('#nn-no', '12'); await page.click('#nn-form button[type=submit]'); await page.waitForSelector(V + '.nsteps');
  check((await total()) === 'RD$54,250.00', 'el total no los lleva: ' + (await total()));
  const AND = 'Andamios (no suman)', aside = (pg = page) => text(V + '.bt-and', pg);
  let s = await sec(AND);
  check(s && s.total === '4.5 días' && /Los paga el socio dueño de los andamios, no esta nómina: se ponen para que lo sepa quien manda el dinero\. Falta poner cuánto fue\./.test(s.all) && s.rows.length === 3 && /Luis Féliz2 díasjueves 8 oct y viernes 9 oct$/.test(s.rows[0]) && /Santo Encarnación0\.5 díasjueves 8 oct \(medio día\)$/.test(s.rows[1]) && /Ramón Castro2 díaslunes 5 oct y martes 6 oct$/.test(s.rows[2]), 'su propio cuadro: quién estuvo, qué días y cuántos');
  check((await aside()) === 'Aparte, andamios: 4.5 días (no suman)', 'y al lado del total, para que lo vea quien manda el dinero: ' + (await aside()));
  s = await sec('Personas del pase de lista');
  check(/Ramón CastroRD\$0\.00Solo estuvo en los andamios.*2 días en andamios$/.test(s.rows.find((x) => /Ramón/.test(x))) && !/no la salida/.test(await warns()), 'quien solo estuvo en los andamios sale en cero');
  await page.click(V + '[data-act="nom-person"][data-id="luis"]'); await page.waitForSelector('.nd-days');
  const cells = await page.$$eval('.nd-day', (xs) => xs.map((x) => x.querySelector('span').textContent.trim() + '=' + x.querySelector('b').textContent.trim())); t = await text('#sheet-root');
  check(cells.filter((x) => /=And$/.test(x)).join(' ') === 'J 8=And V 9=And' && /8 días × RD\$1,100\.00/.test(t) && /En los andamios \(And\): jueves 8 oct y viernes 9 oct; eso lo paga el socio\./.test(t), 'el desglose de la persona: esos días dicen «And»');
  await esc();

  /* ---------- 4. Cuánto fue: se pone para que se sepa, y no suma ---------- */
  const toast = () => page.waitForFunction(() => { const x = document.querySelector('#toast'); return x && !x.hidden && x.textContent.trim(); }).then((h) => h.jsonValue());
  const amount = async (o) => { for (const k of ['what', 'amount', 'payer', 'note']) if (k in o) await page.fill('#nd-' + k, String(o[k])); };
  const put = async () => { await page.click('#nd-form button[type=submit]'); await closed(); await wait(); };
  await page.click(V + '[data-act="nom-add-and"]'); await page.waitForSelector('#nd-form');
  t = await text('#sheet-root');
  check(/Se pone para que lo sepa quien manda el dinero\. No suma en el total de la nómina, y nadie firma por esto aquí\./.test(t) && /Si ese dinero se entrega con esta nómina, no va aquí: ponlo como avance a quien lo recibe, para que sume y firme\./.test(t) && await page.inputValue('#nd-payer') === 'El socio', 'el formulario dice para qué es y qué hacer si ese dinero sí sale de la nómina');
  await page.click('#nd-form button[type=submit]'); check(/Escribe qué es\./.test(await toast()), 'pide qué es');
  await amount({ what: 'Andamio de metal' }); await page.click('#nd-form button[type=submit]'); await wait(); check(/Escribe el monto\./.test(await toast()), 'y el monto');
  await amount({ amount: '-500' }); await page.click('#nd-form button[type=submit]'); await wait(); check(!(await page.$eval('#sheet-root', (e) => e.hidden)) && (await nom()).lines.length === 0, 'que no puede ser negativo');
  await amount({ amount: '55,000' }); await put();
  let ln = (await nom()).lines;
  check(ln.length === 1 && ln[0].t === 'andamio' && ln[0].what === 'Andamio de metal' && ln[0].amount === 55000 && ln[0].payer === 'El socio' && !ln[0].wid, 'se guarda como andamio, sin ser de ninguna persona: ' + JSON.stringify(ln[0]));
  check((await total()) === 'RD$54,250.00' && (await aside()) === 'Aparte, andamios: RD$55,000.00 · 4.5 días (no suman)', 'el total queda igual, y al lado dice cuánto fue: ' + (await total()) + ', ' + (await aside()));
  s = await sec(AND);
  check(s.total === 'RD$55,000.00' && s.rows.length === 4 && /^Andamio de metalRD\$55,000\.00Lo paga el socio$/.test(s.rows[0]) && /Quién estuvo4\.5 días/.test(s.all) && !/Falta poner cuánto fue/.test(s.all), 'el cuadro lleva el monto y, debajo, quién estuvo: ' + s.rows[0]);
  const parts = async (pg = page) => pg.$$eval(V + '.nom-col table.sum tr', (xs) => xs.map((x) => [...x.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' | ')));
  t = await parts();
  check(t.indexOf('Total | RD$54,250.00') === t.length - 2 && t[t.length - 1] === 'Andamios (no suman)4.5 días · los paga el socio | RD$55,000.00', '«De qué se compone»: los andamios debajo del total, no dentro: ' + t.slice(-2).join(' / '));
  check(!/andami/i.test(await warns()), 'no sale como algo raro, porque no suma');
  await page.click(V + '[data-act="nom-add-and"]'); await page.waitForSelector('#nd-form');
  await amount({ what: 'Reparación de andamio', amount: 3000, payer: 'Los socios', note: 'Se partió una cruceta' }); await put();
  s = await sec(AND); const rp = (await nom()).lines.find((l) => l.amount === 3000).id;
  check(s.total === 'RD$58,000.00' && s.rows.some((x) => /^Reparación de andamioRD\$3,000\.00Lo pagan los socios\s?Se partió una cruceta$/.test(x)), 'se puede poner más de uno, con quién lo paga y una nota: ' + s.rows[1]);
  await page.click(V + `[data-act="nom-line"][data-id="${rp}"]`); await page.waitForSelector('#nd-form'); check(await page.inputValue('#nd-payer') === 'Los socios' && await page.inputValue('#nd-amount') === '3000', 'al tocarlo se abre con lo que tenía'); await amount({ amount: 2000 }); await put();
  check((await sec(AND)).total === 'RD$57,000.00' && (await total()) === 'RD$54,250.00' && (await nom()).lines.length === 2, 'y se cambia sin agregar otro');
  t = (await nom()).hist.map((x) => x.what).join(' / ');
  check(/Agregó lo de los andamios, que no suma \(Andamio de metal\): RD\$55,000\.00/.test(t) && /Cambió lo de los andamios, que no suma \(Reparación de andamio\): RD\$2,000\.00/.test(t), 'el historial dice quién lo puso y que no suma');
  await page.click(V + '[data-act="nom-add-and"]'); await page.waitForSelector('#nd-form');
  const opts = (id) => page.$$eval(`#${id} option`, (xs) => xs.map((x) => x.value)); t = await opts('dl-nd-what');
  check(t.includes('Andamio de metal') && t.includes('Reparación de andamio') && t.length === 2 && (await opts('dl-nd-payer')).join() === 'El socio,Los socios' && await page.inputValue('#nd-payer') === 'El socio', 'sugiere lo que ya se ha escrito, sin repetirlo: ' + t.join(', ')); await esc();
  await page.click(V + '[data-act="nom-add-job"]'); await page.waitForSelector('#nj-form'); check(!(await opts('dl-nj-what')).some((x) => /andami/i.test(x)), 'sin mezclarlo con las sugerencias de los trabajos aparte'); await esc();

  /* ---------- 5. Que no se paguen también aquí ---------- */
  const job = async (o) => {
    await page.click(V + '[data-act="nom-add-job"]'); await page.waitForSelector('#nj-form');
    await page.selectOption('#nj-wid', o.w); await page.fill('#nj-day', o.d); if (o.to) { await page.click('[data-act="nj-more"]'); await page.fill('#nj-to', o.to); }
    if (o.time) await page.click(`[data-act="nj-time"][data-v="${o.time}"]`);
    await page.fill('#nj-what', o.what); await page.fill('#nj-place', 'Fachada norte'); await page.fill('#nj-qty', o.qty || '1'); await page.fill('#nj-by', 'Ing. Residente');
    if (o.price) await page.fill('#nj-price', String(o.price));
    if (o.amount) { if (o.time !== 'fuera') await page.click('[data-act="nj-way"][data-v="monto"]'); await page.fill('#nj-amount', String(o.amount)); }
    if (o.rep) await page.check('#nj-rep');
  };
  const save = async () => { await page.click('#nj-form button[type=submit]'); await closed(); await wait(); };
  await job({ w: 'luis', d: '2026-10-08', what: 'Picar pared', price: 2500 });
  check((await text('#nj-res')) === 'Ese día estuvo en los andamios: lo paga el socio.' && !(await page.isVisible('#nj-and')), 'un trabajo en otro oficio ese mismo día no entra: ya lo paga el socio');
  await page.click('#nj-form button[type=submit]'); await wait(); check(!(await page.$eval('#sheet-root', (e) => e.hidden)) && (await nom()).lines.length === 2, 'y no lo deja guardar');
  await page.fill('#nj-what', 'Andamio de metal'); await wait();
  check(await page.isVisible('#nj-and') && /Los andamios no van aquí: los paga el socio\. Marca a esa persona con «And» en el pase de lista; el monto va en «Andamios», que no suma\./.test(await text('#nj-and')), 'al escribir «andamio» en qué hizo, dice que eso no va aquí');
  await esc();
  await job({ w: 'luis', d: '2026-10-08', to: '2026-10-09', what: 'Muro del patio', amount: 5000, rep: true });
  check((await text('#nj-res')) === 'Esos días estuvo en los andamios: los paga el socio.', 'ni un trabajo por un solo precio en lugar de esos días');
  await esc();
  await job({ w: 'luis', d: '2026-10-08', what: 'Andamio de metal', amount: 5000 }); await save();
  t = await warns();
  check((await total()) === 'RD$59,250.00' && /Luis Féliz estuvo en los andamios el jueves 8 oct \(eso lo paga el socio\) y además cobra aquí un trabajo de ese día: revisa que no sea lo mismo pagado dos veces\./.test(t), 'un precio acordado además del día se deja, pero avisa que ese día ya lo paga el socio');
  check(/Trabajo aparte de Luis Féliz \(jueves 8 oct\): dice «Andamio de metal» y suma en esta nómina\. Los andamios los paga el socio: si es solo para que se sepa, va en «Andamios»\./.test(t), 'y avisa de todo lo que hable de andamios');
  check(/Luis Féliz está marcado también en Torre Mirador en 2 de los mismos días\./.test(t), 'si esos días está marcado en otra obra, también lo dice, aunque aquí fueran de andamios');
  await job({ w: 'luis', d: '2026-10-09', time: 'fuera', what: 'Vaciar columna', amount: 1500 }); await save();
  check(!/estuvo en los andamios el .*viernes/.test(await warns()), 'lo que hizo después de la salida no es lo de los andamios: no avisa');
  await job({ w: 'santo', d: '2026-10-08', what: 'Picar pared', price: 2500 });
  check(/× 0\.5 días = RD\$700\.00/.test(await text('#nj-res')), 'medio día en los andamios y medio picando: el completivo es solo de su medio día'); await save();
  // 54,250 + 5,000 + 1,500 + 700; y sin el andamio, 56,450.
  check((await total()) === 'RD$61,450.00', 'con los tres trabajos: ' + (await total()));
  const wrong = (await nom()).lines.find((l) => l.t === 'aparte' && l.what === 'Andamio de metal').id;
  await page.click(V + `[data-act="nom-line"][data-id="${wrong}"]`); await page.waitForSelector('#nj-form'); await page.click('[data-act="nom-line-del"]'); await page.click('[data-act="nom-line-del"]'); await closed(); await wait();
  check((await total()) === 'RD$56,450.00' && !/andamio/i.test(await warns()), 'al quitar el andamio se van los avisos: ' + (await total()));

  /* ---------- 6. Mandada y aprobada ---------- */
  await page.click(V + '[data-act="nom-send"]'); await page.waitForSelector(V + '[data-act="nom-sign"]'); await page.click(V + '[data-act="nom-sign"]'); await page.waitForSelector('#ns-pad');
  check((await text('#ns-form .bt-and')) === 'Aparte, andamios: RD$57,000.00 · 4.5 días (no suman)' && /Aprobar RD\$56,450\.00/.test(await text('#ns-go')), 'quien aprueba lo ve antes de firmar, y firma solo por lo que paga la nómina');
  const box = await page.locator('#ns-pad').boundingBox(); await page.mouse.move(box.x + 40, box.y + 60); await page.mouse.down(); for (let i = 1; i < 14; i++) await page.mouse.move(box.x + 40 + i * 14, box.y + 60 + Math.sin(i) * 25); await page.mouse.up();
  await page.fill('#ns-name', 'Sr. Prueba'); await page.click('#ns-go'); await page.waitForSelector(V + '[data-act="nom-pay"]');
  let n = await nom();
  check(n.frozen.totals.and === 4.5 && n.frozen.totals.days === 37.5 && !(await page.$(V + '[data-act="nom-pay"][data-id="ramon"]')) && n.frozen.per.length === 4, 'aprobada: quien solo estuvo en los andamios no cobra ni firma aquí');
  check(n.frozen.totals.andPay === 57000 && n.frozen.totals.total === 56450 && n.frozen.totals.cash === 56450 && n.approval.total === 56450 && !/andami/i.test(JSON.stringify(n.frozen.per)) && /Efectivo para sacar: RD\$56,450\.00/.test(await view()), 'lo aprobado lleva el monto de los andamios, pero nadie lo cobra ni entra en el efectivo que hay que sacar');
  await page.click(V + `[data-act="nom-line"][data-id="${rp}"]`); await page.waitForSelector('#nd-form'); check(await page.isDisabled('#nd-amount') && !(await page.$('#nd-form button[type=submit]')) && !(await page.$('#nd-form [data-act="nom-line-del"]')) && !(await page.$(V + '[data-act="nom-add-and"]')), 'aprobada, ese monto ya no se cambia ni se quita'); await esc();
  const intact = async (f) => page.evaluate(async (g) => { const r = RT.db.doc('nominas/q1'), x = JSON.parse(JSON.stringify((await r.get()).data())); if (g) x.frozen.lines.find((l) => l.what === 'Andamio de metal').amount = g; await r.update({ frozen: x.frozen }); }, f);
  await intact(5000); await until(async () => /Lo guardado no es igual a lo que se aprobó/.test(await view())); check(/Lo guardado no es igual a lo que se aprobó/.test(await view()), 'si alguien cambia ese monto por fuera, el código de control lo descubre');
  await intact(55000); await until(async () => !/Lo guardado no es igual/.test(await view())); check(!/Lo guardado no es igual/.test(await view()), 'y con el monto de antes vuelve a cuadrar');
  pdf = pdfText(await download(V + '[data-act="nom-pdf"]', 'nomina.pdf'));
  check(/Andamios: los paga el socio, no suman en esta nómina\s+RD\$57,000\.00 · 4\.5 días/.test(pdf) && /Luis Féliz\s+Ayudante\s+jueves 8 oct y viernes 9 oct\s+2\b/.test(pdf) && /Ramón Castro\s+Albañil\s+lunes 5 oct y martes 6 oct\s+2\b/.test(pdf) && /And = estuvo en los andamios/.test(pdf) && /56,450\.00/.test(pdf), 'el PDF de la nómina trae la lista, para que el socio pague con ella');
  check(/Aparte, andamios: RD\$57,000\.00 · 4\.5 días \(no suman\)/.test(pdf) && /Andamio de metal\s+El socio\s+RD\$55,000\.00/.test(pdf) && /Reparación de andamio\s+Los socios\s+Se partió una cruceta\s+RD\$2,000\.00/.test(pdf) && /Total\s+RD\$56,450\.00\s+Andamios \(no suman\)\s+RD\$57,000\.00/.test(pdf), 'y cuánto fue: junto al total de arriba, en su cuadro y debajo de «De qué se compone»');
  t = pdf.slice(pdf.indexOf('Hoja de cobro')); check(/RD\$56,450\.00 en 4 cobros/.test(t) && !/[Aa]ndamio/.test(t), 'pero no en la hoja de cobro');
  xl = book(await download(V + '[data-act="nom-xlsx"]', 'nomina.xlsx'));
  check(!!xl.Andamios && ['Luis Féliz', 'Ayudante', 2, 'jueves 8 oct y viernes 9 oct'].every((x, k) => rowOf(xl.Andamios, 'Luis Féliz')[k][0] === x) && rowOf(xl.Andamios, 'Total de días')[2][0] === 4.5 && rowOf(xl['Nómina'], 'Luis Féliz').filter((c) => c[0] === 'And').length === 2, 'y el Excel, su hoja «Andamios»');
  check(['Andamio de metal', 'El socio', 55000].every((x, k) => rowOf(xl.Andamios, 'Andamio de metal')[k][0] === x) && rowOf(xl.Andamios, 'Reparación de andamio')[3][0] === 'Se partió una cruceta' && rowOf(xl.Andamios, 'Total, no suma en la nómina')[2][0] === 57000 && rowOf(xl['Nómina'], 'Total de la nómina')[2][0] === 56450 && rowOf(xl['Nómina'], 'Andamios (no suman)')[2][0] === 57000 && rowOf(xl['Nómina'], 'Días en los andamios')[2][0] === 4.5 && !/andami/i.test(JSON.stringify(xl.Cobros)), 'con cuánto fue, debajo del total en la primera hoja, y sin salir en «Cobros»');
  // Después de aprobada se sabe que Juan también estuvo en los andamios el miércoles.
  await go('asistencia'); await page.waitForSelector('.att-row'); await day(3); await wait(); await chip('Juan Peralta').click(); await saved('juan', 3);
  await go('nominas'); await wait(150); if (!(await page.$(V + '.nsteps'))) await page.click(V + '[data-act="nom-open"][data-id="q1"]'); await until(async () => /El pase de lista cambió después de mandarla/.test(await view())); t = await view();
  check((await total()) === 'RD$56,450.00' && /El pase de lista cambió después de mandarla \(Juan Peralta −1\)/.test(t), 'si se marca «And» con la nómina ya aprobada, lo aprobado no cambia y se dice');
  // Otro teléfono, sin señal, puso un monto de andamios cuando esta ya estaba mandada.
  const other = (on) => page.evaluate(async (add) => { const r = RT.db.doc('nominas/q1'), x = (await r.get()).data(), rest = x.lines.filter((l) => l.id !== 'tarde1'); await r.update({ lines: add ? [...rest, { id: 'tarde1', t: 'andamio', what: 'Andamio colgante', amount: 9000, payer: 'El socio', note: '', at: '2026-11-02T16:00:00.000Z' }] : rest }); }, on);
  await other(true); await until(async () => /Andamio colgante/.test(await view())); t = await view();
  check((await total()) === 'RD$56,450.00' && (await aside()) === 'Aparte, andamios: RD$57,000.00 · 4.5 días (no suman)' && /lo aprobado no lo tiene: Andamios \(Andamio colgante\)\. Si va en esta, toca «Corregir»; si no, ponlo en la próxima\./.test(t) && !(await sec('Para la próxima nómina')), 'un monto que llega de otro teléfono después de aprobada no cambia lo aprobado: se avisa');

  /* ---------- 7. La siguiente ---------- */
  await page.evaluate(async ([start, ids]) => { const ok = { e: 'ok', p: 'ok', s: 'ok' }, marks = {}; for (const w of ids) { marks[w] = {}; for (const k of [1, 2, 3, 4, 5, 8, 9, 10, 11, 12]) marks[w][k] = { ...ok }; } await RT.db.doc('asistencia/q2').set({ projectId: 'palmas', start, days: 14, workers: ids, marks, surprise: {}, createdAt: '2026-10-18T10:00:00.000Z' }); }, [Q2, PEOPLE.map((p) => p[0])]); await wait(200);
  await page.click('#back'); await page.click(V + '[data-act="nom-new"][data-id="q2"]'); await page.waitForSelector(V + '.nsteps');
  // Con un monto de andamios y nadie marcado con «And», algo falta: se dice hasta que se marque.
  await page.click(V + '[data-act="nom-add-and"]'); await page.waitForSelector('#nd-form'); await amount({ what: 'Andamio de metal', amount: 30000, payer: 'El socio' }); await put();
  t = await warns(); check((await total()) === 'RD$79,000.00' && /Hay RD\$30,000\.00 de andamios, pero en el pase de lista nadie tiene «And» en esta quincena: revisa si falta marcarlo\./.test(t), 'si se pone un monto y nadie estuvo en los andamios, avisa');
  await page.evaluate(async () => { const r = RT.db.doc('asistencia/q2'), x = JSON.parse(JSON.stringify((await r.get()).data())); x.marks.wilkin[9].a = 'all'; await r.update({ marks: x.marks }); }); await until(async () => !/nadie tiene «And»/.test(await warns()));
  check(!/nadie tiene «And»/.test(await warns()) && (await aside()) === 'Aparte, andamios: RD$30,000.00 · 1 día (no suman)', 'y al marcarlo se quita el aviso: ' + (await aside()));
  // Juan, Luis y Santo 10 × 1,100; Ramón 10 × 2,200; Wilkin 9 × 2,400.
  check((await total()) === 'RD$76,600.00', 'la siguiente, con su propio pase de lista: ' + (await total()));
  const pend = () => page.$$eval(V + '.nom-pend li', (xs) => xs.map((x) => [...x.children].slice(0, 3).map((c) => c.textContent.trim()).join(' | ')).join('\n'));
  check((await pend()) === 'Juan Peralta | -RD$1,100.00 | Se le pagó de más 1 día en la Nómina 12 (estuvo en los andamios: lo paga el socio)', 'propone descontar el día que ya se le había pagado, y dice por qué: ' + (await pend()));
  await page.click(V + '[data-act="nom-pend"]'); await until(async () => !(await page.$(V + '[data-act="nom-pend"]')));
  check((await total()) === 'RD$75,500.00' && !/y suma en esta nómina/.test(await warns()), 'y ese descuento no sale como algo raro: ' + (await total()));
  const diff = await page.$$eval(V + '.nd-list .nd', (xs) => xs.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  check(diff.some((x) => /^Días en los andamios1−3\.5 \(−78 %\) antes 4\.5$/.test(x)), 'los días en los andamios también se comparan con la anterior: ' + diff.filter((x) => /andamios/.test(x)).join());
  check(diff.some((x) => /^Andamios \(no suman\)RD\$30,000\.00−RD\$27,000\.00 \(−47 %\) antes RD\$57,000\.00$/.test(x)) && diff.indexOf(diff.find((x) => /^Andamios/.test(x))) > diff.indexOf(diff.find((x) => /^Trabajos aparte/.test(x))), 'y también cuánto fue: ' + diff.filter((x) => /^Andamios/.test(x)).join());

  /* ---------- 8. Cambiar las fechas de la quincena no lo pierde ---------- */
  await go('asistencia'); await page.waitForSelector(A + '[data-act="att-proj"]'); await page.locator('[data-act="att-proj"]', { hasText: 'Torre Mirador' }).click(); await until(async () => (await page.$$('.att-row')).length === 1);
  t = await text('#att-sum');
  check(/En los andamios: LUIS FELIZ, jueves 8 oct \(medio día\) y lunes 12 oct \(medio día\)\./.test(t) && /Total0\.5RD\$500\.00/.test(t), 'en un día que fue de medio día para todos, «And» es ese medio día');
  await page.click(A + '[data-act="att-start"]'); await page.waitForSelector('#att-start-d'); await page.fill('#att-start-d', '2026-10-11'); await page.dispatchEvent('#att-start-d', 'change'); await wait(200);
  await page.uncheck('#att-start-all').catch(() => {}); await page.click('#att-start-go'); await page.waitForSelector('#att-start-form', { state: 'detached' });
  const all = await page.evaluate(() => new Promise((r) => { const un = RT.db.collection('asistencia').onSnapshot((x) => { un(); r(x.docs.map((d) => d.data()).filter((d) => d.projectId === 'mirador')); }); }));
  const at = (iso) => { for (const x of all) { const k = Math.round((Date.parse(iso) - Date.parse(x.start)) / 864e5), q = (x.marks.otro || {})[k]; if (k >= 0 && k < x.days && q) return q; } return null; };
  check(!all.some((x) => x.start === Q1) && (at('2026-10-08') || {}).a === 'half' && (at('2026-10-12') || {}).a === 'all', 'al cambiar las fechas de las quincenas, «And» se queda en su día');

  /* ---------- 9. Que quepa: teléfono pequeño y computadora ---------- */
  await page.locator('[data-act="att-proj"]', { hasText: 'Residencial Las Palmas' }).click(); await until(async () => (await page.$$('.att-row')).length === 5);
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 760 }); await day(9); await wait(120);
    const fit = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll('.att-row')].filter((r) => { const b = r.getBoundingClientRect(); return [...r.querySelectorAll('button, .att-val')].some((x) => x.getBoundingClientRect().right > b.right - 5); }).length, cut: [...document.querySelectorAll('.att-who')].filter((x) => { const b = x.querySelector('b'), s = x.querySelector('small'); return b.scrollWidth > b.clientWidth + 1 && s.getBoundingClientRect().width > 24; }).length, and: !!document.querySelector('.att-and') }));
    check(fit.over <= 0 && !fit.out && !fit.cut && fit.and, `a ${w} px cabe todo en la fila, y si falta espacio se corta la función antes que el nombre`);
  }
  await go('nominas'); await wait(150); if (!(await page.$(V + '.nsteps'))) { await page.locator(V + '[data-act="nom-proj"][data-p="all"]').click({ timeout: 1000 }).catch(() => {}); await page.click(V + '[data-act="nom-open"][data-id="q1"]'); await page.waitForSelector(V + '.nsteps'); }
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 760 }); await wait(120);
    const fit = await page.$$eval('#v-nominas .nl, #v-nominas .bigtotal, #v-nominas table.sum', (xs) => ({ over: document.documentElement.scrollWidth - innerWidth, out: xs.filter((x) => { const b = x.getBoundingClientRect(); return [...x.querySelectorAll('b, span, small, td')].some((y) => y.getBoundingClientRect().right > b.right + 1); }).length }));
    check(fit.over <= 0 && !fit.out && !!(await page.$(V + '.nl .w-av.ic svg')), `la nómina con los andamios cabe a ${w} px: ` + JSON.stringify(fit));
  }
  const pc = await mk('computadora', { viewport: { width: 1440, height: 900 } });
  const bk = await page.evaluate(async () => (await RT.exportAll()).docs);
  await pc.evaluate(async (docs) => { await RT.importAll({ docs, files: [] }); }, bk);
  await pc.waitForTimeout(300); await pc.click('[data-act="backup-later"]', { timeout: 1500 }).catch(() => {});
  await go('asistencia', pc); await pc.waitForSelector(A + '.att-tbl'); await pc.click(A + '[data-act="att-prev"]'); await pc.waitForFunction(() => /4 al 17 de oct/.test(document.querySelector('#v-asistencia .att-period').textContent));
  const plan = (sel, name) => pc.$$eval(sel + ' tbody tr', (rs, x) => { const r = rs.find((y) => y.textContent.includes(x)); return r ? [...r.children].slice(1, 15).map((c) => c.textContent.replace(/\s+/g, ' ').trim() + (c.classList.contains('abs') ? '!' : '')) : []; }, name);
  let L = await plan(A + '.att-tbl', 'Luis Féliz'), S = await plan(A + '.att-tbl', 'Santo Encarnación');
  check(/And$/.test(L[4]) && /And$/.test(L[5]) && !/\d/.test(L[4]) && /0\.5 And$/.test(S[4]) && /1$/.test(L[3]) && /And = estuvo en los andamios\./.test(await text(A + '.att-plan', pc)), 'la planilla de la computadora: «And» el día entero y «0.5 And» el medio día');
  await go('nominas', pc); await pc.click(V + '[data-act="nom-open"][data-id="q1"]'); await pc.waitForSelector(V + '.nom-tbl');
  L = await plan(V + '.nom-tbl', 'Luis Féliz'); S = await plan(V + '.nom-tbl', 'Santo Encarnación');
  check(L[4] === 'And' && L[5] === 'And' && S[4] === '0.5And' && L[3] === '1' && /And = estuvo en los andamios, lo paga el socio/.test(await view(pc)) && (await sec(AND, pc)).rows.length === 5 && (await aside(pc)) === 'Aparte, andamios: RD$57,000.00 · 4.5 días (no suman)', 'y la nómina en la computadora, sin ponerlos en rojo como una falta');
  check(await pc.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'cabe en la pantalla de la computadora');
  const cut = await pc.$$eval(V + '.nom-tbl .c-aname b, ' + V + '.nom-tbl .c-aname small', (l) => ({ all: l.map((x) => x.textContent).join(' | '), cut: l.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent) }));
  check(/días? en andamios/.test(cut.all) && !cut.cut.length, 'y cuántos días estuvo en los andamios se lee completo debajo del nombre' + (cut.cut.length ? ': se corta ' + cut.cut.join(', ') : ''));

  await browser.close();
  server.close();
  console.log(problems.length ? 'problemas:\n- ' + problems.join('\n- ') : 'problemas: ninguno');
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error((e.stack || e.message).slice(0, 1500)); process.exit(1); });
