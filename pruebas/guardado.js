// Lo que se ve es siempre lo último que se guardó: aunque dos avisos lleguen en otro orden, aunque algo se borre enseguida
// y aunque una cosa no se haya podido guardar mientras otra sí.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '..');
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

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-DO', timezoneId: 'America/Santo_Domingo' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push('error de página: ' + e.message));
  // `tarde`: los avisos que salgan mientras está puesto llegan 150 ms después, o sea, después de los siguientes.
  // `lleno`: guardar ese documento tarda un poco y al final falla, como cuando no queda espacio.
  await page.addInitScript(() => {
    const st = window.setTimeout, put = IDBObjectStore.prototype.put;
    window.setTimeout = (f, ms, ...a) => st(f, !ms && window.tarde ? 150 : ms, ...a);
    IDBObjectStore.prototype.put = function (v, k) {
      const r = put.call(this, v, k);
      if (k && k === window.lleno) { const t0 = performance.now(), sigue = () => { if (performance.now() - t0 < 300) this.get(k).onsuccess = sigue; else this.transaction.abort(); }; sigue(); }
      return r;
    };
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/facturas/`);
  await page.waitForSelector('.empty h2');
  await page.evaluate(() => document.querySelector('.tabs [data-tab="proyectos"]').click());
  const wait = (ms) => page.waitForTimeout(ms);
  const NAMES = ['Residencial Las Palmas', 'Torre Mirador', 'Capri', 'Malta'];
  const seen = async () => { const t = await page.textContent('#v-proyectos'); return NAMES.filter((n) => t.includes(n)).join(', '); };
  const save = (id, name) => page.evaluate(([i, n]) => RT.db.doc('projects/' + i).set({ name: n, createdAt: '2026-09-01T10:00:00.000Z' }), [id, name]);
  const late = (on) => page.evaluate((x) => { window.tarde = x; }, on);

  await late(true); await save('palmas', NAMES[0]); await late(false); await save('mirador', NAMES[1]); await wait(400);
  check((await seen()) === 'Residencial Las Palmas, Torre Mirador', 'dos obras guardadas seguidas salen las dos, aunque el primer aviso llegue de último: ' + (await seen()));

  await late(true); await save('capri', NAMES[2]); await late(false); await page.evaluate(() => RT.db.doc('projects/capri').delete()); await wait(400);
  check((await seen()) === 'Residencial Las Palmas, Torre Mirador', 'lo que se borra enseguida no vuelve a salir: ' + (await seen()));

  const r = await page.evaluate(async () => {
    window.lleno = 'projects/malta';
    const ok = RT.db.doc('projects/capri').set({ name: 'Capri', createdAt: '2026-09-01T10:00:00.000Z' });
    const bad = RT.db.doc('projects/malta').set({ name: 'Malta', createdAt: '2026-09-01T10:00:00.000Z' }).then(() => 'guardada', (e) => 'falló: ' + e.code);
    await ok;
    return bad;
  });
  await wait(300);
  check(r.startsWith('falló') && (await seen()) === 'Residencial Las Palmas, Torre Mirador, Capri', `si una no se pudo guardar (${r}), no se queda en la pantalla como si estuviera: ` + (await seen()));
  await page.reload(); await page.waitForSelector('.tabs'); await page.evaluate(() => document.querySelector('.tabs [data-tab="proyectos"]').click()); await wait(400);
  check((await seen()) === 'Residencial Las Palmas, Torre Mirador, Capri', 'y al abrir la app otra vez sale lo mismo: ' + (await seen()));

  await browser.close();
  server.close();
  console.log(problems.length ? 'problemas:\n- ' + problems.join('\n- ') : 'problemas: ninguno');
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error((e.stack || e.message).slice(0, 1500)); process.exit(1); });
