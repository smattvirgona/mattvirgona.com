// The others, as whole figures of mist: no edge anywhere, thickest in the middle, lit through by the suns, thinning out
// where the feet would be. What floats through somebody opens the mist and drags it along, and it slowly closes again.
// The figure is one skin without joints, worked out once from a few rounded shapes, and bent for each person by how
// they stand (pose.js). In your own room, where you can see somebody as they are, only a thin haze is left.
import * as THREE from 'three';
import { LIGHTS, NL } from './worlds.js?v=27';
import { pose, REST, BONES } from './pose.js?v=1';

// ---- the figure at rest: rounded rods and lumps, each belonging to one bone. [bone, from, to, thickness there, thickness here, flatter front to back] ----
const SHAPES = [
  [0, [-0.058, 0.93, 0.004], [0.058, 0.93, 0.004], 0.106, 0.106, 0.88], [0, [-0.045, 1.02, 0.002], [0.045, 1.02, 0.002], 0.110, 0.110, 0.84], [1, [-0.052, 1.14, 0.004], [0.052, 1.14, 0.004], 0.112, 0.112, 0.84], [1, [-0.068, 1.27, 0.008], [0.068, 1.27, 0.008], 0.114, 0.114, 0.86], [1, [-0.12, 1.365, 0.014], [0.12, 1.365, 0.014], 0.064, 0.064, 1], [2, [0, 1.38, 0.018], [0, 1.53, 0.006], 0.056, 0.050, 1],
  [BONES - 1, [0, 1.625, 0.012], [0, 1.640, 0.010], 0.094, 0.094, 1.12], [BONES - 1, [0, 1.545, -0.030], [0, 1.60, -0.034], 0.052, 0.066, 1],
  ...[-1, 1].flatMap((_, i) => { const j = 3 + i * 4, [U, F, T, S] = [0, 1, 2, 3].map((k) => REST[j + k]), past = (a, b, x) => b.map((v, k) => v + (v - a[k]) * x); return [[j, U[0], U[1], 0.056, 0.042, 1], [j + 1, F[0], F[1], 0.043, 0.027, 1], [j + 1, F[1], past(F[0], F[1], 0.20), 0.034, 0.024, 0.8], [j + 2, T[0], T[1], 0.086, 0.054, 1], [j + 3, S[0], S[1], 0.056, 0.034, 1]]; })];
const RODS = SHAPES.map(([, a, b, ra, rb, flat]) => { const u = b.map((v, i) => v - a[i]); return { ax: a[0], ay: a[1], az: a[2], ux: u[0], uy: u[1], uz: u[2], uu: 1 / (u[0] * u[0] + u[1] * u[1] + u[2] * u[2] || 1), ra, dr: rb - ra, f: 1 / flat }; });
const rod = (x, y, z, s) => { const px = x - s.ax, py = y - s.ay, pz = z - s.az, t = Math.min(1, Math.max(0, (px * s.ux + py * s.uy + pz * s.uz) * s.uu)), dx = px - s.ux * t, dy = py - s.uy * t, dz = (pz - s.uz * t) * s.f; return Math.sqrt(dx * dx + dy * dy + dz * dz) - (s.ra + s.dr * t); };
const both = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
// trunk and head flow into each other; along a limb there is no thickening where one part follows the next
const PART = SHAPES.map(([b]) => (b < 3 || b === BONES - 1 ? 0 : 1 + ((b - 3) >> 1))), dd = new Float64Array(5);
const skin = (x, y, z) => { dd.fill(9); for (let i = 0; i < RODS.length; i++) { const g = PART[i], d = rod(x, y, z, RODS[i]); dd[g] = both(dd[g], d, g ? 0.006 : 0.060); } return both(both(both(dd[0], dd[1], 0.055), dd[3], 0.055), both(dd[2], dd[4], 0.03), 0.06); };

