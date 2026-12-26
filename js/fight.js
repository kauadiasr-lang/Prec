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
const INTRO_FRAMES = 600, END_FRAMES = 150, ROUND_FRAMES = 5940, ROUNDS_TO_WIN = 2;
const INTRO_MIN = 45;                          // no skipping by a key still held from the fight

/* Input bits sent every frame by each player. */
const BTN = { L: 1, R: 2, U: 4, D: 8, LP: 16, HP: 32, SP: 64, BL: 128, WP: 256 };

/* startup / active / recovery in frames at aspd 1.0. */
const MOVES = {
  light:  { name: 'Soco', basic: true,         startup: 5,  active: 3, rec: 9,  dmg: 6,  reach: 58, zone: 'high', kb: 3, hstun: 14, bstun: 8 },
  poke:   { name: 'Chute baixo', basic: true,  startup: 5,  active: 3, rec: 10, dmg: 5,  reach: 54, zone: 'low',  kb: 3, hstun: 14, bstun: 8 },
  heavy:  { name: 'Golpe forte', basic: true,  startup: 14, active: 4, rec: 22, dmg: 14, reach: 72, zone: 'high', kb: 7, hstun: 24, bstun: 14 },
  sweep:  { name: 'Rasteira', basic: true,     startup: 11, active: 3, rec: 18, dmg: 10, reach: 70, zone: 'low',  kb: 4, hstun: 20, bstun: 12 },
  grab:   { name: 'Agarrão', basic: true,      startup: 7,  active: 2, rec: 22, dmg: 12, reach: 40, zone: 'high', kb: 9, hstun: 30, bstun: 0, grab: true, unblockable: true },
  air:    { name: 'Chute aéreo', basic: true,  startup: 6,  active: 8, rec: 12, dmg: 9,  reach: 56, zone: 'high', kb: 6, hstun: 14, bstun: 8 },
};
/* Soco and Golpe forte are made with the weapon in hand. The names stay, since
   races and classes look for them; `label` is what the weapon calls the blow.
     twice   cuts two times        rising  catches jumpers
     chip    wears down a guard    launch  throws the rival into the air
     arrow   shoots instead of striking */
const ARMS = {
  faca:    { light: { label: 'Facada', startup: 4, rec: 8, dmg: 5.5, reach: 56 },
             heavy: { label: 'Corte Duplo', startup: 9, active: 10, rec: 18, dmg: 8, reach: 64, kb: 4, hstun: 18, twice: true } },
  martelo: { light: { label: 'Pancada', startup: 8, rec: 12, dmg: 8, reach: 62, kb: 5, hstun: 16 },
             heavy: { label: 'Marretada', startup: 19, rec: 26, dmg: 16, reach: 76, kb: 11, hstun: 28, bstun: 30, chip: 2.5 } },
  espada:  { light: { label: 'Corte', startup: 6, rec: 10, dmg: 6, reach: 66 },
             heavy: { label: 'Talho', startup: 14, active: 5, dmg: 13, reach: 80, rising: true } },
  lanca:   { light: { label: 'Cutucada', startup: 6, rec: 11, dmg: 5, reach: 74, kb: 6 },
             heavy: { label: 'Carga', startup: 15, active: 6, dmg: 13, reach: 84, lunge: 6 } },
  manopla: { light: { label: 'Direto', startup: 4, rec: 7, dmg: 6, reach: 52 },
             heavy: { label: 'Gancho', startup: 12, rec: 20, dmg: 13, reach: 60, launch: 9 } },
  arco:    { light: { label: 'Arcada', dmg: 5.5, reach: 62 },
             heavy: { label: 'Flechada', startup: 16, active: 2, dmg: 9, reach: 0, arrow: true } },
};
for (const [key, set] of Object.entries(ARMS)) {
  for (const k of ['light', 'heavy']) set[k] = Object.assign({}, MOVES[k], set[k], { arm: key });
}

const SPECIAL_MOVES = {
  dash:  { name: 'Investida',     startup: 4, active: 14, rec: 10, dmg: 10, reach: 70, zone: 'high', kb: 9, hstun: 20, bstun: 12, lunge: 11 },
  drain: { name: 'Dreno',         startup: 8, active: 4,  rec: 18, dmg: 10, reach: 70, zone: 'high', kb: 4, hstun: 16, bstun: 10, drain: true, unblockable: true },
  blink: { name: 'Salto Sombrio', startup: 3, active: 4,  rec: 14, dmg: 12, reach: 60, zone: 'high', kb: 7, hstun: 18, bstun: 10 },
};
const PROJ_MOVES = {
  orb:   { zone: 'high', kb: 5, hstun: 14, bstun: 8 },
  quake: { zone: 'low',  kb: 4, hstun: 16, bstun: 10 },
};
const ARROW_MOVE = { zone: 'high', kb: 4, hstun: 16, bstun: 10 };

function scaleMove(mv, aspd) {
  const s = n => Math.max(1, Math.round(n / aspd));
  return Object.assign({}, mv, { startup: s(mv.startup), rec: s(mv.rec) });
}

/* The basic lance and gauntlet powers strike directly (the others throw things). */
const WEAPON_MOVES = {
  lanca:   { name: 'Estocada', startup: 14, active: 5, rec: 20, dmg: 15, reach: 175, zone: 'high', kb: 8, hstun: 22, bstun: 14 },
  manopla: { name: 'Impacto',  startup: 18, active: 5, rec: 22, dmg: 15, reach: 105, zone: 'low',  kb: 9, hstun: 24, bstun: 14, around: true },
};

