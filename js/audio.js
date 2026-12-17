import { DANCES } from './dances.js';
// Procedural Web Audio sound design (no binary assets needed)
let ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
let windGain = null, stormGain = null, chestGain = null, musicTimer = null;
export const audioSettings = { master: 0.5, music: 0.5 };
// Pegel: Die Samples sind sehr heiß gemastert (Peaks bei 0 dB) → SFX-Bus deutlich absenken,
// dahinter ein Kompressor/Limiter, damit viele gleichzeitige Schüsse nicht clippen.
const SFX_LEVEL = 0.38;
const MAX_VOICES = 26;   // Grenze nur für Sounds anderer Spieler / der Umgebung
const voices = [];       // laufende Stimmen: { src, g, vol, own }
let ownBus = null, ownMaster = null; // eigener Weg für die Sounds des Spielers (wird nicht vom Limiter weggedrückt)
const lastPlayed = {};

export function initAudio() {
  if (ctx) { wake(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ctx.createGain(); master.gain.value = audioSettings.master;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -16; limiter.knee.value = 10; limiter.ratio.value = 12; limiter.attack.value = 0.002; limiter.release.value = 0.18;
  master.connect(limiter); limiter.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = SFX_LEVEL; sfxBus.connect(master);
  ownMaster = ctx.createGain(); ownMaster.gain.value = audioSettings.master;
  const lim2 = ctx.createDynamicsCompressor(); lim2.threshold.value = -6; lim2.knee.value = 4; lim2.ratio.value = 10; lim2.attack.value = 0.001; lim2.release.value = 0.06;
  ownBus = ctx.createGain(); ownBus.gain.value = SFX_LEVEL; ownBus.connect(ownMaster); ownMaster.connect(lim2); lim2.connect(ctx.destination);
  // Browser pausieren den Ton z. B. nach Tab-Wechsel: bei der nächsten Gelegenheit wieder aufwecken
  ctx.onstatechange = () => { if (!document.hidden) wake(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  for (const ev of ['pointerdown', 'keydown', 'focus']) window.addEventListener(ev, wake, { passive: true });
  musicBus = ctx.createGain(); musicBus.gain.value = audioSettings.music * 0.35; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  buildReverb();
  loadSamples();
  windGain = loopNoise(800, 0.0);
  stormGain = loopNoise(220, 0.0, 'lowpass');
  // chest hum: two detuned sines
  chestGain = ctx.createGain(); chestGain.gain.value = 0; chestGain.connect(sfxBus);
  for (const f of [880, 1320, 1760]) { const o = ctx.createOscillator(); o.frequency.value = f; o.type = 'sine'; const g = ctx.createGain(); g.gain.value = 0.05; o.connect(g).connect(chestGain); o.start(); const lfo = ctx.createOscillator(); lfo.frequency.value = 3 + f / 1000; const lg = ctx.createGain(); lg.gain.value = 0.04; lfo.connect(lg).connect(g.gain); lfo.start(); }
}
function wake() { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); }
function loopNoise(freq, vol, type = 'bandpass') {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.6;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(sfxBus); src.start();
  return g;
}
export function setMasterVolume(v) { audioSettings.master = v; if (master) { master.gain.value = v; ownMaster.gain.value = v; } }
export function setMusicVolume(v) { audioSettings.music = v; if (musicBus) musicBus.gain.value = v * 0.35; }

function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function noiseHit(vol, freq, dec, type = 'lowpass', q = 0.7, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); env(g, t, 0.002, Math.max(0.0002, vol), dec);
  src.connect(f).connect(g).connect(sfxBus); src.start(t, Math.random()); src.stop(t + dec + 0.05);
}
function tone(freq, vol, dec, type = 'sine', delay = 0, slide = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dec);
  const g = ctx.createGain(); env(g, t, 0.005, Math.max(0.0002, vol), dec);
  o.connect(g).connect(sfxBus); o.start(t); o.stop(t + dec + 0.05);
}

// ---------------------------------------------------------------------------
// Sample-based, positional sound engine
// Real recordings (CC0): Free Firearm Sound Library, Kenney Impact/RPG/Interface
// Sounds, OpenGameArt "Gun reload sounds". Eigene Synth-Sounds (UI, Pickup, Chest, Hitmarker,
// Shield, Elim, Heal, Victory, Lobby-Musik): tools/synth_sounds.py. See assets/CREDITS.md.
// ---------------------------------------------------------------------------
const SAMPLE_LIST = {
  ar: 1, scar: 1, smg: 1, pistol: 1, pump: 1, sniper: 1,
  tacpump: 1, knockback: 1, ak47: 1, famas: 1, storm: 1,
  far_rifle: 1, far_shotgun: 1, far_sniper: 1, far_pistol: 1,
  reload_ar: 1, reload_pistol: 1, pump_cock: 1,
  step_grass: 5, step_wood: 5, step_stone: 5,
  build_wood: 3, build_stone: 3, build_metal: 3,
  axe_wood: 3, axe_stone: 3, axe_metal: 3,
  hurt: 3, bullet_soft: 3, swing: 2, pickup: 2,
  shield_break: 1, equip: 1, chest_open: 1, ui_click: 1, ui_hover: 1, ui_confirm: 1, hitmarker: 1, headshot: 1,
  build_snap: 1, elim: 1, heal: 1, bus_horn: 1, victory: 1, lobby_music: 1,
};
const buffers = {};
let reverbIn = null, samplesLoading = false;
const L = { x: 0, y: 0, z: 0 }; // listener position (camera)

function loadSamples() {
  if (samplesLoading || !ctx) return;
  samplesLoading = true;
  const base = new URL('../assets/sfx/', import.meta.url).href;
  for (const [name, n] of Object.entries(SAMPLE_LIST)) {
    for (let i = 0; i < n; i++) {
      const file = n > 1 ? name + i : name;
      const get = (ext) => fetch(base + file + ext).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)));
      (name === 'tacpump' ? get('.mp3').catch(() => get('.wav')).catch(() => get('.ogg')) : get('.mp3')) // tacpump darf mp3, wav oder ogg sein
        .then((ab) => ctx.decodeAudioData(ab))
        .then((buf) => { trim(buf); (buffers[name] = buffers[name] || [])[i] = buf; })
        .catch(() => { /* keep procedural fallback */ });
    }
  }
}
// Stille am Anfang (bei manchen Waffen über 0,2 s!) und am Ende einer Aufnahme überspringen
const trimmed = new WeakMap();
function trim(buf) {
  const d = buf.getChannelData(0), n = d.length; let peak = 0;
  for (let i = 0; i < n; i += 4) { const v = Math.abs(d[i]); if (v > peak) peak = v; }
  let a = 0, b = n - 1;
  while (a < n && Math.abs(d[a]) < peak * 0.025) a++;
  while (b > a && Math.abs(d[b]) < peak * 0.012) b--;
  const start = Math.max(0, a / buf.sampleRate - 0.003);
  trimmed.set(buf, { start, dur: Math.min(buf.duration - start, b / buf.sampleRate - start + 0.04) });
}
function buildReverb() {
  // procedural outdoor-ish impulse response: short early reflections + 2.2 s diffuse tail
  const len = Math.floor(ctx.sampleRate * 2.2);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (t < 0.08 ? 0.5 : 0.28); }
  }
  const conv = ctx.createConvolver(); conv.buffer = ir;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  const g = ctx.createGain(); g.gain.value = 0.55;
  conv.connect(lp).connect(g).connect(sfxBus);
  reverbIn = conv;
}
function pick(name) { const a = buffers[name]; if (!a) return null; const ok = a.filter(Boolean); return ok.length ? ok[(Math.random() * ok.length) | 0] : null; }

