// Gas that is not a world yet. It is nothing like a ball: a torn cloud drawn out between your hands, with the mist of the
// hands running into it. Only as it is held does it come together, the arms draw in, and what is inside begins to show.
import * as THREE from 'three';
import { LIGHTS, NL } from './worlds.js?v=23';
const MAX = 3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

export function createGas(parent, L, { vol }) {
  const quad = new THREE.PlaneGeometry(2, 2), V = new THREE.Vector3(), slots = [];
  for (let i = 0; i < MAX; i++) {
    const U = { ...L, uVol: { value: vol }, uP: { value: new THREE.Vector3() }, uE1: { value: new THREE.Vector3() }, uE2: { value: new THREE.Vector3() }, uR: { value: 0.05 }, uThin: { value: 0.01 }, uSize: { value: 0.2 }, uK: { value: 0 }, uCome: { value: 0 }, uHeart: { value: 0 }, uSeed: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uMist: { value: new THREE.Color() }, uArm: { value: 0 } };
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform vec3 uP; uniform float uSize; varying vec3 vW; void main() { vec3 f = normalize(cameraPosition - uP), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r); vW = uP + (r * position.x + u * position.y) * uSize; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: /* glsl */ `precision highp float; precision highp sampler3D; varying vec3 vW; uniform sampler3D uVol; uniform vec3 uP, uE1, uE2, uA, uB, uMist; uniform float uR, uThin, uK, uCome, uHeart, uSeed, uTime, uHere, uArm; ${LIGHTS}
        void main() {
          // where this line of sight comes nearest to the line from hand to hand
          vec3 ro = cameraPosition, rd = normalize(vW - ro), ax = uE2 - uE1, w0 = ro - uE1; float c = max(dot(ax, ax), 1e-5), len = sqrt(c), b = dot(rd, ax), d = dot(rd, w0), e = dot(ax, w0), s = clamp((e - b * d) / max(c - b * b, 1e-5), 0.0, 1.0); vec3 q = uE1 + ax * s; float t = dot(q - ro, rd); if (t < 0.03) discard;
          float mid = clamp(dot(uP - uE1, ax) / c, 0.0, 1.0), away = (s - mid) * len, fat = exp(-away * away / (uR * uR * 1.25)), T = mix(uThin, uR * 1.45, fat), far = length(ro + rd * t - q); if (far > T * 1.9) discard;
          float reach = sqrt(max(3.6 * T * T - far * far, 0.0)), a = 0.0; vec3 col = vec3(0.0), lit = vec3(0.15, 0.16, 0.20) + uHere * 0.42;
          vec3 at = ro + rd * t; for (int i = 0; i < ${NL}; i++) { vec3 l = uLp[i].xyz - at; float dd = dot(l, l); lit += uLc[i] * beam(i, -l / sqrt(dd)) / (0.12 + dd * 1.8) * (0.30 + 0.7 * pow(max(dot(rd, l / sqrt(dd)), 0.0), 3.0)); }
          lit = min(lit, vec3(1.15)); float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - 0.5;
          for (int i = 0; i < 10; i++) {
            vec3 p = at + rd * reach * ((float(i) + 0.5 + jit * 0.5) / 5.0 - 1.0), g = (p - uP) / uR; float s1 = clamp(dot(p - uE1, ax) / c, 0.0, 1.0), k = length(p - uE1 - ax * s1) / T;
            float sw = uTime * 0.22 + uCome * 5.0 * exp(-dot(g, g) * 0.5); g.xz = mat2(cos(sw), -sin(sw), sin(sw), cos(sw)) * g.xz;      // it turns, faster toward the middle the more it comes together
            vec4 n = texture(uVol, g * 0.20 + uSeed - vec3(0.0, uTime * 0.012, 0.0)), f = texture(uVol, g * 0.62 + n.rgb * 0.35 + uSeed * 1.7 + vec3(uTime * 0.02, 0.0, 0.0));
            float dens = smoothstep(0.05, 0.75, 1.02 - k * 0.86 + (n.r - 0.5) * 2.3 + (f.g - 0.5) * 1.25 - 0.22 * (1.0 - uCome)) * smoothstep(1.85, 1.15, k); if (dens < 0.004) continue;
            float hand = uArm * smoothstep(0.20, 0.95, abs((s1 - mid) * len) / max(len * 0.5, 0.02)); vec3 own = mix(uA, uB, smoothstep(0.35, 0.65, f.r)) * 1.7 + 0.05; vec3 cc = mix(own, uMist * 0.9 + 0.08, hand) * (0.45 + 1.0 * f.g) * lit * 2.3;
            cc += vec3(1.0, 0.48, 0.16) * uHeart * 1.5 * exp(-dot(p - uP, p - uP) / (uR * uR * 0.30)); float o = dens * (0.20 + 0.12 * uHere) * mix(1.0, 0.62, 1.0 - fat); col += (1.0 - a) * o * cc; a += (1.0 - a) * o; }
          a *= uK * smoothstep(0.12, 0.34, t); if (a < 0.003) discard; gl_FragColor = vec4((1.0 - exp(-col * 1.6)) * uK * smoothstep(0.12, 0.34, t), a); }` }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 31.5; parent.add(m); slots.push({ m, U, id: 0, e1: new THREE.Vector3(), e2: new THREE.Vector3(), arm: 0, k: 0 });
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), X = new THREE.Vector3();
  return { slots, step(S, dt, stage, hands, mist, skins) {
    const raws = S.worlds.filter((w) => !w.star && !w.gone && !w.sunk && (w.raw || (w.form !== undefined && (w.tat ?? 0) > 0.02))).slice(0, MAX);
    for (const s of slots) if (!raws.some((w) => w.id === s.id)) { s.k = 0; s.id = 0; s.m.visible = false; }
    for (const w of raws) {
      let s = slots.find((x) => x.id === w.id); const fresh = !s; if (!s) { s = slots.find((x) => !x.id); if (!s) continue; s.id = w.id; s.k = 0; s.arm = 0; }
      const f = w.form ?? 0, come = smooth(0.03, 0.42, f), two = w.held.length > 1 || w.cradled, one = !two && w.held[0], q = 0.35 + w.seed + S.t * 0.10, ez = 1 - Math.exp(-dt * 9); P.set(...w.p); X.set(Math.cos(q), 0.35 * Math.sin(q * 0.7), Math.sin(q)).normalize();
      A.copy(P).addScaledVector(X, -w.r * 0.95 * (1 - 0.6 * come)); B.copy(P).addScaledVector(X, w.r * 0.95 * (1 - 0.6 * come)); const l = hands.left, r = hands.right, end = (h) => (w.cradled ? h.p : h.pinchAt);
      if (two && l && r) { A.lerp(V.set(...end(l)), 1 - come); B.lerp(V.set(...end(r)), 1 - come); } else if (one && hands[one]) A.lerp(V.set(...hands[one].pinchAt), 1 - come);
      s.arm += ((two || one ? 1 - come : 0) - s.arm) * (1 - Math.exp(-dt * 4)); if (fresh) { s.e1.copy(A); s.e2.copy(B); } else { s.e1.lerp(A, ez); s.e2.lerp(B, ez); }
      const tat = w.raw || w.form !== undefined ? w.tat ?? 1 : 0; s.k += (tat - s.k) * (1 - Math.exp(-dt * 5)); const U = s.U, skin = skins.find((x) => x.id === w.id && x.mesh.visible);
      U.uP.value.copy(P).applyMatrix4(stage.matrixWorld); U.uE1.value.copy(s.e1).applyMatrix4(stage.matrixWorld); U.uE2.value.copy(s.e2).applyMatrix4(stage.matrixWorld); U.uR.value = w.r * (1 - 0.12 * come); U.uThin.value = Math.max(0.011, w.r * (0.55 - 0.40 * s.arm)); U.uSize.value = Math.max(s.e1.distanceTo(P), s.e2.distanceTo(P)) + w.r * 2.7; U.uK.value = s.k; U.uCome.value = come; U.uHeart.value = w.heart || 0; U.uSeed.value = (w.seed * 0.37) % 1; U.uArm.value = s.arm; U.uMist.value.copy(mist); if (skin) { U.uA.value.copy(skin.U.uB.value); U.uB.value.copy(skin.U.uE.value); } s.m.visible = s.k > 0.01;
    }
  } };
}