function newFighter(hero, x, facing) {
  return {
    hero, x, y: GROUND, vx: 0, vy: 0, facing,
    hp: hero.stats.hp * RULES.life, maxHp: hero.stats.hp * RULES.life,
    state: 'idle', lock: 0, atk: null, st: 0, atkHit: false,
    onGround: true, crouch: false, blocking: false,
    cd: 0, wcd: 0, shield: 0, burn: 0, slow: 0, combo: 0, comboT: 0, prevBits: 0,
    root: 0, stone: 0, frozen: 0, zap: 0, poison: 0, poisonT: 0, guardT: 0, armorCd: 0,
    charge: 0, still: 0, hidden: 0, pullT: 0, pullX: 0,
    recent: [], recentT: 0, unguarded: 99, stack: 0, landed: 0, temper: 0, calm: 0, airJump: 0, gate: 0, down: 0, echoT: 0, echoDmg: 0,
    tapT: 0, tapDir: 0, thrust: 0, thrustT: 0, idle: 0, soak: 0, scales: 0, cdScale: 1, halfL: false,
    overload: false, gliding: false, fury: 0, guarded: 0,
  };
}

function berserk(f) {
  return f.hero.passive === 'berserk' && f.hp < f.maxHp * PERK.rageAt ? 1 + PERK.rage : 1;
}

/* Upward speed of a jump: high enough for anyone to clear a rival's head. */
const jumpSpeed = f => 11.5 + f.hero.stats.jump * 0.35;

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
  const art = artOf(f.hero);
  const syn = synergyOf(f.hero);
  const quick = syn.haste && f.match ? syn.haste(f.match, f.side) : 1;
  f.atk = scaleMove(mv, f.hero.stats.aspd * weaponOf(f.hero).aspd * (f.hero.passive === 'swift' ? PERK.haste : 1) * (art.haste ? art.haste(f) : 1) * quick);
  if (syn.longArm && mv.name === 'Soco') f.atk.reach *= syn.longArm;
  if (syn.sweeping === mv.name) f.atk.around = true;
  if (RULES.skill && mv.basic) {
    const again = f.recent.filter(n => n === mv.name).length;
    f.atk.normal = true;
    f.atk.stale = SKILL.stale[again];
    f.recent = f.recent.concat(mv.name).slice(-3);
    f.recentT = SKILL.memory;
  }
  f.st = 0;
  f.atkHit = false;
}

function castState(f, rec) {
  f.state = 'cast';
  f.atk = { startup: 0, active: 0, rec, zone: 'high' };
  f.st = 0;
  f.atkHit = true; // casts never hit on their own
}

function spawnProj(m, owner, x, y, vx, r, life, move, dmg, hue, kind, extra) {
  const hero = m.fighters[owner].hero;
  const bow = hero.weapon === 'arco' ? 1.2 : 1;
  const f = m.fighters[owner];
  const big = synergyOf(hero).awaken && f.hp < f.maxHp * 0.3 ? 1.6 : 1;
  m.projs.push(Object.assign({ born: m.frame, owner, x, y, vx, vy: 0, delay: 0, group: 0, r: r * big, life, dmg: dmg * bow * (big > 1 ? 1.25 : 1), move, hue, kind, dead: false, big }, extra));
}

