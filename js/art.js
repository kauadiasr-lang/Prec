'use strict';
/* ============================================================
   art.js — procedural fighter art: a jointed body (2-bone IK),
   six outfit styles, poses for every move and smooth blending.
   Cosmetic only. Looks derive from the hero's name and hue, so a
   hero always looks the same, on both sides of an online match.
   ============================================================ */

const STYLES = ['ninja', 'monge', 'brigao', 'samurai', 'cavaleiro', 'mistico'];
const STYLE_PT = { ninja: 'Ninja', monge: 'Monge', brigao: 'Brigão', samurai: 'Samurai', cavaleiro: 'Cavaleiro', mistico: 'Místico' };
const SKINS = ['#f2c9a0', '#dda878', '#b97c50', '#8a5636', '#f6d8bd'];
const HAIRS = ['#1b1620', '#4a2a18', '#d9b25a', '#e8e8f0', '#8c2f2f'];
const OUTLINE = '#0b0810';

const lookCache = new Map();
function looksOf(hero) {
  const key = hero.name + '|' + hero.syn.hue;
  let l = lookCache.get(key);
  if (l) return l;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const r = new Rng(h >>> 0);
  const hue = hero.syn.hue;
  const style = r.pick(STYLES);
  l = {
    style,
    hue,
    skin: r.pick(SKINS),
    hair: r.pick(HAIRS),
    hairStyle: r.pick(['spikes', 'mohawk', 'long', 'short', 'topknot']),
    main: `hsl(${hue},72%,48%)`,
    mainDk: `hsl(${hue},70%,30%)`,
    mainLt: `hsl(${hue},85%,66%)`,
    cloth: `hsl(${hue},30%,16%)`,
    clothDk: `hsl(${hue},30%,10%)`,
    accent: r.pick(['#f4c542', '#e9e9f2', `hsl(${(hue + 180) % 360},75%,55%)`, '#c23b3b']),
    glow: `hsl(${hue},100%,72%)`,
    bulk: 0.55 + hero.stats.weight * 0.45,
    horns: r.next() < 0.5,
    scar: r.next() < 0.3,
  };
  lookCache.set(key, l);
  return l;
}

/* ---------------- poses (facing right, feet on y = 0) ---------------- */

const P = (hip, chest, head, fh, bh, ff, bf) => ({ hip, chest, head, fh, bh, ff, bf });

const POSES = {
  guard:  P([-2, -66], [2, -98], [6, -124], [36, -98], [24, -88], [22, 0], [-24, 0]),
  crouch: P([-6, -38], [0, -66], [6, -91], [32, -70], [20, -62], [30, 0], [-28, 0]),
  block:  P([-6, -63], [-5, -95], [-4, -119], [24, -118], [22, -100], [22, 0], [-26, 0]),
  lowBlock: P([-8, -36], [-5, -62], [-2, -86], [26, -72], [22, -56], [28, 0], [-28, 0]),
  jump:   P([0, -72], [3, -104], [6, -129], [34, -106], [18, -98], [20, -38], [-14, -30]),
  stun:   P([-8, -63], [-20, -92], [-28, -115], [8, -82], [-44, -94], [16, 0], [-28, 0]),
  win:    P([0, -68], [0, -101], [1, -127], [22, -162], [-22, -80], [20, 0], [-20, 0]),
  ready:  P([-2, -68], [2, -100], [5, -126], [28, -98], [12, -90], [22, 0], [-22, 0]),

  punchW: P([-4, -64], [-6, -96], [-1, -119], [4, -101], [26, -103], [26, 0], [-24, 0]),
  punchA: P([8, -63], [16, -93], [21, -116], [64, -103], [20, -91], [32, 0], [-22, 0]),
  crossW: P([-8, -63], [-12, -95], [-7, -118], [10, -103], [-30, -93], [24, 0], [-26, 0]),
  kickW:  P([2, -69], [-10, -101], [-8, -124], [18, -107], [-16, -89], [30, -58], [-6, 0]),
  kickA:  P([8, -73], [-16, -97], [-22, -119], [6, -91], [-36, -83], [78, -106], [-4, 0]),
  lowW:   P([-4, -42], [-6, -70], [0, -93], [22, -80], [-12, -66], [18, -22], [-20, 0]),
  lowA:   P([0, -40], [-10, -68], [-6, -91], [16, -74], [-28, -62], [64, -16], [-18, 0]),
  sweepW: P([-10, -28], [-10, -54], [-4, -76], [16, -48], [-28, -22], [6, -4], [-26, 0]),
  sweepA: P([-4, -24], [-22, -46], [-22, -68], [-2, -52], [-42, -4], [68, -6], [-26, 0]),
  airW:   P([0, -68], [-2, -98], [2, -120], [24, -104], [-8, -92], [18, -48], [-20, -36]),
  airA:   P([4, -66], [-18, -90], [-22, -113], [2, -90], [-40, -84], [68, -46], [-14, -32]),
  dashW:  P([-10, -50], [-8, -78], [-2, -100], [-14, -80], [14, -82], [12, 0], [-34, 0]),
  dashA:  P([8, -52], [34, -72], [44, -92], [80, -80], [8, -70], [18, -6], [-44, -10]),
  palmW:  P([-6, -59], [-12, -89], [-8, -112], [-8, -85], [-18, -79], [28, 0], [-28, 0]),
  palmA:  P([2, -57], [10, -87], [16, -110], [58, -93], [52, -77], [34, 0], [-28, 0]),
  quakeW: P([0, -69], [-2, -103], [2, -126], [8, -159], [-8, -155], [26, 0], [-24, 0]),
  quakeA: P([-4, -30], [12, -50], [24, -68], [44, -6], [-24, -50], [30, 0], [-30, 0]),
  shield: P([-4, -59], [-2, -91], [2, -114], [22, -97], [16, -109], [28, 0], [-28, 0]),
};

