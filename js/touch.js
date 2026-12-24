'use strict';
/* ============================================================
   touch.js — on-screen controls for phones and tablets, and
   gamepads. Both feed the same input as the keyboard.
   ============================================================ */

/* A finger (or pointer) anywhere on the pad picks directions by where it is,
   so it can slide between them and hold two at once. */
function padCodes(dx, dy, size) {
  const dead = size * 0.13, codes = [];
  if (dx < -dead) codes.push('KeyA'); else if (dx > dead) codes.push('KeyD');
  if (dy < -dead * 1.6) codes.push('KeyW'); else if (dy > dead * 1.6) codes.push('KeyS');
  return codes;
}

function bindTouch() {
  const press = (code, on) => {
    if (on && !INPUT.down[code]) INPUT.pressed[code] = true;
    INPUT.down[code] = on;
  };
  const pad = document.getElementById('touch-pad');
  let finger = null, held = [];
  const steer = e => {
    const r = pad.getBoundingClientRect();
    const codes = e ? padCodes(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, r.width) : [];
    held.filter(c => !codes.includes(c)).forEach(c => press(c, false));
    codes.forEach(c => press(c, true));
    held = codes;
    for (const c of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) pad.classList.toggle('on-' + c, codes.includes(c));
  };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); ensureAudio(); finger = e.pointerId; pad.setPointerCapture(finger); steer(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === finger) steer(e); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    pad.addEventListener(type, e => { if (e.pointerId === finger) { finger = null; steer(null); } });
  }
  document.querySelectorAll('#touch [data-key]').forEach(b => {
    const set = on => { b.dataset.key.split(' ').forEach(code => press(code, on)); b.classList.toggle('on', on); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); ensureAudio(); set(true); });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(type, () => set(false));
  });
  document.getElementById('touch').addEventListener('contextmenu', e => e.preventDefault());

  const show = () => document.body.classList.add('touch');
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) show();
  window.addEventListener('touchstart', show, { once: true, passive: true });
}

/* Standard gamepad layout: stick or d-pad to move, A light, B heavy,
   X special, Y weapon, shoulders block, Start pause. */
const PAD_BUTTONS = [[0, 'LP'], [1, 'HP'], [2, 'SP'], [3, 'WP'], [4, 'BL'], [5, 'BL'], [6, 'BL'], [7, 'BL'],
  [12, 'U'], [13, 'D'], [14, 'L'], [15, 'R']];
let padStart = false;
function gamepadBits(only) {
  if (!navigator.getGamepads) return 0;
  let bits = 0, start = false;
  const pads = Array.from(navigator.getGamepads()).filter(g => g && g.connected);
  for (const g of only === undefined ? pads : pads.slice(only, only + 1)) {
    for (const [i, name] of PAD_BUTTONS) if (g.buttons[i] && g.buttons[i].pressed) bits |= BTN[name];
    const [x = 0, y = 0] = g.axes;
    if (x < -0.4) bits |= BTN.L; else if (x > 0.4) bits |= BTN.R;
    if (y < -0.6) bits |= BTN.U; else if (y > 0.5) bits |= BTN.D;
    if (g.buttons[9] && g.buttons[9].pressed) start = true;
  }
  if (only === 1) return bits;                     // only the first gamepad pauses
  if (start && !padStart) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
  padStart = start;
  return bits;
}
