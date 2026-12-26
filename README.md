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

Os dois modos são melhor de três rounds. Vence quem zerar a vida do rival, ou quem tiver mais vida quando o tempo acabar (99 s).

As lutas acontecem em seis cenários (cidade, templo, caverna, geleira, floresta e deserto), cada um com sua música.

## Adversário

- **Robô:** a CPU luta contra você. No Modo Fixo o robô também recebe um herói sorteado, único em relação ao seu. O resultado mostra suas vitórias seguidas e o recorde de cada dificuldade.
- **Revanche:** ao fim da luta, repete os mesmos lutadores; a tela mostra golpes, maior combo, aparos e agarrões.
- **Caçada** (no menu): você começa com um lutador sorteado e enfrenta um rival por vez, cada vez mais difícil. Ao vencer, leva **uma** peça do derrotado (arma, elemento, raça ou passiva) ou fica como está. Uma derrota encerra; a caçada fica salva se o jogo for fechado, e o recorde de presas também.
- **Torre:** dez robôs em sequência, cada um mais difícil, sem escolher dificuldade. Cada andar paga como a dificuldade equivalente (1–3 fácil, 4–7 normal, 8–10 difícil); perder volta ao primeiro. O melhor andar fica salvo.
- **Treino:** o rival fica parado, não há tempo e a vida volta sozinha. Mostra o dano de cada sequência. Para testar os poderes.
- **Amigo no mesmo computador:** Jogador 1 usa WASD e J K L U I; Jogador 2 usa as setas e o teclado numérico (1 soco, 2 forte, 3 especial, 5 arma, 0 bloqueio), ou dois controles. Funciona sem internet e não gera moedas.
- **Código:** jogo entre dois aparelhos.
  1. Um jogador clica em *Criar sala* e fala as **5 letras** para o amigo.
  2. O amigo digita as letras e clica em *Entrar*. Quem abre o link de *Copiar convite* já cai nessa tela com as letras preenchidas.
  3. Os dois vão para a **sala**: veem o soldado um do outro e tocam em *Pronto*. Depois da luta voltam para ela, com o placar e o botão *Revanche*. Durante a luta, Esc (ou o botão de pausa) abre o menu para desistir e voltar à sala.
  - A sala usa o servidor público do [PeerJS](https://peerjs.com) para os dois se encontrarem. Os endereços de rede dos dois passam por ele. Jogue só com quem você conhece.
- **Código longo (sem servidor de salas):** se as 5 letras não funcionarem, abra *Sem servidor* na mesma tela.
  1. O **anfitrião** escolhe o modo, clica em *Gerar meu código* e envia o código ao amigo.
  2. O **convidado** cola o código, clica em *Gerar resposta* e devolve a resposta.
  3. O anfitrião cola a resposta e clica em *Conectar*.
  - A luta usa *lockstep*: cada lado simula a mesma partida a partir dos mesmos dados e das entradas trocadas, então o resultado é idêntico nos dois lados.
  - Os códigos contêm endereços de rede. Compartilhe só com quem você vai jogar.
  - A conexão usa o servidor STUN público do Google para descobrir endereços. Em redes com NAT muito restritivo a conexão pode falhar, porque o jogo não vem com servidor TURN. Dá para configurar um em `js/ice.js`.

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
| Esc | Pausar; no online, abre o menu sem parar a luta |
| M | Ligar ou desligar o som |

Setas também funcionam para mover e agachar. Fora do online, a luta pausa sozinha se você trocar de aba.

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

## Raças e sinergias

Cada herói sorteia uma raça e um dos seis lutadores. A dupla forma uma sinergia que age sozinha, sem botão. No visual, a raça muda a cor da pele (o cavaleiro de armadura quase não mostra) e o porte: anão é menor, ork e dragão são maiores e o elfo é um pouco mais alto. A área de acerto é a mesma para todos.

### Humano

| Lutador | Sinergia | Efeito |
| --- | --- | --- |
| Ninja | Aprendiz de Tudo | Depois de usar o U, o L recarrega na metade do tempo. |
| Monge | Força de Vontade | Uma vez por luta, sobrevive a um golpe fatal com 1 de vida. |
| Brigão | Lei da Rua | +5% de dano a cada golpe levado, até 25%. |
| Samurai | Honra | O primeiro golpe de cada round causa o dobro. |
| Cavaleiro | Juramento | Enquanto bloqueia, recupera vida. |
| Místico | Estudioso | Todas as recargas são 15% menores. |

### Elfo

| Lutador | Sinergia | Efeito |
| --- | --- | --- |
| Ninja | Passo da Folha | Pulo duplo. |
| Monge | Harmonia | Cinco segundos sem levar dano: cura 10%. |
| Brigão | Fúria Graciosa | Golpes 20% mais rápidos enquanto tem mais vida que o rival. |
| Samurai | Corte do Vento | O golpe forte lança uma rajada de vento. |
| Cavaleiro | Guardião da Floresta | Bloqueando projéteis, não sofre dano. |
| Místico | Sangue Antigo | O efeito do seu elemento dura 50% mais. |

### Anão

| Lutador | Sinergia | Efeito |
| --- | --- | --- |
| Ninja | Toupeira | Agachado, desliza por baixo de projéteis. |
| Monge | Raiz de Pedra | Parado, não é empurrado. |
| Brigão | Briga de Taverna | Golpes de perto causam +25%. |
| Samurai | Aço Temperado | Cada bloqueio deixa o próximo golpe 30% mais forte. |
| Cavaleiro | Muralha da Montanha | Recebe 20% menos dano abaixo de metade da vida. |
| Místico | Mestre das Runas | A cada quatro golpes, uma runa explode no rival. |

### Ork

| Lutador | Sinergia | Efeito |
| --- | --- | --- |
| Ninja | Emboscada | Atacar caindo de um pulo causa +40%. |
| Monge | Tambor de Guerra | Cada combo de três aumenta o dano até o fim do round. |
| Brigão | Sede de Sangue | Abaixo de 30% de vida, cura 25% do dano causado. |
| Samurai | Executor | A rasteira derruba o rival por mais tempo. |
| Cavaleiro | Chefe de Guerra | O golpe forte quebra o bloqueio. |
| Místico | Xamã | Depois de perder um round, recargas 40% menores no próximo. |

### Sombras

| Lutador | Sinergia | Efeito |
| --- | --- | --- |
| Ninja | Clone Noturno | Uma cópia repete seus socos com 30% do dano. |
| Monge | Vazio Interior | 20% de chance de um golpe atravessar você. |
| Brigão | Sombra Pesada | Sua sombra repete golpes fortes e rasteiras, atrasada. |
| Samurai | Lâmina Fantasma | O golpe forte acerta também quem está atrás. |
| Cavaleiro | Armadura Oca | Imune a queimadura e veneno. |
| Místico | Ladrão de Alma | Cada acerto rouba meio segundo de recarga do rival. |

### Zumbi

| Lutador | Sinergia | Efeito |
| --- | --- | --- |
| Ninja | Membros Soltos | O soco alcança muito mais longe. |
| Monge | Jejum Eterno | Golpes fracos não o atordoam. |
| Brigão | Fome | Um golpe bem de perto morde: mais dano e cura. |
| Samurai | Ronin Morto-vivo | Uma vez por luta, levanta com 25% de vida. |
| Cavaleiro | Carne Podre | Quem bate de perto fica envenenado. |
| Místico | Necromante | Ao dar um golpe forte, uma mão sai do chão e segura o rival. |

### Dragão

| Lutador | Sinergia | Efeito |
| --- | --- | --- |
| Ninja | Asas Curtas | Segure o pulo para planar. |
| Monge | Sopro Interior | O quinto golpe solta uma baforada do seu elemento. |
| Brigão | Cauda | A rasteira acerta dos dois lados. |
| Samurai | Escama Afiada | Quem bloqueia você leva o dobro de dano residual. |
| Cavaleiro | Couraça de Escamas | Os três primeiros golpes do round causam metade do dano. |
| Místico | Sangue do Primeiro Dragão | Abaixo de 30% de vida, os poderes ficam maiores e mais fortes. |

### Ciborgue

| Lutador | Sinergia | Efeito |
| --- | --- | --- |
| Ninja | Propulsor | Toque duas vezes para o lado para disparar. |
| Monge | Bateria | Ficar parado um segundo carrega o próximo golpe (+50%). |
| Brigão | Pistão | O golpe forte empurra muito mais longe. |
| Samurai | Mira Calculada | Golpes na distância máxima causam +30%. |
| Cavaleiro | Blindagem Reativa | Levando muito dano seguido, solta um pulso que afasta. |
| Místico | Sobrecarga | Usa o U duas vezes seguidas; depois a recarga dobra. |

### Demônio

| Lutador | Sinergia | Efeito |
| --- | --- | --- |
| Ninja | Passo Infernal | Depois de bloquear, aparece atrás do rival. |
| Monge | Pecado | Sem recarga? Gasta 8% de vida e usa o U assim mesmo. |
| Brigão | Ira | Quanto menos vida, mais dano (até +50%). |
| Samurai | Pacto | +30% de dano, mas perde vida aos poucos. |
| Cavaleiro | Cavaleiro Caído | Devolve 25% do dano dos golpes que bloqueia. |
| Místico | Colecionador | Cada round vencido dá +10% de dano. |

## Dificuldade do robô

Contra o robô dá para escolher Fácil, Normal ou Difícil. Vencer no Modo Fixo rende 60%, 100% ou 160% das moedas.

## Celular e controle

No celular e no tablet, direcional e botões aparecem na tela. Um controle de videogame também funciona: A soco, B forte, X especial, Y arma, gatilhos bloqueiam, Start pausa.

## Equilíbrio

Cada classe e cada sinergia tem um fator de força em `js/balance.js`. Ele aumenta ou reduz o dano que o herói causa e recebe, sem mudar o que o poder faz. Acima de 1 fortalece, abaixo de 1 enfraquece.

Os fatores são calculados por `tools/tune.js` com lutas entre robôs, com atributos iguais. Em 60 mil lutas de conferência, todas as classes e sinergias venceram entre 45% e 56%. Passivas e especiais foram ajustados em `PERK` (`js/heroes.js`) com `tools/tune-perks.js`.

```
node tools/balance.js      # mede as taxas de vitória
node tools/tune.js         # recalcula os fatores
python3 tools/stamp.py     # depois de mudar GAME_VERSION em js/ice.js
```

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
js/races.js        Raças e sinergias (regras)
js/balance.js      Fatores de equilíbrio
js/touch.js        Controles de toque e controle de videogame
js/sprites.js      Lutadores pintados: poses, cor de cada herói, retratos (só visual)
js/atlas.js        Tabela de quadros, gerada por tools/cut_sprites.py
assets/fighters/   Atlas dos 6 lutadores (+ camada do azul que recebe a cor do herói)
art-src/           Folhas originais geradas por IA
tools/             Recorte das folhas (Python: Pillow, NumPy, SciPy)
js/render.js       Cenários, câmera, efeitos, projéteis e HUD (só visual)
js/bot.js          CPU local (só gera entradas)
js/net.js          Conexão P2P com códigos copiar-e-colar e buffers do lockstep
js/friends.js      Sala com o amigo e revanche
js/specialsdraw.js Desenho dos seis especiais
js/room.js         Salas de 5 letras (usa js/vendor/peerjs.min.js, licença MIT)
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
node tests/races-check.js
```

Verifica que duas simulações com a mesma semente e as mesmas entradas são idênticas (condição do modo online), que o modo sorte gera heróis únicos e iguais nos dois lados, que as partidas terminam e que dados de herói inválidos são rejeitados.

Os testes de navegador (sorteio, partida contra robô, conexão por código e sincronização) foram rodados com Playwright e Chromium, mas não estão no repositório.

## Limitações

- Balanceamento é uma primeira aproximação e não foi testado com jogadores.
- O áudio é sintetizado; funciona, mas é simples.
- Testado em Chromium. Não há suporte a toque; o jogo usa teclado.
- Online depende de a conexão direta entre os dois computadores funcionar (sem TURN).
- Não há como desfazer o apagar soldado nem o descarte de um sorteio, que custam as moedas gastas.

## Como lutar

Apertar o mesmo botão sem parar não vence:

- segurando a defesa, o soco vira **agarrão**, que a defesa não segura;
- o mesmo golpe repetido causa menos dano e atordoa menos;
- errar um golpe ou bater na defesa deixa você aberto;
- levantar a guarda bem na hora **apara** o golpe e atordoa o rival;
- acertar quem está atacando é um **contra-golpe** (+30% de dano);
- agachar escapa de golpes altos e projéteis; pular escapa de golpes do chão.

Os números estão em `SKILL` (`js/heroes.js`).

### Golpes de cada arma

O soco (J) e o golpe forte (K) são feitos com a arma:

| Arma | Soco | Golpe forte |
|---|---|---|
| Faca | Facada, a mais rápida | Corte Duplo: corta duas vezes |
| Martelo | Pancada | Marretada: desgasta quem defende |
| Espada | Corte | Talho: pega quem pula |
| Lança | Cutucada, de longe | Carga: avança golpeando |
| Manoplas | Direto, muito rápido | Gancho: joga o rival para o alto |
| Arco | Arcada | Flechada: atira uma flecha |

## Fúria

A barra enche ao bater e ao apanhar; cheia, **L + U** (no celular, o botão FÚRIA) lança a técnica do personagem. A arma muda como os golpes vêm, o elemento o que fica no rival e a raça como a técnica se comporta.

| Personagem | Técnica |
| --- | --- |
| Ninja | Mil Sombras: cópias cruzam o rival |
| Monge | Palma do Céu: uma estátua gigante desce a arma do céu |
| Brigão | Sem Freio: atropela e arrasta até a parede |
| Samurai | Corte Único: atravessa o rival num corte rente ao chão |
| Cavaleiro | Juramento: um exército fantasma marcha |
| Místico | Eclipse: a arma vira um astro e despenca |