/* Shared hit resolution for melee and projectiles. */
function applyHit(m, ai, di, move, raw, src = 'proj') {
  if (m.phase !== 'fight') return;
  const a = m.fighters[ai], d = m.fighters[di];
  const art = artOf(a.hero), guard = artOf(d.hero);
  if (guard.armor && d.armorCd === 0) {      // ice armour eats the whole hit
    d.armorCd = guard.armor;
    fxEvent(m, 'shatter', 'gelo', d.x, d.y - 70);
    return;
  }
  if (beats(elementOf(a.hero).key, elementOf(d.hero).key)) raw *= 1.15;
  if (!move.sup) raw *= matchup(m, ai, di);             // the technique has its own measured weight
  if (art.boost && !move.sup) raw *= art.boost(a, d, move);
  const mine = synergyOf(a.hero), theirs = synergyOf(d.hero);
  if (mine.boost && !move.sup) raw *= mine.boost(m, a, d, move, ai, src);
  const fx = move.fx;   // set on weapon powers
  // a guard that stopped the first shadow holds against the rest of the same technique
  const blocked = !move.unblockable && ((move.sup && d.guarded === move.sup) || (d.blocking && !(mine.breaker && mine.breaker === move.name) && (move.zone === 'high' || d.crouch)));
  if (blocked && move.sup) d.guarded = move.sup;
  if (blocked && RULES.skill && src === 'melee' && d.fresh && d.guardT <= SKILL.parry) {
    a.state = 'stun'; a.lock = SKILL.parryStun; a.atk = null; a.vx = -a.facing * 3;
    m.events.push({ type: 'block', x: d.x, y: d.y - FIGHTER_H * 0.6, syn: d.hero.syn });
    m.events.push({ type: 'call', by: di, text: 'APAROU!', x: d.x, y: d.y - FIGHTER_H - 10 });
    if (guard.onGuard) guard.onGuard(m, di, ai);
    if (theirs.onBlock) theirs.onBlock(m, di, ai, move, raw, src);
    return;
  }
  if (move.normal) raw *= move.stale;
  if (move.grab) m.events.push({ type: 'call', by: ai, text: 'AGARRÃO!', x: d.x, y: d.y - FIGHTER_H - 10 });
  const counter = RULES.skill && src === 'melee' && !move.grab && !blocked && (d.state === 'attack' || d.state === 'cast');
  if (counter) {
    raw *= SKILL.counter;
    m.events.push({ type: 'call', by: ai, text: 'CONTRA!', x: d.x, y: d.y - FIGHTER_H - 10 });
  }
  if (blocked) {
    if (src === 'melee' && a.atk) a.atk.blocked = RULES.skill === 1;
    const chip = theirs.deflect && src === 'proj' ? 0 : Math.max(1, Math.round(raw * 0.12 * (mine.chip || 1) * (move.chip || 1)));
    d.hp -= chip;
    if (d.stone === 0) { d.state = 'stun'; d.lock = move.bstun; d.atk = null; d.vx = a.facing * 2; }
    m.events.push({ type: 'block', x: d.x, y: d.y - FIGHTER_H * 0.6, syn: a.hero.syn });
    if (d.hp <= 0) { d.hp = 0; endRound(m, ai, 'ko'); }
    else {
      if (guard.onGuard) guard.onGuard(m, di, ai);
      if (theirs.onBlock) theirs.onBlock(m, di, ai, move, raw, src);
    }
    return;
  }
  const shield = d.shield > 0 && fx !== 'sombra' ? 1 - PERK.shieldCut : 1;
  const soften = theirs.defend ? theirs.defend(m, d, a, move, di, src) : 1;
  if (soften === 0) return;                  // the blow passes through
  const dmg = Math.max(1, Math.round(raw * shield * soften * weaponOf(d.hero).guard * (fx === 'sombra' ? 1.25 : 1)));
  d.hp -= dmg;
  if (move.sup) {                            // the technique itself feeds nobody's fury
    if (move.leech) a.hp = Math.min(a.maxHp, a.hp + dmg * move.leech);
    if (move.refund) a.fury = Math.min(FURY_MAX, a.fury + move.refund);
  } else {
    gainFury(a, dmg / d.maxHp * 80);
    gainFury(d, dmg / d.maxHp * 60);
  }
  if (d.stone === 0 && !(theirs.unflinching && LIGHT.includes(move.name))) {
    const planted = theirs.anchored && d.onGround && Math.abs(d.vx) < 0.5;
    const hstun = move.normal ? Math.round(move.hstun * move.stale) : move.hstun;
    d.state = 'stun'; d.lock = hstun + (counter ? SKILL.counterStun : 0); d.atk = null; d.down = 0; d.crouch = false;
    d.vx = planted ? 0 : a.facing * move.kb / d.hero.stats.weight;
    if (move.freeze) d.frozen = move.freeze;
    if (move.launch && !planted) { d.vy = -move.launch; d.onGround = false; }
  }
  a.hidden = 0; d.hidden = 0; d.still = 0;
  a.combo++;
  a.comboT = 50;
  const k = mine.fxScale || 1;               // Sangue Antigo stretches element effects
  if (fx === 'fogo') d.burn = 120 * k;
  else if (fx === 'gelo') d.slow = 150 * k;
  else if (fx === 'natureza') a.hp = Math.min(a.maxHp, a.hp + dmg * 0.5 * k);
  else if (fx === 'raio') { d.lock += 14 * k; d.zap = 26 * k; }
  else if (fx === 'agua') d.vx *= 2.4 * k;
  else if (fx === 'arcano') { d.cd += 90 * k; d.wcd += 90 * k; }
  if (move.drain) a.hp = Math.min(a.maxHp, a.hp + dmg * PERK.drainHeal);
  m.events.push({ type: 'hit', by: ai, x: d.x, y: d.y - FIGHTER_H * 0.6, dmg, big: move.dmg >= 10, syn: a.hero.syn, combo: a.combo });
  if (art.onHit && d.hp > 0 && !move.sup) art.onHit(m, ai, di, move, dmg);
  if (m.phase !== 'fight') return;
  a.landed++;                                // counts this one
  if (mine.onHit && d.hp > 0 && !move.sup) mine.onHit(m, ai, di, move, dmg, src);
  if (theirs.onHurt && d.hp > 0) theirs.onHurt(m, di, ai, move, dmg, src);
  if (m.phase !== 'fight') return;
  if (d.hero.passive === 'thorns' && d.hp > 0) {
    a.hp -= Math.max(1, Math.round(dmg * PERK.thorns));
    if (a.hp <= 0) { a.hp = 0; endRound(m, di, 'ko'); return; }
  }
  if (d.hp <= 0 && !revive(m, di)) { d.hp = 0; endRound(m, ai, 'ko', !!move.sup); }
}

function revive(m, i) {
  const f = m.fighters[i], syn = synergyOf(f.hero);
  if (!syn.revive || m.used[i]) return false;
  m.used[i] = true;
  f.hp = syn.revive(f);
  f.state = 'stun'; f.lock = 45; f.down = 45; f.burn = 0; f.poison = 0;
  fxEvent(m, 'blast', 'sombra', f.x, f.y - 40);
  return true;
}

/* Ducking goes under high blows thrown from the ground; jumping clears them
   (a heavy blow still catches a low jump). Air kicks and attacks that sweep
   all around cannot be ducked. */
function dodges(a, d, mv) {
  if (mv.around || mv.dive || mv.grab) return false;
  if (mv.rising && !d.onGround) return false;       // the sword's arc catches jumpers
  if (!a.onGround) return Math.abs(a.y - d.y) > 120;
  if (d.crouch && mv.zone === 'high') return true;
  return !d.onGround && d.y < GROUND - (mv.name === 'Golpe forte' ? 100 : 40);
}

function checkMeleeHit(m, i, mv) {
  const a = m.fighters[i], d = m.fighters[1 - i];
  const w = weaponOf(a.hero);
  const reach = mv.reach * a.hero.stats.reach * w.reach;
  const lo = mv.around || a.facing < 0 ? a.x - reach : a.x;
  const hi = mv.around || a.facing > 0 ? a.x + reach : a.x;
  if (d.x + FIGHTER_W / 2 < lo || d.x - FIGHTER_W / 2 > hi) return;
  if (mv.zone === 'low' && !d.onGround) return; // low attacks miss airborne foes
  if (mv.grab && (!d.onGround || d.state === 'stun')) return;   // no grabbing jumpers, no grab combos
  if (dodges(a, d, mv)) return;                 // may still connect on a later frame
  a.atkHit = true;
  const open = !d.blocking;
  applyHit(m, i, 1 - i, mv, mv.dmg * a.hero.stats.dmg * w.dmg * berserk(a), 'melee');
  if (mv.pull && open && d.stone === 0 && m.phase === 'fight') {
    d.pullT = 16; d.pullX = clamp(a.x + a.facing * 62, FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2); d.vx = 0;
    fxEvent(m, 'vine', 'natureza', a.x + a.facing * 30, a.y - 70, d.x);
  }
}

