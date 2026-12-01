// Particle Field (MotionSites) adaptado: una sola nube THREE.Points con silueta
// de escudo + cerradura, sprite procedural, agujero de cursor resuelto en CPU
// y técnica CALM para que el texto siga legible sobre partículas aditivas.
import * as THREE from 'three';

const SHIELD =
  'M12 1.6 L20.4 4.7 V11.2 C20.4 16.6 16.9 20.9 12 22.4 C7.1 20.9 3.6 16.6 3.6 11.2 V4.7 Z ' +
  'M10.9 11.9 A2.1 2.1 0 1 1 13.1 11.9 L13.7 16.2 H10.3 Z';
const VIEWBOX = 24;
const RADIUS = 5.3;
const PALETTE = { pale: new THREE.Color('#9FF5D4'), accent: new THREE.Color('#2EE6A0'), deep: new THREE.Color('#14805A'), white: new THREE.Color('#FFFFFF') };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);
const rand = (a, b) => a + Math.random() * (b - a);

const VERT = /* glsl */ `
  attribute float aSize; attribute float aSoft; attribute vec3 aCol; attribute vec4 aRand;
  uniform float uTime, uLife, uMotion, uScale, uMinPx, uSizeMul, uCalmOn;
  uniform vec4 uCalm0, uCalm1;
  varying vec3 vCol; varying float vSoft; varying float vA;
  float sdBox(vec2 p, vec4 r){ vec2 d = abs(p - r.xy) - r.zw; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  void main(){
    vec3 p = position;
    float t = uTime;
    vec3 drift = vec3(
      sin(t * (0.35 + aRand.x * 0.5) + aRand.w * 6.283),
      cos(t * (0.28 + aRand.y * 0.4) + aRand.w * 3.14),
      sin(t * (0.22 + aRand.z * 0.3) + aRand.w * 2.0));
    p += drift * (0.05 + aRand.x * 0.05) * uLife * uMotion;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float depth = max(0.1, -mv.z);
    float size = mix(0.115, aSize, uLife);
    gl_PointSize = clamp(size * uSizeMul * uScale / depth, uMinPx, uScale * 0.05);
    gl_Position = projectionMatrix * mv;
    float tw = 0.78 + 0.22 * sin(t * (1.1 + aRand.y * 2.2) + aRand.w * 40.0) * uMotion;
    float att = clamp(1.35 - depth / 48.0, 0.35, 1.0);
    vec2 ndc = gl_Position.xy / gl_Position.w;
    float c = max(1.0 - smoothstep(0.0, 0.14, sdBox(ndc, uCalm0)), 1.0 - smoothstep(0.0, 0.14, sdBox(ndc, uCalm1)));
    vA = tw * att * (1.0 - 0.7 * c * uCalmOn);
    vCol = aCol; vSoft = aSoft;
  }`;

const FRAG = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vCol; varying float vSoft; varying float vA;
  void main(){
    vec2 q = gl_PointCoord - 0.5;
    float d2 = dot(q, q) * 4.0;
    if (d2 >= 1.0) discard;
    float tight = min(1.0, (1.0 - d2) * 1.9);
    float soft = (1.0 - d2) * (1.0 - d2);
    float a = mix(tight, soft * 0.55, vSoft) * vA * uOpacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vCol, a);
  }`;

/* ── Muestreo de la silueta SVG ───────────────────── */
function samplePath(d, count, rimFraction) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${VIEWBOX} ${VIEWBOX}`);
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  svg.appendChild(path);
  document.body.appendChild(svg);

  const toWorld = (x, y) => [((x - 12) / 10.4) * RADIUS, (-(y - 12) / 10.4) * RADIUS];
  const rimCount = Math.round(count * rimFraction);
  const total = path.getTotalLength();
  const rim = [];
  for (let i = 0; i < rimCount; i++) {
    const pt = path.getPointAtLength(((i + Math.random() * 0.7) / rimCount) * total);
    rim.push(toWorld(pt.x, pt.y));
  }
  svg.remove();

  const N = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(N / VIEWBOX, 0, 0, N / VIEWBOX, 0, 0);
  ctx.fill(new Path2D(d), 'evenodd');
  const data = ctx.getImageData(0, 0, N, N).data;
  const filled = [];
  for (let i = 0; i < N * N; i += 2) if (data[i * 4 + 3] > 128) filled.push(i);
  const fill = [];
  for (let i = 0; i < count - rimCount; i++) {
    const idx = filled[(Math.random() * filled.length) | 0];
    const x = ((idx % N) + Math.random()) * (VIEWBOX / N);
    const y = (Math.floor(idx / N) + Math.random()) * (VIEWBOX / N);
    fill.push(toWorld(x, y));
  }
  return { rim, fill };
}

