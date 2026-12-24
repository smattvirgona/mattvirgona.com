import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHands } from '../hands.js?v=13';
import { createMusic } from '../play/music.js?v=7';
import { createGestures } from '../play/gestures.js?v=3';
import { noiseTexture, createHole, RS } from '../play/hole.js?v=4';
import { createLumps, createSky } from '../play/light.js?v=5';
import { createWorld, isGas, isStar } from './sim.js?v=7';
import { createWorlds, createRubble, createShells, createFans, space3D, heatColor, LIFE, NL } from './worlds.js?v=7';
import { createSparks } from './sparks.js?v=1';
import { createSea, NB } from './sea.js?v=7';
import { createRoom, NO } from './room.js?v=7';
import { createFluid, createDome, seeSky } from './fluid.js?v=3';
import { createClouds } from './clouds.js?v=6';
import { createBeads } from './beads.js?v=5';
import { createShelf } from './shelf.js?v=6';
import { createOddLook } from './oddlook.js?v=4';
import { createMilk } from './milk.js?v=3';

const Q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), clamp = THREE.MathUtils.clamp, C = (h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace), rnd = (a = 1, b = 0) => b + (a - b) * Math.random();
THREE.ColorManagement.enabled = false;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); renderer.setClearColor(0x000000, 0); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), stage = new THREE.Group(); scene.add(stage);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.03, 200); const home = () => { camera.position.set(0, 1.35, 0.55); camera.lookAt(0, 0.92, -0.75); }; home();
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---- what every material shares: the time, the beat, and up to four lights ------------------------
const uTime = { value: 0 }, uKick = { value: 0 }, L = { uTime, uKick, uLp: { value: Array.from({ length: NL }, () => new THREE.Vector4()) }, uLc: { value: Array.from({ length: NL }, () => new THREE.Color(0, 0, 0)) }, uLs: { value: Array.from({ length: NL }, () => new THREE.Vector4()) }, uKey: { value: new THREE.Color(0.9, 0.98, 1.12) }, uKeyD: { value: new THREE.Vector3(-0.55, 0.62, 0.56).normalize() }, uDeepC: { value: new THREE.Color(0.05, 0.16, 0.22) }, uAmb: { value: 1 } };
const noise = noiseTexture(), vol = space3D(), sky = createSky(scene, renderer, noise), far = { value: new THREE.Vector3(0, -1e4, 0) }, blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; sky.lens(far, { value: blank }); sky.U.uCut.value = 1;
const music = createMusic({ quiet: true }); music.connect(); music.sound = Q.has('sound'); const milk = createMilk({ tell: (e, o) => music.tell(e, o) });
const fluid = createFluid(renderer, milk.U), dome = createDome(scene, sky.U, fluid); sky.dome.visible = false;
const sea = createSea(stage, L, { noise, milk: milk.U, sky: sky.U, fluid }), room = createRoom(stage, L, sea, { vol, fluid }), worlds = createWorlds(stage, L, { vol, noise, milk: milk.U, fluid }), fans = createFans(stage, { vol }), clouds = createClouds(stage, L, { vol }), holes = [0, 1].map(() => { const h = createHole({ noise, sky: sky.U, see: seeSky(sky.U, fluid, L.uDeepC) }); h.mesh.visible = false; h.mesh.renderOrder = 31; stage.add(h.mesh); return h; }), rubble = createRubble(stage, L, { vol }), shells = createShells(scene, { vol }), sparks = createSparks(stage), lumps = createLumps(stage, { uHole: far, uTime, uNoise: { value: noise }, uKick }, 40), drops = createLumps(stage, { uHole: far, uTime, uNoise: { value: noise }, uKick }, 190, 2), beads = createBeads(drops, lumps), oddLook = createOddLook(stage, L, { vol, sky: sky.U, fluid, sea });
for (const m of drops.meshes.slice(0, 2)) m.material.depthWrite = true;      // small solid things hide what is behind them, and planets hide them in turn
const W = createWorld((Math.random() * 1e9) | 0), S = W.S;
const SKIES = [['#1b3a6e', '#6e3560'], ['#124a5c', '#5a3f9a'], ['#4a2a70', '#1c5a7a'], ['#1c5a48', '#7a5a30']].map(([a, b]) => ({ gasA: C(a), gasB: C(b) })); let skyN = 0; sky.paint(SKIES[0], 0); sky.step(9, camera.position);

