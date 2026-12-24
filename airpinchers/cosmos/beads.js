// How atoms, bonds, molecules and cells look: soft drops of light, a skin that closes round them.
import * as THREE from 'three';
import { LIFE } from './worlds.js?v=11';
import { ATOM_R } from './chem.js?v=3';

const C = (h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace), VAL = ['#ffe0a0', '#8fdcff', '#b79cff', '#ff9cc0'].map(C), kind = Object.fromEntries(Object.entries(LIFE).map(([k, v]) => [k, C(v)])), white = new THREE.Color(1, 1, 1);
export const kindColor = kind;
export function createBeads(lumps, skins) {      // lumps: small drops, cheap · skins: the few big round ones
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), c = new THREE.Color(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  // arms that have not found anything yet: small sparks held out round the atom
  const arms = (a, n, t, col) => { for (let i = 0; i < n; i++) { const s = i * 2.4 + a.seed + t * 0.5, y = 0.8 * Math.sin(i * 2.1 + a.seed + t * 0.31), r = ATOM_R * (1.75 + 0.12 * Math.sin(t * 2.2 + i)); lumps.add([a.p[0] + Math.cos(s) * r * Math.sqrt(1 - y * y), a.p[1] + y * r, a.p[2] + Math.sin(s) * r * Math.sqrt(1 - y * y)], ATOM_R * 0.26, col, { look: 1, heat: 0.7 }); } };
  const link = (p, z, w, col, heat) => { v.set(z[0] - p[0], z[1] - p[1], z[2] - p[2]); const l = v.length(); if (l < 1e-4) return; v.multiplyScalar(1 / l); lumps.add([(p[0] + z[0]) / 2, (p[1] + z[1]) / 2, (p[2] + z[2]) / 2], w, col, { look: 0, heat, axis: [v.x, v.y, v.z], stretch: Math.max(1, l * 0.5 / w) }); };
  return { step(S, groups, t) {
    const by = new Map(S.atoms.map((a) => [a.id, a])), g = new Map(); for (const m of groups) for (const a of m.atoms) g.set(a.id, m);
    for (const a of S.atoms) {
      const m = g.get(a.id), ripe = m ? m.ripe : 0; c.copy(VAL[a.val - 1]); if (m) c.lerp(kind[m.kind], 0.25 + 0.65 * ripe); const beat = ripe > 0.05 ? 1 + 0.10 * ripe * Math.sin(t * 5.2) : 1, grow = Math.min(1, a.age * 5 + 0.2);
      lumps.add(a.p, ATOM_R * (0.86 + 0.07 * a.val) * beat * grow, c, { look: 0, heat: 0.45 + 0.5 * ripe, seed: a.seed % 1 }); arms(a, a.val - a.bonds.length, t, VAL[a.val - 1]);
      for (const id of a.bonds) if (id > a.id) { const b = by.get(id); if (b) link(a.p, b.p, ATOM_R * 0.34, c, 0.5 + 0.4 * ripe); }
    }
    for (const m of groups) if (m.ripe > 0.25) { let R = 0; for (const a of m.atoms) R = Math.max(R, Math.hypot(a.p[0] - m.c[0], a.p[1] - m.c[1], a.p[2] - m.c[2])); skins.add(m.c, (R + ATOM_R * 2.2) * (1.25 - 0.2 * m.ripe), kind[m.kind], { look: 4, heat: 0.4, alpha: (m.ripe - 0.25) * 1.2, seed: 0.3 }); }
    for (const o of S.cells) {
      const col = kind[o.kind], beat = 1 + 0.07 * Math.sin(o.age * 3.1), r = o.r * beat * Math.min(1, 0.6 + o.age); e.set(o.spin * 0.7, o.spin, 0); q.setFromEuler(e); const at = o.shape.map((s) => { v.set(...s.o).applyQuaternion(q).multiplyScalar(r); return [o.p[0] + v.x, o.p[1] + v.y, o.p[2] + v.z]; });
      skins.add(o.p, r, col, { look: 4, heat: 0.7, seed: o.seed % 1 }); o.shape.forEach((s, i) => { c.copy(VAL[s.val - 1]).lerp(col, 0.6); lumps.add(at[i], r * 0.20, c, { look: 0, heat: 0.75, seed: (o.seed + i) % 1 }); for (const k of s.to) if (at[k]) link(at[i], at[k], r * 0.07, c, 0.7); });
    }
  } };
}
