'use strict';
/* ============================================================
   artsdraw.js — how the classes look. Cosmetic only. Every element
   has its own matter (flames, crystals, drops, leaves, bolts, runes,
   smoke), drawn with the same dark outline as the fighters.
   ============================================================ */

/* light, mid, dark */
const PAL = {
  fogo:     ['#fff1a8', '#ff7a18', '#a8200d'],
  gelo:     ['#ffffff', '#86e4ff', '#1d6c9c'],
  natureza: ['#dcff8f', '#4fae3a', '#1c4f20'],
  raio:     ['#ffffff', '#ffe23a', '#a86f00'],
  agua:     ['#e8fcff', '#2f9bff', '#0c3b8e'],
  arcano:   ['#fbe6ff', '#b765ff', '#46178a'],
  sombra:   ['#c7a2ff', '#57277f', '#12051d'],
};


const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const wob = (t, seed) => Math.sin(t * 13 + seed * 7.1);
const noise = n => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };

/* Soft light behind a thing. */
function halo(ctx, el, x, y, r, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = el === 'sombra' ? 'source-over' : 'lighter';
  stamp(ctx, rgba(PAL[el][el === 'sombra' ? 2 : 1], 1), x, y, r, alpha);
  ctx.restore();
}

function ink(ctx, fill, width = 1.8) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#17101a'; ctx.lineWidth = width * 2; ctx.stroke();
  ctx.fillStyle = fill; ctx.fill();
}

/* ---------------- one piece of each element's matter ---------------- */

function flame(ctx, x, y, w, h, t, seed = 0) {
  const lean = wob(t, seed) * w * 0.5;
  ctx.save();
  [[1, PAL.fogo[2]], [0.72, PAL.fogo[1]], [0.4, PAL.fogo[0]]].forEach(([k, color]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w * k, y);
    ctx.bezierCurveTo(x - w * k * 1.1, y - h * k * 0.45, x - w * k * 0.2 + lean, y - h * k * 0.55, x + lean * k, y - h * k);
    ctx.bezierCurveTo(x + w * k * 0.3 + lean, y - h * k * 0.55, x + w * k * 1.1, y - h * k * 0.45, x + w * k, y);
    ctx.quadraticCurveTo(x, y + w * k * 0.7, x - w * k, y);
    ctx.fill();
  });
  ctx.restore();
}

function crystal(ctx, el, x, y, len, width, angle) {
  const [hi, mid, dark] = PAL[el];
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);                // points along -y
  ctx.beginPath(); ctx.moveTo(-width, 0); ctx.lineTo(-width * 0.75, -len * 0.55); ctx.lineTo(0, -len); ctx.lineTo(width * 0.75, -len * 0.5); ctx.lineTo(width, 0); ctx.closePath();
  ink(ctx, mid, 1.3);
  ctx.beginPath(); ctx.moveTo(-width, 0); ctx.lineTo(-width * 0.75, -len * 0.55); ctx.lineTo(0, -len); ctx.lineTo(-width * 0.1, 0); ctx.fillStyle = hi; ctx.globalAlpha *= 0.75; ctx.fill();
  ctx.beginPath(); ctx.moveTo(width * 0.2, 0); ctx.lineTo(width * 0.75, -len * 0.5); ctx.lineTo(width, 0); ctx.fillStyle = dark; ctx.fill();
  ctx.restore();
}

function drop(ctx, x, y, r, angle) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);                // tail points along -x
  ctx.beginPath(); ctx.moveTo(-r * 2.4, 0); ctx.quadraticCurveTo(-r * 0.4, -r, r * 0.2, -r); ctx.arc(r * 0.2, 0, r, -Math.PI / 2, Math.PI / 2); ctx.quadraticCurveTo(-r * 0.4, r, -r * 2.4, 0);
  ink(ctx, PAL.agua[1], 0.9);
  ctx.beginPath(); ctx.arc(r * 0.35, -r * 0.35, r * 0.32, 0, TAU); ctx.fillStyle = PAL.agua[0]; ctx.fill();
  ctx.restore();
}

function leaf(ctx, x, y, size, angle) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.beginPath(); ctx.moveTo(-size, 0); ctx.quadraticCurveTo(0, -size * 0.75, size, 0); ctx.quadraticCurveTo(0, size * 0.75, -size, 0);
  ink(ctx, PAL.natureza[1], 0.9);
  ctx.beginPath(); ctx.moveTo(-size, 0); ctx.lineTo(size * 0.7, 0); ctx.strokeStyle = PAL.natureza[0]; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}

/* Jagged lightning from one point to another; reshapes a few times a second. */
function bolt(ctx, x0, y0, x1, y1, t, width = 5, el = 'raio') {
  const tick = Math.floor(t * 22);
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  const steps = Math.max(3, Math.round(len / 24));
  const path = [[x0, y0]];
  for (let i = 1; i < steps; i++) {
    const k = i / steps, off = (noise(tick + i * 9.7 + x0) - 0.5) * Math.min(34, len * 0.3);
    path.push([x0 + (x1 - x0) * k + nx * off, y0 + (y1 - y0) * k + ny * off]);
  }
  path.push([x1, y1]);
  ctx.save();
  ctx.lineJoin = 'miter';
  for (const [w, color, comp] of [[width * 2.8, rgba(PAL[el][1], 0.3), 'lighter'], [width, PAL[el][1], 'source-over'], [width * 0.4, PAL[el][0], 'source-over']]) {
    ctx.globalCompositeOperation = comp;
    ctx.lineWidth = w; ctx.strokeStyle = color;
    ctx.beginPath(); path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  }
  ctx.restore();
}

