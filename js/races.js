'use strict';
/* ============================================================
   races.js — 9 races × 6 fighters = 54 synergies. Deterministic:
   the only chance roll uses the match's own seeded generator.

   All act by themselves (no extra button). Hooks, all optional:
     start(m, i)                        round begins
     tick(m, i, bits, pressed)          every free or busy frame
     haste(m, i)                        attack speed multiplier
     boost(m, a, d, move, i, src)       damage dealt multiplier
     defend(m, d, a, move, i, src)      damage taken multiplier (0 = no hit)
     onHit(m, ai, di, move, dmg, src)   after my clean hit
     onHurt(m, di, ai, move, dmg, src)  after I am hit
     onBlock(m, di, ai, move, raw, src) after I block
   src is 'melee' or 'proj'. Flags read by fight.js are named plainly.
   ============================================================ */

const STYLES = ['ninja', 'monge', 'brigao', 'samurai', 'cavaleiro', 'mistico'];
const STYLE_PT = { ninja: 'Ninja', monge: 'Monge', brigao: 'Brigão', samurai: 'Samurai', cavaleiro: 'Cavaleiro', mistico: 'Místico' };

const RACES = [
  { key: 'humano',   name: 'Humano',   icon: '🧑' },
  { key: 'elfo',     name: 'Elfo',     icon: '🏹' },
  { key: 'anao',     name: 'Anão',     icon: '⛏' },
  { key: 'ork',      name: 'Ork',      icon: '🪓' },
  { key: 'sombras',  name: 'Sombras',  icon: '👤' },
  { key: 'zumbi',    name: 'Zumbi',    icon: '🧟' },
  { key: 'dragao',   name: 'Dragão',   icon: '🐉' },
  { key: 'ciborgue', name: 'Ciborgue', icon: '🤖' },
  { key: 'demonio',  name: 'Demônio',  icon: '😈' },
];

/* The fighter a hero has, fixed by name and colour (old saves keep theirs). */
function styleFor(name, hue) {
  let h = 2166136261;
  for (const ch of name + '|' + hue) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return new Rng(h >>> 0).pick(STYLES);
}

const LIGHT = ['Soco', 'Chute baixo'];
const isMelee = src => src === 'melee';
const punch = mv => mv.name === 'Soco' || mv.name === 'Golpe forte';
const chargeDown = (f, n) => { f.cd = Math.max(0, f.cd - n); f.wcd = Math.max(0, f.wcd - n); };
/* A hit that lands a moment later (shadow copies). */
const echo = (f, frames, dmg) => { f.echoT = frames; f.echoDmg = dmg; };