const MOVE_POSES = {
  'Soco': ['punchW', 'punchA'],
  'Chute baixo': ['lowW', 'lowA'],
  'Golpe forte': ['kickW', 'kickA'],
  'Rasteira': ['sweepW', 'sweepA'],
  'Chute aéreo': ['airW', 'airA'],
  'Investida': ['dashW', 'dashA'],
  'Dreno': ['palmW', 'palmA'],
  'Salto Sombrio': ['crossW', 'punchA'],
};

function clonePose(p) {
  const o = {};
  for (const k in p) o[k] = [p[k][0], p[k][1]];
  return o;
}

function blendPose(a, b, t) {
  for (const k in a) {
    a[k][0] += (b[k][0] - a[k][0]) * t;
    a[k][1] += (b[k][1] - a[k][1]) * t;
  }
}

/* Target pose for a fighter in its current state. */
function targetPose(f, t, victory) {
  let name = 'guard';
  if (victory) name = 'win';
  else if (f.state === 'stun') name = 'stun';
  else if (f.state === 'jump') name = 'jump';
  else if (f.state === 'block') name = f.crouch ? 'lowBlock' : 'block';
  else if (f.state === 'crouch') name = 'crouch';
  else if (f.state === 'attack' && f.atk) {
    const a = f.atk;
    const pair = MOVE_POSES[a.name] || MOVE_POSES['Soco'];
    name = f.st <= a.startup ? pair[0] : (f.st <= a.startup + a.active + 4 ? pair[1] : 'guard');
  } else if (f.state === 'cast') {
    const s = f.hero.special;
    if (s === 'orb') name = f.st < 5 ? 'palmW' : 'palmA';
    else if (s === 'quake') name = f.st < 8 ? 'quakeW' : 'quakeA';
    else name = 'shield';
  }
  const p = clonePose(POSES[name]);

  if (name === 'guard') {
    const bob = Math.sin(t * 5 + f.facing) * 2.2;
    for (const k of ['chest', 'head', 'fh', 'bh']) p[k][1] += bob;
    p.hip[1] += bob * 0.5;
    if (f.state === 'walk') {
      const s = Math.sin(t * 11);
      p.ff[0] += s * 14; p.ff[1] -= Math.max(0, Math.cos(t * 11)) * 10;
      p.bf[0] -= s * 14; p.bf[1] -= Math.max(0, -Math.cos(t * 11)) * 10;
    }
  }
  return p;
}

/* ---------------- drawing primitives ---------------- */

