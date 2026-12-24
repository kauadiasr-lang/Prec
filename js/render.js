'use strict';
/* ============================================================
   render.js — stages, camera, fighters, projectiles and HUD.
   Cosmetic only: nothing here may change simulation state.
   ============================================================ */

const GROUND_SCREEN_Y = 468;

/* ---------------- stages (static art cached per seed) ---------------- */

let stageCache = { seed: null, canvas: null, theme: 0 };

function buildStage(seed) {
  const c = document.createElement('canvas');
  c.width = STAGE_W * 2; c.height = STAGE_H * 2;
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);
  const theme = seed % 6;
  const r = new Rng(seed ^ 0x77aa);
  const sky = [['#1b0b3a', '#8d2b56', '#ff9a4d'], ['#04061a', '#121c4a', '#3a2c6e'], ['#140305', '#3d0a0a', '#8a240c'],
    ['#0a1a3c', '#245a8a', '#a6dcec'], ['#06150f', '#123524', '#4f8a4a'], ['#3a1a4a', '#b0503a', '#ffc46a']][theme];
  const g = ctx.createLinearGradient(0, 0, 0, GROUND);
  g.addColorStop(0, sky[0]); g.addColorStop(0.65, sky[1]); g.addColorStop(1, sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STAGE_W, GROUND);

  const poly = (pts, fill) => {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  };

  if (theme === 0) {                         // temple at dusk
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(480, 160, 56, 0, TAU); ctx.fill();
    poly([[0, 330], [120, 230], [230, 320], [360, 215], [520, 340], [700, 220], [840, 315], [960, 250], [960, 430], [0, 430]], '#4a1f48');
    for (const bx of [150, 810]) {
      for (let k = 0; k < 4; k++) {
        const w = 150 - k * 26, y = 390 - k * 52;
        ctx.fillStyle = '#21101f'; ctx.fillRect(bx - w * 0.3, y - 40, w * 0.6, 42);
        poly([[bx - w / 2 - 12, y - 34], [bx - w * 0.3, y - 56], [bx + w * 0.3, y - 56], [bx + w / 2 + 12, y - 34]], '#160a15');
        ctx.fillStyle = '#ffb14a'; ctx.fillRect(bx - 7, y - 30, 5, 14); ctx.fillRect(bx + 3, y - 30, 5, 14);
      }
    }
    for (const x of [300, 660]) {             // torii posts
      ctx.fillStyle = '#7c1a1f'; ctx.fillRect(x - 9, 250, 18, 180);
    }
    poly([[270, 244], [690, 244], [704, 222], [256, 222]], '#8f2025');
    ctx.fillStyle = '#7c1a1f'; ctx.fillRect(292, 268, 376, 14);
  } else if (theme === 1) {                  // night rooftops
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 90; i++) { ctx.globalAlpha = r.range(0.2, 0.9); ctx.fillRect(r.range(0, 960), r.range(0, 250), 1.6, 1.6); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#e9efff'; ctx.beginPath(); ctx.arc(720, 110, 48, 0, TAU); ctx.fill();
    ctx.fillStyle = '#121c4a'; ctx.beginPath(); ctx.arc(700, 100, 44, 0, TAU); ctx.fill();
    for (const [color, base, lit] of [['#171a44', 120, '#6a6fd0'], ['#0b0d26', 70, '#ffd76a']]) {
      for (let x = -20; x < 960;) {
        const w = r.range(50, 110), h = r.range(base, base + 150);
        ctx.fillStyle = color; ctx.fillRect(x, GROUND - h, w, h);
        ctx.fillStyle = lit;
        for (let wy = GROUND - h + 10; wy < GROUND - 20; wy += 18) {
          for (let wx = x + 8; wx < x + w - 8; wx += 14) if (r.next() < 0.22) ctx.fillRect(wx, wy, 5, 8);
        }
        x += w + r.range(2, 14);
      }
    }
  } else if (theme === 2) {                  // lava cavern
    const lava = ctx.createRadialGradient(480, 430, 20, 480, 430, 420);
    lava.addColorStop(0, 'rgba(255,170,40,0.85)'); lava.addColorStop(1, 'rgba(255,60,0,0)');
    ctx.fillStyle = lava; ctx.fillRect(0, 0, 960, 430);
    for (let x = 0; x < 960; x += 46) {
      poly([[x - 20, 0], [x + 46, 0], [x + r.range(0, 30), r.range(40, 170)]], '#1c0605');
    }
    poly([[0, 430], [0, 210], [90, 280], [150, 190], [240, 380], [330, 430]], '#260807');
    poly([[960, 430], [960, 190], [880, 290], [800, 210], [710, 370], [620, 430]], '#260807');
    for (const x of [200, 760]) {
      ctx.fillStyle = '#3a120e'; ctx.fillRect(x - 20, 210, 40, 220);
      ctx.fillStyle = '#ff7a1a'; ctx.fillRect(x - 3, 250, 6, 120);
      ctx.fillStyle = '#522019'; ctx.fillRect(x - 30, 200, 60, 16);
    }
  }

  if (theme === 3) {                         // glacier under the northern lights
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = ['rgba(90,255,190,0.16)', 'rgba(120,200,255,0.14)', 'rgba(190,140,255,0.12)'][i];
      ctx.lineWidth = 34 - i * 6;
      ctx.beginPath(); ctx.moveTo(-40, 90 + i * 46);
      ctx.bezierCurveTo(240, 20 + i * 60, 620, 200 + i * 20, 1000, 60 + i * 52); ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 70; i++) { ctx.globalAlpha = r.range(0.2, 0.8); ctx.fillRect(r.range(0, 960), r.range(0, 220), 1.5, 1.5); }
    ctx.globalAlpha = 1;
    poly([[0, 430], [0, 280], [140, 170], [250, 300], [380, 200], [500, 330], [640, 180], [790, 310], [880, 230], [960, 290], [960, 430]], '#2a5273');
    for (const [px, py] of [[140, 170], [380, 200], [640, 180], [880, 230]]) poly([[px - 46, py + 44], [px, py], [px + 46, py + 44], [px + 12, py + 30], [px - 8, py + 48]], '#e8f7ff');
    for (let x = -10; x < 960; x += r.range(60, 130)) {
      const h = r.range(30, 110), w = r.range(16, 34);
      poly([[x, 430], [x + w * 0.45, 430 - h], [x + w, 430]], '#7fc4dc');
      poly([[x, 430], [x + w * 0.45, 430 - h], [x + w * 0.4, 430]], '#c9eef8');
    }
  } else if (theme === 4) {                  // deep forest with shrine lanterns
    ctx.fillStyle = 'rgba(220,255,190,0.07)';
    for (const x of [170, 430, 720]) poly([[x, 0], [x + 70, 0], [x - 60, 430], [x - 200, 430]], 'rgba(220,255,190,0.06)');
    for (const [color, base, count] of [['#0f2a1c', 26, 13], ['#081810', 44, 7]]) {
      for (let i = 0; i < count; i++) {
        const x = (i + r.range(0.1, 0.9)) * (960 / count), w = base * r.range(0.6, 1.2);
        ctx.fillStyle = color; ctx.fillRect(x - w / 2, 0, w, GROUND);
        poly([[x - w * 1.3, 430], [x - w / 2, 360], [x + w / 2, 360], [x + w * 1.3, 430]], color);
      }
      for (let x = -40; x < 1000; x += r.range(50, 90)) {
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, r.range(-10, 50), r.range(40, 80), 0, TAU); ctx.fill();
      }
    }
    for (const x of [130, 830]) {
      ctx.fillStyle = '#2c3a33'; ctx.fillRect(x - 6, 350, 12, 80); ctx.fillRect(x - 22, 340, 44, 14);
      ctx.fillStyle = '#ffcf6a'; ctx.fillRect(x - 13, 316, 26, 24);
      poly([[x - 28, 316], [x, 296], [x + 28, 316]], '#2c3a33');
    }
  } else if (theme === 5) {                  // desert ruins at sunset
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(250, 190, 62, 0, TAU); ctx.fill();
    poly([[250, 430], [520, 200], [790, 430]], '#8a3f34');
    poly([[520, 200], [790, 430], [600, 430]], '#5e2830');
    poly([[640, 430], [820, 280], [1000, 430]], '#733333');
    poly([[0, 430], [0, 350], [160, 320], [330, 372], [520, 345], [720, 385], [960, 330], [960, 430]], '#4c2228');
    for (const [x, h] of [[70, 190], [140, 120], [860, 160], [920, 220]]) {
      ctx.fillStyle = '#2e141c'; ctx.fillRect(x - 17, 430 - h, 34, h);
      ctx.fillRect(x - 25, 430 - h - 12, 50, 14);
      ctx.fillStyle = '#5a2a2c'; ctx.fillRect(x - 9, 430 - h + 4, 6, h - 12);
    }
  }

  // floor with perspective boards
  const floor = [['#5b2b22', '#24100d'], ['#3a3f5e', '#12142a'], ['#3b1a14', '#120605'],
    ['#4d7f99', '#143246'], ['#2f4a2c', '#0b1a10'], ['#8a5a36', '#35190f']][theme];
  const fg = ctx.createLinearGradient(0, GROUND - 14, 0, STAGE_H);
  fg.addColorStop(0, floor[0]); fg.addColorStop(1, floor[1]);
  ctx.fillStyle = fg;
  ctx.fillRect(0, GROUND - 14, STAGE_W, STAGE_H - GROUND + 14);
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = -480; x <= 1440; x += 80) { ctx.moveTo(480 + (x - 480) * 0.72, GROUND - 14); ctx.lineTo(x, STAGE_H); }
  for (const y of [GROUND + 8, GROUND + 38, GROUND + 80]) { ctx.moveTo(0, y); ctx.lineTo(960, y); }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,220,180,0.35)';
  ctx.fillRect(0, GROUND - 15, STAGE_W, 2);

  stageCache = { seed, canvas: c, theme };
}

