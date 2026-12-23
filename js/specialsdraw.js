'use strict';
/* ============================================================
   specialsdraw.js — the look of the six specials (tecla L).
   Cosmetic only. Same dark outline and element matter as the
   class powers, tinted with the hero's own colour.
   ============================================================ */

const heroElement = (m, owner) => elementOf(m.fighters[owner].hero).key;

/* A tapered ribbon from (x0,y0), wide, to (x1,y1), a point. */
function ribbon(ctx, x0, y0, x1, y1, width, sway, color) {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sway;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x0, y0 - width);
  ctx.quadraticCurveTo(mx, my - width * 0.5, x1, y1);
  ctx.quadraticCurveTo(mx, my + width * 0.5, x0, y0 + width);
  ctx.fill();
}

/* Orbe: a dense core in a dark rim, matter circling it, a tail that flows behind. */
function drawOrb(ctx, p, t, el) {
  const dir = Math.sign(p.vx) || 1, r = p.r * 1.7, [hi, mid, dark] = PAL[el];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(dir, 1);
  halo(ctx, el, 0, 0, r * 3, 0.7);
  for (let i = 0; i < 3; i++) {
    const y = (i - 1) * r * 0.55;
    ribbon(ctx, -r * 0.3, y, -r * (4.2 - Math.abs(i - 1) * 1.4), y * 0.3 + wob(t, i) * 6, r * 0.34, wob(t * 1.3, i + 2) * 9, i === 1 ? mid : dark);
  }
  const back = a => Math.sin(a) < 0;                       // half the matter passes behind
  const ring = (front) => {
    for (let i = 0; i < 4; i++) {
      const a = t * 11 + i * TAU / 4;
      if (back(a) === front) continue;
      matter(ctx, el, Math.cos(a) * r * 1.7, Math.sin(a) * r * 0.7, 5.2, a, t, i);
    }
  };
  ring(false);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ink(ctx, mid, 1.6);
  const g = ctx.createRadialGradient(r * 0.25, -r * 0.25, 1, 0, 0, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, hi); g.addColorStop(1, rgba(mid, 0));
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = `hsl(${p.hue},95%,72%)`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.68, t * 9, t * 9 + 2.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.45, -t * 13, -t * 13 + 1.8); ctx.stroke();
  ring(true);
  ctx.restore();
}

/* Abalo: stone spikes bursting out of the floor, the newest tallest, with dust. */
function drawQuake(ctx, p, t, el) {
  const dir = Math.sign(p.vx) || 1, [hi, mid] = PAL[el];
  ctx.save();
  ctx.translate(p.x, GROUND);
  ctx.scale(dir, 1);
  halo(ctx, el, -20, -10, 60, 0.55);
  ctx.strokeStyle = '#17101a'; ctx.lineWidth = 3;            // the floor cracking behind
  ctx.beginPath(); ctx.moveTo(8, 2);
  for (let i = 1; i <= 6; i++) ctx.lineTo(-i * 17, 2 + (i % 2 ? 5 : -2));
  ctx.stroke();
  for (let i = 4; i >= 0; i--) {
    const x = -i * 19, h = (44 - i * 7) * (1 + 0.08 * wob(t * 2, i)), w = 11 - i, lean = 5 + (i % 2) * 5;
    ctx.beginPath(); ctx.moveTo(x - w, 3); ctx.lineTo(x + lean, -h); ctx.lineTo(x + w, 3); ctx.closePath();
    ink(ctx, '#6b5560', 1.4);
    ctx.beginPath(); ctx.moveTo(x - w, 3); ctx.lineTo(x + lean, -h); ctx.lineTo(x, 3); ctx.fillStyle = '#9a8290'; ctx.fill();
    ctx.beginPath();                                          // the tip burns with the element
    ctx.moveTo(x + lean * 0.45 - w * 0.34, -h * 0.62); ctx.lineTo(x + lean, -h); ctx.lineTo(x + lean * 0.45 + w * 0.34, -h * 0.62); ctx.closePath();
    ctx.fillStyle = i ? mid : hi; ctx.fill();
  }
  for (let i = 0; i < 4; i++) puff(ctx, -i * 24 + wob(t, i) * 4, -6 - i * 3, 14 + i * 3, 0.3);
  for (let i = 0; i < 4; i++) {                              // flying chips
    const k = (t * 3 + i / 4) % 1;
    matter(ctx, el, 14 - i * 16 - k * 14, -18 - Math.sin(k * Math.PI) * 34, 3.2, -1.6 + i, t, i);
  }
  ctx.restore();
}

