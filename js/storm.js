import * as THREE from 'three';
import { STORM_PHASES, MAP_SIZE } from './config.js';
import { mulberry32 } from './util.js';
import { TEX } from './textures.js';
import { ATMO } from './atmosphere.js';

export class Storm {
  constructor(scene, world, seed) {
    const rand = mulberry32(seed ^ 0x5eed);
    this.circles = [{ x: 0, z: 0, r: MAP_SIZE * 0.78 }];
    let prev = this.circles[0];
    for (let i = 0; i < STORM_PHASES.length; i++) {
      const r = STORM_PHASES[i][2] * MAP_SIZE;
      let c = null;
      for (let k = 0; k < 40; k++) {
        const maxOff = Math.max(0, (i === 0 ? MAP_SIZE * 0.32 : prev.r - r) * 0.85);
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * maxOff;
        const x = prev.x + Math.cos(a) * d, z = prev.z + Math.sin(a) * d;
        if (world.heightAt(x, z) > 1.5 || k === 39) { c = { x, z, r }; break; }
      }
      this.circles.push(c);
      prev = c;
    }
    // timeline
    this.timeline = [];
    let t = 0;
    for (let i = 0; i < STORM_PHASES.length; i++) {
      const [wait, shrink, , dmg] = STORM_PHASES[i];
      this.timeline.push({ i, waitStart: t, shrinkStart: t + wait, end: t + wait + shrink, dmg });
      t += wait + shrink;
    }
    // wall mesh
    const geo = new THREE.CylinderGeometry(1, 1, 700, 96, 1, true);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      uniforms: { time: { value: 0 }, tNoise: { value: TEX.noise }, uR: { value: 500 }, uLight: ATMO.uLight, uHaze: ATMO.uHaze },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      // Sturmfront als aufgetürmte Wolkenwand: unten violett, oben blau-weiße, zerrissene Kämme
      fragmentShader: `uniform float time, uLight, uR; uniform vec3 uHaze; uniform sampler2D tNoise; varying vec2 vUv; varying vec3 vW;
        void main(){
          float hi0 = clamp(uR * 0.62, 150.0, 400.0), h = clamp(vW.y / hi0, 0.0, 1.0), d = length(vW - cameraPosition);
          vec2 u = vec2(vUv.x, vW.y / max(uR, 60.0) * 0.55 - time * 0.004);
          vec2 w = (texture2D(tNoise, u * vec2(6.0, 1.3) + vec2(time * 0.004, 0.0)).rg - 0.5) * vec2(0.05, 0.3);
          float a1 = texture2D(tNoise, u * vec2(8.0, 2.2) + w + vec2(time * 0.006, -time * 0.004)).a, a2 = texture2D(tNoise, u * vec2(21.0, 5.2) + w * 1.6 - vec2(time * 0.007, time * 0.006)).r;
          float a3 = texture2D(tNoise, u * vec2(56.0, 13.0) + w * 2.0 + vec2(time * 0.01, 0.0)).g, s = a2 * 0.5 + (1.0 - a1) * 0.32 + a3 * 0.18;
          // in der Nähe feinere Schlieren, damit die Wand beim Durchlaufen nicht flach wirkt
          float nearK = 1.0 - smoothstep(20.0, 130.0, d); s = mix(s, texture2D(tNoise, vec2(vUv.x * 190.0, vW.y * 0.03 - time * 0.05)).r, nearK * 0.45);
          float ridge = smoothstep(0.34, 0.84, s);
          vec3 lo = mix(vec3(0.045, 0.02, 0.15), vec3(0.2, 0.1, 0.5), ridge), hi = mix(vec3(0.05, 0.1, 0.5), vec3(0.25, 0.5, 0.98), ridge);
          vec3 c = mix(lo, hi, smoothstep(0.12, 0.5, h + (s - 0.5) * 0.25));
          c += vec3(0.75, 0.85, 1.0) * smoothstep(0.66, 0.95, s + h * 0.14) * smoothstep(0.15, 0.55, h) * 0.55;
          c *= 0.22 + 0.78 * uLight; c = mix(c, uHaze * vec3(0.75, 0.75, 1.05), smoothstep(120.0, 1100.0, d) * 0.5 * (1.0 - smoothstep(0.0, 0.2, h)) );
          float top = 1.0 - smoothstep(0.4, 0.95, h + (0.52 - s) * 1.3);
          float far = smoothstep(8.0, 240.0, d), al = mix(0.42, 0.96, far) * (gl_FrontFacing ? 0.62 : 1.0);
          gl_FragColor = vec4(c, al * top);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.wall = new THREE.Mesh(geo, this.mat);
    this.wall.position.y = 250;
    this.wall.renderOrder = 5;
    this.wall.frustumCulled = false;
    scene.add(this.wall);
    this.scene = scene;
    this.state = { x: 0, z: 0, r: this.circles[0].r, nx: 0, nz: 0, nr: 0, phase: 0, status: 'wait', timeLeft: 0, dmg: 1, shown: false };
  }

  dispose() { this.scene.remove(this.wall); this.wall.geometry.dispose(); this.mat.dispose(); }

  update(mt) {
    const s = this.state;
    let cur = this.circles[0], next = this.circles[1];
    if (mt < 0) mt = 0;
    let found = false;
    for (const ph of this.timeline) {
      const a = this.circles[ph.i], b = this.circles[ph.i + 1];
      if (mt < ph.shrinkStart) {
        s.x = a.x; s.z = a.z; s.r = a.r; s.status = 'wait'; s.timeLeft = ph.shrinkStart - mt; s.phase = ph.i;
        s.nx = b.x; s.nz = b.z; s.nr = b.r; s.dmg = ph.i === 0 ? 1 : this.timeline[ph.i - 1].dmg; found = true;
        break;
      }
      if (mt < ph.end) {
        const k = (mt - ph.shrinkStart) / (ph.end - ph.shrinkStart);
        s.x = a.x + (b.x - a.x) * k; s.z = a.z + (b.z - a.z) * k; s.r = a.r + (b.r - a.r) * k;
        s.status = 'shrink'; s.timeLeft = ph.end - mt; s.phase = ph.i; s.nx = b.x; s.nz = b.z; s.nr = b.r; s.dmg = ph.dmg; found = true;
        break;
      }
    }
    if (!found) { const l = this.circles[this.circles.length - 1]; s.x = l.x; s.z = l.z; s.r = l.r; s.status = 'final'; s.timeLeft = 0; s.dmg = 10; s.nx = l.x; s.nz = l.z; s.nr = l.r; }
    // first circle is only shown after the bus drops (like the real game, ~50s)
    s.shown = mt > 25;
    this.wall.visible = s.shown;
    this.wall.position.x = s.x; this.wall.position.z = s.z;
    const r = Math.max(0.5, s.r); this.mat.uniforms.uR.value = r;
    this.wall.scale.set(r, 1, r);
    this.mat.uniforms.time.value = mt;
    void cur; void next;
    return s;
  }

  outside(x, z) { const s = this.state; const dx = x - s.x, dz = z - s.z; return dx * dx + dz * dz > s.r * s.r; }
  outsideNext(x, z, pad = 0) { const s = this.state; const dx = x - s.nx, dz = z - s.nz; return dx * dx + dz * dz > (s.nr - pad) * (s.nr - pad); }
}
