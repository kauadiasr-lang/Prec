'use strict';
/* ============================================================
   weapondraw.js — the weapons in the fighters' hands and the
   look of their powers. Cosmetic only.
   ============================================================ */

/* Where the weapon hand is in every frame: [x, y, angle], read on a preview
   where the frame was scaled by k. Angle in degrees, 0 = forward, -90 = up. */
const HAND_K = {
  ninja:     [.663, .668, .683, .668, .898, .826, .640, .640, .638, .717, .571],
  monge:     [.611, .611, .623, .619, .853, .764, .611, .591, .649, .708, .567],
  brigao:    [.569, .569, .569, .578, .737, .714, .585, .582, .698, .603, .573],
  samurai:   [.611, .613, .647, .623, .794, .768, .621, .621, .627, .717, .559],
  cavaleiro: [.611, .613, .631, .619, .761, .755, .599, .609, .669, .706, .580],
  mistico:   [.670, .611, .663, .591, .841, .787, .621, .619, .647, .680, .559],
};
const HAND_POSES = ['guard', 'walk', 'punch', 'kick', 'crouch', 'jump', 'block', 'hurt', 'sweep', 'palm', 'win'];
/* How each weapon is held in every pose (same order as HAND_POSES). */
const HOLD = {
  //         guard walk punch kick crouch jump block hurt sweep palm  win
  faca:     [ -20, -15,   0,  -20,  -15,   10,  -75,  50,   20,   -5,  -90],
  martelo:  [ -68, -62,  -8, -100,  -60,  -55,  -88,  60, -150,  -20,  -90],
  espada:   [ -58, -52,  -4, -110,  -48,  -40,  -86,  55, -150,  -15,  -90],
  lanca:    [ -14, -10,   0,  -35,  -10,   12,  -80,  35,  -10,   -4,  -88],
  manopla:  [ -48, -45,   0,  -10,  -45,   30,  -55,  60,   30,  -25,  -88],
  arco:     [   0,   0,   0,    0,    0,    0,    0,  25,    0,    0,  -25],
};
const HANDS = {
  ninja:     [[124,42],[146,42],[228,33],[107,18],[152,75],[208,90],[92,45],[113,100],[10,32],[185,55],[45,10]],
  monge:     [[105,35],[122,35],[196,34],[52,28],[172,64],[122,50],[100,22],[102,48],[102,42],[230,40],[22,8]],
  brigao:    [[105,42],[110,42],[190,38],[115,28],[140,56],[132,76],[78,30],[95,64],[150,72],[150,40],[20,10]],
  samurai:   [[98,45],[98,40],[190,46],[98,45],[132,72],[160,86],[98,28],[122,55],[120,72],[195,45],[38,10]],
  cavaleiro: [[122,50],[125,50],[196,38],[100,25],[130,62],[175,86],[110,40],[135,30],[105,95],[225,45],[96,16]],
  mistico:   [[115,40],[112,90],[208,38],[56,88],[158,48],[128,56],[108,18],[102,50],[120,50],[188,48],[70,8]],
};

/* ---------------- weapon art: grip at (0,0), pointing +x ---------------- */

const WEAPON_BOX = { faca: [-16, 50], martelo: [-24, 76], espada: [-22, 92], lanca: [-56, 96], manopla: [-20, 24], arco: [-18, 24] };

/* Cel shading like the fighters: flat tones and a thick dark outline. */
const INK = '#17101a';
const STEEL = ['#eef3fc', '#b7c1d4', '#76819a', '#4a5268'];
const WOOD = ['#a8703f', '#784a28', '#4f2f19'];
const GOLD = ['#ffe08a', '#d8a23c', '#94661f'];
const WRAP = ['#6d4a3c', '#3c2622'];

