// ---- Datos como registros sueltos con fecha de cambio, para combinar dispositivos sin perder nada. ----
// { clave: {t: momento, v: valor} }  o  {t, d:1} si se borró.
function flat(st) {
  const o = { initial: st.initial };
  for (const [k, m] of Object.entries(st.months)) {
    o['m/' + k] = { salary: m.salary, saving: m.saving, weekly: m.weekly };
    if (m.whole != null) o['w/' + k] = m.whole; // mes entero: su importe, aparte por el mismo motivo que el resto
    if (m.early) o['i/' + k] = m.early; // día del mes anterior en el que empieza
    if (m.carry != null) o['r/' + k] = m.carry; // de dónde sale lo que faltó: 1, de los extras del mes siguiente; 0, de ahorros
    for (const f of m.fixed) {
      o[`f/${k}/${f.id}`] = { name: f.name, amount: f.amount, paid: !!f.paid };
      const e = fixedExtra(f); if (Object.keys(e).length) o[`e/${k}/${f.id}`] = e;
      if (f.from) o[`n/${k}/${f.id}`] = f.from; // primer mes que descuenta, aparte por el mismo motivo
      if (f.year && every(f) !== 12) o[`v/${k}/${f.id}`] = f.every; // cada cuántos meses se paga
      if (f.year) o[`y/${k}/${f.id}`] = f.year; // total anual, aparte para que una versión antigua de la app no lo borre
    }
    for (const d of m.ok || []) o[`ok/${k}/${d}`] = 1;
  }
  for (const x of st.moves) if (!x.del) o['x/' + x.id] = { date: x.date, type: x.type, amount: x.amount, note: x.note, ...(x.to ? { to: x.to } : {}), ...(x.pot ? { pot: x.pot } : {}), at: x.upd };
  for (const x of st.moves) if (!x.del && x.cat) o['c/' + x.id] = x.cat; // categoría y fecha del objetivo, aparte por el mismo motivo
  for (const x of st.moves) if (!x.del && x.bank) o['b/' + x.id] = x.bank; // movimiento del banco al que corresponde
  for (const x of st.moves) if (!x.del && (x.owed || x.back)) o['s/' + x.id] = { owed: x.owed || 0, back: x.back || 0, who: x.who || '' }; // lo que falta por devolver, lo devuelto y quién
  for (const h in st.acc || {}) o['a/' + h] = st.acc[h]; // para qué es cada cuenta del banco
  for (const h in st.skip || {}) o['g/' + h] = 1; // movimientos del banco ya revisados que no se apuntan
  if (st.cal) o['k/cal'] = st.cal; // calendario de avisos, para que todos los dispositivos usen el mismo
  if (st.link) o['k/eb'] = st.link; // conexión con el banco, para que los demás dispositivos se conecten solos
  for (const p of st.pots) o['p/' + p.id] = { name: p.name, why: p.why, amount: p.amount, goal: p.goal };
  for (const p of st.pots) if (p.by) o['d/' + p.id] = p.by;
  return o;
}
// Anota en rec lo que ha cambiado en st. Devuelve true si había cambios.
function stamp(rec, st, now) {
  const f = flat(st), t = Math.max(now, 1 + Object.values(rec).reduce((m, r) => Math.max(m, r.t), 0));
  let changed = false;
  for (const k in f) {
    const r = rec[k];
    if (k === 'initial' && f[k] === 0 && !r) continue;
    if (!r || r.d || JSON.stringify(r.v) !== JSON.stringify(f[k])) { rec[k] = { t, v: f[k] }; changed = true; }
  }
  for (const k in rec) if (!rec[k].d && !(k in f)) { rec[k] = { t, d: 1 }; changed = true; }
  return changed;
}
// Junta dos conjuntos: de cada dato gana el cambio más reciente.
function mergeRec(a, b) {
  const o = { ...a };
  for (const k in b) { const x = o[k], y = b[k]; if (!x || y.t > x.t || (y.t === x.t && JSON.stringify(y) > JSON.stringify(x))) o[k] = y; }
  return o;
}
const recText = rec => JSON.stringify({ app: 'orbit', v: 2, rec: Object.fromEntries(Object.keys(rec).sort().map(k => [k, rec[k]])) });
const hasData = rec => Object.values(rec).some(r => !r.d);
// De un archivo solo se aceptan los campos conocidos de cada registro, en su mismo orden.
const FIELDS = { m: ['salary', 'saving', 'weekly'], f: ['name', 'amount', 'paid'], e: ['sub', 'date', 'end'], x: ['date', 'type', 'amount', 'note', 'to', 'pot', 'at'], p: ['name', 'why', 'amount', 'goal'], s: ['owed', 'back', 'who'] };
const only = (t, v) => FIELDS[t] ? Object.fromEntries(Object.entries(v).filter(([k]) => FIELDS[t].includes(k))) : v;
function readRec(text) {
  const o = JSON.parse(text), out = {}, amt = n => Number.isSafeInteger(n) && n >= 0, s = x => typeof x === 'string';
  if (!o || !['orbit', 'growallet'].includes(o.app) || typeof o.rec !== 'object' || !o.rec) throw Error('formato');
  if (o.v !== 2) throw Error('version');
  const ok = {
    initial: v => amt(v), m: v => amt(v.salary) && amt(v.saving) && amt(v.weekly), f: v => s(v.name) && amt(v.amount), y: v => amt(v) && v > 0, e: v => !!v && (!v.date || /^\d{4}-\d\d-\d\d$/.test(v.date)) && (!v.end || /^\d{4}-(0[1-9]|1[0-2])$/.test(v.end)), w: v => amt(v), r: v => v === 0 || v === 1, i: v => /^\d{4}-\d\d-\d\d$/.test(v), v: v => Number.isInteger(v) && v > 1 && v < 12, n: v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v), c: v => s(v) && !!v, b: v => s(v) && !!v, g: v => v === 1, s: v => !!v && amt(v.owed) && amt(v.back) && s(v.who), a: v => ['g', 'a', 'n'].includes(v), k: v => s(v) && !!v, d: v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v), ok: v => v === 1,
    x: v => (v.to === undefined || v.to === 'extra' || v.to === 'ahorro') && (v.pot === undefined || s(v.pot)) && /^\d{4}-\d\d-\d\d$/.test(v.date) && ['semana', 'extra', 'ahorro', 'ingreso'].includes(v.type) && amt(v.amount) && s(v.note), p: v => s(v.name) && s(v.why) && amt(v.amount) && amt(v.goal)
  };
  for (const [k, r] of Object.entries(o.rec)) {
    if (!/^(initial|k\/(?:cal|eb)|[mwir]\/\d{4}-(0[1-9]|1[0-2])|(f|y|e|n|v|ok)\/\d{4}-(0[1-9]|1[0-2])\/.+|[xpcdbgsa]\/.+)$/.test(k)) continue;
    if (!r || !Number.isSafeInteger(r.t) || (!r.d && !ok[k.split('/')[0]](r.v))) throw Error('dato');
    out[k] = r.d ? { t: r.t, d: 1 } : { t: r.t, v: only(k.split('/')[0], r.v) };
  }
  return out;
}
const owedOf = v => v ? { ...(v.owed ? { owed: v.owed } : {}), ...(v.back ? { back: v.back } : {}), ...(v.who ? { who: v.who } : {}) } : {};
function unflat(rec) {
  const st = { v: 1, initial: 0, months: {}, moves: [], pots: [], skip: {}, acc: {}, draft: null }, live = Object.keys(rec).filter(k => !rec[k].d).sort();
  for (const k of live) { if (k === 'initial') st.initial = rec[k].v; if (k.startsWith('m/')) st.months[k.slice(2)] = { ...rec[k].v, upd: 0, ok: [], fixed: [], ...(rec['w/' + k.slice(2)] && !rec['w/' + k.slice(2)].d ? { whole: rec['w/' + k.slice(2)].v } : {}), ...(rec['i/' + k.slice(2)]?.v ? { early: rec['i/' + k.slice(2)].v } : {}), ...(rec['r/' + k.slice(2)] && !rec['r/' + k.slice(2)].d ? { carry: rec['r/' + k.slice(2)].v } : {}) }; }
  for (const k of live) {
    const v = rec[k].v, mo = st.months[k.split('/')[1]];
    if (k.startsWith('f/') && mo) mo.fixed.push({ id: k.slice(10), ...v, ...(rec['e/' + k.slice(2)]?.v || {}), ...(rec['n/' + k.slice(2)]?.v ? { from: rec['n/' + k.slice(2)].v } : {}), ...(rec['y/' + k.slice(2)]?.v ? { year: rec['y/' + k.slice(2)].v, ...(rec['v/' + k.slice(2)]?.v ? { every: rec['v/' + k.slice(2)].v } : {}) } : {}) });
    if (k.startsWith('ok/') && mo) mo.ok.push(k.slice(11));
    if (k.startsWith('x/')) { const { at, ...x } = v; st.moves.push({ id: k.slice(2), ...x, ...(rec['c/' + k.slice(2)]?.v ? { cat: rec['c/' + k.slice(2)].v } : {}), ...(rec['b/' + k.slice(2)]?.v ? { bank: rec['b/' + k.slice(2)].v } : {}), ...owedOf(rec['s/' + k.slice(2)]?.v), upd: +at || 0, del: false }); }
    if (k === 'k/cal') st.cal = rec[k].v;
    if (k === 'k/eb') st.link = rec[k].v;
    if (k.startsWith('a/')) st.acc[k.slice(2)] = v;
    if (k.startsWith('g/')) st.skip[k.slice(2)] = 1;
    if (k.startsWith('p/')) st.pots.push({ id: k.slice(2), ...v, ...(rec['d/' + k.slice(2)]?.v ? { by: rec['d/' + k.slice(2)].v } : {}), upd: 0 });
  }
  st.moves.sort((a, b) => a.upd - b.upd);
  return st;
}
