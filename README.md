# BLADE // REBORN

A procedural 2D fighting roguelite that runs in any modern browser. Pure HTML5, CSS and JavaScript: Canvas 2D for rendering and WebAudio for every sound. No frameworks, no external assets, no build step.

**To play:** open `index.html` in a browser. That's it.

## Controls

| Key | Action |
| --- | --- |
| A / D | Move |
| W / Space | Jump (double jump with *Skydancer*) |
| S (on a platform) | Drop through one-way platform |
| Shift | Dash (i-frames, cancels attacks) |
| L | Dodge roll (long i-frames) |
| J | Light attack (chains into combos; running attack while sprinting; counter after a perfect block; air attack in the air) |
| K | Heavy attack. Hold to **charge**. W+K = launcher. S+K in the air = ground slam |
| I (hold) | Block. Block at the last instant for a **PERFECT BLOCK**, then press J to **COUNTER** |
| F | **Execute** a staggered or frozen foe below 18% HP |
| E | Elemental skill (costs mana) |
| R | Ultimate (fill the gauge with hits) |
| Tab | Inventory / equipment |
| T | Skill tree |
| Esc | Pause |

Inventory: click an item to equip it, or drag it onto a slot. Drag an equipped item to the grid to unequip. Search, filter, sort, and salvage commons for souls.

## Systems

- **Combat:** light, heavy, charged, running, launcher, air, air-heavy, slam, counter and execute moves. Hitstop, camera shake, flash and zoom on impact.
- **Combo ranks:** C → B → A → S → SS → SSS. Ending a combo pays out XP and souls scaled by rank.
- **Weapons:** 15 procedurally named classes (sword to bow to staff to gun), each with its own combo string. Stats, element and passive roll per item.
- **Armor:** 11 slots (helmet, chest, gloves, boots, cape, belt, shoulders, two rings, amulet, artifact). Six armor sets with 2- and 4-piece bonuses. Armor loses durability when hit. At zero it stays equipped but its stats are halved.
- **Rarity:** 8 tiers from Common to Divine. Higher tiers roll stronger stats and more passives. Luck shifts the odds.
- **Elements:** 10 elements. Hits leave marks (burn, chill, shock, wet, poison, curse, radiance) that react with later hits, for example *Electrocute*, *Firestorm*, *Deep Freeze*, *Shatter*.
- **Status effects:** 15 (burn, chill, freeze, shock, bleed, poison, curse, slow, blind, silence, weakness, armour break, stun, and more).
- **Enemies:** 11 archetypes with their own AI: knights that block, rogues and assassins that dodge and teleport, archers and mages that keep their distance, a necromancer that summons, a juggernaut, a dire beast that lunges, a golem that slams, spirits, and gargoyles that dive.
- **Elites** appear on wave 2 and in random waves. They are tougher and drop more loot.
- **Guardians:** each arena ends with a multi-phase boss. Phases change at 65% and 32% HP, with new attacks and a new element.
- **Arenas:** 7 procedural themes (parallax backdrops, different layouts and platforms). Modifiers include Storm (lightning strikes), Blood Moon, Low Gravity, and Hasted Foes.
- **Skill tree:** three paths (Power, Agility, Arcane) with 12 nodes, bought with skill points from levelling.
- **Soul Forge (meta):** souls persist through death. Five permanent upgrades: Might, Vitality, Fortune, Greed, Endurance.
- **Achievements:** 8, tracked across runs.
- **Audio:** all sound effects and the combat music loop are synthesised live with WebAudio. Music and master volume are in Settings.

## Saves

Everything is stored in `localStorage`:

| Key | Contents |
| --- | --- |
| `blade_reborn_v1` | Meta progress: souls, forge upgrades, settings, achievements, lifetime stats |
| `blade_reborn_run_v1` | The current run (seed, depth, level, equipment, inventory, HP). Autosaved every 8 seconds and on every meaningful change |
| `blade_reborn_v1_corrupt` | Backup of an unreadable meta save, kept so it can be recovered |

On load, every saved item is validated: unknown classes, slots or elements are rejected, numbers are clamped, and duplicate IDs are dropped. A hand-edited or damaged save can't create broken gear or duplicate items. A run save that can't be parsed is discarded, and the game starts a fresh run.

## Structure

```
index.html        Screens and HUD markup
style.css         All styling (menus, HUD, inventory, skill tree, tooltips)
script.js         Game orchestrator: run lifecycle, arenas, waves, rewards,
                  combo, achievements, save system, rendering and main loop
js/core.js        RNG (seeded), input, camera, particle pool, floating text
                  pool, procedural WebAudio engine
js/items.js       Elements, reactions, status effects, rarities, weapon
                  classes, armor slots and sets, item generation and validation
js/entities.js    Entity base, Player (state machine, combat, stats),
                  Enemy archetypes and AI, Boss, pooled Projectile
js/ui.js          HUD, inventory (drag and drop, compare, sort, filter),
                  skill tree, Soul Forge, tooltips, minimap
assets/           Empty. Everything is generated in code.
```

Script load order is `core.js`, `items.js`, `entities.js`, `ui.js`, `script.js`. Each file is a classic script that shares the global scope, so there are no module imports.

## Performance notes

- Particles, floating text and projectiles come from fixed-size pools. Nothing is allocated per frame in the hot path.
- Bloom runs on a quarter-resolution copy of the frame.
- Enemies are capped (24 alive) and off-screen enemies are pulled back in, so the arena can't softlock.
- The loop uses delta time, capped at 50 ms per frame. Pausing on tab switch avoids large jumps.

## Known limits

- No unlock codex for items yet. Items are generated and kept only per run.
- Balance is a first pass. Enemy and boss numbers are tuned by formula and have not been playtested for difficulty.
- Audio is synthesised, so it is functional rather than rich.
- Tested headlessly in Chromium (boot, full fuzzed play sessions, boss phases and kill, save/restore, corrupt-save recovery). Layout and feel were not reviewed by eye on different screen sizes or on touch devices. Touch input is not supported.
- Keyboard only. Remapping keys isn't implemented.
