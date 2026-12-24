# Arte

## Lutadores (6 estilos × 12 poses)

Gerados com o gerador de imagens do Canva (folhas 3×4 sobre magenta, personagens originais), exportados em PNG 1536×1024 e recortados por `python3 tools/cut_sprites.py`.

| Estilo | Fonte (`art-src/`) | Media ID no Canva |
| --- | --- | --- |
| Ninja | ninja.png | MAHejsJ96DY |
| Monge | monge.png | MAHejvVg9p4 |
| Brigão | brigao.png | MAHejoxSefs |
| Samurai | samurai.png | MAHejhlW1mE |
| Cavaleiro | cavaleiro.png | MAHejqF4jZY |
| Místico | mistico.png | MAHej7DSDGs |

Poses, na ordem da folha: guard, walk, punch, kick, crouch, jump, block, hurt, sweep, palm, win, ko.

O azul de cada folha é separado em `<estilo>_accent.webp` e tingido em tempo de jogo com o matiz do herói.

## Ainda provisório

- Os três cenários continuam desenhados por código (`js/render.js`): o gerador recusou os pedidos de fundo pintado.
- Cada golpe tem um quadro só; antecipação e recuperação são feitas com inclinação e deslocamento do corpo.
- Caminhada com dois quadros.

## Weapons

Put the 3x2 weapon sheet (magenta background; knife, hammer, sword / spear, gauntlet, bow) in `art-src/weapons.png` and run `python3 tools/cut_weapons.py`. Painted weapons then replace the drawn ones; the blue pieces take each hero's colour. Then bump `GAME_VERSION` and run `python3 tools/stamp.py`.

## Race features

`js/racedraw.js` draws horns, tails, ears, tusks, beards, implants and stitches over the painted fighters. `BODY` holds the eye and hip position of every pose of every style; update it when a fighter sheet changes.

After cutting, run `python3 tools/clean_floor.py` once to remove leftovers of the painted ground.