function drawStage(ctx, seed, t) {
  if (stageCache.seed !== seed) buildStage(seed);
  ctx.drawImage(stageCache.canvas, 0, 0, STAGE_W, STAGE_H);
  const theme = stageCache.theme;
  // drifting petals, fireflies, embers, snow, spores or sand
  const color = ['#ff9ec4', '#9fd4ff', '#ffb23a', '#ffffff', '#d6ff7a', '#ffdca0'][theme];
  ctx.fillStyle = color;
  for (let i = 0; i < 28; i++) {
    const x = (i * 137 + t * (theme === 2 ? 8 : 22) * (1 + (i % 3))) % 980 - 10;
    const y = theme === 2
      ? GROUND - ((t * 26 * (1 + (i % 4) * 0.3) + i * 61) % 340)
      : (i * 71 + t * 17 * (1 + (i % 2))) % GROUND;
    ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 2 + i));
    ctx.fillRect(x, y, 3, theme === 0 ? 2 : 3);
  }
  ctx.globalAlpha = 1;
}

/* ---------------- camera: zoom in when the fighters are close ---------------- */

const camera = { zoom: 1.3, x: STAGE_W / 2 };

function updateCamera(fighters) {
  const [a, b] = fighters;
  const spread = Math.abs(a.x - b.x);
  const zoom = clamp(760 / (spread + 280), 1.08, 1.5);
  camera.zoom += (zoom - camera.zoom) * 0.08;
  const half = STAGE_W / (2 * camera.zoom);
  const x = clamp((a.x + b.x) / 2, half, STAGE_W - half);
  camera.x += (x - camera.x) * 0.12;
  camera.x = clamp(camera.x, half, STAGE_W - half);
}