// ---- hands -------------------------------------------------------------------------------------
// the hands catch the light of the suns you make
const handLight = `uniform vec4 uLp[${NL}]; uniform vec3 uLc[${NL}]; vec3 handLight(vec3 p, vec3 n) { vec3 s = vec3(0.0); for (int i = 0; i < ${NL}; i++) { if (uLc[i].r + uLc[i].g + uLc[i].b < 0.002) continue; vec3 q = uLp[i].xyz - p; float d = dot(q, q); s += uLc[i] * clamp(dot(n, q / sqrt(d)) * 0.8 + 0.2, 0.0, 1.0) / (0.10 + d * 1.9); } return min(s * 0.55, vec3(1.6)); }`;
const model = createHands({ glslLight: handLight, lightUniforms: { uLp: L.uLp, uLc: L.uLc }, uPulse: uKick, THREE, loader: { loadAsync: (u) => new GLTFLoader().loadAsync(u.replace('./hands/', '../hands/')) }, parent: scene, reflect() {}, uTime, skyUniforms: {}, glslMdSky: 'vec3 mdSky(vec3 d) { return vec3(0.05, 0.07, 0.14); } vec3 seaFog(vec3 c, vec3 w) { return c; }' });
const moves = { punch: 0, chop: 0, palm: 0 }, gest = createGestures((s) => { moves[s.kind]++; W.strike(s); });
gest.toward = (p, h) => { const d = [p[0] - h[0], (p[1] - h[1]) * 0.6, p[2] - h[2]], l = Math.hypot(...d) || 1; return d.map((x) => x / l); };
const inv = new THREE.Matrix4(), tv = new THREE.Vector3(), toStage = (v) => tv.set(v.x, v.y, v.z).applyMatrix4(inv).toArray(), head = new THREE.Vector3(0, 1.35, 0.55), headDir = new THREE.Vector3(0, 0, -1); let headS = [0, 1.35, 0.55], testHands = null;
const mouse = { x: 0, y: -0.2, down: false, fist: false, on: false, z: 0.62 };
renderer.domElement.addEventListener('pointermove', (e) => { mouse.on = true; mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2; });
renderer.domElement.addEventListener('pointerdown', (e) => { music.wake(); milk.start(); if (e.button === 2) mouse.fist = true; else mouse.down = true; }); addEventListener('pointerup', () => { mouse.down = mouse.fist = false; }); renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('wheel', (e) => { mouse.z = clamp(mouse.z + e.deltaY * 0.0006, 0.3, 2.2); }, { passive: true });
const unitTo = (p) => { const d = p.map((x, i) => x - headS[i]), l = Math.hypot(...d) || 1; return d.map((x) => x / l); };
function readHands(frame, dt) {
  inv.copy(stage.matrixWorld).invert();
  if (testHands) { for (const s of ['left', 'right']) { const h = testHands[s]; if (h) gest.feel(s, h, headS, dt); else gest.read(s, null); } return; }
  const ref = session && renderer.xr.getReferenceSpace(), seen = {};
  if (frame && ref) for (const src of session.inputSources) {
    const side = src.handedness; if (side !== 'left' && side !== 'right') continue;
    if (src.hand && frame.getJointPose) { const J = {}, P = {}, R = {}, D = {}; let any = false; for (const [name, sp] of src.hand) { const q = frame.getJointPose(sp, ref); if (!q) continue; any = true; const t = q.transform; P[name] = new THREE.Vector3(t.position.x, t.position.y, t.position.z); R[name] = new THREE.Quaternion(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w); D[name] = q.radius || 0.008; J[name] = toStage(P[name]); } if (any) { seen[side] = 1; model.pose(side, P, R, D); gest.read(side, J, headS, dt); } }
    else if (src.gripSpace) { const q = frame.getPose(src.gripSpace, ref); if (!q) continue; seen[side] = 1; const p = toStage(q.transform.position); gest.feel(side, { p, tip: p, pinchAt: p, n: unitTo(p), fwd: [0, 1, 0], fist: src.gamepad?.buttons[1]?.value || 0, pinch: (src.gamepad?.buttons[0]?.value || 0) > 0.5 }, headS, dt); }
  }
  if (!session && mouse.on) { const r = tv.set(mouse.x, mouse.y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(mouse.z).add(camera.position), p = toStage(r); seen.right = 1; gest.feel('right', { p, tip: p, pinchAt: p, n: unitTo(p), fwd: [0, 1, 0], fist: mouse.fist ? 1 : 0, pinch: mouse.down }, headS, dt); }
  for (const s of ['left', 'right']) if (!seen[s]) { gest.read(s, null); model.hide(s); }
}

// ---- your room or space: one session, one world, the walls fade --------------------------------------
let space = 1, spaceNow = 1, session = null; const setSpace = (s) => { space = s; wear(); music.tell('cosmos_space', { space: s }); };
// how your hands look: one choice for space and one for the room, remembered (hands.js)
function wear(next) { const k = model.wear(space ? 'space' : 'room', next); if (next) music.tell('cosmos_hands', { look: k }); }
setSpace(1);
async function enter(inSpace) {
  music.wake(); milk.start(); if (session) { session.end().catch(() => {}); return; } if (!navigator.xr) return; const ar = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  try { session = await navigator.xr.requestSession(ar ? 'immersive-ar' : 'immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'plane-detection', 'mesh-detection'] }); } catch (e) { $('note').textContent = `The headset said no: ${e.message}`; session = null; return; }
  if (session.updateTargetFrameRate && (!session.supportedFrameRates || [...session.supportedFrameRates].includes(72))) session.updateTargetFrameRate(72).catch(() => {});
  setSpace(inSpace || !ar ? 1 : 0); spaceNow = space; session.addEventListener('end', () => { session = null; model.hide('left'); model.hide('right'); room.forget(); W.room = null; sea.U.uY.value = 0; stage.position.set(0, 0, 0); home(); setSpace(1); music.tell('cosmos_exit'); });
  renderer.xr.setFoveation(0.7); await renderer.xr.setSession(session); music.tell('cosmos_enter', { mode: ar ? 'immersive-ar' : 'immersive-vr', space });
}
function flatScreen() { for (const b of ['room', 'space']) $(b).disabled = true; document.documentElement.classList.add('flat'); }      // no headset here
$('room').onclick = () => enter(false); $('space').onclick = () => enter(true); navigator.xr?.isSessionSupported?.('immersive-ar').then((ok) => { if (!ok) $('room').disabled = true; return ok || navigator.xr.isSessionSupported('immersive-vr'); }).then((ok) => { if (!ok) flatScreen(); }).catch(() => {}); if (!navigator.xr) flatScreen();
addEventListener('keydown', (e) => { if (e.key === 'v') setSpace(space ? 0 : 1); if (e.key === 'h') $('panel').classList.toggle('off'); if (e.key === 'm') milk.next(4); if (e.key === 'c') W.clear(); });

// ---- if the music does not come from the Mac: the headset's own microphone, only when asked, and nothing leaves the headset ----
let ear = null, stopEar = null; const deaf = () => { stopEar?.(); ear = stopEar = null; music.ext = null; $('ear').disabled = false; $('ear').textContent = 'Listen to music in the room'; };
async function listen() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }), ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.35; ac.createMediaStreamSource(stream).connect(an); const bins = new Uint8Array(an.frequencyBinCount), hz = ac.sampleRate / 1024, top = [0.12, 0.12, 0.12]; ac.resume(); stopEar = () => { for (const q of stream.getTracks()) q.stop(); ac.close().catch(() => {}); };
    const band = (a, b, k) => { let s = 0, n = 0; for (let i = Math.max(1, Math.round(a / hz)); i <= b / hz; i++) { s += bins[i]; n++; } const v = s / Math.max(1, n) / 255; top[k] = Math.max(v, top[k] * 0.9995, 0.12); const q = v / top[k]; return v < 0.05 ? 0 : q * q; };
    ear = () => { an.getByteFrequencyData(bins); music.ext = { bass: band(45, 170, 0), mid: band(250, 2200, 1) * 0.8, treble: band(4000, 12000, 2) * 0.8 }; }; $('ear').textContent = 'Listening to the room'; $('ear').disabled = true; music.tell('cosmos_ear');
  } catch (e) { $('ear').textContent = 'No microphone allowed'; }
}
$('ear').onclick = listen;

// ---- the shelf (shelf.js): left palm to your face ----------------------------------------------------------
const TONE = [C('#b7a2ff'), C('#6fd0ff'), C('#ff9a70')], miniHoles = [0, 1].map(() => { const h = createHole({ noise, sky: sky.U, see: seeSky(sky.U, fluid, L.uDeepC) }); h.mesh.visible = false; h.mesh.renderOrder = 33; stage.add(h.mesh); h.colors({ hot: C('#fff0d0'), mid: C('#ffb45a'), cool: C('#c8506a') }); return h; });
const shelf = createShelf({ W, S, gest, lumps: drops, skins: lumps, holes: miniHoles, sparks, model, stage, tell: (e, o) => music.tell(e, o),
  act: (k) => { if (k === 'space') setSpace(space ? 0 : 1); else if (k === 'sky') milk.next(5); else if (k === 'clear') W.clear(); else if (k === 'hand') wear(true); else if (k === 'ear') { if (ear) deaf(); else listen(); } } });

