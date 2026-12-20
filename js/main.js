import './friends.js';
import './settingsskin.js';
import './lobbyskin.js';
import './pauseskin.js';
import './dialogskin.js';
import './lockerskin.js';
import './soundviz.js';
import './mobile.js';
import { initGamepad, padUpdate } from './gamepad.js';
import * as THREE from 'three';
import { makeTextures } from './textures.js';
import { World } from './world.js';
import { Atmosphere } from './atmosphere.js';
import { CHAR } from './charmesh.js';
import { Match } from './game.js';
import { HUD } from './hud.js';
import { WIN_BUCKS } from './pass.js';
import { Lobby } from './lobby.js';
import { loadPeople } from './people.js';
import { input, initInput, endFrame, unlock, tryLock } from './input.js';
import { net, initNet } from './net.js';
import { makeItemModel } from './models.js';
import { MAX_PLAYERS } from './config.js';
import * as SFX from './audio.js';
import { settings, onSettings, VIEW, CROSSHAIR_COLORS } from './settings.js';
import { SettingsUI } from './settingsui.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const loadEl = document.getElementById('loading');
const loadTxt = document.getElementById('load-txt');
const loadBar = document.getElementById('load-bar');
const step = (txt, p) => new Promise((r) => { loadTxt.textContent = txt; loadBar.style.width = p + '%'; setTimeout(r, 30); });

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const params = new URLSearchParams(location.search);
const PRESETS = { low: 0, medium: 1, high: 2, epic: 3 };
const forcedLow = params.has('low');
let quality = forcedLow ? 0 : settings.preset === 'auto' ? 2 : PRESETS[settings.preset];
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfe0ff, 180, 950);
const camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.1, 2400);
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a7a3a, 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2dc, 2.4);
sun.position.set(120, 200, 80);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 600 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

const app = { renderer, scene, camera, sun, match: null, world: null, hud: null, lobby: null, settings };
window.app = app;

// ---------- post processing (bloom + Fortnite-like grade) ----------
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1.18 }, contrast: { value: 1.06 }, vig: { value: 0.32 }, lift: { value: new THREE.Vector3(0.0, 0.004, 0.012) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, contrast, vig; uniform vec3 lift; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 col = mix(vec3(l), c.rgb, sat); col = (col - 0.18) * contrast + 0.18; col += lift;
      vec2 d = vUv - 0.5; col *= 1.0 - vig * smoothstep(0.35, 0.85, length(d * vec2(1.25, 1.0)));
      gl_FragColor = vec4(max(col, 0.0), c.a); }`,
};
// guards the bloom chain against NaN/Inf pixels (they would smear into black blocks)
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      if (any(isnan(c)) || any(isinf(c))) { vec2 o = vec2(1.5) / vec2(textureSize(tDiffuse, 0));
        c = vec4(0.0); float n = 0.0;
        for (int i = 0; i < 4; i++) { vec2 d = i == 0 ? vec2(o.x, 0.0) : i == 1 ? vec2(-o.x, 0.0) : i == 2 ? vec2(0.0, o.y) : vec2(0.0, -o.y);
          vec4 s = texture2D(tDiffuse, vUv + d); if (!(any(isnan(s)) || any(isinf(s)))) { c += s; n += 1.0; } }
        c = n > 0.0 ? c / n : vec4(0.5, 0.6, 0.7, 1.0); }
      gl_FragColor = clamp(c, 0.0, 32.0); }`,
};
let composer = null, renderPass = null, bloomPass = null, gradePass = null;
function ensureComposer() {
  if (composer) return;
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
  renderPass = new RenderPass(scene, camera);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.45, 0.92);
  gradePass = new ShaderPass(GradeShader);
  composer.addPass(renderPass); composer.addPass(new ShaderPass(SanitizeShader)); composer.addPass(bloomPass); composer.addPass(gradePass); composer.addPass(new OutputPass());
}
let usePost = false;
const LOBBY_GRADE = { exp: 1.08, sat: 1.18, con: 1.06 };
app.render = (sc = scene, cam = camera) => {
  // Lobby behält ihren bisherigen Look, nur das Match nutzt Tageszeit-Werte
  const G = sc === scene && app.atmo ? app.atmo.grade : LOBBY_GRADE;
  renderer.toneMappingExposure = G.exp;
  // Umrisslicht der Figuren: in der Lobby fest, im Match passend zum Himmel
  if (G === LOBBY_GRADE) { CHAR.uRim.value = 0.16; CHAR.uFill.value = 0; CHAR.uRimCol.value.setRGB(0.7, 0.8, 1); }
  else { CHAR.uRim.value = 0.18 + 0.12 * G.night; CHAR.uFill.value = 0.28 * Math.max(0, G.night - 0.25) / 0.75; CHAR.uRimCol.value.copy(G.sky).multiplyScalar(0.8 + 0.9 * G.night); }
  if (gradePass) { const u = gradePass.uniforms; u.sat.value = G.sat; u.contrast.value = G.con; u.vig.value = G === LOBBY_GRADE ? 0.32 : 0.24; u.lift.value.set(0, 0.004, 0.012).multiplyScalar(G === LOBBY_GRADE ? 1 : 0.25 * G.light); }
  if (usePost) { renderPass.scene = sc; renderPass.camera = cam; composer.render(); }
  else renderer.render(sc, cam);
};

