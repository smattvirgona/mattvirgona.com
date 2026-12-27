// Gas that comes off the hands of mist: soft wisps that leave the fingers and the back of the hand, rise, curl and are
// gone. The faster a hand moves the more it leaves behind.
import * as THREE from 'three';
const MAX = 150;
export function createWisps(parent, L, { vol }) {
  const quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad.attributes.position); g.index = quad.index; const aP = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), aD = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), aV = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); for (const [k, a] of [['aP', aP], ['aD', aD], ['aV', aV]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0;
  const U = { ...L, uVol: { value: vol }, uTone: { value: new THREE.Color() } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    // drawn out along the way it goes
    vertexShader: 'attribute vec4 aP, aD; attribute vec3 aV; varying vec2 q; varying vec4 vD; varying float vF; void main() { q = position.xy; vD = aD; vec3 w = (modelMatrix * vec4(aP.xyz, 1.0)).xyz, f = normalize(cameraPosition - w), d = aV - f * dot(aV, f); float l = length(d); vec3 u = l > 0.004 ? d / l : vec3(0.0, 1.0, 0.0); u = normalize(u - f * dot(u, f)); vec3 r = cross(u, f); vF = smoothstep(0.12, 0.30, distance(w, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * vec4(w + (r * q.x + u * q.y * (1.35 + min(l * 6.0, 1.6))) * aP.w, 1.0); }',
    fragmentShader: `precision highp sampler3D; varying vec2 q; varying vec4 vD; varying float vF; uniform sampler3D uVol; uniform vec3 uTone; uniform float uHere, uTime;
      void main() { float d = length(q); if (d > 1.0) discard; vec3 p = vec3(q * 0.17 * (0.7 + 0.5 * vD.x), vD.y); vec4 n = texture(uVol, p + vec3(0.0, -uTime * 0.02, 0.0)), k = texture(uVol, p * 2.6 + n.rgb * 0.55); float th = 1.0 - abs(k.r * 2.0 - 1.0);
        float a = smoothstep(1.0, 0.15, d + (n.g - 0.5) * 0.9) * smoothstep(0.34, 0.86, th * 0.62 + n.r * 0.5) * vD.z * vF; if (a < 0.003) discard; vec3 c = mix(uTone * 0.55 + 0.05, uTone * 0.40 + 0.40, uHere) * (0.55 + 0.9 * k.g); gl_FragColor = vec4((1.0 - exp(-c * 1.4)) * a, a); }` }));
  m.frustumCulled = false; m.renderOrder = 35.7; parent.add(m);
  const list = [], due = { left: 0, right: 0 }, rnd = (a, b) => a + (b - a) * Math.random();
  return { list, mesh: m, step(dt, hands, tone, on) {
    U.uTone.value.lerp(tone, 0.05);
    if (on) for (const s of ['left', 'right']) { const h = hands[s]; if (!h?.solid?.length) { due[s] = 0; continue; } const v = Math.hypot(...h.v); due[s] += dt * (17 + Math.min(70, v * 85));
      while (due[s] > 1) { due[s]--; if (list.length >= MAX) list.shift(); const a = h.solid[(Math.random() * h.solid.length) | 0], b = Math.random() < 0.35 ? h.solid[0] : h.solid[(Math.random() * h.solid.length) | 0], u = Math.random() * 0.35; list.push({ p: a.p.map((x, i) => x + (b.p[i] - x) * u + rnd(-0.006, 0.006)), v: h.v.map((x, i) => x * 0.42 + rnd(-0.018, 0.018) + (i === 1 ? 0.026 : 0)), t: 0, of: rnd(1.1, 2.5), r: rnd(0.010, 0.021), seed: Math.random(), k: rnd(0.45, 1) }); } }
    let n = 0; for (let i = list.length; i--;) { const w = list[i]; w.t += dt; if (w.t > w.of) { list.splice(i, 1); continue; } const q = w.t * 1.7 + w.seed * 40, e = Math.exp(-dt * 1.7); w.v = w.v.map((x) => x * e); w.v[0] += Math.sin(q) * 0.055 * dt; w.v[2] += Math.cos(q * 1.3) * 0.055 * dt; w.v[1] += 0.050 * dt;
      w.p = w.p.map((x, j) => x + w.v[j] * dt); const u = w.t / w.of, a = Math.min(1, u * 7) * (1 - u) ** 1.3 * w.k * 0.60; aP.array.set([...w.p, w.r * (1 + 1.9 * u)], n * 4); aD.array.set([u, w.seed * 7, a, 0], n * 4); aV.array.set(w.v, n * 3); n++; }
    g.instanceCount = n; m.visible = n > 0; if (n) aP.needsUpdate = aD.needsUpdate = aV.needsUpdate = true;
  } };
}