/** Update the listener from the camera every frame. */
export function setListener(pos, dir) {
  L.x = pos.x; L.y = pos.y; L.z = pos.z; L.dx = dir.x; L.dz = dir.z;
  if (!ctx) return;
  const li = ctx.listener, t = ctx.currentTime;
  if (li.positionX) {
    li.positionX.setValueAtTime(pos.x, t); li.positionY.setValueAtTime(pos.y, t); li.positionZ.setValueAtTime(pos.z, t);
    li.forwardX.setValueAtTime(dir.x, t); li.forwardY.setValueAtTime(dir.y, t); li.forwardZ.setValueAtTime(dir.z, t);
    li.upX.setValueAtTime(0, t); li.upY.setValueAtTime(1, t); li.upZ.setValueAtTime(0, t);
  } else { li.setPosition(pos.x, pos.y, pos.z); li.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0); }
}
const distTo = (p) => Math.hypot(p.x - L.x, p.y - L.y, p.z - L.z);
export function getListener() { return L; }
const vizHandlers = new Set();
export function onSoundViz(fn) { vizHandlers.add(fn); return () => vizHandlers.delete(fn); }
const VIZ_KINDS = [[/^step_/, 'step'], [/^axe_/, 'axe'], [/^build_/, 'build'], [/^chest_open$/, 'chest'], [/^(ar|scar|smg|pistol|pump|sniper|tacpump|knockback|ak47|famas|far_.+)$/, 'gun']];
function vizEmit(kind, pos, d, max) { for (const h of vizHandlers) h(kind, pos, Math.max(0, 1 - d / max)); }
function vizSound(name, pos, max) {
  if (!vizHandlers.size) return;
  const d = distTo(pos);
  if (d >= max) return;
  for (const [re, kind] of VIZ_KINDS) if (re.test(name)) { vizEmit(kind, pos, d, max); return; }
}

