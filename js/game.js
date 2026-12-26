'use strict';
/* ============================================================
   game.js — screens, economy (Modo Fixo), saves, match flow,
   lockstep networking glue, effects and the main loop.
   ============================================================ */

const STEP_MS = 1000 / 60;
const SAVE_KEY = 'prec_fighters_v1';
const START_COINS = 1000, ROLL_COST = 200, ROSTER_MAX = 3;
const WIN_REWARD = 150, LOSS_REWARD = 50;
// Online input latency in frames. It starts at MIN and grows on its own when the
// connection is uneven (each side picks its own; the lockstep does not care).
const DELAY_MIN = 4, DELAY_MAX = 10;
const WAIT_NOTICE_MS = 700;     // only a real stall is worth telling the player about
const STALL_LIMIT_MS = 12000;   // no packets for this long => disconnected
const INPUT = new Input();      // from core.js

const KEYMAP = [
  [BTN.L, ['KeyA', 'ArrowLeft']],
  [BTN.R, ['KeyD', 'ArrowRight']],
  [BTN.U, ['KeyW', 'ArrowUp']],
  [BTN.D, ['KeyS', 'ArrowDown']],
  [BTN.LP, ['KeyJ']],
  [BTN.HP, ['KeyK']],
  [BTN.SP, ['KeyL']],
  [BTN.WP, ['KeyU']],
  [BTN.BL, ['KeyI']],
];

const G = {
  meta: null,
  view: 'menu',
  setupMode: 'fixed',   // 'fixed' | 'random'
  picked: null,         // chosen soldier (fixed mode)
  match: null,
  localIdx: 0,
  bot: null,
  netMode: false,
  net: null,
  role: null,           // 'host' | 'guest'
  started: false,
  ls: null,
  waiting: false,
  lastRecv: 0,
  acc: 0,
  last: 0,
  press: 0,
  paused: false,
  finishing: false,
  disconnected: false,
  overWinner: undefined,
  shake: 0,
  impacts: [],
  calls: [],
  menuHeroes: null,
  fx: null,
  ctx: null,
  canvas: null,
};

const cardHeroes = new Map();
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Two players on one keyboard: the first keeps WASD and J K L U I, the second
   takes the arrows with the numpad or the punctuation keys. */
const KEYMAP_P1 = KEYMAP.map(([bit, codes]) => [bit, codes.filter(c => !c.startsWith('Arrow'))]);
const KEYMAP_P2 = [
  [BTN.L, ['ArrowLeft']], [BTN.R, ['ArrowRight']], [BTN.U, ['ArrowUp']], [BTN.D, ['ArrowDown']],
  [BTN.LP, ['Numpad1', 'Comma']], [BTN.HP, ['Numpad2', 'Period']], [BTN.SP, ['Numpad3', 'Slash', 'IntlRo']],
  [BTN.WP, ['Numpad5', 'Semicolon']], [BTN.BL, ['Numpad0', 'ShiftRight']],
];

/* ---------------- save ---------------- */

function defaultMeta() {
  return { coins: START_COINS, roster: [], candidate: null, usedNames: [], stats: { matches: 0, wins: 0, losses: 0 }, record: {}, streak: {}, tower: 0, hunt: null, huntBest: 0 };
}

function sanitizeMeta(d) {
  const m = defaultMeta();
  if (!d || typeof d !== 'object') return m;
  const c = Number(d.coins);
  if (Number.isFinite(c) && c >= 0) m.coins = Math.floor(c);
  if (Array.isArray(d.roster)) m.roster = d.roster.map(sanitizeHero).filter(Boolean).slice(0, ROSTER_MAX);
  m.candidate = sanitizeHero(d.candidate);
  if (Array.isArray(d.usedNames)) m.usedNames = d.usedNames.filter(x => typeof x === 'string').slice(-20000);
  if (d.stats && typeof d.stats === 'object') {
    for (const k of ['matches', 'wins', 'losses']) {
      const v = Number(d.stats[k]);
      if (Number.isFinite(v) && v >= 0) m.stats[k] = Math.floor(v);
    }
  }
  for (const level of Object.keys(LEVELS)) {          // wins in a row against the robot: [now, best]
    const r = d.streak && d.streak[level];
    if (r) m.streak[level] = [0, 1].map(i => Math.max(0, Math.floor(Number(r[i]) || 0)));
  }
  const floors = Number(d.tower);                     // highest tower floor ever won
  if (Number.isFinite(floors) && floors > 0) m.tower = Math.min(10, Math.floor(floors));
  m.hunt = sanitizeHunt(d.hunt);
  const best = Number(d.huntBest);
  if (Number.isFinite(best) && best > 0) m.huntBest = Math.floor(best);
  // wins and losses of each soldier still in the team
  for (const h of m.roster) {
    const r = d.record && Object.prototype.hasOwnProperty.call(d.record, h.name) && d.record[h.name];
    if (r) m.record[h.name] = [0, 1].map(i => Math.max(0, Math.floor(Number(r[i]) || 0)));
  }
  return m;
}

function loadMeta() {
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return defaultMeta(); }
  if (!raw) return defaultMeta();
  try {
    return sanitizeMeta(JSON.parse(raw));
  } catch (e) {
    try { localStorage.setItem(SAVE_KEY + '_corrupt', raw); } catch (_) { /* storage unavailable */ }
    return defaultMeta();
  }
}

function saveMeta() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.meta)); } catch (e) { /* storage unavailable */ }
}

/* ---------------- views ---------------- */

function show(view) {
  G.view = view;
  if (view === 'menu') newMenuHeroes();
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'v-' + view));
  guardBack();
  keepScreenOn();
}

/* The screen stays lit while waiting in a room or fighting (gamepad players
   never touch it). The browser drops the lock when the tab is hidden. */
let wakeLock = null, wakeAsking = false;
async function keepScreenOn() {
  const wanted = (G.view === 'fight' || G.view === 'room') && !document.hidden;
  if (!navigator.wakeLock || wakeAsking) return;
  if (!wanted) { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } return; }
  if (wakeLock) return;
  wakeAsking = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
    wakeLock = lock;
  } catch (e) { /* low battery or not allowed: the screen behaves as usual */ }
  wakeAsking = false;
  if (wakeLock && G.view !== 'fight' && G.view !== 'room') keepScreenOn();   // left while asking
}

/* The phone's (or browser's) Back goes back one screen of the game instead of
   leaving the page: one extra history entry is kept while away from the menu. */
let backGuard = false;
function guardBack() {
  if (G.view === 'menu' || backGuard) return;
  try { history.pushState({ prec: 1 }, ''); backGuard = true; } catch (e) { /* not allowed here */ }
}

function goBack() {
  backGuard = false;
  if (G.view === 'menu') { history.back(); return; }          // a leftover entry: really leave
  if (G.view === 'fight') toggleMenu();                        // never drops a fight by accident
  else {
    const button = G.view === 'result' ? $('btn-menu')
      : G.view === 'lobby' ? $('btn-lobby-back')
      : G.view === 'room' ? $('btn-leave-room')
      : document.querySelector(`#v-${G.view} [data-go]`);
    if (button) button.click();
  }
  guardBack();
}

function toggleSound(muted = !G.muted) {
  G.muted = muted;
  AudioSys.setMaster(muted ? 0 : 0.6);
  if (muted && window.speechSynthesis) speechSynthesis.cancel();
  $('btn-sound').textContent = muted ? '🔇' : '🔊';
  $('btn-sound').setAttribute('aria-pressed', String(muted));
  try { localStorage.setItem('prec-muted', muted ? '1' : ''); } catch (e) { /* private window: not remembered */ }
}

/* The announcer: the device's own Portuguese voice, silent with the sound off. */
const SPOKEN = { 'LUTA!': 'Lutem!', 'K.O.!': 'Nocaute!', 'PERFEITO!': 'Perfeito!', 'TEMPO!': 'Tempo!', 'EMPATE': 'Empate!' };
function narrate(text) {
  const voice = window.speechSynthesis;
  if (!voice || G.muted || !window.SpeechSynthesisUtterance) return;
  const line = new SpeechSynthesisUtterance(SPOKEN[text] || text);
  line.lang = 'pt-BR'; line.pitch = 0.6; line.rate = 1.05;
  const pt = voice.getVoices().find(v => /^pt[-_]BR/i.test(v.lang));
  if (pt) line.voice = pt;
  voice.cancel();
  voice.speak(line);
}