function trace(c, pts) {
  c.beginPath();
  pts.forEach((pt, i) => {
    if (i === 0) c.moveTo(pt[0], pt[1]);
    else if (pt.length === 4) c.quadraticCurveTo(pt[0], pt[1], pt[2], pt[3]);
    else c.lineTo(pt[0], pt[1]);
  });
  c.closePath();
}
/* Outlined part; `tones` are extra flat shapes painted inside it. */
function part(c, pts, base, tones = []) {
  trace(c, pts);
  c.strokeStyle = INK; c.lineWidth = 4.4; c.lineJoin = 'round'; c.stroke();
  c.fillStyle = base; c.fill();
  c.save(); c.clip();
  for (const [shapePts, color] of tones) { trace(c, shapePts); c.fillStyle = color; c.fill(); }
  c.restore();
}
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function grip(c, x0, x1, r) {
  part(c, box(x0, -r, x1, r), WRAP[0], [[box(x0, 0.4, x1, r), WRAP[1]]]);
  c.strokeStyle = INK; c.lineWidth = 1;
  for (let x = x0 + 3; x < x1; x += 4) { c.beginPath(); c.moveTo(x, -r); c.lineTo(x + 2, r); c.stroke(); }
}
function shaft(c, x0, x1, r) {
  part(c, box(x0, -r, x1, r), WOOD[1], [[box(x0, -r, x1, -r * 0.25), WOOD[0]], [box(x0, r * 0.4, x1, r), WOOD[2]]]);
}
function gem(c, x, y, r, hue) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  c.fillStyle = `hsl(${hue},85%,52%)`; c.fill();
  c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke();
  c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.35, 0, TAU);
  c.fillStyle = '#fff'; c.fill();
}
/* A blade lit from above: bright upper bevel, shaded lower one, dark fuller. */
function blade(c, pts, x0, tip, half) {
  part(c, pts, STEEL[1], [
    [[[x0, -half], [tip - half * 2, -half], [tip, 0], [x0, 0]], STEEL[0]],
    [[[x0, 0], [tip, 0], [tip - half * 2, half], [x0, half]], STEEL[2]],
    [box(x0 + 3, -0.9, tip - half * 2.4, 0.9), STEEL[3]],
  ]);
}

function paintWeapon(c, key, hue) {
  if (key === 'faca') {
    grip(c, -12, 7, 3.6);
    part(c, [[-12, -4], [-16, 0], [-12, 4]], GOLD[1]);
    blade(c, [[10, -6], [30, -7.5, 48, -1], [36, 6, 10, 6]], 10, 48, 7.5);
    part(c, box(6, -9, 11, 9), GOLD[1], [[box(6, -9, 8.5, 9), GOLD[0]]]);
    gem(c, 8.5, 0, 2.4, hue);
  } else if (key === 'espada') {
    grip(c, -15, 9, 3.6);
    blade(c, [[13, -6.5], [78, -5.5], [90, 0], [78, 5.5], [13, 6.5]], 13, 90, 6.5);
    part(c, [[7, -15], [13, -15], [16, -6, 16, 0], [16, 6, 13, 15], [7, 15], [10, 0, 7, -15]], GOLD[1], [[box(6, -16, 16, -2), GOLD[0]]]);
    part(c, [[-15, -5], [-21, 0], [-15, 5], [-12, 0]], GOLD[1]);
    gem(c, 11.5, 0, 3.2, hue);
  } else if (key === 'martelo') {
    shaft(c, -20, 50, 3.8);
    grip(c, -21, 4, 4.6);
    part(c, box(-25, -5.5, -19, 5.5), GOLD[1]);
    part(c, [[47, -21], [66, -21], [73, -15], [73, 15], [66, 21], [47, 21], [42, 15], [42, -15]], STEEL[2], [
      [box(42, -21, 73, -9), STEEL[1]], [box(42, -21, 73, -16), STEEL[0]], [box(42, 9, 73, 21), STEEL[3]],
    ]);
    part(c, box(51, -23, 62, 23), GOLD[1], [[box(51, -23, 55, 23), GOLD[0]], [box(59, -23, 62, 23), GOLD[2]]]);
    gem(c, 56.5, 0, 4.6, hue);
  } else if (key === 'lanca') {
    shaft(c, -54, 68, 2.9);
    part(c, [[-54, -4], [-60, 0], [-54, 4]], STEEL[2]);
    part(c, [[62, 2], [54, 4, 46, 14], [56, 10, 58, 13], [62, 8, 66, 3]], `hsl(${hue},80%,48%)`);
    blade(c, [[68, -3], [76, -9.5, 95, 0], [76, 9.5, 68, 3]], 68, 95, 8);
    part(c, box(63, -5, 70, 5), GOLD[1], [[box(63, -5, 70, -1), GOLD[0]]]);
  } else if (key === 'manopla') {
    // flared cuff, plated back of the hand, curled fingers and thumb
    part(c, [[-22, -9], [-8, -11], [-8, 11], [-22, 9]], STEEL[2], [[box(-23, -12, -7, -4), STEEL[1]], [box(-23, 5, -7, 12), STEEL[3]]]);
    part(c, box(-11, -12, -6, 12), GOLD[1], [[box(-11, -12, -6, -5), GOLD[0]], [box(-11, 5, -6, 12), GOLD[2]]]);
    part(c, [[-6, -10], [5, -12], [12, -10, 13, -5], [13, 8], [9, 12, 3, 12], [-6, 10]], STEEL[1], [[box(-7, -13, 14, -5), STEEL[0]], [box(-7, 5, 14, 13), STEEL[2]]]);
    for (const y of [-10, -4.6, 0.8, 6.2]) part(c, [[9, y], [13, y], [16, y + 0.6, 15.5, y + 2.6], [14.5, y + 4.6, 12, y + 4.6], [9, y + 4.6]], STEEL[1], [[box(8, y, 17, y + 1.8), STEEL[0]]]);
    part(c, [[-2, 6], [7, 6], [11, 9, 7, 11.5], [0, 11.5]], STEEL[2]);
    gem(c, 1, -2, 3.2, hue);
  } else if (key === 'arco') {
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(-9, -45); c.lineTo(-9, 45);
    c.strokeStyle = '#e8e2d0'; c.lineWidth = 1.3; c.stroke();
    for (const [w, color] of [[9, INK], [5.4, WOOD[1]], [1.8, WOOD[0]]]) {
      c.beginPath(); c.moveTo(-9, -45); c.bezierCurveTo(6, -44, 16, -22, 3, 0); c.bezierCurveTo(16, 22, 6, 44, -9, 45);
      c.strokeStyle = color; c.lineWidth = w; c.stroke();
    }
    part(c, box(-0.5, -10, 7, 10), WRAP[0], [[box(3, -10, 7, 10), WRAP[1]]]);
    for (const y of [-43, 43]) gem(c, -8, y, 3, hue);
  }
}

