// Puente de Orbitra: reenvía a Enable Banking las consultas de la app, porque su API no admite peticiones desde un navegador.
// No guarda ni registra nada, y solo deja pasar lo necesario para leer cuentas. Los pagos no están en la lista, así que no pueden pasar.
const API = 'https://api.enablebanking.com';
const PASA = [
  ['GET', /^\/application$/], ['GET', /^\/aspsps$/], ['POST', /^\/auth$/], ['POST', /^\/sessions$/],
  ['DELETE', /^\/sessions\/[\w-]{1,80}$/], ['GET', /^\/accounts\/[\w-]{1,80}\/(balances|transactions)$/]
];
export default {
  async fetch(q, env) {
    const u = new URL(q.url), origen = q.headers.get('Origin'), h = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    const di = (status, message) => new Response(JSON.stringify({ message }), { status, headers: { ...h, 'Content-Type': 'application/json' } });
    if (u.pathname === '/') return di(200, 'Puente de Orbitra en marcha');
    if (!origen || origen !== env.ORIGEN) return di(403, 'origen');
    Object.assign(h, { 'Access-Control-Allow-Origin': origen });
    if (q.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...h, 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (!PASA.some(([m, r]) => m === q.method && r.test(u.pathname))) return di(404, 'ruta');
    const llave = q.headers.get('Authorization') || '';
    if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(llave)) return di(401, 'llave');
    const cuerpo = q.method === 'POST' ? await q.text() : undefined;
    if (cuerpo && cuerpo.length > 5000) return di(413, 'grande');
    try {
      const r = await fetch(API + u.pathname + u.search, { method: q.method, redirect: 'manual', headers: { Authorization: llave, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo });
      return new Response(r.status === 204 ? null : r.body, { status: r.status, headers: { ...h, 'Content-Type': 'application/json' } });
    } catch (e) { return di(502, 'banco'); }
  }
};
