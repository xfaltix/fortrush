// Natur-Grafik: Boden-Shader, dichtes Gras um die Kamera, Bäume/Büsche aus Blattkarten, Felsen und Wasser.
// Rein optisch: Positionen, Höhen und Kollisionen kommen weiterhin unverändert aus world.js.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP_SIZE, HALF } from './config.js';
import { TEX } from './textures.js';
import { ATMO } from './atmosphere.js';
import { mulberry32 } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Normalen nicht auf der Rückseite umdrehen: Blätter und Gras sind von beiden Seiten gleich hell
const SOFT_NORMAL = 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;';

// ---------- Boden ----------
const GROUND_FN = `
  uniform sampler2D uDetail, uNoise;
  vec3 gN; float gBump;
  vec4 rockTri(vec3 p, vec3 n){ vec2 w = abs(n.xz); w = w * w + 0.001; w /= w.x + w.y;
    float a = texture2D(uDetail, p.zy * 0.085).b * w.x + texture2D(uDetail, p.xy * 0.085).b * w.y;
    float b = texture2D(uDetail, p.zy * 0.31).b * w.x + texture2D(uDetail, p.xy * 0.31).b * w.y;
    float r = a * 0.68 + b * 0.32; return vec4(mix(vec3(0.13, 0.095, 0.065), vec3(0.44, 0.35, 0.235), smoothstep(0.12, 0.72, r)), r); }
  vec3 bumpNormal(vec3 n, vec3 pos, float h, float s){ vec3 dx = dFdx(pos), dy = dFdy(pos); vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
    vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - s * g); }`;

