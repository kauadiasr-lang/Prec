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

  const whiff = passive => { const w = setup(); w.a.hero.passive = passive; w.d.x = 800; run(w, 1, BTN.LP); let n = 0; while (w.a.state === 'attack' && n < 60) { run(w, 1); n++; } return n; };
  check('hitting nothing takes longer to recover (' + whiff('thorns') + ' frames)', whiff('thorns') >= 20);
  check('light feet recover sooner (' + whiff('swift') + ' frames)', whiff('swift') < whiff('thorns'));

  s = setup(); const plain = jab(s);
  s = setup(); run(s, 1, 0, BTN.HP); const countered = jab(s);
  check('interrupting an attack hurts more (' + plain + ' -> ' + countered + ')', countered > plain);
  // the lowest, slowest jumper can still cross over the rival
  s = setup(); s.a.hero.stats.jump = 9; s.a.hero.stats.spd = 2.4; s.a.hero.passive = 'thorns';
  s.a.x = 400; s.d.x = 458; run(s, 1, BTN.U | BTN.R); run(s, 75, BTN.R);
  check('any jump crosses over the rival', s.a.x > s.d.x && s.a.onGround);
  s = setup(); s.a.x = 400; s.d.x = 456; run(s, 60, BTN.R);
  check('walking does not pass through', s.a.x < s.d.x);
  s = setup(); run(s, 40, 0, BTN.BL); run(s, 1, BTN.BL, BTN.BL); run(s, 1, BTN.BL | BTN.LP, BTN.BL); run(s, 12, 0, BTN.BL);
  check('a grab gets through a guard', s.d.hp < s.d.maxHp - 5 && s.d.state === 'stun');
  s = setup(); run(s, 1, BTN.BL); s.d.x = s.a.x + 55; run(s, 1, BTN.BL | BTN.LP, BTN.U); run(s, 12);
  check('a jump escapes a grab', s.d.hp === s.d.maxHp);
  const skip = () => { const t = setup().m; t.phase = 'intro'; t.t = 0; t.ready = [false, false]; return t; };
  let t = skip(); for (let i = 0; i < 60; i++) stepMatch(t, [BTN.LP, 0]);
  check('one player alone cannot skip the presentation', t.phase === 'intro' && t.ready[0]);
  stepMatch(t, [0, BTN.LP]);
  check('both ready starts the fight', t.phase === 'fight');
  const armed = (weapon, key, dist, b1 = 0, frames = 60) => {
    const s = setup(); Object.assign(s.a.hero, { weapon, passive: 'thorns' });
    s.a.x = 300; s.d.x = 300 + dist; const out = { low: 999, hits: 0 }; let hp = s.d.hp;
    for (let i = 0; i < frames; i++) { stepMatch(s.m, [i === 0 ? key : 0, b1]); if (s.d.hp < hp) { out.hits++; hp = s.d.hp; } out.low = Math.min(out.low, s.d.y); }
    out.lost = s.d.maxHp - s.d.hp; return out;
  };
  check('the knife cuts twice', armed('faca', BTN.HP, 62).hits === 2);
  check('the bow shoots far away', armed('arco', BTN.HP, 360).hits === 1);
  check('the spear reaches where the knife does not', armed('lanca', BTN.LP, 108).hits === 1 && armed('faca', BTN.LP, 108).hits === 0);
  check('the gauntlet throws the rival up', armed('manopla', BTN.HP, 60).low < GROUND - 30);
  check('the hammer wears down a guard more', armed('martelo', BTN.HP, 62, BTN.BL).lost > armed('espada', BTN.HP, 62, BTN.BL).lost);
  return out;
})()`, ctx);
let failed = 0;
for (const [name, ok] of results) { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) failed++; }
console.log(failed ? failed + ' failed' : 'All skill rules passed.');
process.exit(failed ? 1 : 0);