function applyCamera(ctx) {
  ctx.translate(STAGE_W / 2, GROUND_SCREEN_Y);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -GROUND);
}

/* ---------------- fighters ---------------- */

const koClock = new WeakMap();

function drawFighter(ctx, f, t, victory) {
  const ko = f.state === 'ko' ? (koClock.get(f) || 0) + 1 : 0;
  koClock.set(f, ko);
  const L = looksOf(f.hero);
  const m = poseFor(f, t, victory);
  if (f.down > 0 && !ko) { m.pose = 'ko'; m.rot = 0; m.dx = -10; m.dy = 0; }   // knocked down
  if (ko) {                               // knocked back, then flat on the floor
    const falling = ko < 16;
    m.pose = falling ? 'hurt' : 'ko';
    m.rot = falling ? -ko * 0.05 : 0;
    m.dx = falling ? -ko : -22;
    m.dy = falling ? -Math.sin((ko / 16) * Math.PI) * 26 : 0;
  }

  // shadow
  const lift = clamp((GROUND - f.y) / 160, 0, 1);
  ctx.fillStyle = `rgba(0,0,0,${0.5 - lift * 0.25})`;
  ctx.beginPath();
  ctx.ellipse(f.x, GROUND + 3, 52 * (1 - lift * 0.4), 9, 0, 0, TAU);
  ctx.fill();

  if (superReady(f) && !ko) {             // fury full: both players can see it coming
    const beat = (t * 1.6) % 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 3;
    for (const [grow, alpha] of [[1, 0.9], [1 + beat * 0.7, 0.8 * (1 - beat)]]) {
      ctx.strokeStyle = `rgba(255,90,40,${alpha})`;
      ctx.beginPath(); ctx.ellipse(f.x, GROUND + 3, 58 * grow, 12 * grow, 0, 0, TAU); ctx.stroke();
    }
    for (let k = 0; k < 6; k++) {          // sparks rising around the body
      const up = (t * 0.9 + k / 6) % 1;
      ctx.fillStyle = `rgba(255,${120 + k * 20},50,${1 - up})`;
      ctx.fillRect(f.x + Math.sin(k * 2.4) * 46, f.y - up * 150, 3, 9);
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing, 1);

  if (f.state === 'cast') {                          // glow at the hands
    ctx.save();
    stamp(ctx, `hsla(${L.hue},100%,66%,1)`, 46, -98, 46 + Math.sin(t * 30) * 4, 0.4);
    ctx.restore();
  }

  ctx.translate(m.dx, m.dy);
  ctx.rotate(m.rot);
  ctx.scale(m.sx * L.wide, m.sy * L.tall);
  if ((f.hidden > 0 || (f.atk && f.atk.sup === 'ninja')) && !ko) ctx.globalAlpha = 0.22;            // Espreitadores fade out
  else if (!ko) drawAura(ctx, f.hero, m.pose, t + f.facing, SPRITE_H, false);
  if ((L.swift || (f.atk && f.atk.name === 'Investida')) && !ko && f.state !== 'stun' && (f.state === 'jump' || f.state === 'attack' || Math.abs(f.vx) > 3)) {
    ctx.save();                              // coloured afterimages behind quick fighters
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 2; i >= 1; i--) {
      ctx.globalAlpha = 0.2 / i;
      ctx.translate(-14 * i, 0);
      drawSilhouette(ctx, f.hero, m.pose);
      ctx.translate(14 * i, 0);
    }
    ctx.restore();
  }
  // the hammer is raised, then slammed; bows and knives stay as posed
  let turn = m.turn;
  if ((f.state === 'cast' || f.state === 'attack') && f.atk && f.atk.weapon === 'martelo') {
    if (f.st < (f.state === 'attack' ? f.atk.startup : 15)) m.pose = 'win';
    else { m.pose = 'crouch'; turn = 55; }
  }
  if (f.atk && f.atk.sup === 'brigao' && !ko) {                   // charging: a trail behind
    ctx.save();
    for (const k of [2, 1]) { ctx.globalAlpha = 0.5 / k; ctx.save(); ctx.translate(-34 * k, 0); drawSilhouette(ctx, f.hero, m.pose); ctx.restore(); }
    ctx.restore();
  }
  if (synergyOf(f.hero).clone && f.state === 'attack' && !ko) {   // the night clone, a step behind
    ctx.save();
    ctx.globalAlpha = 0.45; ctx.translate(-44, 0);
    drawSilhouette(ctx, f.hero, m.pose);
    ctx.restore();
  }
  const tip = drawSprite(ctx, f.hero, m.pose);
  drawWeapon(ctx, f.hero, m.pose, SPRITE_H, turn);

  ctx.globalCompositeOperation = 'lighter';
  if (f.hero.passive === 'berserk' && f.hp < f.maxHp * 0.35 && !ko) {   // fury: the body burns hot
    ctx.globalAlpha = 0.2 + 0.15 * Math.sin(t * 14);
    drawSprite(ctx, f.hero, m.pose);
    ctx.globalAlpha = 1;
  }
  if (f.state === 'stun' && f.lock > 8) {  // flash on a fresh hit
    ctx.globalAlpha = 0.45;
    drawSprite(ctx, f.hero, m.pose);
    ctx.globalAlpha = 1;
  }
  // motion smear: a tapered streak of light behind the fist or foot
  if (!victory && !ko && f.state === 'attack' && f.atk && !f.atk.arm && f.st > f.atk.startup && f.st <= f.atk.startup + f.atk.active + 3) {
    smear(ctx, tip[0] - 6, tip[1], L.brutal ? 92 : 70, L.brutal ? 13 : 9, L.hue, 1 - (f.st - f.atk.startup) / (f.atk.active + 5));
  }
  ctx.globalCompositeOperation = 'source-over';
  if (f.state === 'attack' && !ko) drawStrike(ctx, f, t, tip[1]);
  ctx.globalCompositeOperation = 'source-over';
  if (!ko && !(f.hidden > 0)) drawAura(ctx, f.hero, m.pose, t + f.facing, SPRITE_H, true);
  if (!ko) { ctx.globalAlpha = 1; drawStatus(ctx, f, t); }
  if (f.shield > 0 && !ko) drawShieldFx(ctx, f, t);
  if (f.state === 'attack' && f.atk && !ko) {
    if (f.atk.name === 'Investida') drawDashFx(ctx, f, t, elementOf(f.hero).key);
    else if (f.atk.drain) drawDrainFx(ctx, f, t);
  }
  ctx.restore();
}