/**
 * Play a sample. opts: pos (world position, omit for 2D), vol, rate, max (audible range in m),
 * ref (distance with full volume), verb (reverb send 0..1), delay (s), muffle (extra low-pass).
 * Returns false if nothing was played (out of range / not loaded) so callers can fall back.
 */
function play(name, o = {}) {
  if (o.pos) vizSound(name, o.pos, o.max ?? 60);
  if (!ctx) return true;
  const own = !o.pos; // eigene Sounds: nie wegen zu vieler Stimmen verwerfen
  if (ctx.state !== 'running') { wake(); if (!own) return true; }
  const buf = pick(name);
  if (!buf) return false;
  let vol = o.vol ?? 1, d = 0;
  if (o.pos) {
    d = distTo(o.pos);
    const max = o.max ?? 60, ref = o.ref ?? 3;
    if (d >= max) return true; // inaudible: swallow (no fallback)
    // natural inverse-distance falloff, faded to silence at max range
    const inv = ref / Math.max(ref, d);
    const edge = 1 - Math.pow(d / max, 2);
    vol *= Math.pow(inv, 0.85) * edge;
    if (vol < 0.004) return true;
  }
  // derselbe Sound an derselben Stelle im selben Moment → nur einmal abspielen (eigene Schüsse immer)
  const nowMs = performance.now();
  if (!o.delay && !o.shot) {
    const key = own ? name : name + Math.round(o.pos.x / 3) + '_' + Math.round(o.pos.z / 3);
    if (nowMs - (lastPlayed[key] || 0) < 25) return true;
    lastPlayed[key] = nowMs;
  }
  if (!own && voices.length >= MAX_VOICES) {
    // voll: die leiseste fremde Stimme ausblenden, aber nur, wenn der neue Sound lauter ist
    let q = null; for (const v of voices) if (!v.own && (!q || v.vol < q.vol)) q = v;
    if (!q || q.vol >= vol) return true;
    voices.splice(voices.indexOf(q), 1);
    q.g.gain.setTargetAtTime(0, ctx.currentTime, 0.01); try { q.src.stop(ctx.currentTime + 0.06); } catch (e) { /* schon beendet */ }
  }
  const t = ctx.currentTime + (o.delay || 0) + (o.pos && d > 25 ? d / 343 : 0); // speed of sound
  const src = ctx.createBufferSource(); src.buffer = buf;
  src.playbackRate.value = (o.rate ?? 1) * (o.jitter === false ? 1 : 0.95 + Math.random() * 0.1);
  const g = ctx.createGain(); g.gain.value = vol;
  let node = src;
  if (o.pos) {
    // air absorption: highs fade with distance
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.value = Math.max(500, 20000 * Math.exp(-d / (o.air ?? 90))) * (o.muffle ? 0.4 : 1);
    node.connect(lp); node = lp;
    const pan = ctx.createPanner(); pan.panningModel = 'equalpower'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0; pan.refDistance = 1; pan.maxDistance = 100000;
    if (pan.positionX) { pan.positionX.value = o.pos.x; pan.positionY.value = o.pos.y; pan.positionZ.value = o.pos.z; } else pan.setPosition(o.pos.x, o.pos.y, o.pos.z);
    node.connect(pan); node = pan;
  }
  node.connect(g).connect(own ? ownBus : sfxBus);
  const verb = (o.verb ?? 0) * (o.pos ? Math.min(1, 0.35 + d / 80) : 1);
  if (reverbIn && verb > 0.01) { const vg = ctx.createGain(); vg.gain.value = vol * verb; node.connect(vg).connect(reverbIn); }
  const cut = trimmed.get(buf);
  if (cut) src.start(t, cut.start, cut.dur); else src.start(t);
  const voice = { src, g, vol, own };
  voices.push(voice); src.onended = () => { const i = voices.indexOf(voice); if (i >= 0) voices.splice(i, 1); };
  return true;
}