const SYNERGIES = {
  /* ---------------- Humano ---------------- */
  'humano|ninja': { name: 'Aprendiz de Tudo', desc: 'Depois de usar o U, o L recarrega na metade do tempo.', halfL: true },
  'humano|monge': { name: 'Força de Vontade', desc: 'Uma vez por luta, sobrevive a um golpe fatal com 1 de vida.', revive: () => 1 },
  'humano|brigao': { name: 'Lei da Rua', desc: '+5% de dano a cada golpe levado, até 25%.',
    onHurt(m, di) { const d = m.fighters[di]; d.stack = Math.min(5, d.stack + 1); },
    boost: (m, a) => 1 + a.stack * 0.05 },
  'humano|samurai': { name: 'Honra', desc: 'O primeiro golpe de cada round causa o dobro.',
    boost: (m, a) => (a.landed === 0 ? 2 : 1) },
  'humano|cavaleiro': { name: 'Juramento', desc: 'Enquanto bloqueia, recupera vida.',
    tick(m, i) { const f = m.fighters[i]; if (f.state === 'block' && f.hp > 0) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.0007); } },
  'humano|mistico': { name: 'Estudioso', desc: 'Todas as recargas são 15% menores.', start(m, i) { m.fighters[i].cdScale = 0.85; } },

  /* ---------------- Elfo ---------------- */
  'elfo|ninja': { name: 'Passo da Folha', desc: 'Pulo duplo.',
    tick(m, i, bits, pressed) {
      const f = m.fighters[i];
      if (f.onGround) { f.airJump = 1; return; }
      if ((pressed & BTN.U) && f.airJump > 0 && f.state === 'jump') {
        f.airJump = 0; f.vy = -f.hero.stats.jump * 0.85;
        fxEvent(m, 'splash', 'natureza', f.x, f.y);
        fxEvent(m, 'heal', 'natureza', f.x, f.y);
      }
    } },
  'elfo|monge': { name: 'Harmonia', desc: 'Cinco segundos sem levar dano: cura 10%.',
    tick(m, i) {
      const f = m.fighters[i];
      if (++f.calm < 300) return;
      f.calm = 0;
      if (f.hp > 0 && f.hp < f.maxHp) { f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.1); fxEvent(m, 'heal', 'natureza', f.x, f.y - 60); }
    },
    onHurt(m, di) { m.fighters[di].calm = 0; } },
  'elfo|brigao': { name: 'Fúria Graciosa', desc: 'Golpes 20% mais rápidos enquanto tem mais vida que o rival.',
    haste(m, i) { const f = m.fighters[i], o = m.fighters[1 - i]; return f.hp / f.maxHp > o.hp / o.maxHp ? 1.2 : 1; } },
  'elfo|samurai': { name: 'Corte do Vento', desc: 'O golpe forte lança uma rajada de vento.', gust: true },
  'elfo|cavaleiro': { name: 'Guardião da Floresta', desc: 'Bloqueando projéteis, não sofre dano.', deflect: true },
  'elfo|mistico': { name: 'Sangue Antigo', desc: 'O efeito do seu elemento dura 50% mais.', fxScale: 1.5 },

  /* ---------------- Anão ---------------- */
  'anao|ninja': { name: 'Toupeira', desc: 'Anda agachado, escapando de golpes altos e projéteis.', burrow: true },
  'anao|monge': { name: 'Raiz de Pedra', desc: 'Parado, não é empurrado.', anchored: true },
  'anao|brigao': { name: 'Briga de Taverna', desc: 'Golpes de perto causam +25%.',
    boost: (m, a, d, mv, i, src) => (isMelee(src) && Math.abs(a.x - d.x) <= 72 ? 1.25 : 1) },
  'anao|samurai': { name: 'Aço Temperado', desc: 'Cada bloqueio deixa o próximo golpe 30% mais forte.',
    onBlock(m, di) { m.fighters[di].temper = 1; },
    boost: (m, a) => (a.temper ? 1.3 : 1),
    onHit(m, ai) { m.fighters[ai].temper = 0; } },
  'anao|cavaleiro': { name: 'Muralha da Montanha', desc: 'Recebe 20% menos dano abaixo de metade da vida.',
    defend: (m, d) => (d.hp < d.maxHp * 0.5 ? 0.8 : 1) },
  'anao|mistico': { name: 'Mestre das Runas', desc: 'A cada quatro golpes, uma runa explode no rival.',
    onHit(m, ai, di) {
      const a = m.fighters[ai], d = m.fighters[di];
      if (a.landed % 4 !== 0) return;
      fxEvent(m, 'gravity', 'arcano', d.x, d.y - 70, d.x);
      fxEvent(m, 'blast', 'arcano', d.x, d.y - 70);
      tickDamage(m, ai, di, 8);
    } },

  /* ---------------- Ork ---------------- */
  'ork|ninja': { name: 'Emboscada', desc: 'Atacar caindo de um pulo causa +40%.',
    boost: (m, a, d, mv, i, src) => (isMelee(src) && !a.onGround && a.vy > 0 ? 1.4 : 1) },
  'ork|monge': { name: 'Tambor de Guerra', desc: 'Cada combo de três aumenta o dano até o fim do round.',
    onHit(m, ai) {
      const a = m.fighters[ai];
      if (a.combo % 3 === 0 && a.stack < 5) { a.stack++; fxEvent(m, 'stars', 'fogo', a.x, a.y - 100); }
    },
    boost: (m, a) => 1 + a.stack * 0.06 },
  'ork|brigao': { name: 'Sede de Sangue', desc: 'Abaixo de 30% de vida, cura 25% do dano causado.',
    onHit(m, ai, di, mv, dmg) {
      const a = m.fighters[ai];
      if (a.hp < a.maxHp * 0.3) { a.hp = Math.min(a.maxHp, a.hp + dmg * 0.25); fxEvent(m, 'heal', 'fogo', a.x, a.y - 60); }
    } },
  'ork|samurai': { name: 'Executor', desc: 'A rasteira derruba o rival por mais tempo.',
    onHit(m, ai, di, mv) { const d = m.fighters[di]; if (mv.name === 'Rasteira' && d.stone === 0) { d.lock += 30; d.down = d.lock; } } },
  'ork|cavaleiro': { name: 'Chefe de Guerra', desc: 'O golpe forte quebra o bloqueio.', breaker: 'Golpe forte' },
  'ork|mistico': { name: 'Xamã', desc: 'Depois de perder um round, recargas 40% menores no próximo.',
    start(m, i) {
      if (m.roundWinners[m.roundWinners.length - 1] !== 1 - i) return;
      const f = m.fighters[i];
      f.cdScale = 0.6;
      fxEvent(m, 'gravity', 'natureza', f.x, f.y - 60, f.x);
    } },

  /* ---------------- Sombras ---------------- */
  'sombras|ninja': { name: 'Clone Noturno', desc: 'Uma cópia repete seus socos com 30% do dano.', clone: true,
    onHit(m, ai, di, mv, dmg) { if (punch(mv)) echo(m.fighters[ai], 12, Math.max(1, Math.round(dmg * 0.3))); } },
  'sombras|monge': { name: 'Vazio Interior', desc: '20% de chance de um golpe atravessar você.',
    defend(m, d) {
      if (m.luck.next() >= 0.2) return 1;
      fxEvent(m, 'void', 'sombra', d.x, d.y - 60);
      return 0;
    } },
  'sombras|brigao': { name: 'Sombra Pesada', desc: 'Sua sombra repete golpes fortes e rasteiras, atrasada.',
    onHit(m, ai, di, mv, dmg) { if (mv.name === 'Golpe forte' || mv.name === 'Rasteira') echo(m.fighters[ai], 30, Math.max(1, Math.round(dmg * 0.4))); } },
  'sombras|samurai': { name: 'Lâmina Fantasma', desc: 'O golpe forte acerta também quem está atrás.', sweeping: 'Golpe forte' },
  'sombras|cavaleiro': { name: 'Armadura Oca', desc: 'Imune a queimadura e veneno.',
    tick(m, i) { const f = m.fighters[i]; f.burn = 0; f.poison = 0; f.poisonT = 0; } },
  'sombras|mistico': { name: 'Ladrão de Alma', desc: 'Cada acerto rouba meio segundo de recarga do rival.',
    onHit(m, ai, di) {
      const a = m.fighters[ai], d = m.fighters[di];
      d.cd += 30; d.wcd += 30; chargeDown(a, 30);
    } },

  /* ---------------- Zumbi ---------------- */
  'zumbi|ninja': { name: 'Membros Soltos', desc: 'O soco alcança muito mais longe.', longArm: 1.7 },
  'zumbi|monge': { name: 'Jejum Eterno', desc: 'Golpes fracos não o atordoam.', unflinching: true },
  'zumbi|brigao': { name: 'Fome', desc: 'Um golpe bem de perto morde: mais dano e cura.',
    onHit(m, ai, di, mv, dmg, src) {
      const a = m.fighters[ai], d = m.fighters[di];
      if (!isMelee(src) || a.gate > 0 || Math.abs(a.x - d.x) > 62) return;
      a.gate = 120;
      a.hp = Math.min(a.maxHp, a.hp + 8);
      fxEvent(m, 'bite', 'natureza', d.x, d.y - 90);
      tickDamage(m, ai, di, 4);
    } },
  'zumbi|samurai': { name: 'Ronin Morto-vivo', desc: 'Uma vez por luta, levanta com 25% de vida.', revive: f => Math.round(f.maxHp * 0.25) },
  'zumbi|cavaleiro': { name: 'Carne Podre', desc: 'Quem bate de perto fica envenenado.',
    onHurt(m, di, ai, mv, dmg, src) {
      if (!isMelee(src)) return;
      const a = m.fighters[ai];
      a.poison = Math.min(3, a.poison + 1); a.poisonT = 160;
    } },
  'zumbi|mistico': { name: 'Necromante', desc: 'Ao dar um golpe forte, uma mão sai do chão e segura o rival.',
    onSwing(m, i, mv) {
      const f = m.fighters[i], o = m.fighters[1 - i];
      if (mv.name !== 'Golpe forte' || f.gate > 0) return;
      f.gate = 360;
      spawnProj(m, i, o.x, GROUND - 16, 0, 30, 46, { zone: 'low', hstun: 1, kb: 0, bstun: 1, dmg: 1 }, 4, f.hero.syn.hue, 'mao', { el: 'sombra', ai: 'hand', noHit: true, delay: 24 });
    } },

  /* ---------------- Dragão ---------------- */
  'dragao|ninja': { name: 'Asas Curtas', desc: 'Segure o pulo para planar.',
    tick(m, i, bits) { const f = m.fighters[i]; f.gliding = !f.onGround && f.vy > 1 && (bits & BTN.U) !== 0; if (f.gliding) f.vy = 1; } },
  'dragao|monge': { name: 'Sopro Interior', desc: 'O quinto golpe solta uma baforada do seu elemento.',
    onHit(m, ai) {
      const a = m.fighters[ai];
      if (a.landed % 5 !== 0) return;
      const el = elementOf(a.hero).key;
      spawnProj(m, ai, a.x + a.facing * 30, a.y - 82, a.facing * 8, 24, 20, { zone: 'high', hstun: 16, kb: 6, bstun: 10, dmg: 10, fx: el }, 9, a.hero.syn.hue, 'sopro', { el, delay: 6 });
    } },
  'dragao|brigao': { name: 'Cauda', desc: 'A rasteira acerta dos dois lados.', sweeping: 'Rasteira' },
  'dragao|samurai': { name: 'Escama Afiada', desc: 'Quem bloqueia você leva o dobro de dano residual.', chip: 2 },
  'dragao|cavaleiro': { name: 'Couraça de Escamas', desc: 'Os três primeiros golpes do round causam metade do dano.',
    start(m, i) { m.fighters[i].scales = 3; },
    defend(m, d) {
      if (d.scales <= 0) return 1;
      d.scales--;
      fxEvent(m, 'rocks', 'fogo', d.x, d.y - 60);
      return 0.5;
    } },
  'dragao|mistico': { name: 'Sangue do Primeiro Dragão', desc: 'Abaixo de 30% de vida, os poderes ficam maiores e mais fortes.', awaken: true },

  /* ---------------- Ciborgue ---------------- */
  'ciborgue|ninja': { name: 'Propulsor', desc: 'Toque duas vezes para o lado para disparar.',
    tick(m, i, bits, pressed) {
      const f = m.fighters[i];
      if (f.tapT > 0) f.tapT--;
      const dir = (pressed & BTN.L) ? -1 : (pressed & BTN.R) ? 1 : 0;
      if (!dir) return;
      if (f.tapT > 0 && f.tapDir === dir && f.gate === 0) {
        f.thrust = 11 * dir; f.thrustT = 10; f.gate = 45;
        fxEvent(m, 'blast', 'raio', f.x, f.y - 40);
      }
      f.tapDir = dir; f.tapT = 14;
    } },
  'ciborgue|monge': { name: 'Bateria', desc: 'Ficar parado um segundo carrega o próximo golpe (+50%).',
    tick(m, i, bits) {
      const f = m.fighters[i];
      f.idle = bits === 0 && f.onGround && f.state !== 'stun' ? f.idle + 1 : 0;
      if (f.idle === 60 && !f.temper) { f.temper = 1; fxEvent(m, 'stars', 'raio', f.x, f.y - 90); }
    },
    boost: (m, a) => (a.temper ? 1.5 : 1),
    onHit(m, ai) { m.fighters[ai].temper = 0; } },
  'ciborgue|brigao': { name: 'Pistão', desc: 'O golpe forte empurra muito mais longe.',
    onHit(m, ai, di, mv) { const d = m.fighters[di]; if (mv.name === 'Golpe forte' && d.stone === 0) { d.vx *= 2.6; fxEvent(m, 'blast', 'raio', d.x, d.y - 70); } } },
  'ciborgue|samurai': { name: 'Mira Calculada', desc: 'Golpes na distância máxima causam +30%.',
    boost(m, a, d, mv, i, src) {
      if (!isMelee(src)) return 1;
      const far = mv.reach * a.hero.stats.reach * weaponOf(a.hero).reach + FIGHTER_W / 2;
      return Math.abs(a.x - d.x) >= far * 0.75 ? 1.3 : 1;
    } },
  'ciborgue|cavaleiro': { name: 'Blindagem Reativa', desc: 'Levando muito dano seguido, solta um pulso que afasta.',
    tick(m, i) { const f = m.fighters[i]; if (f.soak > 0) f.soak = Math.max(0, f.soak - f.maxHp * 0.0015); },
    onHurt(m, di, ai, mv, dmg) {
      const d = m.fighters[di], a = m.fighters[ai];
      d.soak += dmg;
      if (d.soak < d.maxHp * 0.16 || d.gate > 0) return;
      d.soak = 0; d.gate = 300;
      fxEvent(m, 'blast', 'raio', d.x, d.y - 60);
      if (Math.abs(a.x - d.x) < 180) { a.state = 'stun'; a.lock = 24; a.atk = null; a.vx = (a.x >= d.x ? 1 : -1) * 12; }
    } },
  'ciborgue|mistico': { name: 'Sobrecarga', desc: 'Usa o U duas vezes seguidas; depois a recarga dobra.', overload: true },

  /* ---------------- Demônio ---------------- */
  'demonio|ninja': { name: 'Passo Infernal', desc: 'Depois de bloquear, aparece atrás do rival.',
    onBlock(m, di, ai) {
      const d = m.fighters[di], a = m.fighters[ai];
      if (d.gate > 0 || d.hp <= 0) return;
      d.gate = 180;
      fxEvent(m, 'blast', 'fogo', d.x, d.y - 60);
      d.x = clamp(a.x - a.facing * 62, FIGHTER_W / 2, STAGE_W - FIGHTER_W / 2);
      d.facing = a.x >= d.x ? 1 : -1;
      d.state = 'idle'; d.lock = 0; d.vx = 0;
      fxEvent(m, 'void', 'sombra', d.x, d.y - 60);
    } },
  'demonio|monge': { name: 'Pecado', desc: 'Sem recarga? Gasta 8% de vida e usa o U assim mesmo.', bloodPrice: true },
  'demonio|brigao': { name: 'Ira', desc: 'Quanto menos vida, mais dano (até +50%).', boost: (m, a) => 1 + 0.5 * (1 - a.hp / a.maxHp) },
  'demonio|samurai': { name: 'Pacto', desc: '+30% de dano, mas perde vida aos poucos.',
    boost: () => 1.3,
    tick(m, i) { const f = m.fighters[i]; if (f.hp > 1) f.hp = Math.max(1, f.hp - f.maxHp * 0.00015); } },
  'demonio|cavaleiro': { name: 'Cavaleiro Caído', desc: 'Devolve 25% do dano dos golpes que bloqueia.',
    onBlock(m, di, ai, mv, raw) {
      const a = m.fighters[ai];
      fxEvent(m, 'blast', 'fogo', a.x, a.y - 70);
      tickDamage(m, di, ai, Math.max(1, Math.round(raw * 0.25)));
    } },
  'demonio|mistico': { name: 'Colecionador', desc: 'Cada round vencido dá +10% de dano.', boost: (m, a, d, mv, i) => 1 + m.scores[i] * 0.1 },
};

const raceOf = hero => RACES.find(r => r.key === hero.race) || RACES[0];
const styleOf = hero => (STYLES.includes(hero.style) ? hero.style : styleFor(hero.name, hero.syn.hue));
const synergyOf = hero => SYNERGIES[raceOf(hero).key + '|' + styleOf(hero)];
