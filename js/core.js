/* ============================================================
   core.js — RNG, math utils, input, camera, particle pool,
   floating text pool, procedural WebAudio engine.
   ============================================================ */
'use strict';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const sign = v => v < 0 ? -1 : 1;

/* ---------- Seeded RNG (mulberry32). Used for everything that must be
   reproducible per run (arena layout, loot, enemy mix). ---------- */
const R = {
  s: (Date.now() >>> 0),
  setSeed(seed) { this.s = seed >>> 0; },
  rand() {
    this.s = (this.s + 0x6D2B79F5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },
  range(a, b) { return a + this.rand() * (b - a); },
  int(a, b) { return Math.floor(this.range(a, b + 1)); },
  pick(arr) { return arr[Math.floor(this.rand() * arr.length)]; },
  chance(p) { return this.rand() < p; },
  // weighted pick from [{w: weight, ...}, ...]
  weighted(arr) {
    let total = 0;
    for (const it of arr) total += it.w;
    let roll = this.rand() * total;
    for (const it of arr) { roll -= it.w; if (roll <= 0) return it; }
    return arr[arr.length - 1];
  }
};

/* ---------- Input (edge + held state; listeners bound exactly once) ---------- */
class Input {
  constructor() {
    this.down = {};
    this.pressed = {};
    this.released = {};
    this._bound = false;
  }
  bind() {
    if (this._bound) return; // prevent duplicate listeners
    this._bound = true;
    window.addEventListener('keydown', e => {
      if (e.repeat) return;
      this.down[e.code] = true;
      this.pressed[e.code] = true;
      // these keep the page still during a fight; in the menus they move and press things
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code) && Input.fighting()) e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      this.down[e.code] = false;
      this.released[e.code] = true;
    });
    window.addEventListener('blur', () => { this.down = {}; });
  }
  static fighting() {
    const pause = typeof document !== 'undefined' && document.getElementById('pause');
    return !!pause && typeof G !== 'undefined' && G.view === 'fight' && pause.classList.contains('hidden');
  }
  isDown(...codes) { return codes.some(c => this.down[c]); }
  wasPressed(...codes) { return codes.some(c => this.pressed[c]); }
  wasReleased(...codes) { return codes.some(c => this.released[c]); }
  endFrame() { this.pressed = {}; this.released = {}; }
}

/* ---------- Camera (shake, zoom, flash) ---------- */
class Camera {
  constructor() {
    this.x = 0; this.y = 0;
    this.zoom = 1; this.targetZoom = 1;
    this.shakeMag = 0; this.shakeDur = 0; this.shakeT = 0;
    this.ox = 0; this.oy = 0;
    this.enabled = true; // screen shake toggle
    this.flash = 0; this.flashColor = '#fff';
  }
  shake(mag, dur) {
    if (!this.enabled) return;
    if (mag > this.shakeMag || this.shakeT >= this.shakeDur) {
      this.shakeMag = mag; this.shakeDur = dur; this.shakeT = 0;
    }
  }
  doFlash(color, amt) { this.flashColor = color; this.flash = Math.max(this.flash, amt); }
  update(dt, fx, fy, viewW, viewH, arenaW) {
    const halfW = viewW / (2 * this.zoom);
    const tx = clamp(fx, halfW, Math.max(halfW, arenaW - halfW));
    this.x = lerp(this.x, tx, 1 - Math.pow(0.0015, dt));
    this.y = lerp(this.y, fy, 1 - Math.pow(0.002, dt));
    this.zoom = lerp(this.zoom, this.targetZoom, 1 - Math.pow(0.01, dt));
    if (this.shakeT < this.shakeDur) {
      this.shakeT += dt;
      const decay = 1 - this.shakeT / this.shakeDur;
      this.ox = (Math.random() * 2 - 1) * this.shakeMag * decay;
      this.oy = (Math.random() * 2 - 1) * this.shakeMag * decay;
    } else { this.ox = 0; this.oy = 0; this.shakeMag = 0; }
    this.flash = Math.max(0, this.flash - dt * 3);
  }
  apply(ctx, viewW, viewH) {
    ctx.save();
    ctx.translate(viewW / 2, viewH / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x + this.ox, -this.y + this.oy);
  }
  restore(ctx) { ctx.restore(); }
}

