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
const HAND_ANGLE = [-55, -45, 0, -70, -50, -35, -80, 45, -115, -25, -90];
const HANDS = {
  ninja:     [[124,42],[146,42],[228,33],[107,18],[152,75],[208,90],[92,45],[105,110],[10,32],[185,55],[45,10]],
  monge:     [[105,35],[122,35],[196,34],[52,28],[172,64],[122,50],[100,22],[102,48],[102,42],[230,40],[22,8]],
  brigao:    [[112,42],[115,42],[190,38],[115,28],[140,56],[132,76],[78,30],[95,64],[150,72],[150,40],[20,10]],
  samurai:   [[98,45],[98,40],[190,46],[98,45],[132,72],[160,86],[98,28],[122,55],[120,72],[195,45],[38,10]],
  cavaleiro: [[122,50],[125,50],[196,38],[100,25],[130,62],[175,86],[110,40],[135,30],[105,95],[225,45],[96,16]],
  mistico:   [[115,40],[112,90],[208,38],[56,88],[158,48],[128,56],[108,18],[102,50],[120,50],[188,48],[70,8]],
};

/* ---------------- weapon art: grip at (0,0), pointing +x ---------------- */

const WEAPON_BOX = { faca: [-14, 48], martelo: [-22, 72], espada: [-18, 88], lanca: [-52, 92], manopla: [-20, 22], arco: [-22, 26] };

function metal(c, y0, y1) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#f4f7ff'); g.addColorStop(0.45, '#aab3c6'); g.addColorStop(0.55, '#7b859c'); g.addColorStop(1, '#4c5468');
  return g;
}
function shape(c, pts, fill) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.stroke();
}

function paintWeapon(c, key, hue) {
  const gem = `hsl(${hue},95%,62%)`, edge = `hsla(${hue},100%,70%,0.9)`;
  const wood = '#6b4526', leather = '#3a2a22', gold = '#d9ae55';
  c.strokeStyle = '#161019'; c.lineWidth = 1.8; c.lineJoin = 'round';
  const line = pts => {                                  // glowing element edge
    c.save(); c.strokeStyle = edge; c.lineWidth = 1.6; c.shadowColor = gem; c.shadowBlur = 8;
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); c.restore();
  };
  const dot = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = gem; c.fill(); c.stroke(); };
  if (key === 'faca') {
    shape(c, [[-11, -3], [6, -3], [6, 3], [-11, 3]], leather);
    shape(c, [[5, -8], [9, -8], [9, 8], [5, 8]], gold);
    shape(c, [[9, -6], [30, -5], [46, 1], [30, 5], [9, 5]], metal(c, -6, 6));
    line([[12, 0], [38, 1]]);
  } else if (key === 'espada') {
    shape(c, [[-13, -3], [8, -3], [8, 3], [-13, 3]], leather);
    dot(-15, 0, 4);
    shape(c, [[7, -13], [12, -13], [14, 0], [12, 13], [7, 13], [9, 0]], gold);
    shape(c, [[13, -5], [74, -5], [87, 0], [74, 5], [13, 5]], metal(c, -5, 5));
    line([[16, 0], [72, 0]]);
  } else if (key === 'martelo') {
    shape(c, [[-20, -3.5], [52, -3.5], [52, 3.5], [-20, 3.5]], wood);
    shape(c, [[-20, -4.5], [-4, -4.5], [-4, 4.5], [-20, 4.5]], leather);
    shape(c, [[47, -22], [67, -22], [71, -17], [71, 17], [67, 22], [47, 22], [43, 17], [43, -17]], metal(c, -22, 22));
    shape(c, [[52, -22], [62, -22], [62, 22], [52, 22]], '#565d70');
    dot(57, 0, 5);
    line([[47, -19], [67, -19]]); line([[47, 19], [67, 19]]);
  } else if (key === 'lanca') {
    shape(c, [[-50, -2.6], [66, -2.6], [66, 2.6], [-50, 2.6]], wood);
    shape(c, [[60, -5], [66, -5], [66, 5], [60, 5]], gold);
    shape(c, [[65, -3], [74, -8], [91, 0], [74, 8], [65, 3]], metal(c, -8, 8));
    c.save(); c.lineWidth = 3; c.strokeStyle = gem;      // tassel
    for (const d of [4, 9]) { c.beginPath(); c.moveTo(60, 3); c.quadraticCurveTo(56, 6 + d, 48, 8 + d); c.stroke(); }
    c.restore();
    line([[70, 0], [86, 0]]);
  } else if (key === 'manopla') {
    shape(c, [[-18, -9], [-4, -11], [-4, 11], [-18, 9]], metal(c, -11, 11));
    shape(c, [[-4, -13], [10, -13], [17, -8], [19, 8], [11, 14], [-4, 12]], metal(c, -13, 14));
    shape(c, [[12, -11], [20, -10], [17, -5]], gold);
    shape(c, [[15, -2], [23, 0], [16, 4]], gold);
    dot(3, 0, 4.5);
    line([[-12, -8], [-12, 8]]);
  } else {                                               // bow, held upright
    c.lineCap = 'round';
    for (const [w, col] of [[7, '#161019'], [4, wood]]) {
      c.lineWidth = w; c.strokeStyle = col;
      c.beginPath(); c.moveTo(-6, -44); c.quadraticCurveTo(26, -28, 3, 0); c.quadraticCurveTo(26, 28, -6, 44); c.stroke();
    }
    c.lineWidth = 1.2; c.strokeStyle = edge;
    c.beginPath(); c.moveTo(-6, -44); c.lineTo(-6, 44); c.stroke();
    c.strokeStyle = '#161019';
    shape(c, [[0, -8], [7, -8], [7, 8], [0, 8]], leather);
    dot(3.5, 0, 2.5);
  }
}

