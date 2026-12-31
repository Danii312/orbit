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
