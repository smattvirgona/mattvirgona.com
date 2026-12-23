// The sky is a liquid. Colour poured into it is carried by its own currents, and hands stir it.
// It is worked out on one flat square: straight up is the middle, the horizon is a circle, and a little
// below the horizon still fits. (A stereographic map: small shapes keep their shape, and there is no seam.)
// MilkDrop is not painted into it but seen through it: the liquid keeps how far each spot has been carried
// (z, w of the velocity), so the picture stays sharp, is dragged about by hands, and slowly flows back.
import * as THREE from 'three';

export const EDGE = 1.34;                 // how far out the square reaches; 1 is the horizon
export const skyUV = (d) => { const l = Math.hypot(...d) || 1, y = Math.max(-0.28, d[1] / l), k = 1 / (1 + y); return [0.5 + d[0] / l * k / EDGE / 2, 0.5 + d[2] / l * k / EDGE / 2]; };
export const FLUID = /* glsl */ `
  uniform sampler2D tFluid; uniform float uFluid;
  vec3 fluid(vec3 d) { float y = max(d.y, -0.28); vec2 p = d.xz / (1.0 + y); vec3 c = texture2D(tFluid, 0.5 + p / ${(EDGE * 2).toFixed(3)}).rgb; c *= c * 4.0; return c * uFluid * smoothstep(1.33, 1.10, length(p)); }
`;

