// Eigene Tänze für Battle Pass und Shop. Jeder Tanz: Name, Dauer, Musik (bpm, Bass, Melodie) und Pose.
// Winkel: Arme/Beine x = nach vorne, z = nach außen (wird pro Seite gespiegelt), Ellbogen x = beugen, Knie x = beugen.
const PI = Math.PI, S = Math.sin, C = Math.cos, A = Math.abs, mx = Math.max, mn = Math.min;
const sst = (a, b, v) => { const t = mx(0, mn(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export const DANCES = [
  { id: 'shuffle', name: 'Quickstep', loop: 1, bpm: 128, bass: [55, 55, 82.4, 73.4], lead: [659, 0, 587, 659, 0, 494, 587, 0] },
  { id: 'disco', name: 'Disco Point', loop: 1, bpm: 118, bass: [49, 98, 58.3, 116.5], lead: [392, 0, 466, 523, 0, 587, 523, 466] },
  { id: 'robot', name: 'Circuit Breaker', loop: 1, bpm: 104, bass: [65.4, 65.4, 61.7, 49], lead: [1046, 0, 523, 0, 1046, 784, 0, 523] },
  { id: 'guitar', name: 'Power Chord', loop: 1, bpm: 138, bass: [41.2, 41.2, 49, 36.7], lead: [330, 330, 392, 330, 440, 392, 330, 294] },
  { id: 'lowkick', name: 'Low Kicks', loop: 1, bpm: 132, bass: [55, 82.4, 55, 82.4], lead: [440, 494, 523, 494, 440, 415, 440, 0] },
  { id: 'ocean', name: 'Ocean Arms', loop: 1, bpm: 92, bass: [65.4, 58.3, 49, 58.3], lead: [784, 0, 698, 0, 622, 0, 698, 0] },
  { id: 'drum', name: 'Drum Major', loop: 1, bpm: 116, bass: [58.3, 0, 87.3, 0], lead: [466, 466, 587, 466, 698, 587, 466, 0] },
  { id: 'frost', name: 'Snow Shimmy', loop: 1, bpm: 124, bass: [61.7, 61.7, 73.4, 55], lead: [988, 880, 0, 740, 880, 0, 740, 659] },
  { id: 'spin', name: 'Victory Twirl', loop: 1, bpm: 110, bass: [49, 73.4, 65.4, 73.4], lead: [587, 740, 880, 740, 587, 880, 1175, 0] },
  { id: 'stomp', name: 'Lava Stomp', loop: 1, bpm: 96, bass: [36.7, 36.7, 43.7, 36.7], lead: [294, 0, 0, 349, 0, 0, 294, 262] },
  { id: 'chicken', name: 'Chicken Strut', loop: 1, bpm: 130, bass: [73.4, 110, 73.4, 110], lead: [587, 587, 659, 440, 587, 587, 659, 0] },
  { id: 'glide', name: 'Moon Glide', loop: 1, bpm: 100, bass: [55, 65.4, 73.4, 65.4], lead: [0, 523, 0, 440, 523, 0, 659, 0] },
];

export function poseDance(a, id, t) {
  const d = DANCES.find((q) => q.id === id), b = t * d.bpm / 60, w = b * PI, B = a.body, half = (b / 2) % 2; // b = Schläge
  const arm = (s, x, z, e, y = 0) => { (s < 0 ? a.armL : a.armR).rotation.set(x, y * s, z * s); (s < 0 ? a.elbowL : a.elbowR).rotation.x = e; };
  const leg = (s, x, k, z = 0.05, f = 0) => { (s < 0 ? a.legL : a.legR).rotation.set(x, 0, z * s); (s < 0 ? a.kneeL : a.kneeR).rotation.x = -k; (s < 0 ? a.footL : a.footR).rotation.x = f; };
  const hip = (y, z = 0, r = 0) => { a.hips.position.y = 0.92 - y; a.hips.rotation.z = z; a.hips.rotation.y = r; };
  const spine = (x, y = 0, z = 0) => a.spine.rotation.set(x, y, z), head = (x, y = 0, z = 0) => a.headG.rotation.set(x, y, z);
  if (id === 'shuffle') { // Laufen auf der Stelle: ein Knie hoch, das andere Bein rutscht zurück
    const k = S(w), u = mx(0, k), v = mx(0, -k); hip(0.05 - 0.05 * A(C(w)), 0, k * 0.12); spine(0.16, -k * 0.2); head(-0.08, k * 0.1);
    leg(-1, 1.15 * u - 0.45 * v, 1.35 * u + 0.35 * v, 0.04, -0.2 * u); leg(1, 1.15 * v - 0.45 * u, 1.35 * v + 0.35 * u, 0.04, -0.2 * v);
    arm(-1, 0.2 - k * 0.8, 0.16, 1.5); arm(1, 0.2 + k * 0.8, 0.16, 1.5);
  } else if (id === 'disco') { // Zeigen: oben außen, unten quer, alle vier Schläge Seitenwechsel
    const s = half < 1 ? 1 : -1, p = sst(0, 0.3, b % 1) * (1 - sst(0.6, 1, b % 1)), up = Math.floor(b) % 2 === 0; hip(0.03 + 0.05 * A(S(w)), s * 0.1 * C(w), 0); B.position.x = s * 0.05 * S(w);
    spine(0, -s * 0.25, -s * (up ? 0.12 : -0.08)); head(up ? -0.2 * p : 0.1, -s * (up ? 0.5 : -0.4) * p); arm(s, up ? 2.5 * p + 0.5 : 0.75, up ? 0.7 : -0.75, up ? 0.5 - 0.45 * p : 0.2); arm(-s, 0.25, 0.75, 1.7, 0.6);
    leg(s, 0.1, 0.25 + 0.15 * A(S(w)), 0.2); leg(-s, 0.3, 0.75, 0.12, 0.35);
  } else if (id === 'robot') { // eckige Posen, die einrasten
    const P = [[1.57, 0, 0, 1.57, 0.5], [0, 1.57, 1.57, 0, -0.5], [1.57, 0, 1.57, 1.57, 0], [0, 0.4, 0, 0.4, 0.8]], i = Math.floor(b) % 4, q = P[i], o = P[(i + 3) % 4], m = sst(0, 0.22, b % 1), l = (n) => o[n] + (q[n] - o[n]) * m, shake = b % 1 < 0.3 ? S(b * 90) * 0.02 : 0;
    hip(0.03, 0, l(4) * 0.35); spine(0.05 + shake, l(4) * 0.5); head(shake * 2, -l(4) * 1.1); arm(-1, l(0), 0.12, l(1)); arm(1, l(2), 0.12, l(3)); a.handL.rotation.x = a.handR.rotation.x = 0.3 * (i % 2); leg(-1, 0.06, 0.12, 0.1); leg(1, 0.06, 0.12, 0.1);
  } else if (id === 'guitar') { // Luftgitarre mit Kopfnicken
    const n = A(S(w)), st = S(w * 4); hip(0.12 + n * 0.04, 0.05); spine(0.12 + n * 0.22, 0.15, 0.06); head(0.35 * n - 0.1, -0.1, 0.15 * S(w / 2));
    a.armL.rotation.set(0.95, 0.15, -0.62); a.elbowL.rotation.x = 1.0 + 0.25 * S(w / 2); a.armR.rotation.set(0.45, 0.5, 0.18); a.elbowR.rotation.x = 1.35 + st * 0.28;
    leg(-1, 0.45, 0.6, 0.28); leg(1, -0.05, 0.35, 0.3, 0.1); if (b % 8 > 6) { const k = sst(6, 6.4, b % 8) * (1 - sst(7.6, 8, b % 8)); a.armR.rotation.set(0.45 + 2.4 * k, 0.5 * (1 - k), 0.4); a.elbowR.rotation.x = 1.35 - 1.1 * k; spine(0.12 - 0.35 * k, 0.15); head(-0.35 * k); }
  } else if (id === 'lowkick') { // in der Hocke abwechselnd Beine werfen, Arme verschränkt
    const k = S(w), u = mx(0, k), v = mx(0, -k); hip(0.36 - 0.07 * A(k)); spine(0.12); head(-0.1, k * 0.15);
    leg(-1, 1.35 + 0.05 * u, 1.75 - 1.7 * u, 0.14, 0.35 - 0.5 * u); leg(1, 1.35 + 0.05 * v, 1.75 - 1.7 * v, 0.14, 0.35 - 0.5 * v); a.armL.rotation.set(1.15, -0.75, 0.1); a.elbowL.rotation.x = 1.35; a.armR.rotation.set(1.3, 0.75, -0.1); a.elbowR.rotation.x = 1.35;
  } else if (id === 'ocean') { // eine Welle läuft durch beide Arme
    const f = (k) => S(w * 0.5 - k * 0.75); hip(0.03 + 0.02 * f(0), 0.06 * f(1.5)); spine(0, 0, -0.12 * f(1.5)); head(0.05, 0, 0.15 * f(2)); B.position.x = 0.05 * f(1);
    a.armL.rotation.set(0, 0, -1.5 - 0.42 * f(1)); a.elbowL.rotation.set(0, 0, 0.75 * f(0.2)); a.handL.rotation.set(0, 0, 0.6 * f(-0.6)); a.armR.rotation.set(0, 0, 1.5 + 0.42 * f(3)); a.elbowR.rotation.set(0, 0, -0.75 * f(3.8)); a.handR.rotation.set(0, 0, -0.6 * f(4.6));
    leg(-1, 0.08, 0.2 + 0.1 * f(1), 0.14); leg(1, 0.08, 0.2 - 0.1 * f(1), 0.14);
  } else if (id === 'drum') { // Marschieren, Stab hoch und runter
    const k = S(w), u = mx(0, k), v = mx(0, -k); hip(-0.02 * A(k), 0, 0); spine(-0.08, k * 0.08); head(-0.08, half < 1 ? 0.25 : -0.25);
    leg(-1, 1.45 * u, 1.5 * u, 0.03, -0.3 * u); leg(1, 1.45 * v, 1.5 * v, 0.03, -0.3 * v); arm(1, 1.7 + 0.9 * A(S(w / 2)), 0.25, 1.2 - 0.9 * A(S(w / 2))); arm(-1, 0.1, 0.65, 1.75, 0.5);
  } else if (id === 'frost') { // schnelles Schulterzittern, dann Ausfallschritt
    const z = S(w * 4), s = half < 1 ? 1 : -1; hip(0.1 + 0.03 * A(S(w)), s * 0.08); B.position.x = s * 0.07; spine(0.1, z * 0.22, -s * 0.1); head(-0.08, -z * 0.18, s * 0.12); arm(-1, 0.35, 0.95 + 0.08 * z, 1.35); arm(1, 0.35, 0.95 - 0.08 * z, 1.35);
    leg(s, 0.35, 0.7, 0.2); leg(-s, 0.05, 0.2, 0.3);
  } else if (id === 'spin') { // Anlauf, zwei Drehungen, Siegerpose
    const c = (b % 8) / 8, r = sst(0.2, 0.62, c), p = sst(0.6, 0.7, c) * (1 - sst(0.94, 1, c)), q = sst(0.02, 0.18, c) * (1 - sst(0.2, 0.3, c)), o = sst(0.22, 0.3, c) * (1 - sst(0.56, 0.64, c)); B.rotation.y = r * PI * 4; B.position.y = 0.04 * o; a.spinY = r < 1;
    hip(0.13 * q + 0.02, 0, 0); spine(0.1 * q - 0.12 * p, -0.6 * q); head(-0.15 * p, 0.3 * q, 0.1 * p); arm(-1, 0.3 + 2.4 * o, 0.3 + 0.1 * o + 0.4 * p, 1.2 - o - 0.1 * p, 0.2); arm(1, 0.3 + 2.4 * o + 2.5 * p, 0.3 + 0.1 * o, 1.2 - o - p); leg(-1, 0.1 + 0.2 * q, 0.2 + 0.4 * q, 0.06 + 0.14 * p); leg(1, 0.1 + 0.2 * q + 0.9 * o, 0.2 + 0.4 * q + 1.2 * o, 0.06 + 0.14 * p);
  } else if (id === 'stomp') { // breiter Stand, schweres Stampfen
    const f = b % 2, s = half < 1 ? 1 : -1, u = sst(0, 0.55, f) * (1 - sst(0.75, 0.95, f)), h = sst(0.9, 1, f) * (1 - sst(1.2, 1.9, f)); hip(0.17 + 0.07 * h - 0.04 * u, -s * 0.12 * u); spine(0.3 + 0.2 * h - 0.15 * u, 0, s * 0.18 * u); head(-0.25 + 0.2 * h, 0, 0);
    leg(s, 0.55 + 0.75 * u, 0.85 + 0.35 * u, 0.4 + 0.15 * u); leg(-s, 0.5, 0.85, 0.36); arm(-1, 0.75 - 0.5 * h + 0.6 * u, 0.85, 1.1 - 0.7 * h); arm(1, 0.75 - 0.5 * h + 0.6 * u, 0.85, 1.1 - 0.7 * h);
  } else if (id === 'chicken') { // Flügel schlagen, Kopf ruckt vor
    const k = S(w), f = A(S(w * 2)); hip(0.12 - 0.03 * A(k), k * 0.06); spine(0.42, k * 0.08); head(-0.38 + 0.22 * sst(0, 0.2, b % 1) * (1 - sst(0.4, 0.8, b % 1)), 0); arm(-1, 0.1, 0.45 + 0.65 * f, 2.05); arm(1, 0.1, 0.45 + 0.65 * f, 2.05);
    leg(-1, 0.4 + 0.6 * mx(0, k), 0.7 + 0.6 * mx(0, k), 0.1, 0.2); leg(1, 0.4 + 0.6 * mx(0, -k), 0.7 + 0.6 * mx(0, -k), 0.1, 0.2);
  } else if (id === 'glide') { // rückwärts gleiten: ein Fuß flach, einer auf der Spitze
    const k = C(w / 2 * 1), s = S(w / 2) > 0 ? 1 : -1, g = k * s; hip(0.05, 0, 0); spine(0.1, s * 0.06); head(0.12, s * 0.1); B.position.z = 0.16 * S(w / 8);
    leg(s, 0.32 * g, 0.08, 0.04, -0.32 * g); leg(-s, -0.25 * g + 0.2, 0.85 - 0.35 * A(k), 0.04, 0.6); arm(-1, 0.25 + 0.35 * k, 0.14, 0.5); arm(1, 0.25 - 0.35 * k, 0.14, 0.5);
  }
}
