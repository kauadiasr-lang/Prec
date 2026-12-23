/* ============================================================
   ui.js — HUD, menus, inventory (drag & drop + compare),
   skill tree, soul forge, minimap, announcements, loot log.
   ============================================================ */
'use strict';

/* ---------- Skill tree definition ---------- */
const SKILL_TREE = [
  {
    path: 'POWER', color: '#ff6b6b', nodes: [
      { id: 'pow1', name: 'Might', icon: '💪', cost: 1, desc: '+10% damage' },
      { id: 'pow2', name: 'Cruelty', icon: '🗡', cost: 1, req: 'pow1', desc: '+35% critical damage' },
      { id: 'pow3', name: 'Breaker', icon: '🔨', cost: 2, req: 'pow2', desc: '+30% stagger power' },
      { id: 'pow4', name: 'Warlord', icon: '👑', cost: 2, req: 'pow3', desc: '+15% damage' },
    ]
  },
  {
    path: 'AGILITY', color: '#4dd97a', nodes: [
      { id: 'agi1', name: 'Fleet Foot', icon: '👟', cost: 1, desc: '+10% move speed' },
      { id: 'agi2', name: 'Skydancer', icon: '🕊', cost: 1, req: 'agi1', desc: 'Double jump, +25 max stamina' },
      { id: 'agi3', name: 'Flowstate', icon: '🌊', cost: 2, req: 'agi2', desc: 'Faster dash, +40% perfect block window' },
      { id: 'agi4', name: 'Phantom', icon: '👻', cost: 2, req: 'agi3', desc: '+35% dodge roll i-frames' },
    ]
  },
  {
    path: 'ARCANE', color: '#4da3ff', nodes: [
      { id: 'arc1', name: 'Attunement', icon: '🔮', cost: 1, desc: '+20 max mana, +50% mana regen' },
      { id: 'arc2', name: 'Resonance', icon: '✨', cost: 1, req: 'arc1', desc: '+25% element power' },
      { id: 'arc3', name: 'Torrent', icon: '🌀', cost: 2, req: 'arc2', desc: 'Elemental skill cooldown 6s → 4s' },
      { id: 'arc4', name: 'Cataclysm', icon: '☄', cost: 2, req: 'arc3', desc: 'Ultimate deals +50% damage' },
    ]
  },
];