let shadowSize = 0;
function applySettings() {
  const scale = settings.renderScale / 100;
  const pr = [0.6, Math.min(devicePixelRatio, 1), Math.min(devicePixelRatio, 1.5), Math.min(devicePixelRatio, 2)][quality] * scale;
  renderer.setPixelRatio(Math.max(0.35, pr));
  renderer.setSize(innerWidth, innerHeight);
  const shadows = settings.shadows && quality > 0;
  const size = [0, 1024, 2048, 4096][quality];
  if (renderer.shadowMap.enabled !== shadows || size !== shadowSize) {
    renderer.shadowMap.enabled = shadows; shadowSize = size;
    if (size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((mm) => (mm.needsUpdate = true)); });
    if (app.lobby?.scene) app.lobby.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((mm) => (mm.needsUpdate = true)); });
  }
  const v = VIEW[settings.viewDistance] || VIEW.far;
  if (app.atmo) { app.atmo.fogNear = v.fogNear; app.atmo.fogFar = v.fogFar; }
  camera.far = v.far; camera.updateProjectionMatrix();
  if (app.world) app.world.grass.setQuality(quality, v.grass);
  usePost = quality >= 1 && (settings.bloom || settings.colorBoost);
  if (usePost) {
    ensureComposer();
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth, innerHeight);
    bloomPass.enabled = settings.bloom && quality >= 2;
    gradePass.enabled = settings.colorBoost;
  }
  SFX.setMasterVolume(settings.master); SFX.setMusicVolume(settings.music);
  document.documentElement.style.setProperty('--ch', CROSSHAIR_COLORS[settings.crosshair] || '#fff');
  document.body.classList.toggle('nofps', !settings.showFps);
}
const applyQuality = applySettings;
onSettings(() => {
  if (!forcedLow) quality = settings.preset === 'auto' ? Math.max(quality, 0) : PRESETS[settings.preset];
  if (settings.preset === 'auto' && app._lastPreset !== 'auto') quality = 2;
  app._lastPreset = settings.preset;
  applySettings();
});
app._lastPreset = settings.preset;

// ---------- item icons (rendered once, cached) ----------
const iconCache = new Map();
let iconR = null, iconScene = null, iconCam = null;
app.iconFor = (it) => {
  const key = it.kind + ':' + it.type + ':' + (it.kind === 'weapon' ? it.rarity : 0);
  if (iconCache.has(key)) return iconCache.get(key);
  if (!iconR) {
    iconR = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    iconR.setSize(128, 128); iconR.setPixelRatio(1);
    iconR.outputColorSpace = THREE.SRGBColorSpace;
    iconScene = new THREE.Scene();
    iconScene.add(new THREE.HemisphereLight(0xffffff, 0x666688, 2.2));
    const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(2, 3, 4); iconScene.add(d);
    iconCam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  }
  const m = makeItemModel(it);
  const box = new THREE.Box3().setFromObject(m);
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  m.position.sub(c);
  const g = new THREE.Group(); g.add(m);
  if (it.kind === 'weapon') g.rotation.set(0.15, -0.55, 0.35); else g.rotation.set(0.35, 0.6, 0);
  iconScene.add(g);
  const r = Math.max(s.x, s.y, s.z) * 0.62;
  iconCam.position.set(0, 0, r / Math.tan((15 * Math.PI) / 180) + 0.05);
  iconCam.lookAt(0, 0, 0);
  iconR.render(iconScene, iconCam);
  const url = iconR.domElement.toDataURL();
  iconScene.remove(g);
  iconCache.set(key, url);
  return url;
};

