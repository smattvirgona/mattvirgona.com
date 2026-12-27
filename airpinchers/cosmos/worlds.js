// How worlds look. Each is one flat card facing the eye on which a true sphere is worked out for every
// pixel: no polygons, right for each eye, with its air, its ring and the shadows they throw on each other.
import * as THREE from 'three';
import { isGas, R } from './sim.js?v=23';
import { LIVES, sortOf } from './living.js?v=2';
import { FLUID } from './fluid.js?v=3';
import { stormy } from './climate.js?v=3';
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// noise that fills space and repeats without a seam. r: soft lumps · g: ridges · b: craters · a: cracks
export function space3D(N = 64) {
  const d = new Uint8Array(N * N * N * 4), F = [];
  const lattice = (g) => { const v = new Float32Array(g * g * g).map(() => Math.random()); return (x, y, z) => {
    const q = (t) => t * t * t * (t * (t * 6 - 15) + 10), X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = q(x - X), w = q(y - Y), s = q(z - Z), at = (i, j, k) => v[((Z + k) % g * g + (Y + j) % g) * g + (X + i) % g], l = (a, b, t) => a + (b - a) * t;
    return l(l(l(at(0, 0, 0), at(1, 0, 0), u), l(at(0, 1, 0), at(1, 1, 0), u), w), l(l(at(0, 0, 1), at(1, 0, 1), u), l(at(0, 1, 1), at(1, 1, 1), u), w), s); }; };
  const soft = [4, 8, 16].map((g) => [g, lattice(g)]), rid = [3, 6, 12, 24].map((g) => [g, lattice(g)]);
  const cells = (g) => { const p = new Float32Array(g * g * g * 4).map(() => Math.random()); return (x, y, z) => { let a = 9, b = 9, s = 0; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const o = (((Z + k + g) % g * g + (Y + j + g) % g) * g + (X + i + g) % g) * 4, e = Math.hypot(X + i + p[o] - x, Y + j + p[o + 1] - y, Z + k + p[o + 2] - z); if (e < a) { b = a; a = e; s = p[o + 3]; } else if (e < b) b = e; } return [a, b, s]; }; };
  const big = cells(5), small = cells(10), crack = cells(6);
  const bowl = ([a, , s], w) => { const q = a / (w * (0.45 + 0.55 * s)); return q < 1 ? -0.8 * (1 - q * q) + 0.55 * Math.exp(-(((q - 1) * 5) ** 2)) : 0.55 * Math.exp(-(((q - 1) * 3.2) ** 2)); };
  let o = 0; for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 0, b = 0, m = 0.55, t = 0; for (const [g, f] of soft) { a += f(x / N * g, y / N * g, z / N * g) * m; t += m; m *= 0.5; } a /= t;
    m = 0.55; t = 0; for (const [g, f] of rid) { b += (1 - Math.abs(f(x / N * g, y / N * g, z / N * g) * 2 - 1)) * m; t += m; m *= 0.55; } b /= t;
    const c = bowl(big(x / N * 5, y / N * 5, z / N * 5), 0.44) + 0.55 * bowl(small(x / N * 10, y / N * 10, z / N * 10), 0.42), [e, f] = crack(x / N * 6 + a, y / N * 6 + a, z / N * 6 + a);
    d[o++] = 255 * Math.min(1, Math.max(0, (a - 0.2) / 0.6)); d[o++] = 255 * Math.min(1, Math.max(0, (b - 0.35) / 0.6)); d[o++] = 255 * Math.min(1, Math.max(0, 0.6 + c * 0.42)); d[o++] = 255 * Math.min(1, (f - e) * 1.6);
  }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export const heatColor = (h, out) => {            // suns: ember, orange, gold, white, blue
  const S = [[-1, 1.0, 0.24, 0.06], [-0.3, 1.0, 0.42, 0.13], [0, 1.0, 0.56, 0.22], [0.4, 1.0, 0.76, 0.42], [0.8, 1.0, 0.94, 0.80], [1.2, 0.80, 0.90, 1.0], [2, 0.62, 0.78, 1.0]];
  let i = 0; while (i < S.length - 2 && h > S[i + 1][0]) i++; const a = S[i], b = S[i + 1], t = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0]))); return out.setRGB(a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t, THREE.LinearSRGBColorSpace);
};
export const NL = 4;
// the light every material here shares
export const LIGHTS = /* glsl */ `
  uniform vec4 uLp[${NL}], uLs[${NL}]; uniform vec3 uLc[${NL}]; uniform vec3 uKey, uKeyD, uDeepC; uniform float uAmb;
  // a world cut open shines out between its halves: a blade of light. d: from the light outward
  float beam(int i, vec3 d) { float w = uLs[i].w; if (w == 0.0) return 1.0; if (w < 0.0) return 0.10 + 7.0 * smoothstep(w * -1.0, 0.5 + w * -0.5, abs(dot(d, uLs[i].xyz)));      /* below 0: the two beams of a pulsar */ float s = dot(d, uLs[i].xyz) / w; return 0.07 + 2.6 * exp(-s * s); }
`;
const hsl = (h, s, l) => new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l, THREE.LinearSRGBColorSpace);

