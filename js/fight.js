'use strict';
/* ============================================================
   fight.js — deterministic fight simulation.
   The step uses no Math.random, no clock and no trigonometry, so two
   peers that feed the same inputs in the same order stay in sync.
   Cosmetic effects are reported as events and never fed back.
   ============================================================ */

const STAGE_W = 960, STAGE_H = 540, GROUND = 430;
const FIGHTER_W = 56, FIGHTER_H = 118;
const GRAVITY = 0.62;
const INTRO_FRAMES = 110, END_FRAMES = 150, ROUND_FRAMES = 3600, ROUNDS_TO_WIN = 2;

/* Input bits sent every frame by each player. */
const BTN = { L: 1, R: 2, U: 4, D: 8, LP: 16, HP: 32, SP: 64, BL: 128 };

/* startup / active / recovery in frames at aspd 1.0. */
const MOVES = {
  light:  { name: 'Soco',         startup: 5,  active: 3, rec: 9,  dmg: 6,  reach: 58, zone: 'high', kb: 3, hstun: 14, bstun: 8 },
  poke:   { name: 'Chute baixo',  startup: 5,  active: 3, rec: 10, dmg: 5,  reach: 54, zone: 'low',  kb: 3, hstun: 14, bstun: 8 },
  heavy:  { name: 'Golpe forte',  startup: 14, active: 4, rec: 22, dmg: 14, reach: 72, zone: 'high', kb: 7, hstun: 24, bstun: 14 },
  sweep:  { name: 'Rasteira',     startup: 11, active: 3, rec: 18, dmg: 10, reach: 70, zone: 'low',  kb: 4, hstun: 20, bstun: 12 },
  air:    { name: 'Chute aéreo',  startup: 6,  active: 8, rec: 12, dmg: 9,  reach: 56, zone: 'high', kb: 6, hstun: 14, bstun: 8 },
};
const SPECIAL_MOVES = {
  dash:  { name: 'Investida',     startup: 4, active: 14, rec: 10, dmg: 10, reach: 70, zone: 'high', kb: 9, hstun: 20, bstun: 12, lunge: 11 },
  drain: { name: 'Dreno',         startup: 8, active: 4,  rec: 18, dmg: 10, reach: 62, zone: 'high', kb: 4, hstun: 16, bstun: 10, drain: true },
  blink: { name: 'Salto Sombrio', startup: 3, active: 4,  rec: 14, dmg: 12, reach: 60, zone: 'high', kb: 7, hstun: 18, bstun: 10 },
};
const PROJ_MOVES = {
  orb:   { zone: 'high', kb: 5, hstun: 14, bstun: 8 },
  quake: { zone: 'low',  kb: 4, hstun: 16, bstun: 10 },
};

function scaleMove(mv, aspd) {
  const s = n => Math.max(1, Math.round(n / aspd));
  return Object.assign({}, mv, { startup: s(mv.startup), rec: s(mv.rec) });
}

function newFighter(hero, x, facing) {
  return {
    hero, x, y: GROUND, vx: 0, vy: 0, facing,
    hp: hero.stats.hp, maxHp: hero.stats.hp,
    state: 'idle', lock: 0, atk: null, st: 0, atkHit: false,
    onGround: true, crouch: false, blocking: false,
    cd: 0, shield: 0, combo: 0, comboT: 0, prevBits: 0,
  };
}

function berserk(f) {
  return f.hero.passive === 'berserk' && f.hp < f.maxHp * 0.35 ? 1.25 : 1;
}

function physics(f) {
  f.vy += GRAVITY;
  f.y += f.vy;
  if (f.y >= GROUND) { f.y = GROUND; f.vy = 0; f.onGround = true; }
  else f.onGround = false;
  f.x += f.vx;
  if (f.x < FIGHTER_W / 2) { f.x = FIGHTER_W / 2; f.vx = 0; }
  if (f.x > STAGE_W - FIGHTER_W / 2) { f.x = STAGE_W - FIGHTER_W / 2; f.vx = 0; }
}

function startMove(f, mv) {
  f.state = 'attack';
  f.atk = scaleMove(mv, f.hero.stats.aspd);
  f.st = 0;
  f.atkHit = false;
}

