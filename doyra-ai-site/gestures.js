// Doyra AI: stroke diagrams for the four gesture slots.
// Each arch shows the doira from the front, the spot where the stroke lands,
// and the fingers that play it. Main hand in clay (ta), secondary hand in lapis (ka).
// Tapping a diagram plays the real recording through script.js (window.doyraHit).
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const C = { x: 200, y: 318 }, R = 118;
  const K = 0.8;                                     // hand scale           // drum centre and outer radius in the 400x500 box

  // where each stroke lands and which fingers play it.
  // finger: [dx, dy, len, rot, kind]; kind: 'strike' (hits the skin), 'rest' (held back),
  // 'curl' (folded), 'pinky' (noxun: pressed on the ring finger, then released).
  const STROKES = {
    bum: {
      key: 'bum_main', hand: 'main', title: 'bum', syl: null,
      where: 'a little off the centre of the skin, fingers together',
      note: 'fingers together, a little off centre',
      tip: { r: 34, a: -30 }, from: -62,
      fingers: [[-27, -4, 100, 0, 'strike'], [-9, 6, 112, 0, 'strike'], [9, 4, 108, 0, 'strike'], [27, -8, 92, 0, 'strike']],
      zone: { r: 32 },
    },
    bak: {
      key: 'bak_main', hand: 'main', title: 'bak', syl: 'ta',
      where: 'between the middle and the rim, four fingers open',
      note: 'four fingers open',
      tip: { r: 66, a: -24 }, from: -60,
      fingers: [[-48, -10, 100, 13, 'strike'], [-16, 4, 112, 4, 'strike'], [16, 2, 106, -4, 'strike'], [48, -14, 88, -13, 'strike']],
      zone: { r: 30 },
    },
    'kichik-bak': {
      key: 'kichik_bak_main', hand: 'main', title: 'kichik bak', syl: 'ta',
      where: 'same area as bak, ring finger only, lighter',
      note: 'ring finger only',
      tip: { r: 70, a: -20 }, from: -58,
      fingers: [[-40, -64, 48, 0, 'curl'], [-20, -70, 52, 0, 'curl'], [0, 0, 104, 0, 'strike'], [20, -58, 42, 0, 'curl']],
      label: { finger: 2, text: 'ring' },
      zone: { r: 13 },
    },
    noxun: {
      key: 'noxun_secondary', hand: 'secondary', title: 'noxun', syl: 'ka',
      where: 'pinky of the holding hand: pressed on the ring finger, then let go',
      note: 'pinky pushes off the ring finger',
      tip: { r: 94, a: 194 }, from: 196, hold: true,
      fingers: [[0, 0, 62, 0, 'pinky'], [-19, -6, 74, 0, 'rest'], [-38, -12, 78, 0, 'rest']],
      label: { finger: 0, text: 'pinky' },
      zone: { r: 11 },
    },
  };

  const el = (name, attrs = {}, parent) => {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  };
  const polar = (r, a) => ({ x: C.x + r * Math.cos(a * Math.PI / 180), y: C.y + r * Math.sin(a * Math.PI / 180) });

  function drum(svg, id) {
    const defs = el('defs', {}, svg);
    const sk = el('radialGradient', { id: `skin-${id}`, cx: '45%', cy: '42%', r: '62%' }, defs);
    [['0', '#f3e4c2'], ['0.7', '#e6cf9f'], ['0.92', '#cfae76'], ['1', '#a8814c']].forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, sk));
    const glow = el('radialGradient', { id: `glow-${id}` }, defs);
    el('stop', { offset: '0', 'stop-color': 'currentColor', 'stop-opacity': '.35' }, glow);
    el('stop', { offset: '1', 'stop-color': 'currentColor', 'stop-opacity': '0' }, glow);
    el('ellipse', { cx: C.x + 6, cy: C.y + R + 18, rx: R * 0.9, ry: 12, fill: 'rgba(27,26,46,.10)' }, svg);  // soft shadow
    el('circle', { cx: C.x, cy: C.y, r: R, fill: '#5e3820' }, svg);                                         // frame
    el('circle', { cx: C.x, cy: C.y, r: R - 5, fill: 'none', stroke: '#c9a052', 'stroke-width': 1.5 }, svg);
    for (let i = 0; i < 24; i++) {                                                                          // inlay
      const p = polar(R - 2.6, i * 15);
      el('rect', { x: p.x - 3, y: p.y - 3, width: 6, height: 6, fill: i % 2 ? '#1f4aa8' : '#efe4cc', transform: `rotate(${i * 15 + 45} ${p.x} ${p.y})` }, svg);
    }
    el('circle', { cx: C.x, cy: C.y, r: R - 9, fill: `url(#skin-${id})` }, svg);                            // skin
    el('circle', { cx: C.x, cy: C.y, r: R - 9, fill: 'none', stroke: 'rgba(120,80,40,.25)', 'stroke-width': 6 }, svg);
  }

  function finger(g, x, y, len, w, cls) {
    // local frame: tip at (x, y), finger runs up (negative y) to its base
    el('rect', { x: x - w / 2, y: y - len, width: w, height: len, rx: w / 2, class: `gd-finger ${cls}` }, g);
    if (cls !== 'gd-curl') {
      el('path', { d: `M${x - w / 2 + 5} ${y - 7} q${w / 2 - 5} -12 ${w - 10} 0`, class: 'gd-nail' }, g);
      el('line', { x1: x - w / 2 + 5, y1: y - len * 0.42, x2: x + w / 2 - 5, y2: y - len * 0.42, class: 'gd-crease' }, g);
    }
  }

  // a hand in line art: palm first, then the fingers; returns the pinky group for noxun
  function hand(g, fingers, w) {
    const xs = fingers.map(([dx]) => dx);
    const bases = fingers.filter((f) => f[4] !== 'curl').map(([, dy, len]) => dy - len);
    const top = Math.min(...bases) - 62, bottom = Math.max(...bases) + 24;
    el('rect', { x: Math.min(...xs) - w / 2 - 10, y: top, width: Math.max(...xs) - Math.min(...xs) + w + 20, height: bottom - top, rx: 28, class: 'gd-palm' }, g);
    let pinky = null;
    // the pinky is drawn first so the ring finger lies over it when pressed
    fingers.slice().sort((p, q) => (p[4] === 'pinky' ? -1 : q[4] === 'pinky' ? 1 : 0)).forEach(([dx, dy, len, rot, kind]) => {
      const base = { x: dx, y: dy - len };
      const fg = el('g', { transform: `rotate(${rot} ${base.x} ${base.y})` }, g);
      const inner = kind === 'pinky' ? (pinky = el('g', { class: 'gd-flick' }, fg)) : fg;
      finger(inner, dx, dy, len, kind === 'pinky' ? w - 3 : w, kind === 'curl' ? 'gd-curl' : kind === 'strike' || kind === 'pinky' ? 'gd-strike' : 'gd-rest');
    });
    return pinky;
  }

  function build(btn) {
    const s = STROKES[btn.dataset.gesture];
    if (!s) return;
    const id = btn.dataset.gesture;
    const svg = el('svg', { viewBox: '0 0 400 500', 'aria-hidden': 'true', class: `gd gd--${s.hand}` });
    drum(svg, id);

    const tip = polar(s.tip.r, s.tip.a);
    // strike zone
    el('circle', { cx: tip.x, cy: tip.y, r: s.zone.r * 1.9, fill: `url(#glow-${id})`, class: 'gd-zone' }, svg);
    el('circle', { cx: tip.x, cy: tip.y, r: s.zone.r, class: 'gd-target' }, svg);
    const ripple = el('circle', { cx: tip.x, cy: tip.y, r: s.zone.r, class: 'gd-ripple' }, svg);
    ripple.style.transformOrigin = `${tip.x}px ${tip.y}px`;

    // the striking fingers, in a frame rotated so they point at the tip
    const rot = s.from + 90;
    const outer = el('g', { transform: `translate(${tip.x} ${tip.y}) rotate(${rot}) scale(${K})` }, svg);
    const tapper = el('g', { class: s.hold ? 'gd-still' : 'gd-tapper' }, outer);
    hand(tapper, s.fingers, s.hold ? 18 : 20);
    if (s.label) {
      // name the playing finger, in page coordinates so the text stays upright
      const [dx, dy, len] = s.fingers[s.label.finger];
      const lx = (dx + 40) * K, ly = (dy - len * 0.55) * K, t = rot * Math.PI / 180;
      const gx = tip.x + lx * Math.cos(t) - ly * Math.sin(t), gy = tip.y + lx * Math.sin(t) + ly * Math.cos(t);
      const lt = el('text', { x: gx, y: gy, class: 'gd-flabel', 'text-anchor': 'middle' }, svg);
      lt.textContent = s.label.text;
    }

    // labels
    const t = el('text', { x: 200, y: 92, class: 'gd-title', 'text-anchor': 'middle' }, svg);
    t.textContent = s.title;
    const sub = el('text', { x: 200, y: 122, class: 'gd-sub', 'text-anchor': 'middle' }, svg);
    sub.textContent = `${s.hand} hand${s.syl ? ' · ' + s.syl : ''}`;
    const note = el('text', { x: 200, y: 146, class: 'gd-note', 'text-anchor': 'middle' }, svg);
    note.textContent = s.note;

    btn.prepend(svg);
    btn.setAttribute('aria-label', `Play ${s.title}, ${s.hand} hand: ${s.where}`);
    const cap = btn.closest('figure').querySelector('figcaption');
    if (cap) cap.textContent = `${s.title} · ${s.where}`;

    btn.addEventListener('click', () => {
      if (typeof window.doyraHit === 'function') window.doyraHit(s.key);
      btn.classList.remove('is-hit'); void btn.offsetWidth; btn.classList.add('is-hit');
    });
    btn.addEventListener('animationend', (e) => { if (e.animationName === 'gd-hit') btn.classList.remove('is-hit'); });
  }

  document.querySelectorAll('.gesture-diagram').forEach(build);

  // only animate while on screen
  const io = 'IntersectionObserver' in window && new IntersectionObserver((es) => {
    es.forEach((e) => e.target.classList.toggle('is-on', e.isIntersecting));
  });
  document.querySelectorAll('.gesture-diagram').forEach((b) => (io ? io.observe(b) : b.classList.add('is-on')));
})();
