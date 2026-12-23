/* ============================================================
   script.js — Game orchestrator.
   Run lifecycle, procedural arenas + modifiers, wave/boss flow,
   rewards, combo ranks, achievements, save system (localStorage
   with validation), render pipeline (parallax, bloom, vignette)
   and the fixed-step-free main loop with delta time.
   ============================================================ */
'use strict';

/* ---------- Constants & content tables ---------- */
const SAVE_KEY = 'blade_reborn_v1';
const RUN_KEY = 'blade_reborn_run_v1';
const MAX_INVENTORY = 60;
const COMBO_DECAY = 2.4;          // seconds a combo survives without a hit
const AUTOSAVE_EVERY = 8;         // seconds between automatic saves
const RUN_STATES = ['playing', 'paused', 'inventory', 'skills', 'victory'];
const EQUIP_SLOTS = ['weapon', 'helmet', 'chest', 'gloves', 'boots', 'cape', 'belt', 'shoulders', 'ring1', 'ring2', 'amulet', 'artifact'];
const MAX_ENEMIES_ALIVE = 24;

const META_UPGRADES = [
  { id: 'might',     name: 'Might',     icon: '⚔', desc: '+6% damage per rank',            max: 10, baseCost: 30, costGrowth: 18 },
  { id: 'vitality',  name: 'Vitality',  icon: '❤', desc: '+8% max HP per rank',            max: 10, baseCost: 30, costGrowth: 18 },
  { id: 'fortune',   name: 'Fortune',   icon: '🍀', desc: '+12% loot luck per rank',        max: 8,  baseCost: 45, costGrowth: 25 },
  { id: 'greed',     name: 'Greed',     icon: '☄', desc: '+15% souls per rank',            max: 8,  baseCost: 45, costGrowth: 25 },
  { id: 'endurance', name: 'Endurance', icon: '⚡', desc: '+10% stamina regen per rank',    max: 6,  baseCost: 35, costGrowth: 20 },
];

const ACHIEVEMENTS = [
  { id: 'first_blood',  name: 'First Blood',          desc: 'Defeat an enemy',              test: m => m.totalKills >= 1 },
  { id: 'exterminator', name: 'Exterminator',         desc: 'Defeat 250 enemies',           test: m => m.totalKills >= 250 },
  { id: 'crown',        name: 'Crown Breaker',        desc: 'Defeat a guardian',            test: m => m.lifetime.bosses >= 1 },
  { id: 'deep',         name: 'Deep Diver',           desc: 'Reach Arena 5',                test: m => m.bestDepth >= 5 },
  { id: 'timed',        name: 'Timed to Perfection',  desc: 'Land 25 perfect blocks',       test: m => m.lifetime.perfectBlocks >= 25 },
  { id: 'executioner',  name: 'Mercy Is Weakness',    desc: 'Execute 10 foes',              test: m => m.lifetime.executions >= 10 },
  { id: 'untouchable',  name: 'Untouchable',          desc: 'Reach SSS combo rank',         test: m => m.bestCombo >= 50 },
  { id: 'legend',       name: 'Legend Hunter',        desc: 'Find a Legendary item',        test: m => m.lifetime.legendary >= 1 },
];

const COMBO_RANKS = [
  { min: 0,  name: 'C',   color: '#9aa2c9' },
  { min: 5,  name: 'B',   color: '#6fe08a' },
  { min: 12, name: 'A',   color: '#57a8ff' },
  { min: 20, name: 'S',   color: '#c77dff' },
  { min: 35, name: 'SS',  color: '#ffb347' },
  { min: 50, name: 'SSS', color: '#ff5b7f' },
];

/* Procedural arena themes. Each run picks randomly among them. */
const ARENA_THEMES = [
  { name: 'Ashen Colosseum', sky: ['#2a1320', '#0b0610'], ground: '#3a2a2a', accent: '#ff7a4d', deco: 'pillars' },
  { name: 'Frozen Spire',    sky: ['#16304a', '#05101c'], ground: '#2a3f57', accent: '#8fe6ff', deco: 'spires' },
  { name: 'Sunken Temple',   sky: ['#103a3a', '#041414'], ground: '#1f3c3a', accent: '#5ff0c8', deco: 'pillars' },
  { name: 'Verdant Ruins',   sky: ['#1d3a1f', '#06140a'], ground: '#2d3d22', accent: '#b8ff6b', deco: 'trees' },
  { name: 'Void Rift',       sky: ['#1c0a2e', '#030008'], ground: '#241233', accent: '#f15bb5', deco: 'crystals' },
  { name: 'Storm Peaks',     sky: ['#202c44', '#070b16'], ground: '#2b3140', accent: '#ffe66d', deco: 'spires' },
  { name: 'Blood Crypt',     sky: ['#2e0a0e', '#0a0204'], ground: '#3b1717', accent: '#ff3b5c', deco: 'crystals' },
];

/* Arena modifiers: change the rules of one arena. */
const ARENA_MODIFIERS = [
  { id: 'storm',    name: 'Storm',       desc: 'Lightning strikes the arena' },
  { id: 'bloodmoon',name: 'Blood Moon',  desc: 'Enemies deal +30% damage' },
  { id: 'lowgrav',  name: 'Low Gravity', desc: 'Jumps float longer' },
  { id: 'swift',    name: 'Hasted Foes', desc: 'Enemies move 20% faster' },
  { id: 'none',     name: 'Calm',        desc: 'No modifiers' },
];