/* Two-bone IK: returns [joint, end] from root toward target. */
function solveLimb(root, target, l1, l2, bend) {
  const dx = target[0] - root[0], dy = target[1] - root[1];
  const raw = Math.hypot(dx, dy) || 0.001;
  const d = clamp(raw, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.2);
  const base = Math.atan2(dy, dx);
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [
    [root[0] + Math.cos(base + bend * a) * l1, root[1] + Math.sin(base + bend * a) * l1],
    [root[0] + Math.cos(base) * d, root[1] + Math.sin(base) * d],
  ];
}

function capsulePath(ctx, a, b, r1, r2) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  ctx.beginPath();
  ctx.arc(a[0], a[1], r1, ang + Math.PI / 2, ang - Math.PI / 2);
  ctx.arc(b[0], b[1], r2, ang - Math.PI / 2, ang + Math.PI / 2);
  ctx.closePath();
}

/* Tapered capsule with outline: a muscle segment. */
function capsule(ctx, a, b, r1, r2, fill) {
  limb(ctx, [[a, b, r1, r2, fill]]);
}

/* Several segments sharing a single outline: stroke them all, then fill. */
function limb(ctx, segs) {
  ctx.lineWidth = 4;
  ctx.strokeStyle = OUTLINE;
  for (const [a, b, r1, r2] of segs) { capsulePath(ctx, a, b, r1, r2); ctx.stroke(); }
  for (const [a, b, r1, r2, fill] of segs) { capsulePath(ctx, a, b, r1, r2); ctx.fillStyle = fill; ctx.fill(); }
}

function shape(ctx, pts, fill, line = 3) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.lineJoin = 'round';
  if (line) { ctx.lineWidth = line; ctx.strokeStyle = OUTLINE; ctx.stroke(); }
  ctx.fillStyle = fill;
  ctx.fill();
}

function circle(ctx, x, y, r, fill, line = 3) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (line) { ctx.lineWidth = line; ctx.strokeStyle = OUTLINE; ctx.stroke(); }
  ctx.fillStyle = fill;
  ctx.fill();
}

function cloth(ctx, from, sway, len, width, color) {
  const [x, y] = from;
  ctx.beginPath();
  ctx.moveTo(x, y - width / 2);
  ctx.quadraticCurveTo(x - len * 0.55, y - width + sway, x - len, y + sway * 1.8);
  ctx.quadraticCurveTo(x - len * 0.5, y + width / 2 + sway, x, y + width / 2);
  ctx.closePath();
  ctx.lineWidth = 2.5; ctx.strokeStyle = OUTLINE; ctx.stroke();
  ctx.fillStyle = color; ctx.fill();
}

/* ---------------- the fighter ---------------- */

function drawArm(ctx, L, shoulder, target, front) {
  const b = L.bulk;
  const [elbow, hand] = solveLimb(shoulder, target, 26, 26, 1);
  const sleeved = L.style === 'ninja' || L.style === 'mistico' || L.style === 'samurai';
  const armored = L.style === 'cavaleiro';
  const upper = armored ? '#8d93a6' : sleeved ? (L.style === 'ninja' ? L.cloth : L.main) : L.skin;
  const fore = armored ? '#a9afc2' : L.style === 'ninja' ? L.cloth : L.skin;
  limb(ctx, [[shoulder, elbow, 8 * b, 5.5 * b, upper], [elbow, hand, 6 * b, 4.2 * b, fore]]);
  // wraps / bracers
  const mid = [elbow[0] + (hand[0] - elbow[0]) * 0.45, elbow[1] + (hand[1] - elbow[1]) * 0.45];
  capsule(ctx, mid, hand, 6 * b, 5 * b, L.style === 'monge' ? L.accent : L.mainDk);
  const glove = L.style === 'brigao' ? L.main : L.style === 'cavaleiro' ? '#6d7386' : L.skin;
  circle(ctx, hand[0], hand[1], L.style === 'brigao' ? 8.5 * b : 6 * b, glove, 2.5);
  if (!front) return hand;
  if (L.style === 'samurai' || L.style === 'cavaleiro') {
    ctx.save();
    ctx.translate(shoulder[0], shoulder[1]);
    shape(ctx, [[-12 * b, -4], [0, -12 * b], [13 * b, -4], [9 * b, 9], [-9 * b, 9]], L.style === 'cavaleiro' ? '#b7bdd0' : L.accent);
    if (L.horns) shape(ctx, [[-2, -10 * b], [3, -23 * b], [8, -9 * b]], L.mainLt);
    ctx.restore();
  }
  return hand;
}