/* Investida: wind cut around the charging body. Fighter space: feet at (0,0), facing right. */
function drawDashFx(ctx, f, t, el) {
  const [hi, mid] = PAL[el];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const y = -28 - i * 20 + wob(t, i) * 3, len = 80 + noise(i) * 60;
    ctx.globalAlpha = 0.5;
    ribbon(ctx, -18, y, -18 - len, y, i % 2 ? 2 : 3.5, 0, i % 2 ? hi : mid);
  }
  ctx.globalAlpha = 0.4;                                     // the air parting in front
  ctx.strokeStyle = hi; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(34, -140); ctx.quadraticCurveTo(84, -76, 34, -10); ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = mid;
  ctx.beginPath(); ctx.moveTo(24, -126); ctx.quadraticCurveTo(64, -76, 24, -24); ctx.stroke();
  ctx.restore();
}

/* Dreno: dark tendrils reach from the palm; when they bite, life flows back. */
function drawDrainFx(ctx, f, t) {
  const mv = f.atk, live = f.st - mv.startup;
  if (live < -4) return;
  const reach = mv.reach * f.hero.stats.reach * weaponOf(f.hero).reach;
  const grow = clamp((live + 4) / 6, 0, 1), fade = 1 - clamp((live - mv.active - 6) / 8, 0, 1);
  if (fade <= 0) return;
  ctx.save();
  ctx.globalAlpha = fade;
  halo(ctx, 'sombra', 46, -96, 34, 0.8);
  for (let i = 0; i < 3; i++) {
    const y = -96 + (i - 1) * 20;
    ribbon(ctx, 46, -96, 46 + reach * grow, y + wob(t, i) * 7, 7, wob(t * 1.7, i) * 24, '#2a0f3e');
    ribbon(ctx, 46, -96, 46 + reach * grow * 0.92, y + wob(t, i) * 7, 3, wob(t * 1.7, i) * 24, '#b765ff');
  }
  if (f.atkHit) {                                            // motes drawn from the rival to the hand
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const k = (t * 2.6 + i / 9) % 1;
      const x = 46 + reach * (1 - k), y = -96 + Math.sin(k * Math.PI) * (i % 2 ? 34 : -34) * noise(i + 2);
      stamp(ctx, 'hsla(130,90%,62%,1)', x, y, 8 + 5 * k, 0.85);
    }
  }
  ctx.restore();
}

/* Escudo: a soft dome, a few arcs of light sliding over it, matter circling. */
function drawShieldFx(ctx, f, t) {
  const L = looksOf(f.hero), el = elementOf(f.hero).key, [hi] = PAL[el];
  const fade = Math.min(1, f.shield / 20), R = 88;
  ctx.save();
  ctx.translate(0, -78);
  ctx.scale(0.82, 1.06);
  const g = ctx.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
  g.addColorStop(0, `hsla(${L.hue},100%,70%,0)`);
  g.addColorStop(0.88, `hsla(${L.hue},100%,70%,0.2)`);
  g.addColorStop(1, `hsla(${L.hue},100%,85%,0.42)`);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = fade;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = hi;
  for (const [rad, from, len, width] of [[R - 2, t * 1.4, 1.1, 3], [R - 2, t * 1.4 + 3.1, 0.7, 2], [R * 0.86, -t * 2, 0.6, 1.5]]) {
    ctx.lineWidth = width; ctx.globalAlpha = 0.7 * fade;
    ctx.beginPath(); ctx.arc(0, 0, rad, from, from + len); ctx.stroke();
  }
  ctx.globalAlpha = fade;                                   // a glint near the top
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-R * 0.42, -R * 0.58, 16, 6, -0.7, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 4; i++) {
    const a = t * 1.4 + i * TAU / 4;
    matter(ctx, el, Math.cos(a) * R, Math.sin(a) * R * 0.92, 4.6, a, t, i);
  }
  ctx.restore();
}

/* Salto Sombrio: the body breaks into smoke here and tears out of it there. */
function drawBlinkFx(ctx, s, t, k) {
  ctx.save();
  halo(ctx, 'sombra', s.x, s.y - 74, 78, 0.85 * (1 - k));
  ctx.globalAlpha = 1 - k;
  for (let i = 0; i < 12; i++) {                             // smoke rising and spreading
    const a = noise(i) * TAU;
    puff(ctx, s.x + Math.cos(a) * 30 * (0.4 + k * 1.4), s.y - 16 - i * 9 - k * 30, (9 + noise(i + 2) * 12) * (1 - k * 0.6), 0.7 * (1 - k));
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {                              // wisps curling around where it happened
    const y = s.y - 34 - i * 40, spin = t * 4 + i * 2.1 + k * 5, r = 30 + k * 26;
    ctx.strokeStyle = i === 1 ? '#c7a2ff' : '#8a4bc4';
    ctx.lineWidth = 3.5 * (1 - k); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(s.x, y, r, r * 0.32, 0, spin, spin + 2.6); ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const a = noise(i + 9) * TAU, d = 18 + k * 60;
    stamp(ctx, 'hsla(268,90%,70%,1)', s.x + Math.cos(a) * d, s.y - 74 + Math.sin(a) * d * 1.2, 7 * (1 - k), 0.9 * (1 - k));
  }
  ctx.restore();
}
