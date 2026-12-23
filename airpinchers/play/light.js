// Everything else is made of one stuff: flowing light. Streaks (thousands of short soft strokes
// that follow the pull of the hole), trails behind whatever moves, and the lumps themselves.
// All of it adds light, so in your room it glows over what the cameras show.
// `uSide` draws each twice: once for what is behind the hole (-1), once for what is in front (+1).
import * as THREE from 'three';

const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const SIDE = /* glsl */ `
  uniform float uSide; uniform vec3 uHole;
  float cut(vec3 w) { float s = dot(w - uHole, normalize(cameraPosition - uHole)); return s * uSide < 0.0 ? 0.0 : 1.0; }
  float near(vec3 w) { return smoothstep(0.16, 0.42, distance(w, cameraPosition)); }     // never bright at the eye
  // light from anything behind the hole is bent on its way to you, so it is seen further out than it is
  vec3 bend(vec3 w) {
    vec3 o = w - cameraPosition, h = uHole - cameraPosition; float a = length(h), d = dot(o, h / a); if (d <= a) return w;
    vec3 ax = h / a, off = o - ax * d; float l = length(off), b = l / d, e = 0.077 * (d - a) / (a * d);
    return cameraPosition + ax * d + off / max(l, 1e-5) * 0.5 * (b + sqrt(b * b + 4.0 * e)) * d;
  }
`;

function twoSided(scene, geo, mat, order = 0) {
  return [-1, 1].map((s) => {
    const m = mat.clone(); m.uniforms = { ...mat.uniforms, uSide: { value: s } };
    const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = (s < 0 ? 5 : 15) + order; scene.add(o); return o;
  });
}

