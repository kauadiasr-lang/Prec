/* ============================================================
   entities.js — Entity base, Player (combat state machine),
   Enemy archetypes + AI, Boss (multi-phase), Projectiles.
   ============================================================ */
'use strict';

const GRAVITY = 1900;

/* =================== Entity base =================== */
class Entity {
  constructor(game, x, y, w, h) {
    this.game = game;
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.vx = 0; this.vy = 0;
    this.facing = 1;
    this.grounded = false;
    this.hp = 100; this.maxHp = 100;
    this.dead = false;
    this.iframes = 0;
    this.statuses = {};           // status id -> remaining seconds
    this.poise = 50; this.maxPoise = 50;
    this.staggerT = 0;            // >0 => staggered
    this.hitstunT = 0;
    this.kbImmune = false;
    this.flash = 0;               // white hit flash
    this.noGravity = false;
    this.elemAuraT = 0;
    this._dotAcc = 0;
  }
  feet() { return this.y + this.h / 2; }
  isFrozen() { return (this.statuses.freeze > 0) || (this.statuses.stun > 0); }
  isStaggered() { return this.staggerT > 0; }

  applyStatus(id, mult = 1) {
    const def = STATUS_DEFS[id];
    if (!def || this.dead) return;
    this.statuses[id] = Math.max(this.statuses[id] || 0, def.dur * mult);
    if (def.frozen) { this.vx = 0; }
    this.game.ftext.add(this.x, this.y - this.h / 2 - 14, def.icon + ' ' + def.name, { color: def.color, size: 13, life: 0.8 });
  }
  statusMoveMult() {
    let m = 1;
    for (const id in this.statuses) {
      if (this.statuses[id] > 0 && STATUS_DEFS[id].slowMove) m *= (1 - STATUS_DEFS[id].slowMove);
    }
    return m;
  }
  statusDmgTakenMult() {
    let m = 1;
    for (const id in this.statuses) {
      if (this.statuses[id] > 0) {
        const d = STATUS_DEFS[id];
        if (d.dmgTakenMult) m *= d.dmgTakenMult;
        if (d.shockVuln) m *= d.shockVuln;
      }
    }
    return m;
  }
  statusDmgDealtMult() {
    let m = 1;
    for (const id in this.statuses) {
      if (this.statuses[id] > 0 && STATUS_DEFS[id].dmgDealtMult) m *= STATUS_DEFS[id].dmgDealtMult;
    }
    return m;
  }
  updateStatuses(dt) {
    for (const id in this.statuses) {
      if (this.statuses[id] <= 0) continue;
      this.statuses[id] -= dt;
      const def = STATUS_DEFS[id];
      if (def.dot) {
        this._dotAcc += def.dot * this.maxHp * dt;
        if (this._dotAcc >= 1) {
          const d = Math.floor(this._dotAcc);
          this._dotAcc -= d;
          this.hp -= d;
          if (Math.random() < 0.25) this.game.ftext.add(this.x, this.y - this.h / 2, '-' + d, { color: def.color, size: 12, life: 0.6 });
          if (id === 'burn' && Math.random() < 0.3) this.game.particles.fire(this.x, this.y, 1);
          if (id === 'poisoned' && Math.random() < 0.2) this.game.particles.smoke(this.x, this.y - 10, 1, 'rgba(120,190,50,0.4)');
          if (id === 'bleed' && Math.random() < 0.2) this.game.particles.sparks(this.x, this.y, '#ff2244', 2, 120, { grav: 800 });
          if (this.hp <= 0 && !this.dead) this.die(null);
        }
      }
      if (id === 'freeze' && Math.random() < 0.1) this.game.particles.shards(this.x, this.y, '#b0eaff', 1);
    }
  }
  physics(dt, arena) {
    if (!this.noGravity) this.vy += GRAVITY * (arena.gravMult || 1) * dt;
    this.vy = clamp(this.vy, -2000, 1600);
    this.x += this.vx * dt;
    const prevFeet = this.feet() - this.vy * dt;
    this.y += this.vy * dt;
    this.grounded = false;
    // arena bounds
    this.x = clamp(this.x, this.w / 2 + 8, arena.w - this.w / 2 - 8);
    // main ground
    if (this.feet() >= arena.groundY && this.vy >= 0) {
      this.y = arena.groundY - this.h / 2;
      if (this.vy > 500) { this.game.particles.dust(this.x, arena.groundY, 0, 4); if (this === this.game.player) AudioSys.land(); }
      this.vy = 0; this.grounded = true;
    }
    // one-way platforms
    if (!this.noGravity && this.vy >= 0 && !this.dropThrough) {
      for (const p of arena.platforms) {
        if (this.x > p.x - 6 && this.x < p.x + p.w + 6 && prevFeet <= p.y + 6 && this.feet() >= p.y && this.feet() <= p.y + 26) {
          this.y = p.y - this.h / 2;
          this.vy = 0; this.grounded = true;
          break;
        }
      }
    }
  }
  drawShadow(ctx, arena) {
    // dynamic shadow: shrinks with height above the surface beneath
    let gy = arena.groundY;
    for (const p of arena.platforms) {
      if (this.x > p.x && this.x < p.x + p.w && p.y >= this.feet() - 4) { gy = Math.min(gy, p.y); }
    }
    const hgt = clamp(1 - (gy - this.feet()) / 300, 0.25, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.32 * hgt})`;
    ctx.beginPath();
    ctx.ellipse(this.x, gy + 3, this.w * 0.75 * hgt, 5 * hgt, 0, 0, TAU);
    ctx.fill();
  }
  drawStatusIcons(ctx) {
    let i = 0;
    for (const id in this.statuses) {
      if (this.statuses[id] > 0) {
        ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.globalAlpha = 0.9;
        ctx.fillText(STATUS_DEFS[id].icon, this.x - 20 + i * 14, this.y - this.h / 2 - 20);
        i++;
      }
    }
    ctx.globalAlpha = 1;
  }
  die() { this.dead = true; }
}

/* =================== Damage resolution =================== */
/* Shared elemental-reaction + on-hit logic. Returns final damage. */
function resolveHit(target, hit) {
  const g = target.game;
  let dmg = hit.amount;
  const elem = hit.element;
  const heavyish = hit.tags && (hit.tags.heavy || hit.tags.charged);

  if (elem) {
    // elemental reaction against an existing mark
    for (const mark in REACTIONS) {
      if (target.statuses[mark] > 0 && REACTIONS[mark][elem]) {
        const rx = REACTIONS[mark][elem];
        dmg = Math.round(dmg * rx.mult);
        target.statuses[mark] = 0;
        g.ftext.add(target.x, target.y - target.h / 2 - 30, rx.name + '!', { color: rx.color, size: 19, crit: true, life: 1.1 });
        g.particles.explosion(target.x, target.y, rx.color, '#ffffff', 22, 300);
        g.camera.shake(7, 0.25);
        AudioSys.elementSfx(elem);
        if (rx.status) target.applyStatus(rx.status);
        if (rx.aoe > 0 && !target.isPlayer) {
          // splash to nearby enemies
          for (const e of g.enemies) {
            if (e !== target && !e.dead && dist(e.x, e.y, target.x, target.y) < rx.aoe) {
              e.takeDamage({ amount: Math.round(dmg * 0.45), element: null, kbx: sign(e.x - target.x) * 200, kby: -120, from: hit.from, tags: { reaction: true } });
            }
          }
        }
        break;
      }
    }
    // leave an elemental mark for future reactions
    const markId = ELEMENT_MARK[elem];
    if (markId && Math.random() < (hit.markChance !== undefined ? hit.markChance : 0.65)) target.applyStatus(markId);
  }
  // shatter: heavy hit on a frozen target
  if (target.statuses.freeze > 0 && heavyish) {
    dmg = Math.round(dmg * 1.9);
    target.statuses.freeze = 0;
    g.ftext.add(target.x, target.y - target.h / 2 - 30, 'SHATTER!', { color: '#b0eaff', size: 19, crit: true });
    g.particles.shards(target.x, target.y, '#b0eaff', 16);
    AudioSys.elementSfx('ice');
  }
  dmg = Math.round(dmg * target.statusDmgTakenMult());
  return Math.max(1, dmg);
}

/* =================== Player =================== */
class Player extends Entity {
  constructor(game, x, y) {
    super(game, x, y, 26, 56);
    this.isPlayer = true;
    this.maxHp = 100; this.hp = 100;
    this.maxStamina = 100; this.stamina = 100;
    this.maxMana = 50; this.mana = 50;
    this.level = 1; this.xp = 0;
    this.skillPoints = 0;
    this.ultGauge = 0;
    // state machine
    this.state = 'idle';
    this.stateT = 0;
    this.attack = null;          // active attack descriptor
    this.comboIndex = 0;
    this.chainWindow = 0;
    this.buffered = null;
    this.chargeT = 0;
    this.blocking = false; this.blockT = 0;
    this.counterWindow = 0;
    this.dashCd = 0; this.rollCd = 0; this.skillCd = 0;
    this.ultT = 0;               // ultimate active timer
    this.staminaDelay = 0;
    this.jumpBuffer = 0; this.coyote = 0;
    this.jumpsLeft = 1;
    this.swingId = 0;
    this.hitThisSwing = new Set();
    this.trail = [];             // weapon trail points
    this.afterimages = [];
    this.runTime = 0;
    this.dropThrough = false;
    // equipment
    this.equip = { weapon: null, helmet: null, chest: null, gloves: null, boots: null, cape: null, belt: null, shoulders: null, ring1: null, ring2: null, amulet: null, artifact: null };
    this.inventory = [];
    this.stats = {};
    this.skills = {};            // owned skill-tree nodes
    this.recalcStats();
  }

  weapon() { return this.equip.weapon; }
  weaponCls() { return WEAPON_CLASSES[this.weapon() ? this.weapon().cls : 'sword']; }

  /* ---- aggregate equipment + skills + meta into derived stats ---- */
  recalcStats() {
    const s = {
      dmgMult: 1, atkSpeed: 1, crit: 0, critDmg: 0, def: 0, weight: 0,
      moveMult: 1, maxHpMult: 1, resists: {}, allRes: 0,
      manaRegen: 1, stamRegen: 1, xpMult: 1, luck: 0, soulMult: 1,
      perfectWindow: 0.16, dashSpeedMult: 1, dashRefund: false,
      rollIframes: 0.30, elemPower: 1, lifesteal: 0, thorns: 0, hpRegen: 0,
      blockCost: 1, staggerRes: 1, kbImmune: false, critChain: false,
      igniteChance: 0, burnBonus: 0, sets: {},
      passives: {},
    };
    const addPassive = (p) => { if (p) s.passives[p.id] = (s.passives[p.id] || 0) + p.v; };
    for (const k in this.equip) {
      const it = this.equip[k];
      if (!it) continue;
      const durMult = it.durability <= 0 ? 0.5 : 1;
      if (it.kind === 'armor') {
        s.def += it.def * durMult;
        s.weight += it.weight;
        if (it.resist) s.resists[it.resist.elem] = (s.resists[it.resist.elem] || 0) + it.resist.v;
        addPassive(it.passive);
      } else if (it.kind === 'weapon') {
        s.weight += it.weight;
        addPassive(it.passive);
      }
    }
    // set bonuses
    const counts = computeSetCounts(this.equip);
    s.sets = counts;
    for (const set in counts) {
      const n = counts[set];
      if (set === 'dragon') { if (n >= 2) { s.burnBonus += 0.15; } if (n >= 4) { s.critDmg += 0.4; s.igniteChance += 0.25; } }
      if (set === 'knight') { if (n >= 2) { s.def *= 1.2; } if (n >= 4) { s.perfectWindow *= 1.8; } }
      if (set === 'assassin') { if (n >= 2) { s.crit += 0.10; } if (n >= 4) { s.dashSpeedMult += 0.25; s.dashRefund = true; } }
      if (set === 'mage') { if (n >= 2) { s.manaRegen += 0.5; } if (n >= 4) { s.elemPower += 0.35; } }
      if (set === 'titan') { if (n >= 2) { s.maxHpMult += 0.15; } if (n >= 4) { s.kbImmune = true; } }
      if (set === 'storm') { if (n >= 2) { s.atkSpeed += 0.12; } if (n >= 4) { s.critChain = true; } }
    }
    // armor / weapon passives
    const P = s.passives;
    if (P.tough) s.maxHpMult += P.tough;
    if (P.stamregen) s.stamRegen += P.stamregen;
    if (P.manaregen) s.manaRegen += P.manaregen;
    if (P.dodgemaster) s.rollIframes *= 1 + P.dodgemaster;
    if (P.ironwill) s.staggerRes += P.ironwill;
    if (P.luck) s.luck += P.luck;
    if (P.sturdyblock) s.blockCost *= 1 - Math.min(0.8, P.sturdyblock);
    if (P.swiftboots) s.moveMult += P.swiftboots;
    if (P.xpboost) s.xpMult += P.xpboost;
    if (P.elemward) s.allRes += P.elemward;
    if (P.thorns) s.thorns += P.thorns;
    if (P.regen) s.hpRegen += P.regen;
    if (P.lifesteal) s.lifesteal += P.lifesteal;
    if (P.swift) s.atkSpeed += P.swift;
    if (P.brutal) s.critDmg += P.brutal;
    // skill tree
    const K = this.skills;
    if (K.pow1) s.dmgMult += 0.10;
    if (K.pow2) s.critDmg += 0.35;
    if (K.pow4) s.dmgMult += 0.15;
    if (K.agi1) s.moveMult += 0.10;
    if (K.agi3) s.perfectWindow *= 1.4;
    if (K.agi4) s.rollIframes *= 1.35;
    if (K.arc1) s.manaRegen += 0.5;
    if (K.arc2) s.elemPower += 0.25;
    // permanent soul-forge upgrades
    const m = this.game.meta.upgrades;
    s.dmgMult += (m.might || 0) * 0.06;
    s.maxHpMult += (m.vitality || 0) * 0.08;
    s.luck += (m.fortune || 0) * 0.12;
    s.soulMult += (m.greed || 0) * 0.15;
    s.stamRegen += (m.endurance || 0) * 0.10;
    // weight penalty on movement
    s.moveMult *= clamp(1 - Math.max(0, s.weight - 12) * 0.011, 0.66, 1.15);
    // max HP (keeps current HP proportional-ish: only grows with new max)
    const prevMax = this.maxHp;
    this.maxHp = Math.round((100 + (this.level - 1) * 9) * s.maxHpMult);
    if (this.maxHp > prevMax) this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMax));
    this.hp = clamp(this.hp, 0, this.maxHp);
    this.maxStamina = 100 + (this.level - 1) * 4 + (K.agi2 ? 25 : 0);
    this.maxMana = 50 + (this.level - 1) * 4 + (K.arc1 ? 20 : 0);
    this.stamina = clamp(this.stamina, 0, this.maxStamina);
    this.mana = clamp(this.mana, 0, this.maxMana);
    this.kbImmune = s.kbImmune;
    this.stats = s;
  }

  gainXp(amt) {
    amt = Math.round(amt * this.stats.xpMult);
    this.xp += amt;
    let next = this.xpNext();
    while (this.xp >= next) {
      this.xp -= next;
      this.level++;
      this.skillPoints++;
      this.recalcStats();
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.35));
      this.game.ftext.add(this.x, this.y - 60, 'LEVEL UP!', { color: '#c77dff', size: 22, crit: true, life: 1.4 });
      this.game.particles.ring(this.x, this.y, '#c77dff', 1.6);
      this.game.particles.sparks(this.x, this.y, '#c77dff', 24, 380, { grav: 100 });
      AudioSys.levelUp();
      next = this.xpNext();
    }
  }
  xpNext() { return Math.round(40 * Math.pow(this.level, 1.35)); }

  spendStamina(v) {
    this.stamina = Math.max(0, this.stamina - v);
    this.staminaDelay = 0.6;
  }

  /* ---------- main update ---------- */
  update(dt, input) {
    const g = this.game;
    this.stateT += dt;
    this.iframes = Math.max(0, this.iframes - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.rollCd = Math.max(0, this.rollCd - dt);
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.counterWindow = Math.max(0, this.counterWindow - dt);
    this.chainWindow = Math.max(0, this.chainWindow - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.staminaDelay = Math.max(0, this.staminaDelay - dt);
    this.hitstunT = Math.max(0, this.hitstunT - dt);
    this.ultT = Math.max(0, this.ultT - dt);
    this.updateStatuses(dt);
    if (this.hp <= 0 && !this.dead) { this.die(); return; }
    if (this.dead) return;

    // regen
    if (this.staminaDelay <= 0 && !this.blocking) this.stamina = Math.min(this.maxStamina, this.stamina + 24 * this.stats.stamRegen * dt);
    const silenced = this.statuses.silence > 0;
    this.mana = Math.min(this.maxMana, this.mana + 3 * this.stats.manaRegen * dt * (silenced ? 0 : 1));
    if (this.stats.hpRegen) this.hp = Math.min(this.maxHp, this.hp + this.stats.hpRegen * dt);

    if (this.grounded) { this.coyote = 0.1; this.jumpsLeft = this.skills.agi2 ? 2 : 1; }
    else this.coyote = Math.max(0, this.coyote - dt);

    // afterimages during dash / ultimate (motion blur)
    if ((this.state === 'dash' || this.ultT > 0) && Math.random() < 0.6) {
      this.afterimages.push({ x: this.x, y: this.y, facing: this.facing, t: 0.25 });
    }
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].t -= dt;
      if (this.afterimages[i].t <= 0) this.afterimages.splice(i, 1);
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].t -= dt * 3.5;
      if (this.trail[i].t <= 0) this.trail.splice(i, 1);
    }

    if (this.isFrozen()) { this.vx = 0; this.physics(dt, g.arena); return; }
    if (this.hitstunT > 0) { this.physics(dt, g.arena); return; }

    const left = input.isDown('KeyA', 'ArrowLeft');
    const right = input.isDown('KeyD', 'ArrowRight');
    const up = input.isDown('KeyW', 'ArrowUp');
    const down = input.isDown('KeyS', 'ArrowDown');
    const moveDir = (right ? 1 : 0) - (left ? 1 : 0);
    if (input.wasPressed('KeyW', 'Space', 'ArrowUp')) this.jumpBuffer = 0.12;

    const busy = ['attack', 'charge', 'roll', 'dash', 'slam', 'execute'].includes(this.state);

    /* ----- movement ----- */
    const maxSpd = 330 * this.stats.moveMult * this.statusMoveMult() * (this.blocking ? 0.35 : 1);
    if (!busy) {
      if (moveDir !== 0) {
        this.vx = lerp(this.vx, moveDir * maxSpd, 1 - Math.pow(0.0001, dt));
        if (!this.blocking) this.facing = moveDir;
        this.runTime += dt;
        if (this.grounded && Math.random() < dt * 6) g.particles.dust(this.x - this.facing * 8, this.feet(), -this.facing, 1);
      } else {
        this.vx = lerp(this.vx, 0, 1 - Math.pow(0.000001, dt));
        this.runTime = 0;
      }
      // jump (coyote time + optional double jump)
      if (this.jumpBuffer > 0 && (this.coyote > 0 || this.jumpsLeft > 0)) {
        if (this.coyote <= 0) this.jumpsLeft--;
        this.jumpBuffer = 0; this.coyote = 0;
        this.vy = -720;
        this.grounded = false;
        AudioSys.jump();
        g.particles.dust(this.x, this.feet(), 0, 5);
        if (this.state !== 'jump') { this.state = 'jump'; this.stateT = 0; }
      }
      if (this.grounded && this.state === 'jump') this.state = 'idle';
    } else if (this.state === 'attack') {
      // decay lunge momentum so attacks don't slide the player across the arena
      this.vx *= Math.pow(0.04, dt);
    }

    /* ----- blocking ----- */
    const wantBlock = input.isDown('KeyI') && this.grounded && !busy && this.stamina > 5;
    if (wantBlock && !this.blocking) { this.blocking = true; this.blockT = 0; }
    if (!wantBlock) this.blocking = false;
    if (this.blocking) this.blockT += dt;

    /* ----- state timers / phase transitions ----- */
    if (this.state === 'attack' && this.attack) {
      this.updateAttack(dt);
    } else if (this.state === 'charge') {
      this.chargeT += dt;
      this.vx *= Math.pow(0.001, dt);
      if (this.chargeT > 0.2 && Math.random() < dt * 14) {
        const w = this.weapon();
        const col = w && w.element ? ELEMENTS[w.element].color : '#ffce54';
        g.particles.sparks(this.x + this.facing * 20, this.y, col, 1, 140, { grav: -100 });
        if ((this.chargeT % 0.2) < dt * 2) AudioSys.charge(Math.min(1, this.chargeT / 1.2));
      }
      if (!input.isDown('KeyK')) {
        const t = clamp(this.chargeT, 0, 1.2);
        if (t < 0.3) this.startAttack('heavy');
        else this.startAttack('charged', 1.4 + t * 1.4);
      }
    } else if (this.state === 'dash') {
      if (this.stateT > 0.18) { this.state = this.grounded ? 'idle' : 'jump'; }
    } else if (this.state === 'roll') {
      if (this.stateT > 0.42) { this.state = this.grounded ? 'idle' : 'jump'; }
    } else if (this.state === 'slam') {
      this.vy = 1500; this.vx *= 0.9;
      if (this.grounded) this.finishSlam();
    } else if (this.state === 'execute') {
      if (this.stateT > 0.55) this.state = 'idle';
    }

    /* ----- action inputs ----- */
    const canAct = !busy || (this.state === 'attack' && this.attack && this.attack.phase === 'recover');

    if (input.wasPressed('ShiftLeft', 'ShiftRight') && this.dashCd <= 0 && this.stamina >= 12 && this.state !== 'roll') {
      // dash (cancels attacks)
      this.spendStamina(this.stats.dashRefund ? 6 : 12);
      this.state = 'dash'; this.stateT = 0;
      this.attack = null; this.blocking = false;
      const dir = moveDir !== 0 ? moveDir : this.facing;
      this.facing = dir;
      this.vx = dir * 860 * this.stats.dashSpeedMult;
      this.vy = Math.min(this.vy, 0);
      this.iframes = Math.max(this.iframes, 0.15);
      this.dashCd = this.skills.agi3 ? 0.42 : 0.6;
      AudioSys.dash();
      g.particles.dust(this.x, this.feet(), -dir, 6);
    }
    else if (input.wasPressed('KeyL') && this.rollCd <= 0 && this.grounded && this.stamina >= 15 && !busy) {
      // dodge roll
      this.spendStamina(15);
      this.state = 'roll'; this.stateT = 0;
      this.blocking = false;
      const dir = moveDir !== 0 ? moveDir : this.facing;
      this.facing = dir;
      this.vx = dir * 520;
      this.iframes = Math.max(this.iframes, this.stats.rollIframes);
      this.rollCd = 1.0;
      AudioSys.roll();
      g.particles.dust(this.x, this.feet(), -dir, 8);
    }
    else if (input.wasPressed('KeyJ')) {
      // light attack / counter / running / air
      if (this.counterWindow > 0 && canAct) {
        this.startAttack('counter');
      } else if (canAct && this.stamina >= 8) {
        if (!this.grounded) this.startAttack('air');
        else if (this.runTime > 0.35 && Math.abs(this.vx) > maxSpd * 0.7) this.startAttack('running');
        else this.startAttack('light');
      } else if (this.state === 'attack') {
        this.buffered = 'light';
      }
    }
    else if (input.wasPressed('KeyK')) {
      // heavy / charge / launcher / air heavy / ground slam
      if (canAct && this.stamina >= 16) {
        if (!this.grounded) {
          if (down) { this.state = 'slam'; this.stateT = 0; this.attack = null; AudioSys.swing(0.6); }
          else this.startAttack('airheavy');
        } else if (up) {
          this.startAttack('launcher');
        } else {
          this.state = 'charge'; this.stateT = 0; this.chargeT = 0; this.attack = null;
        }
      } else if (this.state === 'attack') {
        this.buffered = 'heavy';
      }
    }
    else if (input.wasPressed('KeyE')) {
      // elemental skill
      if (this.skillCd <= 0 && this.mana >= 20 && !silenced) this.castSkill();
    }
    else if (input.wasPressed('KeyR') && this.ultGauge >= 100 && !silenced) {
      this.castUltimate();
    }
    else if (input.wasPressed('KeyF')) {
      this.tryExecute();
    }

    // drop through one-way platforms
    if (down && this.grounded && this.feet() < g.arena.groundY - 4 && input.wasPressed('KeyS', 'ArrowDown')) {
      this.y += 8; this.vy = 100; this.grounded = false; this.dropThrough = true;
      setTimeout(() => { this.dropThrough = false; }, 260);
    }

    this.physics(dt, g.arena);
    this.flash = Math.max(0, this.flash - dt * 6);
  }

  /* ---------- attacks ---------- */
  startAttack(kind, chargeMult = 1) {
    const w = this.weapon();
    const cls = this.weaponCls();
    const spd = (w ? w.speed : 1) * this.stats.atkSpeed;
    const base = {
      light:    { dur: 0.42, dmg: 1.0, poise: 12, kb: 190, cost: 8,  arcMult: 1 },
      running:  { dur: 0.40, dmg: 1.35, poise: 16, kb: 320, cost: 10, arcMult: 1.1, lunge: 420 },
      heavy:    { dur: 0.62, dmg: 2.1, poise: 34, kb: 420, cost: 16, arcMult: 1.25, heavy: true },
      charged:  { dur: 0.66, dmg: 2.1, poise: 60, kb: 640, cost: 16, arcMult: 1.45, heavy: true, charged: true },
      launcher: { dur: 0.55, dmg: 1.5, poise: 40, kb: 120, cost: 15, arcMult: 1.1, heavy: true, launch: -760 },
      air:      { dur: 0.36, dmg: 1.0, poise: 12, kb: 160, cost: 8,  arcMult: 1.1, air: true },
      airheavy: { dur: 0.5,  dmg: 1.8, poise: 26, kb: 300, cost: 14, arcMult: 1.3, air: true, heavy: true, spike: 500 },
      counter:  { dur: 0.4,  dmg: 2.6, poise: 55, kb: 520, cost: 0,  arcMult: 1.3, counter: true, lunge: 520 },
    }[kind];
    if (!base) return;
    this.spendStamina(base.cost);
    // chain progression for light attacks
    if (kind === 'light') {
      if (this.chainWindow > 0) this.comboIndex = (this.comboIndex + 1) % cls.combo.length;
      else this.comboIndex = 0;
    } else if (kind !== 'air') this.comboIndex = 0;
    const chainStep = kind === 'light' ? this.comboIndex : 0;
    const isFinisher = kind === 'light' && chainStep === cls.combo.length - 1;
    const dur = base.dur / Math.max(0.4, spd);
    this.state = 'attack'; this.stateT = 0;
    this.blocking = false;
    this.swingId++;
    this.hitThisSwing.clear();
    if (base.lunge) this.vx = this.facing * base.lunge;
    if (kind === 'counter') { this.counterWindow = 0; this.iframes = Math.max(this.iframes, 0.25); AudioSys.parryCounter(); }
    this.attack = {
      kind, phase: 'windup', t: 0,
      windup: dur * 0.32, active: dur * 0.26, recover: dur * 0.42,
      dmgMult: base.dmg * chargeMult * (1 + chainStep * 0.12) * (isFinisher ? 1.5 : 1),
      poise: base.poise * (isFinisher ? 1.6 : 1),
      kb: base.kb * (isFinisher ? 1.5 : 1),
      launch: base.launch || 0,
      spike: base.spike || 0,
      arcMult: base.arcMult,
      tags: { heavy: !!base.heavy, charged: !!base.charged, counter: !!base.counter, finisher: isFinisher, air: !!base.air },
      swungSfx: false,
    };
    if (kind === 'charged') { AudioSys.chargeRelease(); this.game.camera.shake(3, 0.1); }
  }

  updateAttack(dt) {
    const a = this.attack;
    const cls = this.weaponCls();
    a.t += dt;
    // phases
    if (a.phase === 'windup' && a.t >= a.windup) {
      a.phase = 'active'; a.t = 0;
      if (!a.swungSfx) { a.swungSfx = true; AudioSys.swing(a.tags.heavy ? 0.6 : 1 + this.comboIndex * 0.08); }
      if (cls.ranged) this.fireProjectile(a);
    } else if (a.phase === 'active' && a.t >= a.active) {
      a.phase = 'recover'; a.t = 0;
      this.chainWindow = 0.55;
    } else if (a.phase === 'recover') {
      // buffered chain input
      if (this.buffered && a.t > a.recover * 0.4) {
        const b = this.buffered; this.buffered = null;
        if (b === 'light' && this.stamina >= 8) { this.startAttack(this.grounded ? 'light' : 'air'); return; }
        if (b === 'heavy' && this.stamina >= 16 && this.grounded) { this.state = 'charge'; this.stateT = 0; this.chargeT = 0; this.attack = null; return; }
      }
      if (a.t >= a.recover) {
        this.state = this.grounded ? 'idle' : 'jump';
        this.attack = null;
        return;
      }
    }
    // melee hit detection during the active phase
    if (a.phase === 'active' && !cls.ranged) {
      const w = this.weapon();
      const range = cls.range * a.arcMult;
      const cx = this.x + this.facing * range * 0.45;
      const cy = this.y - (a.tags.air ? 4 : 6);
      // weapon trail sample
      const prog = a.t / a.active;
      const ang = (this.facing === 1 ? -1.4 + prog * 2.2 : Math.PI + 1.4 - prog * 2.2) * (a.tags.heavy ? 1.15 : 1);
      const tipX = this.x + Math.cos(ang) * range;
      const tipY = this.y - 8 + Math.sin(ang) * range * 0.8;
      const col = w && w.element ? ELEMENTS[w.element].color : (a.tags.heavy ? '#ffce54' : '#cfd6ff');
      this.trail.push({ x: tipX, y: tipY, bx: this.x, by: this.y - 8, t: 1, color: col });
      for (const e of this.game.enemies) {
        if (e.dead || this.hitThisSwing.has(e)) continue;
        const withinX = Math.abs(e.x - cx) < range * 0.62 + e.w / 2;
        const withinY = Math.abs(e.y - cy) < 60 + e.h / 2;
        const inFront = sign(e.x - this.x) === this.facing || Math.abs(e.x - this.x) < 30;
        if (withinX && withinY && inFront) {
          this.hitThisSwing.add(e);
          this.dealHit(e, a);
        }
      }
    }
  }

  fireProjectile(a) {
    const w = this.weapon();
    const cls = this.weaponCls();
    const dmg = this.computeDamage(a).amount;
    const n = a.tags.charged ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const spread = n > 1 ? (i - (n - 1) / 2) * 0.12 : 0;
      this.game.spawnProjectile({
        x: this.x + this.facing * 24, y: this.y - 10,
        vx: Math.cos(spread) * cls.projSpeed * this.facing, vy: Math.sin(spread) * cls.projSpeed,
        dmg, element: w ? w.element : null, friendly: true,
        size: a.tags.heavy ? 8 : 5, pierce: a.tags.charged || a.tags.heavy,
        color: w && w.element ? ELEMENTS[w.element].color : '#ffe9a8',
        magic: !!cls.magic, attack: a,
      });
    }
    AudioSys.swing(1.4);
  }

  computeDamage(a) {
    const w = this.weapon();
    const base = w ? w.dmg : 6;
    const critChance = (w ? w.crit : 0.05) + this.stats.crit;
    const crit = Math.random() < critChance;
    const critMult = crit ? ((w ? w.critDmg : 1.5) + this.stats.critDmg) : 1;
    let mult = a.dmgMult * this.stats.dmgMult * this.statusDmgDealtMult();
    const P = this.stats.passives;
    if (P.berserk && this.hp < this.maxHp * 0.35) mult *= 1 + P.berserk;
    if (P.comboking) mult *= 1 + Math.min(0.45, P.comboking * this.game.combo.count);
    if (this.ultT > 0) mult *= 1.5;
    let elem = w ? w.element : null;
    if (!elem && this.stats.igniteChance > 0 && Math.random() < this.stats.igniteChance) elem = 'fire';
    let amount = Math.round(base * mult * critMult * (0.92 + Math.random() * 0.16));
    if (elem === 'fire') amount = Math.round(amount * (1 + this.stats.burnBonus));
    if (elem) amount = Math.round(amount * this.stats.elemPower);
    return { amount: Math.max(1, amount), crit, element: elem };
  }

  dealHit(e, a, projDmg = null) {
    const g = this.game;
    const d = projDmg || this.computeDamage(a);
    const P = this.stats.passives;
    if (P.executioner && e.isStaggered()) d.amount = Math.round(d.amount * (1 + P.executioner));
    const hit = {
      amount: d.amount, element: d.element, crit: d.crit,
      kbx: this.facing * a.kb, kby: a.launch ? a.launch : (a.spike ? a.spike : -120),
      poise: a.poise, from: this, tags: a.tags,
    };
    e.takeDamage(hit);
    // on-hit passives
    const ls = (this.stats.lifesteal || 0);
    if (ls > 0) this.hp = Math.min(this.maxHp, this.hp + d.amount * ls);
    if (P.staminaflow) this.stamina = Math.min(this.maxStamina, this.stamina + P.staminaflow);
    if (P.manathirst) this.mana = Math.min(this.maxMana, this.mana + P.manathirst);
    if (P.bleedcrit && d.crit) e.applyStatus('bleed');
    if (P.frostnova && a.tags.heavy) e.applyStatus('chill');
    if ((P.chainlight && Math.random() < P.chainlight) || (this.stats.critChain && d.crit)) {
      this.chainLightning(e, Math.round(d.amount * 0.5));
    }
    if (this.stats.burnBonus > 0 && Math.random() < 0.3) e.applyStatus('burn');
    // feedback
    this.ultGauge = Math.min(100, this.ultGauge + (d.crit ? 3 : 2));
    g.comboHit(d.amount);
    g.onPlayerHitLanded(e, d, a);
  }

  chainLightning(fromEnemy, dmg) {
    const g = this.game;
    let prev = fromEnemy;
    let hops = 0;
    for (const e of g.enemies) {
      if (hops >= 2) break;
      if (e === fromEnemy || e.dead) continue;
      if (dist(e.x, e.y, prev.x, prev.y) < 260) {
        g.particles.lightning(prev.x, prev.y - 20, e.x, e.y - 20, '#ffe66d');
        e.takeDamage({ amount: dmg, element: 'lightning', kbx: 0, kby: 0, poise: 5, from: this, tags: { skill: true } });
        prev = e; hops++;
      }
    }
    if (hops > 0) AudioSys.elementSfx('lightning');
  }

  finishSlam() {
    const g = this.game;
    this.state = 'idle'; this.stateT = 0;
    const w = this.weapon();
    g.camera.shake(12, 0.35);
    g.hitstop(0.06);
    AudioSys.heavyHit(); AudioSys.explosion();
    g.particles.ring(this.x, this.feet(), '#ffce54', 1.8);
    g.particles.dust(this.x, this.feet(), -1, 8);
    g.particles.dust(this.x, this.feet(), 1, 8);
    g.particles.sparks(this.x, this.feet() - 6, w && w.element ? ELEMENTS[w.element].color : '#ffce54', 18, 420, { grav: 500 });
    const a = { kind: 'slam', dmgMult: 2.4, poise: 50, kb: 300, launch: -300, arcMult: 1, tags: { heavy: true, slam: true } };
    for (const e of g.enemies) {
      if (e.dead) continue;
      const dx = Math.abs(e.x - this.x);
      if (dx < 170 && Math.abs(e.feet() - this.feet()) < 70) {
        const d = this.computeDamage(a);
        const hit = { amount: d.amount, element: d.element, crit: d.crit, kbx: sign(e.x - this.x) * 380, kby: -340, poise: 50, from: this, tags: a.tags };
        e.takeDamage(hit);
        g.comboHit(d.amount);
        g.onPlayerHitLanded(e, d, a);
      }
    }
  }

  castSkill() {
    const g = this.game;
    const w = this.weapon();
    const elem = (w && w.element) || 'fire';
    this.mana -= 20;
    this.skillCd = this.skills.arc3 ? 4 : 6;
    const E = ELEMENTS[elem];
    AudioSys.elementSfx(elem);
    g.particles.ring(this.x, this.y, E.color, 1.5);
    g.camera.shake(5, 0.2);
    const count = 7;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI / 2 + (i - (count - 1) / 2) * 0.28;
      g.spawnProjectile({
        x: this.x + this.facing * 14, y: this.y - 12,
        vx: Math.cos(ang) * 520 * this.facing,
        vy: Math.sin(ang) * 420,
        dmg: Math.round((w ? w.dmg : 8) * 0.9 * this.stats.elemPower * this.stats.dmgMult),
        element: elem, friendly: true, size: 6, color: E.color, magic: true, grav: 500,
        attack: { tags: { skill: true }, kb: 200, poise: 14 },
      });
    }
  }

  castUltimate() {
    const g = this.game;
    this.ultGauge = 0;
    this.ultT = 6;
    g.slowmo(0.35, 1.2);
    g.camera.doFlash('#ffffff', 0.7);
    g.camera.shake(14, 0.5);
    AudioSys.ultimate();
    g.announce('UNLEASHED', '#ffce54');
    const w = this.weapon();
    const col = w && w.element ? ELEMENTS[w.element].color : '#ffce54';
    g.particles.explosion(this.x, this.y, col, '#ffffff', 40, 500);
    g.particles.ring(this.x, this.y, col, 2.6);
    for (const e of g.enemies) {
      if (e.dead) continue;
      if (dist(e.x, e.y, this.x, this.y) < 420) {
        const dmg = Math.round((w ? w.dmg : 10) * 3.2 * this.stats.dmgMult * (this.skills.arc4 ? 1.5 : 1));
        e.takeDamage({ amount: dmg, element: w ? w.element : null, crit: true, kbx: sign(e.x - this.x) * 500, kby: -380, poise: 100, from: this, tags: { heavy: true, skill: true } });
        g.comboHit(dmg);
      }
    }
  }

  tryExecute() {
    const g = this.game;
    for (const e of g.enemies) {
      if (e.dead || !e.executable()) continue;
      if (Math.abs(e.x - this.x) < 90 && Math.abs(e.y - this.y) < 80) {
        this.state = 'execute'; this.stateT = 0;
        this.facing = sign(e.x - this.x) || this.facing;
        this.iframes = Math.max(this.iframes, 0.7);
        g.hitstop(0.22);
        g.slowmo(0.25, 0.7);
        g.zoomBoost = 1.2;
        setTimeout(() => { g.zoomBoost = 1; }, 600);
        g.camera.doFlash('#ff2244', 0.5);
        g.camera.shake(16, 0.4);
        AudioSys.execute();
        g.particles.explosion(e.x, e.y, '#ff2244', '#ffffff', 34, 420);
        g.ftext.add(e.x, e.y - e.h / 2 - 26, 'EXECUTED', { color: '#ff2244', size: 24, crit: true, life: 1.3 });
        e.hp = 0;
        e.executedBonus = true;
        e.die(this);
        return;
      }
    }
  }

  /* ---------- receiving damage ---------- */
  takeDamage(hit) {
    const g = this.game;
    if (this.dead || this.iframes > 0) return;
    // blocking (only from the side the player faces)
    if (this.blocking && hit.from && sign(hit.from.x - this.x) === this.facing) {
      if (this.blockT <= this.stats.perfectWindow) {
        // PERFECT BLOCK
        g.hitstop(0.09);
        g.camera.doFlash('#aef6ff', 0.35);
        g.camera.shake(4, 0.15);
        AudioSys.perfectBlock();
        g.particles.ring(this.x + this.facing * 24, this.y - 8, '#aef6ff', 1.2);
        g.particles.sparks(this.x + this.facing * 24, this.y - 8, '#ffffff', 14, 360, { grav: 200 });
        g.ftext.add(this.x, this.y - 50, 'PERFECT!', { color: '#aef6ff', size: 18, crit: true });
        this.counterWindow = 1.0;
        this.stamina = Math.min(this.maxStamina, this.stamina + 10);
        if (!hit.tags?.proj && hit.from.vx !== undefined) {
          hit.from.staggerT = Math.max(hit.from.staggerT || 0, 0.9);
          hit.from.vx = sign(hit.from.x - this.x) * 260;
        }
        g.onPerfectBlock();
        return;
      }
      // normal block (chips HP, costs stamina)
      const cost = 8 * this.stats.blockCost + hit.amount * 0.35 * this.stats.blockCost;
      if (this.stamina >= cost) {
        this.spendStamina(cost);
        AudioSys.block();
        g.particles.sparks(this.x + this.facing * 20, this.y - 6, '#cfd6ff', 6, 220, { grav: 300 });
        const chip = Math.max(0, Math.round(hit.amount * 0.12));
        if (chip > 0) { this.hp -= chip; g.ftext.add(this.x, this.y - 44, '-' + chip, { color: '#9aa2c9', size: 12 }); }
        this.vx += sign(this.x - (hit.from ? hit.from.x : this.x - 1)) * 120;
        if (this.hp <= 0) this.die();
        return;
      }
      // guard break
      this.blocking = false;
      this.applyStatus('stun', 0.7);
      g.ftext.add(this.x, this.y - 50, 'GUARD BREAK', { color: '#ff9c3f', size: 15 });
    }
    let dmg = resolveHit(this, hit);
    // armor and elemental resistance
    const defMult = (this.statuses.armorbreak > 0) ? STATUS_DEFS.armorbreak.defMult : 1;
    const def = this.stats.def * defMult;
    dmg = Math.round(dmg * (1 - def / (def + 120)));
    if (hit.element) {
      const res = clamp((this.stats.resists[hit.element] || 0) + this.stats.allRes, 0, 0.8);
      dmg = Math.round(dmg * (1 - res));
    }
    dmg = Math.max(1, dmg);
    this.hp -= dmg;
    this.iframes = Math.max(this.iframes, 0.45);
    this.hitstunT = 0.22 / this.stats.staggerRes;
    if (!this.kbImmune) {
      this.vx = (hit.kbx || 0) * 0.8;
      this.vy = Math.min(this.vy, (hit.kby || 0) * 0.6);
    }
    this.flash = 1;
    this.wearArmor();
    // thorns reflect
    if (this.stats.thorns > 0 && hit.from && !hit.from.dead && !hit.tags?.proj) {
      hit.from.takeDamage({ amount: Math.max(1, Math.round(dmg * this.stats.thorns)), element: null, kbx: 0, kby: 0, poise: 0, from: this, tags: { reaction: true } });
    }
    AudioSys.hurt();
    g.camera.shake(6, 0.25);
    g.camera.doFlash('#ff2244', 0.18);
    g.hitstop(0.03);
    g.particles.sparks(this.x, this.y, '#ff5b6e', 8, 260, {});
    g.ftext.add(this.x, this.y - 50, '-' + dmg, { color: '#ff5b6e', size: 16 });
    g.stats.dmgTaken += dmg;
    g.breakCombo();
    if (this.hp <= 0) this.die();
  }

  wearArmor() {
    const keys = Object.keys(this.equip).filter(k => this.equip[k] && this.equip[k].kind === 'armor');
    if (!keys.length) return;
    const it = this.equip[R.pick(keys)];
    const wasOk = it.durability > 0;
    it.durability = Math.max(0, it.durability - R.int(1, 2));
    if (wasOk && it.durability <= 0) {
      this.game.lootNote(`${it.name} is broken! (stats halved)`, '#ff9c3f');
      this.recalcStats();
    }
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.hp = 0;
    AudioSys.death();
    this.game.onPlayerDeath();
  }

  /* ---------- rendering ---------- */
  draw(ctx) {
    // afterimages (motion blur)
    for (const a of this.afterimages) {
      ctx.globalAlpha = a.t * 1.4;
      this.drawBody(ctx, a.x, a.y, a.facing, true);
    }
    ctx.globalAlpha = 1;
    // weapon trail (slash ribbon)
    if (this.trail.length > 1) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < this.trail.length; i++) {
        const p0 = this.trail[i - 1], p1 = this.trail[i];
        ctx.globalAlpha = p1.t * 0.5;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p1.bx, p1.by); ctx.lineTo(p0.bx, p0.by);
        ctx.closePath();
        ctx.fillStyle = p1.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    this.drawBody(ctx, this.x, this.y, this.facing, false);
    this.drawStatusIcons(ctx);
    // charge indicator
    if (this.state === 'charge') {
      const t = clamp(this.chargeT / 1.2, 0, 1);
      ctx.strokeStyle = t >= 1 ? '#ffce54' : '#ffffff';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(this.x, this.y - this.h / 2 - 16, 9, -Math.PI / 2, -Math.PI / 2 + t * TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  drawBody(ctx, x, y, facing, ghost) {
    const eq = this.equip;
    const rarityCol = (it, fallback) => it ? RARITIES[it.rarity].color : fallback;
    const t = performance.now() / 1000;
    const running = Math.abs(this.vx) > 40 && this.grounded;
    const bob = running ? Math.sin(t * 14) * 2 : Math.sin(t * 2.4) * 1.2;
    const legSwing = running ? Math.sin(t * 14) * 8 : 0;
    const inAttack = this.state === 'attack' && this.attack;
    const lean = inAttack ? facing * 3 : (running ? facing * 2 : 0);
    const rollAng = this.state === 'roll' ? (this.stateT / 0.42) * TAU * facing : 0;

    ctx.save();
    ctx.translate(x + lean, y + bob * 0.4);
    if (rollAng) ctx.rotate(rollAng);
    if (ghost) { ctx.globalAlpha *= 0.5; }

    // element aura from the weapon
    const w = eq.weapon;
    if (w && w.element && !ghost) {
      const E = ELEMENTS[w.element];
      ctx.globalCompositeOperation = 'lighter';
      const ag = ctx.createRadialGradient(0, 0, 4, 0, 0, 42);
      ag.addColorStop(0, E.color + '33'); ag.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    // ultimate glow
    if (this.ultT > 0 && !ghost) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,206,84,0.16)';
      ctx.beginPath(); ctx.arc(0, 0, 50 + Math.sin(t * 10) * 6, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }

    // cape (behind body)
    if (eq.cape) {
      ctx.fillStyle = rarityCol(eq.cape, '#5a4a7a');
      const flow = Math.sin(t * 5) * 4 - this.vx * 0.02;
      ctx.beginPath();
      ctx.moveTo(-facing * 4, -18);
      ctx.quadraticCurveTo(-facing * 16 + flow, 0, -facing * 12 + flow * 1.6, 22);
      ctx.lineTo(-facing * 2, -14);
      ctx.closePath(); ctx.fill();
    }
    // legs
    ctx.strokeStyle = eq.boots ? rarityCol(eq.boots, '#3d4466') : '#3d4466';
    ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-4, 8); ctx.lineTo(-5 - legSwing * 0.5, 26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, 8); ctx.lineTo(5 + legSwing * 0.5, 26); ctx.stroke();
    // torso
    ctx.fillStyle = eq.chest ? rarityCol(eq.chest, '#4a5580') : '#4a5580';
    ctx.beginPath();
    ctx.roundRect(-9, -16, 18, 26, 5);
    ctx.fill();
    // belt
    if (eq.belt) { ctx.fillStyle = rarityCol(eq.belt, '#8a6d3b'); ctx.fillRect(-9, 6, 18, 4); }
    // shoulders
    if (eq.shoulders) {
      ctx.fillStyle = rarityCol(eq.shoulders, '#666');
      ctx.beginPath(); ctx.arc(-9, -14, 5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(9, -14, 5, 0, TAU); ctx.fill();
    }
    // head
    ctx.fillStyle = '#e8c39e';
    ctx.beginPath(); ctx.arc(0, -24, 8, 0, TAU); ctx.fill();
    // helmet
    if (eq.helmet) {
      ctx.fillStyle = rarityCol(eq.helmet, '#777');
      ctx.beginPath(); ctx.arc(0, -25, 8.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8.5, -25, 17, 4);
    }
    // arms + pose
    ctx.strokeStyle = eq.gloves ? rarityCol(eq.gloves, '#3d4466') : '#3d4466';
    ctx.lineWidth = 6;
    let handX = facing * 12, handY = -6;
    if (inAttack) {
      const a = this.attack;
      const prog = a.phase === 'windup' ? -0.5 + (a.t / a.windup) * 0.2 : (a.phase === 'active' ? -0.3 + (a.t / a.active) * 1.5 : 1.1);
      handX = facing * (8 + prog * 12);
      handY = -10 + prog * 8;
    } else if (this.blocking) { handX = facing * 14; handY = -12; }
    else if (this.state === 'charge') { handX = -facing * 6; handY = -14; }
    ctx.beginPath(); ctx.moveTo(facing * 6, -12); ctx.lineTo(handX, handY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-facing * 6, -12); ctx.lineTo(-facing * 9, -2); ctx.stroke();

    this.drawWeapon(ctx, handX, handY, facing, inAttack, t);

    // shield when blocking (glows white on the perfect window)
    if (this.blocking) {
      ctx.fillStyle = this.blockT <= this.stats.perfectWindow ? '#aef6ff' : '#7c8cff';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(facing * 18, -8, 5, 14, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // hit flash
    if (this.flash > 0 && !ghost) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flash * 0.5;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.roundRect(-10, -33, 20, 60, 6); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  drawWeapon(ctx, hx, hy, facing, inAttack, t) {
    const w = this.equip.weapon;
    if (!w) return;
    const E = w.element ? ELEMENTS[w.element] : null;
    const rc = RARITIES[w.rarity];
    const cls = WEAPON_CLASSES[w.cls];
    ctx.save();
    ctx.translate(hx, hy);
    let ang = facing === 1 ? -0.5 : Math.PI + 0.5;
    if (inAttack && this.attack) {
      const a = this.attack;
      const p = a.phase === 'windup' ? -1.5 : (a.phase === 'active' ? -1.2 + (a.t / a.active) * 2.6 : 1.2);
      ang = facing === 1 ? p : Math.PI - p;
    } else if (this.state === 'charge') {
      ang = facing === 1 ? -2.2 : Math.PI + 2.2;
    }
    ctx.rotate(ang);
    const len = clamp(cls.range * 0.55, 22, 62);
    // glow
    ctx.shadowColor = E ? E.color : rc.color;
    ctx.shadowBlur = 8 + (w.rarity >= 4 ? 6 : 0) + Math.sin(t * 6) * 2;
    if (cls.ranged) {
      ctx.strokeStyle = E ? E.color : rc.color;
      ctx.lineWidth = 4;
      if (w.cls === 'bow') { ctx.beginPath(); ctx.arc(0, 0, len * 0.5, -1.1, 1.1); ctx.stroke(); }
      else if (w.cls === 'gun') { ctx.fillStyle = rc.color; ctx.fillRect(0, -3, len * 0.55, 6); ctx.fillRect(0, 0, 6, 10); }
      else { ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -len); ctx.stroke(); ctx.fillStyle = E ? E.color : rc.color; ctx.beginPath(); ctx.arc(0, -len, 6, 0, TAU); ctx.fill(); }
    } else {
      ctx.fillStyle = E ? E.color : '#d5daf0';
      ctx.beginPath();
      if (w.cls === 'hammer' || w.cls === 'axe') {
        ctx.fillRect(-2, -len, 4, len);
        ctx.fillRect(-10, -len - 6, 20, 14);
      } else if (w.cls === 'scythe') {
        ctx.fillRect(-2, -len, 4, len + 8);
        ctx.beginPath(); ctx.arc(6, -len + 2, 14, Math.PI * 0.9, Math.PI * 1.9); ctx.lineTo(0, -len); ctx.fill();
      } else {
        ctx.moveTo(-3, 4); ctx.lineTo(-1.5, -len); ctx.lineTo(0, -len - 7); ctx.lineTo(1.5, -len); ctx.lineTo(3, 4);
        ctx.closePath(); ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = rc.color;
      ctx.fillRect(-6, 0, 12, 4);
    }
    ctx.restore();
  }
}

/* =================== Enemy archetypes =================== */
const ENEMY_TYPES = {
  knight:   { name: 'Knight',      hp: 70,  dmg: 10, spd: 130, range: 70,  poise: 70,  block: 0.4, dodge: 0.1, aggr: 0.5, color: '#8f9bb3', w: 26, h: 56, xp: 14 },
  rogue:    { name: 'Rogue',       hp: 45,  dmg: 8,  spd: 240, range: 55,  poise: 30,  block: 0.05, dodge: 0.45, aggr: 0.7, color: '#7a9e7e', w: 22, h: 50, xp: 13, chain: 3 },
  mage:     { name: 'Mage',        hp: 38,  dmg: 13, spd: 110, range: 430, poise: 25,  block: 0, dodge: 0.25, aggr: 0.4, color: '#7d6bd9', w: 22, h: 52, xp: 16, ranged: true, projSpeed: 380, elemAttack: true },
  archer:   { name: 'Archer',      hp: 40,  dmg: 10, spd: 160, range: 520, poise: 25,  block: 0, dodge: 0.35, aggr: 0.5, color: '#a8905e', w: 22, h: 52, xp: 14, ranged: true, projSpeed: 700 },
  tank:     { name: 'Juggernaut',  hp: 160, dmg: 16, spd: 80,  range: 85,  poise: 160, block: 0.25, dodge: 0, aggr: 0.6, color: '#6e5a4e', w: 38, h: 64, xp: 22, kbRes: 0.75 },
  assassin: { name: 'Assassin',    hp: 42,  dmg: 14, spd: 300, range: 52,  poise: 28,  block: 0, dodge: 0.55, aggr: 0.85, color: '#5c4a78', w: 22, h: 50, xp: 18, teleport: true, chain: 2 },
  necro:    { name: 'Necromancer', hp: 55,  dmg: 11, spd: 100, range: 400, poise: 35,  block: 0, dodge: 0.2, aggr: 0.3, color: '#4e3a5e', w: 24, h: 56, xp: 20, ranged: true, projSpeed: 320, summoner: true, elem: 'dark' },
  beast:    { name: 'Dire Beast',  hp: 65,  dmg: 12, spd: 260, range: 60,  poise: 45,  block: 0, dodge: 0.15, aggr: 0.9, color: '#8a5a3a', w: 40, h: 34, xp: 15, beast: true, bleeds: true },
  golem:    { name: 'Golem',       hp: 200, dmg: 20, spd: 60,  range: 95,  poise: 220, block: 0, dodge: 0, aggr: 0.55, color: '#7d7a70', w: 44, h: 70, xp: 28, kbRes: 0.9, slam: true },
  spirit:   { name: 'Spirit',      hp: 30,  dmg: 8,  spd: 170, range: 48,  poise: 15,  block: 0, dodge: 0.3, aggr: 0.65, color: '#9fd8e8', w: 24, h: 30, xp: 10, flying: true, ghost: true },
  flyer:    { name: 'Gargoyle',    hp: 48,  dmg: 11, spd: 210, range: 55,  poise: 30,  block: 0, dodge: 0.25, aggr: 0.7, color: '#5e6b7a', w: 30, h: 28, xp: 15, flying: true, dive: true },
};
const ENEMY_KEYS = Object.keys(ENEMY_TYPES);

class Enemy extends Entity {
  constructor(game, x, y, typeKey, depth = 1, elite = false) {
    const T = ENEMY_TYPES[typeKey] || ENEMY_TYPES.knight;
    super(game, x, y, T.w, T.h);
    this.type = typeKey;
    this.T = T;
    this.depth = depth;
    this.elite = elite;
    const scale = (1 + (depth - 1) * 0.45) * (elite ? 2.6 : 1);
    this.maxHp = Math.round(T.hp * scale);
    this.hp = this.maxHp;
    this.dmg = Math.round(T.dmg * (1 + (depth - 1) * 0.3) * (elite ? 1.5 : 1));
    this.spd = T.spd * R.range(0.9, 1.1);
    this.maxPoise = T.poise * (elite ? 2 : 1);
    this.poise = this.maxPoise;
    this.xpValue = Math.round(T.xp * (1 + (depth - 1) * 0.4) * (elite ? 3.5 : 1));
    this.element = elite || T.elemAttack ? (T.elem || R.pick(ELEMENT_KEYS)) : (T.elem || (R.chance(0.18) ? R.pick(ELEMENT_KEYS) : null));
    this.noGravity = !!T.flying;
    this.ai = 'idle';
    this.thinkT = R.range(0.2, 0.8);
    this.atk = null;              // {kind, phase: 'windup'|'strike'|'recover', t, chainLeft}
    this.blockingT = 0;
    this.dodgeCd = 0;
    this.summonCd = 3;
    this.surroundSide = R.chance(0.5) ? 1 : -1;
    this.hoverPhase = R.range(0, TAU);
    this.homeY = y;
    this.name = (elite ? 'Elite ' : '') + T.name;
    this.kbRes = T.kbRes || 0;
    this.executedBonus = false;
    this.minion = false;
    this.isBoss = false;
    this.noReward = false;
    this.deadT = 0;
    this.spawnIn = 0;
    this.lifeT = Infinity;
  }

  executable() {
    return !this.dead && this.hp > 0 && this.hp <= this.maxHp * 0.18 && (this.isStaggered() || this.isFrozen());
  }

  update(dt) {
    const g = this.game;
    const p = g.player;
    this.updateStatuses(dt);
    if (this.hp <= 0 && !this.dead) { this.die(p); return; }
    if (this.dead) return;
    this.iframes = Math.max(0, this.iframes - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.summonCd = Math.max(0, this.summonCd - dt);
    this.blockingT = Math.max(0, this.blockingT - dt);
    this.flash = Math.max(0, this.flash - dt * 6);
    this.elemAuraT += dt;

    // element aura particles
    if (this.element && Math.random() < dt * 4) {
      const E = ELEMENTS[this.element];
      g.particles.spawn({ x: this.x + (Math.random() - 0.5) * 24, y: this.y + (Math.random() - 0.5) * 26, vx: 0, vy: -40, life: 0.5, size: 3, endSize: 0, color: E.color, add: true, shape: 'soft' });
    }

    if (this.staggerT > 0) {
      this.staggerT -= dt;
      this.atk = null;
      this.vx *= Math.pow(0.002, dt);
      if (!this.noGravity) this.physics(dt, g.arena); else this.x += this.vx * dt;
      return;
    }
    if (this.isFrozen()) {
      this.vx = 0;
      if (!this.noGravity) this.physics(dt, g.arena);
      return;
    }
    if (this.hitstunT > 0) {
      this.hitstunT -= dt;
      if (!this.noGravity) this.physics(dt, g.arena); else { this.x += this.vx * dt; this.vx *= Math.pow(0.01, dt); }
      return;
    }

    const dx = p.x - this.x;
    const adx = Math.abs(dx);
    const moveMult = this.statusMoveMult();

    if (this.atk) {
      this.updateAttackSeq(dt, p);
    } else {
      // thinking
      this.thinkT -= dt;
      if (this.thinkT <= 0) this.think(p, adx, dx);
      // movement per AI state
      if (!p.dead) {
        const accel = 1 - Math.pow(0.001, dt);
        if (this.ai === 'chase') {
          const targetX = p.x - sign(dx) * this.T.range * 0.55 * (this.T.ranged ? 0 : 1);
          const dir = sign(targetX - this.x);
          this.vx = lerp(this.vx, dir * this.spd * moveMult, accel);
          this.facing = sign(dx) || 1;
        } else if (this.ai === 'surround') {
          const targetX = p.x + this.surroundSide * (this.T.range * 0.8 + 30);
          const dir = sign(targetX - this.x);
          this.vx = lerp(this.vx, dir * this.spd * 0.85 * moveMult, accel);
          this.facing = sign(dx) || 1;
        } else if (this.ai === 'retreat') {
          this.vx = lerp(this.vx, -sign(dx) * this.spd * 0.9 * moveMult, accel);
          this.facing = sign(dx) || 1;
        } else if (this.ai === 'keepdistance') {
          const ideal = this.T.range * 0.7;
          const dir = adx < ideal * 0.6 ? -sign(dx) : (adx > ideal * 1.2 ? sign(dx) : 0);
          this.vx = lerp(this.vx, dir * this.spd * moveMult, accel);
          this.facing = sign(dx) || 1;
        } else {
          this.vx = lerp(this.vx, 0, accel);
        }
      } else { this.vx = lerp(this.vx, 0, 1 - Math.pow(0.001, dt)); }
    }

    // flying hover
    if (this.noGravity) {
      this.hoverPhase += dt * 3;
      const targetY = (this.T.dive && this.atk) ? p.y : Math.min(this.homeY, g.arena.groundY - 120) + Math.sin(this.hoverPhase) * 18;
      this.vy = (targetY - this.y) * 3;
      this.y += this.vy * dt;
      this.x += this.vx * dt;
      this.x = clamp(this.x, this.w / 2 + 8, g.arena.w - this.w / 2 - 8);
      this.y = clamp(this.y, 60, g.arena.groundY - this.h / 2);
    } else {
      this.physics(dt, g.arena);
    }
  }

  think(p, adx, dx) {
    const T = this.T;
    this.thinkT = R.range(0.25, 0.6);
    if (p.dead) { this.ai = 'idle'; return; }
    const lowHp = this.hp < this.maxHp * 0.3;
    // punish: player in attack recovery nearby
    const punish = p.state === 'attack' && p.attack && p.attack.phase === 'recover' && adx < T.range * 1.3;
    // dodge: player winding up an attack nearby
    if (!T.ranged && this.dodgeCd <= 0 && p.state === 'attack' && p.attack && p.attack.phase === 'windup' && adx < 120 && R.chance(T.dodge)) {
      this.vx = -sign(dx) * this.spd * 2.2;
      if (!this.noGravity) this.vy = -260;
      this.iframes = 0.25;
      this.dodgeCd = 2.2;
      this.game.particles.dust(this.x, this.feet(), sign(dx), 4);
      return;
    }
    // block reaction
    if (T.block > 0 && p.state === 'attack' && adx < 140 && R.chance(T.block)) {
      this.blockingT = 0.7;
      this.facing = sign(dx) || 1;
      return;
    }
    // cautious types retreat when low
    if (lowHp && R.chance(1 - T.aggr) && !T.ranged) { this.ai = 'retreat'; return; }
    // summoner
    if (T.summoner && this.summonCd <= 0 && this.game.countMinions(this) < 2) {
      this.startAttackSeq('summon');
      return;
    }
    if (T.ranged) {
      this.ai = 'keepdistance';
      if (adx < T.range && R.chance(0.55 + (punish ? 0.3 : 0))) this.startAttackSeq('shoot');
      return;
    }
    // assassin teleports behind the player
    if (T.teleport && adx > 200 && R.chance(0.4)) {
      const a = this.game.arena;
      this.game.particles.smoke(this.x, this.y, 8, 'rgba(120,80,180,0.5)');
      this.x = clamp(p.x - p.facing * 70, 30, a.w - 30);
      this.y = p.y - 10;
      this.vy = 0;
      this.game.particles.smoke(this.x, this.y, 8, 'rgba(120,80,180,0.5)');
      AudioSys.dash();
      this.startAttackSeq('melee');
      return;
    }
    if (adx <= T.range * 1.15) {
      if (R.chance(T.aggr + (punish ? 0.35 : 0))) this.startAttackSeq(T.slam ? 'slam' : 'melee');
      else this.ai = R.chance(0.5) ? 'surround' : 'chase';
    } else if (adx < 800) {
      this.ai = this.game.enemies.length > 2 && R.chance(0.4) ? 'surround' : 'chase';
      // beast lunge
      if (T.beast && adx < 300 && adx > 120 && this.grounded && R.chance(0.5)) {
        this.vx = sign(dx) * this.spd * 2.4;
        this.vy = -380;
        this.startAttackSeq('melee');
      }
    } else {
      this.ai = 'chase';
    }
  }

  startAttackSeq(kind) {
    const chain = (kind === 'melee' && this.T.chain && R.chance(0.6)) ? R.int(1, this.T.chain - 1) : 0;
    this.atk = { kind, phase: 'windup', t: 0, chainLeft: chain, windup: this.windupTime(kind) };
    this.vx *= 0.3;
  }
  windupTime(kind) {
    const base = { melee: 0.5, slam: 0.9, shoot: 0.6, summon: 1.1 }[kind] || 0.5;
    return base * R.range(0.85, 1.2) * (this.elite ? 0.85 : 1);
  }

  updateAttackSeq(dt, p) {
    const a = this.atk;
    a.t += dt;
    if (a.phase === 'windup') {
      this.facing = sign(p.x - this.x) || 1;
      if (a.t >= a.windup) {
        a.phase = 'strike'; a.t = 0;
        this.executeStrike(p);
      }
    } else if (a.phase === 'strike') {
      if (a.t >= 0.12) { a.phase = 'recover'; a.t = 0; }
    } else if (a.phase === 'recover') {
      const rec = a.kind === 'slam' ? 0.9 : (this.T.chain ? 0.25 : 0.55);
      if (a.t >= rec * (this.elite ? 0.8 : 1)) {
        if (a.chainLeft > 0 && !p.dead && Math.abs(p.x - this.x) < this.T.range * 1.4) {
          a.chainLeft--;
          a.phase = 'windup'; a.t = 0; a.windup = 0.3;
        } else {
          this.atk = null;
          this.thinkT = R.range(0.1, 0.4);
        }
      }
    }
  }

  executeStrike(p) {
    const g = this.game;
    const T = this.T;
    const a = this.atk;
    // blind: chance to whiff
    if (this.statuses.blind > 0 && Math.random() < STATUS_DEFS.blind.missChance) {
      g.ftext.add(this.x, this.y - this.h / 2 - 10, 'MISS', { color: '#8899aa', size: 12 });
      return;
    }
    if (a.kind === 'shoot') {
      const dx = p.x - this.x, dy = (p.y - 10) - (this.y - 10);
      const d = Math.max(1, Math.hypot(dx, dy));
      const elem = this.element;
      g.spawnProjectile({
        x: this.x + this.facing * 16, y: this.y - 12,
        vx: dx / d * T.projSpeed, vy: dy / d * T.projSpeed - (T.projSpeed < 500 ? 0 : 60),
        dmg: this.dmg, element: elem, friendly: false, size: elem ? 6 : 4,
        color: elem ? ELEMENTS[elem].color : '#ffb98a', magic: !!T.elemAttack,
        grav: T.projSpeed >= 500 ? 240 : 0,
      });
      AudioSys.swing(1.3);
      return;
    }
    if (a.kind === 'summon') {
      g.spawnMinion(this);
      this.summonCd = 6;
      AudioSys.elementSfx('dark');
      g.particles.ring(this.x, this.y, '#9b5de5', 1.2);
      return;
    }
    // melee / slam
    AudioSys.swing(a.kind === 'slam' ? 0.5 : 0.9);
    const range = a.kind === 'slam' ? T.range * 1.6 : T.range;
    if (a.kind === 'slam') {
      g.camera.shake(8, 0.3);
      g.particles.ring(this.x, this.feet(), '#c68b59', 1.5);
      g.particles.dust(this.x, this.feet(), -1, 6);
      g.particles.dust(this.x, this.feet(), 1, 6);
      AudioSys.heavyHit();
    }
    const inRangeX = Math.abs(p.x - this.x) < range + p.w / 2;
    const inRangeY = Math.abs(p.y - this.y) < (a.kind === 'slam' ? 80 : 60) + p.h / 2;
    const facingOk = a.kind === 'slam' || sign(p.x - this.x) === this.facing || Math.abs(p.x - this.x) < 30;
    if (inRangeX && inRangeY && facingOk && !p.dead) {
      p.takeDamage({
        amount: Math.round(this.dmg * (g.arena.dmgMult || 1)), element: this.element, crit: false,
        kbx: sign(p.x - this.x) * (a.kind === 'slam' ? 480 : 260),
        kby: a.kind === 'slam' ? -320 : -120,
        poise: 20, from: this, tags: { heavy: a.kind === 'slam' },
      });
      if (T.bleeds && Math.random() < 0.4) p.applyStatus('bleed');
      if (this.element && Math.random() < 0.35) {
        const mark = ELEMENT_MARK[this.element];
        if (mark) p.applyStatus(mark);
      }
    }
  }

  takeDamage(hit) {
    if (this.dead || this.iframes > 0) return;
    // enemy blocking
    if (this.blockingT > 0 && hit.from && sign(hit.from.x - this.x) === this.facing && !hit.tags?.charged) {
      hit = { ...hit, amount: Math.round(hit.amount * 0.3), poise: (hit.poise || 0) * 0.5 };
      AudioSys.block();
      this.game.particles.sparks(this.x + this.facing * 14, this.y - 6, '#cfd6ff', 5, 200, {});
    }
    const dmg = resolveHit(this, hit);
    this.hp -= dmg;
    this.flash = 1;
    // poise damage & stagger
    this.poise -= (hit.poise || 10);
    if (this.poise <= 0) {
      this.poise = this.maxPoise;
      this.staggerT = 1.3;
      this.atk = null;
      this.game.ftext.add(this.x, this.y - this.h / 2 - 26, 'STAGGERED', { color: '#ffd166', size: 13 });
      AudioSys.hit(0.5);
    }
    if (hit.tags && (hit.tags.heavy || hit.tags.charged) && Math.random() < 0.3) this.applyStatus('armorbreak');
    // knockback
    const kbMult = (1 - this.kbRes) * (this.isStaggered() ? 1.4 : 1);
    this.vx = (hit.kbx || 0) * kbMult;
    if (hit.kby && hit.kby < -300) {
      // launched
      this.vy = hit.kby * (1 - this.kbRes);
      this.grounded = false;
      this.hitstunT = 0.55;
    } else {
      this.vy = Math.min(this.vy, (hit.kby || 0) * (1 - this.kbRes));
      this.hitstunT = hit.tags && hit.tags.heavy ? 0.4 : 0.24;
    }
    if (this.hp <= 0) this.die(hit.from);
  }

  die(killer) {
    if (this.dead) return;
    this.dead = true;
    this.deadT = 0;
    const g = this.game;
    g.particles.explosion(this.x, this.y, this.T.color, '#ffffff', 20, 300);
    g.particles.smoke(this.x, this.y, 6);
    AudioSys.death();
    g.onEnemyKilled(this, killer);
  }

  draw(ctx) {
    const T = this.T;
    const t = performance.now() / 1000;
    ctx.save();
    ctx.translate(this.x, this.y);
    if (T.ghost) ctx.globalAlpha *= 0.7 + Math.sin(t * 4 + this.hoverPhase) * 0.15;
    const facing = this.facing;
    // windup telegraph
    if (this.atk && this.atk.phase === 'windup') {
      const p = this.atk.t / this.atk.windup;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,80,60,${0.12 + p * 0.25})`;
      ctx.beginPath(); ctx.arc(0, 0, this.w + 14 + p * 8, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    // elite aura
    if (this.elite) {
      ctx.globalCompositeOperation = 'lighter';
      const E = this.element ? ELEMENTS[this.element] : { color: '#ff5b7f' };
      ctx.fillStyle = E.color + '2a';
      ctx.beginPath(); ctx.arc(0, 0, this.w + 20 + Math.sin(t * 5) * 4, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    const col = this.flash > 0.5 ? '#ffffff' : T.color;
    if (T.beast) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(0, 0, this.w / 2, this.h / 2, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(facing * this.w / 2, -6, 9, 0, TAU); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round';
      const leg = Math.sin(t * 12) * 5 * (Math.abs(this.vx) > 20 ? 1 : 0);
      ctx.beginPath(); ctx.moveTo(-10, 8); ctx.lineTo(-11 - leg, 20); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(11 + leg, 20); ctx.stroke();
      ctx.fillStyle = '#ff3344';
      ctx.beginPath(); ctx.arc(facing * (this.w / 2 + 3), -8, 2, 0, TAU); ctx.fill();
    } else if (T.flying) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(0, 0, this.w / 2, this.h / 2, 0, 0, TAU); ctx.fill();
      const flap = Math.sin(t * 10 + this.hoverPhase) * 10;
      ctx.beginPath(); ctx.moveTo(-6, -4); ctx.quadraticCurveTo(-24, -14 - flap, -30, 2 - flap); ctx.quadraticCurveTo(-18, 4, -6, 4); ctx.fill();
      ctx.beginPath(); ctx.moveTo(6, -4); ctx.quadraticCurveTo(24, -14 - flap, 30, 2 - flap); ctx.quadraticCurveTo(18, 4, 6, 4); ctx.fill();
      ctx.fillStyle = T.ghost ? '#dff' : '#ffb347';
      ctx.beginPath(); ctx.arc(facing * 5, -3, 2.5, 0, TAU); ctx.fill();
    } else {
      // humanoid
      const moving = Math.abs(this.vx) > 30 && this.grounded;
      const bob = moving ? Math.sin(t * 12) * 2 : 0;
      const legSwing = moving ? Math.sin(t * 12) * 7 : 0;
      ctx.translate(0, bob * 0.4);
      ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-4, this.h / 2 - 20); ctx.lineTo(-5 - legSwing * 0.5, this.h / 2 - 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, this.h / 2 - 20); ctx.lineTo(5 + legSwing * 0.5, this.h / 2 - 2); ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.roundRect(-this.w / 2 + 4, -this.h / 2 + 12, this.w - 8, this.h / 2 + 4, 5); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -this.h / 2 + 4, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = this.elite ? '#ff3344' : '#ffdd88';
      ctx.beginPath(); ctx.arc(facing * 3, -this.h / 2 + 3, 2, 0, TAU); ctx.fill();
      // arm and weapon hint
      ctx.strokeStyle = col; ctx.lineWidth = 5;
      const armAng = this.atk ? (this.atk.phase === 'windup' ? -0.9 : 0.9) : 0.25;
      const ax = facing * (12 + Math.cos(armAng) * 8), ay = -8 + Math.sin(armAng) * 10;
      ctx.beginPath(); ctx.moveTo(facing * 6, -8); ctx.lineTo(ax, ay); ctx.stroke();
      if (!T.ranged) {
        ctx.strokeStyle = '#c8ccd8'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + facing * 16, ay - 14 + (this.atk && this.atk.phase !== 'windup' ? 20 : 0)); ctx.stroke();
      }
      if (this.blockingT > 0) {
        ctx.fillStyle = 'rgba(160,180,255,0.8)';
        ctx.beginPath(); ctx.ellipse(facing * 14, -6, 4, 12, 0, 0, TAU); ctx.fill();
      }
    }
    // stagger stars
    if (this.isStaggered()) {
      ctx.fillStyle = '#ffd166';
      ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
      const a1 = t * 6;
      ctx.fillText('✶', Math.cos(a1) * 14, -this.h / 2 - 12 + Math.sin(a1) * 3);
      ctx.fillText('✶', Math.cos(a1 + 2.1) * 14, -this.h / 2 - 12 + Math.sin(a1 + 2.1) * 3);
    }
    ctx.restore();
    // hp bar
    if (this.hp < this.maxHp && !this.dead) {
      const bw = Math.max(30, this.w + 8);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(this.x - bw / 2, this.y - this.h / 2 - 10, bw, 4);
      ctx.fillStyle = this.elite ? '#ff5b7f' : '#e8564f';
      ctx.fillRect(this.x - bw / 2, this.y - this.h / 2 - 10, bw * clamp(this.hp / this.maxHp, 0, 1), 4);
    }
    // execute prompt
    if (this.executable() && this.game.player && !this.game.player.dead && Math.abs(this.game.player.x - this.x) < 110) {
      ctx.font = '900 15px sans-serif'; ctx.textAlign = 'center';
      const pulse = 1 + Math.sin(t * 8) * 0.15;
      ctx.fillStyle = '#ff2244';
      ctx.save();
      ctx.translate(this.x, this.y - this.h / 2 - 30);
      ctx.scale(pulse, pulse);
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.strokeText('[F] EXECUTE', 0, 0);
      ctx.fillText('[F] EXECUTE', 0, 0);
      ctx.restore();
    }
    this.drawStatusIcons(ctx);
  }
}

