'use strict';
/* Bot-versus-bot win rates for the 42 classes, the 54 race synergies and the
   rest of what a hero rolls. Everything except the thing being measured is
   drawn at random, and attributes are the same for both sides.
   Run with:  node tools/balance.js [matches] [seed] */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const ctx = vm.createContext({ console, Math, JSON, Set, Map, Number, String, Object, Array });
for (const f of ['core.js', 'heroes.js', 'races.js', 'balance.js', 'weapons.js', 'elements.js', 'arts.js', 'fight.js', 'bot.js']) {
  const p = path.join(__dirname, '..', 'js', f);
  if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f });
}

const simulate = vm.runInContext(`(function (matches, seed) {
  const rng = new Rng(seed);
  const hero = () => {
    const h = makeHero(rng, { names: new Set(), hues: [] });
    Object.assign(h.stats, { hp: 110, spd: 3.3, jump: 11.2, dmg: 1.07, reach: 1.1, weight: 1.05, aspd: 1.05 });
    h.style = rng.pick(STYLES);
    return h;
  };
  const tally = {};
  const add = (group, key, won) => {
    const g = tally[group] || (tally[group] = {});
    const e = g[key] || (g[key] = { n: 0, w: 0 });
    e.n++; e.w += won;
  };
  for (let n = 0; n < matches; n++) {
    const heroes = [hero(), hero()];
    const m = createMatch({ mode: 'fixed', seed: (seed + n * 7919) >>> 0, heroes });
    const bots = [new Bot(seed + n * 2), new Bot(seed + n * 2 + 1)];
    for (let t = 0; t < 40000 && !m.over; t++) {
      const [a, b] = m.fighters;
      stepMatch(m, [bots[0].decide(a, b), bots[1].decide(b, a)]);
      m.events.length = 0;
    }
    heroes.forEach((h, i) => {
      const won = m.winner === i ? 1 : m.winner === 1 - i ? 0 : 0.5;
      add('class', artOf(h).cls, won);
      add('synergy', raceOf(h).name + ' ' + STYLE_PT[h.style] + ' (' + synergyOf(h).name + ')', won);
      add('race', raceOf(h).name, won);
      add('fighter', STYLE_PT[h.style], won);
      add('weapon', weaponOf(h).name, won);
      add('element', elementOf(h).name, won);
      add('special', h.special, won);
      add('passive', h.passive, won);
    });
  }
  return tally;
})`, ctx);

/* Splits the matches over the processor cores and adds the tallies up. */
function run(matches, seed, tune) {
  const workers = Math.max(1, os.cpus().length);
  return Promise.all(Array.from({ length: workers }, (_, i) => new Promise((done, fail) => {
    new Worker(__filename, { workerData: { matches: Math.ceil(matches / workers), seed: seed + i * 1000003, tune } })
      .once('message', done).once('error', fail);
  }))).then(parts => parts.reduce((total, part) => {
    for (const g in part) for (const k in part[g]) {
      const e = (total[g] || (total[g] = {}))[k] || (total[g][k] = { n: 0, w: 0 });
      e.n += part[g][k].n; e.w += part[g][k].w;
    }
    return total;
  }, {}));
}
module.exports = { run, ctx };

if (!isMainThread) {
  const { matches, seed, tune } = workerData;
  if (tune) {
    const { perk, ...factors } = tune;
    vm.runInContext(`Object.assign(TUNE, ${JSON.stringify(factors)}); Object.assign(PERK, ${JSON.stringify(perk || {})})`, ctx);
  }
  parentPort.postMessage(simulate(matches, seed));
} else if (require.main === module) {
  const [matches = 20000, seed = 1] = process.argv.slice(2).map(Number);
  run(matches, seed).then(report);
}

function report(tally) {
  const rows = g => Object.entries(tally[g]).map(([k, e]) => [k, Math.round(e.w / e.n * 100), e.n]).sort((a, b) => b[1] - a[1]);
  for (const g of ['race', 'fighter', 'weapon', 'element', 'special', 'passive']) console.log(g.padEnd(8), rows(g).map(r => `${r[0]} ${r[1]}`).join(' | '));
  for (const g of ['class', 'synergy']) {
    const r = rows(g), out = r.filter(x => x[1] > 58 || x[1] < 42).length;
    console.log(`\n${g}: ${r.length} entries, ${out} outside 42-58%, from ${r[r.length - 1][1]}% to ${r[0][1]}%`);
    console.log('  top    ', r.slice(0, 10).map(x => `${x[0]} ${x[1]}`).join(' | '));
    console.log('  bottom ', r.slice(-10).map(x => `${x[0]} ${x[1]}`).join(' | '));
  }
}
