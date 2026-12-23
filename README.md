# PREC // Duelo Procedural

Duelo 1x1 estilo Mortal Kombat em HTML5, CSS e JavaScript puro (Canvas 2D e WebAudio). Sem frameworks e sem build. A arte dos lutadores está em `assets/` (ver `ART.md`). Basta abrir `index.html` no navegador.

## Modos

**Modo Fixo**
- Você começa com 1000 moedas.
- Sortear um soldado custa 200. Cada soldado vem com todas as características sorteadas.
- Seu time guarda até 3 soldados. Para manter um novo com o time cheio, apague um antes (apagar não devolve moedas).
- Antes de cada partida você escolhe um soldado do time.
- Vitória paga 150 moedas; derrota ou empate, 50.

**Modo Sorte**
- A cada rodada são sorteados dois heróis novos, um para cada lado.
- Nenhum herói se repete dentro da mesma partida (nome e cor são únicos).
- Não gera moedas.

Os dois modos são melhor de três rounds. Vence quem zerar a vida do rival, ou quem tiver mais vida quando o tempo acabar (60 s).

## Adversário

- **Robô:** a CPU luta contra você. No Modo Fixo o robô também recebe um herói sorteado, único em relação ao seu.
- **Código:** jogo entre dois computadores, sem servidor.
  1. O **anfitrião** escolhe o modo, clica em *Gerar meu código* e envia o código ao amigo.
  2. O **convidado** cola o código, clica em *Gerar resposta* e devolve a resposta.
  3. O anfitrião cola a resposta e clica em *Conectar*.
  - A luta usa *lockstep*: cada lado simula a mesma partida a partir dos mesmos dados e das entradas trocadas, então o resultado é idêntico nos dois lados.
  - Os códigos contêm endereços de rede. Compartilhe só com quem você vai jogar.
  - A conexão usa o servidor STUN público do Google para descobrir endereços. Em redes com NAT muito restritivo a conexão pode falhar, porque o jogo não tem servidor TURN.

## Controles

| Tecla | Ação |
| --- | --- |
| A / D | Mover |
| W | Pular |
| S | Agachar (no chão) |
| I | Bloquear (agachado bloqueia golpes baixos) |
| J | Soco leve (no ar: chute aéreo) |
| K | Golpe forte (agachado + K: rasteira) |
| S + J | Chute baixo |
| L | Especial do herói |
| U | Poder da arma |
| Esc | Pausar (só contra robô) |

Setas também funcionam para mover e agachar.

## Sinestesia

Cada herói tem uma assinatura: **cor** (matiz), **timbre** (onda do som), **escala** musical e **formato** de partícula. Golpes, o especial e os projéteis dele brilham e soam com essa assinatura, então dá para reconhecer um lutador pelo som e pela cor antes de ver a barra de vida.

## Armas

| Arma | Bônus | Poder (tecla U) | Recarga |
| --- | --- | --- | --- |
| Faca | Golpes 15% mais rápidos | Atira três facas | 3,3 s |
| Martelo | +20% de dano, 10% mais lento | Fileira de espinhos no chão (pule) | 5 s |
| Espada | +10% de dano e alcance | Onda cortante larga | 4 s |
| Lança | +25% de alcance | Estocada longa | 3,7 s |
| Manoplas | Recebe 12% menos dano | Explosão em volta | 4,3 s |
| Arco | Projéteis +20% de dano | Chuva de flechas no rival | 5 s |

O poder básico da arma (usado pelas classes passivas e de sinergia) ainda leva o efeito do elemento: fogo queima, gelo deixa lento, natureza cura, raio atordoa, água arremessa, arcano atrasa recargas e sombra atravessa o Escudo.

Vantagem de +15% de dano em todos os golpes: Água → Fogo → Gelo → Natureza → Raio → Sombra → Arcano → Água.

## As 42 classes

A arma e o elemento juntos definem a classe. **Especial** troca o poder da tecla U; **Passiva** e **Sinergia** agem sozinhas, e a tecla U usa o poder básico da arma.

### Faca

