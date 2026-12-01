// Loader de arranque estilo terminal (< 2,5 s, saltable, solo la primera visita).
const LINES = [
  ['[ OK ]', 'Iniciando nau-os 2026.12 (Gran Canaria)'],
  ['[ OK ]', 'Montando /home/nau/proyectos'],
  ['[ OK ]', 'Cargando módulos: linux redes docker n8n llm'],
  ['[ OK ]', 'Conectando con CorGon CyberSolutions (FCT)'],
  ['[ OK ]', 'Renderizando escudo de partículas'],
  ['', 'login: nau · bienvenido'],
];

export function runBoot() {
  const root = document.documentElement;
  const boot = document.getElementById('boot');
  const log = document.getElementById('boot-log');
  if (!boot || root.classList.contains('no-boot')) { if (boot) boot.remove(); return Promise.resolve(); }

  return new Promise((resolve) => {
    let i = 0, timer = 0, done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      boot.classList.add('done');
      try { sessionStorage.setItem('booted', '1'); } catch (e) { /* almacenamiento no disponible */ }
      window.removeEventListener('keydown', finish);
      boot.removeEventListener('pointerdown', finish);
      setTimeout(() => boot.remove(), 600);
      resolve();
    };
    const tick = () => {
      if (i >= LINES.length) { timer = setTimeout(finish, 280); return; }
      const [tag, text] = LINES[i++];
      const line = document.createElement('span');
      line.innerHTML = tag ? `<span class="ok">${tag}</span> ${text}\n` : `${text}\n`;
      log.appendChild(line);
      timer = setTimeout(tick, 230);
    };
    window.addEventListener('keydown', finish);
    boot.addEventListener('pointerdown', finish);
    tick();
  });
}