export function terrainMaterial(colorTex, maskTex) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uColor: { value: colorTex }, uMask: { value: maskTex }, uDetail: { value: TEX.ground }, uNoise: { value: TEX.noise } });
    sh.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = position; vWn = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWp; varying vec3 vWn; uniform sampler2D uColor, uMask; ${GROUND_FN}`)
      .replace('#include <map_fragment>', `
        vec2 guv = vWp.xz / ${MAP_SIZE.toFixed(1)} + 0.5;
        vec3 wn = normalize(vWn);
        float dist = length(vWp - cameraPosition), nearK = 1.0 - smoothstep(12.0, 90.0, dist);
        vec4 nz = texture2D(uNoise, vWp.xz * 0.011), nz2 = texture2D(uNoise, vWp.xz * 0.09);
        // Rauschen verzahnt die Übergänge (Weg -> Wiese)
        vec2 wob = (nz2.rg - 0.5) * 0.0022;
        vec3 base = texture2D(uColor, guv + wob).rgb; vec4 mk = texture2D(uMask, guv + wob);
        vec4 d1 = texture2D(uDetail, vWp.xz * 0.21), d2 = texture2D(uDetail, vWp.xz * 0.053 + nz.rg * 0.2);
        // Wiese
        float gd = mix(d2.r, d1.r, 0.35 + 0.35 * nearK);
        vec3 grass = base * (0.5 + gd * 1.05) * mix(vec3(0.84, 0.92, 0.8), vec3(1.2, 1.08, 0.95), smoothstep(0.3, 0.72, nz.r)) * (0.82 + 0.36 * nz2.g);
        // Erde / Weg
        float dd = mix(d2.g, d1.g, 0.6); vec3 dirt = base * (0.42 + dd * 1.12) * (0.86 + 0.28 * nz2.r);
        vec3 col = mix(grass, dirt, smoothstep(0.3, 0.62, mk.r + (dd - 0.5) * 0.5));
        float bump = mix(gd * 0.45, dd * 0.28, mk.r);
        // Sand und Schnee
        vec3 sandC = base * (0.72 + d1.a * 0.5); col = mix(col, sandC, smoothstep(0.35, 0.65, mk.g + (d2.a - 0.5) * 0.4));
        vec3 snowC = base * (0.86 + d1.a * 0.22) ; col = mix(col, snowC, smoothstep(0.35, 0.6, mk.b + (nz2.r - 0.5) * 0.5));
        bump = mix(bump, d1.a * 0.25, max(mk.g, mk.b));
        // Klippen an steilen Stellen mit ausgefranster Kante
        float steep = smoothstep(0.885, 0.79, wn.y + (nz2.r - 0.5) * 0.12 + mk.b * 0.04);
        vec4 rk = rockTri(vWp, wn); col = mix(col, rk.rgb, steep); bump = mix(bump, rk.a * 2.6, steep);
        col *= mk.a; gBump = bump * (0.35 + 0.65 * nearK);
        diffuseColor.rgb = col;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = bumpNormal(normal, -vViewPosition, gBump, 0.16 + 0.16 * steep);`);
  };
  m.customProgramCacheKey = () => 'terrain2';
  return m;
}

// ---------- Gras: Ringpuffer um die Kamera, komplett auf der Grafikkarte platziert ----------
export class Grass {
  constructor(scene, heightTex, colorTex, maskTex, N) {
    this.U = { uC: { value: new THREE.Vector2() }, uR: { value: 45 }, uTime: { value: 0 }, uH: { value: heightTex }, uColor: { value: colorTex }, uMask: { value: maskTex }, uNoise: { value: TEX.noise } };
    // ein Büschel: 4 gebogene Halme mit je 3 Dreiecken
    const rnd = mulberry32(5), pos = [], k = [], idx = [];
    for (let b = 0; b < 4; b++) {
      const a = (b / 4) * 6.283 + rnd() * 0.9, ox = Math.cos(a) * (0.03 + rnd() * 0.17), oz = Math.sin(a) * (0.03 + rnd() * 0.17), ya = rnd() * 6.28, h = 0.72 + rnd() * 0.5, bend = 0.12 + rnd() * 0.22, w = 0.02 + rnd() * 0.012;
      const px = Math.cos(ya) * w, pz = Math.sin(ya) * w, dx = Math.cos(a) * bend, dz = Math.sin(a) * bend, s = pos.length / 3;
      pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, ox - px * 0.75 + dx * 0.3, h * 0.55, oz - pz * 0.75 + dz * 0.3, ox + px * 0.75 + dx * 0.3, h * 0.55, oz + pz * 0.75 + dz * 0.3, ox + dx, h, oz + dz);
      k.push(0, 0, 0.55, 0.55, 1); idx.push(s, s + 1, s + 2, s + 2, s + 1, s + 3, s + 2, s + 3, s + 4);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx);
    this.max = 90000;
    const r = new Float32Array(this.max * 4); for (let i = 0; i < r.length; i++) r[i] = rnd();
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(r, 4));
    g.instanceCount = 45000;
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute float aK; attribute vec4 aR; uniform vec2 uC; uniform float uR, uTime; uniform sampler2D uH, uColor, uMask, uNoise; varying vec3 vCol;
        float hAt(ivec2 p){ return texelFetch(uH, clamp(p, ivec2(0), ivec2(${N})), 0).r; }
        float ground(vec2 p){ vec2 f = (p + ${HALF.toFixed(1)}) * ${(N / MAP_SIZE).toFixed(6)}; ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
          float b = hAt(i + ivec2(1, 0)), c = hAt(i + ivec2(0, 1));
          if (u.x + u.y < 1.0) { float a = hAt(i); return a + (b - a) * u.x + (c - a) * u.y; }
          float d = hAt(i + ivec2(1, 1)); return d + (c - d) * (1.0 - u.x) + (b - d) * (1.0 - u.y); }`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
          float L = uR * 2.0; vec2 wp = uC + mod(aR.xy * L - uC + uR, L) - uR;
          vec2 guv = wp / ${MAP_SIZE.toFixed(1)} + 0.5; vec4 mk = textureLod(uMask, guv, 0.0); vec4 gc = textureLod(uColor, guv, 0.0);
          float nz = textureLod(uNoise, wp * 0.02, 0.0).r, nb = textureLod(uNoise, wp * 0.09, 0.0).g;
          float dens = gc.a * smoothstep(0.5, 0.2, mk.r) * (0.5 + 0.8 * nz);
          float ds = length(wp - uC) / uR, s = step(aR.z, dens) * (1.0 - smoothstep(0.72, 1.0, ds)) * (0.26 + 0.24 * aR.w + 0.34 * smoothstep(0.45, 0.78, nb));
          s *= smoothstep(1.0, 2.4, distance(vec3(wp.x, ground(wp) + 0.4, wp.y), cameraPosition)); // nicht direkt vor der Linse
          float an = aR.w * 6.283, ca = cos(an), sa = sin(an);
          vec3 q = position * vec3(1.25, s, 1.25) * step(0.05, s); q.xz = mat2(ca, sa, -sa, ca) * q.xz * (1.0 + ds * 0.9);
          float gust = textureLod(uNoise, wp * 0.012 - uTime * vec2(0.045, 0.02), 0.0).g;
          float sway = (gust - 0.35) * 0.42 + sin(uTime * 2.6 + wp.x * 0.7 + wp.y * 0.5) * 0.045; q.xz += vec2(0.9, 0.4) * sway * aK * aK * s;
          vec3 transformed = vec3(wp.x, ground(wp) - 0.03, wp.y) + q;
          // unten wie der Boden, oben heller und gelblicher; vereinzelt Blüten
          vec3 root = gc.rgb * 0.62 * mk.a, tip = gc.rgb * vec3(1.42, 1.4, 1.1) * (0.82 + 0.4 * aR.w) * (0.75 + 0.5 * gust);
          if (aR.w > 0.988 && aK > 0.9 && nb > 0.5) tip = aR.z > 0.4 ? vec3(0.9, 0.85, 0.75) : aR.z > 0.2 ? vec3(0.9, 0.6, 0.06) : vec3(0.5, 0.28, 0.75);
          vCol = mix(root, tip, aK);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vCol;')
        .replace('#include <map_fragment>', 'diffuseColor.rgb = vCol;').replace('#include <normal_fragment_begin>', SOFT_NORMAL);
    };
    m.customProgramCacheKey = () => 'grass2';
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }
  setQuality(q, dist) { const n = [9000, 24000, 52000, 90000][q]; this.mesh.geometry.instanceCount = n; this.U.uR.value = [24, 36, 50, 62][q] * dist; }
  update(t, cam, ground) {
    // Mittelpunkt leicht in Blickrichtung verschoben: mehr Gras dort, wo man hinschaut
    const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, k = this.U.uR.value * 0.55;
    this.U.uC.value.set(cam.position.x - (e[8] / l) * k, cam.position.z - (e[10] / l) * k); this.U.uTime.value = t;
    this.mesh.visible = cam.position.y - ground < 45;
  }
}