/* ---------- Particle pool (ring buffer: zero allocation per spawn) ---------- */
class Particle {
  constructor() { this.reset(); }
  reset() {
    this.active = false; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.life = 0; this.maxLife = 1; this.size = 3; this.endSize = 0;
    this.color = '#fff'; this.grav = 0; this.drag = 1;
    this.shape = 'circle'; this.rot = 0; this.rotV = 0; this.add = true;
    this.wobble = 0; this.seed = 0;
  }
}

class ParticleSystem {
  constructor(max = 900) {
    this.pool = [];
    for (let i = 0; i < max; i++) this.pool.push(new Particle());
    this.cursor = 0;
    this.max = max;
  }
  get() {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.max;
    p.reset();
    p.active = true;
    p.seed = Math.random() * 10;
    return p;
  }
  spawn(cfg) {
    const p = this.get();
    Object.assign(p, cfg);
    p.maxLife = p.life;
    return p;
  }
  /* --- burst helpers --- */
  sparks(x, y, color, n = 10, speed = 320, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = (opts.angle !== undefined) ? opts.angle + (Math.random() - 0.5) * (opts.spread || 1.6) : Math.random() * TAU;
      const s = speed * (0.35 + Math.random() * 0.85);
      this.spawn({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.25 + Math.random() * 0.3, size: 2 + Math.random() * 2.5, endSize: 0,
        color, grav: opts.grav !== undefined ? opts.grav : 700, drag: 0.9, shape: 'spark', add: true
      });
    }
  }
  explosion(x, y, color, color2, n = 26, radius = 380) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = radius * (0.2 + Math.random());
      this.spawn({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
        life: 0.4 + Math.random() * 0.5, size: 5 + Math.random() * 8, endSize: 0,
        color: Math.random() < 0.5 ? color : color2, grav: 220, drag: 0.82, add: true
      });
    }
    this.ring(x, y, color, 1);
  }
  ring(x, y, color, scale = 1) {
    this.spawn({ x, y, vx: 0, vy: 0, life: 0.35, size: 8 * scale, endSize: 130 * scale, color, shape: 'ring', add: true });
  }
  smoke(x, y, n = 6, color = 'rgba(120,120,130,0.45)') {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 60,
        life: 0.7 + Math.random() * 0.8, size: 6 + Math.random() * 8, endSize: 26,
        color, grav: -40, drag: 0.94, add: false, shape: 'soft'
      });
    }
  }
  dust(x, y, dir = 0, n = 5) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x, y: y - 2, vx: dir * (40 + Math.random() * 120) + (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 50,
        life: 0.3 + Math.random() * 0.3, size: 3 + Math.random() * 4, endSize: 10,
        color: 'rgba(190,180,160,0.5)', grav: 160, drag: 0.9, add: false, shape: 'soft'
      });
    }
  }
  shards(x, y, color, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = 140 + Math.random() * 260;
      this.spawn({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120,
        life: 0.5 + Math.random() * 0.4, size: 3 + Math.random() * 5, endSize: 1,
        color, grav: 900, drag: 0.96, shape: 'shard', rot: Math.random() * TAU, rotV: (Math.random() - 0.5) * 20, add: true
      });
    }
  }
  lightning(x1, y1, x2, y2, color = '#aef') {
    const steps = 9;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jx = (Math.random() - 0.5) * 26 * Math.sin(t * Math.PI);
      const jy = (Math.random() - 0.5) * 26 * Math.sin(t * Math.PI);
      this.spawn({
        x: lerp(x1, x2, t) + jx, y: lerp(y1, y2, t) + jy, vx: 0, vy: 0,
        life: 0.14 + Math.random() * 0.1, size: 4 + Math.random() * 3, endSize: 0, color, add: true
      });
    }
  }
  fire(x, y, n = 4) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 12, y, vx: (Math.random() - 0.5) * 40, vy: -60 - Math.random() * 90,
        life: 0.35 + Math.random() * 0.35, size: 5 + Math.random() * 5, endSize: 0,
        color: Math.random() < 0.5 ? '#ff9c3f' : '#ff5722', grav: -140, drag: 0.95, add: true, shape: 'soft', wobble: 40
      });
    }
  }
  update(dt) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      const dr = Math.pow(p.drag, dt * 60);
      p.vx *= dr; p.vy *= dr;
      p.vy += p.grav * dt;
      if (p.wobble) p.vx += Math.sin(p.life * 20 + p.seed) * p.wobble * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.rotV * dt;
    }
  }
  draw(ctx) {
    for (const p of this.pool) {
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const size = lerp(p.endSize, p.size, t);
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
      ctx.fillStyle = p.color;
      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color; ctx.lineWidth = 3 * t + 0.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, size), 0, TAU); ctx.stroke();
      } else if (p.shape === 'spark') {
        const len = Math.min(18, Math.hypot(p.vx, p.vy) * 0.03 + 2);
        const a = Math.atan2(p.vy, p.vx);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
        ctx.fillRect(-len, -size / 2, len * 2, size);
        ctx.restore();
      } else if (p.shape === 'shard') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.moveTo(-size, 0); ctx.lineTo(0, -size * 1.6); ctx.lineTo(size, 0); ctx.lineTo(0, size * 0.8); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.shape === 'soft') {
        const r = Math.max(0.5, size);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, p.color); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, size), 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