function ensureAudio() {
  AudioSys.init();
  AudioSys.resume();
  AudioSys.setMaster(G.muted ? 0 : 0.6);
  AudioSys.setMusic(0.25);
}

/* What the weapon makes of the two basic blows. */
const ARM_NOTE = {
  faca: 'o forte corta duas vezes', martelo: 'o forte desgasta a defesa', espada: 'o forte pega quem pula',
  lanca: 'longo; o forte avança', manopla: 'rápidas; o forte joga para o alto', arco: 'o forte atira uma flecha',
};
function armText(h) {
  const set = ARMS[weaponOf(h).key];
  return `Soco: ${set.light.label} · Forte: ${set.heavy.label} (${ARM_NOTE[weaponOf(h).key]})`;
}

function heroCard(h) {
  const s = h.stats;
  const bar = (v, lo, hi) => `<i style="width:${Math.round(clamp((v - lo) / (hi - lo), 0, 1) * 100)}%"></i>`;
  const sp = SPECIALS.find(x => x.key === h.special);
  const pa = PASSIVES.find(x => x.key === h.passive);
  const key = h.name + '|' + h.syn.hue;
  cardHeroes.set(key, h);
  return `<div class="card" style="--hue:${h.syn.hue}">
    <canvas class="portrait" width="300" height="220" data-hero="${esc(key)}"></canvas>
    <div class="card-head"><b>${esc(h.name)}</b><span class="rar r${h.rarity}">${RARITY_NAMES[h.rarity]}</span></div>
    <div class="stats">
      <div>Vida <span>${s.hp}</span>${bar(s.hp, 85, 135)}</div>
      <div>Velocidade <span>${s.spd}</span>${bar(s.spd, 2.4, 4.2)}</div>
      <div>Pulo <span>${s.jump}</span>${bar(s.jump, 9, 13.5)}</div>
      <div>Dano <span>×${s.dmg}</span>${bar(s.dmg, 0.8, 1.35)}</div>
      <div>Alcance <span>×${s.reach}</span>${bar(s.reach, 0.9, 1.3)}</div>
      <div>Peso <span>${s.weight}</span>${bar(s.weight, 0.8, 1.3)}</div>
      <div>Ataque <span>×${s.aspd}</span>${bar(s.aspd, 0.85, 1.25)}</div>
    </div>
    <div class="special"><b>✦ ${esc(sp.name)}</b> — ${esc(sp.desc)}</div>
    <div class="passive"><b>★ ${esc(pa.name)}</b> — ${esc(pa.desc)}</div>
    <div class="race"><b>${raceOf(h).icon} ${esc(raceOf(h).name)} ${esc(STYLE_PT[styleOf(h)])} · ${esc(synergyOf(h).name)}</b><br>${esc(synergyOf(h).desc)}</div>
    <div class="element">${elementOf(h).icon} Elemento ${elementOf(h).name}</div>
    <div class="weapon"><b>⚔ ${esc(weaponOf(h).name)}</b> — ${esc(weaponOf(h).bonus)}<br>${esc(armText(h))}</div>
    <div class="klass"><b>${esc(className(h))}</b> <i>${TYPE_PT[artOf(h).type]}</i><br>${esc(artOf(h).desc)}${artOf(h).cast ? ' <b>(U)</b>' : `<br><b>U: ${esc(powerName(h))}</b> — ${esc(weaponOf(h).act)}; ${esc(ELEMENT_FX[elementOf(h).key].text)}`}</div>
    <div class="syn"><span class="swatch"></span>Sinestesia: ${esc(synText(h))}</div>
  </div>`;
}

function renderPicker(id) {
  const box = $(id);
  box.innerHTML = '';
  if (!G.meta.roster.length) {
    box.innerHTML = '<p class="hint">Você não tem soldados. Recrute no Modo Fixo.</p>';
    return;
  }
  for (const h of G.meta.roster) {
    const d = document.createElement('div');
    d.className = 'pick' + (G.picked && G.picked.name === h.name ? ' sel' : '');
    d.innerHTML = heroCard(h);
    d.tabIndex = 0;                                   // reachable and pressable by keyboard
    d.setAttribute('role', 'button');
    d.setAttribute('aria-pressed', String(!!G.picked && G.picked.name === h.name));
    d.setAttribute('aria-label', `Escolher ${h.name}`);
    const choose = () => { G.picked = h; G.rememberSoldier(h.name); renderPicker(id); };
    d.addEventListener('click', choose);
    d.addEventListener('keydown', e => {
      if (e.code !== 'Enter' && e.code !== 'Space') return;
      e.preventDefault();
      choose();
      box.querySelector('.pick.sel').focus();
    });
    box.appendChild(d);
  }
  paintCards(box);
}

function renderFixed() {
  // nobody to fight with and no coins to recruit would be a dead end: a free soldier
  if (!G.meta.roster.length && !G.meta.candidate && G.meta.coins < ROLL_COST) {
    G.meta.coins = ROLL_COST;
    saveMeta();
  }
  $('coins').textContent = G.meta.coins;
  $('roster-count').textContent = G.meta.roster.length;
  if (G.picked && !G.meta.roster.some(h => h.name === G.picked.name)) G.picked = null;
  const r = $('roster');
  r.innerHTML = '';
  for (let i = 0; i < ROSTER_MAX; i++) {
    const h = G.meta.roster[i];
    const div = document.createElement('div');
    div.className = 'slot';
    const rec = h && G.meta.record[h.name];
    div.innerHTML = h ? `${heroCard(h)}${rec ? `<p class="record">🏆 ${rec[0]} ${rec[0] === 1 ? 'vitória' : 'vitórias'} · ${rec[1]} ${rec[1] === 1 ? 'derrota' : 'derrotas'}</p>` : ''}<button class="danger" data-del="${i}">Apagar soldado</button>` : '<div class="empty">Vaga livre</div>';
    r.appendChild(div);
  }
  const c = $('candidate');
  if (G.meta.candidate) {
    const full = G.meta.roster.length >= ROSTER_MAX;
    c.innerHTML = `${heroCard(G.meta.candidate)}
      <div class="row"><button id="btn-keep" ${full ? 'disabled' : ''}>Manter</button>
      <button id="btn-discard" class="ghost">Descartar</button></div>
      ${full ? '<p class="hint">Time cheio: apague um soldado para manter este.</p>' : ''}`;
  } else {
    c.innerHTML = `<p class="hint">Sorteie um soldado por ${ROLL_COST} moedas.</p>`;
  }
  paintCards(r);
  paintCards(c);
  $('btn-roll').disabled = !!G.meta.candidate || G.meta.coins < ROLL_COST;
  $('btn-setup-fixed').disabled = G.meta.roster.length === 0;
}

function renderSetup() {
  $('tower-best').textContent = G.meta.tower ? `· melhor: andar ${G.meta.tower}` : '';
  const fixed = G.setupMode === 'fixed';
  $('setup-title').textContent = fixed ? 'Modo Fixo — escolha seu soldado' : 'Modo Sorte — heróis sorteados a cada rodada';
  $('setup-roster').classList.toggle('hidden', !fixed);
  if (fixed) renderPicker('setup-roster');
  $('setup-msg').textContent = '';
}

/* ---------------- economy (Modo Fixo) ---------------- */