// ---- streaks -----------------------------------------------------------------------------
export function createStreaks(parent, U, N = 4600) {
  const P = new Float32Array(N * 3), V = new Float32Array(N * 3), age = new Float32Array(N), life = new Float32Array(N), size = new Float32Array(N), kind = new Uint8Array(N);
  const aP = new Float32Array(N * 4), aV = new Float32Array(N * 4), aC = new Uint8Array(N * 4), C = new Float32Array(N * 3), bright = new Float32Array(N);
  const geo = new THREE.InstancedBufferGeometry();
  const SEG = 7, sv = [], ix = []; for (let i = 0; i <= SEG; i++) { sv.push(i / SEG * 2 - 1, -1, 0, i / SEG * 2 - 1, 1, 0); if (i < SEG) { const q = i * 2; ix.push(q, q + 2, q + 3, q, q + 3, q + 1); } }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sv), 3)); geo.setIndex(ix);
  const A = (arr, n, norm) => { const a = new THREE.InstancedBufferAttribute(arr, n, norm); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const bP = A(aP, 4), bV = A(aV, 4), bC = A(aC, 4, true); geo.setAttribute('aP', bP); geo.setAttribute('aV', bV); geo.setAttribute('aC', bC); geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { ...U },
    vertexShader: /* glsl */ `
      attribute vec4 aP, aV, aC; varying vec2 vQ; varying vec4 vCol; ${SIDE}
      void main() {
        vec3 w = (modelMatrix * vec4(aP.xyz, 1.0)).xyz, v = mat3(modelMatrix) * aV.xyz;
        float dist = distance(cameraPosition, w), wide = max(aV.w, dist * 0.0016);         // never thinner than about a pixel
        // each is drawn along the path it has just come: back in time, bending as the hole's pull bent it
        vec3 o = w - uHole; float rr = max(0.13, length(o)), s = (position.x * 0.5 - 0.5), T = aC.a * 1.02;
        vec3 g = -0.62 * o / (rr * rr * rr) * step(0.2, aC.a) * min(1.0, dot(v, v) * 3.0); float t = s * T;
        vec3 at = w + v * t + 0.5 * g * t * t, dir = v + g * t, eye = normalize(cameraPosition - at);
        vec3 side = cross(dir, eye); float l = length(side); side = l > 1e-5 ? side / l : vec3(0.0, 1.0, 0.0);
        vec3 q = at + side * position.y * wide * (0.35 + 0.65 * (position.x * 0.5 + 0.5)) + (l > 1e-5 ? normalize(dir) : vec3(1.0, 0.0, 0.0)) * position.x * wide;
        vQ = position.xy; vCol = vec4(aC.rgb, aP.w * near(w) * min(1.0, aV.w / wide) * cut(w));
        gl_Position = vCol.a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(uSide < 0.0 ? bend(q) : q, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec4 vCol;
      void main() {
        float head = smoothstep(-1.0, 0.75, vQ.x) * smoothstep(1.0, 0.80, vQ.x), a = exp(-vQ.y * vQ.y * 4.5) * head * (1.0 - vQ.y * vQ.y);
        gl_FragColor = vec4((vCol.rgb + a * a * 0.35) * vCol.a * a, 0.0);
      }` });
  const meshes = twoSided(parent, geo, mat);
  let next = 0, alive = 0;
  const api = { meshes, get alive() { return alive; } };
  // kind 0: flows round the hole · 1: a spark, slows down and goes out · 2: flung out, slows, then falls back in
  api.add = (x, y, z, vx, vy, vz, c, lifeS, w = 0.0016, k = 1, b = 1) => {
    const i = next; next = (next + 1) % N; const j = i * 3;
    P[j] = x; P[j + 1] = y; P[j + 2] = z; V[j] = vx; V[j + 1] = vy; V[j + 2] = vz; C[j] = c.r; C[j + 1] = c.g; C[j + 2] = c.b;
    age[i] = 0; life[i] = lifeS; size[i] = w; kind[i] = k; bright[i] = b;
  };
  const GM = 0.62;
  api.step = (dt, t, { hands = [], pull = 1, flow = 1, kick = 0, waves = [] }) => {
    const hn = hands.length, wn = waves.length; let m = 0;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      age[i] += dt; const u = age[i] / life[i]; if (u >= 1) { life[i] = 0; continue; }
      const j = i * 3; let x = P[j], y = P[j + 1], z = P[j + 2], vx = V[j], vy = V[j + 1], vz = V[j + 2]; const k = kind[i];
      const r2 = x * x + y * y + z * z, r = Math.sqrt(r2) + 1e-5;
      if (k !== 1) {
        const g = -GM * pull / ((r2 + 0.002) * Math.sqrt(r2 + 0.002)) * (k === 2 ? Math.min(1, u * 2.2) : 1);
        vx += x * g * dt; vy += (y * g - 0.7 * y - 0.6 * vy) * dt; vz += z * g * dt;
        if (r < 0.115 && (k === 0 || u > 0.35)) { life[i] = 0; continue; }
      }
      // slow eddies, so nothing runs on rails
      const e = (k === 1 ? 0.5 : 0.10) * dt;
      vx += Math.sin(y * 9 + t * 0.7 + z * 5) * e; vy += Math.sin(z * 8 + t * 0.6 + x * 6) * e; vz += Math.sin(x * 9 - t * 0.8 + y * 5) * e;
      for (let h = 0; h < hn; h++) {
        const H = hands[h], dx = x - H.p[0], dy = y - H.p[1], dz = z - H.p[2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 0.0676) {
          const d = Math.sqrt(d2) + 1e-4, f = 1 - d / 0.26, push = H.pinch ? -3.2 : H.fist > 0.6 ? 0 : 3.0, c = Math.min(1, dt * 7 * f);
          vx += (H.v[0] * 0.9 - vx) * c * H.drag + dx / d * push * f * dt; vy += (H.v[1] * 0.9 - vy) * c * H.drag + dy / d * push * f * dt; vz += (H.v[2] * 0.9 - vz) * c * H.drag + dz / d * push * f * dt;
        }
      }
      for (let h = 0; h < wn; h++) {
        const W = waves[h], dx = x - W.p[0], dy = y - W.p[1], dz = z - W.p[2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 0.05) { const f = (1 - Math.sqrt(d2) / 0.2236) * 14 * dt; vx += W.d[0] * f; vy += W.d[1] * f; vz += W.d[2] * f; }
      }
      const dr = Math.exp(-dt * (k === 1 ? 2.4 : k === 2 ? 0.9 : 0.10)); vx *= dr; vy *= dr; vz *= dr;
      x += vx * dt * flow; y += vy * dt * flow; z += vz * dt * flow;
      P[j] = x; P[j + 1] = y; P[j + 2] = z; V[j] = vx; V[j + 1] = vy; V[j + 2] = vz;
      const q = m * 4, stretch = k === 0 ? 0.42 : k === 2 ? 0.09 : 0.055;
      aP[q] = x; aP[q + 1] = y; aP[q + 2] = z; aP[q + 3] = bright[i] * Math.min(1, u * 9) * (1 - u) * (1 - u * 0.4) * (k === 0 ? 0.7 + 1.1 * kick * Math.max(0, 1 - Math.abs(r - 0.3 - (1 - kick) * 0.7) * 4) : 1);
      aV[q] = vx; aV[q + 1] = vy; aV[q + 2] = vz; aV[q + 3] = size[i];
      aC[q] = Math.min(255, C[j] * 255); aC[q + 1] = Math.min(255, C[j + 1] * 255); aC[q + 2] = Math.min(255, C[j + 2] * 255); aC[q + 3] = stretch * 250;
      m++;
    }
    alive = m; geo.instanceCount = m;
    for (const b of [bP, bV, bC]) { b.clearUpdateRanges(); b.addUpdateRange(0, m * 4); b.needsUpdate = true; }
  };
  api.clear = () => life.fill(0);
  return api;
}

