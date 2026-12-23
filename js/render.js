'use strict';
/* ============================================================
   render.js — stage, fighters, projectiles and HUD. Cosmetic only:
   nothing here may change simulation state.
   ============================================================ */

function drawStage(ctx, seed, t) {
  const hue = seed % 360;
  const g = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  g.addColorStop(0, `hsl(${hue},45%,14%)`);
  g.addColorStop(1, `hsl(${(hue + 40) % 360},40%,6%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  ctx.fillStyle = `hsla(${hue},30%,25%,0.5)`;
  for (let i = 0; i < 6; i++) {
    const x = 80 + i * 150;
    ctx.fillRect(x, 150, 26, GROUND - 150);
    ctx.fillRect(x - 8, 140, 42, 12);
  }
  const glow = ctx.createRadialGradient(480, 120, 10, 480, 120, 240);
  glow.addColorStop(0, `hsla(${hue},80%,70%,${0.22 + 0.04 * Math.sin(t * 1.3)})`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, STAGE_W, GROUND);

  ctx.fillStyle = `hsl(${hue},25%,18%)`;
  ctx.fillRect(0, GROUND, STAGE_W, STAGE_H - GROUND);
  ctx.fillStyle = `hsl(${hue},70%,60%)`;
  ctx.fillRect(0, GROUND, STAGE_W, 2);
}

function drawFighter(ctx, f, t) {
  const syn = f.hero.syn;
  const main = `hsl(${syn.hue},75%,58%)`;
  const dark = `hsl(${syn.hue},60%,26%)`;
  const glow = `hsla(${syn.hue},100%,68%,0.6)`;
  const H = FIGHTER_H * (f.crouch && f.onGround ? 0.72 : 1);

  ctx.save();
  ctx.translate(f.x, f.y);
  if (f.state === 'ko') ctx.rotate(-1.4 * f.facing);
  if (f.state === 'stun' && f.lock > 6) ctx.rotate(-0.12 * f.facing);
  ctx.scale(f.facing, 1);

  if (f.shield > 0) {
    ctx.strokeStyle = glow;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -H / 2, 56, 0, TAU);
    ctx.stroke();
  }

  // legs (a small stride while moving on the ground)
  const stride = f.onGround && Math.abs(f.vx) > 0.5 ? Math.sin(t * 14) * 8 : 0;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -H * 0.42); ctx.lineTo(-8 - stride, 0);
  ctx.moveTo(6, -H * 0.42);  ctx.lineTo(8 + stride, 0);
  ctx.stroke();

  // torso and head
  ctx.fillStyle = main;
  ctx.beginPath();
  ctx.roundRect(-15, -H * 0.82, 30, H * 0.45, 7);
  ctx.fill();
  ctx.fillStyle = '#f3d6b8';
  ctx.beginPath();
  ctx.arc(0, -H * 0.92, 12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.fillRect(2, -H * 0.94, 9, 4);

  // arm: extends on attacks, guards when blocking
  let hx = 18, hy = -H * 0.62;
  if (f.state === 'attack' && f.atk) {
    const a = f.atk;
    const p = f.st <= a.startup ? 0.3 : (f.st <= a.startup + a.active ? 1 : 0.6);
    hx = 18 + p * (a.reach || 0) * 0.7;
    hy = a.zone === 'low' ? -H * 0.35 : -H * 0.62;
  } else if (f.blocking) {
    hx = 20; hy = -H * 0.8;
  }
  ctx.strokeStyle = main;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(8, -H * 0.7);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(hx, hy, 7, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawProj(ctx, p) {
  ctx.save();
  if (p.kind === 'quake') {
    const w = p.r * 2.2;
    ctx.fillStyle = `hsla(${p.hue},90%,65%,0.75)`;
    ctx.beginPath();
    ctx.moveTo(p.x - w, GROUND);
    ctx.lineTo(p.x, GROUND - 16);
    ctx.lineTo(p.x + w, GROUND);
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.4);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, `hsl(${p.hue},95%,65%)`);
    g.addColorStop(1, `hsla(${p.hue},95%,50%,0)`);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * 2.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawBar(ctx, f, left, you, wins) {
  const x = left ? 30 : 510, w = 420, y = 26, h = 22;
  const pct = clamp(f.hp / f.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#3b0d0d';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = `hsl(${f.hero.syn.hue},80%,55%)`;
  const fw = w * pct;
  ctx.fillRect(left ? x : x + w - fw, y, fw, h);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17px sans-serif';
  ctx.textAlign = left ? 'left' : 'right';
  ctx.fillText(f.hero.name + (you ? '  (VOCÊ)' : ''), left ? x : x + w, y - 8);

  for (let k = 0; k < ROUNDS_TO_WIN; k++) {
    ctx.beginPath();
    ctx.arc(left ? x + 10 + k * 20 : x + w - 10 - k * 20, y + h + 12, 6, 0, TAU);
    ctx.fillStyle = wins > k ? '#ffe066' : 'rgba(255,255,255,0.2)';
    ctx.fill();
  }
  // special cooldown strip
  const info = SPECIALS.find(s => s.key === f.hero.special);
  const ready = info ? 1 - f.cd / info.cd : 1;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(left ? x : x + w - 180, y + h + 22, 180, 5);
  ctx.fillStyle = `hsl(${f.hero.syn.hue},80%,60%)`;
  ctx.fillRect(left ? x : x + w - 180, y + h + 22, 180 * clamp(ready, 0, 1), 5);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#cfd6ff';
  ctx.fillText(`✦ ${info ? info.name : ''}`, left ? x : x + w, y + h + 40);
}

function drawHUD(ctx, m, localIdx, t) {
  if (!m || !m.fighters) return;
  const [a, b] = m.fighters;
  drawBar(ctx, a, true, localIdx === 0, m.scores[0]);
  drawBar(ctx, b, false, localIdx === 1, m.scores[1]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 36px sans-serif';
  ctx.fillText(String(Math.max(0, Math.ceil(m.timer / 60))), STAGE_W / 2, 56);

  for (const f of m.fighters) {
    if (f.combo > 1) {
      ctx.fillStyle = `hsl(${f.hero.syn.hue},95%,70%)`;
      ctx.font = '900 26px sans-serif';
      ctx.fillText(`${f.combo} GOLPES`, f.x, f.y - FIGHTER_H - 24 + Math.sin(t * 8) * 2);
    }
  }
}
