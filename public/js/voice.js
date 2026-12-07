// Built-in voice chat. Browsers talk to each other directly (WebRTC);
// the server only passes the "how do I reach you" messages along.
import { store, emit } from './store.js';
import { socket, request, send } from './net.js';

const peers = new Map(); // socket id -> { pc, audio, analyser, pending: [] }
let local = null; // MediaStream from the microphone
let localAnalyser = null;
let selfId = null;
let iceServers = [];
let meterTimer = null;
let audioCtx = null;

export const inVoice = () => store.voice.on;
export const isMuted = () => !!local && !local.getAudioTracks()[0]?.enabled;

export async function joinVoice() {
  if (store.voice.on) return;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser can’t use a microphone here. Voice needs a secure (https) page.');
  try {
    local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  } catch {
    throw new Error('Microphone access was blocked. Allow the microphone for this site and try again.');
  }
  const res = await request('voice:join', {});
  if (!res?.ok) {
    local.getTracks().forEach((t) => t.stop());
    local = null;
    throw new Error(res?.error || 'Could not join voice.');
  }
  selfId = res.self;
  iceServers = res.iceServers || [];
  store.voice.on = true;
  audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
  audioCtx.resume();
  localAnalyser = analyse(local);
  // newcomers call everyone already in the room; they answer
  for (const p of res.peers) call(p.id);
  meterTimer = setInterval(meter, 150);
  emit('voice');
}

export function leaveVoice() {
  if (!store.voice.on) return;
  send('voice:leave');
  for (const id of [...peers.keys()]) hangUp(id);
  local?.getTracks().forEach((t) => t.stop());
  local = null;
  localAnalyser = null;
  clearInterval(meterTimer);
  store.voice.on = false;
  store.voice.speaking = new Set();
  emit('voice');
}

export function setMuted(muted) {
  const track = local?.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !muted;
  send('voice:mute', { muted });
  emit('voice');
}

function connection(id) {
  let peer = peers.get(id);
  if (peer) return peer;
  const pc = new RTCPeerConnection({ iceServers });
  peer = { pc, audio: null, analyser: null, pending: [] };
  peers.set(id, peer);
  for (const track of local.getTracks()) pc.addTrack(track, local);
  pc.onicecandidate = (e) => {
    if (e.candidate) send('voice:signal', { to: id, data: { candidate: e.candidate.toJSON() } });
  };
  pc.ontrack = (e) => {
    const stream = e.streams[0] || new MediaStream([e.track]);
    if (!peer.audio) {
      peer.audio = new Audio();
      peer.audio.autoplay = true;
      peer.audio.dataset.peer = id;
      document.body.append(peer.audio);
    }
    peer.audio.srcObject = stream;
    peer.audio.play().catch(() => {});
    peer.analyser = analyse(stream);
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') hangUp(id);
    emit('voice');
  };
  return peer;
}

async function call(id) {
  const { pc } = connection(id);
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  send('voice:signal', { to: id, data: { sdp: pc.localDescription.toJSON() } });
}

function hangUp(id) {
  const peer = peers.get(id);
  if (!peer) return;
  peer.pc.close();
  peer.audio?.remove();
  peers.delete(id);
}

socket.on('voice:signal', async ({ from, data }) => {
  if (!store.voice.on || from === selfId) return;
  try {
    if (data.sdp) {
      const peer = connection(from);
      await peer.pc.setRemoteDescription(data.sdp);
      for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {});
      if (data.sdp.type === 'offer') {
        await peer.pc.setLocalDescription(await peer.pc.createAnswer());
        send('voice:signal', { to: from, data: { sdp: peer.pc.localDescription.toJSON() } });
      }
    } else if (data.candidate) {
      const peer = connection(from);
      if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(data.candidate).catch(() => {});
      else peer.pending.push(data.candidate);
    }
  } catch (err) {
    console.warn('voice signal failed', err);
  }
});

socket.on('voice:peer-left', ({ id }) => hangUp(id));
socket.on('voice:roster', (roster) => {
  store.voice.roster = roster;
  emit('voice');
});
// after a reconnect the server has forgotten us; rejoin cleanly
socket.on('connect', () => {
  if (store.voice.on) {
    leaveVoice();
    setTimeout(() => joinVoice().catch(() => {}), 500);
  }
});

function analyse(stream) {
  try {
    const src = audioCtx.createMediaStreamSource(stream);
    const an = audioCtx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    return an;
  } catch {
    return null;
  }
}

const buf = new Uint8Array(512);
function level(an) {
  if (!an) return 0;
  an.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += ((buf[i] - 128) / 128) ** 2;
  return Math.sqrt(sum / buf.length);
}

function meter() {
  const speaking = new Set();
  if (!isMuted() && level(localAnalyser) > 0.04) speaking.add(store.playerId);
  for (const [id, peer] of peers) {
    if (level(peer.analyser) > 0.03) {
      const who = store.voice.roster.find((r) => r.id === id);
      if (who) speaking.add(who.playerId);
    }
  }
  const before = [...store.voice.speaking].sort().join();
  if (before !== [...speaking].sort().join()) {
    store.voice.speaking = speaking;
    emit('voice-speaking');
  }
}

export function connectedPeers() {
  return [...peers.values()].filter((p) => p.pc.connectionState === 'connected').length;
}