| Elemento | Classe | Tipo | Efeito |
| --- | --- | --- | --- |
| Fogo | Lâminas Incandescentes | Passiva | Facas em brasa: +25% de dano. |
| Raio | Dançarinos da Faísca | Sinergia | A cada 3 acertos seguidos cai um raio que atordoa. |
| Natureza | Ferrões da Mata | Passiva | Cada acerto envenena; o veneno acumula até 3 vezes. |
| Gelo | Sinceros Espirituais | Especial | Arremessa três facas de gelo que deixam o rival lento. |
| Água | Presas da Maré | Especial | Atira uma faca que vai e volta: acerta na ida e na volta. |
| Arcano | Ilusionistas do Fio | Especial | Cinco facas flutuam em volta e disparam uma a uma. |
| Sombra | Carrascos Silenciosos | Sinergia | Golpe pelas costas causa o dobro de dano. |

### Martelo

| Elemento | Classe | Tipo | Efeito |
| --- | --- | --- | --- |
| Fogo | Forjadores do Abismo | Especial | Bate no chão e ergue três colunas de lava. |
| Raio | Arautos do Trovão | Especial | Um relâmpago cai onde o rival está. |
| Natureza | Guardiões da Raiz | Especial | Raízes brotam sob o rival e o prendem por 1,5 s. |
| Gelo | Quebra-Geleiras | Especial | Ergue uma fileira de espinhos de gelo (pule para escapar). |
| Água | Senhores da Enxurrada | Especial | Uma onda gigante varre a arena. |
| Arcano | Juízes da Gravidade | Especial | Puxa o rival até você e esmaga. |
| Sombra | Coveiros Noturnos | Sinergia | Rival com menos de 30% de vida recebe +40% de dano. |

### Espada

| Elemento | Classe | Tipo | Efeito |
| --- | --- | --- | --- |
| Fogo | Cavaleiros da Brasa | Passiva | Cada golpe forte deixa fogo no chão. |
| Raio | Espadachins Relâmpago | Especial | Atravessa o rival num corte instantâneo. |
| Natureza | Paladinos do Carvalho | Passiva | Recupera 15% do dano causado. |
| Gelo | Sentinelas do Inverno | Sinergia | Bloquear na hora certa congela quem atacou. |
| Água | Mestres da Correnteza | Sinergia | Cada acerto seguido deixa os golpes 10% mais rápidos. |
| Arcano | Lâminas Rúnicas | Especial | Uma espada fantasma persegue e golpeia o rival por 3 s. |
| Sombra | Ceifadores | Especial | Meia-lua escura que atravessa o bloqueio. |

### Lança

| Elemento | Classe | Tipo | Efeito |
| --- | --- | --- | --- |
| Fogo | Dragoneiros | Especial | Salta e mergulha em chamas sobre o rival. |
| Raio | Lanceiros da Tormenta | Especial | Arremessa a lança como um raio pela tela toda. |
| Natureza | Caçadores de Cipó | Especial | O cipó na ponta puxa o rival para perto. |
| Gelo | Vigias do Glaciar | Especial | Ergue um muro de gelo que barra projéteis por 5 s. |
| Água | Tridentes Abissais | Especial | Um redemoinho arrasta e segura o rival. |
| Arcano | Astrólogos de Guerra | Sinergia | Acertar de longe, com a ponta, reduz suas recargas. |
| Sombra | Empaladores | Passiva | Golpes de longe causam +30% de dano. |

### Manoplas

| Elemento | Classe | Tipo | Efeito |
| --- | --- | --- | --- |
| Fogo | Punhos Vulcânicos | Sinergia | O 4º golpe de um combo explode. |
| Raio | Punhos Voltaicos | Sinergia | Acertos carregam energia; na 5ª o soco paralisa. |
| Natureza | Monges da Terra | Especial | Pele de pedra: não recua nem atordoa por 3 s. |
| Gelo | Colossos de Gelo | Passiva | A armadura de gelo absorve um golpe a cada 6 s. |
| Água | Punhos da Maré | Especial | Onda em volta que arremessa o rival. |
| Arcano | Quebra-Feitiços | Sinergia | Socar um projétil o devolve ao rival. |
| Sombra | Punhos do Vazio | Especial | Some, surge pelas costas e agarra (não dá para bloquear). |

### Arco

| Elemento | Classe | Tipo | Efeito |
| --- | --- | --- | --- |
| Fogo | Arqueiros da Fênix | Especial | Flecha em forma de fênix que explode. |
| Raio | Atiradores do Céu | Especial | Flecha que salta em raios pelo chão da arena. |
| Natureza | Sentinelas do Bosque | Especial | Planta uma torre de espinhos que atira sozinha. |
| Gelo | Caçadores Boreais | Especial | Flecha que congela o rival por 1 s. |
| Água | Arqueiros da Chuva | Especial | Chuva de flechas sobre o rival. |
| Arcano | Videntes | Passiva | As flechas fazem curva e seguem o rival. |
| Sombra | Espreitadores | Sinergia | Parado por 2 s fica invisível; o próximo golpe causa o dobro. |