function castState(f, rec) {
  f.state = 'cast';
  f.atk = { startup: 0, active: 0, rec, zone: 'high' };
  f.st = 0;
  f.atkHit = true; // casts never hit on their own
}

function spawnProj(m, owner, x, y, vx, r, life, move, dmg, hue, kind) {
  m.projs.push({ owner, x, y, vx, r, life, dmg, move, hue, kind, dead: false });
}

/* Shared hit resolution for melee and projectiles. */
function applyHit(m, ai, di, move, raw) {
  if (m.phase !== 'fight') return;
  const a = m.fighters[ai], d = m.fighters[di];
  const blocked = d.blocking && (move.zone === 'high' || d.crouch);
  if (blocked) {
    const chip = Math.max(1, Math.round(raw * 0.12));
    d.hp -= chip;
    d.state = 'stun'; d.lock = move.bstun; d.atk = null;
    d.vx = a.facing * 2;
    m.events.push({ type: 'block', x: d.x, y: d.y - FIGHTER_H * 0.6, syn: a.hero.syn });
    if (d.hp <= 0) { d.hp = 0; endRound(m, ai, 'ko'); }
    return;
  }
  const dmg = Math.max(1, Math.round(raw * (d.shield > 0 ? 0.45 : 1)));
  d.hp -= dmg;
  d.state = 'stun'; d.lock = move.hstun; d.atk = null;
  d.vx = a.facing * move.kb / d.hero.stats.weight;
  a.combo++;
  a.comboT = 50;
  if (move.drain) a.hp = Math.min(a.maxHp, a.hp + dmg * 0.5);
  m.events.push({ type: 'hit', x: d.x, y: d.y - FIGHTER_H * 0.6, dmg, big: move.dmg >= 10, syn: a.hero.syn, combo: a.combo });
  if (d.hero.passive === 'thorns' && d.hp > 0) {
    a.hp -= Math.max(1, Math.round(dmg * 0.1));
    if (a.hp <= 0) { a.hp = 0; endRound(m, di, 'ko'); return; }
  }
  if (d.hp <= 0) { d.hp = 0; endRound(m, ai, 'ko'); }
}

function checkMeleeHit(m, i, mv) {
  const a = m.fighters[i], d = m.fighters[1 - i];
  const reach = mv.reach * a.hero.stats.reach;
  const lo = a.facing > 0 ? a.x : a.x - reach;
  const hi = a.facing > 0 ? a.x + reach : a.x;
  if (d.x + FIGHTER_W / 2 < lo || d.x - FIGHTER_W / 2 > hi) return;
  if (mv.zone === 'low' && !d.onGround) return; // low attacks miss airborne foes
  a.atkHit = true;
  applyHit(m, i, 1 - i, mv, mv.dmg * a.hero.stats.dmg * berserk(a));
}

function startSpecial(m, i) {
  const f = m.fighters[i], o = m.fighters[1 - i], key = f.hero.special;
  const info = SPECIALS.find(s => s.key === key);
  f.cd = info.cd;
  m.events.push({ type: 'cast', key, x: f.x, y: f.y - FIGHTER_H * 0.5, syn: f.hero.syn });
  const power = f.hero.stats.dmg * berserk(f);
  const hue = f.hero.syn.hue;
  if (key === 'orb') {
    spawnProj(m, i, f.x + f.facing * 30, f.y - 60, f.facing * (5 + f.hero.stats.spd * 0.6), 9, 160, PROJ_MOVES.orb, 11 * power, hue, 'orb');
    castState(f, 18);
  } else if (key === 'quake') {
    spawnProj(m, i, f.x + f.facing * 18, GROUND, f.facing * 6.5, 16, 90, PROJ_MOVES.quake, 14 * power, hue, 'quake');
    castState(f, 22);
  } else if (key === 'shield') {
    f.shield = 100;
    castState(f, 30);
  } else if (key === 'blink') {
    f.x = clamp(o.x + (f.x < o.x ? 44 : -44), FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2);
    f.facing = o.x >= f.x ? 1 : -1;
    startMove(f, SPECIAL_MOVES.blink);
  } else {
    startMove(f, SPECIAL_MOVES[key]); // dash, drain
  }
}

