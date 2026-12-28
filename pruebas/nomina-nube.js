// La nómina con la nube del equipo y dos teléfonos: el dueño la aprueba o la devuelve desde el suyo, los dos la trabajan sin
// señal y después se junta todo (líneas, cobros, fotos de las visitas), y una nómina cerrada se queda cerrada aunque en la
// nube aparezca cambiada o borrada.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '..');
const SP = process.env.PRUEBAS_TMP || path.join(require('os').tmpdir(), 'facturas-pruebas');
const OUT = path.join(SP, 'test-nomina-nube');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const app = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const file = path.join(ROOT, decodeURIComponent(u.pathname.replace(/^\/facturas\//, '')) || 'index.html');
  if (!u.pathname.startsWith('/facturas/') || !file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

// ---------- nube de prueba (como Supabase) ----------
const KEY = 'sb_publishable_prueba123';
const USERS = { 'yo@constructorademo.do': 'clave-yo-123', 'dueno@constructorademo.do': 'clave-dueno-456' };
const access = new Map(), refresh = new Map(), docs = new Map(), files = new Map();
let lastUs = 0;
function nowTs() { let us = Date.now() * 1000; if (us <= lastUs) us = lastUs + 1; lastUs = us; return new Date(Math.floor(us / 1000)).toISOString().replace('Z', String(us % 1000).padStart(3, '0') + '+00:00'); }
function toUs(s) { const m = /^(.*\.\d{3})(\d*)(Z|[+-]\d\d:\d\d)$/.exec(String(s)); if (!m) return Date.parse(s) * 1000; return Date.parse(m[1] + m[3]) * 1000 + Number((m[2] + '000').slice(0, 3)); }
const tok = () => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
function session(email) { const a = tok(), r = tok(); access.set(a, { email, exp: Date.now() + 3600e3 }); refresh.set(r, email); return { access_token: a, token_type: 'bearer', expires_in: 3600, refresh_token: r, user: { email } }; }
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, prefer, x-upsert', 'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS' };
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { ...CORS, 'content-type': type }); res.end(body == null ? '' : typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const nube = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks), u = new URL(req.url, 'http://x');
    if (req.method === 'OPTIONS') return send(res, 204);
    if (req.headers.apikey !== KEY) return send(res, 401, { message: 'Invalid API key' });
    if (u.pathname === '/auth/v1/token') {
      const j = JSON.parse(body.toString() || '{}');
      if (u.searchParams.get('grant_type') === 'password') return USERS[j.email] === j.password ? send(res, 200, session(j.email)) : send(res, 400, { error_description: 'Invalid login credentials' });
      const e = refresh.get(j.refresh_token); if (!e) return send(res, 400, {}); refresh.delete(j.refresh_token); return send(res, 200, session(e));
    }
    const a = access.get(String(req.headers.authorization || '').replace(/^Bearer /, ''));
    if (!a || a.exp < Date.now()) return send(res, 401, { message: 'JWT expired' });
    if (u.pathname === '/rest/v1/docs' && req.method === 'GET') {
      const since = toUs((u.searchParams.get('updated_at') || 'gte.1970-01-01T00:00:00.000Z').replace(/^gte\./, ''));
      const only = u.searchParams.get('path'), list = only && /^in\.\((.*)\)$/.exec(only), want = list ? new Set(list[1].split(',').map((x) => decodeURIComponent(x).replace(/^"|"$/g, ''))) : null;
      const rows = [...docs.values()].filter((d) => toUs(d.updated_at) >= since && (!want || want.has(d.path))).sort((x, y) => toUs(x.updated_at) - toUs(y.updated_at) || (x.path < y.path ? -1 : 1));
      const off = Number(u.searchParams.get('offset') || 0), lim = Number(u.searchParams.get('limit') || 1000);
      return send(res, 200, rows.slice(off, off + lim));
    }
    if (u.pathname === '/rest/v1/docs' && req.method === 'POST') {
      for (const r of JSON.parse(body.toString())) docs.set(r.path, { path: r.path, data: r.data, deleted: !!r.deleted, updated_at: nowTs() });
      return send(res, 201, null);
    }
    if (u.pathname === '/storage/v1/object/list/archivos' && req.method === 'POST') return send(res, 200, []);
    let m = /^\/storage\/v1\/object\/archivos\/(.+)$/.exec(u.pathname);
    if (m && req.method === 'POST') { files.set(decodeURIComponent(m[1]), { buf: body, type: req.headers['content-type'] }); return send(res, 200, { Key: 'archivos/' + m[1] }); }
    m = /^\/storage\/v1\/object\/authenticated\/archivos\/(.+)$/.exec(u.pathname);
    if (m && req.method === 'GET') { const f = files.get(decodeURIComponent(m[1])); return f ? send(res, 200, f.buf, f.type) : send(res, 400, { error: 'not_found' }); }
    return send(res, 404, { message: 'no existe' });
  });
});