function rollCandidate() {
  if (G.meta.candidate || G.meta.coins < ROLL_COST) return;
  const rng = new Rng((Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0);
  const taken = { names: new Set(G.meta.usedNames), hues: G.meta.roster.map(h => h.syn.hue) };
  const h = makeHero(rng, taken);
  G.meta.coins -= ROLL_COST;
  G.meta.usedNames.push(h.name);
  G.meta.candidate = h;
  saveMeta();
  renderFixed();
}

function keepCandidate() {
  if (!G.meta.candidate || G.meta.roster.length >= ROSTER_MAX) return;
  G.meta.roster.push(G.meta.candidate);
  G.meta.candidate = null;
  saveMeta();
  renderFixed();
}

function discardCandidate() {
  G.meta.candidate = null;
  saveMeta();
  renderFixed();
}

function deleteSoldier(i) {
  const h = G.meta.roster[i];
  if (!h || !window.confirm(`Apagar ${h.name}? Essa ação não devolve moedas.`)) return;
  G.meta.roster.splice(i, 1);
  saveMeta();
  renderFixed();
}

/* ---------------- match setup ---------------- */

/* The tower: ten robots in a row, each sharper than the last. A floor pays like
   the difficulty it matches; losing ends the climb. */
const TOWER_FLOORS = 10;
const towerTier = floor => (floor <= 3 ? 'facil' : floor <= 7 ? 'normal' : 'dificil');
const towerSkill = floor => LEVELS.facil + (LEVELS.dificil - LEVELS.facil) * (floor - 1) / (TOWER_FLOORS - 1);

function startLocal(mode, seed, heroes) {
  G.netMode = false;
  G.localIdx = 0;
  G.net = null;
  const wins = G.hunt ? G.meta.hunt.wins : 0;
  G.level = G.hunt ? huntLevel(wins) : G.tower ? towerTier(G.tower) : document.querySelector('input[name=level]:checked').value;
  G.bot = new Bot(seed ^ 0x51ed, G.hunt ? huntSkill(wins) : G.tower ? towerSkill(G.tower) : LEVELS[G.level]);
  const same = heroes && heroes.map(sanitizeHero);      // untouched copies for a rematch
  G.rematch = () => startLocal(mode, (Math.random() * 4294967296) >>> 0, same);
  G.match = createMatch({ mode, seed, heroes });
  beginFight();
}

function startRobotMatch() {
  const seed = (Math.random() * 4294967296) >>> 0;
  let heroes = null;
  if (G.setupMode === 'fixed') {
    const me = sanitizeHero(G.picked);
    const taken = { names: new Set(G.meta.usedNames), hues: [me.syn.hue] };
    taken.names.add(me.name);
    const enemy = makeHero(new Rng(seed ^ 0x9e3779b9), taken);
    G.meta.usedNames.push(enemy.name);
    saveMeta();
    heroes = [me, enemy];
  }
  startLocal(G.setupMode, seed, heroes);
  if (G.tower) G.rematch = startRobotMatch;           // the next floor brings a new opponent
}

function beginFight() {
  G.match.training = !!G.training;                  // nobody is knocked out in training
  G.paused = false;
  G.acc = 0;
  G.press = 0;
  G.finishing = false;
  G.disconnected = false;
  G.overWinner = undefined;
  G.shake = 0;
  G.freeze = 0;
  G.slow = 0;
  G.impacts = [];
  G.calls = [];
  G.tally = [0, 1].map(() => ({ hits: 0, combo: 0, parries: 0, counters: 0, grabs: 0 }));
  G.fx = new ParticleSystem(700);
  show('fight');
  $('pause').classList.add('hidden');
  AudioSys.startMusic(G.match.seed % 6);
}

function onStartSetup() {
  ensureAudio();
  G.hunt = false;
  const opp = document.querySelector('input[name=opp]:checked').value;
  if (G.setupMode === 'fixed' && !G.picked) {
    $('setup-msg').textContent = 'Escolha um soldado primeiro.';
    return;
  }
  G.versus = opp === 'local';
  G.training = opp === 'train';
  G.tower = opp === 'tower' ? 1 : 0;
  $('btn-quit').textContent = G.training ? 'Sair do treino' : 'Desistir';
  if (opp !== 'code') startRobotMatch();
  else openLobby();
}

function openLobby() {
  closeNet();
  $('lobby-status').textContent = 'Crie uma sala ou digite as 5 letras do seu amigo.';
  $('room-code').textContent = '· · · · ·';
  $('btn-invite').classList.add('hidden');
  $('btn-update').classList.add('hidden');
  $('room-input').value = '';
  $('host-code').value = '';
  $('host-answer').value = '';
  $('guest-offer').value = '';
  $('guest-answer').value = '';
  $('lobby-roster-box').classList.toggle('hidden', G.setupMode !== 'fixed');
  if (G.setupMode === 'fixed') renderPicker('lobby-roster');
  $('v-lobby').classList.remove('invited');
  show('lobby');
}

/* An invite link (…?sala=ABCDE) opens straight on "join", with the letters filled in.
   Joining still takes a click: it shows your network address to the other side. */
function inviteLink(code) {
  return `${location.origin}${location.pathname}?sala=${code}`;
}

function openInvite() {
  const code = cleanRoom(new URLSearchParams(location.search).get('sala') || '');
  if (code.length !== 5) return;
  history.replaceState(null, '', location.pathname);     // a reload starts normally
  G.setupMode = 'random';                                 // the room's owner decides the mode
  G.versus = false;
  G.training = false;
  G.tower = 0;
  G.hunt = false;
  openLobby();
  $('v-lobby').classList.add('invited');                // "join" comes first
  $('room-input').value = code;
  $('btn-room-join').disabled = true;
  setLobbyStatus('Carregando o jogo…');
  SPRITES_READY.then(() => {
    $('btn-room-join').disabled = false;
    setLobbyStatus(`Convite para a sala ${code}: toque em ENTRAR.`);
  });
}

async function onInvite() {
  const link = inviteLink($('room-code').textContent);
  try {
    if (onTouch() && navigator.share) await navigator.share({ title: 'PREC // Duelo Procedural', url: link });
    else { await navigator.clipboard.writeText(link); setLobbyStatus('Convite copiado. Cole na conversa com seu amigo e espere ele entrar.'); }
  } catch (e) {
    setLobbyStatus(`Envie este endereço ao seu amigo: ${link}`);
  }
}

/* ---------------- online play ---------------- */

function setLobbyStatus(text) { $('lobby-status').textContent = text; }

function closeNet() {
  ROOM = null;
  if (G.net) G.net.close();
  G.net = null;
  G.role = null;
  G.started = false;
  G.netMode = false;
}

function wireNet(peer) {
  peer.onOpen = () => {
    setLobbyStatus('Conectado! Iniciando partida…');
    sayHello();
  };
  peer.onMessage = onNetMessage;
  peer.onClose = onNetClosed;
}

/* 5-letter rooms (room.js); the long codes below stay as a fallback. */
/* The two found each other but no path opened: say what this side can see. */
async function explainBlocked(peer) {
  if (G.net !== peer) return;
  setLobbyStatus('Os dois se acharam, mas a ligação entre eles foi bloqueada. Testando a sua rede…');
  const result = await testNetwork();
  if (G.net === peer) setLobbyStatus(`A ligação entre os dois aparelhos foi bloqueada. ${result}`);
}

async function onRoomCreate() {
  ensureAudio();
  closeNet();
  const peer = G.net = new RoomPeer();
  G.role = 'host';
  $('btn-invite').classList.add('hidden');
  wireNet(peer);
  setLobbyStatus('Criando sala…');
  peer.onKnock = () => setLobbyStatus('Seu amigo entrou. Ligando os dois aparelhos…');
  peer.onBlocked = () => explainBlocked(peer);
  $('room-code').textContent = '· · · · ·';
  try {
    const code = await peer.create();
    if (G.net !== peer) { peer.close(); return; }          // left the lobby meanwhile
    $('room-code').textContent = code;
    $('btn-invite').classList.toggle('hidden', !/^https?:$/.test(location.protocol));
    setLobbyStatus('Sala criada. Fale o código e espere o seu amigo…');
  } catch (e) {
    if (G.net === peer) setLobbyStatus('Não consegui falar com o servidor de salas. Tente de novo ou use o código longo abaixo.');
  }
}

async function onRoomJoin() {
  ensureAudio();
  const code = cleanRoom($('room-input').value);
  if (code.length !== 5) { setLobbyStatus('O código tem 5 letras.'); return; }
  closeNet();
  const peer = G.net = new RoomPeer();
  G.role = 'guest';
  wireNet(peer);
  setLobbyStatus('Procurando a sala…');
  peer.onBlocked = () => explainBlocked(peer);
  const say = text => { if (G.net === peer) setLobbyStatus(text); };
  try {
    await peer.join(code, () => say('Sala não encontrada. Confira as 5 letras.'));
  } catch (e) {
    say('Não consegui falar com o servidor de salas. Tente de novo ou use o código longo abaixo.');
  }
}

async function onHost() {
  ensureAudio();
  closeNet();
  G.net = new Peer();
  G.role = 'host';
  wireNet(G.net);
  setLobbyStatus('Gerando código…');
  try {
    $('host-code').value = await G.net.host();
    setLobbyStatus('Envie seu código ao amigo. Quando ele devolver a resposta, cole abaixo e conecte.');
  } catch (e) {
    setLobbyStatus('Não foi possível criar o código: ' + e.message);
  }
}

async function onHostConnect() {
  if (!G.net || G.role !== 'host') { setLobbyStatus('Gere seu código primeiro.'); return; }
  try {
    const peer = G.net;
    await peer.acceptAnswer($('host-answer').value);
    setLobbyStatus('Conectando…');
    setTimeout(() => { if (G.net === peer && !G.started && !(peer.dc && peer.dc.readyState === 'open')) explainBlocked(peer); }, 20000);
  } catch (e) {
    setLobbyStatus('Resposta inválida. Confira se copiou o código inteiro.');
  }
}

async function onGuestJoin() {
  ensureAudio();
  closeNet();
  G.net = new Peer();
  G.role = 'guest';
  wireNet(G.net);
  setLobbyStatus('Gerando resposta…');
  try {
    $('guest-answer').value = await G.net.join($('guest-offer').value);
    setLobbyStatus('Envie esta resposta ao anfitrião. Conectando…');
  } catch (e) {
    setLobbyStatus('Código de oferta inválido.');
  }
}

function beginNetMatch(localIdx, mode, seed, heroes) {
  let clean = null;
  if (mode === 'fixed') {
    clean = (heroes || []).map(sanitizeHero);
    if (clean.length !== 2 || !clean[0] || !clean[1]) {
      setLobbyStatus('Dados de partida inválidos.');
      closeNet();
      return;
    }
  }
  G.netMode = true;
  G.hunt = false;
  G.training = false;
  $('btn-quit').textContent = 'Desistir';
  G.versus = false;
  G.localIdx = localIdx;
  G.bot = null;
  G.ls = new Lockstep();
  G.waiting = false;
  G.stallAt = 0;
  G.delay = DELAY_MIN;
  G.smooth = 0;
  G.lastRecv = Date.now();
  G.match = createMatch({ mode, seed: seed >>> 0, heroes: clean });
  beginFight();
}

function onNetMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  G.lastRecv = Date.now();
  if (msg.t === 'full' && !ROOM) {
    closeNet();
    setLobbyStatus('Essa sala já está cheia: duas pessoas já entraram. Criem outra para jogar.');
    return;
  }
  if (msg.t === 'hello' && !ROOM) {
    if (msg.v !== GAME_VERSION) {
      G.net.send({ t: 'abort', reason: 'version', v: GAME_VERSION });
      G.net.onClose = null;                      // keep this message on screen
      setTimeout(closeNet, 500);                 // let the message leave first
      versionClash(msg.v);
      return;
    }
    openRoom(msg);
  } else if (msg.t === 'start' && G.role === 'guest') {
    startRoomMatch(1, msg.mode, msg.seed, msg.heroes, msg.n);
  } else if (msg.t === 'pick' || msg.t === 'ready' || msg.t === 'leave') {
    roomMessage(msg);
  } else if (msg.t === 'in' && G.netMode && G.match && ROOM && msg.n === ROOM.games) {
    const f = Number(msg.f), b = Number(msg.b);
    // ignore frames far outside the window we can use (bounds memory)
    if (Number.isInteger(f) && Number.isInteger(b) && f >= G.match.frame && f < G.match.frame + 600) {
      G.ls.put(1 - G.localIdx, f, b);
    }
  } else if (msg.t === 'quit' && G.netMode && ROOM && msg.n === ROOM.games) {
    forfeit(1 - G.localIdx);
  } else if (msg.t === 'abort' && msg.reason === 'version') {
    closeNet();
    versionClash(msg.v);
  } else if (msg.t === 'abort') {
    setLobbyStatus(String(msg.reason || 'Partida cancelada.'));
    closeNet();
    if (G.view === 'fight') showResult('Partida cancelada', msg.reason, 0);
  }
}

