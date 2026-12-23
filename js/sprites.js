'use strict';
/* ============================================================
   sprites.js — the painted fighters (assets/fighters, frame table
   in atlas.js). Cosmetic only. The look comes from the hero's name
   and hue, so both sides of an online match see the same fighter.
   The blue accents of each sheet are tinted with the hero's hue
   using canvas compositing, so it also works from file://.
   ============================================================ */

const STYLES = ['ninja', 'monge', 'brigao', 'samurai', 'cavaleiro', 'mistico'];
const STYLE_PT = { ninja: 'Ninja', monge: 'Monge', brigao: 'Brigão', samurai: 'Samurai', cavaleiro: 'Cavaleiro', mistico: 'Místico' };
const SPRITE_H = 168;       // standing height on the stage, in world pixels

const SHEETS = {};
const SPRITES_READY = Promise.all(STYLES.flatMap(style => ['base', 'accent'].map(layer => new Promise(done => {
  const img = new Image();
  (SHEETS[style] = SHEETS[style] || {})[layer] = img;
  img.onload = done;
  img.onerror = () => { console.warn('missing art: ' + img.src); done(); };
  img.src = `assets/fighters/${style}${layer === 'accent' ? '_accent' : ''}.webp`;
}))));

const lookCache = new Map();
function looksOf(hero) {
  const key = hero.name + '|' + hero.syn.hue;
  let l = lookCache.get(key);
  if (l) return l;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const hue = hero.syn.hue;
  l = {
    style: new Rng(h >>> 0).pick(STYLES),
    hue,
    mainDk: `hsl(${hue},70%,30%)`,
    mainLt: `hsl(${hue},85%,66%)`,
    clothDk: `hsl(${hue},30%,10%)`,
    glow: `hsl(${hue},100%,72%)`,
  };
  lookCache.set(key, l);
  return l;
}

/* The style's sheet with its accents painted in the hero's hue. */
const tinted = new Map();
function sheetFor(look) {
  const key = look.style + '|' + look.hue;
  let c = tinted.get(key);
  if (c) return c;
  const { base, accent } = SHEETS[look.style];
  if (!base.complete || !accent.complete || !base.naturalWidth) return null;
  const layer = document.createElement('canvas');
  layer.width = accent.naturalWidth; layer.height = accent.naturalHeight;
  const a = layer.getContext('2d');
  a.drawImage(accent, 0, 0);
  a.globalCompositeOperation = 'multiply';
  a.fillStyle = `hsl(${look.hue},88%,56%)`;
  a.fillRect(0, 0, layer.width, layer.height);
  a.globalCompositeOperation = 'destination-in';
  a.drawImage(accent, 0, 0);
  c = document.createElement('canvas');
  c.width = base.naturalWidth; c.height = base.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(base, 0, 0);
  ctx.drawImage(layer, 0, 0);
  if (tinted.size > 24) tinted.delete(tinted.keys().next().value);   // bounded: luck mode makes new heroes
  tinted.set(key, c);
  return c;
}

/* Draws one pose with the feet at (0,0), facing right. Returns the strike point. */
function drawSprite(ctx, hero, pose, height = SPRITE_H) {
  const look = looksOf(hero);
  const sheet = sheetFor(look);
  const info = ATLAS[look.style];
  const [x, y, w, h, ax, tx, ty] = info.frames[pose];
  const s = height / info.height;
  if (sheet) ctx.drawImage(sheet, x, y, w, h, -ax * s, -h * s, w * s, h * s);
  return [(tx - ax) * s, (ty - h) * s];
}

/* Head close-up for the HUD medallion, centred on (cx, cy). */
function drawFace(ctx, hero, cx, cy, size) {
  const look = looksOf(hero);
  const sheet = sheetFor(look);
  if (!sheet) return;
  const info = ATLAS[look.style];
  const [x, y, , h] = info.frames.guard;
  const side = h * 0.3;
  ctx.drawImage(sheet, x + info.head - side / 2, y - side * 0.04, side, side, cx - size / 2, cy - size / 2, size, size);
}

/* Portrait for cards: the fighter in guard on a coloured burst. */
function paintPortrait(canvas, hero) {
  const paint = () => {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const L = looksOf(hero);
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h * 0.55, 5, w / 2, h * 0.55, w * 0.55);
    g.addColorStop(0, `hsla(${L.hue},90%,55%,0.55)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h - 10);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(0, 0, 70, 9, 0, 0, TAU); ctx.fill();
    drawSprite(ctx, hero, 'guard', h - 22);
    ctx.restore();
  };
  paint();
  SPRITES_READY.then(paint);
}

/* Which frame a fighter shows, plus a little body motion around it. */
function poseFor(f, t, victory) {
  const m = { pose: 'guard', dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 };
  if (victory) m.pose = 'win';
  else if (f.state === 'stun') { m.pose = 'hurt'; m.dx = -Math.min(8, f.lock * 0.5); }
  else if (f.state === 'jump') m.pose = 'jump';
  else if (f.state === 'block') m.pose = f.crouch ? 'crouch' : 'block';
  else if (f.state === 'crouch') m.pose = 'crouch';
  else if (f.state === 'walk') {
    const step = Math.floor(t * 7) % 2;
    m.pose = step ? 'walk' : 'guard';
    m.dy = -Math.abs(Math.sin(t * 7 * Math.PI)) * 4;
  } else if (f.state === 'attack' && f.atk) {
    const a = f.atk;
    const strike = a.name === 'Chute baixo' || a.name === 'Rasteira' ? 'sweep'
      : a.name === 'Golpe forte' || a.name === 'Chute aéreo' ? 'kick'
      : a.name === 'Dreno' ? 'palm' : 'punch';
    const low = strike === 'sweep';
    if (f.st <= a.startup) {                       // wind-up: lean back and gather
      const k = f.st / Math.max(1, a.startup);
      m.pose = low ? 'crouch' : 'guard';
      m.dx = -10 * k; m.rot = -0.08 * k; m.sy = 1 - 0.04 * k;
    } else if (f.st <= a.startup + a.active + 5) { // strike: snap forward
      m.pose = strike;
      m.dx = 8;
      if (a.name === 'Chute aéreo') m.rot = 0.3;
    } else m.pose = low ? 'crouch' : 'guard';
  } else if (f.state === 'cast') {
    m.pose = f.hero.special === 'quake' && f.st < 8 ? 'win' : 'palm';
  } else {                                         // idle: breathing
    const b = Math.sin(t * 3.4 + f.facing);
    m.sy = 1 + b * 0.012; m.sx = 1 - b * 0.006;
  }
  return m;
}
