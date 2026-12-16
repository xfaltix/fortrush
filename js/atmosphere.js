// Tageszeit-System: Himmel, Sonne/Mond, Nebel, Wolken, Sterne und Farb-Grading.
// Die Uhrzeit hängt nur an der Match-Zeit, dadurch sehen alle Spieler im Multiplayer dasselbe Licht.
// Zum Testen: ?zeit=tag | abend | nacht | morgen an die URL hängen (friert die Uhrzeit ein).
import * as THREE from 'three';
import { TEX } from './textures.js';

// gemeinsame Uniforms für Boden, Gras, Wasser, Fenster und Sturm
export const ATMO = {
  uNight: { value: 0 },                                  // 0 = Tag, 1 = tiefe Nacht (Fensterlicht)
  uSkyCol: { value: new THREE.Color(0x9fd0ff) },         // Spiegelfarbe des Himmels
  uLight: { value: 1 },                                  // Gesamthelligkeit für unbeleuchtete Shader
  uHaze: { value: new THREE.Color(0xbcd8ee) },
};

const c = (r, g, b) => new THREE.Color(r, g, b); // linear
// t = Sekunden seit Matchbeginn. el/az = Höhe/Richtung der Lichtquelle in Grad
const KEYS = {
  tag: {
    el: 52, az: 56, sun: c(1.0, 0.9, 0.72), sunI: 3.3, sky: c(0.56, 0.74, 1.0), gnd: c(0.36, 0.34, 0.2), hemi: 1.45,
    top: c(0.045, 0.19, 0.62), mid: c(0.16, 0.42, 0.88), hor: c(0.56, 0.76, 0.92), glow: c(1.0, 0.82, 0.5), glowI: 0.45,
    cloud: c(1.15, 1.15, 1.15), shade: c(0.52, 0.64, 0.84), cover: 0.44, fog: c(0.5, 0.69, 0.86), exp: 1.0, sat: 1.1, con: 1.06, star: 0, night: 0, light: 1, disc: 1,
  },
  golden: {
    el: 24, az: 84, sun: c(1.0, 0.68, 0.36), sunI: 3.3, sky: c(0.66, 0.66, 0.82), gnd: c(0.4, 0.3, 0.18), hemi: 1.2,
    top: c(0.11, 0.2, 0.5), mid: c(0.5, 0.45, 0.58), hor: c(0.98, 0.68, 0.4), glow: c(1.0, 0.6, 0.24), glowI: 0.8,
    cloud: c(1.25, 0.92, 0.66), shade: c(0.6, 0.42, 0.48), cover: 0.48, fog: c(0.78, 0.58, 0.42), exp: 1.0, sat: 1.12, con: 1.06, star: 0, night: 0.15, light: 0.9, disc: 1,
  },
  abend: { // Referenzbild 2: oranger Himmel, warmes Gegenlicht
    el: 11, az: 100, sun: c(1.0, 0.66, 0.34), sunI: 3.0, sky: c(0.9, 0.74, 0.6), gnd: c(0.36, 0.32, 0.2), hemi: 1.25,
    top: c(0.62, 0.13, 0.045), mid: c(0.95, 0.27, 0.07), hor: c(1.1, 0.55, 0.2), glow: c(1.0, 0.5, 0.14), glowI: 0.8,
    cloud: c(1.35, 0.62, 0.26), shade: c(0.62, 0.16, 0.07), cover: 0.5, fog: c(0.72, 0.36, 0.17), exp: 1.0, sat: 1.04, con: 1.07, star: 0.35, night: 0.6, light: 0.65, disc: 1,
  },
  daemmerung: {
    el: 10, az: 106, sun: c(0.8, 0.4, 0.35), sunI: 0.0, sky: c(0.4, 0.3, 0.55), gnd: c(0.25, 0.21, 0.24), hemi: 2.0,
    top: c(0.035, 0.035, 0.13), mid: c(0.16, 0.08, 0.2), hor: c(0.5, 0.18, 0.16), glow: c(0.8, 0.25, 0.1), glowI: 0.45,
    cloud: c(0.32, 0.15, 0.2), shade: c(0.08, 0.05, 0.12), cover: 0.46, fog: c(0.19, 0.1, 0.15), exp: 1.0, sat: 1.05, con: 1.06, star: 0.6, night: 1, light: 0.4, disc: 0,
  },
  nacht: {
    el: 46, az: 250, sun: c(0.5, 0.66, 1.0), sunI: 2.5, sky: c(0.27, 0.38, 0.66), gnd: c(0.15, 0.18, 0.25), hemi: 2.1,
    top: c(0.004, 0.009, 0.034), mid: c(0.011, 0.025, 0.075), hor: c(0.034, 0.062, 0.135), glow: c(0.25, 0.4, 0.8), glowI: 0.1,
    cloud: c(0.03, 0.045, 0.085), shade: c(0.006, 0.01, 0.026), cover: 0.42, fog: c(0.024, 0.044, 0.098), exp: 1.18, sat: 0.98, con: 1.02, star: 1, night: 1, light: 0.26, disc: 0,
  },
  morgen: {
    el: 14, az: 20, sun: c(1.0, 0.64, 0.46), sunI: 2.1, sky: c(0.66, 0.6, 0.8), gnd: c(0.26, 0.22, 0.17), hemi: 1.0,
    top: c(0.09, 0.15, 0.42), mid: c(0.42, 0.36, 0.56), hor: c(0.95, 0.56, 0.42), glow: c(1.0, 0.55, 0.3), glowI: 0.7,
    cloud: c(1.1, 0.72, 0.62), shade: c(0.4, 0.28, 0.4), cover: 0.46, fog: c(0.62, 0.42, 0.4), exp: 1.0, sat: 1.06, con: 1.05, star: 0.15, night: 0.4, light: 0.7, disc: 1,
  },
};
// heller Tag zum Landen und Looten, Abendrot ab ca. 2:45, dunkel ab ca. 4:30, Morgengrauen im Endspiel
const TIMELINE = [
  [0, 'tag'], [100, 'tag'], [150, 'golden'], [185, 'abend'], [225, 'abend'], [258, 'daemmerung'], [290, 'nacht'], [400, 'nacht'],
  [425, 'daemmerung'], [450, 'morgen'], [500, 'golden'], [560, 'tag'],
];

