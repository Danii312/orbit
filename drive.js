// ---- Conexión con Google Drive. Solo ve el archivo que crea la propia app (permiso drive.file). ----
// Si se activan los avisos, también crea un calendario propio (permiso calendar.app.created): no ve los demás calendarios.
// h: {rec(), apply(rec), busy(), status(texto), choose(), leave(), events(), cal(), setCal(id)}
const HERE = location.origin + location.pathname.replace(/index\.html$/, ''); // dirección de la app
function createDrive(h) {
  const API = 'https://www.googleapis.com/', NAME = 'orbit-datos.json', id = (window.ORBIT || {}).clientId || '';
  const load = (s, k) => { try { return JSON.parse(s.getItem(k)) || {}; } catch (e) { return {}; } };
  let S = load(localStorage, 'orbit-drive'), tok = load(sessionStorage, 'orbit-token'), running = false, again = false, timer, retry = 0, state = '';
  const keep = o => { S = { ...S, ...o }; localStorage.setItem('orbit-drive', JSON.stringify(S)); };
  const say = s => { state = s; h.status(s); };
  const valid = () => tok.v && Date.now() < tok.exp;
  const iosApp = /iPad|iPhone|iPod/.test(navigator.userAgent) && navigator.standalone;

  const CAL = API + 'auth/calendar.app.created';
  function login(silent, cal = S.cal) {
    const st = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    keep({ state: st, silent: !!silent, asked: Date.now(), wantCal: !!cal });
    h.leave();
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: HERE, response_type: 'token', scope: API + 'auth/drive.file' + (cal ? ' ' + CAL : ''), state: st, ...(S.email ? { login_hint: S.email } : {}), ...(silent ? { prompt: 'none' } : {}) }));
  }
  // Al volver de Google, la dirección trae el permiso; se guarda y se borra de la barra.
  function back() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.has('state') || !(p.has('access_token') || p.has('error'))) return '';
    history.replaceState(null, '', HERE);
    const good = S.state && p.get('state') === S.state; keep({ state: null });
    if (!good) return 'No se ha podido comprobar la respuesta de Google. Inténtalo otra vez.';
    if (p.has('error')) { keep({ needAuth: true }); return S.silent ? '' : p.get('error') === 'access_denied' ? 'No has dado permiso a Orbitra.' : 'Google ha respondido con un error: ' + p.get('error'); }
    if (!(p.get('scope') || '').includes('drive.file')) { keep({ needAuth: true }); return 'Falta marcar el permiso de Drive en la pantalla de Google.'; }
    tok = { v: p.get('access_token'), exp: Date.now() + (+p.get('expires_in') || 3600) * 1000 - 60000 };
    sessionStorage.setItem('orbit-token', JSON.stringify(tok));
    const cal = (p.get('scope') || '').includes('calendar.app.created'), want = S.wantCal && !S.silent;
    if (!S.silent) keep({ email: '' }); // puede haber elegido otra cuenta
    keep({ needAuth: false, asked: 0, first: !S.on || !!S.first, on: true, cal, calErr: '', ...(cal && !S.cal ? { calSum: '' } : {}) });
    return want ? cal ? 'Avisos de Calendar activados' : 'Falta marcar el permiso de Calendar en la pantalla de Google.' : '';
  }
  async function call(path, opt = {}) {
    const c = new AbortController(), to = setTimeout(() => c.abort(), 20000);
    try {
      const r = await fetch(API + path, { ...opt, signal: c.signal, cache: 'no-store', headers: { ...opt.headers, Authorization: 'Bearer ' + tok.v } });
      if (r.status === 204) return null;
      if (r.ok) return opt.text ? await r.text() : await r.json();
      if (r.status === 401) { tok = {}; sessionStorage.removeItem('orbit-token'); }
      const e = Error('http'); e.code = r.status; e.body = await r.text().catch(() => ''); throw e;
    } finally { clearTimeout(to); }
  }
  async function renew() {
    if (S.needAuth || iosApp) return say('auth');
    if (Date.now() - (S.asked || 0) < 60000) { keep({ needAuth: true }); return say('auth'); }
    if (h.busy()) { say(S.dirty ? 'pending' : 'ok'); return later(4000); }
    try { const c = new AbortController(); setTimeout(() => c.abort(), 5000); await fetch(API + 'drive/v3/about?fields=user', { signal: c.signal, cache: 'no-store', mode: 'no-cors' }); } catch (e) { return say('offline'); }
    if (h.busy()) return later(4000);
    login(true);
  }
  const later = ms => { clearTimeout(timer); timer = setTimeout(sync, ms); };

  async function sync() {
    if (!S.on || !id) return;
    if (running) { again = true; return; }
    if (!navigator.onLine) return say('offline');
    if (!valid()) return renew();
    running = true; again = false; say('busy');
    try {
      if (!S.email) { const a = await call('drive/v3/about?fields=user(emailAddress)'); keep({ email: a.user.emailAddress }); }
      let meta = null;
      if (S.file) try { meta = await call(`drive/v3/files/${S.file}?fields=id,md5Checksum,trashed`); if (meta.trashed) meta = null; } catch (e) { if (e.code !== 404) throw e; }
      let extra = [];
      if (!meta) {
        const q = encodeURIComponent(`name='${NAME}' and trashed=false`), l = await call(`drive/v3/files?q=${q}&orderBy=createdTime&spaces=drive&fields=files(id,md5Checksum)`);
        [meta, ...extra] = l.files; keep({ file: meta ? meta.id : null, md5: null });
      }
      if (!meta) {
        const text = recText(h.rec()), B = 'orbit' + Date.now();
        meta = await call('upload/drive/v3/files?uploadType=multipart&fields=id,md5Checksum', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + B }, body: `--${B}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: NAME, mimeType: 'application/json' })}\r\n--${B}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${B}--` });
        keep({ file: meta.id, md5: meta.md5Checksum, first: false, dirty: recText(h.rec()) !== text });
      } else if (meta.md5Checksum !== S.md5 || S.dirty || extra.length) {
        let remote = {};
        for (const f of [meta, ...extra]) remote = mergeRec(remote, readRec(await call(`drive/v3/files/${f.id}?alt=media`, { text: true })));
        let mine = h.rec();
        if (S.first && hasData(mine) && hasData(remote) && recText(mergeRec(mine, remote)) !== recText(remote)) {
          const c = await h.choose(); if (!c) { off(); return; }
          mine = c === 'drive' ? {} : h.rec();
        } else mine = h.rec();
        const merged = mergeRec(mine, remote), text = recText(merged);
        if (text !== recText(h.rec())) h.apply(merged);
        if (text !== recText(remote) || extra.length) {
          meta = await call(`upload/drive/v3/files/${meta.id}?uploadType=media&fields=id,md5Checksum`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text });
          for (const f of extra) await call(`drive/v3/files/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' });
        }
        keep({ md5: meta.md5Checksum, first: false, dirty: recText(h.rec()) !== text });
      }
      keep({ at: Date.now() }); retry = 0; say('ok'); if (S.dirty) again = true; else await calendar();
    } catch (e) {
      if (e.code === 401) { running = false; return renew(); }
      if (e.code === 403 && /accessNotConfigured|SERVICE_DISABLED|has not been used/.test(e.body)) say('api');
      else if (['formato', 'version', 'dato'].includes(e.message) || e instanceof SyntaxError) say('bad');
      else { say(navigator.onLine ? 'pending' : 'offline'); later(Math.min(300000, 5000 * 2 ** retry++)); }
    } finally { running = false; if (again) later(300); }
  }
  // Avisos: un calendario «Orbitra» con un evento por cada suscripción o pago con fecha. Solo se toca cuando algo cambia.
  async function calendar() {
    if (!S.cal) return;
    const want = h.events(), send = (m, o) => ({ method: m, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }), mark = JSON.stringify([h.cal(), want.map(e => e.id).sort()]);
    if (S.calSum === mark) return;
    try {
      let id = h.cal(), have = null;
      if (id) try { have = []; let t = ''; do { const l = await call(`calendar/v3/calendars/${encodeURIComponent(id)}/events?maxResults=2500&fields=nextPageToken,items(id)${t ? '&pageToken=' + encodeURIComponent(t) : ''}`); have.push(...(l.items || [])); t = l.nextPageToken; } while (t); } catch (e) { if (e.code !== 404 && e.code !== 410) throw e; id = have = null; }
      if (!id) {
        if (!want.length) return keep({ calSum: mark, calErr: '' });
        id = (await call('calendar/v3/calendars', send('POST', { summary: 'Orbitra', description: 'Avisos de pagos creados por Orbitra.' }))).id; have = []; h.setCal(id);
      }
      const base = `calendar/v3/calendars/${encodeURIComponent(id)}/events`, ids = new Set(have.map(e => e.id));
      for (const e of want) if (!ids.has(e.id)) try { await call(base, send('POST', e)); } catch (x) { if (x.code !== 409) throw x; await call(base + '/' + e.id, send('PUT', { ...e, status: 'confirmed' })); }
      const now = new Set(want.map(e => e.id));
      for (const e of have) if (/^orb[0-9a-f]+$/.test(e.id) && !now.has(e.id)) try { await call(base + '/' + e.id, { method: 'DELETE' }); } catch (x) { if (x.code !== 404 && x.code !== 410) throw x; }
      keep({ calSum: JSON.stringify([id, [...now].sort()]), calErr: '' });
    } catch (e) {
      if (e.code === 401) throw e;
      keep({ calErr: e.code === 403 && /accessNotConfigured|SERVICE_DISABLED|has not been used/.test(e.body) ? 'api' : e.code === 403 && /insufficient/i.test(e.body) ? 'auth' : 'red' });
    } finally { h.status(state); }
  }
  async function calOff() {
    const id = h.cal(); let ok = true; if (id && valid()) try { await call('calendar/v3/calendars/' + encodeURIComponent(id), { method: 'DELETE' }); } catch (e) { ok = e.code === 404 || e.code === 410; }
    else ok = !id;
    if (ok) h.setCal(''); keep({ cal: false, calSum: '', calErr: '' }); return ok;
  }
  function off() { S = {}; tok = {}; localStorage.removeItem('orbit-drive'); sessionStorage.removeItem('orbit-token'); clearTimeout(timer); say(''); }
  const wake = () => { if (!document.hidden) sync(); };
  addEventListener('online', wake); addEventListener('offline', () => S.on && say('offline')); document.addEventListener('visibilitychange', wake);
  setInterval(() => { if (!document.hidden && S.on && (valid() || S.dirty) && !['bad', 'api', 'auth'].includes(state)) sync(); }, 30000);
  return {
    ready: !!id, back, sync, off, login: cal => { keep({ needAuth: false }); login(false, cal || S.cal); }, calOff, get cal() { return !!S.cal; }, get calErr() { return S.calErr || ''; },
    changed() { if (S.on) { keep({ dirty: true }); if (state !== 'auth') say(navigator.onLine ? 'pending' : 'offline'); later(700); } },
    get on() { return !!S.on; }, get email() { return S.email || ''; }, get state() { return state || (S.on ? 'pending' : ''); }, get at() { return S.at; }
  };
}