// a skin round the shapes: one point in every little cube the surface goes through, then drawn onto the surface itself
export function figure(cell = 0.023) {
  const lo = [-0.74, 0.0, -0.17], n = [Math.ceil(1.48 / cell), Math.ceil(1.80 / cell), Math.ceil(0.34 / cell)], [X, Y, Z] = n.map((v) => v + 1), F = new Float32Array(X * Y * Z), at = (i, j, k) => (k * Y + j) * X + i;
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const d = skin(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell); F[at(i, j, k)] = d; for (let far = Math.floor(Math.abs(d) * 0.7 / cell) - 1; far > 0 && i + 1 < X; far--) F[at(++i, j, k)] = d; }      // far from the surface there is nothing to look at
  const id = new Int32Array(X * Y * Z).fill(-1), P = [], ix = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    let c = 0, x = 0, y = 0, z = 0; for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, v = (e >> 1) & 1, o = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], a = F[at(i + o[0], j + o[1], k + o[2])], b = F[at(i + o[0] + (ax === 0), j + o[1] + (ax === 1), k + o[2] + (ax === 2))]; if (a < 0 === b < 0) continue; const t = a / (a - b); x += o[0] + (ax === 0 ? t : 0); y += o[1] + (ax === 1 ? t : 0); z += o[2] + (ax === 2 ? t : 0); c++; }
    if (!c) continue; id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell);
  }
  for (let k = 1; k < n[2]; k++) for (let j = 1; j < n[1]; j++) for (let i = 1; i < n[0]; i++) { const f = F[at(i, j, k)] < 0; for (const [ax, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) { if (i + ax[0] >= X || j + ax[1] >= Y || k + ax[2] >= Z || F[at(i + ax[0], j + ax[1], k + ax[2])] < 0 === f) continue; const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => id[at(i - u[0] * a - v[0] * b, j - u[1] * a - v[1] * b, k - u[2] * a - v[2] * b)]); if (q.some((g) => g < 0)) continue; if (f) ix.push(q[0], q[1], q[2], q[0], q[2], q[3]); else ix.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  const N = [], I = [], G = [], e = 0.004;
  for (let v = 0; v < P.length; v += 3) {
    let g; for (let s = 0; s < 3; s++) { const [x, y, z] = [P[v], P[v + 1], P[v + 2]]; g = [skin(x + e, y, z) - skin(x - e, y, z), skin(x, y + e, z) - skin(x, y - e, z), skin(x, y, z + e) - skin(x, y, z - e)]; const l = Math.hypot(...g) || 1; g = g.map((q) => q / l); if (s < 2) { const d = skin(x, y, z); P[v] -= g[0] * d; P[v + 1] -= g[1] * d; P[v + 2] -= g[2] * d; } } N.push(...g);
    const d = new Array(BONES).fill(9); SHAPES.forEach((s, i) => { d[s[0]] = Math.min(d[s[0]], rod(P[v], P[v + 1], P[v + 2], RODS[i])); }); const least = Math.min(...d), w = d.map((q, b) => [Math.max(0, 1 - (q - least) / 0.075) ** 2, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = w.reduce((a, b) => a + b[0], 0); for (const [q, b] of w) { G.push(q / sum); I.push(b); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('aI', new THREE.Float32BufferAttribute(I, 4)); geo.setAttribute('aG', new THREE.Float32BufferAttribute(G, 4)); geo.setIndex(ix); return geo;
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
// a bone's own axes: along it, and which way its front is
const axes = (out, a, b, front, thick = 1, long = 1) => { A.set(...a); B.set(...b); Y.subVectors(B, A); const l = Y.length() || 1e-4; Y.divideScalar(l); Z.set(-front[0], -front[1], -front[2]); X.crossVectors(Y, Z); if (X.lengthSq() < 1e-4) X.crossVectors(Y, Z.set(0.1, 1, 0.2)); X.normalize(); Z.crossVectors(X, Y); out.makeBasis(X.multiplyScalar(thick), Y.multiplyScalar(long < 0 ? l / -long : 1), Z.multiplyScalar(thick)); return out.setPosition(A); };
const BACK = REST.map(([a, b]) => axes(new THREE.Matrix4(), a, b, [0, 0, -1]).invert()), LONG = REST.map(([a, b]) => Math.hypot(...a.map((x, i) => x - b[i])));

// how far a point is from a bone
const off = (p, a, b) => { const u = b.map((v, i) => v - a[i]), q = p.map((v, i) => v - a[i]), t = Math.min(1, Math.max(0, (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / (u[0] * u[0] + u[1] * u[1] + u[2] * u[2] || 1))); return Math.hypot(q[0] - u[0] * t, q[1] - u[1] * t, q[2] - u[2] * t); };
const HITS = 4, LAYERS = [[0.004, 0.78], [0.042, 0.58]];      // how many things can stir one figure at a time · for each layer, how far out it lies and how thick it is

export function createPeople(parent, L, { vol, see, sky }, MAX = 7) {
  let geo = null; const build = () => { if (geo) return; geo = figure(); for (const s of slots) for (const q of s.meshes) q.geometry = geo; }; setTimeout(build, 4000);      // ready before anybody comes
  const slots = [], of = new Map();
  // uHit: where something is, or was, and how much it stirs (w). uPush: which way it went, and how wide it reaches (w)
  const stir = /* glsl */ `precision highp float; precision highp sampler3D; uniform sampler3D uVol; uniform float uTime; uniform vec4 uHit[${HITS}], uPush[${HITS}]; uniform vec3 uTint[${HITS}];
    float hit(int i, vec3 p) { vec3 d = p - uHit[i].xyz; return uHit[i].w * exp(-dot(d, d) / (uPush[i].w * uPush[i].w)); }`;
  const skinned = /* glsl */ `${stir} attribute vec4 aI, aG; uniform mat4 uB[${BONES}]; uniform float uOut; varying vec3 vW, vN;
    void main() { mat4 b = uB[int(aI.x)] * aG.x + uB[int(aI.y)] * aG.y + uB[int(aI.z)] * aG.z + uB[int(aI.w)] * aG.w; vec4 w = modelMatrix * b * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * mat3(b) * normal);
      vec4 n = textureLod(uVol, w.xyz * 1.7 - vec3(0.0, uTime * 0.018, 0.0), 0.0); w.xyz += vN * (uOut + (n.r - 0.5) * (0.055 + uOut * 0.9));      // it billows
      vec3 go = vec3(0.0); for (int i = 0; i < ${HITS}; i++) { float g = hit(i, w.xyz); if (g < 0.004) continue; go += normalize(w.xyz - uHit[i].xyz + 1e-4) * g * 0.05 + uPush[i].xyz * g * 0.16; } w.xyz += go;
      vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  for (let i = 0; i < MAX; i++) {
    const V4 = () => ({ value: Array.from({ length: HITS }, () => new THREE.Vector4(0, -9, 0, 0)) });
    const U = { ...L, ...see.uniforms, uSkyA: sky.uSkyA, uSkyB: sky.uSkyB, uSkyMix: sky.uSkyMix, uVol: { value: vol }, uB: { value: Array.from({ length: BONES }, () => new THREE.Matrix4()) }, uFloor: { value: 0 }, uTall: { value: 1.62 }, uK: { value: 0 }, uEdge: { value: 0 }, uTone: { value: new THREE.Color() }, uSkull: { value: new THREE.Vector3() }, uHit: V4(), uPush: V4(), uTint: { value: Array.from({ length: HITS }, () => new THREE.Color(0, 0, 0)) } };
    for (const q of U.uPush.value) q.w = 0.1;
    const layer = ([out, thick]) => new THREE.ShaderMaterial({ uniforms: { ...U, uOut: { value: out }, uThick: { value: thick } }, vertexShader: skinned, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      fragmentShader: /* glsl */ `${stir} varying vec3 vW, vN; uniform float uFloor, uTall, uK, uEdge, uThick, uHere; uniform vec3 uTone, uSkull; ${LIGHTS}
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW), at = vW, tint = vec3(0.0); float open = 0.0;
        for (int i = 0; i < ${HITS}; i++) { float g = hit(i, vW); if (g < 0.004) continue; open = max(open, g); vec3 d = vW - uHit[i].xyz; at += cross(d, vec3(0.3, 0.9, 0.3)) * g * 1.6 - uPush[i].xyz * g * 0.5; tint += uTint[i] * g * (1.0 - g) * 2.4; }      // round what passes the mist curls, and takes some of its colour
        vec4 n = texture(uVol, at * vec3(1.5, 1.1, 1.5) - vec3(0.0, uTime * 0.020, 0.0)), f = texture(uVol, at * 3.6 + n.rgb * 0.5 - vec3(0.0, uTime * 0.012, 0.0));
        float lump = n.r * 0.6 + f.g * 0.4, nv = max(dot(N, V), 0.0), h = (vW.y - uFloor) / uTall;
        // no edge: seen from the side there is nothing left of it, so it ends in nothing, unevenly
        float a = smoothstep(0.15, 1.0, nv + (lump - 0.5) * 0.9) * smoothstep(0.08, 0.80, nv) * mix(0.55, 1.15, smoothstep(0.30, 0.70, lump));
        a *= smoothstep(0.08, 0.72, h + (n.r - 0.5) * 0.5) * smoothstep(0.30, 0.75, distance(vW, cameraPosition)) * (1.0 - 0.92 * smoothstep(0.15, 0.75, open)) * uThick * uK * mix(1.0, 0.16, uEdge); if (a < 0.003) discard; a = min(a, 0.9);
        vec3 c = mix(uTone * 0.20 + 0.035, uTone * 0.30 + 0.34 + 0.10 * N.y, uHere) * (0.55 + 0.9 * lump) + tint * 0.5;
        for (int i = 0; i < ${NL}; i++) { if (uLc[i].r + uLc[i].g + uLc[i].b < 0.002) continue; vec3 q = uLp[i].xyz - vW; float d = dot(q, q); vec3 D = q / sqrt(d); c += uLc[i] * beam(i, -D) / (0.14 + d * 1.6) * (0.16 * clamp(dot(N, D) * 0.5 + 0.5, 0.0, 1.0) + 0.34 * pow(max(dot(-V, D), 0.0), 4.0)) * (0.6 + 0.8 * lump); }      // a sun lights it from its side, and shines through it from behind
        vec3 o = uSkull - vW; o -= V * dot(o, V); c += (uTone + 0.15) * exp(-dot(o, o) * 170.0) * 0.55;      // the light they carry in their head
        gl_FragColor = vec4((1.0 - exp(-c * 1.4)) * a, a);
      }` });
    slots.push({ U, hits: Array.from({ length: HITS }, () => ({ id: null, p: [0, -9, 0], v: [0, 0, 0], k: 0, R: 0.1 })), meshes: LAYERS.map((l, j) => { const q = new THREE.Mesh(undefined, layer(l)); q.frustumCulled = false; q.visible = false; q.renderOrder = 35 + j * 0.2; parent.add(q); return q; }), who: null, s: {}, k: 0 });
  }
  // what goes through somebody: it opens the mist while it is there, and what it stirred drifts on and closes slowly
  function stirred(s, bones, things, dt) {
    const U = s.U, mid = bones[0][0]; for (const h of s.hits) h.on = false;
    for (const t of things) {
      if (Math.hypot(t.p[0] - mid[0], t.p[2] - mid[2]) > 1.1 + t.r) continue; let d = 9; for (const [a, b] of bones) d = Math.min(d, off(t.p, a, b)); if (d > t.r + 0.13) continue;
      let h = s.hits.find((x) => x.id === t.id); if (!h) { h = s.hits.reduce((a, b) => (b.k < a.k ? b : a)); if (h.k > 0.35) continue; Object.assign(h, { id: t.id, p: t.p.slice(), k: 0 }); }
      h.on = true; h.p = t.p.slice(); const v = Math.hypot(...t.v), q = Math.min(1, 1.2 / (v + 1e-6)); h.v = t.v.map((x) => x * q); h.R = Math.min(0.24, Math.max(0.07, t.r * 1.2 + 0.05)); h.c = t.c; h.k += (1 - h.k) * (1 - Math.exp(-dt * 7));
    }
    s.hits.forEach((h, i) => {
      if (!h.on) { h.k *= Math.exp(-dt * 0.45); h.p = h.p.map((x, j) => x + h.v[j] * dt * 0.5); h.v = h.v.map((x) => x * Math.exp(-dt * 1.3)); h.R = Math.min(0.30, h.R + dt * 0.02); if (h.k < 0.01) { h.k = 0; h.id = null; } }
      const q = U.uHit.value[i], w = U.uPush.value[i]; A.set(...h.p).applyMatrix4(parent.matrixWorld); q.set(A.x, A.y, A.z, h.k); A.set(...h.v).transformDirection(parent.matrixWorld).multiplyScalar(Math.hypot(...h.v)); w.set(A.x, A.y, A.z, h.R); if (h.c) U.uTint.value[i].copy(h.c);
    });
  }
  const P = { slots, of,
    // list: [{ id, head, look, hands, tone, floor, edge }]. things: [{ id, p, v, r, c }], whatever may float through them. Gives back where each one's head and palms are drawn, by id
    step(dt, list, things = []) {
      if (list.length) build(); of.clear();
      for (const s of slots) if (s.who && !list.some((x) => x.id === s.who)) { s.k -= dt * 1.5; if (s.k <= 0) { s.who = null; s.k = 0; } s.U.uK.value = s.k; for (const q of s.meshes) q.visible = s.k > 0.01; }      // whoever leaves fades
      for (const x of list) {
        let s = slots.find((q) => q.who === x.id); if (!s) { s = slots.find((q) => !q.who); if (!s) continue; s.who = x.id; s.s = {}; s.k = 0; for (const h of s.hits) { h.k = 0; h.id = null; } s.U.uEdge.value = x.edge ? 1 : 0; } s.k = Math.min(1, s.k + dt * 0.8);
        const r = pose(s.s, dt, x), U = s.U; r.bones.forEach(([a, b], i) => axes(U.uB.value[i], a, b, i === BONES - 1 ? r.look : r.fw, r.k, -LONG[i]).multiply(BACK[i])); U.uK.value = s.k; U.uFloor.value = x.floor || 0; U.uTall.value = r.k * 1.62; U.uTone.value.copy(x.tone); { const [a, b] = r.bones[BONES - 1]; U.uSkull.value.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).applyMatrix4(parent.matrixWorld); } U.uEdge.value += ((x.edge ? 1 : 0) - U.uEdge.value) * (1 - Math.exp(-dt * 2.5)); stirred(s, r.bones, things, dt); for (const q of s.meshes) q.visible = true; of.set(x.id, r);
      }
    } };
  return P;
}
