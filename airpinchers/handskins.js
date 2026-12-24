// Novelty hands, worn over the tracked joints: a monkey's, a skeleton's, a brass automaton's, a tree frog's
// and one of cracked lava. The monkey, the frog and the lava are carved from the ordinary hand model; the
// skeleton and the automaton are built from separate parts, one set for each joint. All of them are bent by
// the same bones as the hand itself, so each look is one or two draws a hand.
import * as THREE from 'three';

export const NOVELTY = ['monkey', 'skeleton', 'brass', 'frog', 'lava'];
const FING = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'], PART = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ss = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
const what = (name) => (name === 'wrist' ? { f: 5, k: -1 } : { f: FING.findIndex((x) => name.startsWith(x)), k: PART.findIndex((x) => name.endsWith(x)) });
const joint = (f, k) => `${FING[f]}-${PART[k]}`;

const VERT = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  attribute vec3 aTip; attribute vec4 aLay;
  varying vec3 vN, vW, vP, vTip; varying vec4 vLay;      // vLay: along the finger · up (back of the hand 1, palm -1) · material · towards the arm, metres
  #ifdef FUR
    attribute float aShell, aFur; varying float vShell, vFur;
  #endif
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    vec3 transformed = position;
    #ifdef FUR
      vShell = aShell; vFur = aFur;      // hairs rise, then lie down towards the fingertips
      transformed += (normal * (aShell * 0.75 - aShell * aShell * 0.22) + vec3(0.0, -1.0, 0.0) * aShell * aShell * 0.85) * aFur;
    #endif
    #include <skinning_vertex>
    vec4 wp = modelMatrix * vec4(transformed, 1.0);
    vN = normalize(mat3(modelMatrix) * objectNormal); vW = wp.xyz; vP = position; vTip = aTip; vLay = aLay;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const HEAD = /* glsl */ `
  varying vec3 vN, vW, vP, vTip; varying vec4 vLay;
  uniform float uTime, uPulse; uniform vec3 uTint;
  const vec3 K = vec3(0.250, 0.901, 0.350);
  float h1(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 h3(vec3 p) { return vec3(h1(p), h1(p + 19.7), h1(p + 41.3)); }
  float ns(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h1(i), h1(i + vec3(1, 0, 0)), f.x), mix(h1(i + vec3(0, 1, 0)), h1(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h1(i + vec3(0, 0, 1)), h1(i + vec3(1, 0, 1)), f.x), mix(h1(i + vec3(0, 1, 1)), h1(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  vec3 bump(vec3 n, float h) { vec3 dx = dFdx(vW), dy = dFdy(vW); vec3 a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a); return normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b)); }      // h in metres
  vec3 lit(vec3 n, float w) { return mix(vec3(0.075, 0.08, 0.12), vec3(0.30, 0.33, 0.40), n.y * 0.5 + 0.5) + vec3(1.0, 0.96, 0.90) * clamp((dot(n, K) + w) / (1.0 + w), 0.0, 1.0) * 0.72 + handLight(vW, n); }
  float shine(vec3 n, vec3 v, float p) { return pow(max(dot(n, normalize(v + K)), 0.0), p); }
  float melt() { return 1.0 - smoothstep(-0.012, 0.016, vLay.w); }
`;

