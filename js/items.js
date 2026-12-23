/* ============================================================
   items.js — elements, rarities, procedural weapon/armor
   generation, set bonuses, status effect definitions.
   ============================================================ */
'use strict';

/* ---------- Elements ---------- */
const ELEMENTS = {
  fire:      { name: 'Fire',      color: '#ff6b35', color2: '#ffd166', icon: '🔥' },
  ice:       { name: 'Ice',       color: '#7fdbff', color2: '#e0fbff', icon: '❄' },
  lightning: { name: 'Lightning', color: '#ffe66d', color2: '#b8f3ff', icon: '⚡' },
  earth:     { name: 'Earth',     color: '#c68b59', color2: '#8a5a34', icon: '⛰' },
  wind:      { name: 'Wind',      color: '#b8f2c9', color2: '#e6fff0', icon: '🌪' },
  water:     { name: 'Water',     color: '#4da3ff', color2: '#a8d8ff', icon: '💧' },
  poison:    { name: 'Poison',    color: '#9bde3c', color2: '#5a8f1e', icon: '☠' },
  dark:      { name: 'Dark',      color: '#9b5de5', color2: '#3c1361', icon: '🌑' },
  light:     { name: 'Light',     color: '#fff3b0', color2: '#ffffff', icon: '✨' },
  void:      { name: 'Void',      color: '#f15bb5', color2: '#1a0533', icon: '🕳' },
};
const ELEMENT_KEYS = Object.keys(ELEMENTS);

/* Elemental reactions: [statusOnTarget][incomingElement] -> reaction */
const REACTIONS = {
  wet:    { lightning: { name: 'ELECTROCUTE', mult: 2.0, status: 'shock', aoe: 150, color: '#ffe66d' },
            ice:       { name: 'DEEP FREEZE', mult: 1.3, status: 'freeze', aoe: 0, color: '#7fdbff' } },
  burn:   { wind:      { name: 'FIRESTORM',   mult: 1.7, status: 'burn', aoe: 170, color: '#ff6b35' },
            ice:       { name: 'THERMAL SHOCK', mult: 1.6, status: null, aoe: 90, color: '#e0fbff' },
            poison:    { name: 'TOXIC BLAST', mult: 1.8, status: 'poisoned', aoe: 150, color: '#9bde3c' } },
  poisoned:{ fire:     { name: 'TOXIC BLAST', mult: 1.8, status: 'burn', aoe: 150, color: '#9bde3c' } },
  chill:  { fire:      { name: 'MELT',        mult: 1.6, status: null, aoe: 0, color: '#ffd166' },
            water:     { name: 'DEEP FREEZE', mult: 1.2, status: 'freeze', aoe: 0, color: '#7fdbff' } },
  shock:  { water:     { name: 'CONDUCT',     mult: 1.6, status: 'shock', aoe: 170, color: '#b8f3ff' },
            earth:     { name: 'DISCHARGE',   mult: 1.5, status: 'stun', aoe: 110, color: '#c68b59' } },
  cursed: { light:     { name: 'PURGE',       mult: 2.2, status: null, aoe: 130, color: '#fff3b0' } },
  radiant:{ dark:      { name: 'ANNIHILATE',  mult: 2.4, status: null, aoe: 160, color: '#f15bb5' } },
};
/* status a hit element leaves behind for future reactions */
const ELEMENT_MARK = {
  fire: 'burn', ice: 'chill', lightning: 'shock', water: 'wet',
  poison: 'poisoned', dark: 'cursed', light: 'radiant', wind: null, earth: null, void: null,
};

/* ---------- Status effects ---------- */
const STATUS_DEFS = {
  burn:     { name: 'Burn',     icon: '🔥', color: '#ff6b35', dur: 4,   dot: 0.03 },
  chill:    { name: 'Chill',    icon: '❄',  color: '#7fdbff', dur: 4,   slowMove: 0.45 },
  freeze:   { name: 'Frozen',   icon: '🧊', color: '#b0eaff', dur: 2.2, frozen: true },
  shock:    { name: 'Shock',    icon: '⚡', color: '#ffe66d', dur: 4,   shockVuln: 1.2 },
  wet:      { name: 'Wet',      icon: '💧', color: '#4da3ff', dur: 6 },
  bleed:    { name: 'Bleeding', icon: '🩸', color: '#ff2244', dur: 5,   dot: 0.025 },
  poisoned: { name: 'Poison',   icon: '☠',  color: '#9bde3c', dur: 6,   dot: 0.02 },
  cursed:   { name: 'Curse',    icon: '🌑', color: '#9b5de5', dur: 6,   dmgTakenMult: 1.25 },
  radiant:  { name: 'Radiant',  icon: '✨', color: '#fff3b0', dur: 6 },
  slow:     { name: 'Slow',     icon: '🐌', color: '#8899aa', dur: 3.5, slowMove: 0.4 },
  blind:    { name: 'Blind',    icon: '🌫', color: '#667788', dur: 4,   missChance: 0.5 },
  silence:  { name: 'Silence',  icon: '🔇', color: '#aa77cc', dur: 5,   silence: true },
  weakness: { name: 'Weakness', icon: '📉', color: '#cc8866', dur: 5,   dmgDealtMult: 0.6 },
  armorbreak:{ name: 'Armor Break', icon: '🛡', color: '#ff9c3f', dur: 6, defMult: 0.35 },
  stun:     { name: 'Stunned',  icon: '💫', color: '#ffd166', dur: 1.4, frozen: true },
};

