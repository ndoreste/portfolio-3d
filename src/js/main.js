// Orquestación: boot, campo 3D, scroll, revelados, proyectos y terminal.
import { renderProjects } from './projects.js';
import { initTerminal } from './terminal.js';
import { runBoot } from './boot.js';

const systemReduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const forceMotion = (() => { try { return new URLSearchParams(location.search).has('motion') || localStorage.getItem('motion') === 'on'; } catch (e) { return false; } })();
const reducedMotion = systemReduce && !forceMotion;
const $ = (s) => document.querySelector(s);

let field = null;
let lenis = null;
let marks = { about: 0, projects: 0, contact: 0 };
let lastFade = 1, lastY = -1;
const fieldHost = document.getElementById('field');
const H = () => window.innerHeight;

function measure() {
  const top = (el) => el.getBoundingClientRect().top + window.scrollY;
  marks = { about: top($('#sobre-mi')), projects: top($('#proyectos')), contact: top($('#contacto')) };
  if (field) {
    field.resize();
    field.setCalmTargets([$('#title'), $('#lede')]);
  }
}

// Opacidad del campo según la sección: protagonista en el hero, tenue en
// «sobre mí», apagado (render en pausa) en proyectos/stack/trayectoria y de
// vuelta en contacto.
function fadeFor(y) {
  const mid = y + H() * 0.5;
  const ramp = (a, b, v) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  if (mid < marks.about) return 1;
  if (mid < marks.projects) return 1 - 0.65 * ramp(marks.about, marks.about + H() * 0.5, mid);
  if (mid < marks.contact - H() * 0.3) return 0.35 * (1 - ramp(marks.projects, marks.projects + H() * 0.4, mid));
  const peak = window.innerWidth < 768 ? 0.3 : 0.6;
  return peak * ramp(marks.contact - H() * 0.3, marks.contact + H() * 0.2, mid);
}

function frame() {
  const y = lenis ? lenis.scroll : window.scrollY;
  if (field) {
    const f = fadeFor(y);
    // La opacidad va en CSS: al pausar el render no queda un fotograma viejo visible.
    if (Math.abs(f - lastFade) > 0.002) { fieldHost.style.opacity = f.toFixed(3); lastFade = f; field.setFade(f); }
    const visible = f > 0.01 && !document.hidden;
    if (reducedMotion) {
      if (visible && Math.abs(y - lastY) > 2) { field.setScroll(y / H()); field.renderOnce(); lastY = y; }
    } else {
      field.setScroll(y / H());
      if (visible && !field.running) field.start();
      else if (!visible && field.running) field.stop();
    }
  }
  const statsEl = $('#stats');
  if (reducedMotion) { if (statsEl && field) statsEl.textContent = 'movimiento reducido · escena estática'; }
  else if (field && statsEl && field.running) {
    const s = field.stats;
    statsEl.textContent = `${String(s.fps).padStart(3)} fps · ${s.particles.toLocaleString('es-ES')} partículas${s.displaced ? ' · cursor' : ''}`;
  } else if (statsEl && field) statsEl.textContent = 'render en pausa';
}

function loop() {
  if (lenis) lenis.raf(performance.now());
  frame();
  requestAnimationFrame(loop);
}

function initReveal() {
  const els = document.querySelectorAll('.section-head, .about-text, .fct, .term, .tl, .reveal, .contact-links');
  if (reducedMotion || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  els.forEach((e) => e.classList.add('reveal'));
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach((e) => io.observe(e));
}

function initNav() {
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      const target = id.length > 1 ? document.querySelector(id) : null;
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: -40 });
      else target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
      history.replaceState(null, '', id);
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });
  });
}

async function initField() {
  try {
    const { createField } = await import('./field.js');
    field = createField($('#field'), { reducedMotion });
    if (!field) { $('#stats').textContent = 'WebGL no disponible — SVG de respaldo'; return; }
    window.field = field;
    measure();
    if (reducedMotion) field.renderOnce();
    else { field.startIntro(); field.start(); }
  } catch (err) {
    console.error('No se pudo iniciar la escena 3D', err);
  }
}

window.addEventListener('pointermove', (e) => {
  if (field) field.setPointer((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
}, { passive: true });
document.addEventListener('pointerleave', () => field && field.leavePointer());
let rT;
window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { measure(); if (reducedMotion && field) field.renderOnce(); }, 150); });
document.addEventListener('visibilitychange', frame);

function initMotionToggle() {
  const btn = document.getElementById('motion-toggle');
  if (!btn || !systemReduce) return;
  btn.hidden = false;
  btn.setAttribute('aria-pressed', String(forceMotion));
  btn.textContent = forceMotion ? 'animación 3D: activada' : 'animación 3D: desactivada (tu sistema reduce el movimiento)';
  btn.addEventListener('click', () => {
    try { localStorage.setItem('motion', forceMotion ? 'off' : 'on'); } catch (e) { /* sin almacenamiento */ }
    location.reload();
  });
}

async function main() {
  initMotionToggle();
  const bootDone = runBoot();
  const fieldReady = initField();
  let projects = [];
  try { projects = await renderProjects(); }
  catch (err) {
    console.error(err);
    $('#featured').innerHTML = '<p class="section-sub">No se pudieron cargar los proyectos. Recarga la página o visita github.com/ndoreste.</p>';
  }
  initTerminal(projects);
  initReveal();
  initNav();

  if (!reducedMotion) {
    try {
      const { default: Lenis } = await import('lenis');
      lenis = new Lenis({ autoRaf: false, smoothWheel: true });
      document.documentElement.classList.add('lenis');
    } catch (err) { console.error('Lenis no disponible', err); }
  }
  await fieldReady;
  measure();
  await bootDone;
  requestAnimationFrame(loop);
  if (document.fonts) document.fonts.ready.then(measure);
}

main();
