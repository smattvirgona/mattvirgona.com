// The black hole. Light really is bent here: the paths of light round a (non-spinning) black hole
// are worked out once into a small table, so each pixel only looks up where its ray meets the disc
// of glowing gas. That gives the far side of the disc arching over the top, the thin bright ring
// and the dark middle, right for each eye and from any side, at the cost of a few texture reads.
import * as THREE from 'three';

export const RS = 0.0385;            // its radius in metres; the dark middle looks 2.6 times that
const BC = 2.598, BMAX = 15, TURN = Math.PI * 3;

function lightTable(W = 320, H = 256) {
  const d = new Float32Array(W * H * 4), acc = (u) => -u + 1.5 * u * u;
  for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / W * 2 - 1, b = Math.max(0.03, x < 0 ? BC - BC * x * x : BC + (BMAX - BC) * x * x);
    let u = 0, v = 1 / b, done = 0, out = TURN; const n = 10, h = TURN / H / n;
    for (let j = 0; j < H; j++) {
      d[(j * W + i) * 4] = done === 1 ? 1.2 : done === 2 ? 0 : u;
      for (let k = 0; k < n && !done; k++) {
        const a1 = acc(u), v2 = v + a1 * h / 2, a2 = acc(u + v * h / 2), v3 = v + a2 * h / 2, a3 = acc(u + v2 * h / 2), v4 = v + a3 * h, a4 = acc(u + v3 * h);
        u += h / 6 * (v + 2 * v2 + 2 * v3 + v4); v += h / 6 * (a1 + 2 * a2 + 2 * a3 + a4);
        if (u >= 1.2) done = 1; else if (u <= 0 && (j || k)) { done = 2; out = (j + (k + 1) / n) * TURN / H; }
      }
    }
    for (let j = 0; j < H; j++) { d[(j * W + i) * 4 + 1] = done === 2 ? out / TURN : 1; d[(j * W + i) * 4 + 2] = done === 1 ? 1 : 0; }
  }
  const half = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) half[i] = THREE.DataUtils.toHalfFloat(d[i]);
  const t = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// four layers of soft noise that repeat without a seam
export function noiseTexture(N = 256) {
  const data = new Uint8Array(N * N * 4);
  for (let c = 0; c < 4; c++) {
    const f = new Float32Array(N * N); let amp = 1, lo = 1e9, hi = -1e9;
    for (let g = 4 + c; g <= 128; g *= 2) {
      const v = new Float32Array(g * g).map(() => Math.random());
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x / N * g, fy = y / N * g, x0 = Math.floor(fx), y0 = Math.floor(fy), q = (t) => t * t * t * (t * (t * 6 - 15) + 10), u = q(fx - x0), w = q(fy - y0);
        const a = v[y0 % g * g + x0 % g], b = v[y0 % g * g + (x0 + 1) % g], e = v[(y0 + 1) % g * g + x0 % g], h = v[(y0 + 1) % g * g + (x0 + 1) % g];
        f[y * N + x] += amp * (a + (b - a) * u + (e - a) * w + (a - b - e + h) * u * w);
      }
      amp *= 0.55;
    }
    for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < N * N; i++) data[i * 4 + c] = 255 * (f[i] - lo) / (hi - lo);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