function drawLeg(ctx, L, hip, target) {
  const b = L.bulk;
  const [knee, foot] = solveLimb(hip, target, 36, 36, -1);
  const pants = L.style === 'cavaleiro' ? '#6d7386'
    : L.style === 'brigao' ? '#2d3552'
    : L.style === 'monge' ? L.main : L.cloth;
  const wide = L.style === 'samurai' || L.style === 'monge';
  limb(ctx, [[hip, knee, 10 * b, (wide ? 9 : 6.5) * b, pants], [knee, foot, (wide ? 9 : 7) * b, (wide ? 7 : 4.5) * b, pants]]);
  const shin = [knee[0] + (foot[0] - knee[0]) * 0.55, knee[1] + (foot[1] - knee[1]) * 0.55];
  const boot = L.style === 'monge' ? L.accent : L.style === 'cavaleiro' ? '#a9afc2' : L.mainDk;
  capsule(ctx, shin, foot, 6 * b, 5 * b, boot);
  // foot shape, pointing with the shin
  const ang = Math.atan2(foot[1] - knee[1], foot[0] - knee[0]) - Math.PI / 2;
  ctx.save();
  ctx.translate(foot[0], foot[1]);
  ctx.rotate(clamp(ang, -1.4, 0.6));
  shape(ctx, [[-6, -5], [8, -5], [16, 1], [15, 5], [-6, 5]], boot);
  ctx.restore();
  if (L.style === 'cavaleiro' || L.style === 'samurai') circle(ctx, knee[0], knee[1], 4 * b, L.accent, 2);
  return foot;
}

