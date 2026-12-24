'use strict';
/* ============================================================
   ice.js — how two players reach each other.

   STUN lets them find a direct path. Some networks, VPNs and
   browser settings block direct paths; only a TURN relay gets
   through those, and no free public one exists without an
   account. To use one, put what the provider gives you here:

   const TURN_SERVERS = [
     { urls: ['turn:HOST:443?transport=tcp', 'turns:HOST:443?transport=tcp'],
       username: 'USER', credential: 'PASSWORD' },
   ];

   (Anyone who opens the game can read these.)
   ============================================================ */

const TURN_SERVERS = [];

/* Raise this whenever the rules of the fight change: two different versions
   cannot play each other (tools/stamp.py also puts it on the file links). */
const GAME_VERSION = '16';

const RTC_CONFIG = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, ...TURN_SERVERS],
};

/* What this browser and network allow, in plain words for the lobby. */
async function testNetwork() {
  if (!window.RTCPeerConnection) return 'Este navegador não permite partida online (WebRTC desligado).';
  const found = new Set();
  let a = null, b = null;
  try {
    // two connections on this same page: if even these cannot meet, the browser is blocking it
    a = new RTCPeerConnection(RTC_CONFIG); b = new RTCPeerConnection(RTC_CONFIG);
    a.onicecandidate = e => { if (e.candidate) { found.add(e.candidate.type); b.addIceCandidate(e.candidate).catch(() => {}); } };
    b.onicecandidate = e => { if (e.candidate) a.addIceCandidate(e.candidate).catch(() => {}); };
    const channel = a.createDataChannel('test');
    const met = new Promise(done => { channel.onopen = () => done(true); setTimeout(() => done(false), 6000); });
    await a.setLocalDescription(await a.createOffer());
    await b.setRemoteDescription(a.localDescription);
    await b.setLocalDescription(await b.createAnswer());
    await a.setRemoteDescription(b.localDescription);
    const local = await met;
    if (!found.size || !local) return 'Teste: o navegador está bloqueando a conexão. Desligue VPN e extensões de privacidade (ou teste em outro navegador, como Chrome ou Edge).';
    if (!found.has('srflx') && !found.has('relay')) return 'Teste: o firewall, antivírus ou VPN deste computador bloqueia a conexão direta (UDP). Desligue a VPN ou libere o navegador no firewall.';
    return 'Teste: este aparelho está certo. O bloqueio está na rede de um dos dois: tentem no mesmo Wi-Fi, sem VPN, ou um usa o roteador do celular do outro.';
  } catch (e) {
    return 'Teste: o navegador recusou a conexão (' + e.name + ').';
  } finally {
    if (a) a.close();
    if (b) b.close();
  }
}