// ---- what just happened, as light, waves, clouds and colour in the sky --------------------------------------------------
const FIRE = [C('#fff0d0'), C('#ffb45a'), C('#ff6a2a'), C('#c8321a')], tint = (h, s = 0.6, l = 0.6) => new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l, THREE.LinearSRGBColorSpace), water = (h, s, l) => tint(0.47 + 0.42 * (((h % 1) + 1) % 1), s, l), dir = () => { const z = rnd(1, -1), a = rnd(6.283), q = Math.sqrt(1 - z * z); return [Math.cos(a) * q, z, Math.sin(a) * q]; }, pick = (a) => a[(Math.random() * a.length) | 0];
const puff = (p, c, n, v, sec, w = 0.0014, k = 1, b = 1, base = [0, 0, 0]) => { for (let i = 0; i < n; i++) { const d = dir(), s = v * (0.25 + 0.75 * Math.sqrt(Math.random())); sparks.add(p, [base[0] + d[0] * s, base[1] + d[1] * s, base[2] + d[2] * s], Array.isArray(c) ? pick(c) : c, sec * rnd(1.2, 0.5), w, k, b); } };
const perp = (n) => { const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = new THREE.Vector3(...n).cross(new THREE.Vector3(...a)).normalize(), v = new THREE.Vector3(...n).cross(u); return [u.toArray(), v.toArray()]; };
let flash = 0, tellT = 0; const total = { made: 0, impacts: 0, suns: 0, novas: 0, life: 0, cut: 0, clouds: 0, bonds: 0, cells: 0, holes: 0, palmed: 0, crushed: 0, flung: 0, gates: 0, bubbles: 0, flat: 0, decided: 0, plucked: 0, dark: 0, taken: 0 }, deepA = C('#0a2f44'), deepB = C('#241038'), deepTo = [deepA.clone(), deepB.clone()];
const crown = (p, r, c, v = 1) => { const n = Math.round(clamp(r * 1600, 12, 130)); for (let i = 0; i < n; i++) { const a = rnd(6.283), s = rnd(0.55, 0.25) * v; sparks.add([p[0] + Math.cos(a) * r, 0.005, p[2] + Math.sin(a) * r], [Math.cos(a) * s * 0.6, rnd(1.5, 0.5) * v * (0.5 + r * 5), Math.sin(a) * s * 0.6], c, rnd(1.1, 0.5), 0.0016, 2, 0.9); } };
const lifeC = Object.fromEntries(Object.entries(LIFE).map(([k, v]) => [k, C(v)])), fromEye = (p) => p.map((x, i) => x - headS[i]);
function happened(e) {
  const c = tint(e.hue ?? 0.6);
  if (e.type === 'throw' && Math.hypot(...e.v) > 1) total.flung++;
  if (e.type === 'gather') { const n = 2 + Math.round(e.k * 8); for (let i = 0; i < n; i++) { const d = dir(), R = e.r + rnd(0.20, 0.09) * (1 + e.k * 1.5); sparks.add(e.p.map((x, q) => x + d[q] * R), d.map((x) => -x * R * 1.35), Math.random() < 0.7 ? c : FIRE[0], 0.75, 0.0011, 3, 0.75); } }
  else if (e.type === 'make') { total.made++; } else if (e.type === 'pebbles') { puff(e.p, FIRE, 14, 0.3, 0.6); }
  else if (e.type === 'swirl') { clouds.puff(e.p, [tint(e.hue, 0.6, 0.5), tint(e.hue + 0.12, 0.6, 0.5)], 5, { spread: e.r * 1.6, size: 0.10 }); puff(e.p, [tint(e.hue), tint(e.hue + 0.1)], 90, 0.28, 1.8, 0.0014, 0, 0.7); }
  else if (e.type === 'strike') { const [a, b] = perp(e.d); for (let i = 0; i < 80; i++) { const s = rnd(1, -1), v = 1.9 * e.power * rnd(1, 0.6), q = e.kind === 'chop' ? e.n.map((x) => x * s * 0.12) : a.map((x, j) => (x * Math.cos(s * 3.14) + b[j] * Math.sin(s * 3.14)) * 0.045); sparks.add(e.p.map((x, j) => x + q[j]), e.d.map((x, j) => x * v + q[j] * 4), TONE[1], rnd(0.5, 0.2), 0.0011, 1, 0.6); } }
  else if (e.type === 'slice') { const [a] = perp(e.n), b = new THREE.Vector3(...e.n).cross(new THREE.Vector3(...a)).toArray(); for (let i = 0; i < 260; i++) { const q = Math.atan2(e.side.reduce((s, x, j) => s + x * b[j], 0), e.side.reduce((s, x, j) => s + x * a[j], 0)) + rnd(0.8, -0.8), rr = e.r * rnd(2.6, 1.2), o = a.map((x, j) => x * Math.cos(q) + b[j] * Math.sin(q)), t = a.map((x, j) => -x * Math.sin(q) + b[j] * Math.cos(q)), v = rnd(0.16, 0.06); sparks.add(e.p.map((x, j) => x + o[j] * rr), t.map((x, j) => x * v + o[j] * rnd(0.05, -0.01)), pick(FIRE), rnd(3.5, 1.2), 0.0015, 2, 1); } }
  else if (e.type === 'touch') { total.impacts++; const [a, b] = perp(e.n); for (let i = 0; i < 200; i++) { const q = rnd(6.283), v = rnd(0.55, 0.12), z = rnd(0.18, -0.04); sparks.add(e.p, a.map((x, j) => (x * Math.cos(q) + b[j] * Math.sin(q)) * v + e.n[j] * z), e.kind === 'gas' ? pick([c, tint(e.hue + 0.08), FIRE[0]]) : pick(FIRE), rnd(2.4, 0.8), 0.0015, 2, 1); } flash = Math.max(flash, 0.12); }
  else if (e.type === 'spray') { const [a, b] = perp(e.n), hot = e.kind !== 'gas', n = Math.round(4 + 14 * e.k); for (let i = 0; i < n; i++) { const q = rnd(6.283), o = a.map((x, j) => x * Math.cos(q) + b[j] * Math.sin(q)), v = rnd(0.34, 0.12) * (0.6 + e.k), z = rnd(1.1, 0.25); sparks.add(e.p.map((x, j) => x + o[j] * e.r), o.map((x, j) => x * v + e.n[j] * v * z + e.v[j]), hot ? pick(FIRE) : pick([tint(e.hue, 0.5, 0.6), tint(e.hue2, 0.5, 0.6), FIRE[0]]), rnd(4, 1.5), rnd(0.0022, 0.0010), 2, hot ? 0.95 : 0.6); } }      // a curtain thrown up all round the wound; it falls back
  else if (e.type === 'meteor') { puff(e.p, FIRE, 12, 0.12, 0.8, 0.0012, 2); } else if (e.type === 'shatter' || e.type === 'break') { const cs = e.gas ? [tint(e.hue), tint(e.hue + 0.1), tint(e.hue - 0.1)] : FIRE; clouds.puff(e.p, e.gas ? cs : [C('#8a5a44'), C('#5a4650')], e.gas ? 26 : 10, { spread: e.r * 1.5, out: e.gas ? 0.35 : 0.22, size: e.gas ? 0.17 : 0.13, glow: e.gas ? 0.1 : 0.35, v: e.v }); puff(e.p, cs, Math.round(300 + e.r * 7000), 0.26, 9, 0.0020, 0, 0.9, e.v); puff(e.p, FIRE.slice(1), 260, 0.12, 12, 0.0026, 0, 0.7, e.v); puff(e.p, FIRE[0], 50, 0.55, 2.2, 0.0013, 0, 0.7); flash = Math.max(flash, 0.35); }
  else if (e.type === 'smash' || e.type === 'bounce') { const [a, b] = perp(e.n); const n = clamp(Math.round(e.v * 45), 8, 120); for (let i = 0; i < n; i++) { const q = rnd(6.283), v = rnd(0.7, 0.15) * Math.min(1, e.v); sparks.add(e.p, a.map((x, j) => (x * Math.cos(q) + b[j] * Math.sin(q)) * v + e.n[j] * v * 0.35), e.star || e.type === 'smash' ? pick(FIRE) : c, rnd(1, 0.4), 0.0014, 1, 0.8); } }
  else if (e.type === 'cushion') { puff(e.p, c, 16, 0.12, 1, 0.0014, 1, 0.4); }
  else if (e.type === 'merged') { if (e.kind === 'gas') clouds.puff(e.p, tint((S.worlds.find((w) => w.id === e.id)?.hue ?? 0.5) + 0.05, 0.6, 0.5), 9, { spread: e.r * 1.7, out: 0.18, size: 0.12 }); puff(e.p, FIRE[0], 60, 0.25, 1.4, 0.0013, 2, 0.8); } else if (e.type === 'torn') { puff(e.p, FIRE, 160, 0.35, 1.6); }
  else if (e.type === 'stream') { const d = e.to.map((x, j) => x - e.from[j]), l = Math.hypot(...d) || 1, u = d.map((x) => x / l), [a, b] = perp(u); for (let i = 0; i < 3; i++) { const q = rnd(6.283), s = e.r * rnd(0.8); sparks.add(e.from.map((x, j) => x + u[j] * e.r * 0.9 + (a[j] * Math.cos(q) + b[j] * Math.sin(q)) * s), u.map((x, j) => x * 0.16 + a[j] * 0.03), Math.random() < 0.6 ? c : FIRE[e.star ? 1 : 0], rnd(2.4, 1.4), 0.0013, 2, 0.8); } }
  else if (e.type === 'heat') sparks.add(e.p.map((x) => x + rnd(0.03, -0.03)), e.to.map((x, j) => (x - e.p[j]) * 1.6), FIRE[1], 0.7, 0.0012, 3, 0.7); else if (e.type === 'cool') { const d = dir(); sparks.add(e.to.map((x, j) => x + d[j] * e.r), d.map((x) => x * 0.10), C('#a8d8ff'), 0.9, 0.0012, 1, 0.7); }
  else if (e.type === 'poke') puff(e.p, e.wet > 0.5 ? C('#a8d8ff') : FIRE, 3, 0.08, 0.5, 0.001, 2, 0.6); else if (e.type === 'settle') puff(e.p, FIRE[0], 3, 0.05, 0.7, 0.001, 1, 0.5);
  else if (e.type === 'flare') { puff(e.p, FIRE, 200, 0.6, 2.4, 0.0018, 2, 1, e.d.map((x) => x * 0.3)); }
  else if (e.type === 'ignite') { total.suns++; fluid.pour(fromEye(e.p), C('#ffb45a'), { size: 0.14, amount: 0.7, push: 5 }); flash = Math.max(flash, 0.4); puff(e.p, FIRE, 420, 0.55, 3.2, 0.0017, 2); music.tell('cosmos_sun', { n: total.suns }); }
  else if (e.type === 'fall') { for (let i = 0; i < 500; i++) { const d = dir(), R = rnd(0.7, 0.25); sparks.add(e.p.map((x, j) => x + d[j] * R), d.map((x) => -x * R * 0.75), pick(FIRE), 1.5, 0.0015, 3, 0.9); } }
  else if (e.type === 'nova') {
    total.novas++; flash = Math.min(1.4, e.power); for (let k = 0; k < 6; k++) fluid.pour(k ? dir().map((x, j) => (j === 1 ? Math.abs(x) : x)) : fromEye(e.p), [water(e.hue, 0.8, 0.55), C('#ff8fb0'), C('#ffb070')][k % 3], { size: k ? 0.10 : 0.26, amount: 0.9, push: k ? 2 : 14 }); clouds.puff(e.p, [water(e.hue, 0.7, 0.5), C('#ff8fb0'), C('#ffb070')], 34, { spread: 0.2, out: 0.75, size: 0.22, glow: 0.5 }); const cs = [water(e.hue, 0.7, 0.6), C('#ff9ab8'), C('#ffb070'), C('#bfe0ff'), FIRE[0]];
    for (let i = 0; i < 900; i++) { const d = dir(), lump = 0.86 + 0.14 * Math.sin(d[0] * 7 + e.hue * 9) * Math.sin(d[1] * 6 + 2) * Math.sin(d[2] * 8), v = i < 300 ? rnd(0.50, 0.40) * lump : rnd(0.40, 0.03) * lump; sparks.add(e.p.map((x, j) => x + d[j] * 0.04), d.map((x) => x * v), pick(cs), rnd(19, 8), rnd(0.0030, 0.0012), 0, rnd(0.85, 0.35)); }
    skyN = (skyN + 1) % SKIES.length; sky.paint(SKIES[skyN], total.novas * 1.7); sea.wave(e.p[0], e.p[2], 1); deepTo[0].copy(water(e.hue + 0.5, 0.75, 0.15)); deepTo[1].copy(water(e.hue, 0.7, 0.12)); milk.next(8); music.tell('cosmos_nova', { n: total.novas, worlds: S.worlds.length });
  } else if (e.type === 'plunge') { sea.wave(e.p[0], e.p[2], clamp(e.r * 14, 0.25, 1)); setTimeout(() => sea.wave(e.p[0], e.p[2], clamp(e.r * 9, 0.15, 0.7)), 480); crown(e.p, e.r, e.star || e.warm > 0.6 ? pick(FIRE) : C('#9fd8e8')); if (e.star || e.warm > 0.7) for (let i = 0; i < 160; i++) sparks.add([e.p[0] + rnd(0.1, -0.1), 0.02, e.p[2] + rnd(0.1, -0.1)], [rnd(0.08, -0.08), rnd(0.5, 0.1), rnd(0.08, -0.08)], C('#cfe4ee'), rnd(4, 1.5), 0.0028, 0, 0.35); }
  else if (e.type === 'skip' || e.type === 'dip') { sea.wave(e.p[0], e.p[2], e.type === 'dip' ? 0.25 : 0.6); if (e.type === 'skip') { crown(e.p, e.r * 0.7, C('#9fd8e8'), 0.7); } }
  else if (e.type === 'plop') { sea.wave(e.p[0], e.p[2], 0.3); if (e.fresh) deepTo[0].lerp(water(e.hue, 0.75, 0.15), 0.12); }
  else if (e.type === 'dissolve') { deepTo[0].lerp(water(e.hue, 0.75, 0.16), 0.7); fluid.pour([e.p[0] - headS[0], 0.12, e.p[2] - headS[2]], tint(e.hue, 0.7, 0.5), { size: 0.12, amount: 0.7, push: 1.5 }); }
  else if (e.type === 'open') { total.cut++; puff(e.p, c, 60, 0.25, 1.6, 0.0014, 1, 0.7); music.tell('cosmos_cut', { n: total.cut }); }
  else if (e.type === 'escape') { puff(e.p, lifeC[e.kind], 90, 0.4, 2, 0.0014, 1, 0.8); }
  else if (e.type === 'atom') puff(e.p, FIRE[0], 6, 0.10, 0.5, 0.001, 1, 0.7); else if (e.type === 'arm') puff(e.p, TONE[0], 5, 0.09, 0.4, 0.001, 1, 0.7);
  else if (e.type === 'bond') { total.bonds++; puff(e.p, FIRE[0], 16, 0.14, 0.7, 0.0011, 1, 0.9); }
  else if (e.type === 'cell') { total.cells++; puff(e.p, lifeC[e.kind], 60, 0.16, 1.6, 0.0012, 1, 0.8); music.tell('cosmos_cell', { kind: e.kind, n: e.n }); }
  else if (e.type === 'join') { for (let i = 0; i < 160; i++) { const d = dir(), R = e.r * rnd(1.9, 1.05); sparks.add(e.p.map((x, j) => x + d[j] * 0.02), e.to.map((x, j) => (x + d[j] * R - e.p[j]) * 0.8), lifeC[e.kind], rnd(2.4, 1), 0.0013, 2, 0.9); } }
  else if (e.type === 'settled') { total.palmed++; const h = gest.hands[e.side === 'both' ? 'left' : e.side]; for (let i = 0; i < 26; i++) { const d = dir(); sparks.add(e.p.map((x, j) => x + d[j] * e.r), d.map((x) => x * 0.05), c, 0.9, 0.0011, 1, 0.5); } void h; }
  else if (e.type === 'crush') { total.crushed++; puff(e.p, FIRE, 160, 0.4, 1.4, 0.0014, 2); clouds.puff(e.p, [C('#8a5a44'), C('#5a4650')], 5, { spread: e.r, out: 0.15, size: 0.07, glow: 0.2 }); }
  else if (e.type === 'trigger') { flash = Math.max(flash, 0.6); puff(e.p, FIRE, 260, 0.7, 1.2, 0.0016, 2); }
  else if (e.type === 'taken') { total.taken++; for (let i = 0; i < 90; i++) { const d = dir(); sparks.add(e.p, d.map((x) => x * rnd(0.35, 0.08)), pick(FIRE), rnd(1.2, 0.5), 0.0012, 1, 0.8); } }
  else if (e.type === 'gate') { total.gates++; for (const [p, q] of [[e.a, e.b], [e.b, e.a]]) for (let i = 0; i < 260; i++) { const d = dir(), R = rnd(0.4, 0.09); sparks.add(p.map((x, j) => x + d[j] * R), [-d[0] * R * 1.4 + d[2] * 0.4, -d[1] * R * 1.4, -d[2] * R * 1.4 - d[0] * 0.4], pick([C('#9cc8ff'), FIRE[1], C('#ffffff')]), rnd(1.8, 0.7), 0.0013, 1, 0.9); void q; } flash = Math.max(flash, 0.4); music.tell('cosmos_gate', { n: total.gates }); }
  else if (e.type === 'gateshut' || e.type === 'pop') { puff(e.p, e.law ? oddLook.lawColor[e.law] : [C('#9cc8ff'), FIRE[1]], e.law ? 140 : 260, 0.6, 1.3, 0.0013); }
  else if (e.type === 'passed') { for (const p of [e.p, e.to]) puff(p, C('#bcd8ff'), 46, 0.35, 0.8, 0.0012); }
  else if (e.type === 'bubble') { total.bubbles++; music.tell('cosmos_bubble', { law: e.law }); } else if (e.type === 'rewind') puff(e.p, C('#ffd9a0'), 40, 0.12, 1.2, 0.0012);
  else if (e.type === 'dead') { puff(e.p, [C('#cfe0ff'), FIRE[2]], 300, 0.35, 4, 0.0015, 0, 0.7); clouds.puff(e.p, [C('#ff8f6a'), C('#8aa8ff')], 12, { spread: 0.14, out: 0.25, size: 0.14, glow: 0.25 }); music.tell('cosmos_dead'); }
  else if (e.type === 'flat') { total.flat++; const [a, b] = perp(e.n); for (let i = 0; i < 120; i++) { const q = rnd(6.283), v = rnd(0.5, 0.15); sparks.add(e.p, a.map((x, j) => (x * Math.cos(q) + b[j] * Math.sin(q)) * v), c, rnd(1, 0.4), 0.0012, 1, 0.8); } }
  else if (e.type === 'peeled') puff(e.p, c, 60, 0.25, 0.9, 0.0012);
  else if (e.type === 'decided') { total.decided++; for (const p of e.lost) for (let i = 0; i < 14; i++) sparks.add(p, e.p.map((x, j) => (x - p[j]) * 1.7 + rnd(0.06, -0.06)), lifeC.maybe, 0.55, 0.0011, 3, 0.7); }
  else if (e.type === 'plucked') { total.plucked++; for (let i = 0; i < 40; i++) sparks.add(e.p, e.to.map((x, j) => (x - e.p[j]) * 2 + rnd(0.05, -0.05)), FIRE[1], 0.5, 0.0012, 3, 0.7); }
  else if (e.type === 'darkfound') { total.dark++; puff(e.p, C('#8a6cff'), 200, 0.25, 3, 0.0013, 0, 0.8); music.tell('cosmos_dark'); }
  else if (e.type === 'cook') { const d = dir(), R = e.r + rnd(0.13, 0.05); sparks.add(e.to.map((x, j) => x + d[j] * R), d.map((x) => -x * R * 1.5), pick(FIRE), 0.6, 0.0013, 3, 0.9); }
  else if (e.type === 'condense') { puff(e.p, e.hot ? FIRE : [C('#bfe6ff'), C('#7fc4ff')], 240, 0.30, 2.6, 0.0014, 0, 0.8); clouds.puff(e.p, [tint(e.hue, 0.6, 0.5), tint(e.hue + 0.1, 0.6, 0.5)], 7, { spread: e.r * 1.3, out: 0.24, size: 0.09 }); flash = Math.max(flash, 0.12); music.tell('cosmos_condense', { hot: e.hot }); }
  else if (e.type === 'kindle') puff(e.p, FIRE, 160, 0.3, 1.6, 0.0015, 2);
  else if (e.type === 'collapse') { total.holes++; flash = Math.max(flash, 0.5); for (let i = 0; i < 700; i++) { const d = dir(), R = rnd(0.8, 0.15); sparks.add(e.p.map((x, j) => x + d[j] * R), [d[2] * 0.5 - d[0] * R, -d[1] * R, -d[0] * 0.5 - d[2] * R], pick(FIRE), rnd(2.6, 1), 0.0015, 2, 0.9); } fluid.pour(fromEye(e.p), C('#000000'), { size: 0.22, amount: 0.5, push: -14 }); sea.wave(e.p[0], e.p[2], 1); music.tell('cosmos_hole', { n: total.holes }); }
  else if (e.type === 'drain') { const d = e.to.map((x, j) => x - e.from[j]), l = Math.hypot(...d) || 1, u = d.map((x) => x / l), side = [u[2], 0.1, -u[0]]; for (let i = 0; i < 5; i++) { const q = dir(); sparks.add(e.from.map((x, j) => x + u[j] * e.r * 0.8 + q[j] * e.r * 0.5), u.map((x, j) => x * 0.42 + side[j] * 0.30), Math.random() < 0.5 ? c : pick(FIRE), rnd(2.2, 1), 0.0016, 2, 1); } }
  else if (e.type === 'swallowed') { puff(e.p, FIRE, 140, 0.5, 1.4, 0.0015, 2); sea.wave(e.p[0], e.p[2], 0.7); fluid.pour(fromEye(e.p), FIRE[1], { size: 0.08, amount: 0.4, push: 3 }); music.tell('cosmos_eaten', {}); }
  else if (e.type === 'ripple' || e.type === 'evaporate') { flash = Math.max(flash, 0.6); for (let i = 0; i < 3; i++) setTimeout(() => { sea.wave(e.p[0], e.p[2], 1); fluid.pour(fromEye(e.p), C('#cfe0ff'), { size: 0.2, amount: 0.12, push: 10 }); }, i * 420); puff(e.p, [C('#ffffff'), C('#bfd8ff')], 400, 0.8, 3, 0.0016, 1); }
  else if (e.type === 'alive') { total.life++; puff(e.p, lifeC[e.kind], 220, 0.45, 2.6, 0.0015, 1, 0.9); fluid.pour(fromEye(e.p), lifeC[e.kind], { size: 0.16, amount: 0.8, push: 3 }); sea.wave(e.p[0], e.p[2], 0.7); music.tell('cosmos_alive', { kind: e.kind }); }
  else if (e.type === 'thud') { puff(e.p, FIRE, 30, 0.5, 0.7); }
}

