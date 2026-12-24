'use strict';
/* ============================================================
   racedraw.js — the body features of each race, drawn over the
   painted fighters. Cosmetic only.
   ============================================================ */

/* Per frame: [eyeX, eyeY, head tilt in degrees, hipX, hipY] in frame pixels. */
const BODY_POSES = ['guard', 'walk', 'punch', 'kick', 'crouch', 'jump', 'block', 'hurt', 'sweep', 'palm', 'win', 'ko'];
const BODY = {
  ninja: [[164,30,0,110,130],[196,30,0,125,128],[202,30,0,145,130],[54,30,0,105,115],[165,30,0,90,135],[136,33,0,100,125],[124,31,0,100,135],
    [213,20,-55,115,125],[80,38,18,140,120],[166,30,0,100,140],[106,78,0,80,170],[32,18,-90,150,38]],
  monge: [[148,28,0,75,125],[180,28,0,95,125],[180,28,0,110,125],[33,30,0,100,110],[173,30,0,75,130],[112,30,0,35,115],[130,30,0,65,130],
    [24,15,-60,100,115],[137,28,0,75,130],[240,28,0,150,130],[99,62,0,65,160],[18,26,-90,150,45]],
  brigao: [[162,37,0,85,150],[172,37,0,95,150],[172,37,0,100,150],[62,37,0,95,125],[168,39,0,70,145],[115,40,0,55,140],[121,35,0,80,150],
    [50,18,-60,90,135],[115,39,0,65,160],[155,37,0,85,140],[108,61,0,75,160],[40,32,-90,170,60]],
  samurai: [[140,53,0,80,155],[141,53,0,85,155],[165,52,0,100,155],[58,50,0,100,130],[150,50,0,65,135],[132,49,0,60,130],[124,48,0,90,150],
    [52,20,-55,90,135],[96,54,0,60,160],[184,51,0,105,130],[110,86,0,75,185],[46,32,-90,150,45]],
  cavaleiro: [[147,61,0,75,155],[148,61,0,75,155],[159,61,0,90,155],[86,47,0,125,130],[146,60,0,65,150],[130,66,0,65,140],[128,50,0,90,145],
    [66,37,-25,95,140],[103,59,0,55,150],[203,57,0,115,130],[113,73,0,70,180],[76,42,-90,150,65]],
  mistico: [[150,27,0,95,135],[160,27,0,110,135],[182,27,0,120,135],[77,62,0,85,155],[166,30,0,70,130],[152,30,0,80,120],[112,28,0,75,135],
    [74,29,18,85,130],[128,33,0,75,150],[165,30,0,110,140],[96,75,0,60,180],[62,24,-90,170,40]],
};
/* Fine adjustment of the eye marks, per style. */
const EYE_NUDGE = { ninja: [-4, 2], monge: [-5, 3], brigao: [-3, 1], samurai: [-2, 1], cavaleiro: [0, 0], mistico: [-2, 1] };
const HEAD_SIZE = { ninja: 54, monge: 54, brigao: 58, samurai: 48, cavaleiro: 56, mistico: 46 };
/* Hands held in front of the face: [x, y, radius] painted again over the features. */
const HANDS_OVER = {
  ninja: { block: [[122,55,32]] },
  brigao: { guard: [[143,73,25],[186,74,22]], walk: [[153,73,25],[196,74,22]], crouch: [[152,66,24],[181,66,20]], block: [[108,55,30],[135,55,28]] },
  samurai: { block: [[150,45,18]] },
  cavaleiro: { block: [[160,45,28],[190,30,24]], crouch: [[165,88,22]] },
  monge: {}, mistico: { block: [[172,40,22]] },
};