/* =================== Boss =================== */
const BOSS_NAMES_A = ['Vorlag', 'Skarn', 'Malzeth', 'Ur-Kanoth', 'Dreyza', 'Thulgor', 'Nyxara', 'Bal-Moloch', 'Sereth', 'Ghorvane'];
const BOSS_TITLES = ['the Undying', 'Warden of Ash', 'the Hollow King', 'Devourer of Suns', 'the Chainbreaker', 'Herald of the Void', 'the Storm-Crowned', 'Butcher of the Deep', 'the Last Judge', 'Mother of Ruin'];

class Boss extends Enemy {
  constructor(game, x, y, depth) {
    const baseKey = R.pick(['knight', 'tank', 'golem', 'necro', 'beast']);
    super(game, x, y, baseKey, depth, false);
    this.isBoss = true;
    this.name = R.pick(BOSS_NAMES_A) + ' ' + R.pick(BOSS_TITLES);
    // boss HP scales with arena depth; tougher base types get more HP
    this.maxHp = Math.round((260 + depth * 180) * Math.sqrt(this.T.hp / 100));
    this.hp = this.maxHp;
    this.dmg = Math.round(this.dmg * 1.6);
    this.w *= 1.55; this.h *= 1.55;
    this.y = y - this.h * 0.3;
    this.maxPoise = this.T.poise * 4;
    this.poise = this.maxPoise;
    this.xpValue = Math.round(120 * (1 + depth * 0.5));
    this.element = R.pick(ELEMENT_KEYS);
    this.phase = 1;
    this.abilityCd = 2;
    this.kbRes = 0.85;
    this.spd *= 1.15;
  }
  executable() { return false; } // bosses cannot be executed

