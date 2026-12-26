'use strict';
/* ============================================================
   hunt.js — Modo Caçada: one fighter, one prey after another.
   Each win lets you take one piece of the loser; one defeat ends it.
   ============================================================ */

/* The robot starts easy and sharpens with every prey taken. */
const huntSkill = wins => Math.min(2.2, 0.6 + wins * 0.16);
const huntLevel = wins => (huntSkill(wins) < 0.8 ? 'facil' : huntSkill(wins) < 1.6 ? 'normal' : 'dificil');

/* The four things that can be taken. `apply` returns the hunter wearing the piece. */
const HUNT_PIECES = [
  { key: 'weapon', label: 'Arma', of: h => weaponOf(h).name, note: h => weaponOf(h).bonus,
    apply: (me, foe) => ({ ...me, weapon: weaponOf(foe).key }) },
  { key: 'element', label: 'Elemento', of: h => ELEMENT_FX[elementOf(h).key].noun, note: h => `${className(h)}: ${artOf(h).desc}`,
    apply: (me, foe) => ({ ...me, syn: { ...me.syn, hue: foe.syn.hue } }) },
  { key: 'race', label: 'Raça', of: h => raceOf(h).name, note: h => `${synergyOf(h).name}: ${synergyOf(h).desc}`,
    apply: (me, foe) => ({ ...me, race: foe.race }) },
  { key: 'passive', label: 'Passiva', of: h => PASSIVES.find(p => p.key === h.passive).name, note: h => PASSIVES.find(p => p.key === h.passive).desc,
    apply: (me, foe) => ({ ...me, passive: foe.passive }) },
];

function huntPrey(hunter) {
  const rng = new Rng((Math.random() * 4294967296) >>> 0);
  return makeHero(rng, { names: new Set([hunter.name]), hues: [hunter.syn.hue] });
}

function newHunt() {
  const hero = makeHero(new Rng((Math.random() * 4294967296) >>> 0), { names: new Set(), hues: [] });
  G.meta.hunt = { hero, prey: huntPrey(hero), wins: 0, loot: false };
  saveMeta();
}

/* A run read back from the save; anything broken just starts over. */
function sanitizeHunt(d) {
  const hero = d && sanitizeHero(d.hero), prey = d && sanitizeHero(d.prey);
  const wins = d && Math.floor(Number(d.wins));
  return hero && prey && wins >= 0 ? { hero, prey, wins, loot: d.loot === true } : null;
}

function openHunt() {
  if (!G.meta.hunt) newHunt();
  renderHunt();
  show('hunt');
}

const pieceList = h => `<ul class="pieces">${HUNT_PIECES.map(p => `<li><i>${p.label}</i> ${esc(p.of(h))}</li>`).join('')}
  <li><i>Fúria</i> ${esc(superName(h))}</li></ul>`;

function renderHunt() {
  const run = G.meta.hunt;
  if (!run) return;
  $('hunt-score').textContent = `Presas: ${run.wins} · recorde: ${G.meta.huntBest}`;
  $('hunt-me').innerHTML = heroCard(run.hero) + pieceList(run.hero);
  $('hunt-side-title').textContent = run.loot ? 'Leve uma peça' : 'Próxima presa';
  if (run.loot) {
    const offers = HUNT_PIECES.filter(p => p.of(run.prey) !== p.of(run.hero)).map(p => {
      const after = p.apply(run.hero, run.prey);
      return `<button class="loot" data-loot="${p.key}"><b>${p.label}: ${esc(p.of(run.prey))}</b>
        <small>no lugar de ${esc(p.of(run.hero))}. ${esc(p.note(after))}</small>
        <small>Fúria: ${esc(superName(after))}</small></button>`;
    });
    $('hunt-side').innerHTML = `<p class="hint">Você venceu ${esc(run.prey.name)}.</p>${offers.join('')}
      <button class="ghost" data-loot="none">Ficar como estou</button>`;
  } else {
    $('hunt-side').innerHTML = `${heroCard(run.prey)}${pieceList(run.prey)}`;
  }
  $('btn-hunt-go').classList.toggle('hidden', run.loot);
  $('v-hunt').classList.toggle('looting', run.loot);
  $('btn-hunt-drop').classList.toggle('hidden', run.wins === 0);
  paintCards($('hunt-me'));
  paintCards($('hunt-side'));
}

function takeLoot(key) {
  const run = G.meta.hunt;
  if (!run || !run.loot) return;
  const piece = HUNT_PIECES.find(p => p.key === key);
  if (piece) run.hero = piece.apply(run.hero, run.prey);
  run.prey = huntPrey(run.hero);
  run.loot = false;
  saveMeta();
  renderHunt();
}

function fightHunt() {
  const run = G.meta.hunt;
  if (!run || run.loot) return;
  ensureAudio();
  G.hunt = true;
  G.versus = false;
  G.training = false;
  G.tower = 0;
  $('btn-quit').textContent = 'Desistir (encerra a caçada)';
  startLocal('fixed', (Math.random() * 4294967296) >>> 0, [sanitizeHero(run.hero), sanitizeHero(run.prey)]);
  G.rematch = () => { newHunt(); openHunt(); };
}

/* The run is over; the best one is remembered. */
function endHunt() {
  const wins = G.meta.hunt ? G.meta.hunt.wins : 0;
  G.meta.hunt = null;
  saveMeta();
  return wins;
}

function finishHunt(winner, scores) {
  const run = G.meta.hunt;
  if (run && winner === G.localIdx) {
    run.wins++;
    run.loot = true;
    G.meta.huntBest = Math.max(G.meta.huntBest, run.wins);
    saveMeta();
    openHunt();
  } else if (run && winner < 0) {                  // a draw: the same prey again
    openHunt();
  } else {
    const wins = endHunt();
    $('btn-rematch').textContent = 'NOVA CAÇADA';
    showResult('CAÇADA ENCERRADA', `Rounds: ${scores[G.localIdx]} × ${scores[1 - G.localIdx]}`, 0,
      `Presas vencidas: ${wins} (recorde ${G.meta.huntBest}).`);
  }
}

function bindHunt() {
  $('btn-hunt').addEventListener('click', () => { ensureAudio(); openHunt(); });
  $('btn-hunt-go').addEventListener('click', fightHunt);
  $('btn-hunt-drop').addEventListener('click', () => { endHunt(); openHunt(); });
  $('hunt-side').addEventListener('click', e => {
    const b = e.target.closest('[data-loot]');
    if (b) takeLoot(b.dataset.loot);
  });
}