function rune(ctx, x, y, r, angle) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
  ctx.strokeStyle = PAL.arcano[1]; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.87, r * 0.5); ctx.lineTo(-r * 0.87, r * 0.5); ctx.closePath();
  ctx.moveTo(0, r); ctx.lineTo(r * 0.87, -r * 0.5); ctx.lineTo(-r * 0.87, -r * 0.5); ctx.closePath();
  ctx.strokeStyle = PAL.arcano[0]; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
}

function puff(ctx, x, y, r, alpha) {
  halo(ctx, 'sombra', x, y, r, alpha);
  halo(ctx, 'sombra', x + r * 0.3, y - r * 0.3, r * 0.6, alpha);
}

/* One particle of an element, heading along `angle`. */
function matter(ctx, el, x, y, size, angle, t, seed) {
  if (el === 'fogo') flame(ctx, x, y + size, size * 0.7, size * 2.4, t, seed);
  else if (el === 'gelo') crystal(ctx, el, x, y, size * 2.4, size * 0.55, angle + Math.PI / 2);
  else if (el === 'agua') drop(ctx, x, y, size * 0.7, angle);
  else if (el === 'natureza') leaf(ctx, x, y, size * 1.3, angle + wob(t, seed) * 0.5);
  else if (el === 'raio') bolt(ctx, x, y, x + Math.cos(angle) * size * 3, y + Math.sin(angle) * size * 3, t + seed, size * 0.35);
  else if (el === 'arcano') rune(ctx, x, y, size * 0.9, t * 3 + seed);
  else puff(ctx, x, y, size * 2.2, 0.75);
}

/* Matter thrown outwards from a point; k goes 0 → 1. */
function burstMatter(ctx, el, x, y, reach, k, t, count = 9) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - k * k);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + noise(i) * 0.7;
    const d = reach * (0.3 + k * 0.8) * (0.7 + noise(i + 3) * 0.5);
    ctx.globalAlpha = Math.max(0, 1 - k * k);
    matter(ctx, el, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8 + k * k * 26, 7, a, t, i);
  }
  ctx.restore();
}

/* ---------------- projectiles and things on stage ---------------- */

function arrowShape(ctx, el, len = 40) {                 // tip at +12, points to +x
  ctx.beginPath(); ctx.rect(-len + 12, -1.6, len - 12, 3.2); ink(ctx, '#c9a06a', 0.9);
  ctx.beginPath(); ctx.moveTo(-1, -6); ctx.lineTo(13, 0); ctx.lineTo(-1, 6); ctx.closePath(); ink(ctx, PAL[el][0], 1);
  ctx.beginPath(); ctx.moveTo(-len + 10, -7); ctx.lineTo(-len + 22, 0); ctx.lineTo(-len + 10, 7); ctx.lineTo(-len + 15, 0); ctx.closePath(); ink(ctx, PAL[el][1], 1);
}

function trail(ctx, el, len, size, t) {                  // drawn behind, along -x
  halo(ctx, el, 0, 0, size * 2.6, 0.6);
  ctx.save();
  if (el !== 'sombra') ctx.globalCompositeOperation = 'lighter';
  smear(ctx, 0, 0, len, size, parseInt(({ fogo: 24, gelo: 194, natureza: 105, raio: 50, agua: 212, arcano: 275, sombra: 278 })[el], 10), 0.8);
  ctx.restore();
  for (let i = 0; i < 3; i++) {
    const k = (t * 3 + i / 3) % 1;
    ctx.globalAlpha = 1 - k;
    matter(ctx, el, -12 - k * len * 0.8, wob(t, i) * size * 1.2, size * 0.55 * (1 - k * 0.5), 0, t, i);
  }
  ctx.globalAlpha = 1;
}

