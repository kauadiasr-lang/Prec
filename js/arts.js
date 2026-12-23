'use strict';
/* ============================================================
   arts.js — the 42 classes (weapon × element). Deterministic, like
   fight.js: no randomness, no clock, no trigonometry.

   type 'especial'  → cast(m, i, c) replaces the weapon power on U
   type 'passiva' / 'sinergia' → hooks below; U keeps the weapon's basic power
     boost(a, d, move)          damage multiplier
     onHit(m, ai, di, move, dmg) after a clean hit
   ============================================================ */

const TYPE_PT = { especial: 'Especial', passiva: 'Passiva', sinergia: 'Sinergia' };

const mv = (zone, hstun, kb, extra) => Object.assign({ zone, hstun, kb, bstun: 10, dmg: 10 }, extra);
const gap = (a, b) => Math.abs(a.x - b.x);
const toward = (a, b) => (b.x >= a.x ? 1 : -1);
const inStage = x => clamp(x, FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2);
const fxEvent = (m, kind, el, x, y, x2) => m.events.push({ type: 'fx', kind, el, x, y, x2 });

/* Damage that does not stagger (burns, poison, ground hazards). */
function tickDamage(m, ai, di, n) {
  const d = m.fighters[di];
  if (m.phase !== 'fight' || d.hp <= 0) return;
  d.hp -= n * matchup(m, ai, di);
  if (d.hp <= 0 && !revive(m, di)) { d.hp = 0; endRound(m, ai, 'ko'); }
}

/* Cast animation only. */
function pose(f, rec, weapon) {
  castState(f, rec);
  if (weapon) f.atk.weapon = weapon;
}

/* Common values for a cast: who, where and how hard. */
function castCtx(m, i) {
  const f = m.fighters[i], o = m.fighters[1 - i];
  const el = elementOf(f.hero).key;
  return {
    f, o, el, dir: f.facing, power: f.hero.stats.dmg * weaponOf(f.hero).dmg * berserk(f),
    shoot: (kind, x, y, vx, r, life, move, dmg, extra) =>
      spawnProj(m, i, x, y, vx, r, life, move, dmg, f.hero.syn.hue, kind, Object.assign({ el }, extra)),
  };
}

