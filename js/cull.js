// Zeichnet von einer großen Instanz-Liste nur das, was sichtbar ist: Frustum-Test, maximale Distanz und LOD-Stufen.
// Das Original-InstancedMesh bleibt als Datenquelle (unsichtbar) erhalten, dadurch funktionieren
// Abbauen, Wackeln und Zurücksetzen (setMatrixAt) wie bisher.
import * as THREE from 'three';

const views = new Set();
const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere();
export const SHADOW_R = 105; // so weit werden auch Objekte hinter der Kamera gezeichnet (wegen Schatten)

export class CulledInstances {
  // lods: [[geometry, bis Distanz], ...] von nah nach fern
  constructor(master, lods, radius) {
    this.master = master; this.radius = radius; master.visible = false;
    const cap = master.instanceMatrix.count;
    this.lods = lods.map(([geo, far], i) => {
      const m = new THREE.InstancedMesh(geo, master.material, cap);
      m.count = 0; m.frustumCulled = false; m.castShadow = master.castShadow && i === 0; m.receiveShadow = master.receiveShadow;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (master.instanceColor) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      master.parent.add(m);
      return { m, far2: far * far };
    });
    views.add(this);
  }
  update(p) {
    const A = this.master.instanceMatrix.array, C = this.master.instanceColor?.array, L = this.lods, n = this.master.count;
    for (const l of L) l.m.count = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 16; if (A[o + 5] === 0 && A[o] === 0) continue;
      const x = A[o + 12], y = A[o + 13], z = A[o + 14], dx = x - p.x, dy = y - p.y, dz = z - p.z, d2 = dx * dx + dy * dy + dz * dz;
      let k = 0; while (k < L.length && d2 > L[k].far2) k++;
      if (k === L.length) continue;
      if (d2 > SHADOW_R * SHADOW_R || !L[k].m.castShadow) { const r = this.radius * Math.hypot(A[o], A[o + 1], A[o + 2]); _s.center.set(x, y + r * 0.5, z); _s.radius = r; if (!_f.intersectsSphere(_s)) continue; }
      const m = L[k].m, j = m.count++, B = m.instanceMatrix.array, q = j * 16;
      for (let e = 0; e < 16; e++) B[q + e] = A[o + e];
      if (C) { const D = m.instanceColor.array; D[j * 3] = C[i * 3]; D[j * 3 + 1] = C[i * 3 + 1]; D[j * 3 + 2] = C[i * 3 + 2]; }
    }
    for (const { m } of L) {
      m.visible = m.count > 0; if (!m.count) continue;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true; }
    }
  }
}
export function updateCulling(cam) {
  cam.updateMatrixWorld();
  _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (const v of views) v.update(cam.position);
}