// ---- trails ------------------------------------------------------------------------------
export function createTrails(parent, U, MAX = 34, L = 30) {
  const n = MAX * L * 2, pos = new Float32Array(n * 3), tan = new Float32Array(n * 3), inf = new Float32Array(n * 4), col = new Float32Array(n * 3), idx = [];
  for (let t = 0; t < MAX; t++) for (let i = 0; i < L - 1; i++) { const a = (t * L + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry(); const at = { position: [pos, 3], aT: [tan, 3], aI: [inf, 4], aC: [col, 3] };
  for (const k in at) { at[k] = new THREE.BufferAttribute(...at[k]); at[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at[k]); }
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { ...U },
    vertexShader: /* glsl */ `
      attribute vec3 aT, aC; attribute vec4 aI; varying vec3 vC; varying vec3 vQ; varying float vA; ${SIDE}
      void main() {
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz, t = mat3(modelMatrix) * aT, eye = normalize(cameraPosition - w);
        vec3 s = cross(t, eye); float l = length(s); s = l > 1e-6 ? s / l : vec3(0.0);
        w += s * aI.x * aI.z; vC = aC; vQ = vec3(aI.x, aI.y, aI.w); vA = near(w) * cut(w);
        gl_Position = projectionMatrix * viewMatrix * vec4(uSide < 0.0 ? bend(w) : w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying vec3 vQ; varying float vA; uniform float uTime; uniform sampler2D uNoise;
      void main() {
        float y = abs(vQ.x), n = texture2D(uNoise, vec2(vQ.y * 0.9 - uTime * 0.35, vQ.x * 0.22 + vQ.y * 0.3 + vQ.z)).r;
        // strands running along it, brighter where they meet
        float strand = exp(-pow((vQ.x - (n - 0.5) * 1.5) * 3.4, 2.0)) + 0.6 * exp(-pow((vQ.x + (n - 0.45) * 1.3) * 5.0, 2.0));
        float a = (1.0 - y * y) * (strand * 0.85 + exp(-y * y * 3.0) * 0.16) * pow(1.0 - vQ.y, 1.6) * vA;
        gl_FragColor = vec4((vC + a * a * 0.4) * a, 0.0);
      }` });
  const meshes = twoSided(parent, geo, mat, 1), slots = Array.from({ length: MAX }, () => null), byId = new Map();
  const api = { meshes };
  api.push = (id, p, width, c, tail = 0.9) => {          // called once a frame for whatever leaves a trail
    let s = byId.get(id);
    if (!s) {
      let i = slots.indexOf(null); if (i < 0) return;
      s = { i, id, pts: [], since: 0, seed: Math.random() }; slots[i] = s; byId.set(id, s);
      s.pts.push(p.slice());
    }
    s.live = 1; s.w = width; s.c = c; s.tail = tail; s.head = p.slice();
  };
  api.cut = (id) => { const s = byId.get(id); if (s) { slots[s.i] = null; byId.delete(id); } };
  api.step = (dt) => {
    inf.fill(0);
    for (const s of slots) {
      if (!s) continue;
      const every = s.tail / L; s.since += dt;
      if (s.live) { while (s.since > every) { s.since -= every; s.pts.unshift(s.head.slice()); } }
      else { s.fade = (s.fade ?? 1) - dt / 0.7; while (s.since > every) { s.since -= every; s.pts.pop(); } }
      if (s.pts.length > L) s.pts.length = L;
      if (s.pts.length < 2 && !s.live || s.fade <= 0) { slots[s.i] = null; byId.delete(s.id); continue; }
      const at0 = (i) => (i === 0 ? s.head : s.pts[Math.min(i - 1, s.pts.length - 1)]), len = Math.min(L, s.pts.length + 1);
      for (let i = 0; i < L; i++) {
        const k = Math.min(i, len - 1), p = at0(k), a = at0(Math.max(0, k - 1)), b = at0(Math.min(len - 1, k + 1)), u = Math.min(1, i / (len - 1));
        for (let e = 0; e < 2; e++) {
          const v = (s.i * L + i) * 2 + e, j = v * 3, q = v * 4;
          for (let x = 0; x < 3; x++) { pos[j + x] = p[x]; tan[j + x] = a[x] - b[x]; }
          col[j] = s.c.r; col[j + 1] = s.c.g; col[j + 2] = s.c.b;
          inf[q] = e ? 1 : -1; inf[q + 1] = i >= len - 1 ? 1 : u; inf[q + 2] = s.w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.2))) * (s.fade ?? 1); inf[q + 3] = s.seed;
        }
      }
      s.live = 0;
    }
    for (const k in at) at[k].needsUpdate = true;
  };
  api.clear = () => { slots.fill(null); byId.clear(); };
  return api;
}

