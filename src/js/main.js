// Contenido de la página: proyectos y revelados al hacer scroll.
// La escena 3D, el preloader, el cursor y la intro viven en scene.js.
import { renderProjects } from './projects.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function observeReveals(root = document) {
  const els = root.querySelectorAll('.reveal:not(.in)');
  if (reducedMotion || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      io.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach((el) => io.observe(el));
}

async function init() {
  observeReveals();
  try {
    await renderProjects();
    observeReveals(document.getElementById('proyectos'));
  } catch (err) {
    console.error('No se pudieron cargar los proyectos:', err);
    document.getElementById('featured').innerHTML =
      '<p class="block-sub">No se pudieron cargar los proyectos. Los tienes todos en <a href="https://github.com/ndoreste">github.com/ndoreste</a>.</p>';
  }
}

init();