/* ---------- Rarities ---------- */
const RARITIES = [
  { id: 0, name: 'Common',    color: '#b8bcc8', glow: 'rgba(184,188,200,0.25)', mult: 1.00, w: 100 },
  { id: 1, name: 'Uncommon',  color: '#6fe08a', glow: 'rgba(111,224,138,0.3)',  mult: 1.18, w: 60 },
  { id: 2, name: 'Rare',      color: '#57a8ff', glow: 'rgba(87,168,255,0.35)',  mult: 1.40, w: 32 },
  { id: 3, name: 'Epic',      color: '#c77dff', glow: 'rgba(199,125,255,0.4)',  mult: 1.68, w: 15 },
  { id: 4, name: 'Legendary', color: '#ffb347', glow: 'rgba(255,179,71,0.5)',   mult: 2.05, w: 6 },
  { id: 5, name: 'Mythic',    color: '#ff5b7f', glow: 'rgba(255,91,127,0.55)',  mult: 2.5,  w: 2.2 },
  { id: 6, name: 'Ancient',   color: '#6dffd8', glow: 'rgba(109,255,216,0.6)',  mult: 3.0,  w: 0.8 },
  { id: 7, name: 'Divine',    color: '#fff3b0', glow: 'rgba(255,243,176,0.7)',  mult: 3.7,  w: 0.25 },
];

function rollRarity(luck = 0) {
  const table = RARITIES.map(r => ({ r, w: r.w * (r.id >= 2 ? 1 + luck : 1) }));
  return R.weighted(table).r;
}

/* ---------- Weapon classes ---------- */
/* speed: attacks per second base | range/arc: hitbox | combo: step types */
const WEAPON_CLASSES = {
  sword:      { name: 'Sword',       icon: '🗡', dmg: 14, speed: 1.30, range: 78,  arc: 1.1, weight: 4, crit: 0.08, combo: ['L','L','L','H'], style: 'Balanced flow' },
  katana:     { name: 'Katana',      icon: '⚔', dmg: 13, speed: 1.55, range: 84,  arc: 1.2, weight: 3, crit: 0.14, combo: ['L','L','L','L','H'], style: 'Iaijutsu rush' },
  greatsword: { name: 'Great Sword', icon: '🗡', dmg: 26, speed: 0.72, range: 100, arc: 1.5, weight: 9, crit: 0.06, combo: ['L','H','H'], style: 'Colossal arcs' },
  axe:        { name: 'Axe',         icon: '🪓', dmg: 20, speed: 0.95, range: 74,  arc: 1.2, weight: 7, crit: 0.09, combo: ['L','L','H'], style: 'Savage chops' },
  hammer:     { name: 'Hammer',      icon: '🔨', dmg: 30, speed: 0.60, range: 80,  arc: 1.3, weight: 10, crit: 0.05, combo: ['H','H'], style: 'Seismic crush' },
  spear:      { name: 'Spear',       icon: '🔱', dmg: 15, speed: 1.15, range: 118, arc: 0.5, weight: 5, crit: 0.08, combo: ['L','L','L','H'], style: 'Piercing thrusts' },
  scythe:     { name: 'Scythe',      icon: '⚰', dmg: 19, speed: 0.95, range: 102, arc: 1.7, weight: 6, crit: 0.11, combo: ['L','H','L','H'], style: 'Reaping sweeps' },
  dagger:     { name: 'Dagger',      icon: '🔪', dmg: 8,  speed: 2.20, range: 52,  arc: 0.8, weight: 1, crit: 0.20, combo: ['L','L','L','L','L','H'], style: 'Shredding stabs' },
  dualdaggers:{ name: 'Dual Daggers',icon: '⚔', dmg: 7,  speed: 2.60, range: 54,  arc: 0.9, weight: 2, crit: 0.22, combo: ['L','L','L','L','L','L','H'], style: 'Twin frenzy' },
  claws:      { name: 'Claws',       icon: '🐾', dmg: 9,  speed: 2.30, range: 50,  arc: 1.0, weight: 2, crit: 0.18, combo: ['L','L','L','H','H'], style: 'Feral rip' },
  whip:       { name: 'Whip',        icon: '➰', dmg: 12, speed: 1.25, range: 150, arc: 0.9, weight: 3, crit: 0.10, combo: ['L','L','H'], style: 'Lashing reach' },
  bow:        { name: 'Bow',         icon: '🏹', dmg: 13, speed: 1.10, range: 640, arc: 0, weight: 3, crit: 0.15, combo: ['L','L','H'], style: 'Deadeye volley', ranged: true, projSpeed: 900 },
  staff:      { name: 'Magic Staff', icon: '🪄', dmg: 15, speed: 0.95, range: 560, arc: 0, weight: 4, crit: 0.10, combo: ['L','L','H'], style: 'Arcane barrage', ranged: true, projSpeed: 620, magic: true },
  gun:        { name: 'Gun',         icon: '🔫', dmg: 11, speed: 1.70, range: 700, arc: 0, weight: 3, crit: 0.13, combo: ['L','L','L','H'], style: 'Gunslinger', ranged: true, projSpeed: 1300 },
  gauntlets:  { name: 'Gauntlets',   icon: '🥊', dmg: 10, speed: 2.00, range: 48,  arc: 1.0, weight: 4, crit: 0.12, combo: ['L','L','L','L','H'], style: 'Pummel chain' },
};
const WEAPON_KEYS = Object.keys(WEAPON_CLASSES);