/* Different versions cannot play together. Say which side is behind and give it
   a button: a phone has no Ctrl + F5, and the old page may sit in the cache. */
function versionClash(theirs) {
  const behind = Number(GAME_VERSION) < Number(theirs);
  setLobbyStatus(behind
    ? 'O seu jogo está desatualizado. Toque em "Atualizar agora" e entrem de novo numa sala nova.'
    : 'O jogo do seu amigo está desatualizado. Peça para ele atualizar a página e criem uma sala nova.');
  $('btn-update').classList.toggle('hidden', !behind);
}

/* A new address skips the cached page, and with it the old scripts. */
function updateGame() {
  location.replace(`${location.pathname}?u=${Date.now()}`);
}

function onNetClosed() {
  if (ROOM && G.view === 'room') { leftRoom('A conexão com o seu amigo caiu.'); return; }
  if (G.view === 'fight' && G.netMode && G.match && !G.match.over) {
    G.disconnected = true;
    G.finishing = true;
    finishMatch();
  } else if (G.view === 'lobby') {
    G.netMode = false;
    // long codes: a connection that dies before the match starts was blocked on the way
    if (G.net && !G.started && G.net instanceof Peer) explainBlocked(G.net);
    else setLobbyStatus('Conexão encerrada.');
  }
}

/* One lockstep step: produce local inputs ahead, then simulate frame f
   once both players' inputs for f are known. */
function netStep() {
  const m = G.match, ls = G.ls, f = m.frame;
  while (ls.produced < f + G.delay) {
    ls.produced++;
    const bits = takeInput();
    ls.put(G.localIdx, ls.produced, bits);
    G.net.send({ t: 'in', n: ROOM.games, f: ls.produced, b: bits });
  }
  if (!ls.has(0, f) || !ls.has(1, f)) return false;
  stepMatch(m, [ls.get(0, f), ls.get(1, f)]);
  ls.drop(f);
  return true;
}

/* ---------------- input ---------------- */

function sampleEdges() {
  const maps = G.versus ? [KEYMAP_P1, KEYMAP_P2] : [KEYMAP];
  G.press = G.press || 0;
  G.press2 = G.press2 || 0;
  maps.forEach((map, side) => {
    let taps = 0;
    for (const [bit, codes] of map) if (codes.some(c => INPUT.pressed[c])) taps |= bit;
    if (side) G.press2 |= taps; else G.press |= taps;
  });
  // one gamepad each when two play; otherwise any gamepad drives the player
  G.padBits = gamepadBits(G.versus ? 0 : undefined);
  G.padBits2 = G.versus ? gamepadBits(1) : 0;
  G.press |= G.padBits;
  G.press2 |= G.padBits2;
}

/* Held buttons plus taps since the last step (so quick taps are never lost). */
function takeInput(side = 0) {
  const map = G.versus ? (side ? KEYMAP_P2 : KEYMAP_P1) : KEYMAP;
  let down = (side ? G.padBits2 : G.padBits) || 0;
  for (const [bit, codes] of map) if (codes.some(c => INPUT.down[c])) down |= bit;
  const bits = down | (side ? G.press2 : G.press);
  if (side) G.press2 = 0; else G.press = 0;
  return bits;
}