  update(dt) {
    const g = this.game;
    const frac = this.hp / this.maxHp;
    const targetPhase = frac > 0.65 ? 1 : (frac > 0.32 ? 2 : 3);
    if (targetPhase > this.phase) {
      this.phase = targetPhase;
      this.staggerT = 0;
      this.atk = null;
      g.announce(this.phase === 2 ? 'THE FOE AWAKENS' : 'FINAL FURY', '#ff5b7f', 1.8);
      AudioSys.bossWarning();
      g.camera.shake(12, 0.6);
      g.particles.explosion(this.x, this.y, ELEMENTS[this.element].color, '#fff', 36, 460);
      g.particles.ring(this.x, this.y, ELEMENTS[this.element].color, 2.4);
      this.spd *= 1.2;
      this.iframes = 0.8;
      const p = g.player;
      if (!p.dead && dist(p.x, p.y, this.x, this.y) < 260) {
        p.takeDamage({ amount: Math.round(this.dmg * 0.6), element: this.element, kbx: sign(p.x - this.x) * 560, kby: -320, poise: 0, from: this, tags: { heavy: true } });
      }
    }
    this.abilityCd -= dt;
    if (!this.atk && this.staggerT <= 0 && !this.isFrozen() && this.abilityCd <= 0 && !g.player.dead) {
      this.useAbility();
    }
    super.update(dt);
  }