export class Atmosphere {
  constructor(scene, sun, hemi) {
    this.scene = scene; this.sun = sun; this.hemi = hemi;
    this.dir = new THREE.Vector3(0, 1, 0);      // Richtung zur Lichtquelle
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.cur = {}; for (const k in KEYS.tag) this.cur[k] = KEYS.tag[k].isColor ? new THREE.Color() : 0;
    this.stormK = 0; this.fogNear = 180; this.fogFar = 950;
    const z = (new URLSearchParams(location.search).get('zeit') || '').toLowerCase();
    this.fixed = KEYS[z] ? z : null;
    this.uniforms = {
      top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, glowI: { value: 0 },
      cloud: { value: new THREE.Color() }, shade: { value: new THREE.Color() }, cover: { value: 0.45 }, star: { value: 0 }, night: ATMO.uNight, disc: { value: 1 },
      sunDir: { value: this.sunDir }, moonDir: { value: new THREE.Vector3() }, uTime: { value: 0 }, tNoise: { value: TEX.noise }, storm: { value: 0 },
    };
    const k = KEYS.nacht; this.dirFrom(k.el, k.az, this.uniforms.moonDir.value);
    this.buildSky();
    this.apply(0, 0);
  }

  dirFrom(el, az, out) {
    const e = (el * Math.PI) / 180, a = (az * Math.PI) / 180;
    return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 top, mid, hor, glow, cloud, shade, sunDir, moonDir; uniform float glowI, cover, star, night, disc, uTime, storm; uniform sampler2D tNoise; varying vec3 vP;
        float hash(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
        float clouds(vec2 u){
          vec2 w = (texture2D(tNoise, u * 0.35).gb - 0.5) * 0.16;
          float n = texture2D(tNoise, u * vec2(0.62, 1.0) + w).r * 0.6 + texture2D(tNoise, u * vec2(1.5, 2.3) - w).g * 0.27 + texture2D(tNoise, u * vec2(4.2, 5.6)).b * 0.13;
          return n; }
        void main(){
          vec3 d = normalize(vP); float h = d.y;
          vec3 col = mix(hor, mid, smoothstep(0.0, 0.24, h)); col = mix(col, top, smoothstep(0.2, 0.85, h));
          float sd = max(dot(d, sunDir), 0.0);
          // Streulicht um die Sonne, am Horizont breiter
          col += glow * glowI * (pow(sd, 5.0) * 0.35 + pow(sd, 40.0) * 0.7) * (1.0 + 0.6 * (1.0 - smoothstep(0.0, 0.3, h)));
          // Sterne
          if (star > 0.01 && h > 0.0) {
            vec3 q = d * 115.0, id = floor(q); float r = hash(id);
            if (r > 0.986) { vec3 f = fract(q) - 0.5; float s = smoothstep(0.26, 0.0, length(f)); float tw = 0.7 + 0.3 * sin(uTime * 2.0 + r * 900.0);
              col += vec3(0.85, 0.92, 1.0) * s * tw * star * (0.5 + 1.6 * fract(r * 777.0)) * smoothstep(0.02, 0.2, h); }
          }
          // Mond
          float md = dot(d, moonDir);
          if (night > 0.5) { float m = smoothstep(0.99885, 0.99905, md) * (night * 2.0 - 1.0); float cr = texture2D(tNoise, d.xy * 5.0).r;
            col = mix(col, vec3(1.5, 1.7, 2.0) * (0.55 + cr * 0.6), m * (1.0 - disc)); col += vec3(0.2, 0.32, 0.6) * pow(max(md, 0.0), 260.0) * 0.4 * (1.0 - disc) * (night * 2.0 - 1.0); }
          // Sonne
          col += glow * smoothstep(0.99925, 0.99955, sd) * 9.0 * disc;
          // zwei Wolkenschichten
          if (h > 0.015) {
            vec2 u = d.xz / (h + 0.14);
            float n = clouds(u * 0.11 + uTime * vec2(0.0011, 0.0005)), n2 = clouds(u * 0.11 + sunDir.xz * 0.02 + uTime * vec2(0.0011, 0.0005));
            float a = smoothstep(1.0 - cover - 0.04, 1.0 - cover + 0.16, n);
            float lit = clamp(0.62 + (n - n2) * 4.5 - (n - (1.0 - cover)) * 1.3, 0.0, 1.0);
            vec3 cc = mix(shade, cloud, lit) + glow * pow(sd, 9.0) * glowI * 0.6;
            float far = smoothstep(0.015, 0.2, h);
            col = mix(col, mix(hor, cc, 0.35 + far * 0.65), a * far * 0.92);
          }
          if (h < 0.0) col = hor;
          col = mix(col, vec3(0.16, 0.07, 0.36) * (0.35 + 0.65 * (1.0 - night)), storm * 0.8);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), mat);
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  apply(mt, storm) {
    let A = KEYS.tag, B = KEYS.tag, k = 0;
    if (this.fixed) { A = B = KEYS[this.fixed]; } else {
      const last = TIMELINE[TIMELINE.length - 1];
      if (mt >= last[0]) A = B = KEYS[last[1]];
      else for (let i = 0; i < TIMELINE.length - 1; i++) if (mt >= TIMELINE[i][0] && mt < TIMELINE[i + 1][0]) {
        A = KEYS[TIMELINE[i][1]]; B = KEYS[TIMELINE[i + 1][1]]; k = (mt - TIMELINE[i][0]) / (TIMELINE[i + 1][0] - TIMELINE[i][0]); k = k * k * (3 - 2 * k); break;
      }
    }
    const C = this.cur;
    for (const n in A) { if (A[n].isColor) C[n].copy(A[n]).lerp(B[n], k); else C[n] = A[n] + (B[n] - A[n]) * k; }
    // Sonne -> Mond: die Richtung springt nur, solange das Licht (fast) aus ist
    const moonA = A === KEYS.nacht, moonB = B === KEYS.nacht, dawnA = A === KEYS.daemmerung && B === KEYS.morgen;
    if (moonA || moonB) { C.el = KEYS.nacht.el; C.az = KEYS.nacht.az; C.sun.copy(KEYS.nacht.sun); } else if (dawnA) { C.el = KEYS.morgen.el; C.az = KEYS.morgen.az; C.sun.copy(KEYS.morgen.sun); }
    this.dirFrom(C.el, C.az, this.dir);
    if (moonA && moonB) this.sunDir.set(0, -1, 0);
    else if (moonB) this.dirFrom(KEYS.daemmerung.el, KEYS.daemmerung.az, this.sunDir);
    else if (moonA) this.dirFrom(KEYS.morgen.el, KEYS.morgen.az, this.sunDir);
    else this.sunDir.copy(this.dir);
    this.sun.color.copy(C.sun); this.sun.intensity = C.sunI * (1 - storm * 0.45);
    this.hemi.color.copy(C.sky); this.hemi.groundColor.copy(C.gnd); this.hemi.intensity = C.hemi;
    const U = this.uniforms;
    for (const n of ['top', 'mid', 'hor', 'glow', 'cloud', 'shade']) U[n].value.copy(C[n]);
    for (const n of ['glowI', 'cover', 'star', 'disc']) U[n].value = C[n];
    U.storm.value = storm;
    ATMO.uNight.value = C.night; ATMO.uLight.value = C.light;
    ATMO.uSkyCol.value.copy(C.hor).lerp(C.mid, 0.55); ATMO.uHaze.value.copy(C.fog);
    const f = this.scene.fog;
    f.color.copy(C.fog);
    if (storm > 0) f.color.lerp(_st.setRGB(0.15, 0.07, 0.33).multiplyScalar(0.2 + 0.8 * C.light), storm * 0.85);
    f.near = this.fogNear * (1 - storm * 0.8); f.far = this.fogFar * (1 - storm * 0.5);
  }

  // Werte für Renderer/Grading im Match
  get grade() { return this.cur; }

  update(dt, t, mt, cam, inStorm) {
    this.stormK += ((inStorm ? 1 : 0) - this.stormK) * Math.min(1, dt * 2.5);
    if (this.stormK < 0.002) this.stormK = 0;
    this.uniforms.uTime.value = t;
    this.apply(Math.max(0, mt), this.stormK);
    this.sky.position.copy(cam.position);
  }

  // Schattenkamera folgt dem Spieler und rastet auf Schatten-Pixel ein (kein Flimmern beim Laufen)
  placeSun(p) {
    const s = this.sun, cam = s.shadow.camera;
    const texel = (cam.right - cam.left) / s.shadow.mapSize.x;
    _r.set(0, 1, 0).cross(this.dir).normalize(); _u.copy(this.dir).cross(_r);
    const a = p.x * _r.x + p.y * _r.y + p.z * _r.z, b = p.x * _u.x + p.y * _u.y + p.z * _u.z;
    _t.set(p.x, p.y, p.z).addScaledVector(_r, Math.round(a / texel) * texel - a).addScaledVector(_u, Math.round(b / texel) * texel - b);
    s.target.position.copy(_t); s.position.copy(_t).addScaledVector(this.dir, 260);
    s.target.updateMatrixWorld();
  }
}
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _t = new THREE.Vector3(), _st = new THREE.Color();