/* Training: no clock, nobody falls, and both heal a little after a pause in the action. */
function keepTraining(m) {
  if (m.phase !== 'fight') return;
  m.timer = ROUND_FRAMES;
  // only damage counts: regeneration moves the bar every frame and would never let it rest
  if (m.fighters.some((f, i) => f.hp < G.trainHp?.[i])) G.trainQuiet = 0;
  const rest = (G.trainQuiet = (G.trainQuiet || 0) + 1) > 120;
  for (const f of m.fighters) {
    if (rest) f.hp = f.maxHp;
    else if (f.hp < f.maxHp * 0.15) f.hp = f.maxHp * 0.15;
  }
  G.trainHp = m.fighters.map(f => f.hp);
  const me = m.fighters[G.localIdx];             // the fury refills, to practise the technique
  if (rest && hasSuper(me.hero) && !m.projs.some(p => p.sup)) me.fury = FURY_MAX;
}

/* A rising sound the moment a fury bar fills: brighter for you, deeper for the rival. */
function cueFury(m) {
  G.ready = G.ready || [false, false];
  m.fighters.forEach((f, i) => {
    const ready = m.phase === 'fight' && superReady(f);
    if (ready && !G.ready[i]) {
      const base = i === G.localIdx ? 440 : 220;
      AudioSys.tone(base, 0.18, { type: 'sawtooth', vol: 0.1, slide: base });
      AudioSys.tone(base * 2, 0.3, { type: 'triangle', vol: 0.16, slide: base, delay: 0.12 });
    }
    G.ready[i] = ready;
  });
}

/* Training only: the next of the six characters, to try each technique. */
function swapFighter() {
  const m = G.match;
  if (!G.training || !m || m.phase !== 'fight' || G.paused) return;
  const i = G.localIdx, old = m.fighters[i], styles = Object.keys(TECHNIQUES);
  const next = styles[(styles.indexOf(styleOf(old.hero)) + 1) % styles.length];
  const rng = new Rng((Math.random() * 1e9) >>> 0);
  let hero;
  do hero = makeHero(rng, { names: new Set(), hues: [] }); while (styleOf(hero) !== next);
  const f = newFighter(hero, old.x, old.facing);
  Object.assign(f, { match: m, side: i, fury: FURY_MAX });
  m.fighters[i] = f;
  m.heroes[i] = hero;
  m.projs = m.projs.filter(p => p.owner !== i);
  if (synergyOf(hero).start) synergyOf(hero).start(m, i);
  G.trainHp = null;
  announce(superName(hero), 1.4);
}

/* ---------------- effects ---------------- */

function announce(text, dur) {
  narrate(text);
  const el = $('announce');
  el.textContent = text;
  el.classList.toggle('long', text.length > 14);     // a technique's name has to fit the stage
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(announce.t);
  announce.t = setTimeout(() => el.classList.remove('show'), dur * 1000);
}

function noteFreq(syn, idx) {
  const sc = SCALES[syn.scale];
  const deg = sc[((idx % sc.length) + sc.length) % sc.length];
  return syn.root * Math.pow(2, deg / 12);
}

function sound(syn, idx, dur, vol) {
  AudioSys.tone(noteFreq(syn, idx), dur, { type: syn.wave, vol, slide: -40 });
}

/* The phone or the gamepad shakes when you are the one hit. */
function rumble(ms) {
  if (onTouch() && navigator.vibrate) navigator.vibrate(ms);
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
  for (const g of pads) {
    if (g && g.vibrationActuator) g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: 0.6, weakMagnitude: 0.4 }).catch(() => {});
  }
}

/* People who ask their system for less motion get a still camera. */
const calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

/* A ring of steel for a parry, a sharp rise for a counter, a heavy thud for a grab. */
function callSound(text) {
  if (text === 'APAROU!') {
    AudioSys.tone(1568, 0.35, { type: 'triangle', vol: 0.22 });
    AudioSys.tone(2349, 0.3, { type: 'sine', vol: 0.14, delay: 0.03 });
  } else if (text === 'CONTRA!') {
    AudioSys.tone(330, 0.14, { type: 'square', vol: 0.12, slide: 500 });
  } else {
    AudioSys.tone(130, 0.22, { type: 'sine', vol: 0.4, slide: -80 });
    AudioSys.tone(90, 0.18, { type: 'sawtooth', vol: 0.12, slide: -40, delay: 0.06 });
  }
}

/* A few small sparks in the hero's colour; the flash itself is in render.js. */
function burst(x, y, syn, n) {
  G.fx.sparks(x, y, `hsl(${syn.hue},100%,70%)`, Math.ceil(n * 0.6), 300, { grav: 700 });
}

function onEvent(ev) {
  switch (ev.type) {
    case 'intro':
      showHeroIntro(ev.round);
      break;
    case 'fight':
      $('intro').classList.add('hidden');
      announce('LUTA!', 0.7);
      break;
    case 'hit':
      if (!G.versus && ev.by !== G.localIdx) rumble(ev.big ? 60 : 25);
      G.tally[ev.by].hits++;
      G.tally[ev.by].combo = Math.max(G.tally[ev.by].combo, ev.combo);
      if (G.training) {                                       // what the string is worth so far
        G.comboDmg = ev.combo > 1 ? G.comboDmg + ev.dmg : ev.dmg;
        G.calls = G.calls.filter(c => !c.damage);
        G.calls.push({ damage: true, text: `${Math.round(G.comboDmg)} DE DANO`, x: ev.x, y: ev.y - 90, at: performance.now() });
      }
      G.impacts.push({ x: ev.x, y: ev.y, hue: ev.syn.hue, big: ev.big, t: 0 });
      burst(ev.x, ev.y, ev.syn, ev.big ? 22 : 10);
      sound(ev.syn, ev.big ? 0 : 2, ev.big ? 0.22 : 0.12, ev.big ? 0.28 : 0.18);
      G.shake = Math.max(G.shake, ev.big ? 9 : 4);
      if (ev.big) G.freeze = Math.max(G.freeze, 70);
      break;
    case 'block':
      G.impacts.push({ x: ev.x, y: ev.y, hue: 210, big: false, t: 0 });
      burst(ev.x, ev.y, ev.syn, 6);
      AudioSys.block();
      break;
    case 'super':
      G.freeze = Math.max(G.freeze, 500);
      G.shake = Math.max(G.shake, 6);
      callSound('CONTRA!');
      announce(ev.name, 1.2);
      burst(ev.x, ev.y, ev.syn, 30);
      break;
    case 'call':
      G.freeze = Math.max(G.freeze, 110);
      callSound(ev.text);
      if (ev.text === 'APAROU!') G.tally[ev.by].parries++;
      else if (ev.text === 'AGARRÃO!') G.tally[ev.by].grabs++;
      else G.tally[ev.by].counters++;
      G.calls.push({ text: ev.text, x: ev.x, y: ev.y, at: performance.now() });
      break;
    case 'fx':
      G.impacts.push({ kind: ev.kind, el: ev.el, x: ev.x, y: ev.y, x2: ev.x2, t: 0 });
      G.shake = Math.max(G.shake, 3);
      sound(G.match.fighters[0].hero.syn, 4, 0.08, 0.2);
      break;
    case 'cast':
      burst(ev.x, ev.y, ev.syn, 14);
      [0, 2, 4].forEach((k, i) => AudioSys.tone(noteFreq(ev.syn, k), 0.5, { type: ev.syn.wave, vol: 0.12, delay: i * 0.04 }));
      break;
    case 'roundEnd':
      if (ev.reason === 'ko') { AudioSys.explosion(); G.shake = 14; G.slow = 900; rumble(160);
        const win = G.match.fighters[ev.winner];             // won without a scratch
        announce(ev.fatal ? 'FÚRIA FATAL!' : win && win.hp >= win.maxHp ? 'PERFEITO!' : 'K.O.!', 1.6);
        if (ev.fatal) {                                      // the technique finished it: longer and brighter
          const lost = G.match.fighters[1 - ev.winner];
          G.shake = 22; G.slow = 1700;
          for (const up of [40, 90, 140]) burst(lost.x, lost.y - up, win.hero.syn, 26);
        }
      }
      else announce(ev.winner < 0 ? 'EMPATE' : 'TEMPO!', 1.4);
      break;
    case 'match':
      G.overWinner = ev.winner;
      break;
    default:
      break;
  }
}

