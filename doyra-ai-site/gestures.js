// Doyra AI: stroke diagrams for the four gesture slots.
// Each arch shows the doira from the front, the spot where the stroke lands,
// and the fingers that play it. Main hand in clay (ta), secondary hand in lapis (ka).
// Tapping a diagram plays the real recording through script.js (window.doyraHit).
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const C = { x: 200, y: 302 }, R = 140;           // drum centre and outer radius in the 400x500 box

  // where each stroke lands and which fingers play it
  const STROKES = {
    bum: {
      key: 'bum_main', hand: 'main', title: 'bum', syl: null,
      where: 'middle of the skin, fingers together',
      tip: { r: 0, a: 0 }, from: -62, fingers: [[-27, 0, 104], [-9, 8, 114], [9, 6, 110], [27, -6, 96]],
      zone: { r: 50, ring: false },
    },
    bak: {
      key: 'bak_main', hand: 'main', title: 'bak', syl: 'ta',
      where: 'near the rim, a sharp slap of the fingers',
      tip: { r: 110, a: -24 }, from: -58, fingers: [[-18, 4, 108], [0, 10, 116], [18, 4, 106]],
      zone: { r: 22, ring: true },
    },
    'kichik-bak': {
      key: 'kichik_bak_main', hand: 'main', title: 'kichik bak', syl: 'ta',
      where: 'near the rim, one finger, lighter',
      tip: { r: 116, a: 6 }, from: -52, fingers: [[0, 0, 110]], curled: [[-21, -66, 46], [-41, -72, 42], [-60, -80, 36]],
      zone: { r: 14, ring: true },
    },
    noxun: {
      key: 'noxun_secondary', hand: 'secondary', title: 'noxun', syl: 'ka',
      where: 'pinky of the holding hand, driven by the ring finger',
      tip: { r: 120, a: 196 }, from: 200, fingers: [[0, 0, 74]], curled: [[-19, -30, 50]], hold: true,
      zone: { r: 13, ring: true },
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

  function finger(g, x, y, len, w = 20) {
    // local frame: tip at (x, y), finger runs up (negative y) to its base
    el('rect', { x: x - w / 2, y: y - len, width: w, height: len, rx: w / 2, class: 'gd-finger' }, g);
    el('path', { d: `M${x - w / 2 + 5} ${y - 7} q${w / 2 - 5} -12 ${w - 10} 0`, class: 'gd-nail' }, g);
    el('line', { x1: x - w / 2 + 5, y1: y - len * 0.42, x2: x + w / 2 - 5, y2: y - len * 0.42, class: 'gd-crease' }, g);
  }

  // a hand in line art: palm, then the extended fingers, then any curled ones
  function hand(g, fingers, curled = [], w = 20) {
    const all = fingers.concat(curled);
    const xs = all.map(([dx]) => dx);
    const bases = fingers.map(([, dy, len]) => dy - len);
    const top = Math.min(...bases) - 62, bottom = Math.max(...bases) + 22;
    el('rect', { x: Math.min(...xs) - w / 2 - 8, y: top, width: Math.max(...xs) - Math.min(...xs) + w + 16, height: bottom - top, rx: 28, class: 'gd-palm' }, g);
    curled.forEach(([dx, dy, len]) => el('rect', { x: dx - w / 2, y: dy - len, width: w, height: len, rx: w / 2, class: 'gd-finger gd-curled' }, g));
    fingers.forEach(([dx, dy, len]) => finger(g, dx, dy, len, w));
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

    if (s.hold) {
      // the holding hand: thumb over the frame at the left, fingers behind it
      const hold = el('g', { class: 'gd-hold' }, svg);
      const th = polar(R - 6, 168);
      el('rect', { x: -40, y: th.y - 70, width: th.x - 12 + 40, height: 140, rx: 34, class: 'gd-palm' }, hold);
      el('rect', { x: th.x - 60, y: th.y - 12, width: 96, height: 24, rx: 12, class: 'gd-finger', transform: `rotate(-14 ${th.x} ${th.y})` }, hold);
    }

    // the striking fingers, in a frame rotated so they point at the tip
    const outer = el('g', { transform: `translate(${tip.x} ${tip.y}) rotate(${s.from + 90})` }, svg);
    const tapper = el('g', { class: 'gd-tapper' }, outer);
    hand(tapper, s.fingers, s.curled || [], s.hold ? 17 : 20);

    // labels
    const t = el('text', { x: 200, y: 88, class: 'gd-title', 'text-anchor': 'middle' }, svg);
    t.textContent = s.title;
    const sub = el('text', { x: 200, y: 118, class: 'gd-sub', 'text-anchor': 'middle' }, svg);
    sub.textContent = `${s.hand} hand${s.syl ? ' · ' + s.syl : ''}`;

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
