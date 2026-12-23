// Loose light: thousands of short streaks. They fall toward whatever is heavy, drift on slow eddies,
// bounce off hands and go out when they meet the water.
import * as THREE from 'three';

export function createSparks(parent, N = 4200) {
  const P = new Float32Array(N * 3), V = new Float32Array(N * 3), age = new Float32Array(N), life = new Float32Array(N), size = new Float32Array(N), kind = new Uint8Array(N), C = new Float32Array(N * 3), bright = new Float32Array(N);
  const aP = new Float32Array(N * 4), aV = new Float32Array(N * 4), aC = new Float32Array(N * 4), geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); const mk = (a) => { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); return b; }, bP = mk(aP), bV = mk(aV), bC = mk(aC); geo.setAttribute('aP', bP); geo.setAttribute('aV', bV); geo.setAttribute('aC', bC); geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */ `attribute vec4 aP, aV, aC; varying vec2 vQ; varying vec4 vC;
      void main() { vec3 w = (modelMatrix * vec4(aP.xyz, 1.0)).xyz, v = mat3(modelMatrix) * aV.xyz, e = normalize(cameraPosition - w); float d = distance(cameraPosition, w), wide = max(aV.w, d * 0.0011), l = length(v) * aC.a + wide; vec3 t = length(v) > 1e-4 ? normalize(v) : vec3(0.0, 1.0, 0.0), s = cross(t, e); float k = length(s); s = k > 1e-4 ? s / k : vec3(1.0, 0.0, 0.0);
        vQ = position.xy; vC = vec4(aC.rgb, aP.w * smoothstep(0.14, 0.36, d) * min(1.0, aV.w / wide)); gl_Position = vC.a < 0.003 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w + t * l * (position.x - 0.6) * 0.62 + s * position.y * wide, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying vec4 vC; void main() { float h = smoothstep(-1.0, 0.7, vQ.x) * smoothstep(1.0, 0.72, vQ.x), a = exp(-vQ.y * vQ.y * 4.5) * (1.0 - vQ.y * vQ.y) * h; gl_FragColor = vec4((vC.rgb + a * a * 0.4) * a * vC.a, 0.0); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 34; parent.add(mesh); let next = 0;
  const A = { mesh, alive: 0, limit: N };
  // kind 0: floats and fades · 1: spark, slows quickly · 2: falls under gravity toward worlds · 3: flies straight and slowly (shells)
  A.add = (p, v, c, sec, w = 0.0014, k = 1, b = 1) => { const i = next; next = (next + 1) % A.limit; const j = i * 3; for (let q = 0; q < 3; q++) { P[j + q] = p[q]; V[j + q] = v[q]; } C[j] = c.r; C[j + 1] = c.g; C[j + 2] = c.b; age[i] = 0; life[i] = sec; size[i] = w; kind[i] = k; bright[i] = b; };
  A.step = (dt, t, { hands = [], pulls = [], onWater }) => {
    let m = 0; const hn = hands.length, pn = pulls.length;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue; age[i] += dt; const u = age[i] / life[i]; if (u >= 1) { life[i] = 0; continue; }
      const j = i * 3, k = kind[i]; let x = P[j], y = P[j + 1], z = P[j + 2], a = V[j], b = V[j + 1], c = V[j + 2]; const e = (k === 3 ? 0.02 : 0.22) * dt;
      a += Math.sin(y * 9 + t * 0.7 + z * 5) * e; b += Math.sin(z * 8 + t * 0.6 + x * 6) * e; c += Math.sin(x * 9 - t * 0.8 + y * 5) * e;
      if (k === 2 || k === 0) for (let h = 0; h < pn; h++) { const H = pulls[h], dx = H.p[0] - x, dy = H.p[1] - y, dz = H.p[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 1) continue; const d = Math.sqrt(d2); if (d < H.r * 0.96) { life[i] = Math.min(life[i], age[i] + 0.12); break; } const g = H.g / (d2 * d + 1e-5) * dt; a += dx * g; b += dy * g; c += dz * g; }
      for (let h = 0; h < hn; h++) { const H = hands[h], dx = x - H.p[0], dy = y - H.p[1], dz = z - H.p[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 < 0.03) { const f = (1 - Math.sqrt(d2) / 0.173) * Math.min(1, dt * 7); a += (H.v[0] * 0.8 - a) * f; b += (H.v[1] * 0.8 - b) * f; c += (H.v[2] * 0.8 - c) * f; } }
      const dr = Math.exp(-dt * (k === 1 ? 1.9 : k === 3 ? 0.11 : 0.35)); a *= dr; b *= dr; c *= dr; x += a * dt; y += b * dt; z += c * dt;
      if (y < 0 && P[j + 1] >= 0) { if (onWater && Math.random() < 0.05) onWater(x, z); life[i] = 0; continue; }
      P[j] = x; P[j + 1] = y; P[j + 2] = z; V[j] = a; V[j + 1] = b; V[j + 2] = c; const q = m * 4;
      aP[q] = x; aP[q + 1] = y; aP[q + 2] = z; aP[q + 3] = bright[i] * Math.min(1, u * 12) * (1 - u) * (1 - u * 0.4); aV[q] = a; aV[q + 1] = b; aV[q + 2] = c; aV[q + 3] = size[i]; aC[q] = C[j]; aC[q + 1] = C[j + 1]; aC[q + 2] = C[j + 2]; aC[q + 3] = k === 3 ? 0.16 : 0.09; m++;
    }
    A.alive = geo.instanceCount = m; for (const q of [bP, bV, bC]) { q.clearUpdateRanges(); q.addUpdateRange(0, m * 4); q.needsUpdate = true; }
  };
  A.clear = () => life.fill(0);
  return A;
}
