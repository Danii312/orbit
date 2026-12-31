// Puente de Orbitra: reenvía a Enable Banking las consultas de la app, porque su API no admite peticiones desde un navegador.
// No guarda ni registra nada, y solo deja pasar lo necesario para leer cuentas. Los pagos no están en la lista, así que no pueden pasar.
const API = 'https://api.enablebanking.com';
// Alta: crea la aplicación de la persona en su propia cuenta de Enable Banking y pide enlazar su banco. El pase dura una hora y no se guarda.
const WEB = 'https://enablebanking.com';
const ALTA = {
  '/alta/app': (o, env) => {
    const casa = String(o.casa || ''), correo = String(o.correo || '');
    if (!casa.startsWith(env.ORIGEN + '/') || !/^[^\s@]+@[^\s@]+$/.test(correo) || !/^-----BEGIN PUBLIC KEY-----/.test(o.publica)) return null;
    return ['/api/applications', 'application/json', JSON.stringify({ name: 'Orbitra', certificate: o.publica, environment: 'PRODUCTION', redirect_urls: [casa], description: 'Mis cuentas, solo lectura', gdpr_email: correo, privacy_url: casa + 'privacidad.html', terms_url: casa + 'condiciones.html' })];
  },
  '/alta/enlazar': o => /^[\w-]{36}$/.test(o.app) && o.banco && String(o.banco).length < 90 ? ['/api/link_accounts', 'application/x-www-form-urlencoded', new URLSearchParams({ country: 'ES', aspsp: o.banco, appId: o.app, psuType: 'personal', redirectUrl: WEB + '/api/auth_redirect' }).toString()] : null
};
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
    const alta = q.method === 'POST' && Object.hasOwn(ALTA, u.pathname) && ALTA[u.pathname];
    if (!alta && !PASA.some(([m, r]) => m === q.method && r.test(u.pathname))) return di(404, 'ruta');
    const llave = q.headers.get('Authorization') || '';
    if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(llave)) return di(401, 'llave');
    const cuerpo = q.method === 'POST' ? await q.text() : undefined;
    if (cuerpo && cuerpo.length > 5000) return di(413, 'grande');
    try {
      if (alta) {
        let o; try { o = alta(JSON.parse(cuerpo) || {}, env); } catch (e) {}
        if (!o) return di(400, 'datos');
        const r = await fetch(WEB + o[0], { method: 'POST', redirect: 'manual', headers: { Authorization: llave, 'Content-Type': o[1] }, body: o[2] });
        // Solo se dice si su web esperaba dejar una cookie en el navegador: ayuda a saber por qué no se completa un enlace.
        if (r.headers.has('set-cookie')) h['X-Galleta'] = '1';
        return new Response(r.body, { status: r.status, headers: { ...h, 'Access-Control-Expose-Headers': 'X-Galleta', 'Content-Type': 'application/json' } });
      }
      const r = await fetch(API + u.pathname + u.search, { method: q.method, redirect: 'manual', headers: { Authorization: llave, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo });
      return new Response(r.status === 204 ? null : r.body, { status: r.status, headers: { ...h, 'Content-Type': 'application/json' } });
    } catch (e) { return di(502, 'banco'); }
  }
};