## Elemento e aparência

O elemento vem da cor da sinestesia: Fogo, Raio, Natureza, Gelo, Água, Arcano ou Sombra. Cada um tem sua aura (chamas, faíscas, folhas, neve, bolhas, runas, fumaça). A aparência também muda com as características:

- **Raridade:** aura mais forte; a partir de Incomum a roupa é tingida com a cor do elemento; Lendário usa dourado e um segundo anel.
- **Peso e vida:** corpo mais largo ou mais alto.
- **Velocidade alta ou Pés leves:** deixa rastros ao se mover.
- **Dano alto:** rastro de golpe mais grosso.
- **Fúria:** o corpo pisca em brasa com pouca vida.

Essas mudanças de aparência são só visuais. Já o elemento e a arma valem na luta.

## Heróis

- **Atributos sorteados:** vida, velocidade, pulo, dano, alcance, peso e velocidade de ataque.
- **Especial** (um por herói): Orbe, Investida, Escudo, Dreno, Abalo ou Salto Sombrio.
- **Passiva** (uma por herói): Regeneração, Espinhos, Fúria ou Pés leves.
- **Raridade:** Comum a Lendário, calculada pelo quanto os atributos ficam acima da faixa base.

## Estrutura

```
index.html         Telas e marcação
style.css          Tema e cartões de herói
js/core.js         Input, partículas e motor de áudio (WebAudio)
js/heroes.js       Geração de heróis, RNG com semente e validação
js/fight.js        Simulação determinística da luta (sem Math.random, relógio ou trigonometria no passo)
js/elements.js     Elementos e auras
js/weapons.js      Regras das armas e dos elementos
js/weapondraw.js   Desenho das armas
js/arts.js         As 42 classes (regras)
js/artsdraw.js     Visual das classes
js/sprites.js      Lutadores pintados: poses, cor de cada herói, retratos (só visual)
js/atlas.js        Tabela de quadros, gerada por tools/cut_sprites.py
assets/fighters/   Atlas dos 6 lutadores (+ camada do azul que recebe a cor do herói)
art-src/           Folhas originais geradas por IA
tools/             Recorte das folhas (Python: Pillow, NumPy, SciPy)
js/render.js       Cenários, câmera, efeitos, projéteis e HUD (só visual)
js/bot.js          CPU local (só gera entradas)
js/net.js          Conexão P2P com códigos copiar-e-colar e buffers do lockstep
js/game.js         Telas, economia, saves, fluxo das partidas e loop principal
tests/sim-check.js Testes de determinismo e de regras
```

Ordem de carregamento: `core.js`, `heroes.js`, `fight.js`, `atlas.js`, `sprites.js`, `render.js`, `bot.js`, `net.js`, `game.js`.

## Saves

Tudo fica no `localStorage`, na chave `prec_fighters_v1`: moedas, time, soldado sorteado e aguardando decisão, nomes já usados e estatísticas. Dados carregados são validados; um save ilegível é copiado para `prec_fighters_v1_corrupt` e o jogo começa com o padrão.

O save antigo do roguelite (`blade_reborn_*`) não é usado mais.

## Testes

```
node tests/sim-check.js
node tests/classes-check.js
```

Verifica que duas simulações com a mesma semente e as mesmas entradas são idênticas (condição do modo online), que o modo sorte gera heróis únicos e iguais nos dois lados, que as partidas terminam e que dados de herói inválidos são rejeitados.

Os testes de navegador (sorteio, partida contra robô, conexão por código e sincronização) foram rodados com Playwright e Chromium, mas não estão no repositório.

## Limitações

- Balanceamento é uma primeira aproximação e não foi testado com jogadores.
- O áudio é sintetizado; funciona, mas é simples.
- Testado em Chromium. Não há suporte a toque; o jogo usa teclado.
- Online depende de a conexão direta entre os dois computadores funcionar (sem TURN).
- Não há como desfazer o apagar soldado nem o descarte de um sorteio, que custam as moedas gastas.
