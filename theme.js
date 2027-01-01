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
// Portada al abrir la app instalada: el fondo del icono a pantalla completa durante un momento. No sale al recargar, al volver de Google o del banco, ni con animaciones reducidas.
if (matchMedia('(display-mode: standalone)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && !location.search && !location.hash && performance.getEntriesByType('navigation')[0]?.type !== 'reload') {
  document.documentElement.classList.add('opening');
  document.addEventListener('animationend', e => { if (e.target.id === 'splash') { document.documentElement.classList.remove('opening'); e.target.remove(); } });
}
