// ---- Datos como registros sueltos con fecha de cambio, para combinar dispositivos sin perder nada. ----
// { clave: {t: momento, v: valor} }  o  {t, d:1} si se borró.
function flat(st) {
  const o = { initial: st.initial };
  for (const [k, m] of Object.entries(st.months)) {
    o['m/' + k] = { salary: m.salary, saving: m.saving, weekly: m.weekly };
    for (const f of m.fixed) o[`f/${k}/${f.id}`] = { name: f.name, amount: f.amount, paid: !!f.paid };
    for (const d of m.ok || []) o[`ok/${k}/${d}`] = 1;
  }
  for (const x of st.moves) if (!x.del) o['x/' + x.id] = { date: x.date, type: x.type, amount: x.amount, note: x.note, ...(x.to ? { to: x.to } : {}), ...(x.pot ? { pot: x.pot } : {}), at: x.upd };
  for (const p of st.pots) o['p/' + p.id] = { name: p.name, why: p.why, amount: p.amount, goal: p.goal };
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
function readRec(text) {
  const o = JSON.parse(text), out = {}, amt = n => Number.isSafeInteger(n) && n >= 0, s = x => typeof x === 'string';
  if (!o || !['orbit', 'growallet'].includes(o.app) || typeof o.rec !== 'object' || !o.rec) throw Error('formato');
  if (o.v !== 2) throw Error('version');
  const ok = {
    initial: v => amt(v), m: v => amt(v.salary) && amt(v.saving) && amt(v.weekly), f: v => s(v.name) && amt(v.amount), ok: v => v === 1,
    x: v => /^\d{4}-\d\d-\d\d$/.test(v.date) && ['semana', 'extra', 'ahorro', 'ingreso'].includes(v.type) && amt(v.amount) && s(v.note), p: v => s(v.name) && s(v.why) && amt(v.amount) && amt(v.goal)
  };
  for (const [k, r] of Object.entries(o.rec)) {
    if (!/^(initial|m\/\d{4}-(0[1-9]|1[0-2])|(f|ok)\/\d{4}-(0[1-9]|1[0-2])\/.+|[xp]\/.+)$/.test(k)) continue;
    if (!r || !Number.isSafeInteger(r.t) || (!r.d && !ok[k.split('/')[0]](r.v))) throw Error('dato');
    out[k] = r.d ? { t: r.t, d: 1 } : { t: r.t, v: r.v };
  }
  return out;
}
function unflat(rec) {
  const st = { v: 1, initial: 0, months: {}, moves: [], pots: [], draft: null }, live = Object.keys(rec).filter(k => !rec[k].d).sort();
  for (const k of live) { if (k === 'initial') st.initial = rec[k].v; if (k.startsWith('m/')) st.months[k.slice(2)] = { ...rec[k].v, upd: 0, ok: [], fixed: [] }; }
  for (const k of live) {
    const v = rec[k].v, mo = st.months[k.split('/')[1]];
    if (k.startsWith('f/') && mo) mo.fixed.push({ id: k.slice(10), ...v });
    if (k.startsWith('ok/') && mo) mo.ok.push(k.slice(11));
    if (k.startsWith('x/')) { const { at, ...x } = v; st.moves.push({ id: k.slice(2), ...x, upd: +at || 0, del: false }); }
    if (k.startsWith('p/')) st.pots.push({ id: k.slice(2), ...v, upd: 0 });
  }
  st.moves.sort((a, b) => a.upd - b.upd);
  return st;
}
