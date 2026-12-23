'use strict';
/* ============================================================
   bot.js — CPU opponent. Runs only on the local machine and only
   produces input bits, so it never affects the lockstep.
   ============================================================ */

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

    // defence: guard when the opponent is attacking within range
    const threatening = (opp.state === 'attack' || opp.state === 'cast') && ad < 130;
    if (threatening && r() < 0.3 + 0.25 * this.level) {
      bits |= BTN.BL;
      if (opp.atk && opp.atk.zone === 'low') bits |= BTN.D;
      return bits;
    }

    if (ad > 120) bits |= toward;
    else if (ad < 70 && r() < 0.25) bits |= away;

    if (ad < 100 && (me.state === 'idle' || me.state === 'walk') && r() < 0.05 * this.level) {
      bits |= r() < 0.4 ? BTN.HP : BTN.LP;
    }
    if (me.cd === 0 && r() < 0.008 * this.level) bits |= BTN.SP;
    if (me.onGround && me.wcd === 0 && ad < 330 && r() < 0.012 * this.level) bits |= BTN.WP;
    if (me.onGround && r() < 0.01 * this.level) bits |= BTN.U;
    if (me.onGround && opp.state === 'stun' && ad < 100 && r() < 0.2) bits |= BTN.LP;
    return bits;
  }
}