const FRAG = /* glsl */ `
  precision highp float; precision highp sampler3D;
  varying vec3 vW; uniform vec3 uC, uAx, uX, uSq, uSeed, uA, uB, uD, uE; uniform float uR, uAng, uStretch, uGas, uWarm, uWet, uAir, uMolten, uTime, uStar, uSwell, uCrack, uGlow, uTouch, uFade, uHeat, uKick, uSpin, uShard;
  uniform sampler3D uVol; uniform sampler2D uNoise, tMilk, tMilk0; uniform float uMilk, uMilkMix; uniform vec4 uMate[3], uShock, uRing, uRingC, uCut; uniform vec3 uCore, uLifeC; uniform float uAlive, uFold, uRaw, uHere; uniform vec4 uLive; uniform vec4 uF[10]; uniform int uFn; uniform vec4 uFlat; uniform float uSlow, uInv, uOld, uChill, uHeart, uStorm; uniform vec3 uRn, uRd; uniform vec4 uM[6]; uniform float uMh[6]; uniform vec3 uSun;
  ${LIGHTS} ${FLUID}
  float sq(float x) { return x * x; }
  vec3 spin(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
  vec4 vol(vec3 p) { return texture(uVol, p); }
  float relief(vec3 T, float k) { vec4 c = vol(T * 1.05), e = vol(T * 2.6); return c.g * 0.26 + e.g * 0.10 + (c.b * 0.62 + e.b * 0.38) * k; }
  float ringAt(float q, vec3 rel) {                         // how much ring there is at q radii out
    float t = (q - uRing.x) / (uRing.y - uRing.x); if (t < 0.0 || t > 1.0) return 0.0;
    float n = texture2D(uNoise, vec2(q * 0.55 + uSeed.x, 0.31)).r, f = texture2D(uNoise, vec2(q * 2.7, uSeed.y)).g;
    float gr = texture2D(uNoise, vec2(q * 9.0, uSeed.x + 0.17)).b, d = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.82, t) * smoothstep(0.26, 0.70, n * 0.60 + f * 0.40 + (gr - 0.5) * 0.25) * (0.70 + 0.6 * gr) * (1.0 - 0.85 * exp(-sq((t - 0.62) * 22.0)));
    if (uRing.w < 0.999) { vec3 x = uRd, y = cross(uRn, x); float az = atan(dot(rel, y), dot(rel, x)) - uRingC.a * pow(q, -1.5) * 3.0; az = abs(mod(az + 3.14159, 6.28318) - 3.14159) / 3.14159;   // still an arc, shearing round into a ring
      d *= mix(smoothstep(uRing.w + 0.22, uRing.w * 0.5, az) * (1.6 - 0.6 * uRing.w), 1.0, smoothstep(0.7, 1.0, uRing.w)); }
    return clamp(d * uRing.z * 1.25, 0.0, 0.93);
  }
  float shade(vec3 p, vec3 l) { vec3 q = p - uC; float b = dot(q, l); if (b > 0.0) return 1.0; return smoothstep(0.90, 1.06, length(q - b * l) / uR); }
  void main() {
    vec3 ro = cameraPosition, rd = normalize(vW - ro), oc = ro - uC;
    // squash: the sphere is drawn out or pressed flat along uSq
    float ks = 1.0 / uStretch, kc = sqrt(uStretch); vec3 o = (oc + uSq * dot(oc, uSq) * (ks / kc - 1.0)) * kc / uR, d = (rd + uSq * dot(rd, uSq) * (ks / kc - 1.0)) * kc / uR;
    float A = dot(d, d), Bq = dot(o, d), tc = -Bq / A; vec3 close = o + d * tc; float b2 = dot(close, close), b = sqrt(b2), px = fwidth(b) + 1e-5;
    vec4 col = vec4(0.0); float tHit = 1e9, cover = 0.0, part = 0.0, q0 = 1.0, mid = b, face = 1.0, thin = 1.0; vec3 back = vec3(0.0), n1 = vec3(0.0, 1.0, 0.0);
    if (uFlat.w > 0.001) {
      // pressed flat: its whole surface laid out round one point, like the skin of an orange, the far side stretched to the edge
      float dn = dot(rd, uFlat.xyz), t = -dot(oc, uFlat.xyz) / (abs(dn) < 1e-4 ? 1e-4 : dn); vec3 q = oc + rd * t; float wide = uR * mix(1.0, 2.3, uFlat.w), rho = length(q) / wide; b = 9.0; if (t > 0.0 && rho < 1.0) { float an = rho * 3.0; vec3 u = q / max(length(q), 1e-5); n1 = normalize(uFlat.xyz * cos(an) + u * sin(an)); tHit = t; cover = smoothstep(1.0, 0.985, rho); }
    } else if (uCut.w > 0.004) {
      // cut open: two half shells drawn apart along uCut. A ray meets the outside, or the cut rim, or goes in and meets the far wall
      float g = uCut.w * 0.60, ri = 0.74, near1 = 1e9; b = 9.0;
      for (int i = 0; i < 2; i++) { float s = i == 0 ? -1.0 : 1.0; vec3 oo = o - uCut.xyz * s * g; float bq = dot(oo, d), t1 = -bq / A, bb = length(oo + d * t1); b = min(b, bb); if (bb >= 1.0) continue; float t0 = t1 - sqrt((1.0 - bb * bb) / A); vec3 p = oo + d * t0;
        if (s * dot(p, uCut.xyz) >= 0.0) { if (t0 > 0.0 && t0 < near1) { near1 = tHit = t0; n1 = normalize(p); part = 0.0; } }
        else { float dn = dot(d, uCut.xyz), t2 = -dot(oo, uCut.xyz) / dn; vec3 pp = oo + d * t2; float q = length(pp); if (s * dn > 0.0 && t2 > 0.0 && q < 1.0 && t2 < near1) { near1 = t2; face = s; if (q > ri) { tHit = t2; part = 1.0; q0 = q; n1 = pp; } else { float t3 = (-bq + sqrt(max(0.0, bq * bq - A * (dot(oo, oo) - ri * ri)))) / A; tHit = t3; part = 2.0; q0 = q; n1 = normalize(oo + d * t3); } } } }
      cover = step(near1, 1e8);
    } else if (b < 1.0 + px) { float h = sqrt(max(0.0, 1.0 - b2) / A); tHit = tc - h; cover = smoothstep(1.0 + px, 1.0 - px, b); n1 = normalize(o + d * tHit); }
    if (cover > 0.0 && part > 0.5) {
      vec3 P = ro + rd * tHit; vec4 a = vol(n1 * 0.9 + uSeed), c = vol(n1 * 2.4 + a.rgb * 0.2 + uSeed); vec3 e;
      if (part < 1.5) { float q = (q0 - 0.74) / 0.26, st = 0.5 + 0.5 * sin(q0 * 95.0 + a.r * 9.0); vec3 hot = mix(vec3(1.0, 0.62, 0.26), vec3(0.75, 0.07, 0.01), smoothstep(0.0, 0.75, q + (a.g - 0.5) * 0.5)); e = mix(hot * (0.35 + 0.55 * st) * (1.1 - q * 0.6), uA * 0.35 + uB * 0.25 * st, smoothstep(0.72, 0.86, q)); if (uGas > 0.5) e = mix(uE, uA, q) * (0.35 + 0.65 * st) + uCore * 0.25 * (1.0 - q); if (uStar > 0.5) e = mix(vec3(1.4), uSun, q) * (0.8 + 0.5 * st); e += uCore * exp(-q * 5.0) * 0.8; }
      else { // the hollow: MilkDrop grows on its walls, with crystals that catch the light in the middle
        vec3 X = normalize(cross(uCut.xyz, vec3(0.13, 0.97, 0.21))), Y = cross(uCut.xyz, X); vec2 q = 0.5 + 0.44 * vec2(dot(n1, X) * face, dot(n1, Y)); vec3 k = mix(textureLod(tMilk0, q, 0.0).rgb, textureLod(tMilk, q, 0.0).rgb, uMilkMix); k = k * k * 1.7 + k * 0.25; k /= 1.0 + dot(k, vec3(0.33)) * 1.6; float ribs = pow(c.g, 4.0) * 1.6, glint = pow(c.a, 10.0) * (0.5 + 0.5 * sin(uTime * 1.1 + a.r * 40.0)); float lit = 0.35 + 0.9 * max(dot(-n1, normalize(vec3(0.0) - n1)), 0.0);
        e = mix(mix(uA, uB, a.r) * 0.35, k, uMilk * 0.85) * lit + uCore * (ribs * 0.55 + glint * 1.3) + uCore * 0.10; if (uStar > 0.5) e = e * 0.5 + uSun * (0.7 + ribs); }
      col = vec4(e, 1.0);
    } else if (cover > 0.0) {
      vec3 P = ro + rd * tHit, N = normalize(n1 + uSq * dot(n1, uSq) * (ks / kc - 1.0)), Nf = uFlat.xyz, S = spin(vec3(dot(n1, uX), dot(n1, uAx), dot(n1, cross(uX, uAx))), vec3(0.0, 1.0, 0.0), -uAng);      // S: the same point on the globe, its axis upright
      float seam = 0.0; for (int i = 0; i < 3; i++) { if (uMate[i].w <= 0.0) break; vec3 m = P - uMate[i].xyz; float mw = uMate[i].w, e = length(m) - mw * 0.965; if (e < 0.0) { vec3 oo = ro - uMate[i].xyz; float bb = dot(oo, rd), cc = dot(oo, oo) - mw * mw * 0.93, dd = bb * bb - cc; if (dd > 0.0 && -bb - sqrt(dd) < tHit) discard; } seam = max(seam, exp(-max(e, 0.0) / (uR * 0.16))); }
      // pressed by fingers: a dent with a raised lip round each, deep in gas, shallow in rock
      float press = 0.0, lip = 0.0; for (int i = 0; i < 10; i++) { if (i >= uFn) break; vec3 w = n1 - uF[i].xyz; float wide = uGas > 0.5 ? 0.30 : 0.17, q = length(w) / wide; if (q > 2.6) continue; float d0 = exp(-q * q * 1.6) * uF[i].w, rim = exp(-(q - 1.25) * (q - 1.25) * 7.0) * uF[i].w; press = max(press, d0); lip = max(lip, rim); N = normalize(N + normalize(w + 1e-4) * (rim * 0.5 - d0 * q * 1.5) * (uGas > 0.5 ? 1.0 : 0.65)); }
      if (uFlat.w > 0.001) N = normalize(Nf + n1 * 0.10) * sign(dot(Nf, -rd) + 1e-4);
      vec3 V = -rd, T = S + uSeed; float ndv = uFlat.w > 0.001 ? 0.85 : max(dot(N, V), 0.0);
      vec3 emit = vec3(0.0), alb = vec3(0.0), slope = vec3(0.0), deckC = vec3(0.0); float night = 1.0, storm = 0.0, spec = 0.0, rough = 0.0, cloud = 0.0, height = 0.0;
      if (uStar > 0.5) {
        // a sun: cells of rising light, darker lanes between, slow spots, all in motion
        vec4 a = vol(T * 1.1 + vec3(0.0, uTime * 0.010, 0.0)), c = vol(T * 2.6 + a.rgb * 0.20 - vec3(uTime * 0.014, 0.0, 0.0)), e = vol(T * 6.5 + c.rgb * 0.16 + vec3(0.0, uTime * 0.022, 0.0)); float g = a.r * 0.26 + c.g * 0.42 + e.g * 0.36, spot = smoothstep(0.70, 0.88, vol(T * 0.55 + 3.7).r + (e.r - 0.5) * 0.12) * (1.0 - uSwell);
        float limb = pow(ndv, 0.42); vec3 deep = uSun * mix(vec3(0.72, 0.40, 0.22), vec3(0.30, 0.10, 0.05), uChill), hot = mix(uSun, vec3(1.0), 0.45);
        emit = mix(deep, uSun * 0.95, smoothstep(0.28, 0.66, g)); emit = mix(emit, hot * 1.15, smoothstep(0.56, 0.95, g + 0.12 * uKick) * 0.9); emit = mix(emit, deep * 0.45, spot * 0.85); emit *= (0.30 + 0.85 * limb) * (0.80 + 0.45 * uHeat + 0.8 * uSwell); emit += uSun * pow(smoothstep(0.62, 0.80, a.g), 2.0) * 0.35;
        emit += uSun * pow(1.0 - ndv, 2.0) * 0.5; if (uStar > 1.5) emit = mix(vec3(0.80, 0.90, 1.0), vec3(1.0), limb) * (1.7 + 0.5 * uKick); col.rgb = emit * (1.0 + 0.9 * uHere);
      } else {
        float lat = S.y;
        if (uGas > 0.001) {
          // weather: bands carried along at different speeds, folding where they meet, with storms
          float az = uTime * 0.02 * sin(lat * 9.0 + uSeed.x) * (0.6 + abs(uSpin)); vec3 Tz = spin(S, vec3(0.0, 1.0, 0.0), az) + uSeed;
          vec4 a = vol(Tz * vec3(0.55, 0.9, 0.55)), c = vol(Tz * vec3(1.6, 3.2, 1.6) + a.rgb * 0.30); float fold = (a.r - 0.5) * 0.42 + (c.r - 0.5) * 0.12, y = lat + fold * (0.55 + 0.45 * (1.0 - abs(lat)));
          float f1 = 7.0 + 5.0 * fract(uSeed.z), k1 = 0.5 + 0.5 * sin(y * f1 + uSeed.x), k2 = 0.5 + 0.5 * sin(y * f1 * 2.7 + c.g * 2.6 + uSeed.y), fine = vol(vec3(Tz.x * 1.2, y * 5.5, Tz.z * 1.2) + c.rgb * 0.16).g;
          vec3 g = mix(uA, uB, smoothstep(0.15, 0.85, k1)); g = mix(g, uD, smoothstep(0.45, 0.95, k2) * 0.75); g = mix(g, uE, smoothstep(0.55, 0.9, fine) * 0.45); g *= 0.72 + 0.50 * fine;
          if (uMilk > 0.01) { vec2 q = vec2(atan(S.x, S.z) / 3.14159 + az * 0.3, y * 0.8); vec3 mk = mix(textureLod(tMilk0, q, 0.0).rgb, textureLod(tMilk, q, 0.0).rgb, uMilkMix); float ml = dot(mk, vec3(0.3, 0.5, 0.2)); g = mix(g, g * (0.55 + 1.5 * ml) + mk * mk * 0.22, uMilk * 0.65); }
          for (int i = 0; i < 6; i++) { if (uM[i].w <= 0.0) break; vec3 m = uM[i].xyz; float q = acos(clamp(dot(S, m), -1.0, 1.0)) / (uM[i].w * 0.9); if (q < 1.6) { float w = sin(q * 9.0 - uTime * 0.6 + c.r * 3.0) * 0.5 + 0.5; vec3 eye = mix(uD, uE, w); g = mix(g, eye, smoothstep(1.2, 0.6, q) * 0.85); g *= 1.0 - 0.55 * exp(-sq((q - 1.05) * 5.0)); emit += vec3(1.0, 0.45, 0.16) * uMh[i] * exp(-q * q * 3.0) * 1.2; } }
          // hot gas glows from inside, through the gaps
          float inner = smoothstep(0.35, 1.0, uWarm); emit += vec3(1.0, 0.30, 0.10) * inner * smoothstep(0.5, 0.15, fine) * 0.9; g = mix(g, g * vec3(1.0, 0.55, 0.45), inner * 0.6);
          alb = g; rough = 0.35; height = fine * 0.15;
        }
        if (uGas < 0.999) {
          // ground: continents, ranges, craters, then what warmth and water make of them
          vec4 a = vol(T * 0.42), c = vol(T * 1.05 + a.rgb * 0.10), e = vol(T * 2.6); float cr = c.b * 0.62 + e.b * 0.38; float old = clamp(1.0 - uAir * 1.3, 0.0, 1.0);
          float ht = a.r * 0.62 + c.g * 0.26 + e.g * 0.12 + (cr - 0.6) * (0.25 + 0.6 * old), cold = clamp(-uWarm, 0.0, 1.0), hot = clamp(uWarm, 0.0, 1.0), temp = uWarm - abs(lat) * 0.50 + 0.20 + (a.g - 0.5) * 0.3 - max(0.0, ht - 0.6) * 0.7;
          float wetness = uWet * (1.0 - smoothstep(0.45, 0.72, uWarm)), sea = mix(0.18, 0.66, wetness), shore = ht - sea;
          float scar = 0.0; for (int i = 0; i < 6; i++) { if (uM[i].w <= 0.0) break; float q = acos(clamp(dot(S, uM[i].xyz), -1.0, 1.0)) / uM[i].w; if (q < 2.4) { float rough2 = (c.r - 0.5) * 0.5; q += rough2 * 0.5; float bowl = q < 1.0 ? -0.42 * (1.0 - q * q) : 0.0, rim = 0.26 * exp(-sq((q - 1.0) * 5.5)); ht += (bowl + rim) * min(1.0, uM[i].w * 2.2); shore += bowl * 0.4 + rim; float m = uMh[i] * smoothstep(1.15, 0.2, q + (c.a - 0.5) * 0.5); scar += m; scar += uMh[i] * 0.4 * smoothstep(0.12, 0.0, c.a) * smoothstep(2.4, 1.0, q); } }
          vec3 stone = mix(uA, uB, smoothstep(0.3, 0.75, c.r + (e.r - 0.5) * 0.5)); stone = mix(stone, uD, smoothstep(0.55, 0.85, a.g) * 0.6); stone *= 0.55 + 0.75 * smoothstep(0.2, 0.85, ht + (e.g - 0.5) * 0.4);
          float live = smoothstep(0.02, 0.18, temp) * smoothstep(0.62, 0.40, temp) * wetness * smoothstep(0.16, 0.02, shore) * smoothstep(0.1, 0.4, uAir); stone = mix(stone, uE * (0.45 + 0.8 * e.r), live * 0.85); if (uLive.x > 0.01) { float gr = smoothstep(-0.02, 0.15, temp) * smoothstep(0.70, 0.45, temp) * smoothstep(0.34, 0.02, shore + (e.g - 0.5) * 0.25) * smoothstep(0.30, 0.52, c.r + 0.35 * uLive.x); stone = mix(stone, mix(vec3(0.04, 0.17, 0.05), uLifeC * 0.30, 0.38) * (0.45 + 1.1 * e.r), gr * uLive.x * 0.92); }
          float ice = smoothstep(-0.10, -0.22, temp) * smoothstep(0.05, 0.3, uWet + 0.18); vec3 snow = vec3(0.80, 0.88, 0.95) * (0.72 + 0.35 * e.r); snow = mix(snow, vec3(0.42, 0.66, 0.86), smoothstep(0.30, 0.05, c.a) * 0.6);
          vec3 ground = mix(stone, snow, ice);
          float water = smoothstep(0.012, -0.012, shore) * step(0.02, wetness); vec3 sc = mix(vec3(0.05, 0.30, 0.36), vec3(0.008, 0.045, 0.13), smoothstep(0.0, -0.16, shore)); sc = mix(sc, snow * 0.9, smoothstep(-0.02, -0.14, temp));
          ground = mix(ground, sc, water); spec = water * (1.0 - smoothstep(-0.02, -0.14, temp)); ht = mix(ht, sea, water);
          if (ndv > 0.08) { float k = 0.25 + 0.6 * old, h0 = relief(T, k), q = 0.024; slope = vec3(relief(T + vec3(q, 0.0, 0.0), k), relief(T + vec3(0.0, q, 0.0), k), relief(T + vec3(0.0, 0.0, q), k)) - h0; slope = spin(slope / q, vec3(0.0, 1.0, 0.0), uAng); slope = (uX * slope.x + uAx * slope.y + cross(uX, uAx) * slope.z) * (1.0 - water) * (1.0 - uGas); }
          // too hot: the crust breaks and what is under it shows
          float melt = clamp(max(uMolten * 1.2, smoothstep(0.55, 1.0, uWarm)), 0.0, 1.0), crust = smoothstep(0.0, 0.55, c.a * 0.75 + e.a * 0.25 + (ht - 0.5) * 0.35), flow = (1.0 - smoothstep(melt * 0.42 - 0.20, melt * 0.42 + 0.02, crust)) * smoothstep(0.0, 0.25, melt); flow = max(flow, scar);
          if (uCrack > 0.0) flow = max(flow, max((1.0 - smoothstep(0.0, 0.05 + 0.35 * uCrack, c.a)) * uCrack * 1.5, (1.0 - smoothstep(0.0, 0.02 + 0.30 * uCrack * uCrack, a.a)) * uCrack * 2.0));
          if (uShard > 0.5) flow = max(flow, smoothstep(0.62, 0.40, a.r) * uMolten);
          ground = mix(ground, vec3(0.05, 0.035, 0.03), clamp(melt * 0.9 + min(scar, 1.0) * 0.5, 0.0, 0.93) * (1.0 - water * 0.5)); float fl = clamp(flow, 0.0, 1.3); vec3 lava = mix(vec3(0.60, 0.035, 0.005), vec3(1.0, 0.34, 0.05), smoothstep(0.2, 0.85, fl)); lava = mix(lava, vec3(1.0, 0.80, 0.42), smoothstep(0.85, 1.3, fl + (e.r - 0.5) * 0.4));
          vec3 em = lava * fl * (1.0 + 0.35 * sin(uTime * 0.7 + a.r * 9.0) * 0.4);
          float cl = 0.0; if (uAir > 0.08) { vec3 Tc = spin(S, vec3(0.0, 1.0, 0.0), uTime * 0.012) + uSeed.zxy; vec4 w = vol(Tc * vec3(0.8, 1.25, 0.8) + a.rgb * 0.12); cl = smoothstep(0.78 - 0.42 * uAir * (0.35 + 0.65 * uWet), 1.02 - 0.32 * uAir, w.r * 0.62 + w.g * 0.5) * smoothstep(0.08, 0.3, uAir);
            float dry = (1.0 - smoothstep(0.12, 0.30, uWet)) * (1.0 - melt); if (dry > 0.01) { float du = smoothstep(0.50, 0.74, w.r * 0.7 + w.g * 0.35 + 0.10 * sin(uTime * 0.05 + uSeed.y)); ground = mix(ground, uB * (1.05 + 0.3 * w.g), du * dry * 0.65); cl *= 1.0 - 0.9 * dry; }      // dust, blown about a world without seas
            // the whole sea is in the air: bands of thick cloud, and light going off inside them
            if (uStorm > 0.01) { vec3 Ts = spin(S, vec3(0.0, 1.0, 0.0), uTime * 0.016 * (1.3 + sin(lat * 5.0 + uSeed.x))) + uSeed.yzx; vec4 q = vol(Ts * vec3(0.7, 1.7, 0.7) + a.rgb * 0.16), z = vol(Ts * vec3(1.9, 3.6, 1.9) + q.rgb * 0.40); float deck = q.r * 0.55 + z.g * 0.50; cl = mix(cl, smoothstep(0.10, 0.42, deck) * 0.98, uStorm); deckC = mix(vec3(0.34, 0.24, 0.17), vec3(0.95, 0.86, 0.70), smoothstep(0.26, 0.80, deck + (z.r - 0.5) * 0.3)); em *= 1.0 - 0.92 * cl * uStorm;
              for (int i = 0; i < 2; i++) { float tk = uTime * 0.8 + float(i) * 0.47 + uSeed.x, n = floor(tk); vec3 h = fract(sin(vec3(n * 12.9, n * 78.2 + 3.1, n * 37.7 + 7.7) + float(i) * 5.0 + uSeed.z * 9.0) * 43758.5), c0 = normalize(h * 2.0 - 1.0), df = S - c0; float ft = fract(tk); storm += exp(-dot(df, df) * 16.0) * exp(-ft * 5.0) * smoothstep(0.0, 0.04, ft) * smoothstep(0.25, 0.75, z.r + 0.2) * uStorm; } } }
          alb = mix(ground, alb, uGas); emit = mix(em, emit, uGas); cloud = cl * (1.0 - uGas) * (1.0 - melt * (1.0 - uStorm)); height = mix(ht, height, uGas); rough = mix(1.0, rough, uGas);
        }
        vec3 Nb = normalize(N - (slope - N * dot(slope, N)) * 0.30 * smoothstep(0.08, 0.4, ndv));
        // a front of fire goes round from where it was struck
        if (uShock.w > 0.0) { float q = acos(clamp(dot(S, uShock.xyz), -1.0, 1.0)), wild = (vol(T * 1.1).r - 0.5) * 0.9 + (vol(T * 2.7).g - 0.5) * 0.35, e = uShock.w - q + wild, tired = smoothstep(2.3, 0.9, q + wild * 0.5), fr = exp(-sq(e * 4.5)) * tired, after = smoothstep(0.0, 0.35, e) * exp(-max(e, 0.0) * 0.8) * tired; vec4 z = vol(T * 1.3 + vec3(0.0, uTime * 0.01, 0.0)); emit += (vec3(1.0, 0.72, 0.38) * fr * 1.3 + vec3(1.0, 0.24, 0.04) * after * smoothstep(0.75, 0.15, z.a) * 1.1) * (uGas > 0.5 ? 0.3 : 1.0); alb *= 1.0 - 0.7 * after; cloud *= 1.0 - smoothstep(-0.2, 0.2, e) * tired; }
        vec3 lit = vec3(0.0), airlit = vec3(0.0); alb = mix(alb, mix(vec3(0.86, 0.88, 0.92), deckC, uStorm), cloud * 0.92); emit += vec3(0.62, 0.70, 1.0) * storm * 1.5; vec3 Nl = normalize(mix(Nb, N, cloud * 0.7)); spec *= 1.0 - cloud;
        for (int i = 0; i <= ${NL}; i++) { vec3 L, c; float sh = 1.0; if (i == ${NL}) { L = uKeyD; c = uKey; } else { if (uLc[i].r + uLc[i].g + uLc[i].b < 0.002) continue; vec3 q = uLp[i].xyz - P; float dd = dot(q, q); L = q / sqrt(dd); c = uLc[i] * beam(i, -L) / (0.10 + dd * 1.9); }
          float nl = dot(Nl, L), wrap = mix(0.02, 0.18, max(uAir * (1.0 - uGas), uGas)), di = clamp((nl + wrap) / (1.0 + wrap), 0.0, 1.0); if (uRing.z > 0.0) { float dn = dot(L, uRn), s = -dot(P - uC, uRn) / (abs(dn) < 0.02 ? 0.02 : dn); if (s > 0.0) { vec3 q = P + L * s - uC; sh = 1.0 - 0.75 * ringAt(length(q) / uR, q); } }
          float red = exp(-sq(nl * 5.0)) * max(uAir, uGas * 0.6); lit += c * di * sh * mix(vec3(1.0), vec3(1.0, 0.55, 0.30), red * 0.6); airlit += c * smoothstep(-0.25, 0.5, dot(N, L));
          if (spec > 0.0) { vec3 H = normalize(L + V); lit += c * spec * pow(max(dot(N, H), 0.0), 60.0) * 2.2 * step(0.0, nl); } }
        vec3 amb = mix(uDeepC * 0.9, vec3(0.045, 0.055, 0.085), smoothstep(-0.9, 0.6, N.y)) * uAmb + mix(vec3(0.20, 0.19, 0.18), vec3(0.50, 0.49, 0.47), smoothstep(-0.8, 0.9, N.y)) * uHere;      /* in your room the room lights it too: a side left black looks like smoked glass there */ col.rgb = alb * (lit + amb) + emit; night = dot(lit, vec3(0.35));
        // its air, thicker toward the edge
        float av = max(uAir * (1.0 - uGas), uGas * 0.55), rim = pow(1.0 - ndv, 3.2) * av; vec3 ac = mix(uE, vec3(0.35, 0.60, 1.0), 0.55 * (1.0 - uGas)); if (uGas > 0.5) ac = mix(uB, uE, 0.5); col.rgb = mix(col.rgb, ac * (airlit * 0.85 + amb), rim * mix(0.75, 0.30, uHere));
        col.rgb += (uTouch > 0.0 ? vec3(1.0, 0.45, 0.16) : vec3(0.35, 0.65, 1.0)) * abs(uTouch) * pow(1.0 - ndv, 2.0) * 0.5;
      }
      col.rgb += mix(vec3(1.0, 0.62, 0.28) * seam * seam * 2.2 + vec3(1.0, 0.25, 0.05) * seam * 0.6, (uB * 0.7 + uE * 0.5) * seam, uGas) * step(0.001, uMate[0].w); col.rgb += uGlow * vec3(1.0, 0.4, 0.12) * 0.05;
      if (uFn > 0) { vec3 warm = uStar > 0.5 ? uSun * 1.4 : uGas > 0.5 ? uB * 0.5 + uE * 0.6 : mix(vec3(0.55, 0.75, 1.0) * 0.35, vec3(1.0, 0.45, 0.14), clamp(uWarm * 1.3 + uMolten, 0.0, 1.0)); col.rgb *= 1.0 - press * (uStar > 0.5 ? 0.0 : 0.45); col.rgb += warm * lip * 0.55; float wv = sin(press * 26.0 - uTime * 7.0) * press * (1.0 - press); col.rgb += (uGas > 0.5 ? uE : vec3(0.5, 0.75, 0.9)) * max(wv, 0.0) * 0.55 * max(uGas, uWet); }
      if (uOld > 0.01) { float gy = dot(col.rgb, vec3(0.33)); col.rgb = mix(col.rgb, vec3(gy) * vec3(0.95, 0.90, 0.82), uOld * 0.55); }
      // alive: threads of light run under the skin, and beat
      // life shows differently on every kind of world: veins on land, drifts in a sea, light under cracked ice, layers in gas, a glow in the lightning
      if (uAlive > 0.01) { vec4 y = vol(T * 0.62 + 0.3), z = vol(T * 1.5 + y.rgb * 0.18); float line = (1.0 - smoothstep(0.0, 0.20, y.a)) * 0.9 + 0.40 * (1.0 - smoothstep(0.0, 0.12, z.a)), run = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(S.y * 5.0 + y.r * 14.0 - uTime * 1.5), 3.0), icy = smoothstep(-0.18, -0.36, uWarm) * (1.0 - uGas), wetly = spec * (1.0 - icy);
        line = mix(line, (1.0 - smoothstep(0.0, 0.07, z.a)) * 1.5 + (1.0 - smoothstep(0.0, 0.30, z.a)) * 0.25, icy); if (uGas > 0.5) line = pow(0.5 + 0.5 * sin(S.y * 17.0 + y.r * 7.0 - uTime * 0.12), 7.0) * smoothstep(0.35, 0.7, z.g) * 1.2;
        if (wetly > 0.01) { vec4 d1 = vol(T * 0.8 + vec3(uTime * 0.006, 0.0, uTime * 0.004) + y.rgb * 0.22); line = mix(line, pow(smoothstep(0.42, 0.80, d1.g * 0.6 + z.r * 0.4), 2.0) * 1.5, wetly); } line = line * mix(1.0, 0.12 + 1.6 * storm, uStorm) * uLive.z; col.rgb += uLifeC * line * run * uAlive * 1.7 + uLifeC * pow(1.0 - ndv, 3.0) * uAlive * 0.55 * uLive.z;
        if (uLive.y > 0.01) { vec4 k1 = vol(T * 4.6), k2 = vol(T * 1.35 + 0.4); float dark = 1.0 - smoothstep(0.015, 0.12, night), town = smoothstep(0.60, 0.78, k1.g) * smoothstep(0.40, 0.62, k2.r) + 0.5 * (1.0 - smoothstep(0.0, 0.05, k2.a)) * smoothstep(0.45, 0.6, k2.r); col.rgb += mix(vec3(1.0, 0.68, 0.30), uLifeC, 0.35) * town * dark * (1.0 - spec) * (1.0 - cloud * 0.6) * uLive.y * 1.5; } }
      // folded: not a thing any more but a window. Far inside is the sky, upside down
      if (uFold > 0.01) { vec3 g = refract(rd, N, 0.62); g = normalize(g - N * 0.55); vec3 w = vec3(g.x, abs(g.y) + 0.05, g.z), k = fluid(normalize(w)) * 1.5 + mix(textureLod(tMilk0, g.xy * 0.5 + 0.5, 0.0).rgb, textureLod(tMilk, g.xy * 0.5 + 0.5, 0.0).rgb, uMilkMix) * 0.35 * uMilk; float f = pow(1.0 - ndv, 3.0); k += uLifeC * (f * 1.1 + pow(max(dot(reflect(rd, N), normalize(vec3(0.3, 0.9, 0.2))), 0.0), 60.0)); col.rgb = mix(col.rgb, k, uFold); }
      if (uFlat.w > 0.001) col.rgb *= 1.0 + 0.10 * sin(dot(P, vec3(900.0, 1300.0, 700.0))) ;
      // raw gas has no surface yet: it thins out toward its edge, in tatters
      if (uRaw > 0.01) { vec4 z = vol(T * 0.8 + vec3(0.0, uTime * 0.03, 0.0)), y = vol(T * 1.9 + z.rgb * 0.2); float th = smoothstep(0.22, 1.25, ndv * 1.15 + (z.r - 0.5) * 1.1 + (y.g - 0.6) * 0.7); thin = mix(1.0, 0.0, smoothstep(0.0, 0.55, uRaw));      /* what is seen of it is the cloud in gas.js */ col.rgb += (uB * 0.25 + uE * 0.12) * uRaw * (0.4 + y.g); }
      // a world being made: its heart shows through the gas, wider and hotter the longer it is held
      if (uHeart > 0.005) { vec4 z = vol(T * 1.1 - vec3(0.0, uTime * 0.05, 0.0)); float c0 = pow(clamp(ndv + (z.r - 0.5) * 0.35, 0.0, 1.0), mix(9.0, 0.7, uHeart)) * smoothstep(0.0, 0.35, uHeart); vec3 hot = mix(vec3(0.95, 0.22, 0.05), vec3(1.0, 0.74, 0.36), smoothstep(0.25, 1.0, c0 * (0.55 + 0.6 * z.g))); col.rgb = mix(col.rgb, hot * (0.8 + 0.5 * z.g), c0 * 0.92); thin = max(thin, c0); }
      col.a = 1.0; col *= cover * thin;
    }
    // outside the edge: air catching light, or a sun's corona
    if (cover < 1.0 && b < 4.0) {
      vec3 dirp = normalize(close), L0; float x = b - 1.0;
      if (uStar > 0.5) { vec3 q = close / b; float an = vol(q * 0.5 + uSeed + vec3(0.0, 0.0, uTime * 0.008)).g, f2 = vol(q * 1.3 + vec3(uTime * 0.02) + uSeed).r, ray = 0.35 + 1.1 * smoothstep(0.35, 0.85, an) * (0.5 + f2); float w = uStar > 1.5 ? 1.3 : 2.6 - 1.4 * uSwell;
        float co = (exp(-x * w * 2.4) * 0.70 * ray + exp(-x * 9.0) * 0.8 + exp(-x * w * 0.9) * 0.13) * smoothstep(3.9, 2.0, b) * (0.55 + 0.35 * uHeat + 1.0 * uSwell + 0.25 * uKick); back = uSun * co; if (uStar > 1.5) back = vec3(0.65, 0.82, 1.0) * (exp(-x * 1.7) * 0.55 + exp(-x * 7.0)) * smoothstep(3.9, 1.5, b); }
      else { float av = max(uAir * (1.0 - uGas), uGas * 0.45) * (1.0 - uRaw), hz = exp(-x * 14.0) * av; hz *= 1.0 - min(1.0, uCut.w * 3.0); if (hz > 0.003) { vec3 sum = uDeepC * 0.2; vec3 P = uC + dirp * uR; for (int i = 0; i <= ${NL}; i++) { vec3 L, c; if (i == ${NL}) { L = uKeyD; c = uKey; } else { vec3 q = uLp[i].xyz - P; float dd = dot(q, q); L = q / sqrt(dd); c = uLc[i] / (0.10 + dd * 1.9); } sum += c * smoothstep(-0.35, 0.5, dot(dirp, L)); } vec3 ac = uGas > 0.5 ? mix(uB, uE, 0.5) : mix(uE, vec3(0.35, 0.60, 1.0), 0.6); back = ac * sum * hz * 0.75; } if (uMolten + uCrack > 0.05) back += vec3(1.0, 0.30, 0.07) * exp(-x * 5.0) * (uMolten * 0.22 + uCrack * 0.4) * smoothstep(3.0, 1.0, b); }
    }
    // light alone vanishes against a bright wall: in your room the glow also covers what is behind it, and a world takes a little light from round it
    if (uHere > 0.001 && b > 1.0 - px && b < 4.0) { float x = max(b - 1.0, 0.0), veil = uStar > 0.5 ? min(0.92, dot(back, vec3(0.55, 0.35, 0.15)) * 1.1) : clamp(dot(back, vec3(0.6)), 0.0, 0.55) + 0.26 * exp(-x * 7.0) * smoothstep(0.33, 0.10, x) * min(1.0, uR * 30.0) * (1.0 - uRaw); col.a += veil * uHere * (1.0 - cover) * (1.0 - min(1.0, uCut.w * 4.0)); }
    col.rgb += back * (1.0 - cover);
    if (uCut.w > 0.004 && tc < tHit) col.rgb += (uCore + 0.25) * (exp(-mid * mid * 70.0) * 1.8 + exp(-mid * 5.0) * 0.55) * uCut.w;      // the light in the middle
    if (uRing.z > 0.0) {
      float dn = dot(rd, uRn), s = -dot(oc, uRn) / (abs(dn) < 1e-4 ? 1e-4 : dn); vec3 P = ro + rd * s, q = P - uC; float a = s > 0.0 ? ringAt(length(q) / uR, q) : 0.0;
      if (a > 0.003 && (s < tHit || cover < 1.0)) { vec3 l = vec3(0.03, 0.035, 0.05) + uDeepC * 0.12; for (int i = 0; i <= ${NL}; i++) { vec3 L, c; if (i == ${NL}) { L = uKeyD; c = uKey; } else { if (uLc[i].r + uLc[i].g + uLc[i].b < 0.002) continue; vec3 z = uLp[i].xyz - P; float dd = dot(z, z); L = z / sqrt(dd); c = uLc[i] / (0.10 + dd * 1.9); } l += c * (0.45 + 0.35 * abs(dot(L, uRn)) + 0.5 * pow(max(dot(L, rd), 0.0), 6.0)) * shade(P, L); }
        if (uStar > 0.5) l += uSun * 0.5; a *= smoothstep(0.0, 0.06, abs(dn)) * 0.7 + 0.3; vec4 rc = vec4(uRingC.rgb * l * a * 1.25, a); col = s < tHit ? rc + col * (1.0 - rc.a) : col + rc * (1.0 - cover) ; }
    }
    // close to a black hole its light arrives tired: redder, dimmer. In the turned-over bubble every colour is its opposite
    if (uSlow > 0.01) col.rgb = mix(col.rgb, vec3(dot(col.rgb, vec3(0.5, 0.35, 0.15))) * vec3(1.25, 0.16, 0.04), smoothstep(0.1, 0.75, uSlow)) * (1.0 - 0.55 * smoothstep(0.35, 1.0, uSlow));
    col.rgb = 1.0 - exp(-col.rgb * 1.5); if (uInv > 0.01) col.rgb = mix(col.rgb, max(vec3(col.a) - col.rgb, 0.0) * vec3(0.85, 0.95, 1.0), uInv); gl_FragColor = col * uFade;
    if (gl_FragColor.a + gl_FragColor.r + gl_FragColor.g + gl_FragColor.b < 0.004) discard;
  }`;