function drawTorso(ctx, L, hip, chest, sway) {
  const b = L.bulk;
  const dx = chest[0] - hip[0], dy = chest[1] - hip[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;       // spine
  const nx = -uy, ny = ux;                  // across the body (to the front)
  const at = (along, side) => [hip[0] + ux * along + nx * side, hip[1] + uy * along + ny * side];

  if (L.style === 'mistico') {                // coat tails
    shape(ctx, [at(8, -11 * b), at(8, 11 * b), [hip[0] + 8 + sway, hip[1] + 40], [hip[0] - 26 + sway * 2, hip[1] + 46]], L.mainDk);
  }
  const skinTorso = L.style === 'monge';
  const base = skinTorso ? L.skin : L.style === 'cavaleiro' ? '#8d93a6' : L.style === 'ninja' ? L.cloth : L.main;
  // V-shaped trunk: narrow waist, wide chest and shoulders
  shape(ctx, [
    at(-4, -10 * b), at(len * 0.55, -12 * b), at(len + 3, -17 * b), at(len + 11, -6 * b),
    at(len + 11, 7 * b), at(len + 2, 18 * b), at(len * 0.55, 13 * b), at(-4, 10 * b),
  ], base);

  if (skinTorso) {
    ctx.strokeStyle = 'rgba(60,20,10,0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    const c = [at(len * 0.72, 2), at(len * 0.66, 13 * b), at(len * 0.66, -9 * b), at(len * 0.1, 2)];
    ctx.moveTo(...c[1]); ctx.quadraticCurveTo(...at(len * 0.56, 7), ...c[0]); ctx.quadraticCurveTo(...at(len * 0.56, -4), ...c[2]);
    ctx.moveTo(...c[0]); ctx.lineTo(...c[3]);
    ctx.moveTo(...at(len * 0.42, -5)); ctx.lineTo(...at(len * 0.42, 9));
    ctx.moveTo(...at(len * 0.26, -5)); ctx.lineTo(...at(len * 0.26, 9));
    ctx.stroke();
    for (let i = 0; i < 6; i++) {             // prayer beads
      const q = at(len + 4 - Math.sin((i / 5) * Math.PI) * 14, -10 + i * 4.6);
      circle(ctx, q[0], q[1], 2.6, L.mainDk, 1.5);
    }
  } else if (L.style === 'cavaleiro') {
    shape(ctx, [at(len * 0.45, -9 * b), at(len + 3, -13 * b), at(len + 3, 14 * b), at(len * 0.45, 11 * b)], '#b7bdd0', 2);
    shape(ctx, [at(len * 0.3, 2), at(len * 0.95, -4), at(len * 0.95, 10), at(len * 0.3, 6)], L.main, 2);
    circle(ctx, ...at(len * 0.72, 4), 4, L.accent, 2);
  } else if (L.style === 'samurai') {
    shape(ctx, [at(len + 10, -5), at(len + 10, 7), at(len * 0.35, 5)], L.skin, 2);
    shape(ctx, [at(len + 10, 7), at(len + 4, 14 * b), at(len * 0.3, 8), at(len * 0.35, 4)], L.cloth, 1.5);
  } else if (L.style === 'ninja') {
    shape(ctx, [at(-4, -6), at(len + 8, -8), at(len + 8, 8), at(-4, 7)], L.main, 2);
    ctx.strokeStyle = L.accent; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(...at(len + 8, -8)); ctx.lineTo(...at(len * 0.3, 8)); ctx.stroke();
  } else if (L.style === 'brigao') {
    shape(ctx, [at(len + 11, -4), at(len + 10, 6), at(len * 0.72, 2)], L.skin, 2);
    ctx.fillStyle = L.accent;
    ctx.fillRect(at(len * 0.55, 0)[0] - 4, at(len * 0.55, 0)[1] - 4, 9, 9);
  } else {
    ctx.strokeStyle = L.accent; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(...at(len + 8, 2)); ctx.lineTo(...at(0, 4)); ctx.stroke();
    circle(ctx, ...at(len * 0.7, 3), 4.5, L.glow, 2);
  }
  // belt and hanging sash
  cloth(ctx, at(3, -8), sway * 1.4, 22, 8, L.style === 'monge' ? L.accent : L.mainDk);
  shape(ctx, [at(-3, -11 * b), at(7, -11 * b), at(7, 11 * b), at(-3, 11 * b)], L.style === 'brigao' ? '#3a2416' : L.accent, 2);
  shape(ctx, [at(2, 8), at(-22, 13 * b), at(-20, 2)], L.style === 'monge' ? L.accent : L.main, 2);
}

function drawHead(ctx, L, head, chest, sway, hurt) {
  const [x, y] = head;
  ctx.save();
  ctx.translate(x, y); ctx.scale(1.1, 1.1); ctx.translate(-x, -y);
  capsule(ctx, [chest[0] + 1, chest[1] - 8], [x, y + 8], 6.5 * L.bulk, 5.5, L.style === 'ninja' ? L.cloth : L.skin);

  const bare = L.style !== 'cavaleiro' && L.style !== 'mistico' && L.style !== 'ninja';
  if (bare && L.hairStyle === 'long') cloth(ctx, [x - 5, y + 2], sway * 1.6, 30, 18, L.hair);
  if (L.style === 'samurai' || L.style === 'ninja') cloth(ctx, [x - 9, y - 3], sway * 2, 30, 6, L.main);

  // jaw and skull
  shape(ctx, [[x - 11, y - 5], [x - 7, y - 13], [x + 5, y - 13], [x + 11, y - 5], [x + 11, y + 4], [x + 7, y + 11], [x - 1, y + 12], [x - 9, y + 5]], L.skin);

  // eye, brow, mouth
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + 2, y - 4 + (hurt ? 1 : -1)); ctx.lineTo(x + 10, y - 3 + (hurt ? -2 : 1)); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.fillRect(x + 4, y - 2, 6, 3);
  ctx.fillStyle = L.style === 'mistico' || L.style === 'cavaleiro' ? L.glow : OUTLINE;
  ctx.fillRect(x + 7, y - 2, 3, 3);
  ctx.beginPath(); ctx.moveTo(x + 4, y + 6); ctx.lineTo(x + 9, y + (hurt ? 8 : 5)); ctx.stroke();
  if (L.scar) {
    ctx.strokeStyle = '#8e3b32'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 1, y - 8); ctx.lineTo(x + 8, y + 3); ctx.stroke();
  }

  if (L.style === 'ninja') {
    shape(ctx, [[x - 11, y - 6], [x - 7, y - 15], [x + 5, y - 15], [x + 12, y - 6], [x - 2, y - 7], [x - 6, y + 4], [x - 10, y + 4]], L.cloth, 2);
    shape(ctx, [[x - 7, y + 2], [x + 12, y + 1], [x + 8, y + 12], [x - 1, y + 13], [x - 9, y + 7]], L.main, 2);
    shape(ctx, [[x - 11, y - 8], [x + 12, y - 8], [x + 12, y - 5], [x - 11, y - 4]], L.accent, 1.5);
  } else if (L.style === 'cavaleiro') {
    shape(ctx, [[x - 13, y + 7], [x - 13, y - 8], [x - 7, y - 16], [x + 6, y - 16], [x + 13, y - 7], [x + 13, y - 4], [x + 1, y - 4], [x + 1, y + 1], [x + 12, y + 2], [x + 8, y + 12], [x - 6, y + 12]], '#9aa0b5');
    shape(ctx, [[x - 6, y - 16], [x - 18, y - 28], [x + 2, y - 26], [x + 8, y - 16]], L.main, 2);
  } else if (L.style === 'mistico') {
    shape(ctx, [[x - 16, y + 11], [x - 15, y - 10], [x - 4, y - 20], [x + 10, y - 14], [x + 14, y - 4], [x + 3, y - 9], [x - 5, y - 2], [x - 5, y + 9]], L.main);
    if (L.horns) shape(ctx, [[x - 3, y - 18], [x + 4, y - 31], [x + 5, y - 16]], L.accent, 2);
  } else {
    const h = L.hairStyle;
    if (h === 'spikes') shape(ctx, [[x - 12, y], [x - 17, y - 12], [x - 8, y - 11], [x - 10, y - 23], [x - 1, y - 14], [x + 5, y - 24], [x + 6, y - 14], [x + 16, y - 16], [x + 10, y - 7], [x - 5, y - 8]], L.hair);
    else if (h === 'mohawk') shape(ctx, [[x - 10, y - 8], [x - 9, y - 22], [x + 9, y - 24], [x + 7, y - 12]], L.main);
    else {
      shape(ctx, [[x - 12, y + 2], [x - 11, y - 10], [x - 4, y - 16], [x + 7, y - 15], [x + 12, y - 7], [x - 3, y - 8], [x - 7, y + 3]], L.hair);
      if (h === 'topknot') circle(ctx, x - 5, y - 19, 6, L.hair);
    }
    if (L.style === 'samurai' || L.style === 'brigao') shape(ctx, [[x - 11, y - 9], [x + 11, y - 9], [x + 11, y - 5], [x - 11, y - 4]], L.main, 1.5);
  }
  ctx.restore();
}