// ---- lumps of light ------------------------------------------------------------------------
// look: 0 lump · 1 comet · 2 blade (to slice) · 3 ball (to punch) · 4 bubble (to catch)
export function createLumps(parent, U, MAX = 40, detail = 5) {
  const src = new THREE.IcosahedronGeometry(1, detail), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', src.attributes.position); geo.index = src.index;
  const a = { aP: 4, aX: 4, aC: 4, aD: 4 }, arr = {}, att = {};
  for (const k in a) { arr[k] = new Float32Array(MAX * a[k]); att[k] = new THREE.InstancedBufferAttribute(arr[k], a[k]); att[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, att[k]); }
  geo.instanceCount = 0;
  const VERT = /* glsl */ `attribute vec4 aP, aX, aC, aD; varying vec3 vN, vW, vL; varying vec4 vC, vD; varying float vA; uniform float uTime; uniform sampler2D uNoise; ${SIDE}`;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U },
    vertexShader: VERT + /* glsl */ `
      void main() {
        vec3 p = position, n = normalize(position), ax = normalize(aX.xyz);
        float wob = sin(dot(n, vec3(3.1, 4.3, 2.7)) + uTime * 2.3 + aD.y * 40.0) * 0.5 + sin(dot(n, vec3(-5.2, 2.1, 4.7)) - uTime * 1.7 + aD.y * 17.0) * 0.5;
        float soft = aD.x < 0.5 ? 0.055 : aD.x > 3.5 ? 0.018 : 0.0;
        p *= 1.0 + wob * soft;
        float along = dot(p, ax), s = aX.w; vec3 off = p - ax * along; float thin = 1.0 / sqrt(s);
        if (aD.x > 1.5 && aD.x < 2.5) { float k = clamp(1.0 - along * along, 0.0, 1.0); off *= 0.40 * sqrt(k) + 0.06; thin = 0.40; p = ax * along * s + off; } else p = ax * along * s + off * thin;     // a blade: pointed at both ends
        vec3 nn = normalize(ax * dot(n, ax) / s + (n - ax * dot(n, ax)) / max(thin, 0.2));
        vec4 w = modelMatrix * vec4(aP.xyz + p * aP.w, 1.0);
        vN = normalize(mat3(modelMatrix) * nn); vW = w.xyz; vL = n; vC = aC; vD = aD; vA = near(w.xyz) * cut((modelMatrix * vec4(aP.xyz, 1.0)).xyz);
        gl_Position = vA <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(uSide < 0.0 ? bend(w.xyz) : w.xyz, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vW, vL; varying vec4 vC, vD; varying float vA; uniform float uTime; uniform sampler2D uNoise; uniform float uKick;
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float nv = clamp(abs(dot(n, v)), 0.0, 1.0), rim = pow(1.0 - nv, 2.4);
        // light moving inside: looked up along the ray as it bends into the lump
        vec3 q = vL * 0.55 - refract(-v, n, 0.75) * 0.35;
        float a = texture2D(uNoise, q.xy * 0.55 + vec2(uTime * 0.05, vD.y)).r, b = texture2D(uNoise, q.zy * 0.8 - vec2(vD.y, uTime * 0.07) + a * 0.18).g;
        float vein = smoothstep(0.10, 0.0, abs(a - b)), deep = smoothstep(0.35, 0.8, a * b * 1.9);
        vec3 c = vC.rgb, pale = mix(c, vec3(1.0), 0.72); float heat = vC.a;
        // molten: brightest where it is deepest, thin and clear toward the edge, slow folds inside
        float body = pow(nv, 1.6), fold = smoothstep(0.25, 0.75, mix(a, b, 0.5));
        vec3 col = c * (0.20 + 0.75 * fold) * (0.35 + 0.75 * body) + pale * body * body * (0.22 + 0.75 * heat + 0.25 * uKick) * (0.55 + 0.75 * fold) + c * rim * 0.55;
        float al = 0.30 + 0.55 * body;
        if (vD.x > 0.5 && vD.x < 1.5) { col += (c * 0.5 + pale * 0.9 * body) * (0.35 + 0.65 * fold) * body * 1.5; al = 0.35 + 0.6 * body; }
        else if (vD.x > 1.5 && vD.x < 2.5) { col = c * (0.18 + 0.55 * fold) + pale * pow(nv, 5.0) * (0.45 + 0.65 * heat) + mix(c, pale, 0.35) * rim * 1.5; al = 0.45 + 0.4 * body; }
        else if (vD.x > 2.5 && vD.x < 3.5) { col = c * (0.25 + 0.4 * deep) + pale * vein * 0.55 + c * rim * 1.3 + pale * body * body * 0.35 * heat; al = 0.9; }
        else if (vD.x > 3.5) { float film = 0.5 + 0.5 * sin(8.0 * a + nv * 9.0 + uTime); col = mix(c, vec3(1.0, 0.92, 0.98) - c * 0.35, film * 0.5) * (rim * 1.5 + 0.05) + pale * pow(nv, 40.0) * 0.5; al = 0.08 + 0.35 * rim; }
        float spec = pow(clamp(dot(n, normalize(v + vec3(0.2, 0.9, 0.3))), 0.0, 1.0), 60.0);
        col += spec * 0.7; col *= (0.72 + 0.5 * heat) * vD.z; col = 1.0 - exp(-col * 1.25);
        gl_FragColor = vec4(col * vA, al * vA * vD.z);
      }` });
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  for (const k in a) quad.setAttribute(k, att[k]); quad.instanceCount = 0;
  const glow = new THREE.ShaderMaterial({ ...ADD, uniforms: { ...U },
    vertexShader: VERT.replace('varying vec3 vN, vW, vL;', 'varying vec2 vQ;') + /* glsl */ `
      void main() {
        vec3 w = (modelMatrix * vec4(aP.xyz, 1.0)).xyz, f = normalize(cameraPosition - w), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
        vQ = position.xy; vC = aC; vD = aD; vA = near(w) * cut(w); if (uSide < 0.0) w = bend(w);
        gl_Position = projectionMatrix * viewMatrix * vec4(w + (r * position.x + u * position.y) * aP.w * (aD.x > 3.5 ? 1.9 : 3.6 + aC.a * 1.6), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec4 vC, vD; varying float vA; uniform float uKick;
      void main() { float r = length(vQ), g = exp(-r * r * 5.0) * smoothstep(1.0, 0.6, r); gl_FragColor = vec4(vC.rgb * g * (0.16 + 0.26 * vC.a + 0.12 * uKick) * vA * vD.z, 0.0); }` });
  const meshes = [...twoSided(parent, geo, mat, 3), ...twoSided(parent, quad, glow, 2)];
  let n = 0;
  return { meshes,
    begin() { n = 0; },
    // axis + stretch: the direction it is drawn out in, and how much
    add(p, r, c, { look = 0, heat = 0.3, axis = [0, 1, 0], stretch = 1, seed = 0, alpha = 1 } = {}) {
      if (n >= MAX || r < 1e-4) return; const q = n * 4;
      arr.aP.set([p[0], p[1], p[2], r], q); arr.aX.set([axis[0], axis[1], axis[2], stretch], q); arr.aC.set([c.r, c.g, c.b, heat], q); arr.aD.set([look, seed, alpha, 0], q); n++;
    },
    end() { geo.instanceCount = quad.instanceCount = n; for (const k in att) att[k].needsUpdate = true; },
  };
}

