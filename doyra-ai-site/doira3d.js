// Doyra AI: a 3D doira you can turn and play.
// Built from simple shapes in three.js (vendor/three, MIT licence), no model file.
// Drag to turn it. Tap the middle of the skin for a bum, near the edge for a bak.
// The sounds are the real recordings in sounds/, played through script.js.

import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';

const slot = document.getElementById('doira3d');
const stage = slot && slot.querySelector('.doira3d__stage');
if (stage && hasWebGL()) start();

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

function start() {
  // ---------- sizes, in centimetres ----------
  const R = 22.5;        // outer radius of the frame
  const T = 0.9;         // thickness of the wooden wall
  const RI = R - T;      // inner radius
  const D = 6;           // depth of the frame
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- renderer, scene, camera ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.className = 'doira3d__canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A 3D model of a doira. Drag to turn it, tap the skin to play.');
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(30, 0.8, 1, 1000);
  camera.position.set(0, 8, 130);

  scene.add(new THREE.HemisphereLight(0xfff3dc, 0x3a2a1a, 0.7));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4);
  key.position.set(-40, 55, 70);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9db8ff, 1.1);
  rim.position.set(45, -10, -60);
  scene.add(rim);

  // ---------- textures, drawn on canvases ----------
  const aniso = renderer.capabilities.getMaxAnisotropy();
  function tex(c, repeatU = 1) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.x = repeatU;
    return t;
  }
  function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

  function woodCanvas(w, h, light, seed, inlay) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const r = rnd(seed);
    g.fillStyle = light ? '#8a5a35' : '#5e3820';
    g.fillRect(0, 0, w, h);
    // grain runs around the frame, so along the width
    for (let i = 0; i < 260; i++) {
      const y = r() * h, a = 0.04 + r() * 0.1;
      g.strokeStyle = r() < 0.5 ? `rgba(30,14,6,${a})` : `rgba(190,130,80,${a * 0.8})`;
      g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / (60 + r() * 90) + i) * (1 + r() * 3));
      g.stroke();
    }
    if (inlay) {
      // a band of bone diamonds and lapis dots between two brass lines
      const mid = h / 2, bh = h * 0.34, n = 18, step = w / n;
      g.fillStyle = '#3b2213'; g.fillRect(0, mid - bh / 2, w, bh);
      g.fillStyle = '#c9a052';
      g.fillRect(0, mid - bh / 2 - 3, w, 3); g.fillRect(0, mid + bh / 2, w, 3);
      for (let i = 0; i < n; i++) {
        const cx = step * (i + 0.5), s = bh * 0.42;
        g.fillStyle = '#efe4cc';
        g.beginPath(); g.moveTo(cx, mid - s); g.lineTo(cx + s * 0.9, mid); g.lineTo(cx, mid + s); g.lineTo(cx - s * 0.9, mid); g.closePath(); g.fill();
        g.fillStyle = '#1f4aa8';
        g.beginPath(); g.arc(cx, mid, s * 0.28, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#e0a93b';
        g.beginPath(); g.arc(cx + step / 2, mid, s * 0.16, 0, Math.PI * 2); g.fill();
      }
    }
    return c;
  }

  function skinCanvas(size) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    const r = rnd(7), h = size / 2;
    const grad = g.createRadialGradient(h, h, 0, h, h, h);
    grad.addColorStop(0, '#f1e1bd'); grad.addColorStop(0.62, '#e8d2a4');
    grad.addColorStop(0.86, '#d9bb86'); grad.addColorStop(0.93, '#b98f58'); grad.addColorStop(1, '#a37a47');
    g.fillStyle = grad; g.fillRect(0, 0, size, size);
    // fibres of the skin
    for (let i = 0; i < 2600; i++) {
      const x = r() * size, y = r() * size, l = 4 + r() * 22, a = r() * Math.PI;
      g.strokeStyle = r() < 0.5 ? 'rgba(120,85,40,0.05)' : 'rgba(255,248,230,0.07)';
      g.lineWidth = 0.6 + r();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    // darker marks near the edge, where the fingers strike
    for (let i = 0; i < 70; i++) {
      const ang = -0.6 + r() * 1.5, rr = h * (0.72 + r() * 0.14);
      const x = h + Math.cos(ang) * rr, y = h + Math.sin(ang) * rr, s = 6 + r() * 26;
      const sg = g.createRadialGradient(x, y, 0, x, y, s);
      sg.addColorStop(0, 'rgba(140,100,55,0.10)'); sg.addColorStop(1, 'rgba(140,100,55,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
    }
    return c;
  }

  // ---------- the drum ----------
  const drum = new THREE.Group();
  drum.rotation.set(0.18, -0.62, 0);
  scene.add(drum);

  const woodOuter = new THREE.MeshStandardMaterial({ map: tex(woodCanvas(2048, 192, false, 3, true), 1), roughness: 0.55, metalness: 0 });
  const woodInner = new THREE.MeshStandardMaterial({ map: tex(woodCanvas(2048, 192, true, 11, false), 2), roughness: 0.7, side: THREE.BackSide });
  const woodPlain = new THREE.MeshStandardMaterial({ color: 0x5e3820, roughness: 0.6 });

  const outer = new THREE.Mesh(new THREE.CylinderGeometry(R, R, D, 160, 1, true), woodOuter);
  outer.rotation.x = Math.PI / 2;
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(RI, RI, D, 160, 1, true), woodInner);
  inner.rotation.x = Math.PI / 2;
  const backLip = new THREE.Mesh(new THREE.RingGeometry(RI, R, 160, 1), woodPlain);
  backLip.position.z = -D / 2; backLip.rotation.y = Math.PI;
  const edgeOut = new THREE.Mesh(new THREE.TorusGeometry(R - 0.3, 0.32, 10, 160), woodPlain);
  edgeOut.position.z = -D / 2 + 0.05;
  const edgeIn = new THREE.Mesh(new THREE.TorusGeometry(RI + 0.3, 0.32, 10, 160), woodPlain);
  edgeIn.position.z = -D / 2 + 0.05;
  drum.add(outer, inner, backLip, edgeOut, edgeIn);

  // skin: a disc with enough vertices to ripple when struck
  const skinGeo = new THREE.RingGeometry(0.001, R + 0.05, 144, 36);
  const skinMat = new THREE.MeshStandardMaterial({ map: tex(skinCanvas(1024)), roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  const skin = new THREE.Mesh(skinGeo, skinMat);
  skin.position.z = D / 2 + 0.02;
  const wrap = new THREE.Mesh(new THREE.TorusGeometry(R - 0.05, 0.42, 12, 180),
    new THREE.MeshStandardMaterial({ color: 0xa37a47, roughness: 0.8 }));
  wrap.position.z = D / 2 - 0.15;
  drum.add(skin, wrap);
  const basePos = skinGeo.attributes.position.array.slice();

  // rings: hooks on the inner wall, each holding a few small iron rings
  const HOOKS = 18, PER = 4, N = HOOKS * PER;
  const zAxis = new THREE.Vector3(0, 0, 1);
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9a27a, metalness: 0.92, roughness: 0.32 });
  const hookGeo = new THREE.TorusGeometry(0.75, 0.15, 8, 16, Math.PI);
  const ringGeo = new THREE.TorusGeometry(1.5, 0.13, 8, 32);
  const rings = new THREE.InstancedMesh(ringGeo, metal, N);
  const ringState = [];
  const r = rnd(29);
  for (let h = 0; h < HOOKS; h++) {
    const a = (h / HOOKS) * Math.PI * 2 + 0.1;
    const radial = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    const tangent = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0);
    const hook = new THREE.Mesh(hookGeo, metal);
    // half-ring staple: its arc spans the drum axis and sticks out of the wall
    hook.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(zAxis, radial.clone().negate(), tangent.clone().negate()));
    hook.position.copy(radial.clone().multiplyScalar(RI + 0.05)).setZ(-0.8);
    drum.add(hook);
    for (let k = 0; k < PER; k++) {
      ringState.push({
        a, radial, tangent,
        base: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(radial, zAxis, tangent.clone().negate())),
        z: -0.8 + (k - (PER - 1) / 2) * 0.45,
        tilt: (r() - 0.5) * 1.1,
        spin: (r() - 0.5) * 0.8,
        swing: 0, vel: 0,
      });
    }
  }
  drum.add(rings);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  function placeRings() {
    ringState.forEach((s, i) => {
      const pos = s.radial.clone().multiplyScalar(RI - 1.35).setZ(s.z);
      // ring plane holds the radial direction and the drum axis; it flaps on the hook
      e.set(s.tilt + s.swing, s.spin, 0);
      q.copy(s.base).multiply(qTmp.setFromEuler(e));
      m4.compose(pos, q, one);
      rings.setMatrixAt(i, m4);
    });
    rings.instanceMatrix.needsUpdate = true;
  }
  placeRings();

  // ---------- controls ----------
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 2.5, 0);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.8;
  controls.autoRotate = !reduced;
  controls.autoRotateSpeed = 1.4;
  let idleTimer = 0;
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
    clearTimeout(idleTimer);
    slot.classList.add('is-used');
    canvas.classList.add('is-grabbing');
  });
  controls.addEventListener('end', () => {
    canvas.classList.remove('is-grabbing');
    if (!reduced) idleTimer = setTimeout(() => { controls.autoRotate = true; }, 5000);
  });

  // ---------- striking ----------
  const readout = slot.querySelector('.doira3d__readout');
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  let strike = null; // { t0, kind, x, y }
  canvas.addEventListener('pointerdown', (ev) => { down = { x: ev.clientX, y: ev.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (ev) => {
    if (!down) return;
    const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
    const quick = performance.now() - down.t < 450;
    down = null;
    if (moved > 6 || !quick) return;
    const rect = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hitSkin = ray.intersectObject(skin, false)[0];
    if (!hitSkin) return;
    const p = skin.worldToLocal(hitSkin.point.clone());
    const rr = Math.hypot(p.x, p.y) / R;
    const kind = rr < 0.62 ? 'bum' : 'bak';
    play(kind, p.x, p.y);
    slot.classList.add('is-used');
  });

  function play(kind, x = 0, y = 0) {
    strike = { t0: performance.now() / 1000, kind, x, y };
    ringState.forEach((s) => { s.vel += (kind === 'bak' ? 3.2 : 2.0) * (0.6 + Math.random() * 0.8) * (Math.random() < 0.5 ? -1 : 1); });
    if (readout) readout.textContent = kind === 'bum' ? 'bum · deep, in the middle' : 'bak · sharp, near the edge';
    if (typeof window.doyraHit === 'function') window.doyraHit(kind === 'bum' ? 'bum_main' : 'bak_main');
    wake();
  }

  // ---------- animation ----------
  const posAttr = skinGeo.attributes.position;
  let rippling = false, last = performance.now() / 1000;
  function animateSkin(t) {
    if (!strike) return false;
    const age = t - strike.t0;
    const arr = posAttr.array;
    if (age > 0.9) {
      arr.set(basePos); posAttr.needsUpdate = true; skinGeo.computeVertexNormals();
      strike = null; return false;
    }
    const bum = strike.kind === 'bum';
    const amp = (bum ? 0.9 : 0.45) * Math.exp(-age / (bum ? 0.16 : 0.07));
    const w = (bum ? 2 * Math.PI * 9 : 2 * Math.PI * 16) * age;
    for (let i = 0; i < arr.length; i += 3) {
      const x = basePos[i], y = basePos[i + 1];
      const rr = Math.min(1, Math.hypot(x, y) / R);
      let z = Math.cos(rr * Math.PI / 2) * Math.sin(w);                       // whole skin moves
      if (!bum) {
        const d2 = (x - strike.x) ** 2 + (y - strike.y) ** 2;
        z = z * 0.35 + Math.exp(-d2 / 30) * Math.cos(w * 1.3) * (1 - rr * 0.6); // a dent where the finger lands
      }
      arr[i + 2] = -amp * z;
    }
    posAttr.needsUpdate = true;
    skinGeo.computeVertexNormals();
    return true;
  }
  function animateRings(dt) {
    let moving = false;
    for (const s of ringState) {
      const acc = -90 * s.swing - 7 * s.vel;
      s.vel += acc * dt; s.swing += s.vel * dt;
      if (Math.abs(s.swing) > 0.002 || Math.abs(s.vel) > 0.01) moving = true;
      else { s.swing = 0; s.vel = 0; }
    }
    placeRings();
    return moving;
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole drum in view whatever the shape of the box
    const fitH = 62 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const fitW = fitH / Math.min(1, camera.aspect);
    camera.position.setLength(Math.max(fitH, fitW));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => { resize(); wake(); }).observe(stage);
  resize();

  let visible = false, running = false;
  function frame() {
    const t = performance.now() / 1000, dt = Math.min(0.05, t - last); last = t;
    const a = controls.update();
    rippling = animateSkin(t);
    const ringing = animateRings(dt);
    renderer.render(scene, camera);
    if (!visible || document.hidden || (!controls.autoRotate && !a && !rippling && !ringing && !down)) {
      running = false; renderer.setAnimationLoop(null);
    }
  }
  function wake() {
    if (running || !visible) return;
    running = true; last = performance.now() / 1000;
    renderer.setAnimationLoop(frame);
  }
  controls.addEventListener('change', wake);
  canvas.addEventListener('pointermove', () => { if (down) wake(); });
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }, { rootMargin: '100px' }).observe(stage);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  renderer.render(scene, camera);
  slot.classList.add('is-live');
}