// ---------- Bäume ----------
// eine Blattkarte: Quad an Position p, Blickrichtung n, Licht-Normale ln, Farbe shade
function cards(list) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (const { p, r, u, ln, s0, s1 } of list) {
    const b = pos.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(p.x + r.x * x + u.x * y, p.y + r.y * x + u.y * y, p.z + r.z * x + u.z * y); nor.push(ln.x, ln.y, ln.z); uv.push(x * 0.5 + 0.5, y * 0.5 + 0.5); const c = y < 0 ? s0 : s1; col.push(c, c, c); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
// Krone aus Kugel-Büscheln [x,y,z,r]; y0..y1 steuert die Verschattung von unten
export function crownGeo(blobs, perBlob, size, y0, y1, seed = 3, coreDetail = 1) {
  const rnd = mulberry32(seed), list = [], mid = V(0, (y0 + y1) / 2, 0);
  for (const [x, y, z, r] of blobs) {
    const n = Math.round(perBlob * r * r), c = V(x, y, z);
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + rnd() * 0.5, q = Math.sqrt(1 - h * h), d = V(Math.cos(a) * q, h, Math.sin(a) * q);
      const p = c.clone().addScaledVector(d, r * (0.74 + rnd() * 0.2));
      const out = d.clone().lerp(p.clone().sub(mid).normalize(), 0.45).normalize();
      // Karte halb zur Oberfläche gekippt, damit der Rand buschig wird
      const f = d.clone().add(V(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5).multiplyScalar(1.1)).normalize();
      const rr = V(0, 1, 0).cross(f).normalize(), uu = f.clone().cross(rr), sp = rnd() * 6.28, s = size * (0.78 + rnd() * 0.45);
      const R1 = rr.clone().multiplyScalar(Math.cos(sp)).addScaledVector(uu, Math.sin(sp)).multiplyScalar(s), U1 = rr.clone().multiplyScalar(-Math.sin(sp)).addScaledVector(uu, Math.cos(sp)).multiplyScalar(s);
      const k = Math.min(1, Math.max(0, (p.y - y0) / (y1 - y0))), sh = (0.34 + 0.76 * k) * (0.82 + 0.18 * (d.y * 0.5 + 0.5)) * (0.88 + rnd() * 0.24);
      list.push({ p, r: R1, u: U1, ln: out.add(V(0, 0.35, 0)).normalize(), s0: sh * 0.94, s1: sh });
    }
  }
  // dunkler Kern, damit man nicht durch die Krone schaut
  const core = blobs.filter((b, i) => i < 5).map(([x, y, z, r]) => { const g = mergeVertices(new THREE.IcosahedronGeometry(r * 0.74, coreDetail).deleteAttribute('uv').deleteAttribute('normal')); g.computeVertexNormals(); g.translate(x, y, z); const n = g.attributes.position.count, c = new Float32Array(n * 3), uv = new Float32Array(n * 2).fill(0.5);
    for (let i = 0; i < n; i++) { const k = Math.min(1, Math.max(0, (g.attributes.position.getY(i) - y0) / (y1 - y0))); c.fill(0.2 + 0.42 * k, i * 3, i * 3 + 3); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; });
  return mergeGeometries([cards(list), ...core]);
}
export function pineGeo(T = 10, dens = 1) {
  const rnd = mulberry32(8), list = [];
  for (let t = 0; t < T; t++) {
    const k = t / (T - 1), y = 1.75 + k * 5.5, len = 2.45 * Math.pow(1 - k, 0.82) + 0.34, n = Math.round((9 - k * 4) * dens), droop = 0.5 - k * 0.12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + t * 1.3 + rnd() * 0.3, L = len * (0.86 + rnd() * 0.26), d = V(Math.cos(a), -droop, Math.sin(a)).normalize(), side = V(-Math.sin(a), 0, Math.cos(a)), p = V(0, y + 0.18, 0).addScaledVector(d, L * 0.5), sh = (0.5 + 0.55 * k) * (0.85 + rnd() * 0.3);
      const ln = V(Math.cos(a) * 0.75, 0.75, Math.sin(a) * 0.75).normalize();
      for (const tilt of [0.42, -0.42]) { const u = side.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(V(0, 1, 0), Math.sin(tilt)); list.push({ p, r: d.clone().multiplyScalar(L * 0.54), u: u.multiplyScalar(L * 0.4 + 0.1), ln, s0: sh, s1: sh }); }
    }
  }
  // Spitze
  for (const a of [0, 1.57]) list.push({ p: V(0, 7.55, 0), r: V(0, 0.75, 0), u: V(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4), ln: V(0, 1, 0), s0: 1.05, s1: 1.05 });
  const cone = new THREE.ConeGeometry(1.35, 5.4, 8, 3); cone.translate(0, 4.5, 0);
  const n = cone.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.fill(0.2 + 0.05 * cone.attributes.position.getY(i), i * 3, i * 3 + 3); cone.setAttribute('color', new THREE.BufferAttribute(c, 3));
  for (let i = 0; i < n; i++) cone.attributes.uv.setXY(i, 0.5, 0.5);
  return mergeGeometries([cards(list), cone]);
}
// Stamm mit Wurzelansatz, leichter Biegung und Ästen
export function trunkGeo(low = false) {
  const rnd = mulberry32(21), g = new THREE.CylinderGeometry(1, 1, 4.6, low ? 5 : 9, low ? 3 : 8, true); g.translate(0, 2.1, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), f = Math.max(0, 1 - y / 1.1);
    const r = (0.36 - 0.045 * y) * (1 + f * f * (0.55 + 0.4 * Math.cos(a * 4 + 0.6))) * (0.95 + 0.1 * Math.sin(y * 3 + a * 2)), bx = Math.sin(y * 0.55) * 0.1 * Math.min(1, y / 2);
    p.setXYZ(i, Math.cos(a) * r + bx, y, Math.sin(a) * r); uv.setXY(i, uv.getX(i) * 2, y * 0.45);
  }
  const parts = [g];
  for (let i = 0; i < (low ? 0 : 4); i++) { const b = new THREE.CylinderGeometry(0.05, 0.12, 1.7, 5, 1, true); b.translate(0, 0.85, 0); b.rotateZ(-0.85 - rnd() * 0.25); b.rotateY(i * 1.57 + rnd() * 0.6); b.translate(0, 2.5 + rnd() * 0.7, 0); parts.push(b); }
  const m = mergeGeometries(parts); m.computeVertexNormals(); return m;
}
export function leafMaterial(tex, wind, minY, speed, uTime) {
  const m = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide });
  m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float wk = max(0.0, position.y - ${minY.toFixed(2)}), wph = uTime * ${speed.toFixed(2)} + ip.x * 0.05 + ip.z * 0.07;
      transformed.x += (sin(wph) * 0.7 + sin(wph * 2.3 + 1.7) * 0.3) * ${wind.toFixed(3)} * wk;
      transformed.z += cos(wph * 0.8 + 0.5) * ${(wind * 0.6).toFixed(3)} * wk;
      transformed += sin(uTime * 3.1 + position.zxy * 4.0 + ip.x) * 0.022;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', SOFT_NORMAL)
      // Licht scheint durch die Blätter (Gegenlicht am Abend)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float back = pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0), 3.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (0.07 + back * 0.3) * vec3(1.0, 1.0, 0.55);
        #endif`);
  };
  m.customProgramCacheKey = () => 'leaf2' + wind + minY + speed;
  return m;
}