const problems = [];
const check = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) problems.push(msg); };
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
async function until(fn, ms = 12000, step = 80) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v || Date.now() - t0 > ms) return v; await new Promise((r) => setTimeout(r, step)); } }
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (s, n) => { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
const now = new Date(), SAT = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 1) % 7 || 7)));
const Q2 = plus(SAT, -13), Q1 = plus(Q2, -14);
const V = '#v-nominas ';
const nom = (pg, id = 'q1') => pg.evaluate(async (i) => (await RT.db.doc('nominas/' + i).get()).data(), id);
const cloud = (id = 'q1') => (docs.get('nominas/' + id) || {});
const view = async (pg, sel = '#v-nominas') => clean(await pg.textContent(sel).catch(() => ''));
const closed = (pg) => pg.waitForFunction(() => document.querySelector('#sheet-root').hidden);
const esc = async (pg) => { await pg.keyboard.press('Escape'); await closed(pg); };
const syncNow = (pg) => pg.evaluate(() => RT.sync.syncNow());
const online = async (pg, on) => { await pg.context().setOffline(!on); await pg.waitForTimeout(60); };
const openNom = async (pg, id = 'q1') => { await pg.evaluate(() => document.querySelector('.tabs [data-tab="nominas"]').click()); if (await pg.$(V + '.nsteps')) await pg.click('#back'); await pg.click(V + `[data-act="nom-open"][data-id="${id}"]`); await pg.waitForSelector(V + '.nsteps'); };
const sign = async (pg, sel) => {
  const el = pg.locator(sel); await el.scrollIntoViewIfNeeded(); await pg.waitForTimeout(120);
  const b = await el.boundingBox(), x = b.x + b.width * 0.2, y = b.y + b.height * 0.6;
  await pg.mouse.move(x, y); await pg.mouse.down();
  for (let i = 1; i <= 12; i++) await pg.mouse.move(x + (b.width * 0.6 * i) / 12, y + Math.sin(i) * b.height * 0.25);
  await pg.mouse.up();
};
const pay = async (pg, pk, how = 'firma') => {
  await pg.click(V + `[data-act="nom-pay"][data-id="${pk}"]`); await pg.waitForSelector('.nompay');
  if (how === 'firma') { await sign(pg, '#np-pad'); await pg.click('#np-go'); }
  else if (how === 'nocobro') { await pg.click('#np-other summary'); await pg.click('[data-act="np-none"]'); await pg.click('[data-act="np-none"]'); }
  else { await pg.click('[data-act="np-undo"]'); await pg.click('[data-act="np-undo"]'); await pg.waitForSelector('#np-pad'); await esc(pg); return; }
  await pg.waitForSelector('[data-act="np-undo"]'); await esc(pg);
};
const adjust = async (pg, w, sg, amount, why) => { await pg.click(V + '[data-act="nom-add-aj"]'); await pg.waitForSelector('#nx-form'); await pg.selectOption('#nx-wid', w); await pg.click(`[data-act="nx-sign"][data-v="${sg}"]`); await pg.fill('#nx-amount', String(amount)); await pg.fill('#nx-why', why); await pg.click('#nx-form button[type=submit]'); await closed(pg); };