  useAbility() {
    const g = this.game;
    const p = g.player;
    const E = ELEMENTS[this.element];
    const pool = ['ring'];
    if (this.phase >= 2) pool.push('dashSlam', 'volley');
    if (this.phase >= 3) pool.push('summon2', 'ring', 'dashSlam');
    const pick = R.pick(pool);
    this.abilityCd = R.range(4, 7) - this.phase;
    if (pick === 'ring') {
      AudioSys.elementSfx(this.element);
      g.particles.ring(this.x, this.y, E.color, 1.8);
      const n = 8 + this.phase * 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        g.spawnProjectile({
          x: this.x, y: this.y - 10,
          vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
          dmg: Math.round(this.dmg * 0.7), element: this.element, friendly: false,
          size: 7, color: E.color, magic: true,
        });
      }
    } else if (pick === 'dashSlam') {
      this.vx = sign(p.x - this.x) * 900;
      this.startAttackSeq('slam');
      g.particles.dust(this.x, this.feet(), -sign(p.x - this.x), 10);
      AudioSys.dash();
    } else if (pick === 'volley') {
      for (let i = 0; i < 3 + this.phase; i++) {
        setTimeout(() => {
          if (this.dead || g.state !== 'playing') return;
          const dx = p.x - this.x, dy = p.y - this.y - 10;
          const d = Math.max(1, Math.hypot(dx, dy));
          g.spawnProjectile({
            x: this.x + this.facing * 20, y: this.y - 16,
            vx: dx / d * 520, vy: dy / d * 520,
            dmg: Math.round(this.dmg * 0.55), element: this.element, friendly: false,
            size: 6, color: E.color, magic: true,
          });
          AudioSys.swing(1.5);
        }, i * 150);
      }
    } else if (pick === 'summon2') {
      if (g.countMinions(this) < 3) {
        g.spawnMinion(this);
        g.spawnMinion(this);
        AudioSys.elementSfx('dark');
      }
    }
  }

  draw(ctx) {
    const t = performance.now() / 1000;
    const E = ELEMENTS[this.element];
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createRadialGradient(this.x, this.y, 10, this.x, this.y, 90 + Math.sin(t * 3) * 10);
    grad.addColorStop(0, E.color + '30');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(this.x, this.y, 100, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    super.draw(ctx);
    ctx.fillStyle = '#ffce54';
    ctx.font = '16px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('👑', this.x, this.y - this.h / 2 - 20);
  }
}

