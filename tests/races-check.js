'use strict';
/* Checks each of the 54 race synergies does what its description says.
   Run with:  node tests/races-check.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = vm.createContext({ console, Math, JSON, Set, Map, Number, String, Object, Array });
for (const f of ['core.js', 'heroes.js', 'races.js', 'weapons.js', 'elements.js', 'arts.js', 'fight.js', 'balance.js', 'bot.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
}
vm.runInContext('TUNE.class = {}; TUNE.synergy = {}; RULES.life = 1; RULES.skill = 0;', ctx);   // behaviour is checked without balance factors

const results = vm.runInContext(`(function () {
  const hue = el => (ELEMENTS.find(x => x.key === el).from + 20) % 360;
  const hero = (key, weapon = 'espada', el = 'arcano') => {
    const [race, style] = key.split('|');
    const h = makeHero(new Rng(5), { names: new Set(), hues: [] });
    Object.assign(h.stats, { hp: 120, spd: 3.2, jump: 11, dmg: 1, reach: 1, weight: 1, aspd: 1 });
    Object.assign(h, { race, style, weapon, passive: 'swift', special: 'shield' });
    h.syn.hue = hue(el);
    return h;
  };
  const PLAIN = 'humano|ninja';
  const setup = (key, gap = 62, o = {}) => {
    const m = createMatch({ mode: 'fixed', seed: o.seed || 1, heroes: [hero(key, o.weapon, o.el), hero(o.rival || PLAIN, o.rweapon, o.rel)] });
    while (m.phase === 'intro') stepMatch(m, [0, 0]);
    const [a, d] = m.fighters;
    a.x = 300; d.x = 300 + gap;
    return { m, a, d };
  };
  const run = (s, n, b0 = 0, b1 = 0) => { for (let i = 0; i < n; i++) stepMatch(s.m, [b0, b1]); };
  const tap = (s, b0, n, b1 = 0) => { stepMatch(s.m, [b0, b1]); run(s, n); };
  const lost = f => f.maxHp - f.hp;
  /* damage of my button on a rival "gap" away */
  const hit = (key, btn = BTN.LP, gap = 62, o = {}, prep) => {
    const s = setup(key, gap, o); if (prep) prep(s);
    const hp = s.d.hp; tap(s, btn, 45); return hp - s.d.hp;
  };
  /* damage the rival's button does to me */
  const taken = (key, btn = BTN.LP, gap = 62, o = {}, prep) => {
    const s = setup(key, gap, o); if (prep) prep(s);
    const hp = s.a.hp; tap(s, 0, 45, btn); return hp - s.a.hp;
  };
  const jabs = (s, n) => { for (let i = 0; i < n; i++) { s.d.x = s.a.x + 62; tap(s, BTN.LP, 17); } };
  const nth = (key, n) => { const s = setup(key); jabs(s, n - 1); s.d.x = s.a.x + 62; const hp = s.d.hp; tap(s, BTN.LP, 17); return hp - s.d.hp; };
  const low = f => { f.hp = f.maxHp * 0.2; };
  const base = hit(PLAIN), heavy = hit(PLAIN, BTN.HP, 80);

  const T = {
    'humano|ninja': k => { const s = setup(k, 300); tap(s, BTN.WP, 60); tap(s, BTN.SP, 1); return s.a.cd <= 120; },
    'humano|monge': k => { const s = setup(k); s.a.hp = 2; tap(s, 0, 30, BTN.LP); return s.a.hp === 1 && s.m.phase === 'fight'; },
    'humano|brigao': k => hit(k, BTN.HP, 80, {}, s => { for (let n = 0; n < 4; n++) { s.d.x = s.a.x + 62; tap(s, 0, 40, BTN.LP); } s.d.x = s.a.x + 80; }) > heavy,
    'humano|samurai': k => hit(k, BTN.HP, 80) >= heavy * 2 - 1,
    'humano|cavaleiro': k => { const s = setup(k, 300); s.a.hp = 50; run(s, 120, BTN.BL); return s.a.hp > 55; },
    'humano|mistico': k => { const s = setup(k, 300); tap(s, BTN.SP, 0); return s.a.cd < 240; },

    'elfo|ninja': k => { const s = setup(k, 300); tap(s, BTN.U, 20); const y = s.a.y; tap(s, BTN.U, 6); return s.a.y < y - 20; },
    'elfo|monge': k => { const s = setup(k, 300); s.a.hp = 50; run(s, 310); return s.a.hp >= 61; },
    'elfo|brigao': k => { const s = setup(k); s.d.hp = 60; tap(s, BTN.HP, 0); return s.a.atk.startup < 14; },
    'elfo|samurai': k => hit(k, BTN.HP, 190, { weapon: 'faca' }) > 0,
    'elfo|cavaleiro': k => { const s = setup(k, 300, { rweapon: 'lanca', rel: 'raio' }); stepMatch(s.m, [0, BTN.WP]); run(s, 90, BTN.BL); return lost(s.a) === 0; },
    'elfo|mistico': k => { const s = setup(k, 90, { weapon: 'manopla', el: 'gelo' }); stepMatch(s.m, [BTN.WP, 0]); let top = 0; for (let i = 0; i < 60; i++) { stepMatch(s.m, [0, 0]); top = Math.max(top, s.d.slow); } return top > 200; },

    'anao|ninja': k => { const s = setup(k, 300, { rweapon: 'lanca', rel: 'raio' }); stepMatch(s.m, [0, BTN.WP]); run(s, 90, BTN.D); const safe = lost(s.a) === 0; const x = s.a.x; run(s, 10, BTN.D | BTN.R); return safe && s.a.x > x; },
    'anao|monge': k => { const s = setup(k); const x = s.a.x; tap(s, 0, 25, BTN.LP); return lost(s.a) > 0 && Math.abs(s.a.x - x) < 1; },
    'anao|brigao': k => hit(k) > base,
    'anao|samurai': k => hit(k, BTN.LP, 62, {}, s => { stepMatch(s.m, [BTN.BL, BTN.LP]); run(s, 30, BTN.BL); s.d.x = s.a.x + 62; }) > base,
    'anao|cavaleiro': k => taken(k, BTN.HP, 80, {}, s => low(s.a)) < taken(PLAIN, BTN.HP, 80, {}, s => low(s.a)),
    'anao|mistico': k => nth(k, 4) > base + 5,

    'ork|ninja': k => { const air = key => { const s = setup(key, 80); tap(s, BTN.U, 26); s.d.x = s.a.x + 60; const hp = s.d.hp; tap(s, BTN.LP, 30); return hp - s.d.hp; }; return air(k) > air(PLAIN); },
    'ork|monge': k => { const s = setup(k); jabs(s, 7); s.d.x = s.a.x + 80; const hp = s.d.hp; tap(s, BTN.HP, 45); return hp - s.d.hp > heavy; },
    'ork|brigao': k => { const s = setup(k, 80); low(s.a); const hp = s.a.hp; tap(s, BTN.HP, 30); return s.a.hp > hp; },
    'ork|samurai': k => { const s = setup(k, 70); stepMatch(s.m, [BTN.D, 0]); stepMatch(s.m, [BTN.D | BTN.HP, 0]); run(s, 45); return s.d.state === 'stun' && s.d.down > 0; },
    'ork|cavaleiro': k => { const s = setup(k, 80); tap(s, BTN.HP, 30, BTN.BL); const s2 = setup(k, 80); stepMatch(s2.m, [BTN.HP, BTN.BL]); run(s2, 30, 0, BTN.BL); return lost(s2.d) >= 12; },
    'ork|mistico': k => { const s = setup(k); s.a.hp = 1; tap(s, 0, 30, BTN.LP); run(s, 200); return s.m.roundNo === 2 && s.m.fighters[0].cdScale === 0.6; },

    'sombras|ninja': k => hit(k) > base,
    'sombras|monge': k => { let through = 0; for (let n = 0; n < 60; n++) if (taken(k, BTN.LP, 62, { seed: n + 1 }) === 0) through++; return through >= 4 && through <= 24; },
    'sombras|brigao': k => hit(k, BTN.HP, 80) > heavy,
    'sombras|samurai': k => { const s = setup(k, 80); stepMatch(s.m, [BTN.HP, 0]); s.d.x = s.a.x - 70; run(s, 30); return lost(s.d) > 0; },
    'sombras|cavaleiro': k => { const s = setup(k, 300); s.a.burn = 100; s.a.poison = 3; s.a.poisonT = 100; run(s, 90); return lost(s.a) === 0; },
    'sombras|mistico': k => { const s = setup(k); s.a.cd = 100; tap(s, BTN.LP, 10); return s.d.cd >= 20 && s.a.cd < 70; },

    'zumbi|ninja': k => hit(k, BTN.LP, 110, { weapon: 'faca' }) > 0 && hit(PLAIN, BTN.LP, 110, { weapon: 'faca' }) === 0,
    'zumbi|monge': k => { const s = setup(k); stepMatch(s.m, [0, BTN.LP]); let stunned = false; for (let i = 0; i < 25; i++) { stepMatch(s.m, [0, 0]); stunned = stunned || s.a.state === 'stun'; } return lost(s.a) > 0 && !stunned; },
    'zumbi|brigao': k => { const s = setup(k, 58); s.a.hp = 50; tap(s, BTN.LP, 20); return s.a.hp > 55 && lost(s.d) > base; },
    'zumbi|samurai': k => { const s = setup(k); s.a.hp = 2; tap(s, 0, 30, BTN.LP); return s.a.hp === 30 && s.m.phase === 'fight'; },
    'zumbi|cavaleiro': k => { const s = setup(k); tap(s, 0, 25, BTN.LP); return s.d.poison > 0; },
    'zumbi|mistico': k => { const s = setup(k, 300); stepMatch(s.m, [BTN.HP, 0]); let held = false; for (let i = 0; i < 90; i++) { stepMatch(s.m, [0, 0]); held = held || s.d.root > 0; } return held; },

    'dragao|ninja': k => { const air = key => { const s = setup(key, 300); stepMatch(s.m, [BTN.U, 0]); let n = 0; while (n < 200) { stepMatch(s.m, [BTN.U, 0]); n++; if (s.a.onGround) break; } return n; }; return air(k) > air(PLAIN) + 20; },
    'dragao|monge': k => nth(k, 5) >= base + 9,
    'dragao|brigao': k => { const s = setup(k, 70); stepMatch(s.m, [BTN.D, 0]); stepMatch(s.m, [BTN.D | BTN.HP, 0]); s.d.x = s.a.x - 65; run(s, 30); return lost(s.d) > 0; },
    'dragao|samurai': k => { const chip = key => { const s = setup(key, 80); stepMatch(s.m, [BTN.HP, BTN.BL]); run(s, 30, 0, BTN.BL); return lost(s.d); }; return chip(k) >= chip(PLAIN) * 2 - 1; },
    'dragao|cavaleiro': k => taken(k, BTN.HP, 80) < taken(PLAIN, BTN.HP, 80) * 0.7,
    'dragao|mistico': k => { const s = setup(k, 300); low(s.a); stepMatch(s.m, [BTN.WP, 0]); return s.m.projs.some(p => p.big > 1); },

    'ciborgue|ninja': k => { const s = setup(k, 500); const x = s.a.x; stepMatch(s.m, [BTN.R, 0]); run(s, 2); stepMatch(s.m, [BTN.R, 0]); run(s, 12); return s.a.x > x + 80; },
    'ciborgue|monge': k => hit(k, BTN.LP, 62, {}, s => run(s, 70)) > base,
    'ciborgue|brigao': k => { const push = key => { const s = setup(key, 80); tap(s, BTN.HP, 45); return s.d.x - 380; }; return push(k) > push(PLAIN) + 25; },
    'ciborgue|samurai': k => hit(k, BTN.HP, 100) > hit(PLAIN, BTN.HP, 100),
    'ciborgue|cavaleiro': k => { const s = setup(k, 80); tap(s, 0, 40, BTN.HP); s.d.x = s.a.x + 80; const x = s.d.x; tap(s, 0, 40, BTN.HP); return s.d.x > x + 60; },
    'ciborgue|mistico': k => { const s = setup(k, 300); tap(s, BTN.WP, 60); const first = s.a.wcd; if (first !== 0) return false; tap(s, BTN.WP, 1); return s.a.wcd > 400; },

    'demonio|ninja': k => { const s = setup(k); stepMatch(s.m, [BTN.BL, BTN.LP]); run(s, 20, BTN.BL); return s.a.x > s.d.x; },
    'demonio|monge': k => { const s = setup(k, 300); tap(s, BTN.WP, 60); const hp = s.a.hp; tap(s, BTN.WP, 1); return s.a.wcd > 0 && s.a.hp < hp; },
    'demonio|brigao': k => hit(k, BTN.LP, 62, {}, s => low(s.a)) > base,
    'demonio|samurai': k => { const s = setup(k, 300); run(s, 120); return lost(s.a) > 1 && hit(k) > base; },
    'demonio|cavaleiro': k => { const s = setup(k); stepMatch(s.m, [BTN.BL, BTN.LP]); run(s, 20, BTN.BL); return lost(s.d) > 0; },
    'demonio|mistico': k => hit(k, BTN.HP, 80, {}, s => { s.m.scores[0] = 1; }) > heavy,
  };
  const out = {};
  for (const key of Object.keys(SYNERGIES)) out[key] = T[key] ? T[key](key) : false;
  return out;
})()`, ctx);

const all = vm.runInContext('Object.keys(SYNERGIES)', ctx);
let failures = 0;
for (const key of all) {
  const ok = results[key] === true;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${key.padEnd(20)} ${vm.runInContext(`SYNERGIES['${key}'].name`, ctx)}`);
}
console.log(failures ? `\n${failures} of ${all.length} synergies FAILED.` : `\nAll ${all.length} synergies passed.`);
process.exit(failures ? 1 : 0);