// auto quality: drop resolution/shadows if the game runs slowly
let slowN = 0;
app.onFps = (fps) => {
  if (quality === 0 || !app.match || settings.preset !== 'auto') return;
  slowN = fps < 32 ? slowN + 1 : 0;
  if (slowN >= 6) { slowN = 0; quality--; applyQuality(); app.hud.toast(quality === 1 ? 'Graphics: Medium (auto)' : 'Graphics: Low (auto)'); }
};
app.setVolume = (v) => SFX.setMasterVolume(v);
app.openSettings = (onClose) => app.settingsUI.show(onClose);
app.togglePause = (v) => {
  const m = app.match; if (!m) return;
  m.paused = v === undefined ? !m.paused : v;
  app.hud.setPause(m.paused);
  if (!m.paused) tryLock(); else unlock();
};

app.startMatch = (d) => {
  app.lobby.hide();
  // the lobby P2P room stays open; match traffic is filtered by roster
  const online = !!(net.online && net.room && d.roster.length > 1);
  app.world.reset();
  app.match = new Match(app, { seed: d.seed, t0: d.t0, selfId: net.selfId, hostId: d.host, roster: d.roster, maxPlayers: MAX_PLAYERS, online, mode: d.mode || 'solo', matchId: d.matchId || (d.seed >>> 0).toString(36) + Math.floor(d.t0 / 1000).toString(36) });
  app.lobby.profile.matches++;
  app.lobby.save();
  input.enabled = true;
  canvas.classList.add('ingame');
  SFX.sfxBusHorn();
};

/** Sieg gutschreiben: 50 Bucks, genau einmal pro Match und sofort gespeichert. */
app.payWin = (m) => { if (!m.result?.victory || m.winPaid) return; m.winPaid = true; const p = app.lobby.profile; p.wins++; p.bucks += WIN_BUCKS; app.lobby.save(); };

app.returnToLobby = () => {
  const m = app.match;
  if (m) {
    const p = app.lobby.profile;
    if (m.rebirth) m.settleRebirth(m.result?.place || (m.duo ? m.aliveTeams().size : m.aliveCount())); // vorzeitig verlassen zählt als ausgeschieden
    p.kills += m.stats.kills;
    app.payWin(m);
    const place = m.duo ? (m.result?.place || m.aliveTeams().size) * m.teamSize : m.result?.place || m.aliveCount(); // Teams auf Spieler umrechnen
    app.lobby.addXp(10 + m.stats.kills * 15 + Math.max(0, MAX_PLAYERS - place) * 2 + (m.result?.victory ? 50 : 0));
    m.dispose();
  }
  app.match = null;
  app.hud.exit();
  input.enabled = false;
  canvas.classList.remove('ingame');
  unlock();
  app.lobby.show();
};

// deterministic stepping hook for automated tests
window.advanceTime = (ms) => {
  const m = app.match; if (!m) return;
  const n = Math.max(1, Math.round(ms / 33));
  for (let i = 0; i < n; i++) { app.timeSkew = (app.timeSkew || 0) + 33; m.update(0.033, performance.now() / 1000); updateWorld(0.033, performance.now() / 1000); if (i === 0) endFrame(); }
  app.render();
};
window.render_game_to_text = () => (app.match ? app.match.toText() : JSON.stringify({ screen: 'lobby', queued: app.lobby?.queued }));

