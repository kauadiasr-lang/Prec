'use strict';
/* The rules that reward timing: repeated blows fade, a fresh guard parries,
   hitting nothing leaves you open and interrupting an attack hurts more. */
const vm = require('vm');
const { ctx } = require('../tools/balance.js');
const results = vm.runInContext(`(() => {
  TUNE.class = {}; TUNE.synergy = {};
  const out = [], check = (name, ok) => out.push([name, ok]);
  const setup = () => {
    const rng = new Rng(11), h = makeHero(rng, { names: new Set(), hues: [] });
    Object.assign(h, { passive: 'swift', element: 'fogo', weapon: 'faca', race: 'humano', rweapon: 'faca', rel: 'fogo' });
    const m = createMatch({ mode: 'fixed', seed: 5, heroes: [h, JSON.parse(JSON.stringify(h))] });
    while (m.phase === 'intro') stepMatch(m, [0, 0]);
    const [a, d] = m.fighters; a.x = 400; d.x = 455;
    return { m, a, d };
  };
  const run = (s, n, b0 = 0, b1 = 0) => { for (let i = 0; i < n; i++) stepMatch(s.m, [b0, b1]); };
  const jab = (s, b1 = 0) => { s.a.x = 400; s.d.x = 455; const hp = s.d.hp; run(s, 1, BTN.LP, b1); run(s, 40, 0, b1); return hp - s.d.hp; };

  let s = setup();
  const hits = [jab(s), jab(s), jab(s), jab(s)];
  check('repeating a blow fades ' + hits.join(','), hits[0] > hits[2] && hits[2] >= hits[3]);
  run(s, 130);
  check('a rest makes it fresh again', jab(s) === hits[0]);

  s = setup(); run(s, 3); run(s, 1, BTN.LP, BTN.BL); run(s, 8, 0, BTN.BL);
  check('a fresh guard parries', s.a.state === 'stun' && s.d.hp === s.d.maxHp);
  s = setup(); run(s, 40, 0, BTN.BL); run(s, 1, BTN.LP, BTN.BL); run(s, 8, 0, BTN.BL);
  check('a held guard only blocks', s.a.state !== 'stun' && s.d.hp < s.d.maxHp);

  s = setup(); s.d.x = 800; run(s, 1, BTN.LP); let free = 0; while (s.a.state === 'attack' && free < 60) { run(s, 1); free++; }
  check('hitting nothing takes longer to recover (' + free + ' frames)', free >= 20);

  s = setup(); const plain = jab(s);
  s = setup(); run(s, 1, 0, BTN.HP); const countered = jab(s);
  check('interrupting an attack hurts more (' + plain + ' -> ' + countered + ')', countered > plain);
  // the lowest, slowest jumper can still cross over the rival
  s = setup(); s.a.hero.stats.jump = 9; s.a.hero.stats.spd = 2.4; s.a.hero.passive = 'thorns';
  s.a.x = 400; s.d.x = 458; run(s, 1, BTN.U | BTN.R); run(s, 75, BTN.R);
  check('any jump crosses over the rival', s.a.x > s.d.x && s.a.onGround);
  s = setup(); s.a.x = 400; s.d.x = 456; run(s, 60, BTN.R);
  check('walking does not pass through', s.a.x < s.d.x);
  return out;
})()`, ctx);
let failed = 0;
for (const [name, ok] of results) { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) failed++; }
console.log(failed ? failed + ' failed' : 'All skill rules passed.');
process.exit(failed ? 1 : 0);