export const LIFE = { small: '#9fe6ff', green: '#7dea8a', bright: '#ffd27a', great: '#ff9ad0', lift: '#ffb84a', echo: '#4fdcff', twin: '#a070ff', fold: '#ff6fa8', maybe: '#d8ffe0' };
const lifeC = Object.fromEntries(Object.entries(LIFE).map(([k, v]) => [k, new THREE.Color().setStyle(v, THREE.LinearSRGBColorSpace)]));
export function createWorlds(parent, L, { vol, noise, milk, fluid }, MAX = 46) {
  const geo = new THREE.PlaneGeometry(2, 2), slots = [], c1 = new THREE.Color();
  for (let i = 0; i < MAX; i++) {
    const U = { ...L, ...milk, ...fluid.U, uCut: { value: new THREE.Vector4(0, 1, 0, 0) }, uCore: { value: new THREE.Color(1, 0.7, 0.4) }, uLifeC: { value: new THREE.Color() }, uAlive: { value: 0 }, uLive: { value: new THREE.Vector4(0, 0, 1, 0) }, uRaw: { value: 0 }, uF: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uFn: { value: 0 }, uFlat: { value: new THREE.Vector4(0, 0, 1, 0) }, uSlow: { value: 0 }, uInv: { value: 0 }, uOld: { value: 0 }, uChill: { value: 0 }, uHeart: { value: 0 }, uStorm: { value: 0 }, uFold: { value: 0 }, uVol: { value: vol }, uNoise: { value: noise }, uC: { value: new THREE.Vector3() }, uAx: { value: new THREE.Vector3(0, 1, 0) }, uX: { value: new THREE.Vector3(1, 0, 0) }, uSq: { value: new THREE.Vector3(0, 1, 0) }, uSeed: { value: new THREE.Vector3() }, uSun: { value: new THREE.Color() }, uMate: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) }, uShock: { value: new THREE.Vector4() }, uRing: { value: new THREE.Vector4() }, uRingC: { value: new THREE.Vector4() }, uRn: { value: new THREE.Vector3(0, 1, 0) }, uRd: { value: new THREE.Vector3(1, 0, 0) }, uM: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uMh: { value: new Array(6).fill(0) }, uCard: { value: 1 } };
    for (const k of ['uA', 'uB', 'uD', 'uE']) U[k] = { value: new THREE.Color() }; for (const k of ['uR', 'uAng', 'uStretch', 'uGas', 'uWarm', 'uWet', 'uAir', 'uMolten', 'uStar', 'uSwell', 'uCrack', 'uGlow', 'uTouch', 'uHeat', 'uSpin', 'uShard']) U[k] = { value: 0 }; U.uFade = { value: 1 };
    const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      // the card faces the eye, and is only as big as what has to be drawn on it
      vertexShader: /* glsl */ `uniform vec3 uC; uniform vec4 uFlat; uniform float uCard, uR; varying vec3 vW; void main() { vec3 f = cameraPosition - uC; float d = length(f); f /= d; if (uFlat.w > 0.001) f = uFlat.xyz; vec3 r = normalize(cross(abs(f.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), f)), u = cross(f, r); float s = uCard / sqrt(max(0.05, 1.0 - uR * uR * 1.8 / (d * d))); vW = uC + (r * position.x + u * position.y) * s; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`, fragmentShader: FRAG });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 30; parent.add(mesh); slots.push({ mesh, U });
  }
  // The cards are flat and leave no depth behind, so whatever is drawn after them (sparks, jets, the far side of a
  // wormhole) would show through a planet. An unseen ball the size of each world, drawn straight after, stands in the way
  // one lot for the worlds behind a black hole and one for those in front of it, each straight after its own
  const bodies = [30.4, 32.4].map((order) => { const b = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 4), new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }), MAX); b.frustumCulled = false; b.renderOrder = order; b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); b.count = 0; parent.add(b); return b; }); const bm = new THREE.Matrix4();
  const V = new THREE.Vector3(), Z = new THREE.Vector3(), q = new THREE.Quaternion();
  const looks = new Map();
  const look = (w) => {        // each world's own colours, from its hue; gas and rock read them differently
    const gas = isGas(w), dry = !gas && w.wet < 0.24 && w.form === undefined, key = `${gas ? 1 : dry ? 2 : 0}:${Math.round(w.hue * 40)}:${gas ? Math.round(w.warm * 6) : Math.round(w.warm * 6)}`; let l = looks.get(w.id); if (l?.key === key) return l; const h = w.hue, t = w.warm, s = w.seed % 1;
    const n = gas ? (t < -0.25 ? { A: hsl(0.55 + 0.10 * h, 0.62, 0.30), B: hsl(0.50 + 0.10 * h, 0.55, 0.52), D: hsl(0.62 + 0.06 * h, 0.65, 0.20), E: hsl(0.47 + 0.1 * h, 0.40, 0.78) }
      : s < 0.45 ? { A: hsl(0.055 + 0.05 * h, 0.55, 0.30), B: hsl(0.10 + 0.03 * h, 0.52, 0.62), D: hsl(0.015 + 0.03 * h, 0.62, 0.24), E: hsl(0.12, 0.45, 0.80) }
      : { A: hsl(h, 0.50, 0.24), B: hsl(h + 0.09, 0.48, 0.50), D: hsl(h - 0.12, 0.60, 0.22), E: hsl(h + 0.16, 0.42, 0.74) })
      : dry && s < 0.75 ? { A: hsl(0.030 + 0.035 * h, 0.58, 0.24), B: hsl(0.065 + 0.03 * h, 0.52, 0.46), D: hsl(0.015, 0.35, 0.11), E: hsl(0.09, 0.45, 0.30) }      // rust and ochre
      : { A: hsl(0.04 + 0.09 * h, 0.22 + 0.30 * s, 0.22), B: hsl(0.05 + 0.10 * ((h * 3) % 1), 0.18 + 0.32 * s, 0.42), D: hsl(h, 0.30 + 0.2 * s, 0.20), E: hsl(h < 0.55 ? 0.26 + 0.12 * h : h * 0.95, 0.45, 0.20) };
    if (!l) { l = { A: n.A.clone(), B: n.B.clone(), D: n.D.clone(), E: n.E.clone() }; looks.set(w.id, l); } l.key = key; l.to = n; return l;
  };
  const W = { slots, get drawn() { return slots.filter((s) => s.mesh.visible).length; } };
  // S: the state from sim.js. toWorld: the stage's matrix (positions there are the stage's)
  W.step = (S, dt, stage, eye, extras = []) => {
    q.setFromRotationMatrix(stage.matrixWorld); const at = (p, o) => o.set(p[0], p[1], p[2]).applyMatrix4(stage.matrixWorld), dir = (p, o) => o.set(p[0], p[1], p[2]).applyQuaternion(q);
    // an echo leaves copies of itself where it was a moment ago
    // one that has not decided is in all its places at once, faintly; one swallowed leaves its last light at the edge of the hole
    const all = []; for (const w of S.worlds) if (w.spread) w.spread.forEach((s, i) => { if (all.length < MAX) all.push([w, s.p, 1 - w.blur * (0.66 + 0.16 * Math.sin(S.t * 2.3 + i * 2.1))]); }); else all.push([w, w.p, 1]); for (const m of S.images) { const h = S.worlds.find((w) => w.id === m.h); if (h && all.length < MAX) { m.w.p = h.p.map((x, k) => x + m.o[k] * h.r * 2.1); m.w.slow = 0.95; all.push([m.w, m.w.p, Math.min(1, (9 - m.t) / 6) * 0.8]); } }
 for (const w of S.worlds) if (w.life === 'echo' && w.trail && !w.clash) [[26, 0.42], [58, 0.24], [100, 0.12]].forEach(([n, f]) => { const p = w.trail[w.trail.length - n]; if (p && Math.hypot(p[0] - w.p[0], p[1] - w.p[1], p[2] - w.p[2]) > w.r * 0.35 && all.length < MAX) all.push([w, p, f]); });
    for (const x of extras) if (all.length < MAX) all.push(x);
    slots.forEach((s, i) => {
      const [w, wp, fade] = all[i] || []; s.mesh.visible = !!w && !(w.shard > 0.3) && w.star !== 3; if (!w) return; const U = s.U, l = look(w); U.uFade.value = fade; at(wp, U.uC.value); s.mesh.position.set(...wp); s.mesh.updateMatrixWorld();
      const e = fade < 1 ? 0 : 1 - Math.exp(-dt * 1.2); for (const k of ['A', 'B', 'D', 'E']) l[k].lerp(l.to[k], e); U.uA.value.copy(l.A); U.uB.value.copy(l.B); U.uD.value.copy(l.D); U.uE.value.copy(l.E);
      dir(w.axis, U.uAx.value); const fresh = s.id !== w.id, ez = (k) => (fresh ? 1 : 1 - Math.exp(-dt * k)); if (fresh) { s.id = w.id; U.uX.value.set(1, 0, 0.01); } U.uX.value.addScaledVector(U.uAx.value, -U.uX.value.dot(U.uAx.value)).normalize(); Z.crossVectors(U.uX.value, U.uAx.value); dir(w.squashD, U.uSq.value); U.uSeed.value.set((w.seed * 0.731) % 7, (w.seed * 1.37) % 5, (w.seed * 0.217) % 3);
      const flat = 1 - Math.min(0.10, w.spin * w.spin * 0.05); U.uR.value = w.r * (w.shard ? 1 - Math.max(0, w.shard) * 0.6 : 1) * (w.dying && w.dying !== 'nova' ? 1 + 0.09 * smooth(0.55, 1, w.crack || 0) : 1); U.uAng.value = w.ang; U.uSpin.value = w.spin; U.uStretch.value = Math.max(0.45, w.squash + (w.gw || 0)) * (Math.abs(w.squash - 1) < 0.02 && !w.gw ? flat : 1); if (w.gw) U.uSq.value.set(0, 1, 0); else if (Math.abs(w.squash - 1) < 0.02) U.uSq.value.copy(U.uAx.value);
      w.gasness = (w.gasness ?? (isGas(w) ? 1 : 0)) + ((isGas(w) ? 1 : 0) - (w.gasness ?? (isGas(w) ? 1 : 0))) * ez(0.8); if (w.form !== undefined) w.gasness = w.want === 'rock' ? 1 - smooth(0.20, 0.42, w.form) : 1; const st = stormy(w); U.uStorm.value += (st - U.uStorm.value) * ez(0.8); U.uHeart.value = w.heart || 0; U.uGas.value = w.gasness < 0.01 ? 0 : w.gasness > 0.99 ? 1 : w.gasness;
      U.uWarm.value = w.warm; U.uWet.value = w.wet; U.uAir.value = w.r < 0.022 ? 0 : w.air; U.uMolten.value = w.molten; U.uStar.value = w.star; U.uSwell.value = w.swell; U.uCrack.value = w.dying && w.dying !== 'nova' ? w.crack || 0 : 0; U.uGlow.value = w.glow; { const f = w.flat; if (f) { dir(f.n, V); U.uFlat.value.set(V.x, V.y, V.z, Math.max(0.002, f.k)); } else U.uFlat.value.w = 0; U.uSlow.value = w.slow || 0; U.uInv.value += ((w.inv ? 1 : 0) - U.uInv.value) * ez(5); U.uOld.value = Math.min(1, Math.max(0, (w.lived || 0) - 150) / 400); U.uChill.value = w.chill || 0; } U.uRaw.value += ((w.raw || w.form !== undefined ? w.tat ?? 1 : 0) - U.uRaw.value) * ez(w.form !== undefined ? 9 : 2.5); U.uShard.value = w.shard && w.molten > 0.05 ? 1 : 0; U.uTouch.value += ((w.touched || 0) - U.uTouch.value) * ez(5);
      const g = w.star ? w.hot ?? Math.min(1.3, (w.r - R.sun) / (R.full - R.sun)) : 0; U.uHeat.value = w.star === 1 ? Math.max(0, g) * (w.lit ?? 1) : 0; if (w.star) heatColor(w.star === 2 ? 1.6 : 0.95 * g * (1 - w.swell) - (w.bang === 'shed' ? 0.95 : 0.5) * w.swell, U.uSun.value);
      let mates = 0; if (w.clash) for (const c of S.clashes) { if (mates > 2 || (c.a !== w.id && c.b !== w.id)) continue; const o = S.worlds.find((x) => x.id === (c.a === w.id ? c.b : c.a)); if (o) { at(o.p, V); U.uMate.value[mates++].set(V.x, V.y, V.z, o.r); } } for (let k = mates; k < 3; k++) U.uMate.value[k].w = 0;
      if (w.cut) { dir(w.cut.n, V); U.uCut.value.set(V.x, V.y, V.z, w.cut.k); } else U.uCut.value.w = 0; if (w.star) heatColor(0.6, U.uCore.value); else if (w.seedling) U.uCore.value.lerp(lifeC[w.seedling], 0.08); else U.uCore.value.lerp(c1.setHSL((w.hue * 0.7 + 0.02) % 1, 0.75, 0.6, THREE.LinearSRGBColorSpace), w.cut?.k > 0.9 ? 0.05 : 1);
      const grown = w.life ? Math.min(1, w.lifeT / 4) : 0; U.uAlive.value += ((w.life === 'fold' ? grown * 0.35 : grown) - U.uAlive.value) * ez(2); U.uFold.value += ((w.life === 'fold' ? grown * 0.94 : 0) - U.uFold.value) * ez(2); if (w.life) U.uLifeC.value.copy(lifeC[w.life]);
      { const s = w.life ? sortOf(w.links || 4) : 0, n = w.lv ?? 1 + (w.grown || 0), full = s ? Math.min(1, n / Math.min(5, LIVES[s].most)) : 0, dry = !isGas(w) && w.wet < 0.22, L = U.uLive.value, k = ez(0.35); L.x += ((s > 1 ? 0.25 + 0.75 * full : 0) - L.x) * k; L.y += ((s > 2 && n > 1.02 ? full : 0) - L.y) * k; L.z += ((dry ? 0.10 + 0.9 * (w.rained || 0) : 0.45 + 0.55 * full) - L.z) * k; }
      const globe = (d) => { dir(d, V); return [V.dot(U.uX.value), V.dot(U.uAx.value), V.dot(Z)]; }; if (w.shock) U.uShock.value.set(...globe(w.shock.d), w.shock.a); else U.uShock.value.w = 0;
      const F = w.feel || []; let fn = 0; if (fade === 1) for (const f of F) { if (fn > 9) break; dir(f.d, V); U.uF.value[fn++].set(V.x, V.y, V.z, f.k * (f.tip ? 1 : 0.6)); } U.uFn.value = fn;
      for (let k = 0; k < 6; k++) { const m = w.marks[k]; if (m) { U.uM.value[k].set(...globe(m.d), m.s * Math.min(1, 0.3 + m.age * 0.8)); U.uMh.value[k] = m.heat; } else U.uM.value[k].w = 0; }
      let card = w.r * (w.star ? 4.0 : 1.35 + (w.molten > 0.05 || w.dying ? 0.8 : 0)); const G = w.ring;
      if (G && G.amt > 0.01) { U.uRing.value.set(G.a, G.b, Math.min(1, G.amt * 1.5) * Math.min(1, w.r / 0.015), G.arc); dir(G.n, U.uRn.value); V.set(...(G.dir || [1, 0, 0])).applyQuaternion(q); V.addScaledVector(U.uRn.value, -V.dot(U.uRn.value)); if (V.lengthSq() < 1e-3) V.set(1, 0, 0).cross(U.uRn.value); U.uRd.value.copy(V.normalize()); c1.setHSL(((0.06 + G.hue * 0.12) % 1 + 1) % 1, 0.28, 0.58, THREE.LinearSRGBColorSpace); U.uRingC.value.set(c1.r, c1.g, c1.b, G.at); card = Math.max(card, w.r * G.b * 1.06); } else U.uRing.value.z = 0;
      if (w.cut) card = Math.max(card, w.r * (1.1 + w.cut.k * 1.0)); if (w.flat) card = Math.max(card, w.r * 2.7); U.uCard.value = card * Math.max(1, w.squash);
    });
    // what is in front of a black hole is drawn after it, what is behind before it
    const hl = (S.guests?.length ? S.worlds.concat(S.guests) : S.worlds).filter((w) => w.star === 3); if (!hl.length) for (const s of slots) s.mesh.renderOrder = 30; if (hl.length && eye) for (const s of slots) if (s.mesh.visible) { let over = false; for (const h of hl) { const a = Math.hypot(...h.p.map((x, k) => x - eye[k])), b = Math.hypot(s.mesh.position.x - eye[0], s.mesh.position.y - eye[1], s.mesh.position.z - eye[2]); if (b < a) over = true; } s.mesh.renderOrder = over ? 32 : 30; }
    const n = [0, 0]; all.forEach(([w, wp, fade], i) => { const m = slots[i]?.mesh; if (!m?.visible || fade !== 1 || w.star === 3 || w.raw || w.cut || w.flat || w.persp || w.shard > 0) return; const k = m.renderOrder > 31 ? 1 : 0, r = w.r * 0.985 * Math.min(1, w.squash); bodies[k].setMatrixAt(n[k]++, bm.makeScale(r, r, r).setPosition(wp[0], wp[1], wp[2])); }); bodies.forEach((b, k) => { b.count = n[k]; b.visible = n[k] > 0; if (n[k]) b.instanceMatrix.needsUpdate = true; });
    if (looks.size > 60) for (const id of looks.keys()) if (id > 0 && !S.worlds.some((w) => w.id === id)) looks.delete(id);
  };
  return W;
}

