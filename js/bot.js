'use strict';
/* ============================================================
   bot.js — CPU opponent. Runs only on the local machine and only
   produces input bits, so it never affects the lockstep.
   ============================================================ */

/* Difficulty = how often the robot reacts and attacks. */
const LEVELS = { facil: 0.5, normal: 1, dificil: 2.2 };
const LEVEL_REWARD = { facil: 0.6, normal: 1, dificil: 1.6 };

class Bot {
  constructor(seed, level = 1) {
    this.rng = new Rng(seed >>> 0);
    this.level = level;
  }

  decide(me, opp) {
    if (me.state === 'ko' || me.state === 'stun') return 0;
    const r = () => this.rng.next();
    let bits = 0;
    const dist = opp.x - me.x;
    const ad = Math.abs(dist);
    const toward = dist >= 0 ? BTN.R : BTN.L;
    const away = dist >= 0 ? BTN.L : BTN.R;

    // only the hard robot reads what is flying at it: jumps low things, blocks the rest
    if (this.level > 1.5 && me.match) {
      const p = me.match.projs.find(q => q.owner !== me.side && !q.noHit && q.delay <= 0 &&
        Math.abs(q.x - me.x) < 130 && (q.x - me.x) * q.vx < 0);
      if (p && r() < 0.6) return p.move.zone === 'low' ? BTN.U | toward : BTN.BL;
    }

    // punish a blow that is over: the rival cannot act yet
    const a = opp.state === 'attack' && opp.atk;
    if (a && opp.st > a.startup + a.active && ad < 100 && me.onGround && r() < 0.12 * this.level) return r() < 0.5 ? BTN.HP : BTN.D | BTN.HP;

    // an archer also shoots from afar
    if (me.hero.weapon === 'arco' && me.onGround && ad > 170 && ad < 480 && r() < 0.012 * this.level) return BTN.HP;

    // a rival who just stands guarding gets grabbed
    if (opp.blocking && ad < 74 && me.onGround && r() < 0.05 * this.level) return BTN.BL | BTN.LP;

    // defence: guard when the opponent is attacking within range
    const threatening = (opp.state === 'attack' || opp.state === 'cast') && ad < 130;
    if (threatening && r() < 0.3 + 0.25 * this.level) {
      if (opp.atk && opp.atk.zone === 'low') return r() < 0.3 ? BTN.U | away : BTN.BL | BTN.D;
      if (r() < 0.3) return BTN.D;                         // duck under it
      return BTN.BL;
    }

    if (ad > 120) bits |= toward;
    else if (ad < 70 && r() < 0.25) bits |= away;

    if (ad < 100 && (me.state === 'idle' || me.state === 'walk') && r() < 0.05 * this.level) {
      bits |= r() < 0.4 ? BTN.HP : BTN.LP;
      if (opp.crouch) bits |= BTN.D;                        // go low on a ducking rival
    }
    if (me.cd === 0 && r() < 0.008 * this.level) bits |= BTN.SP;
    if (me.onGround && me.wcd === 0 && ad < 330 && r() < 0.012 * this.level) bits |= BTN.WP;
    if (me.onGround && r() < 0.01 * this.level) bits |= BTN.U;
    if (me.onGround && opp.state === 'stun' && ad < 100 && r() < 0.2) bits |= BTN.LP;
    return bits;
  }
}
