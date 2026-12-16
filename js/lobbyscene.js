// Lobby-Kulisse: Waldlichtung zur blauen Stunde mit Blockhütte, echten Tannen, Feuer und (im Dezember) Schnee und Weihnachtsdeko.
// Alles wird im Code gebaut, es werden keine zusätzlichen Dateien geladen. Maße in Metern, Kamera steht bei z = 6,77.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX } from './textures.js';
import { pineGeo, trunkGeo, rockGeo } from './nature.js';
import { characterAssets } from './charmesh.js';
import { SKINS } from './config.js';
import { mulberry32 } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const rep = (t, x, y, rot = 0) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(x, y); c.rotation = rot; c.needsUpdate = true; return c; };
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
const GY = 0.12; // Bodenhöhe an der Bühne

// ---------- Himmel: Dämmerung, Sterne, Wolken und verschneite Berge ----------
function skyMaterial(snow) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { tN: { value: TEX.noise }, uT: { value: 0 }, uSnow: { value: snow ? 1 : 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tN; uniform float uT, uSnow; varying vec3 vD;
      float n(vec2 p){ return texture2D(tN, p).r; }
      float ridge(float a, float f, float s){ float h = 0.0, k = 0.5; for (int i = 0; i < 6; i++) { h += (1.0 - abs(texture2D(tN, vec2(a * f, s + float(i) * 0.13)).r * 2.0 - 1.0)) * k; f *= 2.03; k *= 0.5; } return h; }
      void main(){
        vec3 d = normalize(vD); float y = max(d.y, 0.0), a = atan(d.x, -d.z);
        vec3 top = vec3(0.020, 0.045, 0.125), mid = vec3(0.10, 0.19, 0.40), low = mix(vec3(0.95, 0.50, 0.26), vec3(0.62, 0.40, 0.42), uSnow);
        float west = exp(-pow((a - 0.42) / 0.75, 2.0));
        vec3 c = mix(mid, top, smoothstep(0.12, 0.62, y)); c = mix(mix(vec3(0.20, 0.28, 0.46), low, 0.25 + 0.75 * west), c, smoothstep(0.0, 0.24, y));
        vec2 q = vec2(a * 0.35, y * 1.5);
        float cl = n(q * vec2(0.9, 2.4) + uT * 0.0012) * 0.6 + n(q * vec2(2.3, 6.0) - uT * 0.002) * 0.3 + n(q * vec2(6.0, 14.0)) * 0.1;
        float cm = smoothstep(0.50, 0.72, cl) * smoothstep(0.02, 0.16, y);
        c = mix(c, mix(vec3(0.10, 0.13, 0.22), vec3(0.85, 0.46, 0.36), west * (1.0 - smoothstep(0.05, 0.40, y))), cm * 0.75);
        vec2 sp = vec2(a * 60.0, d.y * 90.0); vec2 ip = floor(sp); float h = fract(sin(dot(ip, vec2(12.9898, 78.233))) * 43758.5453);
        float st = step(0.985, h) * smoothstep(0.32, 0.0, length(fract(sp) - 0.5)) * (0.6 + 0.4 * sin(uT * 2.0 + h * 900.0)); c += st * (1.0 - cm) * smoothstep(0.12, 0.35, y) * vec3(0.8, 0.9, 1.0);
        // zwei Bergketten mit Schneeflanken
        for (int i = 0; i < 2; i++) { float f = float(i), h1 = (0.052 + 0.115 * pow(ridge(a, 0.11 + f * 0.07, 0.31 + f * 0.37), 1.8)) * (1.0 - f * 0.42);
          if (d.y < h1) { float e = ridge(a + 0.004, 0.11 + f * 0.07, 0.31 + f * 0.37) - ridge(a - 0.004, 0.11 + f * 0.07, 0.31 + f * 0.37), det = n(vec2(a * 2.6, d.y * 7.0 + f)) * 0.65 + n(vec2(a * 8.0, d.y * 19.0)) * 0.35;
            float lit = clamp(0.5 - e * 5.0 + (det - 0.5) * 0.9, 0.0, 1.0), sn = smoothstep(0.35, 0.6, det + (d.y / h1 - 0.5) * (0.6 + 0.6 * uSnow) + uSnow * 0.12);
            vec3 rock = mix(vec3(0.028, 0.042, 0.075), vec3(0.075, 0.085, 0.12), lit), sc = mix(vec3(0.085, 0.13, 0.25), vec3(0.50, 0.43, 0.50), lit * (0.35 + 0.65 * west));
            vec3 m = mix(rock, sc, sn); c = mix(m, vec3(0.22, 0.26, 0.40) + low * 0.12 * west, (1.0 - f) * 0.42 + 0.35 * (1.0 - smoothstep(0.0, 0.10, d.y))); } }
        c = mix(c, vec3(0.11, 0.15, 0.25), smoothstep(0.02, -0.10, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ---------- Boden ----------
const noise2 = (() => { const r = mulberry32(91), P = Array.from({ length: 4096 }, () => r()); const at = (x, y) => P[((x & 63) << 6) | (y & 63)]; return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t; }; })();
const CABIN = { x: -3.3, z: -17.5, ry: 0.42 };
export function groundH(x, z) {
  const r = Math.hypot(x, z * 0.8), out = THREE.MathUtils.smoothstep(r, 2.6, 8), back = Math.max(0, -z - 20);
  const cab = THREE.MathUtils.smoothstep(Math.hypot(x - CABIN.x, z - CABIN.z), 3, 5.5);
  return GY + ((noise2(x * 0.45 + 9, z * 0.45) - 0.42) * 0.5 + (noise2(x * 1.3, z * 1.3 + 5) - 0.5) * 0.12) * out * cab + back * back * 0.0065 + Math.max(0, Math.abs(x) - 8) * 0.05 * out;
}
function groundMesh(snow) {
  const g = new THREE.PlaneGeometry(150, 110, 1, 1), N = 190, M = 170, pos = [], idx = [];
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, v = j / M, x = Math.sign(u) * (Math.abs(u) * 9 + Math.pow(Math.abs(u), 4) * 62), z = 8 - v * 22 - Math.pow(v, 4) * 66; pos.push(x, groundH(x, z) + (snow ? (noise2(x * 4, z * 4) - 0.5) * 0.018 : 0), z); }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
  g.dispose(); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals();
  const m = std({ color: 0xffffff, roughness: 0.9 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tN: { value: TEX.noise }, tG: { value: TEX.ground } });
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform sampler2D tN, tG; float gB;
      vec3 bumpN(vec3 n, vec3 p, float h, float s){ vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - s * g); }`)
      .replace('#include <map_fragment>', snow ? `
        float a = texture2D(tN, vWp.xz * 0.11).r, b = texture2D(tN, vWp.xz * 0.47).g, c2 = texture2D(tG, vWp.xz * 0.9).a;
        gB = a * 0.10 + b * 0.045 + c2 * 0.014; diffuseColor.rgb = mix(vec3(0.66, 0.73, 0.86), vec3(0.90, 0.93, 0.98), a * 0.6 + b * 0.4);
        // plattgetretener Platz vor der Hütte
        float path = smoothstep(1.5, 0.5, abs(vWp.x + 0.35 + vWp.z * -0.12 + (a - 0.5) * 0.8) ) * smoothstep(-15.5, -13.0, vWp.z) * smoothstep(-0.5, -2.2, vWp.z);
        diffuseColor.rgb *= 1.0 - path * (0.10 + 0.22 * smoothstep(0.45, 0.65, b)); gB -= path * b * 0.05;` : `
        vec4 gt = texture2D(tG, vWp.xz * 0.36), g2 = texture2D(tG, vWp.xz * 0.11); float a = texture2D(tN, vWp.xz * 0.09).r, b = texture2D(tN, vWp.xz * 0.4).g;
        float path = smoothstep(0.35, 0.65, smoothstep(4.2, 1.6, length(vWp.xz * vec2(1.0, 0.8))) + (b - 0.5) * 0.8);
        vec3 gr = mix(vec3(0.085, 0.13, 0.035), vec3(0.20, 0.23, 0.07), a) * (0.35 + gt.r * 1.2), di = mix(vec3(0.14, 0.095, 0.06), vec3(0.27, 0.19, 0.12), g2.g) * (0.4 + gt.g * 1.1);
        diffuseColor.rgb = mix(gr, di, path); gB = mix(gt.r * 0.05, gt.g * 0.03, path);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = bumpN(normal, -vViewPosition, gB, 1.0 / (1.0 + length(vViewPosition) * 0.03));')
      .replace('#include <opaque_fragment>', snow ? `{ vec2 sp = vWp.xz * 70.0; vec2 ip = floor(sp); float h = fract(sin(dot(ip, vec2(41.3, 289.1))) * 43758.5), v = fract(h * 57.0 + dot(normalize(vViewPosition), vec3(13.0, 7.0, 9.0)));
          outgoingLight += step(0.982, h) * smoothstep(0.35, 0.0, length(fract(sp) - 0.5)) * smoothstep(0.75, 1.0, v) * reflectedLight.directDiffuse * 5.0 * smoothstep(11.0, 5.0, length(vViewPosition)); }
        #include <opaque_fragment>` : '#include <opaque_fragment>');
  };
  const me = new THREE.Mesh(G, m); me.receiveShadow = true; return me;
}

// ---------- Tannen ----------
function pineMaterial(snow) {
  const m = new THREE.MeshLambertMaterial({ map: TEX.needles, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, color: snow ? 0x3f6a4c : 0x4c7a3c }); m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tN = { value: TEX.noise }; sh.vertexShader = 'varying vec3 vWp; varying float vUp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (instanceMatrix * vec4(position, 1.0)).xyz; vUp = color.r;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vWp; varying float vUp; uniform sampler2D tN;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        ${snow ? 'float s = texture2D(tN, vWp.xz * 0.33 + vWp.y * 0.21).r * 0.55 + texture2D(tN, vWp.xy * 1.1).g * 0.45; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.87, 0.97) * (0.45 + 0.6 * vUp), smoothstep(0.50, 0.68, s + (vUp - 0.8) * 0.25) * 0.85);' : ''}`);
  };
  return m;
}
const inst = (geo, mat, list, cast = true) => { const im = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach(([x, z, s, ry, sy], i) => { o.position.set(x, groundH(x, z) - 0.05, z); o.rotation.set(0, ry, 0); o.scale.set(s, s * (sy || 1), s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false; return im; };

const dot = () => canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });

export class LobbyScene {
  constructor(renderer, xmas) {
    this.xmas = xmas; this.r = mulberry32(12); this.bulbs = []; this.flick = [];
    const s = this.scene = new THREE.Scene(); this.sky = skyMaterial(xmas);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), this.sky); dome.renderOrder = -10; dome.frustumCulled = false; s.add(dome);
    s.fog = new THREE.FogExp2(xmas ? 0x3a4a6c : 0x46506a, 0.0155);
    // Umgebungslicht aus dem eigenen Himmel, damit Metall, Stoff und Schnee echte Spiegelungen haben
    try { const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.sky)); s.environment = pm.fromScene(es, 0.03).texture; s.environmentIntensity = 1.15; pm.dispose(); } catch (e) { /* ohne Spiegelungen weiter */ }
    this.lights(); s.add(groundMesh(xmas));
    this.forest(); this.cabin(); this.plates(); this.fire(2.25, -4.3); this.props(); this.particles();
    if (xmas) this.christmas();
  }

  lights() {
    const s = this.scene, X = this.xmas;
    s.add(new THREE.HemisphereLight(X ? 0x9db8ea : 0xa8b4d8, X ? 0x66708e : 0x3a3226, 0.75));
    // warmes Hauptlicht von vorne rechts (wie eine große Laterne), kaltes Himmelslicht als Kante von hinten
    const key = new THREE.SpotLight(0xffe2bf, 100, 16, 0.5, 0.75, 1.7); key.position.set(3.1, 4.6, 5.2); key.target.position.set(0, 0.9, -0.5);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025; key.shadow.radius = 5; key.shadow.camera.near = 1; key.shadow.camera.far = 18; s.add(key, key.target);
    const rim = new THREE.DirectionalLight(0x9cc0ff, 1.9); rim.position.set(-4, 5.5, -6); s.add(rim);
    const rim2 = new THREE.DirectionalLight(0xff9d6a, 0.9); rim2.position.set(7, 2.6, -9); s.add(rim2);
    const fill = new THREE.DirectionalLight(0xbfd2ff, 0.55); fill.position.set(-4, 2.2, 6); s.add(fill);
  }

  forest() {
    const r = this.r, near = [], far = [], bark = std({ map: rep(TEX.bark, 1, 1), normalMap: rep(TEX.barkN, 1, 1), color: 0x8a7462 });
    near.push([-5.6, -10.2, 0.50, 1.2], [3.3, -12.6, 0.50, 4.0], [5.2, -10.4, 0.60, 2.2], [1.55, -18.5, 0.55, 5.5], [-8.4, -16, 0.75, 0.4], [7.4, -14, 0.8, 3]);
    for (let i = 0; i < 400 && far.length < 95; i++) { const z = -19 - r() * 42, x = (r() - 0.5) * (22 + -z * 1.25); if (Math.hypot(x - CABIN.x, z - CABIN.z) < 5.5 || far.some((f) => Math.hypot(f[0] - x, f[1] - z) < 1.7)) continue; far.push([x, z, 0.5 + r() * 0.5, r() * 6, 0.9 + r() * 0.35]); }
    const m = pineMaterial(this.xmas);
    this.scene.add(inst(pineGeo(17, 1.75), m, near), inst(pineGeo(11, 1.1), m, far, false), inst(trunkGeo(), bark, near), inst(trunkGeo(true), bark, far, false)); this.near = near;
    const rk = std({ color: this.xmas ? 0x7c828c : 0x77736a, roughness: 0.95 }), rocks = inst(rockGeo(), rk, [[-2.5, -3.9, 0.34, 1], [-2.95, -3.5, 0.2, 2], [3.4, -4.4, 0.36, 3], [4.6, -6.5, 0.6, 0.3]]); this.scene.add(rocks);
    if (this.xmas) { const cap = new THREE.SphereGeometry(1, 20, 8, 0, 6.2832, 0, 1.25).scale(0.98, 0.5, 0.98).translate(0, 0.36, 0); this.scene.add(inst(cap, std({ color: 0xe9f0fb }), [[-2.5, -3.9, 0.33, 1], [-2.95, -3.5, 0.2, 2], [3.4, -4.4, 0.35, 3], [4.6, -6.5, 0.58, 0.3]])); }
  }

  // Blockhütte aus runden Stämmen mit leuchtenden Fenstern
  cabin() {
    const g = new THREE.Group(), r = this.r, W = 4.6, D = 3.4, R = 0.135, rows = 9, X = this.xmas; g.position.set(CABIN.x, groundH(CABIN.x, CABIN.z) - 0.04, CABIN.z); g.rotation.y = CABIN.ry;
    const logs = [], L = (len, x, y, z, ry) => { const c = new THREE.CylinderGeometry(R * (0.95 + r() * 0.1), R * (0.95 + r() * 0.1), len, 12, 1); const uv = c.attributes.uv, o = r(); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5 + o, uv.getY(i) * len * 0.35 + o * 3); c.rotateZ(Math.PI / 2); c.rotateY(ry); c.translate(x, y, z); logs.push(c); };
    const win = [[-1.25, 1.25, 0.95, 0.85]], door = [0.75, 0.95, 1.95];
    for (let i = 0; i < rows; i++) { const y = 0.14 + i * R * 1.9;
      const cuts = []; for (const [x, cy, w, h] of win) if (Math.abs(y - cy) < h / 2) cuts.push([x - w / 2, x + w / 2]); if (y < door[2]) cuts.push([door[0] - door[1] / 2, door[0] + door[1] / 2]); cuts.sort((a, b) => a[0] - b[0]);
      let x0 = -W / 2 - 0.22; for (const c of [...cuts, [W / 2 + 0.22]]) { if (c[0] - x0 > 0.05) L(c[0] - x0, (x0 + c[0]) / 2, y, D / 2, 0); x0 = c[1]; }
      L(W + 0.44, 0, y, -D / 2, 0); for (const s of [-1, 1]) L(D + 0.44, s * W / 2, y + R * 0.95, 0, Math.PI / 2); }
    const top = 0.14 + rows * R * 1.9, pitch = 0.72, rh = (D / 2 + 0.55) * pitch;
    for (let k = 1; k < 9; k++) { const w = D * (1 - k / 8.6); if (w > 0.3) for (const s of [-1, 1]) L(w, s * W / 2, top + k * R * 1.75 - 0.12, 0, Math.PI / 2); }
    const wood = std({ map: rep(TEX.bark, 1, 1), normalMap: rep(TEX.barkN, 1, 1), color: 0xc79a70, roughness: 0.9 }), me = new THREE.Mesh(mergeGeometries(logs), wood); me.castShadow = me.receiveShadow = true; g.add(me);
    const ends = new THREE.Mesh(mergeGeometries(logs.slice(0, 1)), wood); ends.visible = false;
    const plank = std({ map: rep(TEX.wood, 1, 0.5), color: 0x8a6a50 }), trim = std({ color: 0xd9d2c4, roughness: 0.7 }), box = (w, h, d, m, x, y, z, rx = 0) => { const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.02, d / 3, h / 3)), m); b.position.set(x, y, z); b.rotation.x = rx; b.castShadow = b.receiveShadow = true; g.add(b); return b; };
    // Dach
    const len = (D / 2 + 0.6) * Math.hypot(1, pitch), an = Math.atan(pitch);
    for (const s of [-1, 1]) { box(W + 1.1, 0.09, len, std({ map: rep(TEX.shingle, 3, 1.5), color: 0x5a4a40 }), 0, top + rh / 2 + 0.02, s * (D / 2 + 0.55) / 2, s * an);
      if (X) { const sg = new RoundedBoxGeometry(W + 1.18, 0.26, len + 0.06, 5, 0.12), p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + (noise2(x * 1.4 + s * 7, z * 1.4) - 0.5) * 0.10 * (p.getY(i) > 0 ? 1 : 0.4)); p.setZ(i, z + (noise2(x * 3 + 4, s * 3) - 0.5) * 0.1 * Math.sign(z * s)); } sg.computeVertexNormals(); const m = new THREE.Mesh(sg, std({ color: 0xeef3fc, roughness: 0.92 })); m.position.set(0, top + rh / 2 + 0.16, s * (D / 2 + 0.55) / 2); m.rotation.x = s * an; m.castShadow = m.receiveShadow = true; g.add(m); } }
    // Fenster: warmes Innenlicht mit Verlauf, Vorhängen und Sprossen
    const glow = canvasTex(256, 256, (c, w, h) => { const q = c.createRadialGradient(w * 0.55, h * 0.6, 10, w / 2, h / 2, w * 0.75); q.addColorStop(0, '#ffe9b0'); q.addColorStop(0.5, '#ffb65a'); q.addColorStop(1, '#b85a1c'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(120,30,16,.72)'; for (const s of [0, 1]) { c.beginPath(); c.moveTo(s ? w : 0, 0); c.lineTo(s ? w * 0.6 : w * 0.4, 0); c.quadraticCurveTo(s ? w * 0.76 : w * 0.24, h * 0.5, s ? w * 0.86 : w * 0.14, h); c.lineTo(s ? w : 0, h); c.fill(); } c.fillStyle = 'rgba(70,30,10,.6)'; c.fillRect(w * 0.36, h * 0.74, w * 0.28, h * 0.26); c.fillRect(w * 0.47, h * 0.58, w * 0.05, h * 0.2); });
    const pane = new THREE.MeshBasicMaterial({ map: glow, color: new THREE.Color(1.5, 1.35, 1.1) });
    for (const [x, y, w, h] of win) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pane); p.position.set(x, y, D / 2 + 0.02); g.add(p); for (const s of [-1, 1]) { box(0.07, h + 0.12, 0.12, trim, x + s * w / 2, y, D / 2 + 0.1); box(w + 0.2, 0.07, 0.12, trim, x, y + s * h / 2, D / 2 + 0.1); } box(0.03, h, 0.05, trim, x, y, D / 2 + 0.06); box(w, 0.03, 0.05, trim, x, y, D / 2 + 0.06); box(w + 0.34, 0.05, 0.26, plank, x, y - h / 2 - 0.06, D / 2 + 0.18); if (X) box(w + 0.3, 0.07, 0.22, std({ color: 0xeef3fc }), x, y - h / 2 + 0.0, D / 2 + 0.18); for (const s of [-1, 1]) box(0.3, h + 0.1, 0.05, std({ map: rep(TEX.wood, 0.4, 0.5), color: X ? 0x8f3a30 : 0x5a7a5a }), x + s * (w / 2 + 0.21), y, D / 2 + 0.16); }
    // Tür, Stufe, Vordach-Laterne
    box(door[1] - 0.06, door[2] - 0.12, 0.07, std({ map: rep(TEX.wood, 0.6, 1), color: 0x9a5238 }), door[0], door[2] / 2, D / 2 + 0.03); for (const s of [-1, 1]) box(0.09, door[2], 0.16, trim, door[0] + s * door[1] / 2, door[2] / 2, D / 2 + 0.08); box(door[1] + 0.2, 0.1, 0.18, trim, door[0], door[2], D / 2 + 0.08);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), std({ color: 0xd9b45a, metalness: 0.9, roughness: 0.3 })); knob.position.set(door[0] + 0.32, 0.95, D / 2 + 0.11); g.add(knob);
    box(1.6, 0.12, 0.75, plank, door[0], 0.06, D / 2 + 0.5); this.lantern(g, door[0] + 0.78, 1.55, D / 2 + 0.22, 0.8);
    // Schornstein mit Rauch
    box(0.62, 1.5, 0.62, std({ map: rep(TEX.stone, 0.5, 1), normalMap: rep(TEX.stoneN, 0.5, 1), color: 0xa89a90 }), -1.5, top + rh + 0.12, -0.35); box(0.74, 0.12, 0.74, std({ color: 0x6d655e }), -1.5, top + rh + 0.9, -0.35); if (X) box(0.72, 0.14, 0.72, std({ color: 0xeef3fc }), -1.5, top + rh + 1.0, -0.35);
    this.scene.add(g); g.updateMatrixWorld(true); this.cab = g; this.cabTop = top; this.cabDim = [W, D, rh];
    const gl = new THREE.PointLight(0xffa04a, 14, 9, 1.6); gl.position.copy(g.localToWorld(V(-0.9, 1.15, D / 2 + 0.9))); this.scene.add(gl);
    const smokeAt = g.localToWorld(V(-1.5, top + rh + 1.1, -0.35)), st = canvasTex(128, 128, (c) => { for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = r() * 34, x = 64 + Math.cos(a) * q, y = 64 + Math.sin(a) * q, R2 = 12 + r() * 20, k = c.createRadialGradient(x, y, 0, x, y, R2); k.addColorStop(0, 'rgba(255,255,255,.17)'); k.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = k; c.fillRect(0, 0, 128, 128); } });
    this.smoke = Array.from({ length: 12 }, (_, i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: 0xa3adc4, transparent: true, depthWrite: false, rotation: r() * 6 })); sp.userData = { k: i / 12, o: smokeAt, s: r() }; this.scene.add(sp); return sp; });
  }

  lantern(parent, x, y, z, k = 1, light = false) {
    const g = new THREE.Group(), iron = std({ color: 0x1d1f23, metalness: 0.75, roughness: 0.45 }), add = (geo, m, py, px = 0, pz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(px, py, pz); q.castShadow = m === iron; g.add(q); return q; };
    add(new THREE.CylinderGeometry(0.1, 0.115, 0.03, 6), iron, 0.015); add(new THREE.CylinderGeometry(0.03, 0.12, 0.08, 6), iron, 0.31); add(new THREE.TorusGeometry(0.035, 0.007, 6, 16), iron, 0.385); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.52; add(new THREE.BoxGeometry(0.012, 0.25, 0.012), iron, 0.15, Math.cos(a) * 0.095, Math.sin(a) * 0.095); }
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.11, 12), std({ color: 0xf6ead0, emissive: 0xff9a3a, emissiveIntensity: 0.5 }), 0.085); const fl = add(new THREE.SphereGeometry(0.016, 8, 8).scale(1, 2.3, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.3, 0.8) }), 0.175);
    const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot || (this.dot = dot()), color: 0xff9a40, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); gs.scale.setScalar(0.62); gs.position.y = 0.17; g.add(gs);
    g.position.set(x, y, z); g.scale.setScalar(k); parent.add(g); let l = null; if (light) { l = new THREE.PointLight(0xff9a45, 1.5, 3.2, 1.8); l.position.set(0, 0.2, 0); g.add(l); } this.flick.push({ l, base: 1.5, sp: gs, o: 0.5, fl, p: this.r() * 9 }); return g;
  }

  // Plätze: dicke Baumscheiben
  plates() {
    const r = this.r, top = canvasTex(1024, 1024, (g, S) => { const c = S / 2; g.fillStyle = '#3b291b'; g.fillRect(0, 0, S, S); const q = g.createRadialGradient(c, c, 20, c, c, c); q.addColorStop(0, '#b98a58'); q.addColorStop(0.6, '#cfa26c'); q.addColorStop(0.93, '#b0804c'); q.addColorStop(0.965, '#4a3220'); g.fillStyle = q; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill();
      for (let i = 0; i < 46; i++) { const R = 14 + i * 10.3 + r() * 4; g.strokeStyle = `rgba(92,56,26,${0.22 + r() * 0.38})`; g.lineWidth = 1 + r() * 3; g.beginPath(); for (let a = 0; a <= 72; a++) { const t = a / 72 * 6.2832, k = R * (1 + (noise2(Math.cos(t) * 1.6 + 8, Math.sin(t) * 1.6 + R * 0.01) - 0.5) * 0.13); g[a ? 'lineTo' : 'moveTo'](c + Math.cos(t) * k, c + Math.sin(t) * k); } g.stroke(); }
      g.lineCap = 'round'; for (let i = 0; i < 15; i++) { let a = r() * 6.28, R = r() * 120; g.strokeStyle = 'rgba(44,25,12,.75)'; g.lineWidth = 2 + r() * 5; g.beginPath(); g.moveTo(c + Math.cos(a) * R, c + Math.sin(a) * R); for (let k = 0; k < 5; k++) { R += 30 + r() * 55; a += (r() - 0.5) * 0.06; g.lineTo(c + Math.cos(a) * Math.min(R, c * 0.94), c + Math.sin(a) * Math.min(R, c * 0.94)); } g.stroke(); }
      for (let i = 0; i < 5000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(60,36,16,.12)' : 'rgba(255,225,180,.10)'; g.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 2); } });
    const tm = std({ map: top, roughness: 0.7, bumpMap: top, bumpScale: 1.2 }), bm = std({ map: rep(TEX.bark, 5, 0.22), normalMap: rep(TEX.barkN, 5, 0.22), color: 0x9a8068 }), sn = std({ color: 0xeaf1fc });
    for (const [x, z, R] of [[0, 0, 0.55], [-0.80, -1.32, 0.5], [0.71, -1.43, 0.5], [1.51, -2.16, 0.5]]) {
      const n = 72, side = new THREE.CylinderGeometry(R, R * 1.05, 0.15, n, 2, true), p = side.attributes.position, o = r() * 20, wob = (a) => 1 + (noise2(Math.cos(a) * 2.4 + o, Math.sin(a) * 2.4) - 0.5) * 0.1;
      for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = wob(a); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } side.computeVertexNormals();
      const cap = new THREE.CircleGeometry(R, n), c = cap.attributes.position; cap.rotateX(-Math.PI / 2); for (let i = 1; i < c.count; i++) { const k = wob(Math.atan2(c.getZ(i), c.getX(i))); c.setX(i, c.getX(i) * k); c.setZ(i, c.getZ(i) * k); }
      const a = new THREE.Mesh(side, bm), b = new THREE.Mesh(cap, tm); a.position.set(x, 0.155, z); b.position.set(x, 0.23, z); b.rotation.y = o; a.rotation.y = o; a.castShadow = a.receiveShadow = b.receiveShadow = true; this.scene.add(a, b);
      if (this.xmas) { const rg = new THREE.TorusGeometry(R * 1.09, 0.05, 8, 64), q = rg.attributes.position; rg.rotateX(Math.PI / 2); for (let i = 0; i < q.count; i++) { const t = Math.atan2(q.getZ(i), q.getX(i)), k = 1 + (noise2(Math.cos(t) * 4 + o, Math.sin(t) * 4) - 0.5) * 0.12; q.setXYZ(i, q.getX(i) * k, q.getY(i) * (0.5 + noise2(t * 3 + 9, o)), q.getZ(i) * k); } rg.computeVertexNormals(); const m = new THREE.Mesh(rg, sn); m.position.set(x, GY, z); m.receiveShadow = true; this.scene.add(m); }
    }
  }

  fire(x, z) {
    const g = new THREE.Group(), r = this.r, y = groundH(x, z), bark = std({ map: rep(TEX.bark, 1, 0.5), normalMap: rep(TEX.barkN, 1, 0.5), color: 0x6a5242 }), st = std({ color: 0x6f6c6a, roughness: 0.95 }), rk = rockGeo(); g.position.set(x, y, z);
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, m = new THREE.Mesh(rk, st); m.position.set(Math.cos(a) * 0.36, 0.03, Math.sin(a) * 0.36); m.scale.set(0.095 + r() * 0.03, 0.08, 0.09 + r() * 0.02); m.rotation.y = r() * 6; m.castShadow = m.receiveShadow = true; g.add(m); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.3, m = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.5, 9), bark); m.position.set(Math.cos(a) * 0.12, 0.17, Math.sin(a) * 0.12); m.rotation.set(Math.sin(a) * -0.75, 0, Math.cos(a) * 0.75); m.castShadow = true; g.add(m); }
    const bed = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.dot || (this.dot = dot()), color: new THREE.Color(2.4, 0.75, 0.15), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); bed.position.y = 0.05; g.add(bed);
    // Flamme: Shader auf zwei gekreuzten Flächen, folgt der Kamera
    this.flame = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, tN: { value: TEX.noise } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT; uniform sampler2D tN; varying vec2 vU; void main(){ vec2 u = vU; float n1 = texture2D(tN, vec2(u.x * 0.22, u.y * 0.16 - uT * 0.34)).r, n2 = texture2D(tN, vec2(u.x * 0.5 + 0.3, u.y * 0.34 - uT * 0.62)).g;
        float x = (u.x - 0.5 + (n1 - 0.5) * 0.55 * u.y) * 2.0, w = 0.62 * pow(1.0 - u.y, 0.75) * smoothstep(0.0, 0.10, u.y) + 0.04, f = smoothstep(1.0, 0.15, abs(x) / w) * smoothstep(0.92, 0.25, u.y + (n2 - 0.5) * 0.9) * smoothstep(0.0, 0.07, u.y);
        vec3 c = mix(vec3(1.3, 0.22, 0.02), vec3(2.6, 1.5, 0.42), smoothstep(0.25, 0.95, f)); gl_FragColor = vec4(c * f, f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    for (const a of [0, 1.2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.95), this.flame); m.position.y = 0.5; m.rotation.y = a; g.add(m); }
    const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xff6a20, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); gs.scale.setScalar(1.9); gs.position.y = 0.4; g.add(gs);
    const l = new THREE.PointLight(0xff7a2c, 7, 6.5, 1.7); l.position.y = 0.55; g.add(l); this.flick.push({ l, base: 7, sp: gs, o: 0.4, p: 2 });
    // Sitzstamm
    const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 1.15, 18), bark); lg.rotation.set(0, 0.5, Math.PI / 2); lg.position.set(0.25, 0.12, -0.85); lg.castShadow = lg.receiveShadow = true; g.add(lg);
    if (this.xmas) { const sl = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.95, 6, 14).scale(1, 1, 1), std({ color: 0xe9f0fb })); sl.rotation.copy(lg.rotation); sl.position.copy(lg.position); sl.position.y += 0.085; g.add(sl); }
    // Funken
    const n = 26, sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: this.dot, color: new THREE.Color(3, 1.3, 0.35), size: 0.028, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.sparks.frustumCulled = false; this.sparks.userData.s = Array.from({ length: n }, () => [r(), r() * 6.28, 0.5 + r()]); g.add(this.sparks);
    this.scene.add(g);
  }

  props() {
    // Laternen am Weg, Holzstapel an der Hütte, Zaun
    this.lantern(this.scene, -1.42, groundH(-1.42, -0.55), -0.55, 0.85, true); this.lantern(this.scene, 2.3, groundH(2.3, -1.3), -1.3, 0.9, true);
    const list = [], bark = std({ map: rep(TEX.bark, 1, 0.4), normalMap: rep(TEX.barkN, 1, 0.4), color: 0x8f7660 }), o = new THREE.Object3D(); for (let j = 0; j < 5; j++) for (let i = 0; i < 8 - j; i++) list.push([i * 0.19 + j * 0.095, 0.1 + j * 0.165]);
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.095, 0.55, 10).rotateX(Math.PI / 2), [bark, std({ color: 0xcaa271 }), std({ color: 0xcaa271 })], list.length); list.forEach(([x, y], i) => { o.position.set(x, y, 0); o.rotation.z = this.r() * 6; o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.position.copy(this.cab.localToWorld(V(-4.2, 0.02, 1.5))); im.rotation.y = CABIN.ry; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.scene.add(im);
    const fw = std({ map: rep(TEX.bark, 0.6, 0.6), color: 0x87705c }), sn = std({ color: 0xeaf1fc }); for (let i = 0; i < 5; i++) { const x = 2.4 + i * 1.15, z = -8.2 - i * 0.22, y = groundH(x, z), p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.95, 9), fw); p.position.set(x, y + 0.42, z); p.castShadow = true; this.scene.add(p); if (this.xmas) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 8).scale(1, 0.75, 1), sn); c.position.set(x, y + 0.91, z); this.scene.add(c); }
      if (i < 4) for (const h of [0.36, 0.68]) { const x2 = x + 1.15, z2 = z - 0.22, y2 = groundH(x2, z2), a = V(x, y + h, z), b = V(x2, y2 + h, z2), q = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, a.distanceTo(b), 8), fw); q.position.copy(a).lerp(b, 0.5); q.quaternion.setFromUnitVectors(V(0, 1, 0), b.sub(a).normalize()); q.castShadow = true; this.scene.add(q); if (this.xmas) { const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 1.05, 4, 8), sn); c.position.copy(q.position).add(V(0, 0.027, 0)); c.quaternion.copy(q.quaternion); this.scene.add(c); } } }
  }

  particles() {
    const n = this.xmas ? 900 : 90, p = new Float32Array(n * 3), r = this.r; for (let i = 0; i < n; i++) { p[i * 3] = (r() - 0.5) * 16; p[i * 3 + 1] = r() * 7; p[i * 3 + 2] = 5.2 - r() * 17; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.parts = new THREE.Points(g, new THREE.PointsMaterial({ map: this.dot || (this.dot = dot()), color: this.xmas ? 0xe6eeff : 0xffd27a, size: this.xmas ? 0.05 : 0.035, transparent: true, opacity: this.xmas ? 0.85 : 0.7, depthWrite: false, blending: this.xmas ? THREE.NormalBlending : THREE.AdditiveBlending })); this.parts.frustumCulled = false; this.scene.add(this.parts);
  }

  // ---------- Weihnachten ----------
  bulbSet(points, colors, size = 0.022) {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial(), points.length), o = new THREE.Object3D(), c = new THREE.Color(), base = []; const g = new THREE.BufferGeometry().setFromPoints(points), gc = new Float32Array(points.length * 3);
    points.forEach((p, i) => { o.position.copy(p); o.updateMatrix(); im.setMatrixAt(i, o.matrix); c.set(colors[i % colors.length]).multiplyScalar(2.6); im.setColorAt(i, c); base.push(c.clone()); gc.set([c.r * 0.3, c.g * 0.3, c.b * 0.3], i * 3); }); im.frustumCulled = false; g.setAttribute('color', new THREE.BufferAttribute(gc, 3));
    const gl = new THREE.Points(g, new THREE.PointsMaterial({ map: this.dot, size: size * 11, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.scene.add(im, gl); this.bulbs.push({ im, base, gl, n: colors.length });
  }
  christmas() {
    const r = this.r, WARM = ['#ffb257'], MIX = ['#ff4a34', '#ffb540', '#4aa8ff', '#58d66a', '#ffb540'];
    // Lichterketten als Spirale um die vorderen Tannen, Kugeln und Stern
    const orn = [], gold = std({ color: 0xd9a53a, metalness: 0.95, roughness: 0.22 }), red = std({ color: 0xb01822, metalness: 0.65, roughness: 0.2 });
    this.near.slice(0, 4).forEach(([x, z, s], t) => { const y0 = groundH(x, z), pts = [], n = t < 3 ? 110 : 70; for (let i = 0; i < n; i++) { const k = i / n, h = 1.5 + k * 5.7, R = (2.5 * Math.pow(1 - k, 0.85) + 0.18) * 0.92, a = k * 46 + t; pts.push(V(x + Math.cos(a) * R * s, y0 + (h - R * 0.28) * s, z + Math.sin(a) * R * s)); } this.bulbSet(pts, t % 2 ? WARM : MIX, 0.026);
      if (t < 3) { for (let i = 0; i < 34; i++) { const k = r() * 0.88, a = r() * 6.28, R = (2.5 * Math.pow(1 - k, 0.85) + 0.15) * 0.9; orn.push([x + Math.cos(a) * R * s, y0 + (1.35 + k * 5.7 - R * 0.3) * s, z + Math.sin(a) * R * s, 0.05 + r() * 0.025, i % 2]); }
        const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + Math.PI / 2, q = i % 2 ? 0.075 : 0.18; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } const sm = new THREE.Mesh(new THREE.ExtrudeGeometry(st, { depth: 0.03, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 1 }), std({ color: 0xffd27a, emissive: 0xffa63a, emissiveIntensity: 1.5, metalness: 0.4, roughness: 0.3 })); sm.position.set(x, y0 + 8.05 * s, z); this.scene.add(sm); const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xffb860, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); gs.position.copy(sm.position); gs.scale.setScalar(1.1); this.scene.add(gs); } });
    for (const k of [0, 1]) { const L = orn.filter((o) => o[4] === k), im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), k ? gold : red, L.length), m = new THREE.Matrix4(); L.forEach(([x, y, z, s], i) => im.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, y, z))); im.frustumCulled = false; this.scene.add(im); }
    // Lichterkette an der Dachkante und Eiszapfen
    const [W, D, rh] = this.cabDim, eave = this.cabTop - 0.12, pts = []; for (let i = 0; i <= 44; i++) { const k = i / 44, sag = Math.abs(Math.sin(k * Math.PI * 5)) * 0.13; pts.push(this.cab.localToWorld(V((k - 0.5) * (W + 1), eave + 0.02 - sag, D / 2 + 0.62))); } this.bulbSet(pts, WARM, 0.026);
    for (const s of [-1, 1]) { const q = []; for (let i = 0; i <= 16; i++) { const k = i / 16; q.push(this.cab.localToWorld(V(s * (W / 2 + 0.6), eave + 0.1 + rh * k, (D / 2 + 0.6) * (1 - k)))); } this.bulbSet(q, WARM, 0.024); } void rh;
    const ice = new THREE.InstancedMesh(new THREE.ConeGeometry(0.022, 1, 7).translate(0, -0.5, 0).rotateX(0), std({ color: 0xcfe4ff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.75 }), 46), o = new THREE.Object3D(); for (let i = 0; i < 46; i++) { o.position.copy(this.cab.localToWorld(V((i / 45 - 0.5) * (W + 1.05), eave + 0.06, D / 2 + 0.6))); const l = 0.08 + r() * r() * 0.34; o.scale.set(0.6 + l * 2, l, 0.6 + l * 2); o.updateMatrix(); ice.setMatrixAt(i, o.matrix); } ice.frustumCulled = false; this.scene.add(ice);
    // Kranz an der Tür
    const wr = new THREE.Group(), gm = std({ color: 0x2c5a38, roughness: 1 }), tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(0.018, 0.13, 5), gm, 240); for (let i = 0; i < 240; i++) { const a = r() * 6.283; o.position.set(Math.cos(a) * 0.2 + (r() - 0.5) * 0.08, Math.sin(a) * 0.2 + (r() - 0.5) * 0.08, (r() - 0.3) * 0.06); o.rotation.set(r() * 3, r() * 3, a + (r() - 0.5) * 2); o.scale.setScalar(0.7 + r() * 0.6); o.updateMatrix(); tuft.setMatrixAt(i, o.matrix); } wr.add(tuft); o.rotation.set(0, 0, 0); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, b = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), i % 3 ? red : gold); b.position.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.06); wr.add(b); } const bow = this.bow(std({ color: 0xa81420, roughness: 0.45 }), 0.16); bow.rotation.x = Math.PI / 2; bow.position.set(0, -0.2, 0.07); wr.add(bow); wr.position.set(0.75, 1.42, D / 2 + 0.12); this.cab.add(wr);
    // Geschenke
    this.gift(-1.75, -2.35, 0.40, 0.30, 0.5, 'karo'); this.gift(-2.15, -2.65, 0.32, 0.42, -0.3, 'gold'); this.gift(-1.62, -2.78, 0.26, 0.22, 1.1, 'gruen'); this.gift(2.35, -2.35, 0.30, 0.24, -0.4, 'kraft'); this.gift(-1.9, -2.02, 0.2, 0.15, 0.9, 'kraft');
    // Schneemann neben der Hütte
    this.snowman(1.0, -8.6, 0.9);
  }
  bow(mat, s) { const g = new THREE.Group(); for (const k of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(0, 0, 0), V(k * 0.5, 0.42, 0.06), V(k * 0.95, 0.3, 0), V(k * 0.75, 0.03, -0.05), V(0, 0, 0)]), pts = c.getPoints(26), pos = [], idx = []; pts.forEach((p) => { pos.push(p.x, p.y, p.z - 0.17, p.x, p.y, p.z + 0.17); }); for (let i = 0; i < 26; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); const m = mat.clone(); m.side = THREE.DoubleSide; const me = new THREE.Mesh(q, m); me.rotation.y = 0.35 * k; me.castShadow = true; g.add(me); const t = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 0.26), mat); t.position.set(k * 0.36, 0.03, 0.3); t.rotation.set(0, k * 0.75, -k * 0.06); t.castShadow = true; g.add(t); } const n = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8).scale(1.1, 0.8, 1.2), mat); n.position.y = 0.08; g.add(n); g.scale.setScalar(s); return g; }
  gift(x, z, w, h, ry, kind) {
    const K = { karo: ['#9c1c22', '#f0e4d0'], gold: ['#1d3a5c', '#d9ad4a'], gruen: ['#1f4d34', '#e8e2d2'], kraft: ['#b48a5a', '#a81c24'] }[kind], r = this.r;
    const tex = canvasTex(256, 256, (g) => { g.fillStyle = K[0]; g.fillRect(0, 0, 256, 256); if (kind === 'karo') { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(20,50,34,.55)' : 'rgba(255,240,220,.25)'; g.fillRect(i * 32, 0, i % 2 ? 14 : 4, 256); g.fillRect(0, i * 32, 256, i % 2 ? 14 : 4); } } else if (kind === 'gold') { g.fillStyle = 'rgba(222,186,96,.9)'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.arc(i * 32 + (j % 2) * 16 + 8, j * 32 + 16, 4, 0, 7); g.fill(); } } else if (kind === 'gruen') { g.strokeStyle = 'rgba(235,240,230,.55)'; g.lineWidth = 2; for (let i = 0; i < 26; i++) { const X = r() * 256, Y = r() * 256, q = 6 + r() * 8; for (let k = 0; k < 3; k++) { const a = k * 1.047; g.beginPath(); g.moveTo(X - Math.cos(a) * q, Y - Math.sin(a) * q); g.lineTo(X + Math.cos(a) * q, Y + Math.sin(a) * q); g.stroke(); } } } for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'; g.fillRect(r() * 256, r() * 256, 1 + r() * 14, 1); } });
    const g = new THREE.Group(), pm = std({ map: tex, roughness: kind === 'kraft' ? 0.9 : 0.42 }), rm = std({ color: K[1], roughness: 0.35, metalness: kind === 'gold' ? 0.55 : 0.05 }), B = (a, b, c, m, y) => { const q = new THREE.Mesh(new RoundedBoxGeometry(a, b, c, 3, Math.min(0.012, a / 4, b / 4, c / 4)), m); q.position.y = y; q.castShadow = q.receiveShadow = true; g.add(q); };
    B(w, h, w, pm, h / 2); B(w * 1.04, h * 0.2, w * 1.04, pm, h * 0.93); B(w * 1.055, h * 1.035, w * 0.13, rm, h / 2 + h * 0.018); B(w * 0.13, h * 1.035, w * 1.055, rm, h / 2 + h * 0.018); const b = this.bow(rm, w * 0.36); b.position.y = h * 1.035; b.rotation.y = 0.6; g.add(b); g.position.set(x, groundH(x, z) - 0.012, z); g.rotation.y = ry; this.scene.add(g);
  }
  snowman(x, z, k) {
    const g = new THREE.Group(), sn = std({ color: 0xeaf1fc, roughness: 0.95 }), coal = std({ color: 0x17181b, roughness: 0.8 }), add = (geo, m, px, py, pz, rx = 0, ry = 0, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(px, py, pz); q.rotation.set(rx, ry, rz); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
    const ball = (R, y) => { const b = new THREE.SphereGeometry(R, 32, 22), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + (noise2(p.getX(i) * 6 + y * 5, p.getY(i) * 6 + p.getZ(i) * 4) - 0.5) * 0.09; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.93, p.getZ(i) * f); } b.computeVertexNormals(); add(b, sn, 0, y, 0); }; ball(0.46, 0.36); ball(0.34, 0.94); ball(0.245, 1.4);
    add(new THREE.ConeGeometry(0.035, 0.24, 10), std({ color: 0xd96a1e, roughness: 0.7 }), 0, 1.4, 0.33, Math.PI / 2); for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.028, 10, 8), coal, s * 0.085, 1.48, 0.215); add(new THREE.CylinderGeometry(0.012, 0.02, 0.62, 6), std({ color: 0x4a3524 }), s * 0.55, 1.08, 0.02, 0, 0, s * -1.0); } for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.016, 8, 6), coal, (i - 2) * 0.042, 1.315 + Math.abs(i - 2) * 0.014, 0.232); for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.028, 10, 8), coal, 0, 0.82 + i * 0.12, 0.325 - Math.abs(i - 1) * 0.015);
    const sc = std({ color: 0xa81e26, roughness: 1 }); add(new THREE.TorusGeometry(0.225, 0.052, 10, 28).scale(1, 1, 0.9), sc, 0, 1.2, 0, Math.PI / 2 - 0.08); add(new RoundedBoxGeometry(0.1, 0.42, 0.035, 2, 0.015), sc, 0.13, 1.0, 0.3, -0.12, 0.2, 0.1); const ht = std({ color: 0x1c1d22, roughness: 0.75 }); add(new THREE.CylinderGeometry(0.29, 0.3, 0.025, 28), ht, 0, 1.585, 0, 0.06); add(new THREE.CylinderGeometry(0.19, 0.175, 0.27, 28), ht, 0, 1.72, 0, 0.06); add(new THREE.CylinderGeometry(0.182, 0.18, 0.055, 28), sc, 0, 1.625, 0, 0.06);
    g.position.set(x, groundH(x, z) - 0.06, z); g.rotation.y = -0.15; g.scale.setScalar(k); this.scene.add(g);
  }

  /** Weihnachtsmütze aus Stoff mit Fellrand, an den Kopf bzw. Helm angepasst */
  santaHat(av) {
    const A = characterAssets(av.skinIdx, SKINS[av.skinIdx]), H = A.head, gear = A.look.gear, big = gear === 'helmet' || gear === 'plate' || gear === 'hood' || gear === 'beanie' ? 1.2 : 1.06, g = new THREE.Group(), n = 26, m = 18, pos = [], idx = [];
    const C = new THREE.CatmullRomCurve3([V(0, -0.01, 0), V(0, 0.06, 0.004), V(0.012, 0.125, 0.03), V(0.05, 0.165, 0.085), V(0.105, 0.15, 0.135), V(0.135, 0.09, 0.15)]);
    for (let i = 0; i <= m; i++) { const k = i / m, c = C.getPoint(k), t = C.getTangent(k), R = 0.124 * Math.pow(1 - k, 0.8) + 0.012, a = V(1, 0, 0).sub(t.clone().multiplyScalar(t.x)).normalize(), b = t.clone().cross(a); for (let j = 0; j <= n; j++) { const q = j / n * 6.2832, f = R * (1 + Math.sin(q * 3 + k * 9) * 0.035 * Math.min(1, k * 4) + Math.sin(k * 40) * 0.02 * k); const p = c.clone().addScaledVector(a, Math.cos(q) * f).addScaledVector(b, Math.sin(q) * f * 1.06); pos.push(p.x, p.y, p.z); } }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const fur = (gm, amt) => { const p = gm.attributes.position, N = gm.attributes.normal; for (let i = 0; i < p.count; i++) { const f = (noise2(p.getX(i) * 95 + 30, p.getY(i) * 95 + p.getZ(i) * 70 + 30) - 0.4) * amt; p.setXYZ(i, p.getX(i) + N.getX(i) * f, p.getY(i) + N.getY(i) * f, p.getZ(i) + N.getZ(i) * f); } gm.computeVertexNormals(); return gm; };
    const felt = std({ color: 0xa5161f, roughness: 1, side: THREE.DoubleSide }), white = std({ color: 0xf1ede6, roughness: 1 }), a = new THREE.Mesh(geo, felt), b = new THREE.Mesh(fur(new THREE.TorusGeometry(0.122, 0.026, 14, 80), 0.018).rotateX(Math.PI / 2).scale(1, 1.15, 1.06), white), c = new THREE.Mesh(fur(new THREE.SphereGeometry(0.036, 28, 20), 0.014), white); c.position.copy(C.getPoint(1)); g.add(a, b, c); g.children.forEach((x) => { x.castShadow = true; });
    g.position.set(0, gear === 'helmet' || gear === 'plate' ? 0.215 : 0.2, 0.012); g.rotation.x = 0.1; g.scale.set(big, 1, big);
    if (H) { const hard = big > 1.1 ? 0.03 : 0.012; g.scale.set((H[0] + hard + 0.008) / 0.118, 0.95, ((H[3] - H[2]) / 2 + hard + 0.004) / 0.126); g.position.set(0, H[1] - 1.64 - 0.06 + (big > 1.1 ? 0.03 : 0), (H[2] + H[3]) / 2 + 0.006); }
    return g;
  }

  update(dt, t) {
    this.sky.uniforms.uT.value = t; this.flame.uniforms.uT.value = t; dt = Math.min(dt, 0.1);
    for (const f of this.flick) { const k = 0.86 + 0.09 * Math.sin(t * 9.1 + f.p) + 0.07 * Math.sin(t * 17.3 + f.p * 2) + 0.05 * Math.sin(t * 31 + f.p); if (f.l) f.l.intensity = f.base * k; f.sp.material.opacity = f.o * k; if (f.fl) f.fl.scale.set(1, 0.85 + k * 0.25, 1); }
    for (const s of this.smoke) { const u = s.userData; u.k += dt * 0.055; if (u.k > 1) u.k -= 1; const k = u.k; s.position.set(u.o.x + k * k * 2.2 + Math.sin(t * 0.4 + u.s * 9) * 0.12 * k, u.o.y + k * 3.4, u.o.z); s.scale.setScalar(0.35 + k * 2.1); s.material.opacity = 0.34 * Math.sin(Math.min(1, k * 5) * 1.57) * (1 - k); s.material.rotation += dt * 0.08; }
    { const p = this.sparks.geometry.attributes.position; this.sparks.userData.s.forEach((s, i) => { s[0] += dt * 0.42 * s[2]; if (s[0] > 1) s[0] = 0; const k = s[0]; p.setXYZ(i, Math.cos(s[1]) * 0.1 + Math.sin(t * 2.2 + s[1] * 5) * 0.13 * k, 0.25 + k * 1.7, Math.sin(s[1]) * 0.1 + Math.cos(t * 1.7 + s[1]) * 0.1 * k); }); p.needsUpdate = true; }
    const p = this.parts.geometry.attributes.position; for (let i = 0; i < p.count; i++) { if (this.xmas) { let y = p.getY(i) - dt * (0.42 + (i % 7) * 0.07); p.setX(i, p.getX(i) + (Math.sin(t * 0.7 + i) * 0.16 + 0.1) * dt); if (y < 0) { y = 7; p.setX(i, ((i * 7919) % 1600) / 100 - 8); } p.setY(i, y); } else { p.setY(i, 0.3 + (i * 0.37 % 2.4) + Math.sin(t * 0.5 + i) * 0.35); p.setX(i, p.getX(i) + Math.sin(t * 0.3 + i * 2) * dt * 0.12); } } p.needsUpdate = true;
    if (this.bulbs.length && t - (this._bt || 0) > 0.08) { this._bt = t; const c = new THREE.Color(); for (const b of this.bulbs) { const ga = b.gl.geometry.attributes.color; b.base.forEach((q, i) => { const k = b.n > 1 ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.5 + (i % b.n) * 1.9)) : 0.88 + 0.12 * Math.sin(t * 2 + i * 1.7); c.copy(q).multiplyScalar(k); b.im.setColorAt(i, c); ga.setXYZ(i, c.r * 0.3, c.g * 0.3, c.b * 0.3); }); b.im.instanceColor.needsUpdate = ga.needsUpdate = true; } }
  }
}
