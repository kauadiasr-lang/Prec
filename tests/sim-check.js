'use strict';
/* Determinism and rules checks for the fight simulation.
   Run with:  node tests/sim-check.js
   Two peers that run the same seed and inputs must stay identical,
   otherwise the online (lockstep) mode would desynchronise. */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = vm.createContext({ console, Math, JSON, Set, Map, Number, String, Object, Array });
for (const f of ['core.js', 'heroes.js', 'races.js', 'weapons.js', 'elements.js', 'arts.js', 'fight.js', 'balance.js', 'bot.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
}
vm.runInContext('TUNE.class = {}; TUNE.synergy = {}; RULES.life = 1; RULES.skill = 0;', ctx);   // behaviour is checked without balance factors
const run = code => vm.runInContext(code, ctx);

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
  if (!ok) failures++;
}

/* Drives a whole match with two bots; returns a state hash every N frames. */
const simulate = (mode, seed, maxFrames = 60000) => run(`
  (function () {
    const heroesFixed = ${mode === 'fixed' ? `[makeHero(new Rng(${seed} ^ 7), {names:new Set(), hues:[]}),
                                              makeHero(new Rng(${seed} ^ 11), {names:new Set(), hues:[]})]` : 'null'};
    const m = createMatch({ mode: '${mode}', seed: ${seed}, heroes: heroesFixed });
    const b0 = new Bot(${seed} + 1, 1), b1 = new Bot(${seed} + 2, 1);
    const hashes = [];
    const rounds = [];
    let seenRound = 0;
    let frames = 0;
    while (!m.over && frames < ${maxFrames}) {
      const in0 = b0.decide(m.fighters[0], m.fighters[1]);
      const in1 = b1.decide(m.fighters[1], m.fighters[0]);
      stepMatch(m, [in0, in1]);
      frames++;
      if (m.roundNo !== seenRound) {
        seenRound = m.roundNo;
        rounds.push(m.heroes.map(h => ({ name: h.name, hue: h.syn.hue })));
      }
      if (frames % 97 === 0) hashes.push(JSON.stringify([m.fighters.map(f => [f.x, f.y, f.hp, f.state]), m.scores, m.phase]));
    }
    return { over: m.over, winner: m.winner, scores: m.scores, frames, hashes, rounds };
  })()
`);

/* 1. Determinism: the same seed gives the same match, frame by frame. */
const a = simulate('random', 4242);
const b = simulate('random', 4242);
check('random mode: same seed → identical state trace',
  a.hashes.length === b.hashes.length && a.hashes.every((h, i) => h === b.hashes[i]),
  `${a.hashes.length} samples`);
check('random mode: same seed → identical heroes', JSON.stringify(a.rounds) === JSON.stringify(b.rounds));

/* 2. Random mode: every hero in a match is unique (name and hue). */
const all = a.rounds.flat();
const names = new Set(all.map(h => h.name));
const hueOk = all.every((h, i) => all.every((g, j) => i === j || run(`hueDist(${h.hue}, ${g.hue}) >= 14`)));
check('random mode: no repeated hero names in a match', names.size === all.length, `${all.length} heroes`);
check('random mode: hues kept apart within a match', hueOk);

/* 3. Matches terminate and produce a winner (or a draw). */
for (const [mode, seed] of [['random', 7], ['random', 99], ['fixed', 5], ['fixed', 1234]]) {
  const r = simulate(mode, seed);
  check(`${mode} match (seed ${seed}) finishes`, r.over === true, `${r.frames} frames, scores ${r.scores.join('×')}`);
}

/* 4. Hero data survives a JSON round trip (it crosses the network as JSON). */
const roundTrip = run(`(function () {
  const h = makeHero(new Rng(31337), { names: new Set(), hues: [] });
  const back = sanitizeHero(JSON.parse(JSON.stringify(h)));
  return JSON.stringify(back) === JSON.stringify(h);
})()`);
check('hero survives JSON round trip through sanitizeHero', roundTrip);

/* 5. Invalid hero data is rejected. */
const rejects = run(`sanitizeHero({ name: 'x', stats: { hp: 1e9 } }) === null`);
check('sanitizeHero rejects out-of-range data', rejects);

check('a standing guard stops thrown things', run(`
  (function () {
    const mk = () => Object.assign(makeHero(new Rng(5), { names: new Set(), hues: [] }), { race: 'humano', style: 'ninja', weapon: 'lanca', passive: 'swift' });
    const a = mk(), b = mk();
    a.syn.hue = 40; b.syn.hue = 40;          // both Raio: the thrown spear
    const m = createMatch({ mode: 'fixed', seed: 1, heroes: [a, b] });
    while (m.phase === 'intro') stepMatch(m, [0, 0]);
    m.fighters[0].x = 300; m.fighters[1].x = 600;
    stepMatch(m, [0, BTN.WP]);
    for (let i = 0; i < 80; i++) stepMatch(m, [BTN.BL, 0]);
    const f = m.fighters[0];
    return f.hp < f.maxHp && f.maxHp - f.hp < f.maxHp * 0.05;   // chip damage only
  })()
`));

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