const weaponArt = new Map();
function weaponSprite(key, hue) {
  const id = key + '|' + hue;
  let art = weaponArt.get(id);
  if (art) return art;
  const [x0, x1] = WEAPON_BOX[key];
  const half = key === 'arco' ? 52 : 28;
  const c = document.createElement('canvas');
  c.width = (x1 - x0 + 16) * 4; c.height = half * 8;
  const g = c.getContext('2d');
  g.scale(4, 4);
  g.translate(8 - x0, half);
  paintWeapon(g, key, hue);
  art = { c, ox: 8 - x0, oy: half };
  if (weaponArt.size > 40) weaponArt.delete(weaponArt.keys().next().value);
  weaponArt.set(id, art);
  return art;
}

function stampWeapon(ctx, key, hue, x, y, angle, scale = 1) {
  const art = weaponSprite(key, hue);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(art.c, -art.ox, -art.oy, art.c.width / 4, art.c.height / 4);
  ctx.restore();
}

/* Draws the hero's weapon over a frame drawn with its feet at (0,0).
   `turn` overrides the pose's angle. The fist is painted again on top, so the
   grip passes inside the hand. */
function drawWeapon(ctx, hero, pose, height = SPRITE_H, turn) {
  if (pose === 'ko') return;
  const look = looksOf(hero);
  const info = ATLAS[look.style];
  const frame = info.frames[pose];
  let i = HAND_POSES.indexOf(pose);
  if (!frame || i < 0) i = 0;                            // in-between frames: reuse the guard hand
  const [px, py] = HANDS[look.style][i];
  const k = HAND_K[look.style][i];
  const hx = px / k, hy = py / k;                        // hand in frame pixels
  const s = height / info.height;
  const x = (hx - frame[4]) * s, y = (hy - frame[3]) * s;
  const unit = height / 168;
  const key = weaponOf(hero).key;
  const angle = (turn === undefined ? HOLD[key][i] : turn) * Math.PI / 180;
  const radius = Math.round(info.height * 0.058);        // about one fist
  if (key === 'manopla') {                               // worn over the hand, not held
    stampWeapon(ctx, key, look.hue, x, y, angle, unit);
    return;
  }
  stampWeapon(ctx, key, look.hue, x, y, angle, unit);
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, radius * s * 0.82, 0, TAU); ctx.clip();
  drawSprite(ctx, hero, pose, height);
  ctx.restore();
}