const UI = {
  g: null,
  el: {},
  dragItem: null,
  _bound: false,
  _prev: {},
  _ghostHp: 1,
  _ghostBoss: 1,

  init(game) {
    this.g = game;
    const ids = ['hud', 'hp-fill', 'hp-ghost', 'hp-text', 'st-fill', 'mp-fill', 'xp-fill', 'portrait-lvl', 'buffs',
      'wave-label', 'souls-count', 'boss-bar-wrap', 'boss-name', 'boss-fill', 'boss-ghost', 'boss-phase',
      'combo-wrap', 'combo-rank', 'combo-count', 'combo-dmg', 'combo-timer-fill',
      'sk-dash', 'sk-roll', 'sk-skill', 'sk-ult', 'minimap', 'loot-log', 'weapon-hud-icon', 'weapon-hud-name',
      'menu-screen', 'pause-screen', 'settings-screen', 'help-screen', 'meta-screen', 'inventory-screen',
      'skilltree-screen', 'death-screen', 'victory-screen', 'tooltip', 'announce',
      'menu-souls', 'menu-stats', 'meta-souls', 'meta-grid', 'death-stats', 'victory-stats',
      'equip-slots', 'inv-grid', 'inv-search', 'inv-filter', 'player-stats', 'sp-count', 'skilltree-grid', 'paperdoll'];
    for (const id of ids) this.el[id] = document.getElementById(id);
    this.mctx = this.el['minimap'].getContext('2d');
    this.bindButtons();
  },

  bindButtons() {
    if (this._bound) return; // listeners are bound exactly once
    this._bound = true;
    const g = this.g;
    const click = (id, fn) => {
      const b = document.getElementById(id);
      if (b) b.addEventListener('click', () => { g.ensureAudio(); AudioSys.menuClick(); fn(); });
    };
    click('btn-play', () => g.startRun());
    click('btn-meta', () => { this.renderMeta(); this.show('meta-screen'); });
    click('btn-help', () => this.show('help-screen'));
    click('btn-settings', () => this.show('settings-screen'));
    click('btn-settings-back', () => g.state === 'paused' ? this.show('pause-screen') : this.show('menu-screen'));
    click('btn-help-back', () => this.show('menu-screen'));
    click('btn-meta-back', () => this.show('menu-screen'));
    click('btn-resume', () => g.resume());
    click('btn-pause-inv', () => g.openInventory());
    click('btn-pause-skills', () => g.openSkillTree());
    click('btn-pause-settings', () => this.show('settings-screen'));
    click('btn-abandon', () => g.abandonRun());
    click('btn-inv-back', () => g.closeOverlay());
    click('btn-skills-back', () => g.closeOverlay());
    click('btn-death-retry', () => g.startRun());
    click('btn-death-menu', () => g.toMenu());
    click('btn-victory-next', () => g.nextDepth());
    click('btn-victory-menu', () => g.toMenu());

    // settings (stored in the save file)
    const S = g.settings;
    const master = document.getElementById('set-master');
    const music = document.getElementById('set-music');
    const shake = document.getElementById('set-shake');
    const dmgnum = document.getElementById('set-dmgnum');
    master.value = Math.round(S.master * 100);
    music.value = Math.round(S.music * 100);
    shake.checked = S.shake;
    dmgnum.checked = S.dmgnum;
    master.addEventListener('input', () => { S.master = master.value / 100; AudioSys.setMaster(S.master); g.saveMeta(); });
    music.addEventListener('input', () => { S.music = music.value / 100; AudioSys.setMusic(S.music * 0.6); g.saveMeta(); });
    shake.addEventListener('change', () => { S.shake = shake.checked; g.camera.enabled = S.shake; g.saveMeta(); });
    dmgnum.addEventListener('change', () => { S.dmgnum = dmgnum.checked; g.ftext.enabled = S.dmgnum; g.saveMeta(); });

    // inventory toolbar
    this.el['inv-search'].addEventListener('input', () => this.renderInventory());
    this.el['inv-filter'].addEventListener('change', () => this.renderInventory());
    document.getElementById('inv-sort-rarity').addEventListener('click', () => this.sortInv('rarity'));
    document.getElementById('inv-sort-power').addEventListener('click', () => this.sortInv('power'));
    document.getElementById('inv-salvage').addEventListener('click', () => this.salvage());
  },

  sortInv(mode) {
    AudioSys.menuClick();
    const inv = this.g.player.inventory;
    if (mode === 'rarity') inv.sort((a, b) => b.rarity - a.rarity || b.power - a.power);
    else inv.sort((a, b) => b.power - a.power);
    this.renderInventory();
  },
  salvage() {
    const p = this.g.player;
    const commons = p.inventory.filter(i => i.rarity === 0);
    if (!commons.length) return;
    p.inventory = p.inventory.filter(i => i.rarity !== 0);
    const souls = commons.length * 3;
    this.g.addSouls(souls);
    this.lootNote(`Salvaged ${commons.length} items → +${souls} souls`, '#ffce54');
    AudioSys.pickup(2);
    this.g.saveRun();
    this.renderInventory();
  },

  /* ---------- screen management ---------- */
  hideAllScreens() {
    for (const id of ['menu-screen', 'pause-screen', 'settings-screen', 'help-screen', 'meta-screen', 'inventory-screen', 'skilltree-screen', 'death-screen', 'victory-screen']) {
      this.el[id].classList.add('hidden');
    }
    this.hideTooltip();
  },
  show(id) {
    this.hideAllScreens();
    this.el[id].classList.remove('hidden');
    if (id === 'menu-screen') this.updateMenuStats();
  },

  announce(text, color = '#ffffff', dur = 1.6) {
    const a = this.el['announce'];
    a.textContent = text;
    a.style.color = color;
    a.classList.remove('hidden', 'fade');
    void a.offsetWidth; // restart the CSS animation
    clearTimeout(this._annT1); clearTimeout(this._annT2);
    this._annT1 = setTimeout(() => a.classList.add('fade'), dur * 1000);
    this._annT2 = setTimeout(() => a.classList.add('hidden'), dur * 1000 + 550);
  },

  lootNote(text, color = '#b8bcc8') {
    const log = this.el['loot-log'];
    const n = document.createElement('div');
    n.className = 'loot-note';
    n.textContent = text;
    n.style.borderLeftColor = color;
    log.appendChild(n);
    while (log.children.length > 6) log.removeChild(log.firstChild);
    setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 450); }, 3200);
  },

  updateMenuStats() {
    const m = this.g.meta;
    this.el['menu-souls'].textContent = `(☄ ${m.souls})`;
    this.el['menu-stats'].innerHTML =
      `DEEPEST ARENA: ${m.bestDepth} &nbsp;•&nbsp; TOTAL KILLS: ${m.totalKills} &nbsp;•&nbsp; BEST COMBO: ${m.bestCombo}<br>` +
      `ACHIEVEMENTS: ${Object.keys(m.achievements).length} / ${ACHIEVEMENTS.length}`;
  },

  /* ---------- HUD ---------- */
  setW(el, frac) { el.style.width = (clamp(frac, 0, 1) * 100).toFixed(1) + '%'; },

  updateHUD(dt) {
    const g = this.g, p = g.player;
    if (!p) return;
    this.setW(this.el['hp-fill'], p.hp / p.maxHp);
    this._ghostHp = lerp(this._ghostHp, p.hp / p.maxHp, 1 - Math.pow(0.05, dt));
    this.setW(this.el['hp-ghost'], Math.max(this._ghostHp, p.hp / p.maxHp));
    this.el['hp-text'].textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    this.setW(this.el['st-fill'], p.stamina / p.maxStamina);
    this.setW(this.el['mp-fill'], p.mana / p.maxMana);
    this.setW(this.el['xp-fill'], p.xp / p.xpNext());
    this.el['portrait-lvl'].textContent = p.level;
    this.el['souls-count'].textContent = g.meta.souls;
    const waveTxt = g.boss ? 'GUARDIAN' : `WAVE ${g.wave} / ${g.wavesPerDepth}`;
    this.el['wave-label'].textContent = `ARENA ${g.depth} — ${waveTxt}`;
    // status chips
    let buffHtml = '';
    for (const id in p.statuses) {
      if (p.statuses[id] > 0) {
        const d = STATUS_DEFS[id];
        buffHtml += `<div class="buff-chip" style="color:${d.color}">${d.icon} ${d.name} ${Math.ceil(p.statuses[id])}s</div>`;
      }
    }
    if (p.skillPoints > 0) buffHtml += `<div class="buff-chip" style="color:#c77dff">◆ ${p.skillPoints} skill point${p.skillPoints > 1 ? 's' : ''} [T]</div>`;
    if (this._prev.buffs !== buffHtml) { this.el['buffs'].innerHTML = buffHtml; this._prev.buffs = buffHtml; }
    // boss bar
    const boss = g.boss;
    if (boss && !boss.dead) {
      this.el['boss-bar-wrap'].classList.remove('hidden');
      this.el['boss-name'].textContent = boss.name.toUpperCase();
      this.setW(this.el['boss-fill'], boss.hp / boss.maxHp);
      this._ghostBoss = lerp(this._ghostBoss, boss.hp / boss.maxHp, 1 - Math.pow(0.05, dt));
      this.setW(this.el['boss-ghost'], Math.max(this._ghostBoss, boss.hp / boss.maxHp));
      this.el['boss-phase'].textContent = '◆'.repeat(boss.phase) + '◇'.repeat(3 - boss.phase) + '  ' + ELEMENTS[boss.element].icon;
    } else {
      this.el['boss-bar-wrap'].classList.add('hidden');
      this._ghostBoss = 1;
    }
    // combo
    const c = g.combo;
    if (c.count > 1) {
      this.el['combo-wrap'].classList.remove('hidden');
      const rank = g.comboRank();
      this.el['combo-rank'].textContent = rank.name;
      this.el['combo-rank'].style.background = `linear-gradient(180deg, #fff, ${rank.color})`;
      this.el['combo-count'].textContent = `${c.count} HITS`;
      this.el['combo-dmg'].textContent = `${c.dmg} DMG`;
      this.el['combo-timer-fill'].style.transform = `scaleX(${clamp(c.timer / g.COMBO_DECAY, 0, 1)})`;
      if (c.count !== this._prev.combo) {
        this._prev.combo = c.count;
        const r = this.el['combo-rank'];
        r.classList.remove('pop'); void r.offsetWidth; r.classList.add('pop');
      }
    } else {
      this.el['combo-wrap'].classList.add('hidden');
      this._prev.combo = 0;
    }
    // cooldown icons
    this.cdIcon('sk-dash', p.dashCd, p.skills.agi3 ? 0.42 : 0.6);
    this.cdIcon('sk-roll', p.rollCd, 1.0);
    this.cdIcon('sk-skill', p.skillCd, p.skills.arc3 ? 4 : 6);
    const ult = this.el['sk-ult'];
    ult.querySelector('.ult-fill').style.height = p.ultGauge + '%';
    ult.classList.toggle('ready', p.ultGauge >= 100);
    // weapon hud
    const w = p.weapon();
    const whName = w ? w.name : '(no weapon)';
    if (this._prev.wh !== whName) {
      this._prev.wh = whName;
      this.el['weapon-hud-icon'].textContent = w ? WEAPON_CLASSES[w.cls].icon : '✊';
      this.el['weapon-hud-icon'].style.borderColor = w ? RARITIES[w.rarity].color : 'var(--ui-border)';
      this.el['weapon-hud-name'].textContent = whName;
      this.el['weapon-hud-name'].style.color = w ? RARITIES[w.rarity].color : '#fff';
    }
    this.drawMinimap();
  },

  cdIcon(id, cd, max) {
    const el = this.el[id].querySelector('.cd-overlay');
    el.style.transform = `scaleY(${clamp(cd / max, 0, 1)})`;
  },

  drawMinimap() {
    const g = this.g, ctx = this.mctx;
    const W = 180, H = 54;
    ctx.clearRect(0, 0, W, H);
    if (!g.arena) return;
    const sx = W / g.arena.w;
    const yOf = (y) => H - 10 - (g.arena.groundY - y) * 0.055;
    ctx.fillStyle = 'rgba(120,140,255,0.25)';
    ctx.fillRect(0, H - 8, W, 3);
    for (const p of g.arena.platforms) ctx.fillRect(p.x * sx, yOf(p.y), p.w * sx, 2);
    for (const e of g.enemies) {
      if (e.dead) continue;
      ctx.fillStyle = e.isBoss ? '#ff5b7f' : (e.elite ? '#ffb347' : '#e8564f');
      const r = e.isBoss ? 4 : 2.5;
      ctx.fillRect(e.x * sx - r / 2, yOf(e.feet()) - r, r, r);
    }
    const p = g.player;
    if (p) {
      ctx.fillStyle = '#4dd97a';
      ctx.fillRect(p.x * sx - 2, yOf(p.feet()) - 3, 4, 4);
    }
  },

  /* ---------- Tooltip ---------- */
  showTooltip(item, x, y, compareWith) {
    const tt = this.el['tooltip'];
    tt.innerHTML = this.itemTooltipHTML(item, compareWith);
    tt.classList.remove('hidden');
    const r = tt.getBoundingClientRect();
    tt.style.left = clamp(x + 16, 8, window.innerWidth - r.width - 12) + 'px';
    tt.style.top = clamp(y - r.height / 2, 8, window.innerHeight - r.height - 12) + 'px';
  },
  hideTooltip() { this.el['tooltip'].classList.add('hidden'); },

  diffSpan(cur, other, invert = false) {
    if (other === undefined || other === null) return '';
    const d = cur - other;
    if (Math.abs(d) < 0.001) return '';
    const up = invert ? d < 0 : d > 0;
    const s = (typeof cur === 'number' && cur % 1 !== 0) ? d.toFixed(2) : Math.round(d);
    return ` <span class="${up ? 'tt-diff-up' : 'tt-diff-down'}">(${d > 0 ? '+' : ''}${s})</span>`;
  },

  itemTooltipHTML(it, cmp) {
    const rar = RARITIES[it.rarity];
    let h = `<h4 style="color:${rar.color}">${itemIcon(it)} ${it.name}</h4>`;
    if (it.kind === 'weapon') {
      const cls = WEAPON_CLASSES[it.cls];
      h += `<div class="tt-type">${rar.name} ${cls.name} — power ${it.power}</div>`;
      const c = cmp && cmp.kind === 'weapon' ? cmp : null;
      h += `<div class="tt-stat"><span>Damage</span><b>${it.dmg}${this.diffSpan(it.dmg, c && c.dmg)}</b></div>`;
      h += `<div class="tt-stat"><span>Speed</span><b>${it.speed}/s${this.diffSpan(it.speed, c && c.speed)}</b></div>`;
      h += `<div class="tt-stat"><span>Crit chance</span><b>${(it.crit * 100).toFixed(0)}%${this.diffSpan(it.crit, c && c.crit)}</b></div>`;
      h += `<div class="tt-stat"><span>Crit damage</span><b>×${it.critDmg}${this.diffSpan(it.critDmg, c && c.critDmg)}</b></div>`;
      h += `<div class="tt-stat"><span>Weight</span><b>${it.weight}${this.diffSpan(it.weight, c && c.weight, true)}</b></div>`;
      if (it.element) { const E = ELEMENTS[it.element]; h += `<div class="tt-stat"><span>Element</span><b style="color:${E.color}">${E.icon} ${E.name}</b></div>`; }
      h += `<hr><div style="opacity:0.75">Combo: ${cls.combo.join(' → ')} — <i>${cls.style}</i></div>`;
    } else {
      const slot = ARMOR_SLOTS.find(s => s.id === it.slot);
      h += `<div class="tt-type">${rar.name} ${slot ? slot.name : it.slot} — power ${it.power}</div>`;
      const c = cmp && cmp.kind === 'armor' ? cmp : null;
      h += `<div class="tt-stat"><span>Defense</span><b>${it.def}${this.diffSpan(it.def, c && c.def)}</b></div>`;
      h += `<div class="tt-stat"><span>Weight</span><b>${it.weight}${this.diffSpan(it.weight, c && c.weight, true)}</b></div>`;
      if (it.resist) { const E = ELEMENTS[it.resist.elem]; h += `<div class="tt-stat"><span>Resist</span><b style="color:${E.color}">${E.icon} ${(it.resist.v * 100).toFixed(0)}% ${E.name}</b></div>`; }
      if (it.set) {
        const s = ARMOR_SETS[it.set];
        const count = computeSetCounts(this.g.player.equip)[it.set] || 0;
        h += `<div class="tt-set">◈ ${s.name} Set (${count} equipped)<br><span style="opacity:${count >= 2 ? 1 : 0.5}">2pc: ${s.bonus2}</span><br><span style="opacity:${count >= 4 ? 1 : 0.5}">4pc: ${s.bonus4}</span></div>`;
      }
    }
    if (it.passive) h += `<div class="tt-passive">★ ${it.passive.name}: ${it.passive.desc}</div>`;
    h += `<div class="tt-dur">Durability ${Math.round(it.durability)}/${it.maxDurability}${it.durability <= 0 ? ' — DAMAGED (halved)' : ''}</div>`;
    return h;
  },

  /* ---------- Inventory ---------- */
  renderInventory() {
    const p = this.g.player;
    this.renderEquipSlots();
    this.renderPlayerStats();
    this.renderPaperdoll();
    const grid = this.el['inv-grid'];
    grid.innerHTML = '';
    const q = this.el['inv-search'].value.toLowerCase();
    const f = this.el['inv-filter'].value;
    for (const it of p.inventory) {
      if (f !== 'all' && it.kind !== f) continue;
      if (q && !it.name.toLowerCase().includes(q)) continue;
      grid.appendChild(this.makeItemCell(it));
    }
    if (!grid.children.length) {
      const d = document.createElement('div');
      d.style.cssText = 'grid-column:1/-1;opacity:0.5;text-align:center;padding:30px;font-size:13px;letter-spacing:2px';
      d.textContent = p.inventory.length ? 'No items match.' : 'Inventory empty — fight for loot!';
      grid.appendChild(d);
    }
  },

  makeItemCell(it) {
    const rar = RARITIES[it.rarity];
    const cell = document.createElement('div');
    cell.className = 'item-cell';
    cell.style.borderColor = rar.color;
    cell.style.boxShadow = `0 0 10px ${rar.glow}, inset 0 0 12px ${rar.glow}`;
    cell.textContent = itemIcon(it);
    const lvl = document.createElement('span');
    lvl.className = 'cell-lvl'; lvl.textContent = it.power; lvl.style.color = rar.color;
    cell.appendChild(lvl);
    if (it.element || (it.resist && it.kind === 'armor')) {
      const el = document.createElement('span');
      el.className = 'cell-elem';
      el.textContent = it.kind === 'weapon' ? (it.element ? ELEMENTS[it.element].icon : '') : (it.resist ? ELEMENTS[it.resist.elem].icon : '');
      cell.appendChild(el);
    }
    cell.draggable = true;
    cell.addEventListener('dragstart', e => {
      this.dragItem = { item: it, fromEquip: false };
      cell.classList.add('dragging');
      this.hideTooltip();
      e.dataTransfer.setData('text/plain', String(it.uid));
    });
    cell.addEventListener('dragend', () => { cell.classList.remove('dragging'); this.dragItem = null; });
    cell.addEventListener('mousemove', e => this.showTooltip(it, e.clientX, e.clientY, this.equippedCounterpart(it)));
    cell.addEventListener('mouseleave', () => this.hideTooltip());
    cell.addEventListener('click', () => {
      AudioSys.equip();
      this.g.equipItem(it);
      this.renderInventory();
    });
    return cell;
  },

  equippedCounterpart(it) {
    const eq = this.g.player.equip;
    if (it.kind === 'weapon') return eq.weapon;
    if (it.slot === 'ring1' || it.slot === 'ring2') return eq.ring1 || eq.ring2;
    return eq[it.slot];
  },

  renderEquipSlots() {
    const p = this.g.player;
    const wrap = this.el['equip-slots'];
    wrap.innerHTML = '';
    const slots = [{ id: 'weapon', name: 'Weapon', icon: '⚔' }, ...ARMOR_SLOTS];
    for (const s of slots) {
      const it = p.equip[s.id];
      const div = document.createElement('div');
      div.className = 'equip-slot' + (it ? ' filled' : '');
      if (it) {
        const rar = RARITIES[it.rarity];
        div.style.borderColor = rar.color;
        div.style.boxShadow = `0 0 10px ${rar.glow}`;
        div.textContent = itemIcon(it);
        div.draggable = true;
        div.addEventListener('dragstart', e => {
          this.dragItem = { item: it, fromEquip: true };
          this.hideTooltip();
          e.dataTransfer.setData('text/plain', String(it.uid));
        });
        div.addEventListener('dragend', () => { this.dragItem = null; });
        div.addEventListener('mousemove', e => this.showTooltip(it, e.clientX, e.clientY, null));
        div.addEventListener('mouseleave', () => this.hideTooltip());
        div.addEventListener('click', () => { AudioSys.equip(); this.g.unequipItem(it); this.renderInventory(); });
      } else {
        div.textContent = s.icon;
        div.style.opacity = 0.45;
      }
      const lab = document.createElement('span');
      lab.className = 'slot-label'; lab.textContent = s.name;
      div.appendChild(lab);
      // drop target
      div.addEventListener('dragover', e => {
        if (this.dragItem && slotAccepts(s.id, this.dragItem.item)) { e.preventDefault(); div.classList.add('drop-ok'); }
      });
      div.addEventListener('dragleave', () => div.classList.remove('drop-ok'));
      div.addEventListener('drop', e => {
        e.preventDefault();
        div.classList.remove('drop-ok');
        if (this.dragItem && slotAccepts(s.id, this.dragItem.item) && !this.dragItem.fromEquip) {
          AudioSys.equip();
          this.g.equipItem(this.dragItem.item, s.id);
          this.renderInventory();
        }
      });
      wrap.appendChild(div);
    }
    // dropping an equipped item on the inventory grid unequips it
    const grid = this.el['inv-grid'];
    grid.ondragover = e => { if (this.dragItem && this.dragItem.fromEquip) e.preventDefault(); };
    grid.ondrop = e => {
      e.preventDefault();
      if (this.dragItem && this.dragItem.fromEquip) {
        AudioSys.equip();
        this.g.unequipItem(this.dragItem.item);
        this.renderInventory();
      }
    };
  },

  renderPlayerStats() {
    const p = this.g.player;
    const s = p.stats;
    const w = p.weapon();
    const lines = [
      ['Level', p.level], ['HP', `${Math.ceil(p.hp)}/${p.maxHp}`],
      ['Damage', w ? `${w.dmg} ×${s.dmgMult.toFixed(2)}` : '—'],
      ['Defense', Math.round(s.def)],
      ['Crit', `${(((w ? w.crit : 0) + s.crit) * 100).toFixed(0)}%`],
      ['Weight', s.weight],
      ['Move', `${Math.round(s.moveMult * 100)}%`],
      ['Elem power', `${Math.round(s.elemPower * 100)}%`],
      ['Luck', `+${Math.round(s.luck * 100)}%`],
      ['Souls bonus', `+${Math.round((s.soulMult - 1) * 100)}%`],
    ];
    let html = lines.map(([k, v]) => `<div>${k}: <b style="color:#dfe4ff">${v}</b></div>`).join('');
    const sets = Object.entries(s.sets).filter(([, n]) => n >= 2);
    if (sets.length) html += sets.map(([k, n]) => `<div style="color:${ARMOR_SETS[k].color}">◈ ${ARMOR_SETS[k].name} ×${n}</div>`).join('');
    this.el['player-stats'].innerHTML = html;
  },

  renderPaperdoll() {
    const wrap = this.el['paperdoll'];
    wrap.innerHTML = '';
    const cv = document.createElement('canvas');
    cv.width = 140; cv.height = 150;
    const ctx = cv.getContext('2d');
    ctx.translate(70, 85);
    ctx.scale(1.7, 1.7);
    const p = this.g.player;
    // draw the player's own renderer in a neutral pose (no trail, aura or attack)
    const saved = { state: p.state, blocking: p.blocking, vx: p.vx, ultT: p.ultT, attack: p.attack };
    p.state = 'idle'; p.blocking = false; p.vx = 0; p.attack = null; p.ultT = 0;
    p.drawBody(ctx, 0, 0, 1, false);
    p.state = saved.state; p.blocking = saved.blocking; p.vx = saved.vx; p.attack = saved.attack; p.ultT = saved.ultT;
    wrap.appendChild(cv);
  },

  /* ---------- Skill tree ---------- */
  renderSkillTree() {
    const p = this.g.player;
    this.el['sp-count'].textContent = p.skillPoints;
    const grid = this.el['skilltree-grid'];
    grid.innerHTML = '';
    for (const path of SKILL_TREE) {
      const col = document.createElement('div');
      col.className = 'tree-path';
      col.innerHTML = `<h3 style="color:${path.color}">${path.path}</h3>`;
      for (const node of path.nodes) {
        const owned = !!p.skills[node.id];
        const reqOk = !node.req || p.skills[node.req];
        const canBuy = !owned && reqOk && p.skillPoints >= node.cost;
        const div = document.createElement('div');
        div.className = 'skill-node' + (owned ? ' owned' : canBuy ? ' can-buy' : ' locked');
        div.innerHTML = `<div class="node-icon">${node.icon}</div><div><h5>${node.name}</h5><p>${node.desc}</p></div>` +
          `<div class="node-cost">${owned ? '✓' : node.cost + ' pt'}</div>`;
        if (canBuy) {
          div.addEventListener('click', () => {
            p.skillPoints -= node.cost;
            p.skills[node.id] = true;
            p.recalcStats();
            AudioSys.levelUp();
            this.g.saveRun();
            this.renderSkillTree();
          });
        }
        col.appendChild(div);
      }
      grid.appendChild(col);
    }
  },

  /* ---------- Soul forge ---------- */
  renderMeta() {
    const g = this.g;
    this.el['meta-souls'].textContent = g.meta.souls;
    const grid = this.el['meta-grid'];
    grid.innerHTML = '';
    for (const def of META_UPGRADES) {
      const lvl = g.meta.upgrades[def.id] || 0;
      const cost = def.baseCost + lvl * def.costGrowth;
      const maxed = lvl >= def.max;
      const card = document.createElement('div');
      card.className = 'meta-card';
      card.innerHTML = `<h4>${def.icon} ${def.name}</h4><div class="meta-rank">RANK ${lvl} / ${def.max}</div><p>${def.desc}</p>`;
      const btn = document.createElement('button');
      btn.className = 'meta-buy';
      btn.textContent = maxed ? 'MAXED' : `FORGE — ☄ ${cost}`;
      btn.disabled = maxed || g.meta.souls < cost;
      btn.addEventListener('click', () => {
        if (g.meta.souls >= cost && !maxed) {
          g.meta.souls -= cost;
          g.meta.upgrades[def.id] = lvl + 1;
          g.saveMeta();
          AudioSys.levelUp();
          if (g.player) g.player.recalcStats();
          this.renderMeta();
          this.updateMenuStats();
        }
      });
      card.appendChild(btn);
      grid.appendChild(card);
    }
  },
};