const DRAW = {
  faca(ctx, p, t) { trail(ctx, p.el, 62, 7, t); stampWeapon(ctx, 'faca', p.hue, -18, 0, 0); halo(ctx, p.el, 14, 0, 14, 0.6); },
  boomerang(ctx, p, t) {
    halo(ctx, 'agua', 0, 0, 34, 0.7);
    ctx.save(); ctx.rotate(t * 17);
    ctx.strokeStyle = PAL.agua[1]; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 24, 0.3, 2.6); ctx.stroke();
    ctx.strokeStyle = PAL.agua[0]; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 24, 0.5, 2.2); ctx.stroke();
    stampWeapon(ctx, 'faca', p.hue, -16, 0, 0, 1.15);
    ctx.restore();
    for (let i = 0; i < 4; i++) drop(ctx, Math.cos(t * 17 + i * 1.6) * 28, Math.sin(t * 17 + i * 1.6) * 20, 3.2, t * 17 + i * 1.6 + 1.6);
  },
  orbit(ctx, p, t) {
    const a = p.shot ? Math.atan2(p.vy, Math.abs(p.vx)) : -Math.PI / 2 + wob(t, p.ox) * 0.1;
    halo(ctx, 'arcano', 0, 0, 26, 0.8);
    if (p.shot) trail(ctx, 'arcano', 46, 6, t); else rune(ctx, 0, 0, 17, t * 2 + p.ox);
    ctx.save(); ctx.rotate(a); stampWeapon(ctx, 'faca', p.hue, -16, 0, 0); ctx.restore();
  },
  espinho(ctx, p, t) {
    const grow = Math.min(1, (18 - p.life) / 4) * Math.min(1, p.life / 5);
    if (grow <= 0) return;
    halo(ctx, p.el, 0, 14, 40, 0.55);
    for (const [dx, h, w, lean] of [[-15, 40, 8, -0.35], [15, 48, 9, 0.32], [0, 70, 12, (noise(p.x) - 0.5) * 0.3]]) {
      crystal(ctx, p.el, dx, 26, h * grow, w, lean);
    }
    for (let i = 0; i < 2; i++) matter(ctx, p.el, (noise(p.x + i) - 0.5) * 44, -20 - (18 - p.life) * 2 - i * 14, 4, -Math.PI / 2, t, i);
  },
  lava(ctx, p, t) {
    const age = 24 - p.life, grow = Math.min(1, age / 5) * Math.min(1, p.life / 6);
    halo(ctx, 'fogo', 0, 40, 74, 0.8 * grow);
    flame(ctx, -13, 76, 17, 104 * grow, t, 1); flame(ctx, 14, 76, 16, 94 * grow, t, 2); flame(ctx, 0, 76, 27, 164 * grow, t, 3);
    for (let i = 0; i < 6; i++) {
      const a = noise(i + p.x) - 0.5;
      ctx.beginPath(); ctx.arc(a * 70, 60 - age * (3 + noise(i) * 5), 3.4, 0, TAU); ink(ctx, PAL.fogo[i % 2], 0.8);
    }
  },
  raiz(ctx, p) {
    const grow = Math.min(1, (40 - p.life) / 6) * Math.min(1, p.life / 8);
    halo(ctx, 'natureza', 0, 14, 46, 0.6 * grow);
    for (let i = -2; i <= 2; i++) vine(ctx, i * 17, 22, i * 6, 22 - (48 + (i % 2 ? 14 : 30)) * grow, i < 0 ? 16 : -16, 6);
  },
  trovao(ctx, p, t) {                                    // centre is 200 above the floor
    bolt(ctx, -10, -260, 0, 198, t, 9); bolt(ctx, 14, -260, 4, 198, t + 0.37, 4);
    halo(ctx, 'raio', 0, 194, 80, 0.9);
    for (let i = 0; i < 4; i++) bolt(ctx, 0, 196, (i - 1.5) * 46, 188 - noise(i) * 30, t + i, 3);
  },
  onda(ctx, p, t) {                                      // floor is at +34
    halo(ctx, 'agua', 0, 0, 60, 0.55);
    [[1, PAL.agua[2]], [0.8, PAL.agua[1]], [0.45, '#7fd0ff']].forEach(([k, color], i) => {
      ctx.beginPath();
      ctx.moveTo(-96 * k, 34);
      ctx.bezierCurveTo(-46 * k, 34 - 20 * k, -20 * k, 34 - 96 * k - wob(t, i) * 4, 16, 34 - 82 * k);
      ctx.bezierCurveTo(46, 34 - 74 * k, 44 * k, 34 - 44 * k, 22 * k, 34 - 40 * k);
      ctx.bezierCurveTo(40 * k, 34 - 56 * k, 26 * k, 34 - 58 * k, 14 * k, 34 - 48 * k);
      ctx.quadraticCurveTo(34 * k, 34 - 10 * k, 40, 34);
      ctx.closePath();
      if (i === 0) ink(ctx, color, 1.5); else { ctx.fillStyle = color; ctx.fill(); }
    });
    ctx.strokeStyle = PAL.agua[0]; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-42, -16); ctx.quadraticCurveTo(-6, -58, 26, -44); ctx.stroke();
    for (let i = 0; i < 7; i++) drop(ctx, 14 + noise(i) * 34 + wob(t, i) * 4, -46 - noise(i + 5) * 26, 2.6 + noise(i) * 2, 0.6 - noise(i));
  },
  brasa(ctx, p, t) {                                     // floor is at +12
    const fade = Math.min(1, p.life / 30);
    halo(ctx, 'fogo', 0, 2, 52, 0.7 * fade);
    for (let i = 0; i < 5; i++) flame(ctx, -24 + i * 12, 12, 9, (20 + noise(i) * 18) * fade, t * 1.2, i);
  },
  fantasma(ctx, p, t, m) {
    const swing = p.swing !== undefined ? clamp((m.frame - p.swing) / 14, 0, 1) : 1;
    halo(ctx, 'arcano', 0, 0, 46, 0.75);
    rune(ctx, -8, 4, 22, t * 2.5);
    ctx.save();
    ctx.rotate(swing < 1 ? -1.6 + swing * 2.9 : -0.9 + wob(t / 6, 1) * 0.15);
    ctx.globalAlpha = 0.85;
    stampWeapon(ctx, 'espada', 275, 2, 0, 0);
    ctx.restore();
    if (swing < 1) { ctx.strokeStyle = rgba(PAL.arcano[1], 1 - swing); ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(0, 0, 66, -1.5, -1.5 + swing * 2.8); ctx.stroke(); }
  },
  foice(ctx, p, t) { crescent(ctx, 'sombra', 54, t); },
  lamina(ctx, p, t) { crescent(ctx, p.el, 52, t); },
  muro(ctx, p) {                                         // floor is at +62
    const grow = Math.min(1, (300 - p.life) / 10) * Math.min(1, p.life / 10);
    halo(ctx, 'gelo', 0, 10, 72, 0.5 * grow);
    for (const [dx, h, w, lean] of [[-13, 98, 10, -0.08], [12, 112, 11, 0.1], [-3, 134, 13, 0], [17, 58, 8, 0.4], [-17, 50, 8, -0.4]]) crystal(ctx, 'gelo', dx, 64, h * grow, w, lean);
  },
  lancaraio(ctx, p, t) {
    halo(ctx, 'raio', 20, 0, 34, 0.8);
    bolt(ctx, -130, 6, 10, 0, t, 5); bolt(ctx, -96, -8, 0, 0, t + 0.5, 3);
    stampWeapon(ctx, 'lanca', 50, -28, 0, 0);
  },
  redemoinho(ctx, p, t) {                                // floor is at +14
    const grow = Math.min(1, (170 - p.life) / 14) * Math.min(1, p.life / 14);
    halo(ctx, 'agua', 0, 4, 90, 0.55 * grow);
    for (let i = 0; i < 5; i++) {
      const k = i / 4, rx = (24 + k * 58) * grow, y = 12 - (1 - k) * 4 - i * 9;
      ctx.lineWidth = 7 - i; ctx.strokeStyle = [PAL.agua[2], PAL.agua[1], '#7fd0ff', PAL.agua[1], PAL.agua[0]][i];
      ctx.beginPath(); ctx.ellipse(0, y, rx, 5 + k * 8, 0, t * (9 - i) % TAU, (t * (9 - i)) % TAU + 4.6); ctx.stroke();
    }
    for (let i = 0; i < 6; i++) { const a = t * 6 + i; drop(ctx, Math.cos(a) * 62 * grow, -8 + Math.sin(a) * 10 - noise(i) * 30, 3, a + 1.6); }
  },
  fenix(ctx, p, t) {
    halo(ctx, 'fogo', 0, 0, 62, 0.85);
    for (const side of [-1, 1]) {
      const flap = wob(t * 1.3, 0) * 12;
      ctx.beginPath();
      ctx.moveTo(6, side * 4);
      ctx.quadraticCurveTo(-4, side * (34 + flap), -46, side * (40 + flap));
      ctx.quadraticCurveTo(-26, side * 26, -40, side * 22); ctx.quadraticCurveTo(-20, side * 16, -30, side * 8);
      ctx.quadraticCurveTo(-10, side * 8, 6, side * 4);
      ink(ctx, PAL.fogo[1], 1.3);
      ctx.beginPath(); ctx.moveTo(2, side * 5); ctx.quadraticCurveTo(-8, side * (24 + flap * 0.7), -30, side * (30 + flap * 0.7)); ctx.quadraticCurveTo(-10, side * 12, 2, side * 5);
      ctx.fillStyle = PAL.fogo[0]; ctx.fill();
    }
    for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(-14, 0); ctx.rotate(-Math.PI / 2); flame(ctx, (i - 1) * 7, 0, 8, 48 - Math.abs(i - 1) * 14, t, i); ctx.restore(); }
    ctx.beginPath(); ctx.ellipse(2, 0, 17, 7.5, 0, 0, TAU); ink(ctx, PAL.fogo[1], 1.3);
    ctx.beginPath(); ctx.arc(19, -2, 7, 0, TAU); ink(ctx, PAL.fogo[0], 1.2);
    ctx.beginPath(); ctx.moveTo(24, -4); ctx.lineTo(35, -1); ctx.lineTo(24, 2); ctx.closePath(); ink(ctx, '#ffd23a', 1);
    ctx.beginPath(); ctx.arc(21, -4, 1.6, 0, TAU); ctx.fillStyle = '#3a0a00'; ctx.fill();
  },
  boreal(ctx, p, t) { trail(ctx, 'gelo', 80, 8, t); arrowShape(ctx, 'gelo'); crystal(ctx, 'gelo', 2, -3, 18, 4, -0.5); crystal(ctx, 'gelo', 2, 3, 18, 4, Math.PI + 0.5); },
  torre(ctx, p, t, m) {                                  // floor is at +30
    const grow = Math.min(1, (320 - p.life) / 16) * Math.min(1, p.life / 16);
    const d = m.fighters[1 - p.owner], dir = d.x >= p.x ? 1 : -1;
    halo(ctx, 'natureza', 0, 0, 52, 0.5 * grow);
    ctx.save(); ctx.translate(0, 30); ctx.scale(dir * grow, grow);
    vine(ctx, -8, 0, -2, -46, -14, 7); vine(ctx, 9, 0, 3, -50, 14, 7);
    for (const a of [-2.5, -0.6]) leaf(ctx, Math.cos(a) * 17, -12, 11, a);
    const bite = p.age % 64 > 16 && p.age % 64 < 30 ? 1 : 0;
    ctx.beginPath(); ctx.ellipse(2, -56, 17, 15, 0, 0, TAU); ink(ctx, '#3f8f31', 1.5);
    ctx.beginPath(); ctx.moveTo(4, -58); ctx.lineTo(24 + bite * 4, -66); ctx.lineTo(20, -56); ctx.lineTo(24 + bite * 4, -46); ctx.lineTo(4, -54); ctx.closePath(); ink(ctx, '#c4385a', 1.2);
    ctx.beginPath(); ctx.arc(-1, -61, 3, 0, TAU); ctx.fillStyle = PAL.natureza[0]; ctx.fill();
    for (const [x, a] of [[-12, -0.9], [-2, 0], [9, 0.8]]) crystal(ctx, 'natureza', x, -67, 14, 4, a);
    ctx.restore();
  },
  espinheiro(ctx, p, t) { trail(ctx, 'natureza', 36, 5, t); crystal(ctx, 'natureza', -10, 0, 30, 5.5, Math.PI / 2); },
  faisca(ctx, p, t) {                                    // floor is at +44
    halo(ctx, 'raio', 0, 34, 46, 0.85);
    bolt(ctx, -26, 42, 0, -46, t, 5); bolt(ctx, 0, -46, 26, 42, t + 0.4, 5); bolt(ctx, 0, -20, 4, 44, t + 0.2, 3);
  },
  rajada(ctx, p, t) {
    ctx.strokeStyle = PAL.natureza[0]; ctx.lineCap = 'round';
    halo(ctx, 'natureza', 0, 0, 30, 0.45);
    for (let i = 0; i < 3; i++) { ctx.lineWidth = 3.5 - i; ctx.beginPath(); ctx.arc(-16 - i * 13, 0, 22 - i * 4, -1.1, 1.1); ctx.stroke(); }
    leaf(ctx, -30, Math.sin(t * 20) * 12, 6, t * 9);
  },
  mao(ctx, p) {                                          // floor is at +16
    const grow = Math.min(1, (46 - p.life) / 8) * Math.min(1, p.life / 8);
    halo(ctx, 'sombra', 0, 16, 40, 0.8);
    ctx.translate(0, 18); ctx.scale(1, grow);
    part(ctx, [[-11, 0], [-9, -34], [-18, -48], [-14, -54], [-7, -44], [-9, -68], [-3, -70], [0, -48], [2, -74], [8, -73], [7, -47], [13, -66], [18, -63], [12, -38], [11, 0]], '#8aa76a', [[[[0, 0], [4, -46], [16, -62], [12, 0]], '#5e7a46']]);
    for (const [x, y] of [[-6, -20], [4, -28]]) { ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.lineTo(x + 3, y + 3); ctx.stroke(); }
  },
  sopro(ctx, p, t) {
    halo(ctx, p.el, 0, 0, 46, 0.8);
    for (let i = 0; i < 9; i++) {
      const k = i / 9, a = Math.sin(t * 17 + i * 2.3);
      matter(ctx, p.el, -k * 66 + a * 4, a * (8 + k * 18), 11 * (1 - k * 0.55), 0, t, i);
    }
  },
  flecha(ctx, p, t) { trail(ctx, p.el, 76, 6, t); arrowShape(ctx, p.el); },
};