/* ---------------- powers ---------------- */

/* One cluster of crystals bursting from the floor. */
function drawSpikes(ctx, p) {
  const age = 18 - p.life;                               // 0 → 17
  const grow = Math.min(1, age / 4) * Math.min(1, p.life / 5);
  if (grow <= 0) return;
  stamp(ctx, `hsla(${p.hue},100%,65%,1)`, p.x, GROUND - 6, 34, 0.55 * grow);
  ctx.globalAlpha = 1;
  ctx.lineJoin = 'round';
  for (const [dx, h, w, lean] of [[-13, 38, 8, -9], [14, 46, 9, 10], [0, 68, 12, Math.sign(p.x % 7 - 3) * 4]]) {
    const top = [p.x + dx + lean, GROUND - h * grow];
    const g = ctx.createLinearGradient(p.x + dx, GROUND, top[0], top[1]);
    g.addColorStop(0, `hsl(${p.hue},75%,28%)`);
    g.addColorStop(0.6, `hsl(${p.hue},90%,62%)`);
    g.addColorStop(1, '#ffffff');
    ctx.beginPath(); ctx.moveTo(p.x + dx - w, GROUND + 4); ctx.lineTo(...top); ctx.lineTo(p.x + dx + w, GROUND + 4); ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = `hsl(${p.hue},60%,16%)`; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x + dx - w * 0.3, GROUND); ctx.lineTo(...top);   // lit ridge
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
}

/* Returns true if it drew this projectile. */
function drawWeaponProj(ctx, p, t) {
  if (!['faca', 'flecha', 'lamina', 'espinho'].includes(p.kind)) return false;
  if (p.delay > 0) return true;
  ctx.save();
  const col = `hsla(${p.hue},100%,65%,1)`;
  const dir = Math.sign(p.vx) || 1;
  if (p.kind === 'espinho') drawSpikes(ctx, p);
  else if (p.kind === 'faca') {
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(dir, 1); smear(ctx, 0, 0, 66, 7, p.hue, 0.8); ctx.restore();
    stamp(ctx, col, p.x, p.y, 18, 0.7);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    stampWeapon(ctx, 'faca', p.hue, p.x - dir * 16, p.y, dir > 0 ? 0 : Math.PI);
  } else if (p.kind === 'flecha') {
    ctx.globalCompositeOperation = 'lighter';
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.PI / 2); smear(ctx, 0, 0, 80, 7, p.hue, 0.8); ctx.restore();
    stamp(ctx, col, p.x, p.y, 18, 0.8);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.translate(p.x, p.y); ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#c9a06a'; ctx.fillRect(-34, -1.5, 34, 3);
    part(ctx, [[-2, -5], [11, 0], [-2, 5]], STEEL[0], [[box(-2, 0, 11, 5), STEEL[2]]]);
    part(ctx, [[-36, -6], [-26, 0], [-36, 6], [-31, 0]], `hsl(${p.hue},95%,62%)`);
  } else {                                               // blade wave
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(p.x, p.y); ctx.scale(dir, 1);
    stamp(ctx, col, -6, 0, 58, 0.55);
    for (const [r, alpha, color] of [[52, 0.9, `hsl(${p.hue},100%,62%)`], [46, 1, '#ffffff']]) {
      ctx.globalAlpha = alpha; ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-18, -r); ctx.quadraticCurveTo(r * 0.9, 0, -18, r); ctx.quadraticCurveTo(r * (color === '#ffffff' ? 0.62 : 0.2), 0, -18, -r);
      ctx.fill();
    }
  }
  ctx.restore();
  return true;
}