/* ---------- Passive pools ---------- */
const WEAPON_PASSIVES = [
  { id: 'lifesteal',  name: 'Vampiric',   desc: 'Heal for 6% of damage dealt', v: 0.06 },
  { id: 'bleedcrit',  name: 'Serrated',   desc: 'Crits cause Bleeding', v: 1 },
  { id: 'soulhunger', name: 'Soul Hunger',desc: '+35% souls from kills', v: 0.35 },
  { id: 'chainlight', name: 'Storm Brand',desc: '15% chance: chain lightning on hit', v: 0.15 },
  { id: 'frostnova',  name: 'Frost Core', desc: 'Heavy attacks chill enemies', v: 1 },
  { id: 'berserk',    name: 'Berserker',  desc: '+30% damage below 35% HP', v: 0.30 },
  { id: 'executioner',name: 'Headsman',   desc: '+40% damage to staggered foes', v: 0.40 },
  { id: 'swift',      name: 'Featherlight',desc: '+12% attack speed', v: 0.12 },
  { id: 'brutal',     name: 'Brutal',     desc: '+50% critical damage', v: 0.50 },
  { id: 'staminaflow',name: 'Flowstate',  desc: 'Hits restore 3 stamina', v: 3 },
  { id: 'manathirst', name: 'Manathirst', desc: 'Hits restore 2 mana', v: 2 },
  { id: 'comboking',  name: 'Crescendo',  desc: '+1.5% damage per combo hit (max 45%)', v: 0.015 },
];
const ARMOR_PASSIVES = [
  { id: 'thorns',     name: 'Thorns',       desc: 'Reflect 12% of damage taken', v: 0.12 },
  { id: 'regen',      name: 'Rejuvenation', desc: 'Regenerate 1.5 HP per second', v: 1.5 },
  { id: 'stamregen',  name: 'Second Wind',  desc: '+25% stamina regen', v: 0.25 },
  { id: 'manaregen',  name: 'Clarity',      desc: '+30% mana regen', v: 0.30 },
  { id: 'tough',      name: 'Bulwark',      desc: '+12% max HP', v: 0.12 },
  { id: 'dodgemaster',name: 'Ghost Step',   desc: '+30% dodge roll i-frames', v: 0.30 },
  { id: 'ironwill',   name: 'Iron Will',    desc: '25% shorter stagger on you', v: 0.25 },
  { id: 'luck',       name: 'Fortune',      desc: '+15% better loot', v: 0.15 },
  { id: 'sturdyblock',name: 'Stonewall',    desc: 'Blocks cost 30% less stamina', v: 0.30 },
  { id: 'swiftboots', name: 'Windrunner',   desc: '+10% move speed', v: 0.10 },
  { id: 'xpboost',    name: 'Scholar',      desc: '+20% experience', v: 0.20 },
  { id: 'elemward',   name: 'Warding',      desc: '+15% all elemental resistance', v: 0.15 },
];