const FRAG = {
  // dark leather: the skin under the fur, the palm, the fingertips and the nails
  monkey: /* glsl */ `
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float al = vLay.x, up = vLay.y, tip = 1.0 - smoothstep(0.004, 0.022, length(vTip));
      float k = 0.0; for (int i = 1; i < 4; i++) { float d = (al - float(i)) / 0.13; k += exp(-d * d); }
      float line = smoothstep(0.35, 0.95, abs(sin(al * 46.0 + ns(vP * 150.0) * 2.4))), palm = smoothstep(0.15, -0.35, up);
      vec3 z = vec3(vP.x, vP.y + 0.35 * abs(vP.z), vP.z); float q = ns(z * vec3(20.0, 62.0, 20.0) + 3.0) * 0.8 + ns(z * vec3(60.0, 120.0, 60.0)) * 0.2, fold = 1.0 - smoothstep(0.0, 0.030, abs(q - 0.5));
      float grain = ns(vP * 900.0) * 0.6 + ns(vP * 420.0) * 0.4, prints = tip * palm * (0.5 + 0.5 * sin(length(vTip * vec3(1.0, 1.0, 0.75) + vec3(0.0, 0.0, 0.004)) * 9500.0));
      float hgt = grain * 0.00016 - k * line * 0.00034 - fold * palm * (al < 1.1 ? 0.00050 : 0.00016) + prints * 0.00005;
      n = bump(n, hgt);
      vec3 c = mix(vec3(0.155, 0.110, 0.094), vec3(0.330, 0.235, 0.205), palm * (0.65 + 0.35 * tip)); c *= 0.80 + 0.40 * ns(vP * 60.0); c *= 1.0 - 0.45 * k * line - 0.42 * fold * palm;
      float hair = smoothstep(0.0, 0.004, vLay.z); c = mix(c, vec3(0.085, 0.048, 0.028), hair);
      float gloss = 0.10 + 0.16 * palm;
      vec2 o = vec2(vTip.x / 0.0050, (vTip.z + 0.0018) / 0.0072); float nail = (1.0 - smoothstep(0.88, 1.0, pow(pow(abs(o.x), 2.6) + pow(abs(o.y), 2.6), 0.385))) * smoothstep(0.0012, 0.0026, vTip.y);
      c = mix(c, vec3(0.30, 0.25, 0.22) * (0.8 + 0.3 * ns(vP * vec3(900.0, 90.0, 900.0))) + 0.22 * smoothstep(0.45, 1.0, -o.y), nail); gloss = mix(gloss, 0.75, nail);
      vec3 col = c * lit(n, 0.35) + vec3(0.9, 0.95, 1.0) * gloss * (shine(n, v, mix(16.0, 70.0, nail)) * 0.55 + pow(1.0 - max(dot(n, v), 0.0), 4.0) * 0.35);
      gl_FragColor = vec4(col, melt());
    }`,
  fur: /* glsl */ `
    varying float vShell, vFur;
    void main() {
      float len = vFur / 0.011; if (len < 0.06) discard;
      vec3 q = vP * vec3(1250.0, 300.0, 1250.0), c = floor(q), r = h3(c); float s = r.z, top = 0.50 + 0.50 * s, d = length((fract(q) - 0.5 - (r - 0.5) * 0.55) * vec3(1.0, 0.45, 1.0));
      if (vShell > top || d > 0.62 * (1.0 - 0.80 * vShell / top)) discard;
      if (s < smoothstep(-0.004, 0.030, vLay.w)) discard;      // thins out up the arm
      vec3 v = normalize(cameraPosition - vW), n = normalize(vN);
      float clump = ns(vP * vec3(130.0, 60.0, 130.0)); vec3 root = vec3(0.075, 0.042, 0.025), mid = mix(vec3(0.27, 0.140, 0.066), vec3(0.40, 0.225, 0.105), clump), end = mix(vec3(0.46, 0.28, 0.14), vec3(0.62, 0.44, 0.26), s * 0.5 + clump * 0.5);
      vec3 a = mix(mix(root, mid, smoothstep(0.0, 0.55, vShell)), end, smoothstep(0.50, 1.0, vShell / top));
      vec3 L = lit(n, 0.6); float rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
      gl_FragColor = vec4(a * L * (0.55 + 0.60 * vShell) + vec3(0.55, 0.40, 0.26) * rim * vShell * 0.20 + a * shine(n, v, 9.0) * 0.35 * vShell, 1.0);
    }`,
  skeleton: /* glsl */ `
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float end = vLay.y, big = ns(vP * 95.0), fine = ns(vP * vec3(700.0, 260.0, 700.0));
      float pits = smoothstep(0.70, 0.84, ns(vP * 640.0)) * (0.25 + 0.75 * end), crack = 1.0 - smoothstep(0.0, 0.020, abs(ns(vP * vec3(150.0, 34.0, 150.0) + 7.0) - 0.5));
      n = bump(n, fine * 0.00012 - pits * 0.00030 - crack * (1.0 - end) * 0.00012);
      vec3 c = mix(vec3(0.80, 0.73, 0.59), vec3(0.62, 0.50, 0.34), smoothstep(0.35, 0.80, big) * 0.6 + 0.35 * end); c *= 1.0 - 0.55 * pits - 0.28 * crack * (1.0 - end); c = mix(c, vec3(0.36, 0.25, 0.16), vLay.z * 0.75);
      vec3 col = c * lit(n, 0.30) * (0.90 - 0.18 * end) + vec3(0.42, 0.24, 0.12) * pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 2.0) * 0.10 + vec3(1.0, 0.95, 0.85) * shine(n, v, 34.0) * 0.16;
      gl_FragColor = vec4(col, 1.0 - smoothstep(0.026, 0.050, vLay.w));
    }`,
  brass: /* glsl */ `
    vec3 env(vec3 r) {
      vec3 c = mix(vec3(0.030, 0.026, 0.040), vec3(0.20, 0.22, 0.30), smoothstep(-0.25, 0.65, r.y)); c = mix(c, vec3(0.10, 0.07, 0.05), smoothstep(-0.2, -0.8, r.y));
      c += vec3(1.0, 0.95, 0.86) * smoothstep(0.80, 0.90, dot(r, K)) * 1.5 + vec3(0.42, 0.52, 0.80) * smoothstep(0.86, 0.95, dot(r, vec3(-0.78, 0.30, 0.55))) * 0.8; c += vec3(0.60, 0.55, 0.50) * exp(-pow((r.y - 0.12) * 9.0, 2.0)) * 0.30; return c * 1.25 + vec3(0.05, 0.045, 0.04) + handLight(vW, r) * 0.8; }
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float m = vLay.z, worn = ns(vP * 210.0), brush = ns(vP * vec3(2400.0, 160.0, 2400.0)); vec3 col;
      if (m > 3.5 && m < 4.5) { float b = 0.55 + 0.20 * sin(uTime * 1.3 + vP.y * 40.0) + 0.45 * uPulse; col = mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.86, 0.55), pow(max(dot(n, v), 0.0), 3.0)) * b; }
      else if (m > 4.5) { float g = step(0.5, fract(vP.y * 900.0)); n = bump(n, g * 0.0001); col = vec3(0.045, 0.040, 0.042) * lit(n, 0.3) + vec3(0.05) * shine(n, v, 12.0); }
      else {
        n = bump(n, brush * 0.000022 + worn * 0.00004); vec3 r = reflect(-v, n); float fr = pow(1.0 - max(dot(n, v), 0.0), 5.0);
        if (m > 2.5) { vec3 base = mix(vec3(0.010, 0.105, 0.125), vec3(0.020, 0.200, 0.205), worn); col = base * lit(n, 0.2) * 1.5 + env(r) * (0.09 + 0.8 * fr); }      // enamel under a clear coat
        else { vec3 f = m > 1.5 ? vec3(0.36, 0.38, 0.43) : mix(vec3(0.88, 0.58, 0.24), vec3(0.98, 0.74, 0.40), worn); float green = m < 1.5 ? smoothstep(0.62, 0.82, ns(vP * 85.0 + 5.0)) * 0.42 : 0.0; col = env(r) * mix(f, vec3(1.0), fr) * 1.35 + f * lit(n, 0.25) * 0.42; col = mix(col, vec3(0.10, 0.20, 0.17) * lit(n, 0.3), green); }
        col *= 1.0 - 0.62 * vLay.y;      // dirt settles in the joints
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
  frog: /* glsl */ `
    void main() {
      vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW); bool web = vLay.z > 0.5 && vLay.z < 1.5, disc = vLay.z > 1.5; if (!web && !gl_FrontFacing) discard;      // only the webs have two sides
      if (web && dot(n, v) < 0.0) n = -n;
      float al = disc ? 4.0 : vLay.x, up = disc ? 0.6 : vLay.y, pad = disc ? 1.0 : 0.0, side = (1.0 - smoothstep(0.10, 0.42, abs(up - 0.02))) * smoothstep(-0.006, -0.03, vLay.w), a = 1.0;
      vec3 back = mix(vec3(0.075, 0.30, 0.050), vec3(0.25, 0.56, 0.11), ns(vP * 75.0)), belly = vec3(0.78, 0.66, 0.44), orange = mix(vec3(0.86, 0.25, 0.035), vec3(1.0, 0.46, 0.08), ns(vP * 120.0));
      vec3 c = mix(belly, back, smoothstep(-0.12, 0.22, up)); c = mix(c, back, smoothstep(-0.03, -0.004, vLay.w)); c = mix(c, vec3(0.07, 0.20, 0.62), side * (1.0 - smoothstep(1.2, 2.2, al)) * 0.85);
      vec3 g = vP * 105.0, ic = floor(g); float spot = 0.0; vec3 hh = h3(ic); spot = (hh.x > 0.62 ? 1.0 : 0.0) * (1.0 - smoothstep(0.16, 0.26, length(fract(g) - 0.5 - (hh - 0.5) * 0.4))); c = mix(c, vec3(0.93, 0.95, 0.72), spot * smoothstep(0.35, 0.6, up) * (1.0 - smoothstep(1.4, 2.0, al)) * 0.85);
      c = mix(c, orange, smoothstep(1.55, 2.5, al)); c = mix(c, vec3(1.0, 0.56, 0.18), pad * 0.7);
      float grain = ns(vP * 620.0) * 0.00012, rim = 0.0; if (disc) { vec2 hx = vTip.xz * 1500.0; grain += (sin(hx.x) * sin(hx.y * 0.58 + hx.x * 0.5)) * 0.00005; }
      if (web) { float vein = 1.0 - smoothstep(0.0, 0.06, abs(ns(vP * vec3(230.0, 90.0, 230.0)) - 0.5)); c = mix(vec3(0.96, 0.40, 0.14), vec3(0.72, 0.13, 0.08), vein * 0.7); a = 0.72 + 0.20 * vein; grain *= 0.4; }
      n = bump(n, grain); float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
      vec3 col = c * lit(n, 0.55) * (1.0 - 0.25 * rim) + c * c * fr * 0.35 + vec3(0.95, 1.0, 1.0) * (shine(n, v, 130.0) * 0.85 + shine(n, v, 18.0) * 0.13 + fr * 0.14);
      gl_FragColor = vec4(col, a * melt());
    }`,
  lava: /* glsl */ `
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW), g = vP * 92.0 + (ns(vP * 160.0) - 0.5) * 0.5, b = floor(g - 0.5); float f1 = 9.0, f2 = 9.0; vec3 id = vec3(0.0);
      for (int i = 0; i < 8; i++) { vec3 c = b + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), o = c + 0.5 + (h3(c) - 0.5) * 0.72 - g; float d = dot(o, o); if (d < f1) { f2 = f1; f1 = d; id = c; } else if (d < f2) f2 = d; }
      float edge = sqrt(f2) - sqrt(f1), tilt = h1(id + 3.0), rough = ns(vP * 520.0) * 0.6 + ns(vP * 1300.0) * 0.4;
      n = normalize(n + (h3(id) - 0.5) * 0.55); n = bump(n, rough * 0.00042 + smoothstep(0.0, 0.22, edge) * 0.0009);
      float flow = ns(vP * 48.0 + vec3(0.0, uTime * 0.22, 0.0)), breathe = 0.80 + 0.20 * sin(uTime * 0.7 + vP.y * 26.0) + 0.55 * uPulse, heat = (0.30 + 0.95 * smoothstep(0.25, 0.75, flow)) * breathe, w = 0.050 + 0.075 * smoothstep(0.35, 0.8, flow);
      float core = 1.0 - smoothstep(0.0, w, edge), halo = 1.0 - smoothstep(0.0, w * 4.2, edge);
      vec3 rock = mix(vec3(0.034, 0.030, 0.034), vec3(0.090, 0.076, 0.074), tilt) * (0.65 + 0.7 * rough);
      vec3 col = rock * lit(n, 0.2) * 1.5 + vec3(0.55) * shine(n, v, 22.0) * 0.12 + vec3(1.0, 0.16, 0.02) * halo * halo * heat * 0.30 + mix(vec3(1.0, 0.20, 0.02), vec3(1.0, 0.74, 0.28), core * core * heat) * core * heat * 0.95;
      gl_FragColor = vec4(col, melt());
    }`,
};

// ---- the ordinary hand, welded, rounded and carved ---------------------------------------------------
function carve(h, { finer = 1, shape, push }) {
  const g = h.mesh.geometry, P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, bones = h.mesh.skeleton.bones, inv = bones.map((b) => h.inv[b.name]), rest = inv.map((m) => m.clone().invert()), info = bones.map((b) => ({ ...what(b.name), s: h.span[b.name] || 0.012, name: b.name }));
  let V = [], T = []; const at = new Map(), to = [];
  for (let i = 0; i < P.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(P, i), key = `${Math.round(p.x * 2e4)},${Math.round(p.y * 2e4)},${Math.round(p.z * 2e4)}`; let k = at.get(key);
    if (k === undefined) { const w = new Map(); for (let q = 0; q < 4; q++) { const x = SW.getComponent(i, q); if (x > 0.002) w.set(SI.getComponent(i, q), x + (w.get(SI.getComponent(i, q)) || 0)); } k = V.length; V.push({ p, n: new THREE.Vector3(), w }); at.set(key, k); }
    V[k].n.add(new THREE.Vector3().fromBufferAttribute(N, i)); to.push(k);
  }
  const I = g.index; for (let i = 0; i < I.count; i += 3) { const t = [0, 1, 2].map((q) => to[I.getX(i + q)]); if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) T.push(t); }
  for (const v of V) v.n.normalize();
  for (let r = 0; r < finer; r++) {      // each side is halved, and the new point pushed out to where the round surface would be
    const mid = new Map(), half = (a, b) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (mid.has(key)) return mid.get(key); const A = V[a], B = V[b], m = A.p.clone().add(B.p).multiplyScalar(0.5), pa = m.clone().addScaledVector(A.n, A.p.clone().sub(m).dot(A.n)), pb = m.clone().addScaledVector(B.n, B.p.clone().sub(m).dot(B.n)), w = new Map(A.w); for (const [k, x] of A.w) w.set(k, x / 2); for (const [k, x] of B.w) w.set(k, (w.get(k) || 0) + x / 2); V.push({ p: m.lerp(pa.add(pb).multiplyScalar(0.5), 0.7), n: A.n.clone().add(B.n).normalize(), w }); mid.set(key, V.length - 1); return V.length - 1; };
    const U = []; for (const [a, b, c] of T) { const x = half(a, b), y = half(b, c), z = half(c, a); U.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]); } T = U;
  }
  const l = new THREE.Vector3(), d = new THREE.Vector3(), wristY = bones.findIndex((b) => b.name === 'wrist');
  for (const v of V) {
    v.w = [...v.w].sort((a, b) => b[1] - a[1]).slice(0, 4); const sum = v.w.reduce((s, x) => s + x[1], 0); for (const x of v.w) x[1] /= sum;
    v.al = v.up = 0; v.f = 5; let fw = 0; for (const [b, w] of v.w) { l.copy(v.p).applyMatrix4(inv[b]); d.copy(v.n).transformDirection(inv[b]); const q = info[b]; v.al += w * (q.k + clamp(-l.z / (q.k < 0 ? 0.03 : q.s), 0, 1)); v.up += w * d.y; if (q.k >= 1 && w > fw) { fw = w; v.f = q.f; } }
    let best = 1e9; bones.forEach((b, i) => { if (info[i].k !== 4) return; l.copy(v.p).applyMatrix4(inv[i]); if (l.lengthSq() < best) { best = l.lengthSq(); v.tip = l.toArray(); } }); v.arm = l.copy(v.p).applyMatrix4(inv[wristY]).z;
    if (shape) { const out = new THREE.Vector3(); for (const [b, w] of v.w) { l.copy(v.p).applyMatrix4(inv[b]); const [x, y, z] = shape(v, info[b], l); l.x *= x; l.y *= y; l.z += z || 0; out.addScaledVector(l.applyMatrix4(rest[b]), w); } v.q = out; }
  }
  if (shape) for (const v of V) v.p = v.q;
  const flat = () => { for (const v of V) v.m = new THREE.Vector3(); const a = new THREE.Vector3(), b = new THREE.Vector3(); for (const [i, j, k] of T) { a.subVectors(V[j].p, V[i].p); b.subVectors(V[k].p, V[i].p); a.cross(b); V[i].m.add(a); V[j].m.add(a); V[k].m.add(a); } for (const v of V) v.n = v.m.normalize(); };
  flat(); if (push) { for (const v of V) v.p.addScaledVector(v.n, push(v)); flat(); }
  return { V, T };
}
function geometry({ V, T }, lay = (v) => 0) {
  const g = new THREE.BufferGeometry(), F = (n, f) => new THREE.BufferAttribute(new Float32Array(V.flatMap(f)), n);
  g.setAttribute('position', F(3, (v) => v.p.toArray())); g.setAttribute('normal', F(3, (v) => v.n.toArray())); g.setAttribute('aTip', F(3, (v) => v.tip || [9, 9, 9])); g.setAttribute('aLay', F(4, (v) => [v.al, v.up, lay(v), v.arm]));
  g.setAttribute('skinWeight', F(4, (v) => [0, 1, 2, 3].map((k) => v.w[k]?.[1] || 0))); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(V.flatMap((v) => [0, 1, 2, 3].map((k) => v.w[k]?.[0] || 0))), 4)); g.setIndex(T.flat()); return g;
}

// ---- parts: each belongs to one joint, whose own space runs from the joint towards the fingertip along -z, with y up out of the back of the hand
function parts(h) {
  const bones = h.mesh.skeleton.bones, V = [], T = [], K = {}, rest = {}, id = {}; bones.forEach((b, i) => { rest[b.name] = h.inv[b.name].clone().invert(); id[b.name] = i; }); const wr = h.inv.wrist, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const vert = (bone, p, n, mat, dirt) => { p.applyMatrix4(rest[bone]); n.transformDirection(rest[bone]); V.push({ p, n, w: [[id[bone], 1]], al: 0, up: dirt, mat, arm: c.copy(p).applyMatrix4(wr).z, tip: bone === 'wrist' ? null : c.copy(p).applyMatrix4(h.inv[`${FING[what(bone).f]}-tip`]).toArray() }); return V.length - 1; };
  const tri = (i, j, k) => { a.subVectors(V[j].p, V[i].p); b.subVectors(V[k].p, V[i].p); a.cross(b); if (a.lengthSq() < 1e-18) return; if (a.dot(V[i].n) + a.dot(V[j].n) + a.dot(V[k].n) < 0) T.push([i, k, j]); else T.push([i, j, k]); };
  // rings: [along, half width, half height, sideways, up]. sharp: every band has its own edges. e: 2 round, 5 nearly square
  K.loft = (bone, rings, { mat = 1, seg = 18, e = 2, sharp = false, m = null, dirt = () => 0 } = {}) => {
    const R = rings.map((r) => ({ s: r[0], x: r[1], y: r[2], cx: r[3] || 0, cy: r[4] || 0 })), slope = (i, j) => { const dr = (R[j].x + R[j].y - R[i].x - R[i].y) / 2, ds = R[j].s - R[i].s, q = Math.hypot(dr, ds) || 1; return [ds / q, -dr / q]; };
    const ring = (i, [rad, fwd]) => { const o = []; for (let k = 0; k < seg; k++) { const t = k / seg * Math.PI * 2, C = Math.cos(t), S = Math.sin(t), f = 2 / e, r = R[i], px = Math.sign(C) * Math.abs(C) ** f, py = Math.sign(S) * Math.abs(S) ** f, nx = Math.sign(C) * Math.abs(C) ** (2 - f) / Math.max(r.x, 1e-4), ny = Math.sign(S) * Math.abs(S) ** (2 - f) / Math.max(r.y, 1e-4), q = Math.hypot(nx, ny) || 1, p = new THREE.Vector3(r.cx + px * r.x, r.cy + py * r.y, -r.s), n = new THREE.Vector3(nx / q * rad, ny / q * rad, -fwd).normalize(); if (m) { p.applyMatrix4(m); n.transformDirection(m); } o.push(vert(bone, p, n, mat, dirt(r.s, i / (R.length - 1)))); } return o; };
    const join = (A, B) => { for (let k = 0; k < seg; k++) { const q = (k + 1) % seg; tri(A[k], B[k], B[q]); tri(A[k], B[q], A[q]); } };
    if (sharp) for (let i = 0; i + 1 < R.length; i++) { const s = slope(i, i + 1); join(ring(i, s), ring(i + 1, s)); }
    else { let last = null; R.forEach((_, i) => { const s = slope(Math.max(0, i - 1), Math.min(R.length - 1, i + 1)), o = ring(i, s); if (last) join(last, o); last = o; }); }
  };
  K.ball = (bone, [x, y, z], [rx, ry, rz], o = {}) => K.loft(bone, Array.from({ length: 8 }, (_, i) => { const t = i / 7 * Math.PI, s = Math.max(0.02, Math.sin(t)); return [-z - Math.cos(t) * rz, rx * s, ry * s, x, y]; }), { seg: 12, ...o });
  K.across = (bone, [x, y, z], r, w, o = {}) => K.loft(bone, [[-w, r * 0.05, r * 0.05], [-w, r * 0.80, r * 0.80], [-w * 0.88, r, r], [w * 0.88, r, r], [w, r * 0.80, r * 0.80], [w, r * 0.05, r * 0.05]], { sharp: true, seg: 16, ...o, m: new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)) });
  K.done = () => geometry({ V, T }, (v) => v.mat); return K;
}

const MAKE = {
  monkey(h) {
    const shape = (v, b) => { const j = Math.exp(-(((v.al - 2) / 0.22) ** 2)) + Math.exp(-(((v.al - 3) / 0.18) ** 2)); if (b.k < 1) return [0.97, 0.95]; const s = (b.f === 0 ? 0.92 : 1.05) + 0.085 * j - 0.05 * ss(v.al, 3.3, 4); return [s, s * (v.al > 3.2 ? 0.94 : 1)]; };
    const skin = carve(h, { finer: 1, shape }), coat = carve(h, { finer: 0, shape }), hair = (v) => { const on = ss(v.up, -0.30, 0.30), arm = ss(v.arm, -0.022, 0.004), f = v.f < 5 || v.al > 1 ? 1 - ss(v.al, v.f === 0 ? 2.2 : 2.45, v.f === 0 ? 2.9 : 3.0) : 1; return Math.max(on * f * mix(0.0095, 0.0052, ss(v.al, 0.7, 2.1)), arm * 0.0115); };
    const g = geometry(coat), fur = coat.V.map(hair), G = new THREE.InstancedBufferGeometry(), shells = 15; for (const k in g.attributes) G.setAttribute(k, g.attributes[k]); G.setAttribute('aFur', new THREE.BufferAttribute(new Float32Array(fur), 1)); G.setIndex(coat.T.filter((t) => t.some((i) => fur[i] > 0.0005)).flat());
    G.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: shells }, (_, i) => (i + 1) / shells)), 1)); G.instanceCount = shells; return [['monkey', geometry(skin, hair)], ['fur', G, { FUR: 1 }]];
  },
  skeleton(h, side) {
    const K = parts(h), m = side === 'left' ? 1 : -1, end = (L) => (s) => Math.max(1 - ss(s, 0, L * 0.26), ss(s, L * 0.76, L)); let q = 1;
    for (let f = 0; f < 5; f++) for (let k = 0; k < 4; k++) {
      if (f === 0 && k === 2) continue; const n = joint(f, k), L = h.span[n], r = k === 0 ? (f === 0 ? 0.0062 : 0.0054) : [0.0066, 0.0060, 0.0062, 0.0058, 0.0050][f] * [0, 1, 0.86, 0.74][k], o = { seg: 14, dirt: end(L), mat: 0 }; q = (q * 7) % 11;
      if (k < 3) {
        const bow = 0.0012 * (f === 0 ? 0.5 : 1); K.loft(n, [[L * 0.045, r * 0.30, r * 0.30], [L * 0.05, r * 1.02, r * 0.92], [L * 0.11, r * 1.20, r * 1.04], [L * 0.22, r * 0.90, r * 0.80, 0, bow * 0.4], [L * 0.38, r * 0.60, r * 0.58, 0, bow], [L * 0.58, r * 0.55, r * 0.53, 0, bow], [L * 0.74, r * 0.72, r * 0.64, 0, bow * 0.5], [L * 0.86, r * 1.00, r * 0.82], [L * 0.93, r * 0.94, r * 0.80], [L * 0.965, r * 0.40, r * 0.36]], o);
        for (const s of [-1, 1]) K.ball(n, [s * r * 0.52, -r * 0.08, -L * 0.915], [r * 0.56, r * 0.86, r * 0.80], { mat: 0, dirt: () => 0.7 });
      } else { const Z = L + 0.004; K.loft(n, [[Z * 0.05, r * 0.3, r * 0.3], [Z * 0.06, r * 1.08, r * 0.94], [Z * 0.16, r * 1.16, r * 0.92], [Z * 0.34, r * 0.72, r * 0.62], [Z * 0.60, r * 0.54, r * 0.46], [Z * 0.76, r * 0.74, r * 0.44], [Z * 0.89, r * 0.92, r * 0.42], [Z * 0.97, r * 0.72, r * 0.32], [Z, r * 0.14, r * 0.1]], { ...o, dirt: (s) => 1 - ss(s, 0, Z * 0.35) + 0.6 * ss(s, Z * 0.75, Z) }); }
    }
    // the eight small bones of the wrist: blocky, no two alike, packed close
    for (const [x, y, z, rx, ry, rz, tw] of [[0.0150, -0.0008, -0.0045, 0.0078, 0.0070, 0.0098, 0.5], [0.0040, 0.0012, -0.0050, 0.0068, 0.0076, 0.0080, -0.2], [-0.0068, 0.0004, -0.0055, 0.0064, 0.0070, 0.0078, 0.35], [-0.0128, -0.0052, -0.0070, 0.0046, 0.0050, 0.0056, 0], [0.0180, -0.0016, -0.0205, 0.0074, 0.0070, 0.0076, -0.3], [0.0092, 0.0014, -0.0205, 0.0056, 0.0072, 0.0074, 0.25], [-0.0008, 0.0022, -0.0190, 0.0068, 0.0080, 0.0118, -0.1], [-0.0116, 0.0002, -0.0200, 0.0074, 0.0074, 0.0096, 0.3]]) {
      const M = new THREE.Matrix4().makeTranslation(x * m, y, z).multiply(new THREE.Matrix4().makeRotationY(tw * m)); K.loft('wrist', [[-rz, rx * 0.12, ry * 0.12], [-rz * 0.94, rx * 0.58, ry * 0.60], [-rz * 0.62, rx * 0.94, ry * 0.88], [-rz * 0.15, rx * 0.86, ry * 0.92], [rz * 0.25, rx * 0.90, ry * 0.86], [rz * 0.66, rx * 0.98, ry * 0.94], [rz * 0.94, rx * 0.62, ry * 0.66], [rz, rx * 0.12, ry * 0.12]], { mat: 0.12, e: 2.7, seg: 16, m: M, dirt: (q, t) => 0.25 + 1.1 * Math.abs(t - 0.5) }); }
    for (const [x, r, w] of [[0.0095, 0.0066, 0.0118], [-0.0125, 0.0044, 0.0068]]) K.loft('wrist', [[-0.0040, w * 0.35, r * 0.4, x * m], [-0.0052, w * 0.86, r * 0.95, x * m], [-0.0085, w, r * 1.08, x * m], [-0.016, w * 0.98, r * 1.12, x * m], [-0.026, r * 0.96, r * 0.92, x * m], [-0.052, r * 0.76, r * 0.80, x * m * 0.96], [-0.060, r * 0.74, r * 0.78, x * m * 0.94]], { mat: 0, dirt: (s) => ss(s, -0.024, -0.009) });
    return [['skeleton', K.done()]];
  },
  brass(h, side) {
    const K = parts(h), m = side === 'left' ? 1 : -1, BR = 1, ST = 2, EN = 3, GL = 4, RU = 5;
    const shell = (n, a, z, x, y, o = {}) => { const c = Math.min(0.0011, x * 0.2); K.loft(n, [[a, x * 0.55, y * 0.55], [a, x - c, y - c], [a + c, x, y], [z - c, x * (o.taper || 1), y * (o.taper || 1)], [z, x * (o.taper || 1) - c, y * (o.taper || 1) - c], [z, x * 0.5, y * 0.5]], { sharp: true, e: 3.6, seg: 24, mat: BR, dirt: (s, t) => (t < 0.05 || t > 0.95 ? 1 : 0), ...o }); };
    for (let f = 0; f < 5; f++) for (let k = 1; k < 4; k++) {
      if (f === 0 && k === 2) continue; const n = joint(f, k), L = h.span[n], r = [0.0098, 0.0084, 0.0086, 0.0082, 0.0072][f] * [0, 1, 0.92, 0.84][k];
      K.loft(n, [[0, r * 0.50, r * 0.50], [L, r * 0.50, r * 0.50]], { mat: ST, seg: 10, dirt: () => 0.45 }); K.across(n, [0, 0, 0], r * 0.74, r * 0.92, { mat: ST, dirt: () => 0.1 }); for (const s of [-1, 1]) { K.across(n, [s * r * 0.96, 0, 0], r * 0.46, r * 0.10, { mat: BR }); K.across(n, [s * r * 1.05, 0, 0], r * 0.17, r * 0.05, { mat: GL }); }
      if (k < 3) {
        shell(n, r * 0.74, L - r * 0.72, r, r * 0.94); K.loft(n, [[L * 0.5 - 0.0007, r * 1.035, r * 0.975], [L * 0.5 + 0.0007, r * 1.035, r * 0.975]], { mat: ST, e: 3.6, seg: 24, sharp: true, dirt: () => 0.4 });
        for (const [u, w] of [[r * 1.0, L * 0.5 - 0.0018], [L * 0.5 + 0.0018, L - r * 1.0]]) if (w - u > 0.004) K.loft(n, [[u, r * 0.30, r * 0.05, 0, r * 0.90], [u + 0.0008, r * 0.52, r * 0.15, 0, r * 0.90], [w - 0.0008, r * 0.52, r * 0.15, 0, r * 0.90], [w, r * 0.30, r * 0.05, 0, r * 0.90]], { mat: EN, e: 3, seg: 14, sharp: true });
      } else {
        const Z = L + 0.006; K.loft(n, [[r * 0.74, r * 0.5, r * 0.5], [r * 0.74, r * 0.92, r * 0.88], [r * 0.86, r, r * 0.95], [Z * 0.55, r * 0.98, r * 0.92]], { mat: BR, e: 3.2, seg: 24, sharp: true }); K.loft(n, [[Z * 0.55, r * 0.90, r * 0.84], [Z * 0.60, r * 0.90, r * 0.84]], { mat: GL, seg: 24, sharp: true });
        K.loft(n, [[Z * 0.60, r * 0.5, r * 0.5], [Z * 0.60, r * 0.97, r * 0.91], [Z * 0.78, r * 0.92, r * 0.84], [Z * 0.90, r * 0.74, r * 0.66], [Z * 0.97, r * 0.44, r * 0.38], [Z, r * 0.06, r * 0.05]], { mat: BR, seg: 24, e: 2.4 }); K.ball(n, [0, -r * 0.52, -Z * 0.76], [r * 0.66, r * 0.52, Z * 0.20], { mat: RU });
      }
    }
    { const n = joint(0, 0), L = h.span[n], r = 0.0108; K.loft(n, [[0, r * 0.5, r * 0.5], [L, r * 0.45, r * 0.45]], { mat: ST, seg: 10, dirt: () => 0.4 }); shell(n, 0.004, L - 0.0078, r * 1.08, r * 0.92, { taper: 0.88 }); K.loft(n, [[0.010, r * 0.4, 0.0004, 0, r * 0.86], [0.011, r * 0.66, 0.0016, 0, r * 0.86], [L - 0.014, r * 0.56, 0.0016, 0, r * 0.80], [L - 0.013, r * 0.3, 0.0004, 0, r * 0.80]], { mat: EN, e: 3, seg: 14, sharp: true }); }
    for (let f = 1; f < 5; f++) { const n = joint(f, 0), L = h.span[n], w = [0, 0.0098, 0.0094, 0.0092, 0.0090][f]; shell(n, 0.002, L - 0.0066, w, 0.0086, { taper: 0.93 }); K.loft(n, [[L - 0.012, 0.0036, 0.0036], [L, 0.0034, 0.0034]], { mat: ST, seg: 10 });
      if (f !== 2) K.loft(n, [[0.008, w * 0.4, 0.0004, 0, 0.0082], [0.0088, w * 0.60, 0.0014, 0, 0.0082], [L - 0.0135, w * 0.56, 0.0014, 0, 0.0078], [L - 0.0127, w * 0.36, 0.0004, 0, 0.0078]], { mat: EN, e: 3, seg: 14, sharp: true }); }
    // a small round window over the heart of it, and a grip in the palm
    { const n = joint(2, 0), L = h.span[n], M = (y, s) => new THREE.Matrix4().makeTranslation(0, y, -L * 0.52).multiply(new THREE.Matrix4().makeRotationX(s * Math.PI / 2)); K.loft(n, [[-0.002, 0.0112, 0.0112], [0.0022, 0.0112, 0.0112], [0.0030, 0.0102, 0.0102], [0.0030, 0.0082, 0.0082], [0.0014, 0.0080, 0.0080]], { mat: BR, seg: 30, sharp: true, m: M(0.0088, 1) }); K.loft(n, [[0.0010, 0.0081, 0.0081], [0.0024, 0.0066, 0.0066], [0.0032, 0.0036, 0.0036], [0.0034, 0.0003, 0.0003]], { mat: GL, seg: 24, m: M(0.0088, 1) });
      for (let i = 0; i < 8; i++) { const t = i / 8 * 6.283; K.ball(n, [Math.cos(t) * 0.0096, 0.0118, -L * 0.52 + Math.sin(t) * 0.0096], [0.0009, 0.0007, 0.0009], { mat: ST, seg: 8 }); }
      for (let i = 0; i < 5; i++) K.across(n, [-0.004 * m, -0.0088, -0.010 - i * 0.0095], 0.0028, 0.021, { mat: i % 2 ? RU : ST, e: 2 }); }
    K.loft('wrist', [[-0.002, 0.010, 0.008], [-0.001, 0.0185, 0.0125], [0.004, 0.0200, 0.0138], [0.010, 0.0185, 0.0125], [0.013, 0.012, 0.008]], { mat: ST, seg: 28, e: 2.3, dirt: () => 0.15 });
    shell('wrist', 0.0125, 0.0305, 0.0225, 0.0118, { e: 3, seg: 30, taper: 1.06, dirt: (q, t) => (t < 0.05 || t > 0.95 ? 0.8 : 0) }); K.loft('wrist', [[0.0150, 0.0150, 0.0004, 0, 0.0114], [0.0158, 0.0170, 0.0014, 0, 0.0114], [0.0272, 0.0178, 0.0016, 0, 0.0117], [0.0280, 0.0160, 0.0004, 0, 0.0117]], { mat: EN, e: 4, seg: 22, sharp: true });
    const X = 0.0250, Y = 0.0168; K.loft('wrist', [[0.0045, X * 0.80, Y * 0.80], [0.0045, X * 0.95, Y * 0.95], [0.0036, X, Y], [0.002, X, Y]], { mat: BR, e: 2.8, seg: 36, sharp: true }); K.loft('wrist', [[0.002, X * 0.94, Y * 0.94], [-0.001, X * 0.94, Y * 0.94]], { mat: GL, e: 2.8, seg: 36, sharp: true });
    K.loft('wrist', [[-0.001, X * 0.7, Y * 0.7], [-0.001, X * 1.04, Y * 1.04], [-0.003, X * 1.08, Y * 1.08], [-0.012, X * 1.08, Y * 1.08], [-0.013, X * 1.02, Y * 1.02]], { mat: BR, e: 2.8, seg: 36, sharp: true }); K.loft('wrist', [[-0.013, X * 1.02, Y * 1.02], [-0.026, X * 1.05, Y * 1.05]], { mat: EN, e: 2.8, seg: 36, sharp: true }); K.loft('wrist', [[-0.026, X * 1.10, Y * 1.10], [-0.033, X * 1.12, Y * 1.12], [-0.034, X * 1.06, Y * 1.06], [-0.034, 0.001, 0.001]], { mat: BR, e: 2.8, seg: 36, sharp: true });
    for (let i = 0; i < 14; i++) { const t = i / 14 * 6.283, C = Math.cos(t), S = Math.sin(t), f = 2 / 2.8; K.ball('wrist', [Math.sign(C) * Math.abs(C) ** f * X * 1.08, Math.sign(S) * Math.abs(S) ** f * Y * 1.08, 0.0075], [0.0014, 0.0013, 0.0013], { mat: ST, seg: 8 }); }
    return [['brass', K.done()]];
  },
  frog(h) {
    const M = carve(h, { finer: 1, shape: (v, b, l) => { if (b.k < 1) return [0.94, 0.90]; const thin = mix(0.98, 0.70, ss(v.al, 1.05, 1.9)) ; return [thin, thin * mix(1, 0.62, ss(v.al, 3.15, 3.7)), 0.006 * ss(v.al, 3.6, 4)]; } }), pads = parts(h);
    FING.forEach((n, f) => { const k = f === 0 ? 1.12 : f === 4 ? 0.88 : 1; pads.loft(`${n}-tip`, Array.from({ length: 13 }, (_, i) => { const t = i / 12 * Math.PI, w = Math.max(0.02, Math.sin(t) ** 0.86); return [0.0008 - Math.cos(t) * 0.0098 * k, 0.0108 * k * w, 0.0054 * k * w ** 0.7, 0, -0.0010 - 0.0008 * Math.cos(t)]; }), { mat: 2, seg: 28 }); });
    const bones = h.mesh.skeleton.bones, id = {}, rest = {}; bones.forEach((b, i) => { id[b.name] = i; rest[b.name] = h.inv[b.name].clone().invert(); });
    const point = (f, al) => { let k = Math.min(3, Math.floor(al)); if (f === 0 && k === 2) k = 1; const n = joint(f, k), L = h.span[n]; return { n: id[n], p: new THREE.Vector3(0, -0.0012, -L * (al - k)).applyMatrix4(rest[n]) }; }, wr = h.inv.wrist, down = (n) => new THREE.Vector3(0, -1, 0).transformDirection(rest[bones[n].name]);
    for (const [f, g, lo, hi, lo2, hi2, dip] of [[1, 2, 0.86, 2.75, 0.86, 2.70, 0.42], [2, 3, 0.86, 2.70, 0.86, 2.75, 0.42], [3, 4, 0.86, 2.55, 0.86, 2.85, 0.42], [0, 1, 0.35, 1.85, 0.55, 1.62, 0.50]]) {
      const U = 10, R = 8, o = M.V.length; for (let j = 0; j <= R; j++) for (let i = 0; i <= U; i++) { const u = i / U, v = j / R * (1 - dip * 4 * u * (1 - u)), A = point(f, mix(lo, hi, v)), B = point(g, mix(lo2, hi2, v)), p = A.p.clone().lerp(B.p, u).addScaledVector(down(A.n), 0.0022 * 4 * u * (1 - u)); M.V.push({ p, n: new THREE.Vector3(), w: A.n === B.n ? [[A.n, 1]] : [[A.n, 1 - u], [B.n, u]], al: mix(lo, hi, v), up: 0, web: 1, arm: p.clone().applyMatrix4(wr).z }); }
      const a = new THREE.Vector3(), b = new THREE.Vector3(); for (let j = 0; j < R; j++) for (let i = 0; i < U; i++) { const q = o + j * (U + 1) + i; for (const t of [[q, q + 1, q + U + 1], [q + 1, q + U + 2, q + U + 1]]) { M.T.push(t); a.subVectors(M.V[t[1]].p, M.V[t[0]].p); b.subVectors(M.V[t[2]].p, M.V[t[0]].p); a.cross(b); for (const x of t) M.V[x].n.add(a); } } for (let i = o; i < M.V.length; i++) M.V[i].n.normalize();
    }
    return [['frog', pads.done(), null, { side: THREE.DoubleSide }], ['frog', geometry(M, (v) => (v.web ? 1 : 0)), null, { side: THREE.DoubleSide }]];
  },
  lava(h) { return [['lava', geometry(carve(h, { finer: 1, shape: (v, b) => (b.k < 1 ? [0.97, 0.95] : [1.02, 1.02]), push: (v) => 0.0007 * Math.sin(v.p.x * 610) * Math.sin(v.p.y * 540) * Math.sin(v.p.z * 580) }))]]; },
};

export function createSkins({ uniforms, light = 'vec3 handLight(vec3 p, vec3 n) { return vec3(0.0); }' }) {
  const mats = {};
  const material = (k, defines, more) => (mats[k] ??= new THREE.ShaderMaterial({ uniforms, defines: defines || {}, vertexShader: VERT, fragmentShader: `${light}\n${HEAD}\n${FRAG[k]}`, transparent: true, depthWrite: true, ...more }));
  // the look, as a group to hang beside the ordinary hand. made the first time it is worn
  return (style, h, side) => {
    const g = new THREE.Group(); MAKE[style](h, side).forEach(([k, geo, defines, more], i) => { const m = new THREE.SkinnedMesh(geo, material(k, defines, more)); m.bind(h.mesh.skeleton, h.mesh.bindMatrix); m.frustumCulled = false; m.renderOrder = 14 + i * 0.1; g.add(m); }); return g;
  };
}