let table = null;
export function createHole({ noise, sky, scale = 1, bare = false, see = null }) {      // see: { uniforms, glsl } another sky to bend, as `vec3 sky(vec3 d)`
       // bare: the sky behind it is somebody else's job (light.js), so that what is behind it can be seen
  table ??= lightTable();
  const U = {
    uTab: { value: table }, uNoise: { value: noise }, uTime: { value: 0 }, uSpin: { value: 1 }, uHeat: { value: 0.6 }, uOut: { value: 9 }, uIn: { value: 3 }, uRs: { value: RS * scale },
    uKick: { value: 0 }, uFlash: { value: 0 }, uGas: { value: 1 }, uFade: { value: 1 }, uHot: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uCool: { value: new THREE.Color() },
    uTilt: { value: new THREE.Vector3(0, 1, 0) }, uSize: { value: 0.60 * scale }, uMark: { value: 0 }, uSkyMix: sky.uSkyMix, uSkyA: sky.uSkyA, uSkyB: sky.uSkyB, uSpace: bare ? { value: 0 } : sky.uSpace,
  };
  if (see) Object.assign(U, see.uniforms);
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      uniform float uSize; varying vec3 vW; varying vec3 vC;
      void main() {
        vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, f = normalize(cameraPosition - c);
        vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
        vC = c; vW = c + (r * position.x + u * position.y) * uSize;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec3 vC;
      uniform sampler2D uTab, uNoise, uSkyA, uSkyB;
      uniform float uTime, uSpin, uHeat, uOut, uIn, uRs, uKick, uFlash, uFade, uMark, uSkyMix, uSpace, uGas;
      uniform vec3 uHot, uMid, uCool, uTilt;
      const float PI = 3.14159265;
      ${see ? see.glsl : `vec3 sky(vec3 d) { vec2 q = vec2(atan(d.x, d.z) / (2.0 * PI) + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
        return mix(textureLod(uSkyA, q, 0.0).rgb, textureLod(uSkyB, q, 0.0).rgb, uSkyMix); }`}
      vec4 gas(float r, vec3 p, vec3 X, vec3 Z, vec3 toEye) {
        float t = (r - uIn) / (uOut - uIn);
        if (t <= 0.0 || t >= 1.0) return vec4(0.0);
        float az = atan(dot(p, X), dot(p, Z)), w = 2.4 * pow(3.0 / r, 1.5);
        // the gas nearer in goes round faster; two copies fade in and out so it never winds up tight
        float a = fract(uTime * 0.11), b = fract(uTime * 0.11 + 0.5), lr = log(r);
        vec2 qa = vec2((az - w * a * 7.0) / (2.0 * PI) * 2.0 + lr * 0.35, lr * 1.55), qb = vec2((az - w * b * 7.0) / (2.0 * PI) * 2.0 + lr * 0.35 + 0.37, lr * 1.55 + 0.21);
        float lod = max(0.0, log2(256.0 * 1.4 * fwidth(lr)));                  // worked out by hand: the angle jumps where it wraps
        vec4 na = textureLod(uNoise, qa, lod), nb = textureLod(uNoise, qb, lod), fa = textureLod(uNoise, qa * vec2(2.0, 3.0), lod + 1.2), fb = textureLod(uNoise, qb * vec2(2.0, 3.0), lod + 1.2);
        float k = abs(a * 2.0 - 1.0), n = mix(na.r * 0.62 + fa.g * 0.38, nb.r * 0.62 + fb.g * 0.38, k);
        n = smoothstep(0.26, 0.80, n);
        float body = smoothstep(0.0, 0.07, t) * pow(1.0 - t, 1.35);
        float ring = exp(-pow((t - 0.045) * 26.0, 2.0));                    // the bright inner lip
        float dens = (body * (0.18 + 1.05 * n * n) + ring * 0.30) * uGas;      // with nothing falling in there is no disc
        // the side coming toward you is brighter, the side going away dimmer
        vec3 go = normalize(cross(uTilt, p));
        float g = 1.0 / (1.0 - 0.42 * sqrt(3.0 / r) * dot(go, toEye)), boost = g * g * sqrt(g);
        vec3 col = mix(uCool, uMid, smoothstep(0.75, 0.25, t + (0.5 - n) * 0.25));
        col = mix(col, uHot, smoothstep(0.30, 0.0, t) * 0.85);
        // a wave of light runs outward from each beat
        float wave = exp(-pow((t - (1.0 - uKick) * 1.1) * 7.0, 2.0)) * uKick;
        float lum = dens * boost * (0.55 + 1.35 * uHeat) * (1.0 + wave * 1.6 + uFlash * 3.0);
        return vec4(col * lum, clamp(dens * 1.25, 0.0, 0.94));
      }
      void main() {
        vec3 d = normalize(vW - cameraPosition), C = (cameraPosition - vC) / uRs;
        vec3 bv = C - dot(C, d) * d; float b = length(bv);
        if (b > 14.9) discard;
        vec3 e1 = -d, e2 = bv / max(b, 1e-4);
        float x = b < 2.598 ? 0.5 - 0.5 * sqrt((2.598 - b) / 2.598) : 0.5 + 0.5 * sqrt((b - 2.598) / 12.402);
        float n1 = dot(e1, uTilt), n2 = dot(e2, uTilt);
        float ph = atan(-n1, n2); if (ph < 0.0) ph += PI;
        vec3 X = normalize(cross(uTilt, vec3(0.0, 0.0, 1.0))), Z = cross(X, uTilt);
        vec4 acc = vec4(0.0);
        for (int k = 0; k < 3; k++) {
          float a = ph + float(k) * PI;
          float u = texture2D(uTab, vec2(x, a / (3.0 * PI))).r;
          if (u > 0.05 && u < 0.5) {
            vec3 p = cos(a) * e1 + sin(a) * e2;
            vec4 c = gas(1.0 / u, p, X, Z, e1) * (k == 2 ? 0.8 : 1.0);
            acc += (1.0 - acc.a) * c;
          }
        }
        vec4 fate = texture2D(uTab, vec2(x, 0.5));
        float dark = smoothstep(2.63, 2.57, b);
        // light that just grazes it and goes round more than once: the thin ring
        float thin = exp(-pow((b - 2.625) * 15.0, 2.0)) * (0.55 + 0.9 * uHeat) * (0.22 + 0.78 * uGas);
        vec3 ringc = mix(uMid, uHot, 0.7) * thin * (0.8 + 0.6 * uKick);
        vec4 bg = vec4(0.0, 0.0, 0.0, dark);
        if (uSpace > 0.01 && dark < 0.99) {                                 // the sky behind it, bent
          float o = fate.g * 3.0 * PI, show = ${see ? 'smoothstep(9.5, 4.0, b)' : 'smoothstep(14.0, 8.0, b)'} * uSpace * (1.0 - dark);
          bg = vec4(sky(cos(o) * e1 + sin(o) * e2) * show, max(dark, show));
        }
        acc += (1.0 - acc.a) * bg;
        acc.rgb += ringc * (1.0 - acc.a * 0.6 * (1.0 - dark));
        float halo = exp(-max(b - 2.6, 0.0) * 0.55) * (1.0 - dark);
        acc.rgb += mix(uCool, uMid, 0.5) * uGas * halo * (0.05 + 0.10 * uHeat + 0.16 * uKick + uFlash * 0.9);
        // how far along: a fine line of light round the rim of the disc
        if (uMark > 0.001) {
          float u = texture2D(uTab, vec2(x, ph / (3.0 * PI))).r, r = u > 0.03 ? 1.0 / u : 99.0;
          vec3 p = cos(ph) * e1 + sin(ph) * e2; float az = fract(atan(dot(p, X), dot(p, Z)) / (2.0 * PI) + 0.5);
          float w = fwidth(r) * 1.8 + 0.03;
          acc.rgb += uHot * smoothstep(w, 0.0, abs(r - 12.4)) * (0.10 + 0.75 * step(az, uMark)) * (1.0 - acc.a * 0.7) * step(r, 13.5);
        }
        float edge = smoothstep(14.9, 12.6, b);
        gl_FragColor = acc * edge * uFade;
        gl_FragColor.rgb = 1.0 - exp(-gl_FragColor.rgb * 1.35);
      }`,
  });
  mat.extensions = { derivatives: true };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.frustumCulled = false; mesh.renderOrder = 10;
  return { mesh, U, colors(p) { U.uHot.value.copy(p.hot); U.uMid.value.copy(p.mid); U.uCool.value.copy(p.cool); } };
}
