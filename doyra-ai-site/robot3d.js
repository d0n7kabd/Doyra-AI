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
  const BODY_Z = -18, SH_Y = 12, SH_X = 36;
  {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(15, 17, 5, 64), M.shellDark); base.position.set(0, FLOOR + 2.5, BODY_Z); body.add(base);
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.35, 8, 96), M.gold); baseRing.rotation.x = Math.PI / 2; baseRing.position.set(0, FLOOR + 5, BODY_Z); body.add(baseRing);
    const colH = -6 - (FLOOR + 5);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 7, colH, 48), M.shell); col.position.set(0, FLOOR + 5 + colH / 2, BODY_Z); body.add(col);
    for (const y of [FLOOR + 14, FLOOR + 34]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 1.4, 48), M.graphite); band.position.set(0, y, BODY_Z); body.add(band); }
    // torso: a rounded housing with a status panel, the shoulder bar on top
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(8.5, 12, 8, 32), M.shell); chest.position.set(0, 3, BODY_Z); chest.scale.set(1.25, 1, 0.75); body.add(chest);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 1), M.shellDark); panel.position.set(0, 1, BODY_Z + 6.2); body.add(panel);
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.3), i < 4 ? M.led : M.ledGold); l.position.set(-4 + i * 1.6, 1, BODY_Z + 6.8); l.name = 'led' + i; body.add(l); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 2 * SH_X, 32), M.graphite); bar.rotation.z = Math.PI / 2; bar.position.set(0, SH_Y, BODY_Z); body.add(bar);
    for (const sx of [-1, 1]) { const strut = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 16, 24), M.shell); strut.position.set(sx * 12, SH_Y - 3, BODY_Z); strut.rotation.z = sx * 1.15; body.add(strut); }
    // head: the listening module, it looks over the drum like a player does
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.4, 12, 24), M.graphite); neck.position.set(0, SH_Y + 6, BODY_Z); body.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(6.2, 40, 28), M.shell); head.position.set(0, SH_Y + 15, BODY_Z); head.scale.set(1, 0.9, 0.95); body.add(head);
    const visor = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 6.5, 6, 24), M.shellDark); visor.rotation.z = Math.PI / 2; visor.position.set(0, SH_Y + 16, BODY_Z + 5.4); body.add(visor);
    for (const sx of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), M.led); eye.position.set(sx * 2.2, SH_Y + 16, BODY_Z + 6.4); body.add(eye); }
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

  // ------------------------------------------------------------------ arms and hands
  const V3 = THREE.Vector3, DEG = Math.PI / 180;
  const Y = new V3(0, 1, 0), N = new V3(0, 0, 1);
  const SKIN = D / 2 + 0.02;          // skin plane at rest (drum space)
  const RIM_TOP = D / 2 + 0.27;       // top of the bearing edge
  const RIM_OUT = R + 0.45;           // outer edge of the frame with its rim
  const BACK = -D / 2 - 0.45;
  function limb(len, r0, r1, mat = M.shell) {
    // a tapered shell along +Y, with seams, a gold band and a cable running beside it
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 32, 1), mat); core.position.y = len / 2; g.add(core);
    for (const f of [0.22, 0.78]) { const s = new THREE.Mesh(new THREE.TorusGeometry(r0 + (r1 - r0) * f + 0.02, 0.09, 6, 40), M.graphite); s.rotation.x = Math.PI / 2; s.position.y = len * f; g.add(s); }
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.98 + 0.06, r0 * 0.98 + 0.06, 0.6, 32), M.gold); band.position.y = len * 0.5; g.add(band);
    const path = new THREE.CatmullRomCurve3([new V3(r0 + 0.5, 0.5, 0), new V3(r0 + 1.0, len * 0.35, 0.4), new V3((r0 + r1) / 2 + 1.0, len * 0.7, -0.3), new V3(r1 + 0.5, len - 0.5, 0)]);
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

  // A hand: wrist at the origin, fingers along +Y, palm toward -Z, back toward +Z.
  // mirror +1 puts the thumb on -X (a right hand seen from its back), -1 on +X (a left hand).
  // Every part carries collision probes (spheres), so nothing can pass into the drum.
  const FINGER = [[3.6, 2.6, 2.0], [4.0, 2.9, 2.2], [3.8, 2.7, 2.1], [3.0, 2.2, 1.8]]; // index, middle, ring, pinky
  function makeHand(mirror, scale) {
    const hand = new THREE.Group();
    const probes = [];
    const probe = (obj, x, y, z, r, part) => { const p = { obj, p: new V3(x, y, z), r: r * scale, part }; probes.push(p); return p; };
    const palm = new THREE.Mesh(new THREE.BoxGeometry(7.4, 6.4, 2.2, 4, 4, 2), M.shell); palm.position.y = 2.6; hand.add(palm);
    const back = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.0, 0.5), M.shellDark); back.position.set(0, 2.8, 1.25); hand.add(back);
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12), M.gold); s.rotation.x = Math.PI / 2; s.position.set(-2.4 + i * 1.6, 4.6, 1.55); hand.add(s); }
    const wrist = new THREE.Mesh(new THREE.SphereGeometry(2.1, 32, 24), M.graphite); hand.add(wrist);
    probe(hand, 0, 0, 0, 2.1, 'wrist');
    for (const x of [-3.7, 0, 3.7]) for (const y of [-0.6, 2.6, 5.8]) probe(hand, x, y, -1.1, 0.05, 'palm');
    const fingers = [], pads = [];
    [-2.7, -0.9, 0.9, 2.7].forEach((x, i) => {
      const segs = []; let parent = hand;
      FINGER[i].forEach((L, k) => {
        const j = new THREE.Group(); j.position.set(k === 0 ? x * mirror : 0, k === 0 ? 5.8 : FINGER[i][k - 1], 0); parent.add(j);
        const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.5, 20), M.graphite); kn.rotation.z = Math.PI / 2; j.add(kn);
        const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, L - 1.1, 6, 18), M.shell); seg.position.y = L / 2; j.add(seg);
        probe(j, 0, 0, 0, 0.75, 'f' + i); probe(j, 0, L / 2, 0, 0.62, 'f' + i);
        if (k === 2) {
          const pad = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), M.pad); pad.position.set(0, L - 0.35, -0.25); pad.scale.set(1, 1.2, 0.8); j.add(pad);
          pads[i] = probe(j, 0, L - 0.5, -0.12, 0.7, 'f' + i);
        }
        segs.push(j); parent = j;
      });
      fingers.push(segs);
    });
    // thumb on the inner side
    const th = new THREE.Group(); th.position.set(-4.0 * mirror, 1.6, -0.5); hand.add(th);
    const tseg = []; let tp = th;
    [3.0, 2.4].forEach((L, k) => {
      const j = new THREE.Group(); if (k) j.position.y = 3.0; tp.add(j);
      const kn = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), M.graphite); j.add(kn);
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.7, L - 1.2, 6, 18), M.shell); seg.position.y = L / 2; j.add(seg);
      probe(j, 0, 0, 0, 0.75, 'thumb'); probe(j, 0, L / 2, 0, 0.7, 'thumb'); probe(j, 0, L - 0.6, 0, 0.7, 'thumb');
      tseg.push(j); tp = j;
    });
    hand.scale.setScalar(scale);
    shadowAll(hand);
    return {
      group: hand, fingers, thumb: tseg, thumbBase: th, probes, pads, mirror, scale,
      // joint angles in radians: [MCP, PIP, DIP] flexion (+ curls toward the palm), and side swing per finger
      joints: [[0.3, 0.3, 0.2], [0.3, 0.3, 0.2], [0.3, 0.3, 0.2], [0.3, 0.3, 0.2]], lat: [0, 0, 0, 0],
      thumbPose: { swing: 0.9, lift: 0, flex: [0.3, 0.3] },
    };
  }
  function poseHand(h) {
    h.fingers.forEach((segs, i) => {
      const [a, b, c] = h.joints[i];
      segs[0].rotation.set(-a, 0, h.lat[i]);
      segs[1].rotation.set(-b, 0, 0);
      segs[2].rotation.set(-c, 0, 0);
    });
    const t = h.thumbPose;
    h.thumbBase.rotation.set(t.lift, 0, h.mirror * t.swing);
    h.thumb[0].rotation.set(-t.flex[0], 0, 0); h.thumb[1].rotation.set(-t.flex[1], 0, 0);
  }
  // spreading a finger means swinging it away from the middle of the hand
  const spreadLat = (i, s, mirror) => -(i - 1.5) * s * mirror;

  class Arm {
    constructor(shoulder, L1, L2, pole, mirror, handScale) {
      this.S = shoulder.clone(); this.L1 = L1; this.L2 = L2; this.pole = pole.clone().normalize();
      this.g = new THREE.Group(); rig.add(this.g);
      const sh = new THREE.Group(); sh.position.copy(this.S); this.g.add(sh);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(4.2, 40, 28), M.shell); sh.add(ball);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.35, 10, 64), M.graphite); ring.rotation.y = Math.PI / 2; sh.add(ring);
      const ringG = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.18, 8, 48), M.gold); ringG.position.x = -mirror * 3.0; ringG.rotation.y = Math.PI / 2; sh.add(ringG);
      this.upper = limb(L1, 3.0, 2.4); this.g.add(this.upper);
      this.elbow = jointMesh(2.7, 5.2); this.g.add(this.elbow);
      this.fore = limb(L2, 2.4, 1.8); this.g.add(this.fore);
      this.hand = makeHand(mirror, handScale); this.g.add(this.hand.group);
      shadowAll(this.g);
      this.E = new V3(); this.W = new V3(); this.reachErr = 0; this.wristBend = 0;
    }
    // place the hand (wrist at W, orientation q, both in rig space), then bend the arm to reach it (2-bone IK)
    solve(W, q) {
      const S = this.S, a = this.L1, b = this.L2;
      const v = W.clone().sub(S); const d0 = v.length();
      const d = Math.min(Math.max(d0, Math.abs(a - b) + 0.5), a + b - 0.3);
      this.reachErr = Math.abs(d - d0);
      const dir = v.normalize(); const Wc = S.clone().addScaledVector(dir, d);
      const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const perp = this.pole.clone().addScaledVector(dir, -this.pole.dot(dir)).normalize();
      const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(perp, a * sinA);
      this.E.copy(E); this.W.copy(Wc);
      const place = (g, A, B) => { g.position.copy(A); g.quaternion.setFromUnitVectors(Y, B.clone().sub(A).normalize()); };
      place(this.upper, S, E); place(this.fore, E, Wc);
      this.elbow.position.copy(E);
      const axis = new V3().crossVectors(E.clone().sub(S), Wc.clone().sub(E)).normalize();
      if (axis.lengthSq() > 0.1) this.elbow.quaternion.setFromUnitVectors(new V3(1, 0, 0), axis);
      this.hand.group.position.copy(Wc);
      this.hand.group.quaternion.copy(q);
      poseHand(this.hand);
      this.hand.group.updateMatrixWorld(true);
      // how far the wrist is bent away from the line of the forearm (a real wrist stays within ~75 deg)
      const fy = Y.clone().applyQuaternion(q);
      this.wristBend = Math.acos(Math.min(1, Math.max(-1, fy.dot(Wc.clone().sub(E).normalize())))) / DEG;
    }
    // collision probes along the upper arm, elbow and forearm (rig space)
    armProbes(out) {
      const seg = (A, B, r0, r1) => { for (let i = 0; i <= 8; i++) { const f = i / 8; out.push({ p: A.clone().lerp(B, f), r: r0 + (r1 - r0) * f + 0.5 }); } };
      seg(this.S, this.E, 3.0, 2.4); seg(this.E, this.W, 2.4, 1.8);
      out.push({ p: this.E.clone(), r: 3.2 });
      return out;
    }
  }

  // ------------------------------------------------------------------ the drum is held: it can recoil a little
  // drumRoot turns about the grip of the holding hand; strokes give it a small push (rigid body on a spring).
  const drumRoot = new THREE.Group(); rig.add(drumRoot); drumRoot.add(drum);
  const GRIP = new V3(-R - 1, 4, 0);
  const recoil = { bx: 0, by: 0, vx: 0, vy: 0, w: 2 * Math.PI * 3.2, z: 0.22 };
  function kickDrum(x, y, J) {
    recoil.vy += J * 0.0042 * (x - GRIP.x);
    recoil.vx -= J * 0.0042 * (y - GRIP.y);
  }
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function stepDrum(dt) {
    const { w, z } = recoil;
    for (const k of ['x', 'y']) {
      const b = 'b' + k, v = 'v' + k;
      recoil[v] += (-w * w * recoil[b] - 2 * z * w * recoil[v]) * dt;
      recoil[b] += recoil[v] * dt;
    }
    qa.setFromAxisAngle(new V3(1, 0, 0), recoil.bx); qb.setFromAxisAngle(Y, recoil.by);
    drumRoot.quaternion.copy(qb).multiply(qa);
    drumRoot.position.copy(GRIP).sub(GRIP.clone().applyQuaternion(drumRoot.quaternion));
    drumRoot.updateMatrixWorld(true);
  }
  const rigInv = new THREE.Matrix4(), drumInv = new THREE.Matrix4();
  scene.updateMatrixWorld(true);
  rigInv.copy(rig.matrixWorld).invert();
  const toDrum = (v) => v.applyMatrix4(drumInv);   // world -> drum space
  function refreshDrumInv() { drumInv.copy(drumRoot.matrixWorld).invert(); }
  refreshDrumInv();

  // how deep a sphere (drum-space centre c, radius r) is inside the drum; <= 0 means free.
  // The drum is a solid of revolution, so the distance can be worked out in the (radius, z) plane.
  const sdBox = (px, pz, cx, cz, hx, hz) => {
    const dx = Math.abs(px - cx) - hx, dz = Math.abs(pz - cz) - hz;
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
  };
  function depthIn(c, r, skinTop = SKIN) {
    const rr = Math.hypot(c.x, c.y);
    const frame = sdBox(rr, c.z, (RI + RIM_OUT) / 2, (BACK + RIM_TOP) / 2, (RIM_OUT - RI) / 2, (RIM_TOP - BACK) / 2);
    const inner = sdBox(rr, c.z, RI / 2, (BACK + skinTop) / 2, RI / 2, (skinTop - BACK) / 2);
    return r - Math.min(frame, inner);
  }

  // ------------------------------------------------------------------ the two arms
  // The robot faces the camera, so the hand on the right of the picture is its left hand.
  const main = new Arm(new V3(SH_X, SH_Y, BODY_Z + 4), 34, 34, new V3(1, 0.3, 0.3), -1, 1.45);
  const second = new Arm(new V3(-SH_X, SH_Y, BODY_Z + 4), 34, 34, new V3(-1, 0.1, 0.3), 1, 1.3);
  scene.updateMatrixWorld(true);

  // basis for a hand: fingers along f, back of the hand as close to b as possible
  function handQuat(f, b) {
    const yv = f.clone().normalize(), zv = b.clone().addScaledVector(yv, -b.dot(yv)).normalize(), xv = new V3().crossVectors(yv, zv);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xv, yv, zv));
  }
  const tmp = new V3();
  const probeRig = (pr, out = new V3()) => out.copy(pr.p).applyMatrix4(pr.obj.matrixWorld).applyMatrix4(rigInv);
  const probeDrum = (pr, out = new V3()) => toDrum(out.copy(pr.p).applyMatrix4(pr.obj.matrixWorld));
  const fingerOf = (pr) => (pr.part[0] === 'f' ? +pr.part[1] : -1);

  // ------------------------------------------------------------------ stroke poses (from the gesture diagrams)
  // Positions on the skin in cm from the centre (x right, y up), and the direction the hand comes from.
  const P = (r, a) => [r * Math.cos(a * DEG), r * Math.sin(a * DEG)];
  const FIST = [1.45, 1.65, 1.0];
  const STROKE = {
    // main hand
    B: { tip: P(6.5, 30), from: 62, pitch: 21, strikers: [0, 1, 2, 3], ref: 1, joints: [[0.22, 0.26, 0.12], [0.22, 0.26, 0.12], [0.22, 0.26, 0.12], [0.24, 0.28, 0.14]], spread: -0.03, v: 8.5, J: 1.0, key: 'bum_main', name: 'bum', kind: 'bum' },
    M: { tip: P(6.9, 33), from: 62, pitch: 21, strikers: [0, 1, 2, 3], ref: 1, joints: [[0.22, 0.26, 0.12], [0.22, 0.26, 0.12], [0.22, 0.26, 0.12], [0.24, 0.28, 0.14]], spread: -0.03, v: 6.0, J: 0.6, key: 'kichik_bum_main', name: 'kichik bum', kind: 'bum' },
    k: { tip: P(12.6, 24), from: 60, pitch: 24, strikers: [0, 1, 2, 3], ref: 1, joints: [[0.18, 0.2, 0.1], [0.18, 0.2, 0.1], [0.18, 0.2, 0.1], [0.2, 0.22, 0.12]], spread: 0.17, v: 7.5, J: 0.8, key: 'bak_main', name: 'bak', kind: 'bak' },
    K: { tip: P(18.9, -4), from: 52, pitch: 36, strikers: [2], ref: 2, joints: [FIST, FIST, [0.12, 0.16, 0.08], FIST], spread: 0, v: 5.0, J: 0.45, key: 'kichik_bak_main', name: 'kichik bak', kind: 'bak' },
    // holding hand: noxun, the pinky pressed on the ring finger and let go
    t: { tip: P(17.9, 166), from: 164, pitch: 30, key: 'noxun_secondary', name: 'noxun', kind: 'bak', J: 0.35 },
  };
  const MAIN_THUMB = { swing: 0.55, lift: 0.5, flex: [0.25, 0.3] };

  // Find the wrist position for each main-hand stroke so the striking fingertips touch the skin exactly.
  function calibrateMain(def) {
    const phi = def.from * DEG, p = def.pitch * DEG;
    const f = new V3(-Math.cos(phi) * Math.cos(p), -Math.sin(phi) * Math.cos(p), -Math.sin(p));
    const q = handQuat(f, N);
    const h = main.hand;
    h.joints = def.joints.map((j) => j.slice()); h.lat = [0, 1, 2, 3].map((i) => spreadLat(i, def.spread, h.mirror)); h.thumbPose = MAIN_THUMB;
    h.group.position.set(0, 0, 0); h.group.quaternion.copy(q); poseHand(h); h.group.updateMatrixWorld(true);
    const pads = def.strikers.map((i) => probeRig(h.pads[i]));
    const ref = probeRig(h.pads[def.ref]);
    const lowest = Math.min(...pads.map((v) => v.z));
    const W = new V3(def.tip[0] - ref.x, def.tip[1] - ref.y, SKIN + h.pads[def.ref].r - lowest);
    return { W, q, f, joints: h.joints.map((j) => j.slice()), lat: h.lat.slice() };
  }
  for (const s of ['B', 'M', 'k', 'K']) STROKE[s].pose = calibrateMain(STROKE[s]);

  // The holding hand: fingers over the left rim, pads resting on the skin; the pinky plays noxun.
  const HOLD = (() => {
    const def = STROKE.t, h = second.hand;
    const phi = def.from * DEG, p = def.pitch * DEG;
    const f = new V3(-Math.cos(phi) * Math.cos(p), -Math.sin(phi) * Math.cos(p), -Math.sin(p));
    const q = handQuat(f, N);
    h.joints = [[0.5, 0.6, 0.3], [0.3, 0.3, 0.15], [0.3, 0.3, 0.15], [0.25, 0.25, 0.12]];
    h.lat = [0, 1, 2, 3].map((i) => spreadLat(i, 0.06, h.mirror));
    h.thumbPose = { swing: 0.35, lift: -0.25, flex: [0.5, 0.6] };
    const at = (W) => { h.group.position.copy(W); h.group.quaternion.copy(q); poseHand(h); h.group.updateMatrixWorld(true); };
    at(new V3());
    const pk = probeRig(h.pads[3]);
    const W = new V3(def.tip[0] - pk.x, def.tip[1] - pk.y, SKIN + h.pads[3].r - pk.z);
    at(W);
    // bend each resting finger at the knuckle until its pad sits on the skin (bisection)
    const touch = (i, lo, hi) => {
      for (let it = 0; it < 40; it++) {
        const m = (lo + hi) / 2; h.joints[i][0] = m; at(W);
        const z = probeRig(h.pads[i]).z - h.pads[i].r;
        if (z > SKIN) lo = m; else hi = m;
      }
      h.joints[i][0] = hi; at(W); return hi;
    };
    for (const i of [0, 1, 2]) touch(i, -0.4, 1.6);
    const pinkyHit = h.joints[3][0];
    const rest = h.joints.map((j) => j.slice()); rest[3][0] = pinkyHit - 0.22;
    // loaded: the pinky swings over the ring finger and presses on it; find the lift that just clears it
    const latRing = h.lat[3] + 0.2 * h.mirror;
    h.lat[3] = latRing;
    const ringPr = h.probes.filter((pr) => pr.part === 'f2');
    const pinkyPr = h.probes.filter((pr) => pr.part === 'f3');
    const gapToRing = () => {
      let g = 1e9;
      for (const a of pinkyPr) for (const b of ringPr) g = Math.min(g, probeRig(a).distanceTo(probeRig(b, tmp)) - a.r - b.r);
      return g;
    };
    let lo = pinkyHit - 1.2, hi = pinkyHit;
    for (let it = 0; it < 40; it++) { const m = (lo + hi) / 2; h.joints[3][0] = m; at(W); if (gapToRing() > 0.02) lo = m; else hi = m; }
    const pinkyLoad = lo;
    h.lat[3] = rest[3] ? spreadLat(3, 0.06, h.mirror) : 0;
    return { W, q, f, rest, latRest: h.lat.slice(), latRing, pinkyHit, pinkyLoad };
  })();

  // ------------------------------------------------------------------ the plan (what the model would send)
  function buildPlan() {
    const out = []; let t = 0.3;
    // to'y: kichik bum, kichik bak, kichik bak; the two baks 35 ms closer (the measured player timing)
    const g = 0.23, d = 0.035;
    for (let c = 0; c < 8; c++) { [['M', 0], ['K', g + d / 3], ['K', 2 * g - d / 3]].forEach(([s, o]) => out.push({ s, t: t + o, usul: "to'y" })); t += 3 * g; }
    t += 0.35;
    // rez (Usul 6): the main hand's bak and the holding hand's noxun alternate, k t k t k t k
    for (let c = 0; c < 4; c++) { 'ktktktk'.split('').forEach((s, i) => out.push({ s, t: t + i * 0.2, usul: 'Usul 6 (rez)' })); t += 7 * 0.2 + 0.2; }
    t += 0.35;
    return { events: out, length: t };
  }
  const plan = buildPlan();
  const CODE = { M: 'B', B: 'B', K: 'k', k: 'k', t: 'S' };
  const mainEv = plan.events.filter((e) => e.s !== 't');
  const sideEv = plan.events.filter((e) => e.s === 't');
  function around(list, tp) {
    let prev = null, next = null;
    for (const e of list) { if (e.t <= tp) prev = e; else { next = e; break; } }
    const L = plan.length;
    return {
      p: prev ? { e: prev, t: prev.t } : { e: list[list.length - 1], t: list[list.length - 1].t - L },
      n: next ? { e: next, t: next.t } : { e: list[0], t: list[0].t + L },
    };
  }

  // ------------------------------------------------------------------ main hand motion
  // Between strokes the hand flies on a smooth arc: it leaves the skin with the rebound speed and comes back
  // with the speed of the next stroke. At the moment of the stroke the fingertips are exactly on the skin.
  const TC = 0.022;          // contact time (the skin gives under the fingers, then throws them back)
  const REB = 0.45;          // rebound: share of the speed the skin gives back
  const LIFT_REST = 0.42;    // how high the hand waits on long gaps (rad)
  const hermite = (s, p0, p1, m0, m1) => { const s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * p1 + (s3 - s2) * m1; };
  function flight(u, T, v0, v1) {
    if (T <= 0.42) return hermite(u / T, 0, 0, v0 * T, -v1 * T);
    const ta = 0.17, td = 0.22;
    if (u < ta) return hermite(u / ta, 0, LIFT_REST, v0 * ta, 0);
    if (u > T - td) return hermite((u - (T - td)) / td, LIFT_REST, 0, 0, -v1 * td);
    return LIFT_REST;
  }
  const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (6 * x - 15) + 10); };
  const qTmp = new THREE.Quaternion(), qLift = new THREE.Quaternion();
  const mainState = { contact: null, lam: 0 };
  function mainPose(tp) {
    const { p, n } = around(mainEv, tp);
    const A = STROKE[p.e.s], B = STROKE[n.e.s];
    const tau = tp - p.t;
    let lam, pa = A.pose, pb = A.pose, b = 0, contact = null;
    if (tau < TC) {
      // pressing into the skin: the deeper the faster it came
      lam = -(A.v * TC / Math.PI) * 0.35 * Math.sin(Math.PI * tau / TC);
      contact = A;
    } else {
      const T = n.t - p.t - TC, u = tau - TC;
      lam = flight(u, T, A.v * REB, B.v);
      pb = B.pose; b = smooth((u / T - 0.12) / 0.7);
    }
    const W = pa.W.clone().lerp(pb.W, b);
    const q = pa.q.clone().slerp(pb.q, b);
    const h = main.hand;
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) h.joints[i][k] = pa.joints[i][k] + (pb.joints[i][k] - pa.joints[i][k]) * b;
    for (let i = 0; i < 4; i++) h.lat[i] = pa.lat[i] + (pb.lat[i] - pa.lat[i]) * b;
    // the fingers open a little as the hand lifts, like a whip
    if (lam > 0) for (let i = 0; i < 4; i++) h.joints[i][0] -= 0.22 * lam * (h.joints[i][0] < 1 ? 1 : 0);
    h.thumbPose = MAIN_THUMB;
    // lift = the wrist bends back (the hand turns about the wrist) and the forearm rises a little
    const f = Y.clone().applyQuaternion(q);
    const axis = new V3().crossVectors(f, N).normalize();
    qLift.setFromAxisAngle(axis, lam);
    q.premultiply(qLift);
    W.addScaledVector(N, 2.4 * lam);
    mainState.contact = contact; mainState.lam = lam;
    return { W, q, contact };
  }

  // ------------------------------------------------------------------ holding hand: noxun
  const sideState = { contact: null };
  function sidePose(tp) {
    const { p, n } = around(sideEv, tp);
    const h = second.hand, H = HOLD;
    for (let i = 0; i < 4; i++) { h.joints[i] = H.rest[i].slice(); h.lat[i] = H.latRest[i]; }
    let pinky = H.rest[3][0], lat = H.latRest[3], contact = null;
    const tN = n.t - tp, tP = tp - p.t;
    if (tP < TC) {
      pinky = H.pinkyHit + 0.05 * Math.sin(Math.PI * tP / TC); contact = STROKE.t;
    } else if (tP < 0.2 && tP < tN) {
      pinky = H.pinkyHit + (H.rest[3][0] - H.pinkyHit) * smooth((tP - TC) / 0.16);
    } else if (tN < 0.17) {
      if (tN > 0.06) {               // press the pinky on the ring finger
        const s = smooth((0.17 - tN) / 0.09);
        pinky = H.rest[3][0] + (H.pinkyLoad - H.rest[3][0]) * smooth(s * 1.6);
        lat = H.latRest[3] + (H.latRing - H.latRest[3]) * smooth((s - 0.25) / 0.75);
      } else if (tN > 0.042) {       // slide off the ring finger
        pinky = H.pinkyLoad;
        lat = H.latRing + (H.latRest[3] - H.latRing) * smooth((0.06 - tN) / 0.018);
      } else {                        // snap down: speeds up all the way to the skin
        const s = 1 - tN / 0.042;
        pinky = H.pinkyLoad + (H.pinkyHit - H.pinkyLoad) * s * s;
      }
    }
    h.joints[3][0] = pinky; h.lat[3] = lat;
    h.thumbPose = { swing: 0.35, lift: -0.25, flex: [0.5, 0.6] };
    sideState.contact = contact;
    return { W: H.W.clone(), q: H.q.clone(), contact };
  }

  // ------------------------------------------------------------------ keeping every part out of the drum
  const drumM = new THREE.Matrix4();
  const P0 = new V3(), P1 = new V3();
  function placeHand(arm, pose, strikers) {
    // pose is in drum space; move it with the drum (it may be recoiling), then let the arm reach it
    drumM.copy(drumRoot.matrix);
    const W = pose.W.clone().applyMatrix4(drumM);
    const q = pose.q.clone().premultiply(drumRoot.quaternion);
    arm.solve(W, q);
    // any part (other than the fingertips that are meant to be on the skin) inside the drum: lift the hand out
    let lifted = 0;
    for (let it = 0; it < 4; it++) {
      let worst = 0;
      for (const pr of arm.hand.probes) {
        if (pose.contact && strikers.includes(pr) ) continue;
        const d = depthIn(probeDrum(pr, P0), pr.r);
        if (d > worst) worst = d;
      }
      if (worst < 0.005) break;
      lifted += worst + 0.01;
      W.addScaledVector(N.clone().applyQuaternion(drumRoot.quaternion), worst + 0.01);
      arm.solve(W, q);
    }
    return lifted;
  }

  // ------------------------------------------------------------------ the skin: a real drum membrane
  // A struck circular membrane rings in its own modes (Bessel functions). Where it is struck decides which modes
  // sound: the centre (bum) gives the deep first mode, near the rim (bak) the higher ones. The motion is slowed
  // down a lot so the eye can follow it; the shapes and the frequency ratios are the real ones.
  const besselJ = (m, x) => { let s = 0, term = Math.pow(x / 2, m); for (let k = 1; k <= m; k++) term /= k; for (let k = 0; k < 40; k++) { s += term; term *= -(x * x / 4) / ((k + 1) * (k + 1 + m)); } return s; };
  const MODES = [[0, 2.4048], [1, 3.8317], [2, 5.1356], [0, 5.5201], [3, 6.3802], [1, 7.0156], [4, 7.5883], [2, 8.4172], [0, 8.6537]]
    .map(([m, j]) => ({ m, j, w: 2 * Math.PI * 6.5 * (j / 2.4048), tau: 0.42 * Math.pow(2.4048 / j, 1.4), norm: 1 / (besselJ(m + 1, j) ** 2 * (m ? 1 : 2) * (j / 2.4048)) }));
  const posAttr = skinGeo.attributes.position;
  const NV = posAttr.count;
  const vR = new Float32Array(NV), vA = new Float32Array(NV), vJ = MODES.map(() => new Float32Array(NV));
  for (let i = 0; i < NV; i++) {
    const x = basePos[i * 3], y = basePos[i * 3 + 1]; vR[i] = Math.hypot(x, y); vA[i] = Math.atan2(y, x);
    MODES.forEach((md, k) => { vJ[k][i] = vR[i] < RI ? besselJ(md.m, md.j * vR[i] / RI) : 0; });
  }
  const hits = [];                          // recent strokes: where, when, how hard
  const cC = new Float32Array(MODES.length), cS = new Float32Array(MODES.length);
  let skinBusy = false;
  function updateSkin(now, handProbes, dents) {
    cC.fill(0); cS.fill(0);
    for (let h = hits.length - 1; h >= 0; h--) { if (now - hits[h].t0 > 1.6) hits.splice(h, 1); }
    for (const hit of hits) {
      const age = now - hit.t0, r0 = Math.hypot(hit.x, hit.y) / RI, a0 = Math.atan2(hit.y, hit.x);
      MODES.forEach((md, k) => {
        const amp = hit.s * md.norm * besselJ(md.m, md.j * Math.min(1, r0)) * Math.exp(-age / md.tau) * Math.sin(md.w * age);
        cC[k] += amp * Math.cos(md.m * a0); cS[k] += amp * Math.sin(md.m * a0);
      });
    }
    const active = hits.length > 0 || dents.length > 0;
    if (!active && !skinBusy) return;
    skinBusy = active;
    const arr = posAttr.array, SC = -0.16;
    for (let i = 0; i < NV; i++) {
      let z = 0;
      if (vR[i] < RI) {
        for (let k = 0; k < MODES.length; k++) { const m = MODES[k].m; z += vJ[k][i] * (m ? cC[k] * Math.cos(m * vA[i]) + cS[k] * Math.sin(m * vA[i]) : cC[k]); }
        z *= SC;
        const x = basePos[i * 3], y = basePos[i * 3 + 1];
        for (const d of dents) { const q = (x - d.x) ** 2 + (y - d.y) ** 2; if (q < 40) z -= d.depth * Math.exp(-q / (2 * 2.2 * 2.2)); }
        // the skin can never come up through a finger resting or pressing on it
        for (const pr of handProbes) {
          const q = (x - pr.c.x) ** 2 + (y - pr.c.y) ** 2;
          if (q < pr.r * pr.r) { const lim = pr.c.z - Math.sqrt(pr.r * pr.r - q) - SKIN; if (z > lim) z = lim; }
        }
      }
      arr[i * 3 + 2] = z;
    }
    posAttr.needsUpdate = true; skinGeo.computeVertexNormals();
  }

  // ------------------------------------------------------------------ the rings: pendulums on hooks
  // Each ring hangs from a hook on the inside of the frame. Gravity pulls it down, the frame wall stops it,
  // and when the drum is pushed by a stroke the hook moves and the ring swings (and jingles).
  const G = 981, LR = 1.5, LEFF = 2 * LR;   // a ring swings about its edge: equivalent length 2r
  ringState.forEach((s) => {
    s.a = Math.atan2(s.radial.y, s.radial.x);
    s.hook = new V3(Math.cos(s.a) * (RI - 0.12), Math.sin(s.a) * (RI - 0.12), s.z);
    // start at rest: straight down, or lying on the wall if straight down would go through it
    s.al = clampAl(s, -Math.PI / 2).al; s.alv = 0; s.ps = 0; s.psv = 0; s.vz = 0;
  });
  function clampAl(s, al) {
    // the ring may only point into the drum: at least 94 deg away from the outward direction
    let d = Math.atan2(Math.sin(al - s.a), Math.cos(al - s.a));
    const lim = 94 * DEG;
    if (Math.abs(d) >= lim) return { al, hit: false };
    d = d >= 0 ? lim : -lim;
    return { al: s.a + d, hit: true };
  }
  const ringQ = new THREE.Quaternion(), ringM = new THREE.Matrix4();
  function stepRings(dt) {
    const n = 4, h = dt / n;
    for (const s of ringState) {
      // velocity of the hook along the drum axis (from the recoil), and its change: the ring feels the opposite push
      const vz = -(s.hook.x - GRIP.x) * recoil.vy + (s.hook.y - GRIP.y) * recoil.vx;
      s.psv -= (vz - s.vz) / LEFF; s.vz = vz;
      for (let k = 0; k < n; k++) {
        s.alv += (-(G / LEFF) * Math.cos(s.al) * Math.cos(s.ps) - 3.2 * s.alv) * h;
        s.psv += ((G / LEFF) * Math.sin(s.al) * Math.sin(s.ps) - 2.4 * s.psv) * h;
        s.al += s.alv * h; s.ps += s.psv * h;
        const c = clampAl(s, s.al); if (c.hit) { s.al = c.al; s.alv *= -0.3; }
        if (Math.abs(s.ps) > 0.95) { s.ps = Math.sign(s.ps) * 0.95; s.psv *= -0.35; }
      }
    }
    placeRings();
  }
  function placeRings() {
    ringState.forEach((s, i) => {
      const dir = new V3(Math.cos(s.al) * Math.cos(s.ps), Math.sin(s.al) * Math.cos(s.ps), Math.sin(s.ps));
      let up = N.clone().addScaledVector(dir, -dir.z);
      if (up.lengthSq() < 1e-4) up.set(Math.cos(s.a), Math.sin(s.a), 0);
      up.normalize().applyAxisAngle(dir, s.spin);
      ringM.makeBasis(dir, up, new V3().crossVectors(dir, up));
      ringQ.setFromRotationMatrix(ringM);
      m4.compose(s.hook.clone().addScaledVector(dir, LR), ringQ, ONE);
      ringMesh.setMatrixAt(i, m4);
    });
    ringMesh.instanceMatrix.needsUpdate = true;
  }
  placeRings();

  // ------------------------------------------------------------------ playback state
  let soundOn = false;
  let t0 = performance.now() / 1000, idx = 0, loop = 0;
  const forceAdj = { M: 1, B: 1, K: 1, k: 1, t: 1 };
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
  let micPulse = 0, leds = 0;
  function onStrike(ev, now) {
    const st = STROKE[ev.s];
    const force = forceAdj[ev.s] || 1;
    hits.push({ x: st.tip[0], y: st.tip[1], t0: now, s: st.J * force });
    kickDrum(st.tip[0], st.tip[1], st.J * force);
    micPulse = 1;
    if (soundOn && typeof window.doyraHit === 'function') window.doyraHit(st.key);
    // what the microphone + classifier would report (simulated)
    const err = Math.round((rngSim() - 0.5) * 12);
    let heard = st.name, ok = true;
    if (ev.s === 'k' && rngSim() < 0.18) { heard = 'kichik bak'; ok = false; forceAdj.k = Math.min(1.25, forceAdj.k + 0.06); }
    else if (ev.s === 'k') forceAdj.k = Math.max(1, forceAdj.k - 0.02);
    if (ui.heard) { ui.heard.textContent = ok ? `${heard} ✓` : `${heard}, wanted ${st.name}`; ui.heard.classList.toggle('miss', !ok); }
    if (ui.err) ui.err.textContent = `${err >= 0 ? '+' : ''}${err} ms`;
    if (ui.force) ui.force.textContent = ok ? 'kept' : `+6% on the next ${st.name}`;
    if (ui.usul) ui.usul.textContent = ev.usul;
    leds = 1;
  }

  // ------------------------------------------------------------------ one step of the whole robot
  const mainStrikers = (c) => (c ? c.strikers.map((i) => main.hand.pads[i]) : []);
  const report = { lifted: 0, contactGap: 0 };
  function updateRobot(tp, now) {
    refreshDrumInv();
    const mp = mainPose(tp);
    const ms = mainStrikers(mp.contact);
    report.liftedMain = placeHand(main, mp, ms);
    const sp = sidePose(tp);
    const ss = sp.contact ? [second.hand.pads[3]] : [];
    report.liftedSide = placeHand(second, sp, ss);
    // fingertips pressing on the skin make a dent; everything else just keeps the skin below it
    const dents = [], probes = [];
    for (const pr of ms.concat(ss)) {
      const c = probeDrum(pr, new V3());
      const depth = SKIN - (c.z - pr.r);
      if (depth > 0) dents.push({ x: c.x, y: c.y, depth: depth * 0.9 });
    }
    for (const arm of [main, second]) for (const pr of arm.hand.probes) {
      const c = probeDrum(pr, new V3());
      if (c.z - pr.r < SKIN + 0.6 && Math.hypot(c.x, c.y) < RI + pr.r) probes.push({ c, r: pr.r });
    }
    return { dents, probes };
  }
  // ------------------------------------------------------------------ controls, sizing, loop
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -12, 0);
  controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = 0.07;
  controls.minPolarAngle = 0.9; controls.maxPolarAngle = 1.75; controls.minAzimuthAngle = -1.1; controls.maxAzimuthAngle = 1.1;
  controls.autoRotate = !reduced; controls.autoRotateSpeed = 0.35;
  let idle = 0;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(idle); ui.root && ui.root.classList.add('is-used'); });
  controls.addEventListener('end', () => { if (!reduced) idle = setTimeout(() => { controls.autoRotate = true; }, 6000); });

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const fit = 104 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const dist = fit / Math.min(1, camera.aspect / 1.4);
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
    while (idx < plan.events.length && plan.events[idx].t <= tp) { onStrike(plan.events[idx], now); idx++; renderPlan(); }
    if (reduced) tp = 0.15;
    stepDrum(dt);
    const { dents, probes } = updateRobot(tp, now);
    updateSkin(now, probes, dents);
    stepRings(dt);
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
  stepDrum(0); { const r0 = updateRobot(0.15, 0); updateSkin(0, r0.probes, r0.dents); } renderer.render(scene, camera);
  ui.root && ui.root.classList.add('is-live');

  // ------------------------------------------------------------------ self-check (open the page with ?robotdebug)
  if (location.search.includes('robotdebug')) {
    window.__rb = {
      main, second, STROKE, HOLD, plan, renderer, scene, camera, controls, probeRig, probeDrum, SKIN, mainPose, report,
      // step through a whole loop and measure: anything inside the drum, fingertips at the moment of each stroke,
      // arm reach, wrist bend, pinky against the ring finger
      check(step = 0.002) {
        const out = { handPen: 0, handPenAt: null, armPen: 0, armPenAt: null, liftAtContact: 0, gapAtHit: [], reach: 0, wrist: [0, 0], pinkyRing: 1e9 };
        recoil.bx = recoil.by = recoil.vx = recoil.vy = 0; stepDrum(0);
        const ringPr = second.hand.probes.filter((p) => p.part === 'f2'), pinkyPr = second.hand.probes.filter((p) => p.part === 'f3');
        for (let tp = 0; tp < plan.length; tp += step) {
          const r = updateRobot(tp, 0);
          for (const [arm, contact] of [[main, mainState.contact], [second, sideState.contact ? { strikers: [3] } : null]]) {
            for (const pr of arm.hand.probes) {
              const d = depthIn(probeDrum(pr, P0), pr.r);
              const exempt = (contact && contact.strikers.map((i) => arm.hand.pads[i]).includes(pr));
              if (!exempt && d > out.handPen) { out.handPen = d; out.handPenAt = { tp, part: pr.part, arm: arm === main ? 'main' : 'second' }; }
            }
            const ap = []; arm.armProbes(ap);
            for (const a of ap) { const d = depthIn(toDrum(a.p.clone().applyMatrix4(rig.matrixWorld)), a.r); if (d > out.armPen) { out.armPen = d; out.armPenAt = { tp, arm: arm === main ? 'main' : 'second' }; } }
            out.reach = Math.max(out.reach, arm.reachErr);
            out.wrist[arm === main ? 0 : 1] = Math.max(out.wrist[arm === main ? 0 : 1], arm.wristBend);
          }
          for (const a of pinkyPr) for (const b of ringPr) out.pinkyRing = Math.min(out.pinkyRing, probeRig(a).distanceTo(probeRig(b, P1)) - a.r - b.r);
        }
        for (const e of plan.events) {
          updateRobot(e.t, 0);
          const arm = e.s === 't' ? second : main;
          const pads = e.s === 't' ? [arm.hand.pads[3]] : STROKE[e.s].strikers.map((i) => arm.hand.pads[i]);
          const gaps = pads.map((pr) => { const c = probeDrum(pr, P0); return +(c.z - pr.r - SKIN).toFixed(3); });
          out.gapAtHit.push(e.s + ':' + Math.min(...gaps));
          out.liftAtContact = Math.max(out.liftAtContact, report.liftedMain || 0, report.liftedSide || 0);
        }
        return out;
      },
      pose(tp) { stepDrum(0); const r = updateRobot(tp, 0); updateSkin(0, r.probes, r.dents); renderer.render(scene, camera); },
      freeze() { run(false); },
    };
  }
}
