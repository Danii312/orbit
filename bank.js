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
  const KEY = 'orbit-bank', DAY = 864e5, APP = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  let S = {}, list = null, running = false, busy = false; const load = () => { try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; } if (S.url) S = {}; list = null; }; load();
  const keep = o => { S = { ...S, ...o }; list = null; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), txt = o => new TextEncoder().encode(typeof o === 'string' ? o : JSON.stringify(o));
  // Pase de cinco minutos firmado con la clave de la persona: la clave nunca sale en la petición.
  async function pass({ app, key }) {
    let k; try { k = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(key), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']); } catch (e) { throw Error('datos'); }
    const now = Math.floor(Date.now() / 1000), t = b64(txt({ typ: 'JWT', alg: 'RS256', kid: app })) + '.' + b64(txt({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now - 30, exp: now + 300 }));
    return t + '.' + b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, txt(t)));
  }
  async function api(method, path, body, who = S) {
    const c = new AbortController(), to = setTimeout(() => c.abort(), 60000), auth = await pass(who); let r, t;
    try { r = await fetch(PUENTE + path, { method, cache: 'no-store', signal: c.signal, headers: { Authorization: 'Bearer ' + auth, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); t = await r.text(); }
    catch (e) { throw Error(navigator.onLine ? 'puente' : 'red'); } finally { clearTimeout(to); }
    let o = {}; try { o = JSON.parse(t); } catch (e) {}
    if (r.ok) return o;
    if (r.status === 429) throw Error('limite');
    if (/SESSION|CONSENT|EXPIRED|REVOKED/i.test(t) && /^\/accounts/.test(path)) throw Error('permiso');
    if (r.status === 401 || r.status === 403 && path === '/application') throw Error('datos');
    throw Error('banco ' + r.status + (o.message ? ': ' + String(o.message).slice(0, 200) : ''));
  }
  // Guarda la clave si Enable Banking la reconoce.
  async function setup(app, pem) {
    const key = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''); if (!APP.test(app) || key.length < 800 || /ENCRYPTED|RSA PRIVATE/.test(pem)) throw Error('datos');
    const r = await api('GET', '/application', null, { app, key });
    if (Array.isArray(r.redirect_urls) && !r.redirect_urls.includes(HERE)) throw Error('vuelta');
    if (r.active === false) throw Error('activar');
    keep({ app, key });
  }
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
    if (!w || p.get('state') !== w.state || Date.now() - w.t > 36e5) return 'otro';
    keep({ wait: null }); if (p.has('error')) return 'negado';
    busy = true;
    try {
      const r = await api('POST', '/sessions', { code: p.get('code') }), acc = (r.accounts || []).filter(a => a.uid).map(a => ({ u: String(a.uid), h: String(a.identification_hash || a.uid).slice(0, 12) }));
      if (!acc.length) return 'cuentas';
      const old = S.ses; keep({ on: 1, err: '', ses: { id: r.session_id, until: (r.access || {}).valid_until || w.until, bank: w.bank, acc }, want: w.bank, at: 0, tried: 0 });
      if (old && old.id !== r.session_id) api('DELETE', '/sessions/' + old.id).catch(() => {});
      return '';
    } catch (e) { return e.message; } finally { busy = false; }
  }
  async function read() {
    if (!S.on || running || !navigator.onLine) return; running = true; h.changed();
    const t = h.today(), from = S.from || t.slice(0, 8) + '01', min = iso(new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8) - 60)), since = from > min ? from : min, ses = S.ses;
    try {
      if (Date.parse(ses.until) < Date.now()) throw Error('permiso');
      let bal = null; const mov = [];
      await Promise.all(ses.acc.map(async c => {
        const bs = ((await api('GET', `/accounts/${c.u}/balances`)).balances || []).filter(b => b.balance_amount?.currency === 'EUR'), b = ['ITAV', 'CLAV', 'ITBD', 'CLBD', 'XPCD'].map(t => bs.find(b => b.balance_type === t)).find(Boolean) || bs[0];
        if (b) bal += Math.round(+b.balance_amount.amount * 100);
        for (let i = 0, k = ''; i < 30; i++) {
          const r = await api('GET', `/accounts/${c.u}/transactions?date_from=${since}` + (k ? '&continuation_key=' + encodeURIComponent(k) : ''));
          for (const t of r.transactions || []) {
            const m = t.transaction_amount || {}, inc = t.credit_debit_indicator === 'CRDT', who = inc ? t.debtor : t.creditor;
            if (m.currency !== 'EUR' || t.status && t.status !== 'BOOK') continue;
            mov.push({ c: c.h, d: t.transaction_date || t.booking_date || t.value_date, a: Math.round(Math.abs(+m.amount) * 100), e: inc ? 1 : 0, r: t.entry_reference || '', n: String(who?.name || '').slice(0, 80), x: (t.remittance_information || []).join(' ').slice(0, 140) });
          }
          k = r.continuation_key; if (!k) break;
        }
      }));
      if (S.ses?.id === ses.id) keep({ at: Date.now(), bal, mov, err: '' });
    } catch (e) { if (S.ses?.id === ses.id) keep({ err: e.message, tried: Date.now() }); } finally { running = false; h.changed(); }
  }
  return {
    get S() { return S; }, get on() { return !!S.on; }, get busy() { return busy; }, get running() { return running; }, get list() { return list ||= bankList(S.mov); }, get name() { return S.ses?.bank || ''; }, get until() { return S.ses?.until || ''; },
    keep, setup, banks, ask, back, read, fresh: load,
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