/* Head-local shapes: origin on the eye, +x forward, unit = head height. */
function rShape(c, u, pts, fill, line = 0.032) {
  c.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) c.moveTo(p[0] * u, p[1] * u);
    else if (p.length === 4) c.quadraticCurveTo(p[0] * u, p[1] * u, p[2] * u, p[3] * u);
    else c.lineTo(p[0] * u, p[1] * u);
  });
  c.closePath();
  if (line) { c.strokeStyle = INK; c.lineWidth = line * u * 2; c.lineJoin = 'round'; c.stroke(); }
  c.fillStyle = fill; c.fill();
}
function rGlow(c, u, x, y, r, color) {
  const g = c.createRadialGradient(x * u, y * u, 0, x * u, y * u, r * u * 3);
  g.addColorStop(0, color); g.addColorStop(1, 'transparent');
  c.fillStyle = g;
  c.beginPath(); c.arc(x * u, y * u, r * u * 3, 0, TAU); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.ellipse(x * u, y * u, r * u, r * u * 0.6, 0, 0, TAU); c.fill();
}
function horn(c, u, x, y, k, dark, lit) {
  const P = (px, py) => [x + px * k, y + py * k];
  rShape(c, u, [P(0.12, 0.02), [...P(0.02, -0.42), ...P(-0.55, -0.52)], [...P(-0.14, -0.28), ...P(-0.13, 0.04)]], dark);
  rShape(c, u, [P(0.06, -0.04), [...P(-0.02, -0.34), ...P(-0.4, -0.47)], [...P(-0.08, -0.27), ...P(-0.02, -0.03)]], lit, 0);
}
function pointedEar(c, u, len, skin, shade) {
  rShape(c, u, [[-0.24, -0.05], [-0.45, -0.1, -0.34 - len, -0.34], [-0.34 - len * 0.55, 0.06, -0.3, 0.17], [-0.2, 0.12, -0.24, -0.05]], skin);
  rShape(c, u, [[-0.3, 0.01], [-0.42, -0.02, -0.34 - len * 0.7, -0.22], [-0.34 - len * 0.4, 0.04, -0.3, 0.09]], shade, 0);
}
function beard(c, u) {
  c.save();
  c.translate(-0.02 * u, 0.11 * u);
  c.scale(0.76, 0.76);
  const dark = '#8a3b16', mid = '#b45a22', lit = '#da8338';
  rShape(c, u, [[-0.36, 0.1], [-0.16, 0.3, 0.1, 0.24], [0.26, 0.28], [0.34, 0.62, 0.16, 0.9], [0.1, 0.72], [0.0, 1.14], [-0.12, 0.82], [-0.3, 1.0], [-0.52, 0.55, -0.36, 0.1]], mid);
  rShape(c, u, [[-0.34, 0.22], [-0.4, 0.55, -0.27, 0.86], [-0.2, 0.55, -0.22, 0.32]], dark, 0);
  rShape(c, u, [[0.16, 0.36], [0.24, 0.55, 0.14, 0.76], [0.06, 0.55, 0.06, 0.36]], lit, 0);
  for (const [x, y] of [[0.0, 0.92], [-0.29, 0.82]]) rShape(c, u, [[x - 0.09, y - 0.05], [x + 0.09, y - 0.05], [x + 0.07, y + 0.07], [x - 0.07, y + 0.07]], '#e0b04a', 0.04);
  rShape(c, u, [[-0.14, 0.24], [0.06, 0.1, 0.3, 0.24], [0.34, 0.38, 0.44, 0.42], [0.2, 0.42, 0.08, 0.28], [-0.06, 0.4, -0.26, 0.36], [-0.14, 0.34, -0.14, 0.24]], lit, 0.045);
  c.restore();
}

