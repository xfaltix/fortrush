// Serverless P2P networking via Trystero (WebRTC, Nostr relays for signaling).
// Works on static hosting like GitHub Pages. Falls back to offline mode.
import { APP_ID } from './config.js';
import { uid } from './util.js';

let trystero = null;
// mehrere STUN-Server: Google allein reicht bei manchen Routern/Providern nicht für den P2P-Verbindungsaufbau
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:global.stun.twilio.com:3478' },
];
const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://relay.nostr.band', 'wss://offchain.pub'];
export const net = {
  online: false,
  selfId: 'p_' + uid(),
  room: null,
  actions: {},
  handlers: {},
  peers: new Set(),
  onJoin: null,
  onLeave: null,
  status: 'offline',
  filter: null,
};

export async function initNet() {
  if (net.online) return true;
  try {
    trystero = await Promise.race([
      import('https://esm.sh/trystero@0.21.8/nostr'),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000)),
    ]);
    net.selfId = trystero.selfId;
    net.online = true;
    net.status = 'online';
  } catch (e) {
    console.warn('P2P unavailable, offline mode', e);
    net.online = false;
    net.status = 'offline';
  }
  return net.online;
}

const LOBBY_ACTIONS = new Set(['hi', 'go', 'rk']);
const ACTIONS = ['hi', 'go', 'st', 'bots', 'hit', 'kill', 'build', 'bdmg', 'res', 'take', 'drop', 'chest', 'shot', 'host', 'chat', 'edit', 'down', 'up', 'rev', 'rb', 'rk', 'mk'];

export function joinRoom(name, password) {
  if (net.room && net.roomName === name) return true;
  leaveRoom();
  net.peers = new Set();
  net.actions = {};
  if (!net.online) return false;
  try {
    // alle Relays nutzen (nicht nur 4): fällt ein Relay aus, finden sich die Spieler trotzdem
    const cfg = { appId: APP_ID, relayUrls: RELAYS, relayRedundancy: RELAYS.length, rtcConfig: { iceServers: ICE_SERVERS } };
    if (password) cfg.password = password;
    net.room = trystero.joinRoom(cfg, name);
    for (const a of ACTIONS) {
      const [send, get] = net.room.makeAction(a);
      net.actions[a] = send;
      get((data, peer) => { if (net.filter && !LOBBY_ACTIONS.has(a) && !net.filter(peer)) return; const h = net.handlers[a]; if (h) { try { h(data, peer); } catch (e) { console.error(a, e); } } });
    }
    net.room.onPeerJoin((p) => { net.peers.add(p); net.onJoin && net.onJoin(p); });
    net.room.onPeerLeave((p) => { net.peers.delete(p); net.onLeave && net.onLeave(p); });
    net.roomName = name;
    return true;
  } catch (e) {
    console.warn('joinRoom failed', e);
    net.room = null;
    return false;
  }
}

export function leaveRoom() {
  if (net.room) { try { net.room.leave(); } catch (e) { /* ignore */ } }
  net.room = null;
  net.peers = new Set();
  net.handlers = {};
  net.onJoin = net.onLeave = null;
  net.roomName = null;
}

export function send(action, data, target) {
  if (!net.room || !net.actions[action] || net.peers.size === 0) return;
  try { net.actions[action](data, target); } catch (e) { /* drop */ }
}

export function on(action, fn) { net.handlers[action] = fn; }
