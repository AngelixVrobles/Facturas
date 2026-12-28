/* Facturas de Proyectos: app principal (pantallas, lectura de facturas, pagos, PDF y Excel). */
(() => {
'use strict';

const LIB = {
  pdflib: 'vendor/pdf-lib.min.js',
  pdfjs: 'vendor/pdf.min.js',
  pdfjsWorker: 'vendor/pdf.worker.min.js',
  jsqr: 'vendor/jsQR.min.js',
  qrgen: 'js/qr.js',
};
const PDF_CREATOR = 'Facturas de Proyectos';
const APP_VERSION = '1.41.0';
const SVG = (d) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  lock: SVG('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  plus: SVG('<path d="M12 5v14M5 12h14"/>'),
  close: SVG('<path d="M6 6l12 12M18 6L6 18"/>'),
  down: SVG('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  cam: SVG('<path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.4"/>'),
  spark: SVG('<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 10h8M8 14h5"/>'),
  trash: SVG('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  check: SVG('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  right: SVG('<path d="M9 5l7 7-7 7"/>'),
  alert: SVG('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/>'),
  sheet: SVG('<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4v16"/>'),
  shield: SVG('<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
  share: SVG('<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>'),
  andamio: SVG('<path d="M5 2.5v19M19 2.5v19M2.5 7h19M5 17h14M5 17L19 7M5 7l14 10"/>'),
  order: SVG('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5M8.5 10h7M8.5 14h7M8.5 18h4"/>'),
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const round2 = (n) => Math.round(n * 100) / 100;
// Fotos y PDF guardados: los sirve el service worker (./_blob/<id>). En el primer momento, antes de que tome
// control de la página, se leen directo del teléfono en vez de pedirlos al servidor (que no los tiene).
const BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const assetUrl = (id) => {
  const c = RT.assets.cachedUrl && RT.assets.cachedUrl(id);
  if (c) return c;
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) return './_blob/' + encodeURIComponent(id);
  const ph = BLANK_IMG + '#' + id;
  RT.assets.objectUrl(id).then((u) => { if (u) for (const img of document.querySelectorAll('img')) if (img.getAttribute('src') === ph) img.src = u; }).catch(() => {});
  return ph;
};
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const ROMAN = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
const projKey = (s) => norm(s).split(' ').map((w) => ROMAN[w] || w.replace(/^0+(\d)/, '$1')).join(' ');
const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const lsSet = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } };
/* ---------- registro de errores (para saber qué falló en el teléfono de otra persona) ---------- */
const ERR_KEY = 'facturas.errores';
function logErr(msg) {
  try {
    const m = String(msg || '').replace(/sk-ant-[\w-]+/g, 'sk-ant-…').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!m) return;
    const list = JSON.parse(lsGet(ERR_KEY) || '[]');
    const last = list[list.length - 1];
    if (last && last.m === m) last.n = (last.n || 1) + 1;
    else list.push({ t: new Date().toISOString(), m, v: APP_VERSION });
    lsSet(ERR_KEY, JSON.stringify(list.slice(-40)));
  } catch (e) { /* sin almacenamiento */ }
}
const errList = () => { try { return JSON.parse(lsGet(ERR_KEY) || '[]'); } catch (e) { return []; } };
{
  const show = (a) => { try { return a && a.message ? a.message + (a.stack ? ' | ' + String(a.stack).split('\n').slice(1, 3).join(' ') : '') : typeof a === 'string' ? a : JSON.stringify(a); } catch (e) { return String(a); } };
  const orig = console.error.bind(console);
  console.error = (...args) => { orig(...args); logErr(args.map(show).join(' ')); };
  window.addEventListener('error', (e) => logErr((e.message || 'Error') + (e.filename ? ' @ ' + String(e.filename).split('/').pop() + ':' + e.lineno : '')));
  window.addEventListener('unhandledrejection', (e) => logErr('Sin atender: ' + show(e.reason)));
}


const PAY_LABEL = { armando: 'Por presentar', presentado: 'Presentado', pagado: 'Pagado' };
const INV_LABEL = { pendiente: 'Pendiente', enpago: 'En pago', presentada: 'Presentada', pagada: 'Pagada' };
const GROUP_OF = { pendiente: 'pendientes', enpago: 'tramite', presentada: 'tramite', pagada: 'pagadas' };
const SEGS = [['pendientes', 'Pendientes'], ['listas', 'Listas'], ['todas', 'Todas']];
// Cómo se paga una factura: en un pago de la app (a crédito, lo normal), ya se pagó (al contado al comprar, o por fuera
// de la app) o se pagó al contado y hay que reponérselo a quien pagó (de su bolsillo o de la caja chica).
const PAY_METHODS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Cheque'];
const PAY_MODE_LABEL = { '': 'Se paga en un pago de la app (a crédito)', directo: 'Ya se pagó (al contado o por fuera)', reponer: 'Se pagó al contado y hay que reponérselo a quien pagó' };
const payText = (i) => (i.payMode === 'directo' ? ['Ya pagada', i.payMethod ? i.payMethod.toLowerCase() : '', i.paidDate ? 'el ' + fmtDate(i.paidDate) : '', i.paidBy ? 'pagó ' + i.paidBy : ''].filter(Boolean).join(' · ') : i.payMode === 'reponer' ? `Al contado: reponerle a ${i.paidBy || 'quien lo pagó'}` : 'En un pago (a crédito)');
const Q_LABEL = { espera: 'En espera', preparando: 'Preparando…', subiendo: 'Guardando…', leyendo: 'Leyendo la factura…', lista: 'Lista', qr: 'Lista: datos del QR de la DGII', xml: 'Lista: datos del XML', manual: 'Guardada; llena los datos', orden: 'Orden firmada', conduce: 'Conduce', devolucion: 'Hoja de devolución', error: 'No se pudo agregar' };
const CUR_PREFIX = { DOP: 'RD$', USD: 'US$', EUR: '€' };
const ORDER_LABEL = { borrador: 'Borrador', enviada: 'Por firmar', autorizada: 'Firmada', anulada: 'Anulada' };
// Por qué no se pudo usar la clave de API, en palabras del usuario (lo que se arregla en la consola).
const AI_ERR = {
  bad_key: 'La clave no es válida, venció o la desactivaron. Crea otra en la consola y pégala aquí.',
  no_credit: 'La cuenta de API no tiene saldo. En la consola, entra a Billing (Facturación), compra créditos y vuelve a probar.',
  no_workspace: 'La clave no está asignada a un espacio de trabajo. Crea una clave nueva y, al crearla, elige el workspace (por ejemplo «Facturas»).',
  cors_blocked: 'La cuenta de API de la empresa no permite usarla desde el teléfono (tiene activada la retención cero de datos o el Compliance API).',
  bad_model: 'La cuenta no tiene acceso a ese modelo. Elige otro en «Modelo» y vuelve a probar.',
  rate_limited: 'La cuenta llegó a su límite de uso por ahora; intenta en unos minutos.',
  offline: 'No hay internet en este momento.',
};
const AI_STOP = new Set(['bad_key', 'no_credit', 'no_workspace', 'cors_blocked', 'bad_model']);
const ORDER_SEGS = [['sinfactura', 'Sin factura'], ['transporte', 'Transporte'], ['confactura', 'Con factura'], ['todas', 'Todas']];
const UNITS = ['Unidad', 'Funda', 'Saco', 'Galón', 'Cubeta', 'Caja', 'Rollo', 'Metro', 'Pie', 'Pulgada', 'Libra', 'Quintal', 'Plancha', 'Varilla', 'Tubo', 'Lámina', 'Juego', 'Par', 'Litro', 'm²', 'm³', 'Viaje', 'Servicio'];
const DEFAULT_ORDER_NOTE = 'Toda factura recibida por compras deberá estar acompañada, como mínimo, de una fotocopia de la orden de compra debidamente autorizada y sellada. Esta orden debe presentarse junto con la factura para su recepción, verificación y trámite.';

const S = {
  tab: 'facturas', filter: 'pendientes', projectFilter: 'all', search: '', paymentId: null,
  projects: [], invoices: [], payments: [], orders: [], conduces: [], workers: [], asistencia: [], suppliers: [], envios: [], papelera: [], traslados: [], creditos: [], entregas: [], nominas: [], settings: {}, attRules: {}, digi: {}, bk: {}, inf: {}, condCfg: {}, envioPending: null, got: { projects: false, invoices: false, payments: false, orders: false, conduces: false, workers: false, asistencia: false, suppliers: false, envios: false, papelera: false, traslados: false, creditos: false, entregas: false, nominas: false },
  nominaId: null, nomProject: 'all', nomDel: false, nomRet: null, nomClose: '',
  attProject: '', attSheet: '', attDay: 0, orderFilter: 'todas', orderSearch: '', orderProject: 'all', orderReq: '', orderReqName: '', itemsProg: null, monthOpen: new Set(), condFilter: 'esperando', crAll: false, condSearch: '', condProject: 'all', trProject: 'all', trSearch: '', sort: { inv: null, cond: null, ord: null, tr: null }, sel: new Set(), todoAll: false, focus: null, invOrder: 'all', dateFilter: '', dateFrom: '', dateTo: '', showAll: new Set(),
  dbState: 'loading', aiState: 'ok', queue: [], sheet: null, payDel: false, busyPdf: false, pdfMsg: '',
  updateReg: null, updating: false, ready: null, restoreFile: null,
};
let db = null, assets = null;
const ai = RT.ai;
let renderedPayFields = null;

/* ---------- formato ---------- */
const nf = new Intl.NumberFormat('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const df = new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', year: 'numeric' });
function ymd(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null; }
function fmtDate(s) { const d = ymd(s); return d ? df.format(d).replace(/\./g, '') : ''; }
function fmtDmy(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; }
// La hora en que se hizo la orden (la del aparato): «10:35 a. m.». Si se hizo otro día que el de su fecha, también ese día.
const timeFmt = new Intl.DateTimeFormat('es-DO', { hour: 'numeric', minute: '2-digit' });
const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function orderMade(o) {
  const t = Date.parse((o && o.createdAt) || '');
  if (!Number.isFinite(t)) return null;
  const d = new Date(t), day = localDay(d);
  return { day, time: timeFmt.format(d), same: day === o.date, one: d.getHours() % 12 === 1 };
}
const orderMadeShort = (o) => { const m = orderMade(o); return !m ? '' : m.same ? m.time : `hecha el ${fmtDate(m.day)}, ${m.time}`; };
const orderMadeLong = (o) => { const m = orderMade(o); return m ? `Se hizo el ${fmtDate(m.day)} ${m.one ? 'a la' : 'a las'} ${m.time}${m.time.endsWith('.') ? '' : '.'}` : ''; };
function todayISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
function normCur(c) {
  const s = String(c || '').toUpperCase().replace(/[^A-Z$€]/g, '');
  if (!s || s === 'DOP' || s === 'RD$' || s === 'RD' || s === 'RDS' || s === '$') return 'DOP';
  if (s === 'USD' || s === 'US$' || s === 'US') return 'USD';
  if (s === 'EUR' || s === '€') return 'EUR';
  return s.slice(0, 3);
}
function money(n, cur) { if (!isNum(n)) return '—'; const c = normCur(cur); return (n < 0 ? '-' : '') + (CUR_PREFIX[c] || c + ' ') + nf.format(Math.abs(n)); }
function sumBy(list, field) {
  const g = new Map();
  for (const i of list) if (isNum(i[field])) { const c = normCur(i.currency); g.set(c, (g.get(c) || 0) + i[field]); }
  return g;
}
function totalStr(list, field = 'amount') {
  const g = sumBy(list, field);
  if (!g.size) return money(0);
  return [...g].map(([c, v]) => money(round2(v), c)).join(' + ');
}
function parseAmount(str) {
  let s = String(str ?? '').trim();
  if (!s) return null;
  s = s.replace(/[^\d.,-]/g, '');
  if (!/\d/.test(s)) return null;
  const neg = s.startsWith('-');
  s = s.replace(/-/g, '');
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  let dec = -1;
  if (lc >= 0 && ld >= 0) dec = Math.max(lc, ld);
  else {
    const p = Math.max(lc, ld);
    if (p >= 0) {
      const after = s.length - p - 1, before = s.slice(0, p).replace(/[.,]/g, '');
      if (!(after === 3 && before !== '' && before !== '0')) dec = p;
    }
  }
  const ip = (dec >= 0 ? s.slice(0, dec) : s).replace(/[.,]/g, '');
  const fp = dec >= 0 ? s.slice(dec + 1).replace(/[.,]/g, '') : '';
  const n = Number((ip || '0') + (fp ? '.' + fp : ''));
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}
const amountInput = (n) => (isNum(n) ? String(round2(n)) : '');
function fmtBytes(n) { if (!isNum(n)) return '—'; if (n < 1048576) return Math.max(1, Math.round(n / 1024)) + ' KB'; if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB'; return (n / 1073741824).toFixed(1) + ' GB'; }

/* ---------- datos derivados ---------- */
function dupKey(i) {
  const n = RD.normNcf(i.number);
  if (!n) return '';
  return (RD.normRnc(i.rnc) || norm(i.supplier)) + '|' + n;
}
function derive() {
  const projects = [...S.projects].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.name || '').localeCompare(String(b.name || '')));
  const projById = new Map();
  projects.forEach((p, k) => projById.set(p.id, { ...p, color: `var(--p${k % 8})` }));
  const payOf = new Map();
  for (const p of S.payments) for (const id of (Array.isArray(p.invoiceIds) ? p.invoiceIds : [])) payOf.set(id, p);
  const dups = new Map();
  for (const i of S.invoices) { const k = dupKey(i); if (k) dups.set(k, (dups.get(k) || 0) + 1); }
  const orders = [...S.orders].sort((a, b) => (Number(b.number) || 0) - (Number(a.number) || 0)).map((o) => ({ ...o, status: ORDER_LABEL[o.status] ? o.status : 'borrador', project: projById.get(o.projectId) || null }));
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const firstOrderAt = S.orders.reduce((m, o) => (o.createdAt && (!m || o.createdAt < m) ? o.createdAt : m), '');
  const now = Date.now();
  const suppliers = [...S.suppliers].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  const supByRnc = new Map(suppliers.filter((s) => RD.normRnc(s.rnc)).map((s) => [RD.normRnc(s.rnc), s]));
  const supFor = (i) => supByRnc.get(RD.normRnc(i.rnc)) || (i.supplier ? suppliers.find((s) => s.name && sameName(s.name, i.supplier)) : null) || null;
  const invIds = new Set(S.invoices.map((i) => i.id));
  const envios = [...S.envios].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  const envioOf = new Map();
  for (const e of envios) for (const id of e.invoiceIds || []) envioOf.set(id, e);
  const condKey = (c) => (condNum(c.number) ? (supKey(c.supplier) || '?') + '|' + condNum(c.number) : '');
  const cdups = new Map();
  for (const c of S.conduces) { const k = condKey(c); if (k) cdups.set(k, (cdups.get(k) || 0) + 1); }
  const conduces = S.conduces.map((c) => {
    let aiSt = c.ai || 'off';
    if (aiSt === 'pending' && !aiBusy('c:' + c.id) && now - (Date.parse(c.createdAt) || 0) > 120000) aiSt = 'failed';
    const k = condKey(c);
    return { ...c, equipo: condIsEquip(c), ai: aiSt, invoiceId: c.invoiceId && invIds.has(c.invoiceId) ? c.invoiceId : null, project: projById.get(c.projectId) || null, dup: k ? cdups.get(k) > 1 : false };
  }).sort(condSort);
  const condByInv = new Map();
  for (const c of conduces) if (c.invoiceId) { const a = condByInv.get(c.invoiceId) || []; a.push(c); condByInv.set(c.invoiceId, a); }
  const invoices = S.invoices.map((i) => {
    const pay = payOf.get(i.id) || null;
    const abonado = round2((i.abonos || []).reduce((t, a) => t + (isNum(a.amount) ? a.amount : 0), 0));
    const toPay = isNum(i.amount) ? round2(i.amount - abonado) : i.amount;
    const status = !pay ? (i.payMode === 'directo' || (abonado > 0 && isNum(i.amount) && toPay <= 0.005) ? 'pagada' : 'pendiente') : pay.status === 'pagado' ? 'pagada' : pay.status === 'presentado' ? 'presentada' : 'enpago';
    let aiSt = i.ai || 'off';
    if (aiSt === 'pending' && !S.queue.some((q) => q.invId === i.id && !q.done) && !aiBusy(i.id) && now - (Date.parse(i.createdAt) || 0) > 120000) aiSt = 'failed';
    const k = dupKey(i);
    return { ...i, ai: aiSt, pay, status, abonado, toPay, envio: envioOf.get(i.id) || null, project: projById.get(i.projectId) || null, ...(() => { const ords = orderIdsOf(i).map((x) => orderById.get(x)).filter(Boolean); return { order: ords[0] || null, orders: ords }; })(), dup: k ? dups.get(k) > 1 : false, conduces: condByInv.get(i.id) || [], ...(() => { const sp = supFor(i); return { sup: sp, due: sp && isNum(sp.creditDays) && sp.creditDays > 0 && ymd(i.date) ? addDays(i.date, sp.creditDays) : '' }; })() };
  });
  const invByOrder = new Map();
  const namesByRnc = new Map();
  for (const i of S.invoices) if (i.rnc && i.supplier) { const a = namesByRnc.get(i.rnc) || []; if (!a.includes(i.supplier)) a.push(i.supplier); namesByRnc.set(i.rnc, a); }
  for (const i of invoices) for (const o of i.orders) { const a = invByOrder.get(o.id) || []; a.push(i); invByOrder.set(o.id, a); }
  // La orden de cada conduce: la suya (enlazada al conduce) o, si no tiene, la de su factura cuando esa factura tiene una sola.
  const invById = new Map(invoices.map((i) => [i.id, i]));
  const condByOrder = new Map();
  for (const c of conduces) {
    const own = c.orderId ? orderById.get(c.orderId) || null : null, inv = c.invoiceId ? invById.get(c.invoiceId) : null;
    c.order = own || (inv && inv.orders.length === 1 ? inv.orders[0] : null);
    c.orderVia = own ? 'conduce' : c.order ? 'factura' : '';
    if (c.order) { const a = condByOrder.get(c.order.id) || []; a.push(c); condByOrder.set(c.order.id, a); }
  }
  // Saldo a favor: lo de cada devolución, menos lo descontado en los pagos y lo que el proveedor devolvió.
  const crUses = new Map();
  for (const p of S.payments) for (const x of Array.isArray(p.credits) ? p.credits : []) if (x && x.id && isNum(x.amount) && x.amount > 0) { const a = crUses.get(x.id) || []; a.push({ pay: p, amount: x.amount }); crUses.set(x.id, a); }
  const credits = (S.creditos || []).map((c) => {
    const uses = crUses.get(c.id) || [], used = round2(uses.reduce((t, u) => t + u.amount, 0)), refunded = c.refund && isNum(c.refund.amount) ? c.refund.amount : 0;
    return { ...c, uses, used, refunded, balance: round2(Math.max(0, (isNum(c.amount) ? c.amount : 0) - used - refunded)), project: projById.get(c.projectId) || null };
  }).sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));
  const creditById = new Map(credits.map((c) => [c.id, c]));
  // La entrega del mes: cada mes se entregan sus órdenes de compra con sus facturas, y al entregarlo queda cerrado. Lo que
  // se entregó queda en su entrega; lo que llegó después con fecha de un mes ya entregado va con el próximo mes abierto.
  const entregas = (S.entregas || []).filter((e) => /^\d{4}-\d{2}$/.test(e.month || '')).sort((a, b) => b.month.localeCompare(a.month));
  const entByMonth = new Map(entregas.map((e) => [e.month, e]));
  const entOf = new Map();
  for (const e of entregas) for (const id of [...(e.invoiceIds || []), ...(e.orderIds || [])]) entOf.set(id, e);
  const nextOpen = (ym) => { let m = ym; for (let k = 0; k < 240 && entByMonth.has(m); k++) m = ymAdd(m, 1); return m; };
  const placeIn = (x, day) => {
    const e = entOf.get(x.id);
    if (e) { x.entrega = e; x.mes = e.month; return; }
    const m = String(day || '').slice(0, 7);
    x.entrega = null;
    x.mes = /^\d{4}-\d{2}$/.test(m) ? (entByMonth.has(m) ? nextOpen(m) : m) : '';
  };
  for (const i of invoices) placeIn(i, invDay(i));
  for (const o of orders) placeIn(o, ymd(o.date) ? o.date : String(o.createdAt || '').slice(0, 10));
  return { entregas, entByMonth, projects: projects.map((p) => projById.get(p.id)), projById, invoices, orders, orderById, invByOrder, condByOrder, credits, creditById, namesByRnc, firstOrderAt, conduces, condByInv, suppliers, supByRnc, supFor, envios, companyRnc: RD.normRnc(S.settings.companyRnc) };
}
function reviewFlags(i, D) {
  const r = [];
  if (i.notInvoice) r.push('¿No es factura?');
  if (struckPending(i)) r.push('Tiene tachados');
  if (i.termsCheck && !i.payMode) r.push('¿Ya se pagó?');
  if (!i.project) r.push('Falta proyecto');
  if (i.ai !== 'pending') {
    if (!isNum(i.amount)) r.push('Falta monto');
    if (!i.number) r.push('Falta NCF');
    else { const n = RD.parseNcf(i.number); if (!n.ok) r.push('NCF incompleto'); else if (n.consumo) r.push('De consumo'); }
    if (ncfExpired(i)) r.push('NCF vencido');
  }
  if (i.ai === 'failed') r.push('Sin leer');
  if (i.dup) r.push('¿Repetida?');
  if ((i.conduces || []).some((c) => c.dup)) r.push('¿Conduce repetido?');
  const x = invCross(i, D);
  if (x.over) r.push('Cobra más que sus conduces');
  if (x.missing.length) r.push('Falta conduce');
  if (x.qty.length) r.push('Más que la orden');
  if (x.est) r.push('Pasa lo estimado');
  if (needsOrder(i, D)) r.push('Sin orden');
  if (i.buyerRnc && D.companyRnc && RD.normRnc(i.buyerRnc) !== D.companyRnc) r.push('Otro cliente');
  return r;
}
/* ---------- órdenes de compra: utilidades ---------- */
function orderPrefix() { const p = S.settings.orderPrefix; return typeof p === 'string' ? p : 'OC-'; }
function orderNo(o) { return o && isNum(Number(o.number)) && Number(o.number) > 0 ? orderPrefix() + String(o.number).padStart(4, '0') : 'Orden nueva'; }
function nextOrderNumber() {
  const max = S.orders.reduce((m, o) => (Number(o.number) > m ? Number(o.number) : m), 0);
  const want = Math.floor(Number(S.settings.orderNext) || 0);
  return Math.max(max + 1, want > 0 ? want : 1);
}
// Proveedor: compara sin palabras de relleno, para que "FER. LA CASA DEL CONSTRUCTOR" y "Ferretería La Casa del Constructor" coincidan.
const SUP_STOP = new Set(['fer', 'ferr', 'ferret', 'ferreteria', 'ferreterias', 'srl', 'sas', 'sa', 'eirl', 'cxa', 'c', 'x', 'a', 's', 'r', 'l', 'y', 'e', 'de', 'del', 'la', 'el', 'los', 'las', 'comercial', 'com', 'distribuidora', 'dist', 'inversiones', 'grupo']);
// Entre dos formas de escribir el mismo nombre, la mejor escrita: con mayúscula inicial y con sus acentos.
const niceName = (s) => (/^[A-ZÁÉÍÓÚÑ]/.test(s) ? 2 : 0) + (/[áéíóúñü]/.test(s) ? 1 : 0) - (s === String(s).toUpperCase() ? 1 : 0);
const supKey = (v) => norm(v).split(' ').filter((w) => w && !SUP_STOP.has(w)).join(' ');
const sameName = (a, b) => { const x = supKey(a), y = supKey(b); return !!x && !!y && (x === y || (x.length >= 5 && y.includes(x)) || (y.length >= 5 && x.includes(y))); };
function orderCandidates(i, D) {
  const names = [i.supplier, ...((i.rnc && D.namesByRnc.get(i.rnc)) || [])].filter(Boolean);
  if (!names.length) return [];
  const used = (o) => ((D.invByOrder.get(o.id) || []).length ? 1 : 0);
  return D.orders.filter((o) => o.status !== 'anulada' && (!o.entrega || o.id === i.orderId) && (!i.projectId || o.projectId === i.projectId) && names.some((n) => sameName(o.supplier, n)))
    .sort((a, b) => orderFit(b, i) - orderFit(a, i) || used(a) - used(b) || (Number(b.number) || 0) - (Number(a.number) || 0));
}
// Cuánto de lo que pidió la orden trae la factura (por sus artículos): 2 todo, 1 una parte, 0 nada o no se sabe.
function orderFit(o, i) {
  if (!Array.isArray(i.items) || !i.items.length) return 0;
  const want = (o.items || []).filter((x) => x && itemKeys(x).w.length);
  if (!want.length) return 0;
  const got = want.filter((w) => i.items.some((x) => sameItem(w, x))).length;
  return got === want.length ? 2 : got ? 1 : 0;
}
function needsOrder(i, D) { return !!(D.firstOrderAt && !i.order && !i.noOrder && !i.entrega && !isCreditNcf(i.number) && String(i.createdAt || '') >= D.firstOrderAt); }
function fmtQty(q) { if (typeof q === 'number') return new Intl.NumberFormat('es-DO', { maximumFractionDigits: 3 }).format(q); return String(q == null ? '' : q); }
// Número de orden escrito por el proveedor ("OC-0012", "0012"), por ejemplo en <NumeroOrdenCompra> del XML.
function orderByNumberText(text, projectId) {
  const nums = (String(text || '').match(/\d+/g) || []).map(Number).filter((n) => n > 0).reverse();
  for (const n of nums) {
    const o = S.orders.find((x) => Number(x.number) === n && x.status !== 'anulada' && (!projectId || !x.projectId || x.projectId === projectId));
    if (o) return o;
  }
  return null;
}
// En el texto de un PDF: "Orden de compra: 0012", "Número Orden Compra 12", "O/C 12", "OC-0012" o el prefijo
// propio de la empresa. No toma fechas ("Fecha orden de compra: 03-11-2026") ni números largos (RNC, NCF).
function orderMentionIn(text, projectId) {
  const pre = orderPrefix().replace(/[-\s./#]+$/, '').trim();
  const labels = ['orden\\s+(?:de\\s+)?compra', '\\bo\\s*/\\s*c\\b', '\\boc\\b'];
  if (/[a-z]/i.test(pre) && !/^oc$/i.test(pre)) labels.push((/^\w/.test(pre) ? '\\b' : '') + pre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(?:${labels.join('|')})[^\\d\\n]{0,8}?(\\d{1,8})(?!\\d|[/.\\-]\\d)`, 'gi');
  const t = String(text || '');
  let m;
  while ((m = re.exec(t))) { const o = orderByNumberText(m[1], projectId); if (o) return o; }
  return null;
}
// Al escoger la orden de una factura: en la lista, qué se pidió; y al escogerla, su ficha para reconocerla.
const itemLine = (it) => [it.qty !== '' && it.qty != null ? fmtQty(it.qty) : '', it.unit || '', it.desc || ''].filter(Boolean).join(' ');
function orderOptLabel(o) {
  const its = (o.items || []).filter((x) => x && (x.desc || x.qty));
  const what = its.length ? itemLine(its[0]) + (its.length > 1 ? ` y ${plural(its.length - 1, 'más', 'más')}` : '') : '';
  return [orderNo(o), what, fmtDate(o.date), o.project ? o.project.name : '', orderEst(o) ? money(orderEst(o)) : ''].filter(Boolean).join(' · ');
}
function orderPreviewHTML(o, D, invId) {
  if (!o) return '';
  const its = (o.items || []).filter((x) => x && (x.desc || x.qty));
  const others = (D.invByOrder.get(o.id) || []).filter((x) => x.id !== invId);
  const head = [ORDER_LABEL[o.status] || '', o.date ? 'del ' + fmtDate(o.date) : '', o.project ? o.project.name : '', o.supplier || '', o.requestedBy ? 'la pidió ' + o.requestedBy : ''].filter(Boolean).join(' · ');
  const list = its.slice(0, 8).map((it) => `<li>${esc(itemLine(it))}${isNum(it.price) ? ` <small>· ${esc(money(it.price))} c/u</small>` : ''}</li>`).join('') + (its.length > 8 ? `<li><small>y ${plural(its.length - 8, 'artículo más', 'artículos más')}</small></li>` : '');
  return `<div class="o-prev"><div><b class="mono">${esc(orderNo(o))}</b> <small>${esc(head)}</small></div>${list ? `<ul>${list}</ul>` : '<p class="usage">La orden no tiene artículos anotados.</p>'}${orderEst(o) ? `<p class="usage">Estimado: ${esc(money(orderEst(o)))} sin ITBIS.</p>` : ''}${o.notes ? `<p class="usage">${esc(o.notes)}</p>` : ''}${others.length ? `<div class="msg"><span>Esta orden también tiene ${others.length === 1 ? 'la factura' : 'las facturas'} ${esc(others.map(invShort).join('; '))}. Si la ferretería la facturó por partes, está bien; si no, revisa que sea la orden correcta.</span></div>` : ''}</div>`;
}
// Pedidos separados (cada uno con su orden) que la ferretería mandó juntos en una sola factura: la factura tiene su orden
// principal y las demás en moreOrders. Cada orden cuenta como facturada, y lo estimado se compara con todas juntas.
const orderIdsOf = (i) => [i.orderId, ...(Array.isArray(i.moreOrders) ? i.moreOrders : [])].filter((x, k, a) => x && a.indexOf(x) === k);
function moreOrdersHTML(i, D, edit) {
  if (!i.order) return '';
  const more = (i.orders || []).slice(1);
  const same = (o) => sameName(o.supplier, i.supplier) || sameName(o.supplier, i.order.supplier) || (!!i.rnc && (D.namesByRnc.get(i.rnc) || []).some((n) => sameName(o.supplier, n)));
  const cands = edit ? D.orders.filter((o) => o.status !== 'anulada' && !(i.orders || []).some((x) => x.id === o.id) && !(D.invByOrder.get(o.id) || []).length && same(o)).sort((a, b) => (Number(b.number) || 0) - (Number(a.number) || 0)).slice(0, 20) : [];
  if (!more.length && !cands.length) return '';
  const rows = more.map((o) => `<div class="ab-row"><button type="button" class="link" data-act="open-order" data-id="${esc(o.id)}">${esc([orderNo(o), o.project ? o.project.name : '', orderEst(o) ? 'estimado ' + money(orderEst(o)) : ''].filter(Boolean).join(' · '))}</button>${edit ? `<button type="button" class="icon-btn plain" data-act="mo-rm" data-id="${esc(i.id)}" data-o="${esc(o.id)}" aria-label="Quitar esta orden">${ICON.close}</button>` : ''}</div>`).join('');
  const ests = (i.orders || []).map(orderEst);
  const sub = isNum(i.amount) ? round2(i.amount - (isNum(i.itbis) ? i.itbis : 0)) : null;
  const sum = more.length && ests.every((e) => e) && sub != null ? `<p class="usage">Las ${i.orders.length} órdenes suman ${esc(money(round2(ests.reduce((a, b) => a + b, 0))))} estimado (sin ITBIS); la factura, ${esc(money(sub, i.currency))} sin ITBIS.</p>` : '';
  const add = cands.length ? `<div class="tc-link"><select id="mo-add" aria-label="Otra orden"><option value="">Elige la otra orden</option>${cands.map((o) => `<option value="${esc(o.id)}">${esc(orderOptLabel(o))}</option>`).join('')}</select><button type="button" class="btn sm" data-act="mo-add" data-id="${esc(i.id)}">${ICON.plus} Agregar</button></div><div id="mo-prev"></div>` : '';
  return `<div class="field full" id="inv-more-orders"><label${add ? ' for="mo-add"' : ''}>${more.length ? 'Otras órdenes que vinieron en esta factura' : '¿La ferretería mandó juntos otros pedidos en esta factura? Agrega sus órdenes'}</label>${rows}${add}${sum}</div>`;
}
function refreshMoreOrders(invId) {
  setTimeout(() => {
    const box = $('#inv-more-orders');
    if (!S.sheet || S.sheet.type !== 'inv' || S.sheet.id !== invId) return;
    const D = derive(), i = D.invoices.find((x) => x.id === invId);
    if (!i) return;
    const html = moreOrdersHTML(i, D, canEdit());
    if (box) box.outerHTML = html || '<div id="inv-more-orders" hidden></div>';
  }, 150);
}
async function addMoreOrder(invId, orderId) {
  const raw = S.invoices.find((x) => x.id === invId), o = S.orders.find((x) => x.id === orderId);
  if (!raw || !o) return false;
  if (!raw.orderId) return linkOrder(invId, orderId, 'Orden asignada');
  const moreOrders = orderIdsOf({ moreOrders: [...(raw.moreOrders || []), orderId] }).filter((x) => x !== raw.orderId);
  return write(() => db.doc('invoices/' + invId).update({ moreOrders, noOrder: false, hist: histAdd(raw, histEntry('Se le agregó la orden ' + orderNo(o))) }), `Agregada la orden ${orderNo(o)}`);
}
// Quitar una orden de la factura: si es la principal, la siguiente pasa a ser la principal.
async function removeOrderFromInv(invId, orderId) {
  const raw = S.invoices.find((x) => x.id === invId);
  if (!raw) return false;
  const ids = orderIdsOf(raw).filter((x) => x !== orderId);
  return write(() => db.doc('invoices/' + invId).update({ orderId: ids[0] || null, moreOrders: ids.slice(1), orderAuto: false, ...(ids.length ? {} : { orderOff: true }) }), 'Orden quitada de la factura');
}
// La orden completa lo que la factura no trae (el QR no dice el nombre del proveedor ni la obra).
function fillFromOrder(target, inv, o) {
  target.orderId = o.id;
  if (!(inv.projectId || target.projectId) && o.projectId) { target.projectId = o.projectId; target.projectHint = ''; }
  if (!(inv.supplier || target.supplier) && o.supplier) target.supplier = o.supplier;
  if (!(inv.concept || target.concept) && Array.isArray(o.items) && o.items.length) target.concept = itemsSummary(o.items);
  return target;
}
// "Cemento gris 42.5 kg y 3 artículos más"
function itemsSummary(items) {
  const its = (items || []).filter((x) => x && x.desc);
  if (!its.length) return '';
  return (its.length > 1 ? `${its[0].desc} y ${plural(its.length - 1, 'artículo más', 'artículos más')}` : its[0].desc).slice(0, 140);
}
// Una sola orden abierta (por firmar o firmada, todavía sin facturas) de este proveedor, en su obra si ya la tiene: se enlaza sola.
// Una orden que otra factura acaba de tomar (y todavía se está guardando) ya no cuenta como abierta.
const autoClaims = new Map();
function soleOpenOrder(inv, D) {
  const names = [inv.supplier, ...((inv.rnc && D.namesByRnc.get(inv.rnc)) || [])].filter(Boolean);
  if (!names.length) return null;
  const open = D.orders.filter((o) => (o.status === 'enviada' || o.status === 'autorizada') && !o.entrega && !(D.invByOrder.get(o.id) || []).some((x) => x.id !== inv.id)
    && !(autoClaims.has(o.id) && autoClaims.get(o.id) !== inv.id)
    && (!inv.projectId || o.projectId === inv.projectId) && names.some((n) => sameName(o.supplier, n)));
  return open.length === 1 ? open[0] : null;
}
// La obra escrita en el texto de un PDF (por ejemplo "Obra: Capri 2"), entre los proyectos que ya existen.
function projectMentionIn(text) {
  const t = ' ' + projKey(String(text || '').slice(0, 12000)) + ' ';
  let best = null, bestLen = 0;
  for (const p of S.projects) {
    const k = projKey(p.name);
    if (k.length >= 4 && k.length > bestLen && t.includes(' ' + k + ' ')) { best = p; bestLen = k.length; }
  }
  return best;
}
// Código QR de la orden de compra: "OC1:<id>:<número>".
const orderQrText = (o) => `OC1:${o.id}:${Number(o.number) || 0}`;
function parseOrderQr(t) {
  const m = /^OC1:([0-9a-z]{6,40}):(\d{1,7})$/i.exec(String(t || '').trim());
  return m ? { kind: 'order', id: m[1], number: Number(m[2]) } : null;
}
// Nombre del proveedor según su ficha o las facturas anteriores con el mismo RNC.
function knownSupplier(rnc) {
  if (!rnc) return '';
  const f = S.suppliers.find((s) => s.name && RD.normRnc(s.rnc) === rnc);
  if (f) return f.name;
  let best = null;
  for (const x of S.invoices) if (x.rnc === rnc && x.supplier && (!best || String(x.createdAt || '') > String(best.createdAt || ''))) best = x;
  return best ? best.supplier : '';
}
function matchOrderRefs(text, projectId) {
  const t = String(text || '');
  const pre = orderPrefix().trim();
  if (!(/\b(o\s*\/\s*c|oc|ordenes|órdenes|orden)\b/i.test(t) || (pre && t.toUpperCase().includes(pre.toUpperCase())))) return [];
  const out = [];
  for (const n of (t.match(/\d+/g) || []).map(Number)) {
    const o = S.orders.find((x) => Number(x.number) === n && x.status !== 'anulada' && (!projectId || !x.projectId || x.projectId === projectId));
    if (o && !out.includes(o)) out.push(o);
  }
  return out;
}
function matchOrderRef(text, projectId) {
  const t = String(text || '');
  const pre = orderPrefix().trim();
  if (!(/\b(o\s*\/\s*c|oc|orden)\b/i.test(t) || (pre && t.toUpperCase().includes(pre.toUpperCase())))) return null;
  for (const n of (t.match(/\d+/g) || []).map(Number)) {
    const o = S.orders.find((x) => Number(x.number) === n && x.status !== 'anulada' && (!projectId || !x.projectId || x.projectId === projectId));
    if (o) return o;
  }
  return null;
}
/* ---------- conduces: utilidades ---------- */
// El conduce es la nota de entrega del material (agregados, blocks, etc.) que viene con la factura.
const condNum = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '');
const condSort = (a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (Number(condNum(a.number)) || 0) - (Number(condNum(b.number)) || 0) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
const condTitle = (c) => (c.number ? 'Conduce ' + c.number : 'Conduce sin número');
function condMeta(c) { return [fmtDate(c.date), [c.material, c.qty].filter(Boolean).join(' '), isNum(c.trips) ? plural(c.trips, 'viaje', 'viajes') : ''].filter(Boolean).join(' · '); }
const sameAmount = (c, i) => isNum(c.total) && c.total > 0 && isNum(i.amount) && (Math.abs(i.amount - c.total) < 0.005 || (isNum(i.itbis) && Math.abs(i.amount - i.itbis - c.total) < 0.005));
function condSameSup(c, i, D) {
  if (c.rnc && i.rnc && RD.normRnc(c.rnc) === RD.normRnc(i.rnc)) return true;
  const names = [i.supplier, ...((i.rnc && D.namesByRnc.get(i.rnc)) || [])].filter(Boolean);
  return !!c.supplier && names.some((n) => sameName(c.supplier, n));
}
// Una factura que junta varios conduces sin decir sus números: si los conduces que esperan de ese proveedor, del más
// viejo al más nuevo, suman lo mismo que la factura (con o sin ITBIS), son esos. No entran los de después de la factura.
function condSumSet(i, D, claimed = new Set()) {
  if (i.status === 'pagada' || i.ai === 'pending' || i.notInvoice || (i.conduces || []).length || (i.conduceRefs || []).length || !isNum(i.amount) || i.amount <= 0) return null;
  const wait = D.conduces.filter((c) => !c.invoiceId && !c.noAuto && c.ai !== 'pending' && !claimed.has(c.id) && isNum(c.total) && c.total > 0
      && normCur(c.currency) === normCur(i.currency) && (!c.projectId || !i.projectId || c.projectId === i.projectId)
      && !(ymd(c.date) && ymd(i.date) && c.date > i.date) && condSameSup(c, i, D))
    .sort((a, b) => String(a.date || a.createdAt || '').localeCompare(String(b.date || b.createdAt || '')) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  if (wait.length < 2) return null;
  const targets = [i.amount, isNum(i.itbis) && i.itbis > 0 ? round2(i.amount - i.itbis) : null].filter(isNum);
  let sum = 0;
  for (let k = 0; k < wait.length; k++) {
    sum = round2(sum + wait[k].total);
    if (k > 0 && targets.some((t) => Math.abs(t - sum) < 0.005)) return wait.slice(0, k + 1);
  }
  return null;
}
// A qué factura va un conduce que llegó solo: la que menciona su número; si no, la única del mismo proveedor con
// el mismo monto; si no, la del mismo proveedor que se agregó junto con él (en los mismos 15 minutos).
// Una factura que ya cuadra: sus conduces suman lo mismo que ella (con o sin ITBIS).
function condComplete(i) {
  const cs = i.conduces || [];
  if (!cs.length || !isNum(i.amount) || !cs.every((c) => isNum(c.total))) return false;
  const sum = round2(cs.reduce((t, c) => t + c.total, 0));
  return Math.abs(sum - i.amount) < 0.005 || (isNum(i.itbis) && i.itbis > 0 && Math.abs(sum - round2(i.amount - i.itbis)) < 0.005);
}
function conduceMatch(c, D, filled = new Set()) {
  const open = D.invoices.filter((i) => i.status !== 'pagada' && (!c.projectId || !i.projectId || i.projectId === c.projectId));
  const num = condNum(c.number);
  if (num) {
    const byRef = open.filter((i) => (i.conduceRefs || []).some((r) => condNum(r) === num));
    const sameS = byRef.filter((i) => condSameSup(c, i, D));
    if (sameS.length === 1) return { inv: sameS[0], why: 'numero' };
    if (byRef.length === 1) return { inv: byRef[0], why: 'numero' };
  }
  const cands = open.filter((i) => condSameSup(c, i, D) && !filled.has(i.id) && !condComplete(i));
  if (!cands.length) return null;
  const byAmt = cands.filter((i) => sameAmount(c, i));
  if (byAmt.length === 1) return { inv: byAmt[0], why: 'monto' };
  const ct = Date.parse(c.createdAt) || 0;
  const near = cands.map((i) => ({ i, d: Math.abs((Date.parse(i.createdAt) || 0) - ct) })).filter((x) => x.d <= 15 * 60000).sort((a, b) => a.d - b.d);
  if (near.length === 1 || (near.length > 1 && near[0].d < near[1].d)) return { inv: near[0].i, why: 'lote' };
  return null;
}
// Conduces esperando factura que pueden ser de esta (para sugerirlos en la factura).
function condSuggestions(i, D) {
  const it = Date.parse(i.createdAt) || 0;
  return D.conduces.filter((c) => !c.invoiceId && c.ai !== 'pending').map((c) => {
    let s = 0;
    if (condSameSup(c, i, D)) s += 2;
    if (sameAmount(c, i)) s += 2;
    if (c.projectId && c.projectId === i.projectId) s += 1;
    if (Math.abs((Date.parse(c.createdAt) || 0) - it) <= 15 * 60000) s += 1;
    if (condNum(c.number) && (i.conduceRefs || []).some((r) => condNum(r) === condNum(c.number))) s += 3;
    return { c, s };
  }).filter((x) => x.s >= 2).sort((a, b) => b.s - a.s || String(b.c.createdAt || '').localeCompare(String(a.c.createdAt || ''))).map((x) => x.c);
}
// Nota de crédito (B04 o E34): resta. Su monto y su ITBIS se guardan en negativo; los de las demás, en positivo.
const isCreditNcf = (n) => { const p = RD.parseNcf(n); return p.ok && (p.code === '04' || p.code === '34'); };
function signAmounts(doc, base) {
  const changesNumber = doc.number !== undefined;
  const credit = isCreditNcf(changesNumber ? doc.number : base && base.number);
  for (const f of ['amount', 'itbis']) {
    const v = doc[f] !== undefined ? doc[f] : changesNumber && base ? base[f] : undefined;
    if (isNum(v) && v !== 0 && (credit ? v > 0 : v < 0)) doc[f] = -v;
  }
  return doc;
}
// Las notas de crédito que se guardaron antes de esto (con el monto en positivo) se arreglan una vez.
// Reglas guardadas antes: hasta la 1.11 la tardanza no descontaba (ahora descuenta medio día) y de la 1.11 a la 1.19
// el sábado valía medio día (ahora es día entero, hasta las 5; el medio día se escoge en cada día de la planilla).
async function fixAttRules() {
  if (!canEdit()) return;
  const snap = await db.doc('settings/asistencia').get();
  const r = snap.exists ? snap.data() : null;
  if (!r || (r.rev || 0) >= 3) return;
  const up = { ...r, rev: 3, updatedAt: new Date().toISOString() };
  if (!r.rev && r.late === 0) up.late = 0.5;
  if (r.saturday === 0.5) up.saturday = 1;
  await db.doc('settings/asistencia').set(up);
}
async function fixCreditSigns() {
  if (!canEdit()) return;
  for (const i of S.invoices) {
    const fixed = signAmounts({ number: i.number, amount: i.amount, itbis: i.itbis });
    if (fixed.amount !== i.amount || fixed.itbis !== i.itbis) await db.doc('invoices/' + i.id).update({ amount: fixed.amount, itbis: fixed.itbis }).catch((e) => console.warn(e));
  }
}
/* ---------- cruce orden, conduce y factura ---------- */
// Cantidad escrita ("5 mts", "400 uds", "2.5") en número y unidad comparables.
function unitKey(u) {
  const s = norm(String(u || '').replace(/³/g, '3').replace(/²/g, '2'));
  if (!s) return '';
  if (/^(m3|m 3|mt3|mts3|mts|mt|mc|metros?( cubicos?)?)$/.test(s)) return 'm3';
  if (/^viajes?$/.test(s)) return 'viaje';
  if (/^(uds?|unds?|und|u|unidad(es)?|pzas?|piezas?)$/.test(s)) return 'ud';
  return s.replace(/(es|s)$/, '');
}
function qtyOf(v, unit) {
  const s = String(v ?? '').replace(',', '.');
  const m = /(\d+(?:\.\d+)?)/.exec(s);
  if (!m) return null;
  return { n: Number(m[1]), u: unitKey(unit != null ? unit : s.slice(m.index + m[0].length)) };
}
const MAT_STOP = new Set(['para', 'con', 'sin', 'tipo', 'color', 'pulgadas', 'pulgada', 'metros', 'metro', 'lavada', 'lavado']);
const matWords = (t) => norm(t).split(' ').map((w) => w.replace(/(es|s)$/, '')).filter((w) => w.length >= 4 && !MAT_STOP.has(w) && !/^\d/.test(w));
// Lo que traen los conduces de las facturas de una orden, contra lo que pidió la orden (mismo material y unidad).
// Los conduces de una orden: los enlazados a ella y los de sus facturas (salvo los que dicen que son de otra orden).
function orderConds(o, D) {
  const m = new Map();
  for (const c of D.condByOrder.get(o.id) || []) m.set(c.id, c);
  for (const i of D.invByOrder.get(o.id) || []) for (const c of i.conduces || []) if (!c.orderId || c.orderId === o.id || !D.orderById.has(c.orderId)) m.set(c.id, c);
  return [...m.values()].sort(condSort);
}
const COND_ORDER_WHY = {
  numero: 'el conduce menciona su número',
  unica: 'es la única orden abierta de este proveedor',
  libre: 'es la única de este proveedor que todavía esperaba ese material (las otras ya están completas)',
  reciente: 'es la orden más reciente de este proveedor que todavía esperaba ese material',
};
// Transporte de material (camiones de caliche, relleno, tierra…): entrega solo conduces, uno por viaje, y la factura al
// final, con el pago. La ferretería, en cambio, entrega el conduce junto con su factura. Se sabe por la ficha del
// proveedor («Transporte de material») o, si la ficha no lo dice, por el nombre (Transporte, Agregados, Volteo…).
const TRANSPORT_RE = /\b(transportes?|agregados?|volteos?|camion(es)?|acarreos?)\b/;
let trSupCache = { ref: null, m: new Map() };
function supIsTransport(name) {
  const k = norm(name || '');
  if (!k) return false;
  if (trSupCache.ref !== S.suppliers) trSupCache = { ref: S.suppliers, m: new Map() };
  if (trSupCache.m.has(k)) return trSupCache.m.get(k);
  const sp = S.suppliers.find((x) => x.name && sameName(x.name, name));
  const v = sp && typeof sp.transport === 'boolean' ? sp.transport : TRANSPORT_RE.test(k);
  trSupCache.m.set(k, v);
  return v;
}
const isTransportOrder = (o) => !!o && supIsTransport(o.supplier);
async function setSupTransport(name, v) {
  const sp = S.suppliers.find((x) => x.name && sameName(x.name, name)), now = new Date().toISOString();
  const ok = await write(() => (sp ? db.doc('suppliers/' + sp.id).update({ transport: v, updatedAt: now })
    : db.collection('suppliers').doc().set({ name: String(name).slice(0, 120), rnc: '', phone: '', bank: '', accountType: '', account: '', personaFisica: false, creditDays: null, notes: '', transport: v, createdAt: now, updatedAt: now })),
  v ? `${name}: transporte de material (la factura llega al final)` : `${name}: entrega el conduce con su factura`);
  if (!ok) return;
  trSupCache.ref = null;
  scheduleLink();
  renderAll();
  setTimeout(() => { if (S.sheet && S.sheet.type === 'order' && S.sheet.id && !S.sheet.dirty) openOrder(S.sheet.id, true); }, 200);
}
// Lo que pidió la orden y lo que ya llegó con sus conduces. El material de transporte va por viajes: el camión lleva
// 5 m³, así que una orden de 10 m³ son 2 conduces. Se cuenta en m³ (o en viajes, si la orden los pide así).
const TRIP_M3 = 5;
function orderLoad(o, D, plus) {
  // Solo el transporte de material se cuenta por viajes; la ferretería entrega el conduce con su factura.
  if (!isTransportOrder(o)) return { has: false, transport: false, m3: 0, trips: 0, got: 0, gotTrips: 0, n: orderConds(o, D).length, full: false, over: false, left: 0, leftTrips: 0, need: 0, txt: '', count: '', line: '', state: '', short: '', perTrip: TRIP_M3 };
  let m3 = 0, trips = 0;
  for (const it of o.items || []) {
    const q = qtyOf(it.qty, it.unit);
    if (!q || !(q.n > 0)) continue;
    if (q.u === 'm3') { m3 += q.n; continue; }
    // «2 Viaje Tierra negra 5 m³» o «1 Camión de caliche 10 m3»: la cantidad por lo que dice la descripción.
    const per = M3_RE.exec(String(it.desc || ''));
    if (per && m3Num(per[1]) > 0) m3 += q.n * m3Num(per[1]); else if (q.u === 'viaje') trips += q.n;
  }
  const cs = orderConds(o, D), known = cs.filter((c) => condM3(c) > 0);
  // Si un conduce no dice los metros, cuenta como sus viajes por lo que lleva cada viaje (el de los otros conduces, o 5 m³).
  const perTrip = known.length ? known.reduce((t, c) => t + condM3(c) / condTrips(c), 0) / known.length : TRIP_M3;
  let got = 0, gotTrips = 0;
  for (const c of cs) { got += condM3(c) || condTrips(c) * perTrip; gotTrips += condTrips(c); }
  if (plus) { got += plus.m3; gotTrips += plus.trips; }
  m3 = round2(m3); got = round2(got);
  const has = m3 > 0 || trips > 0;
  const full = m3 > 0 ? got >= m3 - 0.01 : trips > 0 && gotTrips >= trips;
  const over = m3 > 0 ? got > m3 + 0.01 : trips > 0 && gotTrips > trips;
  const left = m3 > 0 ? round2(Math.max(0, m3 - got)) : Math.max(0, trips - gotTrips);
  const leftTrips = m3 > 0 ? Math.ceil(left / (perTrip || TRIP_M3) - 1e-6) : left;
  const txt = !has ? '' : m3 > 0 ? `${fmtQty(got)} de ${fmtQty(m3)} m³` : `${gotTrips} de ${trips} viajes`;
  // Cuántos conduces lleva: uno por viaje (10 m³ en viajes de 5 m³ son 2 conduces, obligatoriamente).
  const need = m3 > 0 ? Math.max(1, Math.ceil(m3 / (perTrip || TRIP_M3) - 1e-6)) : trips;
  const miss = Math.max(1, leftTrips), faltan = (k, one, many) => (k === 1 ? `falta 1 ${one}` : `faltan ${k} ${many}`);
  const count = !has ? '' : m3 > 0 ? `${cs.length} de ${need} ${need === 1 ? 'conduce' : 'conduces'}` : `${gotTrips} de ${trips} ${trips === 1 ? 'viaje' : 'viajes'}`;
  const line = !has ? '' : m3 > 0 ? `${count} (${txt})` : count;
  const state = !has ? '' : over ? 'llegó de más' : full ? 'completa' : m3 > 0 ? faltan(miss, 'conduce', 'conduces') : faltan(left, 'viaje', 'viajes');
  const short = !has || full ? '' : m3 > 0 ? (miss === 1 ? 'Falta 1 conduce' : `Faltan ${miss} conduces`) : left === 1 ? 'Falta 1 viaje' : `Faltan ${left} viajes`;
  return { has, transport: true, m3, trips, got, gotTrips, n: cs.length, full, over, left, leftTrips, need, txt, count, line, state, short, perTrip };
}
// La orden de un conduce que llegó sin decirla: de su proveedor, abierta (sin factura), en su obra, de antes del conduce,
// del mismo material y que todavía espera material. Si es una sola, esa; si hay varias que se miden en m³ o viajes,
// la más reciente (cuando son del mismo día, la que ya empezó a llegar). Si no se puede saber, ninguna.
function condOrderFor(c, D, added = new Map()) {
  const names = [c.supplier, ...((c.rnc && D.namesByRnc.get(c.rnc)) || [])].filter(Boolean);
  if (!names.length) return null;
  let open = D.orders.filter((o) => (o.status === 'enviada' || o.status === 'autorizada') && !o.entrega && !orderHasInv(o, D) && (!c.projectId || o.projectId === c.projectId)
    && !(ymd(o.date) && ymd(c.date) && o.date > c.date) && names.some((n) => sameName(o.supplier, n)));
  // Las órdenes que dicen otro material no son de este conduce.
  const words = matWords(c.material);
  if (words.length) open = open.filter((o) => { const ow = (o.items || []).flatMap((it) => matWords(it.desc)); return !ow.length || ow.some((w) => words.includes(w)); });
  const all = open.length;
  const free = open.map((o) => ({ o, l: orderLoad(o, D, added.get(o.id)) })).filter((x) => !x.l.has || !x.l.full);
  if (free.length === 1) return { o: free[0].o, why: all === 1 ? 'unica' : 'libre' };
  if (free.length > 1 && free.every((x) => x.l.has)) {
    free.sort((a, b) => String(b.o.date || '').localeCompare(String(a.o.date || '')) || (b.l.got > 0) - (a.l.got > 0) || (Number(a.o.number) || 0) - (Number(b.o.number) || 0));
    return { o: free[0].o, why: 'reciente' };
  }
  return null;
}
// Las órdenes con conduce que quedaron a medias: el último conduce llegó hace 2 días o más y falta material.
function ordersHalf(D) {
  const lim = addDays(todayISO(), -2);
  return D.orders.filter((o) => o.status !== 'anulada' && !o.entrega && !orderHasInv(o, D) && orderConds0(o, D).length).map((o) => ({ o, l: orderLoad(o, D) }))
    .filter((x) => x.l.has && !x.l.full && orderConds0(x.o, D).reduce((m, c) => (String(c.date || '') > m ? String(c.date) : m), '') <= lim)
    .sort((a, b) => String(a.o.date || '').localeCompare(String(b.o.date || '')));
}
function orderQtyIssues(o, D) {
  const oinvs = D.invByOrder.get(o.id) || [];
  const conds = orderConds(o, D);
  if (!conds.length) return [];
  const others = [...new Map(oinvs.flatMap((i) => i.orders || []).filter((x) => x.id !== o.id).map((x) => [x.id, x])).values()].flatMap((x) => x.items || []);
  const out = [];
  for (const it of o.items || []) {
    const oq0 = qtyOf(it.qty, it.unit);
    const words = matWords(it.desc);
    if (!oq0 || !oq0.n || !words.length) continue;
    const extra = others.reduce((t, x) => { const q = qtyOf(x.qty, x.unit); return q && q.n && q.u === oq0.u && matWords(x.desc).some((w) => words.includes(w)) ? t + q.n : t; }, 0);
    const oq = { ...oq0, n: oq0.n + extra };
    let sum = 0, any = false;
    for (const c of conds) {
      if (!matWords(c.material).some((w) => words.includes(w))) continue;
      if (oq.u === 'viaje') { sum += condTrips(c); any = true; continue; }
      if (oq.u === 'm3') { const m = condM3(c); if (m) { sum += m; any = true; } continue; }
      const cq = qtyOf(c.qty);
      if (!cq || (cq.u && oq.u && cq.u !== oq.u)) continue;
      sum += cq.n; any = true;
    }
    if (any && sum > oq.n + 1e-6) out.push({ desc: it.desc, ordered: oq.n, delivered: round2(sum), unit: it.unit || '' });
  }
  return out;
}
// Lo que no cuadra en una factura: cobra más que sus conduces, menciona un conduce que no está, o la orden se pasó.
function invCross(i, D) {
  const r = { over: null, missing: [], qty: [] };
  const list = i.conduces || [];
  if (!i.condOverOk && list.length && list.every((c) => isNum(c.total)) && isNum(i.amount) && i.amount > 0) {
    const sum = round2(list.reduce((t, c) => t + c.total, 0));
    const charged = isNum(i.itbis) ? round2(i.amount - i.itbis) : i.amount;
    if (charged - sum > 1) r.over = { sum, charged, diff: round2(charged - sum), sinItbis: isNum(i.itbis) && i.itbis > 0 };
  }
  if (!i.condRefsOk) {
    const have = new Set(list.map((c) => condNum(c.number)).filter(Boolean));
    r.missing = uniqList((i.conduceRefs || []).map(condNum).filter((n) => n && !have.has(n)));
  }
  if (i.order && !i.qtyOk) r.qty = orderQtyIssues(i.order, D);
  if (i.order && !i.estOk) {
    const ests = (i.orders || [i.order]).map(orderEst);
    const est = ests.every((e) => e) ? round2(ests.reduce((a, b) => a + b, 0)) : null;
    if (est) {
      const invs = [...new Map((i.orders || [i.order]).flatMap((o) => D.invByOrder.get(o.id) || []).concat([i]).map((x) => [x.id, x])).values()];
      const sub = round2(invs.reduce((t, x) => t + (isNum(x.amount) ? x.amount - (isNum(x.itbis) ? x.itbis : 0) : 0), 0));
      if (sub > est * 1.05 + 1) r.est = { est, sub, many: invs.length > 1 };
    }
  }
  return r;
}
function crossMsgsHTML(i, D, edit) {
  const x = invCross(i, D);
  const ok = (f, label = 'Está bien') => (edit ? ` <button type="button" class="link" data-act="ack" data-f="${f}" data-id="${esc(i.id)}">${label}</button>` : '');
  const out = [];
  if (x.over) out.push(`<div class="msg warn">${ICON.alert}<span>La factura cobra <b>${esc(money(x.over.charged, i.currency))}</b>${x.over.sinItbis ? ' sin ITBIS' : ''} y sus conduces suman <b>${esc(money(x.over.sum, i.currency))}</b>: ${esc(money(x.over.diff, i.currency))} más.${ok('condOverOk')}</span></div>`);
  if (x.missing.length) out.push(`<div class="msg warn">${ICON.alert}<span>La factura menciona ${x.missing.length === 1 ? 'el conduce' : 'los conduces'} <b>${esc(x.missing.join(', '))}</b>, que no ${x.missing.length === 1 ? 'está adjunto' : 'están adjuntos'}.${edit ? ` <button type="button" class="link" data-act="cond-add" data-inv="${esc(i.id)}">Agregar conduce</button>` : ''}${ok('condRefsOk', 'No hace falta')}</span></div>`);
  if (x.qty.length) out.push(`<div class="msg warn">${ICON.alert}<span>${x.qty.map((q) => `Los conduces de la orden ${esc(orderNo(i.order))} traen <b>${esc(fmtQty(q.delivered))}${q.unit ? ' ' + esc(q.unit) : ''}</b> de ${esc(q.desc)} y la orden pidió ${esc(fmtQty(q.ordered))}.`).join(' ')}${ok('qtyOk')}</span></div>`);
  if (x.est) { const ords = i.orders && i.orders.length ? i.orders : [i.order], several = ords.length > 1, nos = ords.map(orderNo).join(' y '); out.push(`<div class="msg warn">${ICON.alert}<span>${x.est.many ? (several ? 'Las facturas de las órdenes' : 'Las facturas de la orden') : several ? 'La factura de las órdenes' : 'La factura de la orden'} ${esc(nos)} ${x.est.many ? 'suman' : 'cobra'} <b>${esc(money(x.est.sub))}</b> sin ITBIS y ${several ? 'las órdenes estimaron' : 'la orden estimó'} <b>${esc(money(x.est.est))}</b>.${ok('estOk')}</span></div>`); }
  return out.join('');
}
/* ---------- fechas ---------- */
const invDay = (i) => (ymd(i.date) ? i.date : String(i.createdAt || '').slice(0, 10));
const monthFmt = new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric' });
function monthName(ym) { const [y, m] = String(ym).split('-').map(Number); const t = monthFmt.format(new Date(y, m - 1, 1)); return t.charAt(0).toUpperCase() + t.slice(1); }
function inDates(i) {
  if (!S.dateFilter) return true;
  const d = invDay(i);
  if (S.dateFilter === 'range') return (!S.dateFrom || d >= S.dateFrom) && (!S.dateTo || d <= S.dateTo);
  return (i.mes || d.slice(0, 7)) === S.dateFilter;
}
function dateLabel() {
  if (!S.dateFilter) return '';
  if (S.dateFilter !== 'range') return monthName(S.dateFilter);
  return [S.dateFrom ? 'Del ' + fmtDate(S.dateFrom) : '', S.dateTo ? (S.dateFrom ? 'al ' : 'Hasta el ') + fmtDate(S.dateTo) : ''].filter(Boolean).join(' ');
}
/* ---------- vencimientos, estimado de la orden y presupuesto ---------- */
function dueInfo(i) {
  if (!i.due || i.status === 'pagada' || !ymd(i.due)) return null;
  const days = Math.round((ymd(i.due) - ymd(todayISO())) / 864e5);
  return { days, overdue: days < 0 };
}
const dueText = (d) => (d.overdue ? `Vencida hace ${plural(-d.days, 'día', 'días')}` : d.days === 0 ? 'Vence hoy' : `Vence en ${plural(d.days, 'día', 'días')}`);
// Lo estimado de una orden: cantidad por precio de los artículos que tienen precio.
function orderEst(o) {
  let t = 0, any = false;
  for (const it of (o && o.items) || []) if (isNum(it.qty) && isNum(it.price)) { t += it.qty * it.price; any = true; }
  return any ? round2(t) : null;
}
const estText = (items) => { const e = orderEst({ items }); return e ? `Estimado: ${money(e)} (sin ITBIS, según los precios escritos; no sale en el PDF de la orden).` : 'El precio de cada artículo es opcional: sirve para comparar con la factura y no sale en el PDF de la orden.'; };
// Lo de cada nómina (días, trabajos aparte, pagos fijos y avances de los maestros) y, en las quincenas que no tienen
// nómina, los días del pase de lista por el pago de cada uno.
function laborCost(pid) {
  const R = attRules();
  let t = nominasOf(pid).reduce((x, n) => x + nomCost(n), 0);
  for (const sh of attSheetsOf(pid)) if (!nomOfSheet(sh.id)) for (const w of attSheetWorkers(sh)) if (isNum(w.pay)) t += attTotals(sh, w.id, R).days * w.pay;
  return round2(t);
}
function projCosts(p, D) {
  const invs = D.invoices.filter((i) => i.projectId === p.id);
  const dop = round2(invs.filter((i) => normCur(i.currency) === 'DOP').reduce((t, i) => t + (isNum(i.amount) ? i.amount : 0), 0));
  const other = invs.filter((i) => normCur(i.currency) !== 'DOP' && isNum(i.amount));
  const labor = laborCost(p.id);
  const pendingOrders = round2(D.orders.filter((o) => o.projectId === p.id && o.status !== 'anulada' && !(D.invByOrder.get(o.id) || []).length).reduce((t, o) => t + (orderEst(o) || 0), 0));
  const tr = trOfProject(p.id);
  return { dop, other, labor, pendingOrders, trIn: tr.inn, trOut: tr.out, total: round2(dop + labor + tr.inn - tr.out) };
}
function budgetHTML(p, D) {
  const c = projCosts(p, D);
  const b = isNum(p.budget) && p.budget > 0 ? p.budget : null;
  const pct = b ? Math.round((c.total / b) * 100) : null;
  return `<div class="card budget"><div class="b-top"><span>Gastado${b ? ` · ${pct} %` : ''}</span><b>${esc(money(c.total))}</b></div>${b ? `<div class="b-bar"><i style="width:${Math.min(100, pct)}%" class="${pct > 100 ? 'over' : pct >= 85 ? 'near' : ''}"></i></div><small>de ${esc(money(b))} · ${c.total > b ? 'se pasó por ' + esc(money(round2(c.total - b))) : 'quedan ' + esc(money(round2(b - c.total)))}</small>` : ''}<small>Facturas ${esc(money(c.dop))}${c.labor ? ' · mano de obra ' + esc(money(c.labor)) : ''}${c.other.length ? ' · más ' + esc(totalStr(c.other)) : ''}${c.trIn ? ' · materiales de otras obras ' + esc(money(c.trIn)) : ''}${c.trOut ? ' · materiales dados a otras obras −' + esc(money(c.trOut)) : ''}${c.pendingOrders ? ' · órdenes por facturar ' + esc(money(c.pendingOrders)) : ''}</small></div>`;
}
function ncfExpired(i) { return !!(i.ncfExpiry && ymd(i.ncfExpiry) && i.date && ymd(i.date) && i.date > i.ncfExpiry); }
const sortByDateDesc = (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
function groupByProject(list, D) {
  const groups = new Map();
  for (const p of D.projects) groups.set(p.id, { id: p.id, name: p.name, color: p.color, items: [] });
  const none = { id: 'none', name: 'Sin proyecto', color: null, items: [] };
  for (const i of list) (i.project ? groups.get(i.project.id) : none).items.push(i);
  const out = [...groups.values()].filter((g) => g.items.length);
  if (none.items.length) out.unshift(none);
  return out;
}
// Los meses: del más nuevo al más viejo; cada uno con su estado (por entregar, este mes o entregado).
const ymAdd = (ym, n) => { const [y, m] = String(ym).split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const dayMonFmt = new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short' });
const fmtDayMon = (s) => { const d = ymd(s); return d ? dayMonFmt.format(d).replace(/\./g, '') : ''; };
function byMonth(list) {
  const m = new Map();
  for (const x of list) { const k = x.mes || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([ym, items]) => ({ ym, items }));
}
// Un mes entregado sale recogido; se abre con «Ver» (o solo, al buscar).
const monthShown = (ym, D, force, scope) => !D.entByMonth.has(ym) || force || S.monthOpen.has(scope + ':' + ym) || (scope === 'f' && S.dateFilter === ym);
function monthSectionHTML(ym, D, meta, inner, force, scope) {
  const ent = D.entByMonth.get(ym), cur = todayISO().slice(0, 7);
  const state = ent ? `<button type="button" class="m-state ok" data-act="ent-open" data-m="${ym}" title="Ver la entrega">Entregado el ${esc(fmtDayMon(ent.date))}</button>`
    : !ym ? '' : ym < cur ? '<span class="m-state por">Por entregar</span>' : ym === cur ? '<span class="m-state cur">Este mes</span>' : '';
  const act = ent ? (force ? '' : `<button type="button" class="btn sm ghost" data-act="month-toggle" data-m="${scope}:${ym}" aria-expanded="${inner ? 'true' : 'false'}">${inner ? 'Ocultar' : 'Ver'}</button>`)
    : canEdit() && ym && ym <= cur ? `<button type="button" class="btn sm" data-act="ent-open" data-m="${ym}">Entregar</button>` : '';
  return `<section class="month${ent ? ' closed' : ''}" data-m="${esc(ym)}"><div class="month-h"><h2>${esc(ym ? monthName(ym) : 'Sin fecha')}</h2>${state}<span class="m-meta">${esc(meta)}</span>${act}</div>${inner}</section>`;
}
// Los meses abiertos (sin entregar) que tienen órdenes o facturas, del más nuevo al más viejo.
function monthsToDeliver(D) {
  const m = new Map();
  const add = (ym, k) => { if (!ym) return; const x = m.get(ym) || { ym, nOrd: 0, nInv: 0 }; x[k]++; m.set(ym, x); };
  for (const o of D.orders) if (!o.entrega && o.status !== 'anulada') add(o.mes, 'nOrd');
  for (const i of D.invoices) if (!i.entrega && !i.notInvoice) add(i.mes, 'nInv');
  return [...m.values()].sort((a, b) => b.ym.localeCompare(a.ym));
}
const monthCountText = (x) => [x.nOrd ? plural(x.nOrd, 'orden de compra', 'órdenes de compra') : '', x.nInv ? plural(x.nInv, 'factura', 'facturas') : ''].filter(Boolean).join(' y ');
function payInvoices(pay, D) { const ids = new Set(Array.isArray(pay.invoiceIds) ? pay.invoiceIds : []); return D.invoices.filter((i) => ids.has(i.id)); }
function inProject(i) { return S.projectFilter === 'all' || (S.projectFilter === 'none' ? !i.project : i.projectId === S.projectFilter); }
const FOCUS = {
  revisar: (i, D) => reviewFlags(i, D).some((f) => f !== 'Sin orden'),
  sinorden: (i, D) => needsOrder(i, D),
  vencidas: (i) => { const d = dueInfo(i); return !!d && d.overdue; },
  porvencer: (i) => { const d = dueInfo(i); return !!d && !d.overdue && d.days <= 7; },
};
const FOCUS_LABEL = { revisar: 'facturas con algo que revisar', sinorden: 'facturas sin orden de compra', vencidas: 'facturas vencidas', porvencer: 'facturas que vencen esta semana' };
// Buscar facturas: por proveedor, NCF, RNC, obra, orden, conduces y lo que trae (sus artículos). Cada palabra puede estar
// en cualquier parte («gama cemento», «varilla 3/8»); las de una o dos letras, al principio de una palabra.
const invBaseTxt = (i) => norm([i.supplier, i.number, i.rnc, i.concept, i.ref, i.project && i.project.name, i.fileName, (i.orders || []).map(orderNo).join(' '), (i.conduces || []).map((c) => c.number).join(' ')].join(' '));
const wordIn = (t, w) => (w.length > 2 ? t.includes(w) : (' ' + t).includes(' ' + w));
const itemsTxtCache = new WeakMap();
function itemsTxt(its) { let t = itemsTxtCache.get(its); if (!t) { t = its.map((x) => norm([x.desc, x.unit].join(' '))); itemsTxtCache.set(its, t); } return t; }
function invMatch(i, words, phrase) {
  const base = invBaseTxt(i);
  if (base.includes(phrase)) return true;
  const its = Array.isArray(i.items) && i.items.length ? itemsTxt(i.items) : [];
  if (its.some((t) => t.includes(phrase))) return true;
  return words.every((w) => wordIn(base, w) || its.some((t) => wordIn(t, w)));
}
// Los renglones de la factura que coinciden con la búsqueda («Trae: 20 varillas 3/8»).
function itemHits(i, words) {
  const its = Array.isArray(i.items) ? i.items : [];
  if (!its.length || !words.length) return [];
  const txt = itemsTxt(its), base = invBaseTxt(i);
  const need = words.filter((w) => !wordIn(base, w)), ws = need.length ? need : words;
  let k = txt.map((t, n) => (ws.every((w) => wordIn(t, w)) ? n : -1)).filter((n) => n >= 0);
  if (!k.length && need.length) k = txt.map((t, n) => (ws.some((w) => wordIn(t, w)) ? n : -1)).filter((n) => n >= 0);
  return k.map((n) => its[n]);
}
const searchWords = (s) => { const q = norm(s); return q ? q.split(' ') : []; };
function hitLineHTML(i, words) {
  const h = words && words.length ? itemHits(i, words) : [];
  return h.length ? `<span class="inv-hit">Trae: ${esc(h.slice(0, 2).map(itemLine).join(' · '))}${h.length > 2 ? ` <small>y ${h.length - 2} más</small>` : ''}</span>` : '';
}
// Mientras se busca: si hay facturas sin sus artículos leídos, el buscador no ve lo que traen.
function itemsHintHTML(D) {
  if (S.itemsProg) return `<p class="hint f-items">Leyendo los artículos de las facturas: ${S.itemsProg.n} de ${S.itemsProg.of}…</p>`;
  const miss = itemsAutoList(D), all = D.invoices.filter((i) => itemsMissing(i) && !needsReading(i));
  if (!all.length) return '';
  if (!miss.length) return `<p class="hint f-items">El buscador también busca en lo que trae cada factura, pero ${plural(all.length, 'factura todavía no tiene', 'facturas todavía no tienen')} sus artículos leídos. <button type="button" class="link" data-act="settings">Agrega tu clave de API en Ajustes</button> y se leen solos.</p>`;
  return itemsAutoOn()
    ? `<p class="hint f-items">El buscador también busca en lo que trae cada factura. Faltan los artículos de ${plural(miss.length, 'factura', 'facturas')}: se están leyendo solos, de una en una. <button type="button" class="link" data-act="items-auto-off">Pausar</button></p>`
    : `<p class="hint f-items">El buscador también busca en lo que trae cada factura, pero ${plural(miss.length, 'factura todavía no tiene', 'facturas todavía no tienen')} sus artículos leídos. <button type="button" class="link" data-act="items-auto-on">Leerlos solos</button></p>`;
}
function visibleList(D) {
  const q = norm(S.search);
  let list = D.invoices.filter((i) => inProject(i) && (!!S.focus || inDates(i)));
  if (S.focus) list = list.filter((i) => i.status !== 'pagada' && (FOCUS[S.focus] || FOCUS.sinorden)(i, D));
  else list = list.filter((i) => S.filter === 'todas' || invGroup(i, D) === S.filter);
  if (!S.focus && D.orders.length && S.invOrder !== 'all') list = list.filter((i) => (S.invOrder === 'con' ? !!i.order : !i.order));
  if (q) { const words = q.split(' '); list = list.filter((i) => invMatch(i, words, q)); }
  return list.sort(sortByDateDesc);
}

/* ---------- librerías (se cargan solo cuando hacen falta) ---------- */
const scripts = {};
function loadScript(src) {
  return scripts[src] || (scripts[src] = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => res(); s.onerror = () => { delete scripts[src]; rej(new Error('No se pudo cargar una herramienta de la app.')); };
    document.head.appendChild(s);
  }));
}
let pdfjsP = null, pdflibP = null;
function pdfjs() {
  return pdfjsP || (pdfjsP = Promise.all([loadScript(LIB.pdfjsWorker), loadScript(LIB.pdfjs)]).then(() => {
    const lib = window.pdfjsLib;
    if (!lib) throw new Error('No se pudo abrir el lector de PDF.');
    lib.GlobalWorkerOptions.workerSrc = LIB.pdfjsWorker;
    return lib;
  }).catch((e) => { pdfjsP = null; throw e; }));
}
function pdflib() {
  return pdflibP || (pdflibP = loadScript(LIB.pdflib).then(() => {
    if (!window.PDFLib) throw new Error('No se pudo preparar el PDF.');
    return window.PDFLib;
  }).catch((e) => { pdflibP = null; throw e; }));
}

/* ---------- imágenes, PDF y QR ---------- */
function canvasToJpeg(c, q = 0.85) { return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo preparar la imagen.'))), 'image/jpeg', q)); }
function scaledCanvas(src, maxDim) {
  const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height;
  const k = Math.min(1, maxDim / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new UserError('No se pudo abrir esta foto. Mándala como JPG o PNG.')); i.src = url; });
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
// Busca el QR de la DGII en la imagen original (sin reducir): primero completa y luego por partes, porque en
// muchas facturas el QR es pequeño (2 a 3 cm) y va abajo a la izquierda, al centro o a la derecha.
const QR_REGIONS = [
  [0, 0, 1, 1],
  [0, 0.45, 0.6, 0.55], [0.4, 0.45, 0.6, 0.55], [0.2, 0.45, 0.6, 0.55], [0, 0, 0.6, 0.55], [0.4, 0, 0.6, 0.55],
  [0, 0.6, 0.42, 0.4], [0.29, 0.6, 0.42, 0.4], [0.58, 0.6, 0.42, 0.4],
];
async function scanQr(src) {
  try { await loadScript(LIB.jsqr); } catch (e) { return null; }
  if (typeof window.jsQR !== 'function') return null;
  const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height;
  if (!W || !H) return null;
  let orderHit = null;
  for (const [fx, fy, fw, fh] of QR_REGIONS) {
    const sx = Math.round(W * fx), sy = Math.round(H * fy);
    const sw = Math.round(W * fw), sh = Math.round(H * fh);
    const k = Math.min(2.5, 1400 / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const code = window.jsQR(img.data, c.width, c.height, { inversionAttempts: 'dontInvert' });
    if (code && code.data) { const qr = RD.parseQr(code.data); if (qr) return qr; if (!orderHit) orderHit = parseOrderQr(code.data); }
  }
  return orderHit;
}
async function prepImage(file) {
  const img = await loadImage(file);
  const big = scaledCanvas(img, 2000);
  const blob = await canvasToJpeg(big, 0.85);
  const qr = await scanQr(img);
  return { blob, qr };
}
async function renderPdfCanvas(pdf, n, targetW) {
  const page = await pdf.getPage(n);
  const v1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: Math.max(0.5, Math.min(4, targetW / v1.width)) });
  const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return c;
}
async function openPdf(bytes) { const lib = await pdfjs(); return lib.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise; }
async function inspectPdf(bytes) {
  const pdf = await openPdf(bytes);
  try {
    let text = '';
    for (let n = 1; n <= Math.min(pdf.numPages, 3); n++) {
      const tc = await (await pdf.getPage(n)).getTextContent();
      text += tc.items.map((it) => (it.str || '') + (it.hasEOL ? '\n' : ' ')).join('') + '\n';
    }
    const page = await renderPdfCanvas(pdf, 1, 1800);
    const qr = await scanQr(page);
    // Páginas con el código de una orden (factura y orden engrapadas y escaneadas juntas).
    const orderPages = qr && qr.kind === 'order' ? [1] : [];
    let orderQr = qr && qr.kind === 'order' ? qr : null;
    for (let n = 2; n <= Math.min(pdf.numPages, 8); n++) {
      try { const q = await scanQr(await renderPdfCanvas(pdf, n, 1600)); if (q && q.kind === 'order' && (!orderQr || q.id === orderQr.id)) { orderPages.push(n); orderQr = orderQr || q; } } catch (e) { /* página sin código */ }
    }
    const thumb = await canvasToJpeg(scaledCanvas(page, 1400), 0.85);
    let creator = '';
    try { const md = await pdf.getMetadata(); creator = String((md && md.info && md.info.Creator) || ''); } catch (e) { /* sin metadatos */ }
    return { pages: pdf.numPages, text: text.replace(/[ \t]+/g, ' ').slice(0, 12000), thumb, qr, creator, orderPages, orderQr };
  } finally { try { pdf.destroy(); } catch (e) { /* nada */ } }
}
async function getBlob(id) { const b = await RT.assets.get(id); if (!b) throw new Error('No se encontró el archivo.'); return b; }

/* ---------- errores ---------- */
class UserError extends Error {}
function upErr(e) {
  if (e instanceof UserError) return e.message;
  if (e && e.code === 'quota_exceeded') return 'El teléfono no tiene espacio';
  return 'Intenta de nuevo';
}
function dbErr(e) {
  if (e && e.code === 'quota_exceeded') return 'El teléfono se quedó sin espacio. Libera espacio o borra facturas viejas.';
  if (e && e.code === 'sealed') return 'Esa nómina ya está cerrada: no se puede cambiar ni borrar.';
  return 'No se pudo guardar. Intenta de nuevo.';
}
async function dbw(fn) {
  try { return await fn(); } catch (e) {
    if (e && e.code === 'unavailable') { await new Promise((r) => setTimeout(r, 300)); return fn(); }
    throw e;
  }
}
async function write(fn, okMsg) { try { await dbw(fn); if (okMsg) toast(okMsg); return true; } catch (e) { console.error(e); toast(dbErr(e)); return false; } }

let toastT = 0;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3000); }
// Aviso con un botón (por ejemplo «Deshacer»); dura un poco más.
function toastAct(msg, label, fn) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span><button type="button" class="toast-act">${esc(label)}</button>`;
  el.hidden = false;
  el.querySelector('.toast-act').onclick = () => { el.hidden = true; fn(); };
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.hidden = true; }, 7000);
}

/* ---------- pantallas ---------- */
let rq = 0;
function scheduleRender() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; if (typingInView()) { heldRender = true; return; } renderAll(); }); }
// Mientras se escribe en algo que la pantalla vuelve a dibujar (la nota para devolver un pago, el nombre del pago, la hora
// de entrada), lo que llega de fondo (la nube, otro aparato) espera a que termine: así no se borra lo escrito ni se cierra el teclado.
let staticFields = new Set(), heldRender = false;
function typingInView() {
  const a = document.activeElement, v = $('#v-' + S.tab);
  if (!a || !v || !v.contains(a) || staticFields.has(a)) return false;
  return a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|search|email|number|tel|url|password)$/.test(a.type));
}
const canEdit = () => S.dbState === 'ready';
const canUpload = () => canEdit() && !!assets;
const isStandalone = () => !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/* ---------- teclado (computadora) ---------- */
// Un campo donde se escribe (en el teléfono, darle el foco abre el teclado).
const isTextField = (t) => !!t && (t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|file|range|color)$/.test(t.type)));
// «/» busca, «N» agrega, flechas para moverse por la tabla, «Esc» cierra.
function onKeys(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target, typing = isTextField(t);
  if (!$('#lock').hidden) return;
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && t && t.classList && t.classList.contains('row-btn')) {
    const all = $$('.view:not([hidden]) .tbl .row-btn').filter((x) => x.offsetParent !== null);
    const k = all.indexOf(t) + (e.key === 'ArrowDown' ? 1 : -1);
    if (all[k]) { e.preventDefault(); all[k].focus(); all[k].closest('tr').scrollIntoView({ block: 'nearest' }); }
    return;
  }
  if (typing || S.sheet || !$('#viewer').hidden) return;
  if (e.key === '/') {
    const box = { facturas: '#f-search', conduces: '#c-search', ordenes: '#o-search', traslados: '#t-search' }[S.tab];
    if (box && $(box)) { e.preventDefault(); $(box).focus(); }
  } else if (e.key === 'n' || e.key === 'N') {
    if (!canEdit()) return;
    if (S.tab === 'facturas' && canUpload()) { e.preventDefault(); pickFiles(); }
    else if (S.tab === 'conduces' && canUpload()) { e.preventDefault(); condTarget = null; $('#cond-input').click(); }
    else if (S.tab === 'ordenes') { e.preventDefault(); $('#o-new').click(); }
    else if (S.tab === 'traslados' && S.projects.length > 1) { e.preventDefault(); openTraslado(null); }
  }
}
const deviceWord = () => (wide() ? 'esta computadora' : 'este teléfono');

/* ---------- espacio de la nube ---------- */
// El plan gratis de Supabase trae alrededor de 1 GB para archivos; las fotos y PDF de aquí son los mismos de la nube.
const CLOUD_FREE_BYTES = 1024 * 1048576;
async function measureStorage() {
  try { const { usage } = await assets.list(); S.fileBytes = usage.bytes || 0; scheduleRender(); } catch (e) { /* sin dato */ }
}

function renderAll() {
  const D = derive();
  const row = document.activeElement && document.activeElement.classList.contains('row-btn') ? document.activeElement : null;
  scheduleItemsAuto();
  $$('.tabs [data-tab]').forEach((b) => { if (b.dataset.tab === S.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  { const m = $('.tabs .more-tab'); if (m) { if (['asistencia', 'nominas', 'proyectos', 'traslados'].includes(S.tab)) m.setAttribute('aria-current', 'page'); else m.removeAttribute('aria-current'); } }
  for (const t of ['facturas', 'conduces', 'ordenes', 'traslados', 'pagos', 'asistencia', 'nominas', 'proyectos']) $('#v-' + t).hidden = S.tab !== t;
  const pay = S.tab === 'pagos' && S.paymentId ? S.payments.find((p) => p.id === S.paymentId) : null;
  const nom = S.tab === 'nominas' && S.nominaId ? nomOf(S.nominaId) : null;
  if (!nom && S.nominaId && S.got.nominas) nomLeave(); // se borró (aquí o en otro aparato)
  $('#back').hidden = !pay && !nom;
  $('#back').setAttribute('aria-label', nom ? 'Volver a las nóminas' : 'Volver a pagos');
  // Donde el título es largo, la nube dice lo mismo en pequeño: si no, el título se parte en dos y la pantalla brinca con cada marca.
  $('.top').classList.toggle('tight', !!pay || !!nom || S.tab === 'asistencia');
  $('#title').textContent = pay ? (pay.name || 'Pago') : nom ? nomNo(nom) : { facturas: 'Facturas', conduces: 'Conduces', ordenes: 'Órdenes', pagos: 'Pagos', asistencia: 'Pase de lista', nominas: 'Nómina', proyectos: 'Proyectos', traslados: 'Traslados' }[S.tab];
  renderBanner(D);
  if (S.tab === 'facturas') renderFacturas(D);
  else if (S.tab === 'ordenes') renderOrdenes(D);
  else if (S.tab === 'pagos') renderPagos(D, pay);
  else if (S.tab === 'asistencia') renderAsistencia(D);
  else if (S.tab === 'nominas') renderNominas(D);
  else if (S.tab === 'conduces') renderConduces(D);
  else if (S.tab === 'traslados') renderTraslados(D);
  else renderProyectos(D);
  // En Conduces, el botón de abajo agrega conduces.
  const fab = $('#fab'), condTab = S.tab === 'conduces';
  fab.hidden = !((S.tab === 'facturas' || condTab) && canUpload());
  fab.dataset.act = condTab ? 'cond-add' : 'add';
  $('#fab-label').textContent = condTab ? 'Agregar conduces' : 'Agregar facturas';
  $('#settings-btn').hidden = S.dbState === 'absent';
  renderSyncChip();
  renderSelBar(D);
  refreshInvoiceSheet(D);
  refreshOrderSheet(D);
  refreshCondSheet(D);
  refreshCreditSheet(D);
  refreshTrSheet();
  // La tabla se volvió a dibujar (llegó algo de la nube, por ejemplo): el teclado sigue en la misma fila.
  if (row && !row.isConnected) { const again = $$('.view:not([hidden]) .row-btn').find((x) => x.dataset.act === row.dataset.act && x.dataset.id === row.dataset.id); if (again) again.focus({ preventScroll: true }); }
}

function renderBanner(D) {
  const parts = [];
  if (S.dbState === 'absent') parts.push('<div class="note warn"><span class="grow"><b>Este navegador no deja guardar datos.</b> Si estás en modo privado, ábrela en una ventana normal.</span></div>');
  else if (S.dbState === 'error') parts.push('<div class="note warn"><span class="grow">No se pudieron cargar tus datos. Cierra la app y vuelve a abrirla.</span></div>');
  if (S.updateReg) parts.push('<div class="note example"><span class="grow"><b>Hay una versión nueva.</b> Se instala sola la próxima vez que abras la app, o actualízala ahora.</span><span class="acts"><button type="button" class="btn sm" data-act="update-app">Actualizar</button></span></div>');
  if (isIOS() && !isStandalone() && !lsGet('facturas.installHintOff')) parts.push('<div class="note example"><span class="grow"><b>Instálala antes de empezar:</b> toca Compartir y luego <b>Agregar a pantalla de inicio</b>. En iPhone, lo que guardes en Safari no pasa a la app instalada.</span><span class="acts"><button type="button" class="btn sm" data-act="install-off">Entendido</button></span></div>');
  { const ns = RT.sync.status(); if (ns.on && ns.code === 'auth') parts.push('<div class="note warn"><span class="grow"><b>La nube pide que vuelvas a entrar</b> para seguir compartiendo los datos con tus otros aparatos.</span><span class="acts"><button type="button" class="btn sm" data-act="settings">Entrar</button></span></div>'); }
  { const ns = RT.sync.status(); if (ns.on && ns.status === 'error' && ['paused', 'unreachable', 'limited'].includes(ns.code)) parts.push(`<div class="note warn"><span class="grow"><b>${ns.code === 'paused' ? 'La nube está en pausa.' : ns.code === 'limited' ? 'La nube tiene una restricción.' : 'No se pudo llegar a la nube.'}</b> ${esc(ns.error)}</span><span class="acts"><button type="button" class="btn sm" data-act="nube-sync">Probar otra vez</button></span></div>`); }
  if (RT.sync.status().on && S.fileBytes > CLOUD_FREE_BYTES * 0.8) parts.push(`<div class="note warn"><span class="grow"><b>La nube se está llenando:</b> tus fotos y PDF ocupan ${esc(fmtBytes(S.fileBytes))} de alrededor de ${esc(fmtBytes(CLOUD_FREE_BYTES))} que trae el plan gratis de Supabase. Cuando se llene, las fotos nuevas no subirán; el plan Pro de Supabase trae mucho más espacio.</span></div>`);
  if (S.aiState && S.aiState !== 'ok') parts.push(`<div class="note warn"><span class="grow"><b>Las facturas no se están leyendo solas.</b> ${esc(AI_ERR[S.aiState === 'badkey' ? 'bad_key' : S.aiState] || AI_ERR.bad_key)}</span><span class="acts"><button type="button" class="btn sm" data-act="settings">Revisar</button></span></div>`);
  const last = Number(lsGet('facturas.lastBackup')) || 0;
  const snooze = Number(lsGet('facturas.backupSnooze')) || 0;
  // Con la nube también: la nube copia lo que se borra o se cambia por error, así que un archivo de vez en cuando (cada mes).
  const cloudOn = RT.sync.status().on;
  if (S.dbState === 'ready' && S.invoices.length && Date.now() - last > (cloudOn ? 30 : 7) * 864e5 && Date.now() > snooze) {
    parts.push(`<div class="note warn"><span class="grow"><b>${last ? 'Haz un respaldo:' : 'Todavía no tienes respaldo en un archivo.'}</b> ${cloudOn ? 'La nube copia también lo que se borra o se cambia por error. Una vez al mes, guarda un respaldo en tu computadora o en Drive.' : `Tus facturas solo están en ${deviceWord()}. ${wide() ? 'Guarda una copia en Drive o en una memoria USB.' : 'Guarda una copia en iCloud Drive o en tu computadora.'}`}</span><span class="acts"><button type="button" class="btn sm" data-act="backup">Respaldar ahora</button><button type="button" class="btn sm ghost" data-act="backup-later">Mañana</button></span></div>`);
  }
  const el = $('#banner');
  el.innerHTML = parts.join('');
  el.hidden = !parts.length;
}

function thumbHTML(i) {
  const tid = i.thumbId || (i.fileType && i.fileType.startsWith('image/') ? i.fileId : null);
  const label = i.fileType === 'application/pdf' ? 'PDF' : i.fileType === 'application/xml' ? 'XML' : 'FOTO';
  const inner = tid ? `<img src="${esc(assetUrl(tid))}" alt="" loading="lazy" decoding="async">` : `<span class="ph">${label}</span>`;
  return `<span class="thumb">${inner}${i.status === 'pagada' ? '<span class="stamp pagado">Pagada</span>' : ''}</span>`;
}
// Las etiquetas de una factura (proyecto, estado, orden, conduces, digitadora, avisos…).
// Lo que le falta a una factura para terminar su proceso (datos, orden de compra, digitadora y pago) y lo que hay que
// revisarle. La pantalla principal muestra las que tienen algo pendiente; las demás están «Listas».
function invMissing(i, D) {
  const falta = [], revisar = [];
  if (i.ai === 'pending') return { falta, revisar, reading: true, done: false };
  for (const f of reviewFlags(i, D)) { if (f === 'Sin orden') continue; if (/^Falta /.test(f)) falta.push(f.slice(6)); else revisar.push(f); }
  if (needsOrder(i, D)) falta.push('orden de compra');
  if (!i.envio && !i.notInvoice) falta.push('mandarla a la digitadora');
  if (i.status === 'pendiente') falta.push(i.payMode === 'reponer' ? `reponerle a ${i.paidBy || 'quien pagó'}` : 'pagarla');
  else if (i.status === 'enpago') falta.push('presentar su pago');
  else if (i.status === 'presentada') falta.push('que la paguen');
  return { falta, revisar, done: !falta.length && !revisar.length };
}
const invGroup = (i, D) => (invMissing(i, D).done ? 'listas' : 'pendientes');
// Los cuatro pasos de la factura, en una línea.
function invStepsHTML(i, D) {
  const flags = reviewFlags(i, D).filter((f) => f !== 'Sin orden');
  const st = (cls, label, title) => `<span class="st ${cls}" title="${esc(title)}">${cls === 'ok' ? ICON.check : ''}${esc(label)}</span>`;
  return `<div class="steps" id="inv-steps">${[
    flags.length ? st('todo', 'Datos', 'Revisar: ' + flags.join(', ')) : st('ok', 'Datos', 'Datos completos'),
    i.order ? st(i.orders.every((o) => o.status === 'autorizada') ? 'ok' : 'todo', 'Orden', i.orders.map((o) => orderNo(o) + ' ' + (ORDER_LABEL[o.status] || '').toLowerCase()).join(', ')) : needsOrder(i, D) ? st('todo', 'Orden', 'Falta la orden de compra') : i.entrega && !i.noOrder ? st('na', 'Sin orden', 'Se entregó sin orden de compra') : st('na', 'Sin orden', 'No lleva orden de compra'),
    i.notInvoice ? '' : i.envio ? st('ok', 'Digitadora', 'Ya se le mandó a la digitadora') : st('todo', 'Digitadora', 'Falta mandarla a la digitadora'),
    i.status === 'pagada' ? st('ok', 'Pago', 'Pagada') : st('todo', 'Pago', INV_LABEL[i.status]),
  ].join('')}</div>`;
}
function invTags(i, D, opts = {}) {
  const tags = [], reading = i.ai === 'pending';
  if (!opts.hideProject && i.project) tags.push(`<span class="proj"><i class="dot" style="--c:${i.project.color}"></i><span>${esc(i.project.name)}</span></span>`);
  if (!opts.hideStatus && i.status !== 'pendiente') tags.push(`<span class="pill ${i.status}">${INV_LABEL[i.status]}</span>`);
  const minor = []; // lo que casi todas tienen o es solo informativo: va al final, como texto suave
  if (isCreditNcf(i.number)) tags.push('<span class="pill nc">Nota de crédito</span>');
  if (i.payMode === 'directo' && !i.pay) minor.push(`<span class="pill nooc minor" title="${esc(payText(i))}">${esc(i.payMethod || 'Pagada aparte')}</span>`);
  if (i.changeOf) minor.push('<span class="pill nooc minor" title="Factura por el cambio de otra factura">Cambio</span>');
  if (((i.struck || []).length || i.struckFixed) && !struckPending(i)) minor.push('<span class="pill nooc minor" title="Artículos tachados (devueltos o cambiados), ya revisada">Con tachados</span>');
  if (reading) tags.push('<span class="pill reading">Leyendo…</span>');
  if (D.orders.length && (i.order || !isCreditNcf(i.number))) {
    if (i.order) {
      for (const o of i.orders || [i.order]) {
        const st = o.status;
        const cls = st === 'autorizada' ? 'ok' : st === 'anulada' ? 'bad' : 'pend';
        tags.push(`<span class="pill oc ${cls}" title="Orden de compra ${esc(orderNo(o))}: ${esc(ORDER_LABEL[st] || '')}"><b>${esc(orderNo(o))}</b>${st === 'autorizada' ? '' : `<span> ${esc((ORDER_LABEL[st] || '').toLowerCase())}</span>`}</span>`);
      }
    }
  }
  const nc = (i.conduces || []).length;
  if (nc) minor.push(`<span class="pill cond minor">${nc === 1 ? (i.conduces[0].number ? 'Conduce <b>' + esc(i.conduces[0].number) + '</b>' : 'Conduce') : nc + ' conduces'}</span>`);
  if (i.abonado > 0 && i.status !== 'pagada') tags.push(`<span class="pill pendiente">Balance ${esc(money(i.toPay, i.currency))}</span>`);
  const di = dueInfo(i);
  if (di && (di.overdue || di.days <= 7)) tags.push(`<span class="pill ${di.overdue ? 'warn' : 'pendiente'}">${dueText(di)}</span>`);
  const m = invMissing(i, D), out = [...tags, ...minor];
  if (m.revisar.length) out.push(`<span class="falta rev"><b>Revisar:</b> ${esc(m.revisar.join(' · '))}</span>`);
  if (opts.brief) return out;
  if (m.falta.length) out.push(`<span class="falta"><b>Le falta:</b> ${esc(m.falta.join(' · '))}</span>`);
  else if (m.done) out.push('<span class="falta ok">Lista: no le falta nada</span>');
  return out;
}
function cardHTML(i, D, opts = {}) {
  const reading = i.ai === 'pending';
  const name = i.supplier || (reading ? 'Leyendo factura…' : 'Factura sin datos');
  const meta = [i.number ? 'NCF ' + RD.normNcf(i.number) : '', fmtDate(i.date)].filter(Boolean).join(' · ') || i.fileName || '';
  const tags = invTags(i, D, opts);
  return `<button type="button" class="inv" data-act="open-inv" data-id="${esc(i.id)}">${thumbHTML(i)}<span class="inv-main"><span class="inv-top"><span class="supplier${i.supplier ? '' : ' muted'}">${esc(name)}</span><span class="amount">${esc(money(i.amount, i.currency))}</span></span><span class="inv-meta">${esc(meta)}</span>${hitLineHTML(i, opts.words)}<span class="tags">${tags.join('')}</span></span></button>`;
}

/* ---------- en la computadora: tablas que se ordenan tocando el encabezado ---------- */
const wideMQ = window.matchMedia ? window.matchMedia('(min-width: 960px)') : null;
const wide = () => !!(wideMQ && wideMQ.matches);
function sortRows(scope, items, val) {
  const s = S.sort[scope];
  if (!s) return items;
  return [...items].sort((a, b) => {
    const x = val(a, s.k), y = val(b, s.k);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'es', { numeric: true });
    return c * s.dir;
  });
}
function thHTML(scope, k, label, cls = '') {
  if (!k) return `<th class="${cls}"><span class="th-txt">${label}</span></th>`;
  const s = S.sort[scope], on = !!s && s.k === k;
  return `<th class="${cls}" aria-sort="${on ? (s.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" class="th-sort${on ? ' on' : ''}" data-act="sort" data-scope="${scope}" data-k="${k}">${label}<span class="th-dir" aria-hidden="true">${on ? (s.dir > 0 ? '▲' : '▼') : ''}</span></button></th>`;
}
// Primer toque: de mayor a menor en montos y fechas, de la A a la Z en lo demás; segundo, al revés; tercero, como venía.
function toggleSort(scope, k) {
  const cur = S.sort[scope], first = ['amount', 'total', 'est', 'date'].includes(k) ? -1 : 1;
  S.sort[scope] = !cur || cur.k !== k ? { k, dir: first } : cur.dir === first ? { k, dir: -first } : null;
}
const invVal = (i, k) => (k === 'amount' ? (isNum(i.amount) ? i.amount : -Infinity) : k === 'date' ? i.date || '' : k === 'number' ? RD.normNcf(i.number) || '' : k === 'status' ? INV_LABEL[i.status] || '' : norm(i.supplier || ''));
function invTableHTML(items, D, gk = 'g', opts = {}) {
  const pick = canEdit() && !opts.noPick, rm = !!opts.rm;
  const rows = sortRows('inv', items, invVal).map((i) => {
    const name = i.supplier || (i.ai === 'pending' ? 'Leyendo factura…' : 'Factura sin datos');
    return `<tr data-act="open-inv" data-id="${esc(i.id)}"${S.sel.has(i.id) ? ' class="sel"' : ''}>${pick ? `<td class="c-sel" data-act="sel-cell"><input type="checkbox" data-act="sel" data-sel="inv" data-g="${esc(gk)}" value="${esc(i.id)}" aria-label="Elegir"${S.sel.has(i.id) ? ' checked' : ''}></td>` : ''}<td class="c-main"><span class="c-th">${thumbHTML(i)}</span><button type="button" class="row-btn${i.supplier ? '' : ' muted'}" data-act="open-inv" data-id="${esc(i.id)}">${esc(name)}</button></td><td class="mono">${esc(i.number ? RD.normNcf(i.number) : '—')}</td><td>${esc(fmtDate(i.date) || '—')}</td><td><span class="pill ${i.status}">${INV_LABEL[i.status]}</span></td><td class="c-tags">${hitLineHTML(i, opts.words)}${invTags(i, D, { hideProject: true, hideStatus: true, brief: !!opts.noPick }).join('')}</td><td class="r mono">${esc(money(i.amount, i.currency))}</td>${rm ? `<td class="c-rm"><button type="button" class="icon-btn sm" data-act="pay-rm" data-id="${esc(i.id)}" aria-label="Quitar del pago" title="Quitar del pago">${ICON.close}</button></td>` : ''}</tr>`;
  }).join('');
  return `<table class="tbl inv-tbl"><colgroup>${pick ? '<col class="w-sel">' : ''}<col class="w-main"><col class="w-ncf"><col class="w-date"><col class="w-st"><col><col class="w-amt">${rm ? '<col class="w-rm">' : ''}</colgroup><thead><tr>${pick ? `<th class="c-sel"><input type="checkbox" data-act="sel" data-sel="all" data-g="${esc(gk)}" aria-label="Elegir todas"></th>` : ''}${thHTML('inv', 'supplier', 'Proveedor')}${thHTML('inv', 'number', 'NCF')}${thHTML('inv', 'date', 'Fecha')}${thHTML('inv', 'status', 'Estado')}${thHTML('inv', '', 'Etiquetas')}${thHTML('inv', 'amount', 'Monto', 'r')}${rm ? '<th class="c-rm"></th>' : ''}</tr></thead><tbody>${rows}</tbody></table>`;
}
function condTableHTML(items, D, invById) {
  const invOf = (c) => { const inv = c.invoiceId ? invById.get(c.invoiceId) : null; return inv ? (inv.number ? RD.normNcf(inv.number) : inv.supplier || 'sin NCF') : ''; };
  const val = (c, k) => (k === 'total' ? (isNum(c.total) ? c.total : -Infinity) : k === 'date' ? c.date || '' : k === 'factura' ? invOf(c) : k === 'material' ? norm([c.material, c.qty].filter(Boolean).join(' ')) : String(c.number || ''));
  const rows = sortRows('cond', items, val).map((c) => {
    const p = c.projectId ? D.projById.get(c.projectId) : null, inv = invOf(c);
    return `<tr data-act="open-cond" data-id="${esc(c.id)}"><td class="c-main"><span class="c-th">${condThumbHTML(c)}</span><button type="button" class="row-btn" data-act="open-cond" data-id="${esc(c.id)}">${esc(c.number || 'Sin número')}</button>${c.dup ? ' <span class="pill warn">¿Repetido?</span>' : ''}</td><td>${esc(fmtDate(c.date) || '—')}</td><td>${esc([c.material, c.qty].filter(Boolean).join(' ') || '—')}</td><td class="r mono">${isNum(c.trips) ? esc(String(c.trips)) : '—'}</td><td>${esc(p ? p.name : '—')}</td><td class="mono">${c.order ? esc(orderNo(c.order)) : '—'}</td><td>${inv ? `<span class="mono">${esc(inv)}</span>` : '<span class="pill pendiente">Sin factura</span>'}</td><td class="r mono">${c.ai === 'pending' ? '<span class="pill reading">Leyendo…</span>' : isNum(c.total) ? esc(money(c.total, c.currency)) : '—'}</td></tr>`;
  }).join('');
  return `<table class="tbl cond-tbl"><colgroup><col class="w-cmain"><col class="w-date"><col><col class="w-trips"><col class="w-proj"><col class="w-ord"><col class="w-ncf"><col class="w-amt"></colgroup><thead><tr>${thHTML('cond', 'number', 'Conduce')}${thHTML('cond', 'date', 'Fecha')}${thHTML('cond', 'material', 'Material')}${thHTML('cond', '', 'Viajes', 'r')}${thHTML('cond', '', 'Proyecto')}${thHTML('cond', '', 'Orden')}${thHTML('cond', 'factura', 'Factura')}${thHTML('cond', 'total', 'Total', 'r')}</tr></thead><tbody>${rows}</tbody></table>`;
}
function orderTableHTML(items, D, hints, opts = {}) {
  const val = (o, k) => (k === 'est' ? orderEst(o) || -Infinity : k === 'date' ? (o.date || '') + '|' + (o.createdAt || '') : k === 'supplier' ? norm(o.supplier || '') : k === 'by' ? norm(o.requestedBy || '') : k === 'status' ? ORDER_LABEL[o.status] || '' : orderNo(o));
  const rowOf = (o) => {
    const invs = D.invByOrder.get(o.id) || [], est = orderEst(o);
    return `<tr data-act="open-order" data-id="${esc(o.id)}"><td class="c-main"><button type="button" class="row-btn mono" data-act="open-order" data-id="${esc(o.id)}">${esc(orderNo(o))}</button></td><td>${esc(fmtDate(o.date) || '—')}${orderMadeShort(o) ? `<small class="o-time">${esc(orderMadeShort(o))}</small>` : ''}</td><td>${esc(o.supplier || '—')}</td><td>${esc(o.requestedBy || '—')}</td><td><span class="pill o-${o.status}">${ORDER_LABEL[o.status]}</span></td><td class="r mono">${(o.items || []).length}</td><td class="r mono">${est ? esc(money(est)) : '—'}</td><td>${invs.length ? esc(plural(invs.length, 'factura', 'facturas')) : o.status !== 'anulada' && isTransportOrder(o) ? (() => { const l = orderLoad(o, D), k = orderConds0(o, D).length; return `${trPillsHTML(l, k).replace('<span class="pill pendiente">Falta la factura</span>', '')}<small class="${!l.has || (l.full && !l.over) ? '' : 'o-half'}">${esc(l.has ? (l.full && !l.over ? `${l.count} · falta la factura` : l.line) : k ? plural(k, 'conduce', 'conduces') : 'esperando material')}</small>`; })() : orderConds0(o, D).length ? `<span class="pill cond">${esc(plural(orderConds0(o, D).length, 'conduce', 'conduces'))}</span><small class="o-half">falta la factura</small>` : hints && hints.get(o.id) ? `<small class="o-maybe">${esc(orderHintText(hints.get(o.id)))}</small>` : '—'}</td></tr>`;
  };
  const rows = opts.groups
    ? opts.groups.map((g) => `<tr class="req-row"><td colspan="8">${g.k ? '<span class="req-lbl">Solicitante</span> ' : ''}<b class="req-name">${esc(g.name)}</b> <span class="req-n">${esc(plural(g.items.length, 'orden', 'órdenes'))}</span></td></tr>` + sortRows('ord', g.items, val).map(rowOf).join('')).join('')
    : sortRows('ord', items, val).map(rowOf).join('');
  return `<table class="tbl ord-tbl"><colgroup><col class="w-ord"><col class="w-date"><col><col class="w-by"><col class="w-st"><col class="w-trips"><col class="w-amt"><col class="w-ncf"></colgroup><thead><tr>${thHTML('ord', 'number', 'Orden')}${thHTML('ord', 'date', 'Fecha')}${thHTML('ord', 'supplier', 'Proveedor')}${thHTML('ord', 'by', 'Solicitante')}${thHTML('ord', 'status', 'Estado')}${thHTML('ord', '', 'Artículos', 'r')}${thHTML('ord', 'est', 'Estimado', 'r')}${thHTML('ord', '', 'Facturas')}</tr></thead><tbody>${rows}</tbody></table>`;
}

/* ---------- en la computadora: marcar varias facturas y hacer algo con todas ---------- */
// Varias de una vez (en la computadora): las que ya se pagaron por fuera de la app salen de pendientes.
async function markPaidDirect(ids) {
  const D = derive();
  const list = ids.map((x) => D.invoices.find((i) => i.id === x)).filter((i) => i && i.status === 'pendiente' && !i.pay);
  if (!list.length) { toast('Ninguna de las elegidas está pendiente.'); return; }
  const ok = await write(async () => { for (const i of list) { const raw = S.invoices.find((x) => x.id === i.id); await db.doc('invoices/' + i.id).update({ payMode: 'directo', termsCheck: false, paidDate: raw.paidDate || raw.date || todayISO(), hist: histAdd(raw, histEntry('Marcada como ya pagada')) }); } });
  if (ok) { for (const i of list) S.sel.delete(i.id); toastAct(`${plural(list.length, 'factura marcada', 'facturas marcadas')} como ya pagada${list.length === 1 ? '' : 's'}`, 'Deshacer', () => write(async () => { for (const i of list) await db.doc('invoices/' + i.id).update({ payMode: '' }); }, 'Vuelven a pendientes')); renderAll(); }
}
function renderSelBar(D) {
  const el = $('#sel-bar');
  if (!el) return;
  const ids = [...S.sel];
  if (!wide() || S.tab !== 'facturas' || !ids.length || !canEdit()) { el.hidden = true; el.innerHTML = ''; return; }
  const invs = ids.map((id) => D.invoices.find((i) => i.id === id)).filter(Boolean);
  const pend = invs.filter((i) => i.status === 'pendiente').length, toDigi = invs.filter((i) => !i.envio && !i.notInvoice).length;
  el.hidden = false;
  el.innerHTML = `<span class="grow"><b>${plural(invs.length, 'factura elegida', 'facturas elegidas')}</b> · <span class="mono">${esc(totalStr(invs, 'toPay'))}</span></span>`
    + `<button type="button" class="btn sm primary" data-act="sel-pay"${pend ? '' : ' disabled title="Ninguna está pendiente"'}>Armar pago${pend && pend < invs.length ? ' (' + pend + ')' : ''}</button>`
    + `<button type="button" class="btn sm" data-act="sel-digi"${toDigi ? '' : ' disabled title="Ya se le mandaron todas"'}>Mandar a la digitadora${toDigi && toDigi < invs.length ? ' (' + toDigi + ')' : ''}</button>`
    + `<button type="button" class="btn sm" data-act="sel-paid"${pend ? '' : ' disabled title="Ninguna está pendiente"'} title="Las que ya se pagaron al contado o por fuera de la app">Ya se pagaron${pend && pend < invs.length ? ' (' + pend + ')' : ''}</button>`
    + `<button type="button" class="btn sm" data-act="sel-xlsx">${ICON.sheet} Excel</button>`
    + `<button type="button" class="btn sm ghost" data-act="sel-clear">Quitar</button>`;
}
function syncSelBoxes() {
  for (const b of $$('#f-list input[data-sel="inv"]')) b.checked = S.sel.has(b.value);
  for (const g of $$('#f-list input[data-sel="all"]')) {
    const kids = $$(`#f-list input[data-sel="inv"][data-g="${g.dataset.g}"]`);
    const on = kids.filter((b) => b.checked).length;
    g.checked = on > 0 && on === kids.length;
    g.indeterminate = on > 0 && on < kids.length;
  }
  renderSelBar(derive());
}

/* ---------- «Más» en el teléfono: lo que no cabe en la barra de abajo ---------- */
function openMoreMenu() {
  const row = (attrs, icon, title, sub) => `<button type="button" class="menu-row" ${attrs}><span class="menu-ic">${icon}</span><span class="grow"><b>${title}</b><small>${sub}</small></span></button>`;
  const IC = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  openSheet(`${sheetHead('Más')}<div class="sheet-b"><div class="menu-list">
    ${row('data-act="go-tab" data-go="asistencia"', IC('<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 2.5v3M16 2.5v3M8 13l2.5 2.5L16 10"/>'), 'Pase de lista', 'Asistencia de los obreros, por quincena')}
    ${row('data-act="go-tab" data-go="nominas"', IC('<rect x="3" y="6" width="18" height="12" rx="1.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/>'), 'Nómina', 'Lo que se paga cada quincena: aprobar, firmar y cerrar')}
    ${row('data-act="go-tab" data-go="proyectos"', IC('<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>'), 'Proyectos', 'Obras, presupuesto y lo gastado')}
    ${row('data-act="go-tab" data-go="traslados"', IC('<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>'), 'Traslados de materiales', 'De una obra a otra, y lo que se deben')}
    ${row('data-act="sups"', IC('<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/>'), 'Proveedores', 'Crédito, banco y cuenta de cada uno')}
    ${row('data-act="digi-open"', IC('<path d="M4 6h16v12H4z"/><path d="M4 7l8 6 8-6"/>'), 'Digitadora', 'Lo que falta por mandar y los envíos')}
    ${row('data-act="trash-open"', ICON.trash, 'Papelera', S.papelera.length ? plural(S.papelera.length, 'cosa', 'cosas') + ' para recuperar' : 'Lo borrado se queda aquí 30 días')}
    ${row('data-act="settings"', IC('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'), 'Ajustes', 'Empresa, lectura automática, nube y respaldos')}
  </div></div>`, { type: 'more', id: 'more' });
}

function renderFacturas(D) {
  renderTodo(D);
  if (S.projectFilter !== 'all' && S.projectFilter !== 'none' && !D.projById.has(S.projectFilter) && S.got.projects) S.projectFilter = 'all';
  const base = D.invoices.filter((i) => inProject(i) && inDates(i));
  if (!SEGS.some(([k]) => k === S.filter)) S.filter = 'pendientes';
  const counts = { pendientes: 0, listas: 0, todas: base.length };
  for (const i of base) counts[invGroup(i, D)]++;
  { const nf = (S.projectFilter !== 'all') + (S.invOrder !== 'all') + !!S.dateFilter, fb = $('#f-filt'); if (fb) { fb.textContent = S.showFilters ? 'Ocultar los filtros' : nf ? `Filtros (${nf} puesto${nf === 1 ? '' : 's'})` : 'Filtrar por proyecto, orden o fecha'; fb.setAttribute('aria-expanded', String(!!S.showFilters)); } $('#f-filters').classList.toggle('open', !!S.showFilters); }
  $('#f-seg').innerHTML = SEGS.map(([k, label]) => `<button type="button" data-act="filter" data-f="${k}" aria-pressed="${S.filter === k}"><span>${label}</span><span class="n">${counts[k]}</span></button>`).join('');
  const noneN = D.invoices.filter((i) => !i.project).length;
  const chips = [`<button type="button" class="chip" data-act="projf" data-p="all" aria-pressed="${S.projectFilter === 'all'}"><span>Todos los proyectos</span></button>`];
  if (noneN || S.projectFilter === 'none') chips.push(`<button type="button" class="chip" data-act="projf" data-p="none" aria-pressed="${S.projectFilter === 'none'}"><i class="dot ring"></i><span>Sin proyecto</span></button>`);
  for (const p of D.projects) chips.push(`<button type="button" class="chip" data-act="projf" data-p="${esc(p.id)}" aria-pressed="${S.projectFilter === p.id}"><i class="dot" style="--c:${p.color}"></i><span>${esc(p.name)}</span></button>`);
  $('#f-chips').innerHTML = chips.join('');
  const och = $('#f-ochips');
  if (D.orders.length && !S.focus) {
    const pool = base.filter((i) => S.filter === 'todas' || invGroup(i, D) === S.filter);
    const con = pool.filter((i) => i.order).length;
    och.hidden = false;
    och.innerHTML = [['all', 'Todas', pool.length], ['con', 'Con orden', con], ['sin', 'Sin orden', pool.length - con]]
      .map(([k, label, n]) => `<button type="button" class="chip" data-act="invorder" data-o="${k}" aria-pressed="${S.invOrder === k}"><span>${label}</span><span class="n">${n}</span></button>`).join('');
  } else { och.hidden = true; och.innerHTML = ''; }
  // Fechas: por mes (de la fecha de la factura) o de un día a otro.
  const fd = $('#f-dates');
  if (D.invoices.length && !S.focus) {
    const months = [...new Set(D.invoices.map((i) => i.mes || invDay(i).slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
    if (S.dateFilter && S.dateFilter !== 'range' && !months.includes(S.dateFilter)) months.unshift(S.dateFilter);
    const opts = [['', 'Todas las fechas'], ...months.map((m) => [m, monthName(m)]), ['range', 'Elegir fechas…']];
    const sig = JSON.stringify([opts, S.dateFilter, S.dateFrom, S.dateTo]);
    fd.hidden = false;
    if (fd.dataset.sig !== sig) {
      fd.dataset.sig = sig;
      fd.innerHTML = `<label class="date-pick"><span class="sr">Fechas</span><select id="f-month">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === S.dateFilter ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>${S.dateFilter === 'range' ? `<label class="date-in"><span>Desde</span><input type="date" id="f-from" value="${esc(S.dateFrom)}"></label><label class="date-in"><span>Hasta</span><input type="date" id="f-to" value="${esc(S.dateTo)}"></label>` : ''}`;
    }
  } else { fd.hidden = true; fd.innerHTML = ''; fd.dataset.sig = ''; }

  const q = norm(S.search);
  const list = visibleList(D);
  const sum = $('#f-sum');
  if (S.got.invoices && base.length) {
    const canMake = !S.focus && S.filter === 'pendientes' && list.some((i) => i.status === 'pendiente') && canEdit();
    const acts = (list.length ? `<button type="button" class="btn sm" data-act="list-xlsx">${ICON.sheet} Excel</button>` : '') + `<button type="button" class="btn sm" data-act="inf-open">${ICON.down} Informe</button>` + (canMake ? `<button type="button" class="btn sm" data-act="new-pay-from">Armar pago con estas ${ICON.right}</button>` : '');
    const focusLine = S.focus ? `<div class="focus-line"><span class="grow">Mostrando: <b>${FOCUS_LABEL[S.focus] || FOCUS_LABEL.sinorden}</b></span><button type="button" class="btn sm" data-act="focus-off">Ver todas</button></div>` : '';
    sum.innerHTML = `${focusLine}<div class="sumline"><span>${plural(list.length, 'factura', 'facturas')} · <b class="mono">${esc(totalStr(list, 'toPay'))}</b></span>${acts ? `<span class="acts">${acts}</span>` : ''}</div>${q && canEdit() ? itemsHintHTML(D) : ''}`;
  } else sum.innerHTML = '';

  const el = $('#f-list');
  if (!S.got.invoices) { el.innerHTML = S.dbState === 'absent' ? '' : '<p class="loading">Cargando tus facturas…</p>'; return; }
  if (!D.invoices.length) {
    el.innerHTML = `<div class="empty"><h2>Aquí van a aparecer tus facturas</h2><ol><li>Toca <b>Agregar facturas</b> y elige las fotos, PDF o XML que te mandaron.</li><li>Si la factura es electrónica, la app lee su código QR o su XML y toma el e-NCF, el RNC, la fecha y el monto. Si agregas tu clave de API en <b>Ajustes</b>, también lee las de papel.</li><li>Cuando toque pagar, ve a <b>Pagos</b>, elige cuáles entran y comparte el PDF o el Excel.</li></ol>${canUpload() ? `<button type="button" class="btn primary" data-act="add">${ICON.plus} Agregar facturas</button>` : ''}</div>`;
    return;
  }
  if (!list.length) {
    const what = { pendientes: 'pendientes', listas: 'listas', todas: '' }[S.filter];
    const oc = !S.focus && D.orders.length && S.invOrder !== 'all' ? (S.invOrder === 'con' ? 'con orden de compra' : 'sin orden de compra') : '';
    const proj = S.projectFilter !== 'all' ? 'en este proyecto' : '';
    const when = !S.focus && S.dateFilter ? (S.dateFilter === 'range' ? 'en esas fechas' : 'en ' + monthName(S.dateFilter).toLowerCase()) : '';
    el.innerHTML = `<div class="empty"><p>${q ? 'Nada coincide con tu búsqueda.' : ['No hay facturas', what, oc, proj, when].filter(Boolean).join(' ') + '.'}</p></div>`;
    return;
  }
  const LIM = wide() ? 150 : 60, words = searchWords(S.search);
  const vis = new Set(list.map((i) => i.id));
  for (const id of [...S.sel]) if (!vis.has(id)) S.sel.delete(id);
  const cards = (items, key) => ((sh) => (wide() ? invTableHTML(sh, D, key, { words }) : sh.map((i) => cardHTML(i, D, { hideProject: true, words })).join('')))(items.length <= LIM || S.showAll.has(key) ? items : items.slice(0, LIM))
    + (items.length > LIM && !S.showAll.has(key) ? `<button type="button" class="btn sm more" data-act="more" data-k="${esc(key)}">Ver ${items.length - LIM} más</button>` : '');
  // Divididas por mes (el más nuevo arriba) y, dentro de cada mes, por proyecto.
  const force = !!q || !!S.focus;
  const body = (items, mk) => (S.projectFilter === 'all'
    ? groupByProject(items, D).map((g) => `<section class="group"><h2 class="group-h">${g.color ? `<i class="dot" style="--c:${g.color}"></i>` : '<i class="dot ring"></i>'}<span class="gname">${esc(g.name)}</span><span class="gmeta">${g.items.length} · ${esc(totalStr(g.items, 'toPay'))}</span></h2><div class="list">${cards(g.items, mk + ':' + g.id)}</div></section>`).join('')
    : `<div class="list">${cards(items, mk + ':p:' + S.projectFilter)}</div>`);
  el.innerHTML = byMonth(list).map(({ ym, items }) => monthSectionHTML(ym, D, `${plural(items.length, 'factura', 'facturas')} · ${totalStr(items, 'toPay')}`, monthShown(ym, D, force, 'f') ? body(items, ym || 'sf') : '', force, 'f')).join('');
}

/* ---------- para hacer ---------- */
function needsReading(i) { return (i.ai === 'off' || i.ai === 'failed') && !i.notInvoice && i.status !== 'pagada' && !!i.fileId && (i.fileType === 'application/pdf' || String(i.fileType || '').startsWith('image/')); }
function readyToPay(i, D) { return i.status === 'pendiente' && isNum(i.amount) && !reviewFlags(i, D).length && !(i.order && i.order.status !== 'autorizada'); }
function renderTodo(D) {
  const el = $('#todo');
  if (!el) return;
  if (!S.got.invoices || !S.got.orders || !S.got.payments || !S.got.conduces || !S.got.envios || !S.got.entregas || !S.got.nominas || !S.got.workers || !S.got.asistencia || !canEdit()) { el.hidden = true; el.innerHTML = ''; return; }
  const live = D.invoices.filter((i) => i.status !== 'pagada');
  const unread = live.filter((i) => needsReading(i) && i.ai !== 'pending');
  const review = live.filter((i) => reviewFlags(i, D).some((f) => f !== 'Sin orden'));
  const noOrd = live.filter((i) => needsOrder(i, D));
  const toSign = D.orders.filter((o) => (o.status === 'borrador' || o.status === 'enviada') && !o.entrega);
  const waiting = D.orders.filter((o) => orderWaitsInv(o, D));
  const ready = D.invoices.filter((i) => readyToPay(i, D));
  const presented = S.payments.filter((p) => p.status === 'presentado');
  const row = (n, text, btn, cls = '') => `<div class="todo-row ${cls}"><span class="n">${n}</span><span class="grow">${text}</span>${btn}</div>`;
  const b = (act, label, extra = '', cls = '') => `<button type="button" class="btn sm${cls}" data-act="${act}"${extra}>${label}</button>`;
  const rows = [];
  if (unread.length) rows.push(ai.hasKey() ? row(unread.length, plural(unread.length, 'factura sin leer', 'facturas sin leer'), b('read-all', 'Leer todas'))
    : row(unread.length, `${plural(unread.length, 'factura', 'facturas')} sin datos. Con la clave de API se llenan solas.`, b('settings', 'Ajustes')));
  if (review.length) rows.push(row(review.length, plural(review.length, 'factura con algo que revisar', 'facturas con algo que revisar'), b('focus', 'Ver', ' data-f="revisar"'), 'warn'));
  if (noOrd.length) rows.push(row(noOrd.length, plural(noOrd.length, 'factura sin orden de compra', 'facturas sin orden de compra'), b('focus', 'Ver', ' data-f="sinorden"'), 'warn'));
  const condWait = D.conduces.filter((c) => !c.invoiceId && c.ai !== 'pending' && !c.equipo);
  if (condWait.length) rows.push(row(condWait.length, plural(condWait.length, 'conduce esperando su factura', 'conduces esperando su factura'), b('cond-list', 'Ver')));
  // Digitadora: se le mandan las de cada día al final del día.
  const toDigi = pendingDigi(D), today = todayISO(), late = digiLate();
  const digiToday = toDigi.filter((i) => addedDay(i) === today).length, digiOld = toDigi.length - digiToday;
  const sentToday = D.envios.filter((e) => e.date === today).sort((x, y) => (Number(x.number) || 0) - (Number(y.number) || 0));
  const nSent = sentToday.reduce((s, e) => s + (e.invoiceIds || []).length, 0);
  const oldTxt = plural(digiOld, 'factura', 'facturas') + ' de días anteriores';
  const digiRows = [];
  if (toDigi.length && late && digiToday) digiRows.push(row(toDigi.length, `Manda las de hoy a la digitadora: ${plural(digiToday, 'factura', 'facturas')}${digiOld ? ' y ' + oldTxt : ''}`, b('digi-open', 'Mandar', '', ' primary'), 'now'));
  else if (toDigi.length && late) digiRows.push(row(toDigi.length, `${oldTxt} sin mandar a la digitadora`, b('digi-open', 'Mandar', '', ' primary'), 'warn'));
  else if (toDigi.length) digiRows.push(row(toDigi.length, plural(toDigi.length, 'factura por mandar a la digitadora', 'facturas por mandar a la digitadora') + (digiOld ? (digiToday ? ` · ${digiOld} de días anteriores` : ' · de días anteriores') : ''), b('digi-open', 'Mandar'), digiOld ? 'warn' : ''));
  if (nSent) digiRows.push(row(nSent, `Hoy ya le mandaste ${plural(nSent, 'factura', 'facturas')} a la digitadora (${sentToday.length > 1 ? 'envíos ' + sentToday.map((e) => e.number).join(', ') : 'envío ' + sentToday[0].number})`, b('envio-view', 'Ver', ` data-id="${esc(sentToday[sentToday.length - 1].id)}"`), 'ok'));
  if (late) rows.unshift(...digiRows); else rows.push(...digiRows);
  const overdue = live.filter((i) => FOCUS.vencidas(i)), soon = live.filter((i) => FOCUS.porvencer(i));
  if (overdue.length) rows.push(row(overdue.length, `${plural(overdue.length, 'factura vencida', 'facturas vencidas')} · <b class="mono">${esc(totalStr(overdue))}</b>`, b('focus', 'Ver', ' data-f="vencidas"'), 'warn'));
  if (soon.length) rows.push(row(soon.length, `${plural(soon.length, 'factura vence', 'facturas vencen')} esta semana · <b class="mono">${esc(totalStr(soon))}</b>`, b('focus', 'Ver', ' data-f="porvencer"')));
  // Los meses que ya pasaron y no se han entregado (después de los avisos de pago).
  { const cur = todayISO().slice(0, 7), pend = monthsToDeliver(D).filter((x) => x.ym < cur);
    if (pend.length) { const last = pend[0]; rows.push(row(pend.length === 1 ? '!' : pend.length, pend.length === 1 ? `<b>${esc(monthName(last.ym))}</b> sin entregar: ${esc(monthCountText(last))}` : `${pend.length} meses sin entregar (de ${esc(monthName(pend[pend.length - 1].ym).toLowerCase())} a ${esc(monthName(last.ym).toLowerCase())})`, b('ent-open', 'Entregar', ` data-m="${last.ym}"`), 'warn')); } }
  if (toSign.length) rows.push(row(toSign.length, plural(toSign.length, 'orden por firmar', 'órdenes por firmar'), b('go-orders', 'Ver', ' data-f="porfirmar"')));
  const crLive = D.credits.filter((c) => c.balance > 0.005);
  if (crLive.length) rows.push(row(crLive.length, `${crLive.length === 1 ? 'devolución con saldo a favor' : 'devoluciones con saldo a favor'}: <b class="mono">${esc(crBalStr(crLive))}</b>. Se descuenta en el próximo pago a ${crLive.length === 1 ? 'ese proveedor' : 'esos proveedores'}`, b('tab', 'Ver', ' data-tab="pagos"'), 'ok'));
  const half = ordersHalf(D);
  if (half.length) rows.push(row(half.length, `${half.length === 1 ? 'orden con conduce quedó a medias' : 'órdenes con conduce quedaron a medias'}: ${esc(half.slice(0, 2).map((x) => `${orderNo(x.o)} (${x.l.count})`).join(', '))}${half.length > 2 ? '…' : ''}. Falta material o subir un conduce`, b('go-orders', 'Ver', ' data-f="transporte"')));
  if (waiting.length) rows.push(row(waiting.length, plural(waiting.length, 'orden sin factura: te falta esa factura', 'órdenes sin factura: te faltan esas facturas'), b('go-orders', 'Ver', ' data-f="sinfactura"')));
  if (ready.length) rows.push(row(ready.length, `${plural(ready.length, 'factura lista', 'facturas listas')} para pagar · <b class="mono">${esc(totalStr(ready, 'toPay'))}</b>`, b('pay-ready', 'Armar pago', '', ' primary'), 'ok'));
  if (approvalOn()) {
    const waitAp = presented.filter((p) => !p.approvedAt), apOk = presented.filter((p) => p.approvedAt);
    if (waitAp.length) rows.push(amOwner() ? row(waitAp.length, plural(waitAp.length, 'pago esperando tu aprobación', 'pagos esperando tu aprobación'), b('tab', 'Ver', ' data-tab="pagos"', ' primary'), 'now') : row(waitAp.length, plural(waitAp.length, 'pago esperando la aprobación del dueño', 'pagos esperando la aprobación del dueño'), b('tab', 'Ver', ' data-tab="pagos"')));
    if (apOk.length) rows.push(row(apOk.length, plural(apOk.length, 'pago aprobado, falta pagarlo', 'pagos aprobados, falta pagarlos'), b('tab', 'Ver', ' data-tab="pagos"'), 'ok'));
  } else if (presented.length) rows.push(row(presented.length, plural(presented.length, 'pago presentado, esperando que lo paguen', 'pagos presentados, esperando que los paguen'), b('tab', 'Ver', ' data-tab="pagos"')));
  rows.push(...nomTodoRows(row, b));
  // Traslados: los que llegaron con diferencia y los que falta anotar lo que llegó.
  const trBad = S.traslados.filter((t) => trState(t) === 'diferencia'), trWait = S.traslados.filter((t) => trState(t) === 'porrecibir');
  if (trBad.length) rows.push(row(trBad.length, plural(trBad.length, 'traslado llegó con diferencia (no llegó lo mismo que salió)', 'traslados llegaron con diferencia (no llegó lo mismo que salió)'), b('tab', 'Ver', ' data-tab="traslados"'), 'warn'));
  if (trWait.length) rows.push(row(trWait.length, plural(trWait.length, 'traslado por recibir: falta anotar lo que llegó', 'traslados por recibir: falta anotar lo que llegó'), b('tab', 'Ver', ' data-tab="traslados"')));
  const repPend = D.invoices.filter((i) => i.payMode === 'reponer' && i.status === 'pendiente');
  if (repPend.length) { const who = uniqList(repPend.map((i) => i.paidBy || '')); rows.push(row(repPend.length, `${plural(repPend.length, 'factura', 'facturas')} por reponer${who.length === 1 ? ' a ' + esc(who[0]) : ` a ${who.length} personas`} · <b class="mono">${esc(totalStr(repPend, 'toPay'))}</b>`, b('tab', 'Ver', ' data-tab="pagos"'))); }
  const infD = infDue();
  if (infD && todayISO() >= infD) rows.push(row('!', `Toca el informe quincenal para el jefe (el último fue ${esc(infRange(S.inf.lastFrom, S.inf.lastTo).toLowerCase())})`, b('inf-open', 'Hacer informe', '', ' primary'), 'now'));
  const itemsLine = itemsLineHTML(D);
  el.hidden = !rows.length && !itemsLine;
  // Lo urgente arriba; si son muchas, se ven las primeras y «Ver todo».
  const RANK = { now: 0, warn: 1, ok: 2 };
  const ranked = rows.map((h, k) => ({ h, k, r: (RANK[(/class="todo-row ([a-z]*)/.exec(h) || [])[1]] ?? 3) })).sort((a, b) => a.r - b.r || a.k - b.k).map((x) => x.h);
  const LIMIT = 3, shown = S.todoAll || ranked.length <= LIMIT + 1 ? ranked : ranked.slice(0, LIMIT);
  const more = ranked.length > LIMIT + 1 ? `<div class="todo-more"><button type="button" class="link" data-act="todo-all">${S.todoAll ? 'Ver menos' : `Ver todo (${ranked.length})`}</button></div>` : '';
  el.innerHTML = rows.length || itemsLine ? `<div class="todo"><h2>Para hacer</h2>${itemsLine}${shown.join('')}${more}</div>` : '';
}

function renderQueue() {
  const el = $('#queue');
  const q = S.queue;
  if (!q.length) { el.hidden = true; el.innerHTML = ''; return; }
  const left = q.filter((x) => !x.done).length;
  const cls = { espera: 'q-busy', preparando: 'q-busy', subiendo: 'q-busy', leyendo: 'q-busy', lista: 'q-ok', qr: 'q-ok', xml: 'q-ok', orden: 'q-ok', conduce: 'q-ok', devolucion: 'q-ok', manual: 'q-manual', error: 'q-error' };
  el.hidden = false;
  el.innerHTML = `<div class="q-head"><b>${left ? `Procesando ${left} de ${q.length}…` : `Listo: ${plural(q.length, 'archivo', 'archivos')}`}</b>${left ? '' : '<button type="button" class="btn sm ghost" data-act="queue-clear">Ocultar</button>'}</div><ul class="q-list">${q.map((x) => `<li class="${cls[x.state]}"><span class="q-dot"></span><span class="q-name">${esc(x.name)}</span><span class="q-state">${esc(Q_LABEL[x.state] + (x.msg ? ': ' + x.msg : ''))}</span></li>`).join('')}</ul>`;
}

// Por reponer: lo que se pagó al contado y hay que devolverle a quien pagó (de su bolsillo o de la caja chica), por persona.
function reponerGroups(D) {
  const m = new Map();
  for (const i of D.invoices) {
    if (i.payMode !== 'reponer' || i.status === 'pagada') continue;
    const who = String(i.paidBy || 'Sin nombre').trim(), k = norm(who);
    if (!m.has(k)) m.set(k, { who, pend: [], inPay: [] });
    (i.status === 'pendiente' ? m.get(k).pend : m.get(k).inPay).push(i);
  }
  return [...m.values()].sort((a, b) => b.pend.length - a.pend.length || a.who.localeCompare(b.who));
}
function reponerHTML(D) {
  const gs = reponerGroups(D);
  if (!gs.length) return '';
  const edit = canEdit();
  return `<div class="card rep-card" id="rep-card"><h2>Por reponer</h2><p class="hint">Lo que se pagó al contado y hay que devolverle a quien pagó, por persona. «Armar la reposición» hace el pago con lo que le falta.</p>${gs.map((g) => {
    const rows = [...g.pend, ...g.inPay].sort(sortByDateDesc).map((i) => `<button type="button" class="o-inv rep-inv" data-act="open-inv" data-id="${esc(i.id)}"><span class="grow">${esc([i.supplier || 'Factura', i.number ? RD.normNcf(i.number) : '', fmtDate(i.date), i.project ? i.project.name : ''].filter(Boolean).join(' · '))}${i.status !== 'pendiente' ? `<small>${esc(INV_LABEL[i.status])}${i.pay ? ' en «' + esc(i.pay.name || 'Pago') + '»' : ''}</small>` : ''}</span><b class="mono">${esc(money(i.toPay, i.currency))}</b></button>`).join('');
    const sub = [g.pend.length ? `${plural(g.pend.length, 'factura', 'facturas')} por reponer: ${totalStr(g.pend, 'toPay')}` : '', g.inPay.length ? `${plural(g.inPay.length, 'factura', 'facturas')} ya en un pago: ${totalStr(g.inPay, 'toPay')}` : ''].filter(Boolean).join(' · ');
    return `<div class="rep-g"><div class="rep-top"><b>${esc(g.who)}</b><b class="mono">${esc(totalStr(g.pend.length ? g.pend : g.inPay, 'toPay'))}</b></div><small class="rep-sub">${esc(sub)}</small><div class="rep-list">${rows}</div>${edit && g.pend.length ? `<div><button type="button" class="btn sm primary" data-act="rep-pay" data-who="${esc(g.who)}">Armar la reposición</button></div>` : ''}</div>`;
  }).join('')}</div>`;
}

function renderPagos(D, pay) {
  $('#pl').hidden = !!pay;
  $('#pd').hidden = !pay;
  if (pay) return renderPayDetail(D, pay);
  renderedPayFields = null;
  const el = $('#pl');
  if (!S.got.payments) { el.innerHTML = S.dbState === 'absent' ? '' : '<p class="loading">Cargando pagos…</p>'; return; }
  const order = { armando: 0, presentado: 1, pagado: 2 };
  const pays = [...S.payments].sort((a, b) => (order[a.status] ?? 0) - (order[b.status] ?? 0) || String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  const pendN = D.invoices.filter((i) => i.status === 'pendiente').length;
  const head = canEdit() ? `<button type="button" class="btn primary block" data-act="new-pay">${ICON.plus} Nuevo pago</button><p class="hint">Un pago junta las facturas que vas a presentar juntas. ${pendN ? `Tienes ${plural(pendN, 'factura pendiente', 'facturas pendientes')} de acomodar.` : 'Ahorita no tienes facturas pendientes.'}</p>` : '';
  const rep = creditsCardHTML(D) + reponerHTML(D);
  if (!pays.length) {
    el.innerHTML = head + rep + '<div class="empty"><h2>Todavía no hay pagos</h2><p>Cuando te toque presentar facturas, crea un pago, elige cuáles entran y comparte el PDF o el Excel. Después lo marcas como presentado y, cuando paguen, como pagado.</p></div>';
    return;
  }
  el.innerHTML = head + rep + `<div class="list">${pays.map((p) => {
    const invs = payInvoices(p, D);
    const projN = new Set(invs.map((i) => (i.project ? i.project.id : 'none'))).size;
    const st = PAY_LABEL[p.status] ? p.status : 'armando';
    return `<button type="button" class="pay" data-act="open-pay" data-id="${esc(p.id)}"><span class="pay-name">${esc(p.name || 'Pago')}</span><span class="stamp ${st}">${PAY_LABEL[st]}</span><span class="pay-meta">${[fmtDate(p.date), plural(invs.length, 'factura', 'facturas'), invs.length ? plural(projN, 'proyecto', 'proyectos') : ''].filter(Boolean).join(' · ')}</span><span class="pay-total">${esc(payNet(p, D, invs).netStr)}</span></button>`;
  }).join('')}</div>`;
}

/* ---------- saldo a favor (devoluciones) ---------- */
// Se devolvió algo que ya se había pagado y el proveedor entregó una hoja de devolución con el monto: ese monto queda a
// favor de la empresa. Se descuenta en el próximo pago a ese proveedor (sale en el PDF del pago, con la hoja anexa) o se
// anota si lo devolvió en efectivo, cheque o transferencia.
const crNo = (c) => (c && c.number ? 'No. ' + c.number : 'sin número');
const crLabel = (c) => `devolución ${crNo(c)}${ymd(c.date) ? ' del ' + fmtDate(c.date) : ''}`;
const crSupOf = (c, name, rnc) => (!!rnc && !!c.rnc && RD.normRnc(rnc) === RD.normRnc(c.rnc)) || (!!name && !!c.supplier && sameName(c.supplier, name));
const crBalStr = (list) => totalStr(list.map((c) => ({ amount: c.balance, currency: c.currency })));
function payCredits(pay, D) {
  return (Array.isArray(pay.credits) ? pay.credits : []).map((x) => ({ c: x && D.creditById.get(x.id), amount: x && isNum(x.amount) ? x.amount : 0 })).filter((x) => x.c && x.amount > 0);
}
// El total del pago: las facturas, menos el saldo a favor que se le descontó.
function payNet(pay, D, invs = payInvoices(pay, D)) {
  const cr = payCredits(pay, D), gross = sumBy(invs, 'toPay'), credit = new Map();
  for (const x of cr) { const k = normCur(x.c.currency); credit.set(k, round2((credit.get(k) || 0) + x.amount)); }
  const net = new Map([...gross].map(([k, v]) => [k, round2(v)]));
  for (const [k, v] of credit) net.set(k, round2((net.get(k) || 0) - v));
  const str = (m) => (m.size ? [...m].map(([k, v]) => money(round2(v), k)).join(' + ') : money(0));
  return { invs, cr, gross, credit, net, grossStr: str(gross), creditStr: str(credit), netStr: str(net) };
}
// Lo que todavía se le paga a ese proveedor en este pago (no se descuenta más saldo del que se le debe).
function paySupRemaining(pay, D, c, invs = payInvoices(pay, D)) {
  const owed = invs.filter((i) => crSupOf(c, i.supplier, i.rnc) && normCur(i.currency) === normCur(c.currency)).reduce((t, i) => t + (isNum(i.toPay) ? i.toPay : 0), 0);
  const applied = payCredits(pay, D).filter((x) => x.c.id !== c.id && crSupOf(c, x.c.supplier, x.c.rnc) && normCur(x.c.currency) === normCur(c.currency)).reduce((t, x) => t + x.amount, 0);
  return round2(Math.max(0, owed - applied));
}
function payCreditsHTML(pay, D, invs, canChange) {
  const cr = payCredits(pay, D);
  const avail = D.credits.filter((c) => c.balance > 0.005 && !cr.some((x) => x.c.id === c.id) && invs.some((i) => crSupOf(c, i.supplier, i.rnc)));
  if (!cr.length && !avail.length) return '';
  const rows = cr.map((x) => `<div class="cr-row"><button type="button" class="link cr-t" data-act="cr-open" data-id="${esc(x.c.id)}"><b>${esc(x.c.supplier || 'Proveedor')}</b><small>${esc(crLabel(x.c))}</small></button><b class="mono cr-neg">−${esc(money(x.amount, x.c.currency))}</b>${canChange ? `<button type="button" class="btn ghost sm" data-act="pay-cr-rm" data-id="${esc(x.c.id)}">Quitar</button>` : ''}</div>`).join('');
  const offer = avail.map((c) => {
    const amt = round2(Math.min(c.balance, paySupRemaining(pay, D, c, invs)));
    return `<div class="cr-row offer"><span class="cr-t"><b>${esc(c.supplier || 'Proveedor')}</b><small>Tiene ${esc(money(c.balance, c.currency))} a favor (${esc(crLabel(c))})</small></span>${canChange && amt > 0 ? `<button type="button" class="btn sm primary" data-act="pay-cr-add" data-id="${esc(c.id)}">Descontar ${esc(money(amt, c.currency))}</button>` : ''}</div>`;
  }).join('');
  return `<div class="card cr-pay" id="cr-pay"><h2>Saldo a favor</h2>${cr.length ? `<p class="usage">Se descuenta de lo que se le paga a ese proveedor. En el PDF sale el descuento y la hoja de devolución va anexa.</p>${rows}` : ''}${avail.length ? `<p class="usage">${cr.length ? 'También hay' : 'Hay'} saldo a favor con ${avail.length === 1 ? 'un proveedor' : 'proveedores'} de este pago${canChange ? '' : ' (se descuenta mientras el pago está por presentar)'}:</p>${offer}` : ''}</div>`;
}
async function payCreditAdd(payId, crId) {
  const D = derive(), pay = S.payments.find((p) => p.id === payId), c = D.creditById.get(crId);
  if (!pay || !c) return;
  const amt = round2(Math.min(c.balance, paySupRemaining(pay, D, c)));
  if (!(amt > 0)) { toast('A ese proveedor no le queda nada por cobrar en este pago.'); return; }
  const list = [...(Array.isArray(pay.credits) ? pay.credits : []).filter((x) => x && x.id !== crId), { id: crId, amount: amt }];
  await write(() => db.doc('payments/' + payId).update({ credits: list }), `Descontados ${money(amt, c.currency)} de saldo a favor`);
}
async function payCreditRm(payId, crId) {
  const pay = S.payments.find((p) => p.id === payId);
  if (!pay) return;
  await write(() => db.doc('payments/' + payId).update({ credits: (pay.credits || []).filter((x) => x && x.id !== crId) }), 'Saldo a favor quitado del pago');
}
// En «Pagos»: lo que los proveedores deben por devoluciones, por proveedor.
function creditsCardHTML(D) {
  const edit = canEdit(), live = D.credits.filter((c) => c.balance > 0.005), done = D.credits.length - live.length;
  if (!D.credits.length) return edit ? `<div class="cr-new-line"><button type="button" class="btn sm" data-act="cr-new">${ICON.plus} Registrar una devolución (saldo a favor)</button></div>` : '';
  const show = S.crAll ? D.credits : live;
  const groups = new Map();
  for (const c of show) { const k = RD.normRnc(c.rnc) || 'n:' + (supKey(c.supplier) || norm(c.supplier) || '?'); if (!groups.has(k)) groups.set(k, { name: c.supplier || 'Proveedor sin nombre', items: [] }); groups.get(k).items.push(c); }
  const state = (c) => (c.balance > 0.005 ? (c.used || c.refunded ? `queda ${money(c.balance, c.currency)} de ${money(c.amount, c.currency)}` : 'sin usar') : c.refunded && !c.used ? 'te lo devolvieron' : 'ya se descontó');
  const rows = [...groups.values()].map((g) => `<div class="cr-g"><div class="cr-top"><b>${esc(g.name)}</b><b class="mono">${esc(crBalStr(g.items))}</b></div>${g.items.map((c) => `<button type="button" class="o-inv cr-it" data-act="cr-open" data-id="${esc(c.id)}"><span class="grow">${esc([crLabel(c), c.project ? c.project.name : ''].filter(Boolean).join(' · '))}<small>${esc(state(c))}</small></span><b class="mono">${esc(money(c.amount, c.currency))}</b></button>`).join('')}</div>`).join('');
  return `<div class="card cr-card" id="cr-card"><h2>Saldo a favor${live.length ? ` <span class="mono cr-sum">${esc(crBalStr(live))}</span>` : ''}</h2><p class="hint">Devoluciones de lo que ya se pagó: el proveedor te lo debe. Al armar el próximo pago a ese proveedor sale la opción de descontarlo; si te lo devuelven en efectivo, se anota en la devolución.</p>${rows || '<p class="usage">No queda saldo a favor.</p>'}<div class="actions">${edit ? `<button type="button" class="btn sm" data-act="cr-new">${ICON.plus} Registrar una devolución</button>` : ''}${done ? `<button type="button" class="link" data-act="cr-all">${S.crAll ? 'Ocultar las ya usadas' : `Ver las ya usadas (${done})`}</button>` : ''}</div></div>`;
}
function crSig(c) { return JSON.stringify([c.supplier, c.rnc, c.number, c.date, c.amount, c.currency, c.projectId, c.invoiceId, c.concept, c.notes, c.fileId, c.refund, c.used, (c.uses || []).map((u) => u.pay.id + ':' + u.amount + ':' + u.pay.status)]); }
function openCredit(id, keepScroll) {
  const D = derive(), c = id ? D.creditById.get(id) : null;
  if (id && !c) return;
  const edit = canEdit(), dis = edit ? '' : ' disabled';
  const pf = S.projectFilter !== 'all' && S.projectFilter !== 'none' ? S.projectFilter : '';
  const d = c || { supplier: '', rnc: '', number: '', date: todayISO(), amount: null, currency: 'DOP', projectId: pf, invoiceId: '', concept: '', notes: '', fileId: '', fileType: '', thumbId: '' };
  const tid = d.thumbId || (String(d.fileType || '').startsWith('image/') ? d.fileId : null);
  const preview = d.fileId ? `<button type="button" class="preview" data-act="cr-view" data-id="${esc(c ? c.id : '')}">${tid ? `<img src="${esc(assetUrl(tid))}" alt="">` : '<span class="ph">PDF</span>'}<span class="preview-tag">Hoja de devolución · Ver</span></button>` : '';
  const projOpts = D.projects.map((p) => `<option value="${esc(p.id)}"${p.id === d.projectId ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
  const invs = D.invoices.filter((i) => i.amount > 0 && (!d.supplier || crSupOf(d, i.supplier, i.rnc) || i.id === d.invoiceId)).sort(sortByDateDesc).slice(0, 200);
  const invOpts = invs.map((i) => `<option value="${esc(i.id)}"${i.id === d.invoiceId ? ' selected' : ''}>${esc([i.supplier || 'Factura', i.number ? RD.normNcf(i.number) : '', fmtDate(i.date), money(i.amount, i.currency)].filter(Boolean).join(' · '))}</option>`).join('');
  const cur = normCur(d.currency);
  let status = '';
  if (c) {
    const uses = c.uses.map((u) => `<li><button type="button" class="link" data-act="open-pay" data-id="${esc(u.pay.id)}">${esc([payNo(u.pay), u.pay.name || 'Pago'].filter(Boolean).join(' · '))}</button> <span class="usage">(${esc(PAY_LABEL[u.pay.status] || 'Por presentar')})</span>: −${esc(money(u.amount, c.currency))}</li>`).join('');
    const refund = c.refund && isNum(c.refund.amount) ? `<li>Te lo devolvieron: ${esc(money(c.refund.amount, c.currency))}${c.refund.how ? ' en ' + esc(String(c.refund.how).toLowerCase()) : ''}${ymd(c.refund.date) ? ' el ' + esc(fmtDate(c.refund.date)) : ''}${edit ? ` <button type="button" class="link" data-act="cr-refund-rm" data-id="${esc(c.id)}">Quitar</button>` : ''}</li>` : '';
    status = `<div class="cr-status ${c.balance > 0.005 ? '' : 'done'}"><span>${c.balance > 0.005 ? 'Disponible' : 'Saldo'}</span><b class="mono">${esc(money(c.balance, c.currency))}</b><small>de ${esc(money(c.amount, c.currency))}</small></div>${uses || refund ? `<ul class="cr-uses">${uses}${refund}</ul>` : '<p class="usage">Todavía no se ha descontado en ningún pago.</p>'}`;
    if (edit && c.balance > 0.005 && !c.refund) status += `<details class="edit cr-rf"><summary>¿Te lo devolvieron en efectivo, cheque o transferencia?</summary><div class="fields"><div class="field"><label for="cr-rf-amt">Monto</label><input id="cr-rf-amt" class="mono" inputmode="decimal" maxlength="16" value="${esc(amountInput(c.balance))}"></div><div class="field"><label for="cr-rf-date">Fecha</label><input id="cr-rf-date" type="date" value="${esc(todayISO())}"></div><div class="field full"><label for="cr-rf-how">Cómo</label><select id="cr-rf-how"><option>Efectivo</option><option>Cheque</option><option>Transferencia</option></select></div><div class="actions full"><button type="button" class="btn sm primary" data-act="cr-refund" data-id="${esc(c.id)}">Anotar la devolución</button></div></div></details>`;
  }
  const del = c && edit ? (c.uses.length ? '<p class="usage">Está descontada en un pago: para borrarla, quítala primero de ese pago.</p>' : `<div><button type="button" class="btn danger sm" data-act="cr-del">${ICON.trash} Eliminar</button></div><div id="cr-del-box" hidden><div class="confirm"><p>¿Eliminar esta devolución? Se va a la papelera (con su foto) y ahí se puede recuperar por 30 días.</p><div class="actions"><button type="button" class="btn danger solid" data-act="cr-del-yes" data-id="${esc(c.id)}">Eliminar</button><button type="button" class="btn" data-act="cr-del-no">Cancelar</button></div></div></div>`) : '';
  const html = `<form id="cr-form" data-id="${esc(c ? c.id : '')}" autocomplete="off">${sheetHead(c ? 'Devolución ' + esc(crNo(c)) : 'Registrar una devolución')}
    <div class="sheet-b">
      ${c ? '' : '<p class="hint">Cuando se devuelve algo que ya se pagó, el proveedor entrega una hoja de devolución con el monto: queda <b>a favor</b> de la empresa y se descuenta en el próximo pago a ese proveedor.</p>'}
      <div id="cr-prev">${preview}</div>
      ${edit ? `<div><button type="button" class="btn sm" data-act="cr-file">${ICON.plus} ${d.fileId ? 'Cambiar la foto de la hoja' : 'Agregar la foto de la hoja'}</button></div><input type="file" id="cr-file-in" accept="image/*,application/pdf" hidden>` : ''}
      <div id="cr-ai"></div>
      ${status}
      <div class="fields">
        <div class="field full"><label for="cr-sup">Proveedor</label><input id="cr-sup" list="dl-crsup" maxlength="120" value="${esc(d.supplier || '')}"${dis}></div>
        <div class="field"><label for="cr-rnc">RNC</label><input id="cr-rnc" class="mono" inputmode="numeric" maxlength="15" value="${esc(RD.normRnc(d.rnc))}"${dis}></div>
        <div class="field"><label for="cr-num">No. de la hoja</label><input id="cr-num" class="mono" maxlength="30" value="${esc(d.number || '')}"${dis}></div>
        <div class="field"><label for="cr-date">Fecha</label><input id="cr-date" type="date" value="${esc(d.date || '')}"${dis}></div>
        <div class="field"><label for="cr-amt">Monto a favor</label><input id="cr-amt" class="mono" inputmode="decimal" maxlength="16" placeholder="0.00" value="${esc(amountInput(d.amount))}"${dis}></div>
        <div class="field"><label for="cr-cur">Moneda</label><select id="cr-cur"${dis}>${['DOP', 'USD'].map((k) => `<option value="${k}"${cur === k ? ' selected' : ''}>${CUR_PREFIX[k]}</option>`).join('')}</select></div>
        <div class="field"><label for="cr-proj">Obra</label><select id="cr-proj"${dis}><option value="">Sin obra</option>${projOpts}</select></div>
        <div class="field full"><label for="cr-inv">Factura de lo devuelto (si se sabe)</label><select id="cr-inv"${dis}><option value="">—</option>${invOpts}</select></div>
        <div class="field full"><label for="cr-what">Qué se devolvió</label><textarea id="cr-what" rows="2" maxlength="300" placeholder="Ej.: 2 tubos de 4&quot; y 1 llave de paso"${dis}>${esc(d.concept || '')}</textarea></div>
        <div class="field full"><label for="cr-notes">Notas</label><textarea id="cr-notes" rows="2" maxlength="300"${dis}>${esc(d.notes || '')}</textarea></div>
      </div>
      ${del}
    </div>
    ${edit ? '<div class="sheet-f"><button type="submit" class="btn primary block" id="cr-save">Guardar</button></div>' : ''}
  </form>${supDatalist('dl-crsup')}`;
  const prevScroll = keepScroll && $('.sheet-b') ? $('.sheet-b').scrollTop : 0;
  openSheet(html, { type: 'cr', id: c ? c.id : 'new', dirty: false, sig: c ? crSig(c) : '' });
  if (keepScroll && $('.sheet-b')) $('.sheet-b').scrollTop = prevScroll;
}
function refreshCreditSheet(D) {
  const sh = S.sheet;
  if (!sh || sh.type !== 'cr' || sh.id === 'new' || sh.dirty) return;
  const c = D.creditById.get(sh.id);
  if (!c) { if (S.got.creditos) closeSheet(); return; }
  if (crSig(c) !== sh.sig) openCredit(c.id, true);
}
async function saveCredit(f) {
  const id = f.dataset.id || '';
  const amt = parseAmount($('#cr-amt').value.trim());
  if (amt == null || amt <= 0 || amt >= 1e10) { toast('Escribe el monto a favor (el de la hoja de devolución).'); $('#cr-amt').focus(); return; }
  const sup = $('#cr-sup').value.trim();
  if (!sup) { toast('Escribe el proveedor.'); $('#cr-sup').focus(); return; }
  const rnc = RD.normRnc($('#cr-rnc').value);
  if (rnc && rnc.length !== 9 && rnc.length !== 11) { toast('El RNC debe tener 9 dígitos (u 11 si es cédula).'); return; }
  const date = $('#cr-date').value, now = new Date().toISOString();
  const data = { supplier: sup.slice(0, 120), rnc, number: $('#cr-num').value.trim().replace(/^(no\.?|n[º°o]\.?|#)\s*/i, '').slice(0, 30), date: ymd(date) ? date : todayISO(), amount: round2(amt), currency: $('#cr-cur').value || 'DOP', projectId: $('#cr-proj').value || null, invoiceId: $('#cr-inv').value || null, concept: $('#cr-what').value.trim().slice(0, 300), notes: $('#cr-notes').value.trim().slice(0, 300), updatedAt: now };
  if (f.dataset.file) Object.assign(data, { fileId: f.dataset.file, fileType: f.dataset.ftype || 'image/jpeg', thumbId: f.dataset.thumb || null, pages: Number(f.dataset.pages) || 1 });
  if (id) {
    const c = derive().creditById.get(id);
    if (c && round2(c.used + c.refunded) > data.amount + 0.005) { toast(`Ya se usaron ${money(round2(c.used + c.refunded), c.currency)} de esta devolución: el monto no puede ser menor.`); return; }
  }
  if (!rnc) { const sp = S.suppliers.find((x) => x.name && sameName(x.name, sup)); if (sp && sp.rnc) data.rnc = RD.normRnc(sp.rnc); }
  // Sin obra escogida: la de la factura de lo devuelto.
  if (!data.projectId && data.invoiceId) { const inv = S.invoices.find((x) => x.id === data.invoiceId); if (inv && inv.projectId) data.projectId = inv.projectId; }
  const btn = $('#cr-save');
  if (btn) btn.disabled = true;
  const ok = await write(() => (id ? db.doc('creditos/' + id).update(data) : db.collection('creditos').doc().set({ ...data, refund: null, createdAt: now, by: whoAmI() })), id ? 'Devolución guardada' : 'Devolución registrada: queda como saldo a favor');
  if (ok) closeSheet(); else if (btn) btn.disabled = false;
}
async function creditRefund(id) {
  const c = derive().creditById.get(id);
  if (!c) return;
  const amt = parseAmount($('#cr-rf-amt').value.trim()), date = $('#cr-rf-date').value, how = $('#cr-rf-how').value;
  if (amt == null || amt <= 0 || amt > c.balance + 0.005) { toast(`Escribe cuánto te devolvieron (hasta ${money(c.balance, c.currency)}).`); return; }
  await write(() => db.doc('creditos/' + id).update({ refund: { amount: round2(amt), date: ymd(date) ? date : todayISO(), how }, updatedAt: new Date().toISOString() }), 'Anotado: te devolvieron el saldo');
}
async function creditRefundRm(id) { await write(() => db.doc('creditos/' + id).update({ refund: null, updatedAt: new Date().toISOString() }), 'Quitado'); }
async function deleteCredit(id) {
  const c = S.creditos.find((x) => x.id === id), dc = derive().creditById.get(id);
  if (!c) return;
  if (dc && dc.uses.length) { toast('Está descontada en un pago: quítala primero de ese pago.'); return; }
  if (!(await write(async () => { await toTrash('credito', c, [crLabel(c), c.supplier, money(c.amount, c.currency)].filter(Boolean).join(' · ')); await db.doc('creditos/' + id).delete(); }))) return;
  closeSheet();
  toastAct('Devolución movida a la papelera', 'Deshacer', () => undoTrash('credito', id));
}
// La foto (o el PDF) de la hoja: se guarda y, con la clave de API, se leen sus datos.
const CR_FIELDS = ['proveedor', 'rnc_proveedor', 'numero', 'fecha', 'monto', 'moneda', 'factura_referencia', 'articulos'];
const CR_SCHEMA = {
  type: 'object',
  properties: { proveedor: { type: 'string' }, rnc_proveedor: { type: 'string' }, numero: { type: 'string' }, fecha: { type: 'string' }, monto: { type: 'string' }, moneda: { type: 'string', enum: ['DOP', 'USD', 'EUR', ''] }, factura_referencia: { type: 'string' }, articulos: { type: 'string' } },
  required: CR_FIELDS,
  additionalProperties: false,
};
function buildCrPrompt(text, withImage) {
  const t = String(text || '').trim();
  return [
    'Lee esta hoja de devolución de República Dominicana: el proveedor recibió de vuelta mercancía que ya se había pagado y deja ese monto a favor del cliente. Saca sus datos.',
    withImage ? 'La imagen adjunta es una foto de la hoja; puede estar llenada a mano.' : `Este es el texto de la hoja en PDF:\n<<<\n${t.slice(0, 9000)}\n>>>`,
    withImage && t ? `Texto que se pudo sacar del mismo archivo (puede estar incompleto):\n<<<\n${t.slice(0, 4000)}\n>>>` : '',
    'Llena cada campo así (usa "" si el dato no aparece):',
    '- proveedor: la empresa que emite la hoja (la del membrete), no el cliente.',
    '- rnc_proveedor: el RNC de esa empresa, solo números.',
    '- numero: el número de la hoja de devolución (o nota de crédito), solo el número.',
    '- fecha: la fecha de la hoja en formato AAAA-MM-DD (suele estar como DD/MM/AAAA).',
    '- monto: el monto total devuelto o a favor del cliente, solo el número con punto decimal (ej. 5250.00).',
    '- moneda: "DOP" si es en pesos (RD$), "USD" si es en dólares.',
    '- factura_referencia: el NCF o el número de la factura original de lo que se devolvió, si aparece.',
    '- articulos: lo que se devolvió, en pocas palabras (ej. "2 tubos PVC 4\\", 1 llave de paso").',
  ].filter(Boolean).join('\n');
}
async function crPickFile(file) {
  const f = $('#cr-form');
  if (!f || !file) return;
  try {
    toast('Guardando la hoja…');
    const p = await prepFile(file);
    const up = await assets.upload(p.blob, { type: p.ftype });
    let thumbId = null;
    if (p.thumb) { try { thumbId = (await assets.upload(p.thumb, { type: 'image/jpeg' })).id; } catch (e) { console.warn('miniatura', e); } }
    Object.assign(f.dataset, { file: up.id, ftype: p.ftype, thumb: thumbId || '', pages: String(p.pages || 1) });
    const tid = thumbId || (p.ftype.startsWith('image/') ? up.id : null);
    $('#cr-prev').innerHTML = `<button type="button" class="preview" data-act="cr-view">${tid ? `<img src="${esc(assetUrl(tid))}" alt="">` : '<span class="ph">PDF</span>'}<span class="preview-tag">Hoja de devolución · Ver</span></button>`;
    if (S.sheet && S.sheet.type === 'cr') S.sheet.dirty = true;
    if (ai.hasKey() && (p.aiImage || hasText(p.text))) await crReadAI(f, { image: p.aiImage, text: p.text });
    else toast('Hoja guardada. Llena los datos y toca Guardar.');
  } catch (e) { console.error(e); toast(upErr(e)); }
}
async function crReadAI(f, input) {
  const box = $('#cr-ai');
  if (box) box.innerHTML = `<div class="msg ok">${ICON.spark}<span>Leyendo la hoja…</span></div>`;
  try {
    const o = await ai.json(buildCrPrompt(input.text, !!input.image), { images: input.image ? [input.image] : [], schema: CR_SCHEMA });
    if ($('#cr-form') !== f) return;
    const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' ? String(v) : '');
    const put = (sel, v) => { const el = $(sel); if (el && v && !el.value.trim()) el.value = v; };
    put('#cr-sup', s(o.proveedor, 120));
    const rnc = RD.normRnc(o.rnc_proveedor); if (rnc.length === 9 || rnc.length === 11) put('#cr-rnc', rnc);
    put('#cr-num', s(o.numero, 30).replace(/^(no\.?|n[º°o]\.?|#)\s*/i, ''));
    let dt = s(o.fecha, 10); if (!ymd(dt)) dt = RD.dmyToIso(dt); if (ymd(dt)) $('#cr-date').value = dt;
    const m = parseAmount(s(o.monto, 40)); if (isNum(m) && m > 0 && m < 1e10) put('#cr-amt', amountInput(round2(m)));
    if (o.moneda && $('#cr-cur')) $('#cr-cur').value = normCur(o.moneda) === 'USD' ? 'USD' : 'DOP';
    put('#cr-what', s(o.articulos, 300));
    // La factura de lo devuelto, por su NCF o su número.
    const ref = s(o.factura_referencia, 40), sel = $('#cr-inv');
    if (ref && sel && !sel.value) {
      const n = RD.normNcf(ref), dg = ref.replace(/\D/g, '');
      const hit = S.invoices.find((x) => x.number && (RD.normNcf(x.number) === n || (dg.length >= 4 && RD.normNcf(x.number).replace(/\D/g, '').endsWith(dg))));
      if (hit) {
        if (![...sel.options].some((op) => op.value === hit.id)) sel.insertAdjacentHTML('beforeend', `<option value="${esc(hit.id)}">${esc([hit.supplier || 'Factura', hit.number ? RD.normNcf(hit.number) : '', fmtDate(hit.date), money(hit.amount, hit.currency)].filter(Boolean).join(' · '))}</option>`);
        sel.value = hit.id;
      }
    }
    if (box) box.innerHTML = `<div class="msg ok">${ICON.spark}<span>Datos leídos de la hoja. Revisa que estén bien y toca <b>Guardar</b>.</span></div>`;
  } catch (e) {
    console.warn('lectura de la hoja', e);
    if (box) box.innerHTML = `<div class="msg warn">${ICON.alert}<span>No se pudo leer la hoja. Llena los datos a mano.</span></div>`;
  }
}
// Una «factura» que en realidad es una hoja de devolución: pasa a saldo a favor con el mismo archivo.
async function convertToCredit(inv, out) {
  const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' ? String(v) : '');
  const o = out || {}, now = new Date().toISOString();
  const amt = parseAmount(s(o.total, 40));
  let dt = s(o.fecha, 10); if (!ymd(dt)) dt = RD.dmyToIso(dt);
  const c = {
    supplier: inv.supplier || s(o.proveedor, 120) || '', rnc: RD.normRnc(inv.rnc) || RD.normRnc(o.rnc_proveedor) || '', number: s(o.devolucion_numero, 30).replace(/^(no\.?|n[º°o]\.?|#)\s*/i, ''),
    date: ymd(inv.date) ? inv.date : ymd(dt) ? dt : todayISO(), amount: isNum(inv.amount) ? Math.abs(inv.amount) : isNum(amt) ? Math.abs(round2(amt)) : null, currency: normCur(inv.currency || o.moneda),
    projectId: inv.projectId || null, invoiceId: null, concept: inv.concept || s(o.concepto, 140), notes: '', refund: null,
    fileId: inv.fileId, fileType: inv.fileType, thumbId: inv.thumbId || null, pages: inv.pages || 1, createdAt: inv.createdAt || now, updatedAt: now, by: whoAmI(), fromInvoice: true,
  };
  const ref = db.collection('creditos').doc();
  await dbw(async () => { await ref.set(c); await db.doc('invoices/' + inv.id).delete(); });
  convertedTo.set(inv.id, ref.id);
  return ref.id;
}
async function invoiceToCredit(id) {
  const i = S.invoices.find((x) => x.id === id);
  if (!i) return;
  if (S.payments.some((p) => (p.invoiceIds || []).includes(id))) { toast('Está en un pago; quítala del pago primero.'); return; }
  try {
    const cid = await convertToCredit(i, null);
    closeSheet();
    toast('Listo: quedó como devolución (saldo a favor)');
    setTimeout(() => openCredit(cid), 450);
  } catch (e) { console.error(e); toast(dbErr(e)); }
}

/* ---------- equipos (andamios y alquileres) ---------- */
// Los andamios, puntales y otros equipos (casi siempre alquilados) van aparte de los materiales: llegan con su conduce,
// a veces sin orden de compra, y lo que importa es cuánto tiempo estuvieron en la obra (para revisar la factura del
// alquiler). Se reconocen por el material o se marcan a mano en el conduce.
const EQUIP_RE = /\b(andamios?|crucetas?|puntal(es)?|plataformas? de andamio|encofrados?|formaletas?|mezcladoras?|vibrador(es)?|compactador(es)?|ranas? compactadora|alquiler|alquilad[oa]s?)\b/;
const condIsEquip = (c) => c.kind === 'equipo' || (c.kind !== 'material' && EQUIP_RE.test(norm([c.material, c.qty].filter(Boolean).join(' '))));
function equipDays(c) {
  const a = ymd(c.date) ? c.date : String(c.createdAt || '').slice(0, 10);
  if (!ymd(a)) return null;
  return Math.max(1, daysBetween(a, ymd(c.returnedAt) ? c.returnedAt : todayISO()));
}
function equipLine(c) {
  const n = equipDays(c);
  return ymd(c.returnedAt) ? `devuelto el ${fmtDate(c.returnedAt)}${n ? ` (${plural(n, 'día', 'días')} en la obra)` : ''}` : `en la obra${ymd(c.date) ? ' desde el ' + fmtDate(c.date) : ''}${n ? ` (${plural(n, 'día', 'días')})` : ''}`;
}

function renderPayDetail(D, pay) {
  const invs = payInvoices(pay, D), net = payNet(pay, D, invs);
  const st = PAY_LABEL[pay.status] ? pay.status : 'armando';
  const edit = canEdit();
  const order = ['armando', 'presentado', 'pagado'];
  const stepCls = (k) => { const a = order.indexOf(st), b = order.indexOf(k); return b < a || st === 'pagado' ? 'done' : b === a ? 'cur' : ''; };
  const groups = groupByProject(invs, D);
  const statusBtns = [];
  if (edit && st === 'armando') statusBtns.push(`<button type="button" class="btn" data-act="pay-status" data-s="presentado" ${invs.length ? '' : 'disabled'}>${ICON.check} Marcar como presentado</button>`);
  const needAp = approvalOn() && st === 'presentado' && !pay.approvedAt;
  if (edit && st === 'presentado') {
    if (needAp && amOwner()) statusBtns.push(`<button type="button" class="btn primary" data-act="pay-approve">${ICON.check} Aprobar el pago</button><button type="button" class="btn" data-act="pay-return">Devolver con una nota</button>`);
    else statusBtns.push(`<button type="button" class="btn" data-act="pay-status" data-s="pagado"${needAp ? ' disabled title="Falta la aprobación del dueño"' : ''}>${ICON.check} Marcar como pagado</button>`);
  }
  const apMsg = approvalOn() && st === 'presentado' ? (pay.approvedAt ? `<div class="msg ok">${ICON.check}<span>Aprobado por <b>${esc(pay.approvedBy || 'el dueño')}</b> el ${esc(fmtDate(String(pay.approvedAt).slice(0, 10)))}.</span></div>` : `<div class="msg warn">${ICON.alert}<span>${amOwner() ? 'Este pago espera <b>tu aprobación</b>.' : `Esperando la aprobación del dueño (${esc(S.settings.ownerEmail)}). Cuando lo apruebe desde su ${'teléfono'}, se puede marcar como pagado.`}</span></div>`) : '';
  const retMsg = st === 'armando' && pay.returnNote ? `<div class="msg warn">${ICON.alert}<span>El dueño lo devolvió${pay.returnedAt ? ' el ' + esc(fmtDate(String(pay.returnedAt).slice(0, 10))) : ''}: «${esc(pay.returnNote)}»</span></div>` : '';
  const ret = S.payRet && S.payRet.id === pay.id ? S.payRet : null;
  const retBox = `<div id="pay-ret-box"${ret ? '' : ' hidden'}><div class="confirm"><div class="field full"><label for="pay-ret-note">¿Qué hay que corregir?</label><textarea id="pay-ret-note" rows="2" maxlength="300">${esc(ret ? ret.note : '')}</textarea></div><div class="actions"><button type="button" class="btn danger solid" data-act="pay-return-yes">Devolver</button><button type="button" class="btn" data-act="pay-return-no">No</button></div></div></div>`;
  const pdfBtn = `<button type="button" class="btn primary" data-act="pay-pdf" ${invs.length && !S.busyPdf ? '' : 'disabled'}>${ICON.down} ${S.busyPdf ? esc(S.pdfMsg || 'Preparando PDF…') : 'PDF para presentar'}</button>`;
  const xlsBtn = `<button type="button" class="btn" data-act="pay-xlsx" ${invs.length ? '' : 'disabled'}>${ICON.sheet} Excel</button>`;
  const undo = edit && st !== 'armando' ? `<button type="button" class="btn ghost sm" data-act="pay-status" data-s="${st === 'pagado' ? 'presentado' : 'armando'}">Regresar a “${st === 'pagado' ? 'Presentado' : 'Por presentar'}”</button>` : '';
  const dates = [pay.date ? 'Fecha del pago: ' + fmtDate(pay.date) : '', pay.presentedAt ? 'presentado el ' + fmtDate(pay.presentedAt) : '', pay.paidAt ? 'pagado el ' + fmtDate(pay.paidAt) : ''].filter(Boolean).join(' · ');
  const canRemove = edit && st !== 'pagado';
  const dot = (g) => (g.color ? `<i class="dot" style="--c:${g.color}"></i>` : '<i class="dot ring"></i>');
  const warnN = invs.filter((i) => reviewFlags(i, D).some((f) => f !== 'Sin orden')).length;
  const noOrd = invs.filter((i) => needsOrder(i, D)).length;
  const unsignedOrd = new Set(invs.filter((i) => i.order && i.order.status !== 'autorizada').map((i) => i.order.id)).size;
  const listHTML = groups.map((g) => `<section class="group"><h2 class="group-h">${dot(g)}<span class="gname">${esc(g.name)}</span><span class="gmeta">${g.items.length} · ${esc(totalStr(g.items, 'toPay'))}</span></h2>${wide() ? invTableHTML(g.items.sort(sortByDateDesc), D, 'pay', { noPick: true, rm: canRemove }) : `<div class="list">${g.items.sort(sortByDateDesc).map((i) => (canRemove ? `<div class="rowx">${cardHTML(i, D, { hideProject: true, hideStatus: true })}<button type="button" class="icon-btn" data-act="pay-rm" data-id="${esc(i.id)}" aria-label="Quitar del pago">${ICON.close}</button></div>` : cardHTML(i, D, { hideProject: true, hideStatus: true, brief: true }))).join('')}</div>`}</section>`).join('');
  $('#pd-body').innerHTML = `
    <ol class="steps" aria-label="Avance del pago"><li class="${stepCls('armando')}">Por presentar</li><li class="${stepCls('presentado')}">Presentado</li><li class="${stepCls('pagado')}">Pagado</li></ol>
    <div class="bigtotal"><span>${net.cr.length ? 'Total a pagar' : 'Total del pago'} · ${plural(invs.length, 'factura', 'facturas')}</span><b>${esc(net.netStr)}</b>${net.cr.length ? `<span>Facturas ${esc(net.grossStr)} · menos saldo a favor ${esc(net.creditStr)}</span>` : ''}<span>ITBIS incluido: ${esc(totalStr(invs, 'itbis'))}</span>${dates ? `<span>${esc(dates)}</span>` : ''}</div>
    ${warnN ? `<div class="msg warn">${ICON.alert}<span>${plural(warnN, 'factura tiene', 'facturas tienen')} algo que revisar antes de presentar (por ejemplo, falta el NCF o es de consumo).</span></div>` : ''}
    ${noOrd || unsignedOrd ? `<div class="msg warn">${ICON.alert}<span>${[noOrd ? plural(noOrd, 'factura no tiene', 'facturas no tienen') + ' orden de compra' : '', unsignedOrd ? plural(unsignedOrd, 'orden no tiene', 'órdenes no tienen') + ' la copia firmada y sellada' : ''].filter(Boolean).join(' y ')}. En el PDF van marcadas.</span></div>` : ''}
    ${apMsg}${retMsg}
    <div class="actions">${pdfBtn}${xlsBtn}${statusBtns.join('')}</div>${retBox}${undo ? `<div>${undo}</div>` : ''}
    ${payCreditsHTML(pay, D, invs, edit && st === 'armando')}
    ${groups.length ? `<div class="card"><h2>Por proyecto</h2><div class="table-wrap"><table class="sum"><thead><tr><th>Proyecto</th><th class="num">Facturas</th><th class="num">ITBIS</th><th class="num">Total</th></tr></thead><tbody>${groups.map((g) => `<tr><td><span class="pname">${dot(g)}${esc(g.name)}</span></td><td class="num">${g.items.length}</td><td class="num">${esc(totalStr(g.items, 'itbis'))}</td><td class="num">${esc(totalStr(g.items, 'toPay'))}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="num">${invs.length}</td><td class="num">${esc(totalStr(invs, 'itbis'))}</td><td class="num">${esc(totalStr(invs, 'toPay'))}</td></tr></tfoot></table></div></div>` : ''}
    <div class="sumline"><span class="h2">Facturas en este pago</span>${edit && st === 'armando' ? `<button type="button" class="btn sm" data-act="pick-more">${ICON.plus} Agregar pendientes</button>` : ''}</div>
    ${invs.length ? listHTML : '<div class="empty"><p>Este pago todavía no tiene facturas.</p></div>'}`;
  if (renderedPayFields !== pay.id) {
    renderedPayFields = pay.id;
    $('#pd-fields').innerHTML = `<div class="field"><label for="pd-name">Nombre</label><input id="pd-name" maxlength="80" value="${esc(pay.name || '')}" ${edit ? '' : 'disabled'}></div><div class="field"><label for="pd-date">Fecha del pago</label><input id="pd-date" type="date" value="${esc(pay.date || '')}" ${edit ? '' : 'disabled'}></div>`;
    $('#pd-edit').open = false;
  }
  $('#pd-edit').hidden = !edit;
  $('#pd-foot').innerHTML = !edit || st === 'pagado' ? '' : S.payDel
    ? `<div class="confirm"><p>¿Eliminar este pago? Sus facturas regresan a <b>Pendientes</b>; no se borra ninguna. El pago queda en la papelera 30 días.</p><div class="actions"><button type="button" class="btn danger solid" data-act="pay-del-yes">Eliminar pago</button><button type="button" class="btn" data-act="pay-del-no">Cancelar</button></div></div>`
    : `<button type="button" class="btn danger sm" data-act="pay-del">${ICON.trash} Eliminar pago</button>`;
}

// Las facturas que faltan: órdenes sin factura de un proveedor (y sus conduces sin factura), en un mensaje para pedírselas.
const orderHasInv = (o, D) => (D.invByOrder.get(o.id) || []).length > 0;
// Órdenes de transporte de material: llegan con conduces y la factura viene cuando se paga. No es que falte la factura.
const orderConds0 = (o, D) => (D.condByOrder && D.condByOrder.get(o.id)) || [];
// Las facturas que faltan: las de las órdenes sin factura, menos las de transporte (esa factura llega al final, con el pago).
const orderWaitsInv = (o, D) => o.status !== 'anulada' && !o.entrega && !orderHasInv(o, D) && !isTransportOrder(o);
const daysSince = (iso) => (ymd(iso) ? Math.round((ymd(todayISO()) - ymd(iso)) / 864e5) : null);
const agoText = (iso) => { const d = daysSince(iso); return d == null || d < 0 ? '' : d === 0 ? 'de hoy' : d === 1 ? 'de ayer' : `hace ${d} días`; };
function missingBySupplier(list, D) {
  const m = new Map();
  for (const o of list) { const k = supKey(o.supplier) || '?'; if (!m.has(k)) m.set(k, { key: k, name: o.supplier || 'Sin proveedor', items: [] }); m.get(k).items.push(o); }
  return [...m.values()].sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
}
function askInvoicesText(g, D) {
  const st = S.settings || {};
  const inOrder = new Set(g.items.flatMap((o) => (D.condByOrder.get(o.id) || []).map((c) => c.id)));
  const conds = D.conduces.filter((c) => !c.invoiceId && !inOrder.has(c.id) && sameName(c.supplier, g.name));
  const lines = [...g.items].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).map((o) => { const cs = (D.condByOrder.get(o.id) || []).filter((c) => !c.invoiceId); return `• ${orderNo(o)} del ${fmtDate(o.date) || 's/f'}${o.project ? ' (' + o.project.name + ')' : ''}: ${(o.items || []).filter((x) => x && (x.desc || x.qty)).map(itemLine).join('; ') || 'sin detalle'}${cs.length ? ` (${cs.length === 1 ? 'conduce' : 'conduces'} ${cs.map((c) => c.number || 's/n').join(', ')})` : ''}`; });
  return [`Buenas. Le escribe ${st.preparedBy || 'el encargado de compras'}${st.company ? ' de ' + st.company : ''}${st.companyRnc ? ' (RNC ' + RD.fmtRnc(st.companyRnc) + ')' : ''}.`,
    `Nos ${g.items.length === 1 ? 'falta la factura de este pedido' : 'faltan las facturas de estos pedidos'}:`, ...lines,
    conds.length ? `También tenemos ${conds.length === 1 ? 'este conduce' : 'estos conduces'} sin su factura: ${conds.map((c) => c.number || 's/n').join(', ')}.` : '',
    'Por favor, envíenoslas. Gracias.'].filter(Boolean).join('\n');
}
function openAskInvoices(key) {
  const D = derive();
  const g = missingBySupplier(D.orders.filter((o) => orderWaitsInv(o, D)), D).find((x) => x.key === key);
  if (!g) return;
  const sup = D.suppliers.find((s) => s.name && sameName(s.name, g.name));
  const tel = sup && sup.phone ? String(sup.phone).replace(/\D/g, '') : '';
  const wa = tel.length === 10 ? '1' + tel : tel.length === 11 ? tel : '';
  const text = askInvoicesText(g, D);
  const canShare = !!navigator.share;
  openSheet(`${sheetHead('Pedir las facturas')}<div class="sheet-b">
    <p class="hint">Mensaje para <b>${esc(g.name)}</b> con ${plural(g.items.length, 'orden que no tiene', 'órdenes que no tienen')} factura. Puedes cambiarlo antes de mandarlo.</p>
    <div class="field"><label for="ask-text">Mensaje</label><textarea id="ask-text" rows="${Math.min(14, 5 + g.items.length * 2)}">${esc(text)}</textarea></div>
    ${wa ? '' : '<p class="usage">Si guardas el teléfono del proveedor en su ficha (Más → Proveedores), aquí sale el botón para abrir su WhatsApp.</p>'}
  </div><div class="sheet-f">${wa ? `<button type="button" class="btn primary" data-act="ask-wa" data-tel="${esc(wa)}">Abrir WhatsApp</button>` : ''}${canShare ? `<button type="button" class="btn${wa ? '' : ' primary'}" data-act="ask-share">${ICON.share} Compartir</button>` : ''}<button type="button" class="btn${wa || canShare ? '' : ' primary'}" data-act="ask-copy">Copiar</button></div>`, { type: 'ask', id: key });
}

// Las etiquetas de una orden de transporte que espera su factura: completa, a medias, de más o esperando el material.
function trPillsHTML(l, n) {
  if (l.has) {
    if (l.over) return '<span class="pill warn">Llegó de más</span>';
    if (l.full) return '<span class="pill pagada">Completa</span><span class="pill pendiente">Falta la factura</span>';
    if (n) return `<span class="pill warn">${esc(l.short)}</span>`;
  } else if (n) return '<span class="pill cond">Con conduce</span>';
  return '<span class="pill minor">Esperando material</span>';
}
function orderCardHTML(o, D, opts = {}) {
  const invs = D.invByOrder.get(o.id) || [], cs = orderConds0(o, D), tr = !invs.length && o.status !== 'anulada' && isTransportOrder(o);
  const load = tr ? orderLoad(o, D) : null;
  const n = (o.items || []).length;
  const its = (o.items || []).filter((x) => x && (x.desc || x.qty));
  const what = its.length ? itemLine(its[0]) + (n > 1 ? ` y ${n - 1} más` : '') : '';
  const money0 = cs.some((c) => isNum(c.total)) ? totalStr(cs, 'total') : '';
  const state = invs.length ? [plural(invs.length, 'factura', 'facturas'), cs.length ? plural(cs.length, 'conduce', 'conduces') : '']
    : o.status === 'anulada' ? []
    : tr ? [load.has ? load.line : cs.length ? plural(cs.length, 'conduce', 'conduces') : 'esperando material', money0, load.has && load.full && !load.over ? 'falta la factura (llega con el pago)' : 'la factura llega con el pago']
    : [['sin factura', agoText(o.date)].filter(Boolean).join(', '), cs.length ? plural(cs.length, 'conduce', 'conduces') : ''];
  const mm = orderMade(o);
  const meta = [opts.hideProject ? '' : o.project ? o.project.name : 'Sin proyecto', [fmtDate(o.date), mm && mm.same ? mm.time : ''].filter(Boolean).join(', '), mm && !mm.same ? `hecha el ${fmtDate(mm.day)}, ${mm.time}` : '', orderEst(o) ? 'estimado ' + money(orderEst(o)) : '', ...state].filter(Boolean).join(' · ');
  const pills = tr ? trPillsHTML(load, cs.length) : cs.length && !invs.length && o.status !== 'anulada' ? '<span class="pill cond">Con conduce</span>' : '';
  return `<button type="button" class="ord" data-act="open-order" data-id="${esc(o.id)}"><span class="ord-top"><b class="mono">${esc(orderNo(o))}</b><span class="pill o-${o.status}">${ORDER_LABEL[o.status]}</span>${pills}</span><span class="ord-sup">${esc(opts.hideSupplier ? what || 'Sin detalle' : o.supplier || 'Sin proveedor')}</span>${!opts.hideSupplier && what ? `<span class="ord-what">${esc(what)}</span>` : ''}${o.requestedBy && !opts.hideBy ? `<span class="ord-by">Solicitante: <b>${esc(o.requestedBy)}</b></span>` : ''}${opts.hint ? `<span class="ord-hint">${esc(orderHintText(opts.hint))}</span>` : ''}<span class="ord-meta">${esc(meta)}</span></button>`;
}
function renderOrdenes(D) {
  const el = $('#o-list');
  $('#o-new').hidden = !canEdit();
  if (S.orderProject !== 'all' && S.orderProject !== 'none' && !D.projById.has(S.orderProject) && S.got.projects) S.orderProject = 'all';
  const inProj = (o) => S.orderProject === 'all' || (S.orderProject === 'none' ? !o.project : o.projectId === S.orderProject);
  // Solicitante: quién pidió los materiales (se agrupa sin importar mayúsculas ni acentos).
  const inP = D.orders.filter(inProj), reqs = new Map();
  for (const o of inP) { const k = norm(o.requestedBy); if (!k) continue; const r = reqs.get(k) || { k, n: 0, names: new Map() }; r.n++; const nm = String(o.requestedBy).trim(); r.names.set(nm, (r.names.get(nm) || 0) + 1); reqs.set(k, r); }
  const noReq = inP.filter((o) => !norm(o.requestedBy)).length;
  const inReq = (o) => !S.orderReq || (S.orderReq === '-' ? !norm(o.requestedBy) : norm(o.requestedBy) === S.orderReq);
  const base = inP.filter(inReq);
  const rf = $('#o-reqf');
  if (rf) {
    if (reqs.size + (noReq && reqs.size ? 1 : 0) >= 2 || S.orderReq) {
      const label = (r) => [...r.names.entries()].sort((a, b) => b[1] - a[1] || niceName(b[0]) - niceName(a[0]))[0][0];
      const opts = [['', 'Todos'], ...[...reqs.values()].map((r) => [r.k, label(r), r.n]).sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([k, l, n]) => [k, `${l} (${n})`])];
      if (noReq) opts.push(['-', `Sin solicitante (${noReq})`]);
      if (S.orderReq && !opts.some(([v]) => v === S.orderReq)) opts.push([S.orderReq, `${S.orderReqName || S.orderReq} (0)`]);
      rf.hidden = false;
      const sig = JSON.stringify([opts, S.orderReq]);
      if (rf.dataset.sig !== sig) { rf.dataset.sig = sig; rf.innerHTML = `<label class="o-req-pick"><span>Solicitante</span><select id="o-req">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === (S.orderReq || '') ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`; }
    } else { rf.hidden = true; rf.innerHTML = ''; rf.dataset.sig = ''; }
  }
  const groupOf = (o) => (o.status === 'anulada' ? 'anuladas' : orderHasInv(o, D) ? 'confactura' : o.entrega ? 'entregadas' : isTransportOrder(o) ? 'transporte' : 'sinfactura');
  const toSignOf = (o) => (o.status === 'borrador' || o.status === 'enviada') && !o.entrega;
  if (S.orderFilter === 'conconduce') S.orderFilter = 'transporte';
  if (!['sinfactura', 'transporte', 'confactura', 'todas', 'porfirmar'].includes(S.orderFilter)) S.orderFilter = 'todas';
  const counts = { sinfactura: 0, transporte: 0, confactura: 0, todas: base.length };
  for (const o of base) if (counts[groupOf(o)] != null) counts[groupOf(o)]++;
  $('#o-seg').innerHTML = ORDER_SEGS.map(([k, label]) => `<button type="button" data-act="ofilter" data-f="${k}" aria-pressed="${S.orderFilter === k}"><span>${label}</span><span class="n">${counts[k]}</span></button>`).join('');
  // Proyectos que tienen órdenes (y el elegido), para filtrar.
  const och = $('#o-chips');
  const withOrders = D.projects.filter((p) => D.orders.some((o) => o.projectId === p.id) || S.orderProject === p.id);
  const noneN = D.orders.filter((o) => !o.project).length;
  if (D.orders.length && withOrders.length + (noneN ? 1 : 0) > 1) {
    och.hidden = false;
    const chips = [`<button type="button" class="chip" data-act="oprojf" data-p="all" aria-pressed="${S.orderProject === 'all'}"><span>Todos los proyectos</span></button>`];
    for (const p of withOrders) chips.push(`<button type="button" class="chip" data-act="oprojf" data-p="${esc(p.id)}" aria-pressed="${S.orderProject === p.id}"><i class="dot" style="--c:${p.color}"></i><span>${esc(p.name)}</span></button>`);
    if (noneN || S.orderProject === 'none') chips.push(`<button type="button" class="chip" data-act="oprojf" data-p="none" aria-pressed="${S.orderProject === 'none'}"><i class="dot ring"></i><span>Sin proyecto</span></button>`);
    och.innerHTML = chips.join('');
  } else { och.hidden = true; och.innerHTML = ''; }
  if (!S.got.orders) { el.innerHTML = S.dbState === 'absent' ? '' : '<p class="loading">Cargando órdenes…</p>'; return; }
  if (!D.orders.length) {
    el.innerHTML = `<div class="empty"><h2>Aquí van tus órdenes de compra</h2><ol><li>Cuando te pidan materiales, toca <b>Nueva orden de compra</b> y llénala. Si tienes la clave de API, puedes pegar el mensaje del pedido y se llena sola.</li><li>Comparte el PDF para que la firmen y la sellen.</li><li>Cuando vuelva firmada y sellada, agrega la foto con <b>+</b> en Facturas: la app reconoce el código QR de la orden y la adjunta sola.</li><li>Cuando llegue la factura, se enlaza sola a su orden si es la única abierta de ese proveedor (si no, te sugiere cuál). En el PDF del pago salen juntas.</li></ol></div>`;
    return;
  }
  const q = norm(S.orderSearch);
  let list = base.filter((o) => S.orderFilter === 'todas' || (S.orderFilter === 'porfirmar' ? toSignOf(o) : groupOf(o) === S.orderFilter));
  let note = S.orderFilter === 'porfirmar' ? `<p class="hint o-note">Solo las que faltan por firmar (${list.length}). <button type="button" class="link" data-act="ofilter" data-f="todas">Ver todas</button></p>` : S.orderFilter === 'sinfactura' && list.length ? `<p class="hint o-note">Estas son las facturas que te faltan: ${plural(list.length, 'orden no tiene', 'órdenes no tienen')} factura${(() => { const e = round2(list.reduce((t, o) => t + (orderEst(o) || 0), 0)); return e ? ' (estimado ' + esc(money(e)) + ')' : ''; })()}. Van por proveedor, para pedírselas.</p>` : '';
  if (q) list = list.filter((o) => norm([orderNo(o), o.supplier, o.requestedBy, o.project && o.project.name, (o.items || []).map((x) => x.desc).join(' ')].join(' ')).includes(q));
  const hints = orderHintsFor(list, D);
  if (S.orderFilter === 'sinfactura' && hints.size) note += `<p class="hint o-note">${hints.size === 1 ? 'Una de ellas puede estar' : hints.size + ' de ellas pueden estar'} en facturas que ya tienes sin orden (traen todo lo que se pidió): ábrela${hints.size === 1 ? '' : 's'} para enlazarla${hints.size === 1 ? '' : 's'}.</p>`;
  if (!list.length) { el.innerHTML = `<div class="empty"><p>${q ? 'Nada coincide con tu búsqueda.' : S.orderReq ? 'No hay órdenes de este solicitante en esta lista.' : S.orderProject !== 'all' ? 'No hay órdenes de este proyecto en esta lista.' : 'No hay órdenes en esta lista.'}</p></div>`; return; }
  if (S.orderFilter === 'transporte') {
    const allC = list.flatMap((o) => orderConds0(o, D));
    const loads = new Map(list.map((o) => [o.id, orderLoad(o, D)]));
    const nFull = list.filter((o) => { const l = loads.get(o.id); return l.has && l.full && !l.over; }).length;
    el.innerHTML = `<p class="hint o-note">Transporte de material: entrega solo conduces, uno por viaje (una orden de 10 m³ son 2 conduces de 5 m³; una de 5 m³, 1 conduce), y la factura llega al final, con el pago. Por eso aquí no cuentan como facturas que faltan. Cuando una orden tiene todos sus conduces queda <b>Completa</b>: solo le falta la factura.${nFull ? ` Completas: ${nFull}.` : ''} Entre todas: ${esc(plural(allC.length, 'conduce', 'conduces'))}${allC.some((c) => isNum(c.total)) ? ' por <b class="mono">' + esc(totalStr(allC, 'total')) + '</b>' : ''}.</p>`
      + byMonth(list).map(({ ym, items: mo }) => monthSectionHTML(ym, D, plural(mo.length, 'orden', 'órdenes'), !monthShown(ym, D, !!q, 'o') ? '' : missingBySupplier(mo, D).map((g) => { const cs = g.items.flatMap((o) => orderConds0(o, D)); const items = [...g.items].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
        const full = g.items.filter((o) => { const l = loads.get(o.id); return l.has && l.full && !l.over; }).length;
        const half = g.items.filter((o) => { const l = loads.get(o.id); return l.has && !l.full && l.n; }).length;
        return `<section class="group"><h2 class="group-h"><span class="gname">${esc(g.name)}</span><span class="gmeta">${esc([plural(g.items.length, 'orden', 'órdenes'), plural(cs.length, 'conduce', 'conduces'), cs.some((c) => isNum(c.total)) ? totalStr(cs, 'total') : '', full ? plural(full, 'completa', 'completas') : '', half ? `${half} a medias` : ''].filter(Boolean).map((x) => x.replace(/ /g, '\u00a0')).join(' · '))}</span></h2><div class="list">${items.map((o) => orderCardHTML(o, D, { hideSupplier: true, hint: hints.get(o.id) })).join('')}</div></section>`; }).join(''), !!q, 'o')).join('');
    return;
  }
  // Sin factura: por proveedor (la más vieja primero), con el botón para pedirle las facturas.
  if (S.orderFilter === 'sinfactura') {
    el.innerHTML = note + byMonth(list).map(({ ym, items: mo }) => monthSectionHTML(ym, D, plural(mo.length, 'orden', 'órdenes'), !monthShown(ym, D, !!q, 'o') ? '' : missingBySupplier(mo, D).map((g) => { const e = round2(g.items.reduce((t, o) => t + (orderEst(o) || 0), 0)); const items = [...g.items].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
      return `<section class="group"><h2 class="group-h"><span class="gname">${esc(g.name)}</span><span class="gmeta">${esc([plural(g.items.length, 'orden', 'órdenes'), e ? money(e) : ''].filter(Boolean).join(' · '))}</span></h2><div class="list">${items.map((o) => orderCardHTML(o, D, { hideSupplier: true, hint: hints.get(o.id) })).join('')}</div>${canEdit() ? `<div><button type="button" class="btn sm" data-act="ask-inv" data-k="${esc(g.key)}">Pedirle ${g.items.length === 1 ? 'la factura' : 'las facturas'}</button></div>` : ''}</section>`; }).join(''), !!q, 'o')).join('');
    return;
  }
  // Divididas por mes (la más nueva arriba) y, dentro de cada mes, por proyecto, en el mismo orden que en Facturas.
  // Dentro de cada proyecto, por quién pidió los materiales («Ing. Pérez» e «ing. perez» juntos; las que no dicen quién,
  // al final). Con el filtro de solicitante puesto no hace falta: ya son todas de esa persona.
  const reqNames = new Map();
  {
    const cnt = new Map();
    for (const o of D.orders) { const k = norm(o.requestedBy); if (!k) continue; const nm = String(o.requestedBy).trim(); const m = cnt.get(k) || new Map(); m.set(nm, (m.get(nm) || 0) + 1); cnt.set(k, m); }
    for (const [k, m] of cnt) reqNames.set(k, [...m.entries()].sort((a, b) => b[1] - a[1] || niceName(b[0]) - niceName(a[0]))[0][0]);
  }
  const byReq = (arr) => {
    const g = new Map();
    for (const o of arr) { const k = norm(o.requestedBy); if (!g.has(k)) g.set(k, []); g.get(k).push(o); }
    return [...g.entries()].map(([k, items]) => ({ k, name: k ? reqNames.get(k) || k : 'Sin solicitante', items })).sort((a, b) => (a.k ? 0 : 1) - (b.k ? 0 : 1) || a.name.localeCompare(b.name, 'es'));
  };
  const reqBody = (arr) => {
    if (S.orderReq) return wide() ? orderTableHTML(arr, D, hints) : `<div class="list">${arr.map((o) => orderCardHTML(o, D, { hideProject: true, hint: hints.get(o.id) })).join('')}</div>`;
    const gs = byReq(arr);
    if (wide()) return orderTableHTML(arr, D, hints, { groups: gs });
    return gs.map((r) => `<div class="req-group"><h3 class="req-h">${r.k ? '<span class="req-lbl">Solicitante</span> ' : ''}<b class="req-name">${esc(r.name)}</b> <span class="req-n">${esc(plural(r.items.length, 'orden', 'órdenes'))}</span></h3><div class="list">${r.items.map((o) => orderCardHTML(o, D, { hideProject: true, hideBy: true, hint: hints.get(o.id) })).join('')}</div></div>`).join('');
  };
  const projBody = (mo) => {
    if (S.orderProject !== 'all') return reqBody(mo);
    const groups = D.projects.map((p) => ({ name: p.name, color: p.color, items: mo.filter((o) => o.projectId === p.id) })).filter((g) => g.items.length);
    const none = mo.filter((o) => !o.project);
    if (none.length) groups.push({ name: 'Sin proyecto', color: null, items: none });
    return groups.map((g) => {
      const toSign = g.items.filter((o) => (o.status === 'borrador' || o.status === 'enviada') && !o.entrega).length;
      return `<section class="group"><h2 class="group-h">${g.color ? `<i class="dot" style="--c:${g.color}"></i>` : '<i class="dot ring"></i>'}<span class="gname">${esc(g.name)}</span><span class="gmeta">${esc([plural(g.items.length, 'orden', 'órdenes'), toSign && S.orderFilter !== 'porfirmar' ? `${toSign} por firmar` : ''].filter(Boolean).join(' · '))}</span></h2>${reqBody(g.items)}</section>`;
    }).join('');
  };
  el.innerHTML = note + byMonth(list).map(({ ym, items: mo }) => monthSectionHTML(ym, D, plural(mo.length, 'orden', 'órdenes'), monthShown(ym, D, !!q, 'o') ? projBody(mo) : '', !!q, 'o')).join('');
}

/* ---------- la entrega del mes ---------- */
// Cada mes se entregan las órdenes de compra con las facturas de ese mes. Al entregarlo, el mes queda cerrado: lo que no pasó
// (órdenes sin factura, facturas sin orden, órdenes sin firmar) se queda así y ya no sale como pendiente. Pagar sigue aparte.
const entLine = (o) => [orderNo(o), o.supplier, o.project ? o.project.name : ''].filter(Boolean).join(' · ');
const entInvLine = (i) => [i.number ? RD.normNcf(i.number) : 'Sin NCF', i.supplier, money(i.amount, i.currency)].filter(Boolean).join(' · ');
function entListHTML(title, list, line) {
  if (!list.length) return '';
  return `<div class="ent-left"><b>${esc(title)}</b><ul>${list.slice(0, 8).map((x) => `<li>${esc(line(x))}</li>`).join('')}${list.length > 8 ? `<li>y ${list.length - 8} más</li>` : ''}</ul></div>`;
}
function openEntrega(ym) {
  const D = derive();
  if (!/^\d{4}-\d{2}$/.test(ym || '')) return;
  const name = monthName(ym), nameL = name.toLowerCase(), edit = canEdit();
  const ent = D.entByMonth.get(ym);
  if (ent) {
    const invs = D.invoices.filter((i) => i.entrega === ent), ords = D.orders.filter((o) => o.entrega === ent);
    const left = ent.left || {}, byId = (ids, arr) => (ids || []).map((id) => arr.find((x) => x.id === id)).filter(Boolean).sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0) || invDay(a).localeCompare(invDay(b)));
    const lf = [entListHTML('Órdenes que se entregaron sin factura', byId(left.sinFactura, D.orders), entLine), entListHTML('Facturas que se entregaron sin orden de compra', byId(left.sinOrden, D.invoices), entInvLine), entListHTML('Órdenes que se entregaron sin firmar', byId(left.porFirmar, D.orders), entLine)].join('');
    openSheet(`${sheetHead('Entrega de ' + esc(nameL))}<div class="sheet-b">
      <div class="msg ok">${ICON.check}<span>Se entregó el ${esc(fmtDate(ent.date))}${ent.to ? ' a ' + esc(ent.to) : ''}: ${esc(plural(ords.length, 'orden de compra', 'órdenes de compra'))} y ${esc(plural(invs.length, 'factura', 'facturas'))}.${ent.by ? ' Lo marcó ' + esc(ent.by) + '.' : ''}</span></div>
      ${lf ? `<p class="hint">Esto se entregó así y ya no sale como pendiente:</p>${lf}` : '<p class="hint">Se entregó completo: todas las órdenes con su factura y todas las facturas con su orden.</p>'}
      <p class="hint">Lo que llegue después con fecha de ${esc(nameL)} va con el próximo mes que se entregue.</p>
      ${edit ? `<div><button type="button" class="btn danger sm" data-act="ent-undo">Deshacer la entrega</button></div><div id="ent-undo-box" hidden><div class="confirm"><p>¿Deshacer la entrega de ${esc(nameL)}? El mes vuelve a quedar por entregar y lo que le faltaba vuelve a salir como pendiente.</p><div class="actions"><button type="button" class="btn danger solid" data-act="ent-undo-yes" data-m="${ym}">Deshacer la entrega</button><button type="button" class="btn" data-act="ent-undo-no">Cancelar</button></div></div></div>` : ''}
    </div>`, { type: 'ent', id: ym });
    return;
  }
  if (!edit) return;
  const invs = D.invoices.filter((i) => i.mes === ym && !i.entrega && !i.notInvoice);
  const ords = D.orders.filter((o) => o.mes === ym && !o.entrega && o.status !== 'anulada');
  const byNo = (a, b) => (Number(a.number) || 0) - (Number(b.number) || 0), byDay = (a, b) => invDay(a).localeCompare(invDay(b));
  const sinFac = ords.filter((o) => !orderHasInv(o, D)).sort(byNo), sinOrd = invs.filter((i) => needsOrder(i, D)).sort(byDay), porFirmar = ords.filter((o) => o.status === 'borrador' || o.status === 'enviada').sort(byNo);
  const before = monthsToDeliver(D).filter((x) => x.ym < ym);
  const beforeTxt = before.length === 1 ? monthName(before[0].ym).toLowerCase() : before.length ? `de ${monthName(before[before.length - 1].ym).toLowerCase()} a ${monthName(before[0].ym).toLowerCase()}` : '';
  const lastTo = (D.entregas.find((e) => e.to) || {}).to || '';
  const lf = [entListHTML(plural(sinFac.length, 'orden sin factura', 'órdenes sin factura'), sinFac, entLine), entListHTML(plural(sinOrd.length, 'factura sin orden de compra', 'facturas sin orden de compra'), sinOrd, entInvLine), entListHTML(plural(porFirmar.length, 'orden sin firmar', 'órdenes sin firmar'), porFirmar, entLine)].join('');
  openSheet(`<form id="ent-form" data-m="${ym}" autocomplete="off">${sheetHead('Entregar ' + esc(nameL))}<div class="sheet-b">
    <p class="hint">Cada mes se entregan las órdenes de compra con sus facturas. Al entregar ${esc(nameL)}, el mes queda cerrado: lo que no pasó se queda así y ya no sale como pendiente. Pagar las facturas sigue aparte.</p>
    <div class="ent-sum"><b>Se entregan ${esc(plural(ords.length, 'orden de compra', 'órdenes de compra'))} y ${esc(plural(invs.length, 'factura', 'facturas'))}</b>${invs.length ? `<span class="mono">${esc(totalStr(invs))}</span>` : ''}</div>
    ${lf ? `<div class="msg warn">${ICON.alert}<span>Esto se entrega así y ya no va a salir como pendiente. Si algo de esto ya llegó, enlázalo antes de entregar.</span></div>${lf}` : '<div class="msg ok">' + ICON.check + '<span>No falta nada: todas las órdenes tienen su factura y todas las facturas, su orden.</span></div>'}
    ${before.length ? `<label class="check-row ent-before"><input type="checkbox" id="ent-before" checked><span>Marcar también como entregado${before.length === 1 ? '' : 's'} ${esc(beforeTxt)}<small>${before.length === 1 ? 'Ese mes sigue sin marcar. Si ya se entregó, se cierra también.' : `Esos ${before.length} meses siguen sin marcar. Si ya se entregaron, se cierran también.`}</small></span></label>` : ''}
    <div class="fields">
      <div class="field"><label for="ent-date">Fecha de la entrega</label><input id="ent-date" type="date" value="${todayISO()}"></div>
      <div class="field"><label for="ent-to">Se entregó a (opcional)</label><input id="ent-to" maxlength="60" list="dl-ent-to" placeholder="Ej. Contabilidad" value="${esc(lastTo)}"></div>
    </div>
  </div><div class="sheet-f"><button type="submit" class="btn primary block" id="ent-save">Entregar ${esc(nameL)}</button></div></form><datalist id="dl-ent-to">${uniqList(D.entregas.map((e) => e.to)).map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`, { type: 'ent', id: ym });
}
async function saveEntrega(f) {
  const ym = f.dataset.m, D = derive();
  if (D.entByMonth.has(ym)) { closeSheet(); return; }
  const btn = $('#ent-save');
  if (btn) btn.disabled = true;
  const dv = $('#ent-date').value, date = ymd(dv) ? dv : todayISO(), to = $('#ent-to').value.trim().slice(0, 60);
  const months = [ym, ...($('#ent-before') && $('#ent-before').checked ? monthsToDeliver(D).filter((x) => x.ym < ym).map((x) => x.ym) : [])];
  const made = [];
  const ok = await write(async () => {
    for (const m of months) {
      const invs = D.invoices.filter((i) => i.mes === m && !i.entrega), ords = D.orders.filter((o) => o.mes === m && !o.entrega);
      const live = ords.filter((o) => o.status !== 'anulada');
      const left = { sinFactura: live.filter((o) => !orderHasInv(o, D)).map((o) => o.id), sinOrden: invs.filter((i) => needsOrder(i, D)).map((i) => i.id), porFirmar: live.filter((o) => o.status === 'borrador' || o.status === 'enviada').map((o) => o.id) };
      const ref = db.collection('entregas').doc();
      await ref.set({ month: m, date, to, invoiceIds: invs.map((i) => i.id), orderIds: ords.map((o) => o.id), left, at: new Date().toISOString(), by: whoAmI() });
      made.push(ref.id);
    }
  });
  if (!ok) { if (btn) btn.disabled = false; return; }
  closeSheet();
  toastAct(months.length === 1 ? `${monthName(ym)} entregado: lo que le faltaba ya no sale como pendiente` : `Entregados ${months.length} meses: lo que les faltaba ya no sale como pendiente`, 'Deshacer', () => write(async () => { for (const id of made) await db.doc('entregas/' + id).delete(); }, 'Entrega deshecha'));
  renderAll();
}
async function undoEntrega(ym) {
  const e = derive().entByMonth.get(ym);
  if (!e) return;
  if (await write(() => db.doc('entregas/' + e.id).delete(), `Se deshizo la entrega de ${monthName(ym).toLowerCase()}: vuelve a estar por entregar`)) closeSheet();
}

/* ---------- traslados de materiales entre obras ---------- */
// Cuando se sacan materiales de una obra y se llevan a otra (por ejemplo, 3 m³ de tierra del EMMA para el Malta): la hoja
// de traslado (qué, cuánto, a qué precio, quién lo pidió, lo autorizó, lo entregó, se lo llevó y lo recibió) y la cuenta
// entre las dos obras. En la cuenta, la obra que entrega (materiales o dinero) queda con eso a su favor: la que recibió
// los materiales le debe a la que los entregó, y un pago entre obras (o una compensación) rebaja esa deuda.
// Muchos materiales ya estaban en la obra y no tienen orden de compra: el precio se escribe a mano (el acordado); la app
// solo lo sugiere si ya lo conoce de otro traslado o de una orden, y anota de dónde salió.
const trNo = (t) => (t && Number(t.number) > 0 ? 'TR-' + String(t.number).padStart(4, '0') : 'Traslado nuevo');
const nextTrNumber = () => S.traslados.reduce((m, t) => (Number(t.number) > m ? Number(t.number) : m), 0) + 1;
const trProj = (id) => { const p = S.projects.find((x) => x.id === id); return p ? p.name : 'obra borrada'; };
const isTrPago = (t) => !!t && t.kind === 'pago';
const trLine = (it) => (isNum(it.qty) && isNum(it.price) ? round2(it.qty * it.price) : null);
const trTotal = (items) => round2((items || []).reduce((s, it) => s + (trLine(it) || 0), 0));
const trNoPrice = (items) => (items || []).filter((it) => trLine(it) == null).length;
const trWhen = (t) => String(t.date || '') + '|' + String(t.createdAt || '');
const trSigned = (t) => !!(t && t.signedFileId);
// Recepción: quien recibe cuenta lo que llegó y se anota; la app lo compara con lo que salió.
// A la obra que recibe solo se le cuenta lo que llegó; lo que faltó se queda en la obra de donde salió hasta que se aclare.
const trRecvQty = (t, k) => (t && t.received && Array.isArray(t.received.qty) && isNum(t.received.qty[k]) ? t.received.qty[k] : null);
function trEffTotal(t) {
  if (!t.received) return trTotal(t.items);
  return round2((t.items || []).reduce((s, it, k) => { const q = trRecvQty(t, k), qq = q == null ? it.qty : q; return s + (isNum(qq) && isNum(it.price) ? qq * it.price : 0); }, 0));
}
function trDiffs(t) {
  if (!t || !t.received) return [];
  return (t.items || []).map((it, k) => {
    const q = trRecvQty(t, k);
    if (q == null || !isNum(it.qty)) return null;
    const diff = round2(it.qty - q);
    return Math.abs(diff) < 0.0005 ? null : { k, it, got: q, diff, value: isNum(it.price) ? round2(diff * it.price) : null };
  }).filter(Boolean);
}
const trShortValue = (t) => round2(trDiffs(t).filter((x) => x.diff > 0).reduce((s, x) => s + (x.value || 0), 0));
const trState = (t) => (isTrPago(t) ? 'pago' : !t.received ? 'porrecibir' : trDiffs(t).length && !t.shortOk ? 'diferencia' : 'recibido');
const TR_ST = { porrecibir: ['o-enviada', 'Por recibir'], recibido: ['o-autorizada', 'Recibido'], diferencia: ['warn', 'Con diferencia'], pago: ['pagada', 'Pago'] };
const trWhenTxt = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('es-DO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
const localDT = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const trDiffTxt = (x) => { const u = x.it.unit ? ' ' + x.it.unit : ''; return x.diff > 0 ? `Faltan ${fmtQty(x.diff)}${u} de ${x.it.desc || 'material'}${x.value ? ' (' + money(x.value) + ')' : ''}` : `Llegaron ${fmtQty(-x.diff)}${u} de más de ${x.it.desc || 'material'}`; };
function trRecvHTML(t, edit) {
  const from = trProj(t.fromId), to = trProj(t.toId), rec = t.received, items = t.items || [];
  const box = edit ? `<div id="tr-recv-box"${rec ? ' hidden' : ' hidden'}><div class="tr-recv-rows">${items.map((it, k) => `<label class="tr-recv-row"><span>${esc([it.qty !== '' && it.qty != null ? fmtQty(it.qty) : '', it.unit, it.desc].filter(Boolean).join(' '))}</span><span class="tr-recv-in">llegó <input class="mono" inputmode="decimal" maxlength="12" data-rq="${k}" aria-label="Cuánto llegó" value="${esc(rec ? (trRecvQty(t, k) == null ? '' : String(trRecvQty(t, k))) : isNum(it.qty) ? String(it.qty) : '')}"></span></label>`).join('')}</div>
    <div class="fields"><div class="field"><label for="tr-rcv-by">Lo recibió</label><input id="tr-rcv-by" maxlength="80" value="${esc((rec && rec.by) || t.receivedBy || '')}"></div><div class="field"><label for="tr-rcv-when">Llegó el</label><input id="tr-rcv-when" type="datetime-local" value="${esc(rec && rec.at ? localDT(new Date(rec.at)) : localDT())}"></div><div class="field full"><label for="tr-rcv-note">Nota de la recepción</label><input id="tr-rcv-note" maxlength="160" value="${esc((rec && rec.note) || '')}" placeholder="Ej. se contó al bajarlo del camión"></div></div>
    <div class="actions"><button type="button" class="btn primary" data-act="tr-recv-save" data-id="${esc(t.id)}">Guardar lo que llegó</button></div></div>` : '';
  const ph = [['out', 'Foto de la carga al salir', t.outPhotoId, t.outPhotoType, t.outPhotoAt], ['in', 'Foto de lo que llegó', t.inPhotoId, t.inPhotoType, t.inPhotoAt]]
    .map(([k, label, id, type, at]) => (id ? `<button type="button" class="preview" data-act="tr-photo-view" data-id="${esc(t.id)}" data-k="${k}">${String(type).startsWith('image/') ? `<img src="${esc(assetUrl(id))}" alt="">` : '<span class="ph">PDF</span>'}<span class="preview-tag">${esc(k === 'out' ? 'Al salir' : 'Al llegar')}${at ? ' · ' + esc(trWhenTxt(at)) : ''}</span></button>` : edit ? `<button type="button" class="btn sm" data-act="tr-photo" data-k="${k}">${ICON.plus} ${esc(label)}</button>` : '')).join('');
  let body;
  if (!rec) {
    body = `<p class="hint">La hoja viaja con el que se lo lleva. Quien recibe en ${esc(to)} cuenta lo que llegó, lo escribe en la columna «Recibido» y firma. Cuando te llegue la hoja (o la foto por WhatsApp), anota aquí lo que llegó: la app lo compara con lo que salió de ${esc(from)}.</p>${edit ? '<div><button type="button" class="btn sm primary" data-act="tr-recv-open">Anotar lo que llegó</button></div>' : ''}`;
  } else {
    const d = trDiffs(t), sv = trShortValue(t);
    const who = [rec.at ? 'Llegó el ' + trWhenTxt(rec.at) : 'Llegó', rec.by ? 'lo recibió ' + rec.by : ''].filter(Boolean).join(' · ');
    const diffMsg = d.length ? `<div class="msg warn">${ICON.alert}<span>${esc(d.map(trDiffTxt).join('. '))}.${sv ? ` A ${esc(to)} solo se le cuenta lo que llegó; lo que faltó (${esc(money(sv))}) se queda en ${esc(from)} hasta que se aclare.` : ''}</span></div>` : `<div class="msg ok">${ICON.check}<span>Llegó completo: lo mismo que salió.</span></div>`;
    const clear = d.length ? (t.shortOk ? `<p class="usage">Diferencia aclarada${t.shortNote ? ': ' + esc(t.shortNote) : ''}.</p>` : edit ? `<p class="hint">Si al final sí llegó, toca «Corregir lo que llegó». Si se devolvió, se perdió o ya se habló con el chofer, anótalo y toca «Ya se aclaró».</p><div class="ab-add"><input id="tr-short-note" maxlength="120" placeholder="Cómo se aclaró" aria-label="Cómo se aclaró"><button type="button" class="btn sm" data-act="tr-short-ok" data-id="${esc(t.id)}">Ya se aclaró</button></div>` : '') : '';
    body = `<p class="usage">${esc(who)}${rec.note ? ' · ' + esc(rec.note) : ''}</p>${diffMsg}${clear}${edit ? '<div><button type="button" class="btn sm" data-act="tr-recv-open">Corregir lo que llegó</button></div>' : ''}`;
  }
  return `<div class="card" id="tr-recv"><h2>Recepción en ${esc(to)}</h2>${body}${box}${ph ? `<div class="tr-photos">${ph}</div>` : ''}</div>`;
}
function refreshTrRecv(id) {
  setTimeout(() => {
    const c = $('#tr-recv');
    const t = S.traslados.find((x) => x.id === id);
    if (!c || !t || !S.sheet || S.sheet.type !== 'tr' || S.sheet.id !== id) return;
    c.outerHTML = trRecvHTML(t, canEdit());
    const sl = $('#tr-form .status-line');
    if (sl) sl.innerHTML = trStatusHTML(t);
    if (S.sheet && !S.sheet.dirty) S.sheet.sig = trSig(t);
  }, 150);
}
async function saveTrRecv(id) {
  const t = S.traslados.find((x) => x.id === id);
  if (!t) return;
  const qty = (t.items || []).map((it, k) => { const inp = $(`#tr-recv-box [data-rq="${k}"]`); const v = inp ? inp.value.trim() : ''; const n = v === '' ? null : parseAmount(v); return isNum(n) && n >= 0 ? round2(n) : null; });
  if (qty.some((q, k) => q == null && isNum(t.items[k].qty))) { toast('Escribe cuánto llegó de cada material (0 si no llegó nada).'); return; }
  const raw = $('#tr-rcv-when').value;
  const received = { at: raw && !isNaN(Date.parse(raw)) ? new Date(raw).toISOString() : new Date().toISOString(), by: $('#tr-rcv-by').value.trim().slice(0, 80), qty, note: $('#tr-rcv-note').value.trim().slice(0, 160), savedBy: whoAmI() };
  const next = { ...t, received };
  const upd = { received, receivedBy: received.by || t.receivedBy || '', sentTotal: trTotal(t.items), total: trEffTotal(next), shortOk: false, shortNote: '', updatedAt: new Date().toISOString() };
  if (await write(() => db.doc('traslados/' + id).update(upd), trDiffs(next).length ? 'Guardado: no llegó lo mismo que salió' : 'Guardado: llegó completo')) refreshTrRecv(id);
}
const trStatusHTML = (t) => `${trPill(t)}${isTrPago(t) ? '' : `<span class="pill ${trSigned(t) ? 'o-autorizada' : 'o-enviada'}">${trSigned(t) ? 'Firmado' : 'Sin firmar'}</span>`}<span>${esc(trAccLine(t))}</span>`;
function trAccLine(t) {
  const acc = trAccOf(t.fromId, t.toId);
  return acc && acc.amount >= 0.01 ? `Cuenta entre ${trProj(t.fromId)} y ${trProj(t.toId)}: ${trOwes(acc)}.` : `${trProj(t.fromId)} y ${trProj(t.toId)} están a mano.`;
}
// Cuentas entre obras: por cada par, lo que entregó una menos lo que entregó la otra.
function trAccounts(list = S.traslados) {
  const m = new Map();
  for (const t of list) {
    if (!t.fromId || !t.toId || t.fromId === t.toId || !isNum(t.total) || !t.total) continue;
    const [a, b] = [t.fromId, t.toId].sort();
    const k = a + '|' + b;
    if (!m.has(k)) m.set(k, { a, b, net: 0, moves: [] });
    const acc = m.get(k);
    acc.net = round2(acc.net + (t.fromId === a ? 1 : -1) * t.total);
    acc.moves.push(t);
  }
  return [...m.values()].map((x) => {
    x.moves.sort((p, q) => trWhen(p).localeCompare(trWhen(q)));
    const last = x.moves[x.moves.length - 1];
    return { ...x, last: last ? last.date : '', creditor: x.net >= 0 ? x.a : x.b, debtor: x.net >= 0 ? x.b : x.a, amount: Math.abs(x.net) };
  }).sort((p, q) => q.amount - p.amount);
}
const trAccOf = (a, b, list) => trAccounts(list).find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)) || null;
const trOwes = (x) => `${trProj(x.debtor)} le debe ${money(x.amount)} a ${trProj(x.creditor)}`;
// Lo que una obra recibió y dio en materiales (cambia lo que cuesta cada obra).
function trOfProject(pid) {
  let inn = 0, out = 0;
  for (const t of S.traslados) if (!isTrPago(t) && isNum(t.total)) { if (t.toId === pid) inn += t.total; if (t.fromId === pid) out += t.total; }
  return { inn: round2(inn), out: round2(out) };
}
// El último precio conocido de un material: de un traslado anterior o de una orden de compra.
function lastPriceOf(desc, skipId) {
  const k = norm(desc);
  if (!k) return null;
  const byDate = (a, b) => String(b.date || '').localeCompare(String(a.date || ''));
  const pools = [
    ...S.traslados.filter((t) => !isTrPago(t) && t.id !== skipId).sort(byDate).map((t) => ({ items: t.items, src: trNo(t) })),
    ...[...S.orders].sort(byDate).map((o) => ({ items: o.items, src: orderNo(o) })),
  ];
  for (const p of pools) for (const it of p.items || []) if (isNum(it.price) && it.price > 0 && norm(it.desc) === k) return { price: it.price, unit: it.unit || '', src: p.src };
  return null;
}
const trPriceSrc = (it) => (trLine(it) == null ? 'Sin precio' : it.priceSrc ? 'Precio de ' + it.priceSrc : 'Escrito a mano');

// Apartado Traslados: las cuentas entre obras arriba y la lista de traslados y pagos.
const trAccRowHTML = (x, edit) => `<div class="tr-acc-row"><div class="grow"><span><b>${esc(trProj(x.debtor))}</b> le debe a <b>${esc(trProj(x.creditor))}</b></span><small>A favor de ${esc(trProj(x.creditor))} · ${plural(x.moves.length, 'movimiento', 'movimientos')}${x.last ? ' · el último el ' + esc(fmtDate(x.last)) : ''}</small></div><b class="mono tr-amt">${esc(money(x.amount))}</b><div class="acts"><button type="button" class="btn sm" data-act="tr-acc" data-a="${esc(x.creditor)}" data-b="${esc(x.debtor)}">Ver la cuenta</button>${edit ? `<button type="button" class="btn sm" data-act="tr-pay" data-from="${esc(x.debtor)}" data-to="${esc(x.creditor)}">Registrar pago</button>` : ''}</div></div>`;
const trPill = (t) => { const [c, l] = TR_ST[trState(t)]; return `<span class="pill ${c}">${l}</span>`; };
function trWhat(t) {
  if (isTrPago(t)) return [t.notes || ''].filter(Boolean).join('');
  const its = t.items || [], it = its[0];
  if (!it) return '';
  return `${it.qty !== '' && it.qty != null ? fmtQty(it.qty) + ' ' : ''}${it.unit ? it.unit + ' ' : ''}${it.desc || ''}`.trim() + (its.length > 1 ? ` y ${plural(its.length - 1, 'material', 'materiales')} más` : '');
}
function trCardHTML(t) {
  if (isTrPago(t)) return `<button type="button" class="ord tr-card" data-act="tr-open" data-id="${esc(t.id)}"><span class="ord-top"><b>Pago entre obras</b>${trPill(t)}</span><span class="ord-sup">${esc(trProj(t.fromId))} le pagó a ${esc(trProj(t.toId))}</span><span class="ord-meta">${esc([fmtDate(t.date), money(t.total || 0), t.notes || ''].filter(Boolean).join(' · '))}</span></button>`;
  const np = trNoPrice(t.items);
  return `<button type="button" class="ord tr-card" data-act="tr-open" data-id="${esc(t.id)}"><span class="ord-top"><b class="mono">${esc(trNo(t))}</b>${trPill(t)}</span><span class="ord-sup">${esc(trProj(t.fromId))} → ${esc(trProj(t.toId))}</span><span class="ord-meta">${esc([fmtDate(t.date), trWhat(t), money(t.total || 0), np ? np + ' sin precio' : '', trSigned(t) ? 'hoja firmada' : 'sin la hoja firmada'].filter(Boolean).join(' · '))}</span></button>`;
}
function trTableHTML(list) {
  const val = (t, k) => (k === 'total' ? (isNum(t.total) ? t.total : -Infinity) : k === 'date' ? trWhen(t) : k === 'from' ? norm(trProj(t.fromId)) : k === 'to' ? norm(trProj(t.toId)) : isTrPago(t) ? 0 : Number(t.number) || 0);
  const rows = sortRows('tr', list, val).map((t) => `<tr data-act="tr-open" data-id="${esc(t.id)}"><td class="c-main"><button type="button" class="row-btn mono" data-act="tr-open" data-id="${esc(t.id)}">${esc(isTrPago(t) ? 'Pago' : trNo(t))}</button></td><td>${esc(fmtDate(t.date) || '—')}</td><td>${esc(trProj(t.fromId))}</td><td>${esc(trProj(t.toId))}</td><td class="c-what">${esc(trWhat(t) || '—')}</td><td>${trPill(t)}</td><td class="r mono">${esc(money(t.total || 0))}</td></tr>`).join('');
  return `<table class="tbl tr-tbl"><colgroup><col class="w-ord"><col class="w-date"><col class="w-cmain"><col class="w-cmain"><col><col class="w-st"><col class="w-amt"></colgroup><thead><tr>${thHTML('tr', 'number', 'No.')}${thHTML('tr', 'date', 'Fecha')}${thHTML('tr', 'from', 'Sale de')}${thHTML('tr', 'to', 'Va para')}${thHTML('tr', '', 'Materiales o pago')}${thHTML('tr', '', 'Estado')}${thHTML('tr', 'total', 'Total', 'r')}</tr></thead><tbody>${rows}</tbody></table>`;
}
function renderTraslados(D) {
  const el = $('#t-list'), edit = canEdit();
  $('#t-new').hidden = !edit || D.projects.length < 2;
  if (S.trProject !== 'all' && !D.projById.has(S.trProject) && S.got.projects) S.trProject = 'all';
  if (!S.got.traslados || !S.got.projects) { $('#t-acc').innerHTML = ''; $('#t-bar').innerHTML = ''; el.innerHTML = S.dbState === 'absent' ? '' : '<p class="loading">Cargando traslados…</p>'; return; }
  const inProj = (t) => S.trProject === 'all' || t.fromId === S.trProject || t.toId === S.trProject;
  const accs = trAccounts().filter((x) => x.amount >= 0.01 && (S.trProject === 'all' || x.a === S.trProject || x.b === S.trProject));
  $('#t-acc').innerHTML = S.traslados.length ? `<div class="card tr-acc"><h2>Cuentas entre obras</h2>${accs.length ? accs.map((x) => trAccRowHTML(x, edit)).join('') : `<p class="hint">${S.trProject === 'all' ? 'Las obras están a mano: ninguna le debe a otra.' : 'Esta obra está a mano con las demás.'}</p>`}</div>` : '';
  $('#t-bar').innerHTML = S.traslados.length ? `<button type="button" class="btn sm" data-act="tr-xlsx">${ICON.sheet} Excel</button>${edit ? '<button type="button" class="btn sm ghost" data-act="tr-pay">Registrar pago entre obras</button>' : ''}` : '';
  const ch = $('#t-chips');
  const withTr = D.projects.filter((p) => S.traslados.some((t) => t.fromId === p.id || t.toId === p.id) || S.trProject === p.id);
  if (withTr.length > 1) {
    ch.hidden = false;
    ch.innerHTML = [`<button type="button" class="chip" data-act="tr-projf" data-p="all" aria-pressed="${S.trProject === 'all'}"><span>Todas las obras</span></button>`, ...withTr.map((p) => `<button type="button" class="chip" data-act="tr-projf" data-p="${esc(p.id)}" aria-pressed="${S.trProject === p.id}"><i class="dot" style="--c:${p.color}"></i><span>${esc(p.name)}</span></button>`)].join('');
  } else { ch.hidden = true; ch.innerHTML = ''; }
  if (!S.traslados.length) {
    el.innerHTML = D.projects.length < 2
      ? '<div class="empty"><h2>Traslados de materiales</h2><p>Para pasar materiales de una obra a otra, primero agrega las dos obras en <b>Proyectos</b>.</p><button type="button" class="btn" data-act="go-tab" data-go="proyectos">Ir a Proyectos</button></div>'
      : `<div class="empty"><h2>Traslados de materiales</h2><ol><li>Cuando saquen materiales de una obra para llevarlos a otra, toca <b>Nuevo traslado</b>: de qué obra salen, para cuál van, cada material con su cantidad, unidad y precio, y quién lo pidió, lo entregó, se lo llevó y lo recibió.</li><li>Saca la <b>hoja de traslado</b> en PDF: viaja con el que se lo lleva, y quien recibe cuenta lo que llegó, lo escribe en «Recibido» y firma.</li><li>Anota <b>lo que llegó</b>: la app lo compara con lo que salió y avisa si falta algo. Adjunta la hoja firmada y, si puedes, una foto de la carga al salir y otra al llegar.</li><li>Aquí arriba sale la cuenta entre las obras: cuánto le debe una a la otra. Cuando se salde, toca <b>Registrar pago</b>.</li></ol>${edit ? '<button type="button" class="btn primary" data-act="tr-new">Nuevo traslado</button>' : ''}</div>`;
    return;
  }
  const q = norm(S.trSearch);
  let list = S.traslados.filter(inProj);
  if (q) list = list.filter((t) => norm([trNo(t), isTrPago(t) ? 'pago' : 'traslado', trProj(t.fromId), trProj(t.toId), t.requestedBy, t.authorizedBy, t.deliveredBy, t.carriedBy, t.vehicle, t.receivedBy, t.notes, (t.items || []).map((x) => x.desc).join(' ')].join(' ')).includes(q));
  list.sort((a, b) => trWhen(b).localeCompare(trWhen(a)) || (Number(b.number) || 0) - (Number(a.number) || 0));
  if (!list.length) { el.innerHTML = `<div class="empty"><p>${q ? 'Nada coincide con tu búsqueda.' : 'Esta obra no tiene traslados.'}</p></div>`; return; }
  const LIM = wide() ? 150 : 60, key = 'tr';
  const shown = list.length <= LIM || S.showAll.has(key) ? list : list.slice(0, LIM);
  el.innerHTML = (wide() ? trTableHTML(shown) : `<div class="list">${shown.map(trCardHTML).join('')}</div>`) + (shown.length < list.length ? `<button type="button" class="btn sm more" data-act="more" data-k="${key}">Ver ${list.length - shown.length} más</button>` : '');
}

// La hoja de traslado (formulario).
const TR_PEOPLE = [['requestedBy', 't-req', 'Lo pidió'], ['authorizedBy', 't-auth', 'Lo autorizó'], ['deliveredBy', 't-dlv', 'Lo entregó'], ['carriedBy', 't-car', 'Se lo llevó (chofer o persona)'], ['vehicle', 't-veh', 'Vehículo o placa'], ['receivedBy', 't-rcv', 'Lo recibió']];
function trPeopleLabel(k, fromId, toId) {
  if (k === 'deliveredBy') return fromId ? 'Lo entregó en ' + trProj(fromId) : 'Lo entregó (en la obra de donde sale)';
  if (k === 'receivedBy') return toId ? 'Lo recibió en ' + trProj(toId) : 'Lo recibió (en la obra a donde va)';
  return (TR_PEOPLE.find((x) => x[0] === k) || ['', '', ''])[2];
}
function trSumText(items, fromId, toId) {
  const list = (items || []).filter((x) => x.desc || (x.qty !== '' && x.qty != null));
  if (!list.length) return 'Escribe la cantidad, la unidad (m³, metro, saco, viaje…), el precio por unidad y la descripción de cada material. Si ya estaba en la obra y no tiene orden de compra (la tierra, por ejemplo), escribe el precio acordado.';
  const tot = trTotal(list), np = trNoPrice(list);
  const who = fromId && toId && fromId !== toId && tot ? ` Con este traslado, ${trProj(toId)} le queda debiendo ${money(tot)} a ${trProj(fromId)}.` : '';
  return `Total: ${money(tot)}${np ? ` · ${plural(np, 'material', 'materiales')} sin precio (no ${np === 1 ? 'suma' : 'suman'})` : ''}.${who}`;
}
function trFormRefresh() {
  const from = $('#t-from') ? $('#t-from').value : '', to = $('#t-to') ? $('#t-to').value : '';
  const s = $('#t-sum');
  if (s) s.textContent = trSumText(collectItems('#t-items'), from, to);
  for (const [k, idn] of TR_PEOPLE) { const l = $(`label[for="${idn}"]`); if (l) l.textContent = trPeopleLabel(k, from, to); }
  // Para que se pueda comprobar, quien entrega, quien se lo lleva y quien recibe deben ser personas distintas.
  const w = $('#t-who-warn');
  if (w) {
    const v = (id) => norm(($('#' + id) || {}).value || '');
    const m = v('t-dlv') && v('t-dlv') === v('t-rcv') ? 'La misma persona entrega y recibe: para poder comprobar el traslado, que sean personas distintas.' : v('t-car') && v('t-car') === v('t-rcv') ? 'El que se lo lleva no debería ser el mismo que lo recibe: así otro cuenta lo que llegó.' : '';
    w.textContent = m; w.hidden = !m;
  }
}
// Al escribir el material, si no tiene precio y ya se conoce uno, se pone (y se dice de dónde salió).
function trFillPrice(inp) {
  const row = inp.closest('[data-row]');
  if (!row) return;
  const pr = row.querySelector('[data-f="price"]'), un = row.querySelector('[data-f="unit"]');
  if (!pr || pr.value.trim()) return;
  const f = $('#tr-form');
  const hit = lastPriceOf(inp.value, f && f.dataset.id);
  if (!hit) return;
  pr.value = String(hit.price);
  pr.dataset.src = hit.src;
  if (un && !un.value.trim() && hit.unit) un.value = hit.unit;
  trFormRefresh();
  toast(`Precio de ${hit.src}: ${money(hit.price)} por ${hit.unit || 'unidad'}. Revísalo.`);
}
const trSig = (t) => JSON.stringify([t.updatedAt, t.signedFileId, t.signedAt, t.number]);
function refreshTrSheet() {
  const sh = S.sheet;
  if (!sh || sh.type !== 'tr' || !sh.id || sh.dirty) return;
  const t = S.traslados.find((x) => x.id === sh.id);
  if (!t) { if (S.got.traslados && sh.sig) closeSheet(); return; }
  if (trSig(t) !== sh.sig) openTraslado(t.id, true);
}
function openTraslado(id, keepScroll) {
  const D = derive();
  const t = id ? S.traslados.find((x) => x.id === id) : null;
  if (id && !t) return;
  if (isTrPago(t)) { openTrPago('', '', t.id); return; }
  if (!t && D.projects.length < 2) { toast('Primero agrega las dos obras en Proyectos.'); return; }
  const edit = canEdit(), dis = edit ? '' : 'disabled';
  const data = t || { number: nextTrNumber(), date: todayISO(), fromId: S.trProject !== 'all' ? S.trProject : '', toId: '', items: [], notes: '' };
  const items = (data.items || []).slice();
  if (edit) for (let k = Math.max(1, 3 - items.length); k > 0; k--) items.push({});
  const opt = (sel) => D.projects.map((p) => `<option value="${esc(p.id)}"${p.id === sel ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
  const dl = (idn, arr) => `<datalist id="${idn}">${arr.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;
  const trItems = S.traslados.flatMap((x) => x.items || []);
  const thumb = t && t.signedFileId ? t.signedThumbId || (String(t.signedFileType).startsWith('image/') ? t.signedFileId : null) : null;
  const signedBox = t ? `<div class="card"><h2>Hoja firmada</h2>${trSigned(t) ? `<button type="button" class="preview" data-act="tr-view-signed" data-id="${esc(t.id)}">${thumb ? `<img src="${esc(assetUrl(thumb))}" alt="">` : '<span class="ph">PDF</span>'}<span class="preview-tag">Ver</span></button><p class="usage">Firmada el ${esc(fmtDate(t.signedAt) || '')}.</p>` : '<p class="hint">Saca la hoja en PDF, que la firmen quien entrega, quien se lo lleva y quien lo recibe, y adjunta aquí la foto. Esa es la prueba del traslado.</p>'}${edit ? `<div><button type="button" class="btn sm" data-act="tr-signed">${trSigned(t) ? 'Cambiar la hoja firmada' : 'Adjuntar la hoja firmada'}</button></div>` : ''}</div>` : '';
  const prevScroll = keepScroll && $('.sheet-b') ? $('.sheet-b').scrollTop : 0;
  openSheet(`<form id="tr-form" data-id="${t ? esc(t.id) : ''}" autocomplete="off">${sheetHead(t ? esc(trNo(t)) : 'Traslado de materiales')}
    <div class="sheet-b">
      ${t ? `<div class="status-line">${trStatusHTML(t)}</div>` : ''}
      <div class="fields">
        <div class="field"><label for="t-no">No. de traslado</label><input id="t-no" class="mono" value="${esc(trNo(data))}" disabled></div>
        <div class="field"><label for="t-date">Fecha</label><input id="t-date" type="date" value="${esc(data.date || '')}" ${dis}></div>
        <div class="field"><label for="t-from">Sale de (obra)</label><select id="t-from" ${dis}><option value="">Elige la obra</option>${opt(data.fromId)}</select></div>
        <div class="field"><label for="t-to">Va para (obra)</label><select id="t-to" ${dis}><option value="">Elige la obra</option>${opt(data.toId)}</select></div>
      </div>
      <h3 class="h2">Materiales</h3>
      <div id="t-items" class="o-items">${items.map((it, k) => itemRowHTML(it, k + 1, dis)).join('')}</div>
      ${edit ? `<div><button type="button" class="btn sm" data-act="tr-add-item">${ICON.plus} Agregar material</button></div>` : ''}
      <p class="usage" id="t-sum">${esc(trSumText(data.items, data.fromId, data.toId))}</p>
      <h3 class="h2">Quiénes</h3>
      <div class="fields">${TR_PEOPLE.map(([k, idn]) => `<div class="field"><label for="${idn}">${esc(trPeopleLabel(k, data.fromId, data.toId))}</label><input id="${idn}"${k === 'vehicle' ? '' : ' list="dl-trpeople"'} maxlength="80" value="${esc(data[k] || '')}" ${dis}></div>`).join('')}</div>
      <p class="usage warn-txt" id="t-who-warn" hidden></p>
      <div class="field"><label for="t-notes">Notas (para qué es, de dónde se sacó…)</label><textarea id="t-notes" rows="2" maxlength="300" ${dis}>${esc(data.notes || '')}</textarea></div>
      ${t ? trRecvHTML(t, edit) : ''}
      ${signedBox}
      ${t && edit ? `<div><button type="button" class="btn danger sm" data-act="tr-del" data-id="${esc(t.id)}">${ICON.trash} Eliminar traslado</button></div>` : ''}
    </div>
    <div class="sheet-f">${edit ? '<button type="submit" class="btn">Guardar</button>' : ''}<button type="button" class="btn primary" data-act="tr-pdf">${ICON.down} ${edit ? 'Guardar y sacar la hoja' : 'Sacar la hoja'}</button></div>
  </form>${dl('dl-units', uniqList([...UNITS, ...D.orders.flatMap((x) => (x.items || []).map((it) => it.unit)), ...trItems.map((it) => it.unit)]))}${dl('dl-items', uniqList([...trItems.map((it) => it.desc), ...D.orders.flatMap((x) => (x.items || []).map((it) => it.desc)), ...S.conduces.map((c) => c.material)]).slice(0, 400))}${dl('dl-trpeople', uniqList([...S.traslados.flatMap((x) => TR_PEOPLE.filter(([k]) => k !== 'vehicle').map(([k]) => x[k])), ...D.orders.map((x) => x.requestedBy), ...S.workers.map((w) => w.name)]).slice(0, 300))}`, { type: 'tr', id: t ? t.id : null, dirty: false, sig: t ? trSig(t) : '' });
  if (keepScroll && $('.sheet-b')) $('.sheet-b').scrollTop = prevScroll;
  trFormRefresh();
}
async function saveTraslado(thenPdf) {
  const f = $('#tr-form');
  if (!f) return null;
  const id = f.dataset.id;
  const prev = id ? S.traslados.find((x) => x.id === id) : null;
  const items = collectItems('#t-items');
  const fromId = $('#t-from').value, toId = $('#t-to').value;
  if (!fromId) { toast('Elige la obra de donde salen los materiales.'); $('#t-from').focus(); return null; }
  if (!toId) { toast('Elige la obra para donde van.'); $('#t-to').focus(); return null; }
  if (fromId === toId) { toast('La obra de donde salen y la obra para donde van tienen que ser distintas.'); $('#t-to').focus(); return null; }
  if (!items.length) { toast('Agrega al menos un material.'); return null; }
  const date = $('#t-date').value;
  const data = { kind: 'material', date: ymd(date) ? date : todayISO(), fromId, toId, items: items.slice(0, 200), total: prev && prev.received ? trEffTotal({ ...prev, items }) : trTotal(items), sentTotal: trTotal(items), notes: $('#t-notes').value.trim().slice(0, 300), updatedAt: new Date().toISOString() };
  for (const [k, idn] of TR_PEOPLE) data[k] = $('#' + idn).value.trim().slice(0, 80);
  let full = null;
  const ok = await write(async () => {
    if (prev) { await db.doc('traslados/' + id).update(data); full = { ...prev, ...data }; }
    else {
      const ref = db.collection('traslados').doc();
      full = { ...data, number: nextTrNumber(), createdAt: new Date().toISOString(), by: whoAmI() };
      await ref.set(full);
      full.id = ref.id;
    }
  }, thenPdf ? '' : 'Traslado guardado');
  if (!ok) return null;
  if (S.sheet && S.sheet.type === 'tr') { S.sheet.dirty = false; S.sheet.id = full.id; S.sheet.sig = trSig(full); f.dataset.id = full.id; }
  if (thenPdf) await makeTrPdf(full); else closeSheet();
  return full;
}
async function trPdfAction() {
  const f = $('#tr-form');
  if (!f) return;
  if (canEdit()) { await saveTraslado(true); return; }
  const t = S.traslados.find((x) => x.id === f.dataset.id);
  if (t) await makeTrPdf(t);
}
async function makeTrPdf(t) {
  try {
    const bytes = await buildTrPdf(t);
    deliverFile(new Blob([bytes], { type: 'application/pdf' }), fileSafe(`Traslado ${trNo(t)} - ${trProj(t.fromId)} a ${trProj(t.toId)}`) + '.pdf');
  } catch (e) {
    console.error(e);
    toast('No se pudo preparar la hoja de traslado.');
  }
}
async function attachTrSigned(id, file, kind = 'signed') {
  const t = S.traslados.find((x) => x.id === id);
  if (!t) return;
  toast('Guardando la hoja firmada…');
  try {
    const name = String(file.name || ''), type = String(file.type || '').toLowerCase();
    const isPdf = type === 'application/pdf' || /\.pdf$/i.test(name);
    let blob, ftype, thumb = null;
    if (isPdf) {
      const bytes = await file.arrayBuffer();
      blob = new Blob([bytes], { type: 'application/pdf' });
      ftype = 'application/pdf';
      let r = null;
      try { r = await inspectPdf(bytes); thumb = r.thumb; } catch (e) { console.warn('miniatura', e); }
      if (r && r.creator === PDF_CREATOR && kind === 'signed') throw new UserError('Ese es el PDF que hizo la app, sin firmar. Adjunta la foto o el escaneo de la hoja ya firmada.');
    } else {
      blob = (await prepImage(file)).blob;
      ftype = 'image/jpeg';
    }
    const up = await assets.upload(blob, { type: ftype });
    let thumbId = null;
    if (thumb) { try { thumbId = (await assets.upload(thumb, { type: 'image/jpeg' })).id; } catch (e) { console.warn('miniatura', e); } }
    if (kind !== 'signed') {
      const at = file.lastModified && Date.now() - file.lastModified < 30 * 864e5 && file.lastModified <= Date.now() ? new Date(file.lastModified).toISOString() : new Date().toISOString();
      const old = t[kind + 'PhotoId'];
      await dbw(() => db.doc('traslados/' + id).update({ [kind + 'PhotoId']: up.id, [kind + 'PhotoType']: ftype, [kind + 'PhotoAt']: at }));
      if (old) { try { await assets.delete(old); } catch (e) { /* ya no existe */ } }
      if (thumbId) { try { await assets.delete(thumbId); } catch (e) { /* nada */ } }
      toast(kind === 'out' ? 'Foto de la carga al salir guardada' : 'Foto de lo que llegó guardada');
      refreshTrRecv(id);
      return;
    }
    const old = [t.signedFileId, t.signedThumbId].filter(Boolean);
    await dbw(() => db.doc('traslados/' + id).update({ signedFileId: up.id, signedFileType: ftype, signedThumbId: thumbId, signedAt: todayISO() }));
    for (const a of old) { try { await assets.delete(a); } catch (e) { /* ya no existe */ } }
    toast('Hoja firmada guardada');
  } catch (e) {
    console.error(e);
    toast(e instanceof UserError ? e.message : 'No se pudo guardar la hoja firmada. Intenta de nuevo.');
  }
}
async function deleteTr(id) {
  const t = S.traslados.find((x) => x.id === id);
  if (!t) return;
  const kind = isTrPago(t) ? 'trpago' : 'traslado';
  const label = `${isTrPago(t) ? 'Pago' : trNo(t)} · ${trProj(t.fromId)} → ${trProj(t.toId)} · ${money(t.total || 0)}`;
  if (await write(async () => { await toTrash(kind, t, label); await db.doc('traslados/' + id).delete(); })) {
    closeSheet();
    toastAct(isTrPago(t) ? 'Pago movido a la papelera' : 'Traslado movido a la papelera', 'Deshacer', () => undoTrash(kind, id));
  }
}

// Pago entre obras (o compensación): rebaja la cuenta.
function openTrPago(fromId, toId, id) {
  const D = derive();
  const t = id ? S.traslados.find((x) => x.id === id) : null;
  if (id && !t) return;
  const edit = canEdit(), dis = edit ? '' : 'disabled';
  let a = fromId, b = toId;
  if (!t && (!a || !b)) { const top = trAccounts().filter((x) => x.amount >= 0.01 && (S.trProject === 'all' || x.a === S.trProject || x.b === S.trProject))[0]; if (top) { a = top.debtor; b = top.creditor; } }
  const acc = !t && a && b ? trAccOf(a, b) : null;
  const data = t || { date: todayISO(), fromId: a || '', toId: b || '', total: acc && acc.debtor === a ? acc.amount : null, notes: '' };
  const opt = (sel) => D.projects.map((p) => `<option value="${esc(p.id)}"${p.id === sel ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
  openSheet(`<form id="tp-form" data-id="${t ? esc(t.id) : ''}" autocomplete="off">${sheetHead(t ? 'Pago entre obras' : 'Registrar pago entre obras')}<div class="sheet-b">
    <p class="hint">Cuando una obra le paga a otra lo que le debe por materiales (con dinero, una transferencia o compensándolo con otra cosa), anótalo aquí: rebaja la cuenta entre las dos.</p>
    <div class="fields">
      <div class="field"><label for="tp-from">Paga (la obra que debe)</label><select id="tp-from" ${dis}><option value="">Elige la obra</option>${opt(data.fromId)}</select></div>
      <div class="field"><label for="tp-to">Recibe</label><select id="tp-to" ${dis}><option value="">Elige la obra</option>${opt(data.toId)}</select></div>
      <div class="field"><label for="tp-date">Fecha</label><input id="tp-date" type="date" value="${esc(data.date || '')}" ${dis}></div>
      <div class="field"><label for="tp-amt">Monto (RD$)</label><input id="tp-amt" class="mono" inputmode="decimal" maxlength="18" value="${esc(amountInput(data.total))}" ${dis}></div>
      <div class="field full"><label for="tp-note">Cómo se pagó</label><input id="tp-note" maxlength="200" placeholder="Transferencia, cheque, compensado con…" value="${esc(data.notes || '')}" ${dis}></div>
    </div>
    <p class="usage" id="tp-msg"></p>
    ${t && edit ? `<div><button type="button" class="btn danger sm" data-act="tr-del" data-id="${esc(t.id)}">${ICON.trash} Eliminar este pago</button></div>` : ''}
  </div><div class="sheet-f">${edit ? '<button type="submit" class="btn primary block">Guardar</button>' : ''}</div></form>`, { type: 'tp', id: t ? t.id : null });
  tpRefresh();
}
function tpRefresh() {
  const el = $('#tp-msg');
  if (!el) return;
  const a = $('#tp-from').value, b = $('#tp-to').value, amt = parseAmount($('#tp-amt').value);
  if (!a || !b || a === b) { el.textContent = 'Elige la obra que paga y la que recibe.'; return; }
  const id = $('#tp-form').dataset.id;
  const acc = trAccOf(a, b, S.traslados.filter((x) => x.id !== id));
  const owed = acc ? (acc.debtor === a ? acc.amount : -acc.amount) : 0;
  const now = owed > 0.004 ? `Ahora ${trProj(a)} le debe ${money(owed)} a ${trProj(b)}.` : owed < -0.004 ? `Ahora ${trProj(b)} le debe ${money(-owed)} a ${trProj(a)}.` : `Ahora ${trProj(a)} y ${trProj(b)} están a mano.`;
  const after = isNum(amt) && amt > 0 ? round2(owed - amt) : null;
  const then = after == null ? '' : after > 0.004 ? ` Con este pago, ${trProj(a)} queda debiendo ${money(after)}.` : after < -0.004 ? ` Ojo: con este pago, ${trProj(b)} quedaría debiéndole ${money(-after)} a ${trProj(a)}.` : ' Con este pago quedan a mano.';
  el.textContent = now + then;
}
async function saveTrPago() {
  const f = $('#tp-form');
  if (!f) return;
  const id = f.dataset.id;
  const prev = id ? S.traslados.find((x) => x.id === id) : null;
  const fromId = $('#tp-from').value, toId = $('#tp-to').value, amt = parseAmount($('#tp-amt').value);
  if (!fromId || !toId) { toast('Elige la obra que paga y la que recibe.'); return; }
  if (fromId === toId) { toast('La obra que paga y la que recibe tienen que ser distintas.'); return; }
  if (!isNum(amt) || amt <= 0) { toast('Escribe el monto solo con números.'); $('#tp-amt').focus(); return; }
  const date = $('#tp-date').value;
  const data = { kind: 'pago', date: ymd(date) ? date : todayISO(), fromId, toId, total: round2(amt), notes: $('#tp-note').value.trim().slice(0, 200), updatedAt: new Date().toISOString() };
  const ok = await write(async () => {
    if (prev) await db.doc('traslados/' + id).update(data);
    else await db.collection('traslados').doc().set({ ...data, createdAt: new Date().toISOString(), by: whoAmI() });
  }, 'Pago entre obras guardado');
  if (ok) closeSheet();
}

// La cuenta entre dos obras, movimiento por movimiento.
function openTrAccount(a, b) {
  const x = trAccOf(a, b);
  const na = trProj(a), nb = trProj(b);
  let bal = 0;
  const rows = (x ? x.moves : []).map((t) => {
    const s = t.fromId === a ? 1 : -1;
    bal = round2(bal + s * t.total);
    const what = isTrPago(t) ? `Pago: ${trProj(t.fromId)} le pagó a ${trProj(t.toId)}` : `${trNo(t)}: materiales de ${trProj(t.fromId)} para ${trProj(t.toId)}`;
    const saldo = Math.abs(bal) < 0.005 ? 'A mano' : money(Math.abs(bal)) + ' a favor de ' + (bal > 0 ? na : nb);
    // En el teléfono, cada movimiento en su renglón; en la computadora, en tabla.
    if (!wide()) return `<div class="tr-mv"><div class="tr-mv-top"><span>${esc(fmtDate(t.date) || '—')}</span><b class="mono">${esc(money(t.total))}</b></div><button type="button" class="link" data-act="tr-open" data-id="${esc(t.id)}">${esc(what)}</button><small>A favor de ${esc(s > 0 ? na : nb)} · queda ${esc(saldo === 'A mano' ? 'a mano' : saldo)}</small></div>`;
    return `<tr><td>${esc(fmtDate(t.date) || '—')}</td><td><button type="button" class="link" data-act="tr-open" data-id="${esc(t.id)}">${esc(what)}</button></td><td class="num">${s > 0 ? esc(money(t.total)) : ''}</td><td class="num">${s < 0 ? esc(money(t.total)) : ''}</td><td class="num">${esc(saldo)}</td></tr>`;
  }).join('');
  const result = x && x.amount >= 0.01 ? `<p class="tr-result"><b>${esc(trProj(x.debtor))}</b> le debe <b class="mono">${esc(money(x.amount))}</b> a <b>${esc(trProj(x.creditor))}</b></p>` : `<p class="tr-result">${esc(na)} y ${esc(nb)} están a mano.</p>`;
  openSheet(`${sheetHead('Cuenta entre obras')}<div class="sheet-b">
    <p class="hint">Cada obra queda con a su favor lo que entrega: los materiales que le da a la otra y lo que le paga.</p>
    <div class="card"><h2>${esc(na)} y ${esc(nb)}</h2>${result}
    ${rows && !wide() ? `<div class="tr-mvs">${rows}</div>` : rows ? `<div class="table-wrap"><table class="sum"><thead><tr><th>Fecha</th><th>Movimiento</th><th class="num">A favor de ${esc(na)}</th><th class="num">A favor de ${esc(nb)}</th><th class="num">Saldo</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}</div>
  </div><div class="sheet-f">${canEdit() && x && x.amount >= 0.01 ? `<button type="button" class="btn primary" data-act="tr-pay" data-from="${esc(x.debtor)}" data-to="${esc(x.creditor)}">Registrar pago</button>` : ''}<button type="button" class="btn" data-act="sheet-close">Cerrar</button></div>`, { type: 'tr-acc', id: a + '|' + b });
}
// En la ficha de la obra: lo que recibió y dio, y cómo está con las demás.
function trProjBoxHTML(pid) {
  if (!S.traslados.some((t) => t.fromId === pid || t.toId === pid)) return '';
  const { inn, out } = trOfProject(pid);
  const lines = trAccounts().filter((x) => x.amount >= 0.01 && (x.a === pid || x.b === pid)).map((x) => (x.creditor === pid ? `${trProj(x.debtor)} le debe ${money(x.amount)} a esta obra` : `Esta obra le debe ${money(x.amount)} a ${trProj(x.creditor)}`));
  return `<div class="card"><h2>Traslados de materiales</h2><p class="usage">Recibió de otras obras ${esc(money(inn))} · dio a otras obras ${esc(money(out))}</p>${lines.length ? `<ul class="tr-lines">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '<p class="hint">Está a mano con las demás obras.</p>'}<button type="button" class="btn sm" data-act="tr-go-proj" data-id="${esc(pid)}">Ver sus traslados ${ICON.right}</button></div>`;
}

// PDF de la hoja de traslado (carta), para firmar.
async function buildTrPdf(t) {
  const { PDFDocument, StandardFonts, rgb } = await pdflib();
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(pdfSafe('Traslado de materiales ' + trNo(t)));
  doc.setCreator(PDF_CREATOR);
  const st = S.settings || {};
  const W = 612, H = 792, X0 = 38, X1 = 574;
  const NAVY = rgb(0.137, 0.255, 0.353), INK = rgb(0.1, 0.11, 0.13), VAL = rgb(0.04, 0.1, 0.3), GREY = rgb(0.42, 0.45, 0.5);
  const GRID = rgb(0.62, 0.67, 0.74), WHITE = rgb(1, 1, 1), BAND = rgb(0.93, 0.95, 0.97);
  const logo = await docLogo(doc);
  const items = (t.items || []).filter((x) => x && (x.desc || (x.qty !== '' && x.qty != null)));
  const per = 14;
  const nPages = Math.max(1, Math.ceil(items.length / per));
  const yy = (top) => H - top;
  const fitT = (s, f, size, w) => { let x = pdfSafe(s); if (f.widthOfTextAtSize(x, size) <= w) return x; while (x.length > 1 && f.widthOfTextAtSize(x + '…', size) > w) x = x.slice(0, -1); return x + '…'; };
  const from = trProj(t.fromId), to = trProj(t.toId), total = trTotal(items), np = trNoPrice(items);
  for (let pg = 0; pg < nPages; pg++) {
    const p = doc.addPage([W, H]);
    const text = (s, x, top, size, f = font, color = INK) => p.drawText(pdfSafe(s), { x, y: yy(top), size, font: f, color });
    const center = (s, cx, top, size, f = font, color = INK) => { const v = pdfSafe(s); p.drawText(v, { x: cx - f.widthOfTextAtSize(v, size) / 2, y: yy(top), size, font: f, color }); };
    const right = (s, xr, top, size, f = font, color = INK) => { const v = pdfSafe(s); p.drawText(v, { x: xr - f.widthOfTextAtSize(v, size), y: yy(top), size, font: f, color }); };
    const hline = (a, b, top, th = 0.6, color = GRID) => p.drawLine({ start: { x: a, y: yy(top) }, end: { x: b, y: yy(top) }, thickness: th, color });
    drawLogo(p, logo, X0, yy(20), 76, 40);
    if (st.company) center(st.company.toUpperCase(), W / 2, 48, 13.5, bold, NAVY);
    if (companyLine(st)) center(fitT(companyLine(st), font, 7.5, 330), W / 2, 59, 7.5, font, GREY);
    center('TRASLADO DE MATERIALES ENTRE OBRAS', W / 2, st.company ? 73 : 54, 10.5, bold, INK);
    const field = (label, value, x, top, xEnd) => {
      text(label, x, top, 9, font, INK);
      const lx = x + font.widthOfTextAtSize(pdfSafe(label), 9) + 4;
      hline(lx, xEnd, top + 2, 0.6, INK);
      if (value) text(fitT(value, bold, 9.5, xEnd - lx - 4), lx + 2, top - 1, 9.5, bold, VAL);
    };
    [['No. de traslado:', trNo(t), 'Fecha:', fmtDmy(t.date)], ['Sale de (obra):', from, 'Va para (obra):', to], ['Lo pidió:', t.requestedBy || '', 'Lo autorizó:', t.authorizedBy || '']].forEach(([l1, v1, l2, v2], k) => {
      const top = 104 + 26 * k;
      field(l1, v1, 44, top, 300);
      field(l2, v2, 322, top, X1 - 2);
    });
    const tTop = 184, hH = 22, rH = 24, cols = [X0, 60, 112, 160, 384, 446, 512, X1];
    const bodyTop = tTop + hH, bottom = bodyTop + rH * per;
    p.drawRectangle({ x: X0, y: yy(bodyTop), width: X1 - X0, height: hH, color: NAVY });
    [['No.', 0], ['Cantidad', 1], ['Unidad', 2]].forEach(([l, k]) => center(l, (cols[k] + cols[k + 1]) / 2, tTop + 14.5, 8.5, bold, WHITE));
    text('Material / descripción', cols[3] + 6, tTop + 14.5, 8.5, bold, WHITE);
    right('Precio', cols[5] - 6, tTop + 14.5, 8.5, bold, WHITE);
    right('Total', cols[6] - 6, tTop + 14.5, 8.5, bold, WHITE);
    center('Recibido', (cols[6] + cols[7]) / 2, tTop + 14.5, 8.5, bold, WHITE);
    for (let r = 0; r < per; r++) {
      const top = bodyTop + rH * r, n = pg * per + r, it = items[n];
      if (r % 2) p.drawRectangle({ x: X0, y: yy(top + rH), width: X1 - X0, height: rH, color: BAND });
      center(String(n + 1), (cols[0] + cols[1]) / 2, top + 15.5, 8.5, font, GREY);
      if (!it) continue;
      if (it.qty !== '' && it.qty != null) center(fitT(fmtQty(it.qty), bold, 9.5, cols[2] - cols[1] - 6), (cols[1] + cols[2]) / 2, top + 15.5, 9.5, bold, VAL);
      if (it.unit) center(fitT(it.unit, font, 9, cols[3] - cols[2] - 6), (cols[2] + cols[3]) / 2, top + 15.5, 9, font, VAL);
      const lines = wrapText(it.desc || '', font, 9, cols[4] - cols[3] - 10);
      if (lines.length <= 1) text(lines[0] || '', cols[3] + 6, top + 15.5, 9, font, VAL);
      else { text(lines[0], cols[3] + 6, top + 10.5, 8.5, font, VAL); text(fitT(lines.slice(1).join(' '), font, 8.5, cols[4] - cols[3] - 10), cols[3] + 6, top + 20.5, 8.5, font, VAL); }
      if (isNum(it.price)) right(fitT(money(it.price), font, 8.5, cols[5] - cols[4] - 8), cols[5] - 6, top + 15.5, 8.5, font, VAL);
      const ln = trLine(it);
      right(ln == null ? 'sin precio' : fitT(money(ln), bold, 8.5, cols[6] - cols[5] - 8), cols[6] - 6, top + 15.5, ln == null ? 7.5 : 8.5, ln == null ? font : bold, ln == null ? GREY : VAL);
      const rq = trRecvQty(t, (t.items || []).indexOf(it));
      if (rq != null) center(fitT(fmtQty(rq), bold, 9.5, cols[7] - cols[6] - 6), (cols[6] + cols[7]) / 2, top + 15.5, 9.5, bold, isNum(it.qty) && Math.abs(it.qty - rq) >= 0.0005 ? rgb(0.75, 0.15, 0.12) : VAL);
    }
    p.drawRectangle({ x: X0, y: yy(bottom), width: X1 - X0, height: bottom - tTop, borderColor: GRID, borderWidth: 0.8 });
    for (const cx of cols.slice(1, -1)) p.drawLine({ start: { x: cx, y: yy(tTop) }, end: { x: cx, y: yy(bottom) }, thickness: 0.5, color: GRID });
    if (pg < nPages - 1) continue;
    const yT = bottom + 18;
    const got = t.received ? trEffTotal({ ...t, items: t.items || [] }) : null, short = t.received ? trShortValue(t) : 0;
    right(got == null ? 'TOTAL DEL TRASLADO:' : 'TOTAL QUE SALIÓ:', cols[4] - 6, yT, 9.5, bold, INK);
    right(money(total), cols[6] - 6, yT, 10, bold, VAL);
    const sentence = !total
      ? `Estos materiales no tienen precio: no cambian la cuenta entre ${from} y ${to}.`
      : got == null
        ? `${from} entrega estos materiales a ${to} por ${money(total)}. Ese monto queda a favor de ${from} en la cuenta entre las dos obras.${np ? ` ${plural(np, 'material', 'materiales')} sin precio no se ${np === 1 ? 'sumó' : 'sumaron'}.` : ''}`
        : `Salieron materiales por ${money(total)} y llegaron por ${money(got)}${short ? ` (faltaron ${money(short)})` : ''}. A ${to} se le cuenta lo que llegó: ${money(got)} quedan a favor de ${from} en la cuenta entre las dos obras.`;
    wrapText(sentence, font, 9, X1 - X0 - 12).slice(0, 3).forEach((ln, k) => text(ln, 44, yT + 20 + 12 * k, 9, font, INK));
    const nLabel = 'Notas:';
    text(nLabel, 44, yT + 66, 9, bold, INK);
    const nx = 44 + bold.widthOfTextAtSize(nLabel, 9) + 4;
    hline(nx, X1 - 2, yT + 68, 0.6, INK);
    const notes = wrapText(t.notes || '', font, 9, X1 - nx - 6);
    if (notes[0]) text(notes[0], nx + 2, yT + 65, 9, font, VAL);
    if (notes.length > 1) { hline(44, X1 - 2, yT + 82, 0.6, INK); text(fitT(notes.slice(1).join(' '), font, 9, X1 - 50), 46, yT + 79, 9, font, VAL); }
    text(`Salida: ${t.outPhotoAt ? trWhenTxt(t.outPhotoAt) : 'fecha ______  hora ______'}`, 44, 666, 9, font, INK);
    text(`Llegada: ${t.received && t.received.at ? trWhenTxt(t.received.at) : 'fecha ______  hora ______'}`, 322, 666, 9, font, INK);
    text('Quien recibe: cuente lo que llegó, escríbalo en la columna «Recibido» y firme. Si falta algo, anótelo en Notas.', 44, 681, 8, font, GREY);
    const sigs = [['Lo entregó', t.deliveredBy, 'en ' + from], ['Se lo llevó', t.carriedBy, t.vehicle ? 'Vehículo: ' + t.vehicle : ''], ['Lo recibió', t.receivedBy, 'en ' + to], ['Lo autorizó', t.authorizedBy, '']];
    const gap = 16, sw = (X1 - X0 - gap * 3) / 4;
    sigs.forEach(([lbl, name, sub], k) => {
      const a = X0 + k * (sw + gap), b = a + sw, cx = (a + b) / 2;
      hline(a, b, 716, 0.8, INK);
      center(lbl, cx, 728, 9, bold, INK);
      if (name) center(fitT(name, font, 8.5, sw), cx, 740, 8.5, font, VAL);
      if (sub) center(fitT(sub, font, 7.5, sw), cx, name ? 751 : 740, 7.5, font, GREY);
    });
  }
  stampPages(doc, font, rgb, 'Traslado de materiales ' + trNo(t), { x: X0, y: 16 });
  return doc.save();
}

// Excel: las cuentas entre obras, cada material trasladado y los pagos.
function trWorkbook(list, title) {
  const { XS, sheetXml, buildXlsx, excelDate } = FILES;
  const st = S.settings || {};
  const Dt = (s) => { const d = excelDate(String(s || '').slice(0, 10)); return d == null ? { v: '' } : { v: d, s: XS.date }; };
  const top = (name) => [[{ v: st.company || 'Traslados de materiales', s: XS.title }], [{ v: name, s: XS.bold }], [{ v: 'Generado el ' + fmtDate(todayISO()), s: XS.muted }], []];
  const ac = top(title);
  ac.push(['Obra que debe', 'Le debe a', 'Monto', 'Movimientos', 'Último'].map((v, j) => ({ v, s: j < 2 ? XS.head : XS.headR })));
  const accs = trAccounts(list).filter((x) => x.amount >= 0.01);
  for (const x of accs) ac.push([{ v: trProj(x.debtor) }, { v: trProj(x.creditor) }, { v: x.amount, s: XS.money }, { v: x.moves.length, s: XS.int }, Dt(x.last)]);
  if (!accs.length) ac.push([{ v: 'Las obras están a mano.' }]);
  ac.push([]);
  ac.push(['Obra', 'Recibió en materiales', 'Dio en materiales', 'Diferencia'].map((v, j) => ({ v, s: j ? XS.headR : XS.head })));
  for (const pid of [...new Set(list.flatMap((t) => [t.fromId, t.toId]))].filter(Boolean)) {
    let inn = 0, out = 0;
    for (const t of list) if (!isTrPago(t) && isNum(t.total)) { if (t.toId === pid) inn += t.total; if (t.fromId === pid) out += t.total; }
    ac.push([{ v: trProj(pid) }, { v: round2(inn), s: XS.money }, { v: round2(out), s: XS.money }, { v: round2(inn - out), s: XS.money }]);
  }
  const mats = list.filter((t) => !isTrPago(t)).sort((a, b) => trWhen(a).localeCompare(trWhen(b)));
  const tr = top('Materiales trasladados');
  const heads = ['Fecha', 'No.', 'Sale de', 'Va para', 'Cantidad', 'Unidad', 'Material', 'Precio', 'Total', 'De dónde salió el precio', 'Llegó', 'Estado', 'Lo pidió', 'Lo autorizó', 'Lo entregó', 'Se lo llevó', 'Vehículo', 'Lo recibió', 'Hoja firmada', 'Notas'];
  tr.push(heads.map((v, j) => ({ v, s: j === 4 || j === 7 || j === 8 || j === 10 ? XS.headR : XS.head })));
  let sum = 0;
  for (const t of mats) for (const [k, it] of (t.items || []).entries()) {
    const ln = trLine(it);
    if (ln) sum = round2(sum + ln);
    tr.push([Dt(t.date), { v: trNo(t) }, { v: trProj(t.fromId) }, { v: trProj(t.toId) }, isNum(it.qty) ? { v: it.qty } : { v: String(it.qty == null ? '' : it.qty) }, { v: it.unit || '' }, { v: it.desc || '' }, isNum(it.price) ? { v: it.price, s: XS.money } : { v: '' }, ln == null ? { v: '' } : { v: ln, s: XS.money }, { v: trPriceSrc(it) }, trRecvQty(t, k) == null ? { v: '' } : { v: trRecvQty(t, k) }, { v: TR_ST[trState(t)][1] }, { v: t.requestedBy || '' }, { v: t.authorizedBy || '' }, { v: t.deliveredBy || '' }, { v: t.carriedBy || '' }, { v: t.vehicle || '' }, { v: t.receivedBy || '' }, { v: trSigned(t) ? 'Sí' : 'No' }, { v: t.notes || '' }]);
  }
  tr.push([{ v: 'Total', s: XS.totLabel }, ...Array(7).fill(0).map(() => ({ v: '', s: XS.totBlank })), { v: sum, s: XS.totMoney }]);
  const pg = top('Pagos entre obras');
  pg.push(['Fecha', 'Pagó', 'Le pagó a', 'Monto', 'Cómo se pagó'].map((v, j) => ({ v, s: j === 3 ? XS.headR : XS.head })));
  for (const t of list.filter(isTrPago).sort((a, b) => trWhen(a).localeCompare(trWhen(b)))) pg.push([Dt(t.date), { v: trProj(t.fromId) }, { v: trProj(t.toId) }, { v: t.total, s: XS.money }, { v: t.notes || '' }]);
  const footer = `&L${(st.company || 'Traslados').replace(/&/g, '&&')}&C${title.replace(/&/g, '&&')}&RPágina &P de &N`;
  return buildXlsx([
    { name: 'Cuentas', xml: sheetXml(ac, { widths: [28, 28, 16, 14, 13], selected: true, footer }) },
    { name: 'Materiales', xml: sheetXml(tr, { widths: [11, 9, 20, 20, 9, 9, 34, 12, 13, 20, 9, 14, 16, 16, 16, 16, 12, 16, 11, 30], freeze: 5, landscape: true, footer }) },
    { name: 'Pagos', xml: sheetXml(pg, { widths: [11, 24, 24, 14, 34], footer }) },
  ], { title, creator: st.preparedBy || 'Facturas de Proyectos', names: [] });
}
function trExcel() {
  const list = S.trProject === 'all' ? S.traslados : S.traslados.filter((t) => t.fromId === S.trProject || t.toId === S.trProject);
  const title = 'Traslados de materiales' + (S.trProject === 'all' ? '' : ' - ' + trProj(S.trProject));
  try { deliverFile(trWorkbook(list, title), fileSafe(title + ' ' + todayISO()) + '.xlsx'); } catch (e) { console.error(e); toast('No se pudo preparar el Excel.'); }
}

/* ---------- apartado de conduces ---------- */
const COND_SEGS = [['esperando', 'Sin factura'], ['confactura', 'Con factura'], ['equipos', 'Equipos'], ['todos', 'Todos']];
const condSupKey = (c) => (c.rnc && RD.normRnc(c.rnc) ? 'r:' + RD.normRnc(c.rnc) : 'n:' + norm(c.supplier || ''));
const condWhen = (c) => String(c.date || '') + '|' + String(c.createdAt || '');
/* ---------- precios de los conduces (transporte de material) ---------- */
// Los conduces que esperan factura y no tienen precio. Se juntan por proveedor y material (sin contar los metros:
// «Relleno 5 MT» y «Relleno 10 m³» son el mismo material). El precio del metro cúbico sale de los que ya tienen precio
// (todo el dinero entre todos los metros) y a cada uno se le pone ese precio por sus metros.
// Los proveedores que no llevan precio en el conduce (por ejemplo, una ferretería) se pueden quitar de aquí.
const M3_RE = /(\d+(?:[.,]\d+)?)\s*(?:metros?\s*c[uú]bicos?|metros?|mts|mt|mc|m\s*3|m³|m)(?![a-záéíóúñ])/i;
const condTrips = (c) => (isNum(c.trips) && c.trips > 0 ? c.trips : 1);
const m3Num = (x) => Number(String(x).replace(',', '.'));
// Los metros del conduce: los de «Cantidad» o, si no, los del material por sus viajes.
function condM3(c) {
  const q = M3_RE.exec(String(c.qty || ''));
  if (q && m3Num(q[1]) > 0) return m3Num(q[1]);
  const m = M3_RE.exec(String(c.material || ''));
  return m && m3Num(m[1]) > 0 ? round2(m3Num(m[1]) * condTrips(c)) : null;
}
const condMatKey = (m) => norm(m).replace(/\b\d+(?: \d+)?\s*(metros? cubicos?|metros?|mts|mt|mc|m3|m)?\b/g, ' ').replace(/\b(metros? cubicos?|mts|mt|mc|m3)\b/g, ' ').replace(/\s+/g, ' ').trim();
const condNoPrice = () => new Set((S.condCfg && S.condCfg.noPrice) || []);
function condPriceGroups(D) {
  const hide = condNoPrice(), m = new Map();
  for (const c of D.conduces) {
    if (c.ai === 'pending' || c.equipo || !supIsTransport(c.supplier) || hide.has(condSupKey(c)) || !condMatKey(c.material)) continue;
    const k = condSupKey(c) + '|' + condMatKey(c.material) + '|' + normCur(c.currency);
    if (!m.has(k)) m.set(k, { key: k, sup: condSupKey(c), supplier: c.supplier || 'Proveedor sin nombre', material: String(c.material || '').replace(M3_RE, '').replace(/\s+/g, ' ').trim() || c.material, priced: [], missing: [] });
    const g = m.get(k);
    if (isNum(c.total) && c.total > 0) { if (condM3(c)) g.priced.push(c); } else if (!c.invoiceId) g.missing.push(c);
  }
  return [...m.values()].filter((g) => g.missing.length).map((g) => {
    const money0 = g.priced.reduce((t, c) => t + c.total, 0), m3 = g.priced.reduce((t, c) => t + condM3(c), 0);
    return { ...g, price: m3 > 0 ? round2(money0 / m3) : null, m3, noM3: g.missing.filter((c) => !condM3(c)) };
  }).sort((a, b) => a.supplier.localeCompare(b.supplier) || b.missing.length - a.missing.length);
}
function condPriceHTML(D) {
  if (!canEdit()) return '';
  const gs = condPriceGroups(D), hidden = [...condNoPrice()];
  if (!gs.length && !hidden.length) return '';
  const names = new Map(D.conduces.map((c) => [condSupKey(c), c.supplier || 'Proveedor sin nombre']));
  const n = gs.reduce((t, g) => t + g.missing.length, 0);
  const rows = gs.map((g) => {
    const cur = g.missing[0].currency, nums = g.missing.slice().sort(condSort).map((c) => c.number || 's/n').join(', ');
    const info = g.price != null ? `${money(g.price, cur)} el m³ (de ${plural(g.priced.length, 'conduce', 'conduces')}, ${fmtQty(round2(g.m3))} m³)` : 'ninguno tiene precio';
    return `<div class="cp-g"><div class="cp-txt"><b>${esc(g.material)}</b> <small>${esc(g.supplier)} · ${esc(plural(g.missing.length, 'sin precio', 'sin precio'))} (${esc(nums)}) · ${esc(info)}${g.noM3.length ? ` · ${esc(plural(g.noM3.length, 'no dice', 'no dicen'))} los metros` : ''}</small></div><div class="cp-act"><input class="mono" inputmode="decimal" maxlength="14" aria-label="Precio por metro cúbico" placeholder="RD$/m³" value="${g.price != null ? esc(amountInput(g.price)) : ''}"><button type="button" class="btn sm primary" data-act="cp-apply" data-k="${esc(g.key)}">Poner</button><button type="button" class="link cp-no" data-act="cp-hide" data-k="${esc(g.sup)}" title="Este proveedor no lleva precio en el conduce">No lleva</button></div></div>`;
  }).join('');
  const hid = hidden.length ? `<p class="usage cp-hid">No llevan precio: ${hidden.map((k) => `${esc(names.get(k) || k)} <button type="button" class="link" data-act="cp-show" data-k="${esc(k)}">mostrar</button>`).join(' · ')}</p>` : '';
  return `<details class="card cp-card" id="cp-card"${S.cpOpen ? ' open' : ''}><summary><b>Conduces sin precio</b> <span class="n">${n}</span><small>${esc(gs.slice(0, 3).map((g) => g.material).join(', '))}${gs.length > 3 ? '…' : ''}</small></summary><p class="hint">Transporte de material, de los conduces que esperan factura. Precio por m³ de los iguales que ya lo tienen; a cada uno se le pone por sus metros.</p>${rows}${hid}</details>`;
}
async function applyCondPrice(key, btn) {
  const D = derive(), g = condPriceGroups(D).find((x) => x.key === key);
  if (!g) return;
  const inp = btn.closest('.cp-g').querySelector('input'), price = parseAmount(inp.value.trim());
  if (price == null || price <= 0 || price >= 1e9) { toast('Escribe el precio del metro cúbico solo con números.'); inp.focus(); return; }
  const list = g.missing.filter((c) => condM3(c));
  if (!list.length) { toast('Esos conduces no dicen cuántos metros son. Ábrelos y escribe la cantidad (ej. 5 m³).'); return; }
  const before = list.map((c) => [c.id, { total: c.total ?? null, priceFrom: c.priceFrom || '', priceM3: c.priceM3 ?? null }]);
  const ok = await write(async () => { for (const c of list) await db.doc('conduces/' + c.id).update({ total: round2(price * condM3(c)), priceM3: round2(price), priceFrom: g.price != null && round2(price) === g.price ? 'igual' : 'mano' }); });
  if (!ok) return;
  scheduleLink();
  const skip = g.missing.length - list.length;
  toastAct(`Precio puesto a ${plural(list.length, 'conduce', 'conduces')}${skip ? ` (${skip} sin metros)` : ''}`, 'Deshacer', () => write(async () => { for (const [id, v] of before) await db.doc('conduces/' + id).update(v); }, 'Precios quitados'));
}
function setCondNoPrice(key, on) {
  const set = condNoPrice();
  if (on) set.add(key); else set.delete(key);
  const data = { ...(S.condCfg || {}), noPrice: [...set], updatedAt: new Date().toISOString() };
  write(() => db.doc('settings/conduces').set(data), on ? 'Listo: ese proveedor no sale aquí' : 'Vuelve a salir aquí').then((ok) => { if (ok) { S.condCfg = data; renderAll(); } });
}
function renderConduces(D) {
  const el = $('#c-list');
  if (S.condProject !== 'all' && S.condProject !== 'none' && !D.projById.has(S.condProject) && S.got.projects) S.condProject = 'all';
  const inProj = (c) => S.condProject === 'all' || (S.condProject === 'none' ? !c.projectId : c.projectId === S.condProject);
  const base = D.conduces.filter(inProj);
  const counts = { esperando: base.filter((c) => !c.equipo && !c.invoiceId).length, confactura: base.filter((c) => !c.equipo && c.invoiceId).length, equipos: base.filter((c) => c.equipo).length, todos: base.length };
  $('#c-seg').innerHTML = COND_SEGS.map(([k, label]) => `<button type="button" data-act="cfilter" data-f="${k}" aria-pressed="${S.condFilter === k}"><span>${label}</span><span class="n">${counts[k]}</span></button>`).join('');
  const ch = $('#c-chips');
  const withC = D.projects.filter((p) => D.conduces.some((c) => c.projectId === p.id) || S.condProject === p.id);
  const noneN = D.conduces.filter((c) => !c.projectId).length;
  if (D.conduces.length && withC.length + (noneN ? 1 : 0) > 1) {
    ch.hidden = false;
    const chips = [`<button type="button" class="chip" data-act="cprojf" data-p="all" aria-pressed="${S.condProject === 'all'}"><span>Todos los proyectos</span></button>`];
    for (const p of withC) chips.push(`<button type="button" class="chip" data-act="cprojf" data-p="${esc(p.id)}" aria-pressed="${S.condProject === p.id}"><i class="dot" style="--c:${p.color}"></i><span>${esc(p.name)}</span></button>`);
    if (noneN || S.condProject === 'none') chips.push(`<button type="button" class="chip" data-act="cprojf" data-p="none" aria-pressed="${S.condProject === 'none'}"><i class="dot ring"></i><span>Sin proyecto</span></button>`);
    ch.innerHTML = chips.join('');
  } else { ch.hidden = true; ch.innerHTML = ''; }
  const cpBox = $('#c-price');
  if (cpBox) { const html = S.got.conduces ? condPriceHTML(D) : ''; if (cpBox.dataset.sig !== html) { const typing = cpBox.contains(document.activeElement) && document.activeElement.tagName === 'INPUT'; if (!typing) { cpBox.dataset.sig = html; cpBox.innerHTML = html; } } }
  const sum = $('#c-sum');
  if (!S.got.conduces) { el.innerHTML = S.dbState === 'absent' ? '' : '<p class="loading">Cargando conduces…</p>'; sum.innerHTML = ''; return; }
  if (!D.conduces.length) {
    sum.innerHTML = '';
    el.innerHTML = `<div class="empty"><h2>Aquí van los conduces</h2><ol><li>Cuando te entreguen un conduce (la nota de entrega del material), toca <b>Agregar conduces</b> y tómale una foto. Con la clave de API se lee solo.</li><li>Queda esperando su factura. Cuando llegue la factura, se le adjunta solo si la factura menciona su número, si el monto coincide o si los conduces de ese proveedor suman lo mismo que la factura. Si no, en la factura los marcas y se adjuntan.</li></ol></div>`;
    return;
  }
  const invById = new Map(D.invoices.map((i) => [i.id, i]));
  const q = norm(S.condSearch || '');
  let list = base.filter((c) => S.condFilter === 'todos' || (S.condFilter === 'equipos' ? c.equipo : !c.equipo && (S.condFilter === 'esperando' ? !c.invoiceId : !!c.invoiceId)));
  if (q) list = list.filter((c) => { const inv = invById.get(c.invoiceId), p = D.projById.get(c.projectId); return norm([c.number, c.supplier, c.material, c.qty, p && p.name, inv && inv.supplier, inv && inv.number, c.order && orderNo(c.order), fmtDate(c.date)].filter(Boolean).join(' ')).includes(q); });
  list.sort((a, b) => condWhen(b).localeCompare(condWhen(a)));
  sum.innerHTML = list.length ? `<span>${plural(list.length, 'conduce', 'conduces')} · <b class="mono">${esc(totalStr(list, 'total'))}</b></span>` : '';
  if (!list.length) { el.innerHTML = `<div class="empty"><p>${q ? 'Nada coincide con tu búsqueda.' : S.condFilter === 'esperando' ? 'No hay conduces esperando factura.' : S.condFilter === 'confactura' ? 'Todavía no hay conduces con su factura.' : S.condFilter === 'equipos' ? 'No hay equipos. Los conduces de andamios, puntales y otros equipos (alquilados o no) salen aquí solos, o márcalos como «Equipo» al abrir el conduce.' : 'No hay conduces.'}</p></div>`; return; }
  const key = 'conds-' + S.condFilter, LIM = 60;
  const all = list.length;
  if (all > LIM && !S.showAll.has(key)) list = list.slice(0, LIM);
  // Por proveedor, con lo que suman: así se compara con la factura cuando llegue.
  const groups = new Map();
  for (const c of list) { const k = condSupKey(c); if (!groups.has(k)) groups.set(k, { name: c.supplier || 'Proveedor sin nombre', items: [] }); groups.get(k).items.push(c); }
  const more = (c) => {
    const p = S.condProject === 'all' && c.projectId ? D.projById.get(c.projectId) : null;
    const inv = c.invoiceId ? invById.get(c.invoiceId) : null;
    return [p ? p.name : '', c.equipo ? 'Equipo, ' + equipLine(c) : '', c.order ? 'Orden ' + orderNo(c.order) : '', inv ? 'Factura ' + (inv.number ? RD.normNcf(inv.number) : inv.supplier || 'sin NCF') : S.condFilter === 'todos' || S.condFilter === 'equipos' ? 'sin factura' : ''].filter(Boolean).join(' · ');
  };
  const eq = S.condFilter === 'equipos';
  el.innerHTML = (S.condFilter === 'esperando' ? '<p class="hint c-hint">Cuando llegue la factura, se le adjuntan solos si la factura menciona sus números o si suman lo mismo que la factura. Si no, ábrela y marca los que son.</p>' : eq ? '<p class="hint c-hint">Equipos y alquileres (andamios, puntales…): van aparte de los materiales y no necesitan orden de compra ni precio en el conduce. Mientras no se devuelvan, cuentan los días en la obra (para revisar la factura del alquiler); cuando los recojan, abre el conduce y pon «Se devolvió el».</p>' : '')
    + [...groups.values()].map((g) => `<section class="group"><h2 class="group-h"><span class="gname">${esc(g.name)}</span><span class="gmeta">${esc(eq ? [plural(g.items.length, 'conduce', 'conduces'), (() => { const n = g.items.filter((c) => !ymd(c.returnedAt)).length; return n ? `${n} en la obra` : 'todo devuelto'; })()].join(' · ') : `${g.items.length} · ${totalStr(g.items, 'total')}`)}</span></h2>${wide() && !eq ? condTableHTML(g.items, D, invById) : `<div class="cond-list">${g.items.map((c) => condRowHTML(c, false, more(c))).join('')}</div>`}</section>`).join('')
    + (all > list.length ? `<button type="button" class="btn sm more" data-act="more" data-k="${esc(key)}">Ver ${all - list.length} más</button>` : '');
}

function renderProyectos(D) {
  $('#proj-add').hidden = !canEdit();
  const sb = $('#sup-bar');
  const nDigi = S.got.envios ? pendingDigi(D).length : 0;
  if (sb) sb.innerHTML = `<button type="button" class="btn sm" data-act="sups">Proveedores (${S.suppliers.length})</button><button type="button" class="btn sm" data-act="digi-open">Digitadora${nDigi ? ` (${nDigi} por mandar)` : ''}</button>`;
  const el = $('#p-list');
  if (!S.got.projects) { el.innerHTML = S.dbState === 'absent' ? '' : '<p class="loading">Cargando proyectos…</p>'; return; }
  const rows = D.projects.map((p) => {
    const invs = D.invoices.filter((i) => i.projectId === p.id);
    const pend = invs.filter((i) => i.status === 'pendiente'), tram = invs.filter((i) => GROUP_OF[i.status] === 'tramite'), paid = invs.filter((i) => i.status === 'pagada');
    const sub = [pend.length ? plural(pend.length, 'pendiente', 'pendientes') : '', tram.length ? `${tram.length} en trámite` : '', paid.length ? plural(paid.length, 'pagada', 'pagadas') : ''].filter(Boolean).join(' · ') || 'Sin facturas todavía';
    return `<button type="button" class="prow" data-act="open-proj" data-id="${esc(p.id)}"><i class="dot" style="--c:${p.color}"></i><span class="pr-mid"><b>${esc(p.name)}</b><small>${esc(sub)}</small>${isNum(p.budget) && p.budget > 0 ? (() => { const c = projCosts(p, D); const pct = Math.round((c.total / p.budget) * 100); return `<span class="b-bar sm"><i style="width:${Math.min(100, pct)}%" class="${pct > 100 ? 'over' : pct >= 85 ? 'near' : ''}"></i></span><small>${pct} % del presupuesto (${esc(money(c.total))} de ${esc(money(p.budget))})</small>`; })() : ''}</span><span class="pr-total">${pend.length ? `${esc(totalStr(pend))}<small>por pagar</small>` : ''}</span></button>`;
  });
  const none = D.invoices.filter((i) => !i.project);
  if (none.length) rows.unshift(`<button type="button" class="prow" data-act="proj-view" data-id="none"><i class="dot ring"></i><span class="pr-mid"><b>Sin proyecto</b><small>${plural(none.length, 'factura necesita', 'facturas necesitan')} que le asignes proyecto</small></span><span class="pr-total">${ICON.right}</span></button>`);
  el.innerHTML = rows.length ? rows.join('') : '<div class="empty"><p>Agrega tus proyectos aquí arriba. También puedes dejar que la app te los sugiera cuando lea tus facturas.</p></div>';
}

/* ---------- hojas (ventanas que suben desde abajo) ---------- */
function openSheet(html, data) {
  const root = $('#sheet-root');
  // Si es la misma hoja que se actualiza con datos nuevos, no se repite la animación de entrada.
  root.classList.toggle('still', !!(S.sheet && data && S.sheet.id && S.sheet.type === data.type && S.sheet.id === data.id));
  const fresh = !root.classList.contains('still'), inside = root.contains(document.activeElement);
  if (fresh && !S.sheet) lastFocus = document.activeElement;
  root.innerHTML = `<div class="scrim" data-act="sheet-close"></div><div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
  root.hidden = false;
  S.sheet = data;
  lockBody();
  const sh = root.querySelector('.sheet'), h = sh.querySelector('.sheet-h h2');
  // El lector de pantalla dice cuál hoja se abrió («Factura, diálogo»).
  if (h) { h.id = 'sheet-t'; sh.setAttribute('aria-labelledby', 'sheet-t'); }
  // El teclado y el lector de pantalla entran a la hoja, en el teléfono y en la computadora (al abrirla, y si se redibuja mientras se usa).
  if (fresh || inside) sh.focus({ preventScroll: true });
}
let lastFocus = null;
// Al cerrar la hoja, el foco vuelve a lo que la abrió.
function restoreFocus() { const el = lastFocus; lastFocus = null; focusBack(el); }
// Devuelve el foco a lo que abrió una hoja o el visor (o a su igual, si la lista se redibujó mientras tanto).
// En el teléfono no vuelve a un campo donde se escribe, porque abriría el teclado. Dice si lo devolvió.
function focusBack(el) {
  if (!el) return false;
  // En las tablas, la fila y su botón llevan lo mismo: se busca el que puede recibir el foco.
  if (!el.isConnected && el.dataset && el.dataset.act) { const q = `[data-act="${CSS.escape(el.dataset.act)}"]${el.dataset.id ? `[data-id="${CSS.escape(el.dataset.id)}"]` : ''}`; el = $('button' + q) || $('a' + q) || $(q); }
  if (!el || !el.isConnected || (!wide() && isTextField(el))) return false;
  try { el.focus({ preventScroll: true }); } catch (e) { return false; }
  return document.activeElement === el;
}
function closeSheet() { wcamStop(); const root = $('#sheet-root'); const had = !!S.sheet; root.hidden = true; root.innerHTML = ''; S.sheet = null; S.ready = null; lockBody(); if (had) restoreFocus(); else lastFocus = null; if (S.updateReg) setTimeout(tryAutoUpdate, 300); }
// Mientras hay una hoja o el visor abiertos, lo de atrás no se toca ni se recorre con Tab ni con el lector de pantalla.
function lockBody() {
  const sheet = !$('#sheet-root').hidden, viewer = !$('#viewer').hidden;
  document.body.classList.toggle('locked', !!S.sheet || viewer);
  for (const el of $$('body > .top, #main, #fab, body > .tabs, #sel-bar')) el.inert = sheet || viewer;
  $('#sheet-root').inert = viewer;
}
const sheetHead = (title) => `<div class="sheet-h"><h2>${title}</h2><button type="button" class="icon-btn plain" data-act="sheet-close" aria-label="Cerrar">${ICON.close}</button></div>`;

function invSig(i, D) { return JSON.stringify([(i.moreOrders || []).join(','), i.payMode, i.termsCheck, i.paidBy, i.payMethod, i.paidDate, i.orderId, i.orderAuto, i.noOrder, i.order && i.order.status, i.ncfExpiry, i.supplier, i.number, i.rnc, i.date, i.amount, i.itbis, i.currency, i.concept, i.ref, i.projectId, i.projectHint, i.ai, i.notInvoice, i.pay && i.pay.id, i.pay && i.pay.status, i.dup, i.fiscal, i.xmlId, i.fileId, i.origFileId, i.abonado, i.envio && [i.envio.id, i.envio.date, i.envio.number], i.pages, (i.extraPages || []).length, i.buyerRnc, Array.isArray(i.items) ? i.items.length : -1, i.condOverOk, i.condRefsOk, i.qtyOk, i.estOk, i.due, i.sup && [i.sup.id, i.sup.name, i.sup.creditDays, i.sup.bank, i.sup.account], orderEst(i.order), (i.conduceRefs || []).join(), (i.order && i.order.items || []).length, (i.conduces || []).map((c) => [c.id, c.number, c.date, c.total, c.material, c.qty, c.ai, c.auto, c.dup]), D ? D.conduces.filter((c) => !c.invoiceId).map((c) => c.id + c.ai).join() : '']); }
// En la computadora: el documento grande a la izquierda y los datos a la derecha, para revisarlos sin abrir y cerrar.
const revCache = { key: '', node: null };
function mountReviewDoc(i) {
  const sheet = $('#sheet-root .sheet'), form = $('#inv-form');
  if (!sheet || !form) return;
  const files = [{ fileId: i.fileId, fileType: i.fileType }, ...(i.extraPages || [])].filter((f) => f.fileId && f.fileType !== 'application/xml');
  if (!files.length) return;
  sheet.classList.add('review');
  const key = i.id + '|' + files.map((f) => f.fileId).join(',');
  let node = revCache.key === key ? revCache.node : null;
  if (!node) {
    node = document.createElement('div');
    node.className = 'rev-doc';
    node.innerHTML = files.map((f, n) => (f.fileType === 'application/pdf' ? `<div class="rev-pdf" data-n="${n}"><p class="viewer-msg">Abriendo…</p></div>` : `<img src="${esc(assetUrl(f.fileId))}" alt="Página ${n + 1} de la factura">`)).join('');
    revCache.key = key;
    revCache.node = node;
    renderRevPdfs(node, files).catch((e) => console.warn(e));
  }
  form.prepend(node);
}
async function renderRevPdfs(node, files) {
  for (let n = 0; n < files.length; n++) {
    if (files[n].fileType !== 'application/pdf') continue;
    const box = node.querySelector(`.rev-pdf[data-n="${n}"]`);
    try {
      const doc = await openPdf(await (await getBlob(files[n].fileId)).arrayBuffer());
      box.innerHTML = '';
      for (let p = 1; p <= doc.numPages; p++) { const c = await renderPdfCanvas(doc, p, 1100); c.className = 'rev-page'; box.appendChild(c); }
    } catch (e) { console.warn(e); box.innerHTML = '<p class="viewer-msg">No se pudo abrir el PDF.</p>'; }
  }
}
/* ---------- historial de cada factura ---------- */
// Quién cambió qué y cuándo. Se guarda en la misma factura (los últimos 40 cambios).
const HIST_FIELDS = [['supplier', 'Proveedor'], ['rnc', 'RNC'], ['number', 'NCF'], ['date', 'Fecha'], ['amount', 'Monto'], ['itbis', 'ITBIS'], ['currency', 'Moneda'], ['projectId', 'Proyecto'], ['orderId', 'Orden'], ['concept', 'Concepto'], ['ref', 'Referencia']];
const whoAmI = () => [RT.sync.status().email || (S.settings && S.settings.preparedBy) || '', wide() ? 'computadora' : 'teléfono'].filter(Boolean).join(' · ');
function histEntry(what, ch) { return { at: new Date().toISOString(), by: whoAmI(), what, ...(ch && Object.keys(ch).length ? { ch } : {}) }; }
const histAdd = (doc, e) => [...((doc && doc.hist) || []), e].slice(-40);
function histDiff(before, after) {
  const ch = {};
  for (const [k] of HIST_FIELDS) {
    if (!(k in after)) continue;
    const a = before[k] ?? null, b = after[k] ?? null;
    if (String(a ?? '') !== String(b ?? '')) ch[k] = [a, b];
  }
  return ch;
}
function histVal(k, v, D) {
  if (v === null || v === undefined || v === '') return '(vacío)';
  if (k === 'amount' || k === 'itbis') return isNum(v) ? money(v) : String(v);
  if (k === 'date') return fmtDate(v) || String(v);
  if (k === 'projectId') { const p = D.projById.get(v); return p ? p.name : 'otro proyecto'; }
  if (k === 'orderId') { const o = D.orderById.get(v); return o ? orderNo(o) : 'otra orden'; }
  if (k === 'number') return RD.normNcf(v);
  return String(v);
}
function histHTML(i, D) {
  const ev = [];
  if (i.createdAt) ev.push({ at: i.createdAt, what: 'Agregada a la app' });
  for (const e of i.hist || []) ev.push(e);
  if (i.envio) ev.push({ at: i.envio.createdAt || i.envio.date, what: `Mandada a la digitadora (envío ${i.envio.number || ''})`, by: i.envio.to ? 'a ' + i.envio.to : '' });
  if (i.pay) {
    if (i.pay.createdAt) ev.push({ at: i.pay.createdAt, what: `En el pago «${i.pay.name || 'Pago'}»` });
    if (i.pay.presentedAt) ev.push({ at: i.pay.presentedAt + 'T12:00:00', what: 'Pago presentado', day: true });
    if (i.pay.approvedAt) ev.push({ at: i.pay.approvedAt, what: 'Pago aprobado por el dueño', by: i.pay.approvedBy || '' });
    if (i.pay.paidAt) ev.push({ at: i.pay.paidAt + 'T12:00:00', what: 'Pagada', day: true });
  }
  for (const a of i.abonos || []) ev.push({ at: (a.date || '') + 'T12:00:00', what: `Abono de ${money(a.amount, i.currency)}${a.note ? ' (' + a.note + ')' : ''}`, day: true });
  ev.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const when = (e) => { const d = new Date(e.at); return isNaN(d) ? '' : e.day ? fmtDate(String(e.at).slice(0, 10)) : `${fmtDate(String(e.at).slice(0, 10))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const rows = ev.map((e) => `<li><span class="h-when">${esc(when(e))}</span><span class="h-what"><b>${esc(e.what)}</b>${e.by ? ` <small>${esc(e.by)}</small>` : ''}${e.ch ? `<small class="h-ch">${Object.entries(e.ch).map(([k, [a, b]]) => `${esc((HIST_FIELDS.find((f) => f[0] === k) || [k, k])[1])}: ${esc(histVal(k, a, D))} → ${esc(histVal(k, b, D))}`).join('<br>')}</small>` : ''}</span></li>`).join('');
  return `<details class="edit hist" id="inv-hist"><summary>Historial (${ev.length})</summary><ul class="hist-list">${rows}</ul></details>`;
}

/* ---------- candado con PIN (en este aparato) ---------- */
const PIN_KEY = 'facturas.pin', LOCK_AFTER = 5 * 60000;
const pinConf = () => { try { const j = JSON.parse(lsGet(PIN_KEY) || 'null'); return j && j.salt && j.hash ? j : null; } catch (e) { return null; } };
async function pinHash(salt, pin) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function setPin(pin) {
  const salt = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  lsSet(PIN_KEY, JSON.stringify({ salt, hash: await pinHash(salt, pin), at: new Date().toISOString() }));
}
let pinFails = 0, pinWaitUntil = 0, hiddenAt = 0;
function showLock() {
  if (!pinConf()) return;
  const el = $('#lock');
  el.hidden = false;
  document.body.classList.add('pin-locked');
  const cloud = RT.sync.status().on;
  el.innerHTML = `<form class="lock-box" id="lock-form" autocomplete="off"><div class="lock-ic">${ICON.lock}</div><h2>Facturas de proyectos</h2><p>Escribe tu PIN para entrar.</p><input id="lock-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" aria-label="PIN"><p class="lock-msg" id="lock-msg" role="alert"></p><button type="submit" class="btn primary block">Entrar</button><button type="button" class="link" data-act="pin-forgot">Olvidé el PIN</button><div id="lock-forgot" hidden>${cloud ? `<p class="hint">Entra con la contraseña de tu cuenta de la nube (${esc(RT.sync.status().email)}) y se quita el PIN.</p><input id="lock-pass" type="password" autocomplete="current-password" aria-label="Contraseña de la nube"><button type="button" class="btn block" data-act="pin-reset">Quitar el PIN con la contraseña</button>` : '<p class="hint">Sin la nube, para entrar sin el PIN hay que borrar los datos de esta app en el navegador (Configuración del sitio → Eliminar datos) y después restaurar un respaldo.</p>'}</div></form>`;
  setTimeout(() => { const i = $('#lock-pin'); if (i) i.focus(); }, 50);
}
function hideLock() { const el = $('#lock'); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('pin-locked'); }
async function tryUnlock() {
  const conf = pinConf();
  const msg = $('#lock-msg');
  if (!conf) { hideLock(); return; }
  if (Date.now() < pinWaitUntil) { msg.textContent = `Demasiados intentos. Espera ${Math.ceil((pinWaitUntil - Date.now()) / 1000)} segundos.`; return; }
  const pin = $('#lock-pin').value.trim();
  if (pin && (await pinHash(conf.salt, pin)) === conf.hash) { pinFails = 0; hideLock(); return; }
  pinFails++;
  if (pinFails >= 5) { pinWaitUntil = Date.now() + 30000; pinFails = 0; }
  msg.textContent = pinWaitUntil > Date.now() ? 'Demasiados intentos. Espera 30 segundos.' : 'PIN equivocado.';
  $('#lock-pin').value = '';
  $('#lock-form').classList.remove('shake'); void $('#lock-form').offsetWidth; $('#lock-form').classList.add('shake');
}
function openPinSheet() {
  const has = !!pinConf();
  openSheet(`<form id="pin-form" autocomplete="off">${sheetHead(has ? 'Cambiar el PIN' : 'Poner un PIN')}<div class="sheet-b">
    <p class="hint">Al abrir la app (y después de 5 minutos sin usarla) se pide el PIN. Es solo para este ${wide() ? 'aparato' : 'teléfono'}: cada uno tiene el suyo. Evita que alguien con tu teléfono o tu computadora abiertos vea o cambie tus facturas.</p>
    <div class="fields"><div class="field"><label for="pin-a">PIN nuevo (4 a 8 números)</label><input id="pin-a" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="new-password"></div><div class="field"><label for="pin-b">Repítelo</label><input id="pin-b" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="new-password"></div></div>
    <p class="usage" id="pin-msg"></p>
  </div><div class="sheet-f"><button type="submit" class="btn primary">${has ? 'Cambiar el PIN' : 'Poner el PIN'}</button>${has ? '<button type="button" class="btn danger" data-act="pin-off">Quitar el PIN</button>' : ''}</div></form>`, { type: 'pin' });
}
function initPinLock() {
  if (pinConf()) showLock();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > LOCK_AFTER && pinConf()) showLock();
  });
}

/* ---------- aprobación del dueño ---------- */
const approvalOn = () => { const g = S.settings || {}; return !!g.needApproval && !!String(g.ownerEmail || '').trim(); };
const amOwner = () => { const me = String(RT.sync.status().email || '').toLowerCase(); return approvalOn() && !!me && me === String(S.settings.ownerEmail).trim().toLowerCase(); };

function openInvoice(id, keepScroll) {
  const D = derive();
  const i = D.invoices.find((x) => x.id === id);
  if (!i) return;
  const edit = canEdit();
  const dis = edit ? '' : 'disabled';
  const tid = i.thumbId || (i.fileType && i.fileType.startsWith('image/') ? i.fileId : null);
  const kind = i.fileType === 'application/pdf' ? 'PDF' : i.fileType === 'application/xml' ? 'XML' : 'Foto';
  const preview = `<button type="button" class="preview" data-act="inv-view" data-id="${esc(i.id)}" aria-label="Ver archivo completo">${tid ? `<img src="${esc(assetUrl(tid))}" alt="">` : `<span class="ph">${kind.toUpperCase()}</span>`}<span class="preview-tag">${kind === 'PDF' ? `PDF · ${plural(i.pages || 1, 'página', 'páginas')}` : kind} · Ver</span></button>`;
  const msgs = [], info = [];
  const ncf = RD.parseNcf(i.number);
  const rnc = RD.rncInfo(i.rnc);
  if (i.fiscal === 'qr' || i.fiscal === 'xml') {
    const verify = RD.isDgiiUrl(i.qrUrl) ? ` <a class="link" href="${esc(i.qrUrl)}" target="_blank" rel="noopener noreferrer">Verificar en la DGII</a>` : '';
    info.push(`<div class="msg ok">${ICON.shield}<span>e-NCF, RNC, fecha y monto tomados ${i.fiscal === 'xml' ? 'del XML de la factura electrónica' : 'del código QR de la DGII'}.${verify}</span></div>`);
  }
  const aiLink = edit && i.ai !== 'pending' ? ` <button type="button" class="link" data-act="inv-ai" data-id="${esc(i.id)}">${i.ai === 'done' ? 'Leer otra vez' : 'Leer automáticamente'}</button>` : '';
  if (i.ai === 'pending') msgs.push(`<div class="msg ok">${ICON.spark}<span>Leyendo la factura… Los datos aparecen aquí en unos segundos.</span></div>`);
  else if (i.ai === 'done') info.push(`<div class="msg ok">${ICON.spark}<span>Datos leídos automáticamente. Revisa que estén bien.${aiLink}</span></div>`);
  else if (i.ai === 'failed') msgs.push(`<div class="msg warn">${ICON.alert}<span>No se pudo leer automáticamente. Llena los datos o intenta otra vez.${aiLink}</span></div>`);
  else if (i.fileType !== 'application/xml' && edit) (ai.hasKey() ? msgs : info).push(`<div class="msg">${ICON.spark}<span>${ai.hasKey() ? '¿Quieres que la app lea los datos de esta factura?' : 'Para que la app llene los datos sola, agrega tu clave de API en Ajustes.'}${ai.hasKey() ? aiLink : ' <button type="button" class="link" data-act="settings">Abrir Ajustes</button>'}</span></div>`);
  if (ncf.ok && ncf.consumo) msgs.push(`<div class="msg warn">${ICON.alert}<span>Es una factura de <b>consumo</b> (${ncf.electronic ? 'E32' : 'B02'}): no sirve para crédito fiscal ni para sustentar costos. Pide al proveedor una de crédito fiscal.</span></div>`);
  if (ncf.ok && (ncf.code === '04' || ncf.code === '34')) info.push(`<div class="msg ok">${ICON.check}<span>Es una <b>nota de crédito</b>: su monto resta del total del pago y de lo que se le paga al proveedor.</span></div>`);
  if (ncfExpired(i)) msgs.push(`<div class="msg warn">${ICON.alert}<span>El NCF venció el ${esc(fmtDate(i.ncfExpiry))} y la factura es del ${esc(fmtDate(i.date))}: no sirve para crédito fiscal. Pide al proveedor que la reemita.</span></div>`);
  if (i.number && !ncf.ok) msgs.push(`<div class="msg warn">${ICON.alert}<span>El NCF no tiene el formato correcto: debe ser B + 10 dígitos (ej. B0100004521) o, si es electrónica, E + 12 dígitos (ej. E310000000123).</span></div>`);
  if (rnc.kind === 'rnc' && rnc.checkOk === false) msgs.push(`<div class="msg warn">${ICON.alert}<span>El dígito verificador del RNC no cuadra. Revisa que esté bien escrito.</span></div>`);
  if (i.buyerRnc && D.companyRnc && RD.normRnc(i.buyerRnc) !== D.companyRnc) msgs.push(`<div class="msg warn">${ICON.alert}<span>Esta factura está a nombre del RNC ${esc(RD.fmtRnc(i.buyerRnc))}, no del de tu empresa (${esc(RD.fmtRnc(D.companyRnc))}).</span></div>`);
  if (i.notInvoice) msgs.push(`<div class="msg warn">${ICON.alert}<span>Este archivo no parece una factura. Revísalo antes de meterlo a un pago.</span></div>`);
  if (i.dup) msgs.push(`<div class="msg warn">${ICON.alert}<span>Puede estar repetida: hay otra factura del mismo proveedor con el mismo NCF.</span></div>`);
  if (i.projectHint && !i.project && edit) msgs.push(`<div class="msg hint"><span>La factura dice que es del proyecto <b>${esc(i.projectHint)}</b>, que no está en tu lista.</span><button type="button" class="link" data-act="hint-create" data-id="${esc(i.id)}">Crear “${esc(i.projectHint)}” y asignarla</button></div>`);
  if (edit && !i.number && !i.fiscal && !i.pay && i.ai !== 'pending' && !(i.conduces || []).length) msgs.push(`<div class="msg"><span>¿Este archivo no es una factura sino un conduce (la nota de entrega del material) o la otra página de una factura? <button type="button" class="link" data-act="inv-to-cond" data-id="${esc(i.id)}">Es un conduce</button> <button type="button" class="link" data-act="inv-to-page" data-id="${esc(i.id)}">Es otra página</button> <button type="button" class="link" data-act="inv-to-cr" data-id="${esc(i.id)}">Es una hoja de devolución</button></span></div>`);
  for (const c of D.credits.filter((x) => x.invoiceId === i.id)) msgs.push(`<div class="msg"><span>De esta factura se devolvió mercancía: <b>${esc(money(c.amount, c.currency))}</b> quedaron a favor (${esc(crLabel(c))}${c.balance > 0.005 ? `; disponible ${esc(money(c.balance, c.currency))}` : '; ya se usó'}). <button type="button" class="link" data-act="cr-open" data-id="${esc(c.id)}">Ver</button></span></div>`);
  if (i.entrega) info.push(`<div class="msg ok">${ICON.check}<span>Se entregó con ${esc(monthName(i.mes).toLowerCase())} el ${esc(fmtDate(i.entrega.date))}${i.entrega.to ? ' a ' + esc(i.entrega.to) : ''}.${!i.order && !i.noOrder ? ' Se entregó sin orden de compra: ya no sale como pendiente.' : ''}</span></div>`);
  if (i.xmlId && i.fileType !== 'application/xml') info.push(`<div class="msg">${ICON.check}<span>También tiene su XML de factura electrónica. <button type="button" class="link" data-act="xml-view" data-id="${esc(i.id)}">Ver XML</button></span></div>`);
  const where = i.pay
    ? `<span class="pill ${i.status}">${INV_LABEL[i.status]}</span><span>En <button type="button" class="link" data-act="open-pay" data-id="${esc(i.pay.id)}">${esc(i.pay.name || 'Pago')}</button></span>`
    : '<span class="pill pendiente">Pendiente</span><span>Todavía no está en ningún pago.</span>';
  const opts = D.projects.map((p) => `<option value="${esc(p.id)}"${p.id === i.projectId ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
  const ordList = D.orders.filter((o) => o.status !== 'anulada' || o.id === i.orderId).sort((a, b) => (b.projectId === i.projectId) - (a.projectId === i.projectId) || sameName(b.supplier, i.supplier) - sameName(a.supplier, i.supplier) || (Number(b.number) || 0) - (Number(a.number) || 0));
  const orderOpts = ordList.map((o) => `<option value="${esc(o.id)}"${o.id === i.orderId ? ' selected' : ''}>${esc(orderOptLabel(o) + (sameName(o.supplier, i.supplier) || !o.supplier ? '' : ' · ' + o.supplier))}</option>`).join('');
  const cand = !i.order && !i.noOrder && edit ? orderCandidates(i, D) : [];
  const noOrdBtn = edit ? ` <button type="button" class="link" data-act="no-order" data-id="${esc(i.id)}">No lleva orden</button>` : '';
  if (cand.length) msgs.push(`<div class="msg hint"><span>Hay ${cand.length === 1 ? 'una orden' : 'órdenes'} de este proveedor${i.projectId ? ' para esta obra' : ''}.</span>${cand.slice(0, 3).map((o) => `<button type="button" class="link" data-act="link-order" data-id="${esc(i.id)}" data-order="${esc(o.id)}">Asignar ${esc(orderNo(o))}${!i.projectId && o.project ? ' (' + esc(o.project.name) + ')' : ''}${orderFit(o, i) === 2 ? ' · trae lo que pidió' : ''}</button>`).join(' ')}${needsOrder(i, D) ? noOrdBtn : ''}</div>`);
  else if (needsOrder(i, D)) msgs.push(`<div class="msg warn">${ICON.alert}<span>Esta factura no tiene orden de compra. Debe presentarse con su orden firmada y sellada.${noOrdBtn}</span></div>`);
  if (i.order && i.orderAuto) msgs.push(`<div class="msg hint"><span>Se enlazó sola a la orden <b>${esc(orderNo(i.order))}</b>: ${i.orderWhy === 'conduce' && (i.conduces || []).some((c) => c.orderId === i.order.id) ? 'sus conduces son de esa orden' : 'es la única abierta de este proveedor'}. Si no es, cámbiala en «Orden de compra».</span></div>`);
  for (const o of i.orders || []) { const l = orderLoad(o, D); if (l.has && l.n && !l.full) msgs.push(`<div class="msg warn">${ICON.alert}<span>La orden ${esc(orderNo(o))} tiene ${esc(l.line)}: ${esc(l.state)}. Antes de pagar, sube y enlaza el conduce que falta.</span></div>`); }
  if (!i.order && i.noOrder) msgs.push(`<div class="msg"><span>Marcada como factura que no lleva orden de compra.${edit ? ` <button type="button" class="link" data-act="no-order-undo" data-id="${esc(i.id)}">Deshacer</button>` : ''}</span></div>`);
  for (const o of (i.orders || []).filter((x) => x.status !== 'autorizada')) msgs.push(`<div class="msg warn">${ICON.alert}<span>La orden ${esc(orderNo(o))} todavía no tiene la copia firmada y sellada.</span></div>`);
  msgs.push(crossMsgsHTML(i, D, edit));
  if (i.termsCheck && !i.payMode && !i.pay) msgs.push(`<div class="msg warn">${ICON.alert}<span>La factura dice que es <b>de contado</b>. ¿Ya se pagó?</span>${edit ? `<span class="acts"><button type="button" class="btn sm primary" data-act="pm-yes" data-id="${esc(i.id)}">Sí, ya se pagó</button><button type="button" class="btn sm" data-act="pm-reponer" data-id="${esc(i.id)}">Hay que reponérselo a quien pagó</button><button type="button" class="btn sm ghost" data-act="pm-no" data-id="${esc(i.id)}">No, va en un pago</button></span>` : ''}</div>`);
  else if (i.payMode && !i.pay) (i.payMode === 'reponer' ? msgs : info).push(`<div class="msg${i.payMode === 'reponer' ? '' : ' ok'}">${i.payMode === 'reponer' ? '' : ICON.check}<span>${esc(payText(i))}.${i.payMode === 'reponer' ? ' Va en un pago como reposición a esa persona.' : ''}</span></div>`);
  if (i.envio) msgs.push(`<div class="msg">${ICON.check}<span>Se le mandó a la digitadora el ${esc(fmtDate(i.envio.date))}, ${esc(ENVIO_LABEL[i.envio.method] || '')}${i.envio.to ? ', a ' + esc(i.envio.to) : ''}. <button type="button" class="link" data-act="envio-view" data-id="${esc(i.envio.id)}">Ver envío ${esc(String(i.envio.number || ''))}</button>${edit ? ` <button type="button" class="link" data-act="digi-undo-one" data-id="${esc(i.id)}">No se la mandé</button>` : ''}</span></div>`);
  else if (!i.notInvoice) msgs.push(`<div class="msg"><span>Todavía no se la has mandado a la digitadora.${edit ? ` <button type="button" class="link" data-act="digi-open">Mandar</button> <button type="button" class="link" data-act="digi-one" data-id="${esc(i.id)}">Ya se la mandé</button>` : ''}</span></div>`);
  if (i.sup) {
    const di = dueInfo(i);
    const cred = isNum(i.sup.creditDays) && i.sup.creditDays > 0 ? `crédito de ${i.sup.creditDays} días${i.due ? ', vence el ' + esc(fmtDate(i.due)) : ''}` : 'de contado';
    (di && di.overdue ? msgs : info).push(`<div class="msg${di && di.overdue ? ' warn' : ''}"><span><b>${esc(i.sup.name)}</b>: ${cred}${di && di.overdue ? ` (${esc(dueText(di).toLowerCase())})` : ''}${i.sup.bank || i.sup.account ? ' · ' + esc([i.sup.bank, i.sup.account].filter(Boolean).join(' ')) : ''}. <button type="button" class="link" data-act="sup-open" data-id="${esc(i.sup.id)}">Ver ficha</button></span></div>`);
  } else if (edit && i.supplier && D.invoices.filter((x) => x.id !== i.id && sameName(x.supplier, i.supplier)).length) {
    msgs.push(`<div class="msg"><span>¿Este proveedor te da crédito o le pagas por transferencia? <button type="button" class="link" data-act="sup-new" data-name="${esc(i.supplier)}" data-rnc="${esc(RD.normRnc(i.rnc))}">Crear su ficha</button></span></div>`);
  }
  const t18 = edit && isNum(i.amount) && i.amount > 0 && !isNum(i.itbis) && (!ncf.ok || ['01', '02', '31', '32'].includes(ncf.code)) ? round2((i.amount * 18) / 118) : null;
  if (t18) msgs.push(`<div class="msg hint"><span>Si todo lleva ITBIS de 18 %, el ITBIS de esta factura es <b>${esc(money(t18, i.currency))}</b>.</span><button type="button" class="link" data-act="itbis18" data-id="${esc(i.id)}" data-v="${t18}">Usar ese ITBIS</button></div>`);
  const cur = normCur(i.currency);
  const histBox = histHTML(i, D);
  const delBtn = edit && i.status !== 'pagada' ? `<div><button type="button" class="btn danger sm" data-act="inv-del">${ICON.trash} Eliminar factura</button></div>` : '';
  const html = `<form id="inv-form" data-id="${esc(i.id)}" autocomplete="off">${sheetHead('Factura')}
    <div class="sheet-b">
      ${preview}
      ${pagesLineHTML(i, edit)}
      ${invStepsHTML(i, D)}
      <div class="status-line">${where}</div>
      ${msgs.join('')}
      ${info.length ? `<details class="edit" id="inv-info"><summary>Más sobre esta factura (${info.length})</summary><div class="ab-box">${info.join('')}</div></details>` : ''}
      <div class="fields">
        <div class="field full"><label for="f-proj">Proyecto</label><select id="f-proj" ${dis}><option value="">Sin proyecto</option>${opts}${edit ? '<option value="__new">+ Proyecto nuevo…</option>' : ''}</select></div>
        <div class="field full" id="f-newproj-wrap" hidden><label for="f-newproj">Nombre del proyecto nuevo</label><input id="f-newproj" maxlength="80" placeholder="Ej. Torre Piantini" value="${esc(i.projectHint || '')}"></div>
        <div class="field full"><label for="f-sup">Proveedor</label><input id="f-sup" list="dl-isups" maxlength="120" value="${esc(i.supplier || '')}" ${dis}><small class="help" id="f-sup-help"></small></div>
        <div class="field"><label for="f-rnc">RNC o cédula</label><input id="f-rnc" class="mono" inputmode="numeric" maxlength="15" value="${esc(RD.normRnc(i.rnc))}" ${dis}><small class="help" id="f-rnc-help">${esc(rnc.ok ? (rnc.kind === 'rnc' ? 'RNC ' : 'Cédula ') + RD.fmtRnc(rnc.value) : '9 dígitos (RNC) u 11 (cédula)')}</small></div>
        <div class="field"><label for="f-num">NCF o e-NCF</label><input id="f-num" class="mono" maxlength="20" autocapitalize="characters" value="${esc(RD.normNcf(i.number))}" ${dis}><small class="help" id="f-num-help">${esc(ncf.ok ? ncf.label + (i.ncfExpiry ? ' · válido hasta ' + fmtDmy(i.ncfExpiry) : '') : 'Ej. B0100004521 o E310000000123')}</small></div>
        <div class="field"><label for="f-date">Fecha</label><input id="f-date" type="date" value="${esc(i.date || '')}" ${dis}></div>
        <div class="field"><label for="f-cur">Moneda</label><select id="f-cur" ${dis}><option value="DOP"${cur === 'DOP' ? ' selected' : ''}>RD$ pesos</option><option value="USD"${cur === 'USD' ? ' selected' : ''}>US$ dólares</option><option value="EUR"${cur === 'EUR' ? ' selected' : ''}>€ euros</option></select></div>
        <div class="field"><label for="f-itbis">ITBIS</label><input id="f-itbis" class="mono" inputmode="decimal" maxlength="20" placeholder="0.00" value="${esc(amountInput(i.itbis))}" ${dis}></div>
        <div class="field"><label for="f-amt">Total a pagar</label><input id="f-amt" class="mono" inputmode="decimal" maxlength="20" placeholder="0.00" value="${esc(amountInput(i.amount))}" ${dis}></div>
        <div class="field full"><label for="f-con">Concepto</label><textarea id="f-con" maxlength="140" rows="2" ${dis}>${esc(i.concept || '')}</textarea></div>
        <div class="field full"><label for="f-order">Orden de compra</label><select id="f-order" ${dis}><option value="">Sin orden</option>${orderOpts}</select>${i.order ? `<button type="button" class="link" data-act="open-order" data-id="${esc(i.order.id)}">Abrir ${esc(orderNo(i.order))}</button>` : ''}</div>
        <div class="field full" id="f-order-prev"${i.order ? '' : ' hidden'}>${i.order ? orderPreviewHTML(i.order, D, i.id) : ''}</div>
        ${moreOrdersHTML(i, D, edit)}
        <div class="field full"><label for="f-ref">Otra referencia (cubicación, contrato)</label><input id="f-ref" maxlength="60" placeholder="Opcional" value="${esc(i.ref || '')}" ${dis}></div>
        <div class="field full"><label for="f-paymode">Cómo se paga</label><select id="f-paymode" ${dis}>${Object.entries(PAY_MODE_LABEL).map(([k, l]) => `<option value="${k}"${(i.payMode || '') === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="field" id="f-pm-how"${i.payMode ? '' : ' hidden'}><label for="f-paymethod">Cómo se pagó</label><select id="f-paymethod" ${dis}><option value="">—</option>${PAY_METHODS.map((m) => `<option${i.payMethod === m ? ' selected' : ''}>${m}</option>`).join('')}</select></div>
        <div class="field" id="f-pm-when"${i.payMode ? '' : ' hidden'}><label for="f-paiddate">Se pagó el</label><input id="f-paiddate" type="date" value="${esc(i.paidDate || i.date || todayISO())}" ${dis}></div>
        <div class="field full" id="f-pm-who"${i.payMode ? '' : ' hidden'}><label for="f-paidby">${i.payMode === 'reponer' ? 'A quién hay que reponérselo' : 'Quién lo pagó'}</label><input id="f-paidby" maxlength="60" list="dl-paidby" placeholder="Ej. caja chica, Ing. Pérez" value="${esc(i.paidBy || '')}" ${dis}><datalist id="dl-paidby">${uniqList(S.invoices.map((x) => x.paidBy)).map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist></div>
      </div>
      ${invItemsHTML(i, edit)}
      ${invCondBoxHTML(i, D, edit)}
      ${tachHTML(i, edit)}
      ${abonosHTML(i, edit)}
      ${histBox}
      ${delBtn}
      <div id="inv-del-box" hidden><div class="confirm"><p>¿Eliminar esta factura? Se va a la papelera (ahí se puede recuperar por 30 días) y se quita del pago donde esté.${(i.conduces || []).length ? ' Sus conduces quedan guardados, esperando factura.' : ''}</p><div class="actions"><button type="button" class="btn danger solid" data-act="inv-del-yes" data-id="${esc(i.id)}">Eliminar factura</button><button type="button" class="btn" data-act="inv-del-no">Cancelar</button></div></div></div>
    </div>
    ${edit ? '<div class="sheet-f"><button type="submit" class="btn primary block" id="inv-save">Guardar</button></div>' : ''}
  </form>${edit ? supDatalist('dl-isups') : ''}`;
  const prevScroll = keepScroll && $('.sheet-b') ? $('.sheet-b').scrollTop : 0;
  openSheet(html, { type: 'inv', id: i.id, dirty: false, sig: invSig(i, D) });
  if (wide()) mountReviewDoc(i);
  if (keepScroll && $('.sheet-b')) $('.sheet-b').scrollTop = prevScroll;
}
// Los artículos de la factura (lo que trae), con los que coinciden con la búsqueda marcados.
function invItemsHTML(i, edit) {
  const its = Array.isArray(i.items) ? i.items : null;
  const canRead = edit && i.ai !== 'pending' && !i.notInvoice && (!!i.xmlId || (readableFile(i) && ai.hasKey()));
  const readBtn = (label) => `<button type="button" class="link" data-act="inv-items-read" data-id="${esc(i.id)}"${S.itemsProg ? ' disabled' : ''}>${label}</button>`;
  if (!its || !its.length) {
    if (its || !canRead) return '';
    const auto = itemsAutoOn() && !needsReading(i);
    return `<div class="msg" id="inv-items"><span>${auto ? 'Sus artículos se están leyendo solos, con los de las demás facturas de antes; con ellos la encuentras en el buscador por lo que trae.' : 'Todavía no se han leído los artículos de esta factura: con ellos la encuentras en el buscador por lo que trae.'} ${readBtn(auto ? 'Leerlos ya' : 'Leer sus artículos')}</span></div>`;
  }
  const words = searchWords(S.search), hit = new Set(words.length ? itemHits(i, words) : []);
  const cur = normCur(i.currency);
  const rows = its.map((x) => `<tr${hit.has(x) ? ' class="hit"' : ''}><td class="r mono">${esc(x.qty !== '' && x.qty != null ? fmtQty(x.qty) : '')}</td><td>${esc(x.unit || '')}</td><td class="it-d">${esc(x.desc)}</td><td class="r mono">${isNum(x.total) ? esc(nf.format(x.total)) : ''}</td></tr>`).join('');
  return `<details class="edit inv-items" id="inv-items"${hit.size ? ' open' : ''}><summary>Artículos de la factura (${its.length})${hit.size ? ` · ${plural(hit.size, 'coincide', 'coinciden')} con la búsqueda` : ''}</summary><table class="tbl it-tbl"><colgroup><col class="w-q"><col class="w-u"><col><col class="w-t"></colgroup><thead><tr><th class="r"><span class="th-txt">Cant.</span></th><th><span class="th-txt">Unidad</span></th><th><span class="th-txt">Descripción</span></th><th class="r"><span class="th-txt">Importe${cur === 'DOP' ? '' : ' ' + esc(CUR_PREFIX[cur] || cur)}</span></th></tr></thead><tbody>${rows}</tbody></table>${canRead ? `<p class="usage">${readBtn('Leer los artículos otra vez')}</p>` : ''}</details>`;
}
// Al escoger el proveedor (o escribir su RNC) se llenan el RNC y el comienzo de su NCF, de sus facturas anteriores.
function invSupFill(from) {
  const sup = $('#f-sup'), rnc = $('#f-rnc'), num = $('#f-num'), help = $('#f-sup-help');
  if (!sup || !rnc || !num || sup.disabled) return;
  const e = from === 'rnc' ? supDirFind('', rnc.value) : supDirFind(sup.value, '', from === 'typing');
  if (!e) { if (help) help.textContent = ''; return; }
  const got = [];
  if (from === 'rnc' && !sup.value.trim()) { sup.value = e.name; got.push('el nombre'); }
  if (from !== 'rnc' && !rnc.value.trim() && e.rnc) { rnc.value = e.rnc; liveHelp(rnc); got.push('el RNC'); }
  if (!num.value.trim() && e.ncfStart) { num.value = e.ncfStart; liveHelp(num); got.push('el comienzo del NCF'); }
  const said = got.length ? (got.length === 1 ? 'Se llenó ' + got[0] : 'Se llenaron ' + got.slice(0, -1).join(', ') + ' y ' + got[got.length - 1]) + ' con sus facturas anteriores.' : '';
  if (help) help.textContent = [said, e.lastNcf ? `Su último NCF fue ${e.lastNcf}.` : ''].filter(Boolean).join(' ');
  if (got.length && S.sheet) S.sheet.dirty = true;
}
function refreshInvoiceSheet(D) {
  const sh = S.sheet;
  if (!sh || sh.type !== 'inv' || sh.dirty) return;
  const i = D.invoices.find((x) => x.id === sh.id);
  if (!i) { if (S.got.invoices) closeSheet(); return; }
  if (invSig(i, D) !== sh.sig) openInvoice(i.id, true);
}
function liveHelp(t) {
  if (t.id === 'f-rnc') { const r = RD.rncInfo(t.value); $('#f-rnc-help').textContent = r.ok ? (r.kind === 'rnc' ? 'RNC ' : 'Cédula ') + RD.fmtRnc(r.value) + (r.checkOk === false ? ' · revisa el dígito verificador' : '') : '9 dígitos (RNC) u 11 (cédula)'; }
  if (t.id === 'f-num') { const n = RD.parseNcf(t.value); $('#f-num-help').textContent = n.ok ? n.label + (n.consumo ? ' · no sirve para crédito fiscal' : '') : 'Ej. B0100004521 o E310000000123'; }
}

/* ---------- hojas de los conduces ---------- */
const AUTO_WHY = { numero: 'la factura menciona su número', monto: 'es del mismo proveedor y el monto coincide', lote: 'es del mismo proveedor y se agregaron juntos', suma: 'es del mismo proveedor y, con los otros conduces de la factura, suma lo mismo que ella' };
function condThumbHTML(c) {
  const tid = c.thumbId || (String(c.fileType || '').startsWith('image/') ? c.fileId : null);
  return `<span class="thumb sm">${tid ? `<img src="${esc(assetUrl(tid))}" alt="" loading="lazy" decoding="async">` : `<span class="ph">${c.fileType === 'application/pdf' ? 'PDF' : 'FOTO'}</span>`}</span>`;
}
function condRowHTML(c, withSupplier, more = '') {
  const sub = [withSupplier ? c.supplier || '' : '', condMeta(c), more].filter(Boolean).join(' · ');
  const right = c.ai === 'pending' ? '<span class="pill reading">Leyendo…</span>' : isNum(c.total) ? `<span class="num">${esc(money(c.total, c.currency))}</span>` : '';
  return `<button type="button" class="cond-row" data-act="open-cond" data-id="${esc(c.id)}">${condThumbHTML(c)}<span class="cond-mid"><b>${esc(condTitle(c))}</b><small>${esc(sub || 'Sin datos todavía')}</small></span>${c.dup ? '<span class="pill warn">¿Repetido?</span>' : ''}${right}</button>`;
}
// Varios conduces esperando que pueden ser de esta factura: se marcan los que son y se adjuntan de una vez.
function condPickHTML(i, sugg) {
  const amt = isNum(i.amount) ? i.amount : '', sub = isNum(i.amount) && isNum(i.itbis) && i.itbis > 0 ? round2(i.amount - i.itbis) : '';
  return `<div class="msg hint cpick" id="cpick" data-amt="${amt}" data-sub="${sub}" data-cur="${esc(normCur(i.currency))}">
    <span>Hay ${sugg.length} conduces esperando factura que pueden ser de esta. Marca los que son y toca <b>Adjuntar</b>:</span>
    ${sugg.length > 2 ? `<label class="check-row"><input type="checkbox" data-cpick="all"><span>Todos (${sugg.length})</span></label>` : ''}
    <div class="cpick-list">${sugg.map((c) => `<label class="check-row"><input type="checkbox" data-cpick="c" value="${esc(c.id)}" data-total="${isNum(c.total) ? c.total : ''}"><span>${esc(condTitle(c))}${c.supplier ? ' · ' + esc(c.supplier) : ''}<small>${esc([condMeta(c), isNum(c.total) ? money(c.total, c.currency) : ''].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div>
    <div class="cpick-foot"><span id="cpick-sum">${condPickSumText(0, 0, amt === '' ? null : amt, normCur(i.currency), false)}</span><button type="button" class="btn sm primary" data-act="cond-link-many" data-inv="${esc(i.id)}" disabled>Adjuntar</button></div>
  </div>`;
}
function condPickSumText(n, sum, amt, cur, match) {
  const fac = isNum(amt) ? ` · la factura: ${esc(money(amt, cur))}` : '';
  return n ? `${plural(n, 'marcado', 'marcados')}: <b>${esc(money(sum, cur))}</b>${match ? ' · suman lo mismo que la factura' : fac}` : `Ninguno marcado${fac}`;
}
function syncCondPick() {
  const box = $('#cpick');
  if (!box) return;
  const boxes = $$('#cpick input[data-cpick="c"]');
  const on = boxes.filter((b) => b.checked);
  const all = box.querySelector('input[data-cpick="all"]');
  if (all) { all.checked = on.length === boxes.length; all.indeterminate = on.length > 0 && on.length < boxes.length; }
  const sum = round2(on.reduce((t, b) => t + (Number(b.dataset.total) || 0), 0));
  const amt = box.dataset.amt === '' ? null : Number(box.dataset.amt), sub = box.dataset.sub === '' ? null : Number(box.dataset.sub);
  const match = on.length > 0 && [amt, sub].some((t) => isNum(t) && Math.abs(t - sum) < 0.005);
  $('#cpick-sum').innerHTML = condPickSumText(on.length, sum, amt, box.dataset.cur, match);
  const go = box.querySelector('[data-act="cond-link-many"]');
  if (go) { go.disabled = !on.length; go.textContent = on.length > 1 ? `Adjuntar ${on.length}` : 'Adjuntar'; }
}
// Mensajes de los conduces que se adjuntaron solos; los que se adjuntaron por la suma van en uno solo.
function condAutoMsgs(list) {
  const auto = list.filter((c) => c.auto);
  const bySum = auto.filter((c) => c.autoWhy === 'suma');
  const out = auto.filter((c) => c.autoWhy !== 'suma').map((c) => `<div class="msg hint"><span>El ${esc(condTitle(c).toLowerCase())} se adjuntó solo: ${esc(AUTO_WHY[c.autoWhy] || 'es del mismo proveedor')}. Si no es de esta factura, ábrelo y cámbialo.</span></div>`);
  if (bySum.length) out.push(`<div class="msg hint"><span>${bySum.length === 1 ? `El ${esc(condTitle(bySum[0]).toLowerCase())} se adjuntó solo` : `Los ${bySum.length} conduces se adjuntaron solos`}: son de este proveedor y suman lo mismo que la factura. Si alguno no es de esta factura, ábrelo y cámbialo.</span></div>`);
  return out.join('');
}
function invCondBoxHTML(i, D, edit) {
  const list = i.conduces || [];
  if (!list.length && !edit) return '';
  const sugg = edit ? condSuggestions(i, D) : [];
  const total = list.length > 1 && list.every((c) => isNum(c.total)) ? round2(list.reduce((t, c) => t + c.total, 0)) : null;
  return `<div class="card" id="inv-conds"><h2>Conduces</h2>
    ${list.length ? `<div class="cond-list">${list.map((c) => condRowHTML(c, false)).join('')}</div>` : '<p class="hint">Si la factura vino con conduces (la nota de entrega del material), agrégalos aquí. En el PDF del pago van detrás de la factura.</p>'}
    ${isNum(total) ? `<p class="usage">Los ${list.length} conduces suman ${esc(money(total, list[0].currency))}.</p>` : ''}
    ${condAutoMsgs(list)}
    ${sugg.length > 1 ? condPickHTML(i, sugg) : ''}
    ${sugg.length === 1 ? `<div class="msg hint"><span>Hay un conduce esperando factura que puede ser de esta:</span>${sugg.map((c) => `<button type="button" class="link" data-act="cond-link" data-id="${esc(c.id)}" data-inv="${esc(i.id)}">Adjuntar ${esc(c.number ? 'el ' + c.number : 'el conduce')}${isNum(c.total) ? ' (' + esc(money(c.total, c.currency)) + ')' : ''}</button>`).join(' ')}</div>` : ''}
    ${edit ? `<div><button type="button" class="btn sm" data-act="cond-add" data-inv="${esc(i.id)}">${ICON.plus} Agregar conduce</button></div>` : ''}
  </div>`;
}
// Con cambios sin guardar en la factura, solo se redibuja la tarjeta de conduces.
function refreshInvCondBox(invId) {
  setTimeout(() => {
    const card = $('#inv-conds');
    if (!card || !S.sheet || S.sheet.type !== 'inv' || S.sheet.id !== invId || !S.sheet.dirty) return;
    const D = derive();
    const i = D.invoices.find((x) => x.id === invId);
    if (i) card.outerHTML = invCondBoxHTML(i, D, canEdit());
  }, 150);
}
function condSig(c) { return JSON.stringify([c.kind, c.returnedAt, c.equipo, c.number, c.date, c.supplier, c.rnc, c.total, c.currency, c.material, c.qty, c.trips, c.invoiceId, c.projectId, c.projectHint, c.ai, c.auto, c.fileId, c.thumbId, c.dup, c.orderId, c.orderAuto, c.order && c.order.id]); }
// Las órdenes para elegir en el conduce: primero las del mismo proveedor y la misma obra, y las que no tienen factura.
function condOrderOptions(c, D) {
  const words = matWords(c.material);
  const sup = (o) => (c.supplier && sameName(o.supplier, c.supplier) ? 8 : 0) + ((o.items || []).some((it) => matWords(it.desc).some((w) => words.includes(w))) ? 4 : 0) + (c.projectId && o.projectId === c.projectId ? 2 : 0) + (orderHasInv(o, D) || (() => { const l = orderLoad(o, D); return l.has && l.full; })() ? 0 : 1);
  return D.orders.filter((o) => o.status !== 'anulada' || (c.order && o.id === c.order.id)).sort((a, b) => (c.order && b.id === c.order.id) - (c.order && a.id === c.order.id) || sup(b) - sup(a) || (Number(b.number) || 0) - (Number(a.number) || 0)).slice(0, 300);
}
function openConduce(id, keepScroll) {
  const D = derive();
  const c = D.conduces.find((x) => x.id === id);
  if (!c) return;
  const edit = canEdit();
  const dis = edit ? '' : 'disabled';
  const inv = c.invoiceId ? D.invoices.find((x) => x.id === c.invoiceId) : null;
  const tid = c.thumbId || (String(c.fileType || '').startsWith('image/') ? c.fileId : null);
  const kind = c.fileType === 'application/pdf' ? 'PDF' : 'Foto';
  const preview = `<button type="button" class="preview" data-act="cond-view" data-id="${esc(c.id)}" aria-label="Ver archivo completo">${tid ? `<img src="${esc(assetUrl(tid))}" alt="">` : `<span class="ph">${kind.toUpperCase()}</span>`}<span class="preview-tag">${kind === 'PDF' ? `PDF · ${plural(c.pages || 1, 'página', 'páginas')}` : kind} · Ver</span></button>`;
  const msgs = [];
  const aiLink = edit && c.ai !== 'pending' && ai.hasKey() ? ` <button type="button" class="link" data-act="cond-ai" data-id="${esc(c.id)}">${c.ai === 'done' ? 'Leer otra vez' : 'Leer automáticamente'}</button>` : '';
  if (c.ai === 'pending') msgs.push(`<div class="msg ok">${ICON.spark}<span>Leyendo el conduce… Los datos aparecen aquí en unos segundos.</span></div>`);
  else if (c.ai === 'done') msgs.push(`<div class="msg ok">${ICON.spark}<span>Datos leídos automáticamente. Revisa que estén bien.${aiLink}</span></div>`);
  else if (c.ai === 'failed') msgs.push(`<div class="msg warn">${ICON.alert}<span>No se pudo leer automáticamente. Llena los datos o intenta otra vez.${aiLink}</span></div>`);
  else if (aiLink) msgs.push(`<div class="msg">${ICON.spark}<span>¿Quieres que la app lea los datos de este conduce?${aiLink}</span></div>`);
  if (c.dup) msgs.push(`<div class="msg warn">${ICON.alert}<span>Hay otro conduce de este proveedor con el mismo número. Si es la misma foto dos veces, elimina uno para que no se pague doble.</span></div>`);
  if (inv && c.auto) msgs.push(`<div class="msg hint"><span>Se adjuntó solo a esta factura: ${esc(AUTO_WHY[c.autoWhy] || 'es del mismo proveedor')}. Si no es, elige otra en «Factura».</span></div>`);
  if (c.projectHint && !c.project) msgs.push(`<div class="msg hint"><span>El conduce dice que es del proyecto <b>${esc(c.projectHint)}</b>, que no está en tu lista.</span></div>`);
  if (c.equipo) msgs.push(`<div class="msg"><span>Equipo ${esc(equipLine(c))}. Va aparte de los materiales (en Conduces → Equipos) y no necesita orden de compra ni precio.${ymd(c.returnedAt) ? '' : ' Cuando lo recojan, pon la fecha en «Se devolvió el».'}</span></div>`);
  if (c.order && c.orderVia === 'conduce' && c.orderAuto) msgs.push(`<div class="msg hint"><span>Se enlazó solo a la orden <b>${esc(orderNo(c.order))}</b>: ${esc(COND_ORDER_WHY[c.orderWhy] || 'es del mismo proveedor')}. Si no es, cámbiala en «Orden de compra».</span></div>`);
  if (c.order && c.orderVia === 'conduce' && inv && inv.orders.length && !inv.orders.some((o) => o.id === c.order.id)) msgs.push(`<div class="msg warn">${ICON.alert}<span>Este conduce es de la orden <b>${esc(orderNo(c.order))}</b>, pero su factura está enlazada a ${esc(inv.orders.map(orderNo).join(', '))}. Revisa cuál es la correcta.</span></div>`);
  const ordOpts = condOrderOptions(c, D).map((o) => { const l = orderHasInv(o, D) ? null : orderLoad(o, D); return `<option value="${esc(o.id)}"${c.order && o.id === c.order.id ? ' selected' : ''}>${esc(orderOptLabel(o) + (o.supplier ? ' · ' + o.supplier : '') + (l && l.has ? ` · tiene ${l.count}` : ''))}</option>`; }).join('');
  const where = inv
    ? `<span class="pill cond">Conduce</span><span>De la factura <button type="button" class="link" data-act="open-inv" data-id="${esc(inv.id)}">${esc([inv.supplier || 'Factura', inv.number ? RD.normNcf(inv.number) : '', money(inv.amount, inv.currency)].filter(Boolean).join(' · '))}</button></span>`
    : '<span class="pill warn">Sin factura</span><span>Esperando su factura.</span>';
  const same = (i) => (condSameSup(c, i, D) ? 1 : 0);
  const invList = D.invoices.slice().sort((a, b) => (b.id === c.invoiceId) - (a.id === c.invoiceId) || (b.status !== 'pagada') - (a.status !== 'pagada') || same(b) - same(a) || String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || ''))).slice(0, 300);
  const invOpts = invList.map((i) => `<option value="${esc(i.id)}"${i.id === c.invoiceId ? ' selected' : ''}>${esc([i.supplier || 'Factura sin datos', i.number ? RD.normNcf(i.number) : fmtDate(i.date), money(i.amount, i.currency), i.status === 'pagada' ? 'pagada' : ''].filter(Boolean).join(' · '))}</option>`).join('');
  const opts = D.projects.map((p) => `<option value="${esc(p.id)}"${p.id === c.projectId ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
  const cur = normCur(c.currency);
  const html = `<form id="cond-form" data-id="${esc(c.id)}" autocomplete="off">${sheetHead(esc(condTitle(c)))}
    <div class="sheet-b">
      ${preview}
      <div class="status-line">${where}</div>
      ${msgs.join('')}
      <div class="fields">
        <div class="field full"><label for="c-inv">Factura</label><select id="c-inv" ${dis}><option value="">Sin factura (esperando)</option>${invOpts}</select></div>
        <div class="field"><label for="c-kind">Tipo</label><select id="c-kind" ${dis}><option value="material"${c.equipo ? '' : ' selected'}>Material</option><option value="equipo"${c.equipo ? ' selected' : ''}>Equipo o alquiler (andamios…)</option></select></div>
        <div class="field" id="c-ret-wrap"${c.equipo ? '' : ' hidden'}><label for="c-ret">Se devolvió el</label><input id="c-ret" type="date" value="${esc(c.returnedAt || '')}" ${dis}></div>
        <div class="field full"><label for="c-ord">Orden de compra</label><select id="c-ord" ${dis}><option value="">Sin orden</option>${ordOpts}</select>${c.orderVia === 'factura' ? '<small class="usage">Es la orden de su factura.</small>' : ''}<div id="c-oprev">${c.order ? orderPreviewHTML(c.order, D, '') : ''}</div></div>
        <div class="field"><label for="c-num">No. de conduce</label><input id="c-num" class="mono" maxlength="30" value="${esc(c.number || '')}" ${dis}></div>
        <div class="field"><label for="c-date">Fecha</label><input id="c-date" type="date" value="${esc(c.date || '')}" ${dis}></div>
        <div class="field full"><label for="c-sup">Proveedor</label><input id="c-sup" maxlength="120" list="dl-csups" value="${esc(c.supplier || '')}" ${dis}></div>
        <div class="field full"><label for="c-proj">Proyecto</label><select id="c-proj" ${dis}><option value="">Sin proyecto</option>${opts}</select></div>
        <div class="field"><label for="c-mat">Material</label><input id="c-mat" maxlength="60" placeholder="Ej. Grava" value="${esc(c.material || '')}" ${dis}></div>
        <div class="field"><label for="c-qty">Cantidad</label><input id="c-qty" maxlength="30" placeholder="Ej. 5 m³" value="${esc(c.qty || '')}" ${dis}></div>
        <div class="field"><label for="c-trips">Viajes</label><input id="c-trips" class="mono" inputmode="numeric" maxlength="4" value="${esc(isNum(c.trips) ? String(c.trips) : '')}" ${dis}></div>
        <div class="field"><label for="c-total">Total (${esc(CUR_PREFIX[cur] || cur)})</label><input id="c-total" class="mono" inputmode="decimal" maxlength="20" placeholder="0.00" value="${esc(amountInput(c.total))}" ${dis}></div>
      </div>
      ${edit ? `<div><button type="button" class="btn danger sm" data-act="cond-del">${ICON.trash} Eliminar conduce</button></div><div id="cond-del-box" hidden><div class="confirm"><p>¿Eliminar este conduce? Se va a la papelera, con su foto o PDF, y ahí se puede recuperar por 30 días.</p><div class="actions"><button type="button" class="btn danger solid" data-act="cond-del-yes" data-id="${esc(c.id)}">Eliminar conduce</button><button type="button" class="btn" data-act="cond-del-no">Cancelar</button></div></div></div>` : ''}
    </div>
    ${edit ? '<div class="sheet-f"><button type="submit" class="btn primary block" id="cond-save">Guardar</button></div>' : ''}
  </form>${supDatalist('dl-csups')}`;
  const prevScroll = keepScroll && $('.sheet-b') ? $('.sheet-b').scrollTop : 0;
  openSheet(html, { type: 'cond', id: c.id, dirty: false, sig: condSig(c) });
  if (keepScroll && $('.sheet-b')) $('.sheet-b').scrollTop = prevScroll;
}
function refreshCondSheet(D) {
  const sh = S.sheet;
  if (!sh) return;
  if (sh.type !== 'cond' || sh.dirty) return;
  const c = D.conduces.find((x) => x.id === sh.id);
  if (!c) { if (S.got.conduces) closeSheet(); return; }
  if (condSig(c) !== sh.sig) openConduce(c.id, true);
}

function openPicker(mode, preselect) {
  const D = derive();
  const pending = D.invoices.filter((i) => i.status === 'pendiente').sort(sortByDateDesc);
  const pre = new Set(preselect || []);
  const groups = groupByProject(pending, D);
  const isNew = mode === 'new';
  const body = pending.length
    ? groups.map((g, k) => `<div class="pick-group"><label class="pick-row head"><input type="checkbox" data-pick="group" data-g="${k}"><span class="pr-name"><span>${esc(g.name)}</span><small>${plural(g.items.length, 'pendiente', 'pendientes')}</small></span><span class="num">${esc(totalStr(g.items))}</span></label>${g.items.map((i) => `<label class="pick-row"><input type="checkbox" data-pick="inv" data-g="${k}" value="${esc(i.id)}" data-amt="${isNum(i.toPay) ? i.toPay : ''}" data-cur="${esc(normCur(i.currency))}"${pre.has(i.id) ? ' checked' : ''}><span class="pr-name"><span>${esc(i.supplier || 'Factura sin datos')}</span><small>${esc([i.number ? 'NCF ' + RD.normNcf(i.number) : '', fmtDate(i.date)].filter(Boolean).join(' · '))}</small></span><span class="num">${esc(money(i.amount, i.currency))}</span></label>`).join('')}</div>`).join('')
    : '<div class="empty"><p>No tienes facturas pendientes. Primero agrégalas en la pestaña <b>Facturas</b>.</p></div>';
  const fields = isNew ? `<div class="fields"><div class="field"><label for="pk-name">Nombre del pago</label><input id="pk-name" maxlength="80" value="${esc('Pago ' + fmtDate(todayISO()))}"></div><div class="field"><label for="pk-date">Fecha del pago</label><input id="pk-date" type="date" value="${todayISO()}"></div></div>` : '';
  openSheet(`<form id="pick-form" autocomplete="off">${sheetHead(isNew ? 'Nuevo pago' : 'Agregar facturas')}
    <div class="sheet-b">${fields}${pending.length ? '<p class="hint">Elige las facturas que vas a presentar en este pago. Puedes marcar un proyecto completo.</p>' : ''}${body}</div>
    <div class="sheet-f"><span class="grow" id="pk-sum"></span><button type="submit" class="btn primary" id="pk-go" disabled>${isNew ? 'Crear pago' : 'Agregar'}</button></div>
  </form>`, { type: 'pick', mode });
  syncPicker();
}
function syncPicker() {
  const boxes = $$('#sheet-root input[data-pick="inv"]');
  for (const g of $$('#sheet-root input[data-pick="group"]')) {
    const kids = boxes.filter((b) => b.dataset.g === g.dataset.g);
    const on = kids.filter((b) => b.checked).length;
    g.checked = on === kids.length && on > 0;
    g.indeterminate = on > 0 && on < kids.length;
  }
  const sel = boxes.filter((b) => b.checked).map((b) => ({ amount: b.dataset.amt === '' ? null : Number(b.dataset.amt), currency: b.dataset.cur }));
  const sum = $('#pk-sum');
  if (sum) sum.innerHTML = sel.length ? `${plural(sel.length, 'factura', 'facturas')} · <b>${esc(totalStr(sel))}</b>` : 'Ninguna elegida';
  const go = $('#pk-go');
  if (go) go.disabled = !sel.length;
}

function openProject(id) {
  const D = derive();
  const p = D.projById.get(id);
  if (!p) return;
  const invs = D.invoices.filter((i) => i.projectId === id);
  const ords = D.orders.filter((o) => o.projectId === id);
  const by = (k) => invs.filter((i) => GROUP_OF[i.status] === k), noms = nominasOf(id);
  openSheet(`<form id="proj-form" data-id="${esc(id)}" autocomplete="off">${sheetHead(esc(p.name))}
    <div class="sheet-b">
      <div class="field"><label for="pe-name">Nombre del proyecto</label><input id="pe-name" maxlength="80" value="${esc(p.name)}" required></div>
      <div class="field"><label for="pe-budget">Presupuesto (RD$)</label><input id="pe-budget" class="mono" inputmode="decimal" maxlength="18" placeholder="Opcional" value="${esc(amountInput(p.budget))}"></div>
      ${budgetHTML(p, D)}
      ${trProjBoxHTML(id)}
      <div class="stats card"><div><span>Pendientes (${by('pendientes').length})</span><b>${esc(totalStr(by('pendientes')))}</b></div><div><span>En trámite (${by('tramite').length})</span><b>${esc(totalStr(by('tramite')))}</b></div><div><span>Pagadas (${by('pagadas').length})</span><b>${esc(totalStr(by('pagadas')))}</b></div></div>
      <button type="button" class="btn block" data-act="proj-view" data-id="${esc(id)}">Ver las facturas de este proyecto ${ICON.right}</button>
      <div id="proj-del-box" hidden>${noms.length ? `<div class="confirm"><p>Este proyecto tiene ${plural(noms.length, 'nómina', 'nóminas')}: no se puede eliminar, porque se perdería de qué obra ${noms.length === 1 ? 'es' : 'son'}.</p><div class="actions"><button type="button" class="btn" data-act="proj-del-no">Entendido</button></div></div>` : invs.length || ords.length ? `<div class="confirm"><p>Este proyecto tiene ${[invs.length ? plural(invs.length, 'factura', 'facturas') : '', ords.length ? plural(ords.length, 'orden de compra', 'órdenes de compra') : ''].filter(Boolean).join(' y ')}. Para eliminarlo, primero cámbialas a otro proyecto o bórralas.</p><div class="actions"><button type="button" class="btn" data-act="proj-del-no">Entendido</button></div></div>` : `<div class="confirm"><p>¿Eliminar el proyecto “${esc(p.name)}”?</p><div class="actions"><button type="button" class="btn danger solid" data-act="proj-del-yes" data-id="${esc(id)}">Eliminar proyecto</button><button type="button" class="btn" data-act="proj-del-no">Cancelar</button></div></div>`}</div>
    </div>
    <div class="sheet-f"><button type="submit" class="btn primary">Guardar</button><button type="button" class="btn danger" data-act="proj-del">${ICON.trash} Eliminar</button></div>
  </form>`, { type: 'proj', id });
}

async function openSettings() {
  const st = S.settings || {};
  const last = Number(lsGet('facturas.lastBackup')) || 0;
  const models = ai.MODELS.map((m) => `<option value="${m.id}"${m.id === ai.getModel() ? ' selected' : ''}>${esc(m.label)}</option>`).join('');
  openSheet(`<form id="settings-form" autocomplete="off">${sheetHead('Ajustes')}
    <div class="sheet-b">
      <h3 class="h2">Tu empresa</h3>
      <p class="hint">Aparecen en el PDF y en el Excel. Con el RNC de tu empresa, la app avisa si una factura viene a nombre de otro.</p>
      <div class="fields">
        <div class="field full"><label for="st-company">Empresa</label><input id="st-company" maxlength="100" placeholder="Ej. Constructora del Caribe, S.R.L." value="${esc(st.company || '')}"></div>
        <div class="field"><label for="st-rnc">RNC de la empresa</label><input id="st-rnc" class="mono" inputmode="numeric" maxlength="15" value="${esc(RD.normRnc(st.companyRnc))}"></div>
        <div class="field"><label for="st-area">Área o departamento</label><input id="st-area" maxlength="80" placeholder="Ej. Administración de obra" value="${esc(st.area || '')}"></div>
        <div class="field full"><label for="st-addr">Dirección de la empresa</label><input id="st-addr" maxlength="120" placeholder="Calle, número, sector, ciudad" value="${esc(st.address || '')}"></div>
        <div class="field"><label for="st-phone">Teléfono</label><input id="st-phone" maxlength="30" inputmode="tel" value="${esc(st.phone || '')}"></div>
        <div class="field full"><label>Logo</label><div class="logo-box" id="logo-box">${logoBoxHTML()}</div></div>
        <div class="field full"><label for="st-name">Elaboró (tu nombre)</label><input id="st-name" maxlength="80" value="${esc(st.preparedBy || '')}"></div>
      </div>
      <h3 class="h2">Lectura automática (opcional)</h3>
      <p class="hint">Las facturas electrónicas se leen solas por su QR o su XML. Para que la app lea también las de papel y llene las órdenes desde el mensaje del pedido, pon una clave de API (se crea en platform.claude.com y se paga por uso; al crearla, asígnala a un espacio de trabajo y elige que no venza; los pasos están en la guía de la app). La clave se guarda solo en ${deviceWord()}: no va en los respaldos ni se comparte con los otros aparatos.</p>
      <div class="fields">
        <div class="field full"><label for="st-key">Clave de API</label><input id="st-key" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" value="${esc(ai.getKey())}"></div>
        <div class="field full"><label for="st-model">Modelo</label><select id="st-model">${models}</select></div>
        <label class="field full check-row"><input type="checkbox" id="st-items-auto"${itemsAutoOn() ? ' checked' : ''}><span>Leer solos los artículos de las facturas de antes<small>Para buscarlas por lo que traen. Se leen de una en una mientras la app está abierta en este aparato; cada una cuesta más o menos lo mismo que leerla otra vez.</small></span></label>
      </div>
      <p class="usage" id="st-items-status">${esc(itemsStatusText(derive()))}</p>
      <div class="actions"><button type="button" class="btn" data-act="ai-test">${ICON.spark} Probar la clave</button></div>
      <p class="usage" id="st-ai-status"></p>
      <h3 class="h2">Órdenes de compra</h3>
      <div class="fields">
        <div class="field"><label for="st-oc-prefix">Prefijo del número</label><input id="st-oc-prefix" maxlength="8" value="${esc(orderPrefix())}"></div>
        <div class="field"><label for="st-oc-next">Próximo número</label><input id="st-oc-next" class="mono" inputmode="numeric" maxlength="7" value="${nextOrderNumber()}"></div>
        <div class="field full"><label for="st-oc-note">Nota obligatoria al pie de la orden</label><textarea id="st-oc-note" rows="3" maxlength="500">${esc(st.orderNote != null ? st.orderNote : DEFAULT_ORDER_NOTE)}</textarea></div>
        <label class="field full check-row"><input type="checkbox" id="st-oc-qr"${st.orderQr !== false ? ' checked' : ''}><span>Poner un código QR en la orden. Así, al agregar con <b>+</b> la foto de la orden firmada, la app la reconoce y la adjunta sola a su orden.</span></label>
      </div>
      <h3 class="h2">Respaldo</h3>
      <p class="hint">${RT.sync.status().on ? `Tus datos están en ${deviceWord()} y en la nube del equipo. Igual conviene un respaldo en un archivo de vez en cuando:` : `Tus facturas solo están en ${deviceWord()}.`} Descarga un respaldo cada semana y guárdalo en iCloud Drive o en tu computadora. ${last ? 'Último respaldo: ' + esc(fmtDate(new Date(last).toISOString().slice(0, 10))) + '.' : 'Todavía no has hecho ninguno.'}</p>
      <div class="actions"><button type="button" class="btn" data-act="backup">${ICON.down} Descargar respaldo</button><button type="button" class="btn" data-act="restore">Restaurar un respaldo</button></div>
      <div id="restore-box" hidden></div>
      ${RT.sync.status().on ? `<div class="msg"><span><b>Respaldo automático en la nube:</b> cada semana se guarda uno y quedan los últimos 8. ${S.bk && S.bk.last ? 'El último es del ' + esc(fmtDate(String(S.bk.last).slice(0, 10))) + '.' : 'El primero se hace solo en cuanto la nube esté al día.'} <button type="button" class="link" data-act="cloud-bk">Ver los respaldos</button></span></div>` : ''}
      <div class="actions"><button type="button" class="btn" data-act="trash-open">${ICON.trash} Papelera${S.papelera.length ? ' (' + S.papelera.length + ')' : ''}</button></div>
      <h3 class="h2">Seguridad de este ${wide() ? 'aparato' : 'teléfono'}</h3>
      <p class="hint">${pinConf() ? 'La app pide el PIN al abrirse y después de 5 minutos sin usarla.' : 'Puedes poner un PIN para que la app lo pida al abrirse.'}</p>
      <div class="actions"><button type="button" class="btn" data-act="pin-open">${ICON.lock} ${pinConf() ? 'Cambiar o quitar el PIN' : 'Poner un PIN'}</button></div>
      <h3 class="h2">Aprobación del dueño</h3>
      <p class="hint">Si lo activas, un pago presentado no se puede marcar como pagado, ni una nómina se puede pagar, hasta que el dueño los apruebe desde su teléfono, entrando a la nube con su cuenta. Queda anotado quién los aprobó y cuándo. Sin activarlo, la nómina se aprueba con la firma del dueño en la pantalla. ${RT.sync.status().on ? '' : '<b>Necesita la nube conectada.</b>'}</p>
      <div class="fields">
        <label class="field full check-row"><input type="checkbox" id="st-ap"${st.needApproval ? ' checked' : ''}><span>Los pagos y las nóminas necesitan la aprobación del dueño</span></label>
        <div class="field full"><label for="st-owner">Correo del dueño (el de su cuenta en la nube)</label><input id="st-owner" type="email" inputmode="email" autocapitalize="off" spellcheck="false" maxlength="120" value="${esc(st.ownerEmail || '')}"></div>
      </div>
      <h3 class="h2">Nube: teléfono y computadora</h3>
      <div id="nube-box" data-k="${nubeKey(RT.sync.status())}">${nubeBoxHTML()}</div>
      <p class="usage" id="st-usage">Calculando espacio…</p>
      ${(() => { const l = errList(); return l.length ? `<details class="edit" id="err-box"><summary>Registro de errores (${l.length})</summary><div class="err-list">${l.slice(-8).reverse().map((x) => `<p class="usage"><b>${esc(fmtDate(String(x.t).slice(0, 10)))} ${esc(String(x.t).slice(11, 16))}</b> ${esc(x.m)}${x.n > 1 ? ` (×${x.n})` : ''}</p>`).join('')}</div><div class="actions"><button type="button" class="btn sm" data-act="err-share">Compartir el registro</button><button type="button" class="btn sm ghost" data-act="err-clear">Borrar</button></div></details>` : ''; })()}
      <p class="usage">Versión ${APP_VERSION}. Se actualiza sola.<br>© 2026 AngelixVrobles. Uso gratuito; no se permite venderla ni copiarla sin permiso del autor.</p>
    </div>
    <div class="sheet-f"><button type="submit" class="btn primary block">Guardar</button></div>
  </form>`, { type: 'settings' });
  refreshUsage();
}
// Cuánto ocupan las fotos y los PDF: aquí y, con la nube, contra el espacio del plan gratis (son los mismos archivos).
async function refreshUsage() {
  if (!$('#st-usage') || !assets) return;
  try {
    const { usage: u } = await assets.list();
    const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
    S.fileBytes = u.bytes || 0;
    const here = `${plural(u.files || 0, 'archivo', 'archivos')} · ${fmtBytes(u.bytes)}${isNum(u.maxBytes) ? ` (el navegador permite hasta ${fmtBytes(u.maxBytes)})` : ''}${persisted ? ' · protegido contra borrado automático' : ''}`;
    const el = $('#st-usage');
    if (el) el.textContent = RT.sync.status().on ? `En la nube: ${fmtBytes(S.fileBytes)} de alrededor de ${fmtBytes(CLOUD_FREE_BYTES)} del plan gratis (${Math.min(100, Math.round((S.fileBytes / CLOUD_FREE_BYTES) * 100))} %). En ${deviceWord()}: ${here}.` : `${here}.`;
  } catch (e) { const el = $('#st-usage'); if (el) el.textContent = ''; }
}

/* ---------- compartir con los otros aparatos (nube del equipo) ---------- */
const nubeKey = (s) => `${s.on}|${s.code === 'auth'}`;
function relTime(ms) {
  if (!ms) return '';
  const sec = Math.round((Date.now() - ms) / 1000);
  if (sec < 45) return 'hace un momento';
  if (sec < 3600) return `hace ${Math.max(1, Math.round(sec / 60))} min`;
  const d = new Date(ms);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `el ${fmtDate(day)} a las ${d.toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' })}`;
}
function nubeLine(s) {
  const pend = s.pendingDocs || s.pendingFiles ? ` Falta subir: ${[s.pendingDocs ? plural(s.pendingDocs, 'cambio', 'cambios') : '', s.pendingFiles ? plural(s.pendingFiles, 'archivo', 'archivos') : ''].filter(Boolean).join(' y ')}.` : '';
  if (s.status === 'syncing') return esc(s.progress || 'Poniéndose al día…');
  if (s.status === 'error') return esc(s.error + pend);
  if (s.status === 'ok') return esc(`Al día (${relTime(s.at)}).${pend}`);
  return esc('Conectado.' + pend);
}
function nubeBoxHTML() {
  const s = RT.sync.status();
  if (!s.on) {
    return `<p class="hint">Conecta tu teléfono, tu computadora y el teléfono del dueño a la nube del equipo para que todos vean lo mismo: lo que agregas en uno aparece solo en los demás. Cada aparato sigue funcionando sin internet y se pone al día cuando hay conexión. La nube se crea una sola vez; los pasos están en la guía de la app.</p>
      <div class="fields">
        <div class="field full"><label for="nb-code">Datos de conexión</label><textarea id="nb-code" rows="2" spellcheck="false" autocapitalize="off" placeholder="Pega el código FACTURAS-NUBE que te mandaron, o la URL del proyecto"></textarea></div>
        <div class="field full"><label for="nb-key">Clave pública del proyecto (solo si pegaste la URL)</label><input id="nb-key" spellcheck="false" autocapitalize="off" autocomplete="off"></div>
        <div class="field"><label for="nb-email">Correo</label><input id="nb-email" type="email" inputmode="email" autocapitalize="off" autocomplete="username" spellcheck="false"></div>
        <div class="field"><label for="nb-pass">Contraseña</label><input id="nb-pass" type="password" autocomplete="current-password"></div>
      </div>
      <div class="actions"><button type="button" class="btn primary" data-act="nube-connect">Conectar ${deviceWord()}</button></div>
      <p class="usage" id="nb-msg"></p>`;
  }
  const relog = s.code === 'auth' ? `<div class="fields"><div class="field full"><label for="nb-pass">Contraseña de ${esc(s.email)}</label><input id="nb-pass" type="password" autocomplete="current-password"></div></div><div class="actions"><button type="button" class="btn primary" data-act="nube-relogin">Volver a entrar</button></div>` : '';
  return `<p class="nube-line ${esc(s.status)}" id="nb-status">${nubeLine(s)}</p>
    <p class="hint">Conectado como <b>${esc(s.email)}</b>. Lo que se agrega o cambia en un aparato les aparece a los demás conectados.</p>
    ${relog}
    <div class="actions"><button type="button" class="btn" data-act="nube-sync">Sincronizar ahora</button><button type="button" class="btn" data-act="nube-share">${ICON.share} Datos para conectar otro aparato</button></div>
    <div><button type="button" class="btn danger sm" data-act="nube-off">Desconectar ${deviceWord()}</button></div>
    <div id="nb-confirm" hidden></div>
    <p class="usage" id="nb-msg"></p>`;
}
function refreshNubeBox(s) {
  const box = $('#nube-box');
  if (!box) return;
  if (box.dataset.k !== nubeKey(s)) { box.dataset.k = nubeKey(s); box.innerHTML = nubeBoxHTML(); refreshUsage(); return; }
  const line = $('#nb-status');
  if (line) { line.className = 'nube-line ' + s.status; line.innerHTML = nubeLine(s); }
}
async function nubeConnect(btn) {
  const msg = $('#nb-msg');
  const raw = $('#nb-code').value.trim();
  const code = RT.sync.parseShareCode(raw);
  const url = code ? code.url : raw;
  const key = code ? code.key : $('#nb-key').value.trim();
  const email = $('#nb-email').value.trim(), password = $('#nb-pass').value;
  if (!code && /facturas-nube/i.test(raw)) { msg.textContent = 'El código se dañó al pegarlo (pasa a veces al copiarlo de WhatsApp o de Notas). Cópialo otra vez entero, o en Datos de conexión pon solo la URL del proyecto (https://….supabase.co) y en Clave pública la clave que empieza con sb_publishable_.'; return; }
  if (!code && url && !/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(url) && !/^[a-z0-9]{20}$/i.test(url)) { msg.textContent = 'Eso no parece la URL del proyecto. Debe ser como https://abcdefghijklmnopqrst.supabase.co (está en supabase.com, en el botón Connect del proyecto), o el código FACTURAS-NUBE que te mandaron.'; return; }
  if (!url || !key || !email || !password) { msg.textContent = 'Faltan datos: el código (o la URL y la clave), el correo y la contraseña.'; return; }
  btn.disabled = true;
  msg.textContent = 'Conectando…';
  try {
    await RT.sync.connect({ url, key, email, password });
    toast('Conectado. Los datos se están poniendo al día.');
  } catch (e) {
    if (msg.isConnected) msg.textContent = { auth: 'El correo o la contraseña no son correctos, o falta crear ese usuario en la nube.', offline: 'No se pudo llegar a la nube. Revisa el internet (prueba también con datos móviles) y la URL. Si en tus otros aparatos la nube dice «En pausa» o «Sin conexión», entra a supabase.com, abre el proyecto y toca «Restore».', bad_input: 'Faltan datos.' }[e && e.code] || 'No se pudo conectar. Revisa la URL y la clave.';
    btn.disabled = false;
  }
}
async function nubeRelogin(btn) {
  const pass = $('#nb-pass') ? $('#nb-pass').value : '';
  const msg = $('#nb-msg');
  if (!pass) { if (msg) msg.textContent = 'Escribe la contraseña.'; return; }
  btn.disabled = true;
  try { await RT.sync.relogin(pass); toast('Listo, conectado otra vez.'); } catch (e) { if (msg) msg.textContent = e && e.code === 'offline' ? 'Sin internet.' : 'La contraseña no es correcta.'; btn.disabled = false; }
}
async function nubeShare() {
  const code = RT.sync.shareCode();
  let ok = false;
  try { await navigator.clipboard.writeText(code); ok = true; } catch (e) { ok = false; }
  if (ok) toast('Copiado. Mándatelo por WhatsApp o correo para abrirlo en el otro aparato.');
  const msg = $('#nb-msg');
  if (msg) msg.innerHTML = `${ok ? 'Copiado.' : 'Copia este código.'} En el otro aparato: abre la app, ve a Ajustes → Nube, pega el código y entra con el correo y la contraseña de esa persona. El código no lleva tu contraseña.<span class="nube-code">${esc(code)}</span>`;
}

/* ---------- archivo listo para compartir o guardar ---------- */
function deliverFile(blob, filename) {
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
  let canShare = false;
  try { canShare = !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { canShare = false; }
  openSheet(`${sheetHead('Archivo listo')}
    <div class="sheet-b"><div class="ready">${ICON.check}<span><b>${esc(filename)}</b><small>${fmtBytes(blob.size)}</small></span></div>
    <p class="hint">${canShare ? '<b>Compartir</b> te deja mandarlo por WhatsApp o correo, o guardarlo en Archivos.' : 'Se guarda en la carpeta de descargas.'}</p></div>
    <div class="sheet-f">${canShare ? `<button type="button" class="btn primary" data-act="ready-share">${ICON.share} Compartir</button>` : ''}<button type="button" class="btn${canShare ? '' : ' primary'}" data-act="ready-save">${ICON.down} Guardar en el dispositivo</button></div>`, { type: 'ready' });
  S.ready = { file, filename };
}
function readyShare() {
  if (!S.ready) return;
  navigator.share({ files: [S.ready.file], title: S.ready.filename }).then(() => { if (S.ready && S.ready.onDone) S.ready.onDone(); }).catch((e) => { if (e && e.name !== 'AbortError') toast('No se pudo compartir. Usa «Guardar en el dispositivo».'); });
}
function readySave() {
  if (!S.ready) return;
  const u = URL.createObjectURL(S.ready.file);
  const a = document.createElement('a');
  a.href = u; a.download = S.ready.filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  if (S.ready.onDone) S.ready.onDone();
}

/* ---------- visor ---------- */
function openViewer(id, forceXml) {
  const i = S.invoices.find((x) => x.id === id);
  if (!i) return;
  if (!forceXml && (i.extraPages || []).length) { showFiles(i.supplier || i.fileName || 'Factura', [{ fileId: i.fileId, fileType: i.fileType }, ...i.extraPages]); return; }
  showFile({ title: i.supplier || i.fileName || 'Factura', fileId: forceXml ? i.xmlId : i.fileId, fileType: forceXml ? 'application/xml' : i.fileType });
}
// Varias páginas (fotos y PDF) una debajo de otra.
async function showFiles(title, files) {
  const v = $('#viewer');
  const token = Symbol('v');
  v._token = token;
  v.innerHTML = `<div class="viewer-h"><span id="viewer-t">${esc(title)}</span><button type="button" class="icon-btn" data-act="viewer-close" aria-label="Cerrar">${ICON.close}</button></div><div class="viewer-b" id="viewer-b">${files.map((f, n) => (f.fileType === 'application/pdf' ? `<div class="viewer-pdf" data-n="${n}"><p class="viewer-msg">Abriendo…</p></div>` : `<img src="${esc(assetUrl(f.fileId))}" alt="${esc(title)}">`)).join('')}</div>`;
  viewerShow(v);
  const body = $('#viewer-b');
  const w = Math.min(1800, Math.max(600, (body.clientWidth || 800) * Math.min(2, window.devicePixelRatio || 1)));
  for (let n = 0; n < files.length; n++) {
    if (files[n].fileType !== 'application/pdf') continue;
    const box = body.querySelector(`.viewer-pdf[data-n="${n}"]`);
    try {
      const doc = await openPdf(await (await getBlob(files[n].fileId)).arrayBuffer());
      if (v._token !== token) return;
      box.innerHTML = '';
      for (let p = 1; p <= doc.numPages; p++) {
        if (v._token !== token || v.hidden) return;
        const c = await renderPdfCanvas(doc, p, w);
        c.className = 'viewer-page';
        box.appendChild(c);
      }
    } catch (e) { console.error(e); if (box) box.innerHTML = '<p class="viewer-msg">No se pudo abrir esta página.</p>'; }
  }
}
async function showFile({ title, fileId, fileType }) {
  if (!fileId) return;
  const v = $('#viewer');
  const token = Symbol('v');
  v._token = token;
  const showXml = fileType === 'application/xml';
  const pdf = fileType === 'application/pdf';
  v.innerHTML = `<div class="viewer-h"><span id="viewer-t">${esc(title)}</span><button type="button" class="icon-btn" data-act="viewer-close" aria-label="Cerrar">${ICON.close}</button></div><div class="viewer-b" id="viewer-b">${showXml || pdf ? '<p class="viewer-msg">Abriendo…</p>' : `<img src="${esc(assetUrl(fileId))}" alt="${esc(title)}">`}</div>`;
  viewerShow(v);
  try {
    if (showXml) {
      const text = await (await getBlob(fileId)).text();
      const x = RD.parseEcfXml(text) || {};
      const rows = [['e-NCF', x.encf], ['Tipo', x.encf ? RD.parseNcf(x.encf).label : ''], ['Emisor', x.emisor], ['RNC emisor', RD.fmtRnc(x.rncEmisor)], ['Fecha de emisión', fmtDate(x.fecha)], ['Comprador', x.comprador], ['RNC comprador', RD.fmtRnc(x.rncComprador)], ['ITBIS', isNum(x.itbis) ? money(x.itbis, 'DOP') : ''], ['Total', isNum(x.total) ? money(x.total, 'DOP') : '']].filter((r) => r[1]);
      if (v._token !== token) return;
      $('#viewer-b').innerHTML = `<div class="xml-card"><h3>Factura electrónica (e-CF)</h3><dl>${rows.map(([k, val]) => `<dt>${esc(k)}</dt><dd>${esc(val)}</dd>`).join('')}</dl><details><summary>Ver el XML completo</summary><pre>${esc(text.slice(0, 200000))}</pre></details></div>`;
      return;
    }
    if (!pdf) return;
    const bytes = await (await getBlob(fileId)).arrayBuffer();
    const doc = await openPdf(bytes);
    const body = $('#viewer-b');
    if (v._token !== token) return;
    body.innerHTML = '';
    const w = Math.min(1800, Math.max(600, (body.clientWidth || 800) * Math.min(2, window.devicePixelRatio || 1)));
    for (let n = 1; n <= doc.numPages; n++) {
      if (v._token !== token || v.hidden) break;
      const c = await renderPdfCanvas(doc, n, w);
      c.className = 'viewer-page';
      body.appendChild(c);
    }
  } catch (e) {
    console.error(e);
    if (v._token === token) $('#viewer-b').innerHTML = '<p class="viewer-msg">No se pudo abrir el archivo.</p>';
  }
}
// El visor se abre como ventana: dice el nombre del archivo y recibe el foco; al cerrarlo, el foco vuelve a lo que lo abrió.
let viewerBack = null;
function viewerShow(v) {
  if (v.hidden) viewerBack = document.activeElement;
  v.hidden = false;
  lockBody();
  v.focus({ preventScroll: true });
}
function closeViewer() {
  const v = $('#viewer'), was = !v.hidden, el = viewerBack;
  v._token = null; v.hidden = true; v.innerHTML = ''; viewerBack = null;
  lockBody();
  // Si lo que lo abrió ya no está (la hoja se redibujó), el foco vuelve a la hoja de atrás.
  if (was && !focusBack(el) && S.sheet) { const sh = $('#sheet-root .sheet'); if (sh) sh.focus({ preventScroll: true }); }
}

/* ---------- agregar y leer facturas ---------- */
function pickFiles() { if (!canUpload()) return; $('#file-input').click(); }
let qKey = 0, pumping = false, persistAsked = false;
function addFiles(files) {
  if (!canUpload()) { toast('Espera a que carguen tus datos.'); return; }
  const list = [...files].filter((f) => f && f.size > 0);
  if (!list.length) return;
  const projectId = S.projectFilter !== 'all' && S.projectFilter !== 'none' ? S.projectFilter : null;
  for (const f of list) S.queue.push({ key: ++qKey, file: f, name: f.name || 'archivo', state: 'espera', msg: '', invId: null, done: false, projectId });
  if (S.tab !== 'facturas') { S.tab = 'facturas'; S.paymentId = null; }
  if (S.filter === 'listas') S.filter = 'pendientes';
  renderAll();
  renderQueue();
  if (!persistAsked) { persistAsked = true; RT.persist(); }
  pump();
}
function setQ(item, state, msg) { item.state = state; if (msg !== undefined) item.msg = msg; renderQueue(); }
function finishQ(item, state, msg) {
  item.done = true;
  setQ(item, state, msg || '');
  const okStates = ['lista', 'qr', 'xml', 'orden', 'conduce', 'devolucion'];
  if (S.queue.every((x) => x.done) && S.queue.every((x) => okStates.includes(x.state))) {
    setTimeout(() => { if (S.queue.every((x) => x.done)) { S.queue = S.queue.filter((x) => !okStates.includes(x.state)); renderQueue(); } }, 5000);
  }
  scheduleRender();
  scheduleLink();
}
async function pump() {
  if (pumping) return;
  pumping = true;
  try { let item; while ((item = S.queue.find((x) => x.state === 'espera'))) await addOne(item); } finally { pumping = false; }
}
const hasText = (t) => String(t || '').replace(/\s+/g, '').length >= 40;
function qrFields(qr) {
  const f = { fiscal: 'qr', qrUrl: qr.url };
  if (qr.rncEmisor) f.rnc = qr.rncEmisor;
  if (qr.encf) f.number = qr.encf;
  if (qr.fecha && ymd(qr.fecha)) f.date = qr.fecha;
  if (isNum(qr.monto)) f.amount = round2(qr.monto);
  if (qr.rncComprador) f.buyerRnc = qr.rncComprador;
  if (qr.codigo) f.secCode = qr.codigo;
  return f;
}
async function addOne(item) {
  const f = item.file;
  try {
    setQ(item, 'preparando');
    const name = String(f.name || '');
    const type = String(f.type || '').toLowerCase();
    const isXml = type.includes('xml') || /\.xml$/i.test(name);
    const isPdf = !isXml && (type === 'application/pdf' || /\.pdf$/i.test(name));
    const isImg = !isXml && !isPdf && (type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|bmp)$/i.test(name));
    if (!isXml && !isPdf && !isImg) throw new UserError('Solo se pueden agregar fotos, PDF o XML de factura electrónica');
    if (isXml) { await addXml(item, f); return; }
    let blob, ftype, thumb = null, text = '', pages = 1, aiImage = null, qr = null, creator = '', staple = null;
    if (isPdf) {
      if (f.size > 25 * 1048576) throw new UserError('El PDF pesa más de 25 MB');
      let bytes = await f.arrayBuffer();
      blob = new Blob([bytes], { type: 'application/pdf' });
      ftype = 'application/pdf';
      let r = null;
      try { r = await inspectPdf(bytes); pages = r.pages; text = r.text; thumb = r.thumb; qr = r.qr; creator = r.creator; } catch (e) { console.warn('PDF', e); }
      if (creator === PDF_CREATOR) throw new UserError(qr && qr.kind === 'order' ? 'Es el PDF de la orden sin firmar. Agrega la foto o el escaneo de la orden ya firmada y sellada' : 'Este PDF lo hizo esta app; no es una factura');
      // Factura y orden firmada engrapadas en un solo PDF: la orden va a su orden y lo demás sigue como factura enlazada a ella.
      const so = r && r.orderPages && r.orderPages.length && r.orderPages.length < r.pages ? S.orders.find((x) => x.id === r.orderQr.id) : null;
      if (so) {
        setQ(item, 'subiendo');
        const keep = Array.from({ length: r.pages }, (_, k) => k + 1).filter((n) => !r.orderPages.includes(n));
        const ob = await pdfPick(bytes, r.orderPages);
        const oi = await inspectPdf(ob).catch(() => null);
        await saveSignedCopy(so, new Blob([ob], { type: 'application/pdf' }), 'application/pdf', oi ? oi.thumb : null);
        bytes = await pdfPick(bytes, keep);
        blob = new Blob([bytes], { type: 'application/pdf' });
        const rr = await inspectPdf(bytes).catch(() => null);
        pages = rr ? rr.pages : keep.length; text = rr ? rr.text : ''; thumb = rr ? rr.thumb : null; qr = rr ? rr.qr : null;
        if (qr && qr.kind === 'order') qr = null;
        staple = so;
      }
      if (thumb && !hasText(text)) aiImage = thumb;
    } else {
      const r = await prepImage(f);
      blob = r.blob; qr = r.qr; ftype = 'image/jpeg'; aiImage = blob;
    }
    if (qr && qr.kind === 'order') {
      const o = S.orders.find((x) => x.id === qr.id);
      if (o) {
        setQ(item, 'subiendo');
        await saveSignedCopy(o, blob, ftype, thumb);
        item.file = null;
        finishQ(item, 'orden', `${orderNo(o)} quedó adjunta a su orden`);
        return;
      }
      qr = null;
    }
    setQ(item, 'subiendo');
    // Si ya existe la misma factura electrónica cargada por XML, se le agrega la foto o el PDF.
    const twin = qr && qr.encf ? S.invoices.find((x) => x.fileType === 'application/xml' && RD.normNcf(x.number) === qr.encf) : null;
    const up = await assets.upload(blob, { type: ftype });
    let thumbId = null;
    if (thumb) { try { thumbId = (await assets.upload(thumb, { type: 'image/jpeg' })).id; } catch (e) { console.warn('miniatura', e); } }
    if (twin) {
      const tw = { fileId: up.id, fileType: ftype, thumbId, pages, fileName: name.slice(0, 120), xmlId: twin.xmlId || twin.fileId, qrUrl: qr.url, secCode: qr.codigo || '' };
      const tom = !twin.orderId && text ? orderMentionIn(text, twin.projectId) : null;
      if (tom) fillFromOrder(tw, twin, tom);
      await dbw(() => db.doc('invoices/' + twin.id).update(tw));
      item.invId = twin.id;
      finishQ(item, 'qr');
      return;
    }
    const note = staple ? `con la orden ${orderNo(staple)} firmada, ya adjunta a su orden` : '';
    const willRead = ai.hasKey() && (!!aiImage || hasText(text));
    const doc = {
      projectId: item.projectId || null, supplier: '', rnc: '', number: '', date: '', amount: null, itbis: null, currency: 'DOP',
      concept: '', ref: '', buyerRnc: '', qrUrl: '', secCode: '', fiscal: '', notInvoice: false,
      fileId: up.id, fileType: ftype, thumbId, pages, fileName: name.slice(0, 120), xmlId: null,
      createdAt: new Date().toISOString(), ai: willRead ? 'pending' : 'off',
    };
    if (qr) Object.assign(doc, qrFields(qr));
    signAmounts(doc);
    if (doc.rnc && !doc.supplier) doc.supplier = knownSupplier(doc.rnc);
    if (!doc.projectId && text) { const pm = projectMentionIn(text); if (pm) doc.projectId = pm.id; }
    const om = staple || (text ? orderMentionIn(text, doc.projectId) : null);
    if (om) fillFromOrder(doc, doc, om);
    else { const so = soleOpenOrder(doc, derive()); if (so) { fillFromOrder(doc, doc, so); doc.orderAuto = true; } }
    const ref = db.collection('invoices').doc();
    await dbw(() => ref.set(doc));
    item.invId = ref.id;
    item.file = null;
    if (willRead) {
      setQ(item, 'leyendo');
      enqueueAI({ invId: ref.id, input: { image: aiImage, text } }).then((r) => {
        if (r === 'conduce') { item.condId = convertedTo.get(ref.id) || null; finishQ(item, 'conduce', 'esperando su factura'); return; }
        if (r === 'devolucion') { finishQ(item, 'devolucion', 'quedó como saldo a favor (en Pagos)'); return; }
        finishQ(item, r === 'done' ? (qr ? 'qr' : 'lista') : qr ? 'qr' : 'manual', note);
      });
    } else finishQ(item, qr ? 'qr' : 'manual', note);
  } catch (e) {
    if (e instanceof UserError) console.warn(e.message); else console.error(e);
    finishQ(item, 'error', upErr(e));
  }
}
async function addXml(item, f) {
  const text = await f.text();
  const x = RD.parseEcfXml(text);
  if (!x) throw new UserError('Este XML no es una factura electrónica (e-CF)');
  setQ(item, 'subiendo');
  const up = await assets.upload(new Blob([text], { type: 'application/xml' }), { type: 'application/xml' });
  const fields = { fiscal: 'xml', number: x.encf, currency: 'DOP' };
  if (x.vence) fields.ncfExpiry = x.vence;
  if (x.rncEmisor) fields.rnc = x.rncEmisor;
  if (x.fecha) fields.date = x.fecha;
  if (isNum(x.total)) fields.amount = round2(x.total);
  if (isNum(x.itbis)) fields.itbis = round2(x.itbis);
  if (x.rncComprador) fields.buyerRnc = x.rncComprador;
  fields.items = x.items || [];
  signAmounts(fields);
  const same = S.invoices.find((i) => RD.normNcf(i.number) === x.encf && (!i.rnc || RD.normRnc(i.rnc) === x.rncEmisor));
  const xo = x.ordenCompra ? orderByNumberText(x.ordenCompra, (same && same.projectId) || item.projectId) : null;
  if (same) {
    const upd = { ...fields, xmlId: up.id };
    if (!same.supplier && x.emisor) upd.supplier = x.emisor.slice(0, 120);
    if (xo && !same.orderId) fillFromOrder(upd, same, xo);
    else if (!same.orderId) { const so = soleOpenOrder({ ...same, ...upd }, derive()); if (so) { fillFromOrder(upd, same, so); upd.orderAuto = true; } }
    await dbw(() => db.doc('invoices/' + same.id).update(upd));
    item.invId = same.id;
    finishQ(item, 'xml');
    return;
  }
  const ref = db.collection('invoices').doc();
  const nd = {
    projectId: item.projectId || null, supplier: (x.emisor || knownSupplier(x.rncEmisor) || '').slice(0, 120), rnc: '', number: '', date: '', amount: null, itbis: null,
    concept: '', ref: '', buyerRnc: '', qrUrl: '', secCode: '', notInvoice: false, ...fields,
    fileId: up.id, fileType: 'application/xml', thumbId: null, pages: 1, fileName: String(f.name || '').slice(0, 120), xmlId: up.id,
    createdAt: new Date().toISOString(), ai: 'off',
  };
  if (xo) fillFromOrder(nd, nd, xo);
  else if (x.ordenCompra) nd.ref = ('OC ' + x.ordenCompra).slice(0, 60);
  if (!nd.orderId) { const so = soleOpenOrder(nd, derive()); if (so) { fillFromOrder(nd, nd, so); nd.orderAuto = true; } }
  await dbw(() => ref.set(nd));
  item.invId = ref.id;
  item.file = null;
  finishQ(item, 'xml');
}

const aiJobs = [];
const aiActive = new Set();
let aiRunning = 0;
const jobKey = (j) => (j.condId ? 'c:' + j.condId : j.itemsId ? 'i:' + j.itemsId : j.invId);
const aiBusy = (key) => aiActive.has(key) || aiJobs.some((j) => jobKey(j) === key);
function enqueueAI(job) { return new Promise((res) => { aiJobs.push({ ...job, res }); runAI(); }); }
function runAI() {
  while (aiRunning < 2 && aiJobs.length) {
    const job = aiJobs.shift();
    const key = jobKey(job);
    aiRunning++;
    aiActive.add(key);
    (job.condId ? readConduceWithAI(job.condId, job.input) : job.itemsId ? readItemsWithAI(job.itemsId, job.input) : readWithAI(job.invId, job.input)).catch((e) => { console.error(e); return 'failed'; }).then((r) => { aiRunning--; aiActive.delete(key); job.res(r); runAI(); });
  }
}
// Los renglones de la factura (lo que se compró): para encontrarla después por lo que trae.
const AI_ITEMS = { type: 'array', items: { type: 'object', properties: { cantidad: { type: 'string' }, unidad: { type: 'string' }, descripcion: { type: 'string' }, precio: { type: 'string' }, importe: { type: 'string' } }, required: ['cantidad', 'unidad', 'descripcion', 'precio', 'importe'], additionalProperties: false } };
const AI_ITEMS_LINE = '- articulos: cada renglón de la factura (lo que se compró), en el orden en que aparecen: cantidad (solo el número, ej. "10"), unidad (ej. "fundas", "qq", "m³"; "" si no dice), descripción tal como está escrita, precio unitario e importe del renglón (solo el número con punto decimal; "" si no se lee). Si no es una factura o no tiene renglones, deja la lista vacía.';
const AI_FIELDS = ['es_factura', 'tipo_documento', 'proveedor', 'rnc_proveedor', 'ncf', 'ncf_vence', 'fecha', 'itbis', 'total', 'total_corregido', 'tachados', 'cambio_de', 'condicion_pago', 'moneda', 'concepto', 'proyecto', 'rnc_cliente', 'referencia', 'conduces', 'conduce_numero', 'material', 'cantidad', 'viajes', 'articulos'];
const AI_SCHEMA = {
  type: 'object',
  properties: {
    es_factura: { type: 'boolean' }, proveedor: { type: 'string' }, rnc_proveedor: { type: 'string' }, ncf: { type: 'string' }, ncf_vence: { type: 'string' },
    fecha: { type: 'string' }, itbis: { type: 'string' }, total: { type: 'string' }, moneda: { type: 'string', enum: ['DOP', 'USD', 'EUR', ''] },
    total_corregido: { type: 'string' }, cambio_de: { type: 'string' }, condicion_pago: { type: 'string', enum: ['contado', 'credito', ''] },
    tachados: { type: 'array', items: { type: 'object', properties: { descripcion: { type: 'string' }, monto: { type: 'string' } }, required: ['descripcion', 'monto'], additionalProperties: false } },
    concepto: { type: 'string' }, proyecto: { type: 'string' }, rnc_cliente: { type: 'string' }, referencia: { type: 'string' },
    tipo_documento: { type: 'string', enum: ['factura', 'conduce', 'devolucion', 'otro'] }, devolucion_numero: { type: 'string' }, conduces: { type: 'string' }, conduce_numero: { type: 'string' },
    material: { type: 'string' }, cantidad: { type: 'string' }, viajes: { type: 'string' }, articulos: AI_ITEMS,
  },
  required: AI_FIELDS,
  additionalProperties: false,
};
function buildPrompt(text, withImage) {
  const names = S.projects.map((p) => p.name).filter(Boolean);
  const t = String(text || '').trim();
  const companyRnc = RD.normRnc(S.settings.companyRnc);
  return [
    'Lee esta factura de República Dominicana y saca sus datos para registrarla en una relación de pagos de una constructora.',
    withImage ? (withImage > 1 ? 'Las imágenes adjuntas son las páginas de la misma factura, en orden.' : 'La imagen adjunta es una foto o captura de la factura (o nota/recibo) que mandó el proveedor.') : `Este es el texto de la factura en PDF:\n<<<\n${t.slice(0, 9000)}\n>>>`,
    'A veces el archivo no es la factura sino el conduce (la nota de entrega del material) que viene con ella.',
    withImage && t ? `Texto que se pudo sacar del mismo archivo (puede estar incompleto):\n<<<\n${t.slice(0, 4000)}\n>>>` : '',
    'Proyectos u obras que ya existen: ' + (names.length ? JSON.stringify(names.slice(0, 200)) : '(todavía ninguno)'),
    companyRnc ? `RNC de la empresa que recibe y paga la factura: ${companyRnc}.` : '',
    'Llena cada campo así (usa "" si el dato no aparece):',
    '- proveedor: nombre o razón social de quien emite y cobra la factura.',
    '- rnc_proveedor: RNC (9 dígitos) o cédula (11 dígitos) del proveedor, solo números.',
    '- ncf: el NCF (B y 10 dígitos, ej. B0100004521) o e-NCF (E y 12 dígitos, ej. E310000000123), sin espacios ni guiones. Algunos sistemas lo imprimen con ceros delante (ej. 00000000B0100003467): devuelve solo B0100003467.',
    '- ncf_vence: la fecha de vencimiento del NCF ("Válida hasta" o "Vencimiento"), en AAAA-MM-DD.',
    '- fecha: fecha de emisión en formato AAAA-MM-DD (en la factura suele estar como DD/MM/AAAA).',
    '- itbis: total de ITBIS facturado, solo el número con punto decimal (ej. 2880.00).',
    '- total: el total de la factura que aparece al pie (Total DOP, Total RD$ o Total a pagar), solo el número con punto decimal. No uses "Balance" ni "Saldo": ese es el saldo de la cuenta del cliente, no el total de esta factura. Aunque el total esté corregido a mano, aquí va el impreso.',
    '- tachados: los renglones (artículos) que están tachados a mano, con una raya encima, porque se devolvieron o se cambiaron por otra cosa. Pon cada uno con su descripción y su importe (el monto de ese renglón, solo el número con punto decimal; "" si no se lee). Si no hay ninguno tachado, deja la lista vacía. Un renglón solo subrayado, marcado con un cotejo o con una nota al lado no está tachado.',
    '- condicion_pago: "contado" si la factura dice que la venta es de contado (Condición: Contado, Venta al contado, Pagado en efectivo); "credito" si dice crédito (Condición: Crédito, a 30 días…); "" si no lo dice.',
    '- cambio_de: si esta factura es por un cambio o una devolución de otra factura (dice cambio, sustitución o reemplazo, o menciona la factura original), el número o NCF de esa factura original; si no, "".',
    '- total_corregido: si el total se corrigió a mano (tachado y escrito otro, por renglones devueltos, cambiados o agregados a mano), el total nuevo escrito a mano, solo el número; si no, "".',
    '- moneda: "DOP" si está en pesos (RD$), "USD" si está en dólares (US$).',
    '- concepto: qué se está cobrando, máximo 80 caracteres.',
    AI_ITEMS_LINE,
    '- proyecto: la obra o proyecto; suele venir en campos como Nota, Obra, Proyecto o Referencia (ej. "Nota: CAPRI 2"). Si coincide con uno de los proyectos que ya existen (aunque esté escrito distinto, por ejemplo "capri II" y "Capri 2"), escribe el nombre exactamente como está en la lista; si no, escríbelo tal cual.',
    '- rnc_cliente: RNC del cliente o comprador al que va dirigida la factura, solo números.',
    '- referencia: número de orden de compra (OC), contrato o cubicación, si aparece, con su etiqueta (ej. "OC-0012" o "Cubicación 4"). Si menciona varias órdenes, ponlas todas (ej. "OC-0012, OC-0013").',
    '- es_factura: false solo si el archivo claramente no es una factura, nota ni recibo.',
    '- tipo_documento: "conduce" si es un conduce (nota de entrega o despacho de material: suele decir CONDUCE, viajes, chofer, placa, despachado por y recibido por) y no una factura; "devolucion" si es una hoja o nota de devolución de mercancía que deja un monto a favor del cliente y NO tiene NCF de nota de crédito (si tiene NCF B04 o E34 es "factura"); "factura" si es una factura, nota o recibo; "otro" si no es ninguno.',
    '- devolucion_numero: solo si es una hoja de devolución: su número.',
    '- conduce_numero, material, cantidad y viajes: solo si es un conduce: su número (ej. 39807), el material (ej. Grava), la cantidad con su unidad (ej. "5 m³") y la cantidad de viajes (solo el número). En un conduce, total es el total en dinero del conduce.',
    '- conduces: si es una factura y menciona números de conduce, escríbelos separados por coma (ej. "39807, 39811").',
  ].filter(Boolean).join('\n');
}
function matchProject(name) {
  const n = projKey(name);
  if (!n) return null;
  let best = null;
  for (const p of S.projects) {
    const pn = projKey(p.name);
    if (!pn) continue;
    if (pn === n) return p;
    if (!best && ((pn.length >= 4 && n.includes(pn)) || (n.length >= 4 && pn.includes(n)))) best = p;
  }
  return best;
}
// Los renglones que se leyeron: cantidad (número si lo es), unidad, descripción, precio e importe.
function aiItems(arr) {
  if (!Array.isArray(arr)) return null;
  const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' ? String(v) : '');
  const num = (v, max) => { const x = parseAmount(s(v, 40)); return isNum(x) && x >= 0 && x < max ? round2(x) : null; };
  return arr.map((x) => {
    const q = s(x && x.cantidad, 20), qn = parseAmount(q);
    return { qty: q === '' ? '' : isNum(qn) && /^[\d\s.,]+$/.test(q) ? qn : q.slice(0, 12), unit: s(x && x.unidad, 20), desc: s(x && x.descripcion, 160).replace(/\s+/g, ' '), price: num(x && x.precio, 1e10), total: num(x && x.importe, 1e12) };
  }).filter((x) => x.desc).slice(0, 120);
}
function parseAI(out, inv) {
  const o = out && typeof out === 'object' && !Array.isArray(out) ? out : {};
  const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' ? String(v) : '');
  const official = inv && (inv.fiscal === 'qr' || inv.fiscal === 'xml');
  const keep = (field) => official && inv[field] !== '' && inv[field] != null;
  const upd = { ai: 'done', notInvoice: o.es_factura === false };
  const sup = s(o.proveedor, 120); if (sup && !(inv && inv.supplier)) upd.supplier = sup;
  const rnc = RD.normRnc(o.rnc_proveedor); if ((rnc.length === 9 || rnc.length === 11) && !keep('rnc')) upd.rnc = rnc;
  const ncf = RD.normNcf(o.ncf); if (ncf && !keep('number')) upd.number = ncf;
  let venc = s(o.ncf_vence, 10); if (!ymd(venc)) venc = RD.dmyToIso(venc); if (ymd(venc) && !keep('ncfExpiry')) upd.ncfExpiry = venc;
  let f = s(o.fecha, 10);
  if (!ymd(f)) f = RD.dmyToIso(f);
  if (ymd(f) && !keep('date')) upd.date = f;
  const tot = parseAmount(s(o.total, 40)); if (isNum(tot) && tot >= 0 && tot < 1e12 && !keep('amount')) upd.amount = round2(tot);
  const itb = parseAmount(s(o.itbis, 40)); if (isNum(itb) && itb >= 0 && itb < 1e12 && !keep('itbis')) upd.itbis = round2(itb);
  if (o.moneda && !official) upd.currency = normCur(o.moneda);
  const con = s(o.concepto, 140); if (con) upd.concept = con;
  if (!(inv && inv.fiscal === 'xml' && Array.isArray(inv.items) && inv.items.length)) { const its = aiItems(o.articulos); if (its) upd.items = its; else if (!(inv && Array.isArray(inv.items))) upd.items = []; }
  const buyer = RD.normRnc(o.rnc_cliente); if ((buyer.length === 9 || buyer.length === 11) && !keep('buyerRnc')) upd.buyerRnc = buyer;
  const pname = s(o.proyecto, 80);
  const hasProject = inv && inv.projectId && S.projects.some((p) => p.id === inv.projectId);
  if (pname && !hasProject) { const m = matchProject(pname); if (m) { upd.projectId = m.id; upd.projectHint = ''; } else upd.projectHint = pname; }
  // Si la factura menciona su orden de compra (ej. "OC-0012"), queda enlazada; si no tenía obra, toma la de la orden.
  const refx = s(o.referencia, 60);
  const pid = upd.projectId || (hasProject ? inv.projectId : null);
  const ordRefs = refx && !(inv && inv.orderId && !inv.orderAuto) ? matchOrderRefs(refx, pid) : [];
  const ordRef = ordRefs[0] || null;
  if (ordRefs.length > 1) upd.moreOrders = ordRefs.slice(1).map((x) => x.id);
  if (ordRef) { upd.orderId = ordRef.id; upd.orderAuto = false; if (!pid && ordRef.projectId) { upd.projectId = ordRef.projectId; upd.projectHint = ''; } if (!upd.supplier && !(inv && inv.supplier) && ordRef.supplier) upd.supplier = ordRef.supplier; }
  else if (refx && !(inv && inv.ref)) upd.ref = refx;
  // Renglones tachados a mano (se devolvieron o se cambiaron): se anotan, el impreso queda aparte y, si hay un total corregido a mano, ese es el que se paga.
  const tach = (Array.isArray(o.tachados) ? o.tachados : []).map((x) => ({ desc: s(x && x.descripcion, 120), amount: parseAmount(s(x && x.monto, 40)) })).filter((x) => x.desc || isNum(x.amount)).slice(0, 40).map((x) => ({ desc: x.desc, amount: isNum(x.amount) && x.amount >= 0 && x.amount < 1e12 ? round2(x.amount) : null }));
  const fixed = parseAmount(s(o.total_corregido, 40));
  const printed = isNum(upd.amount) ? upd.amount : inv && isNum(inv.amount) ? inv.amount : null;
  const hasFix = isNum(fixed) && fixed > 0 && fixed < 1e12 && printed != null && Math.abs(fixed - printed) >= 0.01;
  if (tach.length || hasFix) {
    upd.struck = tach; upd.struckOk = false; upd.struckFixed = hasFix; upd.printedTotal = printed;
    if (hasFix && !keep('amount')) upd.amount = round2(fixed);
  }
  // Si la factura dice contado, se pregunta si ya se pagó (no se da por pagada sola).
  if (o.condicion_pago === 'contado' && inv && !inv.payMode && !S.payments.some((p) => (p.invoiceIds || []).includes(inv.id))) upd.termsCheck = true;
  // Si dice que es por el cambio de otra factura, se enlaza con ella (primero las del mismo proveedor).
  const cref = s(o.cambio_de, 60);
  if (cref && inv && !inv.changeOf) {
    const n = RD.normNcf(cref), dg = cref.replace(/\D/g, '');
    const sup = upd.supplier || inv.supplier || '', rn = upd.rnc || inv.rnc || '';
    const hits = S.invoices.filter((x) => x.id !== inv.id && x.number && (RD.normNcf(x.number) === n || (dg.length >= 4 && RD.normNcf(x.number).replace(/\D/g, '').endsWith(dg))));
    const hit = hits.find((x) => (rn && x.rnc && RD.normRnc(x.rnc) === RD.normRnc(rn)) || sameName(x.supplier, sup)) || (hits.length === 1 && RD.normNcf(hits[0].number) === n ? hits[0] : null);
    if (hit) upd.changeOf = hit.id; else upd.changeRef = cref;
  }
  const crefs = (s(o.conduces, 300).match(/\d{3,12}/g) || []).slice(0, 40);
  if (crefs.length) upd.conduceRefs = crefs;
  return signAmounts(upd, inv);
}
async function readWithAI(invId, input) {
  const ref = db.doc('invoices/' + invId);
  const imgs = input.images || (input.image ? [input.image] : []);
  if (!ai.hasKey() || (!imgs.length && !hasText(input.text))) { await ref.update({ ai: 'off' }).catch(() => {}); return 'off'; }
  let out;
  try {
    out = await ai.json(buildPrompt(input.text, imgs.length), { images: imgs, schema: AI_SCHEMA });
  } catch (e) {
    console.warn('lectura', e);
    if (e && AI_STOP.has(e.code)) { S.aiState = e.code === 'bad_key' ? 'badkey' : e.code; scheduleRender(); }
    await ref.update({ ai: e && e.code === 'no_key' ? 'off' : 'failed', aiErr: String((e && e.code) || '') }).catch(() => {});
    return 'failed';
  }
  if (S.aiState !== 'ok') { S.aiState = 'ok'; scheduleRender(); }
  const cur = S.invoices.find((x) => x.id === invId);
  if (!cur) return 'failed';
  if (out && out.tipo_documento === 'conduce' && canBeConduce(cur, out)) {
    try { await convertToConduce(cur, out); return 'conduce'; } catch (e) { console.error(e); }
  }
  if (out && out.tipo_documento === 'devolucion' && canBeConduce(cur, out)) {
    try { await convertToCredit(cur, out); return 'devolucion'; } catch (e) { console.error(e); }
  }
  const upd = parseAI(out, cur);
  upd.aiErr = '';
  if (!upd.orderId && !(cur.orderId && !cur.orderAuto)) {
    const merged = { ...cur, ...upd, orderId: null };
    const so = soleOpenOrder(merged, derive());
    if (so) {
      fillFromOrder(upd, merged, so);
      upd.orderAuto = true;
      // Mientras se guarda, otra lectura que termine al mismo tiempo no se lleva la misma orden.
      autoClaims.set(so.id, invId);
      setTimeout(() => { if (autoClaims.get(so.id) === invId) autoClaims.delete(so.id); }, 5000);
    }
  }
  { const ch = histDiff(cur, upd); upd.hist = histAdd(cur, histEntry('Datos leídos solos', ch)); }
  await dbw(() => ref.update(upd)).catch((e) => console.error(e));
  scheduleLink();
  return 'done';
}
async function aiInputFor(i) {
  let input = null;
  if (i.fileType === 'application/pdf') {
    const r = await inspectPdf(await (await getBlob(i.fileId)).arrayBuffer());
    input = { text: r.text, image: hasText(r.text) ? null : r.thumb };
  } else if (i.fileType && i.fileType.startsWith('image/')) input = { image: await getBlob(i.fileId), text: '' };
  if (!input) return null;
  // Las otras páginas de la factura también se leen (hasta 3 más).
  const extra = [];
  for (const x of (i.extraPages || []).slice(0, 3)) {
    try {
      if (String(x.fileType || '').startsWith('image/')) extra.push(await getBlob(x.fileId));
      else if (x.fileType === 'application/pdf') { const r = await inspectPdf(await (await getBlob(x.fileId)).arrayBuffer()); if (hasText(r.text)) input.text = (input.text || '') + '\n' + r.text; else if (r.thumb) extra.push(r.thumb); }
    } catch (e) { console.warn('página', e); }
  }
  if (extra.length) input.images = [...(input.image ? [input.image] : []), ...extra];
  return input;
}
let readingMany = false;
async function readMany(list, quiet) {
  if (!ai.hasKey()) { openSettings(); return; }
  if (readingMany || !list.length) return;
  readingMany = true;
  try {
    if (!quiet) toast(`Leyendo ${plural(list.length, 'factura', 'facturas')}…`);
    const jobs = [];
    for (const i of list) {
      try {
        const input = await aiInputFor(i);
        if (!input) continue;
        await db.doc('invoices/' + i.id).update({ ai: 'pending', aiErr: '' });
        jobs.push(enqueueAI({ invId: i.id, input }));
      } catch (e) { console.warn('lectura en lote', e); }
    }
    const res = await Promise.all(jobs);
    const ok = res.filter((r) => r === 'done' || r === 'conduce' || r === 'devolucion').length;
    const conv = res.filter((r) => r === 'conduce').length;
    const note = conv ? (conv === 1 ? ' Una era un conduce y quedó guardada como conduce.' : ` ${conv} eran conduces y quedaron guardados como conduces.`) : '';
    if (jobs.length) toast((ok === jobs.length ? `Listo: ${plural(ok, 'factura leída', 'facturas leídas')}.` : `Se leyeron ${ok} de ${jobs.length}. Las demás puedes intentarlas otra vez.`) + note);
  } finally { readingMany = false; }
}
/* ---------- los artículos de cada factura (para buscarla por lo que trae) ---------- */
const readableFile = (i) => !!i.fileId && (i.fileType === 'application/pdf' || String(i.fileType || '').startsWith('image/'));
// Las que todavía no tienen sus artículos leídos (las de antes de que la app los guardara).
const itemsMissing = (i) => !Array.isArray(i.items) && !i.notInvoice && i.ai !== 'pending' && (!!i.xmlId || readableFile(i));
const ITEMS_SCHEMA = { type: 'object', properties: { articulos: AI_ITEMS }, required: ['articulos'], additionalProperties: false };
function itemsPrompt(text, withImage) {
  const t = String(text || '').trim();
  return [
    'De esta factura de República Dominicana, saca solo sus renglones: lo que se compró.',
    withImage ? (withImage > 1 ? 'Las imágenes adjuntas son las páginas de la misma factura, en orden.' : 'La imagen adjunta es una foto o captura de la factura.') : `Este es el texto de la factura en PDF:\n<<<\n${t.slice(0, 9000)}\n>>>`,
    withImage && t ? `Texto que se pudo sacar del mismo archivo (puede estar incompleto):\n<<<\n${t.slice(0, 4000)}\n>>>` : '',
    AI_ITEMS_LINE,
  ].filter(Boolean).join('\n');
}
async function readItemsWithAI(invId, input) {
  const imgs = input.images || (input.image ? [input.image] : []);
  if (!ai.hasKey() || (!imgs.length && !hasText(input.text))) return 'off';
  if (S.itemsProg && S.itemsProg.stop) return 'failed';
  let out;
  try { out = await ai.json(itemsPrompt(input.text, imgs.length), { images: imgs, schema: ITEMS_SCHEMA }); } catch (e) {
    console.warn('artículos', e);
    if (e && AI_STOP.has(e.code)) { S.aiState = e.code === 'bad_key' ? 'badkey' : e.code; if (S.itemsProg) S.itemsProg.stop = true; scheduleRender(); }
    return 'failed';
  }
  if (S.aiState !== 'ok') { S.aiState = 'ok'; scheduleRender(); }
  const its = aiItems(out && out.articulos);
  if (!its || !S.invoices.some((x) => x.id === invId)) return 'failed';
  try { await dbw(() => db.doc('invoices/' + invId).update({ items: its, itemsClaim: '' })); } catch (e) { console.error(e); return 'failed'; }
  return 'done';
}
// Leer los artículos de varias facturas: las del XML salen del XML (sin la clave de API); las demás, con la lectura automática.
async function readItemsMany(list) {
  if (!list.length) return;
  if (S.itemsProg) { toast('Ya se están leyendo artículos; espera a que termine.'); return; }
  const xml = list.filter((i) => i.xmlId), rest = list.filter((i) => !i.xmlId && readableFile(i));
  if (!xml.length && !ai.hasKey()) { openSettings(); return; }
  const todo = [...xml, ...(ai.hasKey() ? rest : [])], skipped = ai.hasKey() ? 0 : rest.length;
  if (!todo.length) return;
  S.itemsProg = { n: 0, of: todo.length, ok: 0, stop: false };
  scheduleRender();
  toast(todo.length > 1 ? `Leyendo los artículos de ${plural(todo.length, 'factura', 'facturas')}…` : 'Leyendo los artículos de la factura…');
  const step = (r) => { S.itemsProg.n++; if (r === 'done') S.itemsProg.ok++; scheduleRender(); return r; };
  try {
    for (const i of xml) {
      let r = 'failed';
      try { const x = RD.parseEcfXml(await (await getBlob(i.xmlId)).text()); if (x) { await dbw(() => db.doc('invoices/' + i.id).update({ items: x.items || [] })); r = 'done'; } } catch (e) { console.warn('artículos del XML', e); }
      step(r);
    }
    const jobs = [];
    for (const i of todo.slice(xml.length)) {
      try {
        const input = await aiInputFor(i);
        if (!input) { step('failed'); continue; }
        jobs.push(enqueueAI({ itemsId: i.id, input }).then(step));
      } catch (e) { console.warn('artículos', e); step('failed'); }
    }
    await Promise.all(jobs);
    const { ok, of } = S.itemsProg;
    toast((ok === of ? (of === 1 ? 'Listo: se leyeron los artículos de la factura.' : `Listo: se leyeron los artículos de ${plural(ok, 'factura', 'facturas')}.`) : `Se leyeron los artículos de ${ok} de ${of}. Las demás puedes intentarlas otra vez.`) + (skipped ? ` Para las otras ${skipped}, agrega tu clave de API en Ajustes.` : ''));
  } finally { S.itemsProg = null; scheduleRender(); }
}
/* ---------- los artículos de las facturas de antes se leen solos ---------- */
// Las facturas leídas antes de que la app guardara sus renglones: se les leen solos los artículos, de una en una, mientras
// la app está abierta en el aparato que tiene la clave de API (las del XML, del XML, sin la clave). Lo que se manda a leer
// va primero. Se pausa en «Para hacer» o en Ajustes (cada aparato decide). Si dos aparatos tienen la clave, no la leen los dos.
const LS_ITEMS_AUTO = 'facturas.articulosSolos';
const itemsAutoOn = () => { try { return localStorage.getItem(LS_ITEMS_AUTO) !== '0'; } catch (e) { return true; } };
function setItemsAuto(on) {
  try { localStorage.setItem(LS_ITEMS_AUTO, on ? '1' : '0'); } catch (e) { /* sin almacenamiento */ }
  if (on) { itemsAutoFails.clear(); scheduleItemsAuto(300); }
  scheduleRender();
}
let devIdC = '';
function devId() {
  if (devIdC) return devIdC;
  try { devIdC = localStorage.getItem('facturas.aparato') || ''; if (!devIdC) { devIdC = Math.random().toString(36).slice(2, 10); localStorage.setItem('facturas.aparato', devIdC); } } catch (e) { devIdC = Math.random().toString(36).slice(2, 10); }
  return devIdC;
}
const ITEMS_CLAIM_MS = 20 * 60000;
const itemsAutoFails = new Map();
const claimedByOther = (i) => { const m = /^([^|]+)\|(\d+)$/.exec(String(i.itemsClaim || '')); return !!m && m[1] !== devId() && Date.now() - Number(m[2]) < ITEMS_CLAIM_MS; };
// Las que se pueden leer solas en este aparato (las nunca leídas se leen enteras con «Leer todas»).
const itemsAutoList = (D) => D.invoices.filter((i) => itemsMissing(i) && !needsReading(i) && (!!i.xmlId || ai.hasKey()));
const itemsAutoWants = (i) => (itemsAutoFails.get(i.id) || 0) < 2 && !claimedByOther(i) && (!!i.xmlId || S.aiState === 'ok');
let itemsAutoBusy = false, itemsAutoT = null;
function scheduleItemsAuto(ms = 2500) { if (!itemsAutoT && !itemsAutoBusy) itemsAutoT = setTimeout(itemsAutoStep, ms); }
async function itemsAutoStep() {
  itemsAutoT = null;
  if (itemsAutoBusy || !itemsAutoOn() || !navigator.onLine || S.dbState !== 'ready' || !S.got.invoices || !canEdit()) return;
  // Lo que se manda a leer (facturas nuevas, «Leer todas», un conduce) va primero.
  if (aiJobs.length || aiRunning || readingMany || S.itemsProg) { scheduleItemsAuto(4000); return; }
  const next = itemsAutoList(derive()).filter(itemsAutoWants).sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')))[0];
  if (!next) return;
  itemsAutoBusy = true;
  let r = 'failed';
  try {
    if (next.xmlId) {
      const x = RD.parseEcfXml(await (await getBlob(next.xmlId)).text());
      if (x) { await dbw(() => db.doc('invoices/' + next.id).update({ items: x.items || [] })); r = 'done'; }
    } else {
      await dbw(() => db.doc('invoices/' + next.id).update({ itemsClaim: devId() + '|' + Date.now() }));
      const input = await aiInputFor(next);
      if (input) r = await enqueueAI({ itemsId: next.id, input });
    }
  } catch (e) { console.warn('artículos solos', e); }
  itemsAutoBusy = false;
  if (r !== 'done') itemsAutoFails.set(next.id, (itemsAutoFails.get(next.id) || 0) + 1);
  scheduleRender();
  scheduleItemsAuto(r === 'done' ? 600 : 15000);
}
// Cuántas facturas faltan por leer sus artículos, de cuántas (las nunca leídas van aparte, con «Leer todas»), en todos los
// aparatos: en el que tiene la clave se están leyendo; en los demás se ve cómo avanza (y si otro aparato las está leyendo).
function itemsStatus(D) {
  const pool = D.invoices.filter((i) => !i.notInvoice && i.ai !== 'pending' && (!!i.xmlId || readableFile(i)) && !needsReading(i));
  const left = pool.filter((i) => !Array.isArray(i.items));
  return { total: pool.length, left: left.length, elsewhere: left.some(claimedByOther) };
}
const LS_ITEMS_OK = 'facturas.articulosListoVisto';
let itemsLeftPrev = null;
function itemsLineHTML(D) {
  const st = itemsStatus(D);
  if (!st.total) return '';
  // Cuando se terminan, avisa una vez; y el «listos» se queda hasta que se toca «Ok».
  if (itemsLeftPrev > 0 && !st.left) toast(`Listo: ya se leyeron los artículos de todas las facturas (${st.total}). El buscador las encuentra por lo que traen.`);
  itemsLeftPrev = st.left;
  if (st.left) lsSet(LS_ITEMS_OK, '');
  const pct = Math.round(((st.total - st.left) / st.total) * 100);
  const bar = `<span class="ti-bar" role="progressbar" aria-label="Artículos leídos" aria-valuemin="0" aria-valuemax="${st.total}" aria-valuenow="${st.total - st.left}"><i style="width:${pct}%"></i></span>`;
  if (!st.left) return lsGet(LS_ITEMS_OK) ? '' : `<div class="todo-items done" id="todo-items"><span class="grow"><b>Artículos de las facturas: listos.</b> No falta ninguna: las ${st.total} tienen sus artículos leídos, y el buscador las encuentra por lo que traen.</span><button type="button" class="btn sm" data-act="items-done-ok">Ok</button>${bar}</div>`;
  const btn = (act, label) => `<button type="button" class="btn sm" data-act="${act}">${label}</button>`;
  let tail = 'Se están leyendo solos, de una en una.', b2 = btn('items-auto-off', 'Pausar');
  if (!ai.hasKey()) { tail = st.elsewhere ? 'Se están leyendo en otro aparato.' : 'Se leen solos en el aparato que tiene la clave de API, mientras la app está abierta ahí.'; b2 = ''; }
  else if (!itemsAutoOn()) { tail = 'En pausa.'; b2 = btn('items-auto-on', 'Leerlos solos'); }
  else if (S.aiState !== 'ok') { tail = 'La lectura se detuvo: mira el aviso de arriba.'; b2 = ''; }
  else if (!navigator.onLine) { tail = 'Sin internet: sigue sola cuando vuelva.'; b2 = ''; }
  return `<div class="todo-items" id="todo-items"><span class="grow"><b>Artículos de las facturas: faltan ${st.left} de ${st.total}.</b> ${tail}</span>${b2}${bar}</div>`;
}
function itemsStatusText(D) {
  const st = itemsStatus(D);
  if (!st.total) return '';
  if (!st.left) return `Listo: no falta ninguna, las ${st.total} facturas tienen sus artículos leídos.`;
  return `Faltan los artículos de ${st.left} de ${st.total} facturas.` + (!ai.hasKey() ? ' Se leen en el aparato que tiene la clave de API.' : !itemsAutoOn() ? ' En pausa.' : ' Se están leyendo solos.');
}
// Las que no se pudieron leer por falta de internet se leen solas cuando vuelve la conexión.
function retryOffline() {
  if (!ai.hasKey() || !navigator.onLine || S.dbState !== 'ready') return;
  const list = S.invoices.filter((i) => i.ai === 'failed' && i.aiErr === 'offline');
  for (const c of S.conduces.filter((x) => x.ai === 'failed' && x.aiErr === 'offline')) {
    aiInputFor(c).then((input) => (input ? db.doc('conduces/' + c.id).update({ ai: 'pending', aiErr: '' }).then(() => enqueueAI({ condId: c.id, input })) : null)).catch((e) => console.warn(e));
  }
  if (!list.length) return;
  toast(`Volvió el internet: leyendo ${plural(list.length, 'factura pendiente', 'facturas pendientes')}…`);
  readMany(list, true);
}
async function rereadInvoice(id, btn) {
  const i = S.invoices.find((x) => x.id === id);
  if (!i) return;
  if (!ai.hasKey()) { openSettings(); return; }
  btn.disabled = true;
  btn.textContent = 'Leyendo…';
  try {
    const input = await aiInputFor(i);
    if (!input) { toast('Esta factura viene del XML; no hace falta leerla.'); return; }
    await db.doc('invoices/' + id).update({ ai: 'pending' });
    if (S.sheet && S.sheet.type === 'inv' && S.sheet.id === id) S.sheet.dirty = false;
    const r = await enqueueAI({ invId: id, input });
    toast(r === 'done' ? 'Listo: datos leídos otra vez' : r === 'conduce' ? 'Era un conduce, no una factura: quedó guardado como conduce.' : r === 'devolucion' ? 'Era una hoja de devolución: quedó como saldo a favor (en Pagos).' : 'No se pudo leer esta factura');
  } catch (e) {
    console.error(e);
    toast('No se pudo leer esta factura');
    await db.doc('invoices/' + id).update({ ai: 'failed' }).catch(() => {});
  }
}

/* ---------- acciones de datos ---------- */
async function ensureProject(name) {
  const clean = String(name || '').trim().slice(0, 80);
  if (!clean) return null;
  const m = S.projects.find((p) => projKey(p.name) === projKey(clean));
  if (m) return m.id;
  const ref = db.collection('projects').doc();
  await dbw(() => ref.set({ name: clean, createdAt: new Date().toISOString() }));
  return ref.id;
}
async function saveInvoice(form) {
  const id = form.dataset.id;
  const inv = S.invoices.find((x) => x.id === id);
  if (!inv) return;
  const btn = $('#inv-save');
  btn.disabled = true;
  try {
    let projectId = $('#f-proj').value;
    if (projectId === '__new') {
      const name = $('#f-newproj').value.trim();
      if (!name) { toast('Escribe el nombre del proyecto nuevo.'); $('#f-newproj').focus(); btn.disabled = false; return; }
      projectId = await ensureProject(name);
    }
    const amtRaw = $('#f-amt').value.trim(), itbRaw = $('#f-itbis').value.trim();
    const amt = parseAmount(amtRaw), itb = parseAmount(itbRaw);
    if ((amtRaw && amt == null) || (itbRaw && itb == null)) { toast('Revisa los montos: escribe solo números.'); btn.disabled = false; return; }
    const date = $('#f-date').value;
    const upd = {
      projectId: projectId || null,
      supplier: $('#f-sup').value.trim().slice(0, 120),
      rnc: RD.normRnc($('#f-rnc').value).slice(0, 11),
      number: RD.normNcf($('#f-num').value).slice(0, 19),
      date: ymd(date) ? date : '',
      amount: amt == null ? null : round2(amt),
      itbis: itb == null ? null : round2(itb),
      currency: normCur($('#f-cur').value),
      concept: $('#f-con').value.trim().slice(0, 140),
      ref: $('#f-ref').value.trim().slice(0, 60),
      orderId: $('#f-order') ? $('#f-order').value || null : inv.orderId || null,
      notInvoice: false,
      ...(() => {
        const m = $('#f-paymode') ? $('#f-paymode').value : inv.payMode || '';
        if (!m) return { payMode: '', termsCheck: false };
        const pd = $('#f-paiddate').value;
        return { payMode: m, payMethod: $('#f-paymethod').value, paidBy: $('#f-paidby').value.trim().slice(0, 60), paidDate: ymd(pd) ? pd : $('#f-date').value || todayISO(), termsCheck: false };
      })(),
    };
    if (upd.payMode === 'reponer' && !upd.paidBy) { toast('Escribe a quién hay que reponérselo.'); $('#f-paidby').focus(); btn.disabled = false; return; }
    if (upd.payMode && (inv.payMode || '') !== upd.payMode && S.payments.some((p) => (p.invoiceIds || []).includes(id))) { const p = S.payments.find((x) => (x.invoiceIds || []).includes(id)); toast(`Está en el pago «${p.name || 'Pago'}». Si ya se pagó aparte, primero quítala de ese pago.`); btn.disabled = false; return; }
    signAmounts(upd);
    { const more = Array.isArray(inv.moreOrders) ? inv.moreOrders : []; if (more.length) { if (!upd.orderId) { upd.orderId = more[0]; upd.moreOrders = more.slice(1); } else upd.moreOrders = more.filter((x) => x !== upd.orderId); } }
    const ordSel = upd.orderId ? S.orders.find((x) => x.id === upd.orderId) : null;
    if (ordSel) { if (!upd.projectId && ordSel.projectId) upd.projectId = ordSel.projectId; if (!upd.supplier && ordSel.supplier) upd.supplier = ordSel.supplier; if (!upd.concept) upd.concept = itemsSummary(ordSel.items); }
    upd.orderAuto = false;
    if (!upd.orderId && orderIdsOf(inv).length) upd.orderOff = true; else if (upd.orderId) upd.orderOff = false;
    if (upd.projectId) upd.projectHint = '';
    if (inv.ai === 'pending' || inv.ai === 'failed') upd.ai = 'off';
    const ch = histDiff(inv, upd), pmCh = (inv.payMode || '') !== upd.payMode;
    if (Object.keys(ch).length || pmCh) upd.hist = histAdd(inv, histEntry('Cambiada a mano' + (pmCh ? ' · ' + payText(upd).toLowerCase() : ''), ch));
    await dbw(() => db.doc('invoices/' + id).update(upd));
    closeSheet();
    toast('Factura guardada');
    scheduleLink();
  } catch (e) {
    console.error(e);
    toast(dbErr(e));
    btn.disabled = false;
  }
}
async function deleteInvoice(id) {
  const i = derive().invoices.find((x) => x.id === id);
  if (!i) return;
  if (i.status === 'pagada') { toast('Esta factura ya está pagada; no se puede eliminar.'); return; }
  const raw = S.invoices.find((x) => x.id === id);
  const condIds = S.conduces.filter((x) => x.invoiceId === id).map((c) => c.id);
  const ok = await write(async () => {
    if (i.pay) await db.doc('payments/' + i.pay.id).update({ invoiceIds: (i.pay.invoiceIds || []).filter((x) => x !== id) });
    for (const cid of condIds) await db.doc('conduces/' + cid).update({ invoiceId: null, auto: false });
    await toTrash('invoice', raw, [i.supplier || 'Sin proveedor', i.number ? 'NCF ' + RD.normNcf(i.number) : '', isNum(i.amount) ? money(i.amount, i.currency) : ''].filter(Boolean).join(' · '), { condIds, payId: i.pay ? i.pay.id : null });
    await db.doc('invoices/' + id).delete();
  });
  if (!ok) return;
  closeSheet();
  // Los archivos se quedan mientras esté en la papelera.
  toastAct('Factura movida a la papelera', 'Deshacer', () => undoTrash('invoice', id));
}
/* ---------- conduces: guardar, leer y enlazar ---------- */
let condTarget = null;
const convertedTo = new Map();
// Foto o PDF listos para guardar (lo mismo que se hace con las facturas).
async function prepFile(f) {
  const name = String(f.name || ''), type = String(f.type || '').toLowerCase();
  const isPdf = type === 'application/pdf' || /\.pdf$/i.test(name);
  const isImg = !isPdf && (type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|bmp)$/i.test(name));
  if (!isPdf && !isImg) throw new UserError('Solo se pueden agregar fotos o PDF');
  if (isPdf) {
    if (f.size > 25 * 1048576) throw new UserError('El PDF pesa más de 25 MB');
    const bytes = await f.arrayBuffer();
    let r = null;
    try { r = await inspectPdf(bytes); } catch (e) { console.warn('PDF', e); }
    if (r && r.creator === PDF_CREATOR) throw new UserError('Este PDF lo hizo esta app; no es un conduce');
    return { blob: new Blob([bytes], { type: 'application/pdf' }), ftype: 'application/pdf', thumb: r ? r.thumb : null, pages: r ? r.pages : 1, text: r ? r.text : '', aiImage: r && r.thumb && !hasText(r.text) ? r.thumb : null };
  }
  const r = await prepImage(f);
  return { blob: r.blob, ftype: 'image/jpeg', thumb: null, pages: 1, text: '', aiImage: r.blob };
}
async function addConduceFiles(files, invId) {
  if (!canUpload()) { toast('Espera a que carguen tus datos.'); return; }
  const inv = invId ? S.invoices.find((x) => x.id === invId) : null;
  const list = [...files].filter((f) => f && f.size > 0);
  if (!list.length) return;
  toast(list.length === 1 ? 'Guardando el conduce…' : `Guardando ${list.length} conduces…`);
  let n = 0;
  for (const f of list) {
    try {
      const p = await prepFile(f);
      const up = await assets.upload(p.blob, { type: p.ftype });
      let thumbId = null;
      if (p.thumb) { try { thumbId = (await assets.upload(p.thumb, { type: 'image/jpeg' })).id; } catch (e) { console.warn('miniatura', e); } }
      const willRead = ai.hasKey() && (!!p.aiImage || hasText(p.text));
      const pf = S.projectFilter !== 'all' && S.projectFilter !== 'none' ? S.projectFilter : null;
      const doc = {
        invoiceId: inv ? inv.id : null, projectId: (inv && inv.projectId) || pf, projectHint: '', supplier: (inv && inv.supplier) || '', rnc: (inv && RD.normRnc(inv.rnc)) || '',
        number: '', date: '', total: null, currency: inv ? normCur(inv.currency) : 'DOP', material: '', qty: '', trips: null,
        fileId: up.id, fileType: p.ftype, thumbId, pages: p.pages, fileName: String(f.name || '').slice(0, 120), createdAt: new Date().toISOString(), ai: willRead ? 'pending' : 'off', aiErr: '', auto: false,
      };
      const ref = db.collection('conduces').doc();
      await dbw(() => ref.set(doc));
      n++;
      if (willRead) enqueueAI({ condId: ref.id, input: { image: p.aiImage, text: p.text } });
    } catch (e) {
      if (e instanceof UserError) console.warn(e.message); else console.error(e);
      toast(list.length > 1 ? `${f.name || 'Un archivo'}: ${upErr(e)}` : upErr(e));
    }
  }
  if (!n) return;
  toast(inv ? (n === 1 ? 'Conduce agregado a la factura' : `${n} conduces agregados a la factura`) : (n === 1 ? 'Conduce guardado; espera su factura' : `${n} conduces guardados; esperan su factura`));
  if (inv) refreshInvCondBox(inv.id); else scheduleLink();
}
const COND_FIELDS = ['numero', 'fecha', 'proveedor', 'rnc_proveedor', 'proyecto', 'orden', 'material', 'cantidad', 'viajes', 'total', 'moneda'];
const COND_SCHEMA = {
  type: 'object',
  properties: {
    numero: { type: 'string' }, fecha: { type: 'string' }, proveedor: { type: 'string' }, rnc_proveedor: { type: 'string' }, proyecto: { type: 'string' }, orden: { type: 'string' },
    material: { type: 'string' }, cantidad: { type: 'string' }, viajes: { type: 'string' }, total: { type: 'string' }, moneda: { type: 'string', enum: ['DOP', 'USD', 'EUR', ''] },
  },
  required: COND_FIELDS,
  additionalProperties: false,
};
function buildCondPrompt(text, withImage) {
  const names = S.projects.map((p) => p.name).filter(Boolean);
  const t = String(text || '').trim();
  return [
    'Lee este conduce de República Dominicana (la nota de entrega o despacho de material que acompaña una factura) y saca sus datos.',
    withImage ? 'La imagen adjunta es una foto del conduce; puede estar llenado a mano.' : `Este es el texto del conduce en PDF:\n<<<\n${t.slice(0, 9000)}\n>>>`,
    withImage && t ? `Texto que se pudo sacar del mismo archivo (puede estar incompleto):\n<<<\n${t.slice(0, 4000)}\n>>>` : '',
    'Proyectos u obras que ya existen: ' + (names.length ? JSON.stringify(names.slice(0, 200)) : '(todavía ninguno)'),
    'Llena cada campo así (usa "" si el dato no aparece):',
    '- numero: el número del conduce (ej. 39807), solo el número.',
    '- fecha: la fecha del conduce en formato AAAA-MM-DD (en el conduce suele estar como DD-MM-AAAA).',
    '- proveedor: el nombre de la empresa que despacha (la del membrete), no el del cliente.',
    '- rnc_proveedor: el RNC de esa empresa si aparece, solo números.',
    '- proyecto: el proyecto u obra; si coincide con uno de la lista (aunque esté escrito distinto), escríbelo exactamente como en la lista.',
    '- orden: el número de la orden de compra si el conduce la menciona (ej. "OC-0012" u "Orden 12"), como está escrito; "" si no la menciona.',
    '- material: el material o servicio (ej. Grava, Arena lavada, Relleno).',
    '- cantidad: la cantidad con su unidad, como está escrita (ej. "5 m³").',
    '- viajes: la cantidad de viajes, solo el número.',
    '- total: el total en dinero del conduce, solo el número con punto decimal (ej. 8000.00).',
    '- moneda: "DOP" si está en pesos (RD$), "USD" si está en dólares.',
  ].filter(Boolean).join('\n');
}
function parseCondAI(out, c, force) {
  const o = out && typeof out === 'object' && !Array.isArray(out) ? out : {};
  const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' ? String(v) : '');
  const upd = { ai: 'done', aiErr: '' };
  const num = s(o.numero, 30).replace(/^(no\.?|n[º°o]\.?|#)\s*/i, ''); if (num && (force || !c.number)) upd.number = num;
  let f = s(o.fecha, 10); if (!ymd(f)) f = RD.dmyToIso(f); if (ymd(f) && (force || !c.date)) upd.date = f;
  const sup = s(o.proveedor, 120); if (sup && (force || !c.supplier)) upd.supplier = sup;
  const rnc = RD.normRnc(o.rnc_proveedor); if ((rnc.length === 9 || rnc.length === 11) && (force || !c.rnc)) upd.rnc = rnc;
  const oref = s(o.orden, 40); if (oref) upd.orderRef = oref;
  const mat = s(o.material, 60); if (mat) upd.material = mat;
  const qty = s(o.cantidad, 30); if (qty) upd.qty = qty;
  const tr = parseAmount(s(o.viajes, 10)); if (isNum(tr) && tr > 0 && tr < 1000) upd.trips = tr;
  const tot = parseAmount(s(o.total, 40)); if (isNum(tot) && tot >= 0 && tot < 1e12) upd.total = round2(tot);
  if (o.moneda) upd.currency = normCur(o.moneda);
  const pname = s(o.proyecto, 80);
  if (pname && !(c.projectId && S.projects.some((p) => p.id === c.projectId))) { const m = matchProject(pname); if (m) { upd.projectId = m.id; upd.projectHint = ''; } else upd.projectHint = pname; }
  return upd;
}
async function readConduceWithAI(condId, input) {
  const ref = db.doc('conduces/' + condId);
  const useImg = !!input.image;
  if (!ai.hasKey() || (!useImg && !hasText(input.text))) { await ref.update({ ai: 'off' }).catch(() => {}); return 'off'; }
  let out;
  try {
    out = await ai.json(buildCondPrompt(input.text, useImg), { images: useImg ? [input.image] : [], schema: COND_SCHEMA });
  } catch (e) {
    console.warn('lectura del conduce', e);
    if (e && AI_STOP.has(e.code)) { S.aiState = e.code === 'bad_key' ? 'badkey' : e.code; scheduleRender(); }
    await ref.update({ ai: e && e.code === 'no_key' ? 'off' : 'failed', aiErr: String((e && e.code) || '') }).catch(() => {});
    return 'failed';
  }
  if (S.aiState !== 'ok') { S.aiState = 'ok'; scheduleRender(); }
  const cur = S.conduces.find((x) => x.id === condId);
  if (!cur) return 'failed';
  await dbw(() => ref.update(parseCondAI(out, cur, !!input.force))).catch((e) => console.error(e));
  scheduleLink();
  return 'done';
}
async function rereadConduce(id, btn) {
  const c = S.conduces.find((x) => x.id === id);
  if (!c) return;
  if (!ai.hasKey()) { openSettings(); return; }
  btn.disabled = true;
  btn.textContent = 'Leyendo…';
  try {
    const input = await aiInputFor(c);
    if (!input) return;
    await db.doc('conduces/' + id).update({ ai: 'pending', aiErr: '' });
    if (S.sheet && S.sheet.type === 'cond' && S.sheet.id === id) S.sheet.dirty = false;
    const r = await enqueueAI({ condId: id, input: { ...input, force: true } });
    toast(r === 'done' ? 'Listo: datos leídos otra vez' : 'No se pudo leer este conduce');
  } catch (e) {
    console.error(e);
    toast('No se pudo leer este conduce');
    await db.doc('conduces/' + id).update({ ai: 'failed' }).catch(() => {});
  }
}
// Una "factura" que en realidad es un conduce: se guarda como conduce con el mismo archivo.
const canBeConduce = (inv, out) => !inv.fiscal && !RD.normNcf(out && out.ncf) && !S.payments.some((p) => (p.invoiceIds || []).includes(inv.id));
async function convertToConduce(inv, out) {
  const c = {
    invoiceId: null, projectId: inv.projectId || null, projectHint: inv.projectHint || '', supplier: inv.supplier || '', rnc: RD.normRnc(inv.rnc) || '',
    number: '', date: inv.date || '', total: isNum(inv.amount) ? inv.amount : null, currency: normCur(inv.currency), material: '', qty: '', trips: null,
    fileId: inv.fileId, fileType: inv.fileType, thumbId: inv.thumbId || null, pages: inv.pages || 1, fileName: inv.fileName || '',
    createdAt: inv.createdAt || new Date().toISOString(), ai: 'off', aiErr: '', auto: false, fromInvoice: true,
  };
  if (out) Object.assign(c, parseCondAI({ numero: out.conduce_numero, fecha: out.fecha, proveedor: out.proveedor, rnc_proveedor: out.rnc_proveedor, proyecto: out.proyecto, orden: out.referencia, material: out.material, cantidad: out.cantidad, viajes: out.viajes, total: out.total, moneda: out.moneda }, c, true));
  const ref = db.collection('conduces').doc();
  await dbw(async () => { await ref.set(c); await db.doc('invoices/' + inv.id).delete(); });
  convertedTo.set(inv.id, ref.id);
  scheduleLink();
  return ref.id;
}
async function invoiceToConduce(id) {
  const i = S.invoices.find((x) => x.id === id);
  if (!i) return;
  if (S.payments.some((p) => (p.invoiceIds || []).includes(id))) { toast('Está en un pago; quítala del pago primero.'); return; }
  try {
    const cid = await convertToConduce(i, null);
    closeSheet();
    toast('Listo: quedó guardado como conduce');
    if (ai.hasKey()) {
      const input = await aiInputFor(i).catch(() => null);
      if (input) { await db.doc('conduces/' + cid).update({ ai: 'pending' }); enqueueAI({ condId: cid, input: { ...input, force: true } }); }
    }
    setTimeout(() => openConduce(cid), 450);
  } catch (e) {
    console.error(e);
    toast(dbErr(e));
  }
}
const linkConduce = (condId, invId) => linkConduces([condId], invId);
async function linkConduces(ids, invId) {
  const inv = S.invoices.find((x) => x.id === invId);
  const cs = ids.map((id) => S.conduces.find((x) => x.id === id)).filter(Boolean);
  if (!inv || !cs.length) return;
  const ok = await write(async () => {
    for (const c of cs) await db.doc('conduces/' + c.id).update({ invoiceId: invId, auto: false, noAuto: false, projectId: c.projectId || inv.projectId || null });
    const withP = cs.find((c) => c.projectId);
    if (!inv.projectId && withP) await db.doc('invoices/' + invId).update({ projectId: withP.projectId, projectHint: '' });
  }, cs.length > 1 ? `${cs.length} conduces adjuntados a la factura` : 'Conduce adjuntado a la factura');
  if (ok) refreshInvCondBox(invId);
}
async function saveConduce(form) {
  const id = form.dataset.id;
  const c = S.conduces.find((x) => x.id === id);
  if (!c) return;
  const btn = $('#cond-save');
  btn.disabled = true;
  const totRaw = $('#c-total').value.trim(), trRaw = $('#c-trips').value.trim();
  const tot = parseAmount(totRaw), tr = parseAmount(trRaw);
  if ((totRaw && tot == null) || (trRaw && tr == null)) { toast('Revisa el total y los viajes: escribe solo números.'); btn.disabled = false; return; }
  const date = $('#c-date').value;
  const invoiceId = $('#c-inv').value || null;
  const ordNow = $('#c-ord') ? $('#c-ord').value || null : null, ordWas = (derive().conduces.find((x) => x.id === id) || {}).order;
  const upd = {
    invoiceId, number: $('#c-num').value.trim().slice(0, 30), date: ymd(date) ? date : '', supplier: $('#c-sup').value.trim().slice(0, 120), projectId: $('#c-proj').value || null,
    material: $('#c-mat').value.trim().slice(0, 60), qty: $('#c-qty').value.trim().slice(0, 30), trips: tr == null ? null : tr, total: tot == null ? null : round2(tot),
  };
  if ($('#c-kind')) { upd.kind = $('#c-kind').value === 'equipo' ? 'equipo' : 'material'; upd.returnedAt = upd.kind === 'equipo' && ymd($('#c-ret').value) ? $('#c-ret').value : ''; }
  if (upd.projectId) upd.projectHint = '';
  // Si se cambió (o se quitó) la factura a mano, la app no lo vuelve a enlazar sola.
  if (invoiceId !== (c.invoiceId || null)) { upd.auto = false; upd.noAuto = !invoiceId; }
  // La orden, solo si se cambió a mano (si se quitó, la app no le pone otra sola).
  if ($('#c-ord') && ordNow !== (ordWas ? ordWas.id : null)) { upd.orderId = ordNow; upd.orderAuto = false; upd.noOrderAuto = !ordNow; const o = ordNow ? S.orders.find((x) => x.id === ordNow) : null; if (o && !upd.projectId && o.projectId) upd.projectId = o.projectId; }
  if (c.ai === 'pending' || c.ai === 'failed') upd.ai = 'off';
  const inv = invoiceId ? S.invoices.find((x) => x.id === invoiceId) : null;
  const ok = await write(async () => {
    await db.doc('conduces/' + id).update(upd);
    if (inv && !inv.projectId && upd.projectId) await db.doc('invoices/' + inv.id).update({ projectId: upd.projectId, projectHint: '' });
  }, 'Conduce guardado');
  if (!ok) { btn.disabled = false; return; }
  closeSheet();
  // Si se le puso una orden a mano que lleva más conduces, primero se enlazan solos los que se puedan y luego se propone el otro.
  if (upd.orderId) setTimeout(async () => { await linkPendingConduces().catch((e) => console.warn('conduces', e)); suggestOtherConds(upd.orderId); }, 200);
  else scheduleLink();
}
async function deleteConduce(id) {
  const c = S.conduces.find((x) => x.id === id);
  if (!c) return;
  if (!(await write(async () => { await toTrash('conduce', c, [condTitle(c), c.supplier, isNum(c.total) ? money(c.total, c.currency) : ''].filter(Boolean).join(' · ')); await db.doc('conduces/' + id).delete(); }))) return;
  closeSheet();
  toastAct('Conduce movido a la papelera', 'Deshacer', () => undoTrash('conduce', id));
}
// Después de leer o guardar algo: los conduces que esperan factura se enlazan solos si la encuentran.
// Si en una vuelta se enlazó algo, se da otra (hasta 3): un enlace puede abrir otro (conduce → orden → factura).
let linkT = 0, linkRounds = 0;
function scheduleLink(again) {
  if (!again) linkRounds = 0;
  clearTimeout(linkT);
  linkT = setTimeout(() => { linkPendingConduces().then((n) => { if (n && linkRounds < 3) { linkRounds++; scheduleLink(true); } }).catch((e) => console.warn('conduces', e)); }, 400);
}
async function linkPendingConduces() {
  if (!db || !S.got.conduces || !S.got.invoices || !canEdit()) return 0;
  const D = derive(), claimed = new Set(), filled = new Set();
  let wrote = 0;
  // 1) Facturas que juntan varios conduces sin decir sus números: los que suman lo mismo que la factura.
  for (const inv of D.invoices) {
    const set = condSumSet(inv, D, claimed);
    if (!set) continue;
    filled.add(inv.id);
    for (const c of set) {
      claimed.add(c.id);
      const upd = { invoiceId: inv.id, auto: true, autoWhy: 'suma' };
      if (!c.projectId && inv.projectId) upd.projectId = inv.projectId;
      await dbw(() => db.doc('conduces/' + c.id).update(upd));
      wrote++;
    }
    const withP = set.find((c) => c.projectId);
    if (!inv.projectId && withP) await dbw(() => db.doc('invoices/' + inv.id).update({ projectId: withP.projectId, projectHint: '' }));
  }
  // 2) Cada conduce que espera: la factura que menciona su número, la del mismo monto o la que se agregó junto con él.
  for (const c of D.conduces) {
    if (c.invoiceId || c.noAuto || c.ai === 'pending' || claimed.has(c.id)) continue;
    const m = conduceMatch(c, D, filled);
    if (!m) continue;
    const upd = { invoiceId: m.inv.id, auto: true, autoWhy: m.why };
    if (!c.projectId && m.inv.projectId) upd.projectId = m.inv.projectId;
    await dbw(() => db.doc('conduces/' + c.id).update(upd));
    wrote++;
    if (!m.inv.projectId && c.projectId) await dbw(() => db.doc('invoices/' + m.inv.id).update({ projectId: c.projectId, projectHint: '' }));
    const q = S.queue.find((x) => x.condId === c.id);
    if (q) { q.msg = `adjuntado a la factura de ${m.inv.supplier || 'su proveedor'}`; renderQueue(); }
  }
  return wrote + (await linkCondOrders());
}
// Cada conduce sin orden: la que menciona su número o la de su proveedor y material que todavía espera material (una
// orden de 10 m³ recibe 2 conduces de 5 m³). Y la factura sin orden toma la de sus conduces.
async function linkCondOrders() {
  let D = derive(), wrote = 0;
  const added = new Map();
  for (const c of D.conduces) {
    if (c.order || c.noOrderAuto || c.ai === 'pending' || c.equipo) continue;
    const byRef = c.orderRef ? matchOrderRefs('orden ' + c.orderRef, c.projectId).filter((o) => o.status !== 'anulada') : [];
    const pick = byRef.length === 1 ? { o: byRef[0], why: 'numero' } : condOrderFor(c, D, added);
    if (!pick) continue;
    const o = pick.o;
    // Lo que este conduce le suma a la orden (para el siguiente conduce de esta misma vuelta).
    const a = added.get(o.id) || { m3: 0, trips: 0 };
    a.m3 += condM3(c) || condTrips(c) * TRIP_M3; a.trips += condTrips(c);
    added.set(o.id, a);
    const upd = { orderId: o.id, orderAuto: true, orderWhy: pick.why };
    if (!c.projectId && o.projectId) { upd.projectId = o.projectId; upd.projectHint = ''; }
    if (!c.supplier && o.supplier) upd.supplier = o.supplier;
    await dbw(() => db.doc('conduces/' + c.id).update(upd));
    wrote++;
  }
  D = derive();
  for (const i of D.invoices) {
    if (i.orders.length || i.noOrder || i.orderOff || i.status === 'pagada' || isCreditNcf(i.number)) continue;
    const ids = [...new Set((i.conduces || []).map((c) => c.orderId).filter((x) => x && D.orderById.has(x) && D.orderById.get(x).status !== 'anulada'))];
    if (!ids.length) continue;
    const raw = S.invoices.find((x) => x.id === i.id);
    const upd = fillFromOrder({}, raw, S.orders.find((x) => x.id === ids[0]));
    Object.assign(upd, { moreOrders: ids.slice(1), orderAuto: true, orderWhy: 'conduce', noOrder: false });
    await dbw(() => db.doc('invoices/' + i.id).update(upd));
    wrote++;
  }
  return wrote;
}
async function setCondOrders(ids, orderId) {
  const o = S.orders.find((x) => x.id === orderId), cs = ids.map((id) => S.conduces.find((x) => x.id === id)).filter(Boolean);
  if (!o || !cs.length) return false;
  const ok = await write(async () => {
    for (const c of cs) { const upd = { orderId: o.id, orderAuto: false, noOrderAuto: false }; if (!c.projectId && o.projectId) { upd.projectId = o.projectId; upd.projectHint = ''; } await db.doc('conduces/' + c.id).update(upd); }
  }, cs.length === 1 ? `Conduce enlazado a la orden ${orderNo(o)}` : `${cs.length} conduces enlazados a la orden ${orderNo(o)}`);
  if (ok) scheduleLink();
  return ok;
}
// Al enlazar a mano un conduce a una orden que lleva más (10 m³ = 2 conduces), se propone el otro que tiene que ver.
function suggestOtherConds(orderId) {
  const D = derive(), o = D.orderById.get(orderId);
  if (!o) return;
  const l = orderLoad(o, D);
  if (!l.has || l.full) return;
  const rel = condRelated(o, D).filter((x) => x.ok).slice(0, Math.max(1, l.leftTrips));
  const msg = `${orderNo(o)} lleva ${plural(l.need, 'conduce', 'conduces')} y tiene ${l.n}.`;
  if (!rel.length) { toast(`${msg} Cuando llegue el otro, súbelo y enlázalo.`); return; }
  toastAct(`${msg} ¿Enlazar también ${rel.length === 1 ? 'el' : 'los'} ${rel.map((x) => x.c.number || 's/n').join(' y ')}?`, 'Enlazar', () => setCondOrders(rel.map((x) => x.c.id), o.id));
}
async function setCondOrder(condId, orderId) {
  const c = S.conduces.find((x) => x.id === condId), o = orderId ? S.orders.find((x) => x.id === orderId) : null;
  if (!c) return false;
  const upd = { orderId: o ? o.id : null, orderAuto: false, noOrderAuto: !o };
  if (o && !c.projectId && o.projectId) { upd.projectId = o.projectId; upd.projectHint = ''; }
  const ok = await write(() => db.doc('conduces/' + condId).update(upd), o ? `Conduce enlazado a la orden ${orderNo(o)}` : 'Conduce quitado de la orden');
  if (ok) scheduleLink();
  return ok;
}

/* ---------- pase de lista (asistencia) ---------- */
// Cada obra tiene sus obreros y una planilla por quincena: entrada (✓ a tiempo, T tarde, x no vino), pase sorpresa
// (✓ estaba, x no estaba) y salida (✓ estaba, C corrido y se fue antes, 1½ corrido hasta la salida, x se fue antes).
const ATT_DAYS = 14;
const DOW = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DOW_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const ATT_E = [['ok', '✓'], ['t', 'T'], ['x', 'x']];
const ATT_P = [['ok', '✓'], ['x', 'x']];
const ATT_S = [['ok', '✓'], ['c', 'C'], ['cc', '1½'], ['x', 'x']];
const ATT_SHOW = { ok: '✓', t: 'T', x: 'x', c: 'C', cc: '1½' };
const ATT_RULES = { late: 0.5, surpriseMiss: 0, leftEarly: 0.5, corrido: 1, corridoFull: 1.5, saturday: 1, sunday: 1 };
const ROLES = ['Ayudante', 'Terminador', 'Albañil', 'Maestro', 'Carpintero', 'Varillero', 'Plomero', 'Electricista', 'Pintor', 'Ceramista', 'Soldador', 'Operador', 'Chofer', 'Sereno'];
const attRules = () => ({ ...ATT_RULES, ...(S.attRules || {}) });
function addDays(iso, n) { const d = ymd(iso); if (!d) return iso; d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const weekStart = (iso) => { const d = ymd(iso); return d ? addDays(iso, -d.getDay()) : iso; };
const attLen = (sh) => Number(sh.days) || ATT_DAYS;
const attDate = (sh, k) => addDays(sh.start, k);
const attDow = (sh, k) => { const d = ymd(attDate(sh, k)); return d ? d.getDay() : k % 7; };
const attEnd = (sh) => attDate(sh, attLen(sh) - 1);
const fmtDays = (n) => (isNum(n) ? new Intl.NumberFormat('es-DO', { maximumFractionDigits: 2 }).format(n) : '—');
function attPeriodLabel(sh) {
  const a = ymd(sh.start), b = ymd(attEnd(sh));
  if (!a || !b) return '';
  const mon = (d) => d.toLocaleDateString('es-DO', { month: 'short' }).replace('.', '');
  return a.getMonth() === b.getMonth() ? `Del ${a.getDate()} al ${b.getDate()} de ${mon(b)} de ${b.getFullYear()}` : `Del ${a.getDate()} de ${mon(a)} al ${b.getDate()} de ${mon(b)} de ${b.getFullYear()}`;
}
// Lo que vale un día según las marcas y las reglas. Si ese día se trabajó medio día, todo cuenta la mitad.
function attFullValue(m, R, dow, half) {
  if (!m || !m.e) return null;
  if (m.e === 'x') return 0;
  let v = m.s === 'c' ? R.corrido : m.s === 'cc' ? R.corridoFull : m.s === 'x' ? R.leftEarly : 1;
  if (m.e === 't') v -= R.late;
  if (m.p === 'x') v -= R.surpriseMiss;
  if (dow === 6) v *= R.saturday;
  if (dow === 0) v *= R.sunday;
  if (half) v *= 0.5;
  return Math.max(0, round2(v));
}
// Los andamios son de uno de los socios, y él les paga a los obreros los días que trabajan en ellos. Ese día se marca como
// cualquier otro (a qué hora llegó, si estaba) y «And» lo saca de lo que se paga, entero o la mitad: queda anotado quién estuvo
// y qué día, para que se pague una sola vez y por quien le toca. En la nómina sale aparte, para que lo sepa quien manda el dinero.
const ATT_AND = { all: 1, half: 0.5 };
const attAndPart = (m) => (m && m.e && m.e !== 'x' ? ATT_AND[m.a] || 0 : 0);
const attAndValue = (m, R, dow, half) => round2((attFullValue(m, R, dow, half) || 0) * attAndPart(m));
// Lo que cuenta ese día en la nómina.
function attDayValue(m, R, dow, half) {
  const v = attFullValue(m, R, dow, half);
  return v === null ? null : round2(v - attAndValue(m, R, dow, half));
}
// «jueves 17 dic y viernes 18 dic (medio día)»: qué días estuvo en los andamios, y cuánto si no fue el día entero.
const andTxt = (at, from) => listY(Object.entries(at || {}).map(([k, v]) => nomDay(addDays(from, Number(k))) + (v === 1 ? '' : v === 0.5 ? ' (medio día)' : ` (${fmtDays(v)})`)), 99);
// Días de medio día de la planilla (por ejemplo, un feriado en que se trabaja hasta el mediodía).
const attHalf = (sh, k) => !!(sh && sh.half && sh.half[k]);
const attIdxOf = (sh, iso) => Math.round((ymd(iso) - ymd(sh.start)) / 864e5);
const attHalfDays = (sh) => Array.from({ length: attLen(sh) }, (_, j) => j).filter((j) => attHalf(sh, j));
// Cambios que se están guardando (se ven al instante, se guardan un momento después).
let attPend = null, attTimer = 0, attJustMade = '';
const attMarks = (sh) => (attPend && attPend.id === sh.id ? attPend.marks : sh.marks || {});
const attSurprise = (sh) => (attPend && attPend.id === sh.id ? attPend.surprise : sh.surprise || {});
function attTotals(sh, wid, R) {
  const t = { days: 0, worked: 0, late: 0, absent: 0, surpriseMiss: 0, corrido: 0, corridoFull: 0, leftEarly: 0, noExit: 0, and: 0, andAt: {} };
  const ms = attMarks(sh)[wid] || {};
  const today = todayISO();
  for (let k = 0; k < attLen(sh); k++) {
    const m = ms[k];
    if (!m || !m.e) continue;
    t.days = round2(t.days + attDayValue(m, R, attDow(sh, k), attHalf(sh, k)));
    if (attAndPart(m)) { t.andAt[k] = attAndValue(m, R, attDow(sh, k), attHalf(sh, k)); t.and = round2(t.and + t.andAt[k]); }
    if (m.e !== 'x') t.worked++;
    if (m.e === 't') t.late++;
    if (m.e === 'x') t.absent++;
    if (m.p === 'x') t.surpriseMiss++;
    if (m.s === 'c') t.corrido++;
    if (m.s === 'cc') t.corridoFull++;
    if (m.s === 'x') t.leftEarly++;
    if (m.e !== 'x' && !m.s && attAndPart(m) < 1 && attDate(sh, k) < today) t.noExit++;
  }
  return t;
}
const attSheetsOf = (pid) => S.asistencia.filter((a) => a.projectId === pid && ymd(a.start)).sort((a, b) => String(b.start).localeCompare(String(a.start)));
// Los maestros y quien solo tiene un pago fijo llevan su ficha (kind), pero no van en el pase de lista.
const attWorkersOf = (pid, all) => S.workers.filter((w) => w.projectId === pid && !w.kind && (all || w.active !== false)).sort((a, b) => (a.seq || 0) - (b.seq || 0) || String(a.name || '').localeCompare(String(b.name || '')));
function attSheetWorkers(sh) {
  const byId = new Map(S.workers.map((w) => [w.id, w]));
  const ids = Array.isArray(sh.workers) ? sh.workers : [];
  return ids.map((id) => byId.get(id)).filter(Boolean);
}
function attTodayIdx(sh) { const k = Math.round((ymd(todayISO()) - ymd(sh.start)) / 864e5); return k >= 0 && k < attLen(sh) ? k : 0; }
function attEdit(sh, fn) {
  if (!attPend || attPend.id !== sh.id) { flushAtt(); attPend = { id: sh.id, v: 0, marks: JSON.parse(JSON.stringify(sh.marks || {})), surprise: { ...(sh.surprise || {}) } }; }
  fn(attPend.marks, attPend.surprise);
  attPend.v++;
  clearTimeout(attTimer);
  attTimer = setTimeout(flushAtt, 350);
  renderAll();
}
function flushAtt() {
  clearTimeout(attTimer);
  const p = attPend;
  if (!p || !db) return Promise.resolve();
  const v = p.v;
  return dbw(() => db.doc('asistencia/' + p.id).update({ marks: p.marks, surprise: p.surprise, updatedAt: new Date().toISOString() }))
    .then(() => { if (attPend === p && p.v === v) attPend = null; })
    .catch((e) => { console.error(e); toast(dbErr(e)); });
}
function attCurrent(D) {
  const pid = S.attProject;
  const sheets = attSheetsOf(pid);
  let sh = sheets.find((x) => x.id === S.attSheet);
  // La quincena que se acaba de crear todavía no llega a la lista: se sigue esperando por ella.
  if (!sh && S.attSheet && S.attSheet === attJustMade) return { pid, sheets, sh: sheets[0] || null };
  if (!sh) {
    const today = todayISO();
    sh = sheets.find((x) => x.start <= today && today <= attEnd(x)) || sheets[0] || null;
    S.attSheet = sh ? sh.id : '';
    if (sh) S.attDay = attTodayIdx(sh);
  }
  if (sh && (S.attDay < 0 || S.attDay >= attLen(sh))) S.attDay = 0;
  return { pid, sheets, sh };
}
const markBtns = (wid, f, opts, cur, dis) => opts.map(([v, l]) => `<button type="button" class="am am-${v}" data-act="att-mark" data-w="${esc(wid)}" data-f="${f}" data-v="${v}" aria-pressed="${cur === v}"${dis}>${l}</button>`).join('');
function renderAsistencia(D) {
  const el = $('#v-asistencia');
  if (!S.got.workers || !S.got.asistencia || !S.got.projects) { el.innerHTML = S.dbState === 'absent' ? '' : '<p class="loading">Cargando…</p>'; return; }
  if (!D.projects.length) { el.innerHTML = '<div class="empty"><h2>Pase de lista</h2><p>Primero agrega la obra en <b>Proyectos</b>. Después anotas sus obreros y pasas la lista cada día.</p><button type="button" class="btn" data-act="tab" data-tab="proyectos">Ir a Proyectos</button></div>'; return; }
  if (!D.projById.has(S.attProject)) { const withW = D.projects.find((p) => S.workers.some((w) => w.projectId === p.id && !w.kind && w.active !== false)); S.attProject = (withW || D.projects[0]).id; S.attSheet = ''; }
  const { pid, sheets, sh } = attCurrent(D);
  const edit = canEdit();
  const dis = edit ? '' : ' disabled';
  const workers = attWorkersOf(pid);
  const chips = `<div class="chips" role="group" aria-label="Obra">${D.projects.map((p) => `<button type="button" class="chip" data-act="att-proj" data-p="${esc(p.id)}" aria-pressed="${p.id === pid}"><i class="dot" style="--c:${p.color}"></i><span>${esc(p.name)}</span></button>`).join('')}</div>`;
  const bar = `<div class="att-bar"><button type="button" class="btn sm" data-act="att-workers">Obreros (${workers.length})</button><button type="button" class="btn sm ghost" data-act="att-rules">Reglas</button></div>`;
  if (!workers.length && !sh) { el.innerHTML = chips + bar + `<div class="empty"><h2>Anota los obreros de esta obra</h2><p>Nombre, función (ayudante, terminador…) y pago por día. Se anotan una sola vez; después cada día solo marcas la entrada, el pase sorpresa y la salida.</p>${edit ? '<button type="button" class="btn primary" data-act="att-workers">Agregar obreros</button>' : ''}</div>`; return; }
  if (!sh) { el.innerHTML = chips + bar + `<div class="empty"><h2>Empieza la quincena</h2><p>La planilla dura 14 días, de domingo a sábado dos veces, igual que la de papel.</p>${edit ? '<button type="button" class="btn primary" data-act="att-new">Empezar quincena</button>' : ''}</div>`; return; }
  const R = attRules();
  const k = S.attDay;
  const marks = attMarks(sh), surprise = attSurprise(sh);
  const rows = attSheetWorkers(sh);
  const idx = sheets.findIndex((x) => x.id === sh.id);
  const dayBtns = Array.from({ length: attLen(sh) }, (_, j) => {
    const d = ymd(attDate(sh, j));
    const done = rows.length && rows.every((w) => marks[w.id] && marks[w.id][j] && marks[w.id][j].e);
    return `<button type="button" class="att-day${attDate(sh, j) === todayISO() ? ' today' : ''}${done ? ' done' : ''}${attHalf(sh, j) ? ' half' : ''}" data-act="att-day" data-k="${j}" aria-pressed="${j === k}"${attHalf(sh, j) ? ' title="Medio día"' : ''}><span>${DOW[d.getDay()]}${attHalf(sh, j) ? ' ½' : ''}</span><b>${d.getDate()}</b></button>`;
  }).join('');
  const dayDate = ymd(attDate(sh, k));
  const ptime = surprise[k] || '';
  const list = rows.map((w) => {
    const m = (marks[w.id] || {})[k] || {}, and = attAndPart(m);
    const v = attDayValue(m, R, attDow(sh, k), attHalf(sh, k));
    return `<div class="att-row"><div class="att-who">${wAvatarHTML(w)}<b>${esc(w.name)}</b><small>${esc(w.role || '')}${w.active === false ? ' · ya no trabaja aquí' : ''}</small><button type="button" class="am am-and" data-act="att-and" data-w="${esc(w.id)}" data-v="${and ? '' : 'all'}" aria-pressed="${!!and}" aria-label="And: ${esc(w.name)} trabajó en los andamios"${dis}>And</button><span class="att-val${v === null ? ' empty' : ''}">${v === null ? '—' : fmtDays(v)}</span></div>
      <div class="att-marks"><div class="att-g" role="group" aria-label="Entrada"><span>E</span>${markBtns(w.id, 'e', ATT_E, m.e, dis)}</div><div class="att-g" role="group" aria-label="Pase sorpresa"><span>P</span>${markBtns(w.id, 'p', ATT_P, m.p, dis)}</div><div class="att-g" role="group" aria-label="Salida"><span>S</span>${markBtns(w.id, 's', ATT_S, m.s, dis)}</div></div>${and ? `
      <div class="att-and"><span>En los andamios: lo paga el socio</span><div class="seg att-jornada" role="group" aria-label="Cuánto estuvo ${esc(w.name)} en los andamios">${[['all', 'Todo el día'], ['half', 'Medio día']].map(([a, l]) => `<button type="button" data-act="att-and" data-w="${esc(w.id)}" data-v="${a}" aria-pressed="${m.a === a}"${dis}><span>${l}</span></button>`).join('')}</div></div>` : ''}</div>`;
  }).join('');
  const tots = rows.map((w) => ({ w, t: attTotals(sh, w.id, R) }));
  const payOf = (x) => (isNum(x.w.pay) ? round2(x.t.days * x.w.pay) : null);
  const totalPay = round2(tots.reduce((s, x) => s + (payOf(x) || 0), 0));
  const totalDays = round2(tots.reduce((s, x) => s + x.t.days, 0));
  const noExit = tots.reduce((s, x) => s + x.t.noExit, 0);
  const sumRows = tots.map((x) => `<tr><td><span class="pname">${esc(x.w.name)}</span><small class="att-sub">${esc([x.t.late ? plural(x.t.late, 'tarde', 'tardes') : '', x.t.absent ? plural(x.t.absent, 'falta', 'faltas') : '', x.t.surpriseMiss ? `${x.t.surpriseMiss} sin estar en el pase` : '', x.t.corrido ? `${x.t.corrido} C` : '', x.t.corridoFull ? `${x.t.corridoFull} de 1½` : '', x.t.leftEarly ? `${x.t.leftEarly} se fue antes` : '', x.t.and ? `${nomDays(x.t.and)} en andamios` : ''].filter(Boolean).join(' · '))}</small></td><td class="num">${fmtDays(x.t.days)}</td><td class="num">${payOf(x) === null ? '—' : esc(money(payOf(x)))}</td></tr>`).join('');
  const ruleTxt = [R.late ? `T descuenta ${fmtDays(R.late)} día` : 'T no descuenta', R.surpriseMiss ? `x en el pase descuenta ${fmtDays(R.surpriseMiss)} día` : 'x en el pase no descuenta', `x en la salida cuenta ${fmtDays(R.leftEarly)}`, `C cuenta ${fmtDays(R.corrido)}`, `1½ cuenta ${fmtDays(R.corridoFull)}`, R.saturday !== 1 ? `el sábado vale ${fmtDays(R.saturday)}` : '', R.sunday !== 1 ? `el domingo vale ${fmtDays(R.sunday)}` : ''].filter(Boolean).join(' · ');
  // En la computadora: la quincena entera como la planilla de papel (obreros por días); tocando un día se marca abajo.
  const nDays = attLen(sh);
  const cellMark = (m) => (!m || !m.e ? '' : m.e === 'x' ? 'x' : [ATT_SHOW[m.e] || '', m.p ? ATT_SHOW[m.p] || '' : '·', m.s ? ATT_SHOW[m.s] || '' : '·'].join('\u2009'));
  const plan = wide() && rows.length ? `<div class="card att-plan"><div class="att-plan-in"><table class="tbl att-tbl"><colgroup><col class="w-aname">${'<col>'.repeat(nDays)}<col class="w-adays"><col class="w-apay"></colgroup><thead><tr><th><span class="th-txt">Obrero</span></th>${Array.from({ length: nDays }, (_, j) => { const d = ymd(attDate(sh, j)); return `<th class="att-h${j === k ? ' on' : ''}${attDate(sh, j) === todayISO() ? ' today' : ''}"><button type="button" class="th-sort" data-act="att-day" data-k="${j}" aria-pressed="${j === k}">${DOW[d.getDay()]} <b>${d.getDate()}</b>${attHalf(sh, j) ? ' <i class="att-half-mk" title="Medio día">½</i>' : ''}</button></th>`; }).join('')}<th class="r"><span class="th-txt">Días</span></th><th class="r"><span class="th-txt">Pago</span></th></tr></thead><tbody>${tots.map((x) => `<tr><td class="c-aname"><div class="aname-in">${wAvatarHTML(x.w, 'sm')}<div><b>${esc(x.w.name)}</b><small>${esc(x.w.role || '')}</small></div></div></td>${Array.from({ length: nDays }, (_, j) => { const m = (marks[x.w.id] || {})[j]; const v = attDayValue(m, R, attDow(sh, j), attHalf(sh, j)), a = attAndPart(m); return `<td class="att-c${j === k ? ' on' : ''}${m && m.e === 'x' ? ' abs' : ''}" data-act="att-day" data-k="${j}"><span>${esc(cellMark(m))}</span>${v === null ? '' : `<small>${a === 1 ? '' : esc(fmtDays(v))}${a ? `${a === 1 ? '' : ' '}<b class="and">And</b>` : ''}</small>`}</td>`; }).join('')}<td class="r mono">${esc(fmtDays(x.t.days))}</td><td class="r mono">${isNum(payOf(x)) ? esc(money(payOf(x))) : '—'}</td></tr>`).join('')}</tbody></table></div><p class="usage">En cada día: entrada · pase sorpresa · salida, y lo que cuenta.${tots.some((x) => x.t.and) ? ' And = estuvo en los andamios.' : ''} Toca un día para marcarlo abajo.</p></div>` : '';
  el.innerHTML = chips + bar + `
    <div class="card att-head">
      <div class="att-period"><button type="button" class="icon-btn" data-act="att-prev" aria-label="Quincena anterior"${idx < sheets.length - 1 ? '' : ' disabled'}>‹</button><b>${esc(attPeriodLabel(sh))}</b><button type="button" class="icon-btn" data-act="att-next" aria-label="Quincena siguiente"${idx > 0 ? '' : ' disabled'}>›</button></div>
      <div class="fields"><div class="field"><label for="att-in">Entrada hasta las</label><input id="att-in" maxlength="8" placeholder="7:30" value="${esc(sh.entryLimit || '')}"${dis}></div><div class="field"><label for="att-out">Salida desde las</label><input id="att-out" maxlength="8" placeholder="5:00" value="${esc(sh.exitFrom || '')}"${dis}></div></div>
      ${edit && idx === 0 ? '<button type="button" class="btn sm" data-act="att-new">Empezar la quincena siguiente</button>' : ''}${edit ? '<button type="button" class="link att-start-btn" data-act="att-start">Cambiar las fechas de las quincenas</button>' : ''}
    </div>
    ${plan}
    <div class="att-days" role="group" aria-label="Día">${dayBtns}</div>
    <div class="att-quick"><b>${esc(DOW_LONG[dayDate.getDay()].replace(/^./, (c) => c.toUpperCase()) + ' ' + fmtDate(attDate(sh, k)))}${!edit && attHalf(sh, k) ? ' · medio día' : ''}</b>
      ${edit ? `<div class="seg att-jornada" role="group" aria-label="Jornada de este día"><button type="button" data-act="att-half" data-v="0" aria-pressed="${!attHalf(sh, k)}"><span>Día entero</span></button><button type="button" data-act="att-half" data-v="1" aria-pressed="${attHalf(sh, k)}"><span>Medio día</span></button></div>` : ''}
      ${edit && rows.length ? `<div class="actions"><button type="button" class="btn sm" data-act="att-all" data-f="e">Entrada: todos ✓</button><button type="button" class="btn sm" data-act="att-surprise">${ptime ? 'Pase sorpresa: ' + esc(ptime) : 'Pase sorpresa ahora'}</button><button type="button" class="btn sm" data-act="att-all" data-f="s">Salida: todos ✓</button></div>` : ''}
      ${ptime && edit ? `<label class="att-ptime">Hora del pase sorpresa <input type="time" id="att-ptime" value="${esc(/^\d{1,2}:\d{2}$/.test(ptime) ? ptime.padStart(5, '0') : '')}"></label>` : ''}
    </div>
    ${rows.length ? `<div class="att-list">${list}</div>` : '<div class="empty"><p>Esta planilla no tiene obreros. Agrégalos en <b>Obreros</b>.</p></div>'}
    ${rows.length ? attJobsHTML(sh, k, edit) : ''}
    ${attNomHTML(sh, edit)}
    ${rows.length ? `<div class="card" id="att-sum"><h2>Resumen de la quincena</h2>${noExit ? `<div class="msg warn">${ICON.alert}<span>${plural(noExit, 'día tiene', 'días tienen')} la entrada marcada pero no la salida; cuentan como día completo hasta que la marques.</span></div>` : ''}<div class="table-wrap"><table class="sum"><thead><tr><th>Obrero</th><th class="num">Días</th><th class="num">Pago</th></tr></thead><tbody>${sumRows}</tbody><tfoot><tr><td>Total</td><td class="num">${fmtDays(totalDays)}</td><td class="num">${esc(money(totalPay))}</td></tr></tfoot></table></div>
      <div class="actions"><button type="button" class="btn" data-act="att-xlsx">${ICON.sheet} Excel</button><button type="button" class="btn" data-act="att-pdf">${ICON.down} PDF de la planilla</button><button type="button" class="btn ghost" data-act="att-blank">Planilla en blanco para imprimir</button></div>
      <p class="usage">${attHalfDays(sh).length ? `Medio día: ${esc(attHalfDays(sh).map((j) => { const d = ymd(attDate(sh, j)); return DOW_LONG[d.getDay()] + ' ' + d.getDate(); }).join(', '))}. ` : ''}${esc(ruleTxt)}. Se cambian en <b>Reglas</b>.</p>${tots.some((x) => x.t.and) ? `<p class="usage">En los andamios: ${esc(tots.filter((x) => x.t.and).map((x) => `${x.w.name}, ${andTxt(x.t.andAt, sh.start)}`).join('; '))}. Esos días no suman aquí: los paga el socio dueño de los andamios.</p>` : ''}</div>` : ''}`;
}
// Obreros de la obra: se anotan una vez; los que se van quedan en las planillas viejas.
function openWorkers() {
  const D = derive();
  const p = D.projById.get(S.attProject);
  if (!p) return;
  const all = attWorkersOf(p.id, true);
  const edit = canEdit();
  const row = (w) => `<div class="w-row" data-w="${esc(w.id)}">${wAvatarHTML(w)}<input data-wf="name" maxlength="60" value="${esc(w.name || '')}" aria-label="Nombre"${edit ? '' : ' disabled'}><input data-wf="role" list="dl-roles" maxlength="40" value="${esc(w.role || '')}" placeholder="Función" aria-label="Función"${edit ? '' : ' disabled'}><input data-wf="pay" class="mono" inputmode="decimal" maxlength="10" value="${esc(amountInput(w.pay))}" placeholder="Pago/día" aria-label="Pago por día"${edit ? '' : ' disabled'}>${edit ? `<button type="button" class="btn ghost sm" data-act="att-w-toggle" data-id="${esc(w.id)}">${w.active === false ? 'Volver' : 'Ya no está'}</button>` : ''}</div>`;
  const act = all.filter((w) => w.active !== false), gone = all.filter((w) => w.active === false);
  openSheet(`${sheetHead('Obreros de ' + esc(p.name))}<div class="sheet-b">
    <p class="hint">Escribe y pasa a otra casilla: se guarda solo. El pago por día es para el resumen de la quincena (RD$).</p>
    ${act.length ? `<p class="usage">Foto y video: <b>${act.filter(wMediaDone).length} de ${act.length}</b> listos. Toca la cara (o las iniciales) de cada uno para tomarle la foto y el video diciendo su nombre, o para subirlos de la galería si ya los tienes.</p>` : ''}
    <div class="w-list">${act.map(row).join('') || '<p class="hint">Todavía no hay obreros.</p>'}</div>
    ${edit ? `<form id="w-add" class="w-row add" autocomplete="off"><input id="w-name" maxlength="60" placeholder="Nombre" required><input id="w-role" list="dl-roles" maxlength="40" placeholder="Función"><input id="w-pay" class="mono" inputmode="decimal" maxlength="10" placeholder="Pago/día"><button type="submit" class="btn primary sm">Agregar</button></form>` : ''}
    ${gone.length ? `<details class="edit"><summary>Ya no trabajan aquí (${gone.length})</summary><div class="w-list">${gone.map(row).join('')}</div></details>` : ''}
  </div><datalist id="dl-roles">${uniqList([...ROLES, ...S.workers.map((w) => w.role)]).map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`, { type: 'workers', id: p.id });
}
async function addWorker() {
  const name = $('#w-name').value.trim();
  if (!name) return;
  const payRaw = $('#w-pay').value.trim();
  const pay = payRaw ? parseAmount(payRaw) : null;
  if (payRaw && pay == null) { toast('Escribe el pago por día solo con números.'); return; }
  const pid = S.attProject;
  const seq = S.workers.reduce((m, w) => Math.max(m, Number(w.seq) || 0), 0) + 1;
  const ref = db.collection('workers').doc();
  const ok = await write(async () => {
    await ref.set({ projectId: pid, name: name.slice(0, 60), role: $('#w-role').value.trim().slice(0, 40), pay: pay == null ? null : round2(pay), active: true, seq, createdAt: new Date().toISOString() });
    // Entra también en la quincena de ahora (y en las que vengan).
    const sh = attSheetsOf(pid)[0];
    if (sh && sh.start <= todayISO() && !(sh.workers || []).includes(ref.id)) await db.doc('asistencia/' + sh.id).update({ workers: [...(sh.workers || []), ref.id] });
    else if (sh && sh.start > todayISO() && !(sh.workers || []).includes(ref.id)) await db.doc('asistencia/' + sh.id).update({ workers: [...(sh.workers || []), ref.id] });
  }, 'Obrero agregado');
  if (!ok) return;
  setTimeout(() => { if (S.sheet && S.sheet.type === 'workers') { openWorkers(); const n = $('#w-name'); if (n) n.focus(); } }, 150);
}
async function saveWorkerField(input) {
  const row = input.closest('[data-w]');
  if (!row) return;
  const id = row.dataset.w, f = input.dataset.wf;
  let v = input.value.trim();
  if (f === 'name' && !v) { toast('El nombre no puede quedar vacío.'); return; }
  if (f === 'pay') { const n = v ? parseAmount(v) : null; if (v && n == null) { toast('Escribe el pago por día solo con números.'); return; } v = n == null ? null : round2(n); }
  await write(() => db.doc('workers/' + id).update({ [f]: f === 'name' ? v.slice(0, 60) : f === 'role' ? v.slice(0, 40) : v }), 'Guardado');
}
async function toggleWorker(id) {
  const w = S.workers.find((x) => x.id === id);
  if (!w) return;
  const back = w.active === false;
  const ok = await write(async () => {
    await db.doc('workers/' + id).update({ active: back });
    const sh = attSheetsOf(w.projectId)[0];
    if (!sh) return;
    const ids = sh.workers || [];
    const marked = Object.values(attMarks(sh)[id] || {}).some((m) => m && (m.e || m.p || m.s));
    if (back && !ids.includes(id)) await db.doc('asistencia/' + sh.id).update({ workers: [...ids, id] });
    if (!back && ids.includes(id) && !marked) await db.doc('asistencia/' + sh.id).update({ workers: ids.filter((x) => x !== id) });
  }, back ? 'Volvió a la lista' : 'Ya no sale en las planillas nuevas');
  if (ok) setTimeout(() => { if (S.sheet && S.sheet.type === 'workers') openWorkers(); }, 150);
}
/* ---------- foto y video de cada obrero ---------- */
// La foto sale junto a su nombre en el pase de lista (para saber quién es al marcar). El video, diciendo su nombre,
// queda de constancia. Se toman con la cámara de adelante dentro de la app; si el teléfono no deja, con su cámara.
const W_VIDEO_SECS = 8;
let wcam = null; // { stream, kind, id, rec, timer }
const wInitials = (n) => String(n || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || '?';
function wAvatarHTML(w, size = '') {
  return `<button type="button" class="w-av${size ? ' ' + size : ''}${w.photoId ? '' : ' none'}" data-act="w-card" data-id="${esc(w.id)}" aria-label="Foto y video de ${esc(w.name || 'obrero')}">${w.photoId ? `<img src="${esc(assetUrl(w.photoId))}" alt="">` : `<span>${esc(wInitials(w.name))}</span>`}${w.videoId ? '<i class="w-vid" aria-hidden="true"></i>' : ''}</button>`;
}
const wMediaDone = (w) => !!(w.photoId && w.videoId);
// El siguiente obrero de la misma obra al que le falta la foto o el video.
function wNextMissing(w) {
  const list = w.kind ? kindPeople(w.projectId, w.kind) : attWorkersOf(w.projectId), k = list.findIndex((x) => x.id === w.id);
  for (let j = 1; j < list.length; j++) { const x = list[(k + j) % list.length]; if (!wMediaDone(x)) return x; }
  return null;
}
// `back`: a dónde se vuelve si se abrió desde otra hoja (el cobro de la nómina, el trabajo de un maestro).
function openWorkerCard(id, back) {
  wcamStop();
  const w = S.workers.find((x) => x.id === id);
  if (!w) return;
  const edit = canEdit(), who = (s) => (s ? ' por ' + s : '');
  const photo = w.photoId ? `<img class="wc-photo" src="${esc(assetUrl(w.photoId))}" alt="Foto de ${esc(w.name)}">` : `<div class="wc-photo none"><span>${esc(wInitials(w.name))}</span></div>`;
  const vid = w.videoId
    ? `<video class="wc-video" id="wc-video" controls playsinline preload="metadata"></video><p class="usage">${w.videoSrc === 'galeria' ? 'Subido de la galería' : 'Grabado'} el ${esc(fmtDate(String(w.videoAt || '').slice(0, 10)))}${esc(who(w.videoBy))}${isNum(w.videoSecs) ? ` · ${w.videoSecs} s` : ''}${isNum(w.videoBytes) ? ` · ${esc(fmtBytes(w.videoBytes))}` : ''}</p>`
    : '<p class="hint">Todavía no tiene video. Grábalo aquí (que mire a la cámara y diga su nombre completo) o, si ya lo tienes en el teléfono, súbelo de la galería.</p>';
  const next = edit && !back ? wNextMissing(w) : null;
  openSheet(`${sheetHead(esc(w.name || 'Obrero'))}<div class="sheet-b wcard">
    <p class="usage">${esc([w.role, D_projName(w.projectId), w.active === false ? 'ya no trabaja aquí' : ''].filter(Boolean).join(' · '))}</p>
    <div class="wc-media">${photo}</div>
    ${w.photoId ? `<p class="usage wc-c">Foto del ${esc(fmtDate(String(w.photoAt || '').slice(0, 10)))}${esc(who(w.photoBy))}</p>` : ''}
    ${edit ? `<div class="actions wc-c"><button type="button" class="btn${w.photoId ? '' : ' primary'}" data-act="w-photo" data-id="${esc(w.id)}">${w.photoId ? 'Tomar otra foto' : 'Tomar la foto'}</button><button type="button" class="btn" data-act="w-pick" data-k="photo">Subir de la galería</button></div>` : ''}
    <div id="wc-cam" hidden></div>
    <h3 class="h2">Video diciendo su nombre</h3>
    ${vid}
    <div class="actions">${edit ? `<button type="button" class="btn${w.videoId || !w.photoId ? '' : ' primary'}" data-act="w-video" data-id="${esc(w.id)}">${w.videoId ? 'Grabar otra vez' : 'Grabar el video'}</button><button type="button" class="btn" data-act="w-pick" data-k="video">Subir de la galería</button>` : ''}${w.videoId ? `<button type="button" class="btn" data-act="w-video-share" data-id="${esc(w.id)}">${ICON.share} Compartir el video</button>` : ''}</div>
    <input type="file" id="wc-photo-in" accept="image/*" capture="user" hidden><input type="file" id="wc-video-in" accept="video/*" capture="user" hidden>
    <input type="file" id="wc-photo-pick" accept="image/*" hidden><input type="file" id="wc-video-pick" accept="video/*" hidden>
  </div>${back ? `<div class="sheet-f"><button type="button" class="btn${w.photoId ? ' primary' : ''} block" data-act="${back.act}" data-n="${esc(back.n || '')}" data-id="${esc(back.id)}">${esc(back.label)}</button></div>` : next ? `<div class="sheet-f"><button type="button" class="btn block" data-act="w-card" data-id="${esc(next.id)}">Siguiente sin foto o video: ${esc(next.name)} ${ICON.right}</button></div>` : ''}`, { type: 'wcard', id, back: back || null });
  if (w.videoId) RT.assets.objectUrl(w.videoId).then((u) => {
    const v = $('#wc-video');
    if (!v) return;
    if (u) { v.onerror = () => { v.outerHTML = '<p class="msg warn"><span>Este aparato no puede reproducir este video. Usa «Compartir el video» para verlo o mandarlo.</span></p>'; }; v.src = u; } else v.outerHTML = '<p class="msg warn"><span>No se pudo abrir el video. Si se grabó en otro teléfono, puede que todavía no haya bajado de la nube.</span></p>';
  }).catch(() => {});
}
function wcamStop() {
  if (!wcam) return;
  const c = wcam;
  wcam = null;
  clearInterval(c.timer);
  const card = $('.wcard'); if (card) card.classList.remove('cam-on');
  try { if (c.rec && c.rec.state !== 'inactive') { c.rec.ondataavailable = null; c.rec.onstop = null; c.rec.stop(); } } catch (e) { /* nada */ }
  for (const t of c.stream.getTracks()) t.stop();
}
const wcamFallback = (kind) => { const i = $(kind === 'photo' ? '#wc-photo-in' : '#wc-video-in'); if (i) i.click(); };
async function wcamOpen(id, kind) {
  if (!$('#wc-cam')) return;
  wcamStop();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || (kind === 'video' && typeof MediaRecorder === 'undefined')) { wcamFallback(kind); return; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: kind === 'video' });
  } catch (e) {
    console.warn('cámara', e);
    toast(e && e.name === 'NotAllowedError' ? 'No hay permiso para la cámara en la app; se abre la cámara del teléfono.' : 'No se pudo abrir la cámara aquí; se abre la del teléfono.');
    wcamFallback(kind);
    return;
  }
  // Mientras la cámara abría, la ficha se pudo actualizar, cerrar o cambiar por la de otra persona.
  const box = $('#wc-cam');
  if (!box || !S.sheet || S.sheet.id !== id) { for (const t of stream.getTracks()) t.stop(); return; }
  wcamStop();
  wcam = { stream, kind, id };
  const card = $('.wcard'); if (card) card.classList.add('cam-on');
  box.hidden = false;
  box.innerHTML = `<div class="cam"><video id="cam-v" autoplay muted playsinline></video>${kind === 'video' ? '<span class="cam-rec" id="cam-time" hidden></span>' : ''}</div>
    <p class="hint">${kind === 'photo' ? 'Que mire de frente, sin gorra ni lentes oscuros, con buena luz.' : `Toca <b>Grabar</b> y que diga su nombre completo mirando a la cámara. Se para sola a los ${W_VIDEO_SECS} segundos.`}</p>
    <div class="actions">${kind === 'photo' ? '<button type="button" class="btn primary" data-act="cam-shot">Tomar la foto</button>' : '<button type="button" class="btn primary" data-act="cam-rec" id="cam-rec-btn">Grabar</button>'}<button type="button" class="btn" data-act="cam-cancel">Cancelar</button></div>`;
  const v = $('#cam-v');
  v.srcObject = stream;
  v.play().catch(() => {});
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
// Foto cuadrada y pequeña (sale en las listas y se sube a la nube sin gastar espacio).
function squareJpeg(src, w, h, size = 480) {
  const s = Math.min(w, h), c = document.createElement('canvas');
  c.width = c.height = Math.min(size, s);
  c.getContext('2d').drawImage(src, (w - s) / 2, h > w ? (h - s) * 0.3 : (h - s) / 2, s, s, 0, 0, c.width, c.height);
  return canvasToJpeg(c, 0.85);
}
async function wcamShot() {
  const v = $('#cam-v');
  if (!wcam || !v || !v.videoWidth) { toast('Espera a que se vea la cámara.'); return; }
  const id = wcam.id, blob = await squareJpeg(v, v.videoWidth, v.videoHeight);
  wcamStop();
  await saveWorkerMedia(id, 'photo', blob);
}
function wcamRecord() {
  if (!wcam) return;
  if (wcam.rec) { if (wcam.rec.state === 'recording') wcam.rec.stop(); return; }
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mt = types.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  let rec;
  try { rec = new MediaRecorder(wcam.stream, { ...(mt ? { mimeType: mt } : {}), videoBitsPerSecond: 600000, audioBitsPerSecond: 64000 }); } catch (e) { rec = new MediaRecorder(wcam.stream); }
  const chunks = [], t0 = Date.now(), c = wcam;
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    const secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
    const blob = new Blob(chunks, { type: String(rec.mimeType || mt || 'video/webm').split(';')[0] });
    const id = c.id;
    if (wcam === c) wcamStop();
    if (!blob.size) { toast('No se grabó nada. Intenta otra vez.'); return; }
    saveWorkerMedia(id, 'video', blob, secs);
  };
  rec.start(500);
  c.rec = rec;
  const btn = $('#cam-rec-btn'), tm = $('#cam-time');
  if (btn) { btn.textContent = 'Parar'; btn.classList.remove('primary'); btn.classList.add('danger'); }
  const tick = () => { const left = W_VIDEO_SECS - Math.floor((Date.now() - t0) / 1000); if (tm) { tm.hidden = false; tm.textContent = `● Grabando · ${Math.max(0, left)} s`; } if (left <= 0 && rec.state === 'recording') rec.stop(); };
  tick();
  c.timer = setInterval(tick, 250);
}
const W_VIDEO_MAX = 45 * 1048576;
const VIDEO_EXT = { mov: 'video/quicktime', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', '3gp': 'video/3gpp' };
async function wFileMedia(kind, file, src) {
  const id = S.sheet && S.sheet.type === 'wcard' ? S.sheet.id : null;
  if (!id || !file) return;
  try {
    if (kind === 'photo') {
      const url = URL.createObjectURL(file);
      const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
      const blob = await squareJpeg(img, img.naturalWidth, img.naturalHeight);
      URL.revokeObjectURL(url);
      await saveWorkerMedia(id, 'photo', blob, null, src);
    } else {
      if (file.size > W_VIDEO_MAX) { toast(`El video pesa ${fmtBytes(file.size)} (el máximo es ${fmtBytes(W_VIDEO_MAX)}). Recórtalo en Fotos (Editar) para que quede de unos segundos y súbelo otra vez.`); return; }
      if (file.type && !/^video\//.test(file.type)) { toast('Ese archivo no es un video.'); return; }
      const secs = await new Promise((res) => { const u = URL.createObjectURL(file), v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => { URL.revokeObjectURL(u); res(isFinite(v.duration) ? Math.max(1, Math.round(v.duration)) : null); }; v.onerror = () => { URL.revokeObjectURL(u); res(null); }; v.src = u; setTimeout(() => res(null), 4000); });
      const type = file.type || VIDEO_EXT[String(file.name || '').split('.').pop().toLowerCase()] || 'video/mp4';
      await saveWorkerMedia(id, 'video', file.type ? file : new Blob([file], { type }), secs, src);
    }
  } catch (e) { console.error(e); toast(kind === 'photo' ? 'No se pudo leer esa foto.' : 'No se pudo guardar ese video.'); }
}
async function shareWorkerVideo(id) {
  const w = S.workers.find((x) => x.id === id);
  if (!w || !w.videoId) return;
  try {
    const b = await getBlob(w.videoId);
    const ext = { 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp' }[String(b.type).split(';')[0]] || 'mp4';
    deliverFile(b, fileSafe(`Video - ${w.name || 'obrero'}${w.projectId ? ' - ' + D_projName(w.projectId) : ''}`) + '.' + ext);
  } catch (e) { console.error(e); toast('No se pudo abrir el video. Si se grabó en otro teléfono, puede que todavía no haya bajado de la nube.'); }
}
async function saveWorkerMedia(id, kind, blob, secs, src = 'camara') {
  const w = S.workers.find((x) => x.id === id);
  if (!w) return;
  toast(kind === 'photo' ? 'Guardando la foto…' : 'Guardando el video…');
  try {
    const up = await assets.upload(blob, { type: blob.type || (kind === 'photo' ? 'image/jpeg' : 'video/mp4') });
    const now = new Date().toISOString(), by = (S.settings && S.settings.preparedBy) || '';
    const upd = kind === 'photo' ? { photoId: up.id, photoAt: now, photoBy: by, photoSrc: src } : { videoId: up.id, videoAt: now, videoBy: by, videoType: up.contentType, videoSecs: isNum(secs) ? secs : null, videoBytes: up.sizeBytes, videoSrc: src };
    if (!(await write(() => db.doc('workers/' + id).update(upd), kind === 'photo' ? 'Foto guardada' : 'Video guardado'))) return;
    // La ficha se actualiza con lo que se guardó; si ya abrieron la cámara otra vez, cuando la cierren.
    const show = () => { if (!S.sheet || S.sheet.type !== 'wcard' || S.sheet.id !== id) return; if (wcam) setTimeout(show, 300); else openWorkerCard(id, S.sheet.back); };
    setTimeout(show, 200);
  } catch (e) { console.error(e); toast(kind === 'photo' ? 'No se pudo guardar la foto.' : 'No se pudo guardar el video.'); }
}
async function newAttSheet() {
  const pid = S.attProject;
  const last = attSheetsOf(pid)[0];
  const today = todayISO(), live = S.projects.filter((p) => p.id !== pid).map((p) => attSheetsOf(p.id)[0]).find((s) => s && s.start <= today && today <= attEnd(s) && attLen(s) === ATT_DAYS);
  const start = last ? addDays(attEnd(last), 1) : live ? live.start : weekStart(today);
  const ref = db.collection('asistencia').doc();
  const ok = await write(() => ref.set({ projectId: pid, start, days: ATT_DAYS, entryLimit: last ? last.entryLimit || '' : '', exitFrom: last ? last.exitFrom || '' : '', workers: attWorkersOf(pid).map((w) => w.id), marks: {}, surprise: {}, createdAt: new Date().toISOString() }), 'Quincena lista');
  if (ok) { attJustMade = ref.id; S.attSheet = ref.id; S.attDay = attTodayIdx({ start, days: ATT_DAYS }); renderAll(); }
}
// Ordenar las quincenas de una obra: se escoge el día en que empezó una y todas van cada 14 días desde ahí (antes y
// después). Las marcas, la hora del pase y el medio día se quedan en su fecha; las planillas se rehacen alrededor de
// ellas. Las quincenas viejas (que terminaron 14 días o más antes de esa fecha) no se tocan.
const ATT_BACK = 42;
const attAlign = (x, iso) => addDays(x, Math.floor(daysBetween(x, iso) / ATT_DAYS) * ATT_DAYS);
const attRangeTxt = (start, days) => `del ${fmtDate(start)} al ${fmtDate(addDays(start, days - 1))}`;
function attRealign(pid, x) {
  const today = todayISO();
  if (!ymd(x)) return { err: 'Elige la fecha.' };
  if (x < addDays(today, -ATT_BACK) || x > addDays(today, ATT_DAYS)) return { err: 'Elige una fecha de las últimas seis semanas (o de las próximas dos).' };
  const all = attSheetsOf(pid).slice().reverse();
  const lim = addDays(x, -(ATT_DAYS - 1));
  const old = all.filter((s) => attEnd(s) >= lim), kept = all.filter((s) => attEnd(s) < lim);
  const floor = kept.length ? addDays(attEnd(kept[kept.length - 1]), 1) : '';
  // Lo que hay en cada fecha (aunque esté fuera de los días de su planilla, para no perder nada).
  const has = (m) => !!(m && (m.e || m.p || m.s));
  const byDate = new Map(), at = (d) => { if (!byDate.has(d)) byDate.set(d, { marks: {}, surprise: '', half: false }); return byDate.get(d); };
  let count = 0, clash = false;
  for (const s of old) {
    for (const [wid, ms] of Object.entries(s.marks || {})) for (const [k, m] of Object.entries(ms || {})) {
      if (!has(m)) continue;
      const v = at(attDate(s, Number(k)));
      if (v.marks[wid]) clash = true;
      v.marks[wid] = m; count++;
    }
    for (const [k, t] of Object.entries(s.surprise || {})) if (t) { const v = at(attDate(s, Number(k))); if (!v.surprise) count++; v.surprise = v.surprise || t; }
    for (const [k, h] of Object.entries(s.half || {})) if (h) { const v = at(attDate(s, Number(k))); if (!v.half) count++; v.half = true; }
  }
  if (clash) return { err: 'Hay un obrero marcado el mismo día en dos planillas de esta obra. Revisa esas marcas antes de ordenar las fechas.' };
  // Las quincenas que hacen falta: las que tienen marcas, la de hoy (y las del medio); si la fecha es más adelante, desde esa.
  const starts = [...byDate.keys(), today, ...(x > today ? [x] : [])].map((d) => attAlign(x, d)).sort();
  const out = [];
  for (let s0 = starts[0]; s0 <= starts[starts.length - 1]; s0 = addDays(s0, ATT_DAYS)) {
    const st = floor && s0 < floor ? floor : s0, end = addDays(s0, ATT_DAYS - 1);
    if (end >= st) out.push({ start: st, days: daysBetween(st, end) + 1, marks: {}, surprise: {}, half: {} });
  }
  let placed = 0;
  for (const [d, v] of byDate) {
    const p = out.find((q) => d >= q.start && d <= addDays(q.start, q.days - 1));
    if (!p) return { err: 'No se pudo ordenar sin perder marcas.' };
    const k = daysBetween(p.start, d);
    for (const [wid, m] of Object.entries(v.marks)) { (p.marks[wid] = p.marks[wid] || {})[k] = m; placed++; }
    if (v.surprise) { p.surprise[k] = v.surprise; placed++; }
    if (v.half) { p.half[k] = true; placed++; }
  }
  if (placed !== count) return { err: 'No se pudo ordenar sin perder marcas.' };
  // Obreros, horas de entrada y salida: los de las planillas de esas fechas (o la más nueva).
  const newest = old[old.length - 1] || kept[kept.length - 1] || null;
  for (const p of out) {
    const pEnd = addDays(p.start, p.days - 1);
    const over = old.filter((s) => s.start <= pEnd && attEnd(s) >= p.start);
    const lap = (s) => daysBetween(s.start > p.start ? s.start : p.start, attEnd(s) < pEnd ? attEnd(s) : pEnd);
    const src = over.slice().sort((a, b) => lap(b) - lap(a))[0] || newest;
    const ids = [];
    for (const s of over.length ? over : newest ? [newest] : []) for (const w of s.workers || []) if (!ids.includes(w)) ids.push(w);
    if (!over.length && !newest) for (const w of attWorkersOf(pid)) ids.push(w.id);
    for (const wid of Object.keys(p.marks)) if (!ids.includes(wid)) ids.push(wid);
    Object.assign(p, { workers: ids, entryLimit: (src && src.entryLimit) || '', exitFrom: (src && src.exitFrom) || '' });
  }
  const same = old.length === out.length && old.every((s, k) => s.start === out[k].start && attLen(s) === out[k].days);
  out.forEach((p, k) => { p.id = old[k] ? old[k].id : null; p.n = Object.values(p.marks).reduce((t, ms) => t + Object.keys(ms).length, 0); });
  // Una quincena que ya tiene su nómina no se mueve: lo que se aprobó y se pagó es con esas fechas.
  for (const [k, s] of old.entries()) {
    const n = nomOfSheet(s.id), p = out[k];
    if (!n || (p && p.start === s.start && p.days === attLen(s))) continue;
    if (nomSt(n) !== 'armando') return { err: `La ${nomNo(n)} (${attRangeTxt(s.start, attLen(s))}) ya se ${nomSt(n) === 'aprobar' ? 'mandó a aprobar' : 'aprobó'} con esas fechas: esa quincena no se puede mover.` };
    if (!p) return { err: `Con esa fecha desaparecería la quincena de la ${nomNo(n)}. Elimina primero esa nómina.` };
  }
  return { pid, x, old, out, same, gone: old.slice(out.length) };
}
function attRealignText(r) {
  const days = (p) => { const d = new Set(); for (const ms of Object.values(p.marks)) for (const k of Object.keys(ms)) d.add(k); return d.size; };
  return r.out.map((p) => `${attRangeTxt(p.start, p.days)}${p.days !== ATT_DAYS ? ` (${p.days} días)` : ''}${days(p) ? ` — ${plural(days(p), 'día marcado', 'días marcados')}` : ''}`);
}
function openAttStart() {
  const { sh } = attCurrent(derive());
  if (!sh || !canEdit()) return;
  flushAtt();
  // Se propone el día en que empezó la quincena que corre hoy en las obras (la más común; si empatan, la primera).
  const today = todayISO(), cur = S.projects.filter((p) => p.id !== sh.projectId).map((p) => attSheetsOf(p.id)[0]).filter(Boolean);
  const common = (arr) => { const c = new Map(); for (const d of arr) c.set(d, (c.get(d) || 0) + 1); return [...c].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map((x) => x[0])[0]; };
  const mine = attSheetsOf(sh.projectId).find((s) => s.start <= today && today <= attEnd(s));
  const live = [...cur, ...(mine ? [mine] : [])].filter((x) => x.start <= today && today <= attEnd(x) && attLen(x) === ATT_DAYS).map((x) => x.start);
  const guess = common(live) || common(cur.map((x) => x.start)) || (mine ? mine.start : weekStart(today));
  const p = D_projName(sh.projectId);
  const now = attSheetsOf(sh.projectId).slice(0, 3).reverse().map((s) => attRangeTxt(s.start, attLen(s)) + (attLen(s) !== ATT_DAYS ? ` (${attLen(s)} días)` : ''));
  openSheet(`<form id="att-start-form" data-p="${esc(sh.projectId)}" autocomplete="off">${sheetHead('Fechas de las quincenas')}<div class="sheet-b">
    <p class="hint">Escoge el día en que empezó una quincena (por ejemplo, el domingo en que empezó la de ahora). Las demás van cada 14 días desde ahí, antes y después. Las marcas se quedan en su fecha: no se pierde ninguna.</p>
    <p class="usage">Ahora ${esc(p)} tiene: ${esc(now.join(' · '))}.</p>
    <div class="field"><label for="att-start-d">Una quincena empezó el</label><input type="date" id="att-start-d" value="${esc(guess)}"></div>
    <div class="msg" id="att-start-msg"></div>
    <label class="check-row" id="att-start-all-row" hidden><input type="checkbox" id="att-start-all" checked><span id="att-start-all-txt"></span></label>
  </div><div class="sheet-f"><button type="submit" class="btn primary block" id="att-start-go">Ordenar las quincenas</button></div></form>`, { type: 'attstart', id: sh.projectId });
  attStartPreview();
}
const D_projName = (pid) => { const p = S.projects.find((x) => x.id === pid); return p ? p.name : 'la obra'; };
// Las otras obras que quedarían distintas con esa fecha (para hacer lo mismo en ellas).
function attRealignOthers(pid, x) {
  return S.projects.filter((p) => p.id !== pid && attSheetsOf(p.id).length).map((p) => ({ p, r: attRealign(p.id, x) })).filter((o) => !o.r.err && !o.r.same);
}
function attStartPreview() {
  const f = $('#att-start-form');
  if (!f) return;
  const x = $('#att-start-d').value, r = attRealign(f.dataset.p, x);
  const others = r.err ? [] : attRealignOthers(f.dataset.p, x);
  const msg = $('#att-start-msg');
  msg.innerHTML = `<span>${r.err ? esc(r.err) : r.same ? `En ${esc(D_projName(f.dataset.p))} las quincenas ya van así.${others.length ? ' Puedes ordenar las otras obras.' : ''}` : `Quedan así: ${attRealignText(r).map(esc).join(' · ')}. Ninguna marca se pierde.`}</span>`;
  msg.classList.toggle('warn', !!r.err);
  const row = $('#att-start-all-row');
  row.hidden = !others.length;
  $('#att-start-all-txt').textContent = others.length ? `Hacer lo mismo en ${others.map((o) => o.p.name).join(', ')}` : '';
  $('#att-start-go').disabled = !!r.err || (r.same && !(others.length && $('#att-start-all').checked));
}
async function saveAttStart() {
  const f = $('#att-start-form');
  if (!f) return;
  await flushAtt();
  const pid = f.dataset.p, x = $('#att-start-d').value, r = attRealign(pid, x);
  if (r.err) { toast(r.err); return; }
  const list = [...(r.same ? [] : [r]), ...($('#att-start-all') && $('#att-start-all').checked ? attRealignOthers(pid, x).map((o) => o.r) : [])];
  if (!list.length) { toast('Las quincenas ya van así.'); return; }
  const now = new Date().toISOString(), before = [], made = [];
  const ok = await write(async () => {
    for (const q of list) {
      for (const p of q.out) {
        const o = p.id ? q.old.find((s) => s.id === p.id) : null;
        const ref = p.id ? db.doc('asistencia/' + p.id) : db.collection('asistencia').doc();
        if (o) { const { id, ...data } = o; before.push([o.id, data]); } else made.push(ref.id);
        await ref.set({ projectId: q.pid, start: p.start, days: p.days, entryLimit: p.entryLimit, exitFrom: p.exitFrom, workers: p.workers, marks: p.marks, surprise: p.surprise, half: p.half, createdAt: (o && o.createdAt) || now, updatedAt: now });
        p.id = ref.id;
      }
      for (const g of q.gone) { const { id, ...data } = g; before.push([g.id, data]); await db.doc('asistencia/' + g.id).delete(); }
    }
  });
  if (!ok) return;
  closeSheet();
  const mineNow = (list.find((q) => q.pid === pid) || r).out, today = todayISO();
  const show = mineNow.find((p) => p.start <= today && today <= addDays(p.start, p.days - 1)) || mineNow[mineNow.length - 1];
  if (show && show.id) { attJustMade = show.id; S.attSheet = show.id; S.attDay = attTodayIdx({ start: show.start, days: show.days }); }
  renderAll();
  toastAct(list.length > 1 ? `Quincenas ordenadas en ${plural(list.length, 'obra', 'obras')}` : 'Quincenas ordenadas', 'Deshacer', () => write(async () => {
    for (const id of made) await db.doc('asistencia/' + id).delete();
    for (const [id, data] of before) await db.doc('asistencia/' + id).set(data);
  }, 'Fechas como estaban').then(() => { S.attSheet = ''; renderAll(); }));
}
function attMark(wid, f, v) {
  const { sh } = attCurrent(derive());
  if (!sh || !canEdit()) return;
  const k = S.attDay;
  attEdit(sh, (marks) => {
    const day = ((marks[wid] = marks[wid] || {})[k] = { ...(marks[wid][k] || {}) });
    day[f] = day[f] === v ? '' : v;
    // Si no vino, no hay pase ni salida (ni andamios).
    if (f === 'e' && day.e === 'x') { day.p = ''; day.s = ''; }
    if (f === 'e' && (!day.e || day.e === 'x')) delete day.a;
    if ((f === 'p' || f === 's') && day[f] && !day.e) day.e = 'ok';
  });
}
// «And»: ese día trabajó en los andamios (`all`, todo el día; `half`, la mitad; vacío, no).
function attAnd(wid, v) {
  const { sh } = attCurrent(derive());
  if (!sh || !canEdit()) return;
  const k = S.attDay;
  attEdit(sh, (marks) => {
    const day = ((marks[wid] = marks[wid] || {})[k] = { ...(marks[wid][k] || {}) });
    if (!v) { delete day.a; return; }
    day.a = v;
    if (!day.e || day.e === 'x') day.e = 'ok'; // quien estuvo en los andamios, vino
  });
}
function attAll(f) {
  const { sh } = attCurrent(derive());
  if (!sh || !canEdit()) return;
  const k = S.attDay;
  attEdit(sh, (marks) => {
    for (const w of attSheetWorkers(sh)) {
      const day = ((marks[w.id] = marks[w.id] || {})[k] = { ...(marks[w.id][k] || {}) });
      if (f === 'e' && !day.e) day.e = 'ok';
      if (f !== 'e' && day.e !== 'x' && !day[f]) { day[f] = 'ok'; if (!day.e) day.e = 'ok'; }
    }
  });
}
function attSurpriseNow() {
  const { sh } = attCurrent(derive());
  if (!sh || !canEdit()) return;
  const k = S.attDay;
  const now = new Date();
  attEdit(sh, (marks, surprise) => {
    if (!surprise[k]) surprise[k] = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
    for (const w of attSheetWorkers(sh)) {
      const day = ((marks[w.id] = marks[w.id] || {})[k] = { ...(marks[w.id][k] || {}) });
      if (day.e && day.e !== 'x' && !day.p) day.p = 'ok';
    }
  });
  toast('Pase sorpresa: los que llegaron quedan con ✓. Marca con x a los que no estaban.');
}
// Día entero o medio día: se escoge en cada día. Si otras obras tienen planilla ese día, se ofrece ponerles lo mismo.
async function attSetHalf(on) {
  const { sh } = attCurrent(derive());
  if (!sh || !canEdit()) return;
  const k = S.attDay, date = attDate(sh, k);
  if (attHalf(sh, k) === on) return;
  if (!(await setAttHalf(sh, k, on))) return;
  const d = ymd(date);
  const what = `${on ? 'Medio día' : 'Día entero'} el ${DOW_LONG[d.getDay()]} ${d.getDate()}`;
  const others = S.asistencia.filter((x) => x.id !== sh.id && ymd(x.start) && x.start <= date && date <= attEnd(x) && attHalf(x, attIdxOf(x, date)) !== on);
  if (!others.length) { toast(what + '.'); return; }
  toastAct(`${what} en esta obra.`, others.length === 1 ? 'También en la otra obra' : `También en las otras ${others.length}`, async () => {
    for (const x of others) if (!(await setAttHalf(x, attIdxOf(x, date), on))) return;
    toast(`${what} en todas las obras.`);
  });
}
function setAttHalf(sh, k, on) {
  const half = { ...(sh.half || {}) };
  if (on) half[k] = true; else delete half[k];
  return write(() => db.doc('asistencia/' + sh.id).update({ half, updatedAt: new Date().toISOString() }));
}
function openAttRules() {
  const R = attRules();
  const sel = (id, label, opts, v) => `<div class="field full"><label for="${id}">${label}</label><select id="${id}">${opts.map(([val, l]) => `<option value="${val}"${Number(val) === Number(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  const ded = [['0', 'No se descuenta'], ['0.25', 'Se descuenta ¼ de día'], ['0.5', 'Se descuenta ½ día'], ['1', 'No se paga el día']];
  openSheet(`<form id="att-rules-form" autocomplete="off">${sheetHead('Reglas del pase de lista')}<div class="sheet-b">
    <p class="hint">Así cuenta la app los días a pagar de cada obrero. Valen para todas las obras. Para un día de medio día (un feriado, por ejemplo), escoge <b>Medio día</b> en ese día de la planilla. A quien ese día trabajó en los andamios márcalo con <b>And</b>: sale en la nómina para que se sepa, pero no suma, porque lo paga el socio.</p>
    <div class="fields">
      ${sel('ar-late', 'Llegó después de la hora límite (T)', ded, R.late)}
      ${sel('ar-sm', 'No estaba en el pase sorpresa (x)', ded, R.surpriseMiss)}
      ${sel('ar-le', 'Se fue antes (x en la salida)', [['0.5', 'Cuenta ½ día'], ['0', 'No se paga el día'], ['1', 'Cuenta el día completo']], R.leftEarly)}
      ${sel('ar-c', 'Siguió corrido y se fue antes (C)', [['1', 'Cuenta 1 día'], ['0.5', 'Cuenta ½ día']], R.corrido)}
      ${sel('ar-cc', 'Siguió corrido hasta la salida (1½)', [['1.5', 'Cuenta día y medio'], ['1', 'Cuenta 1 día']], R.corridoFull)}
      ${sel('ar-sat', 'Sábado', [['1', 'Día entero, como cualquier día'], ['0.5', 'Todos los sábados valen medio día']], R.saturday)}
      ${sel('ar-sun', 'Domingo', [['1', 'Como cualquier día'], ['1.5', 'Vale día y medio'], ['2', 'Vale doble']], R.sunday)}
    </div></div><div class="sheet-f"><button type="submit" class="btn primary block">Guardar</button></div></form>`, { type: 'att-rules' });
}
async function saveAttRules() {
  const g = (id) => Number($(id).value);
  const data = { late: g('#ar-late'), surpriseMiss: g('#ar-sm'), leftEarly: g('#ar-le'), corrido: g('#ar-c'), corridoFull: g('#ar-cc'), saturday: g('#ar-sat'), sunday: g('#ar-sun'), rev: 3, updatedAt: new Date().toISOString() };
  if (await write(() => db.doc('settings/asistencia').set(data), 'Reglas guardadas')) { S.attRules = data; closeSheet(); renderAll(); }
}
// Excel de la quincena: la planilla con las marcas y el resumen para pagar.
function attWorkbook(sh, proj) {
  const { XS, sheetXml, buildXlsx } = FILES;
  const R = attRules();
  const st = S.settings || {};
  const rows = attSheetWorkers(sh);
  const marks = attMarks(sh), surprise = attSurprise(sh);
  const n = attLen(sh);
  const top = [[{ v: st.company || 'Pase de lista', s: XS.title }], [{ v: `Pase de lista · ${proj.name} · ${attPeriodLabel(sh)}`, s: XS.bold }], [{ v: [`Entrada hasta las ${sh.entryLimit || '—'}`, `Salida desde las ${sh.exitFrom || '—'}`, 'Generado el ' + fmtDate(todayISO())].join(' · '), s: XS.muted }]];
  const g = [...top];
  const h1 = [{ v: '', s: XS.head }, { v: '', s: XS.head }, { v: '', s: XS.head }], h2 = [{ v: 'No.', s: XS.head }, { v: 'Obrero', s: XS.head }, { v: 'Función', s: XS.head }];
  for (let k = 0; k < n; k++) { const d = ymd(attDate(sh, k)); h1.push({ v: `${DOW[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}${attHalf(sh, k) ? ' ½' : ''}`, s: XS.head }, { v: '', s: XS.head }, { v: '', s: XS.head }); h2.push({ v: 'E', s: XS.head }, { v: 'P', s: XS.head }, { v: 'S', s: XS.head }); }
  for (const x of ['Días a pagar', 'Pago por día', 'Total']) { h1.push({ v: '', s: XS.head }); h2.push({ v: x, s: XS.headR }); }
  // Los días en los andamios no suman: van al lado, y sus casillas, sombreadas.
  const ands = rows.map((w) => attTotals(sh, w.id, R)), and = ands.some((t) => t.and), AND = 'En los andamios (lo paga el socio)', andCell = (t) => ({ v: t.and ? `${nomDays(t.and)}: ${andTxt(t.andAt, sh.start)}` : '', s: XS.ind });
  if (and) { h1.push({ v: '', s: XS.head }); h2.push({ v: AND, s: XS.headInd }); }
  g[3] = h1; g[4] = h2;
  let total = 0;
  rows.forEach((w, j) => {
    const t = attTotals(sh, w.id, R);
    const pay = isNum(w.pay) ? round2(t.days * w.pay) : null;
    if (pay) total = round2(total + pay);
    const r = [{ v: j + 1, s: XS.int }, { v: w.name || '' }, { v: w.role || '' }];
    for (let k = 0; k < n; k++) { const m = (marks[w.id] || {})[k] || {}, st = attAndPart(m) ? { s: XS.shade } : {}; r.push({ v: ATT_SHOW[m.e] || '', ...st }, { v: ATT_SHOW[m.p] || '', ...st }, { v: ATT_SHOW[m.s] || '', ...st }); }
    r.push({ v: t.days }, isNum(w.pay) ? { v: w.pay, s: XS.money } : { v: '' }, pay == null ? { v: '' } : { v: pay, s: XS.money });
    if (and) r.push(andCell(t));
    g.push(r);
  });
  const pr = [{ v: '' }, { v: 'Hora del pase sorpresa', s: XS.bold }, { v: '' }];
  for (let k = 0; k < n; k++) pr.push({ v: surprise[k] || '' }, { v: '' }, { v: '' });
  g.push(pr);
  const tr = [{ v: '' }, { v: 'Total', s: XS.totLabel }, { v: '' }];
  for (let k = 0; k < n * 3 + 2; k++) tr.push({ v: '', s: XS.totBlank });
  tr.push({ v: total, s: XS.totMoney });
  if (and) tr.push({ v: '', s: XS.totBlank });
  g.push(tr);
  g.push([]);
  g.push([{ v: 'E: ✓ llegó a tiempo · T llegó después de la hora límite · x no vino.   P: ✓ estaba · x no estaba.   S: ✓ estaba a la salida · C siguió corrido sin almorzar y se fue antes · 1½ siguió corrido hasta la salida · x se fue antes.' + (attHalfDays(sh).length ? '   ½ = ese día se trabajó medio día y todo cuenta la mitad.' : '') + (and ? '   Sombreado = ese día trabajó en los andamios: no se paga aquí, lo paga el socio.' : ''), s: XS.muted }]);
  const widths = [5, 24, 14, ...Array(n * 3).fill(3.6), 12, 13, 14, ...(and ? [60] : [])];
  // Resumen para pagar.
  const rs = [...top];
  rs[4] = ['Obrero', 'Función', 'Días a pagar', 'Tardanzas', 'Faltas', 'No estaba en el pase', 'Se fue antes', 'C', '1½', 'Pago por día', 'Total'].map((v, j) => ({ v, s: j < 2 ? XS.head : XS.headR }));
  if (and) rs[4].push({ v: AND, s: XS.headInd });
  rows.forEach((w) => {
    const t = attTotals(sh, w.id, R);
    rs.push([{ v: w.name || '' }, { v: w.role || '' }, { v: t.days }, { v: t.late, s: XS.int }, { v: t.absent, s: XS.int }, { v: t.surpriseMiss, s: XS.int }, { v: t.leftEarly, s: XS.int }, { v: t.corrido, s: XS.int }, { v: t.corridoFull, s: XS.int }, isNum(w.pay) ? { v: w.pay, s: XS.money } : { v: '' }, isNum(w.pay) ? { v: round2(t.days * w.pay), s: XS.money } : { v: '' }, ...(and ? [andCell(t)] : [])]);
  });
  rs.push([{ v: 'Total', s: XS.totLabel }, { v: '', s: XS.totBlank }, { v: round2(rows.reduce((s, w) => s + attTotals(sh, w.id, R).days, 0)), s: XS.totBlank }, ...Array(7).fill(0).map(() => ({ v: '', s: XS.totBlank })), { v: total, s: XS.totMoney }, ...(and ? [{ v: '', s: XS.totBlank }] : [])]);
  const footer = `&L${(st.company || 'Pase de lista').replace(/&/g, '&&')}&C${('Pase de lista ' + proj.name).replace(/&/g, '&&')}&RPágina &P de &N`;
  return buildXlsx([
    { name: 'Resumen', xml: sheetXml(rs, { widths: [26, 14, 12, 11, 9, 13, 12, 6, 6, 13, 15, ...(and ? [60] : [])], selected: true, landscape: true, footer }) },
    { name: 'Planilla', xml: sheetXml(g, { widths, freeze: 5, landscape: true, fitWidth: 1, footer }) },
  ], { title: 'Pase de lista - ' + proj.name, creator: st.preparedBy || 'Facturas de Proyectos', names: [] });
}
// PDF como la planilla de papel (carta acostada). En blanco: con los nombres y sin marcas, para imprimir.
async function attPdf(sh, proj, blank) {
  const { PDFDocument, StandardFonts, rgb } = await pdflib();
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  out.setTitle(pdfSafe('Pase de lista - ' + proj.name));
  out.setCreator(PDF_CREATOR);
  const R = attRules();
  const W = 792, H = 612, M = 24;
  const ink = rgb(0.08, 0.11, 0.16), grey = rgb(0.38, 0.42, 0.48), line = rgb(0.55, 0.58, 0.63), band = rgb(0.92, 0.93, 0.95), navy = rgb(0.137, 0.255, 0.353);
  const n = attLen(sh);
  const people = attSheetWorkers(sh);
  const rows = blank ? [...people, ...Array(Math.max(0, 17 - people.length)).fill(null)] : people;
  const marks = blank ? {} : attMarks(sh), surprise = blank ? {} : attSurprise(sh);
  // Si alguien estuvo en los andamios, las filas van un poco más altas (debajo de sus marcas sale «And») y hay una columna más.
  const and = !blank && people.some((w) => attTotals(sh, w.id, R).and), cAnd = and ? 26 : 0;
  const cNo = 16, cName = 96, cRole = 56, cTot = (blank ? 0 : 82) + cAnd;
  const dayW = (W - 2 * M - cNo - cName - cRole - cTot) / n, cw = dayW / 3;
  const rowH = and ? 20 : 15, up = rowH - 15, headH = 28;
  const T = (pg, s, x, y, size, f = font, color = ink) => pg.drawText(pdfSafe(s), { x, y, size, font: f, color });
  const C = (pg, s, cx, y, size, f = font, color = ink) => { const t = pdfSafe(s); pg.drawText(t, { x: cx - f.widthOfTextAtSize(t, size) / 2, y, size, font: f, color }); };
  const fit = (s, f, size, w) => { let t = pdfSafe(s); while (t.length > 1 && f.widthOfTextAtSize(t, size) > w) t = t.slice(0, -1); return t; };
  const check = (pg, cx, cy) => { pg.drawLine({ start: { x: cx - 2.6, y: cy }, end: { x: cx - 0.6, y: cy - 2.2 }, thickness: 1.1, color: ink }); pg.drawLine({ start: { x: cx - 0.6, y: cy - 2.2 }, end: { x: cx + 3, y: cy + 2.8 }, thickness: 1.1, color: ink }); };
  const perPage = Math.max(1, Math.floor((H - 2 * M - 70 - headH - 2 * rowH - 50) / rowH));
  const x0 = M, xDays = M + cNo + cName + cRole, xTot = xDays + n * dayW;
  for (let start = 0; start < Math.max(rows.length, 1); start += perPage) {
    const pg = out.addPage([W, H]);
    let y = H - M;
    T(pg, 'PASE DE LISTA — ' + proj.name, M, y - 12, 14, bold);
    { const cl = [S.settings.company || '', companyLine(S.settings)].filter(Boolean).join('  ·  '); T(pg, cl, W - M - font.widthOfTextAtSize(pdfSafe(cl), 8), y - 10, 8, font, grey); }
    y -= 28;
    T(pg, `Obreros por la casa   ·   Entrada hasta las: ${sh.entryLimit || '______'}   ·   Salida desde las: ${sh.exitFrom || '______'}   ·   ${attPeriodLabel(sh)}`, M, y, 9, font, ink);
    y -= 14;
    T(pg, 'E = entrada · P = pase sorpresa · S = salida' + (attHalfDays(sh).length ? ' · ½ = medio día (ese día todo cuenta la mitad)' : ''), M, y, 8, font, grey);
    y -= 12;
    const top = y;
    pg.drawRectangle({ x: x0, y: top - headH, width: W - 2 * M, height: headH, color: band });
    T(pg, 'No.', x0 + 2, top - 18, 7.5, bold);
    T(pg, 'Obreros', x0 + cNo + 3, top - 18, 7.5, bold);
    T(pg, 'Función', x0 + cNo + cName + 3, top - 18, 7.5, bold);
    for (let k = 0; k < n; k++) {
      const d = ymd(attDate(sh, k));
      const cx = xDays + k * dayW + dayW / 2;
      C(pg, `${DOW[d.getDay()]} ${d.getDate()}${attHalf(sh, k) ? ' ½' : ''}`, cx, top - 11, 7.5, bold);
      ['E', 'P', 'S'].forEach((l, j) => C(pg, l, xDays + k * dayW + cw * j + cw / 2, top - 23, 6, font, grey));
    }
    if (!blank) { C(pg, 'Días', xTot + 15, top - 18, 7.5, bold); C(pg, 'Pago', xTot + 15 + 41, top - 18, 7.5, bold); }
    if (and) C(pg, 'And', W - M - cAnd / 2, top - 18, 7.5, bold);
    const slice = rows.slice(start, start + perPage);
    let yy = top - headH;
    for (let k = 0; k < n; k++) for (let q = 1; q < 3; q++) { const x = xDays + k * dayW + cw * q; pg.drawLine({ start: { x, y: yy + 9 }, end: { x, y: yy - slice.length * rowH }, thickness: 0.25, color: line, dashArray: [1, 1.5] }); }
    slice.forEach((w, j) => {
      const y1 = yy - rowH;
      const yt = y1 + 4.5 + up / 2;
      T(pg, String(start + j + 1), x0 + 3, yt, 7.5);
      if (w) { T(pg, fit(w.name || '', bold, 7.5, cName - 5), x0 + cNo + 3, yt, 7.5, bold); T(pg, fit(w.role || '', font, 7, cRole - 5), x0 + cNo + cName + 3, yt, 7); }
      if (w && !blank) {
        const ms = marks[w.id] || {};
        for (let k = 0; k < n; k++) {
          const m = ms[k] || {};
          ['e', 'p', 's'].forEach((f, q) => {
            const v = m[f];
            if (!v) return;
            const cx = xDays + k * dayW + cw * q + cw / 2;
            if (v === 'ok') check(pg, cx, y1 + 7.2 + up); else C(pg, ATT_SHOW[v], cx, y1 + 4.5 + up, v === 'cc' ? 5.6 : 7, bold);
          });
          if (attAndPart(m)) { pg.drawRectangle({ x: xDays + k * dayW + 1, y: y1 + 1, width: dayW - 2, height: 7.4, color: rgb(1, 1, 1) }); C(pg, attAndPart(m) < 1 ? '½ And' : 'And', xDays + k * dayW + dayW / 2, y1 + 2.6, 6.2, bold, navy); }
        }
        const t = attTotals(sh, w.id, R);
        C(pg, fmtDays(t.days), xTot + 15, yt, 7.5, bold);
        if (isNum(w.pay)) { const s = money(round2(t.days * w.pay)); T(pg, fit(s, font, 7, 50), W - M - cAnd - 3 - font.widthOfTextAtSize(fit(s, font, 7, 50), 7), yt, 7); }
        if (t.and) C(pg, fmtDays(t.and), W - M - cAnd / 2, yt, 7.5, bold, navy);
      }
      pg.drawLine({ start: { x: x0, y: y1 }, end: { x: W - M, y: y1 }, thickness: 0.4, color: line });
      yy = y1;
    });
    // Hora del pase sorpresa.
    const ys = yy - 15;
    T(pg, 'Hora del pase sorpresa', x0 + cNo + 3, ys + 4.5, 7.5, bold);
    for (let k = 0; k < n; k++) if (surprise[k]) C(pg, surprise[k], xDays + k * dayW + dayW / 2, ys + 4.5, 7.5, bold);
    pg.drawLine({ start: { x: x0, y: ys }, end: { x: W - M, y: ys }, thickness: 0.4, color: line });
    // Rejilla.
    const yb = ys;
    for (const x of [x0, x0 + cNo, x0 + cNo + cName, xDays, ...Array.from({ length: n }, (_, k) => xDays + (k + 1) * dayW), W - M]) pg.drawLine({ start: { x, y: top }, end: { x, y: yb }, thickness: 0.7, color: line });
    if (!blank) for (const x of [xTot + 30, ...(and ? [W - M - cAnd] : [])]) pg.drawLine({ start: { x, y: top }, end: { x, y: yb }, thickness: 0.5, color: line });
    pg.drawLine({ start: { x: x0, y: top }, end: { x: W - M, y: top }, thickness: 0.7, color: line });
    pg.drawLine({ start: { x: x0, y: top - headH }, end: { x: W - M, y: top - headH }, thickness: 0.7, color: line });
    let yl = yb - 14;
    T(pg, 'E: marca = llegó a tiempo · T = llegó después de la hora límite · x = no vino.     P: marca = estaba · x = no estaba.', M, yl, 7.5, font, grey);
    yl -= 10;
    T(pg, 'S: marca = estaba a la salida · C = siguió corrido sin almorzar y se fue antes (día completo) · 1½ = siguió corrido hasta la salida (día y medio) · x = se fue antes.', M, yl, 7.5, font, grey);
    if (and || blank) { yl -= 10; T(pg, `And = ese día trabajó en los andamios: ${blank ? 'no suma en la nómina, lo paga el socio' : 'no suma en «Días» ni en «Pago», lo paga el socio'}${and ? ' (½ And = solo medio día)' : ''}.`, M, yl, 7.5, font, grey); }
    if (start + perPage >= rows.length) {
      if (!blank) {
        const tot = round2(people.reduce((s, w) => s + (isNum(w.pay) ? round2(attTotals(sh, w.id, R).days * w.pay) : 0), 0));
        const s = 'Total a pagar: ' + money(tot);
        T(pg, s, W - M - bold.widthOfTextAtSize(pdfSafe(s), 9.5), yl - 14, 9.5, bold);
      }
      const ySig = M + 8, sw = 170;
      ['Encargado', 'Revisó', 'Autorizó'].forEach((l, j) => { const x = M + j * (sw + 60); pg.drawLine({ start: { x, y: ySig + 10 }, end: { x: x + sw, y: ySig + 10 }, thickness: 0.7, color: ink }); T(pg, l, x, ySig, 7.5, bold, grey); });
    }
  }
  stampPages(out, font, rgb, (blank ? 'Planilla en blanco · ' : 'Pase de lista · ') + proj.name + ' · ' + attPeriodLabel(sh), { x: M, y: 10 });
  return out.save();
}
async function attExport(kind) {
  // Lo último que se marcó se guarda primero, y el archivo sale con eso aunque la lista todavía no se haya puesto al día.
  const pend = attPend ? JSON.parse(JSON.stringify({ id: attPend.id, marks: attPend.marks, surprise: attPend.surprise })) : null;
  await flushAtt();
  const D = derive();
  const { sh: cur } = attCurrent(D);
  const sh = cur && pend && pend.id === cur.id ? { ...cur, marks: pend.marks, surprise: pend.surprise } : cur;
  const proj = D.projById.get(S.attProject);
  if (!sh || !proj) return;
  const name = fileSafe(`Pase de lista ${proj.name} ${sh.start} al ${attEnd(sh)}`);
  try {
    if (kind === 'xlsx') { deliverFile(attWorkbook(sh, proj), name + '.xlsx'); return; }
    const bytes = await attPdf(sh, proj, kind === 'blank');
    deliverFile(new Blob([bytes], { type: 'application/pdf' }), (kind === 'blank' ? 'Planilla en blanco ' : '') + name + '.pdf');
  } catch (e) { console.error(e); toast('No se pudo preparar el archivo.'); }
}

/* ---------- nómina: datos y cuentas ---------- */
// Una nómina por quincena y por obra. Los días salen del pase de lista (no se escriben a mano); a eso se le suman los
// trabajos aparte (cada uno en su línea, con el día, el lugar, la cantidad y quién lo autorizó), los pagos fijos, los avances
// de los maestros y los ajustes. Al mandarla a aprobar se guarda una copia con todo (n.frozen): lo que se marque después en
// el pase de lista ya no la cambia, y la diferencia se propone en la próxima. Se aprueba completa antes de sacar el dinero,
// cada persona firma al cobrar, se cuadra el efectivo y se cierra. Cerrada queda con candado (está en js/runtime.js).
const NOM_LABEL = { armando: 'Armando', aprobar: 'Por aprobar', aprobada: 'Por pagar', cerrada: 'Cerrada' };
const NOM_STAMP = { armando: 'armando', aprobar: 'presentado', aprobada: 'presentado', cerrada: 'pagado' };
const NOM_STEPS = [['armando', 'Armar'], ['aprobar', 'Aprobar'], ['aprobada', 'Pagar'], ['cerrada', 'Cerrar']];
const NOM_HOW = { firma: 'Cobró y firmó', hoja: 'Firmó en la hoja', transferencia: 'Por transferencia', cheque: 'Con cheque', nocobro: 'No cobró' };
const NOM_METHODS = [['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['cheque', 'Cheque']];
const nomSt = (n) => (n && NOM_LABEL[n.status] ? n.status : 'armando');
const nomOf = (id) => S.nominas.find((n) => n.id === id) || null;
const nomOfSheet = (shId) => S.nominas.find((n) => n.sheetId === shId) || null;
const nomSheet = (n) => S.asistencia.find((a) => a.id === n.sheetId) || null;
const nomNo = (n) => ('Nómina ' + (Number(n && n.number) || '')).trim();
const nomFrom = (n) => (n.frozen ? n.frozen.from : (nomSheet(n) || {}).start || n.from || '');
const nominasOf = (pid) => S.nominas.filter((n) => n.projectId === pid).sort((a, b) => String(nomFrom(b)).localeCompare(String(nomFrom(a))) || (Number(b.number) || 0) - (Number(a.number) || 0));
const nomPeriod = (v) => attPeriodLabel({ start: v.from, days: v.len });
const nomDay = (iso) => { const d = ymd(iso); return d ? `${DOW_LONG[d.getDay()]} ${fmtDayMon(iso)}` : ''; };
const nomDays = (n) => `${fmtDays(n)} ${n === 1 ? 'día' : 'días'}`;
// «Ana, Luis y Pedro» (y si son muchos, «Ana, Luis, Pedro y 4 más»).
const listY = (arr, max = 4) => { const a = arr.length > max ? [...arr.slice(0, max - 1), `${arr.length - max + 1} más`] : arr; return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]; };
const wById = (id) => S.workers.find((w) => w.id === id) || null;
// Los maestros (cobran por avance) y los de pago fijo tienen su ficha igual que los obreros, pero no salen en el pase de lista.
const kindPeople = (pid, kind, all) => S.workers.filter((w) => w.projectId === pid && w.kind === kind && (all || w.active !== false)).sort((a, b) => (a.seq || 0) - (b.seq || 0) || String(a.name || '').localeCompare(String(b.name || '')));
// Pago fijo de cada quincena: quien cobra por algo más que sus días (el sereno, por ejemplo, que también va en el pase de
// lista) o quien no va en la lista. Lo acordado está en su ficha; si en una nómina sale otro monto, se avisa.
const fixedPeople = (pid, all) => S.workers.filter((w) => w.projectId === pid && (w.kind === 'fijo' || w.fixed > 0) && (all || w.active !== false)).sort((a, b) => (a.seq || 0) - (b.seq || 0));
const fixedWhy = (w) => (w ? w.fixedFor || (w.kind === 'fijo' ? w.role : '') || '' : '');
const wJob = (w, id) => ((w && w.jobs) || []).find((j) => j.id === id) || null;
// Los cobros que valen (los que se deshicieron quedan apuntados, para que otro aparato no los vuelva a poner).
const nomPays = (n) => Object.fromEntries(Object.entries((n && n.pays) || {}).filter(([, p]) => p && !p.off));
const newKey = () => Date.now().toString(36) + Math.floor(Math.random() * 1679616).toString(36).padStart(4, '0');
const nomDates = (l) => (ymd(l.to) && l.to > l.day ? `del ${nomDay(l.day)} al ${nomDay(l.to)}` : nomDay(l.day));

// Un trabajo aparte. «Oficio»: se le paga la diferencia entre el precio de ese oficio y su día normal, que ya está en el pase
// de lista (2,500 − 1,100 = 1,400). «Monto»: un precio acordado; si el trabajo le tomó el día y va por un solo precio, se le
// quita su día normal. Un mismo día nunca se paga dos veces: `used` lleva lo que ya tomó otra línea.
function nomCalcJob(x, p, sh, used) {
  const len = sh ? attLen(sh) : 0, a = sh && ymd(x.day) ? attIdxOf(sh, x.day) : -1, b = sh && ymd(x.to) && x.to > x.day ? attIdxOf(sh, x.to) : a;
  const one = b === a;
  if (a < 0 || b >= len) { x.err = one ? 'ese día no es de esta quincena' : 'esos días no son de esta quincena'; return; }
  const byDay = x.time !== 'fuera' && (x.way === 'oficio' || x.replaces);
  if (byDay) {
    const eff = {};
    let sum = 0, marked = false, came = false, and = false;
    for (let k = a; k <= b; k++) {
      const val = p ? p.v[k] : null;
      if (val === null || val === undefined) continue;
      marked = true;
      if (p.and[k] !== undefined) and = true;
      if (!val) continue;
      came = true;
      const e = Math.min(x.time === 'medio' ? 0.5 : 1, round2(Math.max(0, val - (used.get(x.wid + '|' + k) || 0))));
      if (e > 0) { eff[k] = e; sum = round2(sum + e); }
    }
    if (!sum) { x.err = !marked ? (one ? 'ese día no está marcado en el pase de lista' : 'esos días no están marcados en el pase de lista') : came ? 'ese día ya se le paga completo en otro trabajo aparte' : and ? (one ? 'ese día estuvo en los andamios: lo paga el socio' : 'esos días estuvo en los andamios: los paga el socio') : 'el pase de lista dice que no vino'; return; }
    for (const [k, e] of Object.entries(eff)) used.set(x.wid + '|' + k, round2((used.get(x.wid + '|' + k) || 0) + e));
    x.eff = sum;
    if (x.way !== 'oficio') for (const [k, e] of Object.entries(eff)) p.rep[k] = round2((p.rep[k] || 0) + e);
  }
  if (x.way === 'oficio') {
    if (!p || !isNum(p.pay)) { x.err = 'falta su pago por día'; return; }
    if (!isNum(x.price) || x.price <= p.pay) { x.err = 'el precio de ese oficio no pasa de su día normal'; return; }
    x.base = p.pay;
    x.amount = round2(x.eff * (x.price - p.pay));
  }
}
// Cómo salió el monto de una línea, en palabras.
function nomLineHow(l) {
  if (l.t === 'aparte') return l.way === 'oficio' ? `Completivo: ${money(l.price)} − ${money(l.base)}${l.eff !== 1 ? ' × ' + nomDays(l.eff) : ''}` : 'Precio acordado' + (l.replaces ? `; no se le paga su día normal${l.eff && l.eff !== 1 ? ` (${nomDays(l.eff)})` : ''}` : '');
  if (l.t === 'maestro') return l.ret < 0 && !l.gross ? 'Se le devuelve lo retenido' : l.ret ? `Avance ${money(l.gross)} − retenido ${money(l.ret)}` : 'Avance del trabajo';
  if (l.t === 'fijo') return 'Pago fijo de la quincena';
  if (l.t === 'andamio') return `No suma: ${andPayer(l)}`;
  return l.amount < 0 ? 'Se le descuenta' : 'Se le suma';
}
const NOM_TIME = { dia: 'todo el día', medio: 'medio día', fuera: 'después de la salida' };
// Una línea en una frase (para el desglose de cada persona, el PDF y el Excel).
function nomLineText(l) {
  if (l.t === 'aparte') return `Aparte, ${nomDates(l)}: ${[l.what, l.place].filter(Boolean).join(', ')}`;
  if (l.t === 'maestro') return `Avance: ${l.what || 'su trabajo'}${l.ret ? ` (retenido ${money(l.ret)})` : ''}`;
  if (l.t === 'fijo') return 'Pago fijo' + (l.note ? ': ' + l.note : '');
  if (l.t === 'andamio') return `Andamios: ${l.what}`;
  return l.why || 'Ajuste';
}
// Los días de cada persona en una quincena, y lo que vale cada marca.
function nomDaysOf(sh, marks, R, payOf) {
  const q = { people: [], by: new Map(), idle: [], used: new Map() }, len = sh ? attLen(sh) : 0;
  for (const w of sh ? attSheetWorkers(sh) : []) {
    const mine = marks[w.id] || {}, pay = payOf ? payOf(w) : w.pay;
    const p = { wid: w.id, name: w.name || 'Sin nombre', role: w.role || '', pay: isNum(pay) ? pay : null, v: [], m: [], rep: {}, and: {}, late: 0, absent: 0, noExit: 0 };
    for (let k = 0; k < len; k++) {
      const m = mine[k] && mine[k].e ? mine[k] : null;
      p.v.push(m ? attDayValue(m, R, attDow(sh, k), attHalf(sh, k)) : null);
      p.m.push(markKey(m));
      if (!m) continue;
      const and = attAndPart(m); // lo que estuvo en los andamios no suma: va aparte
      if (and) p.and[k] = attAndValue(m, R, attDow(sh, k), attHalf(sh, k));
      if (m.e === 't' && and < 1) p.late++;
      if (m.e === 'x') p.absent++; else if (!m.s && and < 1) p.noExit++;
    }
    if (p.v.some((x) => x !== null)) { q.people.push(p); q.by.set(w.id, p); } else q.idle.push(p.name);
  }
  return q;
}
const markKey = (m) => (m && m.e ? [m.e, m.p || '', m.s || '', ...(m.a ? [m.a] : [])].join('/') : '');
const addUp = (o) => Object.values(o || {}).reduce((t, x) => t + (x || 0), 0);
// Los que estuvieron en los andamios, y cuántos días cada uno.
const andPeople = (v) => v.people.filter((p) => Object.keys(p.and || {}).length), nomAnd = (p) => round2(addUp(p.and));
// Lo de los andamios en una nómina: los montos (líneas «andamio») y los días. Lo paga el socio: no suma en el total ni nadie firma
// por eso; se pone para que lo sepa quien manda el dinero, y por eso se dice siempre al lado del total.
const andLines = (v) => v.lines.filter((l) => l.t === 'andamio'), andPayer = (l) => { const p = String(l.payer || 'el socio').replace(/^(El|La|Los|Las|Un) /, (x) => x.toLowerCase()); return (/^l[oa]s /.test(p) ? 'lo pagan ' : 'lo paga ') + p; };
const andSum = (T) => [T.andPay ? money(T.andPay) : '', T.and ? nomDays(T.and) : ''].filter(Boolean).join(' · ');
const andAside = (T) => (andSum(T) ? `Aparte, andamios: ${andSum(T)} (no suman)` : '');
// Los días que se le pagan: los del pase de lista menos los que van como trabajo aparte.
const nomNet = (p) => round2(addUp(p.v) - addUp(p.rep));

// Trabajos aparte que llegan tarde: si se paga antes de que termine la quincena, los de los últimos días van en la nómina
// siguiente, pero el día se sigue mirando en el pase de lista de aquella quincena.
const lineEnd = (l) => (l.to > l.day ? l.to : l.day);
const inSheet = (sh, l) => l.t === 'aparte' && l.day >= sh.start && l.day <= attEnd(sh);
const prevSheet = (sh) => attSheetsOf(sh.projectId).find((a) => a.start < sh.start) || null;
const sheetBefore = (sh, day) => attSheetsOf(sh.projectId).find((a) => a.start < sh.start && day >= a.start && day <= attEnd(a)) || null;
// Una quincena que ya se mandó, mirada otra vez: con las marcas de ahora, pero con el pago por día y las reglas de cuando se
// mandó, y con los trabajos de esos días que estén en cualquier nómina, menos en la que se está haciendo (`cur`).
function nomReplay(sh, cur) {
  const b = nomOfSheet(sh.id), fz = b && b.id !== cur.id && nomSt(b) !== 'armando' ? b.frozen : null, was = new Map((fz ? fz.people : []).map((p) => [p.wid, p]));
  const q = nomDaysOf(sh, attMarks(sh), (fz && fz.rules) || attRules(), (w) => (was.has(w.id) ? was.get(w.id).pay : w.pay));
  q.run = (l) => { const x = { ...l, err: '' }; nomCalcJob(x, q.by.get(l.wid) || null, sh, q.used); return x; };
  q.jobs = new Map();
  if (fz) { const pos = new Map((b.lines || []).map((l, k) => [l.id, k])), at = (l) => (pos.has(l.id) ? pos.get(l.id) : 1e6); for (const l of fz.lines.filter((x) => inSheet(sh, x)).sort((x, y) => at(x) - at(y))) q.jobs.set(l.id, q.run(l)); }
  for (const o of nominasOf(sh.projectId)) if (o.id !== cur.id && o.sheetId !== sh.id) for (const l of (nomSt(o) !== 'armando' && o.frozen ? o.frozen.lines : o.lines) || []) if (inSheet(sh, l)) q.run(l);
  return q;
}
// La misma línea en otra nómina que ya se mandó: no se paga dos veces.
const nomTwin = (n, l) => (l.t === 'fijo' ? null : S.nominas.find((o) => o.id !== n.id && nomSt(o) !== 'armando' && o.frozen && o.frozen.lines.some((y) => y.id === l.id)) || null);
// Todo lo que lleva la nómina, calculado del pase de lista y de sus líneas.
function nomCalc(n, fresh) {
  const sh = fresh || nomSheet(n), R = attRules(), len = sh ? attLen(sh) : 0;
  const { people, by, idle, used } = nomDaysOf(sh, (sh && (fresh ? fresh.marks : attMarks(sh))) || {}, R), past = new Map();
  const job = (x) => {
    const old = sh && ymd(x.day) && x.day < sh.start ? sheetBefore(sh, x.day) : null, b = old && nomOfSheet(old.id);
    if (!old) { nomCalcJob(x, by.get(x.wid) || null, sh, used); return; }
    x.late = true;
    if (lineEnd(x) > attEnd(old)) { x.err = 'esos días son de dos quincenas: anótalo en dos partes'; return; }
    if (b && nomSt(b) === 'armando') { x.err = `ese día va en la ${nomNo(b)}, que todavía no se ha mandado`; return; }
    if (!past.has(old.id)) past.set(old.id, nomReplay(old, n));
    const q = past.get(old.id);
    nomCalcJob(x, q.by.get(x.wid) || null, old, q.used);
  };
  const lines = (n.lines || []).map((l) => {
    const w = wById(l.wid), x = { ...l, name: (w && w.name) || l.name || 'Sin nombre', role: (w && w.role) || '', err: '' };
    delete x.seen; // lo que se vio en la obra se sigue anotando después de aprobada: no es parte de lo aprobado
    const twice = nomTwin(n, l);
    if (twice) x.err = `ya va en la ${nomNo(twice)}`;
    else if (l.t === 'andamio') { x.name = l.what || 'Andamios'; if (!(l.amount > 0)) x.err = 'falta el monto'; }
    else if (l.t === 'aparte') job(x);
    else if (l.t === 'maestro') {
      const j = wJob(w, l.job);
      x.gross = isNum(l.gross) ? l.gross : 0; x.ret = isNum(l.ret) ? l.ret : 0;
      x.amount = round2(x.gross - x.ret);
      x.what = j ? j.what : '';
      if (j) { const c = jobAcc(w, j, n); x.acc = { agreed: isNum(j.agreed) ? j.agreed : null, was: round2(c.paid - x.gross), paid: c.paid, ret: c.ret, pct: c.pct }; }
      if (!j) x.err = 'falta escoger el trabajo'; else if (!x.amount) x.err = 'falta el monto del avance';
    }
    if (!x.err && !isNum(x.amount)) x.err = 'falta el monto';
    if (x.err) x.amount = 0;
    return x;
  });
  const per = [], idx = new Map();
  const add = (who, method, item) => {
    const m = method || 'efectivo', pk = m === 'efectivo' ? who.wid : who.wid + ':' + m;
    let e = idx.get(pk);
    if (!e) { e = { pk, wid: who.wid, name: who.name, role: who.role, method: m, total: 0, items: [] }; idx.set(pk, e); per.push(e); }
    e.items.push(item);
    e.total = round2(e.total + item.amount);
  };
  for (const p of people) {
    p.days = nomNet(p);
    p.amount = isNum(p.pay) ? round2(p.days * p.pay) : 0;
    if (p.days > 0) add(p, '', { t: 'dias', label: `${nomDays(p.days)} × ${money(p.pay)}`, amount: p.amount });
  }
  const ORDER = { aparte: 0, fijo: 1, maestro: 2, ajuste: 3, andamio: 4 };
  lines.sort((a, b) => ORDER[a.t] - ORDER[b.t] || String(a.day || '').localeCompare(String(b.day || '')));
  for (const l of lines) if (!l.err && l.t !== 'andamio') add(l, l.t === 'maestro' ? l.method : '', { t: l.t, id: l.id, label: nomLineText(l), amount: l.amount });
  const sum = (arr, f) => round2(arr.reduce((t, x) => t + (x[f] || 0), 0)), of = (t) => lines.filter((l) => l.t === t);
  const totals = { days: sum(people, 'days'), and: round2(people.reduce((t, p) => t + nomAnd(p), 0)), dias: sum(people, 'amount'), aparte: sum(of('aparte'), 'amount'), fijo: sum(of('fijo'), 'amount'), maestro: sum(of('maestro'), 'amount'), ret: sum(of('maestro'), 'ret'), ajuste: sum(of('ajuste'), 'amount'), andPay: sum(of('andamio'), 'amount'), total: sum(per, 'total'), cash: sum(per.filter((e) => e.method === 'efectivo'), 'total'), other: sum(per.filter((e) => e.method !== 'efectivo'), 'total') };
  return { v: 1, from: sh ? sh.start : n.from || '', to: sh ? attEnd(sh) : n.to || '', len, half: sh ? Array.from({ length: len }, (_, k) => k).filter((k) => attHalf(sh, k)) : [], rules: R, people, idle, lines, per, totals };
}
// Lo que se enseña: mientras se arma, lo del momento; después, la copia que se mandó a aprobar.
const nomView = (n) => (nomSt(n) !== 'armando' && n.frozen ? n.frozen : nomCalc(n));

/* ---------- nómina: revisiones ---------- */
const nomLineWho = (l) => (l.t === 'andamio' ? `Andamios (${l.what || 'sin decir qué es'})` : `${{ aparte: 'Trabajo aparte de', fijo: 'Pago fijo de', maestro: 'Avance de', ajuste: 'Ajuste de' }[l.t]} ${l.name}${l.t === 'aparte' ? ` (${nomDates(l)})` : ''}`);
const ANDAMIO = /\bandami/i;
// Lo que impide mandarla (errs) y lo que hay que mirar (warns). `go` es el botón que lleva a donde se arregla.
function nomCheck(n, v) {
  const errs = [], warns = [], sh = nomSheet(n), today = todayISO();
  const E = (text, go) => errs.push({ text, go }), W = (k, text, go) => warns.push({ k, text, go });
  if (!v.per.length) E('Todavía no hay nada que pagar: marca los días en el pase de lista.', ['nom-att', 'Pase de lista']);
  const noPay = v.people.filter((p) => p.days > 0 && !isNum(p.pay));
  if (noPay.length) E(`Falta el pago por día de ${listY(noPay.map((p) => p.name))}.`, ['nom-workers', 'Ponerlo']);
  for (const l of v.lines) if (l.err) E(`${nomLineWho(l)}: ${l.err}.`, ['nom-line', 'Corregir', l.id]); else if (l.t === 'aparte' && !l.qty) E(`${nomLineWho(l)}: falta anotar cuánto hizo.`, ['nom-line', 'Anotarlo', l.id]);
  for (const e of v.per) if (e.total < 0) E(`${e.name} queda en negativo (${money(e.total)}): se le descuenta más de lo que gana.`, ['nom-person', 'Ver', e.wid]);
  if (today < v.to) W('fin', `La quincena termina el ${nomDay(v.to)}. Los días que falten por marcar no entran en esta nómina: pasan a la próxima.`);
  const open = v.people.filter((p) => p.noExit);
  if (open.length) W('salida', `${plural(open.reduce((t, p) => t + p.noExit, 0), 'día tiene', 'días tienen')} la entrada marcada pero no la salida (${listY(open.map((p) => p.name))}): cuentan completos.`, ['nom-att', 'Marcarla']);
  const markAt = (l, day) => { const o = l.late ? sheetBefore(sh, l.day) : null; return o ? markKey((attMarks(o)[l.wid] || {})[attIdxOf(o, day)]) : (v.people.find((x) => x.wid === l.wid) || { m: [] }).m[attIdxOf({ start: v.from }, day)] || ''; };
  // Los que llegan tarde se dicen siempre, y más si aquella nómina ya le pagó otro trabajo en esos días.
  const tarde = v.lines.filter((l) => l.late && !l.err), from = (l) => nomOfSheet(sheetBefore(sh, l.day).id), one = tarde.length && tarde.every((l) => from(l) === from(tarde[0])) ? from(tarde[0]) : null;
  if (tarde.length) W('tarde', `${plural(tarde.length, 'trabajo aparte es', 'trabajos aparte son')} de la quincena anterior${one ? ` y no ${tarde.length === 1 ? 'entró' : 'entraron'} en la ${nomNo(one)}` : ''}: ${listY(tarde.map((l) => `${l.name} (${nomDates(l)})`))}.`, ['nom-line', 'Ver', tarde[0].id]);
  for (const l of tarde) {
    const b = from(l), twin = b && b.frozen ? b.frozen.lines.find((x) => x.t === 'aparte' && x.wid === l.wid && x.day <= lineEnd(l) && lineEnd(x) >= l.day) : null;
    if (twin) W('doble', `${l.name} ya tiene un trabajo aparte de esos días en la ${nomNo(b)} (${twin.what}, ${money(twin.amount)}): revisa que no sea el mismo.`, ['nom-line', 'Ver', l.id]);
  }
  // Lo que dice el pase de lista contra los trabajos que se pagan además del día (los demás salen del mismo día marcado).
  for (const l of v.lines) if (l.t === 'aparte' && l.way === 'monto' && !l.replaces && !l.err) {
    const after = l.time === 'fuera', bad = [], extra = [], and = [];
    for (let day = l.day; day <= lineEnd(l); day = addDays(day, 1)) {
      const [e, , s, a] = markAt(l, day).split('/'), d = nomDay(day);
      if (a && !after) and.push(d);
      if (!e) bad.push(`no está marcado el ${d}`); else if (e === 'x') bad.push(`no vino el ${d}`); else if (after && (s === 'x' || s === 'c')) bad.push(`se fue antes el ${d}`); else if (after && s === 'cc') extra.push(d);
    }
    if (bad.length) W('fuera', `${l.name} cobra un trabajo ${after ? 'después de la salida' : 'además de su día'}, pero el pase de lista dice que ${listY(bad)}.`, ['nom-line', 'Ver', l.id]);
    if (extra.length) W('doble', `${l.name} tiene día y medio el ${listY(extra)} y además un trabajo después de la salida: revisa que no sea lo mismo pagado dos veces.`, ['nom-line', 'Ver', l.id]);
    if (and.length) W('doble', `${l.name} estuvo en los andamios el ${listY(and)} (eso lo paga el socio) y además cobra aquí un trabajo de ${and.length === 1 ? 'ese día' : 'esos días'}: revisa que no sea lo mismo pagado dos veces.`, ['nom-line', 'Ver', l.id]);
  }
  // Los andamios no se pagan en la nómina: si se va a pagar algo que habla de ellos, se mira antes (lo que la app propuso para
  // quitar un día que resultó ser de andamios, no). Y un monto de andamios sin nadie en los andamios tampoco cuadra.
  for (const l of v.lines) if (l.amount > 0 && !l.ref && l.t !== 'andamio') {
    const t = [l.what, l.why, l.note].find((x) => ANDAMIO.test(x || ''));
    if (t) W('andamio', `${nomLineWho(l)}: dice «${t}» y suma en esta nómina. Los andamios los paga el socio: si es solo para que se sepa, va en «Andamios».`, ['nom-line', 'Ver', l.id]);
  }
  if (v.totals.andPay && !v.totals.and) W('andamio', `Hay ${money(v.totals.andPay)} de andamios, pero en el pase de lista nadie tiene «And» en esta quincena: revisa si falta marcarlo.`, ['nom-att', 'Pase de lista']);
  const jobs = new Map();
  for (const l of v.lines) if (l.t === 'aparte') { const k = l.wid + '|' + l.day; jobs.set(k, [...(jobs.get(k) || []), l]); }
  for (const g of jobs.values()) if (g.length > 1) W('doble', `${g[0].name} tiene ${g.length} trabajos aparte el ${nomDay(g[0].day)}: revisa que no sea el mismo dos veces.`, ['nom-line', 'Ver', g[1].id]);
  const adv = new Map();
  for (const l of v.lines) if (l.t === 'maestro' && l.job) { const k = l.wid + '|' + l.job; if (adv.has(k)) W('doble', `${l.name} tiene dos avances de «${l.what}» en esta nómina: revisa que no sea el mismo dos veces.`, ['nom-line', 'Ver', l.id]); adv.set(k, l); }
  // La misma persona marcada el mismo día en otra obra.
  if (sh) for (const p of v.people) {
    const days = new Set();
    let where = '';
    for (const o of S.asistencia) {
      if (o.projectId === n.projectId || !ymd(o.start) || o.start > v.to || attEnd(o) < v.from) continue;
      const w = attSheetWorkers(o).find((x) => norm(x.name) === norm(p.name));
      if (!w) continue;
      for (const [k, m] of Object.entries((attMarks(o)[w.id]) || {})) if (m && m.e && m.e !== 'x') { const d = attDate(o, Number(k)), i = attIdxOf({ start: v.from }, d); if (p.v[i] > 0 || p.and[i] !== undefined) { days.add(d); where = D_projName(o.projectId); } }
    }
    if (days.size) W('obra', `${p.name} está marcado también en ${where} ${days.size === 1 ? 'el ' + nomDay([...days][0]) : `en ${days.size} de los mismos días`}.`, ['nom-person', 'Ver', p.wid]);
  }
  for (const l of v.lines) if (l.t === 'maestro' && !l.err && l.acc) {
    const a = l.acc, go = ['nom-line', 'Ver', l.id];
    if (!isNum(a.agreed)) W('acuerdo', `«${l.what}» de ${l.name} no tiene escrito el precio acordado: no se sabe cuánto falta.`, ['ma-open', 'Escribirlo', l.wid]);
    else if (a.paid > a.agreed + 0.005) W('acuerdo', `A ${l.name} se le va a pagar más de lo acordado por «${l.what}»: ${money(a.paid)} de ${money(a.agreed)}.`, go);
    else if (isNum(a.pct) && a.paid / a.agreed > a.pct / 100 + 0.005) W('acuerdo', `A ${l.name} se le ha pagado el ${Math.round((a.paid / a.agreed) * 100)} % de «${l.what}» y va hecho el ${fmtQty(a.pct)} %.`, go);
    else if (!isNum(l.pct) && l.gross) W('acuerdo', `No está anotado cuánto va hecho de «${l.what}» (${l.name}).`, go);
  }
  const noPhoto = uniqList(v.per.filter((e) => { const w = wById(e.wid); return !(w && w.photoId); }).map((e) => e.name));
  if (noPhoto.length) W('foto', `Sin foto en su ficha: ${listY(noPhoto)}. Sin foto no se sabe quién cobra.`, ['w-card', 'Ponerla', (v.per.find((e) => e.name === noPhoto[0]) || {}).wid]);
  for (const l of v.lines) if (l.t === 'fijo' && !l.err) { const w = wById(l.wid), f = w && w.fixed > 0 ? w.fixed : null; if (f !== l.amount) W('fijo', `${l.name}: aquí se le ponen ${money(l.amount)} de pago fijo${l.note ? ` (${l.note})` : ''} y lo acordado es ${f ? money(f) : 'nada: no tiene pago fijo en su ficha'}.`, ['nom-line', 'Ver', l.id]); }
  for (const w of fixedPeople(n.projectId)) if (w.fixed > 0 && !v.lines.some((l) => l.t === 'fijo' && l.wid === w.id)) W('fijo', `${w.name} tiene un pago fijo de ${money(w.fixed)}${fixedWhy(w) ? ` (${fixedWhy(w)})` : ''} y no está en esta nómina.`, ['nom-add-fijo', 'Agregarlo']);
  if (v.idle.length) W('sinmarcas', `En la lista, pero sin ningún día marcado: ${listY(v.idle)}.`);
  const rest = nomPending(n);
  if (rest.length) W('resto', `Quedó de antes y no está en esta nómina: ${listY(rest.map((x) => `${x.name} (${money(x.amount)})`), 5)}.`);
  const no = nomSkips(n);
  if (no.length) W('nova', `Quedó de antes, pero se dijo que no va: ${listY(no.map((x) => `${x.name} (${money(x.amount)}: ${x.why})`), 5)}.`);
  return { errs, warns };
}
// Los trabajos aparte que nadie ha ido a ver terminados (se puede anotar hasta que la nómina se cierre).
const nomSeen = (n, id) => { const s = ((n.lines || []).find((l) => l.id === id) || {}).seen || {}, on = (k) => (s[k] && !s[k].off ? s[k] : null); return { start: on('start'), end: on('end') }; };
const nomUnseen = (n, v) => v.lines.filter((l) => l.t === 'aparte' && !l.err && !nomSeen(n, l.id).end);
const nomWarns = (n, v) => {
  // Mientras se arma, lo que quedó de antes tiene su propio cuadro, con los botones para agregarlo o decir que no va.
  const arm = nomSt(n) === 'armando', base = arm ? nomCheck(n, v).warns.filter((x) => x.k !== 'resto' && x.k !== 'nova') : v.warns || [], un = nomUnseen(n, v), out = [];
  if (un.length) out.push({ k: 'visto', text: `${plural(un.length, 'trabajo aparte', 'trabajos aparte')} que nadie ha visto ${un.length === 1 ? 'terminado' : 'terminados'}: ${listY(un.map((l) => `${l.name}, ${l.what}`), 3)}.`, go: ['nom-line', 'Ver', un[0].id] });
  // Dos teléfonos sin señal pueden poner lo mismo en dos nóminas: se dice, aunque ya estén mandadas.
  if (!arm) for (const l of v.lines) { const o = nomTwin(n, l); if (o) out.push({ k: 'dos', text: `Esto está también en la ${nomNo(o)}, que no se pague dos veces: ${l.name}, ${money(l.amount)}. ${nomLineText(l)}.` }); }
  return [...out, ...base];
};

// Al restaurar un respaldo, lo cerrado no vuelve atrás.
const sealedNote = () => (S.nominas.some((n) => nomSt(n) === 'cerrada') ? ', menos las nóminas cerradas, que se quedan como están' : '');

/* ---------- nómina: código de control ---------- */
// Un código corto que sale de todo lo que se aprobó (personas, días, líneas y montos). Si algo cambiara después de
// aprobada, el código ya no daría igual: la app lo revisa antes de pagar, y sale en el PDF para comparar.
function nomHash(n, v) {
  const str = RT.stable([n.projectId, Number(n.number) || 0, v.from, v.to, v.people, v.lines, v.per, v.totals]);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  const s = (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).toUpperCase().padStart(11, '0');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
const nomIntact = (n) => !!n.frozen && !!n.hash && nomHash(n, n.frozen) === n.hash && (!n.approval || (n.approval.hash === n.hash && n.approval.total === n.frozen.totals.total));

/* ---------- nómina: comparar con la anterior ---------- */
function nomPrev(n, v) { return nominasOf(n.projectId).find((x) => x.id !== n.id && String(nomFrom(x)) < v.from) || null; }
function nomDiff(v, prev) {
  const b = nomView(prev), T = v.totals, P = b.totals, rows = [['Total', P.total, T.total, 'm'], ['Días trabajados', P.days, T.days, 'd'], ['Días del pase de lista', P.dias, T.dias, 'm'], ['Trabajos aparte', P.aparte, T.aparte, 'm'], ['Pagos fijos', P.fijo, T.fijo, 'm'], ['Avances a maestros', P.maestro, T.maestro, 'm'], ['Ajustes', P.ajuste, T.ajuste, 'm'], ['Andamios (no suman)', P.andPay || 0, T.andPay || 0, 'm'], ['Días en los andamios', P.and || 0, T.and || 0, 'd']].filter((r, k) => k < 2 || r[1] || r[2]);
  const has = (x, wid) => x.per.some((e) => e.wid === wid), notes = [];
  const names = (x, y) => uniqList(x.per.filter((e) => !has(y, e.wid)).map((e) => e.name));
  const nuevos = names(v, b), fuera = names(b, v);
  if (nuevos.length) notes.push([nuevos.length === 1 ? 'Persona nueva' : 'Personas nuevas', listY(nuevos, 8)]);
  if (fuera.length) notes.push([fuera.length === 1 ? 'Ya no está' : 'Ya no están', listY(fuera, 8)]);
  for (const p of v.people) { const q = b.people.find((x) => x.wid === p.wid); if (q && isNum(q.pay) && isNum(p.pay) && q.pay !== p.pay) notes.push([p.pay > q.pay ? 'Subió el pago por día' : 'Bajó el pago por día', `${p.name}: ${money(q.pay)} → ${money(p.pay)}`]); }
  for (const l of v.lines) if (l.t === 'fijo') { const q = b.lines.find((x) => x.t === 'fijo' && x.wid === l.wid); if (q && q.amount !== l.amount) notes.push([l.amount > q.amount ? 'Subió el pago fijo' : 'Bajó el pago fijo', `${l.name}: ${money(q.amount)} → ${money(l.amount)}`]); }
  // De cada maestro: si lo acordado no es lo de su último avance, o si la cuenta de lo pagado no sigue desde donde iba.
  const last = nominasOf(prev.projectId).filter((x) => String(nomFrom(x)) <= String(nomFrom(prev))).flatMap((x) => nomView(x).lines), same = (x, l) => x.t === 'maestro' && x.wid === l.wid && x.job === l.job;
  for (const l of v.lines) if (l.t === 'maestro' && l.acc && v.lines.find((x) => same(x, l)) === l) {
    const q = last.find((x) => same(x, l) && x.acc), a = q && q.acc.agreed, z = l.acc.agreed;
    if (!q) continue;
    if (a !== z) notes.push([!isNum(a) ? 'Se escribió lo acordado' : !isNum(z) ? 'Se quitó lo acordado' : z > a ? 'Subió lo acordado' : 'Bajó lo acordado', `${l.name}, ${l.what}: ${isNum(a) ? money(a) : 'sin precio'} → ${isNum(z) ? money(z) : 'sin precio'}`]);
    const had = round2(l.acc.paid - v.lines.filter((x) => same(x, l)).reduce((t, x) => t + (x.gross || 0), 0));
    if (Math.abs(had - q.acc.paid) > 0.005) notes.push(['Cambió lo que se le había pagado', `${l.name}, ${l.what}: ${money(q.acc.paid)} → ${money(had)}`]);
  }
  return { rows, notes };
}

/* ---------- nómina: lo que quedó de las anteriores ---------- */
// Lo que se anotó cuando la nómina ya estaba mandada (un trabajo de los últimos días, o algo de otro teléfono): no está en lo
// aprobado. La próxima lo propone y, cuando lo toma, lo guarda con el mismo nombre: aquí deja de salir.
const nomStays = (l) => l.t === 'fijo' || l.t === 'andamio'; // lo de esa quincena, que no pasa a la siguiente
const nomLeft = (b) => (nomSt(b) !== 'armando' && b.frozen ? (b.lines || []).filter((l) => !nomStays(l) && !b.frozen.lines.some((x) => x.id === l.id) && !S.nominas.some((o) => o.id !== b.id && (o.lines || []).some((x) => x.id === l.id))) : []);
const nomLeftCalc = (b) => { const ids = nomLeft(b).map((l) => l.id); return ids.length ? nomCalc({ ...b, status: 'armando' }).lines.filter((l) => ids.includes(l.id)) : []; };
// Lo que cambió en el pase de lista después de aprobada una nómina, lo que se anotó tarde y lo que alguien no cobró. Se propone
// una sola vez: cada ajuste guarda de dónde salió (ref).
function nomPending(n) {
  const out = [], all = nominasOf(n.projectId), before = all.filter((x) => x.id !== n.id && x.frozen && nomSt(x) !== 'aprobar' && String(nomFrom(x)) < String(nomFrom(n)));
  const refs = all.flatMap((x) => (x.lines || []).filter((l) => l.t === 'ajuste' && l.ref).map((l) => l.ref)), done = (t, b, k, id, f) => round2(refs.filter((x) => x.t === t && x.nid === b.id && x[k] === id).reduce((z, x) => z + (x[f] || 0), 0));
  for (const b of before.slice(0, 2)) {
    const sh = nomSheet(b), fz = b.frozen;
    if (!sh) continue;
    const q = nomReplay(sh, n), was = (wid) => fz.people.find((p) => p.wid === wid), eq = (wid, i = 0, j = 99) => { const x = was(wid), z = q.by.get(wid); return !!x && !!z && x.v.every((y, k) => k < i || k > j || y === z.v[k]); };
    for (const l of n.lines || []) if (inSheet(sh, l)) q.run(l);
    for (const w of attSheetWorkers(sh)) {
      const p = was(w.id), z = q.by.get(w.id), swap = (z ? addUp(z.rep) : 0) > (p ? addUp(p.rep) : 0) + 0.005, up = (z ? nomAnd(z) : 0) > (p ? nomAnd(p) : 0) + 0.005, back = eq(w.id) && !swap, had = done('dias', b, 'wid', w.id, 'd');
      if (back && !had) continue;
      const d = round2((z ? nomNet(z) : 0) - (p ? p.days : 0) - had), pay = p && isNum(p.pay) ? p.pay : isNum(w.pay) ? w.pay : null;
      if (Math.abs(d) < 0.01 || pay === null) continue;
      out.push({ key: `dias:${b.id}:${w.id}:${had}`, wid: w.id, name: w.name || 'Sin nombre', amount: round2(d * pay), why: back ? `Se deshace el ajuste de ${nomDays(Math.abs(d))} de la ${nomNo(b)}: quedó como estaba` : `${d > 0 ? (d === 1 ? 'Le faltó' : 'Le faltaron') : d === -1 ? 'Se le pagó de más' : 'Se le pagaron de más'} ${nomDays(Math.abs(d))} en la ${nomNo(b)} (${d < 0 && swap ? 'va como trabajo aparte' : d < 0 && up ? 'estuvo en los andamios: lo paga el socio' : 'el pase de lista se marcó después'})`, ref: { t: 'dias', nid: b.id, wid: w.id, d } });
    }
    // Un completivo de aquella nómina, si después cambió la marca de ese día.
    for (const l of fz.lines) if (l.t === 'aparte' && l.way === 'oficio' && q.jobs.has(l.id)) {
      const x = q.jobs.get(l.id), back = eq(l.wid, attIdxOf(sh, l.day), attIdxOf(sh, lineEnd(l))), had = done('aparte', b, 'id', l.id, 'a'), d = round2((back ? l.amount : x.err ? 0 : x.amount) - l.amount - had);
      if (d) out.push({ key: `aparte:${b.id}:${l.id}:${had}`, wid: l.wid, name: l.name, amount: d, why: back ? `Se deshace el cambio de su trabajo aparte de la ${nomNo(b)}, ${nomDates(l)}: quedó como estaba` : `Cambió su trabajo aparte de la ${nomNo(b)}, ${nomDates(l)} (${x.err || 'el pase de lista se marcó después'})`, ref: { t: 'aparte', nid: b.id, id: l.id, a: d } });
    }
  }
  for (const b of before) for (const e of b.frozen.per) {
    const p = nomPays(b)[e.pk];
    if (!p || p.how !== 'nocobro' || refs.some((x) => x.t === 'nocobro' && x.nid === b.id && x.pk === e.pk)) continue;
    out.push({ key: `nocobro:${b.id}:${e.pk}`, wid: e.wid, name: e.name, amount: e.total, why: `No cobró en la ${nomNo(b)}`, ref: { t: 'nocobro', nid: b.id, pk: e.pk } });
  }
  for (const b of before) for (const l of nomLeft(b)) {
    const x = nomCalc({ ...n, status: 'armando', lines: [...(n.lines || []), l] }).lines.find((y) => y.id === l.id);
    out.push({ key: `linea:${b.id}:${l.id}`, line: l, wid: l.wid, name: x.name, amount: x.amount, why: `${nomLineText(x)}. Se anotó cuando la ${nomNo(b)} ya se había mandado${x.err ? ` (${x.err})` : ''}` });
  }
  const no = new Set(all.flatMap((x) => nomSkips(x).map((k) => k.key + '|' + k.amount)));
  return out.filter((x) => !no.has(x.key + '|' + x.amount));
}
// Lo que quedó de antes y no se va a pagar: queda escrito quién lo dijo, sale en «Para revisar» y no se propone más, a menos que
// cambie el monto.
const nomSkips = (n) => Object.entries(n.skip || {}).filter(([, x]) => x && !x.off).map(([key, x]) => ({ ...x, key }));
function nomSkip(nid, key, off) {
  const n = nomOf(nid), x = n && (off ? (n.skip || {})[key] : nomPending(n).find((y) => y.key === key));
  if (!x) return Promise.resolve(false);
  return nomWrite(nid, ['armando'], (cur) => ({ skip: { ...(cur.skip || {}), [key]: { name: x.name, amount: x.amount, why: x.why, at: new Date().toISOString(), by: whoAmI(), ...(off ? { off: true } : {}) } } }), `${off ? 'Volvió a poner en «Quedó de antes»' : 'Dijo que no va, de lo que quedó de antes'}: ${x.name}, ${money(x.amount)} (${x.why})`.slice(0, 400), off ? 'Vuelve a salir para agregarlo' : 'Anotado: no va');
}
// Agrega a la nómina lo que quedó de antes: una cosa (`key`) o todas.
function nomAddPending(nid, key) {
  const n = nomOf(nid), list = n ? nomPending(n).filter((x) => !key || x.key === key) : [], at = new Date().toISOString();
  if (!list.length) return Promise.resolve(false);
  const add = list.map((x) => (x.line ? { ...x.line, at } : { id: x.key, t: 'ajuste', wid: x.wid, name: x.name, amount: x.amount, why: x.why, ref: x.ref, at, who: whoAmI() }));
  return nomWrite(nid, ['armando'], (cur) => { const have = new Set((cur.lines || []).map((l) => l.id)), more = add.filter((l) => !have.has(l.id)); return more.length ? { lines: [...(cur.lines || []), ...more] } : null; },
    list.length === 1 ? `Agregó lo que quedó de antes de ${list[0].name}: ${money(list[0].amount)} (${list[0].why})` : `Agregó lo que quedó de antes: ${list.map((x) => `${x.name} ${money(x.amount)}`).join(', ')}`.slice(0, 400), list.length === 1 ? 'Agregado a esta nómina' : `${list.length} agregados a esta nómina`);
}

/* ---------- maestros: el acuerdo y la cuenta de cada trabajo ---------- */
// Cada trabajo tiene su precio acordado. Lo pagado son los avances de todas las nóminas (y lo que se le había pagado antes de
// usar la app); lo retenido es parte de lo pagado que todavía no se le ha entregado.
// Con `cur`, la cuenta hasta esa nómina (contándola a ella, como está en ese momento).
function jobAcc(w, j, cur) {
  const hist = [], lim = cur ? String(nomFrom(cur)) : '';
  for (const x of S.nominas) {
    const n = cur && x.id === cur.id ? cur : x;
    if (cur && n !== cur && String(nomFrom(n)) > lim) continue;
    for (const l of (nomSt(n) !== 'armando' && n.frozen ? n.frozen.lines : n.lines) || []) if (l.t === 'maestro' && l.wid === w.id && l.job === j.id) hist.push({ n, at: nomFrom(n), gross: l.gross || 0, ret: l.ret || 0, pct: isNum(l.pct) ? l.pct : null });
  }
  hist.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const paid = round2((j.before || 0) + hist.reduce((t, h) => t + h.gross, 0)), ret = round2(hist.reduce((t, h) => t + h.ret, 0)), pcts = hist.filter((h) => isNum(h.pct));
  return { paid, ret, left: isNum(j.agreed) ? round2(j.agreed - paid) : null, pct: pcts.length ? pcts[pcts.length - 1].pct : null, hist };
}
const jobAccLine = (w, j) => { const a = jobAcc(w, j); return [isNum(j.agreed) ? `Acordado ${money(j.agreed)}` : 'Sin precio acordado', `pagado ${money(a.paid)}${isNum(j.agreed) && j.agreed ? ` (${Math.round((a.paid / j.agreed) * 100)} %)` : ''}`, a.ret ? `retenido ${money(a.ret)}` : '', isNum(a.left) ? (a.left < 0 ? `pasado por ${money(-a.left)}` : `falta ${money(a.left)}`) : '', isNum(a.pct) ? `hecho ${fmtQty(a.pct)} %` : ''].filter(Boolean).join(' · '); };

/* ---------- nómina: guardar ---------- */
const nomHist = (n, what) => [...((n && n.hist) || []), histEntry(what)].slice(-200);
// Todo cambio pasa por aquí: se mira cómo está la nómina en ese momento (no como se veía en la pantalla) y, si ya pasó de ese
// paso, no se toca.
const nomLocked = (n) => (nomSt(n) === 'cerrada' ? 'Esta nómina ya está cerrada: no se puede cambiar.' : `Esta nómina ya está «${NOM_LABEL[nomSt(n)].toLowerCase()}»: para cambiarla, toca «Corregir».`);
async function nomWrite(id, allowed, fn, what, okMsg) {
  const ref = db.doc('nominas/' + id), snap = await ref.get(), cur = snap.exists ? { ...snap.data(), id } : null;
  if (!cur) { toast('Esa nómina ya no está.'); return false; }
  if (!allowed.includes(nomSt(cur))) { toast(nomLocked(cur)); return false; }
  const upd = fn(cur);
  if (!upd) return false;
  const text = typeof what === 'function' ? what(cur) : what;
  // `rev` cuenta los pasos (mandar, aprobar, devolver, cerrar): si dos aparatos la tocan a la vez, manda el que va más adelante.
  return write(() => ref.update({ ...upd, ...(upd.status ? { rev: (cur.rev || 0) + 1 } : {}), ...(text ? { hist: nomHist(cur, text) } : {}), updatedAt: new Date().toISOString() }), okMsg);
}
const nomNextNumber = (pid) => S.nominas.filter((n) => n.projectId === pid).reduce((m, n) => Math.max(m, Number(n.number) || 0), 0) + 1;
// La nómina de una quincena: si ya existe, esa; si no, se crea con los pagos fijos de la obra. Se guarda con el mismo nombre
// que la quincena, y cada pago fijo con el de su persona: si la empiezan en dos aparatos a la vez, queda una sola.
async function nomCreate(sh, number) {
  const have = nomOfSheet(sh.id);
  if (have) return have;
  const now = new Date().toISOString(), ref = db.doc('nominas/' + sh.id);
  const lines = fixedPeople(sh.projectId).filter((w) => w.fixed > 0).map((w) => ({ id: 'fijo-' + w.id, t: 'fijo', wid: w.id, name: w.name || '', amount: w.fixed, note: fixedWhy(w), at: now, who: whoAmI() }));
  const n = { number: number || nomNextNumber(sh.projectId), projectId: sh.projectId, sheetId: sh.id, from: sh.start, to: attEnd(sh), status: 'armando', rev: 0, lines, gone: {}, frozen: null, hash: '', approval: null, pays: {}, cash: null, hist: [histEntry('Se empezó la nómina')], createdAt: now, by: whoAmI(), updatedAt: now };
  if (!(await write(() => ref.set(n)))) return null;
  const doc = { ...n, id: ref.id };
  if (!nomOf(ref.id)) S.nominas = [...S.nominas, doc]; // se ve enseguida, sin esperar a que vuelva de la base
  return doc;
}
// Agregar o cambiar una línea: mientras se arma o, si queda para la próxima (`next`), hasta que se cierre. Lo que ya se mandó a
// aprobar no se toca.
const nomSentLine = (cur, id) => nomSt(cur) !== 'armando' && !!cur.frozen && cur.frozen.lines.some((l) => l.id === id);
function nomSaveLine(id, line, okMsg, next) {
  const old = ((nomOf(id) || {}).lines || []).find((l) => l.id === line.id);
  return nomWrite(id, next ? ['armando', 'aprobar', 'aprobada'] : ['armando'], (cur) => {
    if (nomSentLine(cur, line.id)) { toast(nomLocked(cur)); return null; }
    const list = cur.lines || [], at = list.findIndex((l) => l.id === line.id);
    return { lines: at < 0 ? [...list, line] : list.map((l, k) => (k === at ? { ...l, ...line } : l)) };
  }, `${next ? 'Para la próxima: ' : ''}${old ? 'Cambió' : 'Agregó'} ${nomLineSay(line)}`, okMsg);
}
const nomLineMoney = (l) => { const v = l.t === 'maestro' ? round2((l.gross || 0) - (l.ret || 0)) : l.t === 'aparte' && l.way === 'oficio' ? null : l.amount; return isNum(v) ? `: ${money(v)}` : l.t === 'aparte' && isNum(l.price) ? `: día de ${money(l.price)}` : ''; };
// Una línea en el historial: «el ajuste de Juan: RD$500.00».
const nomLineSay = (l) => (l.t === 'andamio' ? `lo de los andamios, que no suma (${l.what || ''})` : `${{ aparte: 'el trabajo aparte', fijo: 'el pago fijo', maestro: 'el avance', ajuste: 'el ajuste' }[l.t]} de ${(wById(l.wid) || l).name || ''}`) + nomLineMoney(l);
const nomDropLine = (id, lineId) => nomWrite(id, ['armando', 'aprobar', 'aprobada'], (cur) => { if (nomSentLine(cur, lineId)) { toast(nomLocked(cur)); return null; } return { lines: (cur.lines || []).filter((l) => l.id !== lineId), gone: { ...(cur.gone || {}), [lineId]: new Date().toISOString() } }; }, (cur) => { const l = (cur.lines || []).find((x) => x.id === lineId); return l ? `Quitó ${nomLineSay(l)}` : ''; }, 'Línea quitada');
// «Lo vi antes de empezar» y «Lo vi terminado»: se anotan en la visita, con su foto, hasta que la nómina se cierre. No son parte
// de lo aprobado (se pueden completar después), así que no cambian el código de control.
const SEEN = { start: { long: 'Lo vi antes de empezar', short: 'Lo vi antes', tag: 'Antes', what: 'antes de empezar' }, end: { long: 'Lo vi terminado', short: 'Lo vi terminado', tag: 'Después', what: 'terminado' } };
const seenFiles = (l) => Object.values((l && l.seen) || {}).flatMap((s) => [s.photoId, s.thumbId]).filter(Boolean);
const dropFiles = async (ids) => { for (const a of ids) await assets.delete(a).catch(() => {}); };
// Un trabajo que quedó para la próxima está en las dos nóminas, con las mismas fotos: no se borran mientras otra las tenga.
const seenElsewhere = (nid) => new Set(S.nominas.filter((x) => x.id !== nid).flatMap((x) => (x.lines || []).flatMap(seenFiles)));
const dropSeen = (ids, nid) => { const keep = seenElsewhere(nid); return dropFiles(ids.filter((a) => !keep.has(a))); };
async function nomSetSeen(id, lineId, k, on, ph) {
  let old = [];
  const ok = await nomWrite(id, ['armando', 'aprobar', 'aprobada'], (cur) => {
    const l = (cur.lines || []).find((x) => x.id === lineId);
    if (!l) { toast('Ese trabajo ya no está en la nómina.'); return null; }
    const at = new Date().toISOString();
    old = seenFiles({ seen: { k: (l.seen || {})[k] || {} } });
    return { lines: cur.lines.map((x) => (x.id === lineId ? { ...x, seen: { ...(x.seen || {}), [k]: on ? { at, by: whoAmI(), ...(ph || {}) } : { off: true, at } } } : x)) };
  }, (cur) => { const l = cur.lines.find((x) => x.id === lineId); return `${on ? '' : 'Quitó: '}${ph ? 'Tomó la foto de' : 'Vio'} ${k === 'end' ? 'terminado' : 'antes de empezar'} el trabajo de ${(wById(l.wid) || l).name || ''} (${l.what || ''})`; }, on ? (ph ? 'Foto guardada' : 'Anotado') : 'Quitado');
  await dropSeen(ok ? old : ph ? [ph.photoId, ph.thumbId] : [], id); // la foto que se cambió, o la que no se llegó a guardar
  return ok;
}
async function nomSend(id) {
  await flushAtt();
  // Como está guardada en este momento, no como se veía en la pantalla.
  const got = await db.doc('nominas/' + id).get(), n = got.exists ? { ...got.data(), id } : null;
  if (!n) return;
  const snap = await db.doc('asistencia/' + n.sheetId).get();
  if (!snap.exists) { toast('No se encontró el pase de lista de esa quincena.'); return; }
  const v = nomCalc(n, { ...snap.data(), id: n.sheetId }), ck = nomCheck(n, v);
  if (ck.errs.length) { toast(ck.errs[0].text); return; }
  const fz = JSON.parse(JSON.stringify({ ...v, warns: ck.warns.map(({ k, text }) => ({ k, text })) }));
  const ok = await nomWrite(id, ['armando'], (cur) => ({ status: 'aprobar', frozen: fz, hash: nomHash(cur, fz), from: fz.from, to: fz.to, approval: null, returnNote: '', sentAt: new Date().toISOString(), sentBy: whoAmI() }), `La mandó a aprobar: ${money(fz.totals.total)}`, amOwner() ? 'Lista: apruébala aquí mismo' : 'Mandada a aprobar');
  if (ok) window.scrollTo(0, 0);
}
// Vuelve a «armando»: se pierde la aprobación, y solo si nadie ha cobrado.
const nomReopen = (id, note) => nomWrite(id, ['aprobar', 'aprobada'], (cur) => {
  if (Object.keys(nomPays(cur)).length) { toast('Ya hay personas que cobraron con esta aprobación. Lo que falte se ajusta en la próxima nómina.'); return null; }
  return { status: 'armando', frozen: null, hash: '', approval: null, ...(note ? { returnNote: note, returnedAt: new Date().toISOString(), returnedBy: whoAmI() } : {}) };
}, note ? `La devolvió: «${note}»` : 'La abrió para corregirla (se quitó la aprobación)', note ? 'Devuelta con la nota' : 'Ya se puede corregir');
function nomApprove(id, by) {
  return nomWrite(id, ['aprobar'], (cur) => {
    if (!nomIntact({ ...cur, approval: null })) { toast('Esta nómina cambió después de mandarla. Toca «Corregir» y mándala otra vez.'); return null; }
    return { status: 'aprobada', approval: { at: new Date().toISOString(), total: cur.frozen.totals.total, hash: cur.hash, ...by } };
  }, (cur) => `${by.via === 'cuenta' ? 'La aprobó el dueño' : `La aprobó ${by.name}, con su firma`}: ${money(cur.frozen.totals.total)}`, 'Nómina aprobada');
}
// Anotar que una persona cobró (o que no). `data` null deshace lo anotado.
function nomPay(id, pk, data) {
  return nomWrite(id, ['aprobada'], (cur) => {
    if (!nomIntact(cur)) { toast('Lo aprobado y lo guardado no son iguales. No se puede pagar así.'); return null; }
    const e = cur.frozen.per.find((x) => x.pk === pk), pays = { ...(cur.pays || {}) };
    if (!e) return null;
    const at = new Date().toISOString();
    if (data) { if (nomPays(cur)[pk]) { toast(`${e.name} ya tiene su cobro anotado.`); return null; } pays[pk] = { ...data, amount: e.total, at, by: whoAmI() }; } else pays[pk] = { off: true, at };
    return { pays };
  }, (cur) => { const e = cur.frozen.per.find((x) => x.pk === pk); return `${data ? NOM_HOW[data.how] : 'Deshizo el cobro'}: ${e.name}, ${money(e.total)}`; }, data ? (data.how === 'nocobro' ? 'Anotado: no cobró' : 'Cobro anotado') : 'Cobro deshecho');
}
// El efectivo: lo que salió, lo que se entregó y lo que tiene que volver.
function nomCash(n, v) {
  const paid = nomPays(n), pays = Object.values(paid), given = round2(pays.filter((p) => p.how === 'firma' || p.how === 'hoja').reduce((t, p) => t + p.amount, 0)), c = n.cash || {};
  const due = isNum(c.out) ? round2(c.out - given) : null, diff = due !== null && isNum(c.back) ? round2(c.back - due) : null;
  return { given, out: isNum(c.out) ? c.out : null, due, back: isNum(c.back) ? c.back : null, diff, done: v.per.filter((e) => paid[e.pk]).length, all: v.per.length };
}
// Lo que hace falta para cerrarla, como lista de cotejo.
function nomCloseList(n, v) {
  const live = nomCalc(n), c = nomCash(n, v), open = live.people.filter((p) => p.noExit), ps = Object.values(nomPays(n)), paper = ps.some((p) => p.how === 'hoja'), left = c.all - c.done, needCash = ps.some((p) => p.how === 'firma' || p.how === 'hoja') || c.out !== null;
  const list = [
    { ok: todayISO() >= v.to, text: todayISO() >= v.to ? 'La quincena terminó' : `La quincena termina el ${nomDay(v.to)}` },
    { ok: !open.length, text: open.length ? `Falta marcar la salida de ${listY(open.map((p) => p.name))}` : 'Las salidas están marcadas', go: ['nom-att', 'Marcarla'] },
    { ok: !left, text: left ? `${left === 1 ? 'Falta 1 persona' : `Faltan ${left} personas`} por cobrar (o anotar que no cobró)` : 'Todos cobraron, o se anotó que no' },
  ];
  if (needCash || !left) list.push({ ok: !needCash || (c.out !== null && c.back !== null && (!c.diff || !!String((n.cash || {}).note || '').trim())), text: !needCash ? 'No hubo efectivo' : c.out === null ? 'Falta anotar el efectivo que salió' : c.back === null ? 'Falta anotar el efectivo que volvió' : c.diff && !String((n.cash || {}).note || '').trim() ? `El efectivo no cuadra (${money(c.diff)}): falta explicar por qué` : 'El efectivo está cuadrado', go: ['nom-cash', 'Anotarlo'] });
  // La hoja firmada vale si es de esta aprobación: si se corrigió y se aprobó otra vez, los montos son otros.
  if (paper) { const old = !!n.signedFileId && !!n.approval && String(n.signedAt || '') < String(n.approval.at || ''); list.push({ ok: !!n.signedFileId && !old, text: old ? 'La hoja firmada es de antes de corregirla: falta la nueva' : n.signedFileId ? 'La hoja firmada está adjunta' : 'Falta la foto de la hoja firmada', go: ['nom-signed', 'Adjuntarla'] }); }
  return list;
}
function nomClose(id) {
  return nomWrite(id, ['aprobada'], (cur) => {
    if (!nomIntact(cur)) { toast('Lo aprobado y lo guardado no son iguales. No se puede cerrar así.'); return null; }
    const miss = nomCloseList(cur, cur.frozen).filter((x) => !x.ok);
    if (miss.length) { toast(miss[0].text + '.'); return null; }
    return { status: 'cerrada', closedAt: new Date().toISOString(), closedBy: whoAmI() };
  }, 'La cerró', 'Nómina cerrada: ya no se puede cambiar');
}
async function deleteNomina(id) {
  const n = nomOf(id);
  if (!n) return;
  if (!['armando', 'aprobar'].includes(nomSt(n)) || Object.keys(nomPays(n)).length) { toast('Una nómina aprobada no se borra.'); return; }
  if (await write(async () => { await toTrash('nomina', n, `${nomNo(n)} · ${D_projName(n.projectId)} · ${nomPeriod(nomView(n))}`); await db.doc('nominas/' + id).delete(); })) {
    S.nominaId = null; S.nomDel = false; renderAll();
    toastAct('Nómina movida a la papelera', 'Deshacer', () => undoTrash('nomina', id));
  }
}
// Mano de obra de una quincena que ya tiene su nómina: su total (los ajustes por lo que no se cobró antes ya se contaron allá).
const nomCost = (n) => { const v = nomView(n); return round2(v.totals.total - v.lines.filter((l) => l.t === 'ajuste' && l.ref && l.ref.t === 'nocobro').reduce((t, l) => t + l.amount, 0)); };

/* ---------- nómina: pantallas ---------- */
const nomFace = (wid, name) => { const w = wById(wid), ph = w && w.photoId; return `<span class="w-av${ph ? '' : ' none'}" aria-hidden="true">${ph ? `<img src="${esc(assetUrl(ph))}" alt="" loading="lazy">` : `<span>${esc(wInitials(name))}</span>`}</span>`; };
const nomGo = (go, n) => (go ? `<button type="button" class="btn sm" data-act="${go[0]}" data-n="${esc(n.id)}"${go[2] ? ` data-id="${esc(go[2])}"` : ''}>${esc(go[1])}</button>` : '');
const nomWhen = (iso) => { const t = Date.parse(iso || ''); if (!Number.isFinite(t)) return ''; const d = new Date(t); return `${fmtDate(localDay(d))}, ${timeFmt.format(d)}`; };
const dot = (s) => (/\.$/.test(s) ? s : s + '.'); // «8:37 a. m.» ya trae su punto
const nomStamp = (n) => `<span class="stamp ${NOM_STAMP[nomSt(n)]}">${NOM_LABEL[nomSt(n)]}</span>`;
const sheetMarked = (sh) => attSheetWorkers(sh).filter((w) => Object.values(attMarks(sh)[w.id] || {}).some((m) => m && m.e)).length;
// Quincenas con marcas que todavía no tienen nómina, de la más nueva a la más vieja.
const sheetsNoNom = (pid) => S.asistencia.filter((a) => ymd(a.start) && (!pid || a.projectId === pid) && S.projects.some((p) => p.id === a.projectId) && !nomOfSheet(a.id) && sheetMarked(a)).sort((a, b) => String(b.start).localeCompare(String(a.start)));
const NOM_RECENT = 20; // días: las quincenas que terminaron hace más ya se pagaron por fuera y no se reclaman
const nomRecent = (sh) => attEnd(sh) >= addDays(todayISO(), -NOM_RECENT);
// Una firma guardada como trazos (pesa poco y sale nítida en el PDF).
const signOk = (s) => !!(s && s.d && /^[ML\d .-]+$/.test(s.d) && s.w > 0 && s.h > 0);
const signHTML = (s, who) => (signOk(s) ? `<svg class="sign" viewBox="0 0 ${Number(s.w)} ${Number(s.h)}" role="img" aria-label="Firma de ${esc(who)}"><path d="${esc(s.d)}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>` : '');

function renderNominas(D) {
  const el = $('#v-nominas');
  if (!S.got.nominas || !S.got.workers || !S.got.asistencia || !S.got.projects) { el.innerHTML = S.dbState === 'absent' ? '' : '<p class="loading">Cargando nóminas…</p>'; return; }
  const n = S.nominaId ? nomOf(S.nominaId) : null, key = n ? n.id : 'lista';
  const open = new Set(el.dataset.k === key ? $$('details[id][open]', el).map((d) => d.id) : []);
  el.innerHTML = n ? nomDetailHTML(n, D) : nomListHTML(D);
  el.dataset.k = key;
  for (const d of $$('details[id]', el)) if (open.has(d.id)) d.open = true;
}
function nomListHTML(D) {
  if (!D.projects.length) return '<div class="empty"><h2>Nómina</h2><p>Primero agrega la obra en <b>Proyectos</b>. Después anotas sus obreros y pasas la lista cada día: de ahí sale la nómina.</p><button type="button" class="btn" data-act="tab" data-tab="proyectos">Ir a Proyectos</button></div>';
  const edit = canEdit(), projs = D.projects.filter((p) => S.workers.some((w) => w.projectId === p.id) || S.nominas.some((n) => n.projectId === p.id));
  if (S.nomProject !== 'all' && !projs.some((p) => p.id === S.nomProject)) S.nomProject = 'all';
  const inP = (pid) => S.nomProject === 'all' || S.nomProject === pid, projOf = (pid) => D.projById.get(pid);
  const chips = projs.length > 1 ? `<div class="chips" role="group" aria-label="Obra"><button type="button" class="chip" data-act="nom-proj" data-p="all" aria-pressed="${S.nomProject === 'all'}"><span>Todas las obras</span></button>${projs.map((p) => `<button type="button" class="chip" data-act="nom-proj" data-p="${esc(p.id)}" aria-pressed="${S.nomProject === p.id}"><i class="dot" style="--c:${p.color}"></i><span>${esc(p.name)}</span></button>`).join('')}</div>` : '';
  const bar = `<div class="att-bar"><button type="button" class="btn sm" data-act="ma-list">Maestros y pagos fijos</button><button type="button" class="btn sm ghost" data-act="go-tab" data-go="asistencia">Pase de lista</button></div>`;
  const pend = sheetsNoNom().filter((a) => inP(a.projectId)), now = pend.filter(nomRecent), old = pend.filter((a) => !nomRecent(a));
  const mk = (sh) => { const end = attEnd(sh), today = todayISO(), left = daysBetween(today, end); return `<div class="card nom-make"><span class="grow"><b>${esc(attPeriodLabel(sh))}</b><small>${esc([D_projName(sh.projectId), left > 0 ? `termina el ${nomDay(end)}` : left === 0 ? 'termina hoy' : `terminó el ${nomDay(end)}`].join(' · '))}</small><small>${esc(plural(sheetMarked(sh), 'persona con días marcados', 'personas con días marcados'))}</small></span>${edit ? `<button type="button" class="btn sm${left <= 0 ? ' primary' : ''}" data-act="nom-new" data-id="${esc(sh.id)}">Hacer la nómina</button>` : ''}</div>`; };
  const list = S.nominas.filter((n) => inP(n.projectId)).sort((a, b) => String(nomFrom(b)).localeCompare(String(nomFrom(a))) || String(D_projName(a.projectId)).localeCompare(String(D_projName(b.projectId))));
  const card = (n) => { const v = nomView(n), c = nomCash(n, v), st = nomSt(n); return `<button type="button" class="pay" data-act="nom-open" data-id="${esc(n.id)}"><span class="pay-name">${esc(nomNo(n))}</span>${nomStamp(n)}<span class="pay-meta">${projOf(n.projectId) ? `<i class="dot" style="--c:${projOf(n.projectId).color}"></i> ` : ''}${esc([D_projName(n.projectId), nomPeriod(v).toLowerCase(), plural(uniqList(v.per.map((e) => e.wid)).length, 'persona', 'personas'), st === 'aprobada' ? `cobraron ${c.done} de ${c.all}` : ''].filter(Boolean).join(' · '))}</span><span class="pay-total">${esc(money(v.totals.total))}</span></button>`; };
  const oldBox = old.length ? `<details class="edit" id="nom-old"><summary>Quincenas de antes sin nómina en la app (${old.length})</summary><div class="nom-old">${old.slice(0, 26).map(mk).join('')}</div></details>` : '';
  if (!list.length && !pend.length) return chips + bar + '<div class="empty"><h2>Todavía no hay nóminas</h2><p>La nómina sale del pase de lista: empieza la quincena, marca los días y aquí sale para hacerla. A los días se le suman los trabajos aparte y los avances de los maestros.</p><button type="button" class="btn primary" data-act="go-tab" data-go="asistencia">Ir al pase de lista</button></div>';
  return chips + bar + (now.length ? `<h2 class="h2">Sin nómina todavía</h2>${now.map(mk).join('')}` : '')
    + (list.length ? `<div class="list">${list.map(card).join('')}</div>` : '<p class="hint">Junta los días del pase de lista, los trabajos aparte y los avances. El dueño la aprueba, cada persona firma al cobrar y, al cerrarla, ya no se puede cambiar.</p>') + oldBox;
}

// La fila de una línea o de una persona: cara, quién con su monto al lado, y debajo el detalle a todo lo ancho.
const nomRow = (o) => `<button type="button" class="nl${o.cls ? ' ' + o.cls : ''}" data-act="${o.act}" data-n="${esc(o.n)}" data-id="${esc(o.id)}">${o.icon ? `<span class="w-av ic" aria-hidden="true">${o.icon}</span>` : nomFace(o.wid, o.name)}<span class="nl-mid"><span class="nl-top"><b>${esc(o.name)}</b><b class="nl-amt">${esc(o.amount)}</b></span>${o.text || o.under ? `<span class="nl-top"><span>${esc(o.text || '')}</span>${o.under || ''}</span>` : ''}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${o.pills || ''}</span></button>`;
const nomSec = (title, total, inner, act, hint) => `<section class="card nom-sec"><div class="nom-h"><h2>${esc(title)}</h2>${total ? `<b class="mono">${esc(total)}</b>` : ''}</div>${hint ? `<p class="hint">${hint}</p>` : ''}${inner}${act ? `<div>${act}</div>` : ''}</section>`;
const nomSeenPill = (n, l) => {
  const s = nomSeen(n, l.id), ph = ['start', 'end'].filter((k) => s[k] && s[k].thumbId).map((k) => `<span class="nl-ph"><img src="${esc(assetUrl(s[k].thumbId))}" alt="Foto: ${SEEN[k].what}" loading="lazy"><i>${SEEN[k].tag}</i></span>`).join('');
  return `<span class="nl-pills">${s.end ? `<span class="pill pagada">${ICON.check} Visto terminado</span>` : s.start ? '<span class="pill pendiente">Visto antes, falta terminado</span>' : '<span class="pill pendiente">Nadie lo ha visto</span>'}</span>${ph ? `<span class="nl-phs">${ph}</span>` : ''}`;
};
const andAsideHTML = (T) => (andAside(T) ? `<span class="bt-and">${esc(andAside(T))}</span>` : '');
const dots = (a) => a.filter(Boolean).join('\u00a0· '); // el punto se queda al final de la línea, no solo al principio de la otra
const nomJobText = (l) => dots([l.what, l.place, l.qty]);
const nomJobSub = (l) => dots([nomDates(l), l.late ? 'de la quincena anterior' : '', NOM_TIME[l.time] || '', l.by ? 'lo autorizó ' + l.by : '']);

function nomDetailHTML(n, D) {
  const st = nomSt(n), edit = canEdit(), arm = edit && st === 'armando', v = nomView(n), T = v.totals, c = nomCash(n, v), ck = st === 'armando' ? nomCheck(n, v) : null;
  const paid = st === 'aprobada' && c.all > 0 && c.done === c.all, ix = NOM_STEPS.findIndex(([k]) => k === st) + (paid ? 1 : 0);
  const steps = `<ol class="nsteps" aria-label="Avance de la nómina">${NOM_STEPS.map(([, l], j) => `<li class="${j < ix || st === 'cerrada' ? 'done' : j === ix ? 'cur' : ''}"${j === ix && st !== 'cerrada' ? ' aria-current="step"' : ''}>${l}</li>`).join('')}</ol>`;
  const nP = uniqList(v.per.map((e) => e.wid)).length;
  const big = `<div class="bigtotal"><span>${esc(D_projName(n.projectId))} · ${esc(nomPeriod(v))}</span><b>${esc(money(T.total))}</b><span>${esc([plural(nP, 'persona', 'personas'), T.other ? `efectivo ${money(T.cash)} · transferencia o cheque ${money(T.other)}` : ''].filter(Boolean).join(' · '))}</span>${andAsideHTML(T)}</div>`;
  const prev = nomPrev(n, v);
  const head = steps + big + nomStateHTML(n, v, ck, c);
  // En la computadora van en dos columnas; en el teléfono, una debajo de la otra.
  const two = (a, b) => `<div class="nom-2"><div class="nom-col">${a}</div><div class="nom-col">${b}</div></div>`;
  const payBox = st === 'aprobada' || st === 'cerrada' ? two(nomPaysHTML(n, v, c), nomCashHTML(n, v, c) + (st === 'aprobada' ? nomCloseHTML(n, v) : '')) : '';
  return head + payBox + two(nomSumHTML(v), prev ? nomDiffHTML(v, prev) : '<div class="card"><h2>Qué cambió desde la anterior</h2><p class="hint">Es la primera nómina de esta obra en la app: no hay otra para comparar.</p></div>')
    + nomWarnsHTML(n, v) + (arm ? nomPendingHTML(n) : st !== 'armando' ? nomDriftHTML(n) : '') + nomPeopleHTML(n, v) + nomLinesHTML(n, v, arm) + nomAndHTML(n, v, arm) + nomDocsHTML(n, v) + nomHistHTML(n) + nomDelHTML(n);
}
// En qué va y qué toca ahora.
function nomStateHTML(n, v, ck, c) {
  const st = nomSt(n), edit = canEdit(), id = esc(n.id), out = [], acts = [];
  const msg = (cls, icon, html) => out.push(`<div class="msg ${cls}">${icon}<span>${html}</span></div>`);
  const ret = S.nomRet && S.nomRet.id === n.id ? S.nomRet : null;
  if (st !== 'armando' && !nomIntact(n)) msg('warn', ICON.alert, `<b>Lo guardado no es igual a lo que se ${n.approval ? 'aprobó' : 'mandó a aprobar'}</b> (código ${esc(n.hash || 'sin código')}). No se puede pagar así: ${Object.keys(nomPays(n)).length ? 'compárala con el PDF aprobado' : 'toca «Corregir», revísala y mándala otra vez'}.`);
  if (st === 'armando') {
    if (Number(n.number) === 1 && nominasOf(n.projectId).length === 1 && edit) msg('hint', ICON.alert, `Es la primera nómina de esta obra en la app. Si ya las numeraban, <button type="button" class="link" data-act="nom-num" data-n="${id}">ponle el número que sigue</button>.`);
    if (n.returnNote) msg('warn', ICON.alert, `La devolvieron${n.returnedAt ? ' el ' + esc(nomWhen(n.returnedAt)) : ''}: «${esc(n.returnNote)}»`);
    if (ck.errs.length) out.push(`<div class="card nom-errs"><h2>Antes de mandarla a aprobar</h2><ul class="nom-list">${ck.errs.map((e) => `<li>${ICON.alert}<span>${esc(e.text)}</span>${edit ? nomGo(e.go, n) : ''}</li>`).join('')}</ul></div>`);
    if (edit) acts.push(`<button type="button" class="btn primary" data-act="nom-send" data-n="${id}"${ck.errs.length ? ' disabled' : ''}>${ICON.check} Mandar a aprobar</button>`);
  } else if (st === 'aprobar') {
    const mine = approvalOn() && amOwner();
    if (mine) msg('warn', ICON.alert, `Esta nómina espera <b>tu aprobación</b>. Mira el total, lo que cambió desde la anterior y lo que hay que revisar.${n.sentBy ? ` La mandó ${esc(n.sentBy)}, el ${esc(dot(nomWhen(n.sentAt)))}` : ''}`);
    else if (approvalOn()) msg('warn', ICON.alert, `Esperando la aprobación del dueño (${esc(S.settings.ownerEmail)}). Todavía no se saca el dinero.`);
    else msg('warn', ICON.alert, 'Falta que la aprueben, antes de sacar el dinero. Enséñasela al dueño y que firme aquí. Si el dueño tiene su cuenta en la nube, en Ajustes puedes pedir que la apruebe desde su teléfono.');
    if (edit && mine) acts.push(`<button type="button" class="btn primary" data-act="nom-approve" data-n="${id}">${ICON.check} Aprobar ${esc(money(v.totals.total))}</button><button type="button" class="btn" data-act="nom-return" data-n="${id}">Devolver con una nota</button>`);
    else if (edit && !approvalOn()) acts.push(`<button type="button" class="btn primary" data-act="nom-sign" data-n="${id}">${ICON.check} Aprobar con firma</button><button type="button" class="btn" data-act="nom-return" data-n="${id}">Devolver con una nota</button>`);
  } else if (st === 'aprobada') {
    const a = n.approval || {};
    msg('ok', ICON.check, `Aprobada por <b>${esc(a.name || 'el dueño')}</b> el ${esc(dot(nomWhen(a.at)))} ${v.totals.cash ? `Efectivo para sacar: <b class="mono">${esc(money(v.totals.cash))}</b>.` : ''}`);
  } else msg('ok', ICON.lock, `<b>Cerrada</b> el ${esc(dot(nomWhen(n.closedAt) + (n.closedBy ? ' por ' + n.closedBy : '')))} Ya no se puede cambiar ni borrar.`);
  const retBox = `<div id="nom-ret-box"${ret ? '' : ' hidden'}><div class="confirm"><div class="field full"><label for="nom-ret-note">¿Qué hay que corregir?</label><textarea id="nom-ret-note" rows="2" maxlength="300">${esc(ret ? ret.note : '')}</textarea></div><div class="actions"><button type="button" class="btn danger solid" data-act="nom-return-yes" data-n="${id}">Devolver</button><button type="button" class="btn" data-act="nom-return-no">No</button></div></div></div>`;
  const back = edit && (st === 'aprobar' || st === 'aprobada') && !Object.keys(nomPays(n)).length ? `<div><button type="button" class="btn ghost sm" data-act="nom-reopen" data-n="${id}">Corregir${st === 'aprobada' ? ' (hay que aprobarla otra vez)' : ''}</button></div>` : '';
  return out.join('') + (acts.length ? `<div class="actions">${acts.join('')}</div>` : '') + (st === 'aprobar' ? retBox : '') + back;
}
function nomSumHTML(v) {
  const T = v.totals, of = (t) => v.lines.filter((l) => l.t === t).length;
  const row = (label, sub, amt) => `<tr><td>${esc(label)}${sub ? `<small class="att-sub">${esc(sub)}</small>` : ''}</td><td class="num">${esc(money(amt))}</td></tr>`;
  const rows = [row('Días del pase de lista', `${plural(v.people.filter((p) => p.days > 0).length, 'persona', 'personas')} · ${nomDays(T.days)}`, T.dias),
    of('aparte') ? row('Trabajos aparte', plural(of('aparte'), 'trabajo', 'trabajos'), T.aparte) : '', of('fijo') ? row('Pagos fijos', plural(of('fijo'), 'persona', 'personas'), T.fijo) : '',
    of('maestro') ? row('Avances a maestros', plural(of('maestro'), 'avance', 'avances') + (T.ret > 0 ? ` · retenido ${money(T.ret)}` : ''), T.maestro) : '', of('ajuste') ? row('Ajustes', plural(of('ajuste'), 'ajuste', 'ajustes'), T.ajuste) : ''];
  return `<div class="card"><h2>De qué se compone</h2><div class="table-wrap"><table class="sum"><tbody>${rows.join('')}</tbody><tfoot><tr><td>Total</td><td class="num">${esc(money(T.total))}</td></tr>${andSum(T) ? `<tr class="aside"><td>Andamios (no suman)<small class="att-sub">${esc(T.andPay && T.and ? `${nomDays(T.and)} · los paga el socio` : 'los paga el socio')}</small></td><td class="num">${esc(T.andPay ? money(T.andPay) : nomDays(T.and))}</td></tr>` : ''}</tfoot></table></div></div>`;
}
function nomDiffHTML(v, prev) {
  const d = nomDiff(v, prev), show = (x, k) => (k === 'm' ? money(x) : fmtDays(x)), pct = (a, z) => (a ? ` (${z >= a ? '+' : '−'}${Math.abs(Math.round(((z - a) / Math.abs(a)) * 100))} %)` : '');
  const rows = d.rows.map(([label, was, now, k]) => { const x = round2(now - was); return `<div class="nd"><span>${esc(label)}</span><span class="nd-v"><b>${esc(show(now, k))}</b><small>${x ? `<i class="${x > 0 ? 'up' : 'down'}">${x > 0 ? '+' : '−'}${esc(show(Math.abs(x), k))}${esc(pct(was, now))}</i> <span>antes ${esc(show(was, k))}</span>` : 'igual que antes'}</small></span></div>`; }).join('');
  return `<div class="card"><h2>Qué cambió desde la ${esc(nomNo(prev))}</h2><div class="nd-list">${rows}</div>${d.notes.length ? `<ul class="nom-notes">${d.notes.map(([k, t]) => `<li><b>${esc(k)}:</b> ${esc(t)}</li>`).join('')}</ul>` : '<p class="hint">Son las mismas personas, con el mismo pago por día.</p>'}</div>`;
}
function nomWarnsHTML(n, v) {
  const w = nomWarns(n, v), live = nomSt(n) !== 'cerrada' && canEdit();
  if (!w.length) return `<div class="msg ok">${ICON.check}<span>No hay nada raro que revisar.</span></div>`;
  return `<div class="card nom-warns"><h2>Para revisar (${w.length})</h2><ul class="nom-list">${w.map((x) => `<li>${ICON.alert}<span>${esc(x.text)}</span>${live && x.go && (nomSt(n) === 'armando' || x.k === 'visto') ? nomGo(x.go, n) : ''}</li>`).join('')}</ul></div>`;
}
// Lo que quedó de las nóminas anteriores (días marcados después, trabajos que llegaron tarde, dinero que no se cobró): se
// agrega con un toque.
function nomPendingHTML(n) {
  const list = nomPending(n), no = nomSkips(n), id = esc(n.id), key = 'quedo:' + n.id, some = list.length > 8 && !S.showAll.has(key) ? list.slice(0, 5) : list;
  if (!list.length && !no.length) return '';
  const row = (x, act, cls) => `<li${cls ? ` class="${cls}"` : ''}><b>${esc(x.name)}</b><b class="nl-amt">${esc(money(x.amount))}</b><span>${esc(x.why)}</span><div>${act}</div></li>`, of = (x) => `lo de ${esc(x.name)}, ${esc(money(x.amount))}`;
  return `<div class="card"><div class="nom-h"><h2>Quedó de antes</h2>${list.length ? `<b class="mono">${esc(money(round2(list.reduce((t, x) => t + x.amount, 0))))}</b>` : ''}</div>${list.length ? '<p class="hint">Se marcó o se anotó cuando la nómina anterior ya se había mandado, o alguien no cobró. Agrégalo si va en esta.</p>' : ''}${list.length > 1 ? `<div><button type="button" class="btn sm" data-act="nom-pend" data-n="${id}">${ICON.plus} Agregar todo (${list.length})</button></div>` : ''}<ul class="nom-pend">${some.map((x) => row(x, `<button type="button" class="btn ghost sm" data-act="nom-skip" data-n="${id}" data-id="${esc(x.key)}" aria-label="No va: ${of(x)}">No va</button><button type="button" class="btn sm" data-act="nom-pend" data-n="${id}" data-id="${esc(x.key)}" aria-label="Agregar ${of(x)}">Agregar</button>`)).join('')}${no.map((x) => row({ ...x, why: 'No va. ' + x.why }, `<button type="button" class="btn ghost sm" data-act="nom-unskip" data-n="${id}" data-id="${esc(x.key)}" aria-label="Volver a poner ${of(x)}">Volver a ponerlo</button>`, 'off')).join('')}</ul>${some.length < list.length ? `<div><button type="button" class="btn sm more" data-act="more" data-k="${esc(key)}">Ver ${list.length - some.length} más</button></div>` : ''}</div>`;
}
// Lo que pasó después de mandarla, que no cambia lo aprobado: lo que se anotó para la próxima, lo que otro aparato cambió y
// las marcas nuevas del pase de lista.
function nomDriftHTML(n) {
  const sh = nomSheet(n), fz = n.frozen;
  if (!sh || !fz) return '';
  const open = nomSt(n) !== 'cerrada' && !Object.keys(nomPays(n)).length, q = nomReplay(sh, {}), d = [], left = nomLeftCalc(n);
  for (const wid of new Set([...q.people, ...fz.people].map((p) => p.wid))) { const a = fz.people.find((p) => p.wid === wid), b = q.by.get(wid), x = round2((b ? addUp(b.v) : 0) - (a ? addUp(a.v) : 0)); if (x) d.push(`${(b || a).name} ${x > 0 ? '+' : '−'}${fmtDays(Math.abs(x))}`); }
  const mine = n.lines || [], who = (l) => nomLineWho({ ...l, name: (wById(l.wid) || l).name || '' });
  const moved = mine.filter((l) => { const x = fz.lines.find((y) => y.id === l.id); return x ? x.at !== l.at : nomStays(l); }).concat(fz.lines.filter((x) => !mine.some((l) => l.id === x.id)));
  const rows = left.map((l) => nomRow({ act: 'nom-line', n: n.id, id: l.id, wid: l.wid, name: l.name, text: l.t === 'aparte' ? nomJobText(l) : nomLineText(l), sub: dots([l.t === 'aparte' ? nomJobSub(l) : '', l.err ? 'falta corregir: ' + l.err : nomLineHow(l)]), pills: l.t === 'aparte' ? nomSeenPill(n, l) : '', amount: money(l.amount), cls: l.err ? 'bad' : '' }));
  return (rows.length ? nomSec('Para la próxima nómina', '', `<div class="nl-list">${rows.join('')}</div>`, '', `Se anotó cuando esta ya se había mandado: no está en lo aprobado. La próxima lo propone en «Quedó de antes».${open ? ' Si va en esta, toca «Corregir».' : ''}`) : '')
    + (moved.length ? `<div class="msg warn">${ICON.alert}<span>En otro aparato se cambió o se quitó algo después de mandarla, y lo aprobado no lo tiene: ${esc(listY(moved.map(who), 4))}. ${open ? 'Si va en esta, toca «Corregir»; si no, ponlo en la próxima.' : 'Ponlo en la próxima.'}</span></div>` : '')
    + (d.length ? `<div class="msg hint">${ICON.alert}<span>El pase de lista cambió después de mandarla (${esc(listY(d, 6))}). Lo aprobado no cambia; la diferencia va en la nómina siguiente.</span></div>` : '');
}
function nomPeopleHTML(n, v) {
  const id = n.id, meta = (p) => [p.role, p.late ? plural(p.late, 'tarde', 'tardes') : '', p.absent ? plural(p.absent, 'falta', 'faltas') : '', nomAnd(p) ? `${nomDays(nomAnd(p))} en andamios` : ''].filter(Boolean).join(' · ');
  if (!v.people.length) return nomSec('Personas del pase de lista', '', '<p class="hint">Nadie tiene días marcados en esta quincena.</p>', canEdit() ? `<button type="button" class="btn sm" data-act="nom-att" data-n="${esc(id)}">Ir al pase de lista</button>` : '');
  if (wide()) {
    const ks = Array.from({ length: v.len }, (_, k) => k), date = (k) => ymd(addDays(v.from, k));
    const cell = (p, k) => { const x = p.v[k], r = p.rep[k] || 0, a = (p.and || {})[k] !== undefined, c = nomCell(p, k); if (c === '') return '<td class="att-c"></td>'; return `<td class="att-c${c === 'x' ? ' abs' : ''}"${r ? ' title="Ese día va como trabajo aparte"' : a ? ' title="Ese día estuvo en los andamios: lo paga el socio"' : ''}><span>${isNum(c) ? fmtDays(c) : c === 'And' ? '<b class="and">And</b>' : c}</span>${r && r < x ? '<small>Ap</small>' : ''}${a && x ? '<small><b class="and">And</b></small>' : ''}</td>`; };
    const rows = v.people.map((p) => `<tr data-act="nom-person" data-n="${esc(id)}" data-id="${esc(p.wid)}"><td class="c-aname"><div class="aname-in">${nomFace(p.wid, p.name)}<div><button type="button" class="row-btn" data-act="nom-person" data-n="${esc(id)}" data-id="${esc(p.wid)}">${esc(p.name)}</button><small>${esc(meta(p))}</small></div></div></td>${ks.map((k) => cell(p, k)).join('')}<td class="r mono"><b>${fmtDays(p.days)}</b></td><td class="r mono">${esc(isNum(p.pay) ? money(p.pay) : 'Falta')}</td><td class="r mono"><b>${esc(money(p.amount))}</b></td></tr>`).join('');
    return `<section class="card nom-sec"><div class="nom-h"><h2>Personas del pase de lista</h2><b class="mono">${esc(money(v.totals.dias))}</b></div><div class="att-plan-in"><table class="tbl att-tbl nom-tbl"><colgroup><col class="w-aname">${ks.map(() => '<col>').join('')}<col class="w-adays"><col class="w-npay"><col class="w-apay"></colgroup><thead><tr><th><span class="th-txt">Persona</span></th>${ks.map((k) => `<th class="att-h"><span class="th-txt">${DOW[date(k).getDay()]}${v.half.includes(k) ? '½' : ''} <b>${date(k).getDate()}</b></span></th>`).join('')}<th class="r"><span class="th-txt">Días</span></th><th class="r"><span class="th-txt">Por día</span></th><th class="r"><span class="th-txt">Total</span></th></tr></thead><tbody>${rows}</tbody></table></div><p class="usage">Los días salen del pase de lista. x = no vino${v.people.some((p) => Object.keys(p.rep).length) ? ' · Ap = ese día va como trabajo aparte' : ''}${andPeople(v).length ? ' · And = estuvo en los andamios, lo paga el socio' : ''}${v.half.length ? ' · ½ = medio día' : ''}. Toca una persona para ver su desglose.</p></section>`;
  }
  return nomSec('Personas del pase de lista', money(v.totals.dias), `<div class="nl-list">${v.people.map((p) => nomRow({ act: 'nom-person', n: id, id: p.wid, wid: p.wid, name: p.name, text: p.days || !nomAnd(p) ? `${nomDays(p.days)} × ${isNum(p.pay) ? money(p.pay) : 'falta su pago'}` : 'Solo estuvo en los andamios', sub: meta(p), amount: money(p.amount) })).join('')}</div>`, '', 'Los días salen del pase de lista. Toca una persona para ver sus 14 días y su desglose.');
}
// Los andamios no suman aquí: queda dicho cuánto fue, quién estuvo y qué días, para que lo sepa quien manda el dinero y para que
// el socio pague con esa lista.
function nomAndHTML(n, v, arm) {
  const on = andPeople(v), ls = andLines(v), T = v.totals, list = (a) => (a.length ? `<div class="nl-list">${a.join('')}</div>` : '');
  if (!on.length && !ls.length && !arm) return '';
  const mts = ls.map((l) => nomRow({ act: 'nom-line', n: n.id, id: l.id, icon: ICON.andamio, name: l.name, text: andPayer(l).replace(/^l/, 'L'), sub: dots([l.err ? `Falta corregir: ${l.err}` : '', l.note]), amount: money(l.amount), cls: l.err ? 'bad' : '' }));
  const who = on.map((p) => nomRow({ act: 'nom-person', n: n.id, id: p.wid, wid: p.wid, name: p.name, text: andTxt(p.and, v.from), amount: nomDays(nomAnd(p)) }));
  return nomSec('Andamios (no suman)', ls.length ? money(T.andPay) : on.length ? nomDays(T.and) : '', list(mts) + (ls.length && on.length ? `<p class="usage nl-sub"><span>Quién estuvo</span><b>${esc(nomDays(T.and))}</b></p>` : '') + list(who),
    arm ? `<button type="button" class="btn sm" data-act="nom-add-and" data-n="${esc(n.id)}">${ICON.plus} Monto de los andamios</button>` : '',
    ls.length || on.length ? `Los paga el socio dueño de los andamios, no esta nómina: se ponen para que lo sepa quien manda el dinero.${arm && !ls.length ? ' Falta poner cuánto fue.' : ''}` : 'Si hubo andamios, pon aquí cuánto fue. No suma, porque los paga el socio, pero así lo sabe quien manda el dinero. Quién estuvo sale solo del pase de lista («And»).');
}
function nomLinesHTML(n, v, arm) {
  const T = v.totals, of = (t) => v.lines.filter((l) => l.t === t), add = (act, label) => (arm ? `<button type="button" class="btn sm" data-act="${act}" data-n="${esc(n.id)}">${ICON.plus} ${label}</button>` : ''), errTxt = (l) => (l.err ? `Falta corregir: ${l.err}` : '');
  const list = (arr) => (arr.length ? `<div class="nl-list">${arr.join('')}</div>` : '');
  const out = [];
  const ap = of('aparte');
  if (ap.length || arm) out.push(nomSec('Trabajos aparte', ap.length ? money(T.aparte) : '', list(ap.map((l) => nomRow({ act: 'nom-line', n: n.id, id: l.id, wid: l.wid, name: l.name, text: nomJobText(l), sub: dots([nomJobSub(l), errTxt(l) || nomLineHow(l)]), pills: nomSeenPill(n, l), amount: money(l.amount), cls: l.err ? 'bad' : '' }))), add('nom-add-job', 'Trabajo aparte'), ap.length ? '' : 'Lo que alguien hizo además de su día (o en otro oficio que se paga mejor): quién, qué día, dónde, qué y cuánto. Nunca va metido en los días.'));
  const ma = of('maestro');
  if (ma.length || arm) out.push(nomSec('Maestros', ma.length ? money(T.maestro) : '', list(ma.map((l) => { const a = l.acc; return nomRow({ act: 'nom-line', n: n.id, id: l.id, wid: l.wid, name: l.name, text: [l.what, isNum(l.pct) ? `va hecho el ${fmtQty(l.pct)} %` : ''].filter(Boolean).join(' · '), sub: [errTxt(l) || nomLineHow(l), a && isNum(a.agreed) ? `pagado ${money(a.paid)} de ${money(a.agreed)}` : 'sin precio acordado', l.method && l.method !== 'efectivo' ? NOM_METHODS.find((m) => m[0] === l.method)[1].toLowerCase() : ''].filter(Boolean).join(' · '), amount: money(l.amount), cls: l.err ? 'bad' : '' }); })), add('nom-add-ma', 'Avance a un maestro'), ma.length ? '' : 'El avance de cada maestro, contra lo que se acordó por su trabajo: la app lleva cuánto se le ha pagado y cuánto falta.'));
  const fi = of('fijo');
  if (fi.length || arm) out.push(nomSec('Pagos fijos', fi.length ? money(T.fijo) : '', list(fi.map((l) => nomRow({ act: 'nom-line', n: n.id, id: l.id, wid: l.wid, name: l.name, text: l.note || l.role || 'Pago fijo de la quincena', sub: errTxt(l), amount: money(l.amount), cls: l.err ? 'bad' : '' }))), add('nom-add-fijo', 'Pago fijo'), fi.length ? '' : 'Lo que alguien cobra igual cada quincena, además de sus días o sin ir en el pase de lista. Por ejemplo, el sereno. Se escribe una vez y entra solo en las próximas.'));
  const aj = of('ajuste');
  if (aj.length || arm) out.push(nomSec('Ajustes', aj.length ? money(T.ajuste) : '', list(aj.map((l) => nomRow({ act: 'nom-line', n: n.id, id: l.id, wid: l.wid, name: l.name, text: l.why, sub: errTxt(l), amount: money(l.amount), cls: l.err ? 'bad' : '' }))), add('nom-add-aj', 'Ajuste'), aj.length ? '' : 'Un adelanto que se descuenta, algo que quedó de la anterior… siempre con su motivo. Las compras no van aquí: van con su factura, y si alguien las pagó de su bolsillo, en «Por reponer».'));
  return out.join('');
}
// Quién ya cobró y quién falta (los que faltan, primero).
function nomPaysHTML(n, v, c) {
  const st = nomSt(n), pays = nomPays(n), list = [...v.per].sort((a, b) => (pays[a.pk] ? 1 : 0) - (pays[b.pk] ? 1 : 0));
  const rows = list.map((e) => { const p = pays[e.pk]; return nomRow({ act: 'nom-pay', n: n.id, id: e.pk, wid: e.wid, name: e.name, text: p ? NOM_HOW[p.how] + (p.ref ? ' · ' + p.ref : '') : [e.method === 'efectivo' ? '' : nomMethod(e.method), e.items[0].label + (e.items.length > 1 ? ` y ${e.items.length - 1} más` : '')].filter(Boolean).join(' · '), sub: p ? nomWhen(p.at) : '', amount: money(e.total), under: p ? `<span class="pill ${p.how === 'nocobro' || p.amount !== e.total ? 'warn' : 'pagada'}">${p.how === 'nocobro' ? 'No cobró' : p.amount !== e.total ? `Cobró ${esc(money(p.amount))}` : 'Listo'}</span>` : '<span class="pill pendiente">Falta</span>' }); }).join('');
  return `<section class="card nom-sec"><div class="nom-h"><h2>Cobros</h2><b class="mono">${c.done} de ${c.all}</b></div><span class="b-bar"><i style="width:${c.all ? Math.round((c.done / c.all) * 100) : 0}%"></i></span>${st === 'aprobada' ? '<p class="hint">Toca a cada persona, mira que sea la de la foto y que firme al recibir su dinero.</p>' : ''}<div class="nl-list">${rows}</div></section>`;
}
function nomCashHTML(n, v, c) {
  const k = n.cash || {}, open = nomSt(n) === 'aprobada' && canEdit();
  if (!v.totals.cash && c.out === null) return '';
  const row = (l, x, sub, cls) => `<div class="nd"><span>${esc(l)}${sub ? `<small class="att-sub">${esc(sub)}</small>` : ''}</span><span class="nd-v"><b class="${cls || ''}">${esc(x)}</b></span></div>`;
  const noc = Object.values(nomPays(n)).filter((p) => p.how === 'nocobro');
  return `<section class="card nom-sec"><h2>Efectivo</h2><div class="nd-list">${row('Salió de la oficina', c.out === null ? 'Sin anotar' : money(c.out), k.outBy ? 'lo llevó ' + k.outBy : '')}${row('Se entregó con firma', money(c.given))}${c.due !== null ? row('Tiene que volver', money(c.due), noc.length ? `incluye lo de ${plural(noc.length, 'persona que no cobró', 'personas que no cobraron')}: ${money(round2(noc.reduce((t, p) => t + p.amount, 0)))}` : '') : ''}${row('Volvió', c.back === null ? 'Sin anotar' : money(c.back), k.backTo ? 'lo recibió ' + k.backTo : '')}${c.diff ? row(c.diff < 0 ? 'Falta' : 'Sobra', money(Math.abs(c.diff)), k.note || 'falta explicar por qué', 'bad') : ''}</div>${c.diff === 0 ? `<div class="msg ok">${ICON.check}<span>El efectivo cuadra.</span></div>` : ''}${open ? `<div><button type="button" class="btn sm" data-act="nom-cash" data-n="${esc(n.id)}">${c.out === null ? 'Anotar el efectivo que salió' : 'Cambiar o anotar lo que volvió'}</button></div>` : ''}</section>`;
}
function nomCloseHTML(n, v) {
  const list = nomCloseList(n, v), ok = list.every((x) => x.ok), edit = canEdit();
  return `<section class="card nom-sec"><h2>Para cerrarla</h2><ul class="nom-list check">${list.map((x) => `<li class="${x.ok ? 'ok' : ''}">${x.ok ? ICON.check : '<i class="ck"></i>'}<span>${esc(x.text)}</span>${edit && !x.ok && x.go ? nomGo(x.go, n) : ''}</li>`).join('')}</ul>${edit ? (S.nomClose === n.id && ok ? `<div class="confirm"><p>¿Cerrar la ${esc(nomNo(n))}? Después de cerrarla <b>no se puede cambiar ni borrar nada</b>, ni desde otro teléfono.</p><div class="actions"><button type="button" class="btn primary" data-act="nom-close-yes" data-n="${esc(n.id)}">${ICON.lock} Cerrar la nómina</button><button type="button" class="btn" data-act="nom-close-no">Todavía no</button></div></div>` : `<div><button type="button" class="btn${ok ? ' primary' : ''}" data-act="nom-close" data-n="${esc(n.id)}"${ok ? '' : ' disabled'}>${ICON.lock} Cerrar la nómina</button></div>`) : ''}</section>`;
}
function nomDocsHTML(n) {
  const id = esc(n.id), st = nomSt(n), thumb = n.signedFileId ? n.signedThumbId || (String(n.signedFileType).startsWith('image/') ? n.signedFileId : null) : null, open = canEdit() && st === 'aprobada';
  const box = n.signedFileId ? `<button type="button" class="preview" data-act="nom-signed-view" data-n="${id}">${thumb ? `<img src="${esc(assetUrl(thumb))}" alt="">` : '<span class="ph">PDF</span>'}<span class="preview-tag">Ver la hoja firmada</span></button>` : '';
  return `<section class="card nom-sec"><h2>Documentos</h2>${n.hash ? `<p class="usage">Código de control: <b class="mono">${esc(n.hash)}</b>. Sale en el PDF: si es el mismo, es la nómina que se aprobó.</p>` : ''}<div class="actions"><button type="button" class="btn" data-act="nom-pdf" data-n="${id}">${ICON.down} PDF</button><button type="button" class="btn" data-act="nom-xlsx" data-n="${id}">${ICON.sheet} Excel</button></div>${box}${open ? `<div><button type="button" class="btn sm ghost" data-act="nom-signed" data-n="${id}">${n.signedFileId ? 'Cambiar la hoja firmada' : 'Adjuntar la hoja firmada'}</button></div>` : ''}</section>`;
}
function nomHistHTML(n) {
  const ev = [...(n.hist || [])].reverse();
  return `<details class="edit hist" id="nom-hist"><summary>Historial (${ev.length})</summary><ul class="hist-list">${ev.map((e) => `<li><span class="h-when">${esc(nomWhen(e.at))}</span><span class="h-what"><b>${esc(e.what)}</b>${e.by ? ` <small>${esc(e.by)}</small>` : ''}</span></li>`).join('')}</ul></details>`;
}
function nomDelHTML(n) {
  if (!canEdit() || !['armando', 'aprobar'].includes(nomSt(n))) return '';
  return S.nomDel ? `<div class="confirm"><p>¿Eliminar la ${esc(nomNo(n))}? El pase de lista se queda como está. La nómina queda en la papelera 30 días.</p><div class="actions"><button type="button" class="btn danger solid" data-act="nom-del-yes" data-n="${esc(n.id)}">Eliminar la nómina</button><button type="button" class="btn" data-act="nom-del-no">Cancelar</button></div></div>`
    : `<div class="nom-foot">${nomSt(n) === 'armando' ? `<button type="button" class="btn ghost sm" data-act="nom-num" data-n="${esc(n.id)}">Cambiar el número</button>` : ''}<button type="button" class="btn danger sm" data-act="nom-del">${ICON.trash} Eliminar la nómina</button></div>`;
}

/* ---------- nómina: empezar una ---------- */
// La primera de cada obra pregunta el número, para seguir la cuenta que ya traían; las demás siguen solas.
function openNomNew(shId) {
  const sh = S.asistencia.find((x) => x.id === shId);
  if (!sh || !canEdit()) return;
  const have = nomOfSheet(shId);
  if (have) { goNomina(have.id); return; }
  if (nominasOf(sh.projectId).length) { nomCreate(sh).then((n) => { if (n) goNomina(n.id); }); return; }
  openSheet(`<form id="nn-form" data-sh="${esc(shId)}" autocomplete="off">${sheetHead('Hacer la nómina')}<div class="sheet-b">
    <p class="hint">${esc(D_projName(sh.projectId))}, ${esc(attPeriodLabel(sh).toLowerCase())}. Es la primera de esta obra en la app.</p>
    <div class="field"><label for="nn-no">Número de la nómina</label><input id="nn-no" class="mono" inputmode="numeric" maxlength="4" value="1"></div>
    <p class="usage">Si ya las numeraban, pon el que sigue: si la última fue la 38, escribe 39. Las próximas siguen solas.</p>
  </div><div class="sheet-f"><button type="submit" class="btn primary block">Hacer la nómina</button></div></form>`, { type: 'nomnew', id: shId });
}
function openNomNumber(n) {
  openSheet(`<form id="nn-form" data-n="${esc(n.id)}" autocomplete="off">${sheetHead('Número de la nómina')}<div class="sheet-b"><div class="field"><label for="nn-no">Número</label><input id="nn-no" class="mono" inputmode="numeric" maxlength="4" value="${esc(String(n.number || ''))}"></div></div><div class="sheet-f"><button type="submit" class="btn primary block">Guardar</button></div></form>`, { type: 'nomnum', id: n.id });
}
async function saveNomNumber(f) {
  const num = Math.floor(Number($('#nn-no').value.replace(/\D/g, '')));
  if (!(num > 0)) { toast('Escribe el número de la nómina.'); return; }
  const n = f.dataset.n ? nomOf(f.dataset.n) : null, sh = f.dataset.sh ? S.asistencia.find((x) => x.id === f.dataset.sh) : null, pid = n ? n.projectId : sh && sh.projectId;
  if (S.nominas.some((x) => x.projectId === pid && Number(x.number) === num && (!n || x.id !== n.id))) { toast(`Ya hay una Nómina ${num} en esta obra.`); return; }
  if (n) { if (await nomWrite(n.id, ['armando'], () => ({ number: num }), `Cambió el número: ${n.number} → ${num}`, 'Número cambiado')) closeSheet(); return; }
  const made = sh && (await nomCreate(sh, num));
  if (made) { closeSheet(); goNomina(made.id); }
}
function goNomina(id) { closeSheet(); if (S.tab === 'asistencia') flushAtt(); S.tab = 'nominas'; S.nominaId = id; S.nomDel = false; S.nomRet = null; S.nomClose = ''; S.paymentId = null; renderAll(); window.scrollTo(0, 0); }

/* ---------- nómina: trabajo aparte ---------- */
// Lo que ya se ha escrito, para sugerirlo. Lo de los andamios, solo en su formulario (`t`).
const njPrev = (f, t) => uniqList([...S.nominas].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).flatMap((n) => (n.lines || []).filter((l) => (t ? l.t === t : l.t !== 'andamio')).map((l) => l[f]))).slice(0, 80);
const nomDl = (id, arr) => `<datalist id="${id}">${arr.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;
const segBtns = (act, opts, cur, dis) => opts.map(([v, l]) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}"${dis}><span>${l}</span></button>`).join('');
function openNomJob(nid, lineId, pre = {}) {
  const n = nid ? nomOf(nid) : null, sh = n ? nomSheet(n) : S.asistencia.find((x) => x.id === pre.sheetId);
  if (!sh) { toast('No se encontró el pase de lista de esa quincena.'); return; }
  const st = n ? nomSt(n) : 'armando';
  if (!lineId && st === 'cerrada') { toast(`La ${nomNo(n)} ya está cerrada: anótalo en la próxima.`); return; }
  const l = lineId && n ? (n.lines || []).find((x) => x.id === lineId) : null;
  if (lineId && !l) return;
  // Si la nómina ya se mandó, un trabajo nuevo queda anotado para la próxima. Y al revés: en la que se está armando se puede
  // poner uno de la quincena anterior.
  const next = st !== 'armando' && (!l || nomLeft(n).some((x) => x.id === l.id)), old = st === 'armando' && n ? prevSheet(sh) : null;
  const edit = canEdit() && (st === 'armando' || (next && st !== 'cerrada')), dis = edit ? '' : ' disabled', people = attSheetWorkers(sh), from = old ? old.start : sh.start, to = attEnd(sh);
  if (old) for (const w of attSheetWorkers(old)) if (!people.includes(w)) people.push(w);
  const today = todayISO(), d = l || { wid: pre.wid || '', day: pre.day || (today >= sh.start && today <= to ? today : to), to: '', time: 'dia', way: 'oficio', price: null, amount: null, replaces: false, what: '', place: '', qty: '', by: '' };
  const seen = l ? nomSeen(n, l.id) : {}, sb = (k) => `<div class="sb" id="nj-sb-${k}">${seenBlock(k, seen[k], { n: nid, id: lineId, can: canEdit() && st !== 'cerrada' })}</div>`;
  const multi = !!(d.to && d.to > d.day);
  openSheet(`<form id="nj-form" autocomplete="off">${sheetHead(l ? 'Trabajo aparte' : 'Nuevo trabajo aparte')}<div class="sheet-b">
    ${next && st !== 'cerrada' ? `<div class="msg hint">${ICON.alert}<span>La ${esc(nomNo(n))} ya se mandó: este trabajo queda anotado y sale para agregarlo en la próxima.</span></div>` : l && n && !edit ? `<p class="usage">La ${esc(nomNo(n))} está «${esc(NOM_LABEL[st].toLowerCase())}»: el trabajo ya no se cambia${st !== 'cerrada' ? ', pero puedes anotar que lo viste' : ''}.</p>` : ''}
    <div class="fields">
      <div class="field full"><label for="nj-wid">Quién lo hizo</label><select id="nj-wid"${dis}><option value="">Elige la persona</option>${people.map((w) => `<option value="${esc(w.id)}"${w.id === d.wid ? ' selected' : ''}>${esc(w.name || '')}${w.role ? ` (${esc(w.role)})` : ''}</option>`).join('')}${d.wid && !people.some((w) => w.id === d.wid) ? `<option value="${esc(d.wid)}" selected>${esc((wById(d.wid) || d).name || '')}</option>` : ''}</select></div>
      <div class="field"><label for="nj-day" id="nj-day-l">${multi ? 'Desde el' : 'Qué día'}</label><input id="nj-day" type="date" min="${from}" max="${to}" value="${esc(d.day || '')}"${dis}></div>
      <div class="field" id="nj-to-w"${multi ? '' : ' hidden'}><label for="nj-to">Hasta el</label><input id="nj-to" type="date" min="${from}" max="${to}" value="${esc(multi ? d.to : '')}"${dis}></div>
      ${edit && !multi ? '<div class="field" id="nj-more-w"><span class="lb">&nbsp;</span><button type="button" class="btn ghost sm" data-act="nj-more">Fueron varios días</button></div>' : ''}
      <div class="field full"><span class="lb" id="nj-time-l">Cuándo</span><div class="seg seg3" id="nj-time" role="group" aria-labelledby="nj-time-l">${segBtns('nj-time', [['dia', 'Todo el día'], ['medio', 'Medio día'], ['fuera', 'Después de la salida']], d.time, dis)}</div></div>
      <div class="field full"><label for="nj-what">Qué hizo</label><input id="nj-what" list="dl-nj-what" maxlength="80" placeholder="Ej.: picar pared, pegar bloques" value="${esc(d.what || '')}"${dis}><span class="help" id="nj-and" hidden>Los andamios no van aquí: los paga el socio. Marca a esa persona con «And» en el pase de lista; el monto va en «Andamios», que no suma.</span></div>
      <div class="field full"><label for="nj-place">Dónde, el lugar exacto</label><input id="nj-place" list="dl-nj-place" maxlength="80" placeholder="Ej.: 3er nivel, baño del 3B" value="${esc(d.place || '')}"${dis}></div>
      <div class="field"><label for="nj-qty">Cuánto</label><input id="nj-qty" maxlength="40" placeholder="Ej.: 12 huecos, 8 m²" value="${esc(d.qty || '')}"${dis}><span class="help">Si todavía no se sabe, anótalo cuando lo veas terminado.</span></div>
      <div class="field"><label for="nj-by">Quién lo autorizó</label><input id="nj-by" list="dl-nj-by" maxlength="60" value="${esc(d.by || '')}"${dis}></div>
      <div class="field full" id="nj-way-w"><span class="lb" id="nj-way-l">Cómo se paga</span><div class="seg seg2" id="nj-way" role="group" aria-labelledby="nj-way-l">${segBtns('nj-way', [['oficio', 'Precio de otro oficio'], ['monto', 'Precio acordado']], d.way, dis)}</div></div>
      <div class="field" id="nj-price-w"><label for="nj-price">Lo que vale el día en ese oficio</label><input id="nj-price" class="mono" inputmode="decimal" maxlength="12" placeholder="Ej.: 2,500" value="${esc(amountInput(d.price))}"${dis}></div>
      <div class="field" id="nj-amount-w"><label for="nj-amount">Precio del trabajo</label><input id="nj-amount" class="mono" inputmode="decimal" maxlength="12" value="${esc(amountInput(d.amount))}"${dis}></div>
      <label class="field full check-row" id="nj-rep-w"><input type="checkbox" id="nj-rep"${d.replaces ? ' checked' : ''}${dis}><span>Ese día no se le paga su día normal<small>Cuando el trabajo le tomó el día y va por un solo precio.</small></span></label>
    </div>
    <div class="msg" id="nj-res" aria-live="polite"><span></span></div>
    <h3 class="h2">¿Alguien lo fue a ver?</h3>
    <p class="hint">Anótalo en la visita, con su foto. Lo que nadie vio sale en «Para revisar», y quien aprueba ve las fotos.</p>
    <div class="seen-row" id="nj-seen">${sb('start')}${sb('end')}</div>
    ${l && edit ? `<div><button type="button" class="btn danger sm" data-act="nom-line-del" data-n="${esc(nid)}" data-id="${esc(lineId)}">${ICON.trash} Quitar este trabajo</button></div>` : ''}
  </div>${edit ? `<div class="sheet-f"><button type="submit" class="btn primary block">${l ? 'Guardar' : next ? 'Guardar para la próxima' : 'Agregar a la nómina'}</button></div>` : ''}</form>${nomDl('dl-nj-what', njPrev('what'))}${nomDl('dl-nj-place', njPrev('place'))}${nomDl('dl-nj-by', uniqList([...njPrev('by'), ...S.orders.map((o) => o.requestedBy)]).slice(0, 80))}`, { type: 'nomjob', id: lineId || 'nuevo', nid: n ? n.id : '', sheetId: sh.id, line: lineId || '', time: d.time, way: d.way, next, seen: {}, ph: {} });
  njRefresh();
}
// Cada visita: el botón para anotarla y su foto. Si el trabajo todavía no se ha agregado (sin `id`), espera en la hoja.
function seenBlock(k, s, o) {
  const T = SEEN[k], at = ` data-n="${esc(o.n || '')}" data-id="${esc(o.id || '')}" data-k="${k}"`, src = s ? s.url || (s.thumbId ? assetUrl(s.thumbId) : '') : '';
  return `<button type="button" class="btn seen${o.sm ? ' sm' : ''}" data-act="seen"${at} aria-pressed="${!!s}"${o.can ? '' : ' disabled'}>${ICON.check}<span>${o.sm ? T.short : `${T.long}<small>${!s ? 'sin anotar' : o.id ? esc(`${nomWhen(s.at)} · ${s.by || ''}`) : 'se guarda al agregarlo'}</small>`}</span></button>`
    + (src ? `<button type="button" class="preview" data-act="seen-view"${at}><img src="${esc(src)}" alt="Foto: ${T.what}"><span class="preview-tag">${T.tag}</span></button>` : '')
    + (o.can ? `<button type="button" class="btn sm ghost" data-act="seen-photo"${at}>${ICON.cam} ${src ? 'Tomar otra' : o.sm ? 'Foto' : 'Tomar la foto'}</button>` : '');
}
function seenDraw(k, s) {
  const el = $('#nj-sb-' + k), q = S.sheet;
  if (!el || !q || q.type !== 'nomjob') return;
  el.innerHTML = seenBlock(k, s, { n: q.nid, id: q.line, can: true });
  el.firstElementChild.focus({ preventScroll: true });
}
async function seenToggle(t) {
  const { n: nid, id, k } = t.dataset, on = t.getAttribute('aria-pressed') !== 'true', q = S.sheet && S.sheet.type === 'nomjob' ? S.sheet : null;
  const was = id ? (((nomOf(nid) || {}).lines || []).find((l) => l.id === id) || {}).seen : q && q.ph;
  // Con foto, quitarlo borra la foto: se pide un segundo toque.
  if (!on && was && was[k] && (was[k].photoId || was[k].blob) && t.dataset.armed !== '1') { t.dataset.armed = '1'; t.querySelector('span').textContent = '¿Quitarlo con su foto? Toca otra vez'; return; }
  if (!id) {
    if (!q) return;
    if (q.ph[k]) { URL.revokeObjectURL(q.ph[k].url); delete q.ph[k]; }
    if (on) q.seen[k] = new Date().toISOString(); else delete q.seen[k];
    seenDraw(k, on ? {} : null);
  } else if (await nomSetSeen(nid, id, k, on) && q && S.sheet === q) seenDraw(k, on ? { at: new Date().toISOString(), by: whoAmI() } : null);
}
let seenFor = null; // para qué trabajo es la foto que se está tomando
const seenUpload = async (b) => { const up = await assets.upload(b.blob, { type: 'image/jpeg' }), th = await assets.upload(b.thumb, { type: 'image/jpeg' }); return { photoId: up.id, thumbId: th.id }; };
async function seenPhoto(file) {
  const f = seenFor, q = S.sheet && S.sheet.type === 'nomjob' ? S.sheet : null;
  seenFor = null;
  if (!f) return;
  toast('Guardando la foto…');
  try {
    const img = await loadImage(file), b = { blob: await canvasToJpeg(scaledCanvas(img, 1600), 0.82), thumb: await canvasToJpeg(scaledCanvas(img, 480), 0.75) };
    if (f.id) {
      const ph = await seenUpload(b);
      if (await nomSetSeen(f.n, f.id, f.k, true, ph) && q && S.sheet === q) seenDraw(f.k, { at: new Date().toISOString(), by: whoAmI(), ...ph });
    } else if (q && S.sheet === q) {
      if (q.ph[f.k]) URL.revokeObjectURL(q.ph[f.k].url);
      q.ph[f.k] = { ...b, url: URL.createObjectURL(b.thumb) };
      q.seen[f.k] = new Date().toISOString();
      seenDraw(f.k, { url: q.ph[f.k].url });
      toast('Foto lista: se guarda al agregar el trabajo');
    }
  } catch (e) { console.error(e); toast(e instanceof UserError ? e.message : 'No se pudo guardar la foto. ' + upErr(e) + '.'); }
}
// El trabajo como está escrito en la hoja ahora mismo.
function njDraft() {
  const s = S.sheet, val = (id) => ($(id) ? $(id).value.trim() : ''), time = s.time, way = time === 'fuera' ? 'monto' : s.way, multi = !$('#nj-to-w').hidden;
  const day = val('#nj-day'), to = multi ? val('#nj-to') : '';
  return { id: s.line || 'borrador', t: 'aparte', wid: val('#nj-wid'), name: (wById(val('#nj-wid')) || {}).name || '', day, to: to > day ? to : '', time, way, price: way === 'oficio' ? parseAmount(val('#nj-price')) : null, amount: way === 'monto' ? parseAmount(val('#nj-amount')) : null, replaces: way === 'monto' && time !== 'fuera' && $('#nj-rep').checked, what: val('#nj-what').slice(0, 80), place: val('#nj-place').slice(0, 80), qty: val('#nj-qty').slice(0, 40), by: val('#nj-by').slice(0, 60) };
}
// Va diciendo cuánto se le paga (y por qué), con las mismas cuentas de la nómina.
function njCalc(d) {
  const s = S.sheet, n = s.nid ? nomOf(s.nid) : { projectId: '', sheetId: s.sheetId, lines: [] };
  const v = nomCalc({ ...n, status: 'armando', lines: [...(n.lines || []).filter((l) => l.id !== d.id), d] });
  return { l: v.lines.find((x) => x.id === d.id), p: v.people.find((x) => x.wid === d.wid) };
}
function njRefresh() {
  const s = S.sheet;
  if (!s || s.type !== 'nomjob') return;
  const off = s.time === 'fuera', way = off ? 'monto' : s.way;
  for (const b of $$('#nj-time button')) b.setAttribute('aria-pressed', String(b.dataset.v === s.time));
  for (const b of $$('#nj-way button')) b.setAttribute('aria-pressed', String(b.dataset.v === way));
  $('#nj-way-w').hidden = off; $('#nj-price-w').hidden = way !== 'oficio'; $('#nj-amount-w').hidden = way !== 'monto'; $('#nj-rep-w').hidden = way !== 'monto' || off; $('#nj-and').hidden = !ANDAMIO.test($('#nj-what').value);
  const d = njDraft(), box = $('#nj-res'), filled = d.wid && d.day && (way === 'oficio' ? isNum(d.price) : isNum(d.amount));
  if (!filled) { box.classList.remove('warn', 'ok'); box.innerHTML = `<span>${way === 'oficio' ? 'Se le paga la diferencia: lo que vale el día en ese oficio menos su día normal, que ya está en el pase de lista.' : 'Se le paga el precio acordado, en su propia línea.'}</span>`; return; }
  const { l, p } = njCalc(d), late = l.late ? ' Es de la quincena anterior.' : '';
  box.classList.toggle('warn', !!l.err); box.classList.toggle('ok', !l.err);
  box.innerHTML = l.err ? `<span>${esc(l.err.charAt(0).toUpperCase() + l.err.slice(1))}.</span>` : way === 'oficio' ? `<span>${esc(money(d.price))} − ${esc(money(l.base))} (su día)${l.eff !== 1 ? ` × ${esc(nomDays(l.eff))}` : ''} = <b>${esc(money(l.amount))}</b>, además de su día normal.${late}</span>`
    : `<span>Se le paga <b>${esc(money(l.amount))}</b>${d.replaces ? ` en lugar de su día normal${l.late || s.next ? '. Si ese día ya se le pagó, sale en «Quedó de antes» para descontárselo' : ` (${esc(money(round2(l.eff * ((p && p.pay) || 0))))} menos en los días)`}` : off ? ', además de su día' : ', además de su día normal'}.${late}</span>`;
}
async function saveNomJob() {
  const s = S.sheet, d = njDraft();
  const need = [[!d.wid, '#nj-wid', 'Elige quién hizo el trabajo.'], [!ymd(d.day), '#nj-day', 'Pon el día.'], [!d.what, '#nj-what', 'Escribe qué hizo.'], [!d.place, '#nj-place', 'Escribe el lugar exacto.'], [!d.by, '#nj-by', 'Escribe quién lo autorizó.'], [d.way === 'oficio' && !(d.price > 0), '#nj-price', 'Escribe lo que vale el día en ese oficio.'], [d.way === 'monto' && !(d.amount > 0), '#nj-amount', 'Escribe el precio del trabajo.']].find((x) => x[0]);
  if (need) { toast(need[2]); const el = $(need[1]); if (el) el.focus(); return; }
  const { l } = njCalc(d);
  // Se puede anotar por la mañana, antes de marcar el día y de saber cuánto va a hacer: queda avisado hasta completarlo.
  if (l.err && !/no está[n]? marcado|falta su pago/.test(l.err)) { toast(l.err.charAt(0).toUpperCase() + l.err.slice(1) + '.'); return; }
  let nid = s.nid;
  if (!nid) { const sh = S.asistencia.find((x) => x.id === s.sheetId); await flushAtt(); const n = sh && (await nomCreate(sh)); if (!n) return; nid = n.id; }
  const now = new Date().toISOString(), seen = {};
  try { for (const k of ['start', 'end']) if (s.seen[k]) seen[k] = { at: s.seen[k], by: whoAmI(), ...(s.ph[k] ? await seenUpload(s.ph[k]) : {}) }; } catch (e) { console.error(e); toast('No se pudo guardar la foto. ' + upErr(e) + '.'); await dropFiles(seenFiles({ seen })); return; }
  const line = { ...d, id: s.line || newKey(), at: now, who: whoAmI(), ...(s.line ? {} : { seen }) };
  if (await nomSaveLine(nid, line, s.line ? 'Trabajo guardado' : s.next ? 'Guardado: sale para agregarlo en la próxima' : 'Trabajo aparte agregado', s.next)) { for (const p of Object.values(s.ph)) URL.revokeObjectURL(p.url); closeSheet(); } else await dropFiles(seenFiles({ seen }));
}

/* ---------- nómina: avance de un maestro ---------- */
function openNomAdvance(nid, lineId, pre = {}) {
  const n = nomOf(nid), l = lineId && n ? (n.lines || []).find((x) => x.id === lineId) : null;
  if (!n || (lineId && !l)) return;
  const edit = canEdit() && nomSt(n) === 'armando', dis = edit ? '' : ' disabled', people = kindPeople(n.projectId, 'maestro');
  if (l && !people.some((w) => w.id === l.wid) && wById(l.wid)) people.push(wById(l.wid));
  if (!people.length) { openMaestro(null, { pid: n.projectId, kind: 'maestro', nid }); return; }
  const wid = (l && l.wid) || pre.wid || (people.length === 1 ? people[0].id : ''), w = wById(wid), jobs = (w && w.jobs) || [], jid = (l && l.job) || pre.job || (jobs.length === 1 ? jobs[0].id : '');
  const d = l || { gross: null, ret: null, pct: null, method: 'efectivo', note: '' };
  openSheet(`<form id="na-form" autocomplete="off">${sheetHead('Avance a un maestro')}<div class="sheet-b">
    <div class="fields">
      <div class="field full"><label for="na-wid">Maestro</label><select id="na-wid"${dis}><option value="">Elige el maestro</option>${people.map((x) => `<option value="${esc(x.id)}"${x.id === wid ? ' selected' : ''}>${esc(x.name || '')}${x.role ? ` (${esc(x.role)})` : ''}</option>`).join('')}${edit ? '<option value="__new">Agregar otro maestro…</option>' : ''}</select></div>
      ${w ? `<div class="field full"><label for="na-job">Trabajo</label><select id="na-job"${dis}><option value="">Elige el trabajo</option>${jobs.map((j) => `<option value="${esc(j.id)}"${j.id === jid ? ' selected' : ''}>${esc(j.what)}</option>`).join('')}${edit ? '<option value="__new">Agregar otro trabajo…</option>' : ''}</select></div>` : ''}
    </div>
    <div class="msg" id="na-acc"><span></span></div>
    <div class="fields">
      <div class="field"><label for="na-pct">Cuánto va hecho (%)</label><input id="na-pct" class="mono" inputmode="decimal" maxlength="6" placeholder="Lo que viste en la obra" value="${esc(isNum(d.pct) ? String(d.pct) : '')}"${dis}></div>
      <div class="field"><label for="na-gross">Avance de esta quincena</label><input id="na-gross" class="mono" inputmode="decimal" maxlength="14" value="${esc(amountInput(d.gross))}"${dis}></div>
      <div class="field"><label for="na-ret">Se le retiene</label><input id="na-ret" class="mono" inputmode="decimal" maxlength="14" value="${esc(d.ret ? amountInput(d.ret) : '')}"${dis}${l ? ' data-own="1"' : ''}></div>
      <div class="field"><label for="na-method">Se le paga en</label><select id="na-method"${dis}>${NOM_METHODS.map(([k, t]) => `<option value="${k}"${(d.method || 'efectivo') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="field full"><label for="na-note">Nota</label><input id="na-note" maxlength="120" placeholder="Opcional" value="${esc(d.note || '')}"${dis}></div>
    </div>
    <div class="msg" id="na-res" aria-live="polite"><span></span></div>
    ${l && edit ? `<div><button type="button" class="btn danger sm" data-act="nom-line-del" data-n="${esc(nid)}" data-id="${esc(lineId)}">${ICON.trash} Quitar este avance</button></div>` : ''}
  </div>${edit ? `<div class="sheet-f"><button type="submit" class="btn primary block">${l ? 'Guardar' : 'Agregar a la nómina'}</button></div>` : ''}</form>`, { type: 'nomadv', id: lineId || 'nuevo', nid, line: lineId || '' });
  naRefresh();
}
function naDraft() { const val = (id) => ($(id) ? $(id).value.trim() : ''); return { wid: val('#na-wid'), job: val('#na-job'), pct: parseAmount(val('#na-pct')), gross: parseAmount(val('#na-gross')) || 0, ret: parseAmount(val('#na-ret')) || 0, method: val('#na-method') || 'efectivo', note: val('#na-note').slice(0, 120) }; }
// La cuenta del trabajo sin este avance, y cómo quedaría con él.
function naRefresh(auto) {
  const s = S.sheet;
  if (!s || s.type !== 'nomadv') return;
  const d = naDraft(), w = wById(d.wid), j = wJob(w, d.job), acc = $('#na-acc'), res = $('#na-res');
  if (auto && j && !$('#na-ret').dataset.own) { const r = j.retPct ? round2((d.gross * j.retPct) / 100) : 0; $('#na-ret').value = r ? amountInput(r) : ''; d.ret = r; }
  if (!j) { acc.innerHTML = `<span>${w ? 'Elige el trabajo para ver su cuenta.' : 'Elige el maestro para ver su cuenta.'}</span>`; res.hidden = true; return; }
  const a = jobAcc(w, j), mine = a.hist.find((h) => h.n.id === s.nid && s.line), was = round2(a.paid - (mine ? mine.gross : 0)), wasRet = round2(a.ret - (mine ? mine.ret : 0)), now = round2(was + d.gross);
  acc.innerHTML = `<span><b>${esc(j.what)}</b><br>${esc([isNum(j.agreed) ? `Acordado ${money(j.agreed)}` : 'Sin precio acordado', `pagado hasta ahora ${money(was)}`, isNum(j.agreed) ? `falta ${money(round2(j.agreed - was))}` : '', wasRet ? `retenido ${money(wasRet)}` : ''].filter(Boolean).join(' · '))}${wasRet > 0 && canEdit() && nomSt(nomOf(s.nid)) === 'armando' ? ` <button type="button" class="link" data-act="na-giveback" data-v="${wasRet}">Devolverle lo retenido</button>` : ''}</span>`;
  const bad = isNum(j.agreed) && now > j.agreed + 0.005 ? `Con este avance se le paga más de lo acordado: ${money(now)} de ${money(j.agreed)}.` : isNum(d.pct) && isNum(j.agreed) && j.agreed && now / j.agreed > d.pct / 100 + 0.005 ? `Con este avance va pagado el ${Math.round((now / j.agreed) * 100)} % y va hecho el ${fmtQty(d.pct)} %.` : '';
  res.hidden = !(d.gross || d.ret);
  res.classList.toggle('warn', !!bad); res.classList.toggle('ok', !bad);
  res.innerHTML = `<span>Se le entregan <b>${esc(money(round2(d.gross - d.ret)))}</b>${d.ret > 0 ? ` (${esc(money(d.gross))} menos ${esc(money(d.ret))} retenido)` : d.ret < 0 ? ` (incluye ${esc(money(-d.ret))} que se le había retenido)` : ''}.${bad ? ' ' + esc(bad) : ''}</span>`;
}
async function saveNomAdvance() {
  const s = S.sheet, d = naDraft(), w = wById(d.wid), j = wJob(w, d.job);
  if (!w) { toast('Elige el maestro.'); return; }
  if (!j) { toast('Elige el trabajo.'); return; }
  if (d.gross < 0) { toast('El avance no puede ser negativo.'); return; }
  if (isNum(d.pct) && (d.pct < 0 || d.pct > 100)) { toast('Lo hecho va de 0 a 100 %.'); return; }
  if (!(round2(d.gross - d.ret) > 0)) { toast(d.gross ? 'Lo retenido no puede ser igual o mayor que el avance.' : 'Escribe el avance de esta quincena.'); return; }
  if (!s.line && ((nomOf(s.nid) || {}).lines || []).some((l) => l.t === 'maestro' && l.wid === d.wid && l.job === d.job)) { toast(`${w.name} ya tiene un avance de ese trabajo en esta nómina: cámbialo.`); return; }
  if (await nomSaveLine(s.nid, { ...d, id: s.line || newKey(), t: 'maestro', name: w.name || '', at: new Date().toISOString(), who: whoAmI() }, s.line ? 'Avance guardado' : 'Avance agregado')) closeSheet();
}

/* ---------- nómina: ajuste y pago fijo ---------- */
function openNomAdjust(nid, lineId, pre = {}) {
  const n = nomOf(nid), l = lineId && n ? (n.lines || []).find((x) => x.id === lineId) : null;
  if (!n || (lineId && !l)) return;
  const edit = canEdit() && nomSt(n) === 'armando', dis = edit ? '' : ' disabled', sh = nomSheet(n), ids = new Set(), people = [];
  for (const w of [...(sh ? attSheetWorkers(sh) : []), ...kindPeople(n.projectId, 'maestro'), ...fixedPeople(n.projectId), ...attWorkersOf(n.projectId, true), ...(l && wById(l.wid) ? [wById(l.wid)] : [])]) if (!ids.has(w.id)) { ids.add(w.id); people.push(w); }
  const wid = (l && l.wid) || pre.wid || '', minus = l ? l.amount < 0 : true;
  openSheet(`<form id="nx-form" autocomplete="off">${sheetHead('Ajuste')}<div class="sheet-b">
    <div class="fields">
      <div class="field full"><label for="nx-wid">Persona</label><select id="nx-wid"${dis}><option value="">Elige la persona</option>${people.map((w) => `<option value="${esc(w.id)}"${w.id === wid ? ' selected' : ''}>${esc(w.name || '')}${w.role ? ` (${esc(w.role)})` : ''}</option>`).join('')}</select></div>
      <div class="field full"><div class="seg seg2" id="nx-sign" role="group" aria-label="Se suma o se descuenta">${segBtns('nx-sign', [['-', 'Se le descuenta'], ['+', 'Se le suma']], minus ? '-' : '+', dis)}</div></div>
      <div class="field full"><label for="nx-amount">Monto</label><input id="nx-amount" class="mono" inputmode="decimal" maxlength="12" value="${esc(l ? amountInput(Math.abs(l.amount)) : '')}"${dis}></div>
      <div class="field full"><label for="nx-why">Por qué</label><input id="nx-why" list="dl-nx-why" maxlength="120" placeholder="Ej.: adelanto que se le dio el 20 de diciembre" value="${esc(l ? l.why || '' : '')}"${dis}></div>
    </div>
    <p class="hint">Las compras no van aquí: van con su factura. Si alguien las pagó de su bolsillo, en Pagos sale «Por reponer».</p>
    ${l && edit ? `<div><button type="button" class="btn danger sm" data-act="nom-line-del" data-n="${esc(nid)}" data-id="${esc(lineId)}">${ICON.trash} Quitar este ajuste</button></div>` : ''}
  </div>${edit ? `<div class="sheet-f"><button type="submit" class="btn primary block">${l ? 'Guardar' : 'Agregar a la nómina'}</button></div>` : ''}</form>${nomDl('dl-nx-why', njPrev('why'))}`, { type: 'nomadj', id: lineId || 'nuevo', nid, line: lineId || '', sign: minus ? '-' : '+' });
}
async function saveNomAdjust() {
  const s = S.sheet, wid = $('#nx-wid').value, amt = parseAmount($('#nx-amount').value), why = $('#nx-why').value.trim().slice(0, 120);
  if (!wid) { toast('Elige la persona.'); return; }
  if (!(amt > 0)) { toast('Escribe el monto, sin signo.'); return; }
  if (!why) { toast('Escribe por qué.'); $('#nx-why').focus(); return; }
  if (await nomSaveLine(s.nid, { id: s.line || newKey(), t: 'ajuste', wid, name: (wById(wid) || {}).name || '', amount: round2(s.sign === '-' ? -amt : amt), why, at: new Date().toISOString(), who: whoAmI() }, s.line ? 'Ajuste guardado' : 'Ajuste agregado')) closeSheet();
}
function openNomFixed(nid, lineId) {
  const n = nomOf(nid), l = lineId && n ? (n.lines || []).find((x) => x.id === lineId) : null;
  if (!n || (lineId && !l)) return;
  const edit = canEdit() && nomSt(n) === 'armando', dis = edit ? '' : ' disabled', free = fixedPeople(n.projectId).filter((w) => w.fixed > 0 && !(n.lines || []).some((x) => x.t === 'fijo' && x.wid === w.id)), w0 = l ? wById(l.wid) : free[0];
  if (!l && !free.length) { openMaestro(null, { pid: n.projectId, kind: 'fijo', nid }); return; }
  openSheet(`<form id="nf-form" autocomplete="off">${sheetHead('Pago fijo')}<div class="sheet-b"><div class="fields">
      <div class="field full"><label for="nf-wid">Persona</label><select id="nf-wid"${l ? ' disabled' : dis}>${(l ? [w0 || { id: l.wid, name: l.name }] : free).map((w) => `<option value="${esc(w.id)}">${esc(w.name || '')}${fixedWhy(w) || w.role ? ` (${esc(fixedWhy(w) || w.role)})` : ''}</option>`).join('')}${l ? '' : '<option value="__new">Otra persona…</option>'}</select></div>
      <div class="field full"><label for="nf-amount">Pago de esta quincena</label><input id="nf-amount" class="mono" inputmode="decimal" maxlength="12" value="${esc(amountInput(l ? l.amount : w0 && w0.fixed))}"${dis}></div>
      <div class="field full"><label for="nf-note">Por qué</label><input id="nf-note" maxlength="120" placeholder="Ej.: sereno" value="${esc(l ? l.note || '' : fixedWhy(w0))}"${dis}></div>
    </div>${l && edit ? `<div><button type="button" class="btn danger sm" data-act="nom-line-del" data-n="${esc(nid)}" data-id="${esc(lineId)}">${ICON.trash} Quitar de esta nómina</button></div>` : ''}
  </div>${edit ? `<div class="sheet-f"><button type="submit" class="btn primary block">${l ? 'Guardar' : 'Agregar a la nómina'}</button></div>` : ''}</form>`, { type: 'nomfix', id: lineId || 'nuevo', nid, line: lineId || '' });
}
async function saveNomFixed() {
  const s = S.sheet, wid = $('#nf-wid').value, amt = parseAmount($('#nf-amount').value);
  if (!wid) return;
  if (!(amt > 0)) { toast('Escribe cuánto se le paga.'); return; }
  if (await nomSaveLine(s.nid, { id: s.line || 'fijo-' + wid, t: 'fijo', wid, name: (wById(wid) || {}).name || '', amount: round2(amt), note: $('#nf-note').value.trim().slice(0, 120), at: new Date().toISOString(), who: whoAmI() }, 'Pago fijo guardado')) closeSheet();
}
// Lo de los andamios: cuánto fue y quién lo paga. No es de una persona ni se firma: si ese dinero sale de aquí, no va en este cuadro.
function openNomAnd(nid, lineId) {
  const n = nomOf(nid), l = lineId && n ? (n.lines || []).find((x) => x.id === lineId) : null;
  if (!n || (lineId && !l)) return;
  const edit = canEdit() && nomSt(n) === 'armando', dis = edit ? '' : ' disabled', whats = uniqList([...njPrev('what', 'andamio'), 'Andamio de metal', 'Reparación de andamio']), payers = uniqList([...njPrev('payer', 'andamio'), 'El socio']);
  openSheet(`<form id="nd-form" autocomplete="off">${sheetHead('Andamios')}<div class="sheet-b">
    <p class="hint">Se pone para que lo sepa quien manda el dinero. No suma en el total de la nómina, y nadie firma por esto aquí.</p>
    <div class="fields">
      <div class="field full"><label for="nd-what">Qué es</label><input id="nd-what" list="dl-nd-what" maxlength="80" placeholder="Ej.: andamio de metal" value="${esc(l ? l.what || '' : '')}"${dis}></div>
      <div class="field"><label for="nd-amount">Monto</label><input id="nd-amount" class="mono" inputmode="decimal" maxlength="14" value="${esc(l ? amountInput(l.amount) : '')}"${dis}></div>
      <div class="field"><label for="nd-payer">Quién lo paga</label><input id="nd-payer" list="dl-nd-payer" maxlength="60" value="${esc(l ? l.payer || '' : payers[0])}"${dis}></div>
      <div class="field full"><label for="nd-note">Nota</label><input id="nd-note" maxlength="120" placeholder="Opcional. Ej.: alquiler de la quincena" value="${esc(l ? l.note || '' : '')}"${dis}></div>
    </div>
    <p class="hint">Si ese dinero se entrega con esta nómina, no va aquí: ponlo como <b>avance</b> a quien lo recibe, para que sume y firme.</p>
    ${l && edit ? `<div><button type="button" class="btn danger sm" data-act="nom-line-del" data-n="${esc(nid)}" data-id="${esc(lineId)}">${ICON.trash} Quitar de esta nómina</button></div>` : ''}
  </div>${edit ? `<div class="sheet-f"><button type="submit" class="btn primary block">${l ? 'Guardar' : 'Ponerlo en la nómina'}</button></div>` : ''}</form>${nomDl('dl-nd-what', whats)}${nomDl('dl-nd-payer', payers)}`, { type: 'nomand', id: lineId || 'nuevo', nid, line: lineId || '' });
}
async function saveNomAnd() {
  const s = S.sheet, val = (id, max) => $(id).value.trim().slice(0, max), what = val('#nd-what', 80), amt = parseAmount($('#nd-amount').value), payer = val('#nd-payer', 60);
  const need = [[!what, '#nd-what', 'Escribe qué es.'], [!(amt > 0), '#nd-amount', 'Escribe el monto.'], [!payer, '#nd-payer', 'Escribe quién lo paga.']].find((x) => x[0]);
  if (need) { toast(need[2]); $(need[1]).focus(); return; }
  if (await nomSaveLine(s.nid, { id: s.line || newKey(), t: 'andamio', what, amount: round2(amt), payer, note: val('#nd-note', 120), at: new Date().toISOString(), who: whoAmI() }, s.line ? 'Guardado' : 'Puesto en la nómina: no suma')) closeSheet();
}
function openNomLine(nid, id) {
  const l = ((nomOf(nid) || {}).lines || []).find((x) => x.id === id);
  if (l) ({ aparte: openNomJob, maestro: openNomAdvance, ajuste: openNomAdjust, fijo: openNomFixed, andamio: openNomAnd })[l.t](nid, id);
}

/* ---------- maestros y pagos fijos (gente que no va en el pase de lista) ---------- */
function openMaestros(pid) {
  const D = derive(), proj = D.projById.get(pid) || D.projById.get(S.nomProject) || D.projects.find((p) => S.workers.some((w) => w.projectId === p.id)) || D.projects[0];
  if (!proj) { toast('Primero agrega la obra en Proyectos.'); return; }
  const edit = canEdit(), ma = kindPeople(proj.id, 'maestro', true), fi = fixedPeople(proj.id, true);
  const row = (w, text, sub) => `<button type="button" class="nl${w.active === false ? ' off' : ''}" data-act="ma-open" data-id="${esc(w.id)}">${nomFace(w.id, w.name)}<span class="nl-mid"><span class="nl-top"><b>${esc(w.name || '')}</b><b class="nl-amt">${esc(text)}</b></span><span>${esc([w.role, w.active === false ? 'ya no trabaja aquí' : ''].filter(Boolean).join(' · '))}</span>${sub}</span></button>`;
  openSheet(`${sheetHead('Maestros y pagos fijos')}<div class="sheet-b">
    ${D.projects.length > 1 ? `<div class="field"><label for="ma-proj">Obra</label><select id="ma-proj">${D.projects.map((p) => `<option value="${esc(p.id)}"${p.id === proj.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : ''}
    <h3 class="h2">Maestros (cobran por avance)</h3>
    ${ma.length ? `<div class="nl-list">${ma.map((w) => { const js = w.jobs || [], left = js.reduce((t, j) => t + (jobAcc(w, j).left || 0), 0); return row(w, js.some((j) => isNum(j.agreed)) ? money(round2(left)) : '', js.length ? js.map((j) => `<small><b>${esc(j.what)}:</b> ${esc(jobAccLine(w, j))}</small>`).join('') : '<small>Sin trabajo anotado</small>'); }).join('')}</div><p class="usage">El monto de la derecha es lo que falta por pagarle de lo acordado.</p>` : '<p class="hint">Agrega a cada maestro con su trabajo y el precio que se acordó. En cada nómina pones el avance y la app lleva la cuenta.</p>'}
    ${edit ? `<div><button type="button" class="btn sm" data-act="ma-new" data-k="maestro" data-p="${esc(proj.id)}">${ICON.plus} Agregar maestro</button></div>` : ''}
    <h3 class="h2">Pago fijo por quincena</h3>
    ${fi.length ? `<div class="nl-list">${fi.map((w) => row(w, w.fixed > 0 ? money(w.fixed) : 'Falta', `<small>${esc(w.kind ? 'No va en el pase de lista' : ['Además de sus días', fixedWhy(w)].filter(Boolean).join(': '))}</small>`)).join('')}</div>` : '<p class="hint">Quien cobra lo mismo cada quincena además de sus días, o sin ir en el pase de lista. Por ejemplo, el sereno. Entra solo en cada nómina nueva.</p>'}
    ${edit ? `<div><button type="button" class="btn sm" data-act="ma-new" data-k="fijo" data-p="${esc(proj.id)}">${ICON.plus} Agregar pago fijo</button></div>` : ''}
  </div>`, { type: 'maestros', id: proj.id });
}
function openMaestro(id, pre = {}) {
  const w = id ? wById(id) : null;
  if (id && !w) return;
  // Alguien del pase de lista solo puede tener aquí su pago fijo (el nombre y los días se cambian en «Obreros»).
  const kind = w ? w.kind || 'fijo' : pre.kind || 'maestro', isM = kind === 'maestro', listed = !!w && !w.kind, pid = w ? w.projectId : pre.pid, edit = canEdit(), dis = edit ? '' : ' disabled';
  const jobHTML = (j, k) => { const a = w && j.id ? jobAcc(w, j) : null; return `<div class="card ma-job" data-job="${esc(j.id || '')}"><div class="fields">
      <div class="field full"><label for="mj-what-${k}">Trabajo</label><input id="mj-what-${k}" data-f="what" maxlength="80" placeholder="Ej.: varilla de todo el edificio" value="${esc(j.what || '')}"${dis}></div>
      <div class="field"><label for="mj-agreed-${k}">Precio acordado</label><input id="mj-agreed-${k}" data-f="agreed" class="mono" inputmode="decimal" maxlength="14" value="${esc(amountInput(j.agreed))}"${dis}></div>
      <div class="field"><label for="mj-before-${k}">Pagado antes de usar la app</label><input id="mj-before-${k}" data-f="before" class="mono" inputmode="decimal" maxlength="14" placeholder="0" value="${esc(j.before ? amountInput(j.before) : '')}"${dis}></div>
      <div class="field"><label for="mj-ret-${k}">Retención (%)</label><input id="mj-ret-${k}" data-f="retPct" class="mono" inputmode="decimal" maxlength="5" placeholder="Ej.: 10" value="${esc(j.retPct ? String(j.retPct) : '')}"${dis}></div>
    </div>${a ? `<p class="usage">${esc(jobAccLine(w, j))}</p>${a.hist.length ? `<details class="edit"><summary>Avances (${a.hist.length})</summary><div class="nd-list pad">${a.hist.map((h) => `<div class="nd"><span>${esc(nomNo(h.n))}<small class="att-sub">${esc([fmtDate(h.at), isNum(h.pct) ? `hecho ${fmtQty(h.pct)} %` : '', NOM_LABEL[nomSt(h.n)].toLowerCase()].filter(Boolean).join(' · '))}</small></span><span class="nd-v"><b>${esc(money(h.gross))}</b>${h.ret ? `<small>retenido ${esc(money(h.ret))}</small>` : ''}</span></div>`).join('')}</div></details>` : ''}` : ''}</div>`; };
  const cand = !w && !isM ? attWorkersOf(pid).filter((x) => !(x.fixed > 0)) : [];
  const jobs = w ? w.jobs || [] : [], rows = jobs.length || !isM ? jobs : [{}];
  openSheet(`<form id="ma-form" data-id="${esc(id || '')}" data-k="${kind}" data-p="${esc(pid || '')}" data-n="${esc(pre.nid || '')}" autocomplete="off">${sheetHead(w ? esc(w.name || '') : isM ? 'Agregar maestro' : 'Agregar pago fijo')}<div class="sheet-b">
    ${w ? `<div class="ma-top">${wAvatarHTML(w)}<span class="grow">${w.photoId ? 'Foto en su ficha' : 'Todavía no tiene foto'}</span><button type="button" class="btn sm" data-act="ma-photo" data-id="${esc(w.id)}">${w.photoId ? 'Ver su foto y video' : 'Ponerle la foto'}</button></div>` : ''}
    <div class="fields">
      ${cand.length ? `<div class="field full"><label for="ma-who">Quién</label><select id="ma-who"><option value="">Elige la persona</option>${cand.map((x) => `<option value="${esc(x.id)}">${esc(x.name || '')}${x.role ? ` (${esc(x.role)})` : ''}</option>`).join('')}<option value="__new">Otra persona (no va en el pase de lista)</option></select></div>` : ''}
      ${listed ? '' : `<div class="field full" id="ma-name-w"${cand.length ? ' hidden' : ''}><label for="ma-name">Nombre completo</label><input id="ma-name" maxlength="60" value="${esc(w ? w.name || '' : '')}"${dis}></div>`}
      <div class="field${isM ? ' full' : ''}"><label for="ma-role">${isM ? 'Oficio' : 'Por qué se le paga'}</label><input id="ma-role" list="dl-ma-role" maxlength="40" placeholder="${isM ? 'Ej.: varillero, electricista' : 'Ej.: sereno'}" value="${esc(w ? (isM ? w.role || '' : fixedWhy(w)) : '')}"${dis}></div>
      ${isM ? '' : `<div class="field"><label for="ma-fixed">Pago por quincena</label><input id="ma-fixed" class="mono" inputmode="decimal" maxlength="12" value="${esc(amountInput(w && w.fixed))}"${dis}></div>`}
    </div>
    ${isM ? `<h3 class="h2">${rows.length > 1 ? 'Sus trabajos' : 'Su trabajo'}</h3><p class="hint">Lo que se acordó con el maestro por el trabajo completo. La retención es lo que se le guarda hasta que quede terminado; si no se le retiene nada, déjala vacía.</p><div id="ma-jobs">${rows.map(jobHTML).join('')}</div>${edit && w ? `<div><button type="button" class="btn sm" data-act="ma-job-add">${ICON.plus} Otro trabajo</button></div>` : ''}` : ''}
    ${isM ? '' : `<p class="usage">${listed ? 'Va aparte de sus días, en su propia línea, y lo cobra todo junto con una sola firma.' : 'Entra solo en cada nómina nueva, en su propia línea.'}</p>`}
    ${w && (w.hist || []).length ? `<details class="edit hist" id="ma-hist"><summary>Cambios en lo acordado (${w.hist.length})</summary><ul class="hist-list">${[...w.hist].reverse().map((e) => `<li><span class="h-when">${esc(nomWhen(e.at))}</span><span class="h-what"><b>${esc(e.what)}</b>${e.by ? ` <small>${esc(e.by)}</small>` : ''}</span></li>`).join('')}</ul></details>` : ''}
    ${w && edit ? (listed ? `<div><button type="button" class="btn sm ghost" data-act="ma-nofix" data-id="${esc(w.id)}">Quitarle el pago fijo</button></div>` : `<div><button type="button" class="btn sm ghost" data-act="ma-toggle" data-id="${esc(w.id)}">${w.active === false ? 'Volvió a trabajar aquí' : 'Ya no trabaja aquí'}</button></div>`) : ''}
  </div>${edit ? '<div class="sheet-f"><button type="submit" class="btn primary block">Guardar</button></div>' : ''}</form>${nomDl('dl-ma-role', uniqList([...S.workers.map((x) => x.role), ...ROLES]))}`, { type: 'maestro', id: id || 'nuevo', back: pre.nid ? '' : 'lista' });
}
async function saveMaestro(f) {
  // «Quién»: alguien que ya está en el pase de lista, o una persona nueva.
  const who = $('#ma-who') ? $('#ma-who').value : '';
  if ($('#ma-who') && !who) { toast('Elige quién.'); $('#ma-who').focus(); return; }
  const id = f.dataset.id || (who && who !== '__new' ? who : ''), isM = f.dataset.k === 'maestro', old = id ? wById(id) : null, listed = !!old && !old.kind, role = $('#ma-role').value.trim().slice(0, 40), now = new Date().toISOString();
  const name = listed ? old.name || '' : $('#ma-name').value.trim().slice(0, 60);
  if (!name) { toast('Escribe el nombre.'); $('#ma-name').focus(); return; }
  if (!isM && !role) { toast('Escribe por qué se le paga (por ejemplo, sereno).'); $('#ma-role').focus(); return; }
  const data = listed ? { fixedFor: role } : isM ? { name, role } : { name, role, fixedFor: role }, notes = [];
  if (isM) {
    const jobs = [];
    for (const el of $$('#ma-jobs .ma-job')) {
      const g = (k) => el.querySelector(`[data-f="${k}"]`).value.trim(), jid = el.dataset.job, was = old && (old.jobs || []).find((j) => j.id === jid);
      if (!g('what') && !was) { if (g('agreed') || g('before')) { toast('Escribe cuál es el trabajo.'); return; } continue; }
      if (!g('what')) { if (!jobAcc(old, was).hist.length) { notes.push(`Quitó «${was.what}»`); continue; } toast('Ese trabajo ya tiene avances: no puede quedar sin nombre.'); return; }
      const num = (k) => (g(k) ? parseAmount(g(k)) : null), agreed = num('agreed'), before = num('before'), retPct = num('retPct');
      if ((g('agreed') && !(agreed > 0)) || (g('before') && !(before >= 0)) || (g('retPct') && !(retPct >= 0 && retPct < 100))) { toast('Revisa los números del trabajo.'); return; }
      const j = { ...(was || { id: newKey() + jobs.length, at: now, by: whoAmI() }), what: g('what').slice(0, 80), agreed: agreed == null ? null : round2(agreed), before: before == null ? 0 : round2(before), retPct: retPct == null ? 0 : retPct };
      if (was && (was.agreed ?? null) !== j.agreed) notes.push(`«${j.what}»: lo acordado pasó de ${isNum(was.agreed) ? money(was.agreed) : 'sin precio'} a ${isNum(j.agreed) ? money(j.agreed) : 'sin precio'}`);
      if (was && (was.before || 0) !== j.before) notes.push(`«${j.what}»: lo pagado antes de la app pasó de ${money(was.before || 0)} a ${money(j.before)}`);
      if (!was) notes.push(`«${j.what}»: acordado ${isNum(j.agreed) ? money(j.agreed) : 'sin precio'}`);
      jobs.push(j);
    }
    if (!old && !jobs.length) { toast('Escribe el trabajo que va a hacer.'); return; }
    data.jobs = jobs;
  } else {
    const fx = parseAmount($('#ma-fixed').value);
    if (!(fx > 0)) { toast('Escribe cuánto se le paga cada quincena.'); return; }
    data.fixed = round2(fx);
    if (!old || !(old.fixed > 0)) notes.push(`Pago fijo de ${money(data.fixed)} (${role})`);
    else if (old.fixed !== data.fixed) notes.push(`El pago fijo pasó de ${money(old.fixed)} a ${money(data.fixed)}`);
  }
  let hist = (old && old.hist) || [];
  for (const t of notes) hist = [...hist, histEntry(t)].slice(-100);
  data.hist = hist;
  const ref = id ? db.doc('workers/' + id) : db.collection('workers').doc(), nid = f.dataset.n;
  const full = { projectId: f.dataset.p, kind: f.dataset.k, pay: null, active: true, seq: S.workers.reduce((m, w) => Math.max(m, Number(w.seq) || 0), 0) + 1, createdAt: now, ...data };
  if (!(await write(() => (id ? ref.update(data) : ref.set(full)), f.dataset.id ? 'Guardado' : isM ? 'Maestro agregado' : 'Pago fijo agregado'))) return;
  // Se ve enseguida, sin esperar a que vuelva de la base.
  S.workers = id ? S.workers.map((w) => (w.id === id ? { ...w, ...data } : w)) : wById(ref.id) ? S.workers : [...S.workers, { ...full, id: ref.id }];
  if (nid && nomOf(nid)) { if (isM) openNomAdvance(nid, null, { wid: ref.id, job: data.jobs.length ? data.jobs[data.jobs.length - 1].id : '' }); else openNomFixed(nid, null); return; }
  setTimeout(() => openMaestros(f.dataset.p), 60);
}

/* ---------- nómina: una persona ---------- */
function openNomPerson(nid, wid) {
  const n = nomOf(nid);
  if (!n) return;
  const v = nomView(n), p = v.people.find((x) => x.wid === wid), mine = v.per.filter((e) => e.wid === wid), w = wById(wid), name = (p || mine[0] || w || {}).name || '';
  const arm = canEdit() && nomSt(n) === 'armando', total = round2(mine.reduce((t, e) => t + e.total, 0));
  const show = (m) => { const [e, q, s] = String(m || '').split('/'); return !e ? '' : e === 'x' ? 'x' : [ATT_SHOW[e], q ? ATT_SHOW[q] : '·', s ? ATT_SHOW[s] : '·'].join(' '); };
  const days = p ? `<div class="nd-days" role="list" aria-label="Los ${v.len} días">${p.v.map((x, k) => { const d = ymd(addDays(v.from, k)), c = nomCell(p, k); return `<div class="nd-day${x === null ? ' off' : c === 'x' ? ' abs' : isNum(c) ? '' : ' ap'}" role="listitem"><span>${DOW[d.getDay()]} ${d.getDate()}</span><b>${x === null ? '—' : isNum(c) ? fmtDays(c) : c}</b><small>${esc(show(p.m[k]))}</small></div>`; }).join('')}</div><p class="usage">Debajo de cada día, lo que se marcó: entrada, pase sorpresa y salida.${Object.keys(p.rep).length ? ' Ap = ese día va como trabajo aparte.' : ''}${nomAnd(p) ? ` En los andamios (And): ${esc(andTxt(p.and, v.from))}; eso lo paga el socio.` : ''}</p>` : '';
  const items = mine.map((e) => `${mine.length > 1 ? `<p class="usage"><b>${esc(NOM_METHODS.find((m) => m[0] === e.method)[1])}</b></p>` : ''}<div class="nd-list">${e.items.map((i) => `<div class="nd"><span>${esc(i.label)}</span><span class="nd-v"><b>${esc(money(i.amount))}</b></span></div>`).join('')}</div>`).join('');
  openSheet(`${sheetHead(esc(name))}<div class="sheet-b">
    <div class="ma-top">${w ? wAvatarHTML(w) : nomFace(wid, name)}<span class="grow">${esc([w && w.role, p && isNum(p.pay) ? `${money(p.pay)} por día` : ''].filter(Boolean).join(' · '))}</span></div>
    <div class="bigtotal"><span>${esc(nomNo(n))} · ${esc(nomPeriod(v))}</span><b>${esc(money(total))}</b></div>
    ${items || '<p class="hint">No tiene nada en esta nómina.</p>'}${days}
    ${arm ? `<div class="actions">${p ? `<button type="button" class="btn sm" data-act="nom-add-job" data-n="${esc(nid)}" data-w="${esc(wid)}">${ICON.plus} Trabajo aparte</button>` : ''}<button type="button" class="btn sm" data-act="nom-add-aj" data-n="${esc(nid)}" data-w="${esc(wid)}">${ICON.plus} Ajuste</button></div>` : ''}
  </div>`, { type: 'nomper', id: nid + wid });
}

/* ---------- firmar en la pantalla ---------- */
// Los trazos se guardan como puntos, no como foto: pesan poco y salen nítidos en el PDF.
let pad = null;
const PAD_MIN = 60; // lo mínimo que hay que trazar para que sea una firma y no un toque
const padHTML = (id, label) => `<div class="field"><span class="lb">${label}</span><canvas id="${id}" class="pad" role="img" aria-label="Cuadro para firmar con el dedo"></canvas><div class="pad-f"><span class="hint">Con el dedo, dentro del cuadro.</span><button type="button" class="link" data-act="pad-clear">Borrar y firmar otra vez</button></div></div>`;
function padMount(id, onChange) {
  const el = $('#' + id);
  pad = null;
  if (!el) return;
  const w = el.clientWidth || 320, h = el.clientHeight || 150, dpr = Math.min(3, window.devicePixelRatio || 1), g = el.getContext('2d');
  el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
  g.scale(dpr, dpr); g.lineWidth = 2.4; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#151C28';
  const me = pad = { el, g, w, h, strokes: [], len: 0, cur: null, onChange };
  const at = (e) => { const b = el.getBoundingClientRect(); return [Math.round(((e.clientX - b.left) * w) / b.width), Math.round(((e.clientY - b.top) * h) / b.height)]; };
  const line = (a, b) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
  el.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* sin captura */ } const p = at(e); me.cur = [p]; me.strokes.push(me.cur); line(p, [p[0] + 0.1, p[1]]); });
  el.addEventListener('pointermove', (e) => { if (!me.cur) return; const p = at(e), q = me.cur[me.cur.length - 1], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 2) return; me.cur.push(p); me.len += d; line(q, p); if (me.onChange) me.onChange(); });
  for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, () => { me.cur = null; });
}
function padClear() { if (!pad) return; pad.g.clearRect(0, 0, pad.w, pad.h); pad.strokes = []; pad.len = 0; pad.cur = null; if (pad.onChange) pad.onChange(); }
const padReady = () => !!pad && pad.len >= PAD_MIN;
const padData = () => (padReady() ? { w: pad.w, h: pad.h, d: pad.strokes.map((s) => 'M' + (s.length > 1 ? s : [s[0], [s[0][0] + 1, s[0][1]]]).map((p) => p.join(' ')).join('L')).join('') } : null);

/* ---------- nómina: aprobar con firma ---------- */
function openNomSign(nid) {
  const n = nomOf(nid);
  if (!n || nomSt(n) !== 'aprobar' || approvalOn()) return;
  const v = nomView(n), w = nomWarns(n, v), last = S.nominas.map((x) => x.approval).filter((a) => a && a.via === 'firma').sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  openSheet(`<form id="ns-form" autocomplete="off">${sheetHead('Aprobar la nómina')}<div class="sheet-b">
    <div class="bigtotal"><span>${esc(nomNo(n))} · ${esc(D_projName(n.projectId))} · ${esc(nomPeriod(v))}</span><b>${esc(money(v.totals.total))}</b><span>${esc(plural(uniqList(v.per.map((e) => e.wid)).length, 'persona', 'personas'))}</span>${andAsideHTML(v.totals)}</div>
    ${w.length ? `<div class="msg warn">${ICON.alert}<span>Hay ${plural(w.length, 'cosa', 'cosas')} para revisar en esta nómina. Míralas antes de firmar.</span></div>` : ''}
    <div class="field"><label for="ns-name">Nombre de quien la aprueba</label><input id="ns-name" maxlength="60" value="${esc(last ? last.name : '')}"></div>
    ${padHTML('ns-pad', 'Su firma')}
  </div><div class="sheet-f"><button type="submit" class="btn primary block" id="ns-go" disabled>Aprobar ${esc(money(v.totals.total))}</button></div></form>`, { type: 'nomsign', id: nid });
  padMount('ns-pad', () => { const b = $('#ns-go'); if (b) b.disabled = !padReady(); });
}
async function saveNomSign() {
  const nid = S.sheet.id, name = $('#ns-name').value.trim().slice(0, 60), sign = padData();
  if (!name) { toast('Escribe el nombre de quien la aprueba.'); $('#ns-name').focus(); return; }
  if (!sign) { toast('Falta la firma.'); return; }
  if (await nomApprove(nid, { via: 'firma', name, by: whoAmI(), sign })) { closeSheet(); window.scrollTo(0, 0); }
}

/* ---------- nómina: cobrar ---------- */
function openNomPay(nid, pk) {
  const n = nomOf(nid), v = n && n.frozen, e = v && v.per.find((x) => x.pk === pk);
  if (!e) return;
  const paid = nomPays(n), p = paid[pk], live = canEdit() && nomSt(n) === 'aprobada', w = wById(e.wid), cash = e.method === 'efectivo', left = v.per.filter((x) => !paid[x.pk]);
  const at = v.per.findIndex((x) => x.pk === pk), next = [...v.per.slice(at + 1), ...v.per.slice(0, at)].find((x) => !paid[x.pk]);
  const photo = w && w.photoId ? `<img class="wc-photo" src="${esc(assetUrl(w.photoId))}" alt="Foto de ${esc(e.name)}">` : `<div class="wc-photo none"><span>${esc(wInitials(e.name))}</span></div>`;
  const items = `<div class="nd-list">${e.items.map((i) => `<div class="nd"><span>${esc(i.label)}</span><span class="nd-v"><b>${esc(money(i.amount))}</b></span></div>`).join('')}</div>`;
  const other = `<details class="edit" id="np-other"${cash ? '' : ' open'}><summary>${cash ? 'No firma aquí' : 'Transferencia o cheque'}</summary><div class="np-other">
      ${cash ? `<div class="actions"><button type="button" class="btn" data-act="np-paper" data-n="${esc(nid)}" data-id="${esc(pk)}">Firmó en la hoja impresa</button><button type="button" class="btn danger" data-act="np-none" data-n="${esc(nid)}" data-id="${esc(pk)}">No cobró</button></div><p class="hint">Si no sabe firmar, que ponga su huella en la hoja impresa (sale en el PDF). Si no vino a cobrar, su dinero vuelve a la oficina y sale para agregarlo en la próxima nómina.</p>` : ''}
      <div class="fields"><div class="field"><label for="np-how">Se le pagó por</label><select id="np-how"><option value="transferencia"${e.method === 'cheque' ? '' : ' selected'}>Transferencia</option><option value="cheque"${e.method === 'cheque' ? ' selected' : ''}>Cheque</option></select></div><div class="field"><label for="np-ref">Número o referencia</label><input id="np-ref" class="mono" maxlength="40"></div></div>
      <div class="actions"><button type="button" class="btn${cash ? '' : ' primary'}" data-act="np-bank" data-n="${esc(nid)}" data-id="${esc(pk)}">Anotar el pago</button>${cash ? '' : `<button type="button" class="btn danger" data-act="np-none" data-n="${esc(nid)}" data-id="${esc(pk)}">No se le pagó</button>`}</div>
    </div></details>`;
  const done = p ? `<div class="msg ${p.how === 'nocobro' ? 'warn' : 'ok'}">${p.how === 'nocobro' ? ICON.alert : ICON.check}<span><b>${esc(NOM_HOW[p.how])}</b>${p.ref ? ` · ${esc(p.ref)}` : ''}<br>${esc(nomWhen(p.at))}${p.by ? ' · anotado por ' + esc(p.by) : ''}</span></div>${signHTML(p.sign, e.name)}${live ? `<div><button type="button" class="btn ghost sm" data-act="np-undo" data-n="${esc(nid)}" data-id="${esc(pk)}">Deshacer</button></div>` : ''}` : '';
  openSheet(`${sheetHead(esc(e.name))}<div class="sheet-b nompay">
    <div class="wc-media">${photo}</div>
    ${w && w.photoId ? '' : `<div class="msg warn">${ICON.alert}<span>No tiene foto en su ficha. Tómasela antes de pagarle, para saber quién cobró. <button type="button" class="link" data-act="np-photo" data-n="${esc(nid)}" data-id="${esc(pk)}">Ponerle la foto</button></span></div>`}
    <div class="bigtotal np-t"><span>${cash ? 'Se le entrega' : 'Se le paga'}</span><b>${esc(money(e.total))}</b></div>
    ${items}
    ${p ? done : !live ? '<p class="hint">Todavía no se puede pagar: falta que la aprueben.</p>' : (cash ? padHTML('np-pad', `Firma de ${esc(e.name)}`) : '') + other}
  </div>${p ? (live && next ? `<div class="sheet-f"><button type="button" class="btn primary block" data-act="nom-pay" data-n="${esc(nid)}" data-id="${esc(next.pk)}">Siguiente: ${esc(next.name)} ${ICON.right}</button></div>` : live && !left.length ? '<div class="sheet-f"><button type="button" class="btn primary block" data-act="sheet-close">Listo, todos anotados</button></div>' : '') : live && cash ? `<div class="sheet-f"><button type="button" class="btn primary block" id="np-go" data-act="np-sign" data-n="${esc(nid)}" data-id="${esc(pk)}" disabled>Recibió ${esc(money(e.total))} y firmó</button></div>` : ''}`, { type: 'nompay', id: nid + pk });
  if (!p && live && cash) padMount('np-pad', () => { const b = $('#np-go'); if (b) b.disabled = !padReady(); }); else pad = null;
}
// Anota el cobro y deja la hoja abierta con lo anotado y el botón para la siguiente persona.
async function nomPayDo(nid, pk, data) {
  if (!(await nomPay(nid, pk, data))) return;
  const show = (k) => { const has = nomPays(nomOf(nid))[pk]; if (!!has !== !!data && k < 20) { setTimeout(() => show(k + 1), 25); return; } if (S.sheet && S.sheet.type === 'nompay') openNomPay(nid, pk); };
  show(0);
}

/* ---------- nómina: el efectivo ---------- */
function openNomCash(nid) {
  const n = nomOf(nid);
  if (!n || !n.frozen || nomSt(n) !== 'aprobada') return;
  const v = n.frozen, k = n.cash || {}, c = nomCash(n, v), who = uniqList(S.nominas.flatMap((x) => (x.cash ? [x.cash.outBy, x.cash.backTo] : [])).concat([S.settings.preparedBy]));
  openSheet(`<form id="nc-form" autocomplete="off">${sheetHead('Efectivo de la nómina')}<div class="sheet-b">
    <h3 class="h2">Lo que salió</h3>
    <div class="fields"><div class="field"><label for="nc-out">Salió de la oficina</label><input id="nc-out" class="mono" inputmode="decimal" maxlength="14" value="${esc(amountInput(isNum(k.out) ? k.out : v.totals.cash))}"></div><div class="field"><label for="nc-outby">Quién lo llevó</label><input id="nc-outby" list="dl-nc" maxlength="60" value="${esc(k.outBy || '')}"></div></div>
    <p class="usage">En efectivo hay que pagar ${esc(money(v.totals.cash))}.</p>
    <h3 class="h2">Lo que volvió</h3>
    <div class="nd-list"><div class="nd"><span>Entregado con firma (${plural(Object.values(nomPays(n)).filter((p) => p.how === 'firma' || p.how === 'hoja').length, 'persona', 'personas')})</span><span class="nd-v"><b>${esc(money(c.given))}</b></span></div><div class="nd"><span>Tiene que volver</span><span class="nd-v"><b id="nc-due"></b></span></div></div>
    <div class="fields"><div class="field"><label for="nc-back">Volvió</label><input id="nc-back" class="mono" inputmode="decimal" maxlength="14" placeholder="Al terminar de pagar" value="${esc(isNum(k.back) ? amountInput(k.back) : '')}"></div><div class="field"><label for="nc-backto">Quién lo recibió</label><input id="nc-backto" list="dl-nc" maxlength="60" value="${esc(k.backTo || '')}"></div></div>
    <div class="msg" id="nc-res" aria-live="polite"><span></span></div>
    <div class="field" id="nc-note-w" hidden><label for="nc-note">Por qué no cuadra</label><textarea id="nc-note" rows="2" maxlength="200">${esc(k.note || '')}</textarea></div>
  </div><div class="sheet-f"><button type="submit" class="btn primary block">Guardar</button></div></form>${nomDl('dl-nc', who)}`, { type: 'nomcash', id: nid });
  ncRefresh();
}
function ncDraft() { const g = (id) => $(id).value.trim(), back = g('#nc-back'); return { out: parseAmount(g('#nc-out')), outBy: g('#nc-outby').slice(0, 60), back: back ? parseAmount(back) : null, backTo: g('#nc-backto').slice(0, 60), note: g('#nc-note').slice(0, 200) }; }
function ncRefresh() {
  const n = S.sheet && S.sheet.type === 'nomcash' ? nomOf(S.sheet.id) : null;
  if (!n) return;
  const d = ncDraft(), c = nomCash({ ...n, cash: d }, n.frozen), box = $('#nc-res');
  $('#nc-due').textContent = c.due === null ? '—' : money(c.due);
  $('#nc-note-w').hidden = !c.diff;
  box.hidden = c.diff === null;
  box.classList.toggle('warn', !!c.diff); box.classList.toggle('ok', c.diff === 0);
  box.innerHTML = c.diff === null ? '' : c.diff === 0 ? `<span>Cuadra.${c.done < c.all ? ` Ojo: ${c.all - c.done === 1 ? 'falta 1 persona' : `faltan ${c.all - c.done} personas`} por cobrar.` : ''}</span>` : `<span>${c.diff < 0 ? `<b>Faltan ${esc(money(-c.diff))}</b>` : `<b>Sobran ${esc(money(c.diff))}</b>`}: escribe por qué.</span>`;
}
async function saveNomCash() {
  const nid = S.sheet.id, d = ncDraft(), n = nomOf(nid);
  if (!(d.out >= 0) || d.out === null) { toast('Escribe cuánto efectivo salió.'); return; }
  if (!d.outBy) { toast('Escribe quién lo llevó.'); $('#nc-outby').focus(); return; }
  if (d.back !== null && !(d.back >= 0)) { toast('Escribe cuánto volvió (si no volvió nada, 0).'); return; }
  if (d.back !== null && !d.backTo) { toast('Escribe quién lo recibió.'); $('#nc-backto').focus(); return; }
  const c = nomCash({ ...n, cash: d }, n.frozen);
  if (c.diff && !d.note) { toast('Escribe por qué no cuadra.'); $('#nc-note').focus(); return; }
  if (!c.diff) d.note = '';
  if (await nomWrite(nid, ['aprobada'], () => ({ cash: { ...d, at: new Date().toISOString() } }), `Efectivo: salió ${money(d.out)} (${d.outBy})${d.back !== null ? `, volvió ${money(d.back)} (${d.backTo})` : ''}${c.diff ? `, ${c.diff < 0 ? 'faltan' : 'sobran'} ${money(Math.abs(c.diff))}: ${d.note}` : ''}`, 'Guardado')) closeSheet();
}

/* ---------- nómina: la hoja firmada en papel ---------- */
async function attachNomSigned(id, file) {
  const n = nomOf(id);
  if (!n) return;
  toast('Guardando la hoja firmada…');
  try {
    const isPdf = String(file.type || '').toLowerCase() === 'application/pdf' || /\.pdf$/i.test(String(file.name || ''));
    let blob, thumb = null;
    if (isPdf) {
      const bytes = await file.arrayBuffer(), r = await inspectPdf(bytes).catch((e) => { console.warn('miniatura', e); return null; });
      if (r && r.creator === PDF_CREATOR) throw new UserError('Ese es el PDF que hizo la app, sin firmar. Adjunta la foto o el escaneo de la hoja ya firmada.');
      blob = new Blob([bytes], { type: 'application/pdf' }); thumb = r && r.thumb;
    } else blob = (await prepImage(file)).blob;
    const up = await assets.upload(blob, { type: isPdf ? 'application/pdf' : 'image/jpeg' });
    const th = thumb ? await assets.upload(thumb, { type: 'image/jpeg' }).catch(() => null) : null, old = [n.signedFileId, n.signedThumbId].filter(Boolean);
    if (await nomWrite(id, ['aprobada'], () => ({ signedFileId: up.id, signedFileType: isPdf ? 'application/pdf' : 'image/jpeg', signedThumbId: th ? th.id : null, signedAt: new Date().toISOString() }), old.length ? 'Cambió la hoja firmada' : 'Adjuntó la hoja firmada', 'Hoja firmada guardada')) { for (const a of old) await assets.delete(a).catch(() => {}); }
    else for (const a of [up.id, th && th.id].filter(Boolean)) await assets.delete(a).catch(() => {});
  } catch (e) { console.error(e); toast(e instanceof UserError ? e.message : 'No se pudo guardar la hoja firmada. Intenta de nuevo.'); }
}

/* ---------- nómina: en el pase de lista y en «Para hacer» ---------- */
// Los trabajos aparte de un día, para anotar en la visita si se vieron antes de empezar y terminados. También los que llegaron
// tarde y van en la nómina siguiente.
function attJobsHTML(sh, k, edit) {
  const own = nomOfSheet(sh.id), st = own ? nomSt(own) : 'armando', day = attDate(sh, k), after = nominasOf(sh.projectId).filter((n) => String(nomFrom(n)) >= sh.start), got = new Set(), list = [];
  for (const n of after) { const left = nomLeftCalc(n); for (const l of [...nomView(n).lines, ...left]) if (l.t === 'aparte' && l.day <= day && lineEnd(l) >= day && !got.has(l.id)) { got.add(l.id); list.push({ n, l, left: left.includes(l) }); } }
  const rows = list.map(({ n, l, left }) => { const s = nomSeen(n, l.id), b = (kk) => `<div class="sb">${seenBlock(kk, s[kk], { n: n.id, id: l.id, sm: true, can: edit && nomSt(n) !== 'cerrada' })}</div>`; return `<div class="aj"><button type="button" class="aj-t" data-act="nom-line" data-n="${esc(n.id)}" data-id="${esc(l.id)}"><b>${esc(l.name)}</b><span>${esc(nomJobText(l))}</span><small>${esc([NOM_TIME[l.time], l.err ? 'falta corregir: ' + l.err : money(l.amount), left ? 'para la próxima nómina' : n !== own ? 'va en la ' + nomNo(n) : ''].filter(Boolean).join(' · '))}</small></button><div class="aj-b">${b('start')}${b('end')}</div></div>`; }).join('');
  // Con la nómina ya cerrada, un trabajo de estos días se pone directamente en la siguiente, si ya se está armando.
  const to = st !== 'cerrada' ? own : after.find((n) => { const x = nomSt(n) === 'armando' && nomSheet(n); return !!x && (prevSheet(x) || {}).id === sh.id; });
  const add = edit && (st !== 'cerrada' || to) ? `<button type="button" class="btn sm" data-act="att-job" data-n="${esc(to ? to.id : '')}" data-id="${esc(sh.id)}" data-d="${day}">${ICON.plus} Trabajo aparte de este día</button>` : '';
  return rows || add ? `<div class="att-jobs">${rows ? `<h3 class="h2">Trabajos aparte de este día</h3>${rows}` : ''}${add ? `<div>${add}</div>` : ''}</div>` : '';
}
function attNomHTML(sh, edit) {
  const n = nomOfSheet(sh.id);
  if (n) { const v = nomView(n); return `<div class="card nom-make"><span class="grow"><b>${esc(nomNo(n))}</b><small>${esc([NOM_LABEL[nomSt(n)], money(v.totals.total)].join(' · '))}${nomSt(n) !== 'armando' ? '. Lo que cambies aquí ya no la cambia: la diferencia sale en la próxima.' : ''}</small></span><button type="button" class="btn sm" data-act="nom-open" data-id="${esc(n.id)}">Ver la nómina</button></div>`; }
  if (!edit || !sheetMarked(sh)) return '';
  const over = todayISO() >= attEnd(sh);
  return `<div class="card nom-make"><span class="grow"><b>Nómina de esta quincena</b><small>${over ? 'La quincena ya terminó: con estos días se hace la nómina.' : `Termina el ${esc(nomDay(attEnd(sh)))}. Los trabajos aparte se pueden ir anotando desde ahora.`}</small></span><button type="button" class="btn sm${over ? ' primary' : ''}" data-act="nom-new" data-id="${esc(sh.id)}">Hacer la nómina</button></div>`;
}
function nomTodoRows(row, b) {
  const out = [], today = todayISO(), go = (n, label, cls = '') => b('nom-open', label, ` data-id="${esc(n.id)}"`, cls), name = (n) => `<b>${esc(nomNo(n))}</b> de ${esc(D_projName(n.projectId))}`;
  for (const sh of sheetsNoNom().filter((a) => nomRecent(a) && attEnd(a) <= today)) out.push(row('!', `Hacer la nómina de ${esc(D_projName(sh.projectId))}: la quincena ${attEnd(sh) === today ? 'termina hoy' : `terminó el ${esc(nomDay(attEnd(sh)))}`}`, b('nom-new', 'Hacer', ` data-id="${esc(sh.id)}"`, ' primary'), 'now'));
  for (const n of S.nominas) {
    const st = nomSt(n);
    if (st === 'aprobar') out.push(approvalOn() && amOwner() ? row('!', `${name(n)} espera tu aprobación · <b class="mono">${esc(money(nomView(n).totals.total))}</b>`, go(n, 'Ver', ' primary'), 'now') : row('!', `${name(n)}: falta que la aprueben`, go(n, 'Ver'), 'warn'));
    else if (st === 'aprobada') { const v = nomView(n), c = nomCash(n, v); out.push(c.done < c.all ? row(c.all - c.done, `${name(n)}: ${c.all - c.done === 1 ? 'falta 1 persona' : `faltan ${c.all - c.done} personas`} por cobrar`, go(n, 'Pagar', ' primary'), 'now') : row('!', `${name(n)}: ya cobraron todos, falta cerrarla`, go(n, 'Cerrar'), 'warn')); }
    else if (st === 'armando' && n.returnNote) out.push(row('!', `${name(n)}: la devolvieron para corregir`, go(n, 'Ver', ' primary'), 'now'));
  }
  // Los trabajos aparte de ayer para atrás que nadie ha visto terminados.
  const un = S.nominas.filter((n) => nomSt(n) !== 'cerrada').flatMap((n) => [...nomUnseen(n, nomView(n)), ...nomLeftCalc(n).filter((l) => l.t === 'aparte' && !nomSeen(n, l.id).end)].filter((l) => lineEnd(l) <= today).map((l) => ({ n, l })));
  if (un.length) out.push(row(un.length, `${un.length === 1 ? 'trabajo aparte que nadie ha visto terminado' : 'trabajos aparte que nadie ha visto terminados'}: ${esc(listY(un.map((x) => `${x.l.name}, ${x.l.what}`), 2))}`, b('nom-line', 'Ver', ` data-n="${esc(un[0].n.id)}" data-id="${esc(un[0].l.id)}"`), 'warn'));
  return out;
}

/* ---------- nómina: botones ---------- */
let nomSignedFor = null;
function nomClick(a, t) {
  const id = t.dataset.id, nid = t.dataset.n || S.nominaId || '', n = nid ? nomOf(nid) : null;
  switch (a) {
    case 'nom-open': goNomina(id); break;
    case 'nom-proj': S.nomProject = t.dataset.p; renderAll(); break;
    case 'nom-new': openNomNew(id); break;
    case 'nom-num': if (n) openNomNumber(n); break;
    case 'nom-att': if (n) { closeSheet(); S.tab = 'asistencia'; S.attProject = n.projectId; S.attSheet = n.sheetId; const sh = nomSheet(n); if (sh) S.attDay = attTodayIdx(sh); renderAll(); window.scrollTo(0, 0); } break;
    case 'nom-workers': if (n) { S.attProject = n.projectId; openWorkers(); } break;
    case 'nom-line': openNomLine(nid, id); break;
    case 'nom-person': openNomPerson(nid, id); break;
    case 'nom-add-job': openNomJob(nid, null, { wid: t.dataset.w || '' }); break;
    case 'nom-add-ma': openNomAdvance(nid, null); break;
    case 'nom-add-fijo': openNomFixed(nid, null); break;
    case 'nom-add-aj': openNomAdjust(nid, null, { wid: t.dataset.w || '' }); break;
    case 'nom-add-and': openNomAnd(nid, null); break;
    case 'nom-line-del':
      // Dos toques, para no quitarla por accidente.
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = '¿Quitar? Toca otra vez'; break; }
      { const dead = seenFiles(((n && n.lines) || []).find((l) => l.id === id)); nomDropLine(nid, id).then((ok) => { if (ok) { closeSheet(); dropSeen(dead, nid); } }); } break;
    case 'nom-pend': t.disabled = true; nomAddPending(nid, id).finally(() => { if (t.isConnected) t.disabled = false; }); break;
    case 'nom-skip': if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = '¿No va? Toca otra vez'; break; } t.disabled = true; nomSkip(nid, id); break;
    case 'nom-unskip': t.disabled = true; nomSkip(nid, id, true); break;
    case 'nom-send': t.disabled = true; nomSend(nid).finally(() => { if (t.isConnected) t.disabled = false; }); break;
    case 'nom-reopen': nomReopen(nid); break;
    case 'nom-approve': if (amOwner()) nomApprove(nid, { via: 'cuenta', name: RT.sync.status().email, by: whoAmI() }); break;
    case 'nom-sign': openNomSign(nid); break;
    case 'nom-return': { S.nomRet = { id: nid, note: (S.nomRet && S.nomRet.id === nid && S.nomRet.note) || '' }; const b = $('#nom-ret-box'); if (b) { b.hidden = false; $('#nom-ret-note').focus(); } break; }
    case 'nom-return-no': S.nomRet = null; if (document.activeElement) document.activeElement.blur(); $('#nom-ret-box').hidden = true; break;
    case 'nom-return-yes': { const note = $('#nom-ret-note').value.trim().slice(0, 300); if (!note) { toast('Escribe qué hay que corregir.'); break; } if (approvalOn() && !amOwner()) break; S.nomRet = null; if (document.activeElement) document.activeElement.blur(); nomReopen(nid, note); break; }
    case 'nom-pay': openNomPay(nid, id); break;
    case 'np-photo': { const e = n && n.frozen && n.frozen.per.find((x) => x.pk === id); if (e) openWorkerCard(e.wid, { act: 'nom-pay', n: nid, id, label: 'Volver al cobro' }); break; }
    case 'ma-photo': openWorkerCard(id, { act: 'ma-open', id, label: 'Volver a su trabajo' }); break;
    case 'np-sign': { const sign = padData(); if (!sign) { toast('Falta la firma.'); break; } t.disabled = true; nomPayDo(nid, id, { how: 'firma', sign }).finally(() => { if (t.isConnected) t.disabled = false; }); break; }
    case 'np-paper': nomPayDo(nid, id, { how: 'hoja' }); break;
    case 'np-none': if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = '¿Seguro? Toca otra vez'; break; } nomPayDo(nid, id, { how: 'nocobro' }); break;
    case 'np-bank': { const ref = $('#np-ref').value.trim().slice(0, 40); if (!ref) { toast('Escribe el número de la transferencia o del cheque.'); $('#np-ref').focus(); break; } nomPayDo(nid, id, { how: $('#np-how').value, ref }); break; }
    case 'np-undo': if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = '¿Deshacer? Toca otra vez'; break; } nomPayDo(nid, id, null); break;
    case 'pad-clear': padClear(); break;
    case 'nom-cash': openNomCash(nid); break;
    case 'nom-signed': nomSignedFor = nid; $('#signed-input').click(); break;
    case 'nom-signed-view': if (n && n.signedFileId) showFile({ title: nomNo(n) + ', hoja firmada', fileId: n.signedFileId, fileType: n.signedFileType }); break;
    case 'nom-close': S.nomClose = nid; renderAll(); break;
    case 'nom-close-no': S.nomClose = ''; renderAll(); break;
    case 'nom-close-yes': t.disabled = true; nomClose(nid).then((ok) => { S.nomClose = ''; if (ok) window.scrollTo(0, 0); renderAll(); }); break;
    case 'nom-del': S.nomDel = true; renderAll(); break;
    case 'nom-del-no': S.nomDel = false; renderAll(); break;
    case 'nom-del-yes': deleteNomina(nid); break;
    case 'nom-pdf': nomExport(nid, 'pdf'); break;
    case 'nom-xlsx': nomExport(nid, 'xlsx'); break;
    case 'nj-time': S.sheet.time = t.dataset.v; njRefresh(); break;
    case 'nj-way': S.sheet.way = t.dataset.v; njRefresh(); break;
    case 'nj-more': $('#nj-to-w').hidden = false; $('#nj-more-w').remove(); $('#nj-day-l').textContent = 'Desde el'; $('#nj-to').focus(); break;
    case 'seen': seenToggle(t); break;
    case 'seen-photo': seenFor = { n: nid, id, k: t.dataset.k }; $('#seen-input').click(); break;
    case 'seen-view': { const l = n && (n.lines || []).find((x) => x.id === id), k = t.dataset.k, s = l && nomSeen(n, id)[k]; if (s && s.photoId) showFile({ title: `${(wById(l.wid) || l).name || ''}, ${l.what || ''} (${SEEN[k].tag.toLowerCase()})`, fileId: s.photoId, fileType: 'image/jpeg' }); break; }
    case 'nx-sign': S.sheet.sign = t.dataset.v; for (const b of $$('#nx-sign button')) b.setAttribute('aria-pressed', String(b === t)); break;
    case 'na-giveback': { const g = $('#na-gross'), r = $('#na-ret'); if (!g.value.trim()) g.value = '0'; r.value = amountInput(-Number(t.dataset.v)); r.dataset.own = '1'; naRefresh(); break; }
    case 'att-job': openNomJob(t.dataset.n || '', null, { sheetId: id, day: t.dataset.d }); break;
    case 'ma-list': closeSheet(); openMaestros(n ? n.projectId : ''); break;
    case 'ma-new': openMaestro(null, { pid: t.dataset.p, kind: t.dataset.k }); break;
    case 'ma-open': openMaestro(id); break;
    case 'ma-nofix': { const w = wById(id); if (w) write(() => db.doc('workers/' + id).update({ fixed: null, hist: [...(w.hist || []), histEntry(`Se le quitó el pago fijo (${money(w.fixed)}${w.fixedFor ? ', ' + w.fixedFor : ''})`)].slice(-100) }), 'Ya no tiene pago fijo').then((ok) => { if (ok) setTimeout(() => openMaestros(w.projectId), 60); }); break; }
    case 'ma-toggle': { const w = wById(id); if (w) write(() => db.doc('workers/' + id).update({ active: w.active === false }), w.active === false ? 'Volvió a la lista' : 'Ya no sale para las nóminas nuevas').then((ok) => { if (ok) setTimeout(() => openMaestros(w.projectId), 60); }); break; }
    case 'ma-job-add': { const box = $('#ma-jobs'), k = box.children.length, c = box.firstElementChild ? box.firstElementChild.cloneNode(true) : null; if (!c) { openMaestro($('#ma-form').dataset.id); break; } c.dataset.job = ''; for (const x of $$('details, .usage', c)) x.remove(); for (const f of $$('.field', c)) { const i = f.querySelector('input'), l = f.querySelector('label'); i.value = ''; i.id = i.id.replace(/\d+$/, k); l.htmlFor = i.id; } box.appendChild(c); c.querySelector('input').focus(); break; }
    default: return false;
  }
  return true;
}
function nomInput(t) {
  if (t.id === 'nom-ret-note' && S.nomRet) S.nomRet.note = t.value;
  const ty = S.sheet && S.sheet.type;
  if (ty === 'nomjob' && t.closest('#nj-form')) njRefresh();
  else if (ty === 'nomadv' && t.closest('#na-form')) { if (t.id === 'na-ret') t.dataset.own = '1'; naRefresh(t.id === 'na-gross'); }
  else if (ty === 'nomcash' && t.closest('#nc-form')) ncRefresh();
}
function nomChange(t) {
  if (t.id === 'na-wid' || t.id === 'na-job') {
    const s = S.sheet, wid = $('#na-wid').value, job = $('#na-job') ? $('#na-job').value : '';
    if (wid === '__new') { openMaestro(null, { pid: (nomOf(s.nid) || {}).projectId, kind: 'maestro', nid: s.nid }); return; }
    if (job === '__new') { openMaestro(wid, { nid: s.nid }); return; }
    if (!s.line && t.id === 'na-wid') { openNomAdvance(s.nid, null, { wid }); return; }
    naRefresh(true);
  } else if (t.id === 'nf-wid') {
    if (t.value === '__new') { const n = nomOf(S.sheet.nid); openMaestro(null, { pid: n && n.projectId, kind: 'fijo', nid: S.sheet.nid }); return; }
    const w = wById(t.value); if (w) { $('#nf-amount').value = amountInput(w.fixed); $('#nf-note').value = fixedWhy(w); }
  } else if (t.id === 'ma-who') { $('#ma-name-w').hidden = t.value !== '__new'; if (t.value === '__new') $('#ma-name').focus(); else if (t.value) $('#ma-role').focus(); } else if (t.id === 'ma-proj') openMaestros(t.value);
  else if (['nj-wid', 'nj-day', 'nj-to', 'nj-rep'].includes(t.id)) njRefresh();
}
// Un formulario a la vez: si se toca «Guardar» dos veces seguidas, no se guarda dos veces.
let nomBusy = false;
async function nomSubmit(f) { if (nomBusy) return; nomBusy = true; try { await NOM_FORMS[f.id](f); } finally { nomBusy = false; } }
// Al salir de una nómina (otra pestaña o «atrás») se cierra lo que quedó a medio preguntar.
const nomLeave = () => { S.nominaId = null; S.nomDel = false; S.nomRet = null; S.nomClose = ''; };
const NOM_FORMS = { 'nn-form': saveNomNumber, 'nj-form': saveNomJob, 'na-form': saveNomAdvance, 'nx-form': saveNomAdjust, 'nf-form': saveNomFixed, 'nd-form': saveNomAnd, 'ma-form': saveMaestro, 'ns-form': saveNomSign, 'nc-form': saveNomCash };

/* ---------- nómina: PDF y Excel ---------- */
const seenBy = (s) => `${fmtDayMon(localDay(new Date(s.at)))} ${timeFmt.format(new Date(s.at))}${s.by ? ` (${String(s.by).split(' · ')[0].split('@')[0]})` : ''}${s.photoId ? ', con foto' : ''}`;
const nomSeenText = (n, l) => { const s = nomSeen(n, l.id); return [s.start ? 'Antes: ' + seenBy(s.start) : '', s.end ? 'Terminado: ' + seenBy(s.end) : ''].filter(Boolean).join('. ') || 'Nadie lo ha visto'; };
const nomMethod = (m) => (NOM_METHODS.find((x) => x[0] === (m || 'efectivo')) || NOM_METHODS[0])[1];
// Lo que se ve en cada día: 1, 0.5, x (no vino), Ap (ese día va como trabajo aparte), And (estuvo en los andamios, que los paga
// el socio) o nada si no se marcó.
const nomCell = (p, k) => { const x = p.v[k], r = p.rep[k] || 0; return x === null || x === undefined ? '' : !x ? ((p.and || {})[k] !== undefined ? 'And' : 'x') : r >= x ? 'Ap' : round2(x - r); };
const pctOf = (a, b) => (isNum(b) && b ? `${Math.round((a / b) * 100)} %` : '');
// El PDF con todo: la tabla de los días, los trabajos aparte, los maestros, lo que cambió, lo que hay que revisar y la
// aprobación. Después de aprobada sale además la hoja de cobro, con el espacio para la firma o la huella de cada persona.
async function nomPdf(n) {
  const { PDFDocument, StandardFonts, rgb } = await pdflib();
  const out = await PDFDocument.create(), font = await out.embedFont(StandardFonts.Helvetica), bold = await out.embedFont(StandardFonts.HelveticaBold);
  const v = nomView(n), st = nomSt(n), A = v.totals, set = S.settings || {}, proj = D_projName(n.projectId), pays = nomPays(n), cash = nomCash(n, v), prev = nomPrev(n, v), ap = n.approval, period = nomPeriod(v);
  out.setTitle(pdfSafe(`${nomNo(n)} - ${proj}`));
  out.setCreator(PDF_CREATOR);
  const W = 792, H = 612, M = 28, XR = W - M, ink = rgb(0.08, 0.11, 0.16), grey = rgb(0.38, 0.42, 0.48), rule = rgb(0.76, 0.79, 0.83), band = rgb(0.92, 0.93, 0.95), navy = rgb(0.137, 0.255, 0.353), red = rgb(0.71, 0.14, 0.09), green = rgb(0.09, 0.4, 0.24);
  const logo = await docLogo(out);
  let pg = null, y = 0;
  const safe = (s) => pdfSafe(String(s ?? '').replace(/→/g, 'a')), wid = (s, size, f) => f.widthOfTextAtSize(safe(s), size);
  const T = (s, x, yy, size = 7.5, f = font, color = ink) => pg.drawText(safe(s), { x, y: yy, size, font: f, color });
  const Rt = (s, xr, yy, size = 7.5, f = font, color = ink) => T(s, xr - wid(s, size, f), yy, size, f, color);
  const Ct = (s, cx, yy, size = 7.5, f = font, color = ink) => T(s, cx - wid(s, size, f) / 2, yy, size, f, color);
  const line = (x1, x2, yy, th = 0.4, color = rule) => pg.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: th, color });
  const fit = (s, f, size, w) => { let t = safe(s); if (f.widthOfTextAtSize(t, size) <= w) return t; while (t.length > 1 && f.widthOfTextAtSize(t + '…', size) > w) t = t.slice(0, -1); return t + '…'; };
  const newPage = () => {
    pg = out.addPage([W, H]); y = H - M;
    if (out.getPageCount() === 1) { y = drawLetterhead(pg, { st: set, font, bold, rgb, logo, x: M, xr: XR, y, title: nomNo(n).toUpperCase(), sub: period }) - 8; return; }
    T(`${nomNo(n)}  ·  ${proj}`, M, y - 8, 9, bold, navy); Rt(period, XR, y - 8, 9, font, grey); line(M, XR, y - 14, 0.9, navy); y -= 24;
  };
  const room = (h) => { if (y - h >= M + 2) return false; newPage(); return true; };
  const title = (s, amt, need = 48) => { room(need); T(s, M, y - 12, 10.5, bold, navy); if (amt) Rt(amt, XR, y - 12, 10.5, bold); y -= 18; };
  // Una tabla que pasa sola de página y repite su encabezado. cols: [título, ancho, 'r' | 'c' | ''].
  const table = (cols, rows, o = {}) => {
    const x0 = o.x || M, xs = [], size = 7.5, lh = 9.2;
    let x = x0;
    for (const k of cols) { xs.push(x); x += k[1]; }
    const put = (s, j, yy, f, color, sz = size) => { const w = cols[j][1]; if (cols[j][2] === 'r') Rt(s, xs[j] + w - 3, yy, sz, f, color); else if (cols[j][2] === 'c') Ct(s, xs[j] + w / 2, yy, sz, f, color); else T(s, xs[j] + 3, yy, sz, f, color); };
    const hd = () => { pg.drawRectangle({ x: x0, y: y - 14, width: x - x0, height: 14, color: band }); cols.forEach((k, j) => put(fit(k[0], bold, 7, k[1] - 4), j, y - 10, bold, grey, 7)); y -= 14; };
    room(14 + (o.rowH || 14)); hd();
    for (const r of rows) {
      const tot = r.total, cells = (r.cells || r).map((s, j) => { const f = tot || (o.bold || []).includes(j) ? bold : font, w = cols[j][1] - 5; return { f, ls: cols[j][2] ? [fit(s, f, size, w)] : wrapText(safe(s), f, size, w).slice(0, 6) }; });
      const h = Math.max(tot ? 16 : o.rowH || 14, Math.max(1, ...cells.map((q) => q.ls.length)) * lh + 5);
      if (room(h)) hd();
      if (tot) pg.drawRectangle({ x: x0, y: y - h, width: x - x0, height: h, color: band });
      cells.forEach((q, j) => q.ls.forEach((s, i) => put(s, j, y - 10 - i * lh, q.f, r.red && r.red.includes(j) ? red : ink)));
      if (r.draw) r.draw(xs, y, h);
      y -= h;
      line(x0, x, y);
    }
  };
  // La firma (trazos) dentro de una caja, recortada a lo que se escribió.
  const sign = (s, x, yTop, bw, bh) => {
    if (!signOk(s)) return;
    const q = s.d.match(/-?\d+(\.\d+)?/g).map(Number), px = q.filter((_, i) => i % 2 === 0), py = q.filter((_, i) => i % 2 === 1), x0 = Math.min(...px), y0 = Math.min(...py), w = Math.max(8, Math.max(...px) - x0), h = Math.max(8, Math.max(...py) - y0), k = Math.min(bw / w, bh / h, 0.6);
    pg.drawSvgPath(s.d, { x: x + (bw - w * k) / 2 - x0 * k, y: yTop - (bh - h * k) / 2 + y0 * k, scale: k, borderColor: navy, borderWidth: 1 / k });
  };

  newPage();
  const word = montoEnLetras(A.total), okd = st === 'aprobada' || st === 'cerrada';
  T(fit(proj, bold, 16, 400), M, y - 18, 16, bold); Rt(money(A.total), XR, y - 18, 18, bold);
  const state = okd ? `Aprobada por ${ap ? ap.name : ''} el ${nomWhen(ap && ap.at)}${ap && ap.via === 'cuenta' ? ', desde su cuenta' : ', con su firma'}` : st === 'aprobar' ? 'TODAVÍA NO ESTÁ APROBADA: no se paga con esta hoja.' : 'BORRADOR: todavía no está aprobada, no se paga con esta hoja.';
  T(fit(state, okd ? font : bold, 8.5, 430), M, y - 32, 8.5, okd ? font : bold, okd ? green : red);
  if (st === 'cerrada') T(`Cerrada el ${nomWhen(n.closedAt)}`, M, y - 43, 8.5, font, green);
  if (word) Rt(fit('Son: ' + word, font, 7.5, 300), XR, y - 30, 7.5, font, grey);
  Rt([`Efectivo ${money(A.cash)}`, A.other ? `transferencia o cheque ${money(A.other)}` : '', plural(uniqList(v.per.map((e) => e.wid)).length, 'persona', 'personas')].filter(Boolean).join('  ·  '), XR, y - 40, 7.5, font, grey);
  if (andAside(A)) { Rt(andAside(A), XR, y - 50, 7.5, bold); y -= 8; }
  y -= 52;

  // Los días de cada persona, como en el pase de lista.
  const an = andPeople(v);
  if (v.people.length) {
    title('Personas del pase de lista', money(A.dias), 70);
    const ks = Array.from({ length: v.len }, (_, k) => k), dw = (736 - 16 - 116 - 66 - 32 - 58 - 64) / v.len;
    const cols = [['No.', 16, 'c'], ['Persona', 116, ''], ['Función', 66, ''], ...ks.map((k) => { const d = ymd(addDays(v.from, k)); return [`${DOW[d.getDay()]} ${d.getDate()}${v.half.includes(k) ? ' ½' : ''}`, dw, 'c']; }), ['Días', 32, 'r'], ['Por día', 58, 'r'], ['Total', 64, 'r']];
    const rows = v.people.map((p, i) => ({ cells: [i + 1, p.name, p.role, ...ks.map((k) => { const x = nomCell(p, k); return isNum(x) ? fmtDays(x) : x; }), fmtDays(p.days), isNum(p.pay) ? money(p.pay) : 'Falta', money(p.amount)], red: ks.filter((k) => nomCell(p, k) === 'x').map((k) => k + 3) }));
    rows.push({ total: true, cells: ['', 'Total', '', ...ks.map(() => ''), fmtDays(A.days), '', money(A.dias)] });
    table(cols, rows, { bold: [1, cols.length - 1] });
    y -= 10;
    T(`Los días salen del pase de lista. x = no vino${v.people.some((p) => Object.keys(p.rep).length) ? ' · Ap = ese día se paga como trabajo aparte' : ''}${an.length ? ' · And = estuvo en los andamios' : ''}${v.half.length ? ' · ½ = ese día se trabajó medio día' : ''} · en blanco = no se marcó.`, M, y, 7, font, grey);
    y -= 8;
  }
  const of = (t) => v.lines.filter((l) => l.t === t), bad = (l) => (l.err ? 'FALTA: ' + l.err : '');
  if (of('aparte').length) {
    title('Trabajos aparte', money(A.aparte));
    table([['Persona', 88, ''], ['Cuándo', 76, ''], ['Qué hizo', 108, ''], ['Lugar exacto', 98, ''], ['Cuánto', 56, ''], ['Lo autorizó', 62, ''], ['Quién lo fue a ver', 92, ''], ['Cómo se paga', 96, ''], ['Monto', 60, 'r']],
      of('aparte').map((l) => [l.name, `${nomDates(l)}${l.late ? ' (quincena anterior)' : ''}, ${NOM_TIME[l.time] || ''}`, l.what, l.place, l.qty || 'Sin anotar', l.by, nomSeenText(n, l), bad(l) || nomLineHow(l), money(l.amount)]), { bold: [0, 8] });
    y -= 6;
  }
  if (of('maestro').length) {
    title('Maestros', money(A.maestro));
    table([['Maestro', 88, ''], ['Trabajo', 112, ''], ['Acordado', 68, 'r'], ['Pagado antes', 68, 'r'], ['Este avance', 66, 'r'], ['Retenido', 60, 'r'], ['Se le entrega', 66, 'r'], ['Pagado', 42, 'r'], ['Hecho', 38, 'r'], ['Falta', 68, 'r'], ['Pago', 60, '']],
      of('maestro').map((l) => { const a = l.acc || {}; return [l.name, l.what || bad(l), isNum(a.agreed) ? money(a.agreed) : 'Sin precio', money(a.was || 0), money(l.gross), l.ret ? money(l.ret) : '', money(l.amount), pctOf(a.paid || 0, a.agreed), isNum(a.pct) ? `${fmtQty(a.pct)} %` : '', isNum(a.agreed) ? money(round2(a.agreed - a.paid)) : '', nomMethod(l.method)]; }), { bold: [0, 6] });
    y -= 6;
  }
  if (of('fijo').length) { title('Pagos fijos', money(A.fijo)); table([['Persona', 170, ''], ['Por qué', 476, ''], ['Monto', 90, 'r']], of('fijo').map((l) => [l.name, l.note || l.role || '', money(l.amount)]), { bold: [0, 2] }); y -= 6; }
  if (of('ajuste').length) { title('Ajustes', money(A.ajuste)); table([['Persona', 170, ''], ['Por qué', 476, ''], ['Monto', 90, 'r']], of('ajuste').map((l) => [l.name, l.why, money(l.amount)]), { bold: [0, 2] }); y -= 6; }
  // Los andamios, después de todo lo que suma.
  if (an.length || of('andamio').length) {
    title('Andamios: los paga el socio, no suman en esta nómina', andSum(A), 60);
    T('Se ponen para que lo sepa quien manda el dinero, y para que el socio pague con esta lista.', M, y - 5.5, 7.5, font, grey); y -= 12;
    if (of('andamio').length) { table([['Qué es', 190, ''], ['Quién lo paga', 130, ''], ['Nota', 326, ''], ['Monto', 90, 'r']], of('andamio').map((l) => [l.name, l.payer || 'El socio', bad(l) || l.note || '', money(l.amount)]), { bold: [0, 3] }); y -= 6; }
    if (an.length) { table([['Quién estuvo', 170, ''], ['Función', 110, ''], ['Qué días', 366, ''], ['Días', 90, 'r']], an.map((p) => [p.name, p.role, andTxt(p.and, v.from), fmtDays(nomAnd(p))]), { bold: [0, 3] }); y -= 6; }
  }

  // De qué se compone (izquierda) y qué cambió desde la anterior (derecha).
  const parts = [['Días del pase de lista', A.dias], ['Trabajos aparte', A.aparte], ['Pagos fijos', A.fijo], ['Avances a maestros', A.maestro], ['Ajustes', A.ajuste]].filter((r, k) => !k || r[1]), diff = prev ? nomDiff(v, prev) : null;
  const notes = diff ? diff.notes.flatMap(([k, t]) => wrapText(safe(`${k}: ${t}`), font, 7.5, 420)) : [];
  const out2 = andSum(A) ? [['Andamios (no suman)', A.andPay ? money(A.andPay) : nomDays(A.and)]] : [];
  room(24 + 14 * Math.max(parts.length + 2 + out2.length, diff ? diff.rows.length + 1 : 2) + notes.length * 9.5);
  const y0 = y;
  T('De qué se compone', M, y - 12, 10.5, bold, navy); y -= 18;
  table([['Concepto', 190, ''], ['Monto', 90, 'r']], [...parts.map(([k, x]) => [k, money(x)]), { total: true, cells: ['Total', money(A.total)] }, ...out2]);
  const yl = y;
  y = y0;
  T(prev ? `Qué cambió desde la ${nomNo(prev)}` : 'Qué cambió desde la anterior', 336, y - 12, 10.5, bold, navy); y -= 18;
  if (diff) {
    const f = (x, k) => (k === 'm' ? money(x) : fmtDays(x));
    table([['', 150, ''], ['Antes', 86, 'r'], ['Ahora', 86, 'r'], ['Diferencia', 106, 'r']], diff.rows.map(([l, a, b, k]) => { const d = round2(b - a); return [l, f(a, k), f(b, k), d ? `${d > 0 ? '+' : '-'}${f(Math.abs(d), k)}${a ? ` (${d > 0 ? '+' : '-'}${Math.abs(Math.round((d / Math.abs(a)) * 100))} %)` : ''}` : 'Igual']; }), { x: 336, bold: [3] });
    notes.forEach((s) => { y -= 9.5; T(s, 339, y, 7.5); });
  } else { T('Es la primera nómina de esta obra en la app: no hay otra para comparar.', 336, y - 8, 7.5, font, grey); y -= 12; }
  y = Math.min(yl, y) - 6;

  const warns = nomWarns(n, v);
  if (warns.length) {
    title(`Para revisar (${warns.length})`, '', 34);
    for (const x of warns) wrapText(safe(x.text), font, 8, 716).forEach((s, i) => { room(11); if (!i) T('•', M + 4, y - 8, 8, bold, red); T(s, M + 14, y - 8, 8); y -= 10.5; });
    y -= 4;
  }
  // Quién la preparó, quién la aprobó y quién entregó el dinero.
  room(92);
  y -= 50;
  const sig = [['Preparó', set.preparedBy || '', '', null], ['Aprobó', ap ? ap.name : '', ap ? `${nomWhen(ap.at)}${ap.via === 'cuenta' ? ', desde su cuenta' : ''}` : '', ap && ap.sign], ['Entregó el dinero', (n.cash && n.cash.outBy) || '', '', null]], sw = 210;
  sig.forEach(([l, name, sub, s], j) => { const x = M + j * (sw + 53); sign(s, x, y + 44, sw, 40); line(x, x + sw, y, 0.8, ink); T(l, x, y - 10, 7.5, bold, grey); T(fit(name, font, 8, sw - 80), x + wid(l, 7.5, bold) + 6, y - 10, 8); if (sub) T(fit(sub, font, 7, sw), x, y - 19, 7, font, grey); });
  y -= 30;
  if (n.hash) T(`Código de control: ${n.hash}. Es el mismo que sale en la app: si no coincide, esta no es la nómina que se aprobó.`, M, y, 7.5, font, grey);

  if (okd) {
    newPage();
    T('Hoja de cobro', M, y - 14, 15, bold); Rt(`${money(A.total)} en ${plural(v.per.length, 'cobro', 'cobros')}`, XR, y - 12, 9, font, grey);
    y -= 22;
    T('Cada persona revisa su monto y firma, o pone su huella, al recibir el dinero. Nadie firma por otra persona.', M, y - 6, 8, font, grey); y -= 14;
    const cols = [['No.', 20, 'c'], ['Persona', 128, ''], ['Función', 76, ''], ['Por qué', 214, ''], ['Monto', 76, 'r'], ['Pago', 62, ''], ['Firma o huella', 160, '']];
    const cut = (e) => { const t = e.items.map((i) => `${i.label}: ${money(i.amount)}`); return e.items.length === 1 ? e.items[0].label : t.length > 4 ? [...t.slice(0, 3), `y ${t.length - 3} más: ${money(round2(e.items.slice(3).reduce((s, i) => s + i.amount, 0)))}`].join('; ') : t.join('; '); };
    const rows = v.per.map((e, i) => { const p = pays[e.pk]; return { cells: [i + 1, e.name, e.role, cut(e), money(e.total), nomMethod(p && (p.how === 'transferencia' || p.how === 'cheque') ? p.how : e.method), ''], draw: (xs, yy, h) => { const x = xs[6]; pg.drawLine({ start: { x, y: yy }, end: { x, y: yy - h }, thickness: 0.4, color: rule }); if (!p) return; if (p.how === 'firma') { sign(p.sign, x + 6, yy - 3, 106, h - 6); const at = new Date(p.at); T(fmtDayMon(localDay(at)), x + 118, yy - h + 12, 6, font, grey); T(timeFmt.format(at), x + 118, yy - h + 5, 6, font, grey); } else if (p.how === 'hoja') T(`Firmó en la hoja de papel · ${nomWhen(p.at).replace(/ de \d{4}/, '')}`, x + 6, yy - h + 5, 6, font, grey); else if (p.how === 'nocobro') T('NO COBRÓ', x + 6, yy - h / 2 - 3, 9, bold, red); else if (p.ref) T(fit(`${NOM_HOW[p.how]}: ${p.ref}`, font, 7.5, 150), x + 6, yy - h / 2 - 3, 7.5); } }; });
    rows.push({ total: true, cells: ['', 'Total', '', '', money(A.total), '', ''] });
    table(cols, rows, { rowH: 36, bold: [1, 4] });
    const k = n.cash || {};
    room(96);
    y -= 14;
    if (cash.out !== null) { T([`Salió en efectivo ${money(cash.out)}${k.outBy ? ` (${k.outBy})` : ''}`, `entregado con firma ${money(cash.given)}`, cash.back !== null ? `volvió ${money(cash.back)}${k.backTo ? ` (${k.backTo})` : ''}` : '', cash.diff ? `${cash.diff < 0 ? 'faltan' : 'sobran'} ${money(Math.abs(cash.diff))}: ${k.note || ''}` : cash.diff === 0 ? 'cuadra' : ''].filter(Boolean).join('  ·  '), M, y, 8, bold, cash.diff ? red : ink); y -= 6; }
    y -= 44;
    [['Entregó el dinero', k.outBy || ''], ['Recibió lo que volvió', k.backTo || '']].forEach(([l, name], j) => { const x = M + j * 263; line(x, x + 210, y, 0.8, ink); T(l, x, y - 10, 7.5, bold, grey); T(fit(name, font, 8, 110), x + wid(l, 7.5, bold) + 6, y - 10, 8); });
  }
  // Las fotos de las visitas: antes y después de cada trabajo aparte, dos trabajos por fila.
  const shots = of('aparte').map((l) => ({ l, s: nomSeen(n, l.id) })).filter((q) => ['start', 'end'].some((k) => q.s[k] && q.s[k].photoId));
  if (shots.length) {
    const cw = 360, iw = 174, ih = 131, bh = ih + 50;
    const pic = async (id) => { try { return await out.embedJpg(await (await canvasToJpeg(scaledCanvas(await loadImage(await getBlob(id)), 900), 0.72)).arrayBuffer()); } catch (e) { console.warn('foto', e); return null; } };
    newPage();
    T('Fotos de los trabajos aparte', M, y - 14, 15, bold); y -= 28;
    for (let i = 0; i < shots.length; i++) {
      if (i && i % 2 === 0) y -= bh;
      if (i % 2 === 0) room(bh);
      const { l, s } = shots[i], x0 = M + (i % 2) * (cw + 16);
      T(fit(`${l.name}: ${l.what || ''}`, bold, 8.5, cw), x0, y - 8, 8.5, bold);
      T(fit([l.place, l.qty, nomDates(l), money(l.amount)].filter(Boolean).join(' · '), font, 7.5, cw), x0, y - 18, 7.5, font, grey);
      for (const [j, k] of ['start', 'end'].entries()) {
        const q = s[k], x = x0 + j * (iw + 12), yt = y - 24, img = q && q.photoId ? await pic(q.photoId) : null;
        pg.drawRectangle({ x, y: yt - ih, width: iw, height: ih, color: band, borderColor: rule, borderWidth: 0.5 });
        if (img) { const z = Math.min(iw / img.width, ih / img.height); pg.drawImage(img, { x: x + (iw - img.width * z) / 2, y: yt - ih + (ih - img.height * z) / 2, width: img.width * z, height: img.height * z }); }
        else Ct(q && q.photoId ? 'La foto no está en este aparato' : 'Sin foto', x + iw / 2, yt - ih / 2 - 3, 7.5, font, grey);
        T(fit(`${SEEN[k].tag}: ${q ? seenBy(q).replace(', con foto', '') : 'nadie lo vio'}`, font, 7, iw), x, yt - ih - 9, 7, font, grey);
      }
    }
  }
  // La hoja que se firmó en papel va al final, si es de esta aprobación.
  const paper = [];
  if (n.signedFileId && ap && String(n.signedAt || '') >= String(ap.at || '')) {
    try {
      const buf = await (await getBlob(n.signedFileId)).arrayBuffer();
      if (n.signedFileType === 'application/pdf') { const src = await PDFDocument.load(buf, { ignoreEncryption: true }); for (const p of await out.copyPages(src, src.getPageIndices())) paper.push(out.addPage(p)); }
      else {
        const img = isPng(buf) ? await out.embedPng(buf) : await out.embedJpg(buf), bw = W - 2 * M;
        newPage(); T('La hoja firmada en papel', M, y - 14, 15, bold); Rt(`Adjunta desde el ${nomWhen(n.signedAt)}`, XR, y - 12, 9, font, grey); y -= 26;
        const bh = y - M - 4, z = Math.min(bw / img.width, bh / img.height);
        pg.drawImage(img, { x: M + (bw - img.width * z) / 2, y: y - img.height * z, width: img.width * z, height: img.height * z });
      }
    } catch (e) { console.warn('hoja firmada', e); newPage(); T('La hoja firmada en papel', M, y - 14, 15, bold); T('No está en este aparato. Se ve desde el que la adjuntó o con internet.', M, y - 30, 8, font, grey); }
  }
  stampPages(out, font, rgb, `${nomNo(n)} · ${proj}${n.hash ? ' · Código ' + n.hash : ''}`, { x: M, y: 12, own: new Set(out.getPages().filter((p) => !paper.includes(p))) });
  return out.save();
}
function nomWorkbook(n) {
  const { XS, sheetXml, buildXlsx, excelDate } = FILES, v = nomView(n), A = v.totals, set = S.settings || {}, proj = D_projName(n.projectId), pays = nomPays(n), st = nomSt(n);
  const h = (arr, r) => arr.map((s, k) => ({ v: s, s: s === 'No.' ? XS.headC : r.includes(k) ? XS.headR : r.includes(k - 1) ? XS.headInd : XS.head })), m = (x) => ({ v: isNum(x) ? x : '', s: XS.money }), d = (iso) => ({ v: excelDate(iso), s: XS.date });
  // Las filas con textos largos: bajan de línea en vez de salir cortados, y lo demás queda arriba, a la par. Lo que va
  // después de un monto se separa un poco.
  const long = (row) => row.map((c, k) => ({ ...c, s: c.s === XS.money ? XS.moneyT : c.s === XS.date ? XS.dateT : c.s === XS.warn ? XS.wrapWarn : isNum(c.v) ? (k ? XS.numT : XS.centerT) : k && row[k - 1].s === XS.money ? XS.wrapInd : XS.wrap }));
  const top = (sub) => [[{ v: set.company || 'Nómina', s: XS.title }], [{ v: `${nomNo(n)} · ${proj} · ${nomPeriod(v)}`, s: XS.bold }], [{ v: [sub, NOM_LABEL[st], n.approval ? `aprobada por ${n.approval.name} el ${nomWhen(n.approval.at)}` : '', n.hash ? 'código de control ' + n.hash : '', 'generado el ' + fmtDate(todayISO())].filter(Boolean).join(' · '), s: XS.muted }], []];
  const footer = `&L${(set.company || 'Nómina').replace(/&/g, '&&')}&C${`${nomNo(n)} · ${proj}`.replace(/&/g, '&&')}&RPágina &P de &N`, sheets = [], add = (name, rows, widths, o = {}) => sheets.push({ name, xml: sheetXml(rows, { widths, freeze: 5, landscape: true, fitWidth: 1, footer, ...o }) });
  const ks = Array.from({ length: v.len }, (_, k) => k), of = (t) => v.lines.filter((l) => l.t === t), blank = (c) => Array.from({ length: c }, () => ({ v: '', s: XS.totBlank }));
  const g = top('Personas del pase de lista');
  g.push(h(['No.', 'Persona', 'Función', ...ks.map((k) => { const x = ymd(addDays(v.from, k)); return `${DOW[x.getDay()]} ${x.getDate()}/${x.getMonth() + 1}${v.half.includes(k) ? ' ½' : ''}`; }), 'Días', 'Pago por día', 'Total'], [v.len + 3, v.len + 4, v.len + 5]).map((x, j) => (j > 2 && j < v.len + 3 ? { ...x, s: XS.headC } : x)));
  v.people.forEach((p, i) => g.push([{ v: i + 1, s: XS.center }, { v: p.name }, { v: p.role }, ...ks.map((k) => { const x = nomCell(p, k); return { v: x, s: x === 'x' ? XS.warnC : XS.center }; }), { v: p.days }, m(p.pay), m(p.amount)]));
  g.push([{ v: '', s: XS.totBlank }, { v: 'Total', s: XS.totLabel }, ...blank(v.len + 1), { v: A.days, s: XS.totLabel }, ...blank(1), { v: A.dias, s: XS.totMoney }], []);
  g.push([{ v: '' }, { v: 'De qué se compone', s: XS.bold }]);
  for (const [k, x] of [['Días del pase de lista', A.dias], ['Trabajos aparte', A.aparte], ['Pagos fijos', A.fijo], ['Avances a maestros', A.maestro], ['Ajustes', A.ajuste]]) g.push([{ v: '' }, { v: k }, m(x)]);
  g.push([{ v: '', s: XS.totBlank }, { v: 'Total de la nómina', s: XS.totLabel }, { v: A.total, s: XS.totMoney }]);
  if (A.andPay) g.push([{ v: '' }, { v: 'Andamios (no suman)' }, m(A.andPay)]);
  if (A.and) g.push([{ v: '' }, { v: 'Días en los andamios' }, { v: A.and }]);
  g.push([]);
  g.push([{ v: '' }, { v: `Los días salen del pase de lista. x = no vino · Ap = ese día se paga como trabajo aparte · And = estuvo en los andamios, lo paga el socio${v.half.length ? ' · ½ = medio día' : ''}.`, s: XS.muted }]);
  add('Nómina', g, [5, 26, 16, ...ks.map(() => 8.5), 8, 14, 15], { selected: true });
  const an = andPeople(v);
  if (of('aparte').length) add('Trabajos aparte', [...top('Trabajos aparte'), h(['Persona', 'Desde', 'Hasta', 'Cuándo', 'Qué hizo', 'Lugar exacto', 'Cuánto', 'Lo autorizó', 'Cómo se paga', 'Lo vieron antes', 'Lo vieron terminado', 'Monto'], [11]), ...of('aparte').map((l) => { const s = nomSeen(n, l.id); return long([{ v: l.name }, d(l.day), d(l.to > l.day ? l.to : l.day), { v: (NOM_TIME[l.time] || '') + (l.late ? ', quincena anterior' : '') }, { v: l.what || '' }, { v: l.place || '' }, { v: l.qty || '' }, { v: l.by || '' }, l.err ? { v: 'Falta: ' + l.err, s: XS.warn } : { v: nomLineHow(l) }, { v: s.start ? seenBy(s.start) : 'No' }, { v: s.end ? seenBy(s.end) : 'No' }, m(l.amount)]); }), [{ v: 'Total', s: XS.totLabel }, ...blank(10), { v: A.aparte, s: XS.totMoney }]], [24, 12, 12, 18, 28, 26, 16, 18, 40, 24, 24, 15]);
  if (of('maestro').length) add('Maestros', [...top('Avances a maestros'), h(['Maestro', 'Oficio', 'Trabajo', 'Acordado', 'Pagado antes', 'Este avance', 'Retenido', 'Se le entrega', 'Pagado en total', '% pagado', '% hecho', 'Falta', 'Forma de pago'], [3, 4, 5, 6, 7, 8, 9, 10, 11]), ...of('maestro').map((l) => { const a = l.acc || {}; return long([{ v: l.name }, { v: l.role }, { v: l.what || '' }, m(a.agreed), m(a.was), m(l.gross), m(l.ret), m(l.amount), m(a.paid), { v: isNum(a.agreed) && a.agreed ? Math.round((a.paid / a.agreed) * 100) : '' }, { v: isNum(a.pct) ? a.pct : '' }, m(isNum(a.agreed) ? round2(a.agreed - a.paid) : null), { v: nomMethod(l.method) }]); }), [{ v: 'Total', s: XS.totLabel }, ...blank(6), { v: A.maestro, s: XS.totMoney }, ...blank(5)]], [24, 16, 30, 15, 15, 15, 14, 15, 15, 10, 10, 15, 15]);
  const rest = [...of('fijo'), ...of('ajuste')];
  if (rest.length) add('Fijos y ajustes', [...top('Pagos fijos y ajustes'), h(['Persona', 'Qué es', 'Motivo o nota', 'Monto'], [3]), ...rest.map((l) => long([{ v: l.name }, { v: l.t === 'fijo' ? 'Pago fijo' : 'Ajuste' }, { v: (l.t === 'fijo' ? l.note || l.role : l.why) || '' }, m(l.amount)])), [{ v: 'Total', s: XS.totLabel }, ...blank(2), { v: round2(A.fijo + A.ajuste), s: XS.totMoney }]], [26, 14, 60, 15]);
  // Los andamios, en su hoja: cuánto fue, y quién estuvo.
  const ls = of('andamio'), andMts = ls.length ? [h(['Qué es', 'Quién lo paga', 'Monto', 'Nota'], [2]), ...ls.map((l) => long([{ v: l.name }, { v: l.payer || 'El socio' }, m(l.amount), l.err ? { v: 'Falta: ' + l.err, s: XS.warn } : { v: l.note || '' }])), [{ v: 'Total, no suma en la nómina', s: XS.totLabel }, ...blank(1), { v: A.andPay, s: XS.totMoney }, ...blank(1)]] : [];
  const andDays = an.length ? [h(['Quién estuvo', 'Función', 'Días', 'Qué días'], [2]), ...an.map((p) => long([{ v: p.name }, { v: p.role }, { v: nomAnd(p) }, { v: andTxt(p.and, v.from) }]).map((c, k) => (k === 3 ? { ...c, s: XS.wrapInd } : c))), [{ v: 'Total de días', s: XS.totLabel }, ...blank(1), { v: A.and, s: XS.totLabel }, ...blank(1)]] : [];
  if (ls.length || an.length) add('Andamios', [...top('Andamios: los paga el socio, no suman en esta nómina'), ...andMts, ...(ls.length && an.length ? [[]] : []), ...andDays], [30, 22, 16, 84]);
  const c = nomCash(n, v), k = n.cash || {}, caja = c.out === null ? [] : [[], [{ v: '' }, { v: 'Efectivo', s: XS.bold }], [{ v: '' }, { v: 'Salió de la oficina' }, { v: k.outBy || '' }, { v: '' }, m(c.out)], [{ v: '' }, { v: 'Se entregó con firma' }, { v: '' }, { v: '' }, m(c.given)], ...(c.back === null ? [] : [[{ v: '' }, { v: 'Volvió' }, { v: k.backTo || '' }, { v: '' }, m(c.back)], [{ v: '' }, { v: !c.diff ? 'Cuadra' : c.diff < 0 ? 'Falta' : 'Sobra', ...(c.diff ? { s: XS.warn } : {}) }, { v: '' }, { v: k.note || '' }, m(Math.abs(c.diff || 0))]])];
  add('Cobros', [...top('Cobros'), h(['No.', 'Persona', 'Función', 'Por qué', 'Monto', 'Pago', 'Cómo quedó', 'Fecha y hora', 'Referencia', 'Lo anotó'], [4]), ...v.per.map((e, i) => { const p = pays[e.pk]; return long([{ v: i + 1, s: XS.int }, { v: e.name }, { v: e.role }, { v: e.items.map((x) => `${x.label}: ${money(x.amount)}`).join('; ') }, m(e.total), { v: nomMethod(e.method) }, p ? { v: NOM_HOW[p.how], ...(p.how === 'nocobro' ? { s: XS.warn } : {}) } : { v: 'Falta' }, { v: p ? nomWhen(p.at) : '' }, { v: (p && p.ref) || '' }, { v: (p && p.by) || '' }]); }), [{ v: '', s: XS.totBlank }, { v: 'Total', s: XS.totLabel }, ...blank(2), { v: A.total, s: XS.totMoney }, ...blank(5)], ...caja], [5, 26, 16, 60, 15, 14, 18, 24, 18, 30]);
  return buildXlsx(sheets, { title: `${nomNo(n)} - ${proj}`, creator: set.preparedBy || PDF_CREATOR, names: [] });
}
async function nomExport(id, kind) {
  await flushAtt();
  const n = nomOf(id);
  if (!n) return;
  const v = nomView(n), name = `${nomSt(n) === 'armando' ? 'Borrador ' : ''}${fileSafe(`${nomNo(n)} ${D_projName(n.projectId)} ${v.from} al ${v.to}`)}`;
  try {
    if (kind === 'xlsx') deliverFile(nomWorkbook(n), name + '.xlsx');
    else deliverFile(new Blob([await nomPdf(n)], { type: 'application/pdf' }), name + '.pdf');
  } catch (e) { console.error(e); toast('No se pudo preparar el archivo.'); }
}

/* ---------- páginas de una factura y separar la grapa ---------- */
// Páginas elegidas (1, 2, …) de un PDF, en un PDF nuevo.
async function pdfPick(bytes, nums) {
  const { PDFDocument } = await pdflib();
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  (await out.copyPages(src, nums.map((n) => n - 1))).forEach((p) => out.addPage(p));
  return out.save();
}
function pagesLineHTML(i, edit) {
  if (i.fileType === 'application/xml') return '';
  const extra = i.extraPages || [];
  const total = (i.pages || 1) + extra.reduce((t, x) => t + (x.pages || 1), 0);
  const thumbs = extra.map((x, k) => {
    const tid = x.thumbId || (String(x.fileType || '').startsWith('image/') ? x.fileId : null);
    return `<span class="pg"><button type="button" class="pg-img" data-act="inv-view" data-id="${esc(i.id)}" aria-label="Ver la página ${k + 2}">${tid ? `<img src="${esc(assetUrl(tid))}" alt="" loading="lazy">` : '<span class="ph">PDF</span>'}</button>${edit ? `<button type="button" class="pg-x" data-act="page-rm" data-id="${esc(i.id)}" data-k="${k}" aria-label="Quitar la página ${k + 2}">${ICON.close}</button>` : ''}</span>`;
  }).join('');
  const split = edit && i.fileType === 'application/pdf' && (i.pages || 1) > 1 ? `<button type="button" class="link" data-act="split-open" data-id="${esc(i.id)}">Separar páginas</button>` : '';
  if (!extra.length && !edit) return '';
  return `<div class="pages-line">${extra.length ? `<span class="pg-n">${plural(total, 'página', 'páginas')}</span><span class="pg-list">${thumbs}</span>` : ''}<span class="pg-acts">${edit ? `<button type="button" class="link" data-act="page-add" data-id="${esc(i.id)}">${ICON.plus} Agregar página</button>` : ''}${split}${edit && String(i.fileType || '').startsWith('image/') && i.fileId ? `<button type="button" class="link" data-act="crop-open" data-id="${esc(i.id)}">Recortar la foto</button>` : ''}${edit && i.origFileId ? `<button type="button" class="link" data-act="crop-undo" data-id="${esc(i.id)}">Volver a la foto original</button>` : ''}</span></div>`;
}
let pageTarget = null;
async function addPages(invId, files) {
  const inv = S.invoices.find((x) => x.id === invId);
  if (!inv || !canUpload()) return;
  const list = [...files].filter((f) => f && f.size > 0);
  if (!list.length) return;
  toast(list.length === 1 ? 'Agregando la página…' : `Agregando ${list.length} páginas…`);
  const added = [];
  for (const f of list) {
    try {
      const p = await prepFile(f);
      const up = await assets.upload(p.blob, { type: p.ftype });
      let thumbId = null;
      if (p.thumb) { try { thumbId = (await assets.upload(p.thumb, { type: 'image/jpeg' })).id; } catch (e) { console.warn('miniatura', e); } }
      added.push({ fileId: up.id, fileType: p.ftype, thumbId, pages: p.pages || 1 });
    } catch (e) { console.error(e); toast(upErr(e)); }
  }
  if (!added.length) return;
  const cur = S.invoices.find((x) => x.id === invId) || inv;
  if (!(await write(() => db.doc('invoices/' + invId).update({ extraPages: [...(cur.extraPages || []), ...added] }), added.length === 1 ? 'Página agregada' : `${added.length} páginas agregadas`))) return;
  // Si a la factura le faltan datos, se lee otra vez con todas sus páginas.
  if (ai.hasKey() && (!isNum(cur.amount) || !cur.number)) setTimeout(() => readMany([S.invoices.find((x) => x.id === invId)].filter(Boolean), true), 400);
}
async function removePage(invId, k) {
  const inv = S.invoices.find((x) => x.id === invId);
  if (!inv || !inv.extraPages || !inv.extraPages[k]) return;
  const gone = inv.extraPages[k];
  if (await write(() => db.doc('invoices/' + invId).update({ extraPages: inv.extraPages.filter((_, j) => j !== k) }), 'Página quitada')) {
    for (const a of [gone.fileId, gone.thumbId]) if (a) assets.delete(a).catch(() => {});
  }
}
// Una foto que entró como factura aparte pero es la otra página de una factura.
function openPagePick(fromId) {
  const D = derive();
  const from = D.invoices.find((x) => x.id === fromId);
  if (!from) return;
  const t = Date.parse(from.createdAt) || 0;
  const list = D.invoices.filter((i) => i.id !== fromId && i.fileType !== 'application/xml').sort((a, b) => Math.abs((Date.parse(a.createdAt) || 0) - t) - Math.abs((Date.parse(b.createdAt) || 0) - t)).slice(0, 40);
  const rows = list.map((i) => `<button type="button" class="o-pick" data-act="page-merge" data-id="${esc(fromId)}" data-to="${esc(i.id)}"><span><b>${esc(i.supplier || 'Factura sin datos')}</b><small>${esc([i.number ? 'NCF ' + RD.normNcf(i.number) : '', fmtDate(i.date), i.project ? i.project.name : ''].filter(Boolean).join(' · '))}</small></span><span class="num">${esc(money(i.amount, i.currency))}</span></button>`).join('');
  openSheet(`${sheetHead('¿De qué factura es esta página?')}<div class="sheet-b"><p class="hint">Primero salen las que se agregaron más cerca de esta foto.</p>${rows ? `<div class="o-picks">${rows}</div>` : '<p class="hint">No hay otras facturas.</p>'}</div>`, { type: 'pagepick', id: fromId });
}
async function mergeAsPage(fromId, toId) {
  const from = S.invoices.find((x) => x.id === fromId), to = S.invoices.find((x) => x.id === toId);
  if (!from || !to) return;
  if (S.payments.some((p) => (p.invoiceIds || []).includes(fromId))) { toast('Está en un pago; quítala del pago primero.'); return; }
  const page = { fileId: from.fileId, fileType: from.fileType, thumbId: from.thumbId || null, pages: from.pages || 1 };
  const ok = await write(async () => {
    await db.doc('invoices/' + toId).update({ extraPages: [...(to.extraPages || []), page, ...(from.extraPages || [])] });
    for (const c of S.conduces.filter((x) => x.invoiceId === fromId)) await db.doc('conduces/' + c.id).update({ invoiceId: toId });
    await db.doc('invoices/' + fromId).delete();
  }, 'Página agregada a la factura');
  if (!ok) return;
  closeSheet();
  setTimeout(() => openInvoice(toId), 350);
  if (ai.hasKey() && (!isNum(to.amount) || !to.number)) setTimeout(() => readMany([S.invoices.find((x) => x.id === toId)].filter(Boolean), true), 700);
}
// Separar un PDF que trae varias cosas engrapadas: la factura, conduces, la orden firmada u otra factura.
let splitState = null;
async function openSplit(invId) {
  const i = S.invoices.find((x) => x.id === invId);
  if (!i || i.fileType !== 'application/pdf') return;
  openSheet(`${sheetHead('Separar páginas')}<div class="sheet-b" id="split-b"><p class="hint">Abriendo el PDF…</p></div><div class="sheet-f"><button type="button" class="btn primary block" data-act="split-go" disabled>Separar</button></div>`, { type: 'split', id: invId });
  try {
    const bytes = await (await getBlob(i.fileId)).arrayBuffer();
    const pdf = await openPdf(bytes);
    const total = pdf.numPages;
    const pages = [];
    for (let k = 1; k <= Math.min(total, 30); k++) {
      const c = await renderPdfCanvas(pdf, k, 1200);
      const q = await scanQr(c);
      const b = await canvasToJpeg(scaledCanvas(c, 360), 0.7);
      pages.push({ k, url: URL.createObjectURL(b), order: q && q.kind === 'order' ? S.orders.find((o) => o.id === q.id) || null : null });
    }
    try { pdf.destroy(); } catch (e) { /* nada */ }
    if (!S.sheet || S.sheet.type !== 'split' || S.sheet.id !== invId) return;
    const found = pages.find((p) => p.order);
    const order = (found && found.order) || (i.orderId && S.orders.find((o) => o.id === i.orderId)) || null;
    splitState = { invId, bytes, pages, total, order };
    const opts = (p) => {
      const def = p.order ? 'orden' : 'factura';
      const o = [['factura', 'Factura'], ['conduce', 'Conduce'], ...(order ? [['orden', 'Orden firmada ' + orderNo(order)]] : []), ['otra', 'Otra factura'], ['quitar', 'Quitar']];
      return `<select data-split="${p.k}" aria-label="Página ${p.k}">${o.map(([v, l]) => `<option value="${v}"${v === def ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    };
    $('#split-b').innerHTML = `<p class="hint">Di qué es cada página. Las de la factura se quedan aquí, cada conduce se adjunta a esta factura, la orden firmada va a su orden y «Otra factura» queda aparte.</p><div class="split-list">${pages.map((p) => `<div class="split-row"><img src="${p.url}" alt="Página ${p.k}"><div class="split-mid"><b>Página ${p.k}</b>${p.order ? `<small>Tiene el código de ${esc(orderNo(p.order))}</small>` : ''}${opts(p)}</div></div>`).join('')}</div>${total > pages.length ? `<p class="usage">Las páginas después de la ${pages.length} se quedan con la factura.</p>` : ''}`;
    const go = $('[data-act="split-go"]');
    if (go) go.disabled = false;
  } catch (e) {
    console.error(e);
    const b = $('#split-b');
    if (b) b.innerHTML = '<p class="hint">No se pudo abrir el PDF.</p>';
  }
}
async function applySplit(btn) {
  const st = splitState;
  const inv = st && S.invoices.find((x) => x.id === st.invId);
  if (!inv) return;
  const choice = {};
  for (const s of $$('#split-b select[data-split]')) choice[Number(s.dataset.split)] = s.value;
  const byKind = (k) => st.pages.filter((p) => choice[p.k] === k).map((p) => p.k);
  const fact = byKind('factura');
  for (let k = st.pages.length + 1; k <= st.total; k++) fact.push(k);
  if (!fact.length) { toast('Deja al menos una página como factura.'); return; }
  if (fact.length === st.total) { toast('No hay nada que separar: todas son de la factura.'); return; }
  btn.disabled = true;
  btn.textContent = 'Separando…';
  try {
    const mk = async (nums) => { const b = await pdfPick(st.bytes, nums); const r = await inspectPdf(b).catch(() => null); return { blob: new Blob([b], { type: 'application/pdf' }), r }; };
    const up = async (x) => {
      const f = await assets.upload(x.blob, { type: 'application/pdf' });
      let t = null;
      if (x.r && x.r.thumb) { try { t = (await assets.upload(x.r.thumb, { type: 'image/jpeg' })).id; } catch (e) { console.warn('miniatura', e); } }
      return { fileId: f.id, thumbId: t, pages: x.r ? x.r.pages : 1 };
    };
    const readable = (x) => ai.hasKey() && !!x.r && (hasText(x.r.text) || !!x.r.thumb);
    const aiIn = (x) => ({ text: x.r.text, image: hasText(x.r.text) ? null : x.r.thumb });
    const old = [inv.fileId, inv.thumbId];
    const main = await up(await mk(fact));
    await dbw(() => db.doc('invoices/' + inv.id).update({ fileId: main.fileId, thumbId: main.thumbId, pages: main.pages }));
    let nc = 0;
    for (const k of byKind('conduce')) {
      const x = await mk([k]);
      const u = await up(x);
      const ref = db.collection('conduces').doc();
      const read = readable(x);
      await dbw(() => ref.set({ invoiceId: inv.id, projectId: inv.projectId || null, projectHint: '', supplier: inv.supplier || '', rnc: RD.normRnc(inv.rnc) || '', number: '', date: '', total: null, currency: normCur(inv.currency), material: '', qty: '', trips: null, fileId: u.fileId, fileType: 'application/pdf', thumbId: u.thumbId, pages: 1, fileName: inv.fileName || '', createdAt: new Date().toISOString(), ai: read ? 'pending' : 'off', aiErr: '', auto: false }));
      if (read) enqueueAI({ condId: ref.id, input: aiIn(x) });
      nc++;
    }
    const ord = byKind('orden');
    if (ord.length && st.order) {
      const x = await mk(ord);
      await saveSignedCopy(st.order, x.blob, 'application/pdf', x.r ? x.r.thumb : null);
      if (!inv.orderId) await dbw(() => db.doc('invoices/' + inv.id).update({ ...fillFromOrder({}, inv, st.order), orderAuto: false }));
    }
    const otra = byKind('otra');
    if (otra.length) {
      const x = await mk(otra);
      const u = await up(x);
      const ref = db.collection('invoices').doc();
      const read = readable(x);
      await dbw(() => ref.set({ projectId: inv.projectId || null, supplier: '', rnc: '', number: '', date: '', amount: null, itbis: null, currency: 'DOP', concept: '', ref: '', buyerRnc: '', qrUrl: '', secCode: '', fiscal: '', notInvoice: false, fileId: u.fileId, fileType: 'application/pdf', thumbId: u.thumbId, pages: u.pages, fileName: inv.fileName || '', xmlId: null, createdAt: new Date().toISOString(), ai: read ? 'pending' : 'off' }));
      if (read) enqueueAI({ invId: ref.id, input: aiIn(x) });
    }
    for (const a of old) if (a && a !== main.fileId) assets.delete(a).catch(() => {});
    for (const p of st.pages) URL.revokeObjectURL(p.url);
    splitState = null;
    closeSheet();
    toast(['Listo: páginas separadas', nc ? plural(nc, 'conduce adjunto', 'conduces adjuntos') : '', ord.length && st.order ? `orden ${orderNo(st.order)} firmada` : '', otra.length ? 'otra factura aparte' : ''].filter(Boolean).join(' · '));
  } catch (e) {
    console.error(e);
    toast('No se pudo separar. Intenta de nuevo.');
    btn.disabled = false;
    btn.textContent = 'Separar';
  }
}

/* ---------- proveedores ---------- */
// Directorio: lo que se sabe de cada proveedor por su ficha y por sus facturas (nombre, RNC, la serie de NCF que usa y cómo
// empiezan sus NCF, teléfono, crédito). Al escoger un proveedor en una factura, una devolución o una orden, se llenan sus datos.
let supDirCache = { refs: null, list: [] };
function supDir() {
  const refs = [S.suppliers, S.invoices, S.orders, S.conduces, S.creditos];
  if (supDirCache.refs && refs.every((x, k) => x === supDirCache.refs[k])) return supDirCache.list;
  const list = [], byRnc = new Map(), byKey = new Map();
  const find = (name, rnc) => {
    if (rnc && byRnc.has(rnc)) return byRnc.get(rnc);
    const k = supKey(name);
    if (!k) return null;
    if (byKey.has(k)) return byKey.get(k);
    // El mismo nombre escrito distinto («FERR. GAMA SRL» y «Ferretería Gama»).
    for (const [kk, e] of byKey) if ((k.length >= 5 && kk.includes(k)) || (kk.length >= 5 && k.includes(kk))) return e;
    return null;
  };
  const touch = (name, rnc0) => {
    const rnc = RD.normRnc(rnc0), nm = String(name || '').trim().slice(0, 120);
    let e = nm || rnc ? find(nm, rnc) : null;
    if (e && rnc && e.rnc && e.rnc !== rnc) e = null; // mismo nombre, otro RNC: es otro proveedor
    if (!e) {
      if (!nm) return null;
      e = { name: nm, rnc: '', names: new Map(), sup: null, n: 0, ncf: new Map(), last: [], lastDate: '' };
      list.push(e);
    }
    if (rnc && !e.rnc) { e.rnc = rnc; byRnc.set(rnc, e); }
    if (nm) { e.names.set(nm, (e.names.get(nm) || 0) + 1); const k = supKey(nm); if (k && !byKey.has(k)) byKey.set(k, e); }
    return e;
  };
  for (const s of S.suppliers) { if (!s.name) continue; const e = touch(s.name, s.rnc); if (e) { e.sup = s; e.name = String(s.name).trim(); } }
  const invs = [...S.invoices].filter((i) => !i.notInvoice).sort((a, b) => String(a.date || a.createdAt || '').localeCompare(String(b.date || b.createdAt || '')));
  for (const i of invs) {
    const e = touch(i.supplier, i.rnc);
    if (!e) continue;
    e.n++;
    const d = ymd(i.date) ? i.date : String(i.createdAt || '').slice(0, 10);
    if (d > e.lastDate) e.lastDate = d;
    const n = RD.parseNcf(i.number);
    if (n.ok && !['03', '04', '33', '34'].includes(n.code)) { const t = n.value; e.ncf.set(t.slice(0, 3), (e.ncf.get(t.slice(0, 3)) || 0) + 1); e.last.push(t); }
  }
  for (const o of S.orders) touch(o.supplier, '');
  for (const c of S.conduces) touch(c.supplier, '');
  for (const c of S.creditos || []) touch(c.supplier, c.rnc);
  for (const e of list) {
    if (!e.sup) e.name = ([...e.names.entries()].sort((a, b) => b[1] - a[1] || niceName(b[0]) - niceName(a[0]))[0] || [e.name])[0];
    // La serie de NCF que más usa (sin las notas de crédito y débito) y cómo empiezan sus últimos NCF de esa serie.
    const top = [...e.ncf.entries()].sort((a, b) => b[1] - a[1])[0];
    e.ncfType = top ? top[0] : '';
    const lastOf = e.last.filter((x) => x.startsWith(e.ncfType)).slice(-3);
    e.lastNcf = lastOf[lastOf.length - 1] || '';
    let pre = lastOf.length > 1 ? lastOf[0] : e.ncfType;
    for (const x of lastOf) { let k = 0; while (k < pre.length && pre[k] === x[k]) k++; pre = pre.slice(0, k); }
    e.ncfStart = e.ncfType ? (pre.length > 3 ? pre.slice(0, e.ncfType.startsWith('E') ? 10 : 8) : e.ncfType) : '';
    const s = e.sup || {};
    Object.assign(e, { phone: s.phone || '', contact: s.contact || '', email: s.email || '', address: s.address || '', bank: s.bank || '', creditDays: isNum(s.creditDays) ? s.creditDays : null });
  }
  list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  supDirCache = { refs, list };
  return list;
}
// El proveedor por su RNC o su nombre (exact: solo el nombre igual, mientras se escribe).
function supDirFind(name, rnc, exact) {
  const r = RD.normRnc(rnc), list = supDir();
  if (r) { const e = list.find((x) => x.rnc === r); if (e) return e; }
  const nm = String(name || '').trim();
  if (!nm) return null;
  const ln = nm.toLowerCase();
  return list.find((x) => x.name.toLowerCase() === ln || [...x.names.keys()].some((n) => n.toLowerCase() === ln)) || (exact ? null : list.find((x) => sameName(x.name, nm) || [...x.names.keys()].some((n) => sameName(n, nm)))) || null;
}
const supDatalist = (idn) => `<datalist id="${idn}">${supDir().slice(0, 400).map((e) => `<option value="${esc(e.name)}"${e.rnc ? ` label="${esc('RNC ' + RD.fmtRnc(e.rnc))}"` : ''}></option>`).join('')}</datalist>`;
const supInfoLine = (e) => (e ? [e.rnc ? 'RNC ' + RD.fmtRnc(e.rnc) : '', e.phone ? 'Tel. ' + e.phone : '', e.contact ? 'contacto: ' + e.contact : '', isNum(e.creditDays) ? (e.creditDays > 0 ? `crédito ${e.creditDays} días` : 'de contado') : '', e.n ? plural(e.n, 'factura', 'facturas') : ''].filter(Boolean).join(' · ') : '');
// En la devolución: al escoger el proveedor se llena su RNC, y al escribir el RNC, el nombre.
function crSupFill(from) {
  const sup = $('#cr-sup'), rnc = $('#cr-rnc');
  if (!sup || !rnc || sup.disabled) return;
  const e = from === 'rnc' ? supDirFind('', rnc.value) : supDirFind(sup.value, '', from === 'typing');
  if (!e) return;
  if (from === 'rnc' && !sup.value.trim()) sup.value = e.name;
  if (from !== 'rnc' && !rnc.value.trim() && e.rnc) rnc.value = e.rnc;
}
function supFactsHTML(d) {
  const e = d && (d.name || d.rnc) ? supDirFind(d.name, d.rnc) : null;
  if (!e || !e.n) return '';
  const n = e.lastNcf ? RD.parseNcf(e.lastNcf) : null;
  return `<p class="usage sup-facts">${esc(['En tus facturas: ' + plural(e.n, 'factura', 'facturas'), e.ncfType ? `usa NCF ${e.ncfType}${n && n.ok ? ' (' + n.label.toLowerCase() + ')' : ''}` : '', e.lastNcf ? 'el último, ' + e.lastNcf : '', e.lastDate ? 'la más reciente del ' + fmtDate(e.lastDate) : ''].filter(Boolean).join(' · '))}.</p>`;
}
function supListHTML(q) {
  const nq = norm(q), edit = canEdit();
  let list = supDir();
  if (nq) list = list.filter((e) => norm([e.name, ...e.names.keys(), e.rnc].join(' ')).includes(nq));
  if (!list.length) return `<p class="hint">${nq ? 'Ningún proveedor coincide.' : 'Todavía no hay proveedores: van apareciendo con tus facturas.'}</p>`;
  const rows = list.slice(0, 200).map((e) => {
    const sub = [e.rnc ? 'RNC ' + RD.fmtRnc(e.rnc) : 'sin RNC', e.ncfType ? 'NCF ' + e.ncfType : '', e.n ? plural(e.n, 'factura', 'facturas') : '', e.sup ? (isNum(e.creditDays) && e.creditDays > 0 ? `crédito ${e.creditDays} días` : 'de contado') : '', e.phone ? 'Tel. ' + e.phone : '', supIsTransport(e.name) ? 'transporte de material' : ''].filter(Boolean).join(' · ');
    const attrs = e.sup ? `data-act="sup-open" data-id="${esc(e.sup.id)}"` : edit ? `data-act="sup-new" data-name="${esc(e.name)}" data-rnc="${esc(e.rnc)}"` : 'disabled';
    return `<button type="button" class="o-pick" ${attrs}><span><b>${esc(e.name)}</b><small>${esc(sub)}</small></span>${e.sup ? '<span class="pill minor">Ficha</span>' : edit ? `<span class="sup-add">${ICON.plus} Ficha</span>` : ''}</button>`;
  }).join('');
  return `<div class="o-picks sups">${rows}</div>${list.length > 200 ? `<p class="usage">Se muestran 200 de ${list.length}; usa el buscador.</p>` : ''}`;
}
function openSuppliers() {
  const edit = canEdit();
  openSheet(`${sheetHead('Proveedores')}<div class="sheet-b">
    <p class="hint">Todos tus proveedores, con lo que la app sabe de sus facturas (RNC y serie de NCF). Al escoger uno en una factura, una devolución o una orden, sus datos se llenan solos. En su <b>ficha</b> guardas el teléfono, el contacto, la cuenta de banco (sale en el pago) y los días de crédito (la app avisa las facturas por vencer).</p>
    <label class="search-box"><span class="sr">Buscar proveedor</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="sps-q" type="search" placeholder="Buscar nombre o RNC" autocomplete="off"></label>
    <div id="sps-list">${supListHTML('')}</div>
    ${edit ? `<div><button type="button" class="btn sm" data-act="sup-new">${ICON.plus} Nuevo proveedor</button></div>` : ''}
  </div>`, { type: 'sups', id: 'sups' });
}
function openSupplier(id, preset = {}) {
  const s = id ? S.suppliers.find((x) => x.id === id) : null;
  if (id && !s) return;
  const d = s || { name: preset.name || '', rnc: preset.rnc || '', phone: '', contact: '', email: '', address: '', bank: '', accountType: '', account: '', personaFisica: false, creditDays: null, notes: '' };
  const edit = canEdit();
  const dis = edit ? '' : ' disabled';
  const D = derive();
  const invs = s ? D.invoices.filter((i) => i.sup && i.sup.id === s.id) : [];
  const pend = invs.filter((i) => i.status !== 'pagada');
  const banks = ['Banco Popular', 'Banreservas', 'BHD', 'Scotiabank', 'Banco Santa Cruz', 'Banesco', 'Banco Promerica', 'Banco BDI', 'Banco Caribe', 'Banco Vimenca', 'Asociación Popular', 'Asociación Cibao', 'Asociación La Nacional'];
  openSheet(`<form id="sup-form" data-id="${esc(s ? s.id : '')}" autocomplete="off">${sheetHead(s ? esc(s.name || 'Proveedor') : 'Nuevo proveedor')}<div class="sheet-b">
    ${supFactsHTML(d)}
    ${s ? `<p class="hint">${plural(invs.length, 'factura', 'facturas')}${pend.length ? ` · por pagar ${esc(totalStr(pend))}` : ''}${(() => { const cr = D.credits.filter((c) => c.balance > 0.005 && crSupOf(c, s.name, s.rnc)); return cr.length ? ` · <b>saldo a favor ${esc(crBalStr(cr))}</b>` : ''; })()}</p>` : ''}
    <div class="fields">
      <div class="field full"><label for="sp-name">Nombre</label><input id="sp-name" maxlength="120" value="${esc(d.name || '')}" required${dis}></div>
      <div class="field"><label for="sp-rnc">RNC o cédula</label><input id="sp-rnc" class="mono" inputmode="numeric" maxlength="15" value="${esc(RD.normRnc(d.rnc))}"${dis}></div>
      <div class="field"><label for="sp-phone">Teléfono</label><input id="sp-phone" inputmode="tel" maxlength="20" value="${esc(d.phone || '')}"${dis}></div>
      <div class="field"><label for="sp-contact">Vendedor o contacto</label><input id="sp-contact" maxlength="60" value="${esc(d.contact || '')}"${dis}></div>
      <div class="field"><label for="sp-email">Correo</label><input id="sp-email" type="email" maxlength="80" value="${esc(d.email || '')}"${dis}></div>
      <div class="field full"><label for="sp-addr">Dirección</label><input id="sp-addr" maxlength="120" value="${esc(d.address || '')}"${dis}></div>
      <div class="field"><label for="sp-bank">Banco</label><input id="sp-bank" list="dl-banks" maxlength="40" value="${esc(d.bank || '')}"${dis}></div>
      <div class="field"><label for="sp-acct-type">Tipo de cuenta</label><select id="sp-acct-type"${dis}><option value="">—</option>${['Ahorros', 'Corriente'].map((v) => `<option${d.accountType === v ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="field full"><label for="sp-acct">No. de cuenta</label><input id="sp-acct" class="mono" inputmode="numeric" maxlength="30" value="${esc(d.account || '')}"${dis}></div>
      <div class="field"><label for="sp-credit">Días de crédito</label><input id="sp-credit" class="mono" inputmode="numeric" maxlength="3" placeholder="0 = de contado" value="${esc(isNum(d.creditDays) ? String(d.creditDays) : '')}"${dis}></div>
      <label class="field check-row"><input type="checkbox" id="sp-pf"${d.personaFisica ? ' checked' : ''}${dis}><span>Es persona física</span></label>
      <label class="field full check-row"><input type="checkbox" id="sp-tr"${(typeof d.transport === 'boolean' ? d.transport : TRANSPORT_RE.test(norm(d.name || ''))) ? ' checked' : ''}${dis}><span>Transporte de material<small>Entrega solo conduces, uno por viaje, y la factura al final, con el pago. (La ferretería entrega el conduce con su factura.)</small></span></label>
      <div class="field full"><label for="sp-notes">Notas</label><textarea id="sp-notes" rows="2" maxlength="300"${dis}>${esc(d.notes || '')}</textarea></div>
    </div>
    ${s && edit ? `<div><button type="button" class="btn danger sm" data-act="sup-del" data-id="${esc(s.id)}">${ICON.trash} Eliminar ficha</button></div>` : ''}
  </div>${edit ? '<div class="sheet-f"><button type="submit" class="btn primary block">Guardar</button></div>' : ''}</form><datalist id="dl-banks">${banks.map((v) => `<option value="${v}"></option>`).join('')}</datalist>`, { type: 'sup', id: s ? s.id : 'new' });
}
async function saveSupplier(f) {
  const id = f.dataset.id;
  const name = $('#sp-name').value.trim();
  if (!name) return;
  const rnc = RD.normRnc($('#sp-rnc').value);
  if (rnc && rnc.length !== 9 && rnc.length !== 11) { toast('El RNC debe tener 9 dígitos (u 11 si es cédula).'); return; }
  const cr = $('#sp-credit').value.trim();
  const credit = cr === '' ? null : Math.max(0, Math.min(365, parseInt(cr, 10) || 0));
  const data = { name: name.slice(0, 120), rnc, phone: $('#sp-phone').value.trim().slice(0, 20), contact: $('#sp-contact').value.trim().slice(0, 60), email: $('#sp-email').value.trim().slice(0, 80), address: $('#sp-addr').value.trim().slice(0, 120), bank: $('#sp-bank').value.trim().slice(0, 40), accountType: $('#sp-acct-type').value, account: $('#sp-acct').value.trim().slice(0, 30), creditDays: credit, personaFisica: $('#sp-pf').checked, transport: $('#sp-tr').checked, notes: $('#sp-notes').value.trim().slice(0, 300), updatedAt: new Date().toISOString() };
  const dupe = S.suppliers.find((s) => s.id !== id && ((rnc && RD.normRnc(s.rnc) === rnc) || sameName(s.name, name)));
  if (dupe) { toast(`Ya hay una ficha de ${dupe.name}.`); return; }
  const ok = await write(() => (id ? db.doc('suppliers/' + id).update(data) : db.collection('suppliers').doc().set({ ...data, createdAt: new Date().toISOString() })), 'Proveedor guardado');
  if (ok) { closeSheet(); setTimeout(openSuppliers, 250); }
}

/* ---------- recortar y enderezar la foto ---------- */
// Homografía: lleva el rectángulo de salida a las cuatro esquinas marcadas en la foto.
function solveLinear(A, B) {
  const n = B.length;
  const M = A.map((r, i) => [...r, B[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-12;
    for (let k = c; k <= n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c && M[r][c]) { const f = M[r][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r) => r[n]);
}
function warpQuad(src, quad) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = Math.max(d(quad[0], quad[1]), d(quad[3], quad[2])), H = Math.max(d(quad[0], quad[3]), d(quad[1], quad[2]));
  const k = Math.min(1, 2000 / Math.max(W, H));
  W = Math.max(1, Math.round(W * k)); H = Math.max(1, Math.round(H * k));
  const dst = [[0, 0], [W, 0], [W, H], [0, H]];
  const A = [], B = [];
  for (let j = 0; j < 4; j++) {
    const [x, y] = dst[j], [u, v] = quad[j];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
  }
  const h = solveLinear(A, B);
  const sw = src.width, sh = src.height;
  const sd = src.getContext('2d').getImageData(0, 0, sw, sh).data;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const octx = out.getContext('2d');
  const od = octx.createImageData(W, H);
  const o = od.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const den = h[6] * x + h[7] * y + 1;
      const u = (h[0] * x + h[1] * y + h[2]) / den, v = (h[3] * x + h[4] * y + h[5]) / den;
      const i = (y * W + x) * 4;
      const x0 = Math.floor(u), y0 = Math.floor(v);
      if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) { o[i] = o[i + 1] = o[i + 2] = o[i + 3] = 255; continue; }
      const fx = u - x0, fy = v - y0;
      const p = (y0 * sw + x0) * 4, q = p + 4, r = p + sw * 4, s = r + 4;
      for (let c = 0; c < 3; c++) o[i + c] = (sd[p + c] * (1 - fx) + sd[q + c] * fx) * (1 - fy) + (sd[r + c] * (1 - fx) + sd[s + c] * fx) * fy;
      o[i + 3] = 255;
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}
let cropState = null;
async function openCrop(invId) {
  const i = S.invoices.find((x) => x.id === invId);
  if (!i || !String(i.fileType || '').startsWith('image/')) return;
  openSheet(`${sheetHead('Recortar y enderezar')}<div class="sheet-b"><p class="hint">Arrastra las cuatro esquinas a las esquinas de la factura: la app la endereza y quita lo que sobra. La foto original se guarda por si quieres volver a ella.</p><div class="crop-wrap" id="crop-wrap"><p class="hint">Abriendo la foto…</p></div><div class="actions"><button type="button" class="btn sm" data-act="crop-rot">Girar</button><button type="button" class="btn sm ghost" data-act="crop-all">Toda la foto</button></div></div><div class="sheet-f"><button type="button" class="btn primary block" data-act="crop-go" disabled>Recortar</button></div>`, { type: 'crop', id: invId });
  try {
    const img = await loadImage(await getBlob(i.fileId));
    if (!S.sheet || S.sheet.type !== 'crop' || S.sheet.id !== invId) return;
    cropState = { invId, src: scaledCanvas(img, 2000), pts: [[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]] };
    $('#crop-wrap').innerHTML = '';
    drawCrop();
    const go = $('[data-act="crop-go"]');
    if (go) go.disabled = false;
  } catch (e) {
    console.error(e);
    const w = $('#crop-wrap');
    if (w) w.innerHTML = '<p class="hint">No se pudo abrir la foto.</p>';
  }
}
function drawCrop() {
  const w = $('#crop-wrap');
  if (!w || !cropState) return;
  const { src, pts } = cropState;
  if (!w.dataset.bound) {
    w.dataset.bound = '1';
    w.innerHTML = `<canvas></canvas><svg class="crop-poly" viewBox="0 0 1 1" preserveAspectRatio="none"><polygon points=""/></svg>${[0, 1, 2, 3].map((k) => `<span class="crop-h" data-h="${k}"></span>`).join('')}`;
    let drag = -1;
    const at = (e) => { const r = w.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
    w.addEventListener('pointerdown', (e) => {
      if (!cropState) return;
      const h = e.target.closest('.crop-h');
      if (h) drag = Number(h.dataset.h);
      else {
        const p = at(e);
        let best = -1, bd = 0.25;
        cropState.pts.forEach((q, k) => { const dd = Math.hypot(q[0] - p[0], q[1] - p[1]); if (dd < bd) { bd = dd; best = k; } });
        drag = best;
      }
      if (drag >= 0) { try { w.setPointerCapture(e.pointerId); } catch (er) { /* nada */ } e.preventDefault(); }
    });
    w.addEventListener('pointermove', (e) => { if (drag < 0 || !cropState) return; cropState.pts[drag] = at(e); drawCrop(); });
    const end = () => { drag = -1; };
    w.addEventListener('pointerup', end);
    w.addEventListener('pointercancel', end);
  }
  const c = w.querySelector('canvas');
  const k = Math.min(1, 900 / Math.max(src.width, src.height));
  const cw = Math.round(src.width * k), ch = Math.round(src.height * k);
  if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
  c.getContext('2d').drawImage(src, 0, 0, cw, ch);
  w.style.setProperty('--ar', String(src.width / src.height));
  w.querySelector('polygon').setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  w.querySelectorAll('.crop-h').forEach((hd) => { const p = pts[Number(hd.dataset.h)]; hd.style.left = p[0] * 100 + '%'; hd.style.top = p[1] * 100 + '%'; });
}
function rotateCrop() {
  if (!cropState) return;
  const s = cropState.src;
  const c = document.createElement('canvas');
  c.width = s.height; c.height = s.width;
  const ctx = c.getContext('2d');
  ctx.translate(c.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(s, 0, 0);
  const m = cropState.pts.map(([x, y]) => [1 - y, x]);
  cropState.src = c;
  cropState.pts = [m[3], m[0], m[1], m[2]];
  drawCrop();
}
async function applyCrop(btn) {
  const st = cropState;
  const i = st && S.invoices.find((x) => x.id === st.invId);
  if (!i) return;
  btn.disabled = true;
  btn.textContent = 'Enderezando…';
  try {
    await new Promise((r) => setTimeout(r, 30));
    const W = st.src.width, H = st.src.height;
    const out = warpQuad(st.src, st.pts.map(([x, y]) => [x * W, y * H]));
    const up = await assets.upload(await canvasToJpeg(out, 0.88), { type: 'image/jpeg' });
    const orig = i.origFileId || i.fileId;
    const drop = i.origFileId && i.fileId !== i.origFileId ? i.fileId : null;
    if (!(await write(() => db.doc('invoices/' + i.id).update({ fileId: up.id, fileType: 'image/jpeg', thumbId: null, origFileId: orig }), 'Foto recortada y enderezada'))) { btn.disabled = false; btn.textContent = 'Recortar'; return; }
    if (drop) assets.delete(drop).catch(() => {});
    cropState = null;
    closeSheet();
  } catch (e) {
    console.error(e);
    toast('No se pudo recortar la foto.');
    btn.disabled = false;
    btn.textContent = 'Recortar';
  }
}
async function undoCrop(invId) {
  const i = S.invoices.find((x) => x.id === invId);
  if (!i || !i.origFileId) return;
  const cur = i.fileId;
  if (await write(() => db.doc('invoices/' + invId).update({ fileId: i.origFileId, fileType: 'image/jpeg', thumbId: null, origFileId: null }), 'Volvió la foto original') && cur !== i.origFileId) assets.delete(cur).catch(() => {});
}

/* ---------- artículos tachados (devueltos o cambiados) ---------- */
// A veces el plomero (o quien sea) devolvió o cambió algo y en la factura lo tacharon a mano: eso no se paga.
// Se anota qué se tachó y cuánto, el total impreso se guarda aparte y el monto a pagar queda rebajado.
const struckSum = (i) => round2((i.struck || []).reduce((s, x) => s + (isNum(x.amount) ? x.amount : 0), 0));
const struckPending = (i) => !!((i.struck || []).length || i.struckFixed) && !i.struckOk;
// Cuando se cambia algo, en la factura lo tachan y dan otra factura con lo que se cambió: las dos quedan enlazadas.
// La primera se paga sin lo tachado y la del cambio se paga completa.
const changesOf = (i) => S.invoices.filter((x) => x.changeOf === i.id);
const invShort = (x) => [x.supplier || 'Factura', x.number ? RD.normNcf(x.number) : '', isNum(x.amount) ? money(x.amount, x.currency) : ''].filter(Boolean).join(' · ');
function tachChangeHTML(i, edit) {
  let h = '';
  if (i.changeOf) {
    const parent = S.invoices.find((x) => x.id === i.changeOf);
    h += `<div class="msg hint"><span>Es la factura del cambio de ${parent ? `<button type="button" class="link" data-act="open-inv" data-id="${esc(parent.id)}">${esc(invShort(parent))}</button>` : 'una factura que ya no está'}: lo que se cambió se paga en esta, y lo tachado en aquella no se paga.</span>${edit ? `<button type="button" class="btn sm" data-act="tc-unlink" data-id="${esc(i.id)}">Quitar el enlace</button>` : ''}</div>`;
  }
  const kids = changesOf(i);
  if (kids.length) {
    const ks = round2(kids.reduce((s, k) => s + (isNum(k.amount) ? k.amount : 0), 0)), st = struckSum(i), d = round2(ks - st);
    h += `<div class="msg ok">${ICON.check}<span>Lo cambiado vino en ${kids.map((k) => `<button type="button" class="link" data-act="open-inv" data-id="${esc(k.id)}">${esc(invShort(k))}</button>`).join(', ')}.${st && ks ? ` Se tachó ${esc(money(st, i.currency))} y lo cambiado costó ${esc(money(ks, i.currency))}${Math.abs(d) >= 0.01 ? ` (${esc(money(Math.abs(d), i.currency))} ${d > 0 ? 'más' : 'menos'})` : ''}.` : ''}</span></div>`;
  }
  if (edit && !i.changeOf && ((i.struck || []).length || i.struckFixed)) {
    const same = (x) => (i.rnc && x.rnc && RD.normRnc(x.rnc) === RD.normRnc(i.rnc)) || sameName(x.supplier, i.supplier);
    const cands = S.invoices.filter((x) => x.id !== i.id && !x.changeOf && !x.notInvoice && same(x) && (!i.date || !x.date || x.date >= addDays(i.date, -3)))
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).slice(0, 20);
    h += cands.length
      ? `<div class="field"><label for="tc-chg">¿Te dieron otra factura con lo que se cambió? Enlázala</label><div class="tc-link"><select id="tc-chg"><option value="">Elige la factura</option>${cands.map((x) => `<option value="${esc(x.id)}">${esc([x.number ? RD.normNcf(x.number) : 'Sin NCF', fmtDate(x.date), isNum(x.amount) ? money(x.amount, x.currency) : ''].filter(Boolean).join(' · '))}</option>`).join('')}</select><button type="button" class="btn sm" data-act="tc-link" data-id="${esc(i.id)}">Enlazar</button></div></div>`
      : '<p class="hint">Si por lo cambiado te dan otra factura, cuando la agregues enlázala aquí. Si esa factura dice que es por el cambio de esta, se enlaza sola.</p>';
  }
  return h;
}
function tachHTML(i, edit) {
  const list = i.struck || [];
  const linked = !!i.changeOf || changesOf(i).length > 0;
  if (!list.length && !i.struckFixed && !edit && !linked) return '';
  const cur = i.currency;
  const sum = struckSum(i);
  const official = i.fiscal === 'qr' || i.fiscal === 'xml';
  const base = isNum(i.printedTotal) ? i.printedTotal : i.amount;
  const rows = list.map((x, k) => `<div class="ab-row"><span>${esc(x.desc || 'Artículo tachado')}</span><b class="mono">${isNum(x.amount) ? esc(money(x.amount, cur)) : 'sin monto'}</b>${edit ? `<button type="button" class="icon-btn plain" data-act="tc-rm" data-id="${esc(i.id)}" data-k="${k}" aria-label="Quitar">${ICON.close}</button>` : ''}</div>`).join('');
  let calc = '';
  if (isNum(base) && sum > 0) {
    const net = round2(base - sum), netTax = isNum(i.itbis) && i.itbis > 0 ? round2(base - sum * 1.18) : null;
    calc = `<p class="usage">Total impreso ${esc(money(base, cur))} − tachado ${esc(money(sum, cur))} = <b>${esc(money(net, cur))}</b>${netTax != null ? `. Si los precios de los renglones no traen el ITBIS, con el 18 % queda en ${esc(money(netTax, cur))}` : ''}.</p>`;
    if (official) calc += `<div class="msg warn">${ICON.alert}<span>Es una factura electrónica: el monto es el que registró la DGII. Para que baje, pídele al proveedor la nota de crédito.</span></div>`;
    else if (edit) calc += `<div class="actions"><button type="button" class="btn sm${Math.abs(i.amount - net) < 0.005 ? '' : ' primary'}" data-act="tc-apply" data-id="${esc(i.id)}" data-v="${net}">A pagar ${esc(money(net, cur))}</button>${netTax != null ? `<button type="button" class="btn sm" data-act="tc-apply" data-id="${esc(i.id)}" data-v="${netTax}">A pagar ${esc(money(netTax, cur))} (con ITBIS)</button>` : ''}</div>`;
  } else if (i.struckFixed && isNum(i.printedTotal)) calc = `<p class="usage">El total se corrigió a mano: el impreso era ${esc(money(i.printedTotal, cur))} y el corregido es ${esc(money(i.amount, cur))}.</p>`;
  const state = struckPending(i)
    ? `<div class="msg warn">${ICON.alert}<span>Tiene artículos tachados: revisa que el total a pagar sea el de lo que de verdad se quedó.</span>${edit ? `<button type="button" class="btn sm" data-act="tc-ok" data-id="${esc(i.id)}">El monto está bien</button>` : ''}</div>`
    : list.length || i.struckFixed ? `<p class="usage">Monto revisado.</p>` : '';
  const add = edit ? `<div class="ab-add"><input id="tc-desc" maxlength="120" placeholder="Qué se tachó (ej. 2 codos de 1/2)" aria-label="Artículo tachado"><input id="tc-amt" class="mono" inputmode="decimal" maxlength="18" placeholder="Monto" aria-label="Monto del artículo"><button type="button" class="btn sm" data-act="tc-add" data-id="${esc(i.id)}">${ICON.plus} Anotar</button></div>` : '';
  const note = edit ? `<div class="field"><label for="tc-note">Quién lo devolvió o lo cambió, y por qué</label><input id="tc-note" maxlength="120" value="${esc(i.struckNote || '')}" placeholder="Ej. el plomero los cambió por codos de 3/4"></div>` : i.struckNote ? `<p class="usage">${esc(i.struckNote)}</p>` : '';
  const sumTxt = (list.length ? ` · ${list.length} · ${money(sum, cur)}` : i.struckFixed ? ' · total corregido a mano' : '') + (i.changeOf ? ' · es un cambio' : changesOf(i).length ? ' · con la factura del cambio' : '');
  return `<details class="edit" id="inv-tach"${list.length || i.struckFixed || linked ? ' open' : ''}><summary>Artículos tachados (devueltos o cambiados)${esc(sumTxt)}</summary><div class="ab-box">${rows || (i.struckFixed || i.changeOf ? '' : '<p class="hint">Si en la factura tacharon algo porque se devolvió o se cambió por otra cosa, anótalo aquí: no se paga lo tachado.</p>')}${state}${calc}${tachChangeHTML(i, edit)}${i.changeOf ? '' : add + note}</div></details>`;
}
function refreshTach(invId) {
  setTimeout(() => {
    const box = $('#inv-tach');
    if (!box || !S.sheet || S.sheet.type !== 'inv' || S.sheet.id !== invId) return;
    const i = derive().invoices.find((x) => x.id === invId);
    if (i) box.outerHTML = tachHTML(i, canEdit());
  }, 150);
}
async function addTach(invId) {
  const raw = S.invoices.find((x) => x.id === invId);
  if (!raw) return;
  const desc = $('#tc-desc').value.trim().slice(0, 120), amt = parseAmount($('#tc-amt').value);
  if (!desc && !isNum(amt)) { toast('Escribe qué se tachó y su monto.'); return; }
  const upd = { struck: [...(raw.struck || []), { desc, amount: isNum(amt) && amt >= 0 ? round2(amt) : null }].slice(0, 40), struckOk: false };
  if (!isNum(raw.printedTotal) && isNum(raw.amount)) upd.printedTotal = raw.amount;
  if (await write(() => db.doc('invoices/' + invId).update(upd), 'Anotado')) refreshTach(invId);
}
async function removeTach(invId, k) {
  const raw = S.invoices.find((x) => x.id === invId);
  if (!raw || !raw.struck || !raw.struck[k]) return;
  const struck = raw.struck.filter((_, j) => j !== k);
  if (await write(() => db.doc('invoices/' + invId).update({ struck, ...(struck.length || raw.struckFixed ? {} : { struckOk: false, printedTotal: null }) }), 'Quitado')) refreshTach(invId);
}
async function applyTach(invId, v) {
  const raw = S.invoices.find((x) => x.id === invId);
  if (!raw || !isNum(v) || v < 0) return;
  const upd = { amount: round2(v), struckOk: true };
  if (!isNum(raw.printedTotal) && isNum(raw.amount)) upd.printedTotal = raw.amount;
  upd.hist = histAdd(raw, histEntry('Rebajada por artículos tachados', histDiff(raw, upd)));
  if (await write(() => db.doc('invoices/' + invId).update(upd), `A pagar: ${money(upd.amount, raw.currency)}`)) {
    const f = $('#f-amt');
    if (f && S.sheet && S.sheet.id === invId) f.value = amountInput(upd.amount);
    refreshTach(invId);
  }
}

/* ---------- abonos (pagos parciales) ---------- */
function abonosHTML(i, edit) {
  if (!isNum(i.amount) || i.amount <= 0) return '';
  const list = i.abonos || [];
  if (!list.length && !edit) return '';
  const rows = list.map((a, k) => `<div class="ab-row"><span>${esc(fmtDate(a.date) || '')}${a.note ? ' · ' + esc(a.note) : ''}</span><b class="mono">${esc(money(a.amount, i.currency))}</b>${edit ? `<button type="button" class="icon-btn plain" data-act="ab-rm" data-id="${esc(i.id)}" data-k="${k}" aria-label="Quitar abono">${ICON.close}</button>` : ''}</div>`).join('');
  const sum = list.length ? ` · abonado ${esc(money(i.abonado, i.currency))} · balance ${esc(money(i.toPay, i.currency))}` : '';
  return `<details class="edit" id="inv-abonos"${list.length ? ' open' : ''}><summary>Abonos${sum}</summary><div class="ab-box">${rows || '<p class="hint">Si a esta factura ya se le pagó una parte (un abono o un avance), anótalo aquí: el pago toma solo el balance.</p>'}${edit && i.toPay > 0 ? `<div class="ab-add"><input type="date" id="ab-date" value="${todayISO()}" aria-label="Fecha del abono"><input id="ab-amt" class="mono" inputmode="decimal" maxlength="16" placeholder="Monto" aria-label="Monto del abono"><input id="ab-note" maxlength="60" placeholder="Nota (cheque, transferencia…)" aria-label="Nota del abono"><button type="button" class="btn sm" data-act="ab-add" data-id="${esc(i.id)}">Anotar abono</button></div>` : ''}</div></details>`;
}
function refreshAbonos(invId) {
  setTimeout(() => {
    const box = $('#inv-abonos');
    if (!box || !S.sheet || S.sheet.type !== 'inv' || S.sheet.id !== invId) return;
    const i = derive().invoices.find((x) => x.id === invId);
    if (i) box.outerHTML = abonosHTML(i, canEdit());
  }, 150);
}
async function addAbono(invId) {
  const D = derive();
  const i = D.invoices.find((x) => x.id === invId);
  if (!i) return;
  const amt = parseAmount($('#ab-amt').value);
  if (!isNum(amt) || amt <= 0) { toast('Escribe el monto del abono.'); return; }
  if (isNum(i.toPay) && amt > i.toPay + 0.005) { toast(`El abono pasa el balance (${money(i.toPay, i.currency)}).`); return; }
  const date = $('#ab-date').value;
  const raw = S.invoices.find((x) => x.id === invId) || i;
  const list = [...(raw.abonos || []), { date: ymd(date) ? date : todayISO(), amount: round2(amt), note: $('#ab-note').value.trim().slice(0, 60) }];
  if (await write(() => db.doc('invoices/' + invId).update({ abonos: list }), 'Abono anotado')) refreshAbonos(invId);
}
async function removeAbono(invId, k) {
  const raw = S.invoices.find((x) => x.id === invId);
  if (!raw || !raw.abonos || !raw.abonos[k]) return;
  if (await write(() => db.doc('invoices/' + invId).update({ abonos: raw.abonos.filter((_, j) => j !== k) }), 'Abono quitado')) refreshAbonos(invId);
}

/* ---------- envíos a la digitadora ---------- */
// Cada envío guarda qué facturas se mandaron, cuándo y cómo; así cada factura sabe si ya se mandó.
const ENVIO_LABEL = { archivo: 'en PDF', papel: 'en papel', manual: 'marcada a mano' };
const digiName = () => String((S.digi && S.digi.name) || '').trim();
const pendingDigi = (D) => D.invoices.filter((i) => !i.envio && !i.notInvoice).sort(sortByDateDesc);
function nextEnvioNumber() { return S.envios.reduce((m, e) => Math.max(m, Number(e.number) || 0), 0) + 1; }
// Se le mandan las de cada día al final del día: cuenta el día en que la factura se agregó a la app (hora del teléfono).
function addedDay(i) { const d = new Date(i.createdAt || ''); return isNaN(d) ? (ymd(i.date) ? i.date : '') : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const dayGroupName = (iso) => (!iso ? 'Sin fecha' : iso === todayISO() ? 'De hoy' : iso === addDays(todayISO(), -1) ? 'De ayer' : 'Del ' + fmtDate(iso));
const monthLong = new Intl.DateTimeFormat('es-DO', { month: 'long' });
const longDate = (iso) => { const d = ymd(iso); if (!d) return ''; const t = `${DOW_LONG[d.getDay()]} ${d.getDate()} de ${monthLong.format(d)} de ${d.getFullYear()}`; return t.charAt(0).toUpperCase() + t.slice(1); };
// En la tarde (desde las 3, también el sábado) toca mandarle las del día.
const digiLate = () => new Date().getHours() >= 15;
// Por el día en que se agregaron, el más nuevo primero; dentro de cada día, por proyecto y proveedor.
function digiByDay(list) {
  const m = new Map();
  for (const i of list) { const k = addedDay(i); if (!m.has(k)) m.set(k, []); m.get(k).push(i); }
  const pn = (i) => (i.project ? i.project.name : '\uffff');
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([day, items]) => ({ day, items: items.sort((a, b) => pn(a).localeCompare(pn(b), 'es') || String(a.supplier || '').localeCompare(String(b.supplier || ''), 'es')) }));
}
function openDigi(pre) {
  const D = derive();
  const pend = pendingDigi(D);
  const edit = canEdit();
  const groups = digiByDay(pend);
  const row = (i, k) => `<label class="pick-row"><input type="checkbox" data-digi="inv" data-g="${k}" value="${esc(i.id)}"${!pre || pre.has(i.id) ? ' checked' : ''}><span class="pr-name"><span>${esc(i.supplier || 'Factura sin datos')}</span><small>${esc([i.number ? 'NCF ' + RD.normNcf(i.number) : 'sin NCF', i.project ? i.project.name : 'Sin proyecto'].join(' · '))}</small></span><span class="num">${esc(money(i.amount, i.currency))}</span></label>`;
  const list = pend.length ? groups.map((g, k) => `<div class="pick-group"><label class="pick-row head"><input type="checkbox" data-digi="group" data-g="${k}" checked><span class="pr-name"><span>${esc(dayGroupName(g.day))}</span><small>${plural(g.items.length, 'factura', 'facturas')}${g.day && g.day < todayISO() ? ' · sin mandar' : ''}</small></span><span class="num">${esc(totalStr(g.items))}</span></label>${g.items.map((i) => row(i, k)).join('')}</div>`).join('') : '<div class="empty"><p>No hay facturas por mandar. Las nuevas salen aquí hasta que se las mandes.</p></div>';
  const envs = [...D.envios].sort((a, b) => (Number(b.number) || 0) - (Number(a.number) || 0)).slice(0, 12);
  const hist = envs.map((e) => `<div class="o-inv"><button type="button" class="link" data-act="envio-view" data-id="${esc(e.id)}">Envío ${esc(String(e.number || ''))} · ${esc(fmtDate(e.date))} · ${plural((e.invoiceIds || []).length, 'factura', 'facturas')} · ${esc(ENVIO_LABEL[e.method] || '')}${e.to ? ' · a ' + esc(e.to) : ''}</button>${edit ? `<button type="button" class="btn ghost sm" data-act="envio-undo" data-id="${esc(e.id)}">Deshacer</button>` : ''}</div>`).join('');
  openSheet(`${sheetHead('Mandar a la digitadora')}<div class="sheet-b">
    <div class="field"><label for="digi-name">Digitadora</label><input id="digi-name" maxlength="60" placeholder="Nombre (opcional)" value="${esc(digiName())}"${edit ? '' : ' disabled'}></div>
    <p class="hint">Elige las facturas y mándalas en PDF (por WhatsApp o correo) o en papel con una lista para que firme de recibido. Cada factura queda marcada con la fecha en que se mandó, y deja de salir aquí.${!D.envios.length && pend.length ? ' Si algunas ya se las habías mandado antes de tener esto, márcalas y toca «Ya se las mandé».' : ''}</p>
    ${pend.length > 1 ? `<label class="check-row"><input type="checkbox" id="digi-all" checked><span>Todas (${pend.length})</span></label>` : ''}
    ${list}
    ${hist ? `<h3 class="h2">Envíos anteriores</h3><div class="list">${hist}</div>` : ''}
  </div>${edit && pend.length ? `<div class="sheet-f"><span class="grow" id="digi-sum">${plural(pend.length, 'factura', 'facturas')}</span><button type="button" class="btn primary" data-act="digi-pdf">${ICON.share} Mandar en PDF</button><button type="button" class="btn" data-act="digi-paper">Lista en papel</button><button type="button" class="btn ghost" data-act="digi-mark">Ya se las mandé</button></div>` : ''}`, { type: 'digi', id: 'digi' });
}
const digiChecked = () => $$('#sheet-root input[data-digi="inv"]').filter((b) => b.checked).map((b) => b.value);
function syncDigi() {
  const boxes = $$('#sheet-root input[data-digi="inv"]');
  const on = boxes.filter((b) => b.checked).length;
  for (const g of $$('#sheet-root input[data-digi="group"]')) {
    const kids = boxes.filter((b) => b.dataset.g === g.dataset.g);
    const n = kids.filter((b) => b.checked).length;
    g.checked = n === kids.length && n > 0;
    g.indeterminate = n > 0 && n < kids.length;
  }
  const all = $('#digi-all');
  if (all) { all.checked = on === boxes.length; all.indeterminate = on > 0 && on < boxes.length; }
  const s = $('#digi-sum');
  if (s) s.textContent = on ? plural(on, 'factura', 'facturas') : 'Ninguna elegida';
  for (const b of $$('[data-act="digi-pdf"], [data-act="digi-paper"], [data-act="digi-mark"]')) b.disabled = !on;
}
// PDF para la digitadora: la lista de las facturas (con firma de recibido) y, si va en PDF, cada factura detrás.
async function buildDigiPdf(invs, { number, date = todayISO(), to = digiName(), withFiles }, rep = {}) {
  const { PDFDocument, StandardFonts, rgb } = await pdflib();
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  out.setTitle(pdfSafe(`Facturas para digitar - ${fmtDate(date)} - envío ${number}`));
  out.setCreator(PDF_CREATOR);
  const st = S.settings || {};
  const W = 612, H = 792, M = 42;
  const C = { ink: rgb(0.08, 0.11, 0.16), grey: rgb(0.38, 0.42, 0.48), line: rgb(0.84, 0.86, 0.9), band: rgb(0.94, 0.95, 0.97), accent: rgb(0.13, 0.26, 0.75) };
  let page, y;
  const T = (s, x, yy, size, f = font, color = C.ink) => page.drawText(pdfSafe(s), { x, y: yy, size, font: f, color });
  const R = (s, xr, yy, size, f = font, color = C.ink) => { const t = pdfSafe(s); page.drawText(t, { x: xr - f.widthOfTextAtSize(t, size), y: yy, size, font: f, color }); };
  const fit = (s, f, size, w) => { let t = pdfSafe(s); if (f.widthOfTextAtSize(t, size) <= w) return t; while (t.length > 1 && f.widthOfTextAtSize(t + '…', size) > w) t = t.slice(0, -1); return t + '…'; };
  const own = new Set(), logo = await docLogo(out);
  const stamp = () => stampPages(out, font, rgb, `Facturas para digitar · envío ${number}`, { own, x: M });
  const newPage = () => { page = out.addPage([W, H]); own.add(page); y = H - M; };
  const cols = [{ k: '#', x: M + 2, w: 14 }, { k: 'Proyecto', x: M + 18, w: 70 }, { k: 'Proveedor', x: M + 92, w: 108 }, { k: 'RNC', x: M + 204, w: 54 }, { k: 'NCF', x: M + 262, w: 66 }, { k: 'Fecha', x: M + 332, w: 46 }, { k: 'ITBIS', xr: M + 444, w: 60 }, { k: 'Total', xr: W - M - 2, w: 76 }];
  const head = () => { page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 19, color: C.band }); cols.forEach((c) => (c.xr ? R(c.k, c.xr, y, 8, bold, C.grey) : T(c.k, c.x, y, 8, bold, C.grey))); y -= 21; };
  newPage();
  y = drawLetterhead(page, { st, font, bold, rgb, logo, x: M, xr: W - M, y, title: 'FACTURAS PARA DIGITAR', sub: 'Envío No. ' + String(number).padStart(4, '0') }) - 30;
  T(longDate(date), M, y, 20, bold); y -= 20;
  T([`Envío ${number}`, to ? 'Para: ' + to : '', st.preparedBy ? 'Entrega: ' + st.preparedBy : '', plural(invs.length, 'factura', 'facturas')].filter(Boolean).join('   ·   '), M, y, 9, font, C.grey); y -= 30;
  head();
  const days = new Set(invs.map(addedDay));
  let lastDay = null;
  invs.forEach((i, n) => {
    const day = addedDay(i);
    if (days.size > 1 && day !== lastDay) {
      if (y < M + 60) { newPage(); head(); }
      lastDay = day;
      T(`${day ? 'Recibidas el ' + fmtDate(day) : 'Sin fecha'} · ${plural(invs.filter((x) => addedDay(x) === day).length, 'factura', 'facturas')}`, M + 2, y, 8.5, bold, C.accent);
      y -= 16;
    }
    if (y < M + 40) { newPage(); head(); }
    const vals = [String(n + 1), i.project ? i.project.name : 'Sin proyecto', i.supplier || 'Sin nombre', RD.normRnc(i.rnc) || '-', RD.normNcf(i.number) || '-', fmtDmy(i.date) || '-', isNum(i.itbis) ? money(i.itbis, i.currency) : '-', money(i.amount, i.currency)];
    cols.forEach((c, k) => { const t = fit(vals[k], font, 8, c.w); if (c.xr) R(t, c.xr, y, 8); else T(t, c.x, y, 8); });
    y -= 7; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: C.line }); y -= 12;
  });
  if (y < M + 110) newPage();
  y -= 8;
  // Un renglón para cada total, alineados a la derecha: así no se montan aunque haya pesos y dólares.
  R(`Total  ${totalStr(invs)}`, W - M - 2, y, 10, bold);
  y -= 14;
  R(`ITBIS  ${totalStr(invs, 'itbis')}`, W - M - 2, y, 9, font, C.grey);
  y -= 80;
  const sw = (W - 2 * M - 40) / 2;
  [['Entregó', st.preparedBy || ''], ['Recibió (nombre y fecha)', digiName()]].forEach(([lbl, who], k) => {
    const x = M + k * (sw + 40);
    page.drawLine({ start: { x, y }, end: { x: x + sw, y }, thickness: 0.8, color: C.ink });
    T(lbl, x, y - 13, 9, bold, C.grey);
    if (who) T(fit(who, font, 9, sw), x, y - 25, 9);
  });
  if (!withFiles) { stamp(); return out.save(); }
  for (const [n, i] of invs.entries()) {
    const label = `${n + 1} de ${invs.length} · ${i.supplier || 'Sin nombre'}${i.number ? ' · NCF ' + RD.normNcf(i.number) : ''} · ${money(i.amount, i.currency)}`;
    for (const f of [{ fileId: i.fileId, fileType: i.fileType }, ...(i.extraPages || [])]) {
      if (!f.fileId) continue;
      try {
        if (f.fileType === 'application/xml') continue;
        const b = await (await getBlob(f.fileId)).arrayBuffer();
        if (f.fileType === 'application/pdf') { const src = await PDFDocument.load(b, { ignoreEncryption: true }); (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p)); continue; }
        const img = isPng(b) ? await out.embedPng(b) : await out.embedJpg(b);
        newPage();
        T(fit(label, font, 8.5, W - 2 * M), M, H - M + 12, 8.5, font, C.grey);
        const bw = W - 2 * M, bh = H - 2 * M - 8, s = Math.min(bw / img.width, bh / img.height);
        page.drawImage(img, { x: M + (bw - img.width * s) / 2, y: M + (bh - img.height * s), width: img.width * s, height: img.height * s });
      } catch (e) { console.warn('PDF digitadora', e); (rep.missing = rep.missing || new Set()).add(i.supplier || i.fileName || 'Sin nombre'); }
    }
  }
  stamp();
  return out.save();
}
async function digiSend(method, btn) {
  const ids = digiChecked();
  if (!ids.length) return;
  const D = derive();
  const invs = ids.map((id) => D.invoices.find((i) => i.id === id)).filter(Boolean);
  const number = nextEnvioNumber();
  if (method === 'manual') { btn.disabled = true; if (!(await saveEnvio(ids, 'manual', number))) btn.disabled = false; return; }
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = 'Preparando…';
  try {
    const rep = {};
    const bytes = await buildDigiPdf(invs, { number, withFiles: method === 'archivo' }, rep);
    const miss = rep.missing ? [...rep.missing] : [];
    S.envioPending = { ids, method, number };
    deliverFile(new Blob([bytes], { type: 'application/pdf' }), fileSafe(`Facturas para digitar - ${fmtDate(todayISO())} - envío ${number} - ${plural(invs.length, 'factura', 'facturas')}`) + '.pdf');
    // Se marca cuando se confirma que se mandó, no antes: así no queda marcada una que no salió.
    const b = $('.sheet-b');
    if (b && miss.length) b.insertAdjacentHTML('beforeend', `<div class="msg warn">${ICON.alert}<span>No se pudo poner en el PDF el archivo de ${esc(miss.join(', '))}; va solo en la lista. Mándaselo aparte.</span></div>`);
    if (b) b.insertAdjacentHTML('beforeend', `<div class="msg hint" id="envio-confirm"><span>${method === 'papel' ? 'Imprímela y entrégala con las facturas. Cuando se las entregues' : 'Cuando se lo mandes'}, toca aquí para que queden marcadas:</span><button type="button" class="btn primary sm" data-act="envio-ok">Ya se las ${method === 'papel' ? 'entregué' : 'mandé'}: marcar ${plural(ids.length, 'factura', 'facturas')}</button></div>`);
    if (S.ready) S.ready.onDone = () => { const c = $('#envio-confirm'); if (c) { c.classList.add('pulse'); c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
  } catch (e) {
    console.error(e);
    toast('No se pudo preparar el PDF. Intenta de nuevo.');
    btn.innerHTML = label;
    btn.disabled = false;
  }
}
async function saveEnvio(ids, method, number) {
  const D = derive();
  const fresh = ids.filter((id) => { const i = D.invoices.find((x) => x.id === id); return i && !i.envio; });
  if (!fresh.length) { toast('Esas facturas ya estaban marcadas como enviadas.'); closeSheet(); return true; }
  const ok = await write(() => db.collection('envios').doc().set({ number: number || nextEnvioNumber(), date: todayISO(), method, to: digiName(), invoiceIds: fresh, createdAt: new Date().toISOString() }), `Listo: ${plural(fresh.length, 'factura marcada', 'facturas marcadas')} como ${method === 'papel' ? 'entregadas' : 'enviadas'}`);
  if (ok) { S.envioPending = null; closeSheet(); }
  return ok;
}
async function digiOne(invId, btn) {
  const i = derive().invoices.find((x) => x.id === invId);
  if (!i || i.envio) return;
  if (btn) btn.disabled = true;
  if (await write(() => db.collection('envios').doc().set({ number: nextEnvioNumber(), date: todayISO(), method: 'manual', to: digiName(), invoiceIds: [invId], createdAt: new Date().toISOString() }), 'Marcada como enviada a la digitadora')) scheduleRender();
  else if (btn) btn.disabled = false;
}
async function digiUndoOne(invId) {
  const e = S.envios.find((x) => (x.invoiceIds || []).includes(invId));
  if (!e) return;
  const left = (e.invoiceIds || []).filter((x) => x !== invId);
  await write(() => (left.length ? db.doc('envios/' + e.id).update({ invoiceIds: left }) : db.doc('envios/' + e.id).delete()), 'Quitada del envío: sale otra vez como por mandar');
}
function openEnvio(id) {
  const D = derive();
  const e = D.envios.find((x) => x.id === id);
  if (!e) return;
  const invs = (e.invoiceIds || []).map((x) => D.invoices.find((i) => i.id === x)).filter(Boolean);
  openSheet(`${sheetHead('Envío ' + esc(String(e.number || '')))}<div class="sheet-b">
    <p class="hint">${esc(fmtDate(e.date))} · ${esc(ENVIO_LABEL[e.method] || '')}${e.to ? ' · a ' + esc(e.to) : ''} · ${plural(invs.length, 'factura', 'facturas')} · ${esc(totalStr(invs))}</p>
    <div class="list">${invs.map((i) => cardHTML(i, D)).join('') || '<p class="hint">Las facturas de este envío ya no están.</p>'}</div>
  </div><div class="sheet-f">${invs.length ? `<button type="button" class="btn" data-act="envio-pdf" data-id="${esc(e.id)}">${ICON.down} Sacar el PDF otra vez</button>` : ''}<button type="button" class="btn ghost" data-act="digi-open">Todos los envíos</button></div>`, { type: 'envio', id: e.id });
}
async function envioPdfAgain(id) {
  const D = derive();
  const e = D.envios.find((x) => x.id === id);
  if (!e) return;
  const invs = digiByDay((e.invoiceIds || []).map((x) => D.invoices.find((i) => i.id === x)).filter(Boolean)).flatMap((g) => g.items);
  try { deliverFile(new Blob([await buildDigiPdf(invs, { number: e.number, date: e.date, to: e.to || '', withFiles: e.method !== 'papel' })], { type: 'application/pdf' }), fileSafe(`Facturas para digitar - ${fmtDate(e.date)} - envío ${e.number}`) + '.pdf'); }
  catch (er) { console.error(er); toast('No se pudo preparar el PDF.'); }
}

/* ---------- papelera: lo que se borra se queda 30 días y se puede recuperar ---------- */
const TRASH_DAYS = 30;
const TRASH_KIND = { invoice: ['invoices', 'Factura', 'Factura recuperada'], conduce: ['conduces', 'Conduce', 'Conduce recuperado'], order: ['orders', 'Orden de compra', 'Orden recuperada'], payment: ['payments', 'Pago', 'Pago recuperado'], traslado: ['traslados', 'Traslado de materiales', 'Traslado recuperado'], trpago: ['traslados', 'Pago entre obras', 'Pago entre obras recuperado'], credito: ['creditos', 'Devolución (saldo a favor)', 'Devolución recuperada'], nomina: ['nominas', 'Nómina', 'Nómina recuperada'] };
const rawDoc = (o) => { const { id, ...rest } = o; return rest; };
function toTrash(kind, doc, label, extra = {}) {
  return db.collection('papelera').doc().set({ kind, srcId: doc.id, data: rawDoc(doc), label: String(label || '').slice(0, 160), extra, deletedAt: new Date().toISOString() });
}
const trashFiles = (e) => { const d = e.data || {}; return [d.fileId, d.thumbId, d.xmlId, d.origFileId, d.signedFileId, d.signedThumbId, d.outPhotoId, d.inPhotoId, ...(d.extraPages || []).flatMap((x) => [x.fileId, x.thumbId]), ...(e.kind === 'nomina' ? (d.lines || []).flatMap(seenFiles) : [])].filter(Boolean); };
const trashLeft = (e) => Math.max(0, TRASH_DAYS - Math.floor((Date.now() - (Date.parse(e.deletedAt || '') || 0)) / 864e5));
async function restoreTrash(entryId) {
  const e = S.papelera.find((x) => x.id === entryId);
  if (!e || !TRASH_KIND[e.kind]) return false;
  const [coll, , done] = TRASH_KIND[e.kind];
  const data = { ...e.data };
  if (e.kind === 'invoice') data.hist = histAdd(data, histEntry('Recuperada de la papelera'));
  if (e.kind === 'nomina') {
    if (nomOf(e.srcId) || nomOfSheet(data.sheetId)) { toast('Esa quincena ya tiene otra nómina.'); return false; }
    Object.assign(data, { hist: nomHist(data, 'Recuperada de la papelera'), updatedAt: new Date().toISOString() });
  }
  if (e.kind === 'conduce' && data.invoiceId && !S.invoices.some((i) => i.id === data.invoiceId)) data.invoiceId = null;
  if (e.kind === 'payment') { const taken = new Set(S.payments.flatMap((p) => p.invoiceIds || [])); data.invoiceIds = (data.invoiceIds || []).filter((id) => S.invoices.some((i) => i.id === id) && !taken.has(id)); }
  const ok = await write(async () => {
    await db.doc(coll + '/' + e.srcId).set(data);
    if (e.kind === 'invoice') for (const cid of (e.extra && e.extra.condIds) || []) { const c = S.conduces.find((x) => x.id === cid); if (c && !c.invoiceId) await db.doc('conduces/' + cid).update({ invoiceId: e.srcId, auto: false }); }
    await db.doc('papelera/' + e.id).delete();
  }, done + (e.kind === 'invoice' && e.extra && e.extra.payId ? ' (vuelve como pendiente)' : ''));
  if (ok) { scheduleRender(); setTimeout(() => { if (S.sheet && S.sheet.type === 'trash') openTrash(); }, 200); }
  return ok;
}
// Deshacer justo después de borrar: la entrada más nueva de ese documento.
function undoTrash(kind, srcId) {
  const e = S.papelera.filter((x) => x.kind === kind && x.srcId === srcId).sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))[0];
  if (e) restoreTrash(e.id);
}
async function purgeTrash(all) {
  if (!canEdit()) return;
  const lim = Date.now() - TRASH_DAYS * 864e5;
  for (const e of S.papelera.filter((x) => all || (Date.parse(x.deletedAt || '') || 0) < lim)) {
    await dbw(() => db.doc('papelera/' + e.id).delete()).catch((er) => console.warn(er));
    const keep = e.kind === 'nomina' ? seenElsewhere('') : new Set();
    for (const a of trashFiles(e)) if (!keep.has(a)) { try { await assets.delete(a); } catch (er) { /* ya no está */ } }
  }
}
function openTrash() {
  const list = [...S.papelera].sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
  const edit = canEdit();
  const rows = list.map((e) => `<div class="o-inv trash-row"><span class="grow"><b>${esc((TRASH_KIND[e.kind] || ['', 'Documento'])[1])}</b> · ${esc(e.label || '')}<small>Borrado ${esc(relTime(Date.parse(e.deletedAt)))} · se elimina para siempre en ${plural(trashLeft(e), 'día', 'días')}</small></span>${edit ? `<button type="button" class="btn sm" data-act="trash-restore" data-id="${esc(e.id)}">Recuperar</button>` : ''}</div>`).join('');
  openSheet(`${sheetHead('Papelera')}<div class="sheet-b">
    <p class="hint">Lo que borras (facturas, conduces, órdenes, pagos, traslados y nóminas) se queda aquí ${TRASH_DAYS} días con sus archivos, y se puede recuperar. Después se elimina para siempre.</p>
    ${rows ? `<div class="list">${rows}</div>` : '<div class="empty"><p>La papelera está vacía.</p></div>'}
  </div>${edit && list.length ? `<div class="sheet-f"><span class="grow">${plural(list.length, 'cosa', 'cosas')} en la papelera</span><button type="button" class="btn danger sm" data-act="trash-empty">Vaciar la papelera</button></div>` : ''}`, { type: 'trash', id: 'trash' });
}

/* ---------- respaldo automático en la nube ---------- */
let cloudBkBusy = false;
async function maybeCloudBackup(s) {
  if (!s || !s.on || s.status !== 'ok' || cloudBkBusy || !canEdit() || !S.invoices.length) return;
  const last = Date.parse((S.bk && S.bk.last) || '') || 0;
  if (Date.now() - last < 7 * 864e5) return;
  cloudBkBusy = true;
  try { const r = await RT.sync.backupNow(); await dbw(() => db.doc('settings/respaldos').set({ last: r.at, slot: r.slot, docs: r.docs })); }
  catch (e) { console.warn('respaldo en la nube', e); }
  finally { setTimeout(() => { cloudBkBusy = false; }, 60000); }
}
const bkName = (b) => (b.name === 'antes-de-restaurar.json' ? 'Antes de la última restauración' : 'Semana del ' + fmtDate(String(b.at).slice(0, 10)));
async function openCloudBackups() {
  openSheet(`${sheetHead('Respaldos en la nube')}<div class="sheet-b"><p class="loading">Buscando los respaldos…</p></div>`, { type: 'cloudbk', id: 'cloudbk' });
  let list = [];
  try { list = await RT.sync.listBackups(); } catch (e) { console.warn(e); }
  if (!S.sheet || S.sheet.type !== 'cloudbk') return;
  list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const edit = canEdit();
  const rows = list.map((b) => `<div class="o-inv trash-row"><span class="grow"><b>${esc(bkName(b))}</b><small>${esc(fmtDate(String(b.at).slice(0, 10)))} ${esc(String(b.at).slice(11, 16))}${b.size ? ' · ' + esc(fmtBytes(b.size)) : ''}</small></span>${edit ? `<button type="button" class="btn sm" data-act="cloud-bk-restore" data-name="${esc(b.name)}">Restaurar</button>` : ''}</div>`).join('');
  openSheet(`${sheetHead('Respaldos en la nube')}<div class="sheet-b">
    <p class="hint">Cada semana la app guarda solos tus datos en la nube y quedan los últimos 8. Si algo se borra o se cambia por error, aquí se vuelve a como estaba ese día, en todos los aparatos conectados. Las fotos y los PDF no se tocan.</p>
    ${rows ? `<div class="list">${rows}</div>` : '<div class="empty"><p>Todavía no hay respaldos en la nube. El primero se hace solo, o tócale «Hacer uno ahora».</p></div>'}
    <div id="cbk-confirm" hidden></div>
  </div>${edit ? '<div class="sheet-f"><button type="button" class="btn" data-act="cloud-bk-now">Hacer uno ahora</button></div>' : ''}`, { type: 'cloudbk', id: 'cloudbk' });
}
let cloudRestore = null;
async function askCloudRestore(name, btn) {
  btn.disabled = true;
  btn.textContent = 'Abriendo…';
  try {
    const bk = await RT.sync.getBackup(name);
    const docs = Array.isArray(bk && bk.docs) ? bk.docs : null;
    if (!docs) throw new Error('vacío');
    const n = (c) => docs.filter((d) => String(d.path).startsWith(c + '/')).length;
    cloudRestore = { name, docs };
    const box = $('#cbk-confirm');
    box.hidden = false;
    box.innerHTML = `<div class="confirm"><p>Este respaldo es del ${esc(fmtDate(String(bk.exportedAt || '').slice(0, 10)))} y tiene ${plural(n('invoices'), 'factura', 'facturas')}, ${plural(n('orders'), 'orden', 'órdenes')} y ${plural(n('payments'), 'pago', 'pagos')}. Al restaurarlo, <b>todo vuelve a como estaba ese día</b>, en este y en los otros aparatos conectados${sealedNote()}. Antes se guarda una copia de cómo está ahora, por si acaso.</p><div class="actions"><button type="button" class="btn danger" data-act="cloud-bk-yes">Sí, restaurar</button><button type="button" class="btn" data-act="cloud-bk-no">No</button></div></div>`;
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch (e) {
    console.warn(e);
    toast('No se pudo abrir ese respaldo. Revisa el internet.');
  }
  btn.disabled = false;
  btn.textContent = 'Restaurar';
}
async function doCloudRestore(btn) {
  if (!cloudRestore) return;
  btn.disabled = true;
  btn.textContent = 'Restaurando…';
  try {
    await RT.sync.backupNow({ slot: 'antes-de-restaurar' });
    await RT.importDocs(cloudRestore.docs, ['settings/respaldos']);
    cloudRestore = null;
    closeSheet();
    toast('Listo: los datos volvieron a como estaban en ese respaldo');
  } catch (e) {
    console.error(e);
    toast('No se pudo restaurar. Revisa el internet e intenta de nuevo.');
    btn.disabled = false;
    btn.textContent = 'Sí, restaurar';
  }
}

/* ---------- indicador de la nube (arriba) ---------- */
function renderSyncChip() {
  const el = $('#sync-chip');
  if (!el) return;
  const s = RT.sync.status();
  if (!s.on) { el.hidden = true; return; }
  const pend = (s.pendingDocs || 0) + (s.pendingFiles || 0);
  const ERR = { offline: ['off', 'Sin internet'], auth: ['bad', 'Entrar de nuevo'], paused: ['bad', 'En pausa'], unreachable: ['bad', 'Sin conexión'], limited: ['bad', 'Con límite'] };
  const [cls, txt] = s.status === 'syncing' ? ['busy', 'Sincronizando'] : s.status === 'error' ? ERR[s.code] || ['bad', 'Error'] : pend ? ['pend', `${pend} por subir`] : ['ok', 'Al día'];
  el.hidden = false;
  el.className = 'sync-chip ' + cls;
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18.5h10.2a4.3 4.3 0 0 0 .6-8.56A6.2 6.2 0 0 0 5.9 9.6 4.5 4.5 0 0 0 7 18.5z"/>${cls === 'off' ? '<path d="M4 4l16 17"/>' : ''}</svg><span>${esc(txt)}</span>${cls === 'pend' || cls === 'bad' ? `<b aria-hidden="true">${cls === 'bad' ? '!' : pend}</b>` : ''}`;
  el.title = s.status === 'error' ? s.error : s.at ? `Nube: ${txt.toLowerCase()} (${relTime(s.at)})` : txt;
  el.setAttribute('aria-label', 'Nube: ' + txt);
}

async function createPayment(name, date, ids) {
  const ref = db.collection('payments').doc();
  const ok = await write(() => ref.set({ name: String(name || '').trim().slice(0, 80) || 'Pago ' + fmtDate(todayISO()), date: ymd(date) ? date : todayISO(), status: 'armando', invoiceIds: ids, number: S.payments.reduce((m, p) => Math.max(m, Number(p.number) || 0), 0) + 1, createdAt: new Date().toISOString() }), 'Pago creado');
  if (ok) { closeSheet(); S.tab = 'pagos'; S.paymentId = ref.id; S.payDel = false; renderAll(); window.scrollTo(0, 0); }
}
async function addToPayment(payId, ids) {
  const pay = S.payments.find((p) => p.id === payId);
  if (!pay) return;
  const free = new Set(derive().invoices.filter((i) => i.status === 'pendiente').map((i) => i.id));
  const next = [...new Set([...(pay.invoiceIds || []), ...ids.filter((x) => free.has(x))])];
  if (await write(() => db.doc('payments/' + payId).update({ invoiceIds: next }), plural(ids.length, 'factura agregada', 'facturas agregadas'))) closeSheet();
}
async function setPayStatus(payId, s) {
  const pay = S.payments.find((p) => p.id === payId);
  if (!pay || !PAY_LABEL[s]) return;
  const upd = { status: s };
  if (s === 'armando') { upd.presentedAt = ''; upd.paidAt = ''; upd.approvedAt = ''; upd.approvedBy = ''; }
  if (s === 'presentado') { upd.paidAt = ''; upd.returnNote = ''; if (pay.status === 'armando' || !pay.presentedAt) upd.presentedAt = todayISO(); }
  if (s === 'pagado' && approvalOn() && !pay.approvedAt) { toast('Falta la aprobación del dueño.'); return; }
  if (s === 'pagado') upd.paidAt = todayISO();
  await write(() => db.doc('payments/' + payId).update(upd), { presentado: 'Marcado como presentado', pagado: 'Marcado como pagado', armando: 'Regresó a por presentar' }[s]);
}
async function removeFromPayment(payId, invId) {
  const pay = S.payments.find((p) => p.id === payId);
  if (pay) await write(() => db.doc('payments/' + payId).update({ invoiceIds: (pay.invoiceIds || []).filter((x) => x !== invId) }), 'Factura quitada del pago');
}
async function deletePayment(payId) {
  const p = S.payments.find((x) => x.id === payId);
  if (!p) return;
  if (await write(async () => { await toTrash('payment', p, [p.name || 'Pago', plural((p.invoiceIds || []).length, 'factura', 'facturas')].join(' · ')); await db.doc('payments/' + payId).delete(); })) {
    S.paymentId = null; S.payDel = false; renderAll();
    toastAct('Pago movido a la papelera', 'Deshacer', () => undoTrash('payment', payId));
  }
}

/* ---------- órdenes de compra ---------- */
function itemRowHTML(it, n, dis) {
  return `<div class="o-row" data-row><span class="o-n mono">${n}</span><input data-f="qty" class="mono" inputmode="decimal" maxlength="12" placeholder="Cant." aria-label="Cantidad" value="${esc(it.qty != null ? String(it.qty) : '')}" ${dis}><input data-f="unit" list="dl-units" maxlength="20" placeholder="Unidad" aria-label="Unidad" value="${esc(it.unit || '')}" ${dis}><input data-f="price" class="mono" inputmode="decimal" maxlength="12" placeholder="Precio" aria-label="Precio por unidad" value="${esc(isNum(it.price) ? String(it.price) : '')}"${it.priceSrc ? ` data-src="${esc(it.priceSrc)}"` : ''} ${dis}><input data-f="desc" list="dl-items" maxlength="160" placeholder="Descripción y especificaciones" aria-label="Descripción" value="${esc(it.desc || '')}" ${dis}>${dis ? '' : `<button type="button" class="icon-btn plain" data-act="order-rm-item" aria-label="Quitar artículo">${ICON.close}</button>`}</div>`;
}
function uniqList(list) { const seen = new Set(); const out = []; for (const v of list) { const s = String(v || '').trim(); const k = norm(s); if (s && !seen.has(k)) { seen.add(k); out.push(s); } } return out; }
function orderSig(o, D) { return JSON.stringify([o.status, o.signedFileId, o.signedAt, o.updatedAt, o.number, (D.invByOrder.get(o.id) || []).map((i) => [i.id, i.supplier, i.number, i.amount, (i.conduces || []).map((c) => [c.id, c.material, c.qty, c.trips])]), orderConds(o, D).map((c) => [c.id, c.number, c.material, c.qty, c.trips, c.total, c.invoiceId, c.orderVia]), orderInvMatches(o, D).list.map((x) => x.inv.id + ':' + x.got), orderUnread(o, D).length, !!S.itemsProg]); }
// Los conduces de la orden (lo que ya llegó), y enlazar uno que llegó sin decir de qué orden es.
function orderCondBoxHTML(o, D, edit) {
  const cs = orderConds(o, D), tr = isTransportOrder(o), hasInv = orderHasInv(o, D);
  const waiting = edit ? D.conduces.filter((c) => !c.order && c.ai !== 'pending') : [];
  if (!cs.length && !waiting.length && !tr) return '';
  const rows = cs.map((c) => `<div class="o-cond">${condRowHTML(c, false, c.invoiceId ? 'con factura' : 'sin factura')}${edit && c.orderVia === 'conduce' ? `<button type="button" class="btn ghost sm" data-act="order-unlink-cond" data-id="${esc(c.id)}" data-order="${esc(o.id)}">Quitar</button>` : ''}</div>`).join('');
  const load = orderLoad(o, D);
  const prog = !load.has || !cs.length ? ''
    : load.full && !load.over ? `<p class="o-load ok"><b>Completa:</b> ${esc(load.line)}.${hasInv ? '' : ' Solo le falta la factura, que llega al final, con el pago.'}</p>`
    : `<p class="o-load">Llegaron <b>${esc(load.line)}</b>: ${esc(load.state)}.${!load.full ? ` Esta orden lleva ${esc(plural(load.need, 'conduce', 'conduces'))} (uno por viaje): si ya llegó, súbelo y enlázalo aquí abajo.` : ''}</p>`;
  // Si es transporte (la factura llega al final) o ferretería (el conduce viene con su factura); se puede cambiar.
  const kind = o.supplier && edit ? `<p class="usage o-kind">${tr ? 'Transporte de material: entrega solo conduces y la factura al final, con el pago.' : 'Este proveedor entrega el conduce con su factura.'} <button type="button" class="link" data-act="sup-transport" data-name="${esc(o.supplier)}" data-v="${tr ? '0' : '1'}">${tr ? 'No es transporte' : 'Es transporte de material'}</button></p>` : '';
  const sum = cs.length ? `${prog}<p class="usage">${esc(plural(cs.length, 'conduce', 'conduces'))}${cs.some((c) => isNum(c.total)) ? ' · ' + esc(totalStr(cs, 'total')) : ''}${cs.some((c) => !c.invoiceId) ? ' · ' + esc(plural(cs.filter((c) => !c.invoiceId).length, 'espera', 'esperan')) + ' su factura' : ''}</p>` : `<p class="hint">Todavía no tiene conduces. Cuando llegue el material, cada viaje trae su conduce${load.has && load.m3 ? ` (esta orden de ${esc(fmtQty(load.m3))} m³ lleva ${esc(plural(load.need, 'conduce', 'conduces'))}, uno por viaje de ${TRIP_M3} m³)` : ''}; se enlaza solo si menciona la orden o si esta es la orden de ese proveedor y material que espera.</p>`;
  const link = waiting.length ? `<div><button type="button" class="btn sm" data-act="order-link-cond-open" data-id="${esc(o.id)}">${ICON.plus} Enlazar un conduce</button></div><div id="o-cond-box" hidden></div>` : '';
  return `<div class="card" id="o-conds"><h2>Conduces de esta orden</h2>${sum}${rows ? `<div class="cond-list">${rows}</div>` : ''}${link}${kind}</div>`;
}
// Los conduces sin orden que tienen que ver con esta orden: mismo proveedor, mismo material, misma obra y de la fecha
// de la orden en adelante; primero los de la fecha de sus otros conduces (los 2 viajes suelen ser del mismo día).
function condRelated(o, D) {
  const ow = (o.items || []).flatMap((it) => matWords(it.desc));
  const mine = orderConds(o, D).map((c) => c.date).filter((d) => ymd(d)).sort();
  const ref = mine.length ? mine[mine.length - 1] : ymd(o.date) ? o.date : '';
  return D.conduces.filter((c) => !c.order && c.ai !== 'pending').map((c) => {
    const sup = !!(c.supplier && o.supplier && sameName(o.supplier, c.supplier));
    const mat = !ow.length || matWords(c.material).some((w) => ow.includes(w));
    const proj = !o.projectId || !c.projectId || c.projectId === o.projectId;
    const after = !(ymd(o.date) && ymd(c.date) && c.date < o.date);
    return { c, ok: sup && mat && proj && after, score: (sup ? 8 : 0) + (mat ? 4 : 0) + (proj ? 2 : 0) + (after ? 1 : 0), days: ref && ymd(c.date) ? Math.abs(daysBetween(ref, c.date)) : 999 };
  }).sort((a, b) => b.score - a.score || a.days - b.days || condWhen(a.c).localeCompare(condWhen(b.c)));
}
function orderCondPickHTML(o, D) {
  const rel = condRelated(o, D).slice(0, 30);
  if (!rel.length) return '<p class="hint">No hay conduces sin orden.</p>';
  const l = orderLoad(o, D), want = l.has && !l.full ? Math.max(1, l.leftTrips) : 0;
  const pre = new Set(rel.filter((x) => x.ok).slice(0, want).map((x) => x.c.id));
  const head = !l.has || !l.m3 ? 'Marca los conduces de esta orden y toca «Enlazar los marcados».'
    : `Esta orden de ${fmtQty(l.m3)} m³ lleva ${plural(l.need, 'conduce', 'conduces')} (uno por viaje) y tiene ${l.n}.` + (!want ? '' : pre.size ? ` Ya ${pre.size === 1 ? 'está marcado el que más tiene' : `están marcados los ${pre.size} que más tienen`} que ver (mismo proveedor, material y fecha); revisa y enlaza.` : ' No hay conduces sin orden de este proveedor y material: cuando llegue, súbelo.');
  return `<p class="usage">${esc(head)}</p><div class="o-picks">${rel.map(({ c, ok }) => `<label class="o-pick chk${ok ? '' : ' far'}"><input type="checkbox" data-cpk value="${esc(c.id)}"${pre.has(c.id) ? ' checked' : ''}><span class="o-pick-t"><b>${esc(condTitle(c))}${c.supplier ? ' · ' + esc(c.supplier) : ''}</b><small>${esc([condMeta(c), c.projectId && D.projById.get(c.projectId) ? D.projById.get(c.projectId).name : ''].filter(Boolean).join(' · ') || 'Sin datos')}</small></span><span class="num">${isNum(c.total) ? esc(money(c.total, c.currency)) : ''}</span></label>`).join('')}</div><div class="actions"><button type="button" class="btn sm primary" data-act="order-link-conds" data-order="${esc(o.id)}">Enlazar los marcados</button></div>`;
}
function refreshOrderCondBox(orderId) {
  setTimeout(() => {
    const card = $('#o-conds'), D = derive(), o = D.orderById.get(orderId);
    if (!o || !S.sheet || S.sheet.type !== 'order' || S.sheet.id !== orderId) return;
    const html = orderCondBoxHTML(o, D, canEdit() && o.status !== 'anulada');
    if (card) card.outerHTML = html || '<div id="o-conds" hidden></div>';
  }, 200);
}
function refreshOrderSheet(D) {
  const sh = S.sheet;
  if (!sh || sh.type !== 'order' || !sh.id || sh.dirty) return;
  const o = D.orderById.get(sh.id);
  if (!o) { if (S.got.orders && sh.sig) closeSheet(); return; }
  if (orderSig(o, D) !== sh.sig) openOrder(o.id, true);
}
function openOrder(id, keepScroll, copyFrom) {
  const D = derive();
  const o = id ? D.orderById.get(id) : null;
  if (id && !o) return;
  const src = !o && copyFrom ? D.orderById.get(copyFrom) : null;
  const edit = canEdit() && (!o || o.status !== 'anulada');
  const dis = edit ? '' : 'disabled';
  const pf = S.tab === 'ordenes' ? S.orderProject : S.projectFilter;
  const projId = o ? o.projectId : src ? src.projectId : pf !== 'all' && pf !== 'none' ? pf : '';
  // Lo que se repite de la última orden de la misma obra: lugar de entrega, quién pide y departamento.
  const lastOf = (pid, f) => { const p = D.orders.find((x) => x.projectId === pid && x[f]); return p ? p[f] : ''; };
  const data = o || (src
    ? { number: nextOrderNumber(), date: todayISO(), projectId: src.projectId, requestedBy: src.requestedBy || '', supplier: src.supplier || '', neededDate: '', place: src.place || '', department: src.department || '', items: (src.items || []).map((x) => ({ ...x })), notes: src.notes || '' }
    : { number: nextOrderNumber(), date: todayISO(), projectId: projId, requestedBy: projId ? lastOf(projId, 'requestedBy') : '', supplier: '', neededDate: '', place: projId ? lastOf(projId, 'place') : '', department: (projId && lastOf(projId, 'department')) || (D.orders[0] && D.orders[0].department) || '', items: [], notes: '' });
  const items = (data.items || []).slice();
  if (edit) for (let k = Math.max(1, 3 - items.length); k > 0; k--) items.push({});
  const opts = D.projects.map((p) => `<option value="${esc(p.id)}"${p.id === data.projectId ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
  const invs = o ? D.invByOrder.get(o.id) || [] : [];
  const dl = (idn, arr) => `<datalist id="${idn}">${arr.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;
  const signed = o && o.signedFileId;
  const signedThumb = signed ? o.signedThumbId || (String(o.signedFileType).startsWith('image/') ? o.signedFileId : null) : null;
  const statusText = !o ? '' : o.status === 'autorizada' ? 'Firmada y sellada' + (o.signedAt ? ' el ' + fmtDate(o.signedAt) : '') + '.' : o.status === 'enviada' ? 'Falta adjuntar la copia firmada y sellada.' : o.status === 'anulada' ? 'Esta orden está anulada.' : o.entrega ? 'Se entregó sin firmar.' : 'Todavía no has sacado el PDF.';
  const entText = o && o.entrega ? ` Se entregó con ${monthName(o.mes).toLowerCase()} el ${fmtDate(o.entrega.date)}${o.entrega.to ? ' a ' + o.entrega.to : ''}${orderHasInv(o, D) ? '' : ', sin factura: ya no sale como pendiente'}.` : '';
  const fill = edit && ai.hasKey() ? `<details class="edit" id="o-fill"${!o && !src ? ' open' : ''}><summary>Llenar desde el mensaje del pedido</summary><div class="fields"><div class="field full"><label for="o-msg">Pega aquí el mensaje (por ejemplo, de WhatsApp)</label><textarea id="o-msg" rows="4" maxlength="4000" placeholder="Ej.: Necesito para mañana en Capri 2: 10 fundas de cemento, 20 varillas de 3/8 y 2 galones de pintura blanca"></textarea></div><div class="actions full"><button type="button" class="btn primary" data-act="order-paste">Pegar y llenar</button><button type="button" class="btn" data-act="order-fill">Llenar con el mensaje</button><button type="button" class="btn" data-act="order-fill-photo">Usar una foto de la lista</button></div><p class="usage full" id="o-fill-status"></p></div></details>` : '';
  const signedBox = o ? `<div class="card"><h2>Orden firmada y sellada</h2>${signed ? `<button type="button" class="preview" data-act="order-view-signed" data-id="${esc(o.id)}">${signedThumb ? `<img src="${esc(assetUrl(signedThumb))}" alt="">` : '<span class="ph">PDF</span>'}<span class="preview-tag">Ver</span></button>` : `<p class="hint">Cuando la firmen y la sellen, tómale una foto y adjúntala aquí${S.settings.orderQr !== false ? ', o agrégala con <b>+</b> desde Facturas: la app reconoce el código QR de la orden y la adjunta sola' : ''}. Esa copia es la que va con la factura en el PDF del pago.</p>`}<div class="actions">${signed ? `<button type="button" class="btn" data-act="order-share-signed" data-id="${esc(o.id)}">${ICON.share} Compartir la firmada</button>` : ''}${edit ? `<button type="button" class="btn" data-act="order-signed">${ICON.plus} ${signed ? 'Cambiar la copia firmada' : 'Adjuntar la orden firmada'}</button>` : ''}</div></div>` : '';
  const repeat = o && canEdit() ? `<div><button type="button" class="btn sm" data-act="order-repeat" data-id="${esc(o.id)}">Repetir esta orden</button></div>` : '';
  const copyNote = src ? `<div class="msg hint"><span>Copia de la orden <b>${esc(orderNo(src))}</b>. Revisa las cantidades antes de guardar.</span></div>` : '';
  const invBox = o ? orderInvBoxHTML(o, D, edit) : '';
  const condBox = o ? orderCondBoxHTML(o, D, edit) : '';
  const prevScroll = keepScroll && $('.sheet-b') ? $('.sheet-b').scrollTop : 0;
  const danger = o && canEdit() ? `<div>${invs.length ? (o.status !== 'anulada' ? '<button type="button" class="btn danger sm" data-act="order-annul">Anular orden</button>' : '') : `<button type="button" class="btn danger sm" data-act="order-del">${ICON.trash} Eliminar orden</button>`}</div><div id="o-confirm" hidden></div>` : '';
  openSheet(`<form id="order-form" data-id="${o ? esc(o.id) : ''}" autocomplete="off">${sheetHead(o ? esc(orderNo(o)) : 'Nueva orden de compra')}
    <div class="sheet-b">
      ${copyNote}
      ${o ? `<div class="status-line"><span class="pill o-${o.status}">${ORDER_LABEL[o.status]}</span><span>${esc(statusText + entText)}</span></div>` : ''}
      ${fill}
      <div class="fields">
        <div class="field"><label for="o-no">No. de orden</label><input id="o-no" class="mono" value="${esc(orderNo(data))}" disabled></div>
        <div class="field"><label for="o-date">Fecha</label><input id="o-date" type="date" value="${esc(data.date || '')}" ${dis}>${o && orderMadeLong(o) ? `<small class="help" id="o-made">${esc(orderMadeLong(o))}</small>` : ''}</div>
        <div class="field full"><label for="o-proj">Proyecto / obra</label><select id="o-proj" ${dis}><option value="">Elige la obra</option>${opts}</select></div>
        <div class="field"><label for="o-by">Solicitado por</label><input id="o-by" list="dl-people" maxlength="80" value="${esc(data.requestedBy || '')}" ${dis}></div>
        <div class="field"><label for="o-dept">Departamento</label><input id="o-dept" list="dl-depts" maxlength="60" value="${esc(data.department || '')}" ${dis}></div>
        <div class="field full"><label for="o-sup">Proveedor</label><input id="o-sup" list="dl-sups" maxlength="120" value="${esc(data.supplier || '')}" ${dis}><small class="help" id="o-sup-help">${esc(supInfoLine(data.supplier ? supDirFind(data.supplier) : null))}</small></div>
        <div class="field"><label for="o-need">Fecha requerida</label><input id="o-need" type="date" value="${esc(data.neededDate || '')}" ${dis}></div>
        <div class="field"><label for="o-place">Lugar de entrega</label><input id="o-place" maxlength="120" value="${esc(data.place || '')}" ${dis}></div>
      </div>
      <h3 class="h2">Artículos o materiales</h3>
      <div id="o-items" class="o-items">${items.map((it, k) => itemRowHTML(it, k + 1, dis)).join('')}</div>
      ${edit ? `<div><button type="button" class="btn sm" data-act="order-add-item">${ICON.plus} Agregar artículo</button></div>` : ''}
      <p class="usage" id="o-est">${esc(estText(data.items || []))}</p>
      <div class="field"><label for="o-notes">Observaciones / instrucciones especiales</label><textarea id="o-notes" rows="2" maxlength="300" ${dis}>${esc(data.notes || '')}</textarea></div>
      ${signedBox}
      ${condBox}
      ${invBox}
      ${repeat}
      ${danger}
    </div>
    <div class="sheet-f">${edit ? '<button type="submit" class="btn">Guardar</button>' : ''}<button type="button" class="btn primary" data-act="order-pdf">${ICON.down} ${edit ? 'Guardar y sacar PDF' : 'Sacar PDF'}</button></div>
  </form>${dl('dl-units', uniqList([...UNITS, ...D.orders.flatMap((x) => (x.items || []).map((it) => it.unit))]))}${dl('dl-people', uniqList(D.orders.map((x) => x.requestedBy)))}${supDatalist('dl-sups')}${dl('dl-depts', uniqList(D.orders.map((x) => x.department)))}${dl('dl-items', uniqList(D.orders.flatMap((x) => (x.items || []).map((it) => it.desc))).slice(0, 400))}`, { type: 'order', id: o ? o.id : null, dirty: !!src, sig: o ? orderSig(o, D) : null });
  if (keepScroll && $('.sheet-b')) $('.sheet-b').scrollTop = prevScroll;
}
// Facturas de la orden: abrirlas, quitarlas, o enlazar una que llegó por separado.
function orderInvBoxHTML(o, D, edit) {
  const invs = D.invByOrder.get(o.id) || [];
  const rows = invs.map((i) => `<div class="o-inv"><button type="button" class="link" data-act="open-inv" data-id="${esc(i.id)}">${esc((i.supplier || 'Factura') + (i.number ? ' · ' + RD.normNcf(i.number) : '') + ' · ' + money(i.amount, i.currency))}</button>${edit ? `<button type="button" class="btn ghost sm" data-act="order-unlink-inv" data-id="${esc(i.id)}" data-order="${esc(o.id)}">Quitar</button>` : ''}</div>`).join('');
  const linkBtn = edit ? `<div><button type="button" class="btn sm" data-act="order-link-open" data-id="${esc(o.id)}">${ICON.plus} Enlazar una factura</button></div><div id="o-link-box" hidden></div>` : '';
  if (!invs.length && !linkBtn) return '';
  const qi = orderQtyIssues(o, D);
  const qmsg = qi.length ? `<div class="msg warn">${ICON.alert}<span>${qi.map((x) => `Los conduces traen <b>${esc(fmtQty(x.delivered))}${x.unit ? ' ' + esc(x.unit) : ''}</b> de ${esc(x.desc)} y la orden pidió ${esc(fmtQty(x.ordered))}.`).join(' ')}</span></div>` : '';
  const mt = o.status !== 'anulada' && !o.entrega ? orderMatchHTML(o, D, edit, invs.length) : '';
  return `<div class="card" id="o-invs"><h2>Facturas de esta orden</h2>${qmsg}${invs.length ? `<div class="list">${rows}</div>` : '<p class="hint">Todavía no tiene facturas. Si la factura llegó por separado, enlázala aquí.</p>'}${mt}${linkBtn}</div>`;
}
// ¿En qué factura vino? Las facturas del proveedor que traen lo que pidió la orden (el mismo material y, si lo dice, la
// misma medida, como 3/8 o 1/2): para cuando la factura llegó después o el pedido llegó en varias entregas.
const FRAC_RE = /\d+\s*\/\s*\d+/g;
const fracsOf = (t) => (String(t || '').match(FRAC_RE) || []).map((x) => x.replace(/\s+/g, ''));
const itemKeyCache = new WeakMap();
function itemKeys(x) { let k = itemKeyCache.get(x); if (!k) { k = { w: matWords(x.desc), f: fracsOf(x.desc) }; itemKeyCache.set(x, k); } return k; }
function sameItem(a, b) {
  const ka = itemKeys(a), kb = itemKeys(b);
  if (!ka.w.length || !kb.w.length) return false;
  if (!ka.w.some((w) => kb.w.some((x) => x === w || (w.length >= 5 && x.length >= 5 && (x.startsWith(w) || w.startsWith(x)))))) return false;
  return !(ka.f.length && kb.f.length && !ka.f.some((x) => kb.f.includes(x)));
}
const sameSupOf = (o, i, D) => !o.supplier || !i.supplier || sameName(o.supplier, i.supplier) || (!!i.rnc && (D.namesByRnc.get(i.rnc) || []).some((n) => sameName(o.supplier, n)));
const sameObraOf = (o, i) => !o.projectId || !i.projectId || i.projectId === o.projectId;
function orderInvMatches(o, D) {
  const want = (o.items || []).filter((x) => x && itemKeys(x).w.length);
  if (!want.length) return { want: 0, list: [] };
  const linked = new Set((D.invByOrder.get(o.id) || []).map((i) => i.id)), has = linked.size > 0;
  const near = (i) => (ymd(i.date) && ymd(o.date) ? Math.abs(daysBetween(o.date, i.date)) : 9999);
  const list = [];
  for (const i of D.invoices) {
    if (linked.has(i.id) || !Array.isArray(i.items) || !i.items.length || i.notInvoice || !sameObraOf(o, i) || !sameSupOf(o, i, D)) continue;
    // Si la orden ya tiene factura, solo las que no tienen orden (otra entrega del mismo pedido).
    if (has && i.orders.length) continue;
    const got = want.filter((w) => i.items.some((x) => sameItem(w, x))).length;
    if (got) list.push({ inv: i, got, its: i.items.filter((x) => want.some((w) => sameItem(w, x))) });
  }
  list.sort((a, b) => (a.inv.orders.length ? 1 : 0) - (b.inv.orders.length ? 1 : 0) || b.got - a.got || near(a.inv) - near(b.inv));
  return { want: want.length, list: list.slice(0, 6) };
}
// En la lista de órdenes: las que no tienen factura pero hay una factura sin orden, del mismo proveedor y obra, que trae
// todo lo que pidieron («Puede estar en la factura NCF …»).
function orderHintsFor(list, D) {
  const idx = new Map(), out = new Map();
  for (const i of D.invoices) {
    if (i.orders.length || i.notInvoice || !Array.isArray(i.items) || !i.items.length) continue;
    const k = supKey(i.supplier);
    if (!k) continue;
    const a = idx.get(k) || []; a.push(i); idx.set(k, a);
  }
  if (!idx.size) return out;
  for (const o of list) {
    if (o.status === 'anulada' || o.entrega || (D.invByOrder.get(o.id) || []).length) continue;
    const want = (o.items || []).filter((x) => x && itemKeys(x).w.length);
    if (!want.length) continue;
    const c = (idx.get(supKey(o.supplier)) || []).filter((i) => sameObraOf(o, i) && want.every((w) => i.items.some((x) => sameItem(w, x))));
    if (c.length) out.set(o.id, c);
  }
  return out;
}
const orderHintText = (c) => (c.length > 1 ? `Puede estar en ${c.length} facturas que ya tienes` : c[0].number ? `Puede estar en la factura NCF ${RD.normNcf(c[0].number)}` : `Puede estar en una factura del ${fmtDate(c[0].date) || 'proveedor'}`);
const orderUnread = (o, D) => D.invoices.filter((i) => itemsMissing(i) && sameObraOf(o, i) && sameSupOf(o, i, D) && !(i.orders || []).some((x) => x.id === o.id));
function orderMatchHTML(o, D, edit, has) {
  const m = orderInvMatches(o, D);
  const unread = edit ? orderUnread(o, D).length : 0;
  if (!m.list.length && !unread) return '';
  const rows = m.list.map((x) => {
    const i = x.inv;
    const sub = [o.supplier && sameName(o.supplier, i.supplier) ? '' : i.supplier, fmtDate(i.date), money(i.amount, i.currency), i.order ? 'ya está en ' + orderNo(i.order) : 'sin orden'].filter(Boolean).join(' · ');
    const what = x.got === m.want ? (m.want === 1 ? 'Trae lo que pidió' : `Trae los ${m.want} artículos`) : `Trae ${x.got} de los ${m.want} artículos`;
    return `<div class="o-mrow"><button type="button" class="o-pick" data-act="open-inv" data-id="${esc(i.id)}"><span><b class="mono">${esc(i.number ? 'NCF ' + RD.normNcf(i.number) : 'Factura sin NCF')}</b><small>${esc(sub)}</small><small class="o-mits">${esc(what + ': ' + x.its.slice(0, 3).map(itemLine).join(' · ') + (x.its.length > 3 ? '…' : ''))}</small></span></button>${edit ? `<button type="button" class="btn sm" data-act="order-link-inv" data-id="${esc(i.id)}" data-order="${esc(o.id)}">Enlazar</button>` : ''}</div>`;
  }).join('');
  const more = unread ? `<p class="usage">${unread === 1 ? 'Una factura' : unread + ' facturas'}${o.supplier ? ' de este proveedor' : ''} todavía no ${unread === 1 ? 'tiene' : 'tienen'} sus artículos leídos, así que aquí no se ve lo que ${unread === 1 ? 'trae' : 'traen'}${itemsAutoOn() && ai.hasKey() ? ' (se están leyendo solos)' : ''}. <button type="button" class="link" data-act="items-read-order" data-id="${esc(o.id)}"${S.itemsProg ? ' disabled' : ''}>${itemsAutoOn() && ai.hasKey() ? 'Leer estas ya' : 'Leer sus artículos'}</button></p>` : '';
  return `<div class="o-match" id="o-match"><h3 class="h3">${has ? '¿Llegó otra parte en otra factura?' : '¿En qué factura vino?'}</h3>${rows ? `<p class="usage">${has ? 'Facturas sin orden' : 'Facturas'}${o.supplier ? ' de ' + esc(o.supplier) : ''} que traen lo que pidió esta orden:</p><div class="o-mlist">${rows}</div>` : ''}${more}</div>`;
}
function orderLinkResultsHTML(orderId, q) {
  const D = derive();
  const o = D.orderById.get(orderId);
  if (!o) return '';
  const same = (i) => sameName(o.supplier, i.supplier) || (!!i.rnc && (D.namesByRnc.get(i.rnc) || []).some((n) => sameName(o.supplier, n)));
  const score = (i) => (same(i) ? 2 : 0) + (o.projectId && i.projectId === o.projectId ? 1 : 0);
  const nq = norm(q);
  let list = D.invoices.filter((i) => !i.orderId || (same(i) && !(i.orders || []).some((x) => x.id === o.id)));
  if (nq) list = list.filter((i) => norm([i.supplier, i.number, i.rnc, i.concept, i.project && i.project.name, isNum(i.amount) ? String(i.amount) : ''].join(' ')).includes(nq));
  list.sort((a, b) => score(b) - score(a) || String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));
  const rows = list.slice(0, 30).map((i) => `<button type="button" class="o-pick" data-act="order-link-inv" data-id="${esc(i.id)}" data-order="${esc(o.id)}"><span><b>${esc(i.supplier || 'Factura sin datos')}</b><small>${esc([i.number ? 'NCF ' + RD.normNcf(i.number) : '', fmtDate(i.date), i.project ? i.project.name : 'Sin proyecto'].filter(Boolean).join(' · '))}</small></span><span class="num">${esc(money(i.amount, i.currency))}</span></button>`).join('');
  if (!rows) return `<p class="hint">${nq ? 'Ninguna factura sin orden coincide con la búsqueda.' : 'No hay facturas sin orden. Si la factura está en otra orden, cámbiala desde la factura.'}</p>`;
  return `<div class="o-picks">${rows}</div>${list.length > 30 ? `<p class="usage">Se muestran 30 de ${list.length}; usa el buscador.</p>` : ''}`;
}
function openOrderLinkBox(orderId) {
  const box = $('#o-link-box');
  if (!box) return;
  box.hidden = false;
  box.innerHTML = `<div class="field"><label for="o-link-q">Facturas sin orden (primero las de este proveedor y esta obra)</label><input id="o-link-q" type="search" placeholder="Buscar proveedor, NCF o monto" autocomplete="off" data-order="${esc(orderId)}"></div><div id="o-link-results">${orderLinkResultsHTML(orderId, '')}</div>`;
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
// Después de enlazar o quitar: se redibuja la tarjeta de facturas (aunque haya cambios sin guardar en la orden).
function refreshOrderInvBox(orderId) {
  setTimeout(() => {
    const card = $('#o-invs');
    if (!card || !S.sheet || S.sheet.type !== 'order' || S.sheet.id !== orderId) return;
    const D = derive();
    const o = D.orderById.get(orderId);
    if (!o) return;
    card.outerHTML = orderInvBoxHTML(o, D, canEdit() && o.status !== 'anulada');
    if (S.sheet) S.sheet.sig = S.sheet.dirty ? S.sheet.sig : orderSig(o, D);
  }, 80);
}
function renumberItems(box) { $$('[data-row]', box || $('#o-items') || document).forEach((r, k) => { r.querySelector('.o-n').textContent = String(k + 1); }); }
function addItemRow(it = {}, sel = '#o-items') { const box = $(sel); if (!box) return; box.insertAdjacentHTML('beforeend', itemRowHTML(it, box.children.length + 1, '')); renumberItems(box); }
function collectItems(box = '#o-items') {
  return $$(box + ' [data-row]').map((r) => {
    const qtyRaw = r.querySelector('[data-f="qty"]').value.trim();
    const qty = /^\d+([.,]\d+)?$/.test(qtyRaw) ? parseAmount(qtyRaw) : qtyRaw.slice(0, 12);
    const pr = r.querySelector('[data-f="price"]');
    const price = pr && pr.value.trim() ? parseAmount(pr.value) : null;
    return { qty, unit: r.querySelector('[data-f="unit"]').value.trim().slice(0, 20), desc: r.querySelector('[data-f="desc"]').value.trim().slice(0, 160), price: isNum(price) && price >= 0 ? round2(price) : null, ...(pr && pr.dataset.src && isNum(price) ? { priceSrc: pr.dataset.src } : {}) };
  }).filter((x) => x.desc || x.qty !== '');
}
async function saveOrder(thenPdf) {
  const f = $('#order-form');
  if (!f) return null;
  const id = f.dataset.id;
  const prev = id ? S.orders.find((x) => x.id === id) : null;
  if (prev && prev.status === 'anulada') { if (thenPdf) await makeOrderPdf(prev); return prev; }
  const items = collectItems();
  const projectId = $('#o-proj').value;
  if (!projectId) { toast('Elige el proyecto u obra.'); $('#o-proj').focus(); return null; }
  if (!items.length) { toast('Agrega al menos un artículo.'); return null; }
  const date = $('#o-date').value, need = $('#o-need').value;
  const data = {
    date: ymd(date) ? date : todayISO(), projectId,
    requestedBy: $('#o-by').value.trim().slice(0, 80), department: $('#o-dept').value.trim().slice(0, 60),
    supplier: $('#o-sup').value.trim().slice(0, 120), neededDate: ymd(need) ? need : '', place: $('#o-place').value.trim().slice(0, 120),
    items: items.slice(0, 200), notes: $('#o-notes').value.trim().slice(0, 300), updatedAt: new Date().toISOString(),
  };
  let full = null;
  const ok = await write(async () => {
    if (prev) { await db.doc('orders/' + id).update(data); full = { ...prev, ...data }; }
    else {
      const ref = db.collection('orders').doc();
      full = { ...data, number: nextOrderNumber(), status: 'borrador', createdAt: new Date().toISOString() };
      await ref.set(full);
      full.id = ref.id;
    }
  }, thenPdf ? '' : 'Orden guardada');
  if (!ok) return null;
  if (S.sheet && S.sheet.type === 'order') { S.sheet.dirty = false; S.sheet.id = full.id; f.dataset.id = full.id; }
  scheduleLink();
  if (thenPdf) await makeOrderPdf(full); else closeSheet();
  return full;
}
async function orderPdfAction() {
  const f = $('#order-form');
  if (!f) return;
  if (canEdit()) { await saveOrder(true); return; }
  const o = S.orders.find((x) => x.id === f.dataset.id);
  if (o) makeOrderPdf(o);
}
async function makeOrderPdf(o) {
  try {
    const bytes = await buildOrderPdf(o);
    if (canEdit() && (!o.status || o.status === 'borrador')) await db.doc('orders/' + o.id).update({ status: 'enviada' }).catch(() => {});
    deliverFile(new Blob([bytes], { type: 'application/pdf' }), fileSafe(`Orden de compra ${orderNo(o)}${o.supplier ? ' - ' + o.supplier : ''}`) + '.pdf');
  } catch (e) {
    console.error(e);
    toast('No se pudo preparar el PDF de la orden.');
  }
}
function orderConfirm(text, act, label) {
  const box = $('#o-confirm');
  if (!box) return;
  box.hidden = false;
  box.innerHTML = `<div class="confirm"><p>${esc(text)}</p><div class="actions"><button type="button" class="btn danger solid" data-act="${act}">${esc(label)}</button><button type="button" class="btn" data-act="order-confirm-no">Cancelar</button></div></div>`;
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
async function deleteOrder(id) {
  const o = S.orders.find((x) => x.id === id);
  if (!o) return;
  if (S.invoices.some((i) => orderIdsOf(i).includes(id))) { toast('Tiene facturas enlazadas; mejor anúlala.'); return; }
  if (!(await write(async () => { await toTrash('order', o, [orderNo(o), o.supplier].filter(Boolean).join(' · ')); await db.doc('orders/' + id).delete(); }))) return;
  closeSheet();
  toastAct('Orden movida a la papelera', 'Deshacer', () => undoTrash('order', id));
}
async function saveSignedCopy(o, blob, ftype, thumb) {
  const up = await assets.upload(blob, { type: ftype });
  let thumbId = null;
  if (thumb) { try { thumbId = (await assets.upload(thumb, { type: 'image/jpeg' })).id; } catch (e) { console.warn('miniatura', e); } }
  const old = [o.signedFileId, o.signedThumbId].filter(Boolean);
  await dbw(() => db.doc('orders/' + o.id).update({ signedFileId: up.id, signedFileType: ftype, signedThumbId: thumbId, signedAt: todayISO(), status: o.status === 'anulada' ? 'anulada' : 'autorizada' }));
  for (const a of old) { try { await assets.delete(a); } catch (e) { /* ya no existe */ } }
}
async function attachSigned(orderId, file) {
  let o = S.orders.find((x) => x.id === orderId);
  if (!o) return;
  toast('Guardando la copia firmada…');
  try {
    const name = String(file.name || ''), type = String(file.type || '').toLowerCase();
    const isPdf = type === 'application/pdf' || /\.pdf$/i.test(name);
    let blob, ftype, thumb = null, qr = null;
    if (isPdf) {
      const bytes = await file.arrayBuffer();
      blob = new Blob([bytes], { type: 'application/pdf' });
      ftype = 'application/pdf';
      let r = null;
      try { r = await inspectPdf(bytes); thumb = r.thumb; qr = r.qr; } catch (e) { console.warn('miniatura', e); }
      if (r && r.creator === PDF_CREATOR) throw new UserError('Ese es el PDF de la orden sin firmar. Adjunta la foto o el escaneo de la orden ya firmada y sellada.');
    } else {
      const r = await prepImage(file);
      blob = r.blob; qr = r.qr;
      ftype = 'image/jpeg';
    }
    // Si la foto trae el código QR de otra orden, se adjunta a esa.
    const other = qr && qr.kind === 'order' && qr.id !== o.id ? S.orders.find((x) => x.id === qr.id) : null;
    if (other) o = other;
    await saveSignedCopy(o, blob, ftype, thumb);
    toast(other ? `Esa foto es de la orden ${orderNo(other)}: quedó adjunta a esa.` : 'Copia firmada guardada');
  } catch (e) {
    console.error(e);
    toast(e instanceof UserError ? e.message : 'No se pudo guardar la copia. Intenta de nuevo.');
  }
}
async function pasteOrderMessage(btn) {
  const box = $('#o-msg');
  if (!box) return;
  let txt = '';
  try { if (navigator.clipboard && navigator.clipboard.readText) txt = await navigator.clipboard.readText(); } catch (e) { txt = ''; }
  if (!String(txt).trim()) {
    const st = $('#o-fill-status');
    if (st) st.textContent = 'No se pudo leer lo que copiaste. Mantén presionado el cuadro, toca Pegar y luego «Llenar con el mensaje».';
    box.focus();
    return;
  }
  box.value = String(txt).slice(0, 4000);
  fillOrderFromMessage(btn, null);
}
async function shareSigned(id) {
  const o = S.orders.find((x) => x.id === id);
  if (!o || !o.signedFileId) return;
  try {
    const b = await getBlob(o.signedFileId);
    const pdf = o.signedFileType === 'application/pdf';
    deliverFile(new Blob([await b.arrayBuffer()], { type: pdf ? 'application/pdf' : 'image/jpeg' }), fileSafe(`Orden de compra ${orderNo(o)} firmada${o.supplier ? ' - ' + o.supplier : ''}`) + (pdf ? '.pdf' : '.jpg'));
  } catch (e) {
    console.error(e);
    toast('No se pudo preparar el archivo.');
  }
}
async function linkOrder(invId, orderId, okMsg = 'Orden asignada') {
  const inv = S.invoices.find((x) => x.id === invId), o = S.orders.find((x) => x.id === orderId);
  if (!inv || !o) return;
  const upd = fillFromOrder({}, inv, o);
  upd.orderAuto = false;
  upd.noOrder = false;
  upd.orderOff = false;
  if (!(await write(() => db.doc('invoices/' + invId).update(upd), okMsg))) return;
  if (S.sheet && S.sheet.type === 'inv' && S.sheet.id === invId && S.sheet.dirty) {
    if ($('#f-order')) $('#f-order').value = orderId;
    if (upd.projectId && $('#f-proj') && !$('#f-proj').value) $('#f-proj').value = upd.projectId;
    if (upd.supplier && $('#f-sup') && !$('#f-sup').value.trim()) $('#f-sup').value = upd.supplier;
  }
}
const ORDER_SCHEMA = {
  type: 'object',
  properties: {
    solicitado_por: { type: 'string' }, proyecto: { type: 'string' }, proveedor: { type: 'string' }, fecha_requerida: { type: 'string' },
    lugar_entrega: { type: 'string' }, departamento: { type: 'string' }, observaciones: { type: 'string' },
    articulos: { type: 'array', items: { type: 'object', properties: { cantidad: { type: 'string' }, unidad: { type: 'string' }, descripcion: { type: 'string' } }, required: ['cantidad', 'unidad', 'descripcion'], additionalProperties: false } },
  },
  required: ['solicitado_por', 'proyecto', 'proveedor', 'fecha_requerida', 'lugar_entrega', 'departamento', 'observaciones', 'articulos'],
  additionalProperties: false,
};
async function fillOrderFromMessage(btn, photo) {
  const msg = $('#o-msg') ? $('#o-msg').value.trim() : '';
  const status = $('#o-fill-status');
  if (!msg && !photo) { if (status) status.textContent = 'Primero pega el mensaje o elige una foto.'; return; }
  if (btn) btn.disabled = true;
  if (status) status.textContent = 'Leyendo el pedido…';
  try {
    const image = photo ? (await prepImage(photo)).blob : null;
    const names = S.projects.map((p) => p.name).filter(Boolean);
    const prompt = [
      'Este es un pedido de materiales que alguien de una obra le hizo a compras de una constructora en República Dominicana' + (image ? ' (la imagen adjunta es una foto de la lista o del mensaje)' : '') + '. Saca los datos para llenar una orden de compra.',
      msg ? `Mensaje:\n<<<\n${msg.slice(0, 4000)}\n>>>` : '',
      `Fecha de hoy: ${todayISO()} (úsala para entender "mañana", "el lunes", etc.).`,
      'Proyectos u obras que existen: ' + (names.length ? JSON.stringify(names.slice(0, 200)) : '(ninguno)'),
      'Unidades de uso común: ' + UNITS.join(', ') + '.',
      'Llena cada campo así (usa "" si el dato no aparece):',
      '- solicitado_por: nombre de quien pide.',
      '- proyecto: la obra; si coincide con una de la lista (aunque esté escrita distinto, por ejemplo "capri II" y "Capri 2"), escribe el nombre exacto de la lista.',
      '- proveedor: a quién se le compra, si lo dice.',
      '- fecha_requerida: para cuándo lo necesitan, en AAAA-MM-DD.',
      '- lugar_entrega: dónde se entrega, si lo dice.',
      '- departamento: área que pide (por ejemplo Obra, Electricidad o Plomería), si se deduce.',
      '- observaciones: instrucciones especiales, máximo 200 caracteres.',
      '- articulos: un elemento por material, con cantidad (solo el número), unidad (de la lista si aplica) y descripción con medidas y especificaciones, sin repetir la cantidad.',
    ].filter(Boolean).join('\n');
    applyOrderFill(await ai.json(prompt, { images: image ? [image] : [], schema: ORDER_SCHEMA }));
    if (status) status.textContent = 'Listo. Revisa los datos antes de guardar.';
    if (S.sheet) S.sheet.dirty = true;
  } catch (e) {
    console.warn('pedido', e);
    if (status) status.textContent = { no_key: 'Falta la clave de API en Ajustes.', bad_key: 'La clave de API no funciona.', offline: 'No hay internet en este momento.' }[e && e.code] || 'No se pudo leer el pedido. Intenta de nuevo.';
  } finally { if (btn) btn.disabled = false; }
}
function applyOrderFill(out) {
  const o = out && typeof out === 'object' && !Array.isArray(out) ? out : {};
  const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' ? String(v) : '');
  const setIfEmpty = (sel, v) => { const el = $(sel); if (el && !el.value && v) el.value = v; };
  setIfEmpty('#o-by', s(o.solicitado_por, 80));
  setIfEmpty('#o-sup', s(o.proveedor, 120));
  setIfEmpty('#o-dept', s(o.departamento, 60));
  let need = s(o.fecha_requerida, 10);
  if (!ymd(need)) need = RD.dmyToIso(need);
  if (ymd(need)) setIfEmpty('#o-need', need);
  setIfEmpty('#o-notes', s(o.observaciones, 300));
  const pm = matchProject(s(o.proyecto, 80));
  if (pm && !$('#o-proj').value) $('#o-proj').value = pm.id;
  if (!$('#o-place').value) { const pid = $('#o-proj').value; const prev = pid ? S.orders.find((x) => x.projectId === pid && x.place) : null; setIfEmpty('#o-place', s(o.lugar_entrega, 120) || (prev ? prev.place : '')); }
  const items = Array.isArray(o.articulos) ? o.articulos : [];
  if (!items.length) return;
  for (const r of $$('#o-items [data-row]')) if (!['qty', 'unit', 'desc'].some((f) => r.querySelector(`[data-f="${f}"]`).value.trim())) r.remove();
  for (const it of items.slice(0, 100)) addItemRow({ qty: s(it && it.cantidad, 12), unit: s(it && it.unidad, 20), desc: s(it && it.descripcion, 160) });
  addItemRow();
}
function wrapText(text, f, size, width) {
  const lines = [];
  let cur = '';
  for (const w of pdfSafe(text).split(/\s+/).filter(Boolean)) {
    const t = cur ? cur + ' ' + w : w;
    if (f.widthOfTextAtSize(t, size) <= width) { cur = t; continue; }
    if (cur) lines.push(cur);
    cur = w;
    while (cur.length > 1 && f.widthOfTextAtSize(cur, size) > width) {
      let k = cur.length - 1;
      while (k > 1 && f.widthOfTextAtSize(cur.slice(0, k), size) > width) k--;
      lines.push(cur.slice(0, k));
      cur = cur.slice(k);
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
// PDF de la orden con el formato de la empresa (carta, encabezado, 12 renglones, firmas y nota).
async function buildOrderPdf(o, opts = {}) {
  const { PDFDocument, StandardFonts, rgb } = await pdflib();
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(pdfSafe('Orden de compra ' + orderNo(o)));
  doc.setCreator(PDF_CREATOR);
  const st = S.settings || {};
  const proj = S.projects.find((p) => p.id === o.projectId);
  const W = 612, H = 792, X0 = 38, X1 = 574;
  const NAVY = rgb(0.137, 0.255, 0.353), INK = rgb(0.1, 0.11, 0.13), VAL = rgb(0.04, 0.1, 0.3), GREY = rgb(0.42, 0.45, 0.5);
  const SEP = rgb(0.8, 0.82, 0.86), GRID = rgb(0.62, 0.67, 0.74), WHITE = rgb(1, 1, 1), RED = rgb(0.75, 0.15, 0.12), BLACK = rgb(0, 0, 0);
  const logo = await docLogo(doc);
  let qrm = null;
  if (st.orderQr !== false && o.id) { try { await loadScript(LIB.qrgen); qrm = window.QR.encode(orderQrText(o)); } catch (e) { console.warn('QR de la orden', e); } }
  const items = (o.items || []).filter((x) => x && (x.desc || (x.qty !== '' && x.qty != null)));
  const se = o.supplier ? supDirFind(o.supplier) : null;
  const supLine = se ? [se.rnc ? 'RNC ' + RD.fmtRnc(se.rnc) : '', se.phone ? 'Tel. ' + se.phone : '', se.contact ? 'Contacto: ' + se.contact : ''].filter(Boolean).join(' · ') : '';
  const per = 12;
  const nPages = Math.max(1, Math.ceil(items.length / per));
  const yy = (top) => H - top;
  const fitT = (s, f, size, w) => { let t = pdfSafe(s); if (f.widthOfTextAtSize(t, size) <= w) return t; while (t.length > 1 && f.widthOfTextAtSize(t + '…', size) > w) t = t.slice(0, -1); return t + '…'; };
  for (let pg = 0; pg < nPages; pg++) {
    const p = doc.addPage([W, H]);
    const text = (s, x, top, size, f = font, color = INK) => p.drawText(pdfSafe(s), { x, y: yy(top), size, font: f, color });
    const center = (s, cx, top, size, f = font, color = INK) => { const t = pdfSafe(s); p.drawText(t, { x: cx - f.widthOfTextAtSize(t, size) / 2, y: yy(top), size, font: f, color }); };
    const hline = (a, b, top, th = 0.6, color = SEP) => p.drawLine({ start: { x: a, y: yy(top) }, end: { x: b, y: yy(top) }, thickness: th, color });
    drawLogo(p, logo, X0, yy(22), 76, 40);
    if (st.company) center(st.company.toUpperCase(), W / 2, 54, 13.5, bold, NAVY);
    if (companyLine(st)) center(fitT(companyLine(st), font, 7.5, 330), W / 2, 65, 7.5, font, GREY);
    center('ORDEN DE COMPRA / SOLICITUD DE MATERIALES', W / 2, st.company ? 79 : 60, 10.5, bold, INK);
    if (opts.unsigned) text('COPIA SIN FIRMA', X0, 40, 9, bold, RED);
    if (qrm) {
      // Código de la orden: con él, la foto de la orden firmada se reconoce y se adjunta sola.
      const side = 56, m = side / qrm.size, qx = X1 - side, qtop = 20;
      for (let r = 0; r < qrm.size; r++) {
        for (let c = 0; c < qrm.size;) {
          if (!qrm.isDark(r, c)) { c++; continue; }
          let e = c;
          while (e < qrm.size && qrm.isDark(r, e)) e++;
          p.drawRectangle({ x: qx + c * m, y: yy(qtop + (r + 1) * m) - 0.04, width: (e - c) * m + 0.04, height: m + 0.08, color: BLACK });
          c = e;
        }
      }
      center(orderNo(o), qx + side / 2, qtop + side + 9, 6.5, font, GREY);
    }
    const field = (label, value, x, top, xEnd) => {
      text(label, x, top, 9, font, INK);
      const lx = x + font.widthOfTextAtSize(pdfSafe(label), 9) + 4;
      hline(lx, xEnd, top + 2, 0.6, INK);
      if (value) text(fitT(value, bold, 9.5, xEnd - lx - 4), lx + 2, top - 1, 9.5, bold, VAL);
    };
    [
      ['No. de orden:', orderNo(o), 'Fecha:', fmtDmy(o.date)],
      ['Proyecto / obra:', proj ? proj.name : '', 'Solicitado por:', o.requestedBy || ''],
      ['Proveedor:', o.supplier || '', 'Fecha requerida:', fmtDmy(o.neededDate)],
      ['Lugar de entrega:', o.place || '', 'Departamento:', o.department || ''],
    ].forEach(([l1, v1, l2, v2], k) => {
      const top = 117 + 28 * k;
      field(l1, v1, 44, top, 300);
      field(l2, v2, 322, top, X1 - 2);
      if (k === 2 && supLine) { const lx = 44 + font.widthOfTextAtSize('Proveedor:', 9) + 6; text(fitT(supLine, font, 6.5, 300 - lx - 2), lx, top + 9, 6.5, font, GREY); }
      hline(X0 + 2, X1, top + 11);
    });
    text('DETALLE DE LOS ARTÍCULOS O MATERIALES SOLICITADOS', 44, 237, 8.5, bold, INK);
    const tTop = 247.5, hH = 25.2, rH = 25, cols = [X0, 73, 147, 221, X1];
    const bodyTop = tTop + hH, bottom = bodyTop + rH * per;
    p.drawRectangle({ x: X0, y: yy(bodyTop), width: X1 - X0, height: hH, color: NAVY });
    center('No.', (cols[0] + cols[1]) / 2, tTop + 16, 8.5, bold, WHITE);
    center('Cantidad', (cols[1] + cols[2]) / 2, tTop + 16, 8.5, bold, WHITE);
    center('Unidad', (cols[2] + cols[3]) / 2, tTop + 16, 8.5, bold, WHITE);
    text('Descripción detallada / especificaciones', cols[3] + 7, tTop + 16, 8.5, bold, WHITE);
    for (let r = 0; r < per; r++) {
      const top = bodyTop + rH * r;
      const n = pg * per + r;
      center(String(n + 1), (cols[0] + cols[1]) / 2, top + 16, 9, font, INK);
      const it = items[n];
      if (!it) continue;
      if (it.qty !== '' && it.qty != null) center(fitT(fmtQty(it.qty), bold, 9.5, cols[2] - cols[1] - 6), (cols[1] + cols[2]) / 2, top + 16, 9.5, bold, VAL);
      if (it.unit) center(fitT(it.unit, font, 9, cols[3] - cols[2] - 6), (cols[2] + cols[3]) / 2, top + 16, 9, font, VAL);
      const lines = wrapText(it.desc || '', font, 9, cols[4] - cols[3] - 12);
      if (lines.length <= 1) text(lines[0] || '', cols[3] + 7, top + 16, 9, font, VAL);
      else { text(lines[0], cols[3] + 7, top + 11, 8.5, font, VAL); text(fitT(lines.slice(1).join(' '), font, 8.5, cols[4] - cols[3] - 12), cols[3] + 7, top + 21, 8.5, font, VAL); }
    }
    p.drawRectangle({ x: X0, y: yy(bottom), width: X1 - X0, height: bottom - tTop, borderColor: GRID, borderWidth: 0.8 });
    for (let r = 1; r < per; r++) hline(X0, X1, bodyTop + rH * r, 0.6, GRID);
    for (const cx of cols.slice(1, -1)) p.drawLine({ start: { x: cx, y: yy(tTop) }, end: { x: cx, y: yy(bottom) }, thickness: 0.6, color: GRID });
    if (pg < nPages - 1) continue;
    const obsLabel = 'Observaciones / instrucciones especiales:';
    text(obsLabel, 44, 596, 9, bold, INK);
    const ox = 44 + bold.widthOfTextAtSize(obsLabel, 9) + 4;
    hline(ox, X1 - 2, 598, 0.6, INK);
    const notes = wrapText(o.notes || '', font, 9, X1 - ox - 6);
    if (notes[0]) text(notes[0], ox + 2, 595, 9, font, VAL);
    if (notes.length > 1) { hline(44, X1 - 2, 612, 0.6, INK); text(fitT(notes.slice(1).join(' '), font, 9, X1 - 50), 46, 609, 9, font, VAL); }
    for (const [a, b, lbl] of [[53, 213, 'Firma del solicitante'], [243, 403, 'Autorizado por / firma'], [448, 544, 'Sello de la compañía']]) {
      hline(a, b, 628, 0.8, INK);
      center(lbl, (a + b) / 2, 642, 9, font, INK);
    }
    if (o.requestedBy) center(fitT(o.requestedBy, font, 8, 150), (53 + 213) / 2, 654, 8, font, GREY);
    const note = String(st.orderNote != null ? st.orderNote : DEFAULT_ORDER_NOTE).trim();
    if (note) {
      const lead = 'NOTA OBLIGATORIA: ';
      const lw = bold.widthOfTextAtSize(lead, 8.5) + 2;
      const words = pdfSafe(note).split(/\s+/).filter(Boolean);
      let first = '';
      while (words.length && font.widthOfTextAtSize(first ? first + ' ' + words[0] : words[0], 8.5) <= X1 - 2 - 44 - lw) first = first ? first + ' ' + words.shift() : words.shift();
      text(lead, 44, 671, 8.5, bold, INK);
      text(first, 44 + lw, 671, 8.5, font, INK);
      wrapText(words.join(' '), font, 8.5, X1 - 2 - 44).slice(0, 4).forEach((ln, k) => text(ln, 44, 684 + 13 * k, 8.5, font, INK));
    }
  }
  stampPages(doc, font, rgb, 'Orden de compra ' + orderNo(o), { x: X0, y: 20 });
  return doc.save();
}

/* ---------- membrete y pie de los documentos ---------- */
// Todos los PDF que se entregan llevan el mismo membrete (logo, empresa, RNC, dirección y teléfono) y el mismo pie
// (empresa, qué documento es, cuándo se generó y «Página X de Y»).
const companyLine = (st) => [st.companyRnc ? 'RNC ' + RD.fmtRnc(st.companyRnc) : '', st.address || '', st.phone ? 'Tel. ' + st.phone : ''].filter(Boolean).join('  ·  ');
async function docLogo(out) {
  const d = String((S.settings && S.settings.logo) || '');
  if (!d.startsWith('data:image/')) return null;
  try {
    const bytes = Uint8Array.from(atob(d.slice(d.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    return /^data:image\/png/.test(d) ? await out.embedPng(bytes) : await out.embedJpg(bytes);
  } catch (e) { console.warn('logo', e); return null; }
}
// El logo dentro de una caja (arriba a la izquierda): devuelve el ancho que ocupó.
function drawLogo(page, logo, x, yTop, maxW, maxH) {
  if (!logo) return 0;
  const s = Math.min(maxW / logo.width, maxH / logo.height);
  page.drawImage(logo, { x, y: yTop - logo.height * s, width: logo.width * s, height: logo.height * s });
  return logo.width * s + 10;
}
// Membrete a la izquierda y el nombre del documento a la derecha, con una raya debajo. Devuelve la «y» de la raya.
function drawLetterhead(page, k) {
  const { st, font, bold, rgb } = k, ink = rgb(0.08, 0.11, 0.16), grey = rgb(0.38, 0.42, 0.48), navy = rgb(0.137, 0.255, 0.353);
  const fitW = (s, f, size, w) => { let t = pdfSafe(s); while (t.length > 1 && f.widthOfTextAtSize(t, size) > w) t = t.slice(0, -1); return t; };
  const rw = Math.max(bold.widthOfTextAtSize(pdfSafe(k.title || ''), 10), k.sub ? font.widthOfTextAtSize(pdfSafe(k.sub), 9) : 0);
  const lx = k.x + drawLogo(page, k.logo, k.x, k.y + 2, 84, 38);
  const lw = k.xr - lx - rw - 16;
  let yy = k.y - 9;
  if (st.company) { page.drawText(fitW(st.company, bold, 12, lw), { x: lx, y: yy, size: 12, font: bold, color: navy }); yy -= 12; }
  for (const line of [companyLine(st), st.area || ''].filter(Boolean)) { page.drawText(fitW(line, font, 8, lw), { x: lx, y: yy, size: 8, font, color: grey }); yy -= 10; }
  if (k.title) { const t = pdfSafe(k.title); page.drawText(t, { x: k.xr - bold.widthOfTextAtSize(t, 10), y: k.y - 9, size: 10, font: bold, color: navy }); }
  if (k.sub) { const t = pdfSafe(k.sub); page.drawText(t, { x: k.xr - font.widthOfTextAtSize(t, 9), y: k.y - 22, size: 9, font, color: ink }); }
  const yl = Math.min(yy + 2, k.y - (k.logo ? 42 : 30));
  page.drawLine({ start: { x: k.x, y: yl }, end: { x: k.xr, y: yl }, thickness: 1.2, color: navy });
  return yl;
}
// Pie en las páginas hechas por la app (las fotos y los PDF adjuntos no se tocan, pero cuentan).
function stampPages(out, font, rgb, label, o = {}) {
  const pages = out.getPages(), grey = rgb(0.38, 0.42, 0.48), st = S.settings || {};
  const now = new Date(), when = `${fmtDmy(todayISO())} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const left = pdfSafe([st.company || '', label, 'Generado el ' + when + (st.preparedBy ? ' por ' + st.preparedBy : '')].filter(Boolean).join('  ·  '));
  pages.forEach((p, n) => {
    if (o.own && !o.own.has(p)) return;
    const { width } = p.getSize(), x = o.x || 42, y = o.y || 22, right = `Página ${n + 1} de ${pages.length}`;
    let t = left; const max = width - 2 * x - font.widthOfTextAtSize(right, 7.5) - 12;
    while (t.length > 1 && font.widthOfTextAtSize(t, 7.5) > max) t = t.slice(0, -1);
    p.drawText(t, { x, y, size: 7.5, font, color: grey });
    p.drawText(right, { x: width - x - font.widthOfTextAtSize(right, 7.5), y, size: 7.5, font, color: grey });
  });
}
// El monto en letras, como va en los documentos de pago: «Cincuenta mil ochocientos treinta pesos con 00/100».
function numLetras(n) {
  const U = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
  const Dz = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const Cn = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
  const apoc = (s) => s.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
  const lt1000 = (x) => { if (x === 100) return 'cien'; const r = x % 100; return [Cn[Math.floor(x / 100)], r < 30 ? U[r] : Dz[Math.floor(r / 10)] + (r % 10 ? ' y ' + U[r % 10] : '')].filter(Boolean).join(' '); };
  if (!n) return 'cero';
  const mill = Math.floor(n / 1e6), miles = Math.floor((n % 1e6) / 1000), r = n % 1000, out = [];
  if (mill) out.push(mill === 1 ? 'un millón' : apoc(lt1000(mill)) + ' millones');
  if (miles) out.push(miles === 1 ? 'mil' : apoc(lt1000(miles)) + ' mil');
  if (r) out.push(lt1000(r));
  return out.join(' ');
}
function montoEnLetras(v, cur = 'DOP') {
  if (!isNum(v) || Math.abs(v) >= 1e12) return '';
  const c = Math.round(Math.abs(v) * 100), ent = Math.floor(c / 100);
  const w = numLetras(ent).replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
  const unit = cur === 'USD' ? (ent === 1 ? 'dólar' : 'dólares') : cur === 'EUR' ? (ent === 1 ? 'euro' : 'euros') : ent === 1 ? 'peso' : 'pesos';
  const s = `${v < 0 ? 'menos ' : ''}${w}${ent && ent % 1e6 === 0 ? ' de' : ''} ${unit} con ${String(c % 100).padStart(2, '0')}/100`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const payNo = (p) => (p && Number(p.number) > 0 ? 'No. ' + String(p.number).padStart(4, '0') : '');
// Los pagos hechos antes de tener número lo reciben en el orden en que se crearon.
async function fixPayNumbers() {
  if (!canEdit() || !S.payments.some((p) => !(Number(p.number) > 0))) return;
  let n = S.payments.reduce((m, p) => Math.max(m, Number(p.number) || 0), 0);
  for (const p of [...S.payments].filter((x) => !(Number(x.number) > 0)).sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))) await db.doc('payments/' + p.id).update({ number: ++n });
}
// El logo de la empresa: se guarda pequeño, dentro de los ajustes (así pasa a los otros aparatos con la nube).
async function setLogo(file) {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
    const s = Math.min(1, 480 / img.width, 220 / img.height);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    let data = c.toDataURL('image/png');
    if (data.length > 220000) { const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); data = c.toDataURL('image/jpeg', 0.85); }
    if (await write(() => db.doc('settings/general').update({ logo: data }), 'Logo guardado: sale en los documentos')) { S.settings = { ...S.settings, logo: data }; const b = $('#logo-box'); if (b) b.innerHTML = logoBoxHTML(); }
  } catch (e) { console.error(e); toast('No se pudo leer esa imagen. Usa un PNG o JPG.'); }
}
const logoBoxHTML = () => (S.settings.logo ? `<img src="${esc(S.settings.logo)}" alt="Logo de la empresa" class="logo-prev"><button type="button" class="btn sm" data-act="logo-pick">Cambiar el logo</button><button type="button" class="btn sm ghost" data-act="logo-rm">Quitarlo</button>` : '<button type="button" class="btn sm" data-act="logo-pick">Poner el logo de la empresa</button><span class="usage">Sale arriba en los PDF (pagos, órdenes, traslados, planilla).</span>');

/* ---------- PDF para presentar ---------- */
const WIN = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
function pdfSafe(s) {
  let out = '';
  for (const ch of String(s ?? '').normalize('NFC')) {
    const c = ch.codePointAt(0);
    if ((c >= 0x20 && c <= 0x7E) || (c >= 0xA1 && c <= 0xFF && c !== 0xAD) || WIN.has(ch)) out += ch;
    else if (c === 0x09 || c === 0x0A || c === 0x0D || c === 0xA0 || (c >= 0x2000 && c <= 0x200A) || c === 0x202F || c === 0x205F || c === 0x3000) out += ' ';
    else if (c === 0xAD || c === 0x2010 || c === 0x2011 || c === 0x2212) out += '-';
    else if (c >= 0x200B && c <= 0x200F) out += '';
    else out += '?';
  }
  return out;
}
const isPng = (b) => { const u = new Uint8Array(b, 0, 4); return u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4E && u[3] === 0x47; };
// Nombres de archivo sin acentos ni signos raros: algunos navegadores descartan el nombre si los tiene.
function fileSafe(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ._(),-]+/g, '-').replace(/\s+/g, ' ').replace(/-+/g, '-').trim().slice(0, 110) || 'Pago'; }
function packageGroups(invs, D) {
  const groups = groupByProject(invs, D).map((g) => ({ ...g, items: [...g.items].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))) }));
  if (groups.length && groups[0].id === 'none') groups.push(groups.shift());
  return groups;
}
async function buildPackage(pay, D, onProgress) {
  const { PDFDocument, StandardFonts, rgb } = await pdflib();
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  out.setTitle(pdfSafe('Relación de facturas - ' + (pay.name || 'Pago')));
  out.setCreator(PDF_CREATOR);
  const groups = packageGroups(payInvoices(pay, D), D);
  const invs = groups.flatMap((g) => g.items);
  const st = S.settings || {};
  const W = 612, H = 792, M = 42;
  const C = { ink: rgb(0.08, 0.11, 0.16), grey: rgb(0.38, 0.42, 0.48), line: rgb(0.84, 0.86, 0.9), band: rgb(0.94, 0.95, 0.97), accent: rgb(0.13, 0.26, 0.75) };
  let page, y;
  const T = (s, x, yy, size, f = font, color = C.ink) => page.drawText(pdfSafe(s), { x, y: yy, size, font: f, color });
  const R = (s, xr, yy, size, f = font, color = C.ink) => { const t = pdfSafe(s); page.drawText(t, { x: xr - f.widthOfTextAtSize(t, size), y: yy, size, font: f, color }); };
  const fit = (s, f, size, w) => { let t = pdfSafe(s); if (f.widthOfTextAtSize(t, size) <= w) return t; while (t.length > 1 && f.widthOfTextAtSize(t + '…', size) > w) t = t.slice(0, -1); return t + '…'; };
  const hr = (yy, color = C.line, th = 0.7) => page.drawLine({ start: { x: M, y: yy }, end: { x: W - M, y: yy }, thickness: th, color });
  const own = new Set(), logo = await docLogo(out);
  const foot = () => {};
  const newPage = () => { page = out.addPage([W, H]); own.add(page); y = H - M; };
  const ensure = (need, again) => { if (y - need < M + 14) { foot(); newPage(); if (again) again(); } };
  // Un archivo guardado (foto o PDF) en páginas nuevas; la foto lleva arriba qué es.
  const addFile = async (fileId, type, label) => {
    const b = await (await getBlob(fileId)).arrayBuffer();
    if (type === 'application/pdf') {
      const src = await PDFDocument.load(b, { ignoreEncryption: true });
      (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
      return;
    }
    const img = isPng(b) ? await out.embedPng(b) : await out.embedJpg(b);
    newPage();
    T(fit(label, font, 8.5, W - 2 * M), M, H - M + 12, 8.5, font, C.grey);
    const bw = W - 2 * M, bh = H - 2 * M - 8;
    const s = Math.min(bw / img.width, bh / img.height);
    page.drawImage(img, { x: M + (bw - img.width * s) / 2, y: M + (bh - img.height * s), width: img.width * s, height: img.height * s });
  };
  const condN = invs.reduce((t, i) => t + (i.conduces || []).length, 0);
  const net = payNet(pay, D, invs);

  newPage();
  y = drawLetterhead(page, { st, font, bold, rgb, logo, x: M, xr: W - M, y, title: 'RELACIÓN DE FACTURAS PARA PAGO', sub: payNo(pay) }) - 34;
  T(fit(pay.name || 'Pago', bold, 22, W - 2 * M), M, y, 22, bold); y -= 20;
  T([pay.date ? 'Fecha del pago: ' + fmtDate(pay.date) : '', 'Estado: ' + (PAY_LABEL[pay.status] || 'Por presentar'), 'Generado el ' + fmtDate(todayISO()), st.preparedBy ? 'Elaboró: ' + st.preparedBy : ''].filter(Boolean).join('   ·   '), M, y, 9, font, C.grey); y -= 34;
  T('Total a pagar', M, y, 10, font, C.grey); R(plural(invs.length, 'factura', 'facturas') + ' · ' + plural(groups.length, 'proyecto', 'proyectos') + (condN ? ' · ' + plural(condN, 'conduce', 'conduces') : ''), W - M, y, 10, font, C.grey); y -= 28;
  T(fit(net.netStr, bold, 26, W - 2 * M), M, y, 26, bold); y -= 16;
  if (net.cr.length) { T(fit(`Facturas ${net.grossStr} menos saldo a favor por devoluciones ${net.creditStr}`, font, 9.5, W - 2 * M), M, y - 2, 9.5, font, C.grey); y -= 12; }
  T('ITBIS incluido: ' + totalStr(invs, 'itbis'), M, y - 2, 9.5, font, C.grey); y -= 12;
  { const curs = [...net.net.keys()]; if (curs.length === 1) { const w = montoEnLetras(round2(net.net.get(curs[0])), curs[0]); if (w) { y -= 4; T(fit('Son: ' + w + '.', font, 9.5, W - 2 * M), M, y - 2, 9.5, font, C.ink); y -= 12; } } }
  hr(y, C.ink, 1.2); y -= 28;

  T('Por proyecto', M, y, 11.5, bold); y -= 20;
  page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 19, color: C.band });
  T('Proyecto', M + 6, y, 9, bold, C.grey); R('Facturas', 360, y, 9, bold, C.grey); R('ITBIS', 460, y, 9, bold, C.grey); R('Total', W - M - 6, y, 9, bold, C.grey); y -= 21;
  for (const g of groups) { ensure(20); T(fit(g.name, font, 10, 260), M + 6, y, 10); R(String(g.items.length), 360, y, 10); R(totalStr(g.items, 'itbis'), 460, y, 10); R(totalStr(g.items, 'toPay'), W - M - 6, y, 10, bold); y -= 8; hr(y); y -= 13; }
  y -= 18;

  // Por proveedor: lo que se le transfiere a cada uno.
  const supHead = () => { page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 19, color: C.band }); T('Proveedor', M + 6, y, 9, bold, C.grey); T('RNC', 300, y, 9, bold, C.grey); R('Facturas', 418, y, 9, bold, C.grey); R('Total a pagar', W - M - 6, y, 9, bold, C.grey); y -= 21; };
  ensure(60); T('Por proveedor', M, y, 11.5, bold); y -= 20; supHead();
  for (const g of supplierGroups(invs)) {
    const sp = D.supFor(g.items[0]);
    const bank = sp && (sp.bank || sp.account) ? [sp.bank, sp.accountType, sp.account ? 'Cta. ' + sp.account : ''].filter(Boolean).join(' · ') : '';
    ensure(bank ? 30 : 20, supHead);
    const gcr = net.cr.filter((x) => crSupOf(x.c, g.name, g.rnc));
    const gNet = gcr.length ? (() => { const m = sumBy(g.items, 'toPay'); for (const x of gcr) { const k = normCur(x.c.currency); m.set(k, (m.get(k) || 0) - x.amount); } return [...m].map(([k, v]) => money(round2(v), k)).join(' + '); })() : totalStr(g.items, 'toPay');
    ensure(gcr.length ? 12 * gcr.length : 0);
    T(fit(g.name || 'Sin nombre', font, 10, 245), M + 6, y, 10); T(g.rnc ? RD.fmtRnc(g.rnc) : '-', 300, y, 10); R(String(g.items.length), 418, y, 10); R(gNet, W - M - 6, y, 10, bold);
    if (bank) { y -= 11; T(fit(bank, font, 8, 380), M + 6, y, 8, font, C.grey); }
    for (const x of gcr) { y -= 11; T(fit(`Facturas ${totalStr(g.items, 'toPay')}; menos saldo a favor (${crLabel(x.c)}): ${money(x.amount, x.c.currency)}`, font, 8, 420), M + 6, y, 8, font, C.grey); }
    y -= 8; hr(y); y -= 13;
  }
  y -= 18;

  const cols = [
    { k: '#', x: M + 2, w: 14 }, { k: 'Proyecto', x: M + 18, w: 62 }, { k: 'Proveedor', x: M + 82, w: 90 },
    { k: 'RNC', x: M + 174, w: 52 }, { k: 'NCF', x: M + 228, w: 64 }, { k: 'OC', x: M + 294, w: 44 }, { k: 'Fecha', x: M + 340, w: 46 },
    { k: 'ITBIS', xr: M + 454, w: 62 }, { k: 'Total', xr: W - M - 2, w: 70 },
  ];
  const head = () => { page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 19, color: C.band }); cols.forEach((c) => (c.xr ? R(c.k, c.xr, y, 8, bold, C.grey) : T(c.k, c.x, y, 8, bold, C.grey))); y -= 21; };
  ensure(70); T('Detalle', M, y, 11.5, bold); y -= 20; head();
  invs.forEach((i, n) => {
    ensure(20, head);
    const vals = [String(n + 1), i.project ? i.project.name : 'Sin proyecto', i.supplier || 'Sin nombre', RD.normRnc(i.rnc) || '-', RD.normNcf(i.number) || '-', i.order ? (i.orders || [i.order]).map(orderNo).join(', ') : !D.orders.length ? '-' : i.noOrder ? 'No lleva' : 'Sin OC', fmtDmy(i.date) || '-', isNum(i.itbis) ? money(i.itbis, i.currency) : '-', money(i.toPay, i.currency)];
    cols.forEach((c, k) => { const t = fit(vals[k], font, 8, c.w); if (c.xr) R(t, c.xr, y, 8); else T(t, c.x, y, 8); });
    y -= 7; hr(y, C.line, 0.5); y -= 12;
  });
  ensure(30); y -= 6;
  T(net.cr.length ? 'Total facturas' : 'Total', M + 294, y, 10, bold); R(totalStr(invs, 'itbis'), M + 454, y, 10, bold); R(totalStr(invs, 'toPay'), W - M - 2, y, 10, bold);
  for (const x of net.cr) { ensure(16); y -= 15; T(fit(`Menos saldo a favor · ${x.c.supplier || 'Proveedor'} · ${crLabel(x.c)}`, font, 9, 380), M + 2, y, 9); R('-' + money(x.amount, x.c.currency), W - M - 2, y, 9.5); }
  if (net.cr.length) { ensure(18); y -= 17; T('Total a pagar', M + 294, y, 10.5, bold); R(net.netStr, W - M - 2, y, 10.5, bold); }
  const rep = invs.filter((i) => i.payMode === 'reponer');
  if (rep.length) { y -= 16; T(fit('Reposición (se pagó al contado): ' + rep.map((i) => `${i.supplier || 'Factura'} ${RD.normNcf(i.number)} por ${money(i.toPay, i.currency)}, se le repone a ${i.paidBy || 'quien lo pagó'}`).join('; '), font, 8, W - 2 * M), M, y, 8, font, C.grey); }
  const withAb = invs.filter((i) => i.abonado > 0);
  if (withAb.length) { y -= 16; T(fit('Con abonos (se paga el balance): ' + withAb.map((i) => `${i.supplier || 'Factura'} ${RD.normNcf(i.number)} por ${money(i.amount, i.currency)}, abonado ${money(i.abonado, i.currency)}`).join('; '), font, 8, W - 2 * M), M, y, 8, font, C.grey); }
  y -= 20;
  ensure(110);
  y -= 66;
  const gap = 28, sw = (W - 2 * M - 2 * gap) / 3;
  ['Elaboró', 'Revisó', 'Autorizó'].forEach((lbl, n) => {
    const x = M + n * (sw + gap);
    page.drawLine({ start: { x, y }, end: { x: x + sw, y }, thickness: 0.8, color: C.ink });
    T(lbl, x, y - 13, 9, bold, C.grey);
    if (n === 0 && st.preparedBy) T(fit(st.preparedBy, font, 9, sw), x, y - 25, 9);
    T('Fecha: ____ / ____ / ______', x, y - (n === 0 && st.preparedBy ? 37 : 25), 8, font, C.grey);
  });

  let k = 0;
  const doneOrders = new Set();
  for (const i of invs) {
    k++;
    if (onProgress) onProgress(k, invs.length);
    const label = `${k} de ${invs.length} · ${i.project ? i.project.name : 'Sin proyecto'} · ${i.supplier || 'Sin nombre'}${i.number ? ' · NCF ' + RD.normNcf(i.number) : ''} · ${money(i.amount, i.currency)}`;
    try {
      if (i.fileType === 'application/xml') {
        const x = RD.parseEcfXml(await (await getBlob(i.fileId)).text()) || {};
        newPage();
        T(fit(label, font, 8.5, W - 2 * M), M, H - M + 12, 8.5, font, C.grey);
        y = H - M - 30;
        T('Factura electrónica (e-CF): datos del XML', M, y, 15, bold); y -= 30;
        const rows = [['e-NCF', x.encf], ['Tipo', x.encf ? RD.parseNcf(x.encf).label : ''], ['Emisor', x.emisor], ['RNC del emisor', RD.fmtRnc(x.rncEmisor)], ['Fecha de emisión', fmtDate(x.fecha)], ['Comprador', x.comprador], ['RNC del comprador', RD.fmtRnc(x.rncComprador)], ['ITBIS', isNum(x.itbis) ? money(x.itbis, 'DOP') : ''], ['Total', isNum(x.total) ? money(x.total, 'DOP') : '']].filter((r) => r[1]);
        for (const [kk, vv] of rows) { T(kk, M, y, 10, font, C.grey); T(fit(vv, bold, 11, W - 2 * M - 150), M + 150, y, 11, bold); y -= 9; hr(y); y -= 15; }
        continue;
      }
      const bytes = await (await getBlob(i.fileId)).arrayBuffer();
      if (i.fileType === 'application/pdf') {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
      } else {
        const img = isPng(bytes) ? await out.embedPng(bytes) : await out.embedJpg(bytes);
        newPage();
        T(fit(label, font, 8.5, W - 2 * M), M, H - M + 12, 8.5, font, C.grey);
        const bw = W - 2 * M, bh = H - 2 * M - 8;
        const s = Math.min(bw / img.width, bh / img.height);
        const w = img.width * s, h = img.height * s;
        page.drawImage(img, { x: M + (bw - w) / 2, y: M + (bh - h), width: w, height: h });
      }
    } catch (e) {
      console.warn('PDF factura', e);
      newPage();
      T('No se pudo incluir el archivo de esta factura:', M, y - 20, 12, bold);
      T(fit(label, font, 10, W - 2 * M), M, y - 40, 10);
    }
    for (const [n, x] of (i.extraPages || []).entries()) {
      try { await addFile(x.fileId, x.fileType, `${label} · página ${n + 2}`); } catch (e) { console.warn('PDF página', e); }
    }
    // Los conduces de la factura van detrás de ella.
    for (const c of i.conduces || []) {
      try { await addFile(c.fileId, c.fileType, `${condTitle(c)} · ${c.supplier || i.supplier || ''} · de la factura${i.number ? ' NCF ' + RD.normNcf(i.number) : ''} (${k} de ${invs.length})`); }
      catch (e) { console.warn('PDF conduce', e); }
    }
    // La orden de compra va justo después de su (primera) factura.
    if (i.order && !doneOrders.has(i.order.id)) {
      doneOrders.add(i.order.id);
      const ord = i.order;
      try {
        if (ord.signedFileId) {
          const ob = await (await getBlob(ord.signedFileId)).arrayBuffer();
          if (ord.signedFileType === 'application/pdf') {
            const src = await PDFDocument.load(ob, { ignoreEncryption: true });
            (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
          } else {
            const img = isPng(ob) ? await out.embedPng(ob) : await out.embedJpg(ob);
            newPage();
            T(fit(`Orden de compra ${orderNo(ord)} · ${ord.supplier || ''} · firmada y sellada`, font, 8.5, W - 2 * M), M, H - M + 12, 8.5, font, C.grey);
            const bw = W - 2 * M, bh = H - 2 * M - 8;
            const s = Math.min(bw / img.width, bh / img.height);
            page.drawImage(img, { x: M + (bw - img.width * s) / 2, y: M + (bh - img.height * s), width: img.width * s, height: img.height * s });
          }
        } else {
          const src = await PDFDocument.load(await buildOrderPdf(ord, { unsigned: true }));
          (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
        }
      } catch (e) { console.warn('PDF orden', e); }
    }
  }
  // Las hojas de devolución del saldo a favor descontado van al final, como soporte.
  for (const x of net.cr) {
    if (!x.c.fileId) continue;
    try { await addFile(x.c.fileId, x.c.fileType, `Hoja de devolución ${crNo(x.c)} · ${x.c.supplier || ''} · saldo a favor descontado en este pago: ${money(x.amount, x.c.currency)}`); } catch (e) { console.warn('PDF devolución', e); }
  }
  stampPages(out, font, rgb, [pay.name || 'Pago', payNo(pay)].filter(Boolean).join(' ') + ' · Relación de facturas', { own, x: M });
  return out.save();
}
async function makePdf(payId) {
  if (S.busyPdf) return;
  const pay = S.payments.find((p) => p.id === payId);
  if (!pay) return;
  const D = derive();
  const n = payInvoices(pay, D).length;
  if (!n) return;
  S.busyPdf = true; S.pdfMsg = 'Preparando PDF…'; renderAll();
  try {
    const bytes = await buildPackage(pay, D, (k, tot) => { S.pdfMsg = `Preparando PDF… ${k} de ${tot}`; renderAll(); });
    S.busyPdf = false; renderAll();
    deliverFile(new Blob([bytes], { type: 'application/pdf' }), fileSafe(`${pay.name || 'Pago'} - ${plural(n, 'factura', 'facturas')}`) + '.pdf');
  } catch (e) {
    console.error(e);
    S.busyPdf = false; renderAll();
    toast('No se pudo preparar el PDF. Intenta de nuevo.');
  }
}

/* ---------- Excel ---------- */
const XL_STATUS = { pendiente: 'Pendiente', enpago: 'En pago por presentar', presentada: 'Presentada', pagada: 'Pagada' };
function supplierGroups(invs, byCur) {
  const m = new Map();
  for (const i of invs) {
    const rnc = RD.normRnc(i.rnc);
    const k = (rnc || 'n:' + (supKey(i.supplier) || norm(i.supplier) || '?')) + (byCur ? '|' + normCur(i.currency) : '');
    if (!m.has(k)) m.set(k, { name: i.supplier || '', rnc, cur: normCur(i.currency), items: [] });
    const g = m.get(k);
    if (!g.name && i.supplier) g.name = i.supplier;
    g.items.push(i);
  }
  const tot = (g) => g.items.reduce((t, i) => t + (isNum(i.amount) ? i.amount : 0), 0);
  return [...m.values()].sort((a, b) => tot(b) - tot(a));
}
function invoicesWorkbook({ heading, scope, invs, D, isPayment, credits = [] }) {
  const { XS, colName, excelDate, sheetXml, buildXlsx } = FILES;
  const st = S.settings || {};
  const list = packageGroups(invs, D).flatMap((g) => g.items);
  const curs = [...new Set(list.map((i) => normCur(i.currency)))];
  if (!curs.length) curs.push('DOP');
  const multi = curs.length > 1;
  const mStyle = (cur, total) => (normCur(cur) === 'USD' ? (total ? XS.totMoneyUsd : XS.moneyUsd) : total ? XS.totMoney : XS.money);
  const company = [st.company, st.companyRnc ? 'RNC ' + RD.fmtRnc(st.companyRnc) : ''].filter(Boolean).join(' · ');
  const generated = ['Generado el ' + fmtDate(todayISO()), st.preparedBy ? 'Elaboró: ' + st.preparedBy : ''].filter(Boolean).join(' · ');
  const top = (title) => [
    [{ v: company || heading, s: XS.title }],
    [{ v: (company ? heading : scope) + (title ? ' · ' + title : ''), s: company ? XS.bold : XS.muted }],
    [{ v: [company ? scope : '', st.area || '', generated].filter(Boolean).join(' · '), s: XS.muted }],
  ];
  const footer = `&L${(st.company || 'Facturas de Proyectos').replace(/&/g, '&&')}&C${heading.replace(/&/g, '&&')}&RPágina &P de &N`;
  const H = 5;
  const M = (v, cur) => (isNum(v) ? { v: round2(v), s: mStyle(cur) } : { v: '' });
  const Dt = (s) => { const d = excelDate(String(s || '').slice(0, 10)); return d == null ? { v: '' } : { v: d, s: XS.date }; };
  const subOf = (i) => (isNum(i.amount) && isNum(i.itbis) ? round2(i.amount - i.itbis) : null);
  const sheets = [], names = [];

  // Tabla: encabezado en la fila 5, filtro, encabezado fijo al desplazarse y fila de totales (SUBTOTAL, o SUMIF por moneda).
  function addSheet(name, cols, rows, o = {}) {
    const out = top(o.title);
    out[H - 1] = cols.map((c) => ({ v: c.k, s: c.money || c.num ? XS.headR : c.ind ? XS.headInd : XS.head }));
    rows.forEach((r, n) => { out[H + n] = cols.map((c) => c.v(r, n)); });
    const first = H + 1, last = H + Math.max(rows.length, 1);
    const col = (k) => colName(cols.findIndex((c) => c.k === k));
    const lab = cols.findIndex((c) => c.money || c.sumInt) - 1;
    if (rows.length && lab >= 0) {
      const groups = multi && o.curKey ? curs : [null];
      groups.forEach((cur, g) => {
        const tot = cols.map(() => ({ v: '', s: XS.totBlank }));
        tot[lab] = { v: cur ? 'Total ' + (CUR_PREFIX[cur] || cur) : 'Total', s: XS.totLabel };
        if (!cur && o.countKey) tot[cols.findIndex((c) => c.k === (o.countAt || o.countKey))] = { f: `SUBTOTAL(3,${col(o.countKey)}${first}:${col(o.countKey)}${last})`, v: rows.length, s: XS.totInt };
        cols.forEach((c, j) => {
          if (c.sumInt) { if (!cur) tot[j] = { f: `SUBTOTAL(9,${colName(j)}${first}:${colName(j)}${last})`, v: rows.reduce((t, r) => t + (Number(c.raw(r)) || 0), 0), s: XS.totInt }; return; }
          if (!c.money) return;
          const rng = `${colName(j)}${first}:${colName(j)}${last}`;
          const val = round2(rows.reduce((t, r) => t + ((!cur || o.curOf(r) === cur) && isNum(c.raw(r)) ? c.raw(r) : 0), 0));
          tot[j] = cur ? { f: `SUMIF(${col(o.curKey)}${first}:${col(o.curKey)}${last},"${cur}",${rng})`, v: val, s: mStyle(cur, true) } : { f: `SUBTOTAL(9,${rng})`, v: val, s: mStyle(curs[0], true) };
        });
        out[last + g] = tot;
      });
    }
    const lastCol = colName(cols.length - 1);
    const idx = sheets.length;
    sheets.push({ name, xml: sheetXml(out, { widths: cols.map((c) => c.w), freeze: H, autoFilter: rows.length ? `A${H}:${lastCol}${last}` : null, landscape: o.landscape !== false, footer, fitWidth: o.fitWidth }) });
    const q = `'${name.replace(/'/g, "''")}'`;
    if (rows.length) names.push({ name: '_xlnm._FilterDatabase', sheet: idx, hidden: true, ref: `${q}!$A$${H}:$${lastCol}$${last}` });
    // Al imprimir: el encabezado se repite en cada hoja y, si la tabla ocupa varias de ancho, también las primeras columnas.
    names.push({ name: '_xlnm.Print_Titles', sheet: idx, ref: o.titleCols ? `${q}!$A:$${colName(o.titleCols - 1)},${q}!$${H}:$${H}` : `${q}!$${H}:$${H}` });
  }

  // Resumen (primera hoja): por proyecto, por estado y control de lo que falta.
  const rs = top();
  rs[H - 1] = [{ v: 'Proyecto', s: XS.head }, { v: 'Facturas', s: XS.headR }, { v: 'Subtotal', s: XS.headR }, { v: 'ITBIS', s: XS.headR }, { v: 'Total', s: XS.headR }];
  let r = H;
  const line = (label, its, c, total) => [{ v: label, s: total ? XS.totLabel : undefined }, { v: its.length, s: total ? XS.totInt : XS.int },
    { v: round2(its.reduce((t, i) => t + (isNum(subOf(i)) ? subOf(i) : 0), 0)), s: mStyle(c, total) },
    { v: round2(its.reduce((t, i) => t + (isNum(i.itbis) ? i.itbis : 0), 0)), s: mStyle(c, total) },
    { v: round2(its.reduce((t, i) => t + (isNum(i.amount) ? i.amount : 0), 0)), s: mStyle(c, total) }];
  for (const g of packageGroups(invs, D)) {
    for (const c of curs) {
      const its = g.items.filter((i) => normCur(i.currency) === c);
      if (its.length) rs[r++] = line(g.name + (multi ? ` (${CUR_PREFIX[c] || c})` : ''), its, c);
    }
  }
  for (const c of curs) rs[r++] = line('Total' + (multi ? ' ' + (CUR_PREFIX[c] || c) : ''), list.filter((i) => normCur(i.currency) === c), c, true);
  // Saldo a favor descontado (devoluciones) y lo que queda por pagar.
  if (credits.length) {
    r++;
    rs[r++] = [{ v: 'Saldo a favor descontado (devoluciones)', s: XS.head }, { v: '', s: XS.head }, { v: '', s: XS.head }, { v: '', s: XS.head }, { v: 'Monto', s: XS.headR }];
    for (const x of credits) rs[r++] = [{ v: `${x.c.supplier || 'Proveedor'} · ${crLabel(x.c)}` }, { v: '' }, { v: '' }, { v: '' }, { v: -round2(x.amount), s: mStyle(x.c.currency) }];
    for (const c of curs) {
      const gross = list.filter((i) => normCur(i.currency) === c).reduce((t, i) => t + (isNum(i.toPay) ? i.toPay : 0), 0), cr = credits.filter((x) => normCur(x.c.currency) === c).reduce((t, x) => t + x.amount, 0);
      rs[r++] = [{ v: 'Total a pagar' + (multi ? ' ' + (CUR_PREFIX[c] || c) : ''), s: XS.totLabel }, { v: '', s: XS.totBlank }, { v: '', s: XS.totBlank }, { v: '', s: XS.totBlank }, { v: round2(gross - cr), s: mStyle(c, true) }];
    }
  }
  if (!isPayment) {
    r++;
    rs[r++] = [{ v: 'Estado', s: XS.head }, { v: 'Facturas', s: XS.headR }, { v: 'Subtotal', s: XS.headR }, { v: 'ITBIS', s: XS.headR }, { v: 'Total', s: XS.headR }];
    for (const k of ['pendiente', 'enpago', 'presentada', 'pagada']) {
      for (const c of curs) {
        const its = list.filter((i) => i.status === k && normCur(i.currency) === c);
        if (its.length) rs[r++] = line(XL_STATUS[k] + (multi ? ` (${CUR_PREFIX[c] || c})` : ''), its, c);
      }
    }
  }
  r++;
  rs[r++] = [{ v: 'Control', s: XS.head }, { v: 'Facturas', s: XS.headR }];
  // [texto, cantidad, en rojo]: "Sin orden de compra" va en rojo solo si alguna la debía llevar.
  const sinOc = list.filter((i) => !i.order && !i.noOrder);
  const ctl = [
    ...(D.orders.length ? [
      ['Con orden de compra', list.filter((i) => i.order).length, false],
      ['Sin orden de compra', sinOc.length, sinOc.some((i) => needsOrder(i, D))],
      ['Marcadas como que no llevan orden', list.filter((i) => !i.order && i.noOrder).length, false],
    ] : []),
    ['Con la orden todavía sin firmar', list.filter((i) => i.order && i.order.status !== 'autorizada').length],
    ['Con otros avisos por revisar', list.filter((i) => reviewFlags(i, D).some((f) => f !== 'Sin orden')).length],
    ['De consumo (no sirven para crédito fiscal)', list.filter((i) => RD.parseNcf(i.number).consumo).length],
    ['Electrónicas verificables (QR o XML de la DGII)', list.filter((i) => i.fiscal === 'qr' || i.fiscal === 'xml').length],
    ['Proveedores distintos', supplierGroups(list).length],
  ];
  for (const [label, n, red] of ctl) rs[r++] = [{ v: label }, { v: n, s: n && (red ?? /sin firmar|avisos|consumo/.test(label)) ? XS.warn : XS.int }];
  sheets.push({ name: 'Resumen', xml: sheetXml(rs, { widths: [46, 12, 18, 18, 18], selected: true, footer }) });

  // Facturas: una fila por factura con todo su detalle.
  const ORIGIN = (i) => (i.fiscal === 'xml' ? 'XML de la DGII' : i.fiscal === 'qr' ? (i.ai === 'done' ? 'QR de la DGII y lectura automática' : 'QR de la DGII') : i.ai === 'done' ? 'Lectura automática' : 'A mano');
  const facturaCols = [
    { k: '#', w: 5, num: true, v: (i, n) => ({ v: n + 1, s: XS.int }) },
    { k: 'Proyecto', w: 22, ind: true, v: (i) => ({ v: i.project ? i.project.name : 'Sin proyecto', s: XS.ind }) },
    { k: 'Proveedor', w: 30, v: (i) => ({ v: i.supplier || '' }) },
    { k: 'RNC', w: 13, v: (i) => ({ v: RD.normRnc(i.rnc) }) },
    { k: 'NCF', w: 16, v: (i) => ({ v: RD.normNcf(i.number) }) },
    { k: 'Tipo', w: 26, v: (i) => { const n = RD.parseNcf(i.number); return { v: n.ok ? n.label : '' }; } },
    { k: 'Vence NCF', w: 11, v: (i) => Dt(i.ncfExpiry) },
    { k: 'Fecha', w: 11, v: (i) => Dt(i.date) },
    { k: 'Vence', w: 11, v: (i) => Dt(i.due) },
    { k: 'Forma de pago', w: 26, v: (i) => ({ v: payText(i) }) },
    { k: 'Concepto', w: 36, v: (i) => ({ v: i.concept || '' }) },
    { k: 'Orden de compra', w: 15, v: (i) => ({ v: (i.orders || []).map(orderNo).join(', ') }) },
    { k: 'Estado de la orden', w: 16, v: (i) => (i.order ? { v: ORDER_LABEL[i.order.status] || '', s: i.order.status === 'autorizada' ? undefined : XS.warn } : !D.orders.length ? { v: '' } : i.noOrder ? { v: 'No lleva' } : { v: 'Sin orden', s: needsOrder(i, D) ? XS.warn : undefined }) },
    { k: 'Solicitado por', w: 20, v: (i) => ({ v: (i.order && i.order.requestedBy) || '' }) },
    { k: 'Referencia', w: 14, v: (i) => ({ v: i.ref || '' }) },
    { k: 'Conduces', w: 16, v: (i) => ({ v: (i.conduces || []).map((c) => c.number || 's/n').join(', ') }) },
    { k: 'Subtotal', w: 15, money: true, raw: subOf, v: (i) => M(subOf(i), i.currency) },
    { k: 'ITBIS', w: 14, money: true, raw: (i) => i.itbis, v: (i) => M(i.itbis, i.currency) },
    { k: 'Total', w: 15, money: true, raw: (i) => i.amount, v: (i) => M(i.amount, i.currency) },
    ...(list.some((i) => i.abonado > 0) ? [
      { k: 'Abonado', w: 14, money: true, raw: (i) => i.abonado || null, v: (i) => M(i.abonado || null, i.currency) },
      { k: 'Por pagar', w: 15, money: true, raw: (i) => i.toPay, v: (i) => M(i.toPay, i.currency) },
    ] : []),
    ...(multi ? [{ k: 'Moneda', w: 9, v: (i) => ({ v: normCur(i.currency) }) }] : []),
    { k: 'Estado', w: 21, ind: true, v: (i) => ({ v: XL_STATUS[i.status] || '', s: XS.ind }) },
    { k: 'Pago', w: 24, v: (i) => ({ v: i.pay ? i.pay.name || 'Pago' : '' }) },
    { k: 'Fecha del pago', w: 13, v: (i) => Dt(i.pay ? (i.pay.status === 'pagado' && i.pay.paidAt ? i.pay.paidAt : i.pay.date) : '') },
    { k: 'Datos tomados de', w: 30, v: (i) => ({ v: ORIGIN(i) }) },
    { k: 'Avisos', w: 32, v: (i) => { const f = reviewFlags(i, D); return f.length ? { v: f.join('; '), s: XS.warn } : { v: '' }; } },
    { k: 'Verificar en la DGII', w: 17, v: (i) => (RD.isDgiiUrl(i.qrUrl) && i.qrUrl.length < 250 && !/"/.test(i.qrUrl) ? { f: `HYPERLINK("${i.qrUrl}","Verificar")`, v: 'Verificar', s: XS.link } : { v: '' }) },
    { k: 'Agregada', w: 11, v: (i) => Dt(i.createdAt) },
    { k: 'Mandada a digitar', w: 14, v: (i) => Dt(i.envio ? i.envio.date : '') },
  ];
  addSheet('Facturas', facturaCols, list, { fitWidth: 3, titleCols: 5, countKey: 'Proyecto', countAt: '#', curKey: multi ? 'Moneda' : null, curOf: (i) => normCur(i.currency) });

  // Por proveedor: para las transferencias.
  const sups = supplierGroups(list, multi);
  const sumF = (its, f) => round2(its.reduce((t, i) => t + (isNum(f(i)) ? f(i) : 0), 0));
  addSheet('Por proveedor', [
    { k: 'Proveedor', w: 34, v: (g) => ({ v: g.name || 'Sin nombre' }) },
    { k: 'RNC', w: 13, v: (g) => ({ v: g.rnc || '' }) },
    { k: 'Banco', w: 20, v: (g) => { const sp = D.supFor(g.items[0]); return { v: sp ? [sp.bank, sp.accountType].filter(Boolean).join(' · ') : '' }; } },
    { k: 'Cuenta', w: 18, v: (g) => { const sp = D.supFor(g.items[0]); return { v: (sp && sp.account) || '' }; } },
    { k: 'Facturas', w: 10, num: true, sumInt: true, raw: (g) => g.items.length, v: (g) => ({ v: g.items.length, s: XS.int }) },
    { k: 'NCF', w: 40, v: (g) => ({ v: g.items.map((i) => RD.normNcf(i.number)).filter(Boolean).join(', ') }) },
    { k: 'Proyectos', w: 30, v: (g) => ({ v: uniqList(g.items.map((i) => (i.project ? i.project.name : 'Sin proyecto'))).join(', ') }) },
    ...(multi ? [{ k: 'Moneda', w: 9, v: (g) => ({ v: g.cur }) }] : []),
    { k: 'Subtotal', w: 16, money: true, raw: (g) => sumF(g.items, subOf), v: (g) => M(sumF(g.items, subOf), g.cur) },
    { k: 'ITBIS', w: 15, money: true, raw: (g) => sumF(g.items, (i) => i.itbis), v: (g) => M(sumF(g.items, (i) => i.itbis), g.cur) },
    { k: 'Total a pagar', w: 16, money: true, raw: (g) => sumF(g.items, (i) => i.toPay), v: (g) => M(sumF(g.items, (i) => i.toPay), g.cur) },
  ], sups, { curKey: multi ? 'Moneda' : null, curOf: (g) => g.cur, title: 'Por proveedor' });

  // Órdenes de compra de estas facturas y sus artículos.
  const ords = [...new Map(list.filter((i) => i.order).map((i) => [i.order.id, i.order])).values()].sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0));
  if (ords.length) {
    const invOf = (o) => D.invByOrder.get(o.id) || [];
    addSheet('Órdenes', [
      { k: 'No. de orden', w: 13, v: (o) => ({ v: orderNo(o) }) },
      { k: 'Fecha', w: 11, v: (o) => Dt(o.date) },
      { k: 'Proyecto', w: 22, v: (o) => ({ v: o.project ? o.project.name : '' }) },
      { k: 'Proveedor', w: 30, v: (o) => ({ v: o.supplier || '' }) },
      { k: 'Solicitado por', w: 20, v: (o) => ({ v: o.requestedBy || '' }) },
      { k: 'Departamento', w: 15, v: (o) => ({ v: o.department || '' }) },
      { k: 'Fecha requerida', w: 13, v: (o) => Dt(o.neededDate) },
      { k: 'Lugar de entrega', w: 28, v: (o) => ({ v: o.place || '' }) },
      { k: 'Estado', w: 12, v: (o) => ({ v: ORDER_LABEL[o.status] || '', s: o.status === 'autorizada' ? undefined : XS.warn }) },
      { k: 'Firmada el', w: 11, v: (o) => Dt(o.signedAt) },
      { k: 'Artículos', w: 10, num: true, v: (o) => ({ v: (o.items || []).length, s: XS.int }) },
      { k: 'Estimado', w: 15, money: true, raw: (o) => orderEst(o), v: (o) => M(orderEst(o), 'DOP') },
      { k: 'Facturas', w: 10, num: true, v: (o) => ({ v: invOf(o).length, s: XS.int }) },
      { k: 'NCF de las facturas', w: 36, v: (o) => ({ v: invOf(o).map((i) => RD.normNcf(i.number)).filter(Boolean).join(', ') }) },
      { k: 'Observaciones', w: 30, v: (o) => ({ v: o.notes || '' }) },
    ], ords, { title: 'Órdenes de compra', fitWidth: 2, titleCols: 1 });
    const items = ords.flatMap((o) => (o.items || []).map((it, k) => ({ o, it, k })));
    addSheet('Artículos', [
      { k: 'No. de orden', w: 13, v: (x) => ({ v: orderNo(x.o) }) },
      { k: 'Proyecto', w: 22, v: (x) => ({ v: x.o.project ? x.o.project.name : '' }) },
      { k: 'Proveedor', w: 30, v: (x) => ({ v: x.o.supplier || '' }) },
      { k: '#', w: 5, num: true, v: (x) => ({ v: x.k + 1, s: XS.int }) },
      { k: 'Cantidad', w: 10, num: true, v: (x) => ({ v: isNum(x.it.qty) ? x.it.qty : String(x.it.qty ?? '') }) },
      { k: 'Unidad', w: 12, v: (x) => ({ v: x.it.unit || '' }) },
      { k: 'Descripción', w: 60, v: (x) => ({ v: x.it.desc || '' }) },
      { k: 'Precio', w: 13, money: true, raw: (x) => x.it.price, v: (x) => M(x.it.price, 'DOP') },
      { k: 'Importe', w: 14, money: true, raw: (x) => (isNum(x.it.qty) && isNum(x.it.price) ? round2(x.it.qty * x.it.price) : null), v: (x) => M(isNum(x.it.qty) && isNum(x.it.price) ? round2(x.it.qty * x.it.price) : null, 'DOP') },
    ], items, { title: 'Artículos de las órdenes' });
  }
  // Conduces de estas facturas.
  const conds = list.flatMap((i) => (i.conduces || []).map((c) => ({ c, i })));
  if (conds.length) {
    addSheet('Conduces', [
      { k: 'Conduce', w: 12, v: (x) => ({ v: x.c.number || '' }) },
      { k: 'Fecha', w: 11, v: (x) => Dt(x.c.date) },
      { k: 'Proveedor', w: 30, v: (x) => ({ v: x.c.supplier || x.i.supplier || '' }) },
      { k: 'Proyecto', w: 22, v: (x) => ({ v: x.i.project ? x.i.project.name : x.c.project ? x.c.project.name : '' }) },
      { k: 'Material', w: 22, v: (x) => ({ v: x.c.material || '' }) },
      { k: 'Cantidad', w: 12, v: (x) => ({ v: x.c.qty || '' }) },
      { k: 'Viajes', w: 8, num: true, v: (x) => (isNum(x.c.trips) ? { v: x.c.trips, s: XS.int } : { v: '' }) },
      { k: 'Factura (NCF)', w: 16, v: (x) => ({ v: RD.normNcf(x.i.number) }) },
      { k: 'Total del conduce', w: 16, money: true, raw: (x) => x.c.total, v: (x) => M(x.c.total, x.c.currency) },
    ], conds, { title: 'Conduces' });
  }
  // Lo que trae cada factura (sus renglones): para buscar en el Excel en qué factura vino algo.
  const lines = list.flatMap((i) => (Array.isArray(i.items) ? i.items : []).map((x, k) => ({ i, x, k })));
  if (lines.length) {
    addSheet('Artículos de las facturas', [
      { k: 'Proyecto', w: 20, v: (r) => ({ v: r.i.project ? r.i.project.name : '' }) },
      { k: 'Proveedor', w: 28, v: (r) => ({ v: r.i.supplier || '' }) },
      { k: 'NCF', w: 16, v: (r) => ({ v: RD.normNcf(r.i.number) }) },
      { k: 'Fecha', w: 11, v: (r) => Dt(r.i.date) },
      { k: 'Orden de compra', w: 15, v: (r) => ({ v: (r.i.orders || []).map(orderNo).join(', ') }) },
      { k: '#', w: 5, num: true, v: (r) => ({ v: r.k + 1, s: XS.int }) },
      { k: 'Cantidad', w: 10, num: true, v: (r) => ({ v: isNum(r.x.qty) ? r.x.qty : String(r.x.qty ?? '') }) },
      { k: 'Unidad', w: 10, v: (r) => ({ v: r.x.unit || '' }) },
      { k: 'Descripción', w: 50, v: (r) => ({ v: r.x.desc || '' }) },
      { k: 'Precio', w: 13, num: true, v: (r) => M(r.x.price, r.i.currency) },
      { k: 'Importe', w: 14, money: true, raw: (r) => r.x.total, v: (r) => M(r.x.total, r.i.currency) },
      ...(multi ? [{ k: 'Moneda', w: 9, v: (r) => ({ v: normCur(r.i.currency) }) }] : []),
    ], lines, { title: 'Artículos de las facturas', curKey: multi ? 'Moneda' : null, curOf: (r) => normCur(r.i.currency) });
  }
  return buildXlsx(sheets, {
    title: heading + ' - ' + scope, creator: st.preparedBy || 'Facturas de Proyectos',
    names: names.sort((a, b) => a.sheet - b.sheet || a.name.localeCompare(b.name)),
  });
}
function exportPaymentExcel(payId) {
  const pay = S.payments.find((p) => p.id === payId);
  if (!pay) return;
  const D = derive();
  const invs = payInvoices(pay, D);
  if (!invs.length) { toast('Este pago no tiene facturas.'); return; }
  const scope = [pay.name || 'Pago', pay.date ? 'Fecha del pago: ' + fmtDate(pay.date) : '', PAY_LABEL[pay.status] || 'Por presentar'].filter(Boolean).join(' · ');
  deliverFile(invoicesWorkbook({ heading: 'Relación de facturas para pago', scope, invs, D, isPayment: true, credits: payCredits(pay, D) }), fileSafe(`${pay.name || 'Pago'} - facturas`) + '.xlsx');
}
function exportListExcel(only) {
  const D = derive();
  const invs = only ? D.invoices.filter((i) => only.has(i.id)) : visibleList(D);
  if (!invs.length) { toast('No hay facturas en esta lista.'); return; }
  const heading = { pendientes: 'Facturas pendientes', tramite: 'Facturas en trámite', pagadas: 'Facturas pagadas', todas: 'Todas las facturas' }[S.filter] || 'Facturas';
  const proj = S.projectFilter === 'all' ? 'Todos los proyectos' : S.projectFilter === 'none' ? 'Sin proyecto' : (D.projById.get(S.projectFilter) || {}).name || 'Proyecto';
  const ocScope = D.orders.length && !S.focus && S.invOrder !== 'all' ? (S.invOrder === 'con' ? 'Con orden de compra' : 'Sin orden de compra') : '';
  const when = dateLabel();
  const scope = only ? `${plural(invs.length, 'factura elegida', 'facturas elegidas')} a mano` : [proj, when, ocScope, S.search.trim() ? `Búsqueda: "${S.search.trim()}"` : ''].filter(Boolean).join(' · ');
  deliverFile(invoicesWorkbook({ heading, scope, invs, D, isPayment: false }), fileSafe(`${heading} - ${proj}${when ? ' - ' + when : ''} - ${todayISO()}`) + '.xlsx');
}

/* ---------- informe para el jefe (cada 14 días) ---------- */
// Tiene su propio ciclo, aparte del pase de lista: va desde el día después del último informe hasta hoy.
const INF_DAYS = 14;
function infDefault() {
  const to = todayISO(), last = S.inf && ymd(S.inf.lastTo) ? S.inf.lastTo : '';
  if (last && last >= to) return { from: ymd(S.inf.lastFrom) ? S.inf.lastFrom : addDays(last, 1 - INF_DAYS), to: last };
  return { from: last ? addDays(last, 1) : addDays(to, 1 - INF_DAYS), to };
}
const infDue = () => (S.inf && ymd(S.inf.lastTo) ? addDays(S.inf.lastTo, INF_DAYS) : '');
const daysBetween = (a, b) => Math.round((ymd(b) - ymd(a)) / 864e5);
const amtRows = (rows) => rows.map((r) => ({ amount: r.amount, currency: r.currency }));
const dopOf = (list, field = 'amount') => round2(sumBy(list, field).get('DOP') || 0);
function infData(from, to, D) {
  const inR = (d) => !!d && d >= from && d <= to;
  const live = D.invoices.filter((i) => !i.notInvoice);
  const invs = live.filter((i) => inR(invDay(i))).sort((a, b) => invDay(a).localeCompare(invDay(b)) || String(a.supplier || '').localeCompare(String(b.supplier || '')));
  // El período anterior, del mismo largo, para comparar.
  const len = daysBetween(from, to) + 1, pFrom = addDays(from, -len), pTo = addDays(from, -1);
  const prev = live.filter((i) => { const d = invDay(i); return d >= pFrom && d <= pTo; });
  // Lo pagado en el período: pagos marcados como pagados, facturas pagadas al contado y abonos.
  const paid = [];
  for (const p of S.payments) {
    const d = String(p.paidAt || '').slice(0, 10);
    if (p.status === 'pagado' && inR(d)) for (const i of payInvoices(p, D)) if (isNum(i.toPay)) paid.push({ i, date: d, amount: i.toPay, currency: i.currency, how: [payNo(p), p.name || 'Pago'].filter(Boolean).join(' ') });
    // El saldo a favor descontado en ese pago no salió de caja: resta.
    if (p.status === 'pagado' && inR(d)) for (const x of payCredits(p, D)) paid.push({ i: { supplier: x.c.supplier, number: '', project: x.c.project, projectId: x.c.projectId }, date: d, amount: -x.amount, currency: x.c.currency, how: 'Saldo a favor, dev. ' + crNo(x.c) });
  }
  for (const i of live) {
    if (i.payMode === 'directo' && !i.pay && inR(i.paidDate) && isNum(i.toPay) && i.toPay > 0) paid.push({ i, date: i.paidDate, amount: i.toPay, currency: i.currency, how: 'Al contado' + (i.payMethod ? ' (' + i.payMethod.toLowerCase() + ')' : '') });
    for (const a of i.abonos || []) if (inR(a.date) && isNum(a.amount)) paid.push({ i, date: a.date, amount: a.amount, currency: i.currency, how: 'Abono' + (a.note ? ': ' + a.note : '') });
  }
  paid.sort((a, b) => a.date.localeCompare(b.date));
  const open = live.filter((i) => i.status !== 'pagada');
  const overdue = open.filter((i) => FOCUS.vencidas(i)).sort((a, b) => String(a.due).localeCompare(String(b.due)));
  const waitPay = S.payments.filter((p) => p.status === 'presentado').map((p) => ({ p, invs: payInvoices(p, D) }));
  const byProj = [...D.projects, { id: '', name: 'Sin proyecto' }].map((p) => {
    const mine = (i) => (p.id ? i.projectId === p.id : !i.project);
    const c = p.id ? projCosts(p, D) : null;
    const r = { p, n: invs.filter(mine).length, billed: invs.filter(mine), paid: paid.filter((x) => mine(x.i)), open: open.filter(mine), spent: c ? round2(c.total - c.labor) : null, budget: p.id && isNum(p.budget) && p.budget > 0 ? p.budget : null };
    return r;
  }).filter((r) => r.n || r.paid.length || r.open.length);
  const sm = new Map();
  for (const i of invs) {
    const k = i.sup ? 's:' + i.sup.id : RD.normRnc(i.rnc) ? 'r:' + RD.normRnc(i.rnc) : 'n:' + (supKey(i.supplier) || '?');
    if (!sm.has(k)) sm.set(k, { name: (i.sup && i.sup.name) || i.supplier || 'Sin proveedor', invs: [] });
    sm.get(k).invs.push(i);
  }
  const bySup = [...sm.values()].sort((a, b) => dopOf(b.invs) - dopOf(a.invs) || b.invs.length - a.invs.length);
  const noInv = D.orders.filter((o) => orderWaitsInv(o, D)).sort((a, b) => String(a.date || a.createdAt || '').localeCompare(String(b.date || b.createdAt || '')));
  const review = open.filter((i) => reviewFlags(i, D).some((f) => f !== 'Sin orden'));
  const noOrd = open.filter((i) => needsOrder(i, D));
  const trIn = S.traslados.filter((t) => !isTrPago(t) && inR(t.date));
  return {
    from, to, pFrom, pTo, invs, prev, paid, open, overdue, waitPay, byProj, bySup, noInv, review, noOrd, trIn,
    approval: approvalOn() ? waitPay.filter((x) => !x.p.approvedAt) : [],
    reponer: reponerGroups(D), accounts: trAccounts().filter((x) => x.amount >= 0.01), credits: D.credits.filter((c) => c.balance > 0.005),
    trBad: S.traslados.filter((t) => trState(t) === 'diferencia'), trWait: S.traslados.filter((t) => trState(t) === 'porrecibir'),
  };
}
const infRange = (from, to) => `Del ${fmtDmy(from)} al ${fmtDmy(to)}`;
const infTitle = (from, to) => `Informe ${fmtDmy(from).slice(0, 5)} al ${fmtDmy(to)}`;
// Lo que necesita atención, en frases cortas (va en el PDF y en la vista previa).
function infAlerts(R) {
  const out = [];
  if (R.overdue.length) out.push(`${plural(R.overdue.length, 'factura vencida', 'facturas vencidas')} por ${totalStr(R.overdue, 'toPay')}.`);
  if (R.approval.length) out.push(`${plural(R.approval.length, 'pago espera', 'pagos esperan')} la aprobación del dueño.`);
  if (R.review.length) out.push(`${plural(R.review.length, 'factura tiene', 'facturas tienen')} algo que revisar (datos, NCF, conduces o montos).`);
  if (R.noOrd.length) out.push(`${plural(R.noOrd.length, 'factura no tiene', 'facturas no tienen')} orden de compra.`);
  if (R.noInv.length) out.push(`${plural(R.noInv.length, 'orden de compra no tiene', 'órdenes de compra no tienen')} su factura todavía.`);
  if (R.trBad.length) out.push(`${plural(R.trBad.length, 'traslado llegó', 'traslados llegaron')} con diferencia entre lo que salió y lo que llegó.`);
  if (R.trWait.length) out.push(`${plural(R.trWait.length, 'traslado no tiene', 'traslados no tienen')} anotado lo que llegó.`);
  return out;
}

async function buildInfPdf(R) {
  const { PDFDocument, StandardFonts, rgb } = await pdflib();
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const st = S.settings || {};
  doc.setTitle(pdfSafe(infTitle(R.from, R.to)));
  doc.setCreator(PDF_CREATOR);
  const W = 612, H = 792, X0 = 38, X1 = 574, BOT = 46;
  const NAVY = rgb(0.137, 0.255, 0.353), INK = rgb(0.1, 0.11, 0.13), GREY = rgb(0.42, 0.45, 0.5), RED = rgb(0.71, 0.14, 0.09);
  const GRID = rgb(0.75, 0.79, 0.85), WHITE = rgb(1, 1, 1), BAND = rgb(0.95, 0.96, 0.98), SOFT = rgb(0.92, 0.94, 0.97);
  const logo = await docLogo(doc);
  const fitT = (s, f, size, w) => { let x = pdfSafe(s); if (f.widthOfTextAtSize(x, size) <= w) return x; while (x.length > 1 && f.widthOfTextAtSize(x + '…', size) > w) x = x.slice(0, -1); return x + '…'; };
  let p, y, head = null;
  const newPage = () => {
    p = doc.addPage([W, H]);
    y = drawLetterhead(p, { st, font, bold, rgb, logo, x: X0, xr: X1, y: H - 34, title: 'INFORME QUINCENAL', sub: infRange(R.from, R.to) }) - 20;
  };
  const text = (s, x, size = 9, f = font, color = INK) => p.drawText(pdfSafe(s), { x, y, size, font: f, color });
  const rightT = (s, xr, size = 9, f = font, color = INK) => { const v = pdfSafe(s); p.drawText(v, { x: xr - f.widthOfTextAtSize(v, size), y, size, font: f, color }); };
  const need = (h) => { if (y - h < BOT) { newPage(); if (head) head(); } };
  const section = (title, note) => {
    head = null;
    need(56);
    y -= 6;
    text(title.toUpperCase(), X0, 10.5, bold, NAVY);
    if (note) rightT(note, X1, 8, font, GREY);
    y -= 5;
    p.drawLine({ start: { x: X0, y }, end: { x: X1, y }, thickness: 0.8, color: NAVY });
    y -= 14;
  };
  const para = (s, size = 9, color = INK, x = X0) => { for (const ln of wrapText(s, font, size, X1 - x)) { need(size + 4); text(ln, x, size, font, color); y -= size + 4; } };
  const bullet = (s, color = INK) => { const lines = wrapText(s, font, 9, X1 - X0 - 12); lines.forEach((ln, k) => { need(13); if (!k) p.drawCircle({ x: X0 + 3, y: y + 3, size: 1.6, color: NAVY }); text(ln, X0 + 11, 9, font, color); y -= 13; }); };
  // Tabla: cols = [[título, ancho, 'r' si va a la derecha]]; filas de textos; la última puede ser de totales.
  const table = (cols, rows, o = {}) => {
    const xs = [X0]; for (const c of cols) xs.push(xs[xs.length - 1] + c[1]);
    const rH = 15, hH = 17;
    const drawHead = () => {
      p.drawRectangle({ x: X0, y: y - hH + 12, width: X1 - X0, height: hH, color: NAVY });
      cols.forEach(([t, w, al], k) => { if (al === 'r') rightT(fitT(t, bold, 7.5, w - 8), xs[k + 1] - 4, 7.5, bold, WHITE); else text(fitT(t, bold, 7.5, w - 8), xs[k] + 4, 7.5, bold, WHITE); });
      y -= hH;
    };
    need(hH + rH * Math.min(rows.length || 1, 3));
    drawHead();
    head = drawHead;
    rows.forEach((r, n) => {
      const tot = o.total && n === rows.length - 1;
      if (y - rH < BOT) { newPage(); drawHead(); }
      if (tot) { p.drawRectangle({ x: X0, y: y - rH + 11, width: X1 - X0, height: rH, color: SOFT }); p.drawLine({ start: { x: X0, y: y + 11 }, end: { x: X1, y: y + 11 }, thickness: 1, color: NAVY }); }
      else if (n % 2) p.drawRectangle({ x: X0, y: y - rH + 11, width: X1 - X0, height: rH, color: BAND });
      cols.forEach(([, w, al], k) => {
        const v = r[k] == null ? '' : String(r[k]), f = tot || (o.boldCol === k) ? bold : font, red = o.red && o.red(n, k);
        if (al === 'r') rightT(fitT(v, f, 8, w - 8), xs[k + 1] - 4, 8, f, red ? RED : INK); else text(fitT(v, f, 8, w - 8), xs[k] + 4, 8, f, red ? RED : INK);
      });
      y -= rH;
    });
    p.drawLine({ start: { x: X0, y: y + 11 }, end: { x: X1, y: y + 11 }, thickness: 0.6, color: GRID });
    head = null;
    y -= 10;
  };
  const M = (list, field = 'amount') => totalStr(list, field);
  newPage();

  // 1) Resumen
  section('Resumen del período', `${plural(daysBetween(R.from, R.to) + 1, 'día', 'días')}`);
  const overdueAmt = R.overdue.length ? M(R.overdue, 'toPay') : money(0);
  const kpis = [
    ['Facturado', M(R.invs), plural(R.invs.length, 'factura recibida', 'facturas recibidas')],
    ['Pagado', M(amtRows(R.paid)), plural(R.paid.length, 'pago de factura', 'pagos de facturas')],
    ['Por pagar hoy', M(R.open, 'toPay'), plural(R.open.length, 'factura pendiente', 'facturas pendientes')],
    ['Vencido hoy', overdueAmt, R.overdue.length ? plural(R.overdue.length, 'factura vencida', 'facturas vencidas') : 'Nada vencido'],
  ];
  const gap = 10, bw = (X1 - X0 - gap * 3) / 4, bh = 54;
  need(bh + 10);
  kpis.forEach(([lbl, val, sub], k) => {
    const x = X0 + k * (bw + gap), red = k === 3 && R.overdue.length;
    p.drawRectangle({ x, y: y - bh + 12, width: bw, height: bh, color: BAND, borderColor: GRID, borderWidth: 0.6 });
    p.drawRectangle({ x, y: y - bh + 12, width: 3, height: bh, color: red ? RED : NAVY });
    p.drawText(pdfSafe(lbl.toUpperCase()), { x: x + 10, y: y - 2, size: 7.5, font: bold, color: GREY });
    let sz = 13; const v = pdfSafe(val); while (sz > 8 && bold.widthOfTextAtSize(v, sz) > bw - 16) sz -= 0.5;
    p.drawText(fitT(v, bold, sz, bw - 16), { x: x + 10, y: y - 21, size: sz, font: bold, color: red ? RED : NAVY });
    p.drawText(fitT(sub, font, 7.5, bw - 16), { x: x + 10, y: y - 35, size: 7.5, font, color: GREY });
  });
  y -= bh + 8;
  const prevTxt = R.prev.length ? `En el período anterior (${infRange(R.pFrom, R.pTo).toLowerCase()}) ${R.prev.length === 1 ? 'se recibió' : 'se recibieron'} ${plural(R.prev.length, 'factura', 'facturas')} por ${M(R.prev)}.` : '';
  para([
    `Del ${fmtDmy(R.from)} al ${fmtDmy(R.to)} ${R.invs.length === 1 ? 'se recibió' : 'se recibieron'} ${plural(R.invs.length, 'factura', 'facturas')} por ${M(R.invs)}${R.invs.length ? ` (${montoEnLetras(dopOf(R.invs)).toLowerCase()})` : ''}.`,
    prevTxt,
    `En el mismo período se pagaron ${M(amtRows(R.paid))}.`,
    `A la fecha de este informe quedan ${plural(R.open.length, 'factura', 'facturas')} por pagar por ${M(R.open, 'toPay')}${R.overdue.length ? `, de las cuales ${plural(R.overdue.length, 'está vencida', 'están vencidas')} por ${overdueAmt}` : ''}.`,
    R.trIn.length ? `Hubo ${plural(R.trIn.length, 'traslado', 'traslados')} de materiales entre obras por ${money(round2(R.trIn.reduce((t, x) => t + (isNum(x.total) ? x.total : 0), 0)))}.` : '',
  ].filter(Boolean).join(' '));
  y -= 4;

  // 2) Lo que necesita atención
  section('Requiere atención');
  const alerts = infAlerts(R);
  if (alerts.length) alerts.forEach((a) => bullet(a)); else para('Nada fuera de lo normal en este período.', 9, GREY);
  y -= 4;

  // 3) Por obra
  if (R.byProj.length) {
    section('Por obra', 'Montos del período, lo pendiente y el gasto a la fecha');
    const rows = R.byProj.map((r) => {
      const pct = r.budget && isNum(r.spent) ? Math.round((r.spent / r.budget) * 100) : null;
      return [r.p.name, M(r.billed), M(amtRows(r.paid)), M(r.open, 'toPay'), isNum(r.spent) ? money(r.spent) : '—', r.budget ? money(r.budget) : '—', pct == null ? '—' : pct + ' %', pct];
    });
    const over = rows.map((r) => r[7] != null && r[7] > 100);
    rows.push(['Total', M(R.invs), M(amtRows(R.paid)), M(R.open, 'toPay'), '', '', '']);
    table([['Obra', 112], ['Facturado', 78, 'r'], ['Pagado', 78, 'r'], ['Por pagar hoy', 78, 'r'], ['Gastado a la fecha', 78, 'r'], ['Presupuesto', 78, 'r'], ['Uso', 34, 'r']], rows, { total: true, red: (n, k) => k === 6 && over[n] });
    if (over.some(Boolean)) para('En rojo: la obra ya gastó más que su presupuesto.', 7.5, GREY);
    para('«Gastado a la fecha» suma todas las facturas de la obra y los materiales recibidos de otras obras (menos los que dio). No incluye la mano de obra.', 7.5, GREY);
    y -= 4;
  }

  // 4) Por proveedor
  if (R.bySup.length) {
    section('Por proveedor', 'Facturas recibidas en el período');
    const top = R.bySup.slice(0, 15), rest = R.bySup.slice(15);
    const rows = top.map((g) => [g.name, String(g.invs.length), M(g.invs), M(g.invs.filter((i) => i.status !== 'pagada'), 'toPay')]);
    if (rest.length) { const all = rest.flatMap((g) => g.invs); rows.push([`Otros ${rest.length} proveedores`, String(all.length), M(all), M(all.filter((i) => i.status !== 'pagada'), 'toPay')]); }
    rows.push(['Total', String(R.invs.length), M(R.invs), M(R.invs.filter((i) => i.status !== 'pagada'), 'toPay')]);
    table([['Proveedor', 256], ['Facturas', 60, 'r'], ['Facturado', 110, 'r'], ['Falta por pagar', 110, 'r']], rows, { total: true });
  }

  // 5) Pendiente a la fecha
  section('Pendiente a la fecha', 'Al ' + fmtDmy(todayISO()));
  const stage = [['pendiente', 'Sin meter en un pago'], ['enpago', 'En un pago por presentar'], ['presentada', 'Presentadas, esperando el pago']];
  const sRows = stage.map(([k, l]) => { const l2 = R.open.filter((i) => i.status === k); return [l, String(l2.length), M(l2, 'toPay')]; }).filter((r) => r[1] !== '0');
  if (sRows.length) { sRows.push(['Total por pagar', String(R.open.length), M(R.open, 'toPay')]); table([['Estado de las facturas por pagar', 316], ['Facturas', 80, 'r'], ['Monto', 140, 'r']], sRows, { total: true }); }
  else para('No hay facturas por pagar.', 9, GREY);
  if (R.overdue.length) {
    need(40); text('Facturas vencidas', X0, 9, bold, INK); y -= 14;
    const rows = R.overdue.slice(0, 20).map((i) => [i.supplier || 'Factura', i.number ? RD.normNcf(i.number) : '', i.project ? i.project.name : '', fmtDmy(i.due), String(-dueInfo(i).days), money(i.toPay, i.currency)]);
    if (R.overdue.length > 20) rows.push([`y ${plural(R.overdue.length - 20, 'factura más', 'facturas más')}`, '', '', '', '', M(R.overdue.slice(20), 'toPay')]);
    table([['Proveedor', 160], ['NCF', 92], ['Obra', 104], ['Venció', 56], ['Días', 36, 'r'], ['Monto', 88, 'r']], rows, { red: (n, k) => k === 4 });
  }
  if (R.waitPay.length) {
    need(40); text('Pagos presentados', X0, 9, bold, INK); y -= 14;
    table([['Pago', 236], ['Presentado', 70], ['Facturas', 60, 'r'], ['Aprobación', 80], ['Monto', 90, 'r']], R.waitPay.map(({ p: py, invs }) => [[payNo(py), py.name || 'Pago'].filter(Boolean).join(' · '), fmtDmy(py.presentedAt), String(invs.length), approvalOn() ? (py.approvedAt ? 'Aprobado' : 'Espera al dueño') : '—', payNet(py, derive(), invs).netStr]));
  }
  const repPend = R.reponer.filter((g) => g.pend.length || g.inPay.length);
  if (repPend.length) {
    need(40); text('Por reponer (pagado al contado por alguien de la empresa)', X0, 9, bold, INK); y -= 14;
    table([['Persona', 296], ['Facturas', 80, 'r'], ['Monto', 160, 'r']], repPend.map((g) => { const l = [...g.pend, ...g.inPay]; return [g.who, String(l.length), M(l, 'toPay')]; }));
  }
  if (R.noInv.length) {
    need(40); text('Órdenes de compra que todavía no tienen factura', X0, 9, bold, INK); y -= 14;
    const rows = R.noInv.slice(0, 15).map((o) => { const d = String(o.date || o.createdAt || '').slice(0, 10); return [orderNo(o), o.supplier || '', o.project ? o.project.name : '', fmtDmy(d), ymd(d) ? String(daysBetween(d, todayISO())) : '', orderEst(o) ? money(orderEst(o)) : '—']; });
    if (R.noInv.length > 15) rows.push([`y ${R.noInv.length - 15} más`, '', '', '', '', '']);
    table([['Orden', 70], ['Proveedor', 170], ['Obra', 110], ['Fecha', 56], ['Días', 40, 'r'], ['Estimado', 90, 'r']], rows);
  }
  if (R.credits.length) {
    need(40); text('Saldo a favor con proveedores (devoluciones de lo ya pagado)', X0, 9, bold, INK); y -= 14;
    table([['Proveedor', 196], ['Devolución', 170], ['Disponible', 170, 'r']], R.credits.map((c) => [c.supplier || 'Proveedor', crLabel(c), money(c.balance, c.currency)]));
  }
  if (R.accounts.length) {
    need(40); text('Cuentas entre obras por traslados de materiales', X0, 9, bold, INK); y -= 14;
    table([['Obra que debe', 196], ['Le debe a', 196], ['Monto', 144, 'r']], R.accounts.map((x) => [trProj(x.debtor), trProj(x.creditor), money(x.amount)]));
  }

  // 6) Detalle
  section('Facturas recibidas en el período', plural(R.invs.length, 'factura', 'facturas'));
  if (R.invs.length) {
    const rows = R.invs.map((i) => [fmtDmy(invDay(i)), i.supplier || 'Factura', i.number ? RD.normNcf(i.number) : '', i.project ? i.project.name : 'Sin proyecto', isNum(i.amount) ? money(i.amount, i.currency) : '—', INV_LABEL[i.status] || '']);
    rows.push(['Total', '', '', '', M(R.invs), '']);
    table([['Fecha', 54], ['Proveedor', 166], ['NCF', 92], ['Obra', 98], ['Monto', 78, 'r'], ['Estado', 48]], rows, { total: true });
  } else para('No se recibieron facturas en este período.', 9, GREY);
  section('Pagos hechos en el período', plural(R.paid.length, 'pago', 'pagos'));
  if (R.paid.length) {
    const rows = R.paid.map((x) => [fmtDmy(x.date), x.i.supplier || 'Factura', x.i.number ? RD.normNcf(x.i.number) : '', x.i.project ? x.i.project.name : '', x.how, money(x.amount, x.currency)]);
    rows.push(['Total', '', '', '', '', M(amtRows(R.paid))]);
    table([['Fecha', 54], ['Proveedor', 130], ['NCF', 80], ['Obra', 76], ['Cómo se pagó', 122], ['Monto', 74, 'r']], rows, { total: true });
  } else para('No se marcaron pagos en este período.', 9, GREY);

  // Firmas
  need(70);
  y -= 34;
  const sw = 200;
  [[X0, 'Preparado por', st.preparedBy || ''], [X1 - sw, 'Recibido por', '']].forEach(([x, lbl, name]) => {
    p.drawLine({ start: { x, y }, end: { x: x + sw, y }, thickness: 0.8, color: INK });
    const yy = y;
    y = yy - 12; text(lbl, x + (sw - bold.widthOfTextAtSize(pdfSafe(lbl), 9)) / 2, 9, bold, INK);
    if (name) { y = yy - 23; text(fitT(name, font, 8.5, sw), x + (sw - font.widthOfTextAtSize(fitT(name, font, 8.5, sw), 8.5)) / 2, 8.5, font, GREY); }
    y = yy;
  });
  stampPages(doc, font, rgb, 'Informe quincenal', { x: X0, y: 20 });
  return doc.save();
}

function infWorkbook(R) {
  const { XS, sheetXml, buildXlsx, excelDate } = FILES;
  const st = S.settings || {};
  const title = 'Informe quincenal - ' + infRange(R.from, R.to).toLowerCase();
  const Dt = (s) => { const d = excelDate(String(s || '').slice(0, 10)); return d == null ? { v: '' } : { v: d, s: XS.date }; };
  const Mn = (v, cur) => (isNum(v) ? { v: round2(v), s: normCur(cur) === 'USD' ? XS.moneyUsd : XS.money } : { v: '' });
  const top = (name) => [[{ v: st.company || 'Informe quincenal', s: XS.title }], [{ v: name, s: XS.bold }], [{ v: infRange(R.from, R.to) + ' · generado el ' + fmtDate(todayISO()), s: XS.muted }], []];
  const H = (list, rightFrom) => list.map((v, j) => ({ v, s: rightFrom != null && j >= rightFrom ? XS.headR : XS.head }));
  const other = [...sumBy([...R.invs, ...R.open], 'amount').keys()].some((c) => c !== 'DOP');
  const rs = top('Resumen');
  rs.push(H(['Concepto', 'Cantidad', 'Monto (RD$)'], 1));
  rs.push([{ v: 'Facturado en el período' }, { v: R.invs.length, s: XS.int }, Mn(dopOf(R.invs))]);
  rs.push([{ v: 'Facturado en el período anterior' }, { v: R.prev.length, s: XS.int }, Mn(dopOf(R.prev))]);
  rs.push([{ v: 'Pagado en el período' }, { v: R.paid.length, s: XS.int }, Mn(dopOf(amtRows(R.paid)))]);
  rs.push([{ v: 'Por pagar hoy' }, { v: R.open.length, s: XS.int }, Mn(dopOf(R.open, 'toPay'))]);
  rs.push([{ v: 'Vencido hoy' }, { v: R.overdue.length, s: XS.int }, Mn(dopOf(R.overdue, 'toPay'))]);
  if (R.credits.length) rs.push([{ v: 'Saldo a favor con proveedores (devoluciones)' }, { v: R.credits.length, s: XS.int }, Mn(round2(R.credits.filter((c) => normCur(c.currency) === 'DOP').reduce((t, c) => t + c.balance, 0)))]);
  rs.push([]);
  for (const a of infAlerts(R)) rs.push([{ v: a }]);
  if (other) rs.push([{ v: 'Hay facturas en otras monedas: el resumen suma solo los pesos; el detalle tiene cada una con su moneda.', s: XS.muted }]);
  const po = top('Por obra');
  po.push(H(['Obra', 'Facturas', 'Facturado', 'Pagado', 'Por pagar hoy', 'Gastado a la fecha', 'Presupuesto', 'Uso %'], 1));
  for (const r of R.byProj) po.push([{ v: r.p.name }, { v: r.n, s: XS.int }, Mn(dopOf(r.billed)), Mn(dopOf(amtRows(r.paid))), Mn(dopOf(r.open, 'toPay')), Mn(r.spent), Mn(r.budget), r.budget && isNum(r.spent) ? { v: Math.round((r.spent / r.budget) * 100), s: XS.int } : { v: '' }]);
  po.push([{ v: 'Total', s: XS.totLabel }, { v: R.invs.length, s: XS.totInt }, { v: dopOf(R.invs), s: XS.totMoney }, { v: dopOf(amtRows(R.paid)), s: XS.totMoney }, { v: dopOf(R.open, 'toPay'), s: XS.totMoney }]);
  const ps = top('Por proveedor');
  ps.push(H(['Proveedor', 'Facturas', 'Facturado', 'Falta por pagar'], 1));
  for (const g of R.bySup) ps.push([{ v: g.name }, { v: g.invs.length, s: XS.int }, Mn(dopOf(g.invs)), Mn(dopOf(g.invs.filter((i) => i.status !== 'pagada'), 'toPay'))]);
  ps.push([{ v: 'Total', s: XS.totLabel }, { v: R.invs.length, s: XS.totInt }, { v: dopOf(R.invs), s: XS.totMoney }, { v: dopOf(R.invs.filter((i) => i.status !== 'pagada'), 'toPay'), s: XS.totMoney }]);
  const fs = top('Facturas recibidas en el período');
  fs.push(H(['Fecha', 'Proveedor', 'RNC', 'NCF', 'Obra', 'Orden de compra', 'Monto', 'Falta por pagar', 'Estado', 'Forma de pago'], 6));
  for (const i of R.invs) fs.push([Dt(invDay(i)), { v: i.supplier || '' }, { v: i.rnc ? RD.fmtRnc(i.rnc) : '' }, { v: i.number ? RD.normNcf(i.number) : '' }, { v: i.project ? i.project.name : 'Sin proyecto' }, { v: (i.orders || []).map(orderNo).join(', ') }, Mn(i.amount, i.currency), Mn(i.status === 'pagada' ? 0 : i.toPay, i.currency), { v: INV_LABEL[i.status] || '' }, { v: i.payMode === 'directo' ? 'Al contado (ya pagada)' : i.payMode === 'reponer' ? 'Por reponer' + (i.paidBy ? ' a ' + i.paidBy : '') : 'A crédito' }]);
  fs.push([{ v: 'Total', s: XS.totLabel }, ...Array(5).fill(0).map(() => ({ v: '', s: XS.totBlank })), { v: dopOf(R.invs), s: XS.totMoney }]);
  const pg = top('Pagos hechos en el período');
  pg.push(H(['Fecha', 'Proveedor', 'NCF', 'Obra', 'Cómo se pagó', 'Monto'], 5));
  for (const x of R.paid) pg.push([Dt(x.date), { v: x.i.supplier || '' }, { v: x.i.number ? RD.normNcf(x.i.number) : '' }, { v: x.i.project ? x.i.project.name : '' }, { v: x.how }, Mn(x.amount, x.currency)]);
  pg.push([{ v: 'Total', s: XS.totLabel }, ...Array(4).fill(0).map(() => ({ v: '', s: XS.totBlank })), { v: dopOf(amtRows(R.paid)), s: XS.totMoney }]);
  const pe = top('Pendiente a la fecha');
  pe.push(H(['Proveedor', 'NCF', 'Obra', 'Fecha', 'Vence', 'Días vencida', 'Estado', 'Por pagar'], 7));
  for (const i of [...R.open].sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')) || invDay(a).localeCompare(invDay(b)))) { const d = dueInfo(i); pe.push([{ v: i.supplier || '' }, { v: i.number ? RD.normNcf(i.number) : '' }, { v: i.project ? i.project.name : 'Sin proyecto' }, Dt(invDay(i)), Dt(i.due), d && d.overdue ? { v: -d.days, s: XS.int } : { v: '' }, { v: INV_LABEL[i.status] || '' }, Mn(i.toPay, i.currency)]); }
  pe.push([{ v: 'Total', s: XS.totLabel }, ...Array(6).fill(0).map(() => ({ v: '', s: XS.totBlank })), { v: dopOf(R.open, 'toPay'), s: XS.totMoney }]);
  if (R.noInv.length) {
    pe.push([], [{ v: 'Órdenes de compra sin factura', s: XS.bold }], H(['Orden', 'Proveedor', 'Obra', 'Fecha', 'Estimado'], 4));
    for (const o of R.noInv) pe.push([{ v: orderNo(o) }, { v: o.supplier || '' }, { v: o.project ? o.project.name : '' }, Dt(o.date || o.createdAt), Mn(orderEst(o))]);
  }
  const footer = `&L${(st.company || 'Informe').replace(/&/g, '&&')}&C${title.replace(/&/g, '&&')}&RPágina &P de &N`;
  return buildXlsx([
    { name: 'Resumen', xml: sheetXml(rs, { widths: [62, 12, 18], selected: true, footer }) },
    { name: 'Por obra', xml: sheetXml(po, { widths: [30, 10, 16, 16, 16, 18, 16, 8], footer, landscape: true }) },
    { name: 'Por proveedor', xml: sheetXml(ps, { widths: [40, 10, 16, 16], footer }) },
    { name: 'Facturas', xml: sheetXml(fs, { widths: [11, 32, 14, 16, 22, 16, 14, 14, 12, 22], freeze: 5, landscape: true, footer }) },
    { name: 'Pagos', xml: sheetXml(pg, { widths: [11, 32, 16, 22, 30, 14], freeze: 5, footer }) },
    { name: 'Pendiente', xml: sheetXml(pe, { widths: [32, 16, 22, 11, 11, 12, 18, 14], freeze: 5, landscape: true, footer }) },
  ], { title, creator: st.preparedBy || PDF_CREATOR, names: [] });
}

function infDates() {
  const f = $('#inf-from'), t = $('#inf-to');
  let from = f && ymd(f.value) ? f.value : '', to = t && ymd(t.value) ? t.value : '';
  if (!from || !to) return null;
  if (from > to) [from, to] = [to, from];
  return { from, to };
}
function infPreviewHTML(from, to) {
  const R = infData(from, to, derive());
  const al = infAlerts(R);
  return `<div class="inf-kpis"><div><small>Facturado</small><b class="mono">${esc(totalStr(R.invs))}</b><small>${esc(plural(R.invs.length, 'factura', 'facturas'))}</small></div><div><small>Pagado</small><b class="mono">${esc(totalStr(amtRows(R.paid)))}</b><small>${esc(plural(R.paid.length, 'pago', 'pagos'))}</small></div><div><small>Por pagar hoy</small><b class="mono">${esc(totalStr(R.open, 'toPay'))}</b><small>${esc(plural(R.open.length, 'factura', 'facturas'))}</small></div><div class="${R.overdue.length ? 'bad' : ''}"><small>Vencido</small><b class="mono">${esc(R.overdue.length ? totalStr(R.overdue, 'toPay') : money(0))}</b><small>${esc(R.overdue.length ? plural(R.overdue.length, 'factura', 'facturas') : 'Nada vencido')}</small></div></div>${al.length ? `<ul class="inf-al">${al.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}`;
}
function openInforme() {
  const d = infDefault(), last = S.inf && ymd(S.inf.lastTo) ? S.inf : null;
  openSheet(`${sheetHead('Informe quincenal')}
    <div class="sheet-b">
      <p class="hint">Para el jefe: lo facturado y lo pagado en el período, cada obra, cada proveedor, lo pendiente y lo que necesita atención, con el membrete de la empresa. Va cada ${INF_DAYS} días, desde el día después del último informe hasta hoy (aparte del pase de lista).</p>
      <div class="fields inf-dates"><div class="field"><label for="inf-from">Desde</label><input type="date" id="inf-from" value="${esc(d.from)}"></div><div class="field"><label for="inf-to">Hasta</label><input type="date" id="inf-to" value="${esc(d.to)}"></div></div>
      <div id="inf-prev">${infPreviewHTML(d.from, d.to)}</div>
      <p class="hint">${last ? `Último informe: ${esc(infRange(last.lastFrom, last.lastTo).toLowerCase())}${last.at ? `, hecho el ${esc(fmtDate(String(last.at).slice(0, 10)))}` : ''}. El próximo toca el ${esc(fmtDate(infDue()))}.` : 'Cuando lo compartas o lo guardes, la app anota las fechas y te avisa en «Para hacer» cuando toque el próximo.'}</p>
    </div>
    <div class="sheet-f"><button type="button" class="btn primary" data-act="inf-pdf">${ICON.down} PDF del informe</button><button type="button" class="btn" data-act="inf-xlsx">${ICON.sheet} Excel con el detalle</button></div>`, { type: 'inf' });
}
async function makeInforme(kind) {
  const d = infDates();
  if (!d) { toast('Elige las dos fechas.'); return; }
  try {
    const R = infData(d.from, d.to, derive());
    const name = fileSafe(`Informe quincenal ${d.from} al ${d.to}`);
    if (kind === 'pdf') deliverFile(new Blob([await buildInfPdf(R)], { type: 'application/pdf' }), name + '.pdf');
    else deliverFile(infWorkbook(R), name + '.xlsx');
    // Al compartirlo o guardarlo queda anotado como el último informe (para el aviso de los 14 días).
    if (S.ready && canEdit()) S.ready.onDone = () => { if (!S.inf || !ymd(S.inf.lastTo) || d.to > S.inf.lastTo || (d.to === S.inf.lastTo && d.from !== S.inf.lastFrom)) write(() => db.doc('settings/informe').set({ lastFrom: d.from, lastTo: d.to, at: new Date().toISOString(), by: (S.settings && S.settings.preparedBy) || '' })); };
  } catch (e) {
    console.error(e);
    toast('No se pudo preparar el informe.');
  }
}

/* ---------- respaldo ---------- */
async function makeBackup() {
  try {
    const data = await RT.exportAll();
    const files = [{ name: 'respaldo.json', data: JSON.stringify({ app: 'facturas-rd', version: 1, exportedAt: new Date().toISOString(), docs: data.docs, files: data.files.map((f) => ({ id: f.id, type: f.type, createdAt: f.createdAt })) }) }];
    for (const f of data.files) files.push({ name: 'archivos/' + f.id, data: new Uint8Array(f.buf) });
    const blob = FILES.zipStore(files, 'application/zip');
    deliverFile(blob, `facturas-respaldo-${todayISO()}.zip`);
    S.ready.onDone = () => { lsSet('facturas.lastBackup', String(Date.now())); scheduleRender(); };
  } catch (e) {
    console.error(e);
    toast('No se pudo preparar el respaldo.');
  }
}
async function restoreBackup(file) {
  const box = $('#restore-box');
  try {
    const entries = await FILES.unzip(file);
    const man = entries.find((e) => e.name === 'respaldo.json');
    if (!man) throw new Error('Este archivo no es un respaldo de la app.');
    const meta = JSON.parse(new TextDecoder().decode(man.data));
    if (meta.app !== 'facturas-rd' || !Array.isArray(meta.docs)) throw new Error('Este archivo no es un respaldo de la app.');
    const byName = new Map(entries.map((e) => [e.name, e.data]));
    const files = (meta.files || []).map((f) => ({ id: f.id, type: f.type, createdAt: f.createdAt, buf: (byName.get('archivos/' + f.id) || new Uint8Array()).buffer })).filter((f) => f.buf.byteLength);
    const invN = meta.docs.filter((d) => String(d.path).startsWith('invoices/')).length;
    const ordN = meta.docs.filter((d) => String(d.path).startsWith('orders/')).length;
    S.restoreFile = { docs: meta.docs, files, exportedAt: meta.exportedAt };
    if (box) {
      box.hidden = false;
      box.innerHTML = `<div class="confirm"><p>Este respaldo es del ${esc(fmtDate(String(meta.exportedAt || '').slice(0, 10)) || 'día desconocido')} y tiene ${plural(invN, 'factura', 'facturas')}${ordN ? ' y ' + plural(ordN, 'orden de compra', 'órdenes de compra') : ''}. Al restaurarlo se <b>reemplaza todo</b> lo que hay ahora en la app${sealedNote()}.${RT.sync.status().on ? ` Como ${deviceWord()} está ${wide() ? 'conectada' : 'conectado'} a la nube, lo restaurado también se sube y les llega a los otros aparatos.` : ''}</p><div class="actions"><button type="button" class="btn danger solid" data-act="restore-yes">Reemplazar y restaurar</button><button type="button" class="btn" data-act="restore-no">Cancelar</button></div></div>`;
    }
  } catch (e) {
    console.error(e);
    toast(e && e.message ? e.message : 'No se pudo leer el respaldo.');
  }
}
async function confirmRestore() {
  if (!S.restoreFile) return;
  try {
    await RT.importAll(S.restoreFile);
    if (S.restoreFile.exportedAt) lsSet('facturas.lastBackup', String(Date.parse(S.restoreFile.exportedAt) || Date.now()));
    S.restoreFile = null;
    closeSheet();
    S.projectFilter = 'all'; S.paymentId = null;
    toast('Respaldo restaurado');
    renderAll();
  } catch (e) {
    console.error(e);
    toast('No se pudo restaurar. ' + dbErr(e));
  }
}

/* ---------- eventos ---------- */
function onClick(e) {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const a = t.dataset.act, id = t.dataset.id;
  switch (a) {
    case 'tab': if (S.tab === 'asistencia') flushAtt(); S.tab = t.dataset.tab; if (S.tab !== 'pagos') S.paymentId = null; S.payDel = false; nomLeave(); renderAll(); window.scrollTo(0, 0); break;
    case 'filter': S.filter = t.dataset.f; S.focus = null; renderAll(); break;
    case 'filters': S.showFilters = !S.showFilters; renderAll(); break;
    case 'logo-pick': $('#logo-input').click(); break;
    case 'logo-rm': write(() => db.doc('settings/general').update({ logo: '' }), 'Logo quitado').then((ok) => { if (ok) { S.settings = { ...S.settings, logo: '' }; const b = $('#logo-box'); if (b) b.innerHTML = logoBoxHTML(); } }); break;
    case 'invorder': S.invOrder = t.dataset.o; renderAll(); break;
    case 'projf': S.projectFilter = t.dataset.p; renderAll(); break;
    case 'add': pickFiles(); break;
    case 'open-inv': openInvoice(id); break;
    case 'open-pay': closeSheet(); S.tab = 'pagos'; S.paymentId = id; S.payDel = false; renderAll(); window.scrollTo(0, 0); break;
    case 'back': S.paymentId = null; S.payDel = false; nomLeave(); renderAll(); window.scrollTo(0, 0); break;
    case 'new-pay': openPicker('new'); break;
    case 'new-pay-from': { const D = derive(); openPicker('new', visibleList(D).filter((i) => i.status === 'pendiente').map((i) => i.id)); break; }
    case 'more': S.showAll.add(t.dataset.k); renderAll(); break;
    case 'ack': { const f = t.dataset.f; if (['condOverOk', 'condRefsOk', 'qtyOk', 'estOk'].includes(f)) write(() => db.doc('invoices/' + id).update({ [f]: true }), 'Listo'); break; }
    case 'pick-more': openPicker('add'); break;
    case 'pay-status': setPayStatus(S.paymentId, t.dataset.s); break;
    case 'pay-approve': if (amOwner()) write(() => db.doc('payments/' + S.paymentId).update({ approvedAt: new Date().toISOString(), approvedBy: RT.sync.status().email }), 'Pago aprobado'); break;
    case 'pay-return': { S.payRet = { id: S.paymentId, note: (S.payRet && S.payRet.id === S.paymentId && S.payRet.note) || '' }; const b = $('#pay-ret-box'); if (b) { b.hidden = false; $('#pay-ret-note').focus(); } break; }
    case 'pay-return-no': S.payRet = null; if (document.activeElement) document.activeElement.blur(); $('#pay-ret-box').hidden = true; break;
    case 'pay-return-yes': { const note = $('#pay-ret-note').value.trim().slice(0, 300); if (!note) { toast('Escribe qué hay que corregir.'); break; } S.payRet = null; if (document.activeElement) document.activeElement.blur(); if (amOwner()) write(() => db.doc('payments/' + S.paymentId).update({ status: 'armando', presentedAt: '', approvedAt: '', approvedBy: '', returnNote: note, returnedAt: new Date().toISOString(), returnedBy: RT.sync.status().email }), 'Pago devuelto con la nota'); break; }
    case 'pin-open': closeSheet(); openPinSheet(); break;
    case 'pin-off': lsSet(PIN_KEY, ''); closeSheet(); toast('PIN quitado'); break;
    case 'pin-forgot': { const f = $('#lock-forgot'); if (f) f.hidden = !f.hidden; break; }
    case 'pin-reset': { const pw = $('#lock-pass').value; t.disabled = true; RT.sync.relogin(pw).then(() => { lsSet(PIN_KEY, ''); hideLock(); toast('PIN quitado. Puedes poner uno nuevo en Ajustes.'); }).catch(() => { $('#lock-msg').textContent = 'Esa no es la contraseña de la nube.'; t.disabled = false; }); break; }
    case 'pay-rm': removeFromPayment(S.paymentId, id); break;
    case 'pay-pdf': makePdf(S.paymentId); break;
    case 'pay-xlsx': exportPaymentExcel(S.paymentId); break;
    case 'list-xlsx': exportListExcel(); break;
    case 'ent-open': openEntrega(t.dataset.m); break;
    case 'month-toggle': { const m = t.dataset.m; if (S.monthOpen.has(m)) S.monthOpen.delete(m); else S.monthOpen.add(m); renderAll(); break; }
    case 'ent-undo': { const bx = $('#ent-undo-box'); if (bx) { bx.hidden = false; bx.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } break; }
    case 'ent-undo-no': { const bx = $('#ent-undo-box'); if (bx) bx.hidden = true; break; }
    case 'ent-undo-yes': undoEntrega(t.dataset.m); break;
    case 'items-auto-on': setItemsAuto(true); toast('Listo: los artículos se van a leer solos, de una en una, mientras la app esté abierta.'); break;
    case 'items-auto-off': setItemsAuto(false); toast('En pausa. Para seguir, toca «Leerlos solos».'); break;
    case 'items-done-ok': lsSet(LS_ITEMS_OK, '1'); renderAll(); break;
    case 'items-read-order': { const D = derive(), o = D.orderById.get(id); if (o) readItemsMany(orderUnread(o, D)); break; }
    case 'inv-items-read': { const i = S.invoices.find((x) => x.id === id); if (i) readItemsMany([i]); break; }
    case 'pay-del': S.payDel = true; renderAll(); break;
    case 'pay-del-no': S.payDel = false; renderAll(); break;
    case 'pay-del-yes': deletePayment(S.paymentId); break;
    case 'sheet-close': closeSheet(); break;
    case 'inv-view': openViewer(id); break;
    case 'open-cond': openConduce(id); break;
    case 'att-proj': flushAtt(); S.attProject = t.dataset.p; S.attSheet = ''; renderAll(); break;
    case 'att-day': S.attDay = Number(t.dataset.k) || 0; renderAll(); break;
    case 'att-mark': attMark(t.dataset.w, t.dataset.f, t.dataset.v); break;
    case 'att-all': attAll(t.dataset.f); break;
    case 'att-and': attAnd(t.dataset.w, t.dataset.v); break;
    case 'att-surprise': attSurpriseNow(); break;
    case 'att-half': attSetHalf(t.dataset.v === '1'); break;
    case 'att-new': newAttSheet(); break;
    case 'att-start': openAttStart(); break;
    case 'w-card': openWorkerCard(id); break;
    case 'w-photo': wcamOpen(id, 'photo'); break;
    case 'w-video': wcamOpen(id, 'video'); break;
    case 'w-pick': { wcamStop(); const b = $('#wc-cam'); if (b) { b.hidden = true; b.innerHTML = ''; } const i = $(t.dataset.k === 'photo' ? '#wc-photo-pick' : '#wc-video-pick'); if (i) i.click(); break; }
    case 'w-video-share': shareWorkerVideo(id); break;
    case 'cam-shot': wcamShot(); break;
    case 'cam-rec': wcamRecord(); break;
    case 'cam-cancel': { wcamStop(); const b = $('#wc-cam'); if (b) { b.hidden = true; b.innerHTML = ''; } break; }
    case 'att-prev': case 'att-next': { flushAtt(); const sheets = attSheetsOf(S.attProject); const k = sheets.findIndex((x) => x.id === S.attSheet) + (a === 'att-prev' ? 1 : -1); if (sheets[k]) { S.attSheet = sheets[k].id; S.attDay = attTodayIdx(sheets[k]); renderAll(); } break; }
    case 'att-workers': openWorkers(); break;
    case 'att-w-toggle': toggleWorker(id); break;
    case 'att-rules': openAttRules(); break;
    case 'att-xlsx': attExport('xlsx'); break;
    case 'att-pdf': attExport('pdf'); break;
    case 'att-blank': attExport('blank'); break;
    case 'cond-list': closeSheet(); S.tab = 'conduces'; S.condFilter = 'esperando'; S.paymentId = null; renderAll(); window.scrollTo(0, 0); break;
    case 'cfilter': S.condFilter = t.dataset.f; renderAll(); break;
    case 'cp-apply': applyCondPrice(t.dataset.k, t); break;
    case 'cp-hide': setCondNoPrice(t.dataset.k, true); break;
    case 'cp-show': setCondNoPrice(t.dataset.k, false); break;
    case 'sort': toggleSort(t.dataset.scope, t.dataset.k); renderAll(); break;
    case 'sel': break; // la casilla se maneja en «change»
    case 'sel-cell': { const b = t.querySelector('input'); if (b && e.target === t) { b.checked = !b.checked; b.dispatchEvent(new Event('change', { bubbles: true })); } break; }
    case 'sel-pay': { const D = derive(); openPicker('new', [...S.sel].filter((id) => (D.invoices.find((i) => i.id === id) || {}).status === 'pendiente')); break; }
    case 'sel-digi': closeSheet(); openDigi(new Set(S.sel)); syncDigi(); break;
    case 'sel-xlsx': exportListExcel(new Set(S.sel)); break;
    case 'sel-paid': markPaidDirect([...S.sel]); break;
    case 'rep-pay': { const g = reponerGroups(derive()).find((x) => x.who === t.dataset.who); if (g && g.pend.length) createPayment('Reposición a ' + g.who, todayISO(), g.pend.map((i) => i.id)); break; }
    case 'pm-yes': { const raw = S.invoices.find((x) => x.id === id); if (raw) write(() => db.doc('invoices/' + id).update({ payMode: 'directo', termsCheck: false, paidDate: raw.paidDate || raw.date || todayISO(), hist: histAdd(raw, histEntry('Marcada como ya pagada (al contado)')) }), 'Marcada como ya pagada'); break; }
    case 'pm-reponer': write(() => db.doc('invoices/' + id).update({ payMode: 'reponer', termsCheck: false })).then((ok) => { if (ok) toast('Escribe a quién hay que reponérselo y toca Guardar.'); }); break;
    case 'pm-no': write(() => db.doc('invoices/' + id).update({ termsCheck: false }), 'Queda para pagarla en un pago'); break;
    case 'sel-clear': S.sel.clear(); renderAll(); break;
    case 'todo-all': S.todoAll = !S.todoAll; renderAll(); break;
    case 'inf-open': openInforme(); break;
    case 'inf-pdf': makeInforme('pdf'); break;
    case 'inf-xlsx': makeInforme('xlsx'); break;
    case 'more-menu': openMoreMenu(); break;
    case 'go-tab': closeSheet(); if (S.tab === 'asistencia') flushAtt(); S.tab = t.dataset.go; S.paymentId = null; S.payDel = false; nomLeave(); renderAll(); window.scrollTo(0, 0); break;
    case 'cprojf': S.condProject = t.dataset.p; renderAll(); break;
    case 'cond-link-many': { const ids = $$('#cpick input[data-cpick="c"]').filter((b) => b.checked).map((b) => b.value); if (ids.length) { t.disabled = true; linkConduces(ids, t.dataset.inv); } break; }
    case 'cond-add': condTarget = t.dataset.inv || null; $('#cond-input').click(); break;
    case 'cond-view': { const c = S.conduces.find((x) => x.id === id); if (c) showFile({ title: condTitle(c), fileId: c.fileId, fileType: c.fileType }); break; }
    case 'cond-ai': rereadConduce(id, t); break;
    case 'cond-del': $('#cond-del-box').hidden = false; $('#cond-del-box').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); break;
    case 'cond-del-no': $('#cond-del-box').hidden = true; break;
    case 'cond-del-yes': deleteConduce(id); break;
    case 'cond-link': linkConduce(id, t.dataset.inv); break;
    case 'inv-to-cond': invoiceToConduce(id); break;
    case 'inv-to-cr': invoiceToCredit(id); break;
    case 'cr-new': closeSheet(); openCredit(null); break;
    case 'cr-open': closeSheet(); openCredit(id); break;
    case 'cr-all': S.crAll = !S.crAll; renderAll(); break;
    case 'cr-file': { const i = $('#cr-file-in'); if (i) i.click(); break; }
    case 'cr-view': { const f = $('#cr-form'), c = f && f.dataset.id ? S.creditos.find((x) => x.id === f.dataset.id) : null, fid = (f && f.dataset.file) || (c && c.fileId), ft = (f && f.dataset.file && f.dataset.ftype) || (c && c.fileType); if (fid) showFile({ title: 'Hoja de devolución' + (c ? ' ' + crNo(c) : ''), fileId: fid, fileType: ft }); break; }
    case 'cr-refund': creditRefund(id); break;
    case 'cr-refund-rm': creditRefundRm(id); break;
    case 'cr-del': { const b = $('#cr-del-box'); if (b) b.hidden = false; break; }
    case 'cr-del-no': { const b = $('#cr-del-box'); if (b) b.hidden = true; break; }
    case 'cr-del-yes': deleteCredit(id); break;
    case 'pay-cr-add': payCreditAdd(S.paymentId, id); break;
    case 'pay-cr-rm': payCreditRm(S.paymentId, id); break;
    case 'inv-to-page': openPagePick(id); break;
    case 'digi-open': closeSheet(); openDigi(); break;
    case 'digi-pdf': digiSend('archivo', t); break;
    case 'digi-paper': digiSend('papel', t); break;
    case 'digi-mark': digiSend('manual', t); break;
    case 'envio-ok': if (S.envioPending) { t.disabled = true; saveEnvio(S.envioPending.ids, S.envioPending.method, S.envioPending.number).then((ok) => { if (!ok) t.disabled = false; }); } break;
    case 'envio-view': openEnvio(id); break;
    case 'envio-undo':
      // Dos toques: deshacer un envío hace que sus facturas salgan otra vez como por mandar.
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = '¿Deshacer? Toca otra vez'; t.classList.add('danger'); setTimeout(() => { if (t.isConnected) { t.dataset.armed = ''; t.textContent = 'Deshacer'; t.classList.remove('danger'); } }, 4000); break; }
      write(() => db.doc('envios/' + id).delete(), 'Envío deshecho: sus facturas salen otra vez como por mandar').then((ok) => { if (ok) { closeSheet(); setTimeout(openDigi, 250); } });
      break;
    case 'envio-pdf': envioPdfAgain(id); break;
    case 'digi-one': digiOne(id, t); break;
    case 'digi-undo-one': digiUndoOne(id); break;
    case 'ab-add': addAbono(id); break;
    case 'tc-add': addTach(id); break;
    case 'mo-add': { const v = ($('#mo-add') || {}).value; if (!v) { toast('Elige la otra orden.'); break; } addMoreOrder(id, v).then((ok) => { if (ok) refreshMoreOrders(id); }); break; }
    case 'mo-rm': removeOrderFromInv(id, t.dataset.o).then((ok) => { if (ok) refreshMoreOrders(id); }); break;
    case 'tc-link': { const v = ($('#tc-chg') || {}).value; if (!v) { toast('Elige la factura del cambio.'); break; } write(() => db.doc('invoices/' + v).update({ changeOf: id, changeRef: '' }), 'Enlazada: es la factura del cambio').then((ok) => { if (ok) refreshTach(id); }); break; }
    case 'tc-unlink': write(() => db.doc('invoices/' + id).update({ changeOf: null }), 'Enlace quitado').then((ok) => { if (ok) refreshTach(id); }); break;
    case 'tc-rm': removeTach(id, Number(t.dataset.k)); break;
    case 'tc-apply': applyTach(id, Number(t.dataset.v)); break;
    case 'tc-ok': write(() => db.doc('invoices/' + id).update({ struckOk: true }), 'Listo: monto revisado').then((ok) => { if (ok) refreshTach(id); }); break;
    case 'ab-rm': removeAbono(id, Number(t.dataset.k)); break;
    case 'crop-open': openCrop(id); break;
    case 'crop-rot': rotateCrop(); break;
    case 'crop-all': if (cropState) { cropState.pts = [[0, 0], [1, 0], [1, 1], [0, 1]]; drawCrop(); } break;
    case 'crop-go': applyCrop(t); break;
    case 'crop-undo': undoCrop(id); break;
    case 'err-share': deliverFile(new Blob([errList().map((x) => `${x.t} [${x.v}] ${x.m}${x.n > 1 ? ` (x${x.n})` : ''}`).join('\n')], { type: 'text/plain' }), 'registro-de-errores.txt'); break;
    case 'err-clear': lsSet(ERR_KEY, ''); toast('Registro borrado'); { const b = $('#err-box'); if (b) b.remove(); } break;
    case 'sups': openSuppliers(); break;
    case 'sup-open': openSupplier(id); break;
    case 'sup-new': openSupplier(null, { name: t.dataset.name || '', rnc: t.dataset.rnc || '' }); break;
    case 'sup-del': write(() => db.doc('suppliers/' + id).delete(), 'Ficha eliminada').then((ok) => { if (ok) { closeSheet(); setTimeout(openSuppliers, 250); } }); break;
    case 'page-merge': mergeAsPage(id, t.dataset.to); break;
    case 'page-add': pageTarget = id; $('#page-input').click(); break;
    case 'page-rm': removePage(id, Number(t.dataset.k)); break;
    case 'split-open': openSplit(id); break;
    case 'split-go': applySplit(t); break;
    case 'xml-view': openViewer(id, true); break;
    case 'inv-ai': rereadInvoice(id, t); break;
    case 'inv-del': $('#inv-del-box').hidden = false; $('#inv-del-box').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); break;
    case 'inv-del-no': $('#inv-del-box').hidden = true; break;
    case 'inv-del-yes': deleteInvoice(id); break;
    case 'hint-create': hintCreate(id, t); break;
    case 'open-proj': openProject(id); break;
    case 'proj-view': closeSheet(); S.tab = 'facturas'; S.projectFilter = id; S.filter = 'todas'; renderAll(); window.scrollTo(0, 0); break;
    case 'proj-del': $('#proj-del-box').hidden = false; break;
    case 'proj-del-no': $('#proj-del-box').hidden = true; break;
    case 'proj-del-yes': write(() => db.doc('projects/' + id).delete(), 'Proyecto eliminado').then((ok) => { if (ok) closeSheet(); }); break;
    case 'queue-clear': S.queue = S.queue.filter((x) => !x.done); renderQueue(); break;
    case 'viewer-close': closeViewer(); break;
    case 'ofilter': S.orderFilter = t.dataset.f; renderAll(); break;
    case 'ask-inv': openAskInvoices(t.dataset.k); break;
    case 'ask-copy': { const v = ($('#ask-text') || {}).value || ''; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('Copiado. Pégalo en WhatsApp o en un correo.')).catch(() => { const a = $('#ask-text'); if (a) { a.focus(); a.select(); } toast('Selecciónalo y cópialo.'); }); break; }
    case 'ask-share': navigator.share({ text: ($('#ask-text') || {}).value || '' }).catch(() => {}); break;
    case 'ask-wa': window.open('https://wa.me/' + t.dataset.tel + '?text=' + encodeURIComponent(($('#ask-text') || {}).value || ''), '_blank', 'noopener'); break;
    case 'oprojf': S.orderProject = t.dataset.p; renderAll(); break;
    case 'new-order': openOrder(null); break;
    case 'open-order': openOrder(id); break;
    case 'order-add-item': { addItemRow(); const rows = $$('#o-items [data-row]'); const last = rows[rows.length - 1]; if (last) last.querySelector('[data-f="qty"]').focus(); if (S.sheet) S.sheet.dirty = true; break; }
    case 'order-rm-item': { const row = t.closest('[data-row]'); if (row) { const box = row.parentElement; row.remove(); renumberItems(box); if (S.sheet) S.sheet.dirty = true; if (box && box.id === 't-items') trFormRefresh(); } break; }
    case 'tr-new': closeSheet(); openTraslado(null); break;
    case 'tr-open': openTraslado(id); break;
    case 'tr-add-item': { addItemRow({}, '#t-items'); const rows = $$('#t-items [data-row]'); const last = rows[rows.length - 1]; if (last) last.querySelector('[data-f="qty"]').focus(); if (S.sheet) S.sheet.dirty = true; break; }
    case 'tr-pdf': trPdfAction(); break;
    case 'tr-signed': S.trPhotoKind = 'signed'; $('#signed-input').click(); break;
    case 'tr-photo': S.trPhotoKind = t.dataset.k; $('#signed-input').click(); break;
    case 'tr-photo-view': { const x = S.traslados.find((y) => y.id === id), k = t.dataset.k; if (x && x[k + 'PhotoId']) showFile({ title: trNo(x) + (k === 'out' ? ' al salir' : ' al llegar'), fileId: x[k + 'PhotoId'], fileType: x[k + 'PhotoType'] }); break; }
    case 'tr-recv-open': { const bx = $('#tr-recv-box'); if (bx) { bx.hidden = false; const f1 = bx.querySelector('[data-rq]'); if (f1) f1.focus(); } break; }
    case 'tr-recv-save': saveTrRecv(id); break;
    case 'tr-short-ok': { const note = ($('#tr-short-note') || {}).value || ''; write(() => db.doc('traslados/' + id).update({ shortOk: true, shortNote: note.trim().slice(0, 120), updatedAt: new Date().toISOString() }), 'Diferencia aclarada').then((ok) => { if (ok) refreshTrRecv(id); }); break; }
    case 'tr-view-signed': { const x = S.traslados.find((y) => y.id === id); if (x && x.signedFileId) showFile({ title: trNo(x) + ' firmado', fileId: x.signedFileId, fileType: x.signedFileType }); break; }
    case 'tr-del': deleteTr(id); break;
    case 'tr-acc': openTrAccount(t.dataset.a, t.dataset.b); break;
    case 'tr-pay': openTrPago(t.dataset.from || '', t.dataset.to || '', null); break;
    case 'tr-projf': S.trProject = t.dataset.p; renderAll(); break;
    case 'tr-xlsx': trExcel(); break;
    case 'tr-go-proj': closeSheet(); S.tab = 'traslados'; S.trProject = id; S.paymentId = null; S.payDel = false; renderAll(); window.scrollTo(0, 0); break;
    case 'order-pdf': orderPdfAction(); break;
    case 'order-signed': $('#signed-input').click(); break;
    case 'order-view-signed': { const o = S.orders.find((x) => x.id === id); if (o && o.signedFileId) showFile({ title: orderNo(o) + ' firmada', fileId: o.signedFileId, fileType: o.signedFileType }); break; }
    case 'order-annul': orderConfirm('¿Anular esta orden? Queda en el registro como anulada.', 'order-annul-yes', 'Anular orden'); break;
    case 'order-annul-yes': write(() => db.doc('orders/' + S.sheet.id).update({ status: 'anulada' }), 'Orden anulada').then((ok) => { if (ok) closeSheet(); }); break;
    case 'order-del': orderConfirm('¿Eliminar esta orden? Se va a la papelera y ahí se puede recuperar por 30 días.', 'order-del-yes', 'Eliminar orden'); break;
    case 'order-del-yes': deleteOrder(S.sheet && S.sheet.id); break;
    case 'order-confirm-no': $('#o-confirm').hidden = true; break;
    case 'order-fill': fillOrderFromMessage(t, null); break;
    case 'order-fill-photo': $('#fill-photo-input').click(); break;
    case 'link-order': linkOrder(id, t.dataset.order); break;
    case 'order-link-open': openOrderLinkBox(id); break;
    case 'order-link-inv': { const raw = S.invoices.find((x) => x.id === id); (raw && raw.orderId && raw.orderId !== t.dataset.order ? addMoreOrder(id, t.dataset.order) : linkOrder(id, t.dataset.order, 'Factura enlazada a la orden')).then(() => refreshOrderInvBox(t.dataset.order)); break; }
    case 'order-unlink-inv': removeOrderFromInv(id, t.dataset.order).then(() => refreshOrderInvBox(t.dataset.order)); break;
    case 'order-link-cond-open': { const box = $('#o-cond-box'), o = derive().orderById.get(id); if (box && o) { box.hidden = false; box.innerHTML = orderCondPickHTML(o, derive()); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } break; }
    case 'order-link-cond': setCondOrder(id, t.dataset.order).then(() => refreshOrderCondBox(t.dataset.order)); break;
    case 'sup-transport': setSupTransport(t.dataset.name, t.dataset.v === '1'); break;
    case 'order-link-conds': { const ids = $$('#o-cond-box input[data-cpk]:checked').map((x) => x.value); if (!ids.length) { toast('Marca los conduces de esta orden.'); break; } setCondOrders(ids, t.dataset.order).then(() => refreshOrderCondBox(t.dataset.order)); break; }
    case 'order-unlink-cond': setCondOrder(id, null).then(() => refreshOrderCondBox(t.dataset.order)); break;
    case 'nube-connect': nubeConnect(t); break;
    case 'nube-relogin': nubeRelogin(t); break;
    case 'nube-sync': RT.sync.syncNow(); break;
    case 'sync-chip': closeSheet(); openSettings(); RT.sync.syncNow(); setTimeout(() => { const b = $('#nube-box'); if (b) b.scrollIntoView({ block: 'center' }); }, 350); break;
    case 'trash-open': closeSheet(); openTrash(); break;
    case 'trash-restore': t.disabled = true; restoreTrash(id); break;
    case 'trash-empty':
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = '¿Vaciar? Toca otra vez'; setTimeout(() => { if (t.isConnected) { t.dataset.armed = ''; t.textContent = 'Vaciar la papelera'; } }, 4000); break; }
      t.disabled = true; purgeTrash(true).then(() => { toast('Papelera vacía'); closeSheet(); }); break;
    case 'cloud-bk': closeSheet(); openCloudBackups(); break;
    case 'cloud-bk-now': t.disabled = true; t.textContent = 'Guardando…'; RT.sync.backupNow().then((r) => dbw(() => db.doc('settings/respaldos').set({ last: r.at, slot: r.slot, docs: r.docs }))).then(() => { toast('Respaldo guardado en la nube'); openCloudBackups(); }).catch((e) => { console.warn(e); toast('No se pudo guardar el respaldo. Revisa el internet.'); t.disabled = false; t.textContent = 'Hacer uno ahora'; }); break;
    case 'cloud-bk-restore': askCloudRestore(t.dataset.name, t); break;
    case 'cloud-bk-yes': doCloudRestore(t); break;
    case 'cloud-bk-no': cloudRestore = null; $('#cbk-confirm').hidden = true; break;
    case 'nube-share': nubeShare(); break;
    case 'nube-off': { const b = $('#nb-confirm'); if (b) { b.hidden = false; b.innerHTML = '<div class="confirm"><p>¿Desconectar ' + deviceWord() + ' de la nube? Sus datos se quedan aquí, pero ya no se ponen al día con los otros aparatos.</p><div class="actions"><button type="button" class="btn danger solid" data-act="nube-off-yes">Desconectar</button><button type="button" class="btn" data-act="nube-off-no">Cancelar</button></div></div>'; } break; }
    case 'nube-off-yes': RT.sync.disconnect(); toast('Este teléfono ya no se sincroniza. Sus datos se quedan aquí.'); break;
    case 'nube-off-no': { const b = $('#nb-confirm'); if (b) b.hidden = true; break; }
    case 'itbis18': {
      const v = Number(t.dataset.v);
      if (S.sheet && S.sheet.type === 'inv' && S.sheet.id === id && S.sheet.dirty) { if ($('#f-itbis')) $('#f-itbis').value = String(v); const m = t.closest('.msg'); if (m) m.remove(); }
      else write(() => db.doc('invoices/' + id).update({ itbis: v }), 'ITBIS guardado');
      break;
    }
    case 'read-all': { const D = derive(); readMany(D.invoices.filter((i) => needsReading(i) && i.ai !== 'pending')); break; }
    case 'focus': S.focus = t.dataset.f; S.projectFilter = 'all'; S.search = ''; if ($('#f-search')) $('#f-search').value = ''; renderAll(); { const l = $('#f-sum'); if (l) l.scrollIntoView({ block: 'start', behavior: 'smooth' }); } break;
    case 'focus-off': S.focus = null; renderAll(); break;
    case 'go-orders': S.tab = 'ordenes'; S.orderFilter = t.dataset.f; S.orderProject = 'all'; S.paymentId = null; renderAll(); window.scrollTo(0, 0); break;
    case 'pay-ready': { const D = derive(); openPicker('new', D.invoices.filter((i) => readyToPay(i, D)).map((i) => i.id)); break; }
    case 'order-repeat': openOrder(null, false, id); break;
    case 'order-paste': pasteOrderMessage(t); break;
    case 'order-share-signed': shareSigned(id); break;
    case 'no-order': write(() => db.doc('invoices/' + id).update({ noOrder: true }), 'Listo: no lleva orden'); break;
    case 'no-order-undo': write(() => db.doc('invoices/' + id).update({ noOrder: false })); break;
    case 'settings': closeSheet(); openSettings(); break;
    case 'ai-test': testKey(t); break;
    case 'backup': closeSheet(); makeBackup(); break;
    case 'backup-later': lsSet('facturas.backupSnooze', String(Date.now() + 864e5)); renderAll(); break;
    case 'restore': $('#restore-input').click(); break;
    case 'restore-yes': confirmRestore(); break;
    case 'restore-no': S.restoreFile = null; $('#restore-box').hidden = true; break;
    case 'ready-share': readyShare(); break;
    case 'ready-save': readySave(); break;
    case 'install-off': lsSet('facturas.installHintOff', '1'); renderAll(); break;
    case 'update-app': if (S.updateReg && S.updateReg.waiting) { S.updating = true; S.updateReg.waiting.postMessage('skipWaiting'); } break;
    default: nomClick(a, t);
  }
}
async function testKey(btn) {
  const key = $('#st-key').value.trim();
  const status = $('#st-ai-status');
  if (!key) { status.textContent = 'Primero pega la clave.'; return; }
  ai.setKey(key);
  ai.setModel($('#st-model').value);
  btn.disabled = true;
  status.textContent = 'Probando…';
  try {
    await ai.test();
    status.textContent = 'La clave funciona. Las facturas nuevas se van a leer solas.';
    S.aiState = 'ok';
  } catch (e) {
    status.textContent = AI_ERR[e && e.code] || 'No se pudo comprobar la clave. Intenta de nuevo.';
    if (e && AI_STOP.has(e.code)) S.aiState = e.code === 'bad_key' ? 'badkey' : e.code;
  } finally { btn.disabled = false; renderBanner(derive()); }
}
async function hintCreate(id, btn) {
  const i = S.invoices.find((x) => x.id === id);
  if (!i || !i.projectHint) return;
  const name = i.projectHint;
  btn.disabled = true;
  let pid = null;
  const ok = await write(async () => { pid = await ensureProject(name); await db.doc('invoices/' + id).update({ projectId: pid, projectHint: '' }); }, `Proyecto “${name}” listo`);
  if (!ok) { btn.disabled = false; return; }
  if (S.sheet && S.sheet.type === 'inv' && S.sheet.id === id && S.sheet.dirty) {
    const sel = $('#f-proj');
    if (sel && pid) {
      if (![...sel.options].some((o) => o.value === pid)) { const o = document.createElement('option'); o.value = pid; o.textContent = name; sel.insertBefore(o, sel.querySelector('option[value="__new"]')); }
      sel.value = pid;
      $('#f-newproj-wrap').hidden = true;
    }
    const m = btn.closest('.msg'); if (m) m.remove();
  }
}
function onChange(e) {
  const t = e.target;
  if (t.id === 'wc-photo-in' || t.id === 'wc-video-in') { const f = t.files[0]; t.value = ''; if (f) wFileMedia(t.id === 'wc-photo-in' ? 'photo' : 'video', f); return; }
  if (t.id === 'cr-file-in') { const f = t.files[0]; t.value = ''; if (f) crPickFile(f); return; }
  if (t.id === 'c-kind' && $('#c-ret-wrap')) $('#c-ret-wrap').hidden = t.value !== 'equipo';
  if (t.id === 'f-sup') invSupFill('change');
  if (t.id === 'cr-sup') crSupFill('change');
  if (t.id === 'o-sup' && $('#o-sup-help')) $('#o-sup-help').textContent = supInfoLine(t.value.trim() ? supDirFind(t.value) : null);
  if (t.id === 'o-req') { S.orderReq = t.value; S.orderReqName = t.value ? String(t.selectedOptions[0].textContent).replace(/ \(\d+\)$/, '') : ''; renderAll(); return; }
  if (t.id === 'wc-photo-pick' || t.id === 'wc-video-pick') { const f = t.files[0]; t.value = ''; if (f) wFileMedia(t.id === 'wc-photo-pick' ? 'photo' : 'video', f, 'galeria'); return; }
  if (t.id === 'f-proj') { $('#f-newproj-wrap').hidden = t.value !== '__new'; if (t.value === '__new') $('#f-newproj').focus(); }
  if (t.id === 'f-order' || t.id === 'mo-add') {
    const box = $(t.id === 'f-order' ? '#f-order-prev' : '#mo-prev'), D = derive(), o = t.value ? D.orderById.get(t.value) : null;
    if (box) { box.innerHTML = o ? orderPreviewHTML(o, D, S.sheet && S.sheet.id) : ''; if (t.id === 'f-order') box.hidden = !o; }
  }
  if (t.id === 'f-paymode') { for (const w of ['#f-pm-how', '#f-pm-when', '#f-pm-who']) $(w).hidden = !t.value; const l = $('label[for="f-paidby"]'); if (l) l.textContent = t.value === 'reponer' ? 'A quién hay que reponérselo' : 'Quién lo pagó'; if (t.value === 'reponer') $('#f-paidby').focus(); }
  if (t.dataset && t.dataset.f === 'desc' && t.closest && t.closest('#t-items')) trFillPrice(t);
  if (t.id === 't-from' || t.id === 't-to') trFormRefresh();
  if (t.id === 'tp-from' || t.id === 'tp-to') tpRefresh();
  if (t.dataset && t.dataset.wf) saveWorkerField(t);
  if (t.id === 'tc-note' && S.sheet && S.sheet.type === 'inv' && S.sheet.id) write(() => db.doc('invoices/' + S.sheet.id).update({ struckNote: t.value.trim().slice(0, 120) }));
  if ((t.id === 'att-in' || t.id === 'att-out') && S.attSheet) write(() => db.doc('asistencia/' + S.attSheet).update({ [t.id === 'att-in' ? 'entryLimit' : 'exitFrom']: t.value.trim().slice(0, 8) }), 'Guardado');
  if (t.id === 'att-ptime' && S.attSheet) { const sh = S.asistencia.find((x) => x.id === S.attSheet); const v = t.value.replace(/^0(\d)/, '$1'); if (sh) attEdit(sh, (m, sp) => { if (v) sp[S.attDay] = v; else delete sp[S.attDay]; }); }
  if (t.id === 'f-month') {
    S.dateFilter = t.value;
    if (t.value === 'range' && !S.dateFrom && !S.dateTo) { S.dateFrom = todayISO().slice(0, 8) + '01'; S.dateTo = todayISO(); }
    renderAll();
  }
  if ((t.id === 'inf-from' || t.id === 'inf-to') && $('#inf-prev')) { const d = infDates(); if (d) $('#inf-prev').innerHTML = infPreviewHTML(d.from, d.to); }
  if (t.id === 'f-from' || t.id === 'f-to') { S[t.id === 'f-from' ? 'dateFrom' : 'dateTo'] = ymd(t.value) ? t.value : ''; renderAll(); }
  if (t.id === 'att-start-d' || t.id === 'att-start-all') attStartPreview();
  if (t.id === 'c-ord' && $('#c-oprev')) { const D = derive(), o = D.orderById.get(t.value); $('#c-oprev').innerHTML = o ? orderPreviewHTML(o, D, '') : ''; }
  if (t.id === 'o-proj' && t.value) {
    const prev = derive().orders.filter((x) => x.projectId === t.value);
    for (const [sel, f] of [['#o-place', 'place'], ['#o-by', 'requestedBy'], ['#o-dept', 'department']]) {
      const hit = prev.find((x) => x[f]);
      if (hit && $(sel) && !$(sel).value.trim()) $(sel).value = hit[f];
    }
  }
  // Artículo conocido: se pone la unidad que se usó la última vez.
  if (t.matches && t.matches('#o-items [data-f="desc"]') && t.value.trim()) {
    const u = t.closest('[data-row]').querySelector('[data-f="unit"]');
    if (u && !u.value.trim()) {
      const k = norm(t.value);
      for (const o of derive().orders) { const it = (o.items || []).find((x) => x.unit && norm(x.desc) === k); if (it) { u.value = it.unit; break; } }
    }
  }
  if (t.dataset && t.dataset.sel === 'inv') { if (t.checked) S.sel.add(t.value); else S.sel.delete(t.value); const tr = t.closest('tr'); if (tr) tr.classList.toggle('sel', t.checked); syncSelBoxes(); }
  else if (t.dataset && t.dataset.sel === 'all') { for (const b of $$(`#f-list input[data-sel="inv"][data-g="${t.dataset.g}"]`)) { if (t.checked) S.sel.add(b.value); else S.sel.delete(b.value); const tr = b.closest('tr'); if (tr) tr.classList.toggle('sel', t.checked); } syncSelBoxes(); }
  if (t.dataset && t.dataset.cpick === 'all') { for (const b of $$('#cpick input[data-cpick="c"]')) b.checked = t.checked; syncCondPick(); }
  else if (t.dataset && t.dataset.cpick === 'c') syncCondPick();
  if (t.id === 'digi-all') { for (const b of $$('#sheet-root input[data-digi="inv"]')) b.checked = t.checked; syncDigi(); }
  if (t.dataset && t.dataset.digi === 'group') { for (const b of $$(`#sheet-root input[data-digi="inv"][data-g="${t.dataset.g}"]`)) b.checked = t.checked; syncDigi(); }
  if (t.dataset && t.dataset.digi === 'inv') syncDigi();
  if (t.id === 'digi-name' && canEdit()) write(() => db.doc('settings/digitacion').set({ ...(S.digi || {}), name: t.value.trim().slice(0, 60), updatedAt: new Date().toISOString() }), 'Guardado');
  if (t.dataset && t.dataset.pick === 'group') { for (const b of $$(`#sheet-root input[data-pick="inv"][data-g="${t.dataset.g}"]`)) b.checked = t.checked; syncPicker(); } else if (t.dataset && t.dataset.pick === 'inv') syncPicker();
  if ((t.id === 'pd-name' || t.id === 'pd-date') && S.paymentId) {
    const v = t.value.trim();
    if ((t.id === 'pd-name' && !v) || (t.id === 'pd-date' && v && !ymd(v))) return;
    write(() => db.doc('payments/' + S.paymentId).update(t.id === 'pd-name' ? { name: v.slice(0, 80) } : { date: v }), 'Guardado');
  }
  nomChange(t);
}
function onInput(e) {
  const t = e.target;
  if (t.id === 'f-search') { S.search = t.value; renderAll(); return; }
  if (t.id === 'o-search') { S.orderSearch = t.value; renderAll(); return; }
  if (t.id === 'c-search') { S.condSearch = t.value; renderAll(); return; }
  if (t.id === 't-search') { S.trSearch = t.value; renderAll(); return; }
  if (S.sheet && S.sheet.type === 'tr' && t.closest && t.closest('#tr-form') && !t.closest('#tr-recv')) { S.sheet.dirty = true; if (t.dataset && t.dataset.f === 'price') delete t.dataset.src; trFormRefresh(); }
  if (t.id === 'tp-amt') tpRefresh();
  if (t.id === 'pay-ret-note' && S.payRet) S.payRet.note = t.value;
  if (t.id === 'o-link-q') { const r = $('#o-link-results'); if (r) r.innerHTML = orderLinkResultsHTML(t.dataset.order, t.value); return; }
  if (S.sheet && S.sheet.type === 'order' && t.closest && t.closest('#order-form') && t.id !== 'o-msg') S.sheet.dirty = true;
  if (t.closest && t.closest('#o-items') && $('#o-est')) $('#o-est').textContent = estText(collectItems());
  if (t.id === 'f-num') { const v = t.value.toUpperCase(), m = /[BE][^BE]*$/.exec(v); if (m && m.index > 0 && /^[BE]\d*$/.test(v.slice(0, m.index))) t.value = m[0]; }
  if (t.id === 'f-rnc' || t.id === 'f-num') liveHelp(t);
  if (t.id === 'f-sup') invSupFill('typing');
  if (t.id === 'f-rnc') { const r = RD.normRnc(t.value); if (r.length === 9 || r.length === 11) invSupFill('rnc'); }
  if (t.id === 'cr-sup') crSupFill('typing');
  if (t.id === 'cr-rnc') { const r = RD.normRnc(t.value); if (r.length === 9 || r.length === 11) crSupFill('rnc'); }
  if (t.id === 'o-sup' && $('#o-sup-help')) $('#o-sup-help').textContent = supInfoLine(supDirFind(t.value, '', true));
  if (t.id === 'sp-rnc' && $('#sp-name') && !$('#sp-name').value.trim()) { const r = RD.normRnc(t.value); if (r.length === 9 || r.length === 11) { const e = supDirFind('', r); if (e) $('#sp-name').value = e.name; } }
  if (t.id === 'sps-q') { const b = $('#sps-list'); if (b) b.innerHTML = supListHTML(t.value); return; }
  if (S.sheet && S.sheet.type === 'inv' && t.closest && t.closest('#inv-form') && !/^(ab|tc|mo)-/.test(String(t.id || '')) && !(t.dataset && t.dataset.cpick)) S.sheet.dirty = true;
  if (S.sheet && S.sheet.type === 'cond' && t.closest && t.closest('#cond-form')) S.sheet.dirty = true;
  if (S.sheet && S.sheet.type === 'cr' && t.closest && t.closest('#cr-form') && !/^cr-rf-/.test(String(t.id || ''))) S.sheet.dirty = true;
  nomInput(t);
}
function onSubmit(e) {
  const f = e.target;
  e.preventDefault();
  if (f.id === 'inv-form') saveInvoice(f);
  else if (f.id === 'w-add') addWorker();
  else if (NOM_FORMS[f.id]) nomSubmit(f);
  else if (f.id === 'sup-form') saveSupplier(f);
  else if (f.id === 'cr-form') saveCredit(f);
  else if (f.id === 'ent-form') saveEntrega(f);
  else if (f.id === 'att-rules-form') saveAttRules();
  else if (f.id === 'cond-form') saveConduce(f);
  else if (f.id === 'order-form') saveOrder(false);
  else if (f.id === 'tr-form') saveTraslado(false);
  else if (f.id === 'tp-form') saveTrPago();
  else if (f.id === 'pick-form') {
    const ids = $$('#sheet-root input[data-pick="inv"]').filter((b) => b.checked).map((b) => b.value);
    if (!ids.length) return;
    $('#pk-go').disabled = true;
    if (S.sheet.mode === 'new') createPayment($('#pk-name').value, $('#pk-date').value, ids);
    else addToPayment(S.paymentId, ids);
  } else if (f.id === 'proj-add') {
    const inp = $('#proj-name');
    const name = inp.value.trim();
    if (!name) return;
    if (S.projects.some((p) => projKey(p.name) === projKey(name))) { toast('Ese proyecto ya existe.'); return; }
    write(() => db.collection('projects').doc().set({ name: name.slice(0, 80), createdAt: new Date().toISOString() }), 'Proyecto agregado').then((ok) => { if (ok) inp.value = ''; });
  } else if (f.id === 'proj-form') {
    const name = $('#pe-name').value.trim();
    if (!name) return;
    if (S.projects.some((p) => p.id !== f.dataset.id && projKey(p.name) === projKey(name))) { toast('Ya hay otro proyecto con ese nombre.'); return; }
    const bRaw = $('#pe-budget') ? $('#pe-budget').value.trim() : '';
    const budget = bRaw ? parseAmount(bRaw) : null;
    if (bRaw && (budget == null || budget < 0)) { toast('Escribe el presupuesto solo con números.'); return; }
    write(() => db.doc('projects/' + f.dataset.id).update({ name: name.slice(0, 80), budget: budget == null ? null : round2(budget) }), 'Proyecto guardado').then((ok) => { if (ok) closeSheet(); });
  } else if (f.id === 'att-start-form') {
    saveAttStart();
  } else if (f.id === 'lock-form') {
    tryUnlock();
  } else if (f.id === 'pin-form') {
    const a = $('#pin-a').value.trim(), b = $('#pin-b').value.trim();
    if (!/^\d{4,8}$/.test(a)) { $('#pin-msg').textContent = 'El PIN debe tener de 4 a 8 números.'; return; }
    if (a !== b) { $('#pin-msg').textContent = 'Los dos PIN no son iguales.'; return; }
    setPin(a).then(() => { closeSheet(); toast('PIN puesto: se pedirá al abrir la app'); });
  } else if (f.id === 'settings-form') {
    const rncv = RD.normRnc($('#st-rnc').value);
    if (rncv && rncv.length !== 9 && rncv.length !== 11) { toast('El RNC debe tener 9 dígitos (u 11 si es cédula).'); return; }
    const data = { needApproval: $('#st-ap').checked, ownerEmail: $('#st-owner').value.trim().toLowerCase().slice(0, 120), company: $('#st-company').value.trim().slice(0, 100), companyRnc: rncv, area: $('#st-area').value.trim().slice(0, 80), preparedBy: $('#st-name').value.trim().slice(0, 80), address: $('#st-addr').value.trim().slice(0, 120), phone: $('#st-phone').value.trim().slice(0, 30), logo: S.settings.logo || '', orderPrefix: $('#st-oc-prefix').value.trim().slice(0, 8), orderNext: Math.max(1, parseInt($('#st-oc-next').value, 10) || 1), orderNote: $('#st-oc-note').value.trim().slice(0, 500), orderQr: $('#st-oc-qr').checked, updatedAt: new Date().toISOString() };
    const key = $('#st-key').value.trim();
    if (key !== ai.getKey()) S.aiState = 'ok';
    ai.setKey(key);
    ai.setModel($('#st-model').value);
    if ($('#st-items-auto') && $('#st-items-auto').checked !== itemsAutoOn()) setItemsAuto($('#st-items-auto').checked);
    write(() => db.doc('settings/general').set(data), 'Ajustes guardados').then((ok) => { if (ok) { S.settings = data; closeSheet(); renderAll(); } });
  }
}
function bind() {
  document.addEventListener('click', onClick);
  staticFields = new Set($$('.view input, .view textarea'));
  document.addEventListener('focusout', () => { if (heldRender) setTimeout(() => { if (heldRender && !typingInView()) { heldRender = false; scheduleRender(); } }, 250); });
  document.addEventListener('change', onChange);
  document.addEventListener('toggle', (e) => { if (e.target && e.target.id === 'cp-card') S.cpOpen = e.target.open; }, true);
  document.addEventListener('input', onInput);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('#viewer').hidden) closeViewer(); else if (S.sheet) closeSheet(); } });
  document.addEventListener('keydown', onKeys);
  $('#file-input').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) addFiles(files); });
  $('#restore-input').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restoreBackup(f); });
  $('#logo-input').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) setLogo(f); });
  $('#seen-input').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) seenPhoto(f); });
  $('#signed-input').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && S.sheet && S.sheet.type === 'order' && S.sheet.id) attachSigned(S.sheet.id, f); else if (f && S.sheet && S.sheet.type === 'tr' && S.sheet.id) { attachTrSigned(S.sheet.id, f, S.trPhotoKind || 'signed'); S.trPhotoKind = null; } else if (f && nomSignedFor && S.tab === 'nominas' && !S.sheet) attachNomSigned(nomSignedFor, f); nomSignedFor = null; });
  $('#page-input').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; const inv = pageTarget; pageTarget = null; if (files.length && inv) addPages(inv, files); });
  $('#cond-input').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; const inv = condTarget; condTarget = null; if (files.length) addConduceFiles(files, inv); });
  $('#fill-photo-input').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) fillOrderFromMessage(null, f); });
  document.addEventListener('dragover', (e) => { if (canUpload() && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  document.addEventListener('drop', (e) => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); addFiles(e.dataTransfer.files); });
  document.addEventListener('paste', (e) => { const files = e.clipboardData ? [...e.clipboardData.files] : []; if (files.length && !S.sheet) { e.preventDefault(); addFiles(files); } });
  // Si el service worker todavía no sirve los archivos guardados, se cargan directo del teléfono.
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || img.dataset.fb) return;
    const m = /\/_blob\/([^/?#]+)/.exec(img.getAttribute('src') || '');
    if (!m) return;
    img.dataset.fb = '1';
    RT.assets.objectUrl(decodeURIComponent(m[1])).then((u) => { if (u) img.src = u; });
  }, true);
  window.addEventListener('online', () => { if (S.aiState !== 'ok') scheduleRender(); retryOffline(); scheduleItemsAuto(1500); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAtt(); else scheduleRender(); });
  if (wideMQ && wideMQ.addEventListener) wideMQ.addEventListener('change', () => scheduleRender());
  setInterval(() => { if (document.visibilityState === 'visible') renderTodo(derive()); }, 300000);
  window.addEventListener('pagehide', () => { flushAtt(); });
}

/* ---------- service worker (funciona sin internet y se actualiza sola) ---------- */
// Actualización sola: la versión nueva se instala al abrir la app o al volver a ella, siempre que no se esté
// llenando nada (ninguna hoja abierta, sin archivos en proceso, sin lecturas ni PDF en curso).
let lastShown = Date.now();
function busyNow() {
  return !!(S.sheet || !$('#viewer').hidden || S.busyPdf || S.queue.some((x) => !x.done) || aiRunning || aiJobs.length || readingMany || attPend);
}
function tryAutoUpdate() {
  const reg = S.updateReg;
  if (!reg || !reg.waiting || S.updating || Date.now() - lastShown > 60000 || busyNow()) return false;
  S.updating = true;
  lsSet('facturas.justUpdated', '1');
  reg.waiting.postMessage('skipWaiting');
  return true;
}
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    S.swReg = reg;
    const check = () => { if (reg.waiting && navigator.serviceWorker.controller) { S.updateReg = reg; if (!tryAutoUpdate()) renderAll(); } };
    check();
    reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') check(); }); });
    setInterval(() => reg.update().catch(() => {}), 3600000);
  }).catch((e) => console.warn('SW', e));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    lastShown = Date.now();
    if (S.swReg) S.swReg.update().catch(() => {});
    tryAutoUpdate();
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (S.updating && !reloaded) { reloaded = true; location.reload(); } });
}

/* ---------- arranque ---------- */
function subscribe() {
  db.doc('settings/general').onSnapshot((snap) => { S.settings = (snap.exists && snap.data()) || {}; scheduleRender(); }, (err) => console.warn(err));
  db.doc('settings/asistencia').onSnapshot((snap) => { S.attRules = (snap.exists && snap.data()) || {}; scheduleRender(); }, (err) => console.warn(err));
  db.doc('settings/respaldos').onSnapshot((snap) => { S.bk = (snap.exists && snap.data()) || {}; scheduleRender(); }, (err) => console.warn(err));
  db.doc('settings/digitacion').onSnapshot((snap) => { S.digi = (snap.exists && snap.data()) || {}; scheduleRender(); }, (err) => console.warn(err));
  db.doc('settings/conduces').onSnapshot((snap) => { S.condCfg = (snap.exists && snap.data()) || {}; scheduleRender(); }, (err) => console.warn(err));
  db.doc('settings/informe').onSnapshot((snap) => { S.inf = (snap.exists && snap.data()) || {}; scheduleRender(); }, (err) => console.warn(err));
  const done = () => { if (S.got.projects && S.got.invoices && S.got.payments && S.got.orders && S.got.conduces && S.got.workers && S.got.asistencia && S.got.suppliers && S.got.envios && S.got.papelera && S.got.traslados && S.got.creditos && S.got.entregas && S.got.nominas && S.dbState === 'loading') { S.dbState = 'ready'; setTimeout(retryOffline, 1500); setTimeout(() => { fixCreditSigns().catch((e) => console.warn(e)); fixAttRules().catch((e) => console.warn(e)); fixPayNumbers().catch((e) => console.warn(e)); scheduleLink(); purgeTrash(false).catch((e) => console.warn(e)); measureStorage(); }, 2500); } };
  for (const name of ['projects', 'invoices', 'payments', 'orders', 'conduces', 'workers', 'asistencia', 'suppliers', 'envios', 'papelera', 'traslados', 'creditos', 'entregas', 'nominas']) {
    db.collection(name).onSnapshot((snap) => {
      S[name] = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      S.got[name] = true;
      done();
      scheduleRender();
    }, (err) => { console.error(err); S.dbState = 'error'; renderAll(); });
  }
}
function boot() {
  bind();
  initPinLock();
  // Cada sincronización cambia el indicador; la pantalla entera se redibuja solo si cambió algo que ella muestra
  // (conectada o no, el usuario, un error). Los datos que llegan la redibujan por su cuenta.
  let syncKey = '';
  RT.sync.onChange((s) => { refreshNubeBox(s); const k = [s.on, s.email, s.status === 'error' ? s.code : ''].join('|'); if (k !== syncKey) { syncKey = k; scheduleRender(); } else renderSyncChip(); maybeCloudBackup(s); });
  renderAll();
  RT.use('db').then((d) => {
    db = d;
    if (!d) { S.dbState = 'absent'; renderAll(); return; }
    subscribe();
  });
  RT.use('assets').then((a) => { assets = a; renderAll(); });
  registerSW();
  if (lsGet('facturas.justUpdated')) { lsSet('facturas.justUpdated', ''); setTimeout(() => toast(`La app se actualizó sola (versión ${APP_VERSION})`), 600); }
}
boot();
})();