function startSpecial(m, i) {
  const f = m.fighters[i], o = m.fighters[1 - i], key = f.hero.special;
  const info = SPECIALS.find(s => s.key === key);
  const syn = synergyOf(f.hero);
  rememberCast(m, f);
  f.cd = Math.round(info.cd * f.cdScale * (f.halfL ? 0.5 : 1));
  f.halfL = false;
  m.events.push({ type: 'cast', key, x: f.x, y: f.y - FIGHTER_H * 0.5, syn: f.hero.syn });
  const power = f.hero.stats.dmg * weaponOf(f.hero).dmg * berserk(f);
  const hue = f.hero.syn.hue;
  if (key === 'orb') {
    spawnProj(m, i, f.x + f.facing * 30, f.y - 60, f.facing * (5 + f.hero.stats.spd * 0.6), 9, 160, PROJ_MOVES.orb, PERK.orb * power, hue, 'orb');
    castState(f, 18);
  } else if (key === 'quake') {
    spawnProj(m, i, f.x + f.facing * 18, GROUND, f.facing * 6.5, 16, 90, PROJ_MOVES.quake, PERK.quake * power, hue, 'quake');
    castState(f, 22);
  } else if (key === 'shield') {
    f.shield = PERK.shieldTime;
    castState(f, 30);
  } else if (key === 'blink') {
    m.events.push({ type: 'fx', kind: 'blink', el: 'sombra', x: f.x, y: f.y });
    f.x = clamp(o.x + (f.x < o.x ? 44 : -44), FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2);
    f.facing = o.x >= f.x ? 1 : -1;
    m.events.push({ type: 'fx', kind: 'blink', el: 'sombra', x: f.x, y: f.y });
    startMove(f, Object.assign({}, SPECIAL_MOVES.blink, { dmg: PERK.blink }));
  } else {
    startMove(f, Object.assign({}, SPECIAL_MOVES[key], { dmg: PERK[key] })); // dash, drain
  }
}

function startWeapon(m, i) {
  const f = m.fighters[i];
  const w = weaponOf(f.hero), art = artOf(f.hero);
  const syn = synergyOf(f.hero);
  rememberCast(m, f);
  f.wcd = Math.round((art.cd || w.cd) * f.cdScale);
  if (syn.halfL) { f.halfL = true; f.cd = Math.floor(f.cd / 2); }
  if (syn.overload) {                        // one quick second cast, then a long wait
    f.overload = !f.overload;
    f.wcd = f.overload ? 45 : f.wcd * 2;
  }
  m.events.push({ type: 'cast', key: 'weapon', x: f.x, y: f.y - FIGHTER_H * 0.5, syn: f.hero.syn });
  if (art.cast) art.cast(m, i, castCtx(m, i));
  else basicPower(m, i);
}

/* The weapon's own power, used by the passive and synergy classes. */
function basicPower(m, i) {
  const c = castCtx(m, i), f = c.f, o = c.o, key = weaponOf(f.hero).key, el = c.el;
  if (WEAPON_MOVES[key]) {
    startMove(f, Object.assign({ fx: el }, WEAPON_MOVES[key]));
    return;
  }
  const move = (zone, hstun, kb) => mv(zone, hstun, kb, { fx: el });
  if (key === 'faca') {
    for (let k = 0; k < 3; k++) c.shoot('faca', f.x + f.facing * 30, f.y - 82 + k * 16, f.facing * 10, 7, 100, move('high', 13, 3), 5 * c.power, { delay: 6 + k * 7 });
    pose(f, 30);
  } else if (key === 'martelo') {
    for (let k = 0; k < 5; k++) c.shoot('espinho', f.x + f.facing * (58 + k * 52), GROUND - 22, 0, 24, 18, move('low', 24, 5), 12 * c.power, { delay: 16 + k * 5, group: m.frame });
    pose(f, 40, 'martelo');
  } else if (key === 'espada') {
    c.shoot('lamina', f.x + f.facing * 34, f.y - 62, f.facing * 6, 34, 110, move('high', 20, 7), 14 * c.power, { delay: 10 });
    pose(f, 28);
  } else {
    const homing = artOf(f.hero).homing ? 'home' : undefined;
    for (let k = 0; k < 4; k++) c.shoot('flecha', o.x + (k % 2 ? 1 : -1) * k * 16, 20, 0, 11, 60, move('high', 12, 2), 4.5 * c.power, { delay: 14 + k * 6, vy: 9, ai: homing });
    pose(f, 34);
  }
}

