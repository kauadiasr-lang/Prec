'use strict';
/* ============================================================
   room.js — 5-letter rooms, using PeerJS (js/vendor). Its public
   server introduces the two players; the fight then runs peer to
   peer. Network addresses do pass through that server (ice.js
   says how the direct path is found).
   ============================================================ */

const ROOM_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';        // no I or O: easy to read aloud
const ROOM_PREFIX = 'precduelo-';

const randomRoom = () => Array.from(crypto.getRandomValues(new Uint32Array(5)),
  v => ROOM_LETTERS[v % ROOM_LETTERS.length]).join('');
const cleanRoom = s => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);

/* A room connection with the same shape as net.js's Peer. */
class RoomPeer {
  constructor() {
    this.node = null;
    this.conn = null;
    this.onOpen = null;
    this.onMessage = null;
    this.onClose = null;
  }

  /* Connects to the server; rejects if it cannot be reached. */
  _start(id) {
    return new Promise((resolve, reject) => {
      if (!window.peerjs) return reject(new Error('server'));
      const node = this.node = id ? new window.peerjs.Peer(id, { config: RTC_CONFIG }) : new window.peerjs.Peer({ config: RTC_CONFIG });
      const limit = setTimeout(() => reject(new Error('server')), 12000);
      node.on('open', () => { clearTimeout(limit); resolve(); });
      /* Phones drop the server link when you switch apps to send the code:
         take the same room back as soon as possible. */
      this.wake = () => { if (!document.hidden && !node.destroyed && node.disconnected) node.reconnect(); };
      node.on('disconnected', () => setTimeout(this.wake, 1500));
      document.addEventListener('visibilitychange', this.wake);
      node.on('error', e => {
        clearTimeout(limit);
        reject(new Error(e.type === 'unavailable-id' ? 'taken' : 'server'));
      });
    });
  }

  /* `reached` = the other side answered through the server, so whatever fails
     after that is the network path between the two, not the room code. */
  _bind(conn) {
    this.conn = conn;
    if (this.onKnock) this.onKnock();
    let opened = false;
    const blocked = () => {
      if (this.conn !== conn || opened || !this.reached) return;
      const report = this.onBlocked;
      this.onBlocked = null;                                  // once is enough
      if (report) report();
    };
    const watch = setInterval(() => {                          // did their reply arrive?
      if (conn.peerConnection && conn.peerConnection.remoteDescription) this.reached = true;
      if (this.reached || this.conn !== conn) clearInterval(watch);
    }, 200);
    setTimeout(() => clearInterval(watch), 25000);
    conn.on('iceStateChanged', state => {
      this.reached = true;
      if (state === 'failed') blocked();
    });
    setTimeout(blocked, 20000);
    conn.on('open', () => { opened = true; if (this.onOpen) this.onOpen(); });
    conn.on('data', msg => { if (this.onMessage) this.onMessage(msg); });
    for (const type of ['close', 'error']) conn.on(type, () => { if (!opened) blocked(); else if (this.onClose) this.onClose(); });
  }

  /* Host: returns the room code. The first player to arrive gets the seat. */
  async create() {
    for (let tries = 0; ; tries++) {
      const code = randomRoom();
      try {
        await this._start(ROOM_PREFIX + code);
        this.node.on('connection', conn => {
          if (this.conn && this.conn.open) {                    // two already here: tell the third why
            conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 1500); });
          } else { this.reached = true; this._bind(conn); }     // a retry replaces a dead attempt
        });
        return code;
      } catch (e) {
        if (this.node) this.node.destroy();
        if (e.message !== 'taken' || tries >= 3) throw e;
      }
    }
  }

  /* Guest: `missing` is called when nobody answers for that code. The host
     may be away for a moment (switching apps), so it is asked a few times. */
  async join(code, missing) {
    await this._start();
    let tries = 0;
    const attempt = () => this._bind(this.node.connect(ROOM_PREFIX + code, { reliable: true, serialization: 'json' }));
    const check = () => {
      if (!this.node || this.node.destroyed || !this.conn || this.conn.open || this.reached) return;
      if (++tries >= 4) return missing();
      attempt();
      setTimeout(check, 4000);
    };
    attempt();
    setTimeout(check, 4000);
  }

  send(obj) {
    if (this.conn && this.conn.open) this.conn.send(obj);
  }

  close() {
    this.onClose = this.onMessage = this.onOpen = this.onBlocked = this.onKnock = null;
    if (this.wake) document.removeEventListener('visibilitychange', this.wake);
    try { if (this.node) this.node.destroy(); } catch (e) { /* already gone */ }
    this.node = this.conn = null;
  }
}
