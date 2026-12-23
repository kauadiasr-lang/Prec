'use strict';
/* ============================================================
   weapons.js — weapon and element rules (pure data, also used by
   the Node test). The weapon gives a passive bonus and a power;
   the element decides what that power does on hit.
   ============================================================ */

/* dmg/aspd/reach multiply the hero's stats; guard multiplies damage taken. */
const WEAPONS = [
  { key: 'faca',    name: 'Faca',     bonus: 'Golpes 15% mais rápidos',         dmg: 1,    aspd: 1.15, reach: 1,    guard: 1,    power: 'Facas',    act: 'atira três facas',                cd: 200 },
  { key: 'martelo', name: 'Martelo',  bonus: '+20% de dano, 10% mais lento',    dmg: 1.2,  aspd: 0.9,  reach: 1,    guard: 1,    power: 'Espinhos', act: 'bate no chão e ergue uma fileira', cd: 300 },
  { key: 'espada',  name: 'Espada',   bonus: '+10% de dano e de alcance',       dmg: 1.1,  aspd: 1,    reach: 1.1,  guard: 1,    power: 'Lâmina',   act: 'corta o ar com uma onda larga',    cd: 240 },
  { key: 'lanca',   name: 'Lança',    bonus: '+25% de alcance',                 dmg: 1,    aspd: 1,    reach: 1.25, guard: 1,    power: 'Estocada', act: 'estoca de longe',                  cd: 220 },
  { key: 'manopla', name: 'Manoplas', bonus: 'Recebe 12% menos dano',           dmg: 1,    aspd: 1,    reach: 1,    guard: 0.88, power: 'Impacto',  act: 'explode energia em volta',         cd: 260 },
  { key: 'arco',    name: 'Arco',     bonus: 'Projéteis causam +20% de dano',   dmg: 1,    aspd: 1,    reach: 1,    guard: 1,    power: 'Flechas',  act: 'faz chover flechas no rival',      cd: 300 },
];

/* Effect of the weapon power, by element. */
const ELEMENT_FX = {
  fogo:     { noun: 'Fogo',     text: 'queima: 6 de dano em 2 s' },
  gelo:     { noun: 'Gelo',     text: 'congela: rival 45% mais lento por 2,5 s' },
  natureza: { noun: 'Natureza', text: 'cura você em metade do dano' },
  raio:     { noun: 'Raio',     text: 'atordoa por mais tempo' },
  agua:     { noun: 'Água',     text: 'arremessa o rival para longe' },
  arcano:   { noun: 'Magia',    text: 'atrasa as recargas do rival em 1,5 s' },
  sombra:   { noun: 'Sombra',   text: '+25% de dano e atravessa o Escudo' },
};

/* Each element deals +15% to the next one in this circle. */
const ELEMENT_CYCLE = ['agua', 'fogo', 'gelo', 'natureza', 'raio', 'sombra', 'arcano'];
const beats = (a, b) => ELEMENT_CYCLE[(ELEMENT_CYCLE.indexOf(a) + 1) % ELEMENT_CYCLE.length] === b;

const weaponOf = hero => WEAPONS.find(w => w.key === hero.weapon) || WEAPONS[0];
const powerName = hero => `${weaponOf(hero).power} de ${ELEMENT_FX[elementOf(hero).key].noun}`;
const className = hero => artOf(hero).cls;