function crescent(ctx, el, r, t) {
  halo(ctx, el, -6, 0, r * 1.15, 0.7);
  for (const [k, bend, color] of [[1.12, 0.2, '#17101a'], [1, 0.2, PAL[el][1]], [0.82, 0.55, el === 'sombra' ? PAL.sombra[2] : PAL[el][0]]]) {
    ctx.beginPath(); ctx.moveTo(-18, -r * k); ctx.quadraticCurveTo(r * 0.95 * k, 0, -18, r * k); ctx.quadraticCurveTo(r * bend * k, 0, -18, -r * k);
    ctx.fillStyle = color; ctx.fill();
  }
  for (let i = 0; i < 4; i++) {
    const k = (t * 2.4 + i / 4) % 1;
    ctx.globalAlpha = 1 - k;
    matter(ctx, el, -20 - k * 46, (noise(i) - 0.5) * r * 1.5, 6, 0, t, i);
  }
  ctx.globalAlpha = 1;
}

/* Two stems twisted round each other, thinning towards the tip, with leaves. */
function vine(ctx, x0, y0, x1, y1, bend, width) {
  const cx = (x0 + x1) / 2 + bend, cy = (y0 + y1) / 2;
  const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  const steps = Math.max(8, Math.round(len / 9));
  const at = (i, side) => {
    const k = i / steps, u = 1 - k;
    const wave = Math.sin(k * len / 17) * width * 0.9 * side * (1 - k * 0.6);
    return [u * u * x0 + 2 * u * k * cx + k * k * x1 + nx * wave, u * u * y0 + 2 * u * k * cy + k * k * y1 + ny * wave];
  };
  ctx.lineCap = 'round';
  for (const [side, color] of [[-1, '#2f6322'], [1, '#4f9a34']]) {
    for (const [extra, paint] of [[3, '#17101a'], [0, color]]) {
      ctx.strokeStyle = paint;
      for (let i = 0; i < steps; i++) {
        ctx.lineWidth = width * (1.25 - 0.75 * i / steps) + extra;
        ctx.beginPath(); ctx.moveTo(...at(i, side)); ctx.lineTo(...at(i + 1, side)); ctx.stroke();
      }
    }
  }
  const angle = Math.atan2(y1 - y0, x1 - x0);
  for (let i = 2; i < steps - 1; i += 3) {
    const [x, y] = at(i, i % 2 ? 1 : -1);
    leaf(ctx, x, y, width + 3, angle + (i % 2 ? 1.1 : -1.1));
  }
  leaf(ctx, x1, y1, width + 5, angle);
}