function consumeEvents() {
  const m = G.match;
  if (!m) return;
  for (const ev of m.events) onEvent(ev);
  m.events.length = 0;
}

/* ---------------- finish ---------------- */

function finishMatch() {
  const m = G.match;
  AudioSys.stopMusic();
  const winner = m ? m.winner : null;
  const scores = m ? m.scores : [0, 0];
  let title, reward = 0;
  if (G.disconnected) {
    title = 'Conexão perdida';
    showResult(title, 'A partida foi interrompida. Nenhuma recompensa foi gerada.', 0);
    closeNet();
    return;
  }
  $('btn-rematch').textContent = 'REVANCHE';
  if (G.versus) {                              // a friendly: no coins, no record
    showResult(winner < 0 ? 'EMPATE' : `JOGADOR ${winner + 1} VENCEU`, `Rounds: ${scores[0]} × ${scores[1]}`, 0, 'Partida entre amigos não gera moedas.');
    return;
  }
  G.meta.stats.matches++;
  if (winner === G.localIdx) { title = 'VITÓRIA'; G.meta.stats.wins++; }
  else if (winner < 0) title = 'EMPATE';
  else { title = 'DERROTA'; G.meta.stats.losses++; }
  if (G.hunt && !G.netMode) { saveMeta(); finishHunt(winner, scores); closeNet(); return; }
  if (m && m.mode === 'fixed') reward = winner === G.localIdx ? Math.round(WIN_REWARD * (G.netMode ? 1 : LEVEL_REWARD[G.level])) : LOSS_REWARD;
  G.meta.coins += reward;
  if (winner >= 0) countRecord(m, winner === G.localIdx);
  const floor = G.netMode ? 0 : G.tower;
  const streak = G.netMode || floor ? null : countStreak(winner === G.localIdx, winner >= 0 && winner !== G.localIdx);
  let climb = '', again = 'REVANCHE';
  if (floor) {                                   // a draw repeats the floor
    if (winner === G.localIdx) {
      G.meta.tower = Math.max(G.meta.tower, floor);
      if (floor === TOWER_FLOORS) { title = 'TORRE CONQUISTADA'; G.tower = 1; again = 'SUBIR DE NOVO'; }
      else { title = `ANDAR ${floor} VENCIDO`; G.tower = floor + 1; again = `ANDAR ${floor + 1}`; }
    } else if (winner < 0) again = `REPETIR ANDAR ${floor}`;
    else { G.tower = 1; again = 'RECOMEÇAR A TORRE'; }
    climb = ` · Torre: andar ${floor}/${TOWER_FLOORS} (melhor ${G.meta.tower})`;
  }
  $('btn-rematch').textContent = again;
  saveMeta();
  const mine = scores[G.localIdx], theirs = scores[1 - G.localIdx];
  const rewardText = m && m.mode === 'fixed'
    ? `+${reward} moedas`
    : 'Modo Sorte não gera moedas.';
  if (G.netMode && ROOM) { backToRoom(winner, scores); if (m.mode === 'fixed') $('room-last').textContent = ROOM.last += ` · +${reward} moedas`; return; }
  const streakText = streak ? ` · Vitórias seguidas no ${{ facil: 'fácil', normal: 'normal', dificil: 'difícil' }[G.level]}: ${streak[0]} (recorde ${streak[1]})` : '';
  showResult(title, `Rounds: ${mine} × ${theirs}`, reward, rewardText + streakText + climb);
  closeNet();
}

/* The soldier's own wins and losses (Modo Fixo). */
function countRecord(m, won) {
  const name = m && m.mode === 'fixed' && m.fighters[G.localIdx].hero.name;
  if (!name || !G.meta.roster.some(h => h.name === name)) return;
  const rec = G.meta.record[name] || (G.meta.record[name] = [0, 0]);
  rec[won ? 0 : 1]++;
}

/* Winning streak against the robot, one per difficulty. A draw keeps it. */
function countStreak(won, lost) {
  const s = G.meta.streak[G.level] || (G.meta.streak[G.level] = [0, 0]);
  if (won) s[1] = Math.max(s[1], ++s[0]);
  else if (lost) s[0] = 0;
  return s;
}

/* What happened in the fight, for the result screen. */
function fightSummary() {
  const line = t => `${t.hits} golpes · maior combo ${t.combo} · ${t.counters} contra-golpes · ${t.parries} aparos · ${t.grabs} agarrões`;
  if (G.versus) return `Jogador 1: ${line(G.tally[0])}\nJogador 2: ${line(G.tally[1])}`;
  return `Você: ${line(G.tally[G.localIdx])}`;
}

function showResult(title, text, reward, rewardText) {
  const played = !G.disconnected && !!G.tally && !!G.match;
  $('result-stats').textContent = played ? fightSummary() : '';
  $('btn-rematch').classList.toggle('hidden', !played || G.netMode || !G.rematch);
  const hero = played && G.match.winner >= 0 ? G.match.fighters[G.match.winner].hero : null;
  $('result-winner').classList.toggle('hidden', !hero);
  if (hero) {
    paintPortrait($('result-winner').querySelector('canvas'), hero);
    $('result-winner').querySelector('figcaption').textContent = hero.name;
  }
  $('result-title').textContent = title;
  $('result-score').textContent = text;
  $('result-reward').textContent = rewardText || (reward ? `+${reward} moedas` : '');
  show('result');
}

function checkOver() {
  if (G.overWinner === undefined || G.finishing) return;
  G.finishing = true;
  setTimeout(() => {
    if (G.view === 'fight') finishMatch();
  }, 1800);
}

/* ---------------- main loop ---------------- */

/* Between fights, Start on the gamepad presses the obvious button: ready or rematch. */
let menuStart = true;                               // a Start still held from the fight does not count
function padMenu() {
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
  const start = pads.some(g => g && g.connected && g.buttons[9] && g.buttons[9].pressed);
  if (start && !menuStart) {
    const button = G.view === 'room' ? $('btn-ready') : G.view === 'result' ? $('btn-rematch') : null;
    if (button && !button.disabled && !button.classList.contains('hidden')) button.click();
  }
  menuStart = start;
  padStart = start;                                 // the same press must not pause the next fight
}

function frame(now) {
  requestAnimationFrame(frame);
  if (G.view === 'fight') menuStart = true; else padMenu();
  pump(now);
}

/* Browsers stop animation frames in a hidden or minimised tab. Online, that
   would stall the other player too, so a worker's clock (which is not slowed
   down) keeps the match going until the tab is back. */
function keepAliveWhenHidden() {
  try {
    const code = 'setInterval(() => postMessage(0), 16)';
    const clock = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    clock.onmessage = () => { if (document.hidden && G.netMode && G.view === 'fight') pump(performance.now()); };
  } catch (e) { /* no workers: the match simply pauses while hidden */ }
}

function pump(now) {
  const dt = Math.min(100, now - (G.last || now));
  G.last = now;
  if (G.view === 'menu' && G.menuHeroes) drawMenuArt($('menu-art'), G.menuHeroes, now / 1000);
  if (G.view !== 'fight' || !G.match) return;

  sampleEdges();
  const m = G.match;
  if (!G.paused && !m.over) {
    // weight of a blow: a very short freeze on heavy hits, slow motion on a knockout
    let step = dt;
    if (!G.netMode && G.freeze > 0) { G.freeze -= dt; step = 0; }
    else if (!G.netMode && G.slow > 0) { G.slow -= dt; step = dt * 0.35; }
    G.acc += step;
    let guard = 0;
    while (G.acc >= STEP_MS && !m.over && guard++ < 6) {
      if (G.netMode) {
        if (!netStep()) {
          if (!G.stallAt) {                      // a new stall: buffer a bit more
            G.stallAt = now;
            G.delay = Math.min(DELAY_MAX, G.delay + 1);
            G.smooth = 0;
          }
          G.waiting = now - G.stallAt > WAIT_NOTICE_MS;
          G.acc = Math.min(G.acc, STEP_MS * 8);  // keep the lost time, to catch up
          if (Date.now() - G.lastRecv > STALL_LIMIT_MS) { onNetClosed(); return; }
          break;
        }
        G.waiting = false;
        G.stallAt = 0;
        if (++G.smooth > 900) { G.smooth = 0; G.delay = Math.max(DELAY_MIN, G.delay - 1); }
      } else {
        const b0 = takeInput();
        // during the presentation the robot is always ready: the player decides
        const b1 = G.versus ? takeInput(1) : m.phase === 'intro' ? BTN.LP : G.training ? 0 : G.bot.decide(m.fighters[1], m.fighters[0]);
        stepMatch(m, [b0, b1]);
        if (G.training) keepTraining(m);
      }
      G.acc -= STEP_MS;
    }
  }
  G.fx.update(dt / 1000);
  consumeEvents();
  tickHeroIntro();
  drawFrame(now);
  INPUT.endFrame();
  checkOver();
}