function buildCloud(count) {
  const { rim, fill } = samplePath(SHIELD, count, 0.26);
  const HALO = Math.round(260 * (count / 6000));
  const n = rim.length + fill.length + HALO;
  const pos = new Float32Array(n * 3), size = new Float32Array(n), soft = new Float32Array(n);
  const col = new Float32Array(n * 3), rnd = new Float32Array(n * 4), jit = new Float32Array(n);
  const DEPTH = 0.75;
  const tmp = new THREE.Color();
  let k = 0;
  const put = (x, y, z, s, so, c) => {
    pos.set([x, y, z], k * 3); size[k] = s; soft[k] = so; col.set([c.r, c.g, c.b], k * 3);
    rnd.set([Math.random(), Math.random(), Math.random(), Math.random()], k * 4); jit[k] = rand(0.92, 1.08); k++;
  };
  for (const [x, y] of rim) {
    const z = (Math.random() < 0.5 ? -1 : 1) * DEPTH * rand(0.85, 1);
    put(x, y, z, rand(0.075, 0.13), 0.08, z > 0 ? PALETTE.pale : PALETTE.accent);
  }
  for (const [x, y] of fill) {
    const z = rand(-DEPTH, DEPTH);
    const r = Math.random();
    const [s, so] = r < 0.7 ? [rand(0.08, 0.135), 0.1] : r < 0.95 ? [rand(0.16, 0.25), 0.45] : [rand(0.32, 0.58), 1.0];
    const front = clamp01((z + DEPTH) / (2 * DEPTH));
    tmp.copy(PALETTE.deep).lerp(PALETTE.accent, front).lerp(PALETTE.pale, Math.max(0, front - 0.6));
    put(x, y, z, s, so, Math.random() < 0.015 ? PALETTE.white : tmp);
  }
  for (let i = 0; i < HALO; i++) {
    const a = Math.random() * Math.PI * 2, rr = RADIUS * rand(1.15, 1.9);
    const dim = rand(0.55, 0.9);
    tmp.copy(PALETTE.accent).multiplyScalar(dim);
    put(Math.cos(a) * rr, Math.sin(a) * rr * 1.05, rand(-1, 1) * 0.38 * RADIUS, rand(0.08, 0.2), 0.6, tmp);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aSoft', new THREE.BufferAttribute(soft, 1));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
  return { geometry: g, base: pos.slice(), jitter: jit, count: n };
}

function buildStars(count, rMin, rMax, sz, accentShare) {
  const pos = new Float32Array(count * 3), size = new Float32Array(count), soft = new Float32Array(count);
  const col = new Float32Array(count * 3), rnd = new Float32Array(count * 4);
  const cA = new THREE.Color('#dddddd'), cB = new THREE.Color('#2ee6a0'), cC = new THREE.Color('#888888');
  for (let i = 0; i < count; i++) {
    const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = rand(rMin, rMax);
    const s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(th) * s * r, u * r, -Math.abs(Math.sin(th) * s * r) * 0.6 - 4], i * 3);
    size[i] = sz * rand(0.6, 1.2); soft[i] = 0.3;
    const c = Math.random() < accentShare ? cB : Math.random() < 0.5 ? cA : cC;
    col.set([c.r, c.g, c.b], i * 3);
    rnd.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aSoft', new THREE.BufferAttribute(soft, 1));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
  return g;
}

function makeMaterial(shared) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: shared.uTime, uScale: shared.uScale, uMinPx: shared.uMinPx, uMotion: shared.uMotion,
      uLife: { value: 1 }, uSizeMul: { value: 1 }, uOpacity: { value: 0.95 },
      uCalmOn: { value: 0 }, uCalm0: { value: new THREE.Vector4(99, 99, 0, 0) }, uCalm1: { value: new THREE.Vector4(99, 99, 0, 0) },
    },
  });
}