// pebbles and broken pieces: small lumps of rock, glowing while they are fresh
export function createRubble(parent, L, { vol }, MAX = 96) {
  const src = new THREE.IcosahedronGeometry(1, 5), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', src.attributes.position); const aP = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), aD = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); aP.setUsage(THREE.DynamicDrawUsage); aD.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aP', aP); geo.setAttribute('aD', aD); geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ uniforms: { ...L, uVol: { value: vol } }, vertexShader: /* glsl */ `precision highp sampler3D; attribute vec4 aP, aD; varying vec3 vP, vN, vO; varying vec2 vH; varying float vK, vC; uniform sampler3D uVol; uniform float uTime;
      vec3 spin(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
      void main() { vec3 n = normalize(position), s = vec3(aD.x * 0.37, aD.x * 0.71, aD.x * 0.13); vec4 e0 = textureLod(uVol, n * 0.13 + s, 0.0), e1 = textureLod(uVol, n * 0.34 + s, 0.0); float h = 0.80 + 0.45 * e0.r + 0.10 * e1.g; vC = 0.0;      // broken off: cut flat by a few planes, and the cut sides are the hot ones
        for (int i = 0; i < 6; i++) { vec3 r = fract(sin(vec3(aD.x + float(i) * 7.31, aD.x * 1.7 + float(i) * 3.17, aD.x * 2.3 + float(i) * 5.71)) * 437.58) * 2.0 - 1.0; r = normalize(r + 1e-3); float c = max(dot(n, r), 0.0), g = (0.50 + 0.22 * fract(aD.x * 1.3 + float(i) * 0.37) + 0.10 * e1.r) / max(c, 0.05); if (g < h) { h = g; vC = 1.0; } } vec3 q = n * h * vec3(1.0, 0.72 + 0.4 * fract(aD.x), 0.85), k = normalize(vec3(sin(aD.x * 9.0), cos(aD.x * 5.0), 0.4)); float a = uTime * (0.3 + fract(aD.x * 3.0)) + aD.x; q = spin(q, k, a); vO = n; vN = spin(n, k, a); vK = aD.w; vec4 w = modelMatrix * vec4(aP.xyz + q * aP.w, 1.0); vP = w.xyz; vH = aD.yz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `precision highp sampler3D; varying vec3 vP, vN, vO; varying vec2 vH; varying float vK, vC; uniform sampler3D uVol; uniform float uTime, uHere; ${LIGHTS}
      void main() { vec3 N = normalize(cross(dFdx(vP), dFdy(vP))); N = normalize(N + normalize(mat3(1.0) * vN) * 0.4); vec4 n = texture(uVol, vO * 0.5 + vH.x); vec3 alb = mix(vec3(0.26, 0.21, 0.18), vec3(0.42, 0.38, 0.34), n.r) * (0.75 + 0.5 * sin(vec3(0.0, 1.0, 2.0) + vH.x * 6.28) * 0.35); if (vH.x > 3.5) alb = mix(vec3(0.50, 0.68, 0.82), vec3(0.85, 0.93, 0.98), n.g); vec3 c = alb * (uDeepC * 0.25 * (0.6 - 0.4 * N.y) + vec3(0.05, 0.06, 0.085)) * uAmb + alb * (0.34 + 0.16 * N.y) * uHere + alb * uKey * max(dot(N, uKeyD), 0.0);
        for (int i = 0; i < ${NL}; i++) { vec3 q = uLp[i].xyz - vP; float d = dot(q, q); c += alb * uLc[i] * beam(i, -q / sqrt(d)) * max(dot(N, q / sqrt(d)), 0.0) / (0.10 + d * 1.9); }
        float m = clamp(vH.y, 0.0, 1.0); if (vK > 0.0) { vec4 z = texture(uVol, vO * 0.42 + vH.x), y = texture(uVol, vO * 1.1 + z.rgb * 0.1); float in_ = vC * (0.25 + 0.75 * smoothstep(0.70, 0.35, y.r)) + 0.8 * (1.0 - smoothstep(0.0, 0.06 + 0.12 * m, z.a)); in_ *= smoothstep(0.0, 0.5, m); c = c * (0.6 + 0.6 * y.g) * (1.0 - 0.5 * m) + mix(vec3(0.55, 0.03, 0.005), vec3(1.0, 0.40, 0.08), smoothstep(0.35, 1.1, m * in_ + (y.g - 0.5) * 0.5)) * in_ * (0.25 + 0.75 * m); m *= 0.05; } c += mix(vec3(0.9, 0.12, 0.02), vec3(1.0, 0.72, 0.35), m * m) * m * (0.35 + 1.1 * smoothstep(0.6, 0.1, n.a)); gl_FragColor = vec4(1.0 - exp(-c * 1.5), 1.0); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 28; parent.add(mesh);
  return { mesh, step(S) { let n = 0; for (const c of S.crumbs) { if (n >= MAX) break; const g = Math.min(1, c.age * 4 + 0.2); aP.array.set([c.p[0], c.p[1], c.p[2], c.r * g], n * 4); aD.array.set([c.seed, (c.hue % 1) + (c.ice > 0.5 || c.hue > 3.5 ? 4 : 0), c.heat, 0], n * 4); n++; }
    for (const w of S.worlds) { if (n >= MAX || !(w.shard > 0)) continue; const k = w.shard > 0.3 ? 1 : w.shard / 0.3; aP.array.set([w.p[0], w.p[1], w.p[2], w.r * (0.82 + 0.33 * k)], n * 4); aD.array.set([w.seed, w.hue, w.molten, 1], n * 4); n++; } geo.instanceCount = n; aP.needsUpdate = aD.needsUpdate = true; } };
}