function drawFrame(now) {
  const ctx = G.ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (calm.matches) G.shake = 0;
  document.body.classList.toggle('training', !!G.training && G.match.phase === 'fight');
  cueFury(G.match);
  document.body.classList.toggle('fury', superReady(G.match.fighters[G.localIdx]));
  drawFight(ctx, G, now / 1000);
  if (G.shake > 0.3) G.shake *= 0.85; else G.shake = 0;
  G.calls = G.calls.filter(c => now - c.at < 800);           // "APAROU!", "CONTRA!"
  for (const c of G.calls) {
    ctx.font = '900 italic 30px Impact, "Arial Narrow Bold", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(10,0,10,0.85)';
    // the fight is drawn through the camera and this text is not: follow the same view
    const x = clamp(STAGE_W / 2 + (c.x - camera.x) * camera.zoom, 110, STAGE_W - 110);
    const y = Math.max(150, GROUND_SCREEN_Y + (c.y - 45 - GROUND) * camera.zoom) - (now - c.at) / 25;
    ctx.strokeText(c.text, x, y);
    ctx.fillStyle = c.text === 'APAROU!' ? '#7fe0ff' : '#ffcf3a';
    ctx.fillText(c.text, x, y);
  }
  if (G.waiting) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Aguardando o adversário…', STAGE_W / 2, STAGE_H / 2);
  }
}

/* Portraits are painted after the card HTML is in the document. */
function paintCards(root) {
  root.querySelectorAll('canvas[data-hero]').forEach(c => {
    const h = cardHeroes.get(c.dataset.hero);
    if (h) paintPortrait(c, h);
  });
}

function newMenuHeroes() {
  const rng = new Rng((Math.random() * 4294967296) >>> 0);
  const taken = { names: new Set(), hues: [] };
  const a = makeHero(rng, taken);
  taken.hues.push(a.syn.hue);
  let b = makeHero(rng, taken);
  for (let i = 0; i < 20 && looksOf(b).style === looksOf(a).style; i++) b = makeHero(rng, taken);
  G.menuHeroes = [a, b];
}

const onTouch = () => document.body.classList.contains('touch');

/* The commands that are not one key each, for the pause screen. */
function moveList() {
  const guard = onTouch() ? 'Bloqueio' : G.versus ? 'I (J2: 0)' : 'I', jab = onTouch() ? 'Soco' : G.versus ? 'J (J2: 1)' : 'J';
  return `<div class="moves">
    <p><i>Agarrar</i> segure ${guard} e aperte ${jab} — passa pela defesa</p>
    <p><i>Aparar</i> levante a guarda bem na hora do golpe</p>
    <p><i>Escapar</i> agache de golpes altos e projéteis; pule os golpes do chão</p>
    <p><i>Não repita</i> o mesmo golpe enfraquece; errar deixa você aberto</p>
  </div>`;
}

/* What a fighter can do, for the pause screen (luck mode has no other card). */
function heroSheet(h, who) {
  const sp = SPECIALS.find(s => s.key === h.special), pa = PASSIVES.find(p => p.key === h.passive);
  const art = artOf(h), w = weaponOf(h), syn = synergyOf(h);
  const two = who === 'Jogador 2';                  // the second player has other keys
  const [kSp, kWp, kHit] = two ? ['3', '5', '1 / 2'] : ['L', 'U', onTouch() ? 'Soco / Forte' : 'J / K'];
  const power = art.type === 'especial' ? art.desc : `${art.desc} Tecla ${kWp}: ${powerName(h)}.`;
  return `<div style="--hue:${h.syn.hue}">
    <b>${who ? who + ' · ' : ''}${esc(h.name)}</b>
    <p><i>${kSp} · ${esc(sp.name)}</i> ${esc(sp.desc)}</p>
    <p><i>${kWp} · ${esc(art.cls)}</i> ${esc(power)}</p>
    <p><i>${raceOf(h).icon} ${esc(raceOf(h).name)} · ${esc(syn.name)}</i> ${esc(syn.desc)}</p>
    <p><i>Passiva · ${esc(pa.name)}</i> ${esc(pa.desc)}</p>
    ${hasSuper(h) ? `<p><i>Fúria (${onTouch() && !two ? 'botão FÚRIA' : `${kSp} + ${kWp}`}) · ${esc(superName(h))}</i> ${esc(techOf(h).does)}: ${esc(SHADOW_ARMS[w.key].text)}; ${esc(SHADOW_RACE[raceOf(h).key])}.</p>` : ''}
    <p><i>Arma · ${esc(w.name)}</i> ${esc(w.bonus)}</p>
    <p><i>${kHit}</i> ${esc(armText(h))}</p>
  </div>`;
}

/* Before each round: who you are and what you can do, while the clock runs down. */
function showHeroIntro(round) {
  const [me, foe] = [G.match.fighters[G.localIdx].hero, G.match.fighters[1 - G.localIdx].hero];
  const sc = G.match.scores;                               // one win away for both
  $('intro-round').textContent = sc[0] === ROUNDS_TO_WIN - 1 && sc[1] === ROUNDS_TO_WIN - 1 ? 'ROUND FINAL' : `ROUND ${round}`;
  if (G.tower && !G.netMode) $('intro-round').textContent += ` · ANDAR ${G.tower}`;
  narrate($('intro-round').textContent.startsWith('ROUND FINAL') ? 'Round final' : `Round ${round}`);
  $('intro').classList.toggle('duo', !!G.versus);           // two players: show both
  $('intro-hero').innerHTML = G.versus ? heroSheet(me, 'Jogador 1') + heroSheet(foe, 'Jogador 2') : heroSheet(me, 'Você');
  $('intro-foe').textContent = G.versus ? 'J1: WASD e J K L U I · J2: setas e teclado numérico (ou , . ;)'
    : `Contra ${foe.name} · ${className(foe)} · ${synergyOf(foe).name}`;
  $('intro').classList.remove('hidden');
  paintPortrait($('intro-art'), me);
}

function tickHeroIntro() {
  const m = G.match, on = m.phase === 'intro';
  $('intro').classList.toggle('hidden', !on);
  if (!on) return;
  const left = INTRO_FRAMES - m.t;
  const who = G.versus ? ['J1', 'J2'] : [G.localIdx === 0 ? 'você' : 'amigo', G.localIdx === 1 ? 'você' : 'amigo'];
  const done = m.ready.map((r, i) => (r ? `${who[i]} ✓` : '')).filter(Boolean);
  const alone = !G.netMode && !G.versus;
  const ask = onTouch() ? (alone ? 'Toque aqui para começar já' : 'Toque aqui quando estiver pronto')
    : alone ? 'Aperte soco (J) para começar já' : `Soco (J${G.versus ? ' e 1' : ''}) quando estiver pronto`;
  $('intro-skip').textContent = ask + (!alone && done.length ? ' · ' + done.join(' · ') : '');
  $('intro-bar').style.width = `${left / INTRO_FRAMES * 100}%`;
  $('intro-count').textContent = Math.ceil(left / 60);
}

/* ---------------- wiring ---------------- */