(async () => {
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  await new Promise((r) => nube.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${app.address().port}/facturas/`, NUBE = `http://127.0.0.1:${nube.address().port}`;
  const browser = await chromium.launch();
  const mk = async (name) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-DO', timezoneId: 'America/Santo_Domingo' });
    const pg = await ctx.newPage(); pg.setDefaultTimeout(9000);
    pg.on('console', (m) => { if (m.type() === 'error' && !/404|400|Failed to fetch|net::|Failed to load resource/.test(m.text())) problems.push(name + ' consola: ' + m.text()); });
    pg.on('pageerror', (e) => problems.push(name + ' error de página: ' + e.message));
    await pg.goto(BASE); await pg.waitForSelector('.empty h2');
    return pg;
  };
  const connect = async (pg, email, pass, code) => {
    await pg.click('#settings-btn'); await pg.waitForSelector('#nb-code'); await pg.fill('#nb-code', code || NUBE); if (!code) await pg.fill('#nb-key', KEY);
    await pg.fill('#nb-email', email); await pg.fill('#nb-pass', pass); await pg.click('[data-act="nube-connect"]');
    await until(async () => /Al día/.test(await view(pg, '#nb-status')), 20000);
    await esc(pg);
  };

  const [a, b] = await Promise.all([mk('yo'), mk('dueño')]);
  await a.evaluate(async ({ Q1, Q2 }) => {
    const db = RT.db, at = '2026-09-01T10:00:00.000Z';
    await db.doc('settings/general').set({ company: 'CONSTRUCTORA DEMO, S.R.L.', preparedBy: 'Oficina', needApproval: true, ownerEmail: 'dueno@constructorademo.do' });
    await db.doc('projects/palmas').set({ name: 'Residencial Las Palmas', createdAt: at });
    const P = [['juan', 'Juan Peralta', 'Ayudante', 1100], ['pedro', 'Pedro Almonte', 'Terminador', 2500], ['luis', 'Luis Féliz', 'Ayudante', 1100]];
    let seq = 0;
    for (const [id, name, role, pay] of P) await db.doc('workers/' + id).set({ projectId: 'palmas', name, role, pay, active: true, seq: ++seq, createdAt: at, ...(id === 'luis' ? { fixed: 10000, fixedFor: 'Sereno' } : {}) });
    const sheet = (start) => { const marks = {}; for (const [id] of P) { marks[id] = {}; for (let d = 0; d < 14; d++) if (d % 7 && d % 7 !== 6) marks[id][d] = { e: 'ok', p: 'ok', s: 'ok' }; } return { projectId: 'palmas', start, days: 14, workers: P.map((p) => p[0]), marks, surprise: {}, createdAt: at }; };
    await db.doc('asistencia/q1').set(sheet(Q1)); await db.doc('asistencia/q2').set(sheet(Q2));
  }, { Q1, Q2 });
  await a.reload(); await a.waitForSelector('.empty h2'); await a.click('[data-act="backup-later"]', { timeout: 1500 }).catch(() => {});
  await connect(a, 'yo@constructorademo.do', USERS['yo@constructorademo.do']);
  await connect(b, 'dueno@constructorademo.do', USERS['dueno@constructorademo.do'], await a.evaluate(() => RT.sync.shareCode()));
  await until(async () => (await b.evaluate(async () => (await RT.db.doc('asistencia/q2').get()).exists)));
  await b.click('[data-act="backup-later"]', { timeout: 1500 }).catch(() => {});
  const photo = async (pg, color) => Buffer.from(await pg.evaluate((c) => { const x = document.createElement('canvas'); x.width = 400; x.height = 300; const g = x.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 400, 300); return x.toDataURL('image/jpeg', 0.8).split(',')[1]; }, color), 'base64');
  const snap = async (pg, sel, color) => { const buffer = await photo(pg, color); const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.click(sel)]); await fc.setFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer }); };
  const hasFile = (pg, id) => pg.evaluate((i) => RT.assets.get(i).then((x) => (x ? x.size : 0)), id);

  /* ---------- 1. El dueño la devuelve y la aprueba desde su teléfono ---------- */
  await a.evaluate(() => document.querySelector('.tabs [data-tab="nominas"]').click());
  await a.click(V + '[data-act="nom-new"][data-id="q1"]'); await a.waitForSelector('#nn-form'); await a.fill('#nn-no', '39'); await a.click('#nn-form button[type=submit]'); await a.waitForSelector(V + '.nsteps');
  await a.click(V + '[data-act="nom-add-job"]'); await a.waitForSelector('#nj-form');
  await a.selectOption('#nj-wid', 'juan'); await a.fill('#nj-day', plus(Q1, 2)); await a.fill('#nj-what', 'Picar pared'); await a.fill('#nj-place', '3er nivel, baño del 3B'); await a.fill('#nj-qty', '6 metros'); await a.fill('#nj-by', 'Ing. Residente'); await a.fill('#nj-price', '2500');
  await snap(a, '#nj-seen [data-act="seen-photo"][data-k="start"]', '#C96'); await a.waitForSelector('#nj-sb-start .preview'); await a.click('#nj-form button[type=submit]'); await closed(a);
  await a.click(V + '[data-act="nom-send"]'); await until(async () => (await nom(a)).status === 'aprobar');
  // 10 días de cada uno: 11,000 + 25,000 + 11,000; más 10,000 del sereno y 1,400 del trabajo aparte.
  await until(async () => /Esperando la aprobación/.test(await view(a)));
  check(/Esperando la aprobación del dueño \(dueno@constructorademo\.do\)\. Todavía no se saca el dinero/.test(await view(a)) && !(await a.$(V + '[data-act="nom-sign"]')) && !(await a.$(V + '[data-act="nom-approve"]')), 'con la aprobación por la nube, en tu teléfono no se puede aprobar: espera al dueño');
  await syncNow(a); await until(() => (cloud().data || {}).status === 'aprobar'); await syncNow(b);
  await until(async () => /Nómina 39 de Residencial Las Palmas espera tu aprobación · RD\$58,400\.00/.test(await view(b, '#todo')));
  check(/Nómina 39 de Residencial Las Palmas espera tu aprobación · RD\$58,400\.00/.test(await view(b, '#todo')), 'en el teléfono del dueño, en «Para hacer», sale que espera su aprobación y cuánto es');
  await openNom(b);
  const th = (await nom(b)).lines.find((l) => l.t === 'aparte').seen.start;
  await until(async () => (await hasFile(b, th.thumbId)) > 0);
  check((await hasFile(b, th.thumbId)) > 0 && !!(await b.$(V + '.nl-ph img')) && !!(await b.$(V + '[data-act="nom-approve"]')), 'el dueño ve la foto que se tomó en la visita, y tiene el botón de aprobar');
  await b.click(V + '[data-act="nom-return"]'); await b.fill('#nom-ret-note', '¿Quién autorizó picar esa pared?'); await syncNow(b); await b.waitForTimeout(300);
  check((await b.inputValue('#nom-ret-note')) === '¿Quién autorizó picar esa pared?', 'lo que escribe para devolverla no se borra si la nube se pone al día');
  await b.click('[data-act="nom-return-yes"]'); await until(async () => (await nom(b)).status === 'armando'); await syncNow(b); await until(() => (cloud().data || {}).status === 'armando'); await syncNow(a);
  await until(async () => /La devolvieron/.test(await view(a)));
  check(/La devolvieron .*«¿Quién autorizó picar esa pared\?»/.test(await view(a)), 'devuelta: en tu teléfono sale la nota del dueño');
  await a.click(V + '[data-act="nom-send"]'); await until(async () => (await nom(a)).status === 'aprobar'); await syncNow(a); await until(() => (cloud().data || {}).status === 'aprobar'); await syncNow(b);
  await b.waitForSelector(V + '[data-act="nom-approve"]'); await b.click(V + '[data-act="nom-approve"]'); await until(async () => (await nom(b)).status === 'aprobada'); await syncNow(b); await until(() => (cloud().data || {}).status === 'aprobada'); await syncNow(a);
  await a.waitForSelector(V + '[data-act="nom-pay"]');
  check(/Aprobada por dueno@constructorademo\.do .*Efectivo para sacar: RD\$58,400\.00/.test(await view(a)) && (await nom(a)).approval.via === 'cuenta', 'aprobada con su cuenta: en tu teléfono ya se puede pagar');

  /* ---------- 2. Los dos pagan sin señal ---------- */
  await openNom(b); await Promise.all([online(a, false), online(b, false)]);
  const jid = (await nom(a)).lines.find((l) => l.t === 'aparte').id;
  await pay(a, 'juan'); await pay(b, 'pedro');
  await b.click(V + `[data-act="nom-line"][data-id="${jid}"]`); await b.waitForSelector('#nj-form'); await snap(b, '#nj-seen [data-act="seen-photo"][data-k="end"]', '#6A9'); await until(async () => ((await nom(b)).lines.find((l) => l.id === jid).seen.end || {}).photoId); await esc(b);
  check(!(await nom(a)).pays.pedro && !(await nom(b)).pays.juan, 'sin señal, cada teléfono anota lo suyo');
  await Promise.all([online(a, true), online(b, true)]);
  await syncNow(a); await until(() => ((cloud().data || {}).pays || {}).juan); await syncNow(b); await until(() => ((cloud().data || {}).pays || {}).pedro); await syncNow(a);
  await until(async () => (await nom(a)).pays.pedro && (await nom(b)).pays.juan);
  let na = await nom(a), nb = await nom(b);
  check(na.pays.juan.how === 'firma' && na.pays.pedro.how === 'firma' && nb.pays.juan.how === 'firma' && nb.pays.pedro.how === 'firma', 'al volver la señal quedan los dos cobros, en los dos teléfonos');
  check(!!na.lines[na.lines.findIndex((l) => l.id === jid)].seen.start.photoId && !!na.lines.find((l) => l.id === jid).seen.end.photoId && na.hash === nb.hash, 'y la foto de antes (de uno) con la de después (del otro)');
  // Se deshace en uno mientras el otro, sin señal, anota otra cosa.
  await online(b, false); await pay(a, 'juan', 'deshacer'); await syncNow(a); await until(() => ((cloud().data || {}).pays || {}).juan.off); await pay(b, 'luis', 'nocobro'); await online(b, true); await syncNow(b); await until(() => ((cloud().data || {}).pays || {}).luis); await syncNow(a);
  await until(async () => (await nom(a)).pays.luis && (await nom(b)).pays.juan.off);
  check((await nom(b)).pays.juan.off === true && (await nom(a)).pays.luis.how === 'nocobro', 'un cobro que se deshizo no vuelve a aparecer por el teléfono que estaba sin señal');
  await pay(a, 'juan');

  /* ---------- 3. Se cierra en uno mientras el otro la toca sin señal ---------- */
  await a.click(V + '[data-act="nom-cash"]'); await a.waitForSelector('#nc-form'); await a.fill('#nc-outby', 'Ana Prueba'); await a.fill('#nc-back', '21000'); await a.fill('#nc-backto', 'Oficina'); await a.click('#nc-form button[type=submit]'); await closed(a);
  await syncNow(a); await until(() => ((cloud().data || {}).cash || {}).back === 21000); await syncNow(b); await until(async () => ((await nom(b)).cash || {}).back === 21000);
  await online(b, false); await pay(b, 'pedro', 'deshacer');
  await a.click(V + '[data-act="nom-close"]'); await a.click(V + '[data-act="nom-close-yes"]'); await until(async () => (await nom(a)).status === 'cerrada'); await syncNow(a); await until(() => (cloud().data || {}).status === 'cerrada');
  const final = JSON.stringify(cloud().data);
  await online(b, true); await syncNow(b); await until(async () => (await nom(b)).status === 'cerrada'); await syncNow(b); await b.waitForTimeout(300);
  check((await nom(b)).status === 'cerrada' && (await nom(b)).pays.pedro.how === 'firma' && (cloud().data || {}).status === 'cerrada' && (cloud().data || {}).pays.pedro.how === 'firma', 'cerrada en uno: lo que el otro cambió sin señal no la cambia');
  check(/Cerrada .*Ya no se puede cambiar ni borrar/.test(await view(b)), 'y en el otro teléfono ya sale cerrada');

  // Alguien la cambia o la borra directamente en la nube (o con una app sin actualizar).
  const old = JSON.parse(final); docs.set('nominas/q1', { path: 'nominas/q1', deleted: false, updated_at: nowTs(), data: { ...old, status: 'aprobada', rev: 99, updatedAt: '2099-01-01T00:00:00.000Z', pays: {} } });
  await syncNow(a); await until(() => (cloud().data || {}).status === 'cerrada');
  check((await nom(a)).status === 'cerrada' && (cloud().data || {}).status === 'cerrada' && Object.keys(cloud().data.pays).length === 3, 'si en la nube aparece abierta otra vez, el teléfono la deja cerrada y la corrige allá');
  docs.set('nominas/q1', { path: 'nominas/q1', deleted: true, updated_at: nowTs(), data: null });
  await syncNow(b); await until(() => !cloud().deleted && (cloud().data || {}).status === 'cerrada');
  check(!cloud().deleted && (cloud().data || {}).status === 'cerrada' && (await nom(b)).status === 'cerrada', 'y si la borran en la nube, vuelve');

  /* ---------- 4. La misma quincena empezada en los dos, sin señal ---------- */
  await Promise.all([a, b].map((pg) => pg.evaluate(() => document.querySelector('.tabs [data-tab="nominas"]').click())));
  for (const pg of [a, b]) if (await pg.$(V + '.nsteps')) await pg.click('#back');
  await syncNow(a); await syncNow(b);
  await Promise.all([online(a, false), online(b, false)]);
  for (const pg of [a, b]) { await pg.click(V + '[data-act="nom-new"][data-id="q2"]'); await pg.waitForSelector(V + '.nsteps'); }
  await adjust(a, 'juan', '-', 1000, 'Adelanto del 5'); await adjust(b, 'pedro', '+', 500, 'Pasaje');
  await a.click(V + '[data-act="nom-line"][data-id="fijo-luis"]'); await a.waitForSelector('#nf-form'); await a.click('[data-act="nom-line-del"]'); await a.click('[data-act="nom-line-del"]'); await closed(a);
  await Promise.all([online(a, true), online(b, true)]);
  await syncNow(a); await until(() => (cloud('q2').data || {}).lines); await syncNow(b); await until(() => ((cloud('q2').data || {}).lines || []).filter((l) => l.t === 'ajuste').length === 2); await syncNow(a);
  await until(async () => (await nom(a, 'q2')).lines.length === 2 && (await nom(b, 'q2')).lines.length === 2);
  na = await nom(a, 'q2'); nb = await nom(b, 'q2');
  check([...docs.keys()].filter((k) => k.startsWith('nominas/') && !docs.get(k).deleted).length === 2 && na.number === 40, 'queda una sola nómina de esa quincena, no dos');
  check(na.lines.map((l) => l.why).sort().join('|') === 'Adelanto del 5|Pasaje' && JSON.stringify(na.lines.map((l) => l.id).sort()) === JSON.stringify(nb.lines.map((l) => l.id).sort()), 'con lo que agregó cada uno; el pago fijo que uno quitó no vuelve');
  check(/Luis Féliz tiene un pago fijo de RD\$10,000\.00 \(Sereno\) y no está en esta nómina/.test(await view(a)), 'y avisa que falta el pago fijo del sereno');

  /* ---------- 5. Un cambio escondido después de aprobada ---------- */
  await a.click(V + '[data-act="nom-send"]'); await until(async () => (await nom(a, 'q2')).status === 'aprobar'); await syncNow(a); await until(() => (cloud('q2').data || {}).status === 'aprobar'); await syncNow(b);
  await b.waitForSelector(V + '[data-act="nom-approve"]');
  // Mientras el dueño la mira, otro teléfono sin señal le agrega algo: no se cuela en lo aprobado, y se dice.
  await b.click(V + '[data-act="nom-approve"]'); await until(async () => (await nom(b, 'q2')).status === 'aprobada'); await syncNow(b); await until(() => (cloud('q2').data || {}).status === 'aprobada');
  const extra = JSON.parse(JSON.stringify(cloud('q2').data)); extra.lines.push({ id: 'colada', t: 'ajuste', wid: 'juan', name: 'Juan Peralta', amount: 5000, why: 'Anotado tarde', at: new Date().toISOString(), who: 'Otro teléfono' });
  docs.set('nominas/q2', { path: 'nominas/q2', deleted: false, updated_at: nowTs(), data: extra }); await syncNow(a);
  await until(async () => /Para la próxima nómina/.test(await view(a)));
  check(/Para la próxima nómina ?Se anotó cuando esta ya se había mandado: no está en lo aprobado.*Juan Peralta.*Anotado tarde/.test(await view(a)) && (await nom(a, 'q2')).frozen.totals.total === 46500, 'lo que otro teléfono agregó tarde no entra en lo aprobado: queda para la próxima, y se dice');
  const bad = JSON.parse(JSON.stringify(cloud('q2').data)); bad.updatedAt = new Date(Date.now() + 1000).toISOString(); const e = bad.frozen.per.find((x) => x.wid === 'pedro'); e.total += 10000; bad.frozen.totals.total += 10000; bad.frozen.totals.cash += 10000;
  docs.set('nominas/q2', { path: 'nominas/q2', deleted: false, updated_at: nowTs(), data: bad }); await syncNow(a);
  await until(async () => /Lo guardado no es igual a lo que se aprobó/.test(await view(a)));
  check(/Lo guardado no es igual a lo que se aprobó .*No se puede pagar así/.test(await view(a)), 'si alguien cambia un monto por debajo después de aprobada, la app lo dice');
  await a.click(V + '[data-act="nom-pay"][data-id="pedro"]'); await a.waitForSelector('#np-pad'); await sign(a, '#np-pad'); await a.click('#np-go'); await a.waitForTimeout(250);
  check(/Lo aprobado y lo guardado no son iguales/.test(clean(await a.textContent('#toast'))) && !(await nom(a, 'q2')).pays.pedro, 'y no deja pagar');

  console.log(problems.length ? 'problemas:\n- ' + problems.join('\n- ') : 'problemas: ninguno');
  await browser.close(); app.close(); nube.close();
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error((e.stack || e.message).slice(0, 1500)); process.exit(1); });