/* Features in front of the body, and the part hidden behind the head. */
const RACE_HEAD = {
  elfo: {
    front(c, u) {
      pointedEar(c, u, 0.36, '#f0c39a', '#c98a68');
      rShape(c, u, [[-0.27, 0.17], [-0.21, 0.25], [-0.27, 0.34], [-0.33, 0.25]], '#58e0c0', 0.02);
    },
  },
  anao: { front: beard },
  ork: {
    front(c, u) {
      pointedEar(c, u, 0.2, '#6fa844', '#48702c');
      for (const [x, y, k] of [[-0.03, 0.36, 1], [0.13, 0.345, 0.8]]) {
        rShape(c, u, [[x - 0.045 * k, y], [x - 0.04 * k, y - 0.11 * k, x + 0.03 * k, y - 0.18 * k], [x + 0.075 * k, y - 0.08 * k, x + 0.045 * k, y + 0.01]], '#efe3c4', 0.022);
      }
    },
  },
  sombras: {
    back(c, u, t) {
      for (let i = 0; i < 5; i++) {
        const k = (t * 0.55 + i / 5) % 1;
        c.fillStyle = `rgba(38,20,62,${0.62 * (1 - k)})`;
        c.beginPath(); c.arc((-0.35 - k * 0.9 + Math.sin(i * 2.3) * 0.22) * u, (0.55 - k * 1.25) * u, (0.34 - k * 0.16) * u, 0, TAU); c.fill();
      }
    },
    front(c, u) {
      rGlow(c, u, 0, 0, 0.085, 'rgba(190,140,255,0.9)');
      rGlow(c, u, 0.21, -0.005, 0.06, 'rgba(190,140,255,0.8)');
    },
  },
  zumbi: {
    front(c, u) {
      c.fillStyle = 'rgba(30,38,14,0.6)';
      c.beginPath(); c.ellipse(0, 0.01 * u, 0.15 * u, 0.1 * u, 0, 0, TAU); c.fill();
      rGlow(c, u, 0.01, 0.005, 0.055, 'rgba(200,255,80,0.85)');
      c.strokeStyle = '#3a1d22'; c.lineWidth = u * 0.04; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-0.42 * u, -0.22 * u); c.quadraticCurveTo(-0.16 * u, 0.04 * u, -0.06 * u, 0.36 * u); c.stroke();
      for (const [x, y] of [[-0.32, -0.12], [-0.2, 0.03], [-0.12, 0.2]]) { c.beginPath(); c.moveTo((x - 0.08) * u, (y + 0.05) * u); c.lineTo((x + 0.08) * u, (y - 0.05) * u); c.stroke(); }
    },
  },
  dragao: {
    back(c, u) {
      horn(c, u, 0.08, -0.3, 0.6, '#7d6a48', '#b8a070');
      for (let i = 0; i < 4; i++) {
        const x = -0.4 - Math.sin(i / 3 * 1.6) * 0.22, y = -0.4 + i * 0.24;
        rShape(c, u, [[x + 0.14, y - 0.06], [x - 0.22, y - 0.02], [x + 0.14, y + 0.16]], '#2f7f68', 0.04);
      }
    },
    front(c, u) {
      horn(c, u, -0.1, -0.31, 0.74, '#c9ae78', '#f1dfae');
      rGlow(c, u, 0.01, 0, 0.045, 'rgba(255,170,30,0.8)');
    },
  },
  ciborgue: {
    front(c, u) {
      c.save();
      c.scale(0.72, 0.72);
      rShape(c, u, [[-0.16, -0.17], [0.13, -0.19], [0.21, -0.02], [0.14, 0.2], [-0.08, 0.28], [-0.3, 0.1], [-0.28, -0.08]], '#97a5ba');
      rShape(c, u, [[-0.14, -0.14], [0.11, -0.16], [0.13, -0.09], [-0.22, -0.04]], '#dbe4f2', 0);
      rShape(c, u, [[-0.02, -0.08], [0.11, -0.02], [0.08, 0.08], [-0.05, 0.08]], '#232a38', 0.03);
      rGlow(c, u, 0.035, 0.005, 0.06, 'rgba(255,40,40,0.95)');
      c.fillStyle = INK;
      for (const [x, y] of [[-0.21, 0.07], [-0.07, 0.21], [0.1, 0.13]]) { c.beginPath(); c.arc(x * u, y * u, 0.025 * u, 0, TAU); c.fill(); }
      c.strokeStyle = INK; c.lineWidth = u * 0.085; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-0.34 * u, 0); c.lineTo(-0.58 * u, -0.55 * u); c.stroke();
      c.strokeStyle = '#97a5ba'; c.lineWidth = u * 0.035; c.stroke();
      rShape(c, u, [[-0.44, -0.07], [-0.26, -0.07], [-0.26, 0.11], [-0.44, 0.11]], '#566176', 0.04);
      rGlow(c, u, -0.58, -0.55, 0.04, 'rgba(255,60,60,0.9)');
      c.restore();
    },
  },
  demonio: {
    back(c, u) { horn(c, u, 0.12, -0.3, 0.68, '#3a1a20', '#6a343c'); },
    front(c, u) {
      horn(c, u, -0.08, -0.31, 0.85, '#2a141b', '#8a4a50');
      pointedEar(c, u, 0.2, '#c9383c', '#8e2028');
      rGlow(c, u, 0.01, 0, 0.045, 'rgba(255,200,40,0.8)');
    },
  },
};