function svgFallback(host) {
  host.innerHTML = `<svg class="pf-fallback" viewBox="0 0 24 24" aria-hidden="true"><defs><radialGradient id="pfg"><stop offset="0" stop-color="#9ff5d4"/><stop offset=".45" stop-color="#2ee6a0"/><stop offset=".8" stop-color="#14805a"/><stop offset="1" stop-color="#0c4632"/></radialGradient></defs><path d="${SHIELD}" fill="url(#pfg)" fill-rule="evenodd" fill-opacity=".25" stroke="#9ff5d4" stroke-width=".12"/></svg>`;
}

export function createField(host, { reducedMotion = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    svgFallback(host);
    return null;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);

  const mobile = window.innerWidth < 768;
  const COUNT = mobile ? 3600 : 6000;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  camera.position.z = 16;

  const shared = { uTime: { value: 0 }, uScale: { value: 400 }, uMinPx: { value: 1.4 }, uMotion: { value: reducedMotion ? 0 : 1 } };
  const cloud = buildCloud(COUNT);
  const material = makeMaterial(shared);
  const points = new THREE.Points(cloud.geometry, material);
  points.frustumCulled = false;
  const group = new THREE.Group();
  group.add(points);
  scene.add(group);

  const starMat = makeMaterial(shared);
  starMat.uniforms.uOpacity.value = 0.7;
  const starsA = new THREE.Points(buildStars(mobile ? 540 : 900, 30, 90, 0.5, 0.06), starMat);
  const starsB = new THREE.Points(buildStars(mobile ? 420 : 700, 25, 80, 0.32, 0.1), starMat);
  starsA.frustumCulled = starsB.frustumCulled = false;
  scene.add(starsA, starsB);

  // Estado
  const offsets = new Float32Array(cloud.base.length);
  const posAttr = cloud.geometry.getAttribute('position');
  const pointer = { x: 0, y: 0, live: false };
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let intro = reducedMotion ? 1 : 0;
  let introStarted = reducedMotion, introT0 = 0;
  let scroll = 0, fade = 1, layout = { x: 0, y: 0, s: 1 };
  let energy = 0, solving = false, running = false, raf = 0, last = 0, startT = 0;
  let fpsAcc = 0, fpsN = 0, fps = 0;
  const holeR = 0.17 * RADIUS * 1.05 * 1.2;
  const tmpV = new THREE.Vector3();
  const mvInv = new THREE.Matrix4();
  const m3 = new THREE.Matrix3();

  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    shared.uScale.value = renderer.getDrawingBufferSize(new THREE.Vector2()).y * 0.5;
    shared.uMinPx.value = 1.4 * Math.min(window.devicePixelRatio || 1, 2);
    const wide = w / h > 1.15;
    layout = wide ? { x: Math.min(5.2, camera.aspect * 3.1), y: -0.2, s: 1 } : { x: 0, y: 2.6, s: 0.6 };
  }

  function setCalmTargets(els) {
    const W = host.clientWidth || 1, H = host.clientHeight || 1;
    const rects = els.filter(Boolean).slice(0, 2).map((el) => {
      const r = el.getBoundingClientRect();
      return new THREE.Vector4(((r.left + r.width / 2) / W) * 2 - 1, -(((r.top + r.height / 2) / H) * 2 - 1), r.width / W, r.height / H);
    });
    material.uniforms.uCalm0.value.copy(rects[0] || new THREE.Vector4(99, 99, 0, 0));
    material.uniforms.uCalm1.value.copy(rects[1] || new THREE.Vector4(99, 99, 0, 0));
  }

  // Agujero de cursor: distancia perpendicular al eje de vista, muelle asimétrico.
  function solveCursor(active) {
    const base = cloud.base, n = cloud.count;
    if (!active && !solving) return;
    group.updateMatrixWorld();
    const mv = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, points.matrixWorld);
    mvInv.copy(mv).invert();
    m3.setFromMatrix4(mvInv);
    const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tanX = tanY * camera.aspect;
    const R2 = holeR * holeR;
    const e = mv.elements;
    energy = 0;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      const bx = base[j], by = base[j + 1], bz = base[j + 2];
      let tx = 0, ty = 0, tz = 0, inside = false;
      if (active) {
        const cx = e[0] * bx + e[4] * by + e[8] * bz + e[12];
        const cy = e[1] * bx + e[5] * by + e[9] * bz + e[13];
        const cz = e[2] * bx + e[6] * by + e[10] * bz + e[14];
        const dz = -cz;
        const dx = cx - pointer.x * tanX * dz, dy = cy - pointer.y * tanY * dz;
        const d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          inside = true;
          const d = Math.sqrt(d2) || 1e-4;
          const ang = d2 < 1e-6 ? cloud.jitter[i] * 40 : 0;
          const ux = d2 < 1e-6 ? Math.cos(ang) : dx / d, uy = d2 < 1e-6 ? Math.sin(ang) : dy / d;
          const rr = holeR * cloud.jitter[i];
          tmpV.set(ux * rr - dx, uy * rr - dy, 0).applyMatrix3(m3);
          tx = tmpV.x; ty = tmpV.y; tz = tmpV.z;
        }
      }
      const k = inside ? 0.22 : 0.055;
      offsets[j] += (tx - offsets[j]) * k;
      offsets[j + 1] += (ty - offsets[j + 1]) * k;
      offsets[j + 2] += (tz - offsets[j + 2]) * k;
      energy += Math.abs(offsets[j]) + Math.abs(offsets[j + 1]) + Math.abs(offsets[j + 2]);
      posAttr.array[j] = bx + offsets[j];
      posAttr.array[j + 1] = by + offsets[j + 1];
      posAttr.array[j + 2] = bz + offsets[j + 2];
    }
    energy /= n;
    if (!active && energy < 0.002) {
      offsets.fill(0);
      posAttr.array.set(base);
      solving = false;
    } else solving = true;
    posAttr.needsUpdate = true;
  }

  function step(now) {
    const t = now / 1000;
    const dt = Math.min(0.1, last ? t - last : 0.016);
    last = t;
    if (!startT) startT = t;
    shared.uTime.value = reducedMotion ? 4 : t - startT;
    const time = shared.uTime.value;

    if (introStarted && intro < 1) {
      if (!introT0) introT0 = now;
      intro = Math.min(1, (now - introT0) / 2600);
    }
    const p = smooth(intro);
    // dolly en espacio logarítmico 106 → 16
    const far = 106, near = 16;
    const distance = far * Math.pow(near / far, 0.7 * p + 0.3 * smooth(p));
    const s = scroll;
    group.position.set(layout.x * (1 - s * 0.35), layout.y + s * 0.8, 16 - distance - s * 6);
    group.scale.setScalar(layout.s);
    group.rotation.x = 0.12 + Math.sin(time * 0.09) * 0.07 + pointer.y * 0.08 * (fine ? 1 : 0);
    group.rotation.y = Math.sin(time * 0.16) * 0.38 * (reducedMotion ? 0 : 1) + (1 - p) * Math.PI * 1.15 + smooth(s) * Math.PI * 2 + pointer.x * 0.15 * (fine ? 1 : 0);
    material.uniforms.uLife.value = 0.18 + 0.82 * smooth(clamp01((p - 0.05) / 0.7));
    material.uniforms.uCalmOn.value = 1 - clamp01((s - 0.2) / 0.4);

    starsA.rotation.y = time * 0.004; starsB.rotation.y = -time * 0.006;
    starsA.rotation.x = starsB.rotation.x = pointer.y * 0.03;

    if (!fine && !reducedMotion) { pointer.x = Math.sin(time * 0.31) * 0.4; pointer.y = Math.sin(time * 0.23) * 0.3; }
    const holeOn = !reducedMotion && fine && pointer.live && p >= 0.98 && fade > 0.5 && Math.abs(pointer.x) <= 1;
    solveCursor(holeOn);

    renderer.render(scene, camera);
    if (dt > 0) { fpsAcc += dt; fpsN++; if (fpsAcc > 0.25) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; } }
  }

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    step(now);
  }

  const api = {
    scene, camera, renderer, group, material,
    get webgl() { return true; },
    get stats() { return { fps, particles: cloud.count, energy, displaced: solving }; },
    resize, setCalmTargets, step,
    startIntro() { introStarted = true; },
    setScroll(v) { scroll = clamp01(v); },
    setFade(v) { fade = clamp01(v); },
    setPointer(x, y) { pointer.x = x; pointer.y = y; pointer.live = true; },
    leavePointer() { pointer.live = false; },
    start() { if (running || reducedMotion) return; running = true; last = 0; raf = requestAnimationFrame(loop); },
    stop() { running = false; cancelAnimationFrame(raf); },
    get running() { return running; },
    renderOnce() { step(performance.now()); },
    destroy() { api.stop(); renderer.dispose(); host.innerHTML = ''; },
  };

  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); api.stop(); svgFallback(host); });
  resize();
  return api;
}
