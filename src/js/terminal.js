// Easter egg: mini terminal en la sección de contacto.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function initTerminal(projects = []) {
  const form = document.getElementById('shell-form');
  const input = document.getElementById('shell-in');
  const out = document.getElementById('shell-out');
  if (!form || !input || !out) return;
  const history = [];
  let hIdx = 0;

  const print = (html, cls = '') => {
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.innerHTML = html;
    out.appendChild(p);
    out.scrollTop = out.scrollHeight;
  };

  const commands = {
    help: () => 'comandos: <kbd>whoami</kbd> <kbd>ls projects</kbd> <kbd>cat stack</kbd> <kbd>fct</kbd> <kbd>contact</kbd> <kbd>clear</kbd>',
    whoami: () => 'Nauzet Doreste · 2º ASIR + Máster en Ciberseguridad · Cybersecurity Intern en CorGon CyberSolutions · Gran Canaria',
    'ls projects': () => projects.filter((p) => p.tier !== 'archive').map((p) => `${esc(p.slug)}/`).join('  '),
    ls: () => 'sobre-mi.txt  proyectos/  stack.conf  contacto.sh  (prueba <kbd>ls projects</kbd>)',
    'cat stack': () => 'linux · redes · docker · n8n + LLM · node.js · python · bases de datos',
    fct: () => 'CorGon CyberSolutions · desde nov. 2026 · Linux, pentesting y forense',
    contact: () => '<a href="https://www.linkedin.com/in/nauzet-doreste-garcia" target="_blank" rel="noopener">linkedin.com/in/nauzet-doreste-garcia</a> · <a href="https://github.com/ndoreste" target="_blank" rel="noopener">github.com/ndoreste</a>',
    sudo: () => 'nau no está en el fichero sudoers. Este incidente será reportado. 😉',
    'rm -rf /': () => 'buen intento. Aquí todo es de solo lectura.',
    exit: () => 'no hay salida: mejor escríbeme por LinkedIn.',
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = input.value.trim();
    input.value = '';
    if (!raw) return;
    history.push(raw); hIdx = history.length;
    const cmd = raw.toLowerCase().replace(/\s+/g, ' ');
    if (cmd === 'clear') { out.innerHTML = ''; return; }
    print(esc(raw), 'cmd');
    const key = cmd.startsWith('sudo') ? 'sudo' : cmd;
    const fn = commands[key];
    if (fn) print(fn());
    else print(`${esc(raw.split(' ')[0])}: orden no encontrada. Escribe <kbd>help</kbd>.`, 'err');
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && hIdx > 0) { hIdx--; input.value = history[hIdx]; e.preventDefault(); }
    if (e.key === 'ArrowDown') { hIdx = Math.min(history.length, hIdx + 1); input.value = history[hIdx] || ''; e.preventDefault(); }
  });
}