const ARTS = {
  /* ---------------- Faca ---------------- */
  'faca|fogo': { cls: 'Lâminas Incandescentes', type: 'passiva', desc: 'Facas em brasa: +25% de dano.', boost: () => 1.25 },
  'faca|gelo': { cls: 'Sinceros Espirituais', type: 'especial', desc: 'Arremessa três facas de gelo que deixam o rival lento.', cd: 200,
    cast(m, i, c) {
      for (let k = 0; k < 3; k++) c.shoot('faca', c.f.x + c.dir * 30, c.f.y - 84 + k * 18, c.dir * 10, 7, 100, mv('high', 13, 3, { fx: 'gelo' }), 5 * c.power, { delay: 6 + k * 7 });
      pose(c.f, 30);
    } },
  'faca|natureza': { cls: 'Ferrões da Mata', type: 'passiva', desc: 'Cada acerto envenena; o veneno acumula até 3 vezes.',
    onHit(m, ai, di) { const d = m.fighters[di]; d.poison = Math.min(3, d.poison + 1); d.poisonT = 200; } },
  'faca|raio': { cls: 'Dançarinos da Faísca', type: 'sinergia', desc: 'A cada 3 acertos seguidos cai um raio que atordoa.',
    onHit(m, ai, di) {
      const a = m.fighters[ai], d = m.fighters[di];
      if (a.combo % 3 !== 0) return;
      d.lock += 20; d.zap = 34;
      fxEvent(m, 'bolt', 'raio', d.x, d.y);
      tickDamage(m, ai, di, 6);
    } },
  'faca|agua': { cls: 'Presas da Maré', type: 'especial', desc: 'Atira uma faca que vai e volta: acerta na ida e na volta.', cd: 220,
    cast(m, i, c) {
      c.shoot('boomerang', c.f.x + c.dir * 30, c.f.y - 70, c.dir * 12, 13, 200, mv('high', 16, 4), 9 * c.power, { ai: 'boomerang', ax: -c.dir * 0.34, pierce: true });
      pose(c.f, 24);
    } },
  'faca|arcano': { cls: 'Ilusionistas do Fio', type: 'especial', desc: 'Cinco facas flutuam em volta e disparam uma a uma.', cd: 300,
    cast(m, i, c) {
      [[-44, -96], [-26, -138], [4, -154], [34, -138], [50, -96]].forEach(([ox, oy], k) => {
        c.shoot('orbit', c.f.x + ox, c.f.y + oy, 0, 7, 110, mv('high', 12, 2), 4 * c.power, { ai: 'orbit', ox, oy, delay: 40 + k * 14 });
      });
      pose(c.f, 20);
    } },
  'faca|sombra': { cls: 'Carrascos Silenciosos', type: 'sinergia', desc: 'Golpe pelas costas causa o dobro de dano.',
    boost: (a, d) => (d.facing !== toward(d, a) ? 2 : 1) },

  /* ---------------- Martelo ---------------- */
  'martelo|fogo': { cls: 'Forjadores do Abismo', type: 'especial', desc: 'Bate no chão e ergue três colunas de lava.', cd: 320,
    cast(m, i, c) {
      for (let k = 0; k < 3; k++) c.shoot('lava', c.f.x + c.dir * (90 + k * 105), GROUND - 74, 0, 24, 24, mv('low', 24, 6, { fx: 'fogo' }), 13 * c.power, { h: 74, delay: 20 + k * 9, group: m.frame });
      pose(c.f, 42, 'martelo');
    } },
  'martelo|gelo': { cls: 'Quebra-Geleiras', type: 'especial', desc: 'Ergue uma fileira de espinhos de gelo (pule para escapar).', cd: 300,
    cast(m, i, c) {
      for (let k = 0; k < 7; k++) c.shoot('espinho', c.f.x + c.dir * (58 + k * 52), GROUND - 22, 0, 24, 18, mv('low', 24, 5, { fx: 'gelo' }), 14 * c.power, { delay: 16 + k * 5, group: m.frame });
      pose(c.f, 40, 'martelo');
    } },
  'martelo|natureza': { cls: 'Guardiões da Raiz', type: 'especial', desc: 'Raízes brotam sob o rival e o prendem por 1,5 s.', cd: 320,
    cast(m, i, c) {
      c.shoot('raiz', c.o.x, GROUND - 20, 0, 34, 40, mv('low', 1, 0), 8 * c.power, { ai: 'roots', noHit: true, delay: 30 });
      pose(c.f, 34, 'martelo');
    } },
  'martelo|raio': { cls: 'Arautos do Trovão', type: 'especial', desc: 'Um relâmpago cai onde o rival está.', cd: 300,
    cast(m, i, c) {
      c.shoot('trovao', c.o.x, GROUND - 200, 0, 28, 14, mv('high', 30, 4), 17 * c.power, { h: 200, delay: 34, pierce: true });
      pose(c.f, 36, 'martelo');
    } },
  'martelo|agua': { cls: 'Senhores da Enxurrada', type: 'especial', desc: 'Uma onda gigante varre a arena.', cd: 340,
    cast(m, i, c) {
      c.shoot('onda', c.f.x + c.dir * 40, GROUND - 34, c.dir * 7, 30, 170, mv('low', 22, 13, { fx: 'agua' }), 13 * c.power, { h: 34, delay: 18, pierce: true });
      pose(c.f, 38, 'martelo');
    } },
  'martelo|arcano': { cls: 'Juízes da Gravidade', type: 'especial', desc: 'Puxa o rival até você e esmaga.', cd: 320,
    cast(m, i, c) {
      const { f, o } = c;
      startMove(f, { name: 'Esmagar', startup: 34, active: 5, rec: 22, dmg: 17, reach: 92, zone: 'high', kb: 9, hstun: 26, bstun: 14, fx: 'arcano' });
      f.atk.weapon = 'martelo';
      if (gap(f, o) < 380 && !o.blocking && o.stone === 0) {
        o.pullT = 20; o.pullX = inStage(f.x + f.facing * 68);
        o.state = 'stun'; o.lock = 14; o.atk = null; o.vx = 0;
      }
      fxEvent(m, 'gravity', 'arcano', o.x, o.y - 60, f.x + f.facing * 60);
    } },
  'martelo|sombra': { cls: 'Coveiros Noturnos', type: 'sinergia', desc: 'Rival com menos de 30% de vida recebe +40% de dano.',
    boost: (a, d) => (d.hp < d.maxHp * 0.3 ? 1.4 : 1) },

  /* ---------------- Espada ---------------- */
  'espada|fogo': { cls: 'Cavaleiros da Brasa', type: 'passiva', desc: 'Cada golpe forte deixa fogo no chão.',
    onSwing(m, i) {
      const c = castCtx(m, i);
      c.shoot('brasa', inStage(c.f.x + c.f.facing * 78), GROUND - 12, 0, 30, 150, mv('low', 1, 0), 2, { ai: 'fire', noHit: true });
    } },
  'espada|gelo': { cls: 'Sentinelas do Inverno', type: 'sinergia', desc: 'Bloquear na hora certa congela quem atacou.',
    onGuard(m, di, ai) {
      const a = m.fighters[ai], d = m.fighters[di];
      if (d.guardT > 10 || gap(a, d) > 190) return;
      a.state = 'stun'; a.lock = 60; a.frozen = 60; a.atk = null; a.vx = 0;
      fxEvent(m, 'ice', 'gelo', a.x, a.y - 60);
    } },
  'espada|natureza': { cls: 'Paladinos do Carvalho', type: 'passiva', desc: 'Recupera 15% do dano causado.',
    onHit(m, ai, di, move, dmg) {
      const a = m.fighters[ai];
      a.hp = Math.min(a.maxHp, a.hp + dmg * 0.15);
      fxEvent(m, 'heal', 'natureza', a.x, a.y - 60);
    } },
  'espada|raio': { cls: 'Espadachins Relâmpago', type: 'especial', desc: 'Atravessa o rival num corte instantâneo.', cd: 260,
    cast(m, i, c) {
      startMove(c.f, { name: 'Corte Relâmpago', startup: 14, active: 1, rec: 24, dmg: 15, reach: 0, zone: 'high', kb: 4, hstun: 26, bstun: 12, slash: true, fx: 'raio' });
    } },
  'espada|agua': { cls: 'Mestres da Correnteza', type: 'sinergia', desc: 'Cada acerto seguido deixa os golpes 10% mais rápidos.',
    haste: f => 1 + 0.1 * Math.min(f.combo, 5),
    onHit(m, ai) { const a = m.fighters[ai]; if (a.combo > 1) fxEvent(m, 'splash', 'agua', a.x + a.facing * 30, a.y - 80); } },
  'espada|arcano': { cls: 'Lâminas Rúnicas', type: 'especial', desc: 'Uma espada fantasma persegue e golpeia o rival por 3 s.', cd: 420,
    cast(m, i, c) {
      c.shoot('fantasma', c.f.x, GROUND - 96, 0, 20, 200, mv('high', 16, 3), 6 * c.power, { ai: 'phantom', noHit: true, age: 0 });
      pose(c.f, 24);
    } },
  'espada|sombra': { cls: 'Ceifadores', type: 'especial', desc: 'Meia-lua escura que atravessa o bloqueio.', cd: 300,
    cast(m, i, c) {
      c.shoot('foice', c.f.x + c.dir * 34, c.f.y - 62, c.dir * 5, 32, 140, mv('high', 22, 6, { unblockable: true }), 12 * c.power, { delay: 16 });
      pose(c.f, 34);
    } },

  /* ---------------- Lança ---------------- */
  'lanca|fogo': { cls: 'Dragoneiros', type: 'especial', desc: 'Salta e mergulha em chamas sobre o rival.', cd: 300,
    cast(m, i, c) {
      const { f, o } = c;
      startMove(f, { name: 'Mergulho do Dragão', startup: 18, active: 36, rec: 16, dmg: 16, reach: 64, zone: 'high', kb: 10, hstun: 26, bstun: 14, around: true, dive: true, fx: 'fogo' });
      f.vy = -13; f.onGround = false;
      f.vx = clamp((o.x - f.x) / 34, -11, 11);
    } },
  'lanca|gelo': { cls: 'Vigias do Glaciar', type: 'especial', desc: 'Ergue um muro de gelo que barra projéteis por 5 s.', cd: 420,
    cast(m, i, c) {
      c.shoot('muro', inStage(c.f.x + c.dir * 82), GROUND - 62, 0, 16, 300, mv('high', 1, 0), 0, { ai: 'wall', noHit: true, h: 62, delay: 8 });
      pose(c.f, 26);
    } },
  'lanca|natureza': { cls: 'Caçadores de Cipó', type: 'especial', desc: 'O cipó na ponta puxa o rival para perto.', cd: 240,
    cast(m, i, c) {
      startMove(c.f, { name: 'Cipó', startup: 14, active: 5, rec: 18, dmg: 9, reach: 250, zone: 'high', kb: 0, hstun: 26, bstun: 12, pull: true });
    } },
  'lanca|raio': { cls: 'Lanceiros da Tormenta', type: 'especial', desc: 'Arremessa a lança como um raio pela tela toda.', cd: 240,
    cast(m, i, c) {
      c.shoot('lancaraio', c.f.x + c.dir * 40, c.f.y - 74, c.dir * 23, 16, 60, mv('high', 22, 7, { fx: 'raio' }), 12 * c.power, { delay: 14 });
      pose(c.f, 30);
    } },
  'lanca|agua': { cls: 'Tridentes Abissais', type: 'especial', desc: 'Um redemoinho arrasta e segura o rival.', cd: 340,
    cast(m, i, c) {
      c.shoot('redemoinho', c.o.x, GROUND - 14, 0, 70, 170, mv('low', 1, 0), 3, { ai: 'whirl', noHit: true, delay: 24 });
      pose(c.f, 30);
    } },
  'lanca|arcano': { cls: 'Astrólogos de Guerra', type: 'sinergia', desc: 'Acertar de longe, com a ponta, reduz suas recargas.',
    onHit(m, ai, di) {
      const a = m.fighters[ai], d = m.fighters[di];
      if (gap(a, d) < 72) return;
      a.cd = Math.max(0, a.cd - 60); a.wcd = Math.max(0, a.wcd - 60);
      fxEvent(m, 'stars', 'arcano', d.x, d.y - 80);
    } },
  'lanca|sombra': { cls: 'Empaladores', type: 'passiva', desc: 'Golpes de longe causam +30% de dano.', boost: (a, d) => (gap(a, d) >= 72 ? 1.3 : 1) },

  /* ---------------- Manoplas ---------------- */
  'manopla|fogo': { cls: 'Punhos Vulcânicos', type: 'sinergia', desc: 'O 4º golpe de um combo explode.',
    onHit(m, ai, di) {
      const a = m.fighters[ai], d = m.fighters[di];
      if (a.combo % 4 !== 0) return;
      d.vx = a.facing * 13; d.lock += 12;
      fxEvent(m, 'blast', 'fogo', d.x, d.y - 70);
      tickDamage(m, ai, di, 10);
    } },
  'manopla|gelo': { cls: 'Colossos de Gelo', type: 'passiva', desc: 'A armadura de gelo absorve um golpe a cada 6 s.', armor: 360 },
  'manopla|natureza': { cls: 'Monges da Terra', type: 'especial', desc: 'Pele de pedra: não recua nem atordoa por 3 s.', cd: 420,
    cast(m, i, c) {
      c.f.stone = 180;
      fxEvent(m, 'rocks', 'natureza', c.f.x, c.f.y - 40);
      pose(c.f, 18);
    } },
  'manopla|raio': { cls: 'Punhos Voltaicos', type: 'sinergia', desc: 'Acertos carregam energia; na 5ª o soco paralisa.',
    onHit(m, ai, di) {
      const a = m.fighters[ai], d = m.fighters[di];
      if (a.charge < 4) { a.charge++; return; }
      a.charge = 0; d.lock = Math.max(d.lock, 60); d.zap = 60;
      fxEvent(m, 'bolt', 'raio', d.x, d.y);
    } },
  'manopla|agua': { cls: 'Punhos da Maré', type: 'especial', desc: 'Onda em volta que arremessa o rival.', cd: 260,
    cast(m, i, c) {
      startMove(c.f, { name: 'Impacto de Água', startup: 18, active: 5, rec: 22, dmg: 15, reach: 112, zone: 'low', kb: 9, hstun: 24, bstun: 14, around: true, fx: 'agua' });
    } },
  'manopla|arcano': { cls: 'Quebra-Feitiços', type: 'sinergia', desc: 'Socar um projétil o devolve ao rival.', reflect: true },
  'manopla|sombra': { cls: 'Punhos do Vazio', type: 'especial', desc: 'Some, surge pelas costas e agarra (não dá para bloquear).', cd: 300,
    cast(m, i, c) {
      const { f, o } = c;
      fxEvent(m, 'void', 'sombra', f.x, f.y - 60);
      f.x = inStage(o.x - o.facing * 50);
      f.facing = toward(f, o);
      fxEvent(m, 'void', 'sombra', f.x, f.y - 60);
      startMove(f, { name: 'Agarrão do Vazio', startup: 18, active: 4, rec: 24, dmg: 15, reach: 62, zone: 'high', kb: 6, hstun: 24, bstun: 8, around: true, unblockable: true });
    } },

  /* ---------------- Arco ---------------- */
  'arco|fogo': { cls: 'Arqueiros da Fênix', type: 'especial', desc: 'Flecha em forma de fênix que explode.', cd: 320,
    cast(m, i, c) {
      c.shoot('fenix', c.f.x + c.dir * 34, c.f.y - 74, c.dir * 7.5, 22, 130, mv('high', 20, 6, { fx: 'fogo' }), 9 * c.power, { delay: 16, burst: true });
      pose(c.f, 32);
    } },
  'arco|gelo': { cls: 'Caçadores Boreais', type: 'especial', desc: 'Flecha que congela o rival por 1 s.', cd: 300,
    cast(m, i, c) {
      c.shoot('boreal', c.f.x + c.dir * 34, c.f.y - 72, c.dir * 13, 9, 90, mv('high', 60, 1, { freeze: 60 }), 8 * c.power, { delay: 16 });
      pose(c.f, 30);
    } },
  'arco|natureza': { cls: 'Sentinelas do Bosque', type: 'especial', desc: 'Planta uma torre de espinhos que atira sozinha.', cd: 480,
    cast(m, i, c) {
      c.shoot('torre', inStage(c.f.x - c.dir * 26), GROUND - 30, 0, 18, 320, mv('high', 1, 0), 0, { ai: 'turret', noHit: true, age: 0 });
      pose(c.f, 26);
    } },
  'arco|raio': { cls: 'Atiradores do Céu', type: 'especial', desc: 'Flecha que salta em raios pelo chão da arena.', cd: 320,
    cast(m, i, c) {
      for (let k = 0; k < 11; k++) c.shoot('faisca', c.f.x + c.dir * (60 + k * 80), GROUND - 44, 0, 20, 12, mv('low', 24, 4, { fx: 'raio' }), 11 * c.power, { h: 44, delay: 16 + k * 3, group: m.frame });
      pose(c.f, 34);
    } },
  'arco|agua': { cls: 'Arqueiros da Chuva', type: 'especial', desc: 'Chuva de flechas sobre o rival.', cd: 300,
    cast(m, i, c) {
      for (let k = 0; k < 4; k++) c.shoot('flecha', c.o.x + (k % 2 ? 1 : -1) * k * 16, 20, 0, 11, 60, mv('high', 12, 2, { fx: 'agua' }), 4.5 * c.power, { delay: 14 + k * 6, vy: 11 });
      pose(c.f, 34);
    } },
  'arco|arcano': { cls: 'Videntes', type: 'passiva', desc: 'As flechas fazem curva e seguem o rival.', homing: true },
  'arco|sombra': { cls: 'Espreitadores', type: 'sinergia', desc: 'Parado por 2 s fica invisível; o próximo golpe causa o dobro.',
    stealth: true, boost: a => (a.hidden > 0 ? 2 : 1) },
};

