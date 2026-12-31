// ---- Banco: lee el saldo y los movimientos a través de un puente privado que vive en la cuenta de Google de cada persona. ----
// Orbitra es una página pública, así que la clave de la conexión no puede estar aquí: la guarda el puente. Solo se piden permisos de lectura.
const BRIDGE = String.raw`// Puente privado entre Orbitra y tu banco. Solo lee: no puede mover dinero.
// No compartas este código: lleva tu clave.
const CLAVE = '__CLAVE__';
const ORBITRA = '__APP__';
const API = 'https://api.enablebanking.com';
const props = () => PropertiesService.getScriptProperties();
const leeProp = k => JSON.parse(props().getProperty(k) || 'null');
const guarda = (k, v) => props().setProperty(k, JSON.stringify(v));

function doPost(e) {
  let r;
  try {
    const q = JSON.parse(e.postData.contents), ops = { estado, ajustes, bancos, permiso, leer, borrar };
    if (q.clave !== CLAVE) throw Error('clave');
    if (!Object.keys(ops).includes(q.op)) throw Error('op');
    r = Object.assign({ ok: true }, ops[q.op](q));
  } catch (x) { r = { ok: false, error: String(x.message || x).slice(0, 300) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
// Aquí vuelve el banco después de dar permiso.
function doGet(e) {
  const p = e.parameter || {}, s = leeProp('espera');
  let t = 'Este es tu puente privado con el banco. Funciona.', ok = true;
  if (p.code || p.error) {
    try {
      if (!s || p.state !== s.state || Date.now() - s.t > 36e5) throw Error('El permiso ha caducado. Vuelve a Orbitra e inténtalo otra vez.');
      props().deleteProperty('espera');
      if (p.error) throw Error('El banco no ha dado el permiso. Vuelve a Orbitra e inténtalo otra vez.');
      const r = api('post', '/sessions', { code: p.code });
      if (!(r.accounts || []).length) throw Error('El banco no ha compartido ninguna cuenta. Revisa que esté enlazada en Enable Banking.');
      guarda('sesion', { id: r.session_id, t: Date.now(), hasta: (r.access || {}).valid_until || s.hasta, banco: s.banco,
        cuentas: r.accounts.map(a => ({ uid: a.uid, h: String(a.identification_hash || a.uid).slice(0, 12) })) });
      CacheService.getScriptCache().remove('leer');
      t = 'Conectado. Ya puedes volver a Orbitra.';
    } catch (x) { ok = false; t = x.message === 'permiso' ? 'El banco no ha aceptado el permiso. Inténtalo otra vez.' : String(x.message || x); }
  }
  // Recién creado: un botón lleva la dirección a Orbitra, firmada para que solo acepte la de este puente.
  let nuevo = '';
  if (!p.code && !p.error && !props().getProperty('pem')) try {
    const u = ScriptApp.getService().getUrl();
    if (/\/exec$/.test(u)) { nuevo = ORBITRA + '#puente=' + encodeURIComponent(u) + '&firma=' + Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(u, CLAVE)).replace(/=+$/, ''); t = 'Tu puente ya funciona. Pulsa el botón para seguir.'; }
  } catch (x) {}
  const esc = x => String(x).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), v = nuevo || s && s.volver;
  return HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width,initial-scale=1"><div style="font:18px/1.5 sans-serif;max-width:420px;margin:60px auto;padding:0 20px;text-align:center"><h2>' + (ok ? 'Orbitra' : 'No se ha podido conectar') + '</h2><p>' + esc(t) + '</p>' + (v ? '<p><a target="_top" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#4c3ca8;color:#fff;text-decoration:none;font-weight:bold" href="' + esc(v) + '">Volver a Orbitra</a></p>' : '') + '</div>').setTitle('Orbitra').addMetaTag('viewport', 'width=device-width,initial-scale=1');
}
function estado() {
  const s = leeProp('sesion');
  return { listo: !!props().getProperty('pem'), sesion: s && { t: s.t, hasta: s.hasta, banco: s.banco, cuentas: s.cuentas.length } };
}
function ajustes(q) {
  const b = String(q.pem).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  if (!/^[0-9a-f-]{36}$/i.test(q.app) || b.length < 800) throw Error('datos');
  const antes = [leeProp('app'), leeProp('pem')];
  guarda('app', q.app); guarda('pem', '-----BEGIN PRIVATE KEY-----\n' + b.match(/.{1,64}/g).join('\n') + '\n-----END PRIVATE KEY-----\n');
  try { api('get', '/application'); } catch (x) { if (antes[1]) { guarda('app', antes[0]); guarda('pem', antes[1]); } else { props().deleteProperty('app'); props().deleteProperty('pem'); } throw Error('datos'); }
  return {};
}
function bancos() {
  return { bancos: (api('get', '/aspsps?country=ES&psu_type=personal').aspsps || []).map(a => ({ n: a.name, m: a.maximum_consent_validity || 0 })) };
}
function permiso(q) {
  const dias = 864e5, max = q.max ? Math.min(180 * dias, q.max * 1000) : 90 * dias, hasta = new Date(Date.now() + max - 6e5).toISOString(), state = Utilities.getUuid();
  guarda('espera', { state, t: Date.now(), hasta, banco: q.banco, volver: /^https:\/\//.test(q.volver) ? q.volver : '' });
  const r = api('post', '/auth', { access: { valid_until: hasta }, aspsp: { name: q.banco, country: 'ES' }, state, redirect_url: q.dir, psu_type: 'personal', language: 'es' });
  return { url: r.url };
}
// Saldo y movimientos. Se recuerdan unas horas para no gastar las pocas consultas al día que permite el banco.
function leer(q) {
  if (!/^\d{4}-\d\d-\d\d$/.test(q.desde)) throw Error('datos');
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const s = leeProp('sesion'), cache = CacheService.getScriptCache(), ya = JSON.parse(cache.get('leer') || 'null');
    if (!s || Date.parse(s.hasta) < Date.now()) throw Error('permiso');
    if (ya && ya.desde <= q.desde && Date.now() - ya.at < (q.ya ? 10 : 230) * 6e4) return ya;
    let saldo = 0, hay = false; const mov = [];
    s.cuentas.forEach(c => {
      const bs = (api('get', '/accounts/' + c.uid + '/balances').balances || []).filter(b => (b.balance_amount || {}).currency === 'EUR');
      const b = ['ITAV', 'CLAV', 'ITBD', 'CLBD', 'XPCD'].map(t => bs.find(b => b.balance_type === t)).find(Boolean) || bs[0];
      if (b) { saldo += Math.round(+b.balance_amount.amount * 100); hay = true; }
      let k = '';
      for (let i = 0; i < 30; i++) {
        const r = api('get', '/accounts/' + c.uid + '/transactions?date_from=' + q.desde + (k ? '&continuation_key=' + encodeURIComponent(k) : ''));
        (r.transactions || []).forEach(t => {
          const m = t.transaction_amount || {}, otro = t.credit_debit_indicator === 'CRDT' ? t.debtor : t.creditor;
          if (m.currency !== 'EUR' || t.status && t.status !== 'BOOK') return;
          mov.push({ c: c.h, d: t.transaction_date || t.booking_date || t.value_date, a: Math.round(Math.abs(+m.amount) * 100), e: t.credit_debit_indicator === 'CRDT' ? 1 : 0, r: t.entry_reference || '', n: ((otro || {}).name || '').slice(0, 80), x: (t.remittance_information || []).join(' ').slice(0, 140) });
        });
        k = r.continuation_key; if (!k) break;
      }
    });
    const r = { at: Date.now(), desde: q.desde, saldo: hay ? saldo : null, mov, hasta: s.hasta, banco: s.banco };
    try { cache.put('leer', JSON.stringify(r), 21600); } catch (x) {}
    return r;
  } finally { lock.releaseLock(); }
}
function borrar() {
  const s = leeProp('sesion');
  if (s) try { api('delete', '/sessions/' + s.id); } catch (x) {}
  props().deleteAllProperties(); CacheService.getScriptCache().remove('leer');
  return {};
}
function api(method, path, body) {
  const b64 = x => Utilities.base64EncodeWebSafe(x).replace(/=+$/, ''), now = Math.floor(Date.now() / 1000);
  const h = b64(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: leeProp('app') })) + '.' + b64(JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now, exp: now + 3600 }));
  const o = { method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + h + '.' + b64(Utilities.computeRsaSha256Signature(h, leeProp('pem'))) } };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch(API + path, o), c = r.getResponseCode(), t = r.getContentText();
  if (c < 300) return t ? JSON.parse(t) : {};
  if (c === 429) throw Error('limite');
  if (/SESSION|CONSENT|EXPIRED|REVOKED/i.test(t) && path !== '/sessions') throw Error('permiso');
  let m = ''; try { m = JSON.parse(t).message || ''; } catch (x) {}
  throw Error('banco ' + c + (m ? ': ' + m : ''));
}
`;
// Resumen corto y estable de un texto, para reconocer cada movimiento en todos los dispositivos.
function shortHash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
// Nombre legible: sin números de tarjeta ni «Compra en».
function bankNote(t) {
  let s = (t.n || t.x || '').replace(/\b(compra|pago|operaci[oó]n)( con)?( tarj(eta)?\.?)?( en)?\b:?/i, ' ').replace(/[\dx*]*[x*]{2,}[\dx*]*/gi, ' ').replace(/\b\d{6,}\b/g, ' ').replace(/\s+/g, ' ').trim() || t.x || 'Movimiento del banco';
  if (s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s.\-/&])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return s.slice(0, 60).trim();
}
// Lista con {id, date, amount, inc, note}. Dos cargos iguales el mismo día se distinguen por su orden.
function bankList(mov) {
  const n = {};
  return (mov || []).filter(t => /^\d{4}-\d\d-\d\d$/.test(t.d) && Number.isSafeInteger(t.a) && t.a > 0).map(t => {
    const k = [t.c, t.d, t.e, t.a, t.r || t.n + '|' + t.x].join('|'), i = n[k] = (n[k] || 0) + 1;
    return { id: shortHash(k + '|' + i), date: t.d, amount: t.a, inc: !!t.e, note: bankNote(t) };
  });
}
// Los que faltan por revisar, con lo que Orbitra propone para cada uno.
function bankNew(st, list, from) {
  const done = new Set(st.moves.filter(x => !x.del && x.bank).map(x => x.bank)), used = new Set(), skip = st.skip || {};
  return list.filter(t => t.date >= from && !done.has(t.id) && !skip[t.id]).sort((a, b) => b.date.localeCompare(a.date)).map(t => {
    // ¿Ya está apuntado a mano? Mismo importe y fecha parecida.
    const same = st.moves.filter(x => !x.del && !x.bank && !used.has(x.id) && x.amount === t.amount && (x.type === 'ingreso') === t.inc && Math.abs(daysTo(x.date, t.date)) <= 5).sort((a, b) => Math.abs(daysTo(a.date, t.date)) - Math.abs(daysTo(b.date, t.date)))[0];
    if (same) used.add(same.id);
    const k = monthOf(st, t.date), m = st.months[k], low = t.note.toLowerCase();
    const fixed = !t.inc && !same && m ? m.fixed.find(f => !f.paid && !used.has(k + f.id) && due(f, k) && ((f.year || f.amount) === t.amount || f.name.length > 3 && low.includes(f.name.toLowerCase()) && Math.abs((f.year || f.amount) - t.amount) <= t.amount * .2)) : null;
    if (fixed) used.add(k + fixed.id);
    const before = st.moves.filter(x => !x.del && x.note.toLowerCase() === low && (x.type === 'ingreso') === t.inc).sort((a, b) => b.upd - a.upd)[0];
    const pay = t.inc && Object.values(st.months).some(m => m.salary && Math.abs(m.salary - t.amount) <= m.salary * .03);
    const cat = t.inc ? '' : before ? before.cat || '' : bankCat(low);
    return { ...t, k, ready: !!m || !!canEarly(st, t.date), same, fixed, pay, cat, sug: same ? 'same' : fixed ? 'fixed' : pay ? 'no' : before ? t.inc ? before.to || 'extra' : before.type : cat ? usualFreq(st, cat) === 'often' ? 'semana' : 'extra' : '' };
  });
}
const BANKCATS = [['Comida', /mercadona|lidl|carrefour|aldi|\bdia\b|consum|eroski|alcampo|hipercor|supermerc|fruter|panader|carnicer|ahorramas|bonpreu/], ['Transporte', /repsol|cepsa|moeve|galp|\bbp\b|shell|gasoliner|ballenoil|plenoil|renfe|metro|\bemt\b|\btmb\b|uber|cabify|parking|aparcamiento|autopista/], ['Ocio', /restaur|\bbar\b|cafeter|cerveceri|burger|mcdonald|telepizza|domino|glovo|just ?eat|cine|yelmo|netflix|spotify|steam|playstation/], ['Salud', /farmacia|dentista|clinica|optica/], ['Ropa', /zara|primark|h&m|pull ?& ?bear|bershka|stradivarius|decathlon|zalando|shein/], ['Casa', /ikea|leroy|bricomart|bricodepot|ferreter/], ['Recibos', /endesa|iberdrola|naturgy|vodafone|movistar|orange|digi|yoigo|seguro/]];
const bankCat = s => { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return (BANKCATS.find(([, r]) => r.test(s)) || [''])[0]; };
// Bancos de España con Enable Banking (directorio público, diciembre de 2026). Al conectar se usa la lista real del momento.
// Los más usados, con sus siglas y un color que los recuerda.
const TOPBANKS = [['imagin', 'im', '#111'], ['CaixaBank', 'CB', '#0a6ea8'], ['BBVA', 'BB', '#0b2a6b'], ['Banco Santander', 'S', '#c40000'], ['Banco de Sabadell', 'BS', '#0068a6'], ['ING', 'ING', '#c74600'], ['Openbank', 'O', '#b3123f'], ['Bankinter', 'BK', '#b34700'], ['Unicaja Banco', 'U', '#1f6b2e'], ['Ibercaja Banco', 'IB', '#00629b'], ['Abanca', 'A', '#2a5caa'], ['Kutxabank', 'K', '#b3261e'], ['Cajamar Caja Rural', 'CM', '#00707a'], ['Laboral Kutxa', 'LK', '#5b2a86'], ['Revolut', 'R', '#3a3f4b'], ['N26', 'N26', '#1f6f68'], ['Trade Republic', 'TR', '#222'], ['MyInvestor Banco', 'MI', '#1d4ed8']];
const BANKS = [...TOPBANKS.map(b => b[0]), ...'Andbank Banca privada|Arquia Bank|Banca March|Banco Cetelem|Banco Cooperativo Español|Banco Inversis|Banco Mediolanum|Banco Pichincha|Bank Norwegian|BiG|bunq|Caixa Benicarló|Caixa Guissona|Caixa Popular|Caixa Rural Almenara|Caixa Rural Altea|Caixa Rural Burriana|Caixa Rural d’Alginet|Caixa Rural Galega|Caixa Rural La Vall|Caixa Rural les Coves|Caixa Rural Nules|Caixa Rural Torrent|Caixa Rural Vila-real|Caixa Rural Vilafamés|Caixa Rural Vilavella|Caixa Rural Xilxes|Caixa Sant Vicent|Caixa Turís|Caixa Vinaròs|Caixacallosa|Caixalmassora|Caixalqueries|Caixapetrer|Caja Rural Cañete de las Torres|Caja Rural Central en Orihuela|Caja Rural d’Algemesí|Caja Rural de Adamuz|Caja Rural de Albal|Caja Rural de Aragón|Caja Rural de Asturias|Caja Rural de Baena|Caja Rural de Casas Ibáñez|Caja Rural de Cheste|Caja Rural de Extremadura|Caja Rural de Gijón|Caja Rural de Jaén|Caja Rural de L’Alcúdia|Caja Rural de Navarra|Caja Rural de Nueva Carteya|Caja Rural de Onda|Caja Rural de Salamanca|Caja Rural de Soria|Caja Rural de Teruel|Caja Rural de Utrera|Caja Rural de Villamalea|Caja Rural de Villar|Caja Rural de Zamora|Caja Rural del Sur|Caja Rural Granada|Caja Rural Regional|Caja Rural San José de Alcora|Caja Viva|Cajasieste|CBNK|Colonya|Creand|Deutsche Bank|Eurocaja Rural|Ferratum Bank|Fiare Banca Etica|Globalcaja|HSBC|Klarna|Monzo|MoraBanc|PayPal|Renta 4 Banco|Ruralnostra|Self Bank|SumUp|Triodos Bank|UBS|Vivid Money|Wise|WiZink'.split('|')];
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); // sin tildes ni mayúsculas
const bankKey = s => fold(s).replace(/[’']/g, '').replace(/\b(banco|caja rural$|de|s\.?a\.?)\b/g, '').replace(/\W/g, '');
const TOPKEY = Object.fromEntries(TOPBANKS.map((b, i) => [bankKey(b[0]), { i, t: b[1], c: b[2] }]));
// Conexión de este dispositivo. h: {changed(), today()}
function createBank(h) {
  const KEY = 'orbit-bank', RE = /^(https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec)(?:#([0-9a-f]{40}))?$/;
  let S = {}, list = null, running = false; try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  const keep = o => { S = { ...S, ...o }; list = null; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  async function call(op, body = {}) {
    const c = new AbortController(), to = setTimeout(() => c.abort(), 90000); let r;
    try { r = await (await fetch(S.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, op, clave: S.key }), signal: c.signal })).json(); }
    catch (e) { throw Error(navigator.onLine ? 'puente' : 'red'); } finally { clearTimeout(to); }
    if (!r.ok) throw Error(r.error); return r;
  }
  async function read(now) {
    if (!S.on || running || !navigator.onLine) return; running = true; h.changed();
    const t = h.today(), from = S.from || t.slice(0, 8) + '01', min = iso(new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8) - 60));
    try { const r = await call('leer', { desde: from > min ? from : min, ya: !!now }); keep({ at: r.at, bal: r.saldo, mov: r.mov, until: r.hasta, bank: r.banco, err: '' }); }
    catch (e) { keep({ err: e.message, tried: Date.now() }); } finally { running = false; h.changed(); }
  }
  return {
    get S() { return S; }, get on() { return !!S.on; }, get running() { return running; }, get list() { return list ||= bankList(S.mov); }, keep, call, read,
    code() { if (!S.key) keep({ key: Array.from(crypto.getRandomValues(new Uint8Array(20)), b => b.toString(16).padStart(2, '0')).join('') }); return BRIDGE.replace('__CLAVE__', S.key).replace('__APP__', HERE); },
    // Dirección del puente, o el enlace completo copiado de otro dispositivo.
    link(s) { const m = RE.exec(s.trim()); if (!m || !m[2] && !S.key) return false; keep({ url: m[1], ...(m[2] ? { key: m[2] } : {}) }); return true; },
    // Vuelta desde el puente recién creado. Solo vale si la firma está hecha con la clave de este dispositivo.
    async back() {
      const p = new URLSearchParams(location.hash.slice(1)), u = p.get('puente'), f = p.get('firma') || ''; if (!u) return null;
      history.replaceState(null, '', HERE);
      if (S.on || !S.key || !RE.test(u) || u.includes('#')) return false;
      try {
        const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(S.key), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
        const sig = Uint8Array.from(atob(f.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
        if (!await crypto.subtle.verify('HMAC', k, sig, e.encode(u))) return false;
      } catch (e) { return false; }
      keep({ url: u }); return true;
    },
    fresh() { try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; } list = null; },
    get share() { return S.url + '#' + S.key; },
    wake() { if (S.on && Date.now() - Math.max(S.at || 0, S.tried || 0) > 4 * 36e5) read(); },
    off() { S = {}; list = null; localStorage.removeItem(KEY); }
  };
}