/* ---------- Floating combat text pool ---------- */
class FloatText {
  constructor() { this.active = false; }
}
class FloatTextPool {
  constructor(max = 80) {
    this.pool = [];
    for (let i = 0; i < max; i++) this.pool.push(new FloatText());
    this.cursor = 0;
    this.enabled = true;
  }
  add(x, y, text, opts = {}) {
    if (!this.enabled && !opts.always) return;
    const f = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;
    f.active = true; f.x = x + (Math.random() - 0.5) * 18; f.y = y;
    f.vx = (Math.random() - 0.5) * 40; f.vy = -(opts.rise || 90);
    f.text = text; f.life = f.maxLife = opts.life || 0.9;
    f.color = opts.color || '#fff'; f.size = opts.size || 16;
    f.crit = !!opts.crit; f.stroke = opts.stroke || '#000';
  }
  update(dt) {
    for (const f of this.pool) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) { f.active = false; continue; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 60 * dt;
    }
  }
  draw(ctx) {
    for (const f of this.pool) {
      if (!f.active) continue;
      const t = f.life / f.maxLife;
      const pop = f.crit ? (1 + Math.max(0, t - 0.7) * 3) : 1;
      ctx.globalAlpha = Math.min(1, t * 3);
      ctx.font = `900 ${Math.round(f.size * pop)}px 'Segoe UI', sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5; ctx.strokeStyle = f.stroke; ctx.lineJoin = 'round';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }
}

/* ---------- Procedural audio engine (all sounds synthesised with WebAudio) ---------- */
const AudioSys = {
  ctx: null, master: null, musicGain: null, sfxGain: null,
  musicOn: true, _musicTimer: null, _musicStep: 0, _noiseBuf: null,
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { return; }
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.connect(this.master);
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.45; this.musicGain.connect(this.master);
    const len = this.ctx.sampleRate;
    this._noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this._noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  },
  resume() { if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume(); },   // iOS says "interrupted"
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); },
  setMaster(v) { if (this.master) this.master.gain.value = v; },
  setMusic(v) { if (this.musicGain) this.musicGain.gain.value = v; },
  now() { return this.ctx ? this.ctx.currentTime : 0; },

  tone(freq, dur, { type = 'sine', vol = 0.3, slide = 0, attack = 0.005, delay = 0, dest = null } = {}) {
    if (!this.ctx) return;
    const t = this.now() + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxGain);
    o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, { vol = 0.3, freq = 1200, q = 1, type = 'bandpass', slide = 0, delay = 0, dest = null } = {}) {
    if (!this.ctx) return;
    const t = this.now() + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfxGain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  },

  /* --- named SFX --- */
  swing(pitch = 1) { this.noise(0.14, { vol: 0.16, freq: 900 * pitch, slide: -600 * pitch, q: 2 }); },
  hit(pitch = 1) {
    this.noise(0.1, { vol: 0.35, freq: 2000 * pitch, slide: -1400, q: 0.8 });
    this.tone(160 * pitch, 0.12, { type: 'square', vol: 0.18, slide: -80 });
  },
  heavyHit() {
    this.noise(0.2, { vol: 0.4, freq: 900, slide: -700, q: 0.7 });
    this.tone(70, 0.28, { type: 'sine', vol: 0.55, slide: -40 });
    this.tone(45, 0.34, { type: 'triangle', vol: 0.4, slide: -20 });
  },
  crit() {
    this.tone(1400, 0.09, { type: 'square', vol: 0.2, slide: 600 });
    this.tone(2200, 0.16, { type: 'sine', vol: 0.25, slide: 900, delay: 0.02 });
    this.heavyHit();
  },
  dash() { this.noise(0.18, { vol: 0.2, freq: 500, slide: 1800, q: 1.4 }); },
  roll() { this.noise(0.22, { vol: 0.16, freq: 300, slide: 500, q: 1 }); },
  jump() { this.tone(300, 0.12, { type: 'triangle', vol: 0.12, slide: 200 }); },
  land() { this.noise(0.08, { vol: 0.14, freq: 300, slide: -150, q: 1 }); this.tone(90, 0.1, { vol: 0.15, slide: -30 }); },
  block() {
    this.tone(700, 0.1, { type: 'square', vol: 0.14, slide: -200 });
    this.noise(0.07, { vol: 0.2, freq: 3200, q: 3 });
  },
  perfectBlock() {
    this.tone(1200, 0.24, { type: 'sine', vol: 0.3, slide: 500 });
    this.tone(1810, 0.3, { type: 'sine', vol: 0.22, slide: 700, delay: 0.03 });
    this.noise(0.12, { vol: 0.22, freq: 5000, q: 4 });
  },
  parryCounter() { this.tone(500, 0.2, { type: 'sawtooth', vol: 0.2, slide: 900 }); },
  explosion() {
    this.noise(0.6, { vol: 0.5, freq: 500, slide: -420, q: 0.5, type: 'lowpass' });
    this.tone(60, 0.5, { type: 'sine', vol: 0.6, slide: -35 });
  },
  charge(t) { this.tone(200 + t * 500, 0.08, { type: 'sawtooth', vol: 0.06 + t * 0.05 }); },
  chargeRelease() { this.tone(150, 0.3, { type: 'sawtooth', vol: 0.3, slide: -100 }); this.noise(0.3, { vol: 0.3, freq: 1200, slide: -900 }); },
  hurt() { this.tone(220, 0.18, { type: 'square', vol: 0.22, slide: -120 }); this.noise(0.12, { vol: 0.2, freq: 800, slide: -500 }); },
  death() {
    this.tone(300, 0.8, { type: 'sawtooth', vol: 0.3, slide: -260 });
    this.noise(0.9, { vol: 0.35, freq: 800, slide: -750, type: 'lowpass' });
  },
  execute() {
    this.noise(0.5, { vol: 0.5, freq: 2500, slide: -2300, q: 0.6 });
    this.tone(50, 0.6, { type: 'sine', vol: 0.7, slide: -25 });
    this.tone(900, 0.4, { type: 'sawtooth', vol: 0.2, slide: -700, delay: 0.05 });
  },
  pickup(r = 0) {
    const base = 500 + r * 90;
    this.tone(base, 0.1, { type: 'sine', vol: 0.16 });
    this.tone(base * 1.5, 0.16, { type: 'sine', vol: 0.16, delay: 0.07 });
  },
  levelUp() {
    [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.2, delay: i * 0.09 }));
  },
  menuClick() { this.tone(600, 0.06, { type: 'square', vol: 0.08, slide: 150 }); },
  menuOpen() { this.tone(400, 0.12, { type: 'sine', vol: 0.12, slide: 300 }); },
  equip() { this.tone(320, 0.09, { type: 'square', vol: 0.12 }); this.noise(0.08, { vol: 0.12, freq: 4000, q: 2, delay: 0.04 }); },
  bossWarning() {
    [0, 0.45, 0.9].forEach(d => {
      this.tone(180, 0.4, { type: 'sawtooth', vol: 0.3, slide: -60, delay: d });
      this.tone(90, 0.4, { type: 'square', vol: 0.25, slide: -30, delay: d });
    });
  },
  victory() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', vol: 0.22, delay: i * 0.13 }));
  },
  ultimate() {
    this.tone(80, 1.2, { type: 'sawtooth', vol: 0.35, slide: 160 });
    this.noise(1.2, { vol: 0.25, freq: 300, slide: 3000, q: 2 });
  },
  elementSfx(elem) {
    switch (elem) {
      case 'fire': this.noise(0.3, { vol: 0.25, freq: 900, slide: -300, q: 0.8 }); break;
      case 'ice': this.tone(1800, 0.2, { type: 'sine', vol: 0.2, slide: 900 }); this.noise(0.12, { vol: 0.18, freq: 6000, q: 4 }); break;
      case 'lightning': this.noise(0.15, { vol: 0.35, freq: 4000, slide: -3000, q: 0.5 }); this.tone(120, 0.12, { type: 'square', vol: 0.2 }); break;
      case 'earth': this.tone(60, 0.3, { vol: 0.4, slide: -20 }); this.noise(0.25, { vol: 0.3, freq: 250, q: 1, type: 'lowpass' }); break;
      case 'wind': this.noise(0.4, { vol: 0.2, freq: 700, slide: 1500, q: 3 }); break;
      case 'water': this.tone(500, 0.2, { type: 'sine', vol: 0.18, slide: -350 }); this.noise(0.2, { vol: 0.15, freq: 1500, slide: -800, q: 2 }); break;
      case 'poison': this.noise(0.35, { vol: 0.18, freq: 500, slide: 250, q: 5 }); break;
      case 'dark': this.tone(110, 0.5, { type: 'sawtooth', vol: 0.22, slide: -70 }); break;
      case 'light': this.tone(1300, 0.3, { type: 'sine', vol: 0.2, slide: 600 }); break;
      case 'void': this.tone(55, 0.6, { type: 'square', vol: 0.25, slide: -30 }); this.noise(0.4, { vol: 0.2, freq: 200, slide: 2500, q: 3 }); break;
      default: this.hit();
    }
  },

  /* --- ambient combat music: dark pulsing loop --- */
  // one tune per stage: city, temple, cavern, glacier, forest, desert
  TUNES: [
    { root: 55,    scale: [0, 3, 5, 7, 10], step: 0.21,  bass: 'triangle', lead: 'sine',     beat: [0, 8],         melody: [0, 2, 4, 3, 1, 2, 4, 2] },
    { root: 58.27, scale: [0, 2, 5, 7, 9],  step: 0.24,  bass: 'sine',     lead: 'triangle', beat: [0, 10],        melody: [4, 3, 2, 0, 2, 3, 1, 0] },
    { root: 46.25, scale: [0, 1, 5, 7, 8],  step: 0.19,  bass: 'sawtooth', lead: 'square',   beat: [0, 4, 8, 12],  melody: [0, 1, 0, 3, 0, 1, 4, 3] },
    { root: 65.41, scale: [0, 2, 3, 7, 10], step: 0.26,  bass: 'sine',     lead: 'sine',     beat: [0],            melody: [4, 2, 3, 1, 4, 3, 0, 2] },
    { root: 49,    scale: [0, 2, 4, 7, 9],  step: 0.23,  bass: 'triangle', lead: 'triangle', beat: [0, 6, 8],      melody: [0, 2, 1, 3, 2, 4, 3, 1] },
    { root: 51.91, scale: [0, 1, 4, 5, 8],  step: 0.2,   bass: 'triangle', lead: 'sawtooth', beat: [0, 6, 10],     melody: [2, 1, 0, 1, 4, 3, 2, 1] },
  ],
  startMusic(theme = 0) {
    if (!this.ctx || this._musicTimer) return;
    const tune = this.TUNES[theme % this.TUNES.length];
    const note = (deg, octave) => tune.root * octave * Math.pow(2, tune.scale[((deg % 5) + 5) % 5] / 12);
    const quiet = tune.lead === 'sawtooth' || tune.lead === 'square' ? 0.45 : 1;   // harsh waves play softer
    this._musicStep = 0;
    const tick = () => {
      if (!this.musicOn) return;
      const s = this._musicStep++;
      const inBar = s % 16, bar = Math.floor(s / 16) % 4;
      if (s % 4 === 0) {
        const n = note(bar === 3 ? 3 : bar, 1);
        this.tone(n, 0.42, { type: tune.bass, vol: 0.2 * (tune.bass === 'sawtooth' ? 0.45 : 1), dest: this.musicGain });
        this.tone(n * 0.5, 0.42, { type: 'sine', vol: 0.18, dest: this.musicGain });
      }
      if (tune.beat.includes(inBar)) this.tone(90, 0.12, { type: 'sine', vol: 0.32, slide: -50, dest: this.musicGain });
      if (s % 2 === 1) this.noiseToMusic(0.03, 7000, 0.03);
      // a phrase of eight notes, every other bar, so the tune breathes
      if (bar % 2 === 1 && s % 2 === 0) {
        const deg = tune.melody[inBar / 2] + (bar === 3 ? 1 : 0);
        this.tone(note(deg, 4), 0.3, { type: tune.lead, vol: 0.06 * quiet, dest: this.musicGain, slide: -4 });
      }
    };
    this._musicTimer = setInterval(tick, tune.step * 1000);
  },
  noiseToMusic(dur, freq, vol) {
    if (!this.ctx) return;
    const t = this.now();
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.musicGain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  },
  stopMusic() {
    if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; }
  }
};
