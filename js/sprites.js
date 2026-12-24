'use strict';
/* ============================================================
   sprites.js — the painted fighters (assets/fighters, frame table
   in atlas.js). Cosmetic only. The look comes from the hero's name
   and hue, so both sides of an online match see the same fighter.
   The blue accents of each sheet are tinted with the hero's hue
   using canvas compositing, so it also works from file://.
   ============================================================ */

const SPRITE_H = 168;       // standing height on the stage, in world pixels

const SHEETS = {};
const ART = { done: 0, total: 0, onProgress: null };   // so the menu can say how far the loading is
const SPRITES_READY = Promise.all(STYLES.flatMap(style => ['base', 'accent', 'cloth', 'skin'].map(layer => new Promise(done => {
  const img = new Image();
  (SHEETS[style] = SHEETS[style] || {})[layer] = img;
  ART.total++;
  const settled = () => { ART.done++; if (ART.onProgress) ART.onProgress(); done(); };
  img.onload = settled;
  img.onerror = () => { console.warn('missing art: ' + img.src); settled(); };
  img.src = `assets/fighters/${style}${layer === 'base' ? '' : '_' + layer}.webp`;
}))));

/* Skin tone of each race (humans keep the painted one). */
const RACE_SKIN = {
  elfo: 'hsl(34,75%,80%)', anao: 'hsl(16,66%,66%)', ork: 'hsl(96,46%,52%)', sombras: 'hsl(265,34%,48%)',
  zumbi: 'hsl(84,24%,62%)', dragao: 'hsl(166,42%,48%)', ciborgue: 'hsl(214,18%,70%)', demonio: 'hsl(354,70%,55%)',
};

/* Body size of a race as [width, height]; the others are human-sized.
   Visual only: every fighter keeps the same hit area. */
const RACE_BUILD = { elfo: [1, 1.04], anao: [0.82, 0.8], ork: [1.15, 1.14], dragao: [1.17, 1.16] };
const BIGGEST = 1.17;
const buildOf = hero => RACE_BUILD[raceOf(hero).key] || [1, 1];

const lookCache = new Map();
function looksOf(hero) {
  const key = [hero.name, hero.syn.hue, hero.race, hero.style, hero.rarity].join('|');
  let l = lookCache.get(key);
  if (l) return l;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const hue = hero.syn.hue;
  const el = elementOf(hero);
  const st = hero.stats;
  l = {
    style: styleOf(hero),
    hue,
    element: el,
    race: raceOf(hero).key,
    rarity: hero.rarity,
    // characteristics change the body: heavy fighters are broader, fast ones leave afterimages
    wide: clamp(0.92 + (st.weight - 0.8) * 0.36, 0.92, 1.1) * buildOf(hero)[0],
    tall: clamp(0.95 + (st.hp - 85) * 0.0021, 0.95, 1.05) * buildOf(hero)[1],
    swift: st.spd >= 3.55 || hero.passive === 'swift',
    brutal: st.dmg >= 1.15,
    accent: `hsl(${hue},${el.sat}%,${el.light}%)`,
    // dye for the neutral cloth: none for commons, element colour above that, gold for legends
    dye: hero.rarity >= 4 ? 'hsl(44,85%,58%)' : hero.rarity >= 1 ? el.cloth : null,
    mainDk: `hsl(${hue},70%,30%)`,
    mainLt: `hsl(${hue},85%,66%)`,
    clothDk: `hsl(${hue},30%,10%)`,
    glow: `hsl(${hue},100%,72%)`,
  };
  lookCache.set(key, l);
  return l;
}

function tintLayer(mask, color) {
  const layer = document.createElement('canvas');
  layer.width = mask.naturalWidth; layer.height = mask.naturalHeight;
  const c = layer.getContext('2d');
  c.drawImage(mask, 0, 0);
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = color;
  c.fillRect(0, 0, layer.width, layer.height);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(mask, 0, 0);
  return layer;
}

/* The style's sheet with cloth and accents dyed for this hero. */
const tinted = new Map();
function sheetFor(look) {
  const key = look.style + '|' + look.accent + '|' + look.dye + '|' + look.race;
  let c = tinted.get(key);
  if (c) return c;
  const { base, accent, cloth, skin } = SHEETS[look.style];
  const tone = RACE_SKIN[look.race];
  if ([base, accent, cloth, skin].some(i => !i.complete || !i.naturalWidth)) return null;
  c = document.createElement('canvas');
  c.width = base.naturalWidth; c.height = base.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(base, 0, 0);
  if (look.dye) ctx.drawImage(tintLayer(cloth, look.dye), 0, 0);
  ctx.drawImage(tintLayer(accent, look.accent), 0, 0);
  if (tone) ctx.drawImage(tintLayer(skin, tone), 0, 0);
  if (tinted.size > 24) tinted.delete(tinted.keys().next().value);   // bounded: luck mode makes new heroes
  tinted.set(key, c);
  return c;
}