const weaponArt = new Map();
function weaponSprite(key, hue) {
  const id = key + '|' + hue;
  let art = weaponArt.get(id);
  if (art) return art;
  const [x0, x1] = WEAPON_BOX[key];
  const half = key === 'arco' ? 50 : 28;
  const c = document.createElement('canvas');
  c.width = (x1 - x0 + 12) * 2; c.height = half * 4;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.translate(6 - x0, half);
  paintWeapon(g, key, hue);
  art = { c, ox: 6 - x0, oy: half };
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
  ctx.drawImage(art.c, -art.ox, -art.oy, art.c.width / 2, art.c.height / 2);
  ctx.restore();
}

/* Draws the hero's weapon over a frame drawn with its feet at (0,0).
   `turn` overrides the pose's angle. */
function drawWeapon(ctx, hero, pose, height = SPRITE_H, turn) {
  if (pose === 'ko') return;
  const look = looksOf(hero);
  const info = ATLAS[look.style];
  const frame = info.frames[pose];
  let i = HAND_POSES.indexOf(pose);
  if (!frame || i < 0) i = 0;                            // in-between frames: reuse the guard hand
  const [hx, hy] = HANDS[look.style][i];
  const k = HAND_K[look.style][i];
  const s = height / info.height;
  const x = (hx / k - frame[4]) * s, y = (hy / k - frame[3]) * s;
  const angle = (turn === undefined ? HAND_ANGLE[i] : turn) * Math.PI / 180;
  stampWeapon(ctx, hero.weapon, look.hue, x, y, hero.weapon === 'arco' ? angle * 0.25 : angle, height / 168);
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
    ctx.strokeStyle = '#161019'; ctx.lineWidth = 1.2;
    shape(ctx, [[-2, -5], [11, 0], [-2, 5]], '#f0f4ff');
    shape(ctx, [[-36, -6], [-26, 0], [-36, 6], [-31, 0]], `hsl(${p.hue},95%,62%)`);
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