/* Draws one projectile or stage object. Returns true if it is one of ours. */
function drawArtProj(ctx, p, t, m) {
  const draw = DRAW[p.kind];
  if (!draw) return false;
  if (p.dead) return true;
  ctx.save();
  if (p.delay > 0 && p.kind !== 'orbit') {               // warn where it will strike
    if (['lava', 'trovao', 'raiz', 'redemoinho', 'faisca', 'espinho'].includes(p.kind)) {
      const el = p.kind === 'raiz' ? 'natureza' : p.kind === 'redemoinho' ? 'agua' : p.kind === 'trovao' || p.kind === 'faisca' ? 'raio' : p.el;
      ctx.globalAlpha = 0.45 + 0.35 * Math.sin(t * 22);
      ctx.strokeStyle = PAL[el][1]; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(p.x, GROUND + 1, Math.min(p.r, 34), 6, 0, 0, TAU); ctx.stroke();
      halo(ctx, el, p.x, GROUND, 24, 0.5);
    }
    ctx.restore();
    return true;
  }
  ctx.translate(p.x, p.y);
  if (p.vx < 0 && !['orbit', 'onda', 'boomerang'].includes(p.kind)) ctx.scale(-1, 1);
  if (p.kind === 'onda' && p.vx < 0) ctx.scale(-1, 1);
  if (p.kind === 'orbit' && p.vx < 0) ctx.scale(-1, 1);
  if (p.kind === 'flecha') ctx.rotate(Math.atan2(p.vy, Math.abs(p.vx)));
  draw(ctx, p, t, m);
  ctx.restore();
  return true;
}