/* ---------- Small helpers ---------- */
function hexA(hex, a) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1).toFixed(3)})`;
}
function hasOwn(obj, key) { return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key); }
function clampNum(v, lo, hi, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? clamp(n, lo, hi) : fallback;
}
function formatTime(sec) {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function newStats() {
  return { kills: 0, dmgDealt: 0, dmgTaken: 0, perfectBlocks: 0, executions: 0, bosses: 0, souls: 0, bestCombo: 0 };
}
function defaultMeta() {
  const upgrades = {};
  for (const u of META_UPGRADES) upgrades[u.id] = 0;
  const lifetime = { perfectBlocks: 0, executions: 0, bosses: 0, legendary: 0, runs: 0 };
  return {
    v: 1, souls: 0, upgrades,
    settings: { master: 0.7, music: 0.45, shake: true, dmgnum: true },
    bestDepth: 0, totalKills: 0, bestCombo: 0, achievements: {}, lifetime,
  };
}

/* Validate a loaded item. Rejects anything malformed or unknown so
   a hand-edited save can never create broken or duplicated gear. */
function sanitizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const uid = Number(raw.uid);
  if (!Number.isInteger(uid) || uid <= 0) return null;
  const rarity = Number(raw.rarity);
  if (!Number.isInteger(rarity) || rarity < 0 || rarity >= RARITIES.length) return null;
  const power = Number(raw.power);
  const durability = Number(raw.durability);
  const maxDurability = Number(raw.maxDurability) || 100;
  if (!Number.isFinite(power) || !Number.isFinite(durability)) return null;
  const base = {
    uid, rarity, power: Math.max(0, power),
    name: typeof raw.name === 'string' ? raw.name.slice(0, 60) : 'Relic',
    durability: clamp(durability, 0, maxDurability), maxDurability,
    depth: clampNum(raw.depth, 1, 9999, 1),
  };
  const sanitizePassive = (p, pool) => {
    if (!p || typeof p !== 'object') return null;
    const def = pool.find(x => x.id === p.id);
    return def ? { ...def } : null;
  };
  let item = null;
  if (raw.kind === 'weapon') {
    if (!hasOwn(WEAPON_CLASSES, raw.cls)) return null;
    const nums = [raw.dmg, raw.speed, raw.crit, raw.critDmg, raw.weight].map(Number);
    if (!nums.every(Number.isFinite)) return null;
    const element = raw.element || null;
    if (element && !hasOwn(ELEMENTS, element)) return null;
    item = {
      ...base, kind: 'weapon', cls: raw.cls,
      dmg: nums[0], speed: nums[1], crit: nums[2], critDmg: nums[3], weight: nums[4],
      element, passive: sanitizePassive(raw.passive, WEAPON_PASSIVES),
    };
  } else if (raw.kind === 'armor') {
    if (!ARMOR_SLOTS.some(s => s.id === raw.slot)) return null;
    const def = Number(raw.def), weight = Number(raw.weight);
    if (!Number.isFinite(def) || !Number.isFinite(weight)) return null;
    let resist = null;
    if (raw.resist) {
      const v = Number(raw.resist.v);
      if (!hasOwn(ELEMENTS, raw.resist.elem) || !Number.isFinite(v)) return null;
      resist = { elem: raw.resist.elem, v: clamp(v, 0, 0.6) };
    }
    const set = raw.set || null;
    if (set && !hasOwn(ARMOR_SETS, set)) return null;
    item = {
      ...base, kind: 'armor', slot: raw.slot, def, weight, resist, set,
      passive: sanitizePassive(raw.passive, ARMOR_PASSIVES),
    };
  } else {
    return null;
  }
  return validateItem(item);
}

/* =====================================================================
   Game
   ===================================================================== */
class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.bloomCanvas = document.createElement('canvas');
    this.bctx = this.bloomCanvas.getContext('2d');
    this.hud = document.getElementById('hud');

    this.input = new Input();
    this.camera = new Camera();
    this.particles = new ParticleSystem(900);
    this.ftext = new FloatTextPool(80);

    this.projPool = [];
    for (let i = 0; i < 220; i++) this.projPool.push(new Projectile());

    this.meta = this.loadMeta();
    this.settings = this.meta.settings;
    this.camera.enabled = this.settings.shake;
    this.ftext.enabled = this.settings.dmgnum;

    this.COMBO_DECAY = COMBO_DECAY;
    this.combo = { count: 0, dmg: 0, timer: 0, lastRank: 0 };

    this.state = 'menu';
    this.prevState = 'menu';
    this.run = null;
    this.player = null;
    this.arena = null;
    this.enemies = [];
    this.spawnQueue = [];
    this.pendingStrikes = [];
    this.boss = null;
    this.depth = 1;
    this.wave = 1;
    this.wavesPerDepth = 3;
    this.wavePhase = 'none';
    this.phaseT = 0;
    this.stormT = 0;
    this.stats = newStats();
    this.gameTime = 0;
    this.time = 0;
    this.hitstopT = 0;
    this.slowT = 0;
    this.slowScale = 1;
    this.dyingT = 0;
    this.zoomBase = 1;
    this.zoomBoost = 1;
    this.width = 0; this.height = 0; this.dpr = 1;
    this._autosaveT = 0;
    this._ambientT = 0;
    this._last = 0;
    this._unloadBound = false;
    this._hudOn = false;
    this.loop = this.loop.bind(this);
  }

  /* ---------- boot ---------- */
  init() {
    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(); });
    this.input.bind();
    UI.init(this);
    this.arena = this.makeArena(1);       // menu backdrop
    this.camera.x = this.arena.w / 2;
    this.camera.y = this.arena.groundY - 220;
    this.camera.zoom = this.zoomBase;
    this.hudVisible(false);
    this.state = 'menu';
    UI.show('menu-screen');
    this.bindUnload();
    this._last = performance.now();
    requestAnimationFrame(this.loop);
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.bloomCanvas.width = Math.max(1, Math.floor(this.canvas.width / 4));
    this.bloomCanvas.height = Math.max(1, Math.floor(this.canvas.height / 4));
    this.zoomBase = clamp(Math.min(this.width / 1100, this.height / 600), 0.5, 1.8);
  }

  bindUnload() {
    if (this._unloadBound) return;
    this._unloadBound = true;
    window.addEventListener('beforeunload', () => { this.saveRun(); this.saveMeta(); });
  }

  ensureAudio() {
    AudioSys.init();
    AudioSys.resume();
    AudioSys.setMaster(this.settings.master);
    AudioSys.setMusic(this.settings.music * 0.6);
  }

  hudVisible(v) {
    this._hudOn = v;
    this.hud.classList.toggle('hidden', !v);
  }

  /* ---------- main loop (delta-time, frame-rate independent) ---------- */
  loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this._last) / 1000));
    this._last = now;
    this.time += dt;
    this.update(dt);
    this.render();
    this.input.endFrame();
    requestAnimationFrame(this.loop);
  }

  update(dt) {
    const inp = this.input;
    if (inp.wasPressed('Escape')) {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
      else if (this.state === 'inventory' || this.state === 'skills') this.closeOverlay();
    }
    if (inp.wasPressed('Tab')) {
      if (this.state === 'inventory') this.closeOverlay();
      else this.openInventory();
    }
    if (inp.wasPressed('KeyT')) {
      if (this.state === 'skills') this.closeOverlay();
      else this.openSkillTree();
    }
    this.camera.targetZoom = this.zoomBase * this.zoomBoost;

    if (this.state === 'menu') { this.updateMenuBackdrop(dt); return; }
    if (this.state === 'playing' || this.state === 'dying') this.updateCombat(dt);
    if (this._hudOn && this.player && this.state !== 'dead') UI.updateHUD(dt);
  }

  updateMenuBackdrop(dt) {
    const a = this.arena;
    if (!a) return;
    this.camera.x = a.w / 2 + Math.sin(this.time * 0.08) * (a.w * 0.3);
    this.camera.y = a.groundY - 220;
    this.camera.zoom = this.zoomBase * 0.9;
    this.particles.update(dt);
    this.ambient(dt);
  }

  /* ---------- gameplay update ---------- */
  updateCombat(dt) {
    const p = this.player;
    const a = this.arena;
    if (!p || !a) return;
    this.ftext.update(dt);
    if (this.hitstopT > 0) {
      this.hitstopT -= dt;
      this.camera.update(dt, p.x, this.cameraTargetY(p), this.width, this.height, a.w);
      return;
    }
    let gdt = dt;
    if (this.slowT > 0) {
      this.slowT -= dt;
      gdt = dt * this.slowScale;
      if (this.slowT <= 0) { this.slowT = 0; this.slowScale = 1; }
    }
    this.gameTime += gdt;

    p.update(gdt, this.input);

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead) { e.deadT += gdt; continue; }
      if (e.spawnIn > 0) e.spawnIn -= gdt;
      e.update(gdt);
      if (e.minion && !e.dead) {
        e.lifeT -= gdt;
        if (e.lifeT <= 0) this.expireEnemy(e);
      }
      // softlock guard: enemies that wander far off get pulled back in
      if (!e.dead && Math.abs(e.x - p.x) > 1500) {
        e.farT = (e.farT || 0) + gdt;
        if (e.farT > 2.5) {
          e.farT = 0;
          e.x = clamp(p.x + (e.x < p.x ? -1 : 1) * 620, 60, a.w - 60);
          e.vy = 0;
        }
      } else if (!e.dead) {
        e.farT = 0;
      }
    }

    for (const pr of this.projPool) if (pr.active) pr.update(gdt, this);

    for (let i = this.pendingStrikes.length - 1; i >= 0; i--) {
      const s = this.pendingStrikes[i];
      s.t -= gdt;
      if (s.t <= 0) { this.pendingStrikes.splice(i, 1); this.resolveLightning(s.x); }
    }

    for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
      const s = this.spawnQueue[i];
      s.delay -= gdt;
      if (s.delay <= 0) { this.spawnQueue.splice(i, 1); this.materialize(s); }
    }

    // remove finished corpses in place (no per-frame allocation)
    let w = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.dead || e.deadT < 0.7) this.enemies[w++] = e;
      else if (e === this.boss) this.boss = null;
    }
    this.enemies.length = w;

    this.updateWaves(gdt);
    this.updateStorm(gdt);

    if (this.combo.count > 0) {
      this.combo.timer -= gdt;
      if (this.combo.timer <= 0) this.breakCombo();
    }

    this.particles.update(gdt);
    this.ambient(dt);
    this.camera.update(dt, p.x, this.cameraTargetY(p), this.width, this.height, a.w);

    this._autosaveT += dt;
    if (this._autosaveT >= AUTOSAVE_EVERY) {
      this._autosaveT = 0;
      this.saveRun();
      this.saveMeta();
    }
    if (this.state === 'dying') {
      this.dyingT -= dt;
      if (this.dyingT <= 0) this.showDeath();
    }
  }

  cameraTargetY(p) {
    // keep the ground in frame while following the player upward
    const halfH = this.height / (2 * this.camera.zoom);
    return Math.min(p.y - 40, this.arena.groundY + 90 - halfH);
  }

  ambient(dt) {
    this._ambientT -= dt;
    if (this._ambientT > 0 || !this.arena) return;
    this._ambientT = 0.12;
    const cam = this.camera;
    const hw = this.width / (2 * cam.zoom);
    this.particles.spawn({
      x: cam.x + (Math.random() - 0.5) * 2 * hw, y: cam.y + Math.random() * 360 - 180,
      vx: (Math.random() - 0.5) * 20, vy: -10 - Math.random() * 25,
      life: 2.5 + Math.random() * 2, size: 1.5 + Math.random() * 1.5, endSize: 0.5,
      color: this.arena.ember, grav: -5, drag: 0.99, add: true, shape: 'soft',
    });
  }

  /* ---------- arena generation ---------- */
  makeArena(depth) {
    const theme = R.pick(ARENA_THEMES);
    const mod = R.chance(0.3) ? ARENA_MODIFIERS[4] : R.pick(ARENA_MODIFIERS.slice(0, 4));
    const w = Math.round(R.range(2100, 2800) + Math.min(depth, 20) * 30);
    const groundY = 600;
    const platforms = [];
    const count = R.int(1, 3);
    for (let i = 0; i < count; i++) {
      for (let tries = 0; tries < 12; tries++) {
        const pw = R.range(150, 240);
        const px = R.range(520, w - 520 - pw);
        // heights are within a single jump so every platform is reachable
        const py = groundY - R.pick([100, 118]);
        if (platforms.every(q => Math.abs(q.x - px) > 340)) { platforms.push({ x: px, y: py, w: pw }); break; }
      }
    }
    const deco = [];
    for (let i = 0; i < 34; i++) {
      deco.push({ x: R.range(-200, w + 200), h: R.range(90, 300), w: R.range(28, 90), layer: R.int(0, 2) });
    }
    deco.sort((a, b) => a.layer - b.layer);
    const stars = [];
    for (let i = 0; i < 70; i++) stars.push({ x: R.rand(), y: R.range(0, 0.65), r: R.range(0.6, 2), ph: R.range(1, 3) });
    return {
      w, h: 720, groundY, platforms, theme, mod, deco, stars,
      ember: hexA(theme.accent, 0.6),
      gravMult: mod.id === 'lowgrav' ? 0.55 : 1,
      dmgMult: mod.id === 'bloodmoon' ? 1.3 : 1,
      spdMult: mod.id === 'swift' ? 1.2 : 1,
    };
  }

  buildArena() {
    this.arena = this.makeArena(this.depth);
    const a = this.arena;
    this.wavesPerDepth = clamp(3 + Math.floor(this.depth / 3), 3, 6);
    this.wave = 1;
    this.clearTransient();
    this.stormT = 2.5;
    const p = this.player;
    p.x = 260; p.y = a.groundY - p.h / 2;
    p.vx = 0; p.vy = 0; p.grounded = true;
    p.state = 'idle'; p.attack = null; p.blocking = false;
    p.trail.length = 0; p.afterimages.length = 0;
    this.camera.x = p.x;
    this.camera.y = this.cameraTargetY(p);
    this.announce(a.theme.name, a.theme.accent, 1.9);
    if (a.mod.id !== 'none') this.lootNote(`${a.mod.name}: ${a.mod.desc}`, a.theme.accent);
    this.startWaveIntro();
  }

  /* ---------- run lifecycle ---------- */
  startRun() {
    this.ensureAudio();
    UI.hideAllScreens();
    const data = this.readRunSave();
    let restored = false;
    if (data) restored = this.restoreRun(data);
    if (!restored) this.newRun();
    this.prevState = 'playing';
    this.hudVisible(true);
    AudioSys.startMusic();
    if (restored && data.cleared) {
      this.wavePhase = 'none';
      this.showVictory();
    } else {
      this.state = 'playing';
    }
    this.saveRun();
    this.saveMeta();
  }

  newRun() {
    this.run = { seed: (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0 };
    R.setSeed(this.run.seed);
    this.depth = 1;
    this.stats = newStats();
    this.combo.count = 0; this.combo.dmg = 0; this.combo.timer = 0; this.combo.lastRank = 0;
    this.gameTime = 0;
    this.enemies.length = 0;
    this.boss = null;
    const p = new Player(this, 260, 0);
    p.equip.weapon = genWeapon(1, 0, 'sword');
    p.equip.chest = genArmor(1, 0, 'chest');
    p.recalcStats();
    p.hp = p.maxHp;
    this.player = p;
    this.meta.lifetime.runs++;
    this.buildArena();
  }

  /* Returns false (and changes nothing) if the save is unusable. */
  restoreRun(d) {
    if (d.v !== 1 || !Number.isInteger(d.depth) || d.depth < 1 || d.depth > 9999) return false;
    if (!Number.isFinite(d.seed) || !d.player || typeof d.player !== 'object') return false;
    const pd = d.player;

    // items: validated, de-duplicated by uid, and placed in legal slots only
    const seen = new Set();
    const take = (raw) => {
      const it = sanitizeItem(raw);
      if (!it || seen.has(it.uid)) return null;
      seen.add(it.uid);
      return it;
    };
    const equip = {};
    for (const k of EQUIP_SLOTS) equip[k] = null;
    const leftovers = [];
    for (const k of EQUIP_SLOTS) {
      const it = take(pd.equip ? pd.equip[k] : null);
      if (!it) continue;
      if (slotAccepts(k, it)) equip[k] = it; else leftovers.push(it);
    }
    const inventory = [];
    for (const raw of (Array.isArray(pd.inventory) ? pd.inventory : [])) {
      const it = take(raw);
      if (it) inventory.push(it);
    }
    for (const it of leftovers) inventory.push(it);
    if (inventory.length > MAX_INVENTORY) inventory.length = MAX_INVENTORY;

    let maxUid = _itemUid;
    for (const uid of seen) if (uid >= maxUid) maxUid = uid + 1;
    _itemUid = maxUid;

    // commit
    this.run = { seed: d.seed >>> 0 };
    R.setSeed(this.run.seed);
    this.depth = d.depth;
    this.stats = newStats();
    for (const k of Object.keys(this.stats)) {
      if (d.stats && Number.isFinite(d.stats[k])) this.stats[k] = d.stats[k];
    }
    this.combo.count = 0; this.combo.dmg = 0; this.combo.timer = 0; this.combo.lastRank = 0;
    this.gameTime = 0;
    this.enemies.length = 0;
    this.boss = null;

    const p = new Player(this, 260, 0);
    p.level = clampNum(pd.level, 1, 200, 1) | 0;
    p.xp = clampNum(pd.xp, 0, 1e9, 0) | 0;
    p.skillPoints = clampNum(pd.skillPoints, 0, 999, 0) | 0;
    p.skills = {};
    for (const row of SKILL_TREE) {
      for (const node of row.nodes) if (pd.skills && pd.skills[node.id] === true) p.skills[node.id] = true;
    }
    p.equip = equip;
    p.inventory = inventory;
    p.ultGauge = clampNum(pd.ult, 0, 100, 0);
    p.recalcStats();
    p.hp = clampNum(pd.hp, 1, p.maxHp, p.maxHp);
    this.player = p;
    this.buildArena();
    return true;
  }

  abandonRun() {
    this.deleteRunSave();
    this.state = 'abandoned';
    this.toMenu();
  }

  toMenu() {
    this.saveRun();
    this.saveMeta();
    AudioSys.stopMusic();
    this.clearTransient();
    this.hudVisible(false);
    this.state = 'menu';
    this.prevState = 'menu';
    this.player = null;
    this.run = null;
    this.enemies.length = 0;
    this.boss = null;
    this.arena = this.makeArena(1);
    this.camera.zoom = this.zoomBase;
    UI.show('menu-screen');
  }

  nextDepth() {
    if (this.state !== 'victory' || !this.player) return;
    this.depth++;
    this.meta.bestDepth = Math.max(this.meta.bestDepth, this.depth);
    const p = this.player;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.4);
    this.enemies.length = 0;
    this.boss = null;
    this.buildArena();
    UI.hideAllScreens();
    this.state = 'playing';
    this.hudVisible(true);
    this.saveRun();
    this.saveMeta();
  }

  onPlayerDeath() {
    if (this.state !== 'playing') return;
    this.state = 'dying';
    this.dyingT = 1.6;
    this.slowmo(0.3, 1.5);
    this.hitstop(0.12);
    this.camera.doFlash('#ff2244', 0.8);
    this.camera.shake(18, 0.8);
    this.particles.explosion(this.player.x, this.player.y, '#ff5b6e', '#ffffff', 30, 380);
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo.count);
    this.combo.count = 0; this.combo.timer = 0;
    this.meta.bestDepth = Math.max(this.meta.bestDepth, this.depth);
    this.deleteRunSave();
    this.saveMeta();
  }

  showDeath() {
    this.state = 'dead';
    this.clearTransient();
    this.hudVisible(false);
    UI.el['death-stats'].innerHTML =
      `Arena <b>${this.depth}</b> &nbsp;•&nbsp; Kills <b>${this.stats.kills}</b><br>` +
      `Best combo <b>${this.stats.bestCombo}</b> &nbsp;•&nbsp; Souls gained <b>+${this.stats.souls}</b><br>` +
      `Time survived <b>${formatTime(this.gameTime)}</b>`;
    UI.show('death-screen');
  }

  showVictory() {
    this.state = 'victory';
    this.clearTransient();
    this.hudVisible(false);
    this.meta.bestDepth = Math.max(this.meta.bestDepth, this.depth);
    this.saveRun();
    this.saveMeta();
    UI.el['victory-stats'].innerHTML =
      `Arena <b>${this.depth}</b> cleared<br>` +
      `Kills <b>${this.stats.kills}</b> &nbsp;•&nbsp; Best combo <b>${this.stats.bestCombo}</b><br>` +
      `Souls earned <b>+${this.stats.souls}</b> &nbsp;•&nbsp; Time <b>${formatTime(this.gameTime)}</b>`;
    UI.show('victory-screen');
    AudioSys.victory();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    UI.show('pause-screen');
    AudioSys.menuOpen();
    this.saveRun();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    UI.hideAllScreens();
    this.saveRun();
  }

  openInventory() {
    if ((this.state !== 'playing' && this.state !== 'paused') || !this.player) return;
    this.prevState = this.state;
    this.state = 'inventory';
    UI.renderInventory();
    UI.show('inventory-screen');
    AudioSys.menuOpen();
  }

  openSkillTree() {
    if ((this.state !== 'playing' && this.state !== 'paused') || !this.player) return;
    this.prevState = this.state;
    this.state = 'skills';
    UI.renderSkillTree();
    UI.show('skilltree-screen');
    AudioSys.menuOpen();
  }

  closeOverlay() {
    if (this.state !== 'inventory' && this.state !== 'skills') return;
    if (this.prevState === 'paused') {
      this.state = 'paused';
      UI.show('pause-screen');
    } else {
      this.state = 'playing';
      UI.hideAllScreens();
    }
    this.saveRun();
  }

  /* ---------- waves ---------- */
  startWaveIntro() {
    this.wavePhase = 'intro';
    this.phaseT = 1.6;
  }

  updateWaves(dt) {
    const p = this.player;
    if (!p || p.dead || !this.arena) return;
    switch (this.wavePhase) {
      case 'intro':
        this.phaseT -= dt;
        if (this.phaseT <= 0) { this.spawnWave(); this.wavePhase = 'fight'; }
        break;
      case 'fight':
        if (this.spawnQueue.length === 0 && this.aliveCount() === 0) {
          this.onWaveCleared();
          if (this.wave < this.wavesPerDepth) {
            this.wavePhase = 'breather'; this.phaseT = 1.8;
          } else {
            this.wavePhase = 'bossIntro'; this.phaseT = 2.4;
            this.announce(`ARENA ${this.depth} — GUARDIAN`, '#ff5b7f', 2);
            AudioSys.bossWarning();
            this.camera.shake(8, 0.5);
          }
        }
        break;
      case 'breather':
        this.phaseT -= dt;
        if (this.phaseT <= 0) { this.wave++; this.wavePhase = 'intro'; this.phaseT = 1.2; }
        break;
      case 'bossIntro':
        this.phaseT -= dt;
        if (this.phaseT <= 0) { this.spawnBoss(); this.wavePhase = 'boss'; }
        break;
      case 'cleared':
        this.phaseT -= dt;
        if (this.phaseT <= 0) { this.wavePhase = 'none'; this.showVictory(); }
        break;
      default:
        break;
    }
  }

  spawnWave() {
    const d = this.depth;
    const n = clamp(2 + Math.floor(d * 0.7) + this.wave, 3, 9);
    for (let i = 0; i < n; i++) {
      // wave 2 always brings an elite mini-boss
      const elite = (this.wave === 2 && i === 0) || R.chance(0.03 + d * 0.012);
      this.spawnQueue.push({ type: this.pickEnemyType(), elite, delay: 0.4 + i * 0.5 });
    }
    const label = this.wave === 2 ? `WAVE ${this.wave} / ${this.wavesPerDepth}\nELITE` : `WAVE ${this.wave} / ${this.wavesPerDepth}`;
    this.announce(label, this.arena.theme.accent, 1.2);
    AudioSys.elementSfx('dark');
  }

  /* Enemy mix grows with the arena depth. */
  pickEnemyType() {
    const d = this.depth;
    const pool = [{ w: 10, t: 'knight' }, { w: 8, t: 'rogue' }];
    if (d >= 2) pool.push({ w: 7, t: 'archer' }, { w: 6, t: 'mage' }, { w: 6, t: 'beast' });
    if (d >= 3) pool.push({ w: 5, t: 'tank' }, { w: 5, t: 'assassin' }, { w: 4, t: 'necro' }, { w: 4, t: 'flyer' });
    if (d >= 4) pool.push({ w: 4, t: 'spirit' });
    if (d >= 5) pool.push({ w: 3, t: 'golem' });
    return R.weighted(pool).t;
  }

  materialize(s) {
    const p = this.player, a = this.arena;
    if (!p || !a) return;
    if (this.aliveCount() >= MAX_ENEMIES_ALIVE) return;   // hard cap keeps performance stable
    const T = ENEMY_TYPES[s.type];
    let side = R.chance(0.5) ? 1 : -1;
    let x = p.x + side * R.range(560, 760);
    if (x < 60 || x > a.w - 60) { side = -side; x = p.x + side * R.range(560, 760); }
    x = clamp(x, 60, a.w - 60);
    const flying = !!T.flying;
    const y = flying ? a.groundY - 220 : a.groundY - T.h / 2 - 1;
    const e = new Enemy(this, x, y, s.type, this.depth, s.elite);
    e.spd *= a.spdMult;
    e.spawnIn = 0.4;
    e.facing = -side;
    this.enemies.push(e);
    this.particles.ring(e.x, a.groundY, T.color, 0.8);
    this.particles.dust(e.x, a.groundY, 0, 6);
    AudioSys.tone(180 + R.range(0, 80), 0.16, { type: 'triangle', vol: 0.07, slide: 140 });
  }

  spawnBoss() {
    const p = this.player, a = this.arena;
    const side = p.x > a.w / 2 ? -1 : 1;
    const x = clamp(p.x + side * 640, 120, a.w - 120);
    const b = new Boss(this, x, a.groundY - 260, this.depth);
    b.facing = -side;
    b.spawnIn = 0.6;
    this.enemies.push(b);
    this.boss = b;
    const col = ELEMENTS[b.element].color;
    this.particles.ring(x, a.groundY, col, 3);
    this.particles.explosion(x, a.groundY - 40, col, '#ffffff', 28, 360);
    this.camera.shake(12, 0.7);
    this.camera.doFlash(col, 0.5);
    AudioSys.bossWarning();
    this.announce(b.name.toUpperCase(), '#ff5b7f', 2.2);
  }

  aliveCount() {
    let n = 0;
    for (const e of this.enemies) if (!e.dead) n++;
    return n;
  }

  onWaveCleared() {
    const p = this.player;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.15);
    p.stamina = p.maxStamina;
    p.mana = Math.min(p.maxMana, p.mana + p.maxMana * 0.3);
    p.gainXp(12 + this.depth * 5);
    this.announce('WAVE CLEARED', '#6fe08a', 1.2);
    this.lootNote(`Wave ${this.wave} cleared — healed & restored`, '#6fe08a');
    AudioSys.pickup(2);
    this.saveRun();
  }

  /* ---------- storm modifier ---------- */
  updateStorm(dt) {
    if (this.arena.mod.id !== 'storm') return;
    this.stormT -= dt;
    if (this.stormT <= 0) {
      this.stormT = R.range(2.2, 4);
      this.pendingStrikes.push({ x: R.range(120, this.arena.w - 120), t: 0.9 });
    }
  }

  resolveLightning(x) {
    const a = this.arena, p = this.player;
    this.particles.lightning(x, -260, x, a.groundY - 6, '#eaffff');
    this.particles.explosion(x, a.groundY - 4, '#ffe66d', '#ffffff', 14, 240);
    this.camera.shake(7, 0.25);
    AudioSys.elementSfx('lightning');
    if (!p.dead && Math.abs(p.x - x) < 46) {
      p.takeDamage({ amount: Math.max(4, Math.round(p.maxHp * 0.12)), element: 'lightning', crit: false, kbx: 0, kby: -260, poise: 20, from: null, tags: { proj: true } });
    }
    for (const e of this.enemies) {
      if (!e.dead && Math.abs(e.x - x) < 46) {
        e.takeDamage({ amount: 10 + this.depth * 3, element: 'lightning', kbx: 0, kby: -200, poise: 20, from: null, tags: { proj: true } });
      }
    }
  }

  /* ---------- enemy helpers (called by entities) ---------- */
  spawnProjectile(cfg) {
    if (!cfg.friendly && this.arena) cfg.dmg = Math.round(cfg.dmg * this.arena.dmgMult);
    for (const pr of this.projPool) {
      if (!pr.active) { pr.init(cfg); return pr; }
    }
    return null; // pool exhausted: drop the shot rather than allocate
  }

  spawnMinion(owner) {
    const a = this.arena;
    if (this.aliveCount() >= MAX_ENEMIES_ALIVE) return null;
    const x = clamp(owner.x + R.range(-120, 120), 60, a.w - 60);
    const m = new Enemy(this, x, owner.y - 60, 'spirit', this.depth, false);
    m.minion = true;
    m.owner = owner;
    m.lifeT = 14;
    m.xpValue = 4;
    m.maxHp = Math.round(m.maxHp * 0.6);
    m.hp = m.maxHp;
    m.spawnIn = 0.3;
    this.enemies.push(m);
    this.particles.ring(m.x, m.y, '#9b5de5', 0.8);
    return m;
  }

  countMinions(owner) {
    let n = 0;
    for (const e of this.enemies) if (e.owner === owner && !e.dead) n++;
    return n;
  }

  expireEnemy(e) {
    e.dead = true;
    e.noReward = true;
    e.deadT = 0;
    this.particles.smoke(e.x, e.y, 5);
    this.particles.sparks(e.x, e.y, '#aaeeff', 8, 200, {});
  }

  expireAllMinions() {
    for (const e of this.enemies) if (e.minion && !e.dead) this.expireEnemy(e);
  }

  clearTransient() {
    this.spawnQueue.length = 0;
    this.pendingStrikes.length = 0;
    for (const pr of this.projPool) pr.active = false;
  }

  /* ---------- combat feedback & rewards ---------- */
  comboRankIndex(count = this.combo.count) {
    let idx = 0;
    for (let i = 0; i < COMBO_RANKS.length; i++) if (count >= COMBO_RANKS[i].min) idx = i;
    return idx;
  }
  comboRank() { return COMBO_RANKS[this.comboRankIndex()]; }

  comboHit(dmg) {
    const c = this.combo;
    const before = this.comboRankIndex();
    c.count = Math.min(999, c.count + 1);
    c.dmg = Math.min(1e9, c.dmg + Math.max(0, Math.round(dmg)));
    c.timer = COMBO_DECAY;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, c.count);
    if (c.count > this.meta.bestCombo) this.meta.bestCombo = c.count;
    const after = this.comboRankIndex();
    if (after > before && this.player) {
      const rk = COMBO_RANKS[after];
      this.ftext.add(this.player.x, this.player.y - 70, `RANK ${rk.name}!`, { color: rk.color, size: 20, crit: true, life: 1.1 });
      this.particles.ring(this.player.x, this.player.y, rk.color, 1.2);
      AudioSys.pickup(after);
    }
    c.lastRank = after;
  }

  /* Ending a combo pays out by rank: higher combos earn more. */
  breakCombo() {
    const c = this.combo;
    if (c.count >= 5 && this.player && !this.player.dead) {
      const idx = this.comboRankIndex();
      const xp = Math.round(c.count * (idx + 1) * 1.5);
      const souls = Math.round(c.count * idx * 0.6);
      this.player.gainXp(xp);
      this.addSouls(souls);
      this.ftext.add(this.player.x, this.player.y - 80, `${COMBO_RANKS[idx].name} COMBO  +${xp} XP`, { color: COMBO_RANKS[idx].color, size: 15, life: 1.2 });
    }
    c.count = 0; c.dmg = 0; c.timer = 0; c.lastRank = 0;
  }

  onPlayerHitLanded(e, d, a) {
    const tags = (a && a.tags) || {};
    this.stats.dmgDealt += d.amount;
    const el = d.element ? ELEMENTS[d.element] : null;
    const big = d.crit || tags.heavy || tags.charged || tags.finisher || tags.slam;
    const col = d.crit ? '#ffe066' : (el ? el.color : '#ffffff');
    this.ftext.add(e.x + (Math.random() - 0.5) * 18, e.y - e.h / 2 - 6, String(d.amount), {
      color: col, size: d.crit ? 26 : (big ? 21 : 16), crit: !!d.crit, life: d.crit ? 1.1 : 0.8,
    });
    if (d.crit) {
      this.ftext.add(e.x, e.y - e.h / 2 - 30, 'CRIT!', { color: '#ffe066', size: 13, life: 0.7 });
      AudioSys.crit();
      this.camera.shake(6, 0.18);
      this.hitstop(0.07);
      this.particles.explosion(e.x, e.y - 8, '#ffe066', '#ffffff', 12, 220);
    } else if (big) {
      AudioSys.heavyHit();
      this.camera.shake(7, 0.2);
      this.hitstop(0.06);
      this.particles.sparks(e.x, e.y - 6, '#ffffff', 14, 380, {});
    } else {
      AudioSys.hit(1 + (Math.random() - 0.5) * 0.16);
      this.hitstop(0.025);
      this.particles.sparks(e.x, e.y - 6, '#ffffff', 7, 300, {});
    }
    if (el) {
      this.particles.sparks(e.x, e.y - 4, el.color, 8, 260, { grav: 200 });
      if (Math.random() < 0.5) AudioSys.elementSfx(d.element);
    }
    if (tags.finisher) { this.camera.shake(10, 0.3); this.hitstop(0.1); }
    if (tags.counter) this.ftext.add(e.x, e.y - e.h / 2 - 44, 'COUNTER', { color: '#aef6ff', size: 16, crit: true, life: 0.9 });
  }

  onEnemyKilled(e, killer) {
    if (e.noReward) return;
    const p = this.player;
    this.stats.kills++;
    this.meta.totalKills++;
    if (killer === p && e.executedBonus) {
      this.stats.executions++;
      this.meta.lifetime.executions++;
    }
    if (p && !p.dead) p.gainXp(e.xpValue);
    const exec = e.executedBonus ? 2 : 1;
    const soulMult = p ? p.stats.soulMult : 1;
    const hunger = p ? 1 + (p.stats.passives.soulhunger || 0) : 1;
    const bossMult = e.isBoss ? 3 : 1;
    this.addSouls(Math.max(1, e.xpValue * 0.5 * soulMult * hunger * exec * bossMult));

    if (p && !p.dead && !e.minion) {
      const luck = p.stats.luck || 0;
      let drops = 0;
      if (e.isBoss) drops = 3;
      else if (e.elite) drops = 1 + (R.chance(0.5) ? 1 : 0);
      else if (R.chance(clamp(0.14 + luck * 0.4, 0, 0.7))) drops = 1;
      for (const it of genLoot(this.depth, luck, drops)) this.addItem(it);
    }
    if (e.elite && !e.isBoss) { this.camera.shake(6, 0.2); this.slowmo(0.5, 0.4); }

    if (e.isBoss) {
      this.boss = null;
      this.stats.bosses++;
      this.meta.lifetime.bosses++;
      this.wavePhase = 'cleared';
      this.phaseT = 2.6;
      this.hitstop(0.15);
      this.slowmo(0.25, 1.4);
      this.camera.shake(16, 0.8);
      this.camera.doFlash('#ffffff', 0.8);
      this.particles.explosion(e.x, e.y, '#ffce54', '#ffffff', 50, 520);
      this.announce('GUARDIAN SLAIN', '#ffce54', 2.2);
      this.expireAllMinions();
    }
    this.checkAchievements();
  }

  onPerfectBlock() {
    this.stats.perfectBlocks++;
    this.meta.lifetime.perfectBlocks++;
    this.checkAchievements();
  }

  hitstop(t) { this.hitstopT = Math.min(0.25, Math.max(this.hitstopT, t)); }

  slowmo(scale, dur) {
    if (this.slowT <= 0) this.slowScale = scale;
    else this.slowScale = Math.min(this.slowScale, scale);
    this.slowT = Math.max(this.slowT, dur);
  }

  announce(text, color = '#ffffff', dur = 1.6) { UI.announce(text, color, dur); }
  lootNote(text, color = '#b8bcc8') { UI.lootNote(text, color); }

  addSouls(n) {
    const v = Math.max(0, Math.round(n));
    if (!v) return;
    this.meta.souls = Math.min(1e9, this.meta.souls + v);
    this.stats.souls += v;
  }

  salvageValue(item) {
    return Math.max(1, Math.round((item.rarity + 1) * 3 + item.power / 8));
  }

  /* ---------- inventory operations (single source of truth) ---------- */
  addItem(item) {
    const p = this.player;
    if (!p || !item) return false;
    const rar = RARITIES[item.rarity];
    if (p.inventory.length >= MAX_INVENTORY) {
      const s = this.salvageValue(item);
      this.addSouls(s);
      this.lootNote(`Pack full — ${item.name} salvaged (+${s} ☄)`, '#ffce54');
      return false;
    }
    p.inventory.push(item);
    this.lootNote(`${rar.name}: ${itemIcon(item)} ${item.name}`, rar.color);
    AudioSys.pickup(item.rarity);
    if (item.rarity >= 4) {
      this.meta.lifetime.legendary++;
      this.particles.ring(p.x, p.y, rar.color, 2);
      this.ftext.add(p.x, p.y - 80, rar.name.toUpperCase() + '!', { color: rar.color, size: 20, crit: true, life: 1.3 });
      this.camera.shake(4, 0.2);
    }
    this.checkAchievements();
    this.saveRun();
    return true;
  }

  equipItem(item, forcedSlot = null) {
    const p = this.player;
    if (!p || !item) return false;
    const invIdx = p.inventory.findIndex(i => i.uid === item.uid);
    if (invIdx < 0) return false;                       // only inventory items can be equipped
    let slot;
    if (item.kind === 'weapon') slot = 'weapon';
    else if (item.slot === 'ring1' || item.slot === 'ring2') {
      if (forcedSlot && slotAccepts(forcedSlot, item)) slot = forcedSlot;
      else slot = !p.equip.ring1 ? 'ring1' : (!p.equip.ring2 ? 'ring2' : 'ring1');
    } else slot = item.slot;
    if (!slotAccepts(slot, item)) return false;
    const prev = p.equip[slot];
    p.inventory.splice(invIdx, 1);
    p.equip[slot] = item;
    if (prev) p.inventory.push(prev);
    p.recalcStats();
    this.lootNote(`Equipped ${item.name}`, RARITIES[item.rarity].color);
    this.saveRun();
    return true;
  }

  unequipItem(item) {
    const p = this.player;
    if (!p || !item) return false;
    const slot = EQUIP_SLOTS.find(k => p.equip[k] && p.equip[k].uid === item.uid);
    if (!slot) return false;
    if (p.inventory.length >= MAX_INVENTORY) { this.lootNote('Inventory full', '#ff9c3f'); return false; }
    const it = p.equip[slot];
    p.equip[slot] = null;
    p.inventory.push(it);
    p.recalcStats();
    this.saveRun();
    return true;
  }

  /* ---------- save system ---------- */
  loadMeta() {
    const base = defaultMeta();
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return base; }
    if (!raw) return base;
    try {
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') throw new Error('bad meta');
      base.souls = clampNum(d.souls, 0, 1e9, 0);
      for (const u of META_UPGRADES) {
        base.upgrades[u.id] = Math.floor(clampNum(d.upgrades ? d.upgrades[u.id] : 0, 0, u.max, 0));
      }
      const s = d.settings || {};
      base.settings.master = clampNum(s.master, 0, 1, base.settings.master);
      base.settings.music = clampNum(s.music, 0, 1, base.settings.music);
      if (typeof s.shake === 'boolean') base.settings.shake = s.shake;
      if (typeof s.dmgnum === 'boolean') base.settings.dmgnum = s.dmgnum;
      base.bestDepth = Math.floor(clampNum(d.bestDepth, 0, 9999, 0));
      base.totalKills = Math.floor(clampNum(d.totalKills, 0, 1e9, 0));
      base.bestCombo = Math.floor(clampNum(d.bestCombo, 0, 999, 0));
      for (const a of ACHIEVEMENTS) if (d.achievements && d.achievements[a.id] === true) base.achievements[a.id] = true;
      for (const k of Object.keys(base.lifetime)) {
        base.lifetime[k] = Math.floor(clampNum(d.lifetime ? d.lifetime[k] : 0, 0, 1e9, 0));
      }
      return base;
    } catch (e) {
      // keep the unreadable copy for recovery instead of silently overwriting it
      try { localStorage.setItem(SAVE_KEY + '_corrupt', raw); } catch (_) { /* ignore */ }
      return defaultMeta();
    }
  }

  saveMeta() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.meta)); } catch (e) { /* storage unavailable */ }
  }

  saveRun() {
    if (!this.player || !this.run || !RUN_STATES.includes(this.state)) return;
    const p = this.player;
    const data = {
      v: 1,
      seed: this.run.seed,
      depth: this.depth,
      cleared: this.state === 'victory',
      stats: this.stats,
      player: {
        level: p.level, xp: p.xp, skillPoints: p.skillPoints,
        hp: Math.round(p.hp), ult: Math.round(p.ultGauge),
        skills: { ...p.skills }, equip: { ...p.equip }, inventory: p.inventory.slice(),
      },
    };
    try { localStorage.setItem(RUN_KEY, JSON.stringify(data)); } catch (e) { /* storage unavailable */ }
  }

  readRunSave() {
    let raw = null;
    try { raw = localStorage.getItem(RUN_KEY); } catch (e) { return null; }
    if (!raw) return null;
    try {
      const d = JSON.parse(raw);
      return d && typeof d === 'object' ? d : null;
    } catch (e) {
      this.deleteRunSave();
      return null;
    }
  }

  deleteRunSave() {
    try { localStorage.removeItem(RUN_KEY); } catch (e) { /* ignore */ }
  }

  checkAchievements() {
    const m = this.meta;
    let changed = false;
    for (const a of ACHIEVEMENTS) {
      if (m.achievements[a.id]) continue;
      if (a.test(m)) {
        m.achievements[a.id] = true;
        changed = true;
        this.lootNote(`🏆 ${a.name} — ${a.desc}`, '#ffce54');
        AudioSys.pickup(4);
      }
    }
    if (changed) this.saveMeta();
  }

  /* ---------- menus ---------- */
  openMenuFromPause() { /* reserved for future hooks */ }

  /* =================================================================
     Rendering
     ================================================================= */
  render() {
    const ctx = this.ctx, W = this.width, H = this.height;
    if (!W || !H) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawSky(ctx, W, H);
    const a = this.arena;
    if (!a) return;

    this.camera.apply(ctx, W, H);
    this.drawBackdrop(ctx, a);
    this.drawGround(ctx, a);
    this.drawPlatforms(ctx, a);
    this.drawStrikeWarnings(ctx, a);

    const p = this.player;
    for (const e of this.enemies) if (!e.dead) e.drawShadow(ctx, a);
    if (p) p.drawShadow(ctx, a);

    for (const e of this.enemies) {
      ctx.save();
      if (e.dead) ctx.globalAlpha = clamp(1 - e.deadT / 0.7, 0, 1);
      else if (e.spawnIn > 0) ctx.globalAlpha = clamp(1 - e.spawnIn / 0.4, 0, 1);
      e.draw(ctx);
      ctx.restore();
    }
    if (p) p.draw(ctx);
    for (const pr of this.projPool) if (pr.active) pr.draw(ctx);
    this.particles.draw(ctx);
    this.ftext.draw(ctx);
    this.camera.restore(ctx);

    this.drawBloom(ctx);
    this.drawVignette(ctx, W, H);
    if (this.camera.flash > 0) {
      ctx.globalAlpha = clamp(this.camera.flash * 0.5, 0, 0.6);
      ctx.fillStyle = this.camera.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  drawSky(ctx, W, H) {
    const th = this.arena ? this.arena.theme : ARENA_THEMES[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.sky[0]);
    g.addColorStop(1, th.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // horizon glow that breathes
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 0.8);
    const hg = ctx.createRadialGradient(W * 0.5, H * 0.9, 10, W * 0.5, H * 0.9, W * 0.7);
    hg.addColorStop(0, hexA(th.accent, 0.12 + 0.06 * pulse));
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, W, H);
    // stars with slight parallax and twinkle
    if (this.arena) {
      const camX = this.camera.x;
      ctx.fillStyle = '#ffffff';
      for (const s of this.arena.stars) {
        const sx = ((s.x * W - camX * 0.03) % W + W) % W;
        ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(this.time * s.ph + s.x * 9));
        ctx.fillRect(sx, s.y * H, s.r, s.r);
      }
      ctx.globalAlpha = 1;
    }
    // drifting fog band
    const fx = W * (0.5 + 0.4 * Math.sin(this.time * 0.07));
    const fg = ctx.createRadialGradient(fx, H * 0.75, 0, fx, H * 0.75, W * 0.5);
    fg.addColorStop(0, 'rgba(255,255,255,0.05)');
    fg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, W, H);
  }

  /* Parallax architecture. Layer 0 is farthest and moves least. */
  drawBackdrop(ctx, a) {
    const th = a.theme, cam = this.camera;
    const hw = this.width / (2 * cam.zoom) + 300;
    const base = a.groundY;
    const factors = [0.25, 0.45, 0.7];
    const fills = ['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.5)', th.ground];
    for (const d of a.deco) {
      const f = factors[d.layer];
      const off = d.x - f * cam.x;        // offset from camera centre in world units
      if (Math.abs(off) > hw) continue;
      const wx = cam.x + off;
      ctx.fillStyle = fills[d.layer];
      switch (th.deco) {
        case 'pillars':
          ctx.fillRect(wx - d.w / 2, base - d.h, d.w, d.h);
          ctx.fillRect(wx - d.w / 2 - 6, base - d.h - 8, d.w + 12, 8);
          break;
        case 'spires':
          ctx.beginPath();
          ctx.moveTo(wx - d.w / 2, base); ctx.lineTo(wx, base - d.h); ctx.lineTo(wx + d.w / 2, base);
          ctx.fill();
          break;
        case 'trees':
          ctx.fillRect(wx - 4, base - d.h * 0.6, 8, d.h * 0.6);
          ctx.beginPath(); ctx.ellipse(wx, base - d.h * 0.7, d.w * 0.8, d.h * 0.3, 0, 0, TAU); ctx.fill();
          break;
        case 'crystals':
          ctx.fillStyle = d.layer === 2 ? hexA(th.accent, 0.35) : hexA(th.accent, 0.12);
          ctx.beginPath();
          ctx.moveTo(wx, base - d.h); ctx.lineTo(wx + d.w * 0.4, base - d.h * 0.5);
          ctx.lineTo(wx, base); ctx.lineTo(wx - d.w * 0.4, base - d.h * 0.5);
          ctx.closePath(); ctx.fill();
          break;
        default:
          break;
      }
    }
  }

  drawGround(ctx, a) {
    const th = a.theme, gy = a.groundY;
    const x0 = -600, x1 = a.w + 600;
    ctx.fillStyle = th.ground;
    ctx.fillRect(x0, gy, x1 - x0, 400);
    ctx.fillStyle = hexA(th.accent, 0.55);
    ctx.fillRect(x0, gy, x1 - x0, 2);
    ctx.fillStyle = hexA(th.accent, 0.06);
    ctx.fillRect(x0, gy + 2, x1 - x0, 26);
    // perspective floor lines
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= a.w; x += 120) {
      ctx.moveTo(x, gy);
      ctx.lineTo(x + (x - a.w / 2) * 0.2, gy + 220);
    }
    for (const dy of [30, 80, 150]) { ctx.moveTo(x0, gy + dy); ctx.lineTo(x1, gy + dy); }
    ctx.stroke();
  }

  drawPlatforms(ctx, a) {
    const th = a.theme;
    for (const p of a.platforms) {
      ctx.fillStyle = 'rgba(20,22,40,0.9)';
      ctx.fillRect(p.x, p.y, p.w, 14);
      ctx.fillStyle = hexA(th.accent, 0.5);
      ctx.fillRect(p.x, p.y, p.w, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(p.x, p.y + 12, p.w, 3);
    }
  }

  drawStrikeWarnings(ctx, a) {
    for (const s of this.pendingStrikes) {
      const k = 1 - s.t / 0.9;
      ctx.strokeStyle = hexA(a.theme.accent, 0.4 + 0.5 * k);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(s.x, a.groundY, 40 * k + 10, 8, 0, 0, TAU);
      ctx.stroke();
    }
  }

  /* Bloom simulation: a quarter-resolution copy of the frame, added back. */
  drawBloom(ctx) {
    const bw = this.bloomCanvas.width, bh = this.bloomCanvas.height;
    this.bctx.clearRect(0, 0, bw, bh);
    this.bctx.drawImage(this.canvas, 0, 0, bw, bh);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.16;
    ctx.drawImage(this.bloomCanvas, 0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
  }

  drawVignette(ctx, W, H) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

/* ---------- Boot ---------- */
const Blade = new Game();
Blade.init();