/* =================== Projectile (pooled, see Game.projPool) =================== */
class Projectile {
  constructor() { this.active = false; this.hitSet = new Set(); }
  init(cfg) {
    this.x = cfg.x; this.y = cfg.y;
    this.vx = cfg.vx; this.vy = cfg.vy || 0;
    this.dmg = cfg.dmg; this.element = cfg.element || null;
    this.friendly = !!cfg.friendly;
    this.size = cfg.size || 5;
    this.color = cfg.color || '#ffe9a8';
    this.magic = !!cfg.magic;
    this.grav = cfg.grav || 0;
    this.pierce = !!cfg.pierce;
    this.life = 2.4;
    this.active = true;
    this.attack = cfg.attack || null;
    this.hitSet.clear();
  }
  update(dt, game) {
    if (!this.active) return;
    this.life -= dt;
    this.vy += this.grav * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const arena = game.arena;
    if (this.life <= 0 || this.x < -40 || this.x > arena.w + 40 || this.y > arena.groundY + 10 || this.y < -400) {
      if (this.y >= arena.groundY - 4) game.particles.sparks(this.x, arena.groundY, this.color, 4, 160, {});
      this.active = false;
      return;
    }
    if (Math.random() < 0.6) {
      game.particles.spawn({ x: this.x, y: this.y, vx: 0, vy: 0, life: 0.22, size: this.size * 0.7, endSize: 0, color: this.color, add: true, shape: this.magic ? 'soft' : 'circle' });
    }
    if (this.friendly) {
      for (const e of game.enemies) {
        if (e.dead || this.hitSet.has(e)) continue;
        if (Math.abs(e.x - this.x) < e.w / 2 + this.size && Math.abs(e.y - this.y) < e.h / 2 + this.size) {
          this.hitSet.add(e);
          const p = game.player;
          const a = this.attack && this.attack.tags ? this.attack : { tags: { proj: true }, kb: 150, poise: 10 };
          const crit = Math.random() < ((p.weapon() ? p.weapon().crit : 0.05) + p.stats.crit);
          const critMult = crit ? ((p.weapon() ? p.weapon().critDmg : 1.5) + p.stats.critDmg) : 1;
          const amount = Math.max(1, Math.round(this.dmg * critMult));
          e.takeDamage({
            amount, element: this.element, crit,
            kbx: sign(this.vx) * (a.kb || 150), kby: -80,
            poise: a.poise || 10, from: p, tags: { ...(a.tags || {}), proj: true },
          });
          game.comboHit(amount);
          game.onPlayerHitLanded(e, { amount, crit, element: this.element }, a);
          p.ultGauge = Math.min(100, p.ultGauge + 2);
          if (!this.pierce) { this.active = false; return; }
        }
      }
    } else {
      const p = game.player;
      if (!p.dead && Math.abs(p.x - this.x) < p.w / 2 + this.size && Math.abs(p.y - this.y) < p.h / 2 + this.size) {
        p.takeDamage({
          amount: this.dmg, element: this.element, crit: false,
          kbx: sign(this.vx) * 180, kby: -80, poise: 10,
          from: { x: this.x - sign(this.vx || 1) * 40, y: this.y, dead: false }, tags: { proj: true },
        });
        this.active = false;
      }
    }
  }
  draw(ctx) {
    if (!this.active) return;
    ctx.globalCompositeOperation = 'lighter';
    if (this.magic) {
      const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.size * 2.2);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, this.color); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(this.x, this.y, this.size * 2.2, 0, TAU); ctx.fill();
    } else {
      const a = Math.atan2(this.vy, this.vx);
      ctx.save();
      ctx.translate(this.x, this.y); ctx.rotate(a);
      ctx.fillStyle = this.color;
      ctx.fillRect(-this.size * 2, -this.size / 2, this.size * 3, this.size);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}
