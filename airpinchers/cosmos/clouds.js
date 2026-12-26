// Gas you can touch: soft clouds, lit by whatever shines near them. Hands push them about. Sent far
// enough they join the sky and colour it; near a world, they are drawn in and become its air.
import * as THREE from 'three';
import { LIGHTS, NL } from './worlds.js?v=23';

export function createClouds(parent, L, { vol }, MAX = 84) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }, aP = mk(), aC = mk(), aD = mk(); g.setAttribute('aP', aP); g.setAttribute('aC', aC); g.setAttribute('aD', aD); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...L, uVol: { value: vol } },
    vertexShader: /* glsl */ `attribute vec4 aP, aC, aD; varying vec2 vQ; varying vec4 vC, vD; varying vec3 vL, vS; uniform float uTime; ${LIGHTS}
      void main() { vec3 w = (modelMatrix * vec4(aP.xyz, 1.0)).xyz, f = normalize(cameraPosition - w), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r); float d = distance(cameraPosition, w); vQ = position.xy; vC = aC; vD = aD; vL = vec3(0.0); vS = vec3(0.0);
        for (int i = 0; i < ${NL}; i++) { vec3 q = uLp[i].xyz - w; float dd = dot(q, q); vec3 l = q / sqrt(dd); vec3 c = uLc[i] * beam(i, -l) / (0.10 + dd * 2.2); vL += c; float a = dot(vec3(dot(l, r), dot(l, u), 0.0), vec3(1.0)); vS += vec3(dot(l, r), dot(l, u), 0.0) * (c.r + c.g + c.b); }
        vS = vS / (0.2 + length(vS)); vC.a *= smoothstep(0.28, 0.75, d); gl_Position = vC.a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w + (r * position.x + u * position.y) * aP.w, 1.0); }`,
    fragmentShader: /* glsl */ `precision highp sampler3D; varying vec2 vQ; varying vec4 vC, vD; varying vec3 vL, vS; uniform sampler3D uVol; uniform float uTime;
      void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; vec3 p = vec3(vQ * 0.30 + vD.xy, vD.z + uTime * 0.012); vec4 a = texture(uVol, p), b = texture(uVol, p * 2.3 + a.rgb * 0.15); float n = a.r * 0.80 + b.g * 0.30, k = smoothstep(0.20, 1.0, n) * (1.0 - r) * (1.0 - r); float al = k * vC.a * 1.8;
        float side = 0.55 + 0.65 * dot(vQ, vS.xy) + (n - 0.5) * 0.7; vec3 c = vC.rgb * (0.10 + vL * max(side, 0.05) * 1.15) + vC.rgb * vL * pow(max(1.0 - r, 0.0), 4.0) * 0.25; c += vC.rgb * vD.w * (0.5 + 1.2 * b.g); al = min(al, 0.85); gl_FragColor = vec4((1.0 - exp(-c * 1.6)) * al, al); }` }));
  m.frustumCulled = false; m.renderOrder = 24; parent.add(m); const list = [], K = { list, mesh: m };
  K.puff = (p, c, n = 10, { size = 0.13, v = [0, 0, 0], spread = 0.10, out = 0.10, glow = 0, now = 0 } = {}) => { for (let i = 0; i < n; i++) { if (list.length >= MAX) list.splice(list.reduce((b, x, k, l) => (x.age > l[b].age ? k : b), 0), 1); const z = Math.random() * 2 - 1, a = Math.random() * 6.283, q = Math.sqrt(1 - z * z), d = [Math.cos(a) * q, z, Math.sin(a) * q], s = Math.cbrt(Math.random()); list.push({ p: p.map((x, k) => x + d[k] * spread * s), v: v.map((x, k) => x + d[k] * out * s), r: size * (0.9 + Math.random() * 1.0), c: Array.isArray(c) ? c[(Math.random() * c.length) | 0] : c, a: now, age: now * 2, seed: [Math.random(), Math.random(), Math.random()], glow }); } };
  const order = [];
  // onSky(direction, colour): it went into the sky · onWorld(world, colour): a world took it in
  K.step = (dt, t, { hands = [], worlds = [], through, head, onSky, onWorld, far = 2.3 }) => {
    for (const c of list) {
      c.age += dt; c.a += ((c.gone ? 0 : 1) - c.a) * (1 - Math.exp(-dt * (c.gone ? 1.2 : 1.6))); const p = c.p, v = c.v, e = 0.03 * dt; v[0] += Math.sin(p[1] * 3 + t * 0.3 + c.seed[0] * 6) * e; v[1] += Math.sin(p[2] * 3 + t * 0.24 + c.seed[1] * 6) * e * 0.7; v[2] += Math.sin(p[0] * 3 - t * 0.27 + c.seed[2] * 6) * e;
      for (const h of hands) { const x = p[0] - h.p[0], y = p[1] - h.p[1], z = p[2] - h.p[2], d = Math.hypot(x, y, z), R = 0.26 + c.r * 0.5; if (d < R) { const f = (1 - d / R) * Math.min(1, dt * 9); for (let k = 0; k < 3; k++) v[k] += (h.v[k] * 1.05 - v[k]) * f; } }
      let pull = 0; for (const w of worlds) { if (w.sunk || w.dying) continue; const x = w.p[0] - p[0], y = w.p[1] - p[1], z = w.p[2] - p[2], d = Math.hypot(x, y, z); if (d < w.r * 2 + 0.16) { const g = (w.star ? 0.5 : 0.22) * dt; v[0] += (x + z * 0.8) / d * g; v[1] += y / d * g; v[2] += (z - x * 0.8) / d * g; pull = 1; if (d < w.r * 1.25 && !c.gone && c.age > 1) { c.gone = 1; onWorld(w, c.c); } } }
      const dr = Math.exp(-dt * (pull ? 0.9 : 0.32)); for (let k = 0; k < 3; k++) { v[k] *= dr; p[k] += v[k] * dt; } if (through && !c.gate) { const q = through(p); if (q) { const s = Math.hypot(...v) || 1; for (let k = 0; k < 3; k++) p[k] = q[k] + v[k] / s * 0.16; c.gate = 1; } } if (p[1] < 0.12) { p[1] = 0.12; v[1] = Math.abs(v[1]) * 0.3; } const x = p[0] - head[0], y = p[1] - head[1], z = p[2] - head[2], d = Math.hypot(x, y, z); c.d = d;
      if (!c.gone && (d > far || c.age > 55)) { c.gone = 1; onSky([x, y, z], c.c, c.r); }
    }
    for (let i = list.length - 1; i >= 0; i--) if (list[i].gone && list[i].a < 0.02) list.splice(i, 1);
    order.length = 0; order.push(...list); order.sort((a, b) => b.d - a.d); order.forEach((c, i) => { aP.array.set([c.p[0], c.p[1], c.p[2], c.r * (0.7 + Math.min(1, c.age * 0.25) * 0.6)], i * 4); aC.array.set([c.c.r, c.c.g, c.c.b, c.a * 0.55], i * 4); aD.array.set([c.seed[0] * 3 + c.age * 0.006, c.seed[1] * 3, c.seed[2] * 3, c.glow * Math.exp(-c.age * 0.12)], i * 4); }); g.instanceCount = order.length; aP.needsUpdate = aC.needsUpdate = aD.needsUpdate = true;
  };
  return K;
}
