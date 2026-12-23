'use strict';
/* Finds the balance factors in js/balance.js: plays bot matches, weakens what
   wins too much and strengthens what loses too much, and repeats.
   Run with:  node tools/tune.js [rounds] [matches per round] */
const fs = require('fs');
const path = require('path');
const { run } = require('./balance.js');

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const [rounds = 14, matches = 12000] = process.argv.slice(2).map(Number);

(async () => {
  const vm = require('vm');
  const names = vm.createContext({});
  for (const f of ['heroes.js', 'races.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), names);
  // tallies use readable synergy names; factors are stored by race|fighter key
  const keyOf = vm.runInContext(`(function () { const o = {};
    for (const r of RACES) for (const s of STYLES) o[r.name + ' ' + STYLE_PT[s] + ' (' + SYNERGIES[r.key + '|' + s].name + ')'] = r.key + '|' + s;
    return o; })()`, names);
  const tune = { class: {}, synergy: {} };
  for (let n = 0; n < rounds; n++) {
    const tally = await run(matches, 100 + n * 7777, tune);
    const step = 1.1 / (1 + n * 0.22);               // smaller corrections as it settles
    let worst = 0;
    for (const group of ['class', 'synergy']) {
      for (const [name, e] of Object.entries(tally[group])) {
        const key = group === 'class' ? name : keyOf[name];
        const off = e.w / e.n - 0.5;
        worst = Math.max(worst, Math.abs(off));
        tune[group][key] = clamp((tune[group][key] || 1) * Math.exp(-off * step), 0.55, 1.6);
      }
    }
    console.log(`round ${n + 1}/${rounds}: furthest from 50% = ${Math.round(worst * 100)} points`);
  }
  const lines = g => Object.keys(tune[g]).sort().map(k => `    '${k}': ${tune[g][k].toFixed(2)},`).join('\n');
  const file = path.join(__dirname, '..', 'js', 'balance.js');
  const src = fs.readFileSync(file, 'utf8');
  const table = `const TUNE = {\n  class: {\n${lines('class')}\n  },\n  synergy: {\n${lines('synergy')}\n  },\n};\n`;
  fs.writeFileSync(file, src.replace(/const TUNE = \{[\s\S]*?\};\n/, table));
})();
