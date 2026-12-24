'use strict';
/* ============================================================
   heroes.js — seeded RNG, hero generation (unique names and hues,
   random stats, specials, passives and a synesthetic signature),
   and validation of heroes received from another player.
   Pure: no DOM access, so it also runs under Node for tests.
   ============================================================ */

class Rng {
  constructor(seed) { this.s = seed >>> 0; }
  next() {
    this.s = (this.s + 0x6D2B79F5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + this.next() * (b - a); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
}

/* Numbers of the specials and passives (balanced with tools/tune-perks.js). */
const PERK = {
  regen: 0.00004,         // share of max life recovered per frame
  thorns: 0.16,           // share of damage sent back
  rage: 0.39, rageAt: 0.5,
  speed: 1.4, haste: 1.22, // Pés leves: walking and attacking
  orb: 5.3, quake: 3.8, blink: 8.8, dash: 7.7, drain: 15, drainHeal: 0.85,
  shieldCut: 0.75, shieldTime: 165,
};
/* life: everyone's life bar is this many times their Vida, so fights last. */
/* skill: the rules that reward timing over button mashing (1 on, 0 off). */
const RULES = { life: 2, skill: 1 };
const SKILL = {
  stale: [1, 0.8, 0.6, 0.45],   // damage and stun of a normal blow repeated again and again
  memory: 120,                  // frames until a blow counts as fresh again
  whiff: 10,                    // extra recovery for hitting nothing
  punished: 8,                  // extra recovery for hitting a guard
  parry: 8,                     // a guard raised this recently parries a close blow
  parryGap: 30,                 // frames off guard before it can parry again
  parryStun: 36,
  counter: 1.3,                 // damage for hitting someone in the middle of an attack
  counterStun: 8,
};

const pct = v => Math.round(v * 100) + '%';

const SPECIALS = [
  { key: 'orb',    name: 'Orbe',          desc: 'Dispara um projétil à frente', cd: 150 },
  { key: 'dash',   name: 'Investida',     desc: 'Avança e golpeia', cd: 120 },
  { key: 'shield', name: 'Escudo',        desc: `Corta ${pct(PERK.shieldCut)} do dano recebido por ${(PERK.shieldTime / 60).toFixed(1).replace('.', ',')} s`, cd: 240 },
  { key: 'drain',  name: 'Dreno',         desc: 'Atravessa a defesa e devolve em vida quase todo o dano causado', cd: 170 },
  { key: 'quake',  name: 'Abalo',         desc: 'Onda no chão; pular evita', cd: 200 },
  { key: 'blink',  name: 'Salto Sombrio', desc: 'Teletransporta atrás do rival e golpeia', cd: 180 },
];

const PASSIVES = [
  { key: 'regen',  name: 'Regeneração', desc: `Recupera ${(PERK.regen * 6000).toFixed(1).replace('.', ',')}% da vida por segundo` },
  { key: 'thorns', name: 'Espinhos',    desc: `Devolve ${pct(PERK.thorns)} do dano recebido` },
  { key: 'berserk',name: 'Fúria',       desc: `+${pct(PERK.rage)} de dano abaixo de ${pct(PERK.rageAt)} de vida` },
  { key: 'swift',  name: 'Pés leves',   desc: `Anda ${pct(PERK.speed - 1)} e ataca ${pct(PERK.haste - 1)} mais rápido; errar custa menos` },
];

const SCALES = {
  major:      [0, 2, 4, 5, 7, 9, 11],
  minor:      [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  wholetone:  [0, 2, 4, 6, 8, 10],
  lydian:     [0, 2, 4, 6, 7, 9, 11],
};
const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];
const SHAPES = ['ring', 'spark', 'shard', 'soft'];
const RARITY_NAMES = ['Comum', 'Incomum', 'Raro', 'Épico', 'Lendário'];

const WAVE_PT = { sine: 'Senoide', triangle: 'Triângulo', square: 'Quadrada', sawtooth: 'Dente-de-serra' };
const SCALE_PT = { major: 'Maior', minor: 'Menor', pentatonic: 'Pentatônica', wholetone: 'Tons inteiros', lydian: 'Lídia' };
const SHAPE_PT = { ring: 'Anel', spark: 'Faísca', shard: 'Estilhaço', soft: 'Névoa' };
const HUE_NAMES = ['Vermelho', 'Laranja', 'Amarelo', 'Lima', 'Verde', 'Turquesa', 'Ciano', 'Azul', 'Índigo', 'Violeta', 'Magenta', 'Rosa'];

const NAME_A = ['Vorn', 'Kael', 'Ith', 'Brann', 'Sable', 'Nyx', 'Thaum', 'Oru', 'Dareth', 'Mire', 'Zephra', 'Hollow',
  'Corvin', 'Lys', 'Gorran', 'Ysolde', 'Rhun', 'Taro', 'Veyl', 'Ashe', 'Kestrel', 'Morrow', 'Yan', 'Tarek', 'Silas',
  'Ember', 'Ilka', 'Quill', 'Vesper', 'Drazen'];
const NAME_B = ['wick', 'ash', 'mar', 'thor', 'vell', 'rune', 'crow', 'dren', 'sol', 'kai', 'bane', 'fyr', 'rook', 'mire', 'nox', 'ryn', 'vex', 'sabre'];
const TITLES = ['o Mudo', 'da Maré', 'Sangrento', 'de Vidro', 'o Eco', 'da Tempestade', 'Sem Sombra', 'o Ferreiro',
  'da Aurora', 'Pálido', 'o Vigia', 'Cinzento'];

function hueDist(a, b) {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}
function hueName(hue) {
  const h = ((hue % 360) + 360) % 360;
  return HUE_NAMES[Math.floor(h / 30) % 12];
}
function synText(h) {
  return `${hueName(h.syn.hue)} · ${WAVE_PT[h.syn.wave]} · ${SCALE_PT[h.syn.scale]} · ${SHAPE_PT[h.syn.shape]}`;
}

/* Generates one hero. `taken` = { names: Set, hues: number[] } of heroes
   that must stay distinct from this one (name must be new; hue must be at
   least 14° away from every hue in `taken.hues`). */
function makeHero(rng, taken) {
  let name = '', guard = 0;
  do {
    name = `${rng.pick(NAME_A)}${rng.pick(NAME_B)} ${rng.pick(TITLES)}`;
  } while (taken.names.has(name) && ++guard < 5000);

  // element first, then a hue inside its range, so all elements are equally likely
  const el = rng.pick(ELEMENTS);
  let hue = 0; guard = 0;
  do {
    hue = (el.from + rng.int(0, (el.to - el.from + 360) % 360 - 1)) % 360;
  } while (taken.hues.some(h => hueDist(h, hue) < 14) && ++guard < 200);

  const r2 = v => Math.round(v * 100) / 100;
  const stats = {
    hp: rng.int(85, 135),
    spd: r2(rng.range(2.4, 4.2)),
    jump: r2(rng.range(9, 13.5)),
    dmg: r2(rng.range(0.8, 1.35)),
    reach: r2(rng.range(0.9, 1.3)),
    weight: r2(rng.range(0.8, 1.3)),
    aspd: r2(rng.range(0.85, 1.25)),
  };
  const special = rng.pick(SPECIALS).key;
  const passive = rng.pick(PASSIVES).key;
  const syn = {
    hue,
    wave: rng.pick(WAVES),
    scale: rng.pick(Object.keys(SCALES)),
    root: rng.int(110, 260),
    shape: rng.pick(SHAPES),
  };
  // rarity from how far the rolled stats sit above their base ranges
  const score = ((stats.hp - 85) / 50 + (stats.spd - 2.4) / 1.8 + (stats.dmg - 0.8) / 0.55 +
    (stats.reach - 0.9) / 0.4 + (stats.aspd - 0.85) / 0.4 + (stats.weight - 0.8) / 0.5) / 6;
  // cut points give about 25% / 25% / 25% / 19% / 6%
  const rarity = [0.42, 0.5, 0.58, 0.69].filter(c => score >= c).length;
  const weapon = rng.pick(WEAPONS).key;
  const race = rng.pick(RACES).key;
  return { name, rarity, stats, special, passive, weapon, race, style: styleFor(name, hue), syn };
}

/* Accepts only well-formed heroes (used for saves and for data received
   from the other player). Returns a clean copy or null. */
function sanitizeHero(h) {
  if (!h || typeof h !== 'object') return null;
  const num = (v, lo, hi) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
  };
  const s = h.stats || {};
  const stats = {
    hp: num(s.hp, 50, 250), spd: num(s.spd, 1, 8), jump: num(s.jump, 4, 20), dmg: num(s.dmg, 0.3, 3),
    reach: num(s.reach, 0.5, 2), weight: num(s.weight, 0.5, 3), aspd: num(s.aspd, 0.4, 2),
  };
  if (Object.values(stats).some(v => v === null)) return null;
  const sy = h.syn || {};
  const hue = num(sy.hue, 0, 359), root = num(sy.root, 50, 600);
  if (hue === null || root === null || !WAVES.includes(sy.wave) || !SCALES[sy.scale] || !SHAPES.includes(sy.shape)) return null;
  if (!SPECIALS.some(x => x.key === h.special) || !PASSIVES.some(x => x.key === h.passive)) return null;
  if (typeof h.name !== 'string' || h.name.length < 1 || h.name.length > 60) return null;
  const rarity = num(h.rarity, 0, 4);
  if (rarity === null) return null;
  // saves from before weapons existed get one fixed by the hero's name
  const weapon = WEAPONS.some(w => w.key === h.weapon) ? h.weapon
    : WEAPONS[[...h.name].reduce((n, c) => n + c.charCodeAt(0), 0) % WEAPONS.length].key;
  const race = RACES.some(r => r.key === h.race) ? h.race
    : RACES[[...h.name].reduce((n, c) => n + c.charCodeAt(0) * 7, 0) % RACES.length].key;
  const style = STYLES.includes(h.style) ? h.style : styleFor(h.name, hue);
  return {
    name: h.name, rarity, stats, special: h.special, passive: h.passive, weapon, race, style,
    syn: { hue, wave: sy.wave, scale: sy.scale, root, shape: sy.shape },
  };
}