/* The last choices are kept for next time: opponent, difficulty and soldier. */
function rememberChoices() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('prec-choices')) || {}; } catch (e) { /* none yet */ }
  const keep = () => { try { localStorage.setItem('prec-choices', JSON.stringify(saved)); } catch (e) { /* not remembered */ } };
  for (const name of ['opp', 'level']) {
    for (const radio of document.querySelectorAll(`input[name=${name}]`)) {
      if (radio.value === saved[name]) radio.checked = true;
      radio.addEventListener('change', () => { saved[name] = radio.value; keep(); });
    }
  }
  G.picked = G.meta.roster.find(h => h.name === saved.soldier) || null;
  G.rememberSoldier = name => { saved.soldier = name; keep(); };
}

/* Against the robot this pauses. Online the fight goes on behind the menu. */
function toggleMenu() {
  const open = $('pause').classList.contains('hidden');
  G.paused = open && !G.netMode;
  if (open) {
    $('pause-title').textContent = G.netMode ? 'MENU · a luta continua' : 'PAUSA';
    $('btn-quit').textContent = G.netMode ? 'Desistir e voltar à sala' : G.training ? 'Sair do treino' : 'Desistir';
    $('pause-info').innerHTML = G.match.fighters.map((f, i) => heroSheet(f.hero, G.versus ? `Jogador ${i + 1}` : i === G.localIdx ? 'Você' : '')).join('') + moveList();
  }
  $('pause').classList.toggle('hidden', !open);
}

/* Giving up online: the other side wins and both go back to the room. */
function forfeit(loser) {
  if (!ROOM || !G.match || G.finishing) return;
  G.finishing = true;                              // the match's own ending no longer counts
  AudioSys.stopMusic();
  const scores = [0, 0];
  scores[1 - loser] = ROUNDS_TO_WIN;
  $('pause').classList.add('hidden');
  // it counts in the record, but pays no coins: quitting in a row must not print money
  const won = loser !== G.localIdx;
  G.meta.stats.matches++;
  G.meta.stats[won ? 'wins' : 'losses']++;
  countRecord(G.match, won);
  saveMeta();
  backToRoom(1 - loser, scores);
  $('room-last').textContent = ROOM.last += loser === G.localIdx ? ' · você desistiu' : ' · seu amigo desistiu';
}

function bindUI() {
  window.addEventListener('popstate', goBack);
  document.addEventListener('visibilitychange', keepScreenOn);
  // no music from a game that is not on screen
  document.addEventListener('visibilitychange', () => { if (document.hidden) { AudioSys.suspend(); if (window.speechSynthesis) speechSynthesis.cancel(); } else AudioSys.resume(); });
  // leaving the tab mid-fight pauses it; online the friend is still playing, so it goes on
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.view === 'fight' && G.match && !G.match.over && !G.netMode && !G.paused) toggleMenu();
  });
  let muted = false;
  try { muted = localStorage.getItem('prec-muted') === '1'; } catch (e) { /* no storage */ }
  toggleSound(muted);
  $('btn-sound').addEventListener('click', e => { toggleSound(); e.currentTarget.blur(); });
  $('btn-swap').addEventListener('click', () => { swapFighter(); $('btn-swap').blur(); });
  window.addEventListener('keydown', e => { if (e.code === 'KeyT' && e.target.tagName !== 'INPUT') swapFighter(); });
  window.addEventListener('keydown', e => { if (e.code === 'KeyM' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') toggleSound(); });

  const on = (id, fn) => $(id).addEventListener('click', () => { ensureAudio(); fn(); });

  on('btn-fixed', () => { G.setupMode = 'fixed'; show('fixed'); renderFixed(); });
  on('btn-random', () => { G.setupMode = 'random'; renderSetup(); show('setup'); });
  on('btn-help', () => show('help'));
  on('btn-roll', rollCandidate);
  on('btn-setup-fixed', () => { G.setupMode = 'fixed'; renderSetup(); show('setup'); });
  on('btn-start', onStartSetup);
  on('btn-lobby-back', () => { closeNet(); renderSetup(); show('setup'); });
  on('btn-room-create', onRoomCreate);
  on('btn-room-join', onRoomJoin);
  on('btn-invite', onInvite);
  on('btn-update', updateGame);
  $('room-input').addEventListener('input', e => { e.target.value = cleanRoom(e.target.value); });
  $('room-input').addEventListener('keydown', e => { if (e.key === 'Enter') onRoomJoin(); });
  bindRoom();
  bindHunt();
  on('btn-host', onHost);
  on('btn-host-connect', onHostConnect);
  on('btn-guest-join', onGuestJoin);
  on('btn-resume', toggleMenu);
  on('btn-quit', () => {
    G.paused = false;
    if (G.netMode && ROOM) { G.net.send({ t: 'quit', n: ROOM.games }); forfeit(G.localIdx); return; }
    if (G.netMode) closeNet();
    else if (G.hunt) { if (G.match && !G.match.over) endHunt(); }
    else if (!G.training && !G.versus && G.match && !G.match.over) {   // giving up is a defeat
      countStreak(false, true);
      G.meta.stats.matches++;
      G.meta.stats.losses++;
      countRecord(G.match, false);
      saveMeta();
    }
    G.match = null;
    AudioSys.stopMusic();
    show('menu');
  });
  on('btn-rematch', () => G.rematch());
  on('btn-again', () => {
    if (G.netMode) closeNet();
    if (G.hunt) { openHunt(); return; }
    renderSetup();
    show('setup');
  });
  on('btn-menu', () => { closeNet(); G.match = null; renderFixed(); show('menu'); });

  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
    ensureAudio();
    const target = b.dataset.go;
    if (target === 'menu') show('menu');
    else if (target === 'fixed') { renderFixed(); show('fixed'); }
    else if (target === 'setup-back') {
      if (G.setupMode === 'fixed') { renderFixed(); show('fixed'); } else show('menu');
    }
  }));

  $('roster').addEventListener('click', e => {
    const i = e.target && e.target.dataset ? e.target.dataset.del : undefined;
    if (i !== undefined) deleteSoldier(Number(i));
  });
  $('candidate').addEventListener('click', e => {
    if (e.target.id === 'btn-keep') keepCandidate();
    else if (e.target.id === 'btn-discard') discardCandidate();
  });

  window.addEventListener('keydown', e => {
    if (G.versus && G.view === 'fight' && ['Slash', 'IntlRo', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'Escape' && G.view === 'fight' && G.match && !G.match.over && (!G.netMode || ROOM)) toggleMenu();
  });
  // on a phone the presentation covers the buttons: tapping it says "ready"
  $('intro').addEventListener('click', () => { if (onTouch()) G.press = (G.press || 0) | BTN.LP; });
  $('touch-pause').addEventListener('click', () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })));
  // Every change is saved as it happens. Saving again on close would let an old
  // tab write its stale copy over a newer one; instead, tabs follow each other.
  window.addEventListener('storage', e => {
    if (e.key !== SAVE_KEY && e.key !== null) return;
    G.meta = loadMeta();
    if (G.view === 'fixed') renderFixed();
    else if (G.view === 'setup') renderSetup();
    else if (G.view === 'hunt') renderHunt();
    else if (G.view === 'room') renderRoom();
  });
}

/* No fight starts before the fighters' art has arrived: they would be invisible. */
function waitForArt() {
  const button = $('btn-start'), label = button.textContent;
  const show = () => { button.textContent = `CARREGANDO ${Math.round(ART.done / ART.total * 100)}%`; };
  button.disabled = true;
  show();
  ART.onProgress = show;
  SPRITES_READY.then(() => { ART.onProgress = null; button.disabled = false; button.textContent = label; });
}

function init() {
  G.canvas = $('stage');
  G.ctx = G.canvas.getContext('2d');
  G.meta = loadMeta();
  G.fx = new ParticleSystem(700);
  INPUT.bind();
  bindTouch();
  bindUI();
  rememberChoices();
  waitForArt();
  renderFixed();
  show('menu');
  openInvite();
  requestAnimationFrame(frame);
  keepAliveWhenHidden();
}

init();