/* ---------------- one-off effects ---------------- */

const FX_LIFE = { bite: 18, bolt: 16, shatter: 22, ice: 20, heal: 24, blink: 22, splash: 16, gravity: 30, vine: 16, slash: 18, rocks: 30, void: 26, stars: 20, blast: 24 };

function drawArtFx(ctx, s, t) {
  const k = s.t / FX_LIFE[s.kind];
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - k);
  if (s.kind === 'blink') {
    drawBlinkFx(ctx, s, t, k);
  } else if (s.kind === 'bolt') {
    bolt(ctx, s.x - 14, -20, s.x, s.y - 60, t, 7); halo(ctx, 'raio', s.x, s.y - 60, 70, 1 - k);
    burstMatter(ctx, 'raio', s.x, s.y - 60, 46, k, t, 6);
  } else if (s.kind === 'slash') {
    for (const [dy, w] of [[0, 20], [-16, 7], [15, 7]]) { ctx.save(); ctx.translate(s.x2, s.y + dy); ctx.scale(s.x2 >= s.x ? 1 : -1, 1); ctx.globalCompositeOperation = 'lighter'; smear(ctx, 0, 0, Math.abs(s.x2 - s.x) + 40, w * (1 - k), 50, 1 - k); ctx.restore(); }
    bolt(ctx, s.x, s.y, s.x2, s.y, t, 4);
  } else if (s.kind === 'vine') {
    vine(ctx, s.x, s.y, s.x2, s.y + 8, 0, 6); vine(ctx, s.x, s.y - 4, s.x2, s.y - 6, 0, 3);
  } else if (s.kind === 'gravity') {
    halo(ctx, 'arcano', s.x, s.y, 90, 0.8 * (1 - k));
    for (let i = 0; i < 3; i++) rune(ctx, s.x, s.y, 66 * (1 - ((k * 2 + i / 3) % 1)) + 8, t * 4 + i);
    for (let i = 0; i < 5; i++) { const u = (k * 1.8 + i / 5) % 1; rune(ctx, s.x + (s.x2 - s.x) * u, s.y + Math.sin(u * Math.PI) * -36, 7, t * 6); }
  } else if (s.kind === 'shatter' || s.kind === 'ice') {
    halo(ctx, 'gelo', s.x, s.y, 66, 1 - k); burstMatter(ctx, 'gelo', s.x, s.y, 58, k, t, 11);
  } else if (s.kind === 'heal') {
    halo(ctx, 'natureza', s.x, s.y, 50, 0.7 * (1 - k));
    for (let i = 0; i < 6; i++) leaf(ctx, s.x + (noise(i) - 0.5) * 60, s.y + 30 - k * 80 - noise(i + 2) * 30, 7, k * 6 + i);
  } else if (s.kind === 'splash') {
    burstMatter(ctx, 'agua', s.x, s.y, 34, k, t, 7);
  } else if (s.kind === 'rocks') {
    for (let i = 0; i < 10; i++) {
      const x = s.x + (noise(i) - 0.5) * 100, y = GROUND - Math.sin(Math.min(1, k * 1.6) * Math.PI) * (30 + noise(i + 1) * 70);
      crystal(ctx, 'natureza', x, y, 14, 7, noise(i) * 6);
    }
  } else if (s.kind === 'bite') {                        // jaws snapping shut
    const gap = 26 * (1 - Math.min(1, k * 2.4));
    for (const side of [-1, 1]) for (let i = -2; i <= 2; i++) {
      const x = s.x + i * 10, y = s.y + side * (gap + 9 + Math.abs(i) * -2);
      part(ctx, [[x - 4.5, y + side * 8], [x, y - side * 9], [x + 4.5, y + side * 8]], '#f2ead2');
    }
  } else if (s.kind === 'void') {
    for (let i = 0; i < 9; i++) puff(ctx, s.x + (noise(i) - 0.5) * 70, s.y + (noise(i + 4) - 0.5) * 120 - k * 24, 20 + k * 22, (1 - k) * 0.9);
    halo(ctx, 'arcano', s.x, s.y, 40, 0.4 * (1 - k));
  } else if (s.kind === 'stars') {
    burstMatter(ctx, 'arcano', s.x, s.y, 40, k, t, 7);
  } else {                                               // blast
    halo(ctx, s.el, s.x, s.y, 60 + k * 90, 1 - k);
    ctx.strokeStyle = PAL[s.el][0]; ctx.lineWidth = 9 * (1 - k);
    ctx.beginPath(); ctx.arc(s.x, s.y, 16 + k * 90, 0, TAU); ctx.stroke();
    burstMatter(ctx, s.el, s.x, s.y, 78, k, t, 14);
  }
  ctx.restore();
}

