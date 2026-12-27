// Gas that is not a world yet. It is nothing like a ball: a torn cloud between your hands that turns, churns and breathes,
// is stirred when the hands move and drawn out when they part. Only as it is held does it come together, and what is
// inside begins to show. Nothing runs from the hands into it: the user did not like that (27 Dec 2026).
import * as THREE from 'three';
import { LIGHTS, NL } from './worlds.js?v=27';
const MAX = 3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

export function createGas(parent, L, { vol }) {
  const quad = new THREE.PlaneGeometry(2, 2), V = new THREE.Vector3(), slots = [], steps = { value: 12 };      // steps: fewer when the headset is struggling
  for (let i = 0; i < MAX; i++) {
    const U = { ...L, uVol: { value: vol }, uP: { value: new THREE.Vector3() }, uAx: { value: new THREE.Vector3(1, 0, 0) }, uLong: { value: 1 }, uStir: { value: 0 }, uSpin: { value: 0 }, uTwist: { value: 0 }, uSteps: steps, uFlow: { value: 0 }, uR: { value: 0.05 }, uSize: { value: 0.2 }, uK: { value: 0 }, uCome: { value: 0 }, uHeart: { value: 0 }, uSeed: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } };
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform vec3 uP; uniform float uSize; varying vec3 vW; void main() { vec3 f = normalize(cameraPosition - uP), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r); vW = uP + (r * position.x + u * position.y) * uSize; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: /* glsl */ `precision highp float; precision highp sampler3D; varying vec3 vW; uniform sampler3D uVol; uniform vec3 uP, uAx, uA, uB; uniform float uR, uK, uCome, uHeart, uSeed, uTime, uHere, uLong, uStir, uSpin, uFlow, uTwist; uniform int uSteps; ${LIGHTS}
        mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
        void main() {
          vec3 ro = cameraPosition, rd = normalize(vW - ro); float t = dot(uP - ro, rd), far = length(ro + rd * t - uP), big = uR * 1.30, edge = big * 1.8 * max(1.0, uLong); if (far > edge || t < 0.03) discard;
          float reach = sqrt(edge * edge - far * far), a = 0.0; vec3 col = vec3(0.0), lit = vec3(0.16, 0.17, 0.21) + uHere * 0.42, at = ro + rd * t;
          for (int i = 0; i < ${NL}; i++) { vec3 l = uLp[i].xyz - at; float dd = dot(l, l); lit += uLc[i] * beam(i, -l / sqrt(dd)) / (0.12 + dd * 1.8) * (0.30 + 0.7 * pow(max(dot(rd, l / sqrt(dd)), 0.0), 3.0)); }
          lit = min(lit, vec3(1.15)); vec2 px = floor(gl_FragCoord.xy); float jit = (fract(sin(dot(px, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.45;
          for (int i = 0; i < 12; i++) { if (i >= uSteps || a > 0.97) break;
            vec3 g = (ro + rd * (t + reach * ((float(i) + 0.5 + jit * 0.8) / (float(uSteps) * 0.5) - 1.0)) - uP) / uR; g += uAx * dot(g, uAx) * (1.0 / uLong - 1.0); float r0 = length(g);      // drawn out between the hands
            g.xz = rot(uSpin + uTwist / (0.55 + r0)) * g.xz; g.xy = rot(0.35 * sin(uFlow * 0.7 + r0 * 1.6)) * g.xy;      // all of it turns; the middle is wound up against the rim and lets go again, never so far that it becomes rings
            vec3 q = g * 0.20 + uSeed; vec4 w0 = texture(uVol, q * 1.3 + vec3(uFlow * 0.045, -uFlow * 0.060, uFlow * 0.030)); q += (w0.rgb - 0.5) * (0.16 + 0.22 * uStir);      // currents that fold it over
            vec4 n = texture(uVol, q + vec3(0.0, -uFlow * 0.030, uFlow * 0.022)); float base = 1.10 - r0 / 1.30 * (0.96 + 0.10 * sin(uFlow * 1.1)) + (n.r - 0.5) * (2.5 + 0.6 * uStir) - 0.10; if (base < -1.45) continue;      // nothing here, whatever the finer threads say
            vec4 f = texture(uVol, q * 3.2 + n.gbr * 0.44 + vec3(uFlow * 0.075, uFlow * 0.040, 0.0)), h = texture(uVol, q * 7.6 + f.rgb * 0.36 - vec3(0.0, uFlow * 0.13, uFlow * 0.05)); float wisp = 1.0 - abs(h.r * 2.0 - 1.0);
            float dens = smoothstep(0.02, 0.80, 1.10 - r0 / 1.30 * (0.96 + 0.10 * sin(uFlow * 1.1)) + (n.r - 0.5) * (2.5 + 0.6 * uStir) + (f.g - 0.5) * (1.75 + 0.5 * uStir) + (wisp - 0.62) * 0.90 - 0.10 * (1.0 - uCome)) * smoothstep(1.80, 1.10, r0 / 1.30); if (dens < 0.004) continue;
            vec3 own = mix(uA, uB, smoothstep(0.36, 0.62, f.r)) * 1.75 + 0.05, cc = own * (0.16 + 1.10 * f.g * f.g + 0.75 * wisp * wisp) * (1.0 - 0.68 * smoothstep(0.50, 0.76, h.b)) * lit * 2.5;
            cc += own * 1.3 * smoothstep(0.64, 0.86, n.b + 0.22 * uStir) * (0.35 + 0.65 * wisp);      // now and then a fold of it lights up from within
            cc += vec3(1.0, 0.48, 0.16) * uHeart * 1.6 * exp(-r0 * r0 / 0.32); float o = dens * (0.20 + 0.12 * uHere) * 12.0 / float(uSteps); col += (1.0 - a) * o * cc; a += (1.0 - a) * o; }
          float e = uK * smoothstep(0.12, 0.34, t); a *= e; if (a < 0.003) discard; gl_FragColor = vec4((1.0 - exp(-col * 1.6)) * e, a); }` }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 31.5; parent.add(m); slots.push({ m, U, id: 0, ax: new THREE.Vector3(1, 0, 0), long: 1, stir: 0, k: 0, spin: 0, flow: 0, was: null });
  }
  // the grains in it: dust that glints, going round with the gas, thrown about when it is stirred, and drawn in with it
  const EACH = 110, N = MAX * EACH, qg = new THREE.InstancedBufferGeometry(); qg.setAttribute('position', quad.attributes.position); qg.index = quad.index; const aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), aC = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); for (const a of [aP, aC]) a.setUsage(THREE.DynamicDrawUsage); qg.setAttribute('aP', aP); qg.setAttribute('aC', aC); qg.instanceCount = 0;
  const specks = new THREE.Mesh(qg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 aP, aC; varying vec2 q; varying vec4 vC; void main() { q = position.xy; vC = aC; vec3 w = (modelMatrix * vec4(aP.xyz, 1.0)).xyz, f = normalize(cameraPosition - w), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r); vC.a *= smoothstep(0.14, 0.30, distance(w, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * vec4(w + (r * q.x + u * q.y) * aP.w * 2.4, 1.0); }',
    fragmentShader: 'varying vec2 q; varying vec4 vC; void main() { float d = length(q); if (d > 1.0) discard; float c = smoothstep(0.42, 0.20, d), a = (c + exp(-d * d * 7.0) * 0.30) * vC.a; gl_FragColor = vec4(vC.rgb * a, a * (0.35 + 0.65 * c)); }' }));
  specks.frustumCulled = false; specks.renderOrder = 31.6; parent.add(specks); const grain = Array.from({ length: EACH }, (_, i) => { const y = 1 - (i + 0.5) / EACH * 2, a = i * 2.39996; return { x: Math.cos(a) * Math.sqrt(1 - y * y), y, z: Math.sin(a) * Math.sqrt(1 - y * y), d: 0.22 + 0.95 * ((i * 0.618) % 1) ** 0.7, s: 0.00045 + 0.0011 * ((i * 0.377) % 1) ** 3, w: 0.5 + ((i * 0.731) % 1), ph: (i * 1.93) % 6.28, go: (i * 0.271) % 1, warm: (i * 0.457) % 1 }; });

  // two worlds become one: a ball of fire closes round both, and when it thins out in tatters there is one world in it
  const FIRES = 3, fires = Array.from({ length: FIRES }, () => {
    const U = { ...L, uVol: { value: vol }, uP: { value: new THREE.Vector3() }, uR: { value: 0.1 }, uK: { value: 0 }, uAge: { value: 0 }, uHeat: { value: 1 }, uSeed: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uStarry: { value: 0 } };
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform vec3 uP; uniform float uR; varying vec3 vW; void main() { vec3 d = cameraPosition - uP; float l = length(d), near = min(uR * 1.5, l * 0.6); vec3 f = d / l, r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r); vW = uP + f * near + (r * position.x + u * position.y) * uR * 2.0; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: /* glsl */ `precision highp float; precision highp sampler3D; varying vec3 vW; uniform sampler3D uVol; uniform vec3 uP, uA, uB; uniform float uR, uK, uAge, uHeat, uSeed, uTime, uHere, uStarry; ${LIGHTS}
        void main() {
          vec3 ro = cameraPosition, rd = normalize(vW - ro), oc = ro - uP; float t = -dot(oc, rd), far = length(oc + rd * t), RR = uR * 1.75; if (far > RR || t < 0.03) discard;
          float reach = sqrt(RR * RR - far * far), a = 0.0, jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5; vec3 col = vec3(0.0);
          for (int i = 0; i < 9; i++) {
            vec3 p = ro + rd * (t + reach * ((float(i) + 0.5 + jit * 0.5) / 4.5 - 1.0)), g = (p - uP) / uR; float k = length(g); vec3 q = g * (0.62 - 0.16 * uAge) + uSeed; q.y -= uTime * 0.10; vec4 n = texture(uVol, q * 0.42), f = texture(uVol, q * 1.25 + n.rgb * 0.45);
            float dens = smoothstep(0.0, 0.45, 1.22 - k + (n.r - 0.5) * (0.9 + 1.3 * uAge) + (f.g - 0.5) * (0.5 + 1.1 * uAge) - 1.15 * uAge) * smoothstep(1.72, 1.25, k); if (dens < 0.004) continue;
            float T = uHeat * (1.25 - 0.55 * k + (f.r - 0.45) * 1.5 + (n.g - 0.5) * 0.6); vec3 fire = vec3(1.0, 0.16, 0.03) * smoothstep(0.05, 0.45, T) * 0.9 + vec3(1.0, 0.55, 0.14) * smoothstep(0.35, 0.85, T) * 1.3 + vec3(1.0, 0.92, 0.72) * smoothstep(0.80, 1.45, T) * (1.2 + uStarry);
            vec3 dust = mix(uA, uB, smoothstep(0.40, 0.60, f.b)) * (0.16 + 0.34 * uHere) + vec3(0.035, 0.028, 0.024); float o = dens * 0.52; col += (1.0 - a) * o * (dust + fire); a += (1.0 - a) * o; }
          float e = uK * smoothstep(0.10, 0.32, t); a *= e; if (a < 0.003) discard; gl_FragColor = vec4((1.0 - exp(-col * 1.5)) * e, a); }` }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 31.8; parent.add(m); return { m, U, t: -1, id: 0, p: [0, 0, 0], r: 0.1, sec: 1 };
  });
  const A = new THREE.Vector3(), P = new THREE.Vector3();
  const hs = (h, sat, l, o) => o.setHSL(((h % 1) + 1) % 1, sat, l, THREE.LinearSRGBColorSpace);
  const burst = (e) => { const f = fires.reduce((a, b) => (b.t < 0 || (a.t >= 0 && b.t > a.t) ? b : a)); Object.assign(f, { t: 0, id: e.id, p: e.p.slice(), r: e.r * ({ gas: 0.70, stars: 0.62 }[e.kind] || 0.92), sec: e.sec || 1, kind: e.kind }); hs(e.hue, 0.45, 0.45, f.U.uA.value); hs(e.hue2, 0.45, 0.45, f.U.uB.value); f.U.uSeed.value = Math.random(); f.U.uStarry.value = e.kind === 'stars' ? 1 : 0; };
  function burning(S, dt, stage) {
    for (const f of fires) { if (f.t < 0) { f.m.visible = false; continue; } f.t += dt; const w = S.worlds.find((x) => x.id === f.id && !x.gone), u = f.t / f.sec; if (w && f.kind !== 'fed') f.p = f.p.map((x, j) => x + (w.p[j] - x) * (1 - Math.exp(-dt * (u > 0.8 ? 6 : 1.5))));
      const age = Math.max(0, f.t - f.sec * 1.15) / 3.4; if (age >= 1) { f.t = -1; f.m.visible = false; continue; } f.U.uP.value.set(...f.p).applyMatrix4(stage.matrixWorld); f.U.uR.value = f.r * (0.92 + 0.38 * smooth(0, 1, u) + 0.55 * Math.sqrt(age)); f.U.uK.value = smooth(0, 0.78, u) * (1 - smooth(0.55, 1, age)); f.U.uAge.value = age; f.U.uHeat.value = 0.55 + 0.55 * smooth(0.1, 1, u) - 1.15 * smooth(0, 0.75, age); f.m.visible = true; }
  }
  return { slots, fires, burst, steps, step(S, dt, stage, hands, skins, time = 0) {
    burning(S, dt, stage); let n = 0; const put = (s, U, w, come) => { const c1 = U.uA.value, c2 = U.uB.value, near = 1.30 - 0.66 * come, X = s.ax; for (const g of grain) { if (n >= N) return;
      const roam = 0.10 + 0.22 * s.stir, d = g.d * (1 + roam * Math.sin(s.flow * (0.9 + g.w) + g.ph)), turn = g.ph + s.spin * (0.8 + 0.5 * g.w) + s.twist / (0.55 + d), c = Math.cos(turn), q = Math.sin(turn), R = w.r * d * near; let x = (g.x * c - g.z * q) * R, y = (g.y * 0.92 + roam * 0.8 * Math.sin(s.flow * 1.3 * g.w + g.ph * 2)) * R, z = (g.x * q + g.z * c) * R; const e = (x * X.x + y * X.y + z * X.z) * (s.long - 1);
      const m = g.warm > 0.55 ? c1 : c2, l = g.warm > 0.8 ? 0.9 : 0.35, a = s.k * (0.30 + 0.70 * Math.abs(Math.sin(time * g.w * 1.6 + g.ph))); aP.array.set([x + X.x * e + w.p[0], y + X.y * e + w.p[1], z + X.z * e + w.p[2], g.s * (0.8 + 0.4 * w.r / 0.07)], n * 4); aC.array.set([m.r * (1 - l) + l, m.g * (1 - l) + l * 0.88, m.b * (1 - l) + l * 0.72, Math.min(1, a * 1.1)], n * 4); n++; } };
    const raws = S.worlds.filter((w) => !w.star && !w.gone && !w.sunk && (w.raw || (w.form !== undefined && (w.tat ?? 0) > 0.02))).slice(0, MAX);
    for (const s of slots) if (s.id && !raws.some((w) => w.id === s.id)) { s.k -= dt * 1.6; s.U.uK.value = Math.max(0, s.k); if (s.k <= 0) { s.k = 0; s.id = 0; s.m.visible = false; } }      // what was gas and is not any more fades
    for (const w of raws) {
      let s = slots.find((x) => x.id === w.id); if (!s) { s = slots.find((x) => !x.id); if (!s) continue; Object.assign(s, { id: w.id, k: 0, long: 1, stir: 0.6, spin: w.seed % 6.28, flow: (w.seed * 3) % 50, twist: 0, was: null }); }
      const f = w.form ?? 0, come = smooth(0.03, 0.42, f), two = w.held.length > 1 || w.cradled, l = hands.left, r = hands.right, end = (h) => (w.cradled ? h.hub || h.p : h.pinchAt); P.set(...w.p);
      // how it is handled: which way the hands lie from each other and how far, and how much they move
      let long = 1.12, move = Math.hypot(...(s.was ? w.p.map((x, i) => (x - s.was[i]) / Math.max(dt, 1e-3)) : [0, 0, 0])); if (two && l && r) { V.set(...end(r)).sub(A.set(...end(l))); const span = V.length(); if (span > 0.03) s.ax.lerp(V.divideScalar(span), 1 - Math.exp(-dt * 6)).normalize(); long = clamp(0.74 + span / (w.r * 6.4), 1, 1.42); move += (Math.hypot(...l.v) + Math.hypot(...r.v)) * 0.5; } else for (const h of [l, r]) if (h && Math.hypot(...h.p.map((x, i) => x - w.p[i])) < w.r + 0.16) move += Math.hypot(...h.v);      // a hand that goes through it stirs it too
      s.was = w.p.slice(); long = 1 + (long - 1) * (1 - come); s.long += (long - s.long) * (1 - Math.exp(-dt * 5)); const st = Math.min(1, move * 2.2); s.stir += (st - s.stir) * (1 - Math.exp(-dt * (st > s.stir ? 6 : 0.9))); s.flow += dt * (1.0 + 2.2 * s.stir + 1.2 * come); s.spin += dt * (0.42 + 1.5 * s.stir + 1.5 * come); s.twist = 0.55 * Math.sin(s.flow * 0.55) + 0.9 * s.stir + 0.9 * come;
      const tat = w.raw || w.form !== undefined ? w.tat ?? 1 : 0; s.k += (tat - s.k) * (1 - Math.exp(-dt * 5)); const U = s.U, skin = skins.find((x) => x.id === w.id && x.mesh.visible);
      U.uP.value.copy(P).applyMatrix4(stage.matrixWorld); U.uAx.value.copy(s.ax); U.uLong.value = s.long; U.uStir.value = s.stir; U.uSpin.value = s.spin % 6.283185; U.uTwist.value = s.twist; U.uFlow.value = s.flow; U.uR.value = w.r * (1 - 0.12 * come); U.uSize.value = w.r * 2.75 * Math.max(1, s.long); U.uK.value = s.k; U.uCome.value = come; U.uHeart.value = w.heart || 0; U.uSeed.value = (w.seed * 0.37) % 1; if (skin) { U.uA.value.copy(skin.U.uB.value); U.uB.value.copy(skin.U.uE.value); } s.m.visible = s.k > 0.01; put(s, U, w, come);
    }
    qg.instanceCount = n; specks.visible = n > 0; if (n) { aP.needsUpdate = aC.needsUpdate = true; }
  } };
}
