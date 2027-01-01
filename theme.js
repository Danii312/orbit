// Tema claro, oscuro o el del dispositivo. Se aplica antes de pintar la página para que no haya destellos.
if (self !== top) document.documentElement.hidden = true; // nadie puede meter Orbitra dentro de otra página para engañar con los botones
const theme = {
  get choice() { try { return localStorage.getItem('orbit-theme') || 'auto'; } catch (e) { return 'auto'; } },
  set(v) { try { localStorage.setItem('orbit-theme', v); } catch (e) {} this.apply(); },
  apply() {
    const c = this.choice, dark = c === 'dark' || c !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = dark ? '#0c0f24' : '#dbd7e5'; });
  }
};
theme.apply();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => theme.apply());
// Portada al abrir la app instalada: el fondo del icono a pantalla completa durante un momento.
// El tiempo cuenta desde que la página ya se ve: antes corría mientras Android aún mostraba su propia pantalla de carga.
// También sale al volver tras 5 minutos fuera, porque Android suele dejar la app en memoria y no la carga de nuevo.
// No sale al recargar a mano, al volver de Google o del banco, ni con una ventana abierta. Con animaciones reducidas sale quieta.
(() => {
  const installed = matchMedia('(display-mode: standalone)'), root = document.documentElement, AWAY = 3e5;
  const seen = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const visible = () => new Promise(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); f(); });
  const painted = () => new Promise(r => { setTimeout(r, 800); try { new PerformanceObserver(r).observe({ type: 'paint', buffered: true }); } catch (e) {} });
  const ready = new Promise(r => document.addEventListener('DOMContentLoaded', r));
  let on = false;
  async function open() {
    if (on) return;
    on = true; root.classList.add('opening');
    await ready; await visible(); await painted(); await seen();
    const el = document.getElementById('splash');
    el.classList.add('go');
    setTimeout(() => { root.classList.remove('opening'); el.classList.remove('go'); on = false; }, 2000);
  }
  // Una recarga a mano sale de la página justo antes de volver a entrar; cuando la recarga Android, no.
  let left = 0, out = 0;
  try { left = +sessionStorage.getItem('orbit-out') || 0; } catch (e) {}
  addEventListener('pagehide', () => { try { sessionStorage.setItem('orbit-out', Date.now()); } catch (e) {} });
  const byHand = performance.getEntriesByType('navigation')[0]?.type === 'reload' && Date.now() - left < 1e4;
  if (installed.matches && !location.search && !location.hash && !byHand) open();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) out = Date.now();
    else if (out && Date.now() - out >= AWAY && installed.matches && !document.querySelector('dialog[open]')) open();
  });
})();