const TAILS = {
  dragao: { dark: '#1f5f4e', main: '#3a9b80', thick: 0.42, spikes: true },
  demonio: { dark: '#7a1822', main: '#c4353d', thick: 0.19, spikes: false },
};
/* The tail leaves the hip, sags behind and curls up, swaying. */
function raceTail(c, u, hx, hy, floor, lying, t, def) {
  const sway = Math.sin(t * 2.4) * 0.16;
  const low = Math.min(floor - 6, hy + u * 1.5);
  const p0 = [hx + u * 0.15, hy];
  const p1 = [hx - u * 0.9, lying ? floor - 8 : low + u * 0.25];
  const p2 = [hx - u * 1.9, lying ? floor - 8 : low + u * (sway - 0.1)];
  const p3 = [hx - u * (lying ? 2.6 : 2.05), lying ? floor - 12 : hy - u * (0.15 - sway * 1.6)];
  const at = k => {
    const a = (1 - k) ** 3, b = 3 * (1 - k) ** 2 * k, d = 3 * (1 - k) * k * k, e = k ** 3;
    return [a * p0[0] + b * p1[0] + d * p2[0] + e * p3[0], Math.min(floor - 3, a * p0[1] + b * p1[1] + d * p2[1] + e * p3[1])];
  };
  const pts = Array.from({ length: 64 }, (_, i) => at(i / 63));
  const radius = i => u * def.thick * 0.5 * (1 - i / 63 * 0.78);
  const pass = (color, grow, shift) => {
    c.fillStyle = color;
    pts.forEach(([x, y], i) => { c.beginPath(); c.arc(x, y - radius(i) * shift, Math.max(1, radius(i) * (1 - shift) + grow), 0, TAU); c.fill(); });
  };
  if (def.spikes) for (let i = 9; i < 60; i += 9) {
    const [x, y] = pts[i], r = radius(i);
    c.beginPath(); c.moveTo(x - r * 0.9, y - r * 0.4); c.lineTo(x - r * 0.1, y - r * 2.1); c.lineTo(x + r * 0.9, y - r * 0.4); c.closePath();
    c.strokeStyle = INK; c.lineWidth = u * 0.09; c.lineJoin = 'round'; c.stroke(); c.fillStyle = '#d8c48c'; c.fill();
  }
  pass(INK, u * 0.05, 0);
  pass(def.dark, 0, 0);
  pass(def.main, 0, 0.28);
  if (!def.spikes) {                                  // the demon's spade tip
    const [x, y] = pts[63], [bx, by] = pts[54];
    c.save(); c.translate(x, y); c.rotate(Math.atan2(y - by, x - bx));
    c.beginPath(); c.moveTo(u * 0.34, 0); c.lineTo(-u * 0.04, -u * 0.19); c.lineTo(u * 0.04, 0); c.lineTo(-u * 0.04, u * 0.19); c.closePath();
    c.strokeStyle = INK; c.lineWidth = u * 0.09; c.lineJoin = 'round'; c.stroke(); c.fillStyle = def.main; c.fill();
    c.restore();
  }
}

/* Draws the race's features for one frame. The context is in frame pixels
   (0,0 = the frame's top left). `layer` is 'back' or 'front'. */
function drawRaceLayer(ctx, look, pose, frameH, layer) {
  const parts = RACE_HEAD[look.race];
  if (!parts) return;
  const i = Math.max(0, BODY_POSES.indexOf(pose));
  const [ex, ey, tilt, hx, hy] = BODY[look.style][i];
  const u = HEAD_SIZE[look.style], t = performance.now() / 1000;
  if (layer === 'back' && TAILS[look.race]) raceTail(ctx, u, hx, hy, frameH, pose === 'ko', t, TAILS[look.race]);
  if (!parts[layer]) return;
  ctx.save();
  ctx.translate(ex + EYE_NUDGE[look.style][0], ey + EYE_NUDGE[look.style][1]);
  ctx.rotate(tilt * Math.PI / 180);
  parts[layer](ctx, u, t);
  ctx.restore();
}