function updateFighter(m, i, bits) {
  const f = m.fighters[i], o = m.fighters[1 - i];
  const pressed = bits & ~f.prevBits;
  f.prevBits = bits;
  f.blocking = false;
  if (f.cd > 0) f.cd--;
  if (f.shield > 0) f.shield--;
  if (f.wcd > 0) f.wcd--;
  if (f.slow > 0) f.slow--;
  if (f.recentT > 0 && --f.recentT === 0) f.recent = [];
  if (f.burn > 0 && f.state !== 'ko') {
    f.burn--;
    if (f.burn % 20 === 0) {
      f.hp -= 1;
      if (f.hp <= 0) { f.hp = 0; endRound(m, 1 - i, 'ko'); }
    }
  }
  if (f.comboT > 0) { f.comboT--; if (f.comboT === 0) f.combo = 0; }
  if (f.hero.passive === 'regen' && f.hp > 0 && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * PERK.regen);

  if (f.state === 'ko') { f.vx *= 0.9; physics(f); return; }
  for (const k of ['gate', 'down']) if (f[k] > 0) f[k]--;
  const syn = synergyOf(f.hero);
  if (syn.tick) syn.tick(m, i, bits, pressed);
  if (f.echoT > 0 && --f.echoT === 0 && Math.abs(f.x - o.x) < 190) {
    fxEvent(m, 'void', 'sombra', o.x, o.y - 70);
    tickDamage(m, i, 1 - i, f.echoDmg);
  }
  for (const k of ['root', 'stone', 'frozen', 'zap', 'armorCd']) if (f[k] > 0) f[k]--;
  if (f.poisonT > 0) {
    f.poisonT--;
    if (f.poisonT % 40 === 0) tickDamage(m, 1 - i, i, f.poison);
    if (f.poisonT === 0) f.poison = 0;
  }
  if (f.hidden > 0) f.hidden--;
  if (f.pullT > 0) { f.x += (f.pullX - f.x) / f.pullT; f.pullT--; f.vx = 0; }

  if (f.thrustT > 0 && f.state !== 'stun') { f.thrustT--; f.x += f.thrust; }
  if (f.state === 'stun') {
    f.lock--;
    f.vx *= 0.85;
    if (f.lock <= 0) f.state = 'idle';
    physics(f);
    return;
  }

  // both buttons with the fury full: the character's technique, even out of another move's start
  if (superReady(f) && (bits & BTN.SP) && (bits & BTN.WP) && (pressed & (BTN.SP | BTN.WP)) && f.onGround && !(f.atk && f.atk.sup)) {
    startSuper(m, i);
    physics(f);
    return;
  }

  if (f.state === 'attack' || f.state === 'cast') {
    const mv = f.atk;
    f.st++;
    const inWindow = f.st > mv.startup && f.st <= mv.startup + mv.active;
    if (mv.lunge && inWindow) f.vx = f.facing * mv.lunge;
    else if (f.onGround && !(mv.dive && f.st <= mv.startup)) f.vx *= 0.8;
    if (mv.dive && inWindow && !f.onGround) f.vy = Math.max(f.vy, 11);
    if (mv.slash && f.st === mv.startup + 1) slashThrough(m, i, mv);
    if (f.st === mv.startup + 1) {
      const art = artOf(f.hero);
      if (art.onSwing && mv.dmg >= 10 && !mv.slash) art.onSwing(m, i);
      if (syn.onSwing && f.state === 'attack') syn.onSwing(m, i, mv);
      if (syn.gust && mv.name === 'Golpe forte') {
        spawnProj(m, i, f.x + f.facing * 44, f.y - 70, f.facing * 10, 16, 18, { zone: 'high', hstun: 12, kb: 5, bstun: 8, dmg: 5 }, 5 * f.hero.stats.dmg, f.hero.syn.hue, 'rajada', { el: 'natureza' });
      }
    }
    if (mv.arrow && f.st === mv.startup + 1) {
      spawnProj(m, i, f.x + f.facing * 40, f.y - 72, f.facing * 11, 9, 70, ARROW_MOVE,
        mv.dmg * (mv.stale || 1) * f.hero.stats.dmg * weaponOf(f.hero).dmg * berserk(f), f.hero.syn.hue, 'flecha', { el: elementOf(f.hero).key });
    }
    if (mv.twice && f.st === mv.startup + 6) f.atkHit = false;      // the second cut
    if (inWindow && f.state === 'attack' && artOf(f.hero).reflect) reflect(m, i, mv);
    if (f.state === 'attack' && !mv.arrow && !f.atkHit && inWindow) checkMeleeHit(m, i, mv);
    let late = 0;                               // swinging wildly leaves you open
    if (mv.normal && !mv.arrow && !f.atkHit) late = SKILL.whiff;
    else if (mv.blocked) late = SKILL.punished;
    if (f.hero.passive === 'swift') late = Math.round(late / 2);   // light on their feet: recover sooner
    if (f.st >= mv.startup + mv.active + mv.rec + late) { f.state = 'idle'; f.atk = null; }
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
  if (f.blocking && f.guardT === 0) f.fresh = f.unguarded >= SKILL.parryGap;
  f.guardT = f.blocking ? f.guardT + 1 : 0;
  f.unguarded = f.blocking ? 0 : f.unguarded + 1;
  if (artOf(f.hero).stealth) {
    f.still = bits === 0 && f.onGround ? f.still + 1 : 0;
    if (f.still === 120) { f.hidden = 300; fxEvent(m, 'void', 'sombra', f.x, f.y - 60); }
  }
  const dir = (left ? -1 : 0) + (right ? 1 : 0);
  const speed = st.spd * (f.hero.passive === 'swift' ? PERK.speed : 1) * (f.slow > 0 ? 0.55 : 1);
  const slide = syn.burrow && f.crouch && !f.blocking ? 0.6 : 0;
  if (f.onGround) f.vx = (f.blocking || f.root > 0) ? 0 : dir * speed * (f.crouch ? slide : 1);
  else f.vx = dir * speed * 1.2;

  if (f.onGround && up && !f.crouch && !f.blocking && f.root === 0) {
    f.vy = -jumpSpeed(f);
    f.onGround = false;
  }

  if (!f.blocking && (pressed & BTN.SP) && f.cd === 0) {
    startSpecial(m, i);
    physics(f);
    return;
  }
  if (!f.blocking && f.onGround && (pressed & BTN.WP) && f.wcd > 0 && syn.bloodPrice && f.hp > f.maxHp * 0.15) {
    f.hp -= f.maxHp * 0.08;
    f.wcd = 0;
    fxEvent(m, 'blast', 'fogo', f.x, f.y - 60);
  }
  if (!f.blocking && f.onGround && (pressed & BTN.WP) && f.wcd === 0) {
    startWeapon(m, i);
    physics(f);
    return;
  }
  // Soco with the guard up is a grab: the answer to a rival who only blocks
  if (f.blocking && (pressed & BTN.LP)) {
    f.blocking = false; f.guardT = 0; f.vx = 0;
    startMove(f, MOVES.grab);
    physics(f);
    return;
  }
  if (!f.blocking && (pressed & (BTN.LP | BTN.HP))) {
    let mv;
    if (!f.onGround) mv = MOVES.air;
    else if (f.crouch) mv = (pressed & BTN.HP) ? MOVES.sweep : MOVES.poke;
    else mv = ARMS[weaponOf(f.hero).key][(pressed & BTN.HP) ? 'heavy' : 'light'];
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

/* A cut that crosses to the other side of the rival. */
function slashThrough(m, i, move) {
  const f = m.fighters[i], o = m.fighters[1 - i];
  const from = f.x, ahead = (o.x - f.x) * f.facing;
  const lands = ahead > 0 && ahead < 290 && o.y > GROUND - 90;
  f.x = clamp(lands ? o.x + f.facing * 64 : f.x + f.facing * 210, FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2);
  fxEvent(m, 'slash', 'raio', from, f.y - 70, f.x);
  if (lands) applyHit(m, i, 1 - i, move, move.dmg * f.hero.stats.dmg * weaponOf(f.hero).dmg * berserk(f), 'melee');
}

/* Punching a thrown thing sends it back. */
function reflect(m, i, move) {
  const f = m.fighters[i];
  for (const p of m.projs) {
    if (p.owner === i || p.noHit || p.sup || p.delay > 0 || !p.vx) continue;
    const ahead = (p.x - f.x) * f.facing;
    if (ahead < -10 || ahead > move.reach + 40 || p.y > f.y || p.y < f.y - FIGHTER_H - 20) continue;
    p.owner = i;
    p.vx = -p.vx; p.vy = -p.vy;
    if (p.ax) p.ax = -p.ax;
    p.ai = p.ai === 'boomerang' ? p.ai : undefined;
    p.life = Math.max(p.life, 80);
    fxEvent(m, 'stars', 'arcano', p.x, p.y);
  }
}

function separate(m) {
  const a = m.fighters[0], b = m.fighters[1];
  const dx = b.x - a.x, ov = FIGHTER_W - Math.abs(dx);
  // bodies only bump when they are at about the same height: one can jump over the other
  if (ov > 0 && Math.abs(a.y - b.y) < FIGHTER_H * 0.6) {
    const s = dx >= 0 ? 1 : -1, push = Math.min(ov / 2, 9);   // landing on someone slides off
    a.x -= s * push;
    b.x += s * push;
    a.x = clamp(a.x, FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2);
    b.x = clamp(b.x, FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2);
  }
}

function updateProjectiles(m) {
  for (const p of m.projs) {
    if (p.dead) continue;
    if (p.delay > 0) {                                // not out yet: harmless
      p.delay--;
      if (p.ai === 'orbit') ENTITY_AI.orbit(m, p);
      // a hit during the wind-up scatters the shadows that had not left yet
      if (p.sup && m.fighters[p.owner].state === 'stun') p.dead = true;
      else if (p.sup && p.delay === 0) aimShadow(m, p);
      else if (p.sup) chargeShadow(m, p);
      continue;
    }
    if (p.homing) p.y += clamp(m.fighters[1 - p.owner].y - 60 - p.y, -7, 7);
    if (p.ai) ENTITY_AI[p.ai](m, p);
    p.x += p.vx;
    p.y += p.vy;
    p.life--;
    const out = p.life <= 0 || p.y > GROUND + 8 || p.x < -60 || p.x > STAGE_W + 60;
    if (out) {
      p.dead = true;
      if (p.burst) explode(m, p);
    }
    if (p.dead || p.noHit || p.done) continue;
    const j = 1 - p.owner, d = m.fighters[j], h = p.h || p.r;
    // ducking goes under anything flying level at head height
    if (d.crouch && p.move.zone === 'high' && p.vx && !(p.vy > 2) && !p.sup) continue;
    if (Math.abs(d.x - p.x) < FIGHTER_W / 2 + p.r && p.y + h > d.y - FIGHTER_H && p.y - h < d.y) {
      if (p.group) {                                  // one row of spikes hits only once
        for (const q of m.projs) if (q.group === p.group && q.owner === p.owner) q.done = true;
      } else if (p.pierce) p.done = true;
      else p.dead = true;
      applyHit(m, p.owner, j, p.move, p.dmg);
      if (p.burst) explode(m, p);
    }
    if (m.phase !== 'fight') break;
  }
  m.projs = m.projs.filter(p => !p.dead);
}

/* The phoenix bursts where it stops. */
function explode(m, p) {
  fxEvent(m, 'blast', p.el, p.x, p.y);
  const d = m.fighters[1 - p.owner];
  if (Math.abs(d.x - p.x) < 96 && Math.abs(d.y - 60 - p.y) < 90) tickDamage(m, p.owner, 1 - p.owner, Math.max(1, Math.round(p.dmg * 0.6)));
}

function endRound(m, winner, reason, fatal = false) {
  if (m.training && reason === 'ko') {            // in training nobody falls, however big the blow
    const f = m.fighters[1 - winner];
    f.hp = f.maxHp * 0.15;
    return;
  }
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
  m.events.push({ type: 'roundEnd', reason, winner, fatal });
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
  m.fighters.forEach((f, i) => { f.match = m; f.side = i; });
  m.fighters.forEach((f, i) => { const s = synergyOf(f.hero); if (s.start) s.start(m, i); });
  m.timer = ROUND_FRAMES;
  m.phase = 'intro';
  m.ready = [false, false];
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
    luck: new Rng((opts.seed ^ 0x2545f491) >>> 0),   // in-fight chance, same on both peers
    used: [false, false],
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
    // once both have had a moment to read, pressing Soco says "ready"; both ready skips the wait
    for (const i of [0, 1]) if (m.t > INTRO_MIN && (inputs[i] & BTN.LP)) m.ready[i] = true;
    if (m.ready[0] && m.ready[1]) m.t = INTRO_FRAMES;
    if (m.t >= INTRO_FRAMES) { m.phase = 'fight'; m.t = 0; m.events.push({ type: 'fight' }); }
  } else if (m.phase === 'fight') {
    stepFight(m, inputs);
  } else {
    m.t++;
    for (const f of m.fighters) { f.vx *= 0.9; physics(f); }
    if (m.t >= END_FRAMES) finishRound(m);
  }
}

/* ---------------- fury and the character's technique ----------------
   The character decides the technique, the weapon how its blows come, the
   element what it leaves on the rival and the race how it behaves. */
const FURY_MAX = 100;
const SHADOW_WHO = { humano: 'Sombras', elfo: 'Elfos', anao: 'Anões', ork: 'Orks', sombras: 'Espectros', zumbi: 'Mortos', dragao: 'Dragões', ciborgue: 'Máquinas', demonio: 'Demônios' };

/* `power` evens the six out (measured with robot fights); `blows` is how many
   the weapon gives it; `blow` says when each one leaves and what it looks like. */
const TECHNIQUES = {
  ninja: { name: (race, noun) => `Mil ${SHADOW_WHO[race]} de ${noun}`, does: 'Cópias suas cruzam o rival', power: 1,
    blows: n => n, blow: (k, arm) => ({ delay: 24 + k * arm.gap, kind: 'clone' }) },
  monge: { name: (race, noun) => `Palma do Céu de ${noun}`, does: 'Uma estátua gigante desce a sua arma do céu onde o rival está', power: 1,
    blows: n => Math.ceil(n / 2), blow: (k, arm) => ({ delay: 30 + k * (arm.gap + 12), kind: 'palm' }) },
  brigao: { name: (race, noun) => `Sem Freio de ${noun}`, does: 'Você atropela o rival e o arrasta até a parede', power: 1,
    blows: n => n, blow: (k, arm) => ({ delay: 26 + k * (arm.gap + 3), kind: 'rush' }) },
  samurai: { name: (race, noun) => `Corte Único de ${noun}`, does: 'Você atravessa o rival num só corte rente ao chão (dá para pular)', power: 1,
    blows: n => n, blow: k => ({ delay: 34 + k, kind: 'slash' }) },
  cavaleiro: { name: (race, noun) => `Juramento de ${noun}`, does: 'Um exército fantasma marcha contra o rival', power: 1,
    blows: n => n, blow: (k, arm) => ({ delay: 28 + k * (arm.gap + 3), kind: 'army' }) },
  mistico: { name: (race, noun) => `Eclipse de ${noun}`, does: 'Sua arma vira um astro no céu e despenca em pedaços', power: 1,
    blows: n => Math.ceil(n / 2) + 1, blow: (k, arm) => ({ delay: 46 + k * (arm.gap + 4), kind: 'eclipse' }) },
};
const techOf = hero => TECHNIQUES[styleOf(hero)];
const hasSuper = hero => !!techOf(hero);
const superReady = f => f.fury >= FURY_MAX && hasSuper(f.hero);
function gainFury(f, n) {
  if (hasSuper(f.hero)) f.fury = Math.min(FURY_MAX, f.fury + n * (f.hero.race === 'elfo' ? 1.3 : 1));
}
const superName = hero => techOf(hero).name(raceOf(hero).key, ELEMENT_FX[elementOf(hero).key].noun);

/* What each weapon adds to the blows. */
const SHADOW_ARMS = {
  faca:    { n: 7, gap: 4, text: 'muitos golpes rápidos' },
  martelo: { n: 3, gap: 12, launch: 9, text: 'poucos golpes pesados, o último levanta' },
  espada:  { n: 5, gap: 7, r: 34, text: 'golpes largos' },
  lanca:   { n: 5, gap: 7, front: true, kb: 6, text: 'estocadas que empurram para a parede' },
  manopla: { n: 5, gap: 7, launch: 10, text: 'o último golpe arremessa para o alto' },
  arco:    { n: 6, gap: 6, rain: true, text: 'flechadas, que no ninja e no exército vêm do alto' },
};
const SHADOW_RACE = {
  humano: 'acertando o último golpe, devolve parte da Fúria', elfo: 'persegue o rival no ar; a Fúria enche mais rápido',
  anao: 'nada interrompe você durante a técnica', ork: 'mais forte quanto menos vida você tiver',
  sombras: 'não dá para defender, mas causa menos', zumbi: 'prende as pernas e rouba vida',
  dragao: 'alcança o rival voando', ciborgue: 'dois disparos extras no fim', demonio: 'custa vida, causa muito mais',
};

/* The two buttons rarely land on the same frame: what the first one started
   a moment ago is taken back, cooldown and all. */
const PAIR_FRAMES = 8;
function rememberCast(m, f) {
  if (superReady(f)) f.before = { at: m.frame, cd: f.cd, wcd: f.wcd, shield: f.shield,
    x: f.x, y: f.y, vx: f.vx, facing: f.facing, hidden: f.hidden, still: f.still, foe: m.fighters[1 - m.fighters.indexOf(f)].x };
}
function takeBack(m, i) {
  const f = m.fighters[i], was = f.before;
  if (!was || m.frame - was.at > PAIR_FRAMES) return;
  for (const k of ['cd', 'wcd', 'shield', 'x', 'y', 'vx', 'facing', 'hidden', 'still']) f[k] = was[k];
  m.fighters[1 - i].x = was.foe;                   // a teleport may have shoved the rival
  m.projs = m.projs.filter(p => p.owner !== i || p.born < was.at);
}

function startSuper(m, i) {
  takeBack(m, i);
  const f = m.fighters[i], o = m.fighters[1 - i], race = raceOf(f.hero).key, key = weaponOf(f.hero).key;
  const tech = techOf(f.hero), style = styleOf(f.hero);
  const arm = SHADOW_ARMS[key], el = elementOf(f.hero).key, hue = f.hero.syn.hue, group = m.frame * 2 + i + 1;
  const count = tech.blows(arm.n);
  f.fury = 0;
  let total = o.maxHp * 0.22 * tech.power * clamp(f.hero.stats.dmg, 0.85, 1.15);
  if (race === 'ork') total *= 1 + (1 - f.hp / f.maxHp) * 0.5;
  if (race === 'sombras') total *= 0.7;
  if (race === 'demonio') { total *= 1.35; f.hp = Math.max(1, f.hp - f.maxHp * 0.08); }
  if (race === 'zumbi' && o.onGround) o.root = 80;
  const base = { name: 'Fúria', zone: 'high', kb: arm.kb || 2, hstun: 22, bstun: 12, dmg: 8, sup: group,
    unblockable: race === 'sombras', leech: race === 'zumbi' ? 0.25 : 0 };
  const grounded = style === 'brigao' || style === 'samurai';   // these two do not come from above
  let last = 0;
  for (let k = 0; k < count; k++) {
    const move = Object.assign({}, base), end = k === count - 1, b = tech.blow(k, arm);
    if (end) {                                   // the element and the finish come with the last one
      Object.assign(move, { fx: el, dmg: 14, refund: race === 'humano' ? 35 : 0 });
      if (arm.launch) move.launch = arm.launch;
      if (el === 'gelo') move.freeze = 45;
    }
    if (style === 'brigao') move.kb = end ? 9 : 7;
    last = b.delay;
    const dives = style === 'ninja' || style === 'cavaleiro';
    spawnProj(m, i, f.x, f.y - 60, 0, arm.r || (style === 'monge' ? 40 : style === 'mistico' ? (end ? 56 : 30) : 20), 34, move, total / count, hue, b.kind, {
      delay: b.delay, sup: true, pierce: true, side: (arm.front || k % 2 === 0 ? 1 : -1) * f.facing,
      dive: dives && arm.rain ? 'rain' : dives && race === 'dragao' ? 'dive' : null,
      homing: race === 'elfo' || (grounded && race === 'dragao'), arrow: arm.rain, k, end, lead: style === 'brigao' ? end : k === 0 });
  }
  if (race === 'anao') f.stone = last + 20;
  if (race === 'ciborgue') for (let k = 0; k < 2; k++) {
    last += 8;
    spawnProj(m, i, f.x, f.y - 70, 0, 12, 60, Object.assign({}, base), o.maxHp * 0.035, hue, 'flecha', { delay: last, sup: true, pierce: true, side: f.facing, shot: true, el });
  }
  castState(f, last + 12);
  f.atk.sup = style;
  m.events.push({ type: 'super', by: i, name: superName(f.hero), x: f.x, y: f.y - FIGHTER_H * 0.5, syn: f.hero.syn });
}

/* While a blow is still waiting: the brawler keeps charging at the rival. */
function chargeShadow(m, p) {
  if (p.kind !== 'rush' || !p.lead) return;
  const f = m.fighters[p.owner], d = m.fighters[1 - p.owner];
  if (gap(f, d) > 74) { f.facing = toward(f, d); f.x = inStage(f.x + f.facing * Math.min(13, gap(f, d) - 74)); }
}

/* A blow picks its path only as it leaves, so it can still be avoided. */
function aimShadow(m, p) {
  const f = m.fighters[p.owner], d = m.fighters[1 - p.owner];
  p.y = d.y - 60;
  if (p.shot) { p.x = f.x + p.side * 30; p.y = f.y - 70; p.vx = p.side * 15; return; }
  if (p.dive) {                                  // from above, at an angle
    const steep = p.dive === 'rain' ? 9 : 11;
    p.x = d.x - p.side * steep * 13; p.y = d.y - 60 - 13 * 12; p.vx = p.side * steep; p.vy = 12;
    return;
  }
  if (p.kind === 'palm') { p.x = d.x; p.y = GROUND - 250; p.vx = 0.01; p.vy = 15; }
  else if (p.kind === 'eclipse') {
    p.x = d.x + (p.end ? 0 : (p.k % 3 - 1) * 55); p.y = GROUND - 310; p.vx = 0.01; p.vy = 14;
  } else if (p.kind === 'rush') {                // only lands if the charge arrived
    if (gap(f, d) > 150) { p.dead = true; return; }
    p.x = d.x; p.vx = f.facing * 0.01; p.life = 4;
  } else if (p.kind === 'slash') {
    if (p.lead) {                                // the step through to the other side
      const way = toward(f, d);
      f.x = inStage(d.x + way * 120); f.facing = -way;
      fxEvent(m, 'void', elementOf(f.hero).key, f.x, f.y - 60);
    }
    p.x = d.x; p.vx = 0.01; p.life = 9;
    if (!p.homing) p.y = GROUND - 60;            // a cut along the ground: jumping clears it
  } else if (p.kind === 'army') {
    const way = toward(f, d);
    p.x = f.x - way * 40; p.y = GROUND - 55; p.vx = way * 10; p.life = 110;
  } else { p.x = clamp(d.x - p.side * 220, -40, STAGE_W + 40); p.vx = p.side * 14; }
}