const artOf = hero => ARTS[weaponOf(hero).key + '|' + elementOf(hero).key];

/* Persistent things on the stage (they never hit just by touching). */
const ENTITY_AI = {
  boomerang(m, p) {
    p.vx += p.ax;
    if (!p.back && p.vx * p.ax > 0) { p.back = true; p.done = false; }   // turned: may hit again
    const o = m.fighters[p.owner];
    if (p.back && Math.abs(p.x - o.x) < 24) p.dead = true;
  },
  orbit(m, p) {
    const f = m.fighters[p.owner], o = m.fighters[1 - p.owner];
    if (p.delay > 0) { p.x = f.x + p.ox; p.y = f.y + p.oy; return; }
    if (!p.shot) {
      p.shot = true;
      const dir = o.x >= p.x ? 1 : -1;
      p.vx = dir * 11;
      p.vy = clamp((o.y - 62 - p.y) / Math.max(1, Math.abs(o.x - p.x) / 11), -8, 8);
    }
  },
  home(m, p) {
    const o = m.fighters[1 - p.owner];
    p.vx = clamp(p.vx + (o.x > p.x ? 0.5 : -0.5), -6, 6);
  },
  roots(m, p) {
    const d = m.fighters[1 - p.owner];
    if (p.done || !d.onGround || Math.abs(d.x - p.x) > 44) { p.done = true; return; }
    p.done = true;
    d.root = 90; p.x = d.x;
    tickDamage(m, p.owner, 1 - p.owner, Math.max(1, Math.round(p.dmg)));
  },
  fire(m, p) {
    const d = m.fighters[1 - p.owner];
    if (p.life % 30 === 0 && d.onGround && Math.abs(d.x - p.x) < 40) tickDamage(m, p.owner, 1 - p.owner, 2);
  },
  whirl(m, p) {
    const d = m.fighters[1 - p.owner];
    if (!d.onGround || Math.abs(d.x - p.x) > 96) return;
    d.x += clamp(p.x - d.x, -2.6, 2.6);
    d.slow = Math.max(d.slow, 2);
    if (p.life % 30 === 0) tickDamage(m, p.owner, 1 - p.owner, 3);
  },
  wall(m, p) {
    for (const q of m.projs) {
      if (q.owner === p.owner || q.noHit || q.delay > 0) continue;
      if (Math.abs(q.x - p.x) < p.r + q.r && q.y > GROUND - 130) {
        q.dead = true;
        fxEvent(m, 'ice', 'gelo', p.x, q.y);
      }
    }
  },
  hand(m, p) {
    const d = m.fighters[1 - p.owner];
    if (p.done || !d.onGround || Math.abs(d.x - p.x) > 44) { p.done = true; return; }
    p.done = true;
    d.root = 60; p.x = d.x;
    tickDamage(m, p.owner, 1 - p.owner, 3);
  },
  phantom(m, p) {
    const d = m.fighters[1 - p.owner];
    p.x += clamp(d.x - p.x, -3.2, 3.2);
    p.y += clamp(d.y - 84 - p.y, -3, 3);
    p.age++;
    if (p.age % 42 === 0 && Math.abs(d.x - p.x) < 62 && Math.abs(d.y - 84 - p.y) < 70) {
      p.swing = m.frame;
      if (d.crouch && synergyOf(d.hero).burrow) return;   // Toupeira slips under it
      applyHit(m, p.owner, 1 - p.owner, p.move, p.dmg);
    }
  },
  turret(m, p) {
    const d = m.fighters[1 - p.owner];
    p.age++;
    if (p.age % 64 !== 24) return;
    const dir = d.x >= p.x ? 1 : -1;
    spawnProj(m, p.owner, p.x + dir * 14, GROUND - 56, dir * 9, 8, 110, mv('high', 12, 2), 4, p.hue, 'espinheiro', { el: 'natureza' });
  },
};