export function createFluid(renderer, milk, { NV = 128, ND = 256, NO = 1024 } = {}) {
  const rt = (n, f = THREE.LinearFilter) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: f, magFilter: f, depthBuffer: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  let v0 = rt(NV), v1 = rt(NV), p0 = rt(NV), p1 = rt(NV), d0 = rt(ND), d1 = rt(ND); const div = rt(NV), out = new THREE.WebGLRenderTarget(NO, NO, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const V = 'varying vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', pass = (uniforms, body) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader: `precision highp float; varying vec2 q; ${body}`, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const NS = 6, S = Array.from({ length: NS }, () => new THREE.Vector4(0, 0, 0, 0)), SF = Array.from({ length: NS }, () => new THREE.Vector4(0, 0, 0, 0)), SC = Array.from({ length: NS }, () => new THREE.Vector4(0, 0, 0, 0));
  const px = 1 / NV, U = { tV: { value: null }, tP: { value: null }, tD: { value: null }, tX: { value: null }, dt: { value: 0.03 }, uT: { value: 0 }, uS: { value: S }, uF: { value: SF }, uC: { value: SC }, uSwell: { value: 0 }, uHue: { value: 0 }, uFade: { value: 1 }, uGain: { value: 1 }, ...milk }; for (const t of ['tMilk', 'tMilk0']) milk[t].value.wrapS = milk[t].value.wrapT = THREE.MirroredRepeatWrapping;
  const move = pass(U, `uniform sampler2D tV; uniform float dt, uT, uSwell; uniform vec4 uS[${NS}], uF[${NS}];
    void main() { vec2 v = texture2D(tV, q).xy; vec2 b = q - v * dt; v = texture2D(tV, b).xy * exp(-dt * 0.22);
      vec2 p = (q - 0.5) * 2.0; v += dt * 0.0045 * vec2(sin(p.y * 5.0 + uT * 0.11) + sin(p.y * 11.0 - p.x * 4.0 + uT * 0.07), cos(p.x * 5.5 - uT * 0.09) + sin(p.x * 9.0 + p.y * 6.0 - uT * 0.05));      // it is never quite still
      float r = length(p) + 1e-4; v += dt * uSwell * p / r * 0.10 * exp(-pow((r - 0.75 + 0.55 * fract(uT * 0.09)) * 5.0, 2.0)); v += dt * vec2(-p.y, p.x) * 0.0030;
      for (int i = 0; i < ${NS}; i++) { if (uS[i].z <= 0.0) continue; vec2 e = q - uS[i].xy; float g = exp(-dot(e, e) / (uS[i].z * uS[i].z)); v = mix(v, uF[i].xy, g * uF[i].w); v += normalize(e + 1e-5) * uF[i].z * g * dt; }
      vec2 w = (texture2D(tV, b).zw - v * dt) * exp(-dt * 0.16);
      v *= smoothstep(0.0, 0.04, q.x) * smoothstep(1.0, 0.96, q.x) * smoothstep(0.0, 0.04, q.y) * smoothstep(1.0, 0.96, q.y); gl_FragColor = vec4(clamp(v, -1.6, 1.6), w); }`);
  const diverge = pass(U, `uniform sampler2D tV; const float h = ${px}; void main() { gl_FragColor = vec4(0.5 * (texture2D(tV, q + vec2(h, 0.0)).x - texture2D(tV, q - vec2(h, 0.0)).x + texture2D(tV, q + vec2(0.0, h)).y - texture2D(tV, q - vec2(0.0, h)).y), 0.0, 0.0, 1.0); }`);
  const press = pass(U, `uniform sampler2D tP, tX; const float h = ${px}; void main() { gl_FragColor = vec4((texture2D(tP, q + vec2(h, 0.0)).x + texture2D(tP, q - vec2(h, 0.0)).x + texture2D(tP, q + vec2(0.0, h)).x + texture2D(tP, q - vec2(0.0, h)).x - texture2D(tX, q).x) * 0.25, 0.0, 0.0, 1.0); }`);
  const settle = pass(U, `uniform sampler2D tV, tP; const float h = ${px}; void main() { vec2 v = texture2D(tV, q).xy - 0.5 * vec2(texture2D(tP, q + vec2(h, 0.0)).x - texture2D(tP, q - vec2(h, 0.0)).x, texture2D(tP, q + vec2(0.0, h)).x - texture2D(tP, q - vec2(0.0, h)).x); gl_FragColor = vec4(v, texture2D(tV, q).zw); }`);
  const dye = pass(U, `uniform sampler2D tV, tD; uniform float dt, uFade; uniform vec4 uS[${NS}], uC[${NS}];
    void main() { vec2 v = texture2D(tV, q).xy, b = q - v * dt; vec3 c = texture2D(tD, b).rgb * exp(-dt * 0.055 * uFade);
      for (int i = 0; i < ${NS}; i++) { if (uC[i].w <= 0.0) continue; vec2 e = q - uS[i].xy; c = mix(c, uC[i].rgb, uC[i].w * exp(-dot(e, e) / (uS[i].z * uS[i].z))); }
      gl_FragColor = vec4(min(c, vec3(3.0)), 1.0); }`);
  const show = pass(U, `uniform sampler2D tV, tD, tMilk, tMilk0; uniform float uMilk, uMilkMix, uT, uGain;
    void main() { vec4 v = texture2D(tV, q); vec2 m = (q + v.zw - 0.5) * 2.0; float a = uT * 0.004; m = mat2(cos(a), sin(a), -sin(a), cos(a)) * m + 0.5; vec3 k = mix(texture2D(tMilk0, m).rgb, texture2D(tMilk, m).rgb, uMilkMix); k = (k * k * 1.7 + k * 0.14) * uGain; k /= 1.0 + dot(k, vec3(0.33)) * 1.4 + max(k.r, max(k.g, k.b)) * 0.7; vec3 c = texture2D(tD, q).rgb; float over = clamp(dot(c, vec3(0.6)), 0.0, 0.85);
      gl_FragColor = vec4(sqrt(clamp(k * uMilk * (1.0 - over) + c, 0.0, 4.0) * 0.25) , 1.0); }`);      // kept as a square root, so the dark end stays smooth
  const F = { U: { tFluid: { value: out.texture }, uFluid: { value: 1 } } }; let owed = 0; const hands = [null, null], queue = [];
  // colour (and a push) dropped into the sky in a direction. size: 0.03 small … 0.3 a third of it
  F.pour = (dir, color, { size = 0.08, amount = 0.6, push = 0 } = {}) => { if (queue.length < 24) queue.push({ uv: skyUV(dir), c: color.clone(), size, amount, push }); };
  // a hand: direction from the eye, and whether it is there. what it does is worked out from how it moves
  F.hand = (i, dir, reach = 1) => { const uv = dir && skyUV(dir), h = hands[i]; if (!uv) { hands[i] = null; return; } if (!h) hands[i] = { uv, was: uv.slice(), reach, v: [0, 0] }; else { h.uv = uv; h.reach = reach; } };
  F.step = (dt, { swell = 0, gain = 1, fade = 1 } = {}) => {
    owed += dt; if (owed < 0.026) return; const h = Math.min(0.05, owed); owed = 0; U.dt.value = h; U.uT.value += h; U.uSwell.value = swell; U.uGain.value = gain; U.uFade.value = fade; let n = 0;
    for (const s of S) s.z = 0; for (const c of SC) c.w = 0; for (const f of SF) f.set(0, 0, 0, 0);
    for (const k of hands) if (k) { const vx = (k.uv[0] - k.was[0]) / h, vy = (k.uv[1] - k.was[1]) / h; k.v[0] += (vx - k.v[0]) * 0.5; k.v[1] += (vy - k.v[1]) * 0.5; k.was = k.uv.slice(); const s = Math.hypot(...k.v); if (s > 0.03 && s < 6) { S[n].set(k.uv[0], k.uv[1], 0.075, 0); SF[n].set(k.v[0] * 0.9, k.v[1] * 0.9, 0, Math.min(0.85, s * 1.6) * k.reach); n++; } }
    while (n < NS && queue.length) { const k = queue.shift(); S[n].set(k.uv[0], k.uv[1], k.size, 0); SF[n].set(0, 0, k.push, 0); SC[n].set(k.c.r, k.c.g, k.c.b, k.amount); n++; }
    const was = renderer.getRenderTarget(), xr = renderer.xr.enabled; renderer.xr.enabled = false; const go = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(scene, cam); };
    U.tV.value = v0.texture; go(move, v1); [v0, v1] = [v1, v0]; U.tV.value = v0.texture; go(diverge, div); U.tX.value = div.texture; for (let i = 0; i < 5; i++) { U.tP.value = p0.texture; go(press, p1); [p0, p1] = [p1, p0]; } U.tP.value = p0.texture; go(settle, v1); [v0, v1] = [v1, v0]; U.tV.value = v0.texture; U.tD.value = d0.texture; go(dye, d1); [d0, d1] = [d1, d0]; U.tD.value = d0.texture; go(show, out);
    renderer.setRenderTarget(was); renderer.xr.enabled = xr;
  };
  return F;
}