/* Light around the silhouette of one frame: the frame flattened to the
   element colour and blurred. Uses the canvas shadow (works in every
   browser) with the source drawn off-canvas, so only the blur remains. */
const HALO_PAD = 34;
const halos = new Map();
function haloFor(look, pose) {
  const key = look.style + '|' + pose + '|' + look.hue + '|' + look.race;
  let h = halos.get(key);
  if (h) return h;
  const sheet = sheetFor(look);
  if (!sheet) return null;
  const info = ATLAS[look.style];
  const [x, y, w, fh, ax] = info.frames[pose];
  const c = document.createElement('canvas');
  c.width = w + HALO_PAD * 2; c.height = fh + HALO_PAD * 2;
  const g = c.getContext('2d');
  const far = c.width + 50;
  g.shadowOffsetX = far;
  g.shadowColor = `hsl(${look.hue},100%,58%)`;
  for (const blur of [34, 16]) {
    g.shadowBlur = blur;
    g.drawImage(sheet, x, y, w, fh, HALO_PAD - far, HALO_PAD, w, fh);
  }
  h = { canvas: c, ax: HALO_PAD + ax, ay: HALO_PAD + fh, standing: info.height };
  if (halos.size > 60) halos.delete(halos.keys().next().value);
  halos.set(key, h);
  return h;
}

/* A frame flattened to one colour (afterimages). */
const flats = new Map();
function drawSilhouette(ctx, hero, pose, height = SPRITE_H) {
  const look = looksOf(hero);
  const sheet = sheetFor(look);
  if (!sheet) return;
  const key = look.style + '|' + pose + '|' + look.hue + '|' + look.race;
  const info = ATLAS[look.style];
  const [x, y, w, h, ax] = info.frames[pose];
  let c = flats.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(sheet, x, y, w, h, 0, 0, w, h);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = `hsl(${look.hue},95%,58%)`;
    g.fillRect(0, 0, w, h);
    if (flats.size > 40) flats.delete(flats.keys().next().value);
    flats.set(key, c);
  }
  const s = height / info.height;
  ctx.drawImage(c, -ax * s, -h * s, w * s, h * s);
}

/* Draws one pose with the feet at (0,0), facing right. Returns the strike point. */
function drawSprite(ctx, hero, pose, height = SPRITE_H, bare = false) {
  const look = looksOf(hero);
  const sheet = sheetFor(look);
  const info = ATLAS[look.style];
  const [x, y, w, h, ax, tx, ty] = info.frames[pose];
  const s = height / info.height;
  if (sheet) {
    const body = () => ctx.drawImage(sheet, x, y, w, h, -ax * s, -h * s, w * s, h * s);
    const features = layer => {
      ctx.save();
      ctx.translate(-ax * s, -h * s);
      ctx.scale(s, s);
      drawRaceLayer(ctx, look, pose, h, layer);
      ctx.restore();
    };
    if (!bare) features('back');
    body();
    if (!bare && RACE_HEAD[look.race]) {
      features('front');
      const hands = HANDS_OVER[look.style][pose];
      if (hands) {                                    // hands in front of the face stay in front
        ctx.save();
        ctx.beginPath();
        for (const [px, py, r] of hands) { ctx.moveTo((px - ax + r) * s, (py - h) * s); ctx.arc((px - ax) * s, (py - h) * s, r * s, 0, TAU); }
        ctx.clip();
        body();
        ctx.restore();
      }
    }
  }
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
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - size / 2, cy - size / 2, size, size); ctx.clip();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / side, size / side);
  ctx.translate(side / 2 - info.head, side * 0.04);
  drawRaceLayer(ctx, look, 'guard', h, 'front');
  ctx.restore();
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
    const [bw, bh] = buildOf(hero);
    ctx.scale(bw / BIGGEST, bh / BIGGEST);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(0, 0, 70, 9, 0, 0, TAU); ctx.fill();
    drawAura(ctx, hero, 'guard', 0.7, h - 22, false);
    drawSprite(ctx, hero, 'guard', h - 22);
    drawWeapon(ctx, hero, 'guard', h - 22);
    drawAura(ctx, hero, 'guard', 0.7, h - 22, true);
    ctx.restore();
  };
  paint();
  SPRITES_READY.then(paint);
}

/* Which frame a fighter shows, plus a little body motion around it. */
/* Where the body and the weapon are during a blow made with it. `turn` is the
   weapon's angle in degrees: it winds back, then sweeps through the strike. */