function updateFighter(m, i, bits) {
  const f = m.fighters[i], o = m.fighters[1 - i];
  const pressed = bits & ~f.prevBits;
  f.prevBits = bits;
  f.blocking = false;
  if (f.cd > 0) f.cd--;
  if (f.shield > 0) f.shield--;
  if (f.comboT > 0) { f.comboT--; if (f.comboT === 0) f.combo = 0; }
  if (f.hero.passive === 'regen' && f.hp > 0 && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.0005);

  if (f.state === 'ko') { f.vx *= 0.9; physics(f); return; }

  if (f.state === 'stun') {
    f.lock--;
    f.vx *= 0.85;
    if (f.lock <= 0) f.state = 'idle';
    physics(f);
    return;
  }

  if (f.state === 'attack' || f.state === 'cast') {
    const mv = f.atk;
    f.st++;
    const inWindow = f.st > mv.startup && f.st <= mv.startup + mv.active;
    if (mv.lunge && inWindow) f.vx = f.facing * mv.lunge;
    else if (f.onGround) f.vx *= 0.8;
    if (f.state === 'attack' && !f.atkHit && inWindow) checkMeleeHit(m, i, mv);
    if (f.st >= mv.startup + mv.active + mv.rec) { f.state = 'idle'; f.atk = null; }
    physics(f);
    return;
  }

  // ---- free state: idle, walk, crouch, block, jump ----
  const left = (bits & BTN.L) !== 0, right = (bits & BTN.R) !== 0;
  const up = (bits & BTN.U) !== 0, down = (bits & BTN.D) !== 0, guard = (bits & BTN.BL) !== 0;
  const st = f.hero.stats;
  if (f.onGround) {
    f.facing = o.x >= f.x ? 1 : -1;
    f.crouch = down;
    f.blocking = guard;
  } else {
    f.crouch = false;
  }
  const dir = (left ? -1 : 0) + (right ? 1 : 0);
  const speed = st.spd * (f.hero.passive === 'swift' ? 1.15 : 1);
  if (f.onGround) f.vx = (f.blocking || f.crouch) ? 0 : dir * speed;
  else f.vx = dir * speed * 0.85;

  if (f.onGround && up && !f.crouch && !f.blocking) {
    f.vy = -st.jump;
    f.onGround = false;
  }

  if (!f.blocking && (pressed & BTN.SP) && f.cd === 0) {
    startSpecial(m, i);
    physics(f);
    return;
  }
  if (!f.blocking && (pressed & (BTN.LP | BTN.HP))) {
    let mv;
    if (!f.onGround) mv = MOVES.air;
    else if (f.crouch) mv = (pressed & BTN.HP) ? MOVES.sweep : MOVES.poke;
    else mv = (pressed & BTN.HP) ? MOVES.heavy : MOVES.light;
    startMove(f, mv);
    physics(f);
    return;
  }

  if (!f.onGround) f.state = 'jump';
  else if (f.blocking) f.state = 'block';
  else if (f.crouch) f.state = 'crouch';
  else f.state = Math.abs(f.vx) > 0.5 ? 'walk' : 'idle';
  physics(f);
}

function separate(m) {
  const a = m.fighters[0], b = m.fighters[1];
  const dx = b.x - a.x, ov = FIGHTER_W - Math.abs(dx);
  if (ov > 0) {
    const s = dx >= 0 ? 1 : -1;
    a.x -= s * ov / 2;
    b.x += s * ov / 2;
    a.x = clamp(a.x, FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2);
    b.x = clamp(b.x, FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2);
  }
}

function updateProjectiles(m) {
  for (const p of m.projs) {
    p.x += p.vx;
    p.life--;
    if (p.life <= 0 || p.x < -60 || p.x > STAGE_W + 60) { p.dead = true; continue; }
    for (let j = 0; j < 2; j++) {
      if (j === p.owner) continue;
      const d = m.fighters[j];
      if (Math.abs(d.x - p.x) < FIGHTER_W / 2 + p.r && p.y + p.r > d.y - FIGHTER_H && p.y - p.r < d.y) {
        p.dead = true;
        applyHit(m, p.owner, j, p.move, p.dmg);
        break;
      }
    }
    if (m.phase !== 'fight') break;
  }
  m.projs = m.projs.filter(p => !p.dead);
}