// ---------- boot ----------
async function boot() {
  await step('Loading fonts…', 5);
  try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* */ }
  await step('Connecting to matchmaking…', 12);
  const netP = initNet(), peopleP = loadPeople((k) => { if (k < 1 && loadTxt.textContent.startsWith('Loading characters')) loadBar.style.width = 80 + k * 14 + '%'; });
  await step('Generating textures…', 20);
  makeTextures();
  await step('Building the island…', 35);
  app.world = new World(scene);
  app.atmo = new Atmosphere(scene, sun, hemi);
  await step('Preparing HUD…', 80);
  app.hud = new HUD(app);
  app.settingsUI = new SettingsUI(app);
  initInput(canvas);
  initGamepad();
  await step('Loading characters…', 82);
  await peopleP;
  await netP;
  await step('Entering lobby…', 95);
  app.lobby = new Lobby(app);
  applySettings();
  // warm-up compile for world shaders
  camera.position.set(0, 120, 200); camera.lookAt(0, 0, 0);
  renderer.compile(scene, camera);
  loadEl.classList.add('done');
  setTimeout(() => loadEl.remove(), 600);
  app.lobby.show();
  document.addEventListener('pointerdown', () => SFX.initAudio(), { once: true });
  requestAnimationFrame(loop);
}

function toggleMap(m) {
  m.mapOpen = !m.mapOpen;
  app.hud.setMap(m.mapOpen);
  if (m.mapOpen) unlock(); else tryLock();
}
window.addEventListener('mousedown', (e) => {
  const m = app.match;
  if (m && !m.paused && !m.invOpen && !app.settingsUI?.open && 'Mouse' + e.button === app.settings.keys.map) toggleMap(m);
});
window.addEventListener('keydown', (e) => {
  const m = app.match;
  if (!m) return;
  if (e.code === app.settings.keys.map && !m.paused && !m.invOpen) toggleMap(m);
  if (e.code === app.settings.keys.inventory && !app.settingsUI?.open) { e.preventDefault(); if (!e.repeat && !m.paused) app.hud.invUI.toggle(); }
  if (app.settingsUI?.open) return;
  if (m.invOpen && e.code === 'Escape') { app.hud.invUI.close(); return; }
  if (e.code === 'Escape' || (e.code === 'KeyP' && !Object.values(app.settings.keys).includes('KeyP'))) { if (m.mapOpen) { m.mapOpen = false; app.hud.setMap(false); tryLock(); } else if (performance.now() - (app._plT || 0) > 300) app.togglePause(); }
});
document.addEventListener('pointerlockchange', () => {
  const m = app.match;
  if (m && !document.pointerLockElement && !m.paused && !m.over && !m.invOpen && !m.mapOpen && input._wasLocked) app.togglePause(true);
  input._wasLocked = !!document.pointerLockElement;
  app._plT = performance.now();
});

function grabMouse(e) {
  const m = app.match;
  if (!e.isTrusted || !m || m.paused || m.over || m.result || m.invOpen || m.mapOpen || app.settingsUI?.open || input.locked || e.code === 'Escape' || e.target === canvas) return;
  tryLock();
}
window.addEventListener('keydown', grabMouse);
window.addEventListener('mousedown', grabMouse);

const updateWorld = app.updateWorld = (dt, t) => {
  const m = app.match, p = camera.position;
  app.world.update(dt, t, camera);
  app.atmo.update(dt, t, m.mt, camera, m.storm.state.shown && m.storm.outside(p.x, p.z));
};

let last = performance.now(), prev = last;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const t = now / 1000;
  app.hitch = now - prev > 350; prev = now; // nach einem langen Ruckler aufgestaute Mausbewegung verwerfen
  try {
    padUpdate(dt);
    if (app.match) {
      app.match.update(dt, t);
      updateWorld(dt, t);
      app.render();
    } else {
      app.lobby.render(renderer, dt, t);
    }
  } catch (err) { console.error(err); }
  endFrame();
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  if (composer) composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  app.lobby && app.lobby.resize();
});

boot().catch((e) => { console.error(e); loadTxt.textContent = 'Error: ' + e.message; });