/* A pointed streak ending at (x,y), trailing backwards. */
function smear(ctx, x, y, len, width, hue, alpha) {
  if (alpha <= 0) return;
  for (const [w, color] of [[width, `hsla(${hue},100%,65%,`], [width * 0.35, 'hsla(0,0%,100%,']]) {
    const g = ctx.createLinearGradient(x - len, y, x + 8, y);
    g.addColorStop(0, color + '0)');
    g.addColorStop(1, color + (0.85 * alpha) + ')');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - len, y);
    ctx.quadraticCurveTo(x - len * 0.25, y - w, x + 8, y);
    ctx.quadraticCurveTo(x - len * 0.25, y + w, x - len, y);
    ctx.fill();
  }
}

/* Hit flash: a burst of light with a few thin streaks. */
function drawImpacts(ctx, impacts) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = impacts.length - 1; i >= 0; i--) {
    const s = impacts[i];
    s.t += 1;
    if (s.kind) {                                  // class effect
      if (s.t > FX_LIFE[s.kind]) impacts.splice(i, 1);
      else drawArtFx(ctx, s, s.t / 60 + s.x);
      ctx.globalCompositeOperation = 'lighter';
      continue;
    }
    if (s.t > 10) { impacts.splice(i, 1); continue; }
    const k = s.t / 10, fade = (1 - k) * (1 - k);
    const r = s.big ? 62 : 38;
    stamp(ctx, `hsla(${s.hue},100%,65%,1)`, s.x, s.y, r * (0.7 + k * 0.7), fade);
    stamp(ctx, 'hsla(0,0%,100%,1)', s.x, s.y, r * 0.45, fade);
    ctx.globalAlpha = 1;
    const rays = s.big ? 7 : 5;
    for (let j = 0; j < rays; j++) {
      const a = j * (TAU / rays) + s.x * 0.13;
      const far = r * (0.6 + k * 1.5) * (j % 2 ? 1 : 0.7);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(a);
      smear(ctx, far, 0, far * 0.55, s.big ? 3.2 : 2.2, s.hue, 1 - k);
      ctx.restore();
    }
  }
  ctx.restore();
}

