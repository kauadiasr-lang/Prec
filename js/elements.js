'use strict';
/* ============================================================
   elements.js — a hero's element and its aura. Cosmetic only:
   the element follows the hero's synesthetic hue, so it needs no
   new save data and matches on both sides of an online match.

   The aura is light that hugs the fighter's silhouette, plus a few
   small soft motes. No hard-edged shapes.
   ============================================================ */

/* from/to are hue ranges; sat/light shade the accent cloth; cloth dyes the rest.
   rise: how motes move (up, down, or around the body). */
const ELEMENTS = [
  { key: 'fogo',     name: 'Fogo',     icon: '🔥', from: 345, to: 25,  sat: 92, light: 52, cloth: 'hsl(8,75%,36%)',   motion: 'up',     speed: 0.9 },
  { key: 'raio',     name: 'Raio',     icon: '⚡', from: 25,  to: 70,  sat: 96, light: 55, cloth: 'hsl(235,45%,36%)', motion: 'arc',    speed: 1 },
  { key: 'natureza', name: 'Natureza', icon: '🍃', from: 70,  to: 165, sat: 70, light: 44, cloth: 'hsl(80,40%,28%)',  motion: 'drift',  speed: 0.4 },
  { key: 'gelo',     name: 'Gelo',     icon: '❄',  from: 165, to: 208, sat: 90, light: 66, cloth: 'hsl(198,45%,62%)', motion: 'down',   speed: 0.35 },
  { key: 'agua',     name: 'Água',     icon: '💧', from: 208, to: 255, sat: 85, light: 52, cloth: 'hsl(214,60%,34%)', motion: 'up',     speed: 0.35 },
  { key: 'arcano',   name: 'Arcano',   icon: '✨', from: 255, to: 300, sat: 80, light: 58, cloth: 'hsl(268,48%,32%)', motion: 'orbit',  speed: 1 },
  { key: 'sombra',   name: 'Sombra',   icon: '🌑', from: 300, to: 345, sat: 75, light: 46, cloth: 'hsl(320,35%,20%)', motion: 'smoke',  speed: 0.3 },
];

function elementOf(hero) {
  const h = ((hero.syn.hue % 360) + 360) % 360;
  return ELEMENTS.find(e => (e.from < e.to ? h >= e.from && h < e.to : h >= e.from || h < e.to)) || ELEMENTS[0];
}

/* A soft round dot of light, pre-rendered once per colour. */
const dots = new Map();
function glowDot(color) {
  let c = dots.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color);
  g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  dots.set(color, c);
  return c;
}

function stamp(ctx, color, x, y, r, alpha) {
  if (alpha <= 0.01) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glowDot(color), x - r, y - r, r * 2, r * 2);
}

/* Aura for a fighter whose feet are at (0,0), in the pose being drawn.
   Call with front=false before the sprite (halo) and front=true after (motes). */
function drawAura(ctx, hero, pose, t, height, front) {
  const look = looksOf(hero);
  const el = look.element;
  const hue = look.hue;
  const power = [0.12, 0.3, 0.5, 0.72, 0.95][look.rarity];
  ctx.save();

  if (!front) {
    const halo = haloFor(look, pose);
    if (halo) {
      const k = height / halo.standing;
      const flicker = 0.88 + 0.12 * Math.sin(t * 9) * Math.sin(t * 5.3);
      ctx.globalCompositeOperation = el.motion === 'smoke' ? 'source-over' : 'lighter';
      ctx.globalAlpha = Math.min(1, (0.25 + power * 0.75) * flicker);
      ctx.drawImage(halo.canvas, -halo.ax * k, -halo.ay * k, halo.canvas.width * k, halo.canvas.height * k);
      if (look.rarity >= 2) {                       // stronger heroes: a second, rising lick of light
        const rise = (t * 1.3) % 1;
        ctx.globalAlpha = (1 - rise) * power * 0.55;
        const s = 1 + rise * 0.09;
        ctx.drawImage(halo.canvas, -halo.ax * k * s, -halo.ay * k * s - rise * 9, halo.canvas.width * k * s, halo.canvas.height * k * s);
      }
    }
    ctx.restore();
    return;
  }

  const k = height / 168;
  ctx.scale(k, k);
  ctx.globalCompositeOperation = el.motion === 'smoke' ? 'source-over' : 'lighter';
  const bright = `hsla(${hue},100%,70%,1)`;
  const count = [3, 5, 8, 11, 15][look.rarity];
  for (let i = 0; i < count; i++) {
    const seed = (i * 0.618) % 1;
    const life = (t * el.speed * (0.7 + (i % 3) * 0.22) + seed) % 1;
    const side = Math.sin(i * 12.9) * 46;
    const fade = Math.sin(life * Math.PI) * (0.35 + power * 0.65);
    switch (el.motion) {
      case 'up': {
        const x = side + Math.sin(t * 3 + i) * 7, y = -10 - life * 165;
        stamp(ctx, bright, x, y, 6 * (1 - life * 0.5), fade);
        stamp(ctx, 'hsla(0,0%,100%,1)', x, y, 1.8 * (1 - life * 0.5), fade);
        break;
      }
      case 'down':
        stamp(ctx, 'hsla(195,100%,90%,1)', side + Math.sin(t * 2 + i) * 9, -175 + life * 165, 3.4, fade);
        break;
      case 'drift':
        stamp(ctx, bright, side + Math.sin(life * 7 + i) * 18, -20 - life * 140, 4.5, fade);
        break;
      case 'orbit': {
        const a = t * 1.7 + i * (TAU / count);
        const behind = Math.sin(a) < 0 ? 0.35 : 1;
        for (let j = 0; j < 4; j++) {             // short comet tail
          const aj = a - j * 0.13;
          stamp(ctx, bright, Math.cos(aj) * 54, -82 + Math.sin(aj * 2) * 40, 6 - j * 1.2, behind * (0.9 - j * 0.2) * (0.4 + power * 0.6));
        }
        break;
      }
      case 'arc': {                               // sparks that snap on and off around the body
        const tick = Math.floor(t * 16 + i * 3);
        if (tick % 4 > 1) break;
        const x = Math.sin((tick + i) * 7.3) * 48, y = -20 - Math.abs(Math.sin((tick + i) * 3.1)) * 140;
        stamp(ctx, bright, x, y, 9, 0.5 + power * 0.5);
        stamp(ctx, 'hsla(0,0%,100%,1)', x, y, 3, 1);
        break;
      }
      default:                                    // dark smoke rising off the shoulders and feet
        stamp(ctx, `hsla(${hue},55%,9%,1)`, side * 0.8, -12 - life * 130, 10 + life * 22, fade * 0.5);
    }
  }
  ctx.restore();
}