// ---------- Felsen ----------
export function rockGeo() {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 3).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, rnd = mulberry32(44), v = V(0, 0, 0);
  // mit Ebenen "abgeschlagene" Kugel ergibt kantige, glaubwürdige Brocken
  const planes = []; for (let i = 0; i < 17; i++) { const h = 1 - (2 * (i + 0.5)) / 17, a = i * 2.39996 + rnd(); const q = Math.sqrt(1 - h * h); planes.push([V(Math.cos(a) * q, h, Math.sin(a) * q), 0.74 + rnd() * 0.2]); }
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let k = 1.08; for (const [n, d] of planes) { const c = v.dot(n); if (c > 0.05) k = Math.min(k, d / c); } v.multiplyScalar(k); p.setXYZ(i, v.x * 1.06, v.y * 0.8, v.z * 1.06); }
  const f = g.toNonIndexed(); f.computeVertexNormals(); // harte Kanten
  return f;
}
export function rockMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uDetail: { value: TEX.ground }, uNoise: { value: TEX.noise } });
    sh.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vWp = (instanceMatrix * vec4(position, 1.0)).xyz; vWn = normalize(mat3(instanceMatrix) * normal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vWp; varying vec3 vWn; ${GROUND_FN}`)
      .replace('#include <map_fragment>', `vec3 wn = normalize(vWn); vec4 rk = rockTri(vWp * 1.7, wn);
        float l = dot(rk.rgb, vec3(0.4, 0.4, 0.2)); diffuseColor.rgb = mix(vec3(l), rk.rgb, 0.5) * 0.85;
        float moss = smoothstep(0.62, 0.95, wn.y + (texture2D(uNoise, vWp.xz * 0.16).r - 0.5) * 0.9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.185, 0.045) * (0.6 + texture2D(uDetail, vWp.xz * 0.3).r), moss * 0.7); gBump = rk.a;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = bumpNormal(normal, -vViewPosition, gBump, 0.22);');
  };
  m.customProgramCacheKey = () => 'rock2';
  return m;
}