/* ---------- Armor sets ---------- */
const ARMOR_SETS = {
  dragon:   { name: 'Dragon',   color: '#ff6b35', bonus2: '+15% Fire damage & burn chance', bonus4: '+40% Critical damage, attacks may ignite' },
  knight:   { name: 'Knight',   color: '#b8bcc8', bonus2: '+20% Defense', bonus4: 'Perfect block window +80%' },
  assassin: { name: 'Assassin', color: '#9b5de5', bonus2: '+10% Crit chance', bonus4: '+25% dash speed, dash costs less stamina' },
  mage:     { name: 'Mage',     color: '#4da3ff', bonus2: '+50% Mana regen', bonus4: '+35% Element power' },
  titan:    { name: 'Titan',    color: '#c68b59', bonus2: '+15% Max HP', bonus4: 'Immune to knockback' },
  storm:    { name: 'Storm',    color: '#ffe66d', bonus2: '+12% attack speed', bonus4: 'Crits trigger chain lightning' },
};
const SET_KEYS = Object.keys(ARMOR_SETS);

const ARMOR_SLOTS = [
  { id: 'helmet',   name: 'Helmet',   icon: '🪖' },
  { id: 'chest',    name: 'Chest',    icon: '🛡' },
  { id: 'gloves',   name: 'Gloves',   icon: '🧤' },
  { id: 'boots',    name: 'Boots',    icon: '🥾' },
  { id: 'cape',     name: 'Cape',     icon: '🧣' },
  { id: 'belt',     name: 'Belt',     icon: '➰' },
  { id: 'shoulders',name: 'Shoulders',icon: '💠' },
  { id: 'ring1',    name: 'Ring 1',   icon: '💍' },
  { id: 'ring2',    name: 'Ring 2',   icon: '💍' },
  { id: 'amulet',   name: 'Amulet',   icon: '📿' },
  { id: 'artifact', name: 'Artifact', icon: '🔮' },
];

/* ---------- Name generation ---------- */
const NAME_PREFIX = ['Grim', 'Storm', 'Blood', 'Night', 'Iron', 'Ash', 'Frost', 'Soul', 'Doom', 'Star', 'Rune', 'Shadow', 'Ember', 'Void', 'Thorn', 'Wolf', 'Raven', 'Dread', 'Sun', 'Moon'];
const NAME_SUFFIX = ['bane', 'fang', 'reaver', 'song', 'brand', 'howl', 'render', 'whisper', 'edge', 'oath', 'fall', 'piercer', 'mourne', 'grasp', 'kiss', 'warden'];
const NAME_TITLE = ['of the Fallen King', 'of Endless Night', 'of the First Flame', 'of Broken Chains', 'of the Deep', 'of Silent Oaths', 'of the Last Dawn', 'of Howling Winds', 'of Buried Gods', 'of the Red Wastes'];

function genItemName(rarity) {
  let n = R.pick(NAME_PREFIX) + R.pick(NAME_SUFFIX);
  if (rarity.id >= 4) n += ' ' + R.pick(NAME_TITLE);
  return n;
}

/* Unique item ids. Game.restoreRun bumps this past any loaded id. */
let _itemUid = 1;

/* ---------- Weapon generation ---------- */
function genWeapon(depth = 1, luck = 0, forceClass = null) {
  const clsKey = forceClass || R.pick(WEAPON_KEYS);
  const cls = WEAPON_CLASSES[clsKey];
  const rarity = rollRarity(luck);
  const depthMult = 1 + (depth - 1) * 0.35;
  const variance = R.range(0.9, 1.12);
  const elem = (rarity.id >= 1 && R.chance(0.30 + rarity.id * 0.11)) ? R.pick(ELEMENT_KEYS) : null;
  const passive = rarity.id >= 2 ? R.pick(WEAPON_PASSIVES) : null;
  const wpn = {
    uid: _itemUid++,
    kind: 'weapon',
    cls: clsKey,
    name: genItemName(rarity),
    rarity: rarity.id,
    dmg: Math.round(cls.dmg * rarity.mult * depthMult * variance),
    speed: +(cls.speed * R.range(0.92, 1.1) * (1 + rarity.id * 0.02)).toFixed(2),
    crit: +(cls.crit + rarity.id * 0.012 + R.range(0, 0.03)).toFixed(3),
    critDmg: +(1.5 + rarity.id * 0.08 + R.range(0, 0.25)).toFixed(2),
    weight: cls.weight,
    element: elem,
    passive: passive ? { ...passive } : null,
    durability: 100, maxDurability: 100,
    depth,
  };
  wpn.power = computeItemPower(wpn);
  return validateItem(wpn);
}

