// Hands: the standard WebXR hand model (hands/*.glb, MIT) bent by the tracked joints,
// in a few looks. 'real' cuts a hand-shaped hole so the headset's cameras show your own. The novelty hands
// (monkey, skeleton and so on) are in handskins.js.
import { createSkins, NOVELTY } from './handskins.js?v=2';
const PLAIN = ['stars', 'glass', 'outline', 'real'];
export const HAND_STYLES = [...PLAIN, ...NOVELTY];
// what can be chosen where: your own hands only show where the cameras do
export const LOOKS = { room: ['real', 'stars', 'glass', 'outline', ...NOVELTY], space: ['stars', 'glass', 'outline', ...NOVELTY] };

export function createHands(ctx) {
  const THREE = ctx.THREE;
  const TIPS = ['thumb-tip', 'index-finger-tip', 'middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip'];
  // how much fuller than the measured hand it is drawn, so it covers your own
  const FULLER = 1.12;
  const NEXT = {};       // the joint after each joint, for measuring bone lengths
  for (const f of ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) {
    const c = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].filter((j) => f !== 'thumb' || j !== 'phalanx-intermediate').map((j) => `${f}-${j}`);
    for (let i = 0; i < c.length - 1; i++) NEXT[c[i]] = c[i + 1];
  }
  const hands = { left: null, right: null };
  const api = { style: 'stars', ready: false, hands };

  const vertexShader = /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    attribute vec3 aTip; attribute float aWrist;
    varying vec3 vN; varying vec3 vW; varying vec3 vTip; varying float vWrist; varying vec3 vP;
    uniform float uGrow;
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      vec3 transformed = position + normal * uGrow;
      #include <skinning_vertex>
      vec4 wp = modelMatrix * vec4(transformed, 1.0);
      vN = normalize(mat3(modelMatrix) * objectNormal);
      vW = wp.xyz; vTip = aTip; vWrist = aWrist; vP = position;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`;
  const fragHead = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vTip; varying float vWrist; varying vec3 vP;
    uniform float uTime; uniform vec3 uTint;
    ${ctx.glslMdSky}
    float hh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float hn(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }
    float cuff() { return 1.0 - smoothstep(-0.012, 0.016, vWrist); }   // melts away at the wrist
  `;
  const FRAG = {
    glass: /* glsl */ `
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float fr = pow(1.0 - abs(dot(n, v)), 2.2);
        vec3 r = refract(-v, n, 0.72);
        vec3 col = mdSky(normalize(vec3(r.x, abs(r.y) * 0.8 + 0.2, r.z))) * 0.75;
        col += mdSky(reflect(-v, n)) * (0.25 + fr) + mix(vec3(0.75, 0.88, 1.0), uTint, 0.4) * fr * 0.7;
        col += vec3(0.7) * pow(clamp(dot(n, normalize(v + vec3(0.25, 0.9, 0.35))), 0.0, 1.0), 50.0);
        gl_FragColor = vec4(seaFog(col, vW), (0.62 + 0.36 * fr) * cuff());
      }`,
    stars: /* glsl */ `
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float fr = pow(1.0 - abs(dot(n, v)), 2.0);
        float neb = hn(vP * 38.0 + uTime * 0.05) * 0.6 + hn(vP * 90.0 - uTime * 0.04) * 0.4;
        vec3 col = mix(vec3(0.012, 0.014, 0.05), vec3(0.16, 0.07, 0.34), smoothstep(0.35, 0.75, neb));
        col += mdSky(normalize(vec3(n.x, abs(n.y) + 0.2, n.z))) * smoothstep(0.5, 0.8, neb) * 0.35;
        for (int k = 0; k < 2; k++) {
          vec3 g = vP * (k == 0 ? 330.0 : 620.0); vec3 c = floor(g); float s = hh(c + 7.0);
          float d = length(fract(g) - 0.5 - 0.25 * (vec3(hh(c), hh(c + 3.0), hh(c + 5.0)) - 0.5));
          col += (s > 0.80 ? 1.0 : 0.0) * smoothstep(0.32, 0.04, d) * (0.6 + 0.4 * sin(uTime * 2.0 + s * 90.0)) * vec3(0.95, 0.95, 1.0);
        }
        col += mix(vec3(0.45, 0.6, 1.0), uTint, 0.35) * fr * 0.85;
        gl_FragColor = vec4(seaFog(col, vW), 0.96 * cuff());
      }`,
    outline: /* glsl */ `
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float rim = pow(1.0 - abs(dot(n, v)), 2.4);
        vec3 col = mix(vec3(0.55, 0.58, 0.64), mix(vec3(0.95, 0.97, 1.0), uTint, 0.3), smoothstep(0.05, 0.55, rim));
        gl_FragColor = vec4(seaFog(col, vW), clamp(0.10 + rim * 0.9, 0.0, 0.92) * cuff());
      }`,
    // the hole: whatever was drawn here goes, and the camera picture shows (soft at the rim)
    real: /* glsl */ `
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(0.0, 0.18, abs(dot(n, v))) * cuff());
      }`,
  };
  const uniforms = Object.assign({
    uTime: ctx.uTime, uTint: { value: new THREE.Color(0.9, 0.93, 1) },
  }, ctx.skyUniforms);
  const mats = {};
  for (const k of PLAIN) {
    mats[k] = new THREE.ShaderMaterial({
      uniforms: Object.assign({ uGrow: { value: k === 'real' ? 0.0025 : 0 } }, uniforms),
      vertexShader, fragmentShader: fragHead + FRAG[k], transparent: true, depthWrite: false,
    });
    if (k === 'real') Object.assign(mats[k], {
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
  }
  // depth first, so only the outermost surface draws and things behind a hand stay behind it
  const depthMat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uGrow: { value: 0 } }, uniforms), vertexShader, colorWrite: false, transparent: true,      // drawn in turn, after the sky and water, so those show through glass
    fragmentShader: 'varying float vWrist; void main() { if (vWrist > 0.0) discard; gl_FragColor = vec4(0.0); }',
  });

  function build(gltf, mat = null, parent = ctx.parent) {
    const obj = gltf.scene;
    let mesh = null;
    const bones = {};
    obj.updateMatrixWorld(true);
    obj.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
    for (const b of mesh.skeleton.bones) bones[b.name] = b;
    // where each vertex sits relative to its fingertip and the wrist, at rest
    const geo = mesh.geometry, pos = geo.attributes.position, n = pos.count;
    const inv = {};
    mesh.skeleton.bones.forEach((b, i) => { inv[b.name] = mesh.skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix); });
    const tip = new Float32Array(n * 3), wr = new Float32Array(n);
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      for (const t of TIPS) {
        q.copy(p.fromBufferAttribute(pos, i)).applyMatrix4(inv[t]);
        const d = q.lengthSq();
        if (d < best) { best = d; q.toArray(tip, i * 3); }
      }
      wr[i] = q.fromBufferAttribute(pos, i).applyMatrix4(inv.wrist).z;
    }
    geo.setAttribute('aTip', new THREE.BufferAttribute(tip, 3));
    geo.setAttribute('aWrist', new THREE.BufferAttribute(wr, 1));
    mesh.material = mat || mats[api.style] || mats.stars;
    mesh.frustumCulled = false;
    mesh.renderOrder = 14;
    const depth = new THREE.SkinnedMesh(geo, depthMat);
    depth.bind(mesh.skeleton, mesh.bindMatrix);
    depth.frustumCulled = false;
    depth.renderOrder = 13;
    mesh.parent.add(depth);
    const group = new THREE.Group();
    group.add(obj);
    group.visible = false;
    parent.add(group);
    if (!mat) ctx.reflect(group);
    // the model's own thickness at each joint, to compare with yours
    const thick = {}, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    mesh.skeleton.bones.forEach((b, bi) => {
      const rs = [];
      for (let i = 0; i < n; i++) {
        let top = 0;
        for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, top)) top = k;
        if (si.getComponent(i, top) !== bi) continue;
        q.fromBufferAttribute(pos, i).applyMatrix4(inv[b.name]);
        if (Math.abs(q.z) < 0.008) rs.push(Math.hypot(q.x, q.y));
      }
      rs.sort((x, y) => x - y);
      thick[b.name] = rs.length > 3 ? rs[rs.length >> 1] : null;
    });
    const rest = {};
    for (const k in bones) rest[k] = { p: bones[k].position.clone(), q: bones[k].quaternion.clone() };
    const span = {};
    for (const k in NEXT) span[k] = rest[k].p.distanceTo(rest[NEXT[k]].p);
    return { group, mesh, depth, bones, rest, thick, span, inv, skins: {}, wide: {}, long: {}, all: 1, seen: 0 };
  }
  const skins = createSkins({ uniforms: Object.assign({ uPulse: ctx.uPulse || { value: 0 } }, uniforms, ctx.lightUniforms), light: ctx.glslLight });
  function dress(side) {
    const h = hands[side], s = api.style; if (!h) return;
    const odd = NOVELTY.includes(s); if (odd && !h.skins[s]) h.group.add(h.skins[s] = skins(s, h, side));
    for (const k in h.skins) h.skins[k].visible = k === s;
    h.mesh.visible = h.depth.visible = !odd; if (!odd) h.mesh.material = mats[s];
  }
  api.setStyle = (s) => { if (!HAND_STYLES.includes(s)) return; api.style = s; dress('left'); dress('right'); };
  api.nextStyle = () => { api.setStyle(HAND_STYLES[(HAND_STYLES.indexOf(api.style) + 1) % HAND_STYLES.length]); return api.style; };
  // chosen before going in, for both places. your own hands can only be for the room
  api.choose = (k) => { for (const place of ['room', 'space']) if (LOOKS[place].includes(k)) try { localStorage.setItem(`airpinchers.hands.${place}`, k); } catch { /* private window */ } api.setStyle(k); };
  // the look chosen for this place ('room' or 'space'), remembered; next: move on to the one after it
  api.wear = (place, next = false) => {
    const list = LOOKS[place], key = `airpinchers.hands.${place}`; let k = null; try { k = localStorage.getItem(key); } catch { /* private window */ }
    if (!list.includes(k)) k = list[0];
    if (next) { k = list[(list.indexOf(api.style) + 1) % list.length]; try { localStorage.setItem(key, k); } catch { /* private window */ } }
    api.setStyle(k); return k;
  };
  // pos/quat: joint name → where the headset sees it. Returns false if the model can't be shown.
  // rad: joint name → its measured radius. The model takes on your proportions over a second or so:
  // each finger as long and as thick as yours is.
  function fit(h, pos, rad) {
    const e = h.seen < 20 ? 0.3 : 0.03;
    h.seen++;
    let sum = 0, cnt = 0;
    for (const k in h.bones) {
      if (h.span[k]) {
        const l = clamp(pos[k].distanceTo(pos[NEXT[k]]) / h.span[k], 0.7, 1.5);
        h.long[k] = (h.long[k] ?? l) + (l - (h.long[k] ?? l)) * e;
        sum += h.long[k]; cnt++;
      }
    }
    h.all += (sum / cnt - h.all) * e;            // the size of the whole hand
    for (const k in h.bones) {
      const finger = !/wrist|metacarpal/.test(k);
      const w = finger && h.thick[k] && rad && rad[k] ? clamp(rad[k] / h.thick[k], h.all * 0.88, h.all * 1.35) : h.all;
      h.wide[k] = (h.wide[k] ?? w) + (w - (h.wide[k] ?? w)) * e;
      const s = h.wide[k] * FULLER;
      // a slimmer palm, except on the hole your own hand shows through, which has to cover it
      const slim = api.style !== 'real' && /wrist|metacarpal/.test(k), thumb = k.startsWith('thumb');
      h.bones[k].scale.set(s * (slim ? (thumb ? 0.93 : 0.89) : 1), s * (slim ? (thumb ? 0.88 : 0.80) : 1), (h.long[k] ?? h.all) * (NEXT[k] ? 1.02 : FULLER));
    }
  }
  const clamp = THREE.MathUtils.clamp;
  api.pose = (side, pos, quat, rad = null) => {
    const h = hands[side];
    if (!h) return false;
    for (const k in h.bones) {
      const b = h.bones[k];
      if (!pos[k] || !quat[k]) { h.group.visible = false; return false; }
      b.position.copy(pos[k]);
      b.quaternion.copy(quat[k]);
    }
    fit(h, pos, rad);
    h.group.visible = true;
    return true;
  };
  api.hide = (side) => { if (hands[side]) hands[side].group.visible = false; };
  api.size = (side) => (hands[side] ? +hands[side].all.toFixed(3) : null);
  // A second pair, made of light, that can be posed by hand: the guide shows gestures with it.
  // pose: { at, fwd, up, pinch 0..1 }: `at` is where the palm is, or, pinching, where finger and thumb meet
  api.ghosts = (parent) => Promise.all(['left', 'right'].map((side) => ctx.loader.loadAsync(`./hands/${side}.glb`).then((g) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, uniforms, { uGrow: { value: 0.001 }, uFadeAll: { value: 1 } }), vertexShader, transparent: true, depthWrite: false,
      fragmentShader: fragHead + /* glsl */ `
        uniform float uFadeAll;
        void main() {
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
          float rim = pow(1.0 - abs(dot(n, v)), 1.7);
          vec3 col = mix(vec3(0.16, 0.34, 0.62), vec3(0.72, 0.92, 1.0), smoothstep(0.02, 0.6, rim));
          gl_FragColor = vec4(col, clamp(0.34 + rim * 0.75, 0.0, 0.96) * cuff() * uFadeAll);
        }`,
    });
    const h = build(g, mat, parent);
    const chains = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'].map((f) => { const c = []; let k = `${f}-metacarpal`; while (k) { c.push(k); k = NEXT[k]; } return c; });
    const OPEN = [[0.05, 0.10], [0.06, 0.10, 0.06], [0.06, 0.12, 0.08], [0.09, 0.14, 0.09], [0.12, 0.17, 0.10]];
    const PINCH = [[0.35, 0.45], [0.75, 0.75, 0.35], [0.60, 0.60, 0.30], [0.50, 0.50, 0.30], [0.40, 0.45, 0.25]];
    const FIST = [[0.62, 0.95], [1.25, 1.55, 0.85], [1.35, 1.60, 0.95], [1.35, 1.60, 0.95], [1.30, 1.55, 0.95]];
    const M = {}, one = new THREE.Vector3(1, 1, 1), o = new THREE.Vector3(), ax = new THREE.Vector3(), q = new THREE.Quaternion();
    const r1 = new THREE.Matrix4(), r2 = new THREE.Matrix4(), r3 = new THREE.Matrix4(), root = new THREE.Matrix4();
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), grip = new THREE.Vector3(), tmp = new THREE.Vector3();
    for (const k in h.rest) M[k] = new THREE.Matrix4();
    h.show = (p, alpha) => {
      h.group.visible = alpha > 0.01;
      if (!h.group.visible) return;
      mat.uniforms.uFadeAll.value = alpha;
      for (const k in h.rest) M[k].compose(h.rest[k].p, h.rest[k].q, one);
      chains.forEach((c, fi) => { for (let k = 0; k < c.length - 2 + (fi ? 0 : 0); k++) {
        const thumb = fi ? 0 : (p.fist || 0) * (p.thumb || 0) * [-0.30, -0.85][k];          // the thumb straightens along the finger
        const ang = OPEN[fi][k] + (PINCH[fi][k] - OPEN[fi][k]) * p.pinch + (FIST[fi][k] - OPEN[fi][k]) * (p.fist || 0) + thumb, piv = M[c[k + 1]];
        if (!ang) continue;
        o.setFromMatrixPosition(piv); ax.set(1, 0, 0).applyQuaternion(q.setFromRotationMatrix(piv));
        r1.makeTranslation(o.x, o.y, o.z).multiply(r2.makeRotationAxis(ax, -ang)).multiply(r3.makeTranslation(-o.x, -o.y, -o.z));
        for (let j = k + 1; j < c.length; j++) M[c[j]].premultiply(r1);
      } });
      Z.copy(p.fwd).normalize().negate(); Y.copy(p.up).addScaledVector(Z, -p.up.dot(Z)).normalize(); X.crossVectors(Y, Z);
      root.makeBasis(X, Y, Z).multiply(r1.copy(M.wrist).invert());
      grip.setFromMatrixPosition(M['thumb-tip']).add(tmp.setFromMatrixPosition(M['index-finger-tip'])).multiplyScalar(0.5);
      tmp.setFromMatrixPosition(M['middle-finger-metacarpal']).lerp(o.setFromMatrixPosition(M['middle-finger-phalanx-proximal']), 0.5);
      grip.lerp(tmp, 1 - p.pinch).applyMatrix4(root);
      root.premultiply(r1.makeTranslation(p.at.x - grip.x, p.at.y - grip.y, p.at.z - grip.z));
      for (const k in h.bones) { r1.multiplyMatrices(root, M[k]); h.bones[k].position.setFromMatrixPosition(r1); h.bones[k].quaternion.setFromRotationMatrix(r1); }
      // the curls alone leave finger and thumb a little apart: the last joints of each are brought together
      if (p.pinch > 0.4) {
        const T = h.bones['thumb-tip'].position, I = h.bones['index-finger-tip'].position, gap = T.distanceTo(I), near = Math.max(0, gap - 0.013) / 2 / (gap || 1) * THREE.MathUtils.smoothstep(p.pinch, 0.4, 1); tmp.subVectors(I, T).multiplyScalar(near);
        for (const [k, w] of [['thumb-tip', 1], ['thumb-phalanx-distal', 0.62], ['thumb-phalanx-proximal', 0.18], ['index-finger-tip', -1], ['index-finger-phalanx-distal', -0.66], ['index-finger-phalanx-intermediate', -0.28]]) h.bones[k].position.addScaledVector(tmp, w);
      }
    };
    return h;
  }))).then(([left, right]) => ({ left, right }));
  api.tint = (c) => uniforms.uTint.value.copy(c);
  api.load = Promise.all(['left', 'right'].map((side) => ctx.loader.loadAsync(`./hands/${side}.glb`).then((g) => { hands[side] = build(g); dress(side); })))
    .then(() => { api.ready = true; }, (e) => { console.warn('hand model not loaded, using the simple hands', e); });
  return api;
}
