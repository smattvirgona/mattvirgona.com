// The lake. In space it runs to the horizon; in your room it is your floor. It mirrors the liquid sky.
// Its light comes from below: a slow glow far down, where MilkDrop is the weather.
import * as THREE from 'three';
import { LIGHTS, NL } from './worlds.js?v=11';
import { FLUID } from './fluid.js?v=3';

const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
export const NW = 10, NB = 6;
// where the water is: everywhere in space; in a room inside its walls, thinning out if the walls are not known
export const POOL = /* glsl */ `
  uniform float uSpace, uY; uniform vec4 uPool; uniform vec4 uEdge[8]; uniform int uEdges;
  float pool(vec2 p) { if (uSpace > 0.995) return 1.0; float d = uPool.z - distance(p, uPool.xy); if (uEdges > 0) { d = 9.0; for (int i = 0; i < 8; i++) { if (i >= uEdges) break; d = min(d, dot(p, uEdge[i].xy) + uEdge[i].z); } d += 0.12; } float a = smoothstep(0.0, 0.28, d); return mix(a, 1.0, uSpace * uSpace); }
`;

export function createSea(parent, L, { noise, milk, sky, fluid }) {
  const S = { U: null }, waves = Array.from({ length: NW }, () => new THREE.Vector4(0, 0, -99, 0));
  const U = S.U = { ...L, ...milk, ...fluid.U, uLift: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uSkyA: sky.uSkyA, uSkyB: sky.uSkyB, uSkyMix: sky.uSkyMix, uSpace: sky.uSpace, uNoise: { value: noise }, uY: { value: 0 }, uPool: { value: new THREE.Vector4(0, 0, 2.2, 0) }, uEdge: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uEdges: { value: 0 }, uWave: { value: waves }, uWaves: { value: 0 }, uB: { value: Array.from({ length: NB }, () => new THREE.Vector4(0, -99, 0, 0)) }, uBc: { value: Array.from({ length: NB }, () => new THREE.Color(0, 0, 0)) }, uGlow: { value: 1 }, uDeepA: { value: new THREE.Color(0.02, 0.10, 0.16) }, uDeepB: { value: new THREE.Color(0.10, 0.04, 0.16) }, uSink: { value: Array.from({ length: 3 }, () => new THREE.Vector4(0, -99, 0, 0)) }, uSinkC: { value: Array.from({ length: 3 }, () => new THREE.Color(0, 0, 0)) }, uFlash: { value: 0 } };
  const ring = []; const idx = []; const A = 72, rs = [0.0, 0.4, 0.8, 1.2, 1.7, 2.3, 3.2, 4.5, 7, 12, 24, 60, 140]; rs.forEach((r) => { for (let i = 0; i < A; i++) ring.push(Math.cos(i / A * 6.28318) * r, 0, Math.sin(i / A * 6.28318) * r); }); for (let k = 0; k < rs.length - 1; k++) for (let i = 0; i < A; i++) { const a = k * A + i, b = k * A + (i + 1) % A; idx.push(a, b, a + A, b, b + A, a + A); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ring), 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...OVER, side: THREE.DoubleSide, uniforms: U,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW; uniform sampler2D uNoise, tMilk, tMilk0, uSkyA, uSkyB; uniform float uMilk, uMilkMix, uSkyMix, uTime, uGlow, uFlash, uKick; uniform int uWaves; uniform vec4 uWave[${NW}], uB[${NB}], uSink[3]; uniform vec3 uBc[${NB}], uSinkC[3], uDeepA, uDeepB; uniform vec4 uLift[2]; ${LIGHTS} ${POOL} ${FLUID}
      vec3 sky(vec3 d) { vec2 q = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5); return mix(textureLod(uSkyA, q, 0.0).rgb, textureLod(uSkyB, q, 0.0).rgb, uSkyMix) * 0.5 + fluid(d) * 1.15; }
      vec3 milk(vec2 p) { return mix(textureLod(tMilk0, p, 0.0).rgb, textureLod(tMilk, p, 0.0).rgb, uMilkMix); }
      void main() {
        vec2 p = vW.xz; float a = pool(p); if (a < 0.004) discard; vec3 v = normalize(vW - cameraPosition); float far = distance(vW, cameraPosition);
        // slow swell, and a ring for everything that has touched it
        vec4 n1 = texture2D(uNoise, p * 0.23 + uTime * vec2(0.006, 0.004)), n2 = texture2D(uNoise, p * 0.61 - uTime * vec2(0.007, 0.011)); vec2 g = ((n1.rg - 0.5) * 0.045 + (n2.gb - 0.5) * 0.035) * exp(-far * 0.05);
        float crest = 0.0; for (int i = 0; i < ${NW}; i++) { if (i >= uWaves) break; float t = uTime - uWave[i].z; vec2 d = p - uWave[i].xy; float r = length(d), x = r - t * 0.55; if (abs(x) > 0.5) continue; float e = uWave[i].w * exp(-t * 0.42) * exp(-x * x * 14.0) * smoothstep(0.0, 0.12, r + 0.02); float w = cos(x * 26.0) * e; g += d / max(r, 0.01) * w; crest += abs(w); }
        for (int i = 0; i < 2; i++) { if (uLift[i].w <= 0.0) continue; vec2 d = p - uLift[i].xz; float r2 = dot(d, d); g -= d * uLift[i].w * exp(-r2 * 9.0) * 9.0; }      // the water leans up toward a world that falls upward
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y)); float up = max(dot(-v, N), 0.0), F = 0.03 + 0.97 * pow(1.0 - up, 5.0);
        // looking down through it: layers of glow, deeper ones slide past slower ones
        vec3 rf = refract(v, N, 0.75); float dy = max(-rf.y, 0.18); vec2 o1 = rf.xz / dy, q2 = p + o1 * 2.6, q1 = p + o1 * 1.1; float path2 = 2.6 / dy, path1 = 1.1 / dy;
        float m1 = texture2D(uNoise, q1 * 0.16 + uTime * 0.004).r, m2 = texture2D(uNoise, q2 * 0.075 - uTime * 0.003).g, m3 = texture2D(uNoise, q2 * 0.21 + m1 * 0.15).b;
        vec3 deep = mix(uDeepA, uDeepB, smoothstep(0.35, 0.7, m2)) * (0.14 + 0.42 * smoothstep(0.35, 0.85, m2 * 0.7 + m3 * 0.4)); 
        if (uMilk > 0.01) { vec2 u = (q2 - uPool.xy * 0.7) * 0.125; float e = length(u); u += 0.5; if (e < 0.52) { vec3 k = milk(u); k = k * k * 1.9 + k * 0.10; k /= 1.0 + dot(k, vec3(0.33)) * 1.5; deep = mix(deep, deep * 0.22 + k * (1.15 + 0.5 * uKick), uMilk * 0.95 * smoothstep(0.52, 0.26, e)); } /* one great picture under you, gone before its edges */ }
        deep *= exp(-path2 * 0.17) * uGlow; deep += uDeepA * smoothstep(0.45, 0.8, m1) * 0.35 * exp(-path1 * 0.25) * uGlow;
        // suns light the water under them
        for (int i = 0; i < ${NL}; i++) { float s = uLc[i].r + uLc[i].g + uLc[i].b; if (s < 0.002) break; vec3 d = uLp[i].xyz - vec3(q1.x, uY - 0.7, q1.y); float r2 = dot(d, d); float shaft = 0.55 + 0.9 * smoothstep(0.35, 0.75, texture2D(uNoise, normalize(q1 - uLp[i].xz + 1e-4) * 0.35 + uTime * 0.01).r); deep += uLc[i] * beam(i, -d / sqrt(r2)) * mix(vec3(0.07, 0.24, 0.27), vec3(0.22), step(0.001, uLs[i].w)) * shaft / (0.6 + r2 * 2.2) * 0.42; }
        for (int i = 0; i < 3; i++) { if (uSink[i].w <= 0.0) break; vec2 d = p + o1 * max(0.1, uY - uSink[i].y) - uSink[i].xz; deep += uSinkC[i] * exp(-dot(d, d) / uSink[i].w); }
        // and it mirrors what is above
        vec3 R = reflect(v, N), mir = vec3(0.0); R.y = abs(R.y); if (uSpace < 0.99) mir += fluid(R) * 0.55 * (1.0 - uSpace); if (uSpace > 0.01) { vec3 s = sky(R); s += pow(max(0.0, 1.0 - R.y), 14.0) * uDeepA * 0.25; mir += s * uSpace * (1.0 + uFlash * 1.5); }
        for (int i = 0; i < ${NB}; i++) { if (uB[i].w <= 0.0) break; vec3 d = uB[i].xyz - vW; float t = max(dot(d, R), 0.0), b = length(d - R * t) / uB[i].w; vec3 c = uBc[i]; float body = smoothstep(1.25, 0.45, b); mir += c * (body + 0.35 * exp(-b * 1.1) * step(1.0, c.r + c.g + c.b)); }
        for (int i = 0; i < ${NL}; i++) { if (uLc[i].r + uLc[i].g < 0.002) break; vec3 d = uLp[i].xyz - vW; float l = length(d); mir += uLc[i] * pow(max(dot(R, d / l), 0.0), 240.0) * 1.5 / (0.3 + l); }
        vec3 c = deep * (1.0 - F) + mir * F * mix(1.0, 0.9, uSpace) + mir * 0.10; c += crest * (uDeepA * 3.0 + 0.10) * 0.55;
        float haze = uSpace * (1.0 - exp(-max(0.0, far - 5.0) * 0.035)); c = mix(1.0 - exp(-c * 1.5), sky(normalize(vec3(v.x, 0.02, v.z))) * (1.0 + uFlash * 2.5), min(1.0, haze * 1.08)); gl_FragColor = vec4(c * a, a * mix(0.90, 1.0, uSpace)); }` }));
  mesh.renderOrder = 3; mesh.frustumCulled = false; parent.add(mesh); S.mesh = mesh;
  // the live ones are kept at the front, so still water costs nothing
  S.wave = (x, z, k = 1) => { let i = U.uWaves.value; if (i >= NW) { i = 0; for (let q = 1; q < NW; q++) if (waves[q].z < waves[i].z) i = q; } else U.uWaves.value++; waves[i].set(x, z, U.uTime.value, k); };
  const calm = () => { for (let i = 0; i < U.uWaves.value; i++) if (U.uTime.value - waves[i].z > 8 || waves[i].w * Math.exp(-(U.uTime.value - waves[i].z) * 0.42) < 0.03) { waves[i].copy(waves[--U.uWaves.value]); i--; } };

  S.step = calm; return S;
}