// weapon tuning: [near sample, far sample, audible range (m), loudness]
const GUN = {
  ar: ['ar', 'far_rifle', 260, 0.75], scar: ['scar', 'far_rifle', 260, 0.75],
  smg: ['smg', 'far_pistol', 170, 0.6], pistol: ['pistol', 'far_pistol', 150, 0.6],
  pump: ['pump', 'far_shotgun', 180, 0.85], sniper: ['sniper', 'far_sniper', 520, 0.9], zapotron: ['sniper', 'far_sniper', 320, 0.7],
  tac: ['pump', 'far_shotgun', 180, 0.8],
  knockback: ['knockback', 'far_shotgun', 180, 0.85], ak47: ['ak47', 'far_rifle', 280, 0.8], famas: ['famas', 'far_rifle', 260, 0.75],
};
const RATE = { zapotron: 1.35, tac: 1.24 };
/** Gunshot. pos = shooter position (omit for the local player). */
export function sfxShot(type, pos = null) {
  if (typeof pos === 'number') pos = null; // legacy signature
  // Tactical Shotgun: assets/sfx/tacpump, unverändert abgespielt. Fehlt die Datei, klingt sie wie bisher (Pump-Sample).
  const own = type === 'tac' && !!pick('tacpump');
  const g = own ? ['tacpump', 'far_shotgun', 180, 0.8] : GUN[type] || GUN.ar;
  if (!pos) {
    const ok = play(g[0], { vol: g[3], verb: 0.35, shot: true, jitter: !own, rate: own ? 1 : RATE[type] || 1 });
    if (type === 'tac' && ok && !own) { noiseHit(0.16, 3200, 0.04, 'bandpass', 2.5, 0.07); noiseHit(0.12, 2100, 0.05, 'bandpass', 2.5, 0.13); } // Verschluss
    if (type === 'pump' && ok) play('pump_cock', { vol: 0.5, delay: 0.38, jitter: false });
    if (ok) return;
    return procShot(type, 1);
  }
  const d = distTo(pos);
  if (d > g[2]) return;
  // blend from the close recording to the mid-distance recording
  const far = d > 45;
  const ok = play(far ? g[1] : g[0], { pos, vol: g[3] * (far ? 1.0 : 0.9), max: g[2], ref: 4, verb: 0.6, air: 110, rate: own && !far ? 1 : RATE[type] || 1 });
  if (!ok) procShot(type, 1 / (1 + d * 0.06) * Math.max(0, 1 - d / g[2]));
}
function procShot(type, v) {
  v *= 0.9;
  if (v < 0.01) return;
  if (type === 'pump' || type === 'tac' || type === 'knockback') { noiseHit(v, 1400, 0.35); tone(70, v * 0.8, 0.25, 'sine', 0, 0.5); }
  else if (type === 'sniper') { noiseHit(v, 2200, 0.6); tone(90, v, 0.4, 'triangle', 0, 0.4); }
  else if (type === 'zapotron') { tone(1400, v * 0.5, 0.5, 'sawtooth', 0, 0.2); noiseHit(v * 0.6, 3000, 0.4, 'bandpass', 2); }
  else if (type === 'smg') { noiseHit(v * 0.7, 2600, 0.09); tone(160, v * 0.3, 0.06, 'square', 0, 0.6); }
  else if (type === 'pistol') { noiseHit(v * 0.7, 2000, 0.13); tone(200, v * 0.3, 0.08, 'triangle', 0, 0.5); }
  else { noiseHit(v * 0.8, 1800, 0.16); tone(120, v * 0.45, 0.1, 'triangle', 0, 0.5); }
}
/** Pickaxe swing / hit. mat: null (air), 'wood' | 'stone' | 'metal'. */
export function sfxPickaxe(mat, pos = null) {
  if (!mat) { if (!play('swing', { pos, vol: 0.35, max: 25 })) noiseHit(0.3, 500, 0.12, 'bandpass', 1.5); return; }
  const n = mat === 'metal' ? 'axe_metal' : mat === 'stone' ? 'axe_stone' : 'axe_wood';
  if (!play(n, { pos, vol: 0.8, max: 55, verb: 0.15 })) { noiseHit(0.5, 900, 0.12, 'bandpass', 1.5); tone(mat === 'metal' ? 1200 : 300, 0.2, 0.1, 'triangle'); }
}
export function sfxCrit() { if (!play('headshot', { vol: 0.35, rate: 1.6 })) { tone(1800, 0.25, 0.12, 'triangle'); tone(2400, 0.15, 0.1, 'sine', 0.02); } }
/** Building placed. mat = 'wood' | 'stone' | 'metal'. */
export function sfxBuild(mat = 'wood', pos = null) {
  if (!play('build_' + (mat || 'wood'), { pos, vol: 0.7, max: 70, ref: 4, verb: 0.2 })) { noiseHit(0.35, 400, 0.15, 'lowpass'); tone(180, 0.2, 0.1, 'triangle', 0, 0.7); }
  play('build_snap', { pos, vol: 0.45, max: 60, ref: 4, verb: 0.15 }); // Fortnite-typischer Whoosh + Pop obendrauf
}
export function sfxPickup() { if (!play('pickup', { vol: 0.7 })) { tone(660, 0.18, 0.08, 'triangle'); tone(990, 0.15, 0.1, 'triangle', 0.05); } else play('equip', { vol: 0.25, delay: 0.05 }); }
export function sfxHitmarker(head) { if (!play(head ? 'headshot' : 'hitmarker', { vol: head ? 0.35 : 0.45, rate: head ? 1.6 : 1.3 })) tone(head ? 2200 : 1500, 0.15, 0.05, 'square'); }
export function sfxHurt() { if (!play('hurt', { vol: 0.7 })) { noiseHit(0.4, 300, 0.2); tone(110, 0.3, 0.2, 'sine', 0, 0.6); } }
export function sfxShieldBreak() { if (!play('shield_break', { vol: 0.6, rate: 1.2 })) { tone(1200, 0.25, 0.3, 'sawtooth', 0, 0.3); noiseHit(0.3, 4000, 0.3, 'highpass'); } }
export function sfxClick() { if (!play('ui_click', { vol: 0.5, jitter: false })) tone(880, 0.1, 0.04, 'square'); }
export function sfxConfirm() { if (!play('ui_confirm', { vol: 0.55, jitter: false })) tone(990, 0.1, 0.08, 'triangle'); }
export function sfxDrop() { if (!play('equip', { vol: 0.6, rate: 0.75, jitter: false })) noiseHit(0.2, 500, 0.1, 'lowpass'); }
export function sfxHover() { if (!play('ui_hover', { vol: 0.25, jitter: false })) tone(1320, 0.04, 0.03, 'sine'); }
export function sfxChestOpen(pos = null) { if (!play('chest_open', { pos, vol: 1, max: 45, ref: 5, verb: 0.1, jitter: false })) for (let i = 0; i < 5; i++) tone(660 * Math.pow(1.26, i), 0.12, 0.25, 'triangle', i * 0.06); }
export function sfxElim() { if (!play('elim', { vol: 0.9, jitter: false })) { tone(330, 0.3, 0.3, 'square', 0, 2); tone(660, 0.2, 0.25, 'square', 0.1, 2); } }
/** Footstep. surface: 'grass' | 'wood' | 'stone'. pos for other players (Fortnite: ~35 m audible). */
export function sfxStep(surface = 'grass', pos = null, vol = 1) {
  const snow = surface === 'snow'; // Schnee: gedämpftes, tieferes Knirschen aus dem Gras-Sample
  if (!play(snow ? 'step_grass' : 'step_' + surface, { rate: snow ? 0.62 : 1, muffle: snow, pos, vol: (pos ? 0.9 : 0.32) * vol, max: 38, ref: 2.5, air: 60 })) if (!pos) noiseHit(0.05, 700, 0.05, 'bandpass', 1);
}
/** Slide: cloth/ground scrape */
export function sfxSlide() { noiseHit(0.32, 900, 0.7, 'bandpass', 0.7); noiseHit(0.18, 300, 0.5); play('step_grass', { vol: 0.4, rate: 0.8 }); }
/** Mantle: hands grab ledge + pull up */
export function sfxMantle() { play('step_wood', { vol: 0.5, rate: 1.25 }); noiseHit(0.12, 1800, 0.18, 'bandpass', 1.2, 0.05); play('swing', { vol: 0.18, rate: 0.7 }); }
export function sfxLand(pos = null) { play('step_' + 'wood', { pos, vol: pos ? 0.8 : 0.45, rate: 0.7, max: 30 }); }
/** Abzug ohne Munition */
export function sfxDry() { noiseHit(0.22, 3400, 0.025, 'bandpass', 3); tone(950, 0.07, 0.03, 'square'); }
/** eine Schrotpatrone nachladen */
export function sfxShell() { noiseHit(0.26, 1500, 0.05, 'bandpass', 2.2); noiseHit(0.3, 2900, 0.045, 'bandpass', 3, 0.085); tone(230, 0.12, 0.05, 'triangle', 0.085); }
export function sfxReload(type = 'ar') {
  if (type === 'tac') { noiseHit(0.2, 1200, 0.06, 'bandpass', 2); return; } // Patronen klicken einzeln (sfxShell)
  const n = type === 'pump' ? 'pump_cock' : type === 'pistol' || type === 'smg' || type === 'knockback' ? 'reload_pistol' : 'reload_ar';
  if (!play(n, { vol: 0.55, jitter: false })) { tone(400, 0.1, 0.05, 'square'); tone(300, 0.1, 0.05, 'square', 0.25); tone(500, 0.1, 0.05, 'square', 0.6); }
}
export function sfxStormWarn() { play('storm', { vol: 0.8, jitter: false, delay: 0.01 }); }
export function sfxBoom(pos) {
  const d = distTo(pos);
  if (d > 90) return;
  const v = Math.max(0, 1 - d / 90);
  vizEmit('boom', pos, d, 90);
  noiseHit(0.7 * v, 800, 0.45);
  tone(90, 0.6 * v, 0.35, 'sine', 0, 0.4);
}
export function sfxHeal() { if (!play('heal', { vol: 0.8, jitter: false })) tone(520, 0.12, 0.3, 'sine', 0, 1.5); }
export function sfxVictory() {
  if (play('victory', { vol: 1, jitter: false })) return;
  const notes = [523, 659, 784, 1047, 784, 1047, 1319];
  notes.forEach((n, i) => { tone(n, 0.25, 0.4, 'triangle', i * 0.14); tone(n / 2, 0.15, 0.4, 'sine', i * 0.14); });
}
export function sfxBusHorn() { if (!play('bus_horn', { vol: 0.9, jitter: false })) { tone(330, 0.25, 0.5, 'sawtooth'); tone(415, 0.25, 0.5, 'sawtooth'); } }
export function setWind(v) { if (windGain) windGain.gain.setTargetAtTime(v * 0.35, ctx.currentTime, 0.2); }
export function setStorm(v) { if (stormGain) stormGain.gain.setTargetAtTime(v * 0.6, ctx.currentTime, 0.3); }
export function setChest(v) { if (chestGain) chestGain.gain.setTargetAtTime(v, ctx.currentTime, 0.2); }