// the shells of the stranger explosions have colours of their own: clean and pale, gold, violet
const SHELL = { shed: [[0.10, 0.46, 0.42], [0.60, 0.17, 0.12], [0.20, 0.34, 0.60]], ia: [[0.10, 0.22, 0.50], [0.24, 0.32, 0.46], [0.18, 0.26, 0.36]], kilo: [[0.72, 0.40, 0.07], [0.68, 0.14, 0.08], [0.72, 0.54, 0.22]], gamma: [[0.13, 0.11, 0.36], [0.34, 0.13, 0.08], [0.20, 0.24, 0.34]], turn: [[0.24, 0.15, 0.52], [0.10, 0.28, 0.50], [0.36, 0.30, 0.44]] };
// what a supernova throws out: a thin torn shell of gas, seen edge-bright from outside, and from within once it has gone past you
export function createShells(parent, { vol }, MAX = 2) {
  const geo = new THREE.SphereGeometry(1, 40, 24), out = [];
  for (let i = 0; i < MAX; i++) {
    const U = { uVol: { value: vol }, uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uAge: { value: 0 }, uSeed: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uD: { value: new THREE.Color() }, uK: { value: 0 }, uMid: { value: 1 } };
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'uniform vec3 uC; uniform float uR; varying vec3 vW; void main() { vW = uC + position * max(uR * 1.4, 1.8); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: /* glsl */ `precision highp sampler3D; varying vec3 vW; uniform sampler3D uVol; uniform vec3 uC, uA, uB, uD; uniform float uR, uAge, uSeed, uK, uMid;
        // one crossing of the shell: threads of gas, folded, with holes torn in it
        vec3 skin(vec3 n, float graze) { vec3 q = n * 0.42 + uSeed; vec4 a = texture(uVol, q), b = texture(uVol, n * 0.95 + a.rgb * 0.30 + uSeed * 1.7), c = texture(uVol, n * 2.4 + b.rgb * 0.22 - uSeed); float thread = pow(b.g, 3.0) * 1.1 + pow(c.g, 5.0) * 1.2, veil = smoothstep(0.40, 0.75, a.r), hole = smoothstep(0.20, 0.55, a.g * 0.6 + b.r * 0.5); vec3 col = mix(uA, uB, smoothstep(0.35, 0.65, b.r)); col = mix(col, uD, smoothstep(0.55, 0.85, c.r) * 0.7); return col * (thread * hole + veil * 0.10) * (0.32 + 1.3 * graze); }
        void main() { vec3 rd = normalize(vW - cameraPosition), oc = cameraPosition - uC; float b = dot(oc, rd), c2 = dot(oc, oc) - b * b, rr = c2 / (uR * uR); vec3 col = vec3(0.0); vec3 e = normalize(oc - rd * b); float lump = texture(uVol, e * 0.30 + uSeed).r; rr *= 0.80 + 0.55 * lump;
          if (rr < 1.0) { float h = sqrt(1.0 - rr), g = pow(1.0 - h, 1.6); for (int i = 0; i < 2; i++) { float t = -b + (i == 0 ? -1.0 : 1.0) * h * uR; if (t < 0.05) continue; vec3 p = normalize(oc + rd * t) * uR; col += skin(p / uR, g) * smoothstep(0.05, 0.7, t) * smoothstep(1.0, 0.80, rr); } }
          float core = sqrt(c2); col += (uB * 0.5 + 0.4) * (exp(-core * 5.0) * 0.8 + exp(-core * 1.6) * 0.22) * exp(-uAge * 0.55) * uMid * step(0.0, -b) * smoothstep(max(uR * 1.35, 1.7), 0.6, core); gl_FragColor = vec4((1.0 - exp(-col * 1.6)) * uK, 0.0); }` }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 26; parent.add(m); out.push({ m, U });
  }
  const hs = (h, s, l, o) => o.setHSL(((h % 1) + 1) % 1, s, l, THREE.LinearSRGBColorSpace);
  return { step(S, shell, stage) { out.forEach((o, i) => { const n = S.novas[S.novas.length - 1 - i]; o.m.visible = !!n && n.kind !== 'holes'; if (!o.m.visible) return; const U = o.U; U.uC.value.set(...n.p).applyMatrix4(stage.matrixWorld); U.uR.value = shell(n); U.uAge.value = n.t; U.uMid.value = n.kind === 'shed' ? 0.10 : 1; U.uSeed.value = (n.hue * 7.3) % 3; U.uK.value = Math.min(1, n.kind === 'shed' ? n.t / 7 : n.t * 3) * Math.min(1, Math.max(0, (24 - n.t) / 13)); const h = ((n.hue % 1) + 1) % 1; hs(0.50 + 0.16 * h, 0.75, 0.48, U.uA.value); hs(0.80 + 0.17 * h, 0.70, 0.55, U.uB.value); hs(0.015 + 0.08 * h, 0.80, 0.55, U.uD.value); const T = SHELL[n.kind]; if (T) [U.uA, U.uB, U.uD].forEach((u, k) => u.value.setRGB(...T[k])); }); } };
}

// the light that escapes from a cut world, as a thin fan standing in the air
export function createFans(parent, { vol }, MAX = 3) {
  const geo = new THREE.PlaneGeometry(2, 2), out = [], X = new THREE.Vector3(), Y = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), hue = new THREE.Color();
  for (let i = 0; i < MAX; i++) { const U = { uVol: { value: vol }, uCol: { value: new THREE.Color() }, uK: { value: 0 }, uIn: { value: 0.1 }, uMid: { value: new THREE.Vector4() }, uN: { value: new THREE.Vector4() }, uT: { value: 0 }, uSeed: { value: 0 } }, m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'varying vec2 q; varying vec3 vW; void main() { q = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp sampler3D; varying vec2 q; varying vec3 vW; uniform sampler3D uVol; uniform vec3 uCol; uniform vec4 uMid, uN; uniform float uK, uIn, uT, uSeed;
        float hid(vec3 rd, float far) { for (int i = 0; i < 2; i++) { float s = i == 0 ? -1.0 : 1.0; vec3 o = cameraPosition - uMid.xyz - uN.xyz * s * uN.w; float b = dot(o, rd), d = b * b - dot(o, o) + uMid.w * uMid.w; if (d < 0.0) continue; float t = -b - sqrt(d); if (t < far && s * dot(o + rd * t, uN.xyz) > 0.0) return 0.0; } return 1.0; }      // behind the nearer half it is hidden
        void main() { float r = length(q); if (r > 1.0) discard; vec3 z0 = vW - cameraPosition; float l0 = length(z0), vis = hid(z0 / l0, l0); if (vis < 0.5) discard; vec2 a = q / r; vec4 n = texture(uVol, vec3(a * 0.55, uT * 0.03 + uSeed)), f = texture(uVol, vec3(a * 1.7, uT * 0.05 - uSeed)); float ray = smoothstep(0.25, 0.85, n.r * 0.55 + f.g * 0.55), z = atan(a.y, a.x); vec3 c = mix(uCol, uCol * (0.55 + 0.45 * cos(z * 2.0 + uT * 0.2 + vec3(0.0, 2.1, 4.2))) * 1.3, 0.38);
        gl_FragColor = vec4((1.0 - exp(-c * (0.10 + ray * 1.1) * exp(-max(r - uIn, 0.0) * 3.4) * smoothstep(0.0, uIn * 1.1, r) * pow(1.0 - r, 1.3) * 1.1)) * uK * smoothstep(0.15, 0.6, distance(vW, cameraPosition)), 0.0); }` })); m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; m.renderOrder = 32; parent.add(m); out.push({ m, U }); }
  return { step(S, dt) { const open = S.worlds.filter((w) => w.cut && w.cut.k > 0.02).slice(0, MAX); out.forEach((o, i) => { const w = open[i]; o.m.visible = !!w; if (!w) return; N.set(...w.cut.n).normalize(); X.set(Math.abs(N.y) > 0.9 ? 1 : 0, Math.abs(N.y) > 0.9 ? 0 : 1, 0).cross(N).normalize(); Y.crossVectors(N, X); const R = w.star ? 1.5 : 0.75; M.makeBasis(X, Y, N); o.m.matrix.copy(M).scale(new THREE.Vector3(R, R, 1)).setPosition(...w.p); o.m.matrixWorldNeedsUpdate = true; o.U.uIn.value = w.r / R; o.U.uMid.value.set(w.p[0], w.p[1], w.p[2], w.r); o.U.uN.value.set(N.x, N.y, N.z, w.cut.k * 0.60 * w.r); o.U.uT.value += dt; o.U.uSeed.value = w.seed % 1; o.U.uK.value = w.cut.k * (w.star ? 1 : 0.75); if (w.star) heatColor(0.5, hue); else hue.setHSL((w.hue * 0.7 + 0.02) % 1, 0.6, 0.62, THREE.LinearSRGBColorSpace); o.U.uCol.value.copy(hue); }); } };
}
