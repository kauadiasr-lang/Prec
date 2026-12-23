'use strict';
/* ============================================================
   room.js — 5-letter rooms, using PeerJS (js/vendor). Its public
   server introduces the two players; the fight then runs peer to
   peer. Network addresses do pass through that server, and when a
   direct path is impossible PeerJS may relay the traffic.
   ============================================================ */

const ROOM_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';        // no I or O: easy to read aloud
const ROOM_PREFIX = 'precduelo-';

const randomRoom = () => Array.from(crypto.getRandomValues(new Uint32Array(5)),
  v => ROOM_LETTERS[v % ROOM_LETTERS.length]).join('');
const cleanRoom = s => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);

/* Has the other side replied to this attempt? Then only the network path is left. */
const answered = conn => !!(conn.peerConnection && conn.peerConnection.remoteDescription);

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
      const node = this.node = id ? new window.peerjs.Peer(id) : new window.peerjs.Peer();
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

  _bind(conn) {
    this.conn = conn;
    if (this.onKnock) this.onKnock();
    /* both reached the server but no direct or relayed path opened */
    const giveUp = () => { if (this.conn === conn && !conn.open && !this.gone && (this.hosting || answered(conn)) && this.onBlocked) this.onBlocked(); };
    setTimeout(giveUp, 20000);
    conn.on('iceStateChanged', state => { if (state === 'failed') giveUp(); });
    conn.on('open', () => { if (this.onOpen) this.onOpen(); });
    conn.on('data', msg => { if (this.onMessage) this.onMessage(msg); });
    conn.on('close', () => { if (this.onClose) this.onClose(); });
    conn.on('error', () => { if (this.onClose) this.onClose(); });
  }

  /* Host: returns the room code. The first player to arrive gets the seat. */
  async create() {
    for (let tries = 0; ; tries++) {
      const code = randomRoom();
      try {
        await this._start(ROOM_PREFIX + code);
        this.hosting = true;
        this.node.on('connection', conn => {
          if (this.conn && this.conn.open) conn.close(); else this._bind(conn);   // a retry replaces a dead attempt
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
      if (!this.node || this.node.destroyed || !this.conn || this.conn.open || answered(this.conn)) return;
      if (++tries >= 4) { this.gone = true; return missing(); }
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
