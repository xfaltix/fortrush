import * as THREE from 'three';
import { STORM_PHASES, MAP_SIZE } from './config.js';
import { mulberry32 } from './util.js';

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
      uniforms: { time: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float time; varying vec2 vUv; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p = vec2(vUv.x*180., vW.y*0.05); float s = n(p + vec2(time*0.6, -time*0.4))*0.6 + n(p*2.3 - vec2(time*0.9,time*0.2))*0.4;
          vec3 c = mix(vec3(0.45,0.12,0.75), vec3(0.85,0.45,1.0), s);
          float d = length(vW.xz - cameraPosition.xz); float a = (0.42 + s*0.25) * (1.0 - smoothstep(140., 420., d)) + 0.06; gl_FragColor = vec4(c, a); }`,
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
    const r = Math.max(0.5, s.r);
    this.wall.scale.set(r, 1, r);
    this.mat.uniforms.time.value = mt;
    void cur; void next;
    return s;
  }

  outside(x, z) { const s = this.state; const dx = x - s.x, dz = z - s.z; return dx * dx + dz * dz > s.r * s.r; }
  outsideNext(x, z, pad = 0) { const s = this.state; const dx = x - s.nx, dz = z - s.nz; return dx * dx + dz * dz > (s.nr - pad) * (s.nr - pad); }
}