/* One of the ninja's shadows: the fighter itself, see-through and trailing its colour. */
function drawShadow(ctx, p, t, m) {
  if (p.delay > 0) return;
  const hero = m.fighters[p.owner].hero, L = looksOf(hero);
  const pose = p.arrow || p.vy > 2 ? 'jump' : hero.weapon === 'martelo' ? 'crouch' : 'punch';
  ctx.save();
  ctx.translate(p.x, p.y + 60);
  ctx.scale(p.vx < 0 ? -1 : 1, 1);
  ctx.save();
  ctx.globalAlpha = 0.35; ctx.translate(-42, 0);
  drawSilhouette(ctx, hero, pose);
  ctx.restore();
  ctx.globalAlpha = 0.85;
  drawSprite(ctx, hero, pose);
  drawWeapon(ctx, hero, pose);
  ctx.restore();
}

/* The weapon alone, held at (x, y) and blown up to `size`. */
function drawGreatWeapon(ctx, hero, x, y, size, facing, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(facing * size, size);
  ctx.translate(-42, 92);
  drawWeapon(ctx, hero, 'punch');
  ctx.restore();
}
const glowAt = (ctx, hue, x, y, r, a) => { ctx.save(); stamp(ctx, `hsla(${hue},100%,66%,1)`, x, y, r, a); ctx.restore(); };