/* ---------- Armor generation ---------- */
function genArmor(depth = 1, luck = 0, forceSlot = null) {
  const slot = forceSlot || R.pick(ARMOR_SLOTS).id;
  const rarity = rollRarity(luck);
  const depthMult = 1 + (depth - 1) * 0.3;
  const isJewel = slot === 'ring1' || slot === 'ring2' || slot === 'amulet' || slot === 'artifact';
  const baseDef = isJewel ? 1 : ({ helmet: 5, chest: 8, gloves: 3, boots: 3, cape: 2, belt: 2, shoulders: 4 }[slot] || 3);
  const setKey = (!isJewel && rarity.id >= 1 && R.chance(0.4)) ? R.pick(SET_KEYS) : null;
  const elem = R.chance(0.5) ? R.pick(ELEMENT_KEYS) : null;
  const item = {
    uid: _itemUid++,
    kind: 'armor',
    slot,
    name: (setKey ? ARMOR_SETS[setKey].name + ' ' : '') + genItemName(rarity),
    rarity: rarity.id,
    def: Math.round(baseDef * rarity.mult * depthMult * R.range(0.85, 1.2)),
    weight: isJewel ? 0 : Math.max(1, Math.round(baseDef * 0.6)),
    resist: elem ? { elem, v: +(0.08 + rarity.id * 0.03 + R.range(0, 0.05)).toFixed(2) } : null,
    passive: (rarity.id >= 2 || isJewel) ? { ...R.pick(ARMOR_PASSIVES) } : null,
    set: setKey,
    durability: 100, maxDurability: 100,
    depth,
  };
  item.power = computeItemPower(item);
  return validateItem(item);
}

function computeItemPower(it) {
  if (it.kind === 'weapon') {
    return Math.round(it.dmg * it.speed * (1 + it.crit * it.critDmg) * (it.element ? 1.15 : 1) * (it.passive ? 1.1 : 1));
  }
  return Math.round(it.def * 3 + (it.resist ? it.resist.v * 40 : 0) + (it.passive ? 12 : 0) + (it.set ? 8 : 0) + it.rarity * 5);
}

/* Validation: clamp every generated number into a sane range (bug prevention) */
function validateItem(it) {
  if (it.kind === 'weapon') {
    it.dmg = clamp(it.dmg || 1, 1, 99999);
    it.speed = clamp(it.speed || 1, 0.3, 5);
    it.crit = clamp(it.crit || 0, 0, 0.8);
    it.critDmg = clamp(it.critDmg || 1.5, 1.1, 6);
    if (!WEAPON_CLASSES[it.cls]) it.cls = 'sword';
  } else {
    it.def = clamp(it.def || 0, 0, 9999);
    if (!ARMOR_SLOTS.some(s => s.id === it.slot)) it.slot = 'chest';
  }
  it.rarity = clamp(it.rarity | 0, 0, RARITIES.length - 1);
  it.durability = clamp(it.durability ?? 100, 0, it.maxDurability || 100);
  return it;
}

/* Which equipment slot an item may occupy. Rings fit either ring slot. */
function slotAccepts(slotId, item) {
  if (!item) return false;
  if (item.kind === 'weapon') return slotId === 'weapon';
  if (slotId === 'ring1' || slotId === 'ring2') return item.slot === 'ring1' || item.slot === 'ring2';
  return item.slot === slotId;
}

function itemIcon(it) {
  if (!it) return '';
  if (it.kind === 'weapon') return WEAPON_CLASSES[it.cls].icon;
  const s = ARMOR_SLOTS.find(a => a.id === it.slot);
  return s ? s.icon : '❔';
}

/* Count set pieces among equipped armor -> active bonus tiers */
function computeSetCounts(equip) {
  const counts = {};
  for (const k in equip) {
    const it = equip[k];
    if (it && it.kind === 'armor' && it.set) counts[it.set] = (counts[it.set] || 0) + 1;
  }
  return counts;
}

/* ---------- Loot roll ---------- */
function genLoot(depth, luck, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(R.chance(0.42) ? genWeapon(depth, luck) : genArmor(depth, luck));
  }
  return out;
}