// the sky you see: the liquid, and a few stars behind it. Sized so the lake covers its lower half
// what is seen in a direction, sky above and dark water below, for things that bend light
export const seeSky = (sky, fluid, deep) => ({ uniforms: { ...fluid.U, uDeepC: deep }, glsl: `${FLUID} uniform vec3 uDeepC;
  vec3 sky(vec3 d) { vec3 u = vec3(d.x, abs(d.y), d.z); vec2 q = vec2(atan(u.x, u.z) / 6.2831853 + 0.5, asin(clamp(u.y, -1.0, 1.0)) / 3.14159265 + 0.5); vec3 c = mix(textureLod(uSkyA, q, 0.0).rgb, textureLod(uSkyB, q, 0.0).rgb, uSkyMix), k = fluid(u); c = c * 0.45 + k * (0.62 + 1.6 * dot(c, vec3(0.5))); float g = smoothstep(0.02, -0.45, d.y); return mix(c, c * 0.28 + uDeepC * 0.25, g); }` });

export function createDome(scene, sky, fluid) {
  const U = { uSkyA: sky.uSkyA, uSkyB: sky.uSkyB, uSkyMix: sky.uSkyMix, uSpace: sky.uSpace, uDim: sky.uDim, uFlash: sky.uFlash, ...fluid.U };
  const m = new THREE.Mesh(new THREE.SphereGeometry(70, 40, 28), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: U,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform sampler2D uSkyA, uSkyB; uniform float uSkyMix, uSpace, uDim, uFlash; ${FLUID}
      void main() { vec3 d = normalize(vD); if (uSpace > 0.995 && d.y < -0.035) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } vec3 c = vec3(0.0); if (uSpace > 0.01) { vec2 q = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5); c = mix(textureLod(uSkyA, q, 0.0).rgb, textureLod(uSkyB, q, 0.0).rgb, uSkyMix); vec3 k = fluid(d); float gas = dot(c, vec3(0.5)); c = c * 0.45 + k * (0.62 + 1.6 * gas); c *= 1.0 + uFlash * 2.0; } gl_FragColor = vec4(c * uSpace, max(uSpace, uDim)); }` }));
  m.frustumCulled = false; m.renderOrder = 0; scene.add(m); return m;
}