// ---- each frame ----------------------------------------------------------------------------------------
const perf = { n: 0, at: 0, fps: 0, drop: 0, cpu: 0, max: 0 }, V = new THREE.Vector3(), hslNow = {}, col = new THREE.Color(), white = new THREE.Color(1, 1, 1); const magic = { left: { t: 0, off: 9 }, right: { t: 0, off: 9 } }; let tide = 0, air = 0, barWas = 0, hueNow = Math.random(), suck = 0, last = 0, slow = 0, bright = 0, lastTell = 0, rippleT = 0;
function frame(ms, xr) {
  const t0 = performance.now(), dt = clamp((ms - last) / 1000 || 0.014, 0.001, 0.05); if (session && ms - last > 21) perf.drop++; last = ms; const ref = session && renderer.xr.getReferenceSpace();
  if (xr && ref) { const p = xr.getViewerPose(ref); if (p) { const q = p.transform.orientation; head.copy(p.transform.position); headDir.set(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)); } if (room.look(xr, ref)) { stage.position.y = Math.abs(room.floor) < 0.4 ? 0 : 0; sea.U.uY.value = Math.abs(room.floor) < 0.4 ? room.floor : 0; music.tell('cosmos_room', { walls: room.solid.walls.length, boxes: room.solid.boxes.length, soft: room.solid.boxes.filter((b) => b.soft).length, floor: +room.floor.toFixed(3) }); } } else { camera.getWorldPosition(head); camera.getWorldDirection(headDir); }
  stage.updateMatrixWorld(true); inv.copy(stage.matrixWorld).invert(); headS = toStage(head); ear?.(); music.update(dt); readHands(xr, dt); uTime.value += dt; const t = uTime.value;
  W.room = space || !room.known ? null : room.solid; W.wide = space ? 3.2 : 2.2; W.turn = music.live && music.sure > 0.3 ? clamp(Math.PI / (music.period * (music.period < 0.42 ? 4 : 2)), 1.6, 4.2) : 2.4; W.hands(headS, gest.hands, headDir.toArray()); W.step(dt); for (const e of W.events) happened(e); W.events.length = 0;
  spaceNow += (space - spaceNow) * (1 - Math.exp(-dt * 1.6)); if (Math.abs(space - spaceNow) < 0.004) spaceNow = space; sky.U.uSpace.value = spaceNow; flash *= Math.exp(-dt * 1.1);
  // music moves things the way a tide does: it swells and lets go, it never blinks. Every fourth beat a wave sets out from under you
  tide += (music.bass - tide) * (1 - Math.exp(-dt * (music.bass > tide ? 5 : 0.9))); air += (music.treble - air) * (1 - Math.exp(-dt * 2)); uKick.value = tide * 0.8;
  const bar = Math.floor(music.beat(music.now()) / 4); if (music.live && bar !== barWas) { barWas = bar; sea.wave(headS[0] + rnd(0.6, -0.6), headS[2] - 0.5 + rnd(0.6, -0.6), 0.18 + 0.4 * music.loud); }
  // a fist kept for a moment and then opened lets out a cloud
  for (const s of ['left', 'right']) { const h = gest.hands[s], m = magic[s]; if (!h) { m.t = 0; continue; } if (h.fist > 0.65 && !h.pinch) { m.t += dt; m.off = 0; } else { m.off += dt; if (h.fist < 0.32 && m.t > 0.35 && m.off < 0.5 && !h.pinch) { m.t = 0; hueNow = (hueNow + 0.381) % 1; total.clouds++; const near = S.worlds.some((w) => Math.hypot(...w.p.map((x, k) => x - h.p[k])) < w.r + 0.26) || S.atoms.length + S.cells.length > 0 && [...S.atoms, ...S.cells].some((x) => Math.hypot(...x.p.map((v, k) => v - h.p[k])) < 0.12); if (!near) clouds.puff(h.p.map((x, k) => x + h.n[k] * 0.07), [tint(hueNow, 0.75, 0.5), tint(hueNow + 0.07, 0.75, 0.5)], 12, { spread: 0.06, out: 0.10, size: 0.11, v: h.v.map((x, k) => x * 0.5 + h.n[k] * 0.22), glow: 0.12 }); } if (m.off > 0.5) m.t = 0; } }
  // open hands stir the whole sky
  ['left', 'right'].forEach((s, i) => { const h = gest.hands[s]; if (h && !h.pinch && h.fist < 0.6) { const d = fromEye(h.p); fluid.hand(i, d, clamp((Math.hypot(...d) - 0.2) / 0.25, 0, 1)); } else fluid.hand(i, null); }); fluid.step(dt, { swell: tide * 1.3, gain: milk.gain, fade: 1 }); fluid.U.uFluid.value = (0.75 + 0.55 * tide + 0.25 * music.loud) * (1 + flash * 0.5); room.U.uSky.value = 0.42 + 0.25 * tide;

  // light: the four strongest sources light worlds, water, creatures and your walls
  const li = W.lights(); let sum = 0; for (let i = 0; i < NL; i++) { const l = li[i], P = L.uLp.value[i], K = L.uLc.value[i]; if (!l) { K.setRGB(0, 0, 0); continue; } V.set(...l.p).applyMatrix4(stage.matrixWorld); P.set(V.x, V.y, V.z, l.r); heatColor(l.nova ? l.heat : l.swell ? 0.95 * l.heat * (1 - l.swell) - 0.5 * l.swell : l.heat * (l.star === 1 ? 0.95 : 1), K); if (l.life) K.copy(lifeC[l.life]); else if (l.slit && !l.star) K.setHSL((l.hue * 0.7 + 0.02) % 1, 0.55, 0.66, THREE.LinearSRGBColorSpace); if (l.cone) { V.set(...l.cone).transformDirection(stage.matrixWorld); L.uLs.value[i].set(V.x, V.y, V.z, -0.955); } else if (l.slit) { V.set(...l.slit).transformDirection(stage.matrixWorld); L.uLs.value[i].set(V.x, V.y, V.z, l.wide); } else L.uLs.value[i].w = 0; K.multiplyScalar(l.k * (1 + 0.18 * tide) * 1.15); sum += l.k * (l.slit ? 0.5 : 1); }
  bright += (clamp(sum, 0, 1.6) - bright) * (1 - Math.exp(-dt * 1.5)); L.uKey.value.setRGB(0.9, 0.98, 1.12).multiplyScalar(1 - 0.78 * clamp(bright, 0, 1));
  sky.U.uDim.value = 0.46 * (1 - clamp(bright * 0.85, 0, 1)); sky.U.uFlash.value = flash * 0.35; sky.step(dt, head); dome.position.copy(head); sea.U.uFlash.value = flash * 0.35;       // your room is dimmed a little, and each sun gives some of it back
  // the lake: its colours drift, and lean toward what has fallen in
  deepA.lerp(deepTo[0], 1 - Math.exp(-dt * 0.15)); deepB.lerp(deepTo[1], 1 - Math.exp(-dt * 0.15)); sea.U.uDeepA.value.copy(deepA); sea.U.uDeepB.value.copy(deepB); sea.U.uGlow.value = 1.15 + 0.55 * tide + 0.35 * music.loud + 0.5 * bright; L.uDeepC.value.copy(deepA).lerp(deepB, 0.3).multiplyScalar(1.5 * sea.U.uGlow.value); sea.U.uPool.value.set(head.x, head.z, 2.2, 0);
  const by = [...S.worlds].filter((w) => !w.sunk).sort((a, b) => (isStar(b) ? 9 : 0) + b.r - (isStar(a) ? 9 : 0) - a.r); for (let i = 0; i < NB; i++) { const w = by[i], B = sea.U.uB.value[i], K = sea.U.uBc.value[i]; if (!w) { B.w = 0; continue; } V.set(...w.p).applyMatrix4(stage.matrixWorld); B.set(V.x, V.y, V.z, w.r); if (w.star) heatColor(w.star === 2 ? 1.6 : 0.3, K).multiplyScalar(1.4 * (w.lit ?? 1) + 0.4); else K.copy(col.setHSL(((w.hue * 0.3) % 1 + 1) % 1, 0.35, 0.10 + 0.12 * Math.min(1, bright), THREE.LinearSRGBColorSpace)).addScalar(w.molten * 0.12); }
  let q = 0; for (const w of S.worlds) if (w.sunk && q < 3) { V.set(...w.p).applyMatrix4(stage.matrixWorld); sea.U.uSink.value[q].set(V.x, V.y, V.z, w.r * w.r * 6 * (1 + w.sunk * 0.8)); sea.U.uSinkC.value[q].copy(tint(w.hue, 0.6, 0.5)).multiplyScalar(1.5 * Math.sin(Math.min(1, w.sunk / 9) * 3.14)); q++; } for (; q < 3; q++) sea.U.uSink.value[q].w = 0;
  const hs = ['left', 'right'].map((s) => gest.hands[s]).filter(Boolean); rippleT -= dt; for (const h of hs) if (h.tip[1] < 0.03 && h.tip[1] > -0.25 && rippleT < 0) { rippleT = 0.28; sea.wave(h.tip[0], h.tip[2], 0.22 + Math.min(0.5, Math.hypot(...h.v) * 0.3)); }
  sea.step(); let up = 0; for (const w of S.worlds) if (w.life === 'lift' && up < 2) { V.set(...w.p).applyMatrix4(stage.matrixWorld); sea.U.uLift.value[up++].set(V.x, V.y, V.z, 0.10 * Math.min(1, w.lifeT / 3) * clamp(1.6 - w.p[1], 0.3, 1)); } for (; up < 2; up++) sea.U.uLift.value[up].w = 0;
  lumps.begin(); drops.begin(); beads.step(S, W.chem.groups, t); shelf.step(dt, t, headS, headDir.toArray(), { space, hand: model.style, heard: !!ear || music.live, bass: music.bass, mid: music.mid, treble: music.treble }); oddLook.step(S, W.odd, dt, stage, { lumps: drops, skins: lumps, sparks, head: headS }); drops.end(); for (const w of S.worlds) w.inv = W.odd.inside(w.p)?.law === 'up'; { const q = S.ripple; if (q) { V.set(...q.p).applyMatrix4(stage.matrixWorld); room.U.uGw.value.set(V.x, V.y, V.z, q.t); } else room.U.uGw.value.w = -1; }
  // black holes: the light round them is bent, and the liquid sky behind is drawn in
  { const hl = S.worlds.filter((w) => w.star === 3); holes.forEach((h, i) => { const w = hl[i]; h.mesh.visible = !!w; if (!w) return; const U = h.U, k = w.r / 2.6, f = w.feed || 0; h.mesh.position.set(...w.p); U.uRs.value = k; U.uSize.value = 15.4 * k; U.uTime.value += dt * (0.8 + f * 1.5); U.uOut.value += ((8.2 + 3 * f) - U.uOut.value) * dt * 2; U.uHeat.value += (0.42 + 0.9 * f - U.uHeat.value) * dt * 2; U.uKick.value = tide; U.uFlash.value = 0; U.uTilt.value.set(...w.axis).normalize(); h.colors({ hot: FIRE[0], mid: tint(0.075, 0.95, 0.62), cool: tint(0.97 + w.hue * 0.1, 0.6, 0.42) }); }); if (hl.length && (suck -= dt) < 0) { suck = 0.08; for (const w of hl) fluid.pour(fromEye(w.p), FIRE[0], { size: 0.10, amount: 0, push: -3.5 }); } }
  clouds.step(dt, t, { through: W.odd.through, hands: hs, worlds: S.worlds, head: headS, far: space ? 2.4 : 1.9, onSky: (d, c, r) => fluid.pour(d, c, { size: 0.05 + r * 0.45, amount: 0.5, push: 0.6 }), onWorld: (w, c) => { c.getHSL(hslNow); w.hue += (((hslNow.h - w.hue + 1.5) % 1) - 0.5) * 0.35; w.air = Math.min(1, w.air + 0.09); w.wet = Math.min(1, w.wet + 0.03); w.glow = 1; } });

  for (const n of S.novas) n.k = Math.exp(-n.t * 0.16); for (let i = 0; i < 2; i++) { const n = S.novas[S.novas.length - 1 - i], A = room.U.uShell.value[i], K = room.U.uShellC.value[i]; if (!n) { K.setRGB(0, 0, 0); continue; } V.set(...n.p).applyMatrix4(stage.matrixWorld); A.set(V.x, V.y, V.z, W.shell(n)); K.copy(water(n.hue + 0.05, 0.6, 0.62)).multiplyScalar(1.3 * n.k); }
  let oc = 0; for (const w of [...S.worlds].sort((a, b) => b.r - a.r)) if (w.star !== 1 && !w.cut && !w.sunk && oc < NO) { V.set(...w.p).applyMatrix4(stage.matrixWorld); room.U.uO.value[oc++].set(V.x, V.y, V.z, w.r); } for (; oc < NO; oc++) room.U.uO.value[oc].w = 0;
  room.U.uShow.value = 1 - spaceNow; room.group.visible = spaceNow < 0.97;
  worlds.step(S, dt, stage, headS, shelf.extras); rubble.step(S); shells.step(S, W.shell, stage); fans.step(S, dt); sparks.step(dt, t, { hands: hs.map((h) => ({ p: h.p, v: h.v })), pulls: S.worlds.filter((w) => !w.sunk).sort((a, b) => b.r - a.r).slice(0, 5).map((w) => ({ p: w.p, r: w.r, g: 0.0105 * (w.star === 3 ? 4 : (w.r / 0.1) ** 3) })).concat(S.dark ? [{ p: S.dark.p, r: 0.001, g: 0.012 }] : []), onWater: (x, z) => sea.wave(x, z, 0.12) });
  if (!session && !testHands) for (const h of hs) lumps.add(h.p, 0.010, TONE[1], { look: 1, heat: h.pinch ? 1 : 0.2 }); lumps.end(); milk.step(dt, music, slow > 2 ? 8 : 12);
  renderer.render(scene, camera);

  const cpu = performance.now() - t0; perf.cpu += (cpu - perf.cpu) * 0.05; perf.max = Math.max(perf.max, cpu); perf.n++;
  if (ms - perf.at > 1000) { perf.fps = perf.n * 1000 / (ms - perf.at); perf.at = ms; perf.n = 0; if (session) { const hz = session.frameRate || 72; slow = perf.fps < hz * 0.85 ? Math.min(6, slow + 1) : Math.max(0, slow - 0.4); sparks.limit = slow > 4 ? 2200 : 4200; } }
  if (ms - lastTell > 3500) { lastTell = ms; const sun = S.worlds.filter((w) => w.star === 1).length; if (session) music.tell('cosmos_status', { space, fps: +perf.fps.toFixed(1), dropped: perf.drop, rate: session.frameRate || 0, cpuMs: +perf.cpu.toFixed(1), cpuMax: +perf.max.toFixed(1), worlds: S.worlds.length, suns: sun, crumbs: S.crumbs.length, sparks: sparks.alive, atoms: S.atoms.length, cellsNow: S.cells.length, puffs: clouds.list.length, milk: milk.name.slice(0, 40), milkMs: Math.round(milk.ms), bright: +bright.toFixed(2), ...total, moves: { ...moves }, hands: hs.length, live: music.live, bpm: Math.round(60 / music.period) }); perf.drop = 0; perf.max = 0; $('beat').textContent = music.live ? `Hearing your music · ${Math.round(60 / music.period)} beats a minute` : music.ext ? 'Listening to the room' : 'No music playing on the Mac'; }
}
renderer.setAnimationLoop(frame);
addEventListener('error', (e) => music.tell('js_error', { where: 'cosmos', message: String(e.message).slice(0, 300) })); addEventListener('unhandledrejection', (e) => music.tell('js_error', { where: 'cosmos', message: String(e.reason).slice(0, 300) }));
if (Q.has('mock')) room.mock('./mock.json').then(() => setSpace(0));
window.__cosmos = { W, S, music, gest, worlds, rubble, sparks, sea, fluid, clouds, holes, oddLook, fans, dome, room, milk, sky, shelf, L, stage, camera, renderer, scene, perf, setSpace, model, isGas, set hands(h) { testHands = h; }, get bright() { return bright; } };