// ---- the sky, only drawn when you are out in space ----------------------------------------
export function createSky(scene, renderer, noise) {
  const mk = () => new THREE.WebGLRenderTarget(1536, 768, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const rts = [mk(), mk()];
  const U = { uSkyA: { value: rts[0].texture }, uSkyB: { value: rts[1].texture }, uSkyMix: { value: 0 }, uSpace: { value: 1 }, uKick: { value: 0 }, uFlash: { value: 0 }, uDim: { value: 0.36 }, uCut: { value: 0 } };
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), bs = new THREE.Scene();
  const bake = new THREE.ShaderMaterial({ depthTest: false, uniforms: { uNoise: { value: noise }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uSeed: { value: 0 } },
    vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vQ; uniform vec3 uA, uB; uniform float uSeed;
      vec3 h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        #define H(o) h3(i + o).x
        return mix(mix(mix(H(vec3(0,0,0)), H(vec3(1,0,0)), f.x), mix(H(vec3(0,1,0)), H(vec3(1,1,0)), f.x), f.y), mix(mix(H(vec3(0,0,1)), H(vec3(1,0,1)), f.x), mix(H(vec3(0,1,1)), H(vec3(1,1,1)), f.x), f.y), f.z); }
      float fb(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * vn(p); p = p.yzx * 2.03 + 7.1; a *= 0.52; } return s; }
      void main() {
        float az = vQ.x * 3.14159265, el = vQ.y * 1.57079633; vec3 d = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)), s = vec3(uSeed, uSeed * 1.7, -uSeed);
        vec3 q = vec3(fb(d * 1.6 + s), fb(d * 1.6 + s + 11.0), fb(d * 1.6 + s + 23.0));
        float band = exp(-pow((dot(d, normalize(vec3(0.35, 0.86, 0.36))) + (q.x - 0.5) * 0.5) * 2.6, 2.0));
        float gas = fb(d * 2.2 + q * 2.4 + s), fine = fb(d * 7.0 + q * 3.0 - s), dust = smoothstep(0.42, 0.72, fb(d * 3.4 - q * 2.0 + s * 2.0));
        float lum = band * smoothstep(0.34, 0.78, gas) * (0.45 + 0.9 * fine) * (1.0 - dust * 0.85);
        vec3 col = mix(uA, uB, smoothstep(0.35, 0.65, q.y)) * lum * 0.42 + vec3(0.9, 0.85, 0.8) * band * pow(fine, 4.0) * (1.0 - dust) * 0.5;
        col += vec3(0.003, 0.004, 0.009);
        vec3 g = d * 150.0, c = floor(g), h = h3(c + uSeed); float st = smoothstep(0.32, 0.0, length(fract(g) - 0.5 - (h - 0.5) * 0.4)) * step(0.985 - band * 0.02, h.z);
        col += st * mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.86, 0.7), h.x) * h.y * 0.55;
        gl_FragColor = vec4(1.0 - exp(-col * 1.5), 1.0);
      }` });
  bs.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bake));
  // stars are points of light, not pictures of points, so they stay sharp
  const N = 2600, sp = new Float32Array(N * 3), si = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(60); v.toArray(sp, i * 3); si[i * 2] = Math.pow(Math.random(), 7); si[i * 2 + 1] = Math.random(); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aS', new THREE.BufferAttribute(si, 2));
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...U, uPx: { value: 1 } }, vertexShader: `attribute vec2 aS; varying vec3 vC; uniform float uSpace, uPx; ${SIDE} void main() { vC = mix(vec3(0.62, 0.76, 1.0), vec3(1.0, 0.82, 0.62), aS.y) * (0.16 + aS.x * 1.5) * uSpace; gl_PointSize = (2.6 + aS.x * 4.0) * uPx; gl_Position = projectionMatrix * viewMatrix * vec4(bend((modelMatrix * vec4(position, 1.0)).xyz), 1.0); }`, fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); gl_FragColor = vec4(vC * exp(-r * 4.5) * max(0.0, 1.0 - r), 0.0); }' }));
  stars.frustumCulled = false; stars.renderOrder = 1; scene.add(stars);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(70, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: U,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    // in your room it only dims the cameras a little, so the light reads
    fragmentShader: `varying vec3 vD; uniform sampler2D uSkyA, uSkyB, uTab; uniform float uSkyMix, uSpace, uFlash, uDim, uCut; uniform vec3 uHole;
    void main() {
      if (uCut > 0.5 && uSpace > 0.995 && vD.y < -2.4) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }      // a lake covers this part
      vec3 d = normalize(vD), C = (cameraPosition - uHole) / 0.0385; float along = dot(C, d); vec3 bv = C - along * d; float b = length(bv);
      if (b < 14.9 && along < 0.0 && uSpace > 0.01) {          // round the hole the sky is bent too
        float x = b < 2.598 ? 0.5 - 0.5 * sqrt((2.598 - b) / 2.598) : 0.5 + 0.5 * sqrt((b - 2.598) / 12.402), o = textureLod(uTab, vec2(x, 0.5), 0.0).g * 9.42477796;
        d = normalize(mix(d, cos(o) * -d + sin(o) * bv / max(b, 1e-4), smoothstep(14.9, 9.0, b)));
      }
      vec2 q = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5); vec3 c = mix(textureLod(uSkyA, q, 0.0).rgb, textureLod(uSkyB, q, 0.0).rgb, uSkyMix); gl_FragColor = vec4(c * uSpace * (1.0 + uFlash * 2.5), max(uSpace, uDim - 0.2 * uFlash)); }` }));
  dome.frustumCulled = false; dome.renderOrder = 0; scene.add(dome);
  let cur = 0, target = 0;
  return { U, dome, stars,
    lens(uHole, uTab) { Object.assign(U, { uHole, uTab }); stars.material.uniforms.uHole = uHole; },
    paint(p, seed) {                    // the new sky is painted once, unseen, then faded in
      const to = target ? 0 : 1, was = renderer.getRenderTarget(), xr = renderer.xr.enabled;
      bake.uniforms.uA.value.copy(p.gasA); bake.uniforms.uB.value.copy(p.gasB); bake.uniforms.uSeed.value = 3.7 + (seed * 5.13) % 40;
      renderer.xr.enabled = false; renderer.setRenderTarget(rts[to]); renderer.render(bs, cam); renderer.setRenderTarget(was); renderer.xr.enabled = xr; target = to;
    },
    step(dt, at) { cur += Math.sign(target - cur) * Math.min(Math.abs(target - cur), dt / 1.8); U.uSkyMix.value = cur * cur * (3 - 2 * cur); dome.position.copy(at); stars.position.copy(at); },
  };
}