// ---------- Wasser ----------
export function waterMaterial(heightTex, normalTex, level, N) {
  const m = new THREE.MeshPhongMaterial({ color: 0x1c6f9c, specular: 0x8a9aa4, shininess: 220, transparent: true, opacity: 1, normalMap: normalTex, normalScale: new THREE.Vector2(0.4, 0.4) });
  m.userData.uTime = { value: 0 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uH: { value: heightTex }, uNoise: { value: TEX.noise }, uTime: m.userData.uTime, uSkyCol: ATMO.uSkyCol });
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vWp; uniform sampler2D uH, uNoise; uniform float uTime; uniform vec3 uSkyCol;`)
      .replace('#include <map_fragment>', `
        vec2 huv = (vWp.xz + ${HALF.toFixed(1)}) / ${MAP_SIZE.toFixed(1)}; float inside = step(0.0, huv.x) * step(huv.x, 1.0) * step(0.0, huv.y) * step(huv.y, 1.0);
        float depth = mix(12.0, ${level.toFixed(2)} - texture2D(uH, (huv * ${N.toFixed(1)} + 0.5) / ${(N + 1).toFixed(1)}).r, inside);
        float w1 = texture2D(uNoise, vWp.xz * 0.05 + uTime * vec2(0.012, 0.008)).b, w2 = texture2D(uNoise, vWp.xz * 0.021 - uTime * vec2(0.006, 0.01)).r;
        diffuseColor.rgb = mix(vec3(0.1, 0.42, 0.42), vec3(0.016, 0.135, 0.24), smoothstep(0.2, 5.0, depth)) * (0.8 + 0.4 * w2);
        diffuseColor.a = mix(0.5, 0.95, smoothstep(0.0, 2.6, depth));
        // Schaum: Saum am Ufer plus anrollende Wellenlinien
        float wave = sin(depth * 5.0 + uTime * 1.3 + w2 * 7.0) * 0.5 + 0.5;
        float foam = smoothstep(0.34, 0.1, depth + (w1 - 0.5) * 0.35) + smoothstep(1.1, 0.3, depth) * smoothstep(0.8, 0.97, wave) * smoothstep(0.35, 0.6, w1) * 0.7;
        foam = clamp(foam, 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.9, 0.92), foam * 0.8); diffuseColor.a = mix(diffuseColor.a, 0.92, foam);`)
      .replace('#include <opaque_fragment>', `
        float fr = pow(1.0 - max(dot(normalize(vViewPosition), normal), 0.0), 4.0); outgoingLight = mix(outgoingLight, uSkyCol, clamp(0.03 + fr * 0.55, 0.0, 0.6) * (1.0 - foam)); diffuseColor.a = max(diffuseColor.a, fr * 0.95);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'water2' + level;
  return m;
}

// Fensterglas: spiegelt den Himmel, nachts leuchtet ein Teil der Fenster warm
export function glassMaterial() {
  const m = new THREE.MeshPhongMaterial({ color: 0x35505f, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: ATMO.uNight, uSkyCol: ATMO.uSkyCol });
    sh.vertexShader = 'varying float vLit;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = floor(instanceMatrix[3].xyz * vec3(0.125, 0.3125, 0.125) + 0.01); vLit = step(0.46, fract(sin(dot(ip, vec3(12.9898, 78.233, 37.719))) * 43758.5453));`);
    sh.fragmentShader = 'uniform float uNight; uniform vec3 uSkyCol; varying float vLit;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0); outgoingLight = mix(outgoingLight, uSkyCol * 0.9, 0.25 + 0.5 * fr);
      float lit = vLit * smoothstep(0.35, 0.9, uNight); outgoingLight = mix(outgoingLight, vec3(1.0, 0.47, 0.13), lit * 0.85); diffuseColor.a = mix(diffuseColor.a + fr * 0.3, 0.8, lit);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'glass2';
  return m;
}