/* The blows of the other five techniques. */
function drawBlow(ctx, p, t, m) {
  const hero = m.fighters[p.owner].hero, hue = p.hue, way = m.fighters[p.owner].facing;
  if (p.kind === 'palm') {                       // the statue's weapon coming down
    glowAt(ctx, hue, p.x, p.y, 80, 0.7);
    drawGreatWeapon(ctx, hero, p.x, p.y - 140, 2.2, way, way * 1.8);   // the hand above, the head on the spot
  } else if (p.kind === 'eclipse') {             // a piece of the fallen star
    glowAt(ctx, hue, p.x, p.y, p.end ? 90 : 50, 0.9);
    glowAt(ctx, hue, p.x, p.y - 50, 30, 0.5);
    ctx.fillStyle = '#10061c'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = `hsl(${hue},100%,70%)`; ctx.lineWidth = 3; ctx.stroke();
  } else if (p.kind === 'rush') {
    drawGreatWeapon(ctx, hero, p.x, p.y, 1.5, way, way * (p.k % 2 ? -0.8 : 0.8));
    glowAt(ctx, hue, p.x, p.y, 55, 0.7);
  } else if (p.kind === 'slash') {               // one bright line across the stage
    const fade = clamp(p.life / 9, 0, 1), y = p.y + (p.k % 3 - 1) * 14;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, color] of [[16, `hsla(${hue},100%,55%,${0.35 * fade})`], [4, `rgba(255,255,255,${0.9 * fade})`]]) {
      ctx.beginPath();
      ctx.moveTo(p.x - 420, y); ctx.quadraticCurveTo(p.x, y - w, p.x + 420, y); ctx.quadraticCurveTo(p.x, y + w, p.x - 420, y);
      ctx.fillStyle = color; ctx.fill();
    }
    ctx.restore();
  } else if (p.kind === 'army') {                // a ghost soldier marching
    const pose = p.vy > 2 ? 'jump' : Math.floor(t * 8 + p.k) % 2 ? 'walk' : 'guard';
    ctx.save();
    ctx.translate(p.x, p.y + 55);
    ctx.scale(p.vx < 0 ? -1 : 1, 1);
    ctx.globalAlpha = 0.75;
    drawSilhouette(ctx, hero, pose);
    ctx.globalAlpha = 0.9;
    drawWeapon(ctx, hero, pose);
    ctx.restore();
  }
}

/* What stands behind the fighters while a technique is under way. */
function drawSuperBack(ctx, m, t) {
  for (const [i, f] of m.fighters.entries()) {
    const waiting = m.projs.filter(p => p.owner === i && p.sup && p.delay > 0);
    if (!waiting.length) continue;
    const hue = f.hero.syn.hue;
    if (styleOf(f.hero) === 'monge') {           // the giant statue
      ctx.save();
      ctx.translate(f.x - f.facing * 60, GROUND + 20);
      ctx.scale(f.facing * 2.3, 2.3);
      ctx.globalAlpha = 0.4;
      drawSilhouette(ctx, f.hero, waiting.length % 2 ? 'punch' : 'guard');
      ctx.restore();
    } else if (styleOf(f.hero) === 'mistico') {  // the star the weapon became
      const x = m.fighters[1 - i].x, y = 150, r = 62 + Math.sin(t * 9) * 4;
      glowAt(ctx, hue, x, y, 150, 0.8);
      ctx.fillStyle = '#10061c'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = `hsl(${hue},100%,70%)`; ctx.lineWidth = 5; ctx.stroke();
      drawGreatWeapon(ctx, f.hero, x, y, 1.1, 1, t * 5);
    } else if (styleOf(f.hero) === 'cavaleiro') {  // the weapon planted in the ground
      glowAt(ctx, hue, f.x + f.facing * 46, GROUND - 6, 60, 0.8);
      drawGreatWeapon(ctx, f.hero, f.x + f.facing * 46, GROUND - 34, 1.3, f.facing, f.facing * 1.57);
    }
  }
}

function drawProj(ctx, p, t, m) {
  if (p.sup && p.delay > 0) return;
  if (p.kind === 'clone') { drawShadow(ctx, p, t, m); return; }
  if (p.sup && p.kind !== 'flecha') { drawBlow(ctx, p, t, m); return; }
  if (drawArtProj(ctx, p, t, m)) return;
  const el = heroElement(m, p.owner);
  if (p.kind === 'quake') drawQuake(ctx, p, t, el);
  else drawOrb(ctx, p, t, el);
}

/* ---------------- HUD ---------------- */

const hudGhost = [1, 1];

