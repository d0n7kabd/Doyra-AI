// Doyra AI: future work, a robotic doira player (a simulation, nothing is built yet).
// Two robot arms hold and play a doira. The plan of strokes and times comes from the model,
// the arms play it, and a microphone + the Level 1 classifier listen to every stroke and
// adjust the force of the next one (the paper's "let the robot listen to itself").
// three.js is vendored in vendor/three (MIT licence).

import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';

const stage = document.getElementById('robot-stage');
if (stage && hasWebGL()) {
  // build only when the section comes near the screen
  const io = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) { io.disconnect(); start(); }
  }, { rootMargin: '600px' });
  io.observe(stage);
}

function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch (e) { return false; }
}

function start() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui = {
    root: document.getElementById('robot'),
    plan: document.getElementById('robot-plan'),
    heard: document.getElementById('robot-heard'),
    err: document.getElementById('robot-err'),
    force: document.getElementById('robot-force'),
    sound: document.getElementById('robot-sound'),
    usul: document.getElementById('robot-usul'),
  };

  // ------------------------------------------------------------------ renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'robot-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A simulation of two robot arms holding a doira and playing it, with a microphone listening to every stroke.');
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;

  const camera = new THREE.PerspectiveCamera(32, 1.6, 1, 2000);
  camera.position.set(64, 24, 98);

  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1408, 0.55));
  const key = new THREE.DirectionalLight(0xffe7c2, 2.6);
  key.position.set(-50, 90, 80);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 10, far: 300 });
  key.shadow.bias = -0.0004;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fa6ff, 1.4);
  rim.position.set(70, 20, -90);
  scene.add(rim);
  const warm = new THREE.PointLight(0xe0a93b, 300, 140, 2);
  warm.position.set(0, -30, 40);
  scene.add(warm);

  // ------------------------------------------------------------------ materials
  const M = {
    shell: new THREE.MeshPhysicalMaterial({ color: 0xece5d6, roughness: 0.38, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.22 }),
    shellDark: new THREE.MeshPhysicalMaterial({ color: 0x1c2438, roughness: 0.42, metalness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x2b303b, roughness: 0.42, metalness: 0.75 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xa9b0bb, roughness: 0.25, metalness: 1 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9a53b, roughness: 0.28, metalness: 1 }),
    pad: new THREE.MeshStandardMaterial({ color: 0x3b2f2a, roughness: 0.95 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.6, metalness: 0.2 }),
    led: new THREE.MeshBasicMaterial({ color: 0x2fb7b0 }),
    ledGold: new THREE.MeshBasicMaterial({ color: 0xf2cf7c }),
  };
  const shadowAll = (o) => o.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });

  // ------------------------------------------------------------------ rig (everything lives in rig space, in cm)
  const rig = new THREE.Group();
  rig.rotation.y = -0.08;
  scene.add(rig);

  // ------------------------------------------------------------------ the doira
  const R = 22.5, T = 0.9, RI = R - T, D = 6;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const rnd = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
  const tex = (c, rep = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = THREE.RepeatWrapping; t.repeat.x = rep; return t; };
  function woodCanvas(light, seed, inlay) {
    const w = 2048, h = 192, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), r = rnd(seed);
    g.fillStyle = light ? '#8a5a35' : '#5e3820'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const y = r() * h, a = 0.04 + r() * 0.1;
      g.strokeStyle = r() < 0.5 ? `rgba(30,14,6,${a})` : `rgba(190,130,80,${a * 0.8})`; g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / (60 + r() * 90) + i) * (1 + r() * 3)); g.stroke();
    }
    if (inlay) {
      const mid = h / 2, bh = h * 0.34, n = 18, step = w / n;
      g.fillStyle = '#3b2213'; g.fillRect(0, mid - bh / 2, w, bh);
      g.fillStyle = '#c9a052'; g.fillRect(0, mid - bh / 2 - 3, w, 3); g.fillRect(0, mid + bh / 2, w, 3);
      for (let i = 0; i < n; i++) {
        const cx = step * (i + 0.5), s = bh * 0.42;
        g.fillStyle = '#efe4cc'; g.beginPath(); g.moveTo(cx, mid - s); g.lineTo(cx + s * 0.9, mid); g.lineTo(cx, mid + s); g.lineTo(cx - s * 0.9, mid); g.closePath(); g.fill();
        g.fillStyle = '#1f4aa8'; g.beginPath(); g.arc(cx, mid, s * 0.28, 0, 7); g.fill();
        g.fillStyle = '#e0a93b'; g.beginPath(); g.arc(cx + step / 2, mid, s * 0.16, 0, 7); g.fill();
      }
    }
    return c;
  }
  function skinCanvas() {
    const size = 1024, c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), r = rnd(7), h = size / 2;
    const gr = g.createRadialGradient(h, h, 0, h, h, h);
    [[0, '#f1e1bd'], [0.62, '#e8d2a4'], [0.86, '#d9bb86'], [0.93, '#b98f58'], [1, '#a37a47']].forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    for (let i = 0; i < 2600; i++) {
      const x = r() * size, y = r() * size, l = 4 + r() * 22, a = r() * Math.PI;
      g.strokeStyle = r() < 0.5 ? 'rgba(120,85,40,0.05)' : 'rgba(255,248,230,0.07)'; g.lineWidth = 0.6 + r();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    return c;
  }
  const drum = new THREE.Group();
  rig.add(drum);
  {
    const woodOuter = new THREE.MeshStandardMaterial({ map: tex(woodCanvas(false, 3, true)), roughness: 0.55 });
    const woodInner = new THREE.MeshStandardMaterial({ map: tex(woodCanvas(true, 11, false), 2), roughness: 0.7, side: THREE.BackSide });
    const woodPlain = new THREE.MeshStandardMaterial({ color: 0x5e3820, roughness: 0.6 });
    const add = (geo, mat, f) => { const m = new THREE.Mesh(geo, mat); f && f(m); drum.add(m); return m; };
    add(new THREE.CylinderGeometry(R, R, D, 160, 1, true), woodOuter, (m) => { m.rotation.x = Math.PI / 2; });
    add(new THREE.CylinderGeometry(RI, RI, D, 160, 1, true), woodInner, (m) => { m.rotation.x = Math.PI / 2; });
    add(new THREE.RingGeometry(RI, R, 160, 1), woodPlain, (m) => { m.position.z = -D / 2; m.rotation.y = Math.PI; });
    add(new THREE.TorusGeometry(R - 0.3, 0.32, 10, 160), woodPlain, (m) => { m.position.z = -D / 2 + 0.05; });
    add(new THREE.TorusGeometry(RI + 0.3, 0.32, 10, 160), woodPlain, (m) => { m.position.z = -D / 2 + 0.05; });
    add(new THREE.TorusGeometry(R - 0.05, 0.42, 12, 180), new THREE.MeshStandardMaterial({ color: 0xa37a47, roughness: 0.8 }), (m) => { m.position.z = D / 2 - 0.15; });
  }
  const skinGeo = new THREE.RingGeometry(0.001, R + 0.05, 144, 36);
  const skin = new THREE.Mesh(skinGeo, new THREE.MeshStandardMaterial({ map: tex(skinCanvas()), roughness: 0.82, side: THREE.DoubleSide }));
  skin.position.z = D / 2 + 0.02;
  drum.add(skin);
  const basePos = skinGeo.attributes.position.array.slice();
  // rings inside the frame
  const ringState = [];
  const ringMesh = new THREE.InstancedMesh(new THREE.TorusGeometry(1.5, 0.13, 8, 32), new THREE.MeshStandardMaterial({ color: 0xb9a27a, metalness: 0.92, roughness: 0.32 }), 72);
  {
    const z = new THREE.Vector3(0, 0, 1), r = rnd(29);
    for (let h = 0; h < 18; h++) {
      const a = (h / 18) * Math.PI * 2 + 0.1, radial = new THREE.Vector3(Math.cos(a), Math.sin(a), 0), tangent = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0);
      for (let k = 0; k < 4; k++) ringState.push({ radial, base: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(radial, z, tangent.clone().negate())), z: -0.8 + (k - 1.5) * 0.45, tilt: (r() - 0.5) * 1.1, spin: (r() - 0.5) * 0.8, swing: 0, vel: 0 });
    }
  }
  drum.add(ringMesh);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), qT = new THREE.Quaternion(), eu = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
  function placeRings() {
    ringState.forEach((s, i) => {
      eu.set(s.tilt + s.swing, s.spin, 0); q4.copy(s.base).multiply(qT.setFromEuler(eu));
      m4.compose(s.radial.clone().multiplyScalar(RI - 1.35).setZ(s.z), q4, ONE); ringMesh.setMatrixAt(i, m4);
    });
    ringMesh.instanceMatrix.needsUpdate = true;
  }
  placeRings();
  shadowAll(drum);
  skin.receiveShadow = true;

  // ------------------------------------------------------------------ robot body: floor, pedestal, shoulder bar
  const FLOOR = -62;
  {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    const gr = g.createRadialGradient(256, 256, 0, 256, 256, 256); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(70, 96), new THREE.MeshStandardMaterial({ color: 0x0f1a38, roughness: 0.5, metalness: 0.4, transparent: true, alphaMap: new THREE.CanvasTexture(c) }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = true; scene.add(floor);
    // girih-like ring of light on the floor
    const ring = new THREE.Mesh(new THREE.RingGeometry(38, 38.6, 128), new THREE.MeshBasicMaterial({ color: 0xe0a93b, transparent: true, opacity: 0.35 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = FLOOR + 0.05; scene.add(ring);
  }
  const body = new THREE.Group(); rig.add(body);
  const BODY_Z = -24;
  {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(15, 17, 5, 64), M.shellDark); base.position.set(0, FLOOR + 2.5, BODY_Z); body.add(base);
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.35, 8, 96), M.gold); baseRing.rotation.x = Math.PI / 2; baseRing.position.set(0, FLOOR + 5, BODY_Z); body.add(baseRing);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 7, 40, 48), M.shell); col.position.set(0, FLOOR + 25, BODY_Z); body.add(col);
    for (const y of [FLOOR + 12, FLOOR + 30]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.6, 1.4, 48), M.graphite); band.position.set(0, y, BODY_Z); body.add(band); }
    // chest: a rounded housing with a status panel
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(8, 10, 8, 32), M.shell); chest.rotation.z = Math.PI / 2; chest.position.set(0, -14, BODY_Z); chest.scale.set(1, 1, 0.8); body.add(chest);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 1), M.shellDark); panel.position.set(0, -13, BODY_Z + 6.2); body.add(panel);
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.3), i < 4 ? M.led : M.ledGold); l.position.set(-4 + i * 1.6, -13, BODY_Z + 6.8); l.name = 'led' + i; body.add(l); }
    // shoulder bar
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 46, 32), M.graphite); bar.rotation.z = Math.PI / 2; bar.position.set(0, -12, BODY_Z); body.add(bar);
    // "head": the microphone module that listens to the drum
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 7, 24), M.graphite); neck.position.set(0, -2.5, BODY_Z); body.add(neck);
  }
  shadowAll(body);

  // microphone on its own arm, pointing at the skin
  const mic = new THREE.Group(); rig.add(mic);
  const micRing = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.28, 12, 48), new THREE.MeshBasicMaterial({ color: 0x2fb7b0 }));
  {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 34, 16), M.steel); stand.position.set(48, FLOOR + 17, 20); mic.add(stand);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, 1.2, 48), M.graphite); foot.position.set(48, FLOOR + 0.6, 20); mic.add(foot);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 16, 16), M.steel); boom.position.set(43, FLOOR + 37, 20); boom.rotation.z = Math.PI / 2.6; mic.add(boom);
    const capsule = new THREE.Mesh(new THREE.CapsuleGeometry(1.9, 4.5, 8, 24), M.graphite);
    capsule.position.set(37, FLOOR + 41, 21); capsule.lookAt(4, -6, 6); capsule.rotateX(Math.PI / 2); mic.add(capsule);
    const grille = new THREE.Mesh(new THREE.SphereGeometry(2.05, 24, 16), new THREE.MeshStandardMaterial({ color: 0x8d949f, metalness: 0.9, roughness: 0.5, wireframe: true }));
    grille.position.copy(capsule.position).add(new THREE.Vector3(-1.4, 1.6, -1.1)); mic.add(grille);
    micRing.position.copy(capsule.position).add(new THREE.Vector3(0.4, -0.5, 0.3)); micRing.lookAt(0, 0, 0); mic.add(micRing);
  }
  shadowAll(mic);

  // ------------------------------------------------------------------ arms
  const Y = new THREE.Vector3(0, 1, 0);
  function limb(len, r0, r1, mat = M.shell) {
    // a tapered shell along +Y, with seams, a gold band and a cable running beside it
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 32, 1), mat); core.position.y = len / 2; g.add(core);
    for (const f of [0.22, 0.78]) { const s = new THREE.Mesh(new THREE.TorusGeometry(r0 + (r1 - r0) * f + 0.02, 0.09, 6, 40), M.graphite); s.rotation.x = Math.PI / 2; s.position.y = len * f; g.add(s); }
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.98 + 0.06, r0 * 0.98 + 0.06, 0.6, 32), M.gold); band.position.y = len * 0.5; g.add(band);
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(r0 + 0.5, 0.5, 0), new THREE.Vector3(r0 + 1.0, len * 0.35, 0.4), new THREE.Vector3((r0 + r1) / 2 + 1.0, len * 0.7, -0.3), new THREE.Vector3(r1 + 0.5, len - 0.5, 0)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(path, 24, 0.28, 8, false), M.cable));
    return g;
  }
  function jointMesh(r, w) {
    const g = new THREE.Group();
    const ax = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 32), M.graphite); ax.rotation.z = Math.PI / 2; g.add(ax);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.4, 32), M.gold); cap.rotation.z = Math.PI / 2; cap.position.x = s * (w / 2 + 0.2); g.add(cap);
      const led = new THREE.Mesh(new THREE.CircleGeometry(r * 0.22, 16), M.led); led.position.x = s * (w / 2 + 0.42); led.rotation.y = s * Math.PI / 2; g.add(led);
    }
    return g;
  }
  // a hand: fingers along +Y, palm toward -Z, back toward +Z
  function makeHand(side, scale = 1) {
    const hand = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(7.4, 6.4, 2.2, 4, 4, 2), M.shell); palm.position.y = 2.6; hand.add(palm);
    const back = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.0, 0.5), M.shellDark); back.position.set(0, 2.8, 1.25); hand.add(back);
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12), M.gold); s.rotation.x = Math.PI / 2; s.position.set(-2.4 + i * 1.6, 4.6, 1.55); hand.add(s); }
    const wrist = new THREE.Mesh(new THREE.SphereGeometry(2.1, 32, 24), M.graphite); hand.add(wrist);
    const fingers = [];
    const xs = [-2.7, -0.9, 0.9, 2.7], lens = [[3.6, 2.6, 2.0], [4.0, 2.9, 2.2], [3.8, 2.7, 2.1], [3.0, 2.2, 1.8]];
    xs.forEach((x, i) => {
      const segs = []; let parent = hand; let y0 = 5.8;
      lens[i].forEach((L, k) => {
        const j = new THREE.Group(); j.position.set(k === 0 ? x * side : 0, k === 0 ? y0 : lens[i][k - 1], 0); parent.add(j);
        const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.5, 20), M.graphite); kn.rotation.z = Math.PI / 2; j.add(kn);
        const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, L - 1.1, 6, 18), k === 2 ? M.shell : M.shell); seg.position.y = L / 2; j.add(seg);
        if (k === 2) { const pad = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), M.pad); pad.position.set(0, L - 0.35, -0.25); pad.scale.set(1, 1.2, 0.8); j.add(pad); }
        segs.push(j); parent = j;
      });
      fingers.push(segs);
    });
    // thumb on the inner side
    const th = new THREE.Group(); th.position.set(-4.2 * side, 2.2, -0.4); th.rotation.z = side * 0.9; hand.add(th);
    const tseg = []; let tp = th;
    [3.0, 2.4].forEach((L, k) => {
      const j = new THREE.Group(); if (k) j.position.y = 3.0; tp.add(j);
      const kn = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), M.graphite); j.add(kn);
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.7, L - 1.2, 6, 18), M.shell); seg.position.y = L / 2; j.add(seg);
      tseg.push(j); tp = j;
    });
    hand.scale.setScalar(scale);
    shadowAll(hand);
    return { group: hand, fingers, thumb: tseg, flex: [0.3, 0.3, 0.3, 0.3], spread: 0, thumbFlex: 0.3, len: 5.8 + 9 };
  }
  function poseHand(h) {
    h.fingers.forEach((segs, i) => {
      const f = h.flex[i];
      segs[0].rotation.set(-f * 0.9, 0, (i - 1.5) * h.spread * 0.16);
      segs[1].rotation.x = -f * 1.2;
      segs[2].rotation.x = -f * 0.9;
    });
    h.thumb[0].rotation.x = -h.thumbFlex * 0.8; h.thumb[1].rotation.x = -h.thumbFlex * 0.9;
  }

  class Arm {
    constructor(shoulder, L1, L2, pole, side, handScale) {
      this.S = shoulder.clone(); this.L1 = L1; this.L2 = L2; this.pole = pole.clone().normalize();
      this.g = new THREE.Group(); rig.add(this.g);
      const sh = new THREE.Group(); sh.position.copy(this.S); this.g.add(sh);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(4.2, 40, 28), M.shell); sh.add(ball);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.35, 10, 64), M.graphite); ring.rotation.y = Math.PI / 2; sh.add(ring);
      const ringG = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.18, 8, 48), M.gold); ringG.position.x = side * 3.0; ringG.rotation.y = Math.PI / 2; sh.add(ringG);
      this.upper = limb(L1, 3.0, 2.4); this.g.add(this.upper);
      this.elbow = jointMesh(2.7, 5.2); this.g.add(this.elbow);
      this.fore = limb(L2, 2.4, 1.8); this.g.add(this.fore);
      this.hand = makeHand(side, handScale); this.g.add(this.hand.group);
      shadowAll(this.g);
      this.E = new THREE.Vector3(); this.W = new THREE.Vector3();
    }
    // wrist at W, fingers along fdir, back of the hand toward bdir
    solve(W, fdir, bdir) {
      const S = this.S, a = this.L1, b = this.L2;
      const v = W.clone().sub(S); let d = v.length();
      d = Math.min(Math.max(d, Math.abs(a - b) + 0.5), a + b - 0.3);
      const dir = v.normalize(); const Wc = S.clone().addScaledVector(dir, d);
      const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const perp = this.pole.clone().addScaledVector(dir, -this.pole.dot(dir)).normalize();
      const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(perp, a * sinA);
      this.E.copy(E); this.W.copy(Wc);
      const place = (g, A, B) => { g.position.copy(A); g.quaternion.setFromUnitVectors(Y, B.clone().sub(A).normalize()); };
      place(this.upper, S, E); place(this.fore, E, Wc);
      this.elbow.position.copy(E);
      const axis = new THREE.Vector3().crossVectors(E.clone().sub(S), Wc.clone().sub(E)).normalize();
      if (axis.lengthSq() > 0.1) this.elbow.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), axis);
      const yv = fdir.clone().normalize(), zv = bdir.clone().addScaledVector(yv, -bdir.dot(yv)).normalize(), xv = new THREE.Vector3().crossVectors(yv, zv);
      this.hand.group.position.copy(Wc);
      this.hand.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xv, yv, zv));
      poseHand(this.hand);
    }
  }

  // skin front plane in rig space: z = D/2 (the drum sits at the rig origin)
  const N = new THREE.Vector3(0, 0, 1), FRONT = D / 2 + 0.3;
  const main = new Arm(new THREE.Vector3(25, -12, BODY_Z), 27, 27, new THREE.Vector3(1, -0.5, 0.3), 1, 1.45);
  const second = new Arm(new THREE.Vector3(-25, -12, BODY_Z), 21, 21, new THREE.Vector3(-1, -0.8, -0.2), -1, 1.3);

  // where each stroke lands on the skin (drum/rig space) and which fingers play it
  const SPOT = {
    M: { p: new THREE.Vector2(4, -6), fingers: [1, 1, 1, 1], spread: 0.0, hover: 4.5, key: 'kichik_bum_main', name: 'kichik bum' },
    B: { p: new THREE.Vector2(4, -5), fingers: [1, 1, 1, 1], spread: 0.0, hover: 6, key: 'bum_main', name: 'bum' },
    K: { p: new THREE.Vector2(14, 6), fingers: [0, 0, 1, 0], spread: 0.2, hover: 3.5, key: 'kichik_bak_main', name: 'kichik bak' },
    k: { p: new THREE.Vector2(12, 7), fingers: [1, 1, 1, 1], spread: 1, hover: 5, key: 'bak_main', name: 'bak' },
    t: { side: true, key: 'bak_secondary', name: 'bak (secondary hand)' },
  };
  const handLen = (5.8 + 8.6) * 1.45; // wrist to fingertip, straight (main hand)
  function mainWristFor(p, hover, lift) {
    // fingers come down from upper right toward the spot, tilted a little into the skin
    const fdir = new THREE.Vector3(-0.52, -0.8, -0.1 - lift * 0.22).normalize();
    const tip = new THREE.Vector3(p.x, p.y, FRONT + hover);
    return { W: tip.clone().addScaledVector(fdir, -handLen), fdir, bdir: new THREE.Vector3(0.25, 0.2, 1) };
  }

  // ------------------------------------------------------------------ the plan (what the model would send)
  const TOY = (gap, d) => [['M', 0], ['K', gap + d / 3], ['K', 2 * gap - d / 3]];
  function buildPlan() {
    const out = []; let t = 0;
    // to'y: kichik bum, kichik bak, kichik bak; the two baks 35 ms closer (the measured player timing)
    const g = 0.23, d = 0.035;
    for (let c = 0; c < 8; c++) { TOY(g, d).forEach(([s, o]) => out.push({ s, t: t + o, usul: "to'y" })); t += 3 * g; }
    t += 0.35;
    // rez (Usul 6): main and secondary hands alternate, k t k t k t k
    for (let c = 0; c < 4; c++) { 'ktktktk'.split('').forEach((s, i) => out.push({ s, t: t + i * 0.2, usul: 'Usul 6 (rez)' })); t += 7 * 0.2 + 0.2; }
    t += 0.35;
    return { events: out, length: t };
  }
  const plan = buildPlan();
  const CODE = { M: 'B', B: 'B', K: 'k', k: 'k', t: 'S' };

  // ------------------------------------------------------------------ playback state
  let soundOn = false;
  let t0 = performance.now() / 1000, idx = 0, loop = 0;
  const forceAdj = { M: 1, B: 1, K: 1, k: 1, t: 1 };
  let strikeFx = null;
  const rngSim = rnd(91);
  function planWindow() {
    const out = [];
    for (let j = 0; j < 10; j++) out.push(plan.events[(idx + j) % plan.events.length]);
    return out;
  }
  function renderPlan() {
    if (!ui.plan) return;
    ui.plan.innerHTML = planWindow().map((e, j) => `<span class="rp-${CODE[e.s]}${j === 0 ? ' now' : ''}">${CODE[e.s]}</span>`).join('');
  }
  renderPlan();

  function onStrike(ev) {
    const spot = SPOT[ev.s];
    strikeFx = { t0: performance.now() / 1000, kind: ev.s === 'M' || ev.s === 'B' ? 'bum' : 'bak', x: spot.p ? spot.p.x : -17, y: spot.p ? spot.p.y : 2 };
    ringState.forEach((s) => { s.vel += (strikeFx.kind === 'bak' ? 3.0 : 2.0) * (0.6 + Math.random() * 0.8) * (Math.random() < 0.5 ? -1 : 1); });
    micPulse = 1;
    if (soundOn && typeof window.doyraHit === 'function') window.doyraHit(spot.key);
    // what the microphone + classifier would report (simulated)
    const err = Math.round((rngSim() - 0.5) * 12);
    let heard = spot.name, ok = true;
    if (ev.s === 'k' && rngSim() < 0.18) { heard = 'kichik bak'; ok = false; forceAdj.k = Math.min(1.25, forceAdj.k + 0.06); }
    else if (ev.s === 'k') forceAdj.k = Math.max(1, forceAdj.k - 0.02);
    if (ui.heard) { ui.heard.textContent = ok ? `${heard} ✓` : `${heard}, wanted ${spot.name}`; ui.heard.classList.toggle('miss', !ok); }
    if (ui.err) ui.err.textContent = `${err >= 0 ? '+' : ''}${err} ms`;
    if (ui.force) ui.force.textContent = ok ? 'kept' : `+6% on the next ${spot.name}`;
    if (ui.usul) ui.usul.textContent = ev.usul;
    leds = 1;
  }

  // ------------------------------------------------------------------ animation
  const posAttr = skinGeo.attributes.position;
  let micPulse = 0, leds = 0;
  const cur = { p: new THREE.Vector2(6, -5), lift: 1 };
  function animateSkin(now) {
    if (!strikeFx) return;
    const age = now - strikeFx.t0, arr = posAttr.array;
    if (age > 0.9) { arr.set(basePos); posAttr.needsUpdate = true; skinGeo.computeVertexNormals(); strikeFx = null; return; }
    const bum = strikeFx.kind === 'bum', amp = (bum ? 0.9 : 0.45) * Math.exp(-age / (bum ? 0.16 : 0.07)), w = (bum ? 2 * Math.PI * 9 : 2 * Math.PI * 16) * age;
    for (let i = 0; i < arr.length; i += 3) {
      const x = basePos[i], y = basePos[i + 1], rr = Math.min(1, Math.hypot(x, y) / R);
      let z = Math.cos(rr * Math.PI / 2) * Math.sin(w);
      if (!bum) z = z * 0.35 + Math.exp(-((x - strikeFx.x) ** 2 + (y - strikeFx.y) ** 2) / 30) * Math.cos(w * 1.3) * (1 - rr * 0.6);
      arr[i + 2] = -amp * z;
    }
    posAttr.needsUpdate = true; skinGeo.computeVertexNormals();
  }
  function animateRings(dt) {
    for (const s of ringState) { s.vel += (-90 * s.swing - 7 * s.vel) * dt; s.swing += s.vel * dt; if (Math.abs(s.swing) < 0.002 && Math.abs(s.vel) < 0.01) { s.swing = 0; s.vel = 0; } }
    placeRings();
  }
  // how far a hand is from its stroke: -1 before .. 0 at contact .. after
  const pulse = (dt) => (dt < -0.11 ? 1 : dt < 0 ? Math.pow(-dt / 0.11, 1.6) : dt < 0.14 ? Math.pow(dt / 0.14, 0.7) : 1);

  function updateArms(tp) {
    // main hand: next and previous main-hand strokes
    const ev = plan.events;
    const near = (pred) => {
      let prev = null, next = null;
      for (const e of ev) { if (!pred(e)) continue; if (e.t <= tp) prev = e; else if (!next) next = e; }
      if (!next) next = ev.find(pred);
      return { prev, next };
    };
    const mn = near((e) => e.s !== 't');
    const target = mn.next ? SPOT[mn.next.s] : SPOT.M;
    const dPrev = mn.prev ? tp - mn.prev.t : 9, dNext = mn.next ? (mn.next.t >= tp ? mn.next.t - tp : mn.next.t + plan.length - tp) : 9;
    const active = dNext < dPrev ? target : (mn.prev ? SPOT[mn.prev.s] : target);
    // glide toward the coming spot between strokes
    const k = 1 - Math.exp(-14 * 0.016);
    cur.p.lerp(target.p, dNext < 0.25 ? 0.35 : k);
    const near0 = Math.min(dNext, dPrev);
    const ph = dNext < dPrev ? pulse(-dNext) : pulse(dPrev);
    const force = forceAdj[active === SPOT.k ? 'k' : 'M'];
    const hover = 0.25 + (active.hover * force - 0.25) * ph;
    const m = mainWristFor(cur.p, hover, ph);
    const h = main.hand;
    active.fingers.forEach((on, i) => { h.flex[i] = on ? 0.12 + 0.25 * ph : 0.85; });
    h.spread = active.spread; h.thumbFlex = 0.55;
    main.solve(m.W, m.fdir, m.bdir);
    // secondary hand: holds the left rim; ring and pinky flick on 't'
    const sn = near((e) => e.s === 't');
    const sPrev = sn.prev ? tp - sn.prev.t : 9, sNext = sn.next ? (sn.next.t >= tp ? sn.next.t - tp : sn.next.t + plan.length - tp) : 9;
    const sp = Math.min(pulse(-sNext), pulse(sPrev));
    const s = second.hand;
    s.flex = [0.55, 0.55, 0.05 + 0.55 * sp, 0.1 + 0.6 * sp]; s.spread = 0.3; s.thumbFlex = 0.9;
    const tipL = new THREE.Vector3(-17.5, 2, FRONT + 0.6);
    const fdirL = new THREE.Vector3(0.95, 0.05, -0.28).normalize();
    second.solve(tipL.clone().addScaledVector(fdirL, -(5.8 + 8.6) * 1.3 * 0.98).add(new THREE.Vector3(0, 0, 1.2)), fdirL, new THREE.Vector3(-0.15, 0.1, 1));
  }

  // ------------------------------------------------------------------ controls, sizing, loop
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(-2, -16, 0);
  controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = 0.07;
  controls.minPolarAngle = 0.9; controls.maxPolarAngle = 1.75; controls.minAzimuthAngle = -1.1; controls.maxAzimuthAngle = 1.1;
  controls.autoRotate = !reduced; controls.autoRotateSpeed = 0.35;
  let idle = 0;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(idle); ui.root && ui.root.classList.add('is-used'); });
  controls.addEventListener('end', () => { if (!reduced) idle = setTimeout(() => { controls.autoRotate = true; }, 6000); });

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const fit = 98 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const dist = fit / Math.min(1, camera.aspect / 1.15);
    camera.position.sub(controls.target).setLength(dist).add(controls.target);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage); resize();

  if (ui.sound) ui.sound.addEventListener('click', () => {
    soundOn = !soundOn;
    ui.sound.setAttribute('aria-pressed', String(soundOn));
    ui.sound.querySelector('span').textContent = soundOn ? 'Sound on' : 'Sound off';
    if (soundOn && typeof window.doyraUnlock === 'function') window.doyraUnlock();   // inside the tap, so audio may start
  });

  let visible = false, last = performance.now() / 1000;
  const ledMeshes = []; body.traverse((o) => { if (o.name && o.name.startsWith('led')) ledMeshes.push(o); });
  function frame() {
    const now = performance.now() / 1000, dt = Math.min(0.05, now - last); last = now;
    let tp = (now - t0) % plan.length;
    const L = Math.floor((now - t0) / plan.length);
    if (L !== loop) { loop = L; idx = 0; }
    while (idx < plan.events.length && plan.events[idx].t <= tp) { onStrike(plan.events[idx]); idx++; renderPlan(); }
    if (reduced) tp = 0.5;
    updateArms(tp);
    animateSkin(now); animateRings(dt);
    micPulse *= Math.exp(-dt * 7); leds *= Math.exp(-dt * 5);
    micRing.material.color.setRGB(0.18 + 0.7 * micPulse, 0.72 + 0.2 * micPulse, 0.69 + 0.1 * micPulse);
    micRing.scale.setScalar(1 + 0.25 * micPulse);
    ledMeshes.forEach((m, i) => { m.visible = ((i + Math.floor(now * 4)) % 6) < 4 || leds > 0.5; });
    controls.update();
    renderer.render(scene, camera);
  }
  function run(on) { renderer.setAnimationLoop(on ? frame : null); if (on) { last = performance.now() / 1000; } }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(visible && !document.hidden); }, { rootMargin: '100px' }).observe(stage);
  document.addEventListener('visibilitychange', () => run(visible && !document.hidden));
  updateArms(0); renderer.render(scene, camera);
  if (location.search.includes('robotdebug')) window.__rb = { main, second, cur, mainWristFor, SPOT };
  ui.root && ui.root.classList.add('is-live');
}
