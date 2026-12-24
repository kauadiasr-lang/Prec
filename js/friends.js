'use strict';
/* ============================================================
   friends.js — the room two friends share once connected: both
   see each other's hero, confirm, fight, and come back here with
   the score for a rematch. The connection stays open throughout.

   Messages: hello (who I am), pick (I changed soldier), ready,
   start (host only) and leave. The host's game mode rules.
   ============================================================ */

let ROOM = null;          // { mode, me: {hero, ready}, friend: {hero, ready}, wins: [me, friend], games, last }

const myRoomHero = () => (G.picked ? sanitizeHero(G.picked) : null);

/* Called when the connection opens. */
function sayHello() {
  G.net.send({ t: 'hello', v: GAME_VERSION, hero: myRoomHero(), mode: G.setupMode });
}

function openRoom(msg) {
  const mode = G.role === 'host' ? G.setupMode : msg.mode === 'fixed' ? 'fixed' : 'random';
  G.started = true;
  G.lastRecv = Date.now();
  ROOM = { mode, me: { hero: myRoomHero(), ready: false }, friend: { hero: sanitizeHero(msg.hero), ready: false }, wins: [0, 0], games: 0, last: '' };
  show('room');
  renderRoom();
}

function roomMessage(msg) {
  if (!ROOM) return;
  if (msg.t === 'pick' || msg.t === 'ready') {
    ROOM.friend.hero = sanitizeHero(msg.hero);
    ROOM.friend.ready = msg.t === 'ready' && !!msg.ready;
    renderRoom();
    tryStart();
  } else if (msg.t === 'leave') {
    leftRoom('Seu amigo saiu da sala.');
  }
}

function toggleReady() {
  if (!ROOM) return;
  if (ROOM.mode === 'fixed' && !ROOM.me.hero) return;
  ROOM.me.ready = !ROOM.me.ready;
  G.net.send({ t: 'ready', ready: ROOM.me.ready, hero: ROOM.me.hero });
  renderRoom();
  tryStart();
}

/* Only the host starts, once both said they are ready. */
function tryStart() {
  if (G.role !== 'host' || !ROOM.me.ready || !ROOM.friend.ready) return;
  const heroes = ROOM.mode === 'fixed' ? [ROOM.me.hero, ROOM.friend.hero] : null;
  if (heroes && heroes.some(h => !h)) return;
  const seed = (Math.random() * 4294967296) >>> 0;
  G.net.send({ t: 'start', mode: ROOM.mode, seed, heroes, n: ROOM.games + 1 });
  startRoomMatch(0, ROOM.mode, seed, heroes, ROOM.games + 1);
}

function startRoomMatch(side, mode, seed, heroes, n) {
  if (!ROOM) return;
  ROOM.games = n;                              // tells this match's inputs from older ones
  ROOM.me.ready = ROOM.friend.ready = false;
  beginNetMatch(side, mode, seed, heroes);
}

/* Back from a match, with the connection still open. */
function backToRoom(winner, scores) {
  const mine = scores[G.localIdx], theirs = scores[1 - G.localIdx];
  if (winner === G.localIdx) ROOM.wins[0]++;
  else if (winner >= 0) ROOM.wins[1]++;
  ROOM.last = `${winner < 0 ? 'EMPATE' : winner === G.localIdx ? 'VOCÊ VENCEU' : 'VOCÊ PERDEU'} · ${mine} × ${theirs}`;
  G.match = null;
  G.netMode = false;
  show('room');
  renderRoom();
}

function renderRoom() {
  if (!ROOM) return;
  const fixed = ROOM.mode === 'fixed';
  $('room-title').textContent = fixed ? 'Sala · Modo Fixo' : 'Sala · Modo Sorte';
  $('room-score').textContent = `Você ${ROOM.wins[0]} × ${ROOM.wins[1]} Amigo`;
  $('room-last').textContent = ROOM.last;
  for (const [id, who, seat] of [['room-me', 'Você', ROOM.me], ['room-friend', 'Seu amigo', ROOM.friend]]) {
    const card = fixed ? (seat.hero ? heroCard(seat.hero) : '<p class="hint">Sem soldado escolhido.</p>')
      : '<div class="mystery">?<small>herói sorteado a cada round</small></div>';
    $(id).innerHTML = `<h3>${who}${seat.ready ? ' · <b class="ok">PRONTO</b>' : ''}</h3>${card}`;
    paintCards($(id));
  }
  // change soldier without leaving the room
  const picker = $('room-picker');
  picker.classList.toggle('hidden', !fixed);
  picker.innerHTML = fixed && G.meta.roster.length
    ? G.meta.roster.map((h, i) => `<button type="button" data-pick="${i}" class="${ROOM.me.hero && ROOM.me.hero.name === h.name ? 'sel' : ''}">${esc(h.name)}</button>`).join('')
    : fixed ? `<p class="hint">Você ainda não tem soldados.</p><button type="button" data-recruit="1">Recrutar um soldado${G.meta.candidate || G.meta.coins < ROLL_COST ? '' : ` (${ROLL_COST} moedas)`}</button>` : '';
  const button = $('btn-ready');
  button.disabled = fixed && !ROOM.me.hero;
  button.textContent = ROOM.me.ready ? 'ESPERANDO O AMIGO… (tocar cancela)' : ROOM.games ? 'REVANCHE' : 'PRONTO';
}

function leftRoom(why) {
  ROOM = null;
  G.match = null;
  closeNet();
  AudioSys.stopMusic();
  renderSetup();
  show('setup');
  $('setup-msg').textContent = why;
}

/* A friend who closes the page sends no goodbye the browser can be trusted to
   deliver, so both say "still here" and the room gives up after a long silence. */
const ROOM_SILENCE_MS = 25000;
let roomBeat = 0;

function keepRoomAlive() {
  const now = Date.now();
  if (now - roomBeat > 8000) G.lastRecv = now;       // we were asleep ourselves: start counting again
  roomBeat = now;
  if (!ROOM || !G.net) return;
  G.net.send({ t: 'ping' });
  if (G.view === 'room' && now - G.lastRecv > ROOM_SILENCE_MS) leftRoom('A conexão com o seu amigo caiu.');
}

function bindRoom() {
  setInterval(keepRoomAlive, 2000);
  window.addEventListener('pagehide', () => { if (ROOM && G.net && G.view === 'room') G.net.send({ t: 'leave' }); });   // fights have their own limit
  $('btn-ready').addEventListener('click', toggleReady);
  $('btn-leave-room').addEventListener('click', () => {
    if (G.net) G.net.send({ t: 'leave' });
    const peer = G.net;
    G.net = null;                                   // close after the goodbye has gone
    setTimeout(() => peer && peer.close(), 300);
    leftRoom('Você saiu da sala.');
  });
  const use = hero => {
    G.picked = hero;
    ROOM.me = { hero: myRoomHero(), ready: false };
    G.net.send({ t: 'pick', hero: ROOM.me.hero });
    renderRoom();
  };
  $('room-picker').addEventListener('click', e => {
    if (!ROOM) return;
    const d = e.target.dataset || {};
    if (d.recruit && !G.meta.roster.length) {          // a first soldier without leaving the room
      renderFixed();                                    // tops up the coins of someone who ran out
      rollCandidate();
      keepCandidate();
      if (G.meta.roster.length) use(G.meta.roster[0]);
    } else if (d.pick !== undefined) use(G.meta.roster[Number(d.pick)]);
  });
}
