// ---- Banco: lee el saldo y los movimientos con Enable Banking. Solo se piden permisos de lectura. ----
// Cada persona usa su propia clave de Enable Banking, que se queda en su dispositivo (y en su Drive, si lo conecta).
// Su API no admite peticiones desde un navegador: pasan por PUENTE (carpeta puente/), que las reenvía sin guardar nada.
const PUENTE = 'https://orbit.orbitra-app.workers.dev';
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
// Lista con {id, date, amount, inc, note}. No se usa la referencia del banco porque puede faltar, repetirse o cambiar. Dos cargos iguales el mismo día se distinguen por su orden.
function bankList(mov) {
  const n = {};
  return (mov || []).filter(t => /^\d{4}-\d\d-\d\d$/.test(t.d) && Number.isSafeInteger(t.a) && t.a > 0).map(t => {
    const k = [t.c, t.d, t.e, t.a, t.n, t.x].join('|'), i = n[k] = (n[k] || 0) + 1;
    return { id: shortHash(k + '|' + i), date: t.d, amount: t.a, inc: !!t.e, note: bankNote(t), c: t.c, sal: !!t.e && /n[oó]mina|salario/i.test(t.n + ' ' + t.x) };
  });
}
// Los que faltan por revisar, con lo que Orbitra propone para cada uno.
// role: para qué es cada cuenta ('g' gastos, 'a' ahorros).
function bankNew(st, list, from, role = () => 'g') {
  // Un traspaso entre dos cuentas propias sale de una y entra en la otra con el mismo importe.
  const own = new Set(), ins = {}; for (const t of list) if (t.inc) (ins[t.amount] ||= []).push(t);
  for (const t of list) if (!t.inc) { const p = ins[t.amount]?.find(x => !own.has(x.id) && x.c !== t.c && Math.abs(daysTo(x.date, t.date)) <= 3); if (p) own.add(t.id).add(p.id); }
  // Lo apuntado se agrupa una sola vez, para no recorrerlo entero con cada movimiento del banco.
  const live = st.moves.filter(x => !x.del), group = f => live.reduce((o, x) => { const k = f(x); if (k !== undefined) (o[k] ||= []).push(x); return o; }, {}), side = x => x.type === 'ingreso' ? '+' : '-';
  const byAmt = group(x => x.bank ? undefined : side(x) + (x.amount + (x.back || 0))), byNote = group(x => side(x) + x.note.toLowerCase()), owed = live.filter(x => x.owed), freq = {};
  const done = new Set(live.filter(x => x.bank).map(x => x.bank)), used = new Set(), skip = st.skip || {};
  return list.filter(t => t.date >= from && !done.has(t.id) && !skip[t.id]).sort((a, b) => b.date.localeCompare(a.date)).map(t => {
    // ¿Ya está apuntado a mano? Mismo importe y fecha parecida.
    const same = (byAmt[(t.inc ? '+' : '-') + t.amount] || []).filter(x => !used.has(x.id) && Math.abs(daysTo(x.date, t.date)) <= 5).sort((a, b) => Math.abs(daysTo(a.date, t.date)) - Math.abs(daysTo(b.date, t.date)))[0];
    if (same) used.add(same.id);
    const k = monthOf(st, t.date), m = st.months[k], low = t.note.toLowerCase();
    const own1 = own.has(t.id), sav = role(t.c) === 'a';
    const fixed = !t.inc && !same && !own1 && m ? m.fixed.find(f => !f.paid && !used.has(k + f.id) && due(f, k) && ((f.year || f.amount) === t.amount || f.name.length > 3 && low.includes(f.name.toLowerCase()) && Math.abs((f.year || f.amount) - t.amount) <= t.amount * .2)) : null;
    if (fixed) used.add(k + fixed.id);
    const before = (byNote[(t.inc ? '+' : '-') + low] || []).reduce((a, x) => a && a.upd >= x.upd ? a : x, null);
    // Dinero que alguien debía devolver.
    const debts = t.inc && !own1 ? owed.filter(x => x.owed >= t.amount && x.date <= t.date).sort((a, b) => (b.owed === t.amount) - (a.owed === t.amount) || b.date.localeCompare(a.date)).slice(0, 3) : [], debt = same ? null : debts.find(x => x.owed === t.amount && !used.has('o' + x.id)); if (debt) used.add('o' + debt.id);
    const pay = t.inc && !debt && (t.sal || Object.values(st.months).some(m => m.salary && Math.abs(m.salary - t.amount) <= m.salary * .03));
    const cat = t.inc ? '' : before ? before.cat || '' : bankCat(low);
    return { ...t, k, ready: !!m || !!canEarly(st, t.date), same, fixed, pay, cat, debts, own: own1, sug: same ? 'same' : own1 ? 'no' : debt ? 'd:' + debt.id : fixed ? 'fixed' : pay ? 'no' : sav ? t.inc ? '' : 'ahorro' : before ? t.inc ? before.to || 'extra' : before.type : cat ? (freq[cat] ||= usualFreq(st, cat)) === 'often' ? 'semana' : 'extra' : '' };
  });
}
const BANKCATS = [['Comida', /mercadona|lidl|carrefour|aldi|\bdia\b|consum|eroski|alcampo|hipercor|supermerc|fruter|panader|carnicer|ahorramas|bonpreu/], ['Transporte', /repsol|cepsa|moeve|galp|\bbp\b|shell|gasoliner|ballenoil|plenoil|renfe|metro|\bemt\b|\btmb\b|uber|cabify|parking|aparcamiento|autopista/], ['Ocio', /restaur|\bbar\b|cafeter|cerveceri|burger|mcdonald|telepizza|domino|glovo|just ?eat|cine|yelmo|netflix|spotify|steam|playstation/], ['Salud', /farmacia|dentista|clinica|optica/], ['Ropa', /zara|primark|h&m|pull ?& ?bear|bershka|stradivarius|decathlon|zalando|shein/], ['Regalos', /florister|jugueter|toys|regalo/], ['Casa', /ikea|leroy|bricomart|bricodepot|ferreter/], ['Recibos', /endesa|iberdrola|naturgy|vodafone|movistar|orange|digi|yoigo|seguro/]];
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
  const KEY = 'orbit-bank', DAY = 864e5, APP = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  let S = {}, list = null, running = false, busy = false; const load = () => { try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; } if (S.url) S = {}; list = null; }; load();
  const keep = o => { S = { ...S, ...o }; list = null; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), txt = o => new TextEncoder().encode(typeof o === 'string' ? o : JSON.stringify(o));
  // Pase de media hora firmado con la clave de la persona: la clave nunca sale en la petición. Admite un reloj algo desajustado.
  async function pass({ app, key }) {
    let k; try { k = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(key), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']); } catch (e) { throw Error('datos'); }
    const now = Math.floor(Date.now() / 1000), t = b64(txt({ typ: 'JWT', alg: 'RS256', kid: app })) + '.' + b64(txt({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now - 600, exp: now + 1800 }));
    return t + '.' + b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, txt(t)));
  }
  async function api(method, path, body, who = S) {
    const c = new AbortController(), to = setTimeout(() => c.abort(), 60000), auth = await pass(who); let r, t;
    try { r = await fetch(PUENTE + path, { method, cache: 'no-store', signal: c.signal, headers: { Authorization: 'Bearer ' + auth, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); t = await r.text(); }
    catch (e) { throw Error(navigator.onLine ? 'puente' : 'red'); } finally { clearTimeout(to); }
    let o = {}; try { o = JSON.parse(t); } catch (e) {}
    if (r.ok) return o;
    const code = typeof o.error === 'string' ? o.error : '', msg = String(o.message || '');
    if (r.status === 429 || /RATE_LIMIT/.test(code)) throw Error('limite');
    if (code === 'WRONG_TRANSACTIONS_PERIOD') throw Error('periodo');
    if (/^\/accounts/.test(path) && /SESSION|CONSENT|EXPIRED|REVOKED/i.test(code || msg) && r.status < 500) throw Error('permiso');
    if (r.status === 401 && /\b(iat|exp|nbf)\b|not yet valid|token.*expired/i.test(msg)) throw Error('hora');
    if (/not active|inactive/i.test(msg) && r.status < 500) throw Error('activar');
    if (r.status === 401 || r.status === 403 && path === '/application') throw Error('datos');
    if (r.status >= 500 || r.status === 408) throw Error('caido');
    throw Error('banco ' + r.status + (o.message ? ': ' + String(o.message).slice(0, 200) : ''));
  }
  // Guarda la clave si Enable Banking la reconoce.
  async function setup(app, pem) {
    const key = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''); if (!APP.test(app) || key.length < 800 || /ENCRYPTED|RSA PRIVATE/.test(pem)) throw Error('datos');
    const r = await api('GET', '/application', null, { app, key });
    if (Array.isArray(r.redirect_urls) && !r.redirect_urls.includes(HERE)) throw Error('vuelta');
    if (r.environment && r.environment !== 'PRODUCTION') throw Error('prueba');
    if (r.active === false) throw Error('activar');
    keep({ app, key, sync: 0 }); // sync 0: esta clave manda sobre la que hubiera en Drive
  }
  // Alta sin formulario: la persona pega el enlace de acceso que le manda Enable Banking y Orbitra crea su aplicación.
  // El enlace va directo a Enable Banking. El pase que devuelve dura una hora y solo está en memoria.
  let tok = null;
  async function login(path, body) {
    let r, o; try { r = await fetch('https://enablebanking.com/api/relyingparty/' + path, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); o = await r.json(); } catch (e) { throw Error(navigator.onLine ? 'puente' : 'red'); }
    if (r.ok) return o; const m = String(o.error?.message || '');
    throw Error(/OOB_CODE/.test(m) ? 'enlace' : /EMAIL/.test(m) ? 'correo' : /TOO_MANY|QUOTA/.test(m) || r.status === 429 ? 'espera' : r.status >= 500 ? 'puente' : 'banco ' + r.status);
  }
  async function mail(email) { await login('getOobConfirmationCode', { requestType: 'EMAIL_SIGNIN', email, continueUrl: 'http://localhost:8888/', canHandleCodeInApp: true }); tok = null; keep({ email, pend: null }); }
  async function relay(path, body) {
    let r, o = {}; try { r = await fetch(PUENTE + path, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + tok.t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); o = await r.json().catch(() => ({})); } catch (e) { throw Error(navigator.onLine ? 'puente' : 'red'); }
    if (r.ok) return o; if (r.status === 401) { tok = null; throw Error('enlace'); } throw Error(r.status >= 500 ? 'puente' : 'alta');
  }
  async function enroll(text) {
    if (!S.pend) {
      if (!tok || Date.now() - tok.at > 3e6) {
        const c = /oobCode(?:=|%3D|%253D)([\w-]{10,})/i.exec(text); if (!c) throw Error('nolink');
        const o = await login('emailLinkSignin', { oobCode: c[1], email: S.email }); if (!o.idToken) throw Error('doble'); tok = { t: o.idToken, at: Date.now() };
      }
      const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 4096, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
      const out = async (f, x) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey(f, x))));
      const key = await out('pkcs8', k.privateKey), pub = (await out('spki', k.publicKey)).match(/.{1,64}/g).join('\n');
      const o = await relay('/alta/app', { publica: `-----BEGIN PUBLIC KEY-----\n${pub}\n-----END PUBLIC KEY-----`, correo: S.email, casa: HERE });
      if (!APP.test(o.app_id)) throw Error('alta'); keep({ pend: { app: o.app_id, key } });
    }
    // Si no se puede pedir desde aquí, se enlaza en la web de Enable Banking.
    if (!S.pend.url && tok) try { const { url } = await relay('/alta/enlazar', { app: S.pend.app, banco: S.want }); if (/^https:\/\//.test(url)) keep({ pend: { ...S.pend, url } }); } catch (e) {}
    tok = null;
  }
  async function enrolled() { await setup(S.pend.app, S.pend.key); keep({ pend: null }); }
  const banks = async () => ((await api('GET', '/aspsps?country=ES&psu_type=personal')).aspsps || []).filter(a => a.name && !/^mock/i.test(a.name)).map(a => ({ n: a.name, m: a.maximum_consent_validity || 0 }));
  // Pide permiso y devuelve la página del banco.
  async function ask(b) {
    const until = new Date(Date.now() + (b.m ? Math.min(180 * DAY, b.m * 1000) : 90 * DAY) - 6e5).toISOString(), state = crypto.randomUUID();
    const r = await api('POST', '/auth', { access: { valid_until: until }, aspsp: { name: b.n, country: 'ES' }, state, redirect_url: HERE, psu_type: 'personal', language: 'es' });
    if (!/^https:\/\/([a-z0-9-]+\.)*enablebanking\.com\//.test(r.url)) throw Error('sitio');
    keep({ wait: { state, t: Date.now(), until, bank: b.n } }); return r.url;
  }
  // Vuelta del banco. Devuelve null si no es una vuelta, '' si ha ido bien o el error.
  async function back() {
    const p = new URLSearchParams(location.search), w = S.wait; if (!p.has('state') || !(p.has('code') || p.has('error'))) return null;
    history.replaceState(null, '', HERE);
    if (!w && S.on) return null; // página antigua recargada
    if (!S.key) return 'fuera';
    if (!w || p.get('state') !== w.state || Date.now() - w.t > 36e5) return 'otro';
    keep({ wait: null }); if (p.has('error')) return 'negado';
    busy = true;
    try {
      const r = await api('POST', '/sessions', { code: p.get('code') }), acc = (r.accounts || []).filter((a, i, l) => a.uid && a.cash_account_type !== 'LOAN' && l.findIndex(b => b.uid === a.uid) === i).map(a => ({ u: String(a.uid), h: String(a.identification_hash || a.uid).slice(0, 12), ...(['CARD', 'SVGS'].includes(a.cash_account_type) ? { y: a.cash_account_type } : {}), ...(n => n ? { n } : {})([String(a.product || a.details || '').slice(0, 30), a.account_id?.iban ? '··' + String(a.account_id.iban).slice(-4) : ''].filter(Boolean).join(' ')) }));
      if (!acc.length) return 'cuentas';
      keep({ on: 1, err: '', ses: { id: r.session_id, until: (r.access || {}).valid_until || w.until, bank: w.bank, acc }, want: w.bank, at: 0, tried: 0 });
      return '';
    } catch (e) { return e.message; } finally { busy = false; }
  }
  // Una cuenta: su saldo y sus movimientos. Si el banco falla en una parte, se aprovecha la otra.
  async function account(c, since, today) {
    const out = { err: '', bal: null, mov: null }, note = e => { if (!out.err || e.message === 'permiso') out.err = e.message; };
    await Promise.all([(async () => {
      const bs = [].concat((await api('GET', `/accounts/${c.u}/balances`)).balances || []).filter(b => b?.balance_amount?.currency === 'EUR' && isFinite(b.balance_amount.amount));
      const b = ['ITAV', 'CLAV', 'ITBD', 'CLBD', 'XPCD'].map(t => bs.find(b => b.balance_type === t)).find(Boolean) || bs[0]; if (b) out.bal = Math.round(+b.balance_amount.amount * 100);
    })().catch(note), (async () => {
      const mov = [], url = `/accounts/${c.u}/transactions?date_from=${since}`; let more = '';
      for (let i = 0, k = ''; i < 30; i++) {
        const page = () => api('GET', url + more + (k ? '&continuation_key=' + encodeURIComponent(k) : ''));
        let r; try { r = await page(); } catch (e) { if (e.message !== 'periodo' || more) throw e; more = '&strategy=longest'; r = await page(); } // el banco no llega tan atrás: lo que tenga
        for (const t of r.transactions || []) {
          const m = t.transaction_amount || {}, n = +m.amount, way = t.credit_debit_indicator, inc = way ? way === 'CRDT' : n > 0, d = String(t.transaction_date || t.booking_date || t.value_date || '').slice(0, 10);
          if (m.currency !== 'EUR' || t.status && t.status !== 'BOOK' || d < since || d > today) continue; // sin pendientes ni fechas futuras
          mov.push({ c: c.h, d, a: Math.round(Math.abs(n) * 100), e: inc ? 1 : 0, n: String((inc ? t.debtor : t.creditor)?.name || '').slice(0, 80), x: ([].concat(t.remittance_information || []).join(' ').trim() || String(t.bank_transaction_code?.description || '')).slice(0, 140) });
        }
        if (!r.continuation_key || r.continuation_key === k) break; k = r.continuation_key;
      }
      out.mov = mov;
    })().catch(note)]);
    return out;
  }
  async function read() {
    if (!S.on || running || !navigator.onLine) return; running = true; h.changed();
    const t = h.today(), from = S.from || t.slice(0, 8) + '01', min = iso(new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8) - 60)), since = from > min ? from : min, ses = S.ses, use = ses.acc.filter(c => h.role?.(c) !== 'n'), old = S.bals || {};
    try {
      if (Date.parse(ses.until) < Date.now()) throw Error('permiso');
      const all = await Promise.all(use.map(c => account(c, since, t))), bad = all.find(r => r.err === 'permiso') || all.find(r => r.err);
      if (S.ses?.id !== ses.id) return;
      if (bad && (bad.err === 'permiso' || all.every(r => r.bal === null && !r.mov))) throw Error(bad.err);
      // Lo que no ha llegado se queda como estaba. Una tarjeta trae movimientos, pero no suma al saldo.
      const bals = {}, mov = []; use.forEach((c, i) => { const r = all[i], b = r.bal ?? old[c.h]; if (b != null) bals[c.h] = b; mov.push(...(r.mov || (S.mov || []).filter(m => m.c === c.h))); });
      const main = use.filter(c => !c.y && bals[c.h] != null), sum = main.length ? main : use.filter(c => bals[c.h] != null);
      keep({ at: Date.now(), bals, bal: sum.length ? sum.reduce((n, c) => n + bals[c.h], 0) : null, mov, err: bad ? bad.err : '', tried: Date.now() });
    } catch (e) { if (S.ses?.id === ses.id) keep({ err: e.message, tried: Date.now() }); } finally { running = false; h.changed(); }
  }
  return {
    get S() { return S; }, get on() { return !!S.on; }, get busy() { return busy; }, get running() { return running; }, get list() { return list ||= bankList(S.mov); }, get name() { return S.ses?.bank || ''; }, get until() { return S.ses?.until || ''; },
    keep, setup, mail, enroll, enrolled, banks, ask, back, read, fresh: load,
    // Todo lo que otro dispositivo de la misma persona necesita para conectarse.
    get share() { return S.key ? JSON.stringify({ app: S.app, key: S.key, ...(S.ses ? { ses: S.ses } : {}) }) : ''; },
    link(s) {
      let o; try { o = JSON.parse(s); } catch (e) { return false; }
      const a = o?.ses, str = x => typeof x === 'string' && !!x; if (!o || !APP.test(o.app) || !/^[\w+/=]{800,6000}$/.test(o.key)) return false;
      if (a && !(/^[\w-]+$/.test(a.id) && str(a.bank) && Date.parse(a.until) && Array.isArray(a.acc) && a.acc.length && a.acc.every(c => /^[\w-]+$/.test(c.u) && str(c.h)))) return false;
      keep({ app: o.app, key: o.key, ses: a, on: a ? 1 : 0, step: 2, err: '', at: 0, tried: 0, ...(a ? { want: a.bank } : {}) }); return true;
    },
    // El banco limita las consultas automáticas al día.
    wake() { if (S.on && Date.now() - Math.max(S.at || 0, S.tried || 0) > 6 * 36e5) read(); },
    async drop() { let ok = true; if (S.ses) try { await api('DELETE', '/sessions/' + S.ses.id); } catch (e) { ok = false; } S = {}; list = null; localStorage.removeItem(KEY); return ok; },
    off() { S = {}; list = null; localStorage.removeItem(KEY); }
  };
}
