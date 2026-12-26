// The sky as it is from inside: the dark grows from the hole, and what is left of the light is a circle that closes, with
// starlight smeared round its rim. Slow, no shaking, nothing that flickers: the rushing world outside is not shown.
// In your own room the dark never closes quite, so that you still see where you stand.
import * as THREE from 'three';
export function createFallView(scene) {
  const U = { uH: { value: new THREE.Vector3(0, 0, -1) }, uC: { value: new THREE.Vector3(0, 0.5, -0.86) }, uK: { value: 0 }, uLean: { value: 0 }, uMost: { value: 1 }, uTime: { value: 0 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(2, 40, 28), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 uH, uC; uniform float uK, uLean, uMost, uTime;
      void main() {
        vec3 d = normalize(vD), c = normalize(uC); float a = acos(clamp(dot(d, normalize(uH)), -1.0, 1.0)), b = acos(clamp(dot(d, c), -1.0, 1.0));
        vec3 X = normalize(cross(c, vec3(0.0, 1.0, 0.0))), Y = cross(X, c); float w = atan(dot(d, Y), dot(d, X));
        float cone = 1.5 * uLean, dark = uLean > 0.004 ? smoothstep(cone + 0.30, cone - 0.05, a) * smoothstep(0.0, 0.12, uLean) : 0.0;      // round the hole, as you lean in
        float R = mix(3.5, 0.17, sqrt(clamp(uK, 0.0, 1.0))); dark = max(dark, smoothstep(R - 0.06, R + 0.16, b) * step(0.001, uK));
        // light that has gone round: a fine ring, a fainter one inside it, and starlight smeared into long arcs between them
        float x = (b - R) / 0.05, lit = smoothstep(0.10, 0.75, uK), T = uTime * 0.12;
        float way = 0.62 + 0.38 * sin(w + T * 1.3), way2 = 0.55 + 0.45 * sin(w * 2.0 - T + 2.0);
        float arcs = 0.0; for (int i = 0; i < 5; i++) { float q = float(i), at = -0.5 - q * 0.62; arcs += exp(-pow((x - at) * 9.0, 2.0)) * pow(0.5 + 0.5 * sin(w * (1.0 + mod(q, 3.0)) + q * 2.4 + T * (1.0 + 0.4 * q)), 5.0) * (0.75 - 0.11 * q); }
        vec3 col = (vec3(0.80, 0.88, 1.0) * exp(-pow(x * 5.0, 2.0)) * way * 0.95 + vec3(0.45, 0.60, 1.0) * exp(-pow((x - 0.55) * 7.0, 2.0)) * way2 * 0.35 + vec3(0.55, 0.70, 1.0) * arcs + vec3(0.35, 0.48, 0.95) * exp(-abs(x) * 1.1) * 0.13) * lit;
        float inn = smoothstep(R + 0.01, R - 0.05, b), shut = smoothstep(0.72, 1.0, uK); col += inn * shut * (vec3(0.30, 0.42, 0.85) * 0.10 + vec3(0.85, 0.92, 1.0) * (exp(-b * b * 2600.0) * 0.8 + exp(-b * b * 160.0) * 0.16));      // the whole sky, gathered in one small place
        float cover = max(dark, inn * shut) * uMost; gl_FragColor = vec4((1.0 - exp(-col * 1.3)) * max(cover, lit), cover); }` }));
  m.frustumCulled = false; m.renderOrder = 95; m.visible = false; scene.add(m);
  return { mesh: m, step(F, dt, eye, turn, here) { m.visible = F.k > 0.001 || F.lean > 0.004; if (!m.visible) return; m.position.copy(eye); U.uTime.value += dt; U.uK.value = F.k; U.uLean.value = F.lean; U.uH.value.set(...F.dir).transformDirection(turn); U.uC.value.set(...F.up).transformDirection(turn); U.uMost.value = 1 - 0.09 * here; } };
}

// the iris that closes and opens when you put your head into a wormhole, and the faint rim you look through while it is there
export function createIris(scene) {
  const U = { uD: { value: new THREE.Vector3(0, 0, -1) }, uK: { value: 0 }, uOn: { value: 0 }, uMost: { value: 1 }, uTint: { value: new THREE.Color(0.6, 0.8, 1) }, uTime: { value: 0 } }, want = new THREE.Vector3();
  const m = new THREE.Mesh(new THREE.SphereGeometry(1.9, 32, 24), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uD, uTint; uniform float uK, uOn, uMost, uTime;
      void main() { vec3 d = normalize(vD), c = normalize(uD); float b = acos(clamp(dot(d, c), -1.0, 1.0)); vec3 X = normalize(cross(c, vec3(0.0, 1.0, 0.0))), Y = cross(X, c); float w = atan(dot(d, Y), dot(d, X));
        float R = mix(mix(3.4, 1.02, uOn), 0.0, smoothstep(0.0, 1.0, uK)) + 0.03 * sin(w * 3.0 + uTime * 0.3) * uOn, dark = smoothstep(R - 0.05, R + 0.30, b) * max(uK, 0.72 * uOn), rim = exp(-pow((b - R) * 9.0, 2.0)) * max(uOn * 0.8, uK);
        float a = max(dark, smoothstep(0.85, 1.0, uK)) * uMost; gl_FragColor = vec4(uTint * rim * (0.30 + 0.12 * sin(w * 2.0 - uTime * 0.4)) * (1.0 - smoothstep(0.8, 1.0, uK)), a); }` }));
  m.frustumCulled = false; m.renderOrder = 94; m.visible = false; scene.add(m); let on = 0;
  return { mesh: m, U, step(P, dt, eye, look, tint, here) { if (P.k >= 1 || !P.on) on = P.on ? 1 : 0; m.visible = P.k > 0.001 || on > 0; want.copy(look); U.uD.value.lerp(want, 1 - Math.exp(-dt * 5)); if (!m.visible) { U.uD.value.copy(want); return; } m.position.copy(eye); U.uTime.value += dt; U.uK.value = P.k; U.uOn.value = on; U.uMost.value = 1 - 0.09 * here; if (tint) U.uTint.value.copy(tint); } };
}