const SWING = {                       // 0° points forward, -90° straight up
  faca:    { light: [null, 0], heavy: [-55, 40], wind: 'punchW', hit: 'punch' },
  martelo: { light: [-110, 10], heavy: [-135, 40], wind: 'win', hit: 'punch' },
  espada:  { light: [-70, 25], heavy: [-125, 55], wind: 'win', hit: 'punch' },
  lanca:   { light: [0, 0], heavy: [0, 0], wind: 'punchW', hit: 'punch' },
  manopla: { light: [null, null], heavy: [null, null], wind: 'punchW', hit: 'punch' },
  arco:    { light: [-55, 25], heavy: [0, 0], wind: 'palmW', hit: 'palm' },
};

function armPose(m, f, a, has) {
  const s = SWING[a.arm], heavy = a.name === 'Golpe forte';
  const [from, to] = heavy ? s.heavy : s.light;
  const lift = a.arm === 'manopla' && heavy;              // the uppercut rises
  if (f.st <= a.startup) {
    const k = f.st / Math.max(1, a.startup);
    m.pose = has(heavy ? s.wind : 'punchW', 'guard');
    m.dx = -12 * k; m.rot = -0.1 * k;
    if (lift) { m.sy = 1 - 0.14 * k; m.dy = 4 * k; }
    if (from !== null) m.turn = from;
  } else if (f.st <= a.startup + a.active + 6) {
    const k = Math.min(1, (f.st - a.startup) / Math.max(3, a.active));
    m.pose = lift ? has('win', 'punch') : s.hit;
    if (a.twice && f.st > a.startup + 3 && f.st <= a.startup + 6) m.pose = has('punchW', 'guard');
    m.dx = heavy ? 14 : 8;
    if (lift) m.dy = -14 * k;
    if (from !== null) m.turn = from + (to - from) * k;
  } else m.pose = has('punchR', 'guard');
  return m;
}

function poseFor(f, t, victory) {
  const frames = ATLAS[looksOf(f.hero).style].frames;
  const has = (name, fallback) => (frames[name] ? name : fallback);
  const m = { pose: 'guard', dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 };
  if (victory) m.pose = 'win';
  else if (f.state === 'stun') { m.pose = f.lock < 7 ? has('hurt2', 'hurt') : 'hurt'; m.dx = -Math.min(8, f.lock * 0.5); }
  else if (f.state === 'jump') m.pose = f.vy > 1 ? has('jump2', 'jump') : 'jump';
  else if (f.state === 'block') m.pose = f.crouch ? 'crouch' : 'block';
  else if (f.state === 'crouch') m.pose = 'crouch';
  else if (f.state === 'walk') {
    const cycle = frames.walk4 ? ['walk', 'walk2', 'walk3', 'walk4'] : ['walk', 'guard'];
    const back = f.vx * f.facing < 0 ? -1 : 1;
    m.pose = cycle[(((Math.floor(t * 9) * back) % cycle.length) + cycle.length) % cycle.length];
    m.dy = -Math.abs(Math.sin(t * 9 * Math.PI)) * 3;
  } else if (f.state === 'attack' && f.atk) {
    const a = f.atk;
    const strike = a.name === 'Chute baixo' || a.name === 'Rasteira' ? 'sweep'
      : a.name === 'Golpe forte' || a.name === 'Chute aéreo' ? 'kick'
      : a.name === 'Dreno' ? 'palm' : 'punch';
    const low = strike === 'sweep';
    // blows made with a weapon are swung by the arm, never kicked
    if (a.arm) return armPose(m, f, a, has);
    if (f.st <= a.startup) {                       // wind-up: lean back and gather
      const k = f.st / Math.max(1, a.startup);
      m.pose = has(strike + 'W', low ? 'crouch' : 'guard');
      m.dx = -10 * k; m.rot = -0.08 * k; m.sy = 1 - 0.04 * k;
    } else if (f.st <= a.startup + a.active + 5) { // strike: snap forward
      m.pose = strike;
      m.dx = 8;
      if (a.name === 'Chute aéreo') m.rot = 0.3;
    } else m.pose = has(strike + 'R', low ? 'crouch' : 'guard');
  } else if (f.state === 'cast') {
    m.pose = f.hero.special === 'quake' && f.st < 8 ? 'win' : f.st < 5 ? has('palmW', 'palm') : 'palm';
  } else {                                         // idle: breathing
    const b = Math.sin(t * 3.4 + f.facing);
    if (b > 0.35) m.pose = has('idle2', 'guard');
    m.sy = 1 + b * 0.012; m.sx = 1 - b * 0.006;
  }
  return m;
}
