'use strict';
/* ============================================================
   net.js — peer-to-peer link with copy-and-paste codes.
   The host creates an offer code; the guest pastes it and returns an
   answer code; the host pastes that back. No server is involved.
   Codes contain your network addresses (ICE candidates), so they are
   only shared with the person you are playing with.
   ============================================================ */

const RTC_CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

function encodeCode(desc) {
  return btoa(JSON.stringify({ t: desc.type, s: desc.sdp }));
}

function decodeCode(str) {
  let o;
  try { o = JSON.parse(atob(String(str).trim())); } catch (e) { throw new Error('Código inválido'); }
  if (!o || (o.t !== 'offer' && o.t !== 'answer') || typeof o.s !== 'string') throw new Error('Código inválido');
  return { type: o.t, sdp: o.s };
}

/* Resolves once ICE gathering is complete (or after a timeout), so the
   code already contains every candidate and no trickle is needed. */
function waitIce(pc) {
  return new Promise(resolve => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const on = () => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', on);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', on);
    setTimeout(resolve, 5000);
  });
}

class Peer {
  constructor() {
    this.pc = null;
    this.dc = null;
    this.onOpen = null;
    this.onMessage = null;
    this.onClose = null;
  }

  _makePc() {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    pc.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState) && this.onClose) this.onClose();
    };
    this.pc = pc;
    return pc;
  }

  _bind(dc) {
    this.dc = dc;
    dc.onopen = () => { if (this.onOpen) this.onOpen(); };
    dc.onclose = () => { if (this.onClose) this.onClose(); };
    dc.onmessage = e => {
      let msg;
      try { msg = JSON.parse(e.data); } catch (err) { return; }
      if (this.onMessage) this.onMessage(msg);
    };
  }

  async host() {
    const pc = this._makePc();
    this._bind(pc.createDataChannel('prec', { ordered: true }));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIce(pc);
    return encodeCode(pc.localDescription);
  }

  async acceptAnswer(code) {
    if (!this.pc) throw new Error('Sem oferta');
    await this.pc.setRemoteDescription(decodeCode(code));
  }

  async join(code) {
    const pc = this._makePc();
    pc.ondatachannel = e => this._bind(e.channel);
    await pc.setRemoteDescription(decodeCode(code));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitIce(pc);
    return encodeCode(pc.localDescription);
  }

  send(obj) {
    if (this.dc && this.dc.readyState === 'open') this.dc.send(JSON.stringify(obj));
  }

  close() {
    try { if (this.dc) this.dc.close(); } catch (e) { /* already closed */ }
    try { if (this.pc) this.pc.close(); } catch (e) { /* already closed */ }
    this.dc = null;
    this.pc = null;
  }
}

/* Input buffers for the lockstep. Each side sends its input INPUT_DELAY
   frames ahead; a frame is simulated only when both inputs are known. */
class Lockstep {
  constructor() {
    this.produced = -1;
    this.buf = [new Map(), new Map()];
  }
  put(side, f, bits) {
    if (!this.buf[side].has(f)) this.buf[side].set(f, bits & 255);
  }
  has(side, f) { return this.buf[side].has(f); }
  get(side, f) { return this.buf[side].get(f); }
  drop(f) { this.buf[0].delete(f); this.buf[1].delete(f); }
}