function drawBar(ctx, f, i, you, wins) {
  const left = i === 0;
  const pct = clamp(f.hp / f.maxHp, 0, 1);
  hudGhost[i] = pct > hudGhost[i] ? pct : hudGhost[i] + (pct - hudGhost[i]) * 0.04;
  const L = looksOf(f.hero);

  ctx.save();
  if (!left) { ctx.translate(STAGE_W, 0); ctx.scale(-1, 1); }   // mirror the right side
  const x = 84, w = 350, y = 24, h = 24, slant = 12;
  const bar = (frac, fill) => {
    const fw = w * frac;
    if (fw <= 0) return;
    ctx.beginPath();
    ctx.moveTo(x + w - fw, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - slant, y + h); ctx.lineTo(x + w - fw - slant, y + h);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  };
  ctx.save();
  ctx.translate(0, 0);
  bar(1, '#240a0c');
  bar(hudGhost[i], '#ffffff');
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  const low = pct < 0.3;
  grad.addColorStop(0, low ? '#ff7a5a' : '#ffe26a');
  grad.addColorStop(1, low ? '#b01414' : '#e07b10');
  bar(pct, grad);
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - slant, y + h); ctx.lineTo(x - slant, y + h);
  ctx.closePath(); ctx.lineWidth = 3; ctx.strokeStyle = '#d9c58a'; ctx.stroke();
  ctx.restore();

  // special meter
  const info = SPECIALS.find(s => s.key === f.hero.special);
  const ready = info ? clamp(1 - f.cd / info.cd, 0, 1) : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x, y + h + 8, 170, 8);
  ctx.fillStyle = ready >= 1 ? L.glow : L.mainDk; ctx.fillRect(x, y + h + 8, 170 * ready, 8);
  // weapon power meter
  const armed = clamp(1 - f.wcd / (artOf(f.hero).cd || weaponOf(f.hero).cd), 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 178, y + h + 8, 170, 8);
  ctx.fillStyle = armed >= 1 ? '#ffd766' : '#7a6330'; ctx.fillRect(x + 178, y + h + 8, 170 * armed, 8);

  // portrait medallion (head close-up)
  ctx.save();
  ctx.beginPath(); ctx.arc(40, 40, 32, 0, TAU);
  ctx.fillStyle = L.clothDk; ctx.fill(); ctx.clip();
  drawFace(ctx, f.hero, 40, 42, 68);
  ctx.restore();
  ctx.beginPath(); ctx.arc(40, 40, 32, 0, TAU);
  ctx.lineWidth = 4; ctx.strokeStyle = L.mainLt; ctx.stroke();
  ctx.restore();

  // text is drawn unmirrored
  const tx = left ? 84 : STAGE_W - 84;
  ctx.textAlign = left ? 'left' : 'right';
  ctx.lineJoin = 'round';
  const label = (text, px, py, font, color) => {
    ctx.font = font; ctx.lineWidth = 4; ctx.strokeStyle = '#000';
    ctx.strokeText(text, px, py); ctx.fillStyle = color; ctx.fillText(text, px, py);
  };
  label(f.hero.name.toUpperCase() + (you === true ? '  (VOCÊ)' : you ? `  (${you})` : ''), tx, 18, '900 15px Impact, sans-serif', '#fff');
  label(`✦ ${info ? info.name : ''}`, tx, 80, '700 13px sans-serif', ready >= 1 ? L.glow : '#9aa2c9');
  const state = (f.burn > 0 ? '  🔥 queimando' : '') + (f.slow > 0 ? '  ❄ lento' : '') + (f.root > 0 ? '  🌿 preso' : '') + (f.poison > 0 ? `  ☠ veneno ×${f.poison}` : '');
  label(`⚔ ${className(f.hero)}${state}`, tx, 97, '700 13px sans-serif', f.wcd === 0 ? '#ffd766' : '#9aa2c9');
  label(`${raceOf(f.hero).icon} ${synergyOf(f.hero).name}`, tx, 114, '700 13px sans-serif', '#d8d2f0');
  if (hasSuper(f.hero)) {                      // the fury bar, and how to spend it
    const full = f.fury >= FURY_MAX, fx = left ? 84 : STAGE_W - 84 - 170;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(fx, 122, 170, 7);
    ctx.fillStyle = full ? '#ff5a3c' : '#9c3524'; ctx.fillRect(left ? fx : fx + 170 * (1 - f.fury / FURY_MAX), 122, 170 * f.fury / FURY_MAX, 7);
    if (full) label(onTouch() ? '🔥 FÚRIA! botão FÚRIA' : you === 'J2' ? '🔥 FÚRIA! 3 + 5 (ou ; e Ç)' : '🔥 FÚRIA! L + U', tx, 143, '900 14px Impact, sans-serif', '#ffb08a');
  }

  for (let k = 0; k < ROUNDS_TO_WIN; k++) {
    const cx = left ? 402 - k * 24 : STAGE_W - 402 + k * 24;
    ctx.beginPath(); ctx.arc(cx, 68, 8, 0, TAU);
    ctx.fillStyle = wins > k ? '#ffcf3a' : 'rgba(0,0,0,0.55)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#d9c58a'; ctx.stroke();
  }
}