// Lobby music: 38-s-Loop (assets/sfx/lobby_music.mp3, eigene Komposition, siehe tools/synth_sounds.py).
// Fallback: einfacher Synth-Akkord-Loop, falls die Datei nicht geladen werden kann.
let lobbySrc = null, lobbyGain = null, lobbyWait = null;
function startSampleMusic() {
  const buf = pick('lobby_music');
  if (!buf || !ctx) return false;
  lobbySrc = ctx.createBufferSource(); lobbySrc.buffer = buf; lobbySrc.loop = true;
  lobbyGain = ctx.createGain();
  lobbyGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  lobbyGain.gain.linearRampToValueAtTime(2.8, ctx.currentTime + 2.5); // musicBus ist auf 0.35 skaliert → 2.8 ≈ Lautstärke 1:1
  lobbySrc.connect(lobbyGain).connect(musicBus);
  lobbySrc.start();
  return true;
}
export function startLobbyMusic() {
  if (!ctx || musicTimer || lobbySrc || lobbyWait) return;
  if (startSampleMusic()) return;
  let tries = 0; // Samples laden asynchron → kurz warten, dann Fallback
  lobbyWait = setInterval(() => {
    tries++;
    if (startSampleMusic()) { clearInterval(lobbyWait); lobbyWait = null; }
    else if (tries > 25) { clearInterval(lobbyWait); lobbyWait = null; startProcMusic(); }
  }, 200);
}
function startProcMusic() {
  if (!ctx || musicTimer) return;
  const chords = [[261.6, 329.6, 392], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7]];
  let i = 0;
  const play = () => {
    const ch = chords[i++ % chords.length];
    const t = ctx.currentTime;
    for (const f of ch) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f / 2;
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
      o.connect(fl).connect(g).connect(musicBus); o.start(t); o.stop(t + 2.4);
    }
    for (let k = 0; k < 4; k++) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = ch[k % 3] * 2;
      const g = ctx.createGain(); env(g, t + k * 0.5, 0.01, 0.06, 0.4);
      o.connect(g).connect(musicBus); o.start(t + k * 0.5); o.stop(t + k * 0.5 + 0.5);
    }
  };
  play();
  musicTimer = setInterval(play, 2000);
}
export function stopLobbyMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  if (lobbyWait) { clearInterval(lobbyWait); lobbyWait = null; }
  if (lobbySrc && ctx) {
    const s = lobbySrc, g = lobbyGain; lobbySrc = lobbyGain = null;
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + 0.6);
    s.stop(t + 0.7);
  }
}

