'use strict';
/* Searches numbers for the passives and specials (PERK in js/heroes.js): each
   has one strength that is raised when it loses and lowered when it wins.
   Prints the result; the numbers are copied into js/heroes.js by hand.
   Run with:  node tools/tune-perks.js [rounds] [matches per round] */
const { run, ctx } = require('./balance.js');
const vm = require('vm');

const factors = vm.runInContext('JSON.parse(JSON.stringify(TUNE))', ctx);
const two = v => Math.round(v * 100) / 100;
const PARAMS = {
  regen: s => ({ regen: Math.round(0.00016 * s * 1e6) / 1e6 }),
  thorns: s => ({ thorns: two(0.2 * s) }),
  berserk: s => ({ rage: two(0.35 * s), rageAt: 0.5 }),
  swift: s => ({ speed: two(1 + 0.16 * s), haste: two(1 + 0.08 * s) }),
  orb: s => ({ orb: two(11 * s) }),
  quake: s => ({ quake: two(12 * s) }),
  blink: s => ({ blink: two(11 * s) }),
  dash: s => ({ dash: two(10 * s) }),
  drain: s => ({ drain: two(12 * s), drainHeal: two(Math.min(1, 0.65 * s)) }),
  shield: s => ({ shieldCut: two(Math.min(0.85, 0.6 * s)), shieldTime: Math.round(130 * s) }),
};
const [rounds = 14, matches = 12000] = process.argv.slice(2).map(Number);

(async () => {
  // start from the numbers the game uses now, not from scratch
  const now = vm.runInContext('PERK', ctx);
  const strength = { regen: now.regen / 0.00016, thorns: now.thorns / 0.2, berserk: now.rage / 0.35, swift: (now.speed - 1) / 0.16,
    orb: now.orb / 11, quake: now.quake / 12, blink: now.blink / 11, dash: now.dash / 10, drain: now.drain / 12, shield: now.shieldCut / 0.6 };
  for (let n = 0; n <= rounds; n++) {
    const perk = Object.assign({}, ...Object.entries(PARAMS).map(([k, f]) => f(strength[k])));
    const tally = await run(matches, 500 + n * 7919, Object.assign({ perk }, factors));
    const rates = {};
    for (const g of ['passive', 'special']) for (const [k, e] of Object.entries(tally[g])) rates[k] = e.w / e.n;
    console.log(`round ${n}:`, Object.entries(rates).map(([k, r]) => `${k} ${Math.round(r * 100)}`).join(' '));
    if (n === rounds) return console.log(JSON.stringify(perk));
    const step = 1.4 / (1 + n * 0.2);
    for (const k in rates) strength[k] = Math.max(0.3, Math.min(2.2, strength[k] * Math.exp(-(rates[k] - 0.5) * step)));
  }
})();