/* ---------------- on the fighter ---------------- */

/* The path the weapon leaves in the air: a thin blade of light that follows the
   swing and thins out to nothing, tinted by the element. Quiet on purpose — the
   weapon itself is what should be seen. */
function armTrail(ctx, f, mv, el, k, t, tipY) {
  if (k > 0.6) return;                                    // gone quickly
  const heavy = mv.name === 'Golpe forte';
  const far = mv.reach * f.hero.stats.reach * weaponOf(f.hero).reach;
  const fade = 1 - k / 0.6;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55 * fade;
  // a crescent between two curves: wide at the leading end, a point at the tail
  const crescent = (x, y, r, from, to, width) => {
    const steps = 14, pt = (i, inset) => {
      const a = from + (to - from) * (i / steps), rr = r - inset;
      return [x + Math.cos(a) * rr, y + Math.sin(a) * rr];
    };
    const g = ctx.createLinearGradient(...pt(0, 0), ...pt(steps, 0));
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, PAL[el][0]);
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) ctx.lineTo(...pt(i, 0));
    for (let i = steps; i >= 0; i--) ctx.lineTo(...pt(i, width * Math.sin((i / steps) * Math.PI * 0.62)));
    ctx.fill();
  };
  if (mv.arm === 'espada') crescent(20, tipY - 2, far - 16, heavy ? -1.25 : -0.75, heavy ? 0.75 : 0.45, heavy ? 15 : 9);
  else if (mv.arm === 'martelo') crescent(18, tipY, far - 20, heavy ? -1.5 : -1.1, heavy ? 0.6 : 0.3, heavy ? 13 : 8);
  else if (mv.arm === 'faca') {
    crescent(22, tipY, far - 8, -0.55, 0.35, 5);
    if (heavy) crescent(22, tipY + 4, far - 16, 0.55, -0.25, 5);
  } else if (mv.arm === 'arco' && !heavy) crescent(20, tipY, far - 14, -0.7, 0.45, 6);
  else if (mv.arm === 'manopla' && heavy) crescent(14, tipY + 14, 46, 1.2, -0.9, 10);
  else if (mv.arm === 'lanca') {                          // one needle of light ahead of the point
    ctx.fillStyle = PAL[el][0];
    ctx.beginPath();
    ctx.moveTo(far * 0.45, tipY); ctx.lineTo(far * 0.86, tipY - (heavy ? 4 : 2.5));
    ctx.lineTo(far + (heavy ? 14 : 4), tipY); ctx.lineTo(far * 0.86, tipY + (heavy ? 4 : 2.5));
    ctx.fill();
  }
  if (mv.arm === 'martelo' && heavy) {                    // the ground feels it: a low ring of dust
    ctx.globalAlpha = 0.5 * fade;
    ctx.strokeStyle = PAL[el][0];
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(far - 10, -2, 18 + k * 60, 4 + k * 8, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/* Extra look of a melee power while it swings. Feet at (0,0), facing right. */
function drawStrike(ctx, f, t, tipY) {
  const mv = f.atk;
  if (!mv || !mv.name) return;
  const el = elementOf(f.hero).key;
  const live = f.st - mv.startup;
  const span = mv.active + 9;
  const k = clamp(live / span, 0, 1);
  if (mv.name === 'Esmagar' && live <= 0) { rune(ctx, 24, -150, 12 + f.st * 0.5, t * 5); halo(ctx, 'arcano', 24, -150, 40, 0.8); return; }
  if (mv.dive) {
    if (live > 0 && !f.onGround) {
      halo(ctx, 'fogo', 0, -70, 100, 0.8);
      for (let i = 0; i < 5; i++) { ctx.save(); ctx.translate(-10 - i * 9, -110 + i * 14); ctx.rotate(-0.75); flame(ctx, 0, 0, 16 - i * 2, 80 - i * 10, t, i); ctx.restore(); }
    } else if (live > 0 && live < 16) { burstMatter(ctx, 'fogo', 0, -10, 90, live / 16, t, 11); }
    return;
  }
  if (mv.arm && live > 0 && live <= span) armTrail(ctx, f, mv, el, k, t, tipY);
  if (live <= 0 || live > span) {
    if (live <= 0 && mv.fx) for (let i = 0; i < 4; i++) matter(ctx, el, 16 + Math.cos(t * 9 + i * 1.6) * 26, -92 + Math.sin(t * 9 + i * 1.6) * 26, 4, t * 9, t, i);
    return;
  }
  if (mv.around) {                                       // shockwave of the element on both sides
    const r = 34 + k * (mv.reach * f.hero.stats.reach);
    const kind = mv.unblockable ? 'sombra' : el;
    halo(ctx, kind, 0, -36, r, 0.8 * (1 - k));
    for (const side of [1, -1]) {
      ctx.save(); ctx.scale(side, 1); ctx.globalAlpha = 1 - k * k;
      for (let i = 0; i < 4; i++) matter(ctx, kind, r - i * 9, -8 - i * 17 * (1 - k * 0.4), 9 - i, -0.3 - i * 0.3, t, i + side);
      ctx.strokeStyle = PAL[kind][0]; ctx.lineWidth = 6 * (1 - k);
      ctx.beginPath(); ctx.moveTo(r - 26, 0); ctx.quadraticCurveTo(r + 14, -16, r - 6, -58 * (1 - k * 0.5)); ctx.stroke();
      ctx.restore();
    }
  } else if (mv.name === 'Estocada') {
    const far = mv.reach * f.hero.stats.reach * weaponOf(f.hero).reach;
    ctx.save(); ctx.translate(far, tipY); trail(ctx, el, far - 20, 14 * (1 - k), t); crystal(ctx, el, -20, 0, 46, 10, Math.PI / 2); ctx.restore();
  } else if (mv.pull) {
    const far = mv.reach * f.hero.stats.reach * Math.min(1, live / 3);
    ctx.globalAlpha = 1 - k * 0.5;
    vine(ctx, 50, tipY, far, tipY + wob(t, 1) * 8, 0, 6); leaf(ctx, far, tipY, 12, 0);
  } else if (mv.name === 'Esmagar') {
    halo(ctx, 'arcano', 70, -30, 90, 0.8 * (1 - k));
    rune(ctx, 70, -14, 20 + k * 46, t * 4); burstMatter(ctx, 'arcano', 70, -30, 60, k, t, 8);
  }
}

/* Statuses drawn over a fighter whose feet are at (0,0). */
function drawStatus(ctx, f, t) {
  const art = artOf(f.hero);
  ctx.save();
  if (f.frozen > 0) {
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.moveTo(-38, 2); ctx.lineTo(-44, -96); ctx.lineTo(-18, -150); ctx.lineTo(16, -158); ctx.lineTo(42, -108); ctx.lineTo(36, 2); ctx.closePath();
    ink(ctx, PAL.gelo[1], 1.5);
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-32, -92); ctx.lineTo(-14, -136); ctx.moveTo(20, -30); ctx.lineTo(28, -92); ctx.stroke();
    ctx.globalAlpha = 1;
    crystal(ctx, 'gelo', -38, 4, 36, 9, -0.35); crystal(ctx, 'gelo', 36, 4, 42, 10, 0.3);
  } else if (f.slow > 0) {
    crystal(ctx, 'gelo', -24, 4, 20, 6, -0.4); crystal(ctx, 'gelo', 22, 4, 24, 7, 0.35); halo(ctx, 'gelo', 0, -8, 40, 0.6);
  }
  if (f.root > 0) for (const side of [-1, 1]) { vine(ctx, side * 40, 4, -side * 12, -38, side * 16, 5); vine(ctx, side * 22, 4, side * 4, -52, -side * 18, 4); }
  if (f.burn > 0) for (let i = 0; i < 4; i++) flame(ctx, -22 + i * 15, -36 - (i % 2) * 44, 6, 20, t * 1.3, i);
  if (f.poison > 0) for (let i = 0; i < f.poison * 3; i++) {
    const k = (t * 0.8 + noise(i)) % 1;
    ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc((noise(i + 5) - 0.5) * 50, -30 - k * 110, 4, 0, TAU); ink(ctx, '#9be22d', 0.9);
    ctx.globalAlpha = 1;
  }
  if (f.zap > 0) for (let i = 0; i < 3; i++) bolt(ctx, (noise(i) - 0.5) * 60, -40 - i * 36, (noise(i + 2) - 0.5) * 60, -70 - i * 36, t + i, 3);
  if (f.stone > 0) {                                     // slabs of rock orbiting close to the body
    halo(ctx, 'natureza', 0, -70, 70, 0.35);
    for (const [x, y, s] of [[-30, -110, 12], [28, -96, 10], [-26, -56, 9], [30, -44, 11]]) {
      const bob = wob(t / 4, x) * 3;
      ctx.beginPath(); ctx.moveTo(x - s, y + bob); ctx.lineTo(x - s * 0.3, y - s * 0.8 + bob); ctx.lineTo(x + s, y - s * 0.3 + bob); ctx.lineTo(x + s * 0.6, y + s * 0.8 + bob); ctx.lineTo(x - s * 0.5, y + s * 0.7 + bob); ctx.closePath();
      ink(ctx, '#8d8577', 1.4);
    }
  }
  if (art.armor && f.armorCd === 0) for (let i = 0; i < 3; i++) {
    const a = t * 1.5 + i * (TAU / 3);
    crystal(ctx, 'gelo', Math.cos(a) * 40, -82 + Math.sin(a) * 16, 20, 7, a * 0.2);
  }
  for (let i = 0; i < f.charge; i++) {
    const x = -24 + i * 16, y = -178 + wob(t / 3, i) * 3;
    halo(ctx, 'raio', x, y, 13, 0.9); ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ink(ctx, PAL.raio[1], 0.8);
  }
  ctx.restore();
}

/* The element clinging to a weapon (passive and synergy classes). */
const IMBUE = { faca: [12, 46], martelo: [44, 70], espada: [18, 86], lanca: [66, 94], manopla: [0, 18], arco: [-6, 8] };
function imbue(ctx, el, weapon, x, y, angle, unit, t) {
  const [from, to] = IMBUE[weapon];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit, unit);
  const at = k => {
    const d = from + (to - from) * k;
    return weapon === 'arco' ? [6, -42 + k * 84] : [Math.cos(angle) * d, Math.sin(angle) * d];
  };
  halo(ctx, el, ...at(0.6), 24, 0.65);
  for (let i = 0; i < 4; i++) {
    const life = (t * 1.6 + i / 4) % 1;
    const [px, py] = at((i + 0.5) / 4);
    ctx.globalAlpha = Math.sin(life * Math.PI);
    matter(ctx, el, px + wob(t, i) * 2, py - life * 12, el === 'fogo' ? 6 : 4.5, -Math.PI / 2, t, i);
  }
  ctx.restore();
}
