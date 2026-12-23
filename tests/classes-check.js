'use strict';
/* Checks each of the 42 classes does what its description says.
   Run with:  node tests/classes-check.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = vm.createContext({ console, Math, JSON, Set, Map, Number, String, Object, Array });
for (const f of ['core.js', 'heroes.js', 'races.js', 'weapons.js', 'elements.js', 'arts.js', 'fight.js', 'balance.js', 'bot.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
}
vm.runInContext('TUNE.class = {}; TUNE.synergy = {}; RULES.life = 1; RULES.skill = 0;', ctx);   // behaviour is checked without balance factors

const results = vm.runInContext(`(function () {
  const hue = key => { const e = ELEMENTS.find(x => x.key === key); return (e.from + 20) % 360; };
  const hero = (weapon, el) => {
    const h = makeHero(new Rng(5), { names: new Set(), hues: [] });
    Object.assign(h.stats, { hp: 120, spd: 3.2, jump: 11, dmg: 1, reach: 1, weight: 1, aspd: 1 });
    h.weapon = weapon; h.race = 'humano'; h.style = 'cavaleiro'; h.syn.hue = hue(el); h.passive = 'swift'; h.special = 'shield';
    return h;
  };
  // a fresh fight with the two fighters "gap" apart; the rival is neutral steel
  const setup = (weapon, el, gap, rival = ['espada', 'arcano']) => {
    const m = createMatch({ mode: 'fixed', seed: 1, heroes: [hero(weapon, el), hero(...rival)] });
    while (m.phase === 'intro') stepMatch(m, [0, 0]);
    const [a, d] = m.fighters;
    a.x = 300; d.x = 300 + gap;
    return { m, a, d };
  };
  const run = (m, n, b0 = 0, b1 = 0) => { for (let i = 0; i < n; i++) stepMatch(m, [b0, b1]); };
  const tap = (m, bits, n, b1 = 0) => { stepMatch(m, [bits, b1]); run(m, n, 0, b1); };
  const lost = f => Math.round(f.maxHp - f.hp);
  const out = {};
  const test = (key, fn) => { const [w, e] = key.split('|'); out[key] = fn(w, e); };

  // specials: cast with U and look at the outcome
  const cast = (key, gap, check, frames = 200) => test(key, (w, e) => {
    const s = setup(w, e, gap);
    s.seen = {};
    stepMatch(s.m, [BTN.WP, 0]);
    for (let i = 0; i < frames; i++) {
      stepMatch(s.m, [0, 0]);
      for (const k of ['slow', 'burn', 'root', 'frozen', 'zap']) if (s.d[k] > 0) s.seen[k] = true;
      s.seen.minGap = Math.min(s.seen.minGap ?? 999, Math.abs(s.a.x - s.d.x));
      s.seen.maxX = Math.max(s.seen.maxX ?? 0, s.d.x);
    }
    return check(s);
  });
  const hurts = s => lost(s.d) > 0;
  cast('faca|gelo', 220, s => hurts(s) && s.seen.slow);
  cast('faca|agua', 200, s => lost(s.d) >= 18);
  cast('faca|arcano', 240, s => lost(s.d) >= 12);
  cast('martelo|fogo', 195, s => hurts(s) && s.seen.burn);
  cast('martelo|gelo', 260, s => hurts(s) && s.seen.slow);
  cast('martelo|natureza', 260, s => s.seen.root && hurts(s));
  cast('martelo|raio', 320, s => lost(s.d) >= 15);
  cast('martelo|agua', 400, s => hurts(s) && s.seen.maxX > 750);
  cast('martelo|arcano', 280, s => hurts(s) && s.seen.minGap < 90);
  cast('espada|raio', 160, s => hurts(s) && s.a.x > s.d.x);
  cast('espada|arcano', 180, s => lost(s.d) >= 12, 260);
  cast('espada|sombra', 220, s => hurts(s));
  cast('lanca|fogo', 260, s => hurts(s) && s.seen.burn);
  cast('lanca|natureza', 210, s => hurts(s) && s.seen.minGap < 80);
  cast('lanca|raio', 420, s => hurts(s) && s.seen.zap);
  cast('lanca|agua', 260, s => lost(s.d) >= 9, 230);
  cast('manopla|agua', 90, s => hurts(s) && s.seen.maxX > 450);
  cast('manopla|sombra', 260, s => hurts(s));
  cast('arco|fogo', 300, s => hurts(s) && s.seen.burn);
  cast('arco|gelo', 300, s => hurts(s) && s.seen.frozen);
  cast('arco|natureza', 300, s => lost(s.d) >= 12, 330);
  cast('arco|raio', 420, s => hurts(s) && s.seen.zap);
  cast('arco|agua', 300, s => hurts(s));

  test('lanca|gelo', (w, e) => {   // the wall stops the rival's blade wave
    const s = setup(w, e, 320, ['espada', 'fogo']);
    tap(s.m, BTN.WP, 40);
    s.d.wcd = 0;
    stepMatch(s.m, [0, BTN.WP]); run(s.m, 120);
    return lost(s.a) === 0;
  });
  test('manopla|natureza', (w, e) => {   // stone skin: hit, but no flinch
    const s = setup(w, e, 70);
    tap(s.m, BTN.WP, 30);
    const x = s.a.x;
    stepMatch(s.m, [0, BTN.HP]); run(s.m, 25);
    return lost(s.a) > 0 && s.a.state !== 'stun' && s.a.x === x;
  });

  // passives and synergies: compare against what a plain hit does
  const jab = (s, n = 1) => { for (let i = 0; i < n; i++) { s.d.x = s.a.x + 62; tap(s.m, BTN.LP, 17); } };
  const one = (w, e, prep) => { const s = setup(w, e, 62); if (prep) prep(s); const hp = s.d.hp; tap(s.m, BTN.LP, 17); return { s, dmg: hp - s.d.hp }; };
  const plain = (w, prep, gap = 62) => { const s = setup(w, 'arcano', gap, ['espada', 'arcano']); if (prep) prep(s); const hp = s.d.hp; tap(s.m, BTN.LP, 17); return hp - s.d.hp; };
  const low = s => { s.d.hp = s.d.maxHp * 0.25; };
  const back = s => { s.d.facing = 1; s.d.state = 'stun'; s.d.lock = 30; };
  test('faca|fogo', (w, e) => one(w, e).dmg > plain('faca'));
  test('faca|sombra', (w, e) => one(w, e, back).dmg >= 2 * one(w, e).dmg - 1);
  test('martelo|sombra', (w, e) => one(w, e, low).dmg > one(w, e).dmg);
  test('lanca|sombra', (w, e) => { const far = setup(w, e, 92); tap(far.m, BTN.LP, 17); return lost(far.d) > one(w, e).dmg; });
  test('faca|natureza', (w, e) => { const s = setup(w, e, 62); jab(s, 3); const hp = s.d.hp; run(s.m, 90); return s.d.poison === 3 && s.d.hp < hp; });
  test('faca|raio', (w, e) => { const s = setup(w, e, 62); jab(s, 2); const hp = s.d.hp; jab(s, 1); return hp - s.d.hp > one(w, e).dmg + 3; });
  test('manopla|fogo', (w, e) => { const s = setup(w, e, 62); jab(s, 3); const hp = s.d.hp; jab(s, 1); return hp - s.d.hp > one(w, e).dmg + 6; });
  test('manopla|raio', (w, e) => { const s = setup(w, e, 62); jab(s, 4); s.d.x = s.a.x + 62; tap(s.m, BTN.LP, 8); return s.d.zap > 0 && s.a.charge === 0; });
  test('manopla|gelo', (w, e) => { const s = setup(w, e, 70); stepMatch(s.m, [0, BTN.LP]); run(s.m, 30); const first = lost(s.a); s.d.x = s.a.x + 62; stepMatch(s.m, [0, BTN.LP]); run(s.m, 30); return first === 0 && lost(s.a) > 0; });
  test('manopla|arcano', (w, e) => {
    const s = setup(w, e, 320, ['espada', 'fogo']);
    stepMatch(s.m, [0, BTN.WP]);
    for (let i = 0; i < 120; i++) {
      const p = s.m.projs.find(q => q.owner === 1 && !q.delay);
      stepMatch(s.m, [p && p.x - s.a.x < 112 && s.a.state === 'idle' ? BTN.LP : 0, 0]);
      if (s.m.projs.some(q => q.owner === 0)) break;
    }
    run(s.m, 80);
    return lost(s.d) > 0;
  });
  test('espada|fogo', (w, e) => { const s = setup(w, e, 250); tap(s.m, BTN.HP, 45); s.d.x = s.a.x + 78; run(s.m, 70); return lost(s.d) >= 4; });
  test('espada|gelo', (w, e) => { const s = setup(w, e, 70); stepMatch(s.m, [0, BTN.LP]); run(s.m, 3); run(s.m, 8, BTN.BL); return s.d.frozen > 0; });
  test('espada|natureza', (w, e) => one(w, e, s => { s.a.hp = 50; }).s.a.hp > 50);
  test('espada|agua', (w, e) => { const s = setup(w, e, 62); jab(s, 3); s.d.x = s.a.x + 62; stepMatch(s.m, [BTN.HP, 0]); return s.a.atk.startup < 14; });
  test('lanca|arcano', (w, e) => { const s = setup(w, e, 92); s.a.cd = 200; tap(s.m, BTN.LP, 17); return s.a.cd < 130; });
  test('arco|arcano', (w, e) => {   // homing arrows still find a rival who walks away
    const s = setup(w, e, 260); stepMatch(s.m, [BTN.WP, 0]); run(s.m, 110, 0, BTN.R); return lost(s.d) > 0;
  });
  test('arco|sombra', (w, e) => { const s = setup(w, e, 62); run(s.m, 125); const hidden = s.a.hidden > 0; const hp = s.d.hp; s.d.x = s.a.x + 62; tap(s.m, BTN.LP, 17); return hidden && hp - s.d.hp >= 11; });
  return out;
})()`, ctx);

const all = vm.runInContext('Object.keys(ARTS)', ctx);
let failures = 0;
for (const key of all) {
  const ok = results[key] === true;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${key.padEnd(18)} ${vm.runInContext(`ARTS['${key}'].cls`, ctx)}`);
}
console.log(failures ? `\n${failures} of ${all.length} classes FAILED.` : `\nAll ${all.length} classes passed.`);
process.exit(failures ? 1 : 0);