// Emote music: short procedural groove per emote (kick, hat, bass + lead), loops while dancing
let emoteTimer = null;
const GROOVES = {
  ...Object.fromEntries(DANCES.map((d) => [d.id, d])),
  dance: { bpm: 126, bass: [55, 55, 65.4, 73.4], lead: [440, 0, 523, 0, 587, 523, 440, 0] },
  floss: { bpm: 112, bass: [49, 49, 58.3, 65.4], lead: [392, 466, 0, 523, 0, 466, 392, 0] },
  takel: { bpm: 120, bass: [41.2, 41.2, 49, 55], lead: [330, 0, 330, 392, 0, 330, 294, 0] },
  wave: { bpm: 100, bass: [65.4], lead: [523, 659, 784, 0] },
  clap: { bpm: 70, bass: [0], lead: [0] },
  salute: { bpm: 90, bass: [0], lead: [392, 0, 392, 523, 0, 0, 0, 0] },
};
export function sfxEmote(id) {
  stopEmoteMusic();
  if (!ctx) return;
  const g = GROOVES[id] || GROOVES.dance;
  const beat = 60 / g.bpm;
  let step = 0;
  const bar = () => {
    const t0 = ctx.currentTime + 0.02;
    for (let i = 0; i < 8; i++) {
      const t = t0 + i * beat / 2, d = t - ctx.currentTime;
      if (id === 'clap') { if (i % 4 === 0) noiseHit(0.5, 1800, 0.12, 'bandpass', 1.2, d); continue; }
      if (i % 2 === 0) { tone(110, 0.45, 0.16, 'sine', d, 0.35); }
      noiseHit(i % 2 ? 0.1 : 0.05, 8000, 0.04, 'highpass', 0.7, d);
      if (i === 2 || i === 6) noiseHit(0.22, 1800, 0.12, 'bandpass', 0.9, d);
      const bf = g.bass[(step + Math.floor(i / 2)) % g.bass.length];
      if (bf && i % 2 === 0) tone(bf * 2, 0.16, beat * 0.9, 'sawtooth', d);
      const lf = g.lead[i % g.lead.length];
      if (lf) tone(lf, 0.07, beat * 0.45, 'square', d);
    }
    step += 4;
  };
  bar();
  emoteTimer = setInterval(bar, beat * 4 * 1000);
}
export function stopEmoteMusic() { if (emoteTimer) { clearInterval(emoteTimer); emoteTimer = null; } }