function drawHUD(ctx, m, localIdx, t, versus) {
  const [a, b] = m.fighters;
  drawBar(ctx, a, 0, versus ? 'J1' : localIdx === 0, m.scores[0]);
  drawBar(ctx, b, 1, versus ? 'J2' : localIdx === 1, m.scores[1]);

  ctx.beginPath();
  ctx.moveTo(480, 10); ctx.lineTo(516, 28); ctx.lineTo(516, 58); ctx.lineTo(480, 76); ctx.lineTo(444, 58); ctx.lineTo(444, 28);
  ctx.closePath();
  ctx.fillStyle = 'rgba(10,6,14,0.85)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#d9c58a'; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 32px Impact, sans-serif';
  ctx.fillStyle = m.timer < 600 ? '#ff6a5a' : '#fff';
  ctx.fillText(String(Math.max(0, Math.ceil(m.timer / 60))), 480, 55);

  m.fighters.forEach((f, i) => {
    if (f.combo < 2) return;
    const x = i === 0 ? 110 : STAGE_W - 110;
    ctx.save();
    ctx.translate(x, 160);
    ctx.rotate(i === 0 ? -0.1 : 0.1);
    const s = 1 + Math.sin(t * 14) * 0.05;
    ctx.scale(s, s);
    ctx.font = '900 46px Impact, sans-serif';
    ctx.lineWidth = 6; ctx.strokeStyle = '#000';
    ctx.strokeText(`${f.combo} GOLPES!`, 0, 0);
    ctx.fillStyle = looksOf(f.hero).glow;
    ctx.fillText(`${f.combo} GOLPES!`, 0, 0);
    ctx.restore();
  });
}

/* The whole fight frame. view = { match, localIdx, fx, impacts, shake } */
function drawFight(ctx, view, t) {
  const m = view.match;
  updateCamera(m.fighters);
  ctx.save();
  if (view.shake > 0.3) ctx.translate((Math.random() * 2 - 1) * view.shake, (Math.random() * 2 - 1) * view.shake);
  ctx.fillStyle = '#000';
  ctx.fillRect(-20, -20, STAGE_W + 40, STAGE_H + 40);
  applyCamera(ctx);
  drawStage(ctx, m.seed, t);
  if (m.projs.some(p => p.sup)) {           // the stage dims for the technique
    ctx.fillStyle = 'rgba(6,4,20,0.6)';
    ctx.fillRect(-400, -400, STAGE_W + 800, STAGE_H + 800);
  }
  const winner = m.phase === 'end' ? m.roundWinners[m.roundWinners.length - 1] : -1;
  // the attacker is drawn on top
  const order = m.fighters[0].state === 'attack' ? [1, 0] : [0, 1];
  drawSuperBack(ctx, m, t);
  for (const i of order) drawFighter(ctx, m.fighters[i], t, i === winner && m.t > 30);
  for (const p of m.projs) drawProj(ctx, p, t, m);
  view.fx.draw(ctx);
  drawImpacts(ctx, view.impacts);
  ctx.restore();
  drawHUD(ctx, m, view.localIdx, t, view.versus);
}

/* Animated face-off shown on the main menu. */
function drawMenuArt(canvas, heroes, t) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  heroes.forEach((hero, i) => {
    const L = looksOf(hero);
    const x = i === 0 ? w * 0.3 : w * 0.7;
    const g = ctx.createRadialGradient(x, h * 0.6, 10, x, h * 0.6, 170);
    g.addColorStop(0, `hsla(${L.hue},90%,55%,0.45)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 180, 0, 360, h);
    ctx.save();
    ctx.translate(x, h - 14);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(0, 3, 90, 11, 0, 0, TAU); ctx.fill();
    ctx.scale(i === 0 ? 1 : -1, 1 + Math.sin(t * 3.4 + i * 2) * 0.012);
    drawSprite(ctx, hero, 'guard', h - 30);
    ctx.restore();
  });
  ctx.textAlign = 'center';
  ctx.font = '900 italic 76px Impact, sans-serif';
  ctx.lineWidth = 8; ctx.strokeStyle = '#000'; ctx.lineJoin = 'round';
  ctx.strokeText('VS', w / 2, h * 0.6);
  ctx.fillStyle = '#ffcf3a';
  ctx.fillText('VS', w / 2, h * 0.6);
}
