// Render de proyectos desde src/data/projects.json (datos separados del código).
const TAGS = ['Automatización/IA', 'Web', 'Sistemas', 'Ciberseguridad'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function links(p) {
  const out = [];
  if (p.repo) out.push(`<a href="${esc(p.repo)}" target="_blank" rel="noopener">código ↗<span class="sr-only"> de ${esc(p.name)}</span></a>`);
  if (p.demo) out.push(`<a href="${esc(p.demo)}" target="_blank" rel="noopener">demo ↗<span class="sr-only"> de ${esc(p.name)}</span></a>`);
  if (p.private) out.push('<span class="private">código privado</span>');
  return out.join('');
}

function featuredCard(p) {
  const hl = (p.highlights || []).map((h) => `<li>${esc(h)}</li>`).join('');
  return `<article class="card reveal" data-tags="${esc(p.tags.join('|'))}">
    <div class="card-meta"><span class="card-tags">${esc(p.tags.join(' · '))}</span><span>${esc(p.year)}</span></div>
    <h3>${esc(p.name)}</h3>
    <p>${esc(p.summary)}</p>
    ${hl ? `<ul class="card-hl">${hl}</ul>` : ''}
    <ul class="chips" aria-label="Tecnologías">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <div class="card-links">${links(p)}</div>
  </article>`;
}

function miniCard(p) {
  return `<article class="mini reveal" data-tags="${esc(p.tags.join('|'))}">
    <div class="card-meta"><span class="card-tags">${esc(p.tags.join(' · '))}</span><span>${esc(p.year)}</span></div>
    <h4>${esc(p.name)}</h4>
    <p>${esc(p.summary)}</p>
    <div class="card-links">${links(p)}</div>
  </article>`;
}

function archiveTable(list) {
  const rows = list.map((p) => `<tr>
    <td>drwxr-xr-x</td><td>${esc(p.year)}</td>
    <td><a href="${esc(p.repo || p.demo)}" target="_blank" rel="noopener">${esc(p.slug)}/</a></td>
    <td>${esc(p.summary.replace(/\s*Archivado\.?$/, ''))}</td></tr>`).join('');
  return `<table class="ls"><caption class="sr-only">Prácticas archivadas</caption><tbody>${rows}</tbody></table>`;
}

function tilt(card) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fine || reduce) return;
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--ry', `${(x - 0.5) * 8}deg`);
    card.style.setProperty('--rx', `${(0.5 - y) * 8}deg`);
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
  });
  card.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
}

export async function renderProjects() {
  const res = await fetch('src/data/projects.json');
  if (!res.ok) throw new Error(`projects.json: HTTP ${res.status}`);
  const all = await res.json();
  const featured = all.filter((p) => p.tier === 'featured');
  const more = all.filter((p) => p.tier === 'more');
  const archive = all.filter((p) => p.tier === 'archive');

  const fEl = document.getElementById('featured');
  fEl.innerHTML = featured.map(featuredCard).join('');
  document.getElementById('more').innerHTML = more.map(miniCard).join('');
  document.getElementById('archive-body').innerHTML = archiveTable(archive);
  document.getElementById('archive-count').textContent = `· ${archive.length} prácticas de 2025`;
  fEl.querySelectorAll('.card').forEach(tilt);

  const active = [...featured, ...more];
  const filters = document.getElementById('filters');
  const opts = ['Todos', ...TAGS];
  filters.innerHTML = opts.map((t, i) => {
    const n = t === 'Todos' ? active.length : active.filter((p) => p.tags.includes(t)).length;
    return `<button type="button" data-tag="${esc(t)}" aria-pressed="${i === 0}">${esc(t)}<span class="count">${n}</span></button>`;
  }).join('');
  filters.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const tag = btn.dataset.tag;
    filters.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    document.querySelectorAll('#featured .card, #more .mini').forEach((el) => {
      const show = tag === 'Todos' || el.dataset.tags.split('|').includes(tag);
      el.classList.toggle('is-hidden', !show);
    });
  });
  return all;
}