function endRound(m, winner, reason) {
  if (m.phase !== 'fight') return;
  m.phase = 'end';
  m.t = 0;
  m.projs = [];
  if (winner < 0) { m.scores[0]++; m.scores[1]++; }
  else m.scores[winner]++;
  m.roundWinners.push(winner);
  if (reason === 'ko') {
    const loser = m.fighters[1 - winner];
    loser.state = 'ko';
    loser.atk = null;
    loser.vy = -9;
    loser.vx = m.fighters[winner].facing * 7;
  }
  m.events.push({ type: 'roundEnd', reason, winner });
}

function roundHeroes(m) {
  if (m.mode === 'fixed') return m.fixedHeroes;
  // random mode: two fresh heroes per round, drawn from the match seed so
  // both peers draw the same ones; names and hues never repeat in a match
  const a = makeHero(m.drawRng, m.taken);
  m.taken.names.add(a.name);
  m.taken.hues.push(a.syn.hue);
  const b = makeHero(m.drawRng, m.taken);
  m.taken.names.add(b.name);
  m.taken.hues.push(b.syn.hue);
  return [a, b];
}

function beginRound(m) {
  const hs = roundHeroes(m);
  m.roundNo++;
  m.heroes = hs;
  m.fighters = [newFighter(hs[0], 220, 1), newFighter(hs[1], STAGE_W - 220, -1)];
  m.projs = [];
  m.timer = ROUND_FRAMES;
  m.phase = 'intro';
  m.t = 0;
  m.events.push({ type: 'intro', round: m.roundNo });
}

function finishRound(m) {
  if (m.scores[0] >= ROUNDS_TO_WIN || m.scores[1] >= ROUNDS_TO_WIN) {
    m.over = true;
    m.winner = m.scores[0] === m.scores[1] ? -1 : (m.scores[0] > m.scores[1] ? 0 : 1);
    m.events.push({ type: 'match', winner: m.winner });
  } else {
    beginRound(m);
  }
}

function stepFight(m, inputs) {
  m.t++;
  m.timer--;
  updateFighter(m, 0, inputs[0]);
  updateFighter(m, 1, inputs[1]);
  separate(m);
  updateProjectiles(m);
  if (m.phase === 'fight' && m.timer <= 0) {
    const a = m.fighters[0].hp, b = m.fighters[1].hp;
    endRound(m, a > b ? 0 : (b > a ? 1 : -1), 'time');
  }
}

/* fixed mode: opts.heroes = [h0, h1] (already sanitized).
   random mode: opts.heroes ignored; heroes are drawn per round. */
function createMatch(opts) {
  const m = {
    seed: opts.seed >>> 0, mode: opts.mode, frame: 0,
    phase: 'intro', t: 0, timer: 0, roundNo: 0,
    fighters: null, heroes: null, projs: [],
    scores: [0, 0], roundWinners: [], over: false, winner: null,
    events: [],
    drawRng: new Rng((opts.seed ^ 0x5bd1e995) >>> 0),
    taken: { names: new Set(), hues: [] },
    fixedHeroes: opts.mode === 'fixed' ? opts.heroes.slice() : null,
  };
  beginRound(m);
  return m;
}

/* inputs = [bitsP0, bitsP1] for this frame. */
function stepMatch(m, inputs) {
  if (m.over) return;
  m.frame++;
  if (m.phase === 'intro') {
    m.t++;
    if (m.t >= INTRO_FRAMES) { m.phase = 'fight'; m.t = 0; m.events.push({ type: 'fight' }); }
  } else if (m.phase === 'fight') {
    stepFight(m, inputs);
  } else {
    m.t++;
    for (const f of m.fighters) { f.vx *= 0.9; physics(f); }
    if (m.t >= END_FRAMES) finishRound(m);
  }
}