/* Draws the whole body in a pose; origin = feet, facing right.
   Returns the front hand and foot positions (for strike effects). */
function drawBody(ctx, hero, pose, t) {
  const L = looksOf(hero);
  const sway = Math.sin(t * 6 + L.hue) * 3;
  const { hip, chest, head } = pose;
  const fs = [chest[0] + 9, chest[1] - 4];
  const bs = [chest[0] - 11, chest[1] - 5];

  // far limbs first, slightly shaded
  ctx.save();
  ctx.filter = 'brightness(0.68)';
  drawArm(ctx, L, bs, pose.bh, false);
  drawLeg(ctx, L, [hip[0] - 5, hip[1]], pose.bf);
  ctx.restore();

  // a raised (kicking) leg goes over the trunk; a standing one tucks under the belt
  const kicking = pose.ff[1] < -20;
  let foot;
  if (!kicking) foot = drawLeg(ctx, L, [hip[0] + 5, hip[1] + 1], pose.ff);
  drawTorso(ctx, L, hip, chest, sway);
  if (kicking) foot = drawLeg(ctx, L, [hip[0] + 5, hip[1] + 1], pose.ff);
  drawHead(ctx, L, head, chest, sway, false);
  const hand = drawArm(ctx, L, fs, pose.fh, true);
  return { hand, foot };
}

/* Portrait for cards: the fighter in a ready stance on a coloured burst. */
function paintPortrait(canvas, hero) {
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
  ctx.translate(w / 2 - 6, h - 12);
  const s = (h - 20) / 150;
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(0, 3, 46, 8, 0, 0, TAU); ctx.fill();
  drawBody(ctx, hero, POSES.guard, 0.4);
  ctx.restore();
}
