import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHands } from '../hands.js?v=19';
import { createWorld, GAMES } from './sim.js?v=6';
import { createMusic } from './music.js?v=11';
import { createCounts } from '../counts.js?v=1';
import { createHole, noiseTexture } from './hole.js?v=5';
import { createStreaks, createTrails, createLumps, createSky } from './light.js?v=4';
import { createGestures } from './gestures.js?v=5';
import { createNet } from './net.js?v=5';
import { createSounds } from '../sounds.js?v=12';
import { createLabel } from './label.js?v=1';
import { createBot } from './bot.js?v=2';

const Q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), clamp = THREE.MathUtils.clamp, C = (h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);
THREE.ColorManagement.enabled = false;
const rnd = (a = 1, b = 0) => b + (a - b) * Math.random();

// each burst moves on to the next set of colours. tones: one for each seat round the hole
const PALETTES = [
  { hot: '#fff1d8', mid: '#ff9a4a', cool: '#a8324a', gasA: '#23407c', gasB: '#7a3560', tones: ['#6fd0ff', '#ffb066', '#ff7d92', '#b7a2ff'] },
  { hot: '#eafcff', mid: '#58c8e8', cool: '#2b52b8', gasA: '#124a5c', gasB: '#5a3f9a', tones: ['#ffb79a', '#7fe3f2', '#9db4ff', '#a5f0c4'] },
  { hot: '#fff0f4', mid: '#f27fae', cool: '#6a3cb4', gasA: '#5a2a78', gasB: '#1c5a7a', tones: ['#8fe0dc', '#ff9cc4', '#c9a2ff', '#ffd08a'] },
  { hot: '#fbffe8', mid: '#a8dc78', cool: '#1f7f78', gasA: '#1c5a48', gasB: '#80602c', tones: ['#ff9f8a', '#bdf08e', '#7fe6d0', '#ffe08a'] },
  { hot: '#fffaf0', mid: '#e8c48c', cool: '#5668a8', gasA: '#33467e', gasB: '#6e4636', tones: ['#9cc2ff', '#ffdca6', '#ffa58f', '#c4e6b0'] },
].map((p) => ({ ...Object.fromEntries(Object.entries(p).filter(([k]) => k !== 'tones').map(([k, v]) => [k, C(v)])), tones: p.tones.map(C) }));

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); renderer.setClearColor(0x000000, 0); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local'); document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), stage = new THREE.Group(); scene.add(stage);      // stage: the shared frame, the hole at its middle
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.03, 200); camera.position.set(0, 0.28, 1.2); camera.lookAt(0, -0.02, 0);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const noise = noiseTexture(), sky = createSky(scene, renderer, noise);
const hole = createHole({ noise, sky: sky.U, bare: true }); stage.add(hole.mesh);
const mini = createHole({ noise, sky: sky.U, scale: 0.085 }); mini.mesh.renderOrder = 18; mini.mesh.visible = false; stage.add(mini.mesh);
const U = { uHole: { value: new THREE.Vector3() }, uTime: { value: 0 }, uNoise: { value: noise }, uKick: { value: 0 } }; sky.lens(U.uHole, hole.U.uTab);
const streaks = createStreaks(stage, U), trails = createTrails(stage, U), lumps = createLumps(stage, U, 96);
const music = createMusic(), W = createWorld((Math.random() * 1e9) | 0); let ME = 'me'; W.join(ME);
const net = createNet({ W, music, me: ME, onMe: (id) => { ME = id; }, onEvent: (e) => happened(e), onSeat: (lost) => sit(lost), onAlign: lineUp, onMove: (d) => { stage.position.add(new THREE.Vector3(...d).applyQuaternion(stage.quaternion)); stage.updateMatrixWorld(true); } });
music.fx = createSounds({ ear: () => [headS, [-headS[0], 0, -headS[2]]], on: true }); music.connect(); if (music.online) import('./code.js?v=3').then((m) => m.askCode(music, net));
const bot = Q.has('bot') ? createBot(W) : null;
let pal = PALETTES[0], look = { hot: pal.hot.clone(), mid: pal.mid.clone(), cool: pal.cool.clone() };
const tone = (i) => pal.tones[(i || 0) % 4];
sky.paint(pal, 0); sky.step(9, camera.position);

// ---- hands -------------------------------------------------------------------------------
const model = createHands({ uPulse: U.uKick, THREE, loader: { loadAsync: (u) => new GLTFLoader().loadAsync(u.replace('./hands/', '../hands/')) }, parent: scene, reflect() {}, uTime: U.uTime, skyUniforms: {},
  glslMdSky: 'vec3 mdSky(vec3 d) { return vec3(0.05, 0.07, 0.14); } vec3 seaFog(vec3 c, vec3 w) { return c; }' });
const moves = { punch: 0, chop: 0, palm: 0 };
const gest = createGestures((s) => { moves[s.kind]++; net.strike(s); });
const inv = new THREE.Matrix4(), tv = new THREE.Vector3(), toStage = (v) => tv.set(v.x, v.y, v.z).applyMatrix4(inv).toArray();
const head = new THREE.Vector3(), headDir = new THREE.Vector3(), headS = [0, 0.28, 1.2];

// ---- your room or space: the same session, the backdrop fades --------------------------------
let space = 1, spaceNow = 1, session = null, needCentre = 0, hiddenAt = 0;
const setSpace = (s) => { space = s; if (Q.has('hands')) model.setStyle(s ? Q.get('hands') : 'real'); else model.wear(s ? 'space' : 'room'); };
setSpace(1);
function centre() {                    // the hole goes in front of whoever is wearing it, a little below the eyes
  const f = tv.set(headDir.x, 0, headDir.z); if (f.lengthSq() < 1e-4) return; f.normalize();
  stage.position.set(head.x + f.x * 1.2, head.y - 0.28, head.z + f.z * 1.2); stage.rotation.y = Math.atan2(-f.x, -f.z) - seatAngle(); stage.updateMatrixWorld(true);
}
// everyone sees the hole in front of them, turned so that the others sit across it, or to the sides
const seatAngle = () => [0, Math.PI, Math.PI / 2, -Math.PI / 2][(W.state.players[ME]?.seat || 0) % 4];
let sat = 0;
function sit(lost) {
  if (net.with() || (!lost && sat === seatAngle())) return; sat = seatAngle();
  if (session) { if (lost) needCentre = Math.max(needCentre, 0.1); else if (needCentre <= 0) centre(); } else { stage.rotation.y = -sat; stage.updateMatrixWorld(true); }
  streaks.clear(); trails.clear();
}
// two people touched fingertips: turn and move our copy of the hole until those points are the same points
function lineUp(mine, theirs) {
  const V = (p) => new THREE.Vector3(...p), a = V(mine.a).applyMatrix4(stage.matrixWorld), b = V(mine.b).applyMatrix4(stage.matrixWorld), c = V(theirs.a), d = V(theirs.b), gap = +a.distanceTo(b).toFixed(3);
  stage.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) - Math.atan2(d.x - c.x, d.z - c.z);
  stage.position.copy(a.add(b).multiplyScalar(0.5).sub(c.add(d).multiplyScalar(0.5).applyQuaternion(stage.quaternion))); stage.updateMatrixWorld(true);
  needCentre = 0; sat = seatAngle(); streaks.clear(); trails.clear(); music.tell('play_aligned', { yaw: +stage.rotation.y.toFixed(3), gap });
}
async function enter(inSpace) {
  music.wake();
  if (session) { session.end().catch(() => {}); return; }
  if (!navigator.xr) return;
  const ar = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  try {
    session = await navigator.xr.requestSession(ar ? 'immersive-ar' : 'immersive-vr', { optionalFeatures: ['hand-tracking'] });
  } catch (e) { $('note').textContent = `The headset said no: ${e.message}`; session = null; return; }
  if (session.updateTargetFrameRate && (!session.supportedFrameRates || [...session.supportedFrameRates].includes(72))) session.updateTargetFrameRate(72).catch(() => {});
  setSpace(inSpace || !ar ? 1 : 0); spaceNow = space; needCentre = 0.7;
  session.addEventListener('end', () => { session = null; model.hide('left'); model.hide('right'); stage.position.set(0, 0, 0); stage.rotation.set(0, 0, 0); camera.position.set(0, 0.28, 1.2); camera.lookAt(0, -0.02, 0); setSpace(1); net.leave(); net.mine = null; sat = 0; W.start('lobby'); music.tell('play_exit'); });
  // taken off and passed on: the next person starts from the beginning, with the hole in front of them
  session.addEventListener('visibilitychange', () => { if (session?.visibilityState === 'visible') { if (hiddenAt && music.now() - hiddenAt > 4) { const company = net.on && net.ids.length > 1; if (!net.with() || !company) needCentre = 0.8; if (!company) W.start('lobby'); } hiddenAt = 0; } else hiddenAt = music.now(); });
  renderer.xr.setFoveation(0.6);
  await renderer.xr.setSession(session); renderer.xr.getReferenceSpace()?.addEventListener?.('reset', () => { needCentre = 0.3; });
  W.start('lobby'); if (!Q.has('solo')) net.join(); music.tell('play_enter', { mode: ar ? 'immersive-ar' : 'immersive-vr', space });
}
$('room').onclick = () => enter(false); $('space').onclick = () => enter(true);
navigator.xr?.isSessionSupported?.('immersive-ar').then((ok) => { if (!ok) $('room').disabled = true; }).catch(() => {});
if (!navigator.xr) for (const b of ['room', 'space']) $(b).disabled = true;

// ---- a mouse is a hand too, for trying things on a computer ------------------------------------
const mouse = { x: 0, y: -0.2, down: false, fist: false, on: false };
renderer.domElement.addEventListener('pointermove', (e) => { mouse.on = true; mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2; });
renderer.domElement.addEventListener('pointerdown', (e) => { music.wake(); if (e.button === 2) mouse.fist = true; else mouse.down = true; });
addEventListener('pointerup', () => { mouse.down = mouse.fist = false; }); renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
navigator.xr?.isSessionSupported?.('immersive-vr').then((ok) => document.documentElement.classList.toggle('flat', !ok)).catch(() => {}); if (!navigator.xr) document.documentElement.classList.add('flat');
const counts = createCounts({ relay: document.documentElement.dataset.relay, version: +(new URL(import.meta.url).searchParams.get('v') || 0), place: 'games' }); music.count = counts.note; counts.line($('counts')); (navigator.xr?.isSessionSupported?.('immersive-vr') || Promise.resolve(false)).catch(() => false).then((ok) => counts.opened(ok));
for (const b of document.querySelectorAll('[data-game]')) b.onclick = () => { music.wake(); net.start(b.dataset.game); };
addEventListener('keydown', (e) => { const g = { 1: 'feed', 2: 'rally', 3: 'slice', 0: 'lobby' }[e.key]; if (g) { music.wake(); net.start(g); } if (e.key === 'v') setSpace(space ? 0 : 1); if (e.key === 'h') $('panel').classList.toggle('off'); });

let testHands = null;
function readHands(frame, dt) {
  inv.copy(stage.matrixWorld).invert();
  if (testHands) { for (const s of ['left', 'right']) { const h = testHands[s]; if (h) gest.feel(s, h, headS, dt); else gest.read(s, null); } return; }
  const ref = session && renderer.xr.getReferenceSpace(), seen = {};
  if (frame && ref) for (const src of session.inputSources) {
    const side = src.handedness; if (side !== 'left' && side !== 'right') continue;
    if (src.hand && frame.getJointPose) {
      const J = {}, P = {}, R = {}, D = {}; let any = false;
      for (const [name, sp] of src.hand) { const q = frame.getJointPose(sp, ref); if (!q) continue; any = true; const t = q.transform; P[name] = new THREE.Vector3(t.position.x, t.position.y, t.position.z); R[name] = new THREE.Quaternion(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w); D[name] = q.radius || 0.008; J[name] = toStage(P[name]); }
      if (any) { seen[side] = 1; model.pose(side, P, R, D); gest.read(side, J, headS, dt); }
    } else if (src.gripSpace) {                                    // controllers work as hands: trigger pinches, grip makes a fist
      const q = frame.getPose(src.gripSpace, ref); if (!q) continue; seen[side] = 1;
      const p = toStage(q.transform.position), f = unitTo(p); gest.feel(side, { p, tip: p, pinchAt: p, n: f, fwd: [0, 1, 0], fist: src.gamepad?.buttons[1]?.value || 0, pinch: (src.gamepad?.buttons[0]?.value || 0) > 0.5 }, headS, dt);
    }
  }
  if (!session && mouse.on) {
    const r = tv.set(mouse.x, mouse.y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(0.58).add(camera.position), p = toStage(r);
    seen.right = 1; gest.feel('right', { p, tip: p, pinchAt: p, n: unitTo(p), fwd: [0, 1, 0], fist: mouse.fist ? 1 : 0, pinch: mouse.down }, headS, dt);
  }
  for (const s of ['left', 'right']) if (!seen[s]) { gest.read(s, null); model.hide(s); }
}
const unitTo = (p) => { const l = Math.hypot(...p) || 1; return p.map((x) => -x / l); };

// ---- choosing a game: things to touch, not words ---------------------------------------------
const names = createLabel(stage);
// what each bubble is, said when a finger comes near it
const SAY = { feed: () => ['Feed', 'Throw light into the black hole'], rally: () => ['Rally', 'Keep the comet flying'], slice: () => ['Slice', 'Cut the light on the beat'], space: () => (space ? ['Your room', 'Play where you are'] : ['Space', 'Leave the room']) };
const ICONS = [...GAMES, 'space']; const menu = { show: 0, hold: 0, at: ICONS.map(() => [0, 0, 0]), near: ICONS.map(() => 0), cool: 1, palm: 0 };
function menus(dt, t) {
  const S = W.state, L = gest.hands.left, lobby = S.game === 'lobby', { f, r } = W.facing(ME);
  const up = L && !L.pinch && L.fist < 0.45 && L.n[1] > 0.72 && Math.hypot(...L.v) < 0.45 && L.p[1] > headS[1] - 0.55;
  menu.palm = up ? menu.palm + dt : Math.max(0, menu.palm - dt * 3); if (menu.palm > 1.2) menu.palm = 1.2;
  const on = lobby || menu.palm > 0.7; menu.show += ((on ? 1 : 0) - menu.show) * (1 - Math.exp(-dt * 7)); menu.cool = net.touching ? Math.max(menu.cool, 0.6) : menu.cool - dt;
  mini.mesh.visible = menu.show > 0.03; if (menu.show < 0.03) return;
  let close = null, cd = lobby ? 0.085 : 0.055;
  ICONS.forEach((name, i) => {
    const x = (i - (ICONS.length - 1) / 2) * (lobby ? 0.135 : 0.082), k = lobby ? 1 : 0.62;
    const goal = lobby ? W.place(ME, x, -0.22 + Math.sin(t * 0.9 + i) * 0.006, 0.50 - x * x * 0.8) : L ? [L.p[0] + r[0] * x, L.p[1] + 0.12, L.p[2] + r[2] * x] : menu.at[i];
    const a = menu.at[i]; if (menu.show < 0.1) a.splice(0, 3, ...goal); else for (let q = 0; q < 3; q++) a[q] += (goal[q] - a[q]) * (1 - Math.exp(-dt * 10));
    let touch = false, pinched = false;
    for (const s of ['left', 'right']) { const h = gest.hands[s]; if (!h || (!lobby && s === 'left')) continue; const d = Math.min(Math.hypot(...h.tip.map((v, q) => v - a[q])), Math.hypot(...h.pinchAt.map((v, q) => v - a[q]))); if (d < cd && menu.show > 0.7) { cd = d; close = [name, a]; } if (d < 0.045 * (k + 0.2)) { touch = true; if (h.pinch) pinched = true; } }
    menu.near[i] = touch && menu.cool <= 0 && menu.show > 0.7 ? menu.near[i] + dt : Math.max(0, menu.near[i] - dt * 4);
    if (pinched && menu.cool <= 0) menu.near[i] = 1; const n = clamp(menu.near[i] / 0.75, 0, 1), sz = k * menu.show * (1 + n * 0.25), c = pal.tones[i % 4];
    lumps.add(a, 0.040 * sz, c, { look: 4, heat: 0.2 + n, seed: i * 0.2, alpha: menu.show });
    if (name === 'feed') { mini.mesh.position.set(...a); mini.mesh.scale.setScalar(1); mini.U.uRs.value = 0.0033 * sz; mini.U.uSize.value = 0.05 * sz; mini.U.uFade.value = menu.show; }
    if (name === 'rally') { const p = [a[0] + Math.cos(t * 3.1) * 0.021 * sz * r[0], a[1] + Math.sin(t * 3.1) * 0.021 * sz, a[2] + Math.cos(t * 3.1) * 0.021 * sz * r[2]]; lumps.add(p, 0.0062 * sz, c, { look: 1, heat: 0.8 }); if (lobby) trails.push('icon', p, 0.004, c, 0.9); }
    if (name === 'slice') { const q = (t * 0.55) % 1, open = q > 0.45 ? Math.sin((q - 0.45) / 0.55 * Math.PI) * 0.011 * sz : 0; for (const s of open ? [-1, 1] : [0]) lumps.add([a[0] + r[0] * open * s, a[1] + open * s * 0.5, a[2] + r[2] * open * s], (open ? 0.0095 : 0.0115) * sz, c, { look: 2, heat: 0.7, axis: [r[0] * 0.5, -0.86, r[2] * 0.5], stretch: open ? 1.7 : 2.0 }); }
    if (name === 'space') for (let s = 0; s < 5; s++) { const q = s * 2.4 + t * 0.2, rr = space ? 0.010 : 0.022; lumps.add([a[0] + Math.cos(q) * rr * r[0] * sz, a[1] + Math.sin(q * 1.3) * rr * sz, a[2] + Math.cos(q) * rr * r[2] * sz], 0.0022 * sz, pal.hot, { look: 1, heat: 0.4 }); }
    if (n >= 1) { menu.near[i] = 0; menu.cool = 1.2; if (name === 'space') { setSpace(space ? 0 : 1); music.play('grab'); } else { menu.palm = 0; net.start(name); } music.tell('play_pick', { name, by: lobby ? 'lobby' : 'palm' }); }
  });
  if (close) names.say(...SAY[close[0]](), [close[1][0], close[1][1] + (lobby ? 0.078 : 0.055), close[1][2]]);
}

// ---- numbers, only for the score -------------------------------------------------------------
const cv = Object.assign(document.createElement('canvas'), { width: 512, height: 192 }), cx = cv.getContext('2d'), ctex = new THREE.CanvasTexture(cv);
const num = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.12), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { t: { value: ctex }, a: { value: 0 } },
  vertexShader: 'varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 q; uniform sampler2D t; uniform float a; void main() { gl_FragColor = vec4(texture2D(t, q).rgb * a, 0.0); }' }));
num.renderOrder = 20; stage.add(num); const shown = { n: null, a: 0, pop: 0, keep: 0 };
// one number, or one for each player in their own colour
function digits(list) {
  const key = JSON.stringify(list); if (key === shown.n) return; shown.n = key; const css = (c) => `rgb(${['r', 'g', 'b'].map((k) => Math.round(255 * (c[k] * 0.5 + 0.5))).join()})`, size = list.length > 2 ? 100 : list.length > 1 ? 125 : 150;
  cx.shadowBlur = 0; cx.fillStyle = '#000'; cx.fillRect(0, 0, 512, 192); cx.font = `200 ${size}px "Helvetica Neue", system-ui, sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.shadowBlur = 16;
  list.forEach(([n, c], i) => { cx.fillStyle = css(c); cx.shadowColor = css(c); cx.fillText(String(n), 256 + (i - (list.length - 1) / 2) * 440 / list.length, 100); }); ctex.needsUpdate = true;
}
const seated = () => Object.values(W.state.players).sort((a, b) => a.seat - b.seat);
const scores = (all) => { const l = seated(), S = W.state; return l.length > 1 && (all || S.game === 'slice') ? (all ? l : [S.players[ME]]).map((p) => [p.score, tone(p.tone)]) : [[S.score, pal.mid]]; };

// ---- what just happened, as light and sound ------------------------------------------------------
const ball = (p, c, n, speed, life, w = 0.0016, k = 1, b = 1, v = [0, 0, 0]) => { for (let i = 0; i < n; i++) { const z = rnd(1, -1), a = rnd(6.283), q = Math.sqrt(1 - z * z), s = speed * (0.25 + 0.75 * Math.sqrt(Math.random())); streaks.add(p[0], p[1], p[2], v[0] + Math.cos(a) * q * s, v[1] + z * s, v[2] + Math.sin(a) * q * s, c, life * rnd(1.2, 0.5), w, k, b); } };
const perp = (d) => { const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], r = new THREE.Vector3(...a).cross(new THREE.Vector3(...d)).normalize(), u = new THREE.Vector3(...d).cross(r); return [r.toArray(), u.toArray()]; };
let flash = 0, bump = 0, drain = 0;
const best = JSON.parse(localStorage.getItem('pinchers.best') || '{}');
function happened(e) {
  const c = tone(e.tone), pan = e.p ? clamp(e.p.reduce((s, x, i) => s + x * W.facing(ME).r[i], 0) * 1.4, -0.9, 0.9) : 0;
  music.play(e.type, { ...e, pan });
  if (e.type === 'strike') {
    const d = e.d, n = e.n, [a, b] = perp(d);
    if (e.kind === 'chop') for (let i = 0; i < 130; i++) { const s = rnd(1, -1), v = 2.7 * e.power * (1 - s * s * 0.45) * rnd(1, 0.72); streaks.add(e.p[0] + n[0] * s * 0.13, e.p[1] + n[1] * s * 0.13, e.p[2] + n[2] * s * 0.13, d[0] * v + n[0] * s * 0.5, d[1] * v + n[1] * s * 0.5, d[2] * v + n[2] * s * 0.5, c, rnd(0.75, 0.3), 0.0013, 1, 0.9); }
    else { const wide = e.kind === 'palm' ? 1.25 : 0.42, m = e.kind === 'palm' ? 190 : 150; for (let i = 0; i < m; i++) { const q = rnd(6.283), s = Math.sqrt(Math.random()) * wide, v = (e.kind === 'palm' ? 1.9 : 3.2) * e.power * rnd(1, 0.7), x = Math.cos(q), y = Math.sin(q), o = e.kind === 'palm' ? 0.05 : 0.025; const k = [0, 1, 2].map((j) => a[j] * x + b[j] * y); streaks.add(e.p[0] + k[0] * o, e.p[1] + k[1] * o, e.p[2] + k[2] * o, d[0] * v + k[0] * s, d[1] * v + k[1] * s, d[2] * v + k[2] * s, c, rnd(0.8, 0.35), 0.0015, 1, 0.8); } }
  } else if (e.type === 'cut') {
    const a = new THREE.Vector3(...e.axis).normalize(), d = new THREE.Vector3(...e.d), o = d.clone().cross(a).normalize(); if (e.note) for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 70; i++) { const q = rnd(1, -1) * 0.055, v = rnd(1.3, 0.25), z = rnd(0.6, 0.1); streaks.add(e.p[0] + a.x * q, e.p[1] + a.y * q, e.p[2] + a.z * q, o.x * v * s * 0.7 + d.x * z + a.x * q * 8, o.y * v * s * 0.7 + d.y * z + a.y * q * 8, o.z * v * s * 0.7 + d.z * z + a.z * q * 8, c, rnd(1, 0.35), 0.0016, 1, 1.1); }
    ball(e.p, pal.hot, e.perfect ? 60 : 22, 0.9, 0.5, 0.0012);
    if (e.note) bump = Math.min(1, bump + 0.25);
  } else if (e.type === 'pop') { ball(e.p, c, 130, 1.7, 0.9, 0.0017, 1, 1.1, e.d.map((x) => x * 0.6)); ball(e.p, pal.hot, e.perfect ? 60 : 24, 0.8, 0.5, 0.0013); bump = Math.min(1, bump + 0.4); }
  else if (e.type === 'catch') { for (let i = 0; i < 90; i++) { const q = rnd(6.283), s = 0.35; streaks.add(e.p[0], e.p[1], e.p[2], Math.cos(q) * s * rnd(1, 0.4), rnd(0.55, 0.05), Math.sin(q) * s * rnd(1, 0.4), c, rnd(1.6, 0.8), 0.0014, 1, 0.9); } }
  else if (e.type === 'hit') { ball(e.p, c, 90, 1.1, 0.8, 0.0016, 1, 1, e.d.map((x) => x * 1.4)); ball(e.p, pal.hot, e.perfect ? 90 : 25, 1.5, 0.5, 0.0013); bump = Math.min(1, bump + (e.perfect ? 0.7 : 0.4)); }
  else if (e.type === 'meet') { if (e.far) for (let i = 0; i < 260; i++) { const q = rnd(6.283), v = rnd(1.5, 0.8); streaks.add(Math.cos(q) * 0.12, 0, Math.sin(q) * 0.12, Math.cos(q) * v, rnd(0.2, -0.2), Math.sin(q) * v, c, rnd(1.8, 0.8), 0.0017, 1, 1); } else { ball(e.p, c, 160, 1.0, 1.4); ball(e.p, pal.hot, 90, 0.6, 1.0, 0.0013); } }
  else if (e.type === 'make' || e.type === 'grab') ball(e.p, c, 14, 0.25, 0.5, 0.0012);
  else if (e.type === 'throw') ball(e.p, c, 26, 0.35, 0.7, 0.0014, 0, 0.9, e.v.map((x) => x * 0.8));
  else if (e.type === 'knock' || e.type === 'split' || e.type === 'fade') ball(e.p, c, 40, 0.7, 0.7);
  else if (e.type === 'lap') ball(e.p, pal.hot, 16 + e.n * 6, 0.35, 0.8, 0.0013);
  else if (e.type === 'eat') {       // torn into a stream that winds once round before it is gone
    const l = Math.hypot(...e.p) || 1, x = e.p[0] / l, z = e.p[2] / l; for (let i = 0; i < 90; i++) { const a = rnd(0.5, -0.5), rr = 0.15 + rnd(0.12), cs = Math.cos(a), sn = Math.sin(a), px = x * cs - z * sn, pz = x * sn + z * cs, v = Math.sqrt(0.62 / rr) * rnd(1.12, 0.92); streaks.add(px * rr, rnd(0.012, -0.012), pz * rr, pz * v, 0, -px * v, i % 3 ? c : pal.hot, rnd(1.6, 0.6), 0.0018, 0, 1.2); }
    bump = Math.min(1.2, bump + 0.35);
  } else if (e.type === 'burst') {
    flash = 0.55 + 0.45 * e.power; drain = 0; pal = PALETTES[e.palette % PALETTES.length]; sky.paint(pal, e.palette); trails.clear();
    const m = Math.round(1100 + 1500 * e.power); for (let i = 0; i < m; i++) { const q = rnd(6.283), up = Math.random() < 0.24 ? (Math.random() < 0.5 ? -1 : 1) : 0, y = up ? up * rnd(1, 0.85) : rnd(0.16, -0.16) + (Math.random() < 0.2 ? rnd(0.9, -0.9) : 0), h = Math.sqrt(Math.max(0, 1 - y * y)) * (up ? 0.25 : 1), v = rnd(3.4, 0.7) * (0.7 + 0.5 * e.power), co = Math.random() < 0.3 ? pal.hot : pal.tones[(Math.random() * 4) | 0]; streaks.add(Math.cos(q) * h * 0.1, y * 0.1, Math.sin(q) * h * 0.1, Math.cos(q) * h * v, y * v, Math.sin(q) * h * v, co, rnd(4.6, 1.6), 0.0021, 2, 1.15); }
    const g = W.state.game; if (g === 'rally' || g === 'slice') { const old = best[g] || 0; best[g] = Math.max(old, e.score); localStorage.setItem('pinchers.best', JSON.stringify(best)); digits(scores(true)); shown.keep = 4.6; }
    music.tell('play_burst', { game: g, score: e.score, hits: W.state.hits, best: W.state.best, round: W.state.round, moves: { ...moves } });
  } else if (e.type === 'start') { trails.clear(); music.tell('play_start', { game: e.game }); $('panel').dataset.game = e.game; }
  else if (e.type === 'miss') music.tell('play_miss', { lives: e.lives });
}

// ---- each frame ------------------------------------------------------------------------------------
let want = 1900, slow = 0, spinT = 0, last = 0, owed = 0, lastTell = 0; const perf = { n: 0, at: 0, fps: 0, drop: 0, cpu: 0, max: 0 };
const T = { size: 0, out: 9, heat: 0.5 };
function frame(ms, xr) {
  const t0 = performance.now(), dt = clamp((ms - last) / 1000 || 0.014, 0.001, 0.05); if (session && ms - last > 21) perf.drop++; last = ms;
  const cam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
  if (xr && session) { const p = xr.getViewerPose(renderer.xr.getReferenceSpace()); if (p) { const q = p.transform.orientation; head.copy(p.transform.position); headDir.set(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)); } } else { cam.getWorldPosition(head); cam.getWorldDirection(headDir); }
  if (needCentre > 0 && session) { needCentre -= dt; if (needCentre <= 0) { centre(); net.recentred(); sat = seatAngle(); streaks.clear(); trails.clear(); menu.show = 0; } }
  stage.updateMatrixWorld(true); inv.copy(stage.matrixWorld).invert(); headS.splice(0, 3, ...toStage(head)); if (Math.hypot(headS[0], headS[2]) < 0.05) headS[2] = 0.05;
  music.update(dt); readHands(xr, dt);
  // the rules run on the music's clock, so a beat means the same to both
  const t = music.now(), S0 = W.state, off = t - S0.t, clock = { period: music.period, kick: music.kick, beat: (x) => music.beat(x + off), after: (x) => music.after(x + off) - off };
  net.beforeStep(dt, headS.slice(), { ...gest.hands }); if (net.host) { bot?.step(dt); W.step(dt, clock); } else W.follow(dt); net.afterStep(dt);
  const S = W.state; for (const e of W.events) happened(e); W.events.length = 0;

  if (S.palette % PALETTES.length !== PALETTES.indexOf(pal)) { pal = PALETTES[S.palette % PALETTES.length]; sky.paint(pal, S.palette); }      // joined after a burst
  if (net.tips) for (const p of [net.tips.a, net.tips.b]) if (Math.random() < 0.6) ball(p, pal.hot, 3, 0.25 + net.tipping * 0.5, 0.5, 0.0012);
  // the music and the game move the hole
  U.uTime.value += dt; bump *= Math.exp(-dt * 3.2); flash *= Math.exp(-dt * 1.5); const kick = Math.max(music.kick, bump);
  const sw = S.phase === 'swallow' ? clamp(S.pt / 2.6, 0, 1) : 0, full = S.game === 'feed' ? S.charge : S.game === 'lobby' ? 0.25 : clamp(0.2 + S.streak / 24, 0, 1);
  T.out += ((sw ? 10.5 - 7.6 * sw : 8.4 + 2.9 * full + music.bass * 0.7) - T.out) * (1 - Math.exp(-dt * (sw ? 6 : 2.2))); T.heat += ((sw ? 0.9 + sw : 0.28 + 0.72 * full + music.bass * 0.35) - T.heat) * (1 - Math.exp(-dt * 3));
  spinT += dt * (0.75 + 1.1 * music.bass + full * 0.6 + sw * 4);
  const h = hole.U; h.uTime.value = spinT; h.uOut.value = T.out; h.uHeat.value = T.heat; h.uKick.value = kick * (1 - sw); h.uFlash.value = flash; h.uRs.value = 0.0385 * (1 + sw * sw * 0.35 + 0.02 * kick);
  h.uMark.value = S.phase === 'play' && (S.game === 'feed' || S.game === 'slice') ? Math.max(0.002, S.charge) : 0; h.uTilt.value.set(Math.sin(t * 0.05) * 0.10, 1, 0.06 + Math.cos(t * 0.041) * 0.05).normalize();
  for (const k of ['hot', 'mid', 'cool']) look[k].lerp(pal[k], 1 - Math.exp(-dt * 1.6)); hole.colors(look); mini.colors(look); mini.U.uTime.value = t; mini.U.uTilt.value.set(0.25, 1, 0.3).normalize(); mini.U.uHeat.value = 0.7; h.uTilt.value.applyQuaternion(stage.quaternion); mini.U.uTilt.value.applyQuaternion(stage.quaternion);
  stage.getWorldPosition(U.uHole.value); U.uKick.value = kick * (1 - sw);
  spaceNow += (space - spaceNow) * (1 - Math.exp(-dt * 2.2)); sky.U.uSpace.value = spaceNow; sky.U.uFlash.value = flash; sky.step(dt, head);

  // the slow river of light round it, thicker when there is more music
  const need = sw ? 0 : Math.min(60, Math.max(0, want * (0.75 + 0.4 * music.loud) - streaks.alive)) * 0.10; owed = Math.min(40, owed + need);
  while (owed > 1) { owed--; const a = rnd(6.283), r = 0.40 + 0.62 * Math.sqrt(Math.random()), v = Math.sqrt(0.62 / r) * rnd(1.03, 0.90), c = Math.random() < 0.5 ? look.mid : pal.tones[(Math.random() * 4) | 0]; streaks.add(Math.sin(a) * r, rnd(0.05, -0.05) * r + rnd(0.02, -0.02), Math.cos(a) * r, Math.cos(a) * v, rnd(0.05, -0.05), -Math.sin(a) * v, c, rnd(9, 4), 0.0011 + 0.0060 * Math.pow(Math.random(), 4), 0, 0.42 + 0.4 * Math.random() * Math.random()); }
  const hs = []; for (const p of Object.values(S.players)) for (const s of ['left', 'right']) { const q = p.hands[s]; if (q) hs.push({ p: q.pinch ? q.pinchAt : q.p, v: q.v, pinch: q.pinch, fist: q.fist, drag: q.pinch ? 0 : 1 }); }
  streaks.step(dt, t, { hands: hs, pull: 1 + sw * 5, flow: 1 + 0.45 * music.bass, kick: kick * (1 - sw), waves: S.waves });

  lumps.begin();
  const at = (o, p = o.p) => o.o ? p.map((x, i) => x + o.o[i]) : p, room = spaceNow < 0.5 && net.with();      // o.o: still gliding to where the other headset says it is
  for (const o of S.things) {
    const c = tone(o.tone), P = at(o), l = Math.hypot(...P) || 1, sp = Math.hypot(...o.v), away = P.map((x) => x / l), dir = sp > 0.05 ? o.v.map((x) => x / sp) : away;
    if (o.kind === 'blob') {
      const tide = clamp(0.045 / (l * l), 0, 2.4), held = o.held.length > 0;       // the nearer the hole, the longer it is drawn
      lumps.add(P, o.r * (1 - 0.25 * clamp((0.16 - l) * 10, 0, 1)), c, { look: 0, heat: clamp(0.2 + o.laps * 0.18, 0, 1), axis: o.axis || (tide > 0.35 ? away : dir), stretch: o.axis ? 1 + o.span * 3 : 1 + tide + (held ? 0 : sp * 0.12), seed: (o.id * 0.377) % 1 });
      trails.push(o.id, P, o.r * (0.55 + o.laps * 0.06), c, 0.8 + o.laps * 0.15);
    } else if (o.kind === 'comet') { lumps.add(P, o.r * (1 + 0.12 * kick), c, { look: 1, heat: o.mode === 'fly' && S.t > o.arrive - 0.3 ? 1 : 0.6, axis: dir, stretch: 1 + Math.min(1, sp * 0.18), seed: 0.3 }); trails.push(o.id, P, o.r * 0.85, c, 1.0); if (Math.random() < 0.6) streaks.add(...P, ...o.v.map((x) => x * 0.35 + rnd(0.12, -0.12)), c, rnd(1, 0.4), 0.0014, 1, 0.8);
      const wait = o.arrive - S.t; if (o.mode === 'fly' && o.to === ME && wait < 1.1 && wait > -0.1) lumps.add(W.place(ME, ...o.at), o.r * (1.35 + 2.4 * Math.max(0, wait)), c, { look: 4, heat: 0.5, seed: 0.6, alpha: clamp((1.1 - wait) * 2, 0, 0.9) }); }      // a bubble closes on the spot where it will be
    else {
      const { r } = W.facing(o.to), ax = [r[0] * o.axis?.[0] || 0, o.axis?.[1] ?? 1, r[2] * o.axis?.[0] || 0], grow = o.mode === 'serve' ? Math.min(1, o.age * 2) : clamp((S.t - o.from) / (o.arrive - o.from) * 1.5, 0.12, 1);
      const due = o.mode === 'fly' ? clamp(1 - Math.abs(S.t - o.arrive) * 3.2, 0, 1) : 0.5;
      if (o.kind === 'slice') lumps.add(P, o.r * grow, c, { look: 2, heat: 0.35 + 0.65 * due, axis: ax, stretch: 2.7, seed: 0.1 });
      else lumps.add(P, o.r * grow, c, { look: o.kind === 'burst' ? 3 : 4, heat: 0.3 + 0.7 * due, seed: (o.id * 0.377) % 1 });
      if (o.mode === 'fly') trails.push(o.id, P, o.r * 0.5 * grow, c, 0.55);
    }
  }
  if (S.game === 'rally' && S.phase !== 'swallow' && S.phase !== 'bloom') for (let i = 0; i < S.lives; i++) { const { f, r } = W.facing(ME); lumps.add([r[0] * (i - 1) * 0.055 - f[0] * 0.12, -0.20 + 0.004 * Math.sin(t * 2 + i), r[2] * (i - 1) * 0.055 - f[2] * 0.12], 0.009, pal.hot, { look: 1, heat: 0.4 }); }
  for (const p of Object.values(S.players)) {                                      // everybody else, as light
    if (p.id === ME) continue; const c = tone(p.tone), real = room && p.with; if (!real) lumps.add(at(p, p.head), 0.055, c, { look: 0, heat: 0.5, seed: 0.7 });      // sitting next to you in your own room: you can see them
    for (const s of ['left', 'right']) { const q = p.hands[s]; if (q) { const w = at(q); if (!real) lumps.add(w, 0.03, c, { look: 0, heat: 0.4, seed: 0.5 }); trails.push(p.id + s, w, real ? 0.006 : 0.014, c, 0.4); } }
  }
  for (const s of ['left', 'right']) { const q = gest.hands[s]; if (!q) continue; const v = Math.hypot(...q.v), c = tone(S.players[ME].tone); if (v > 0.7 && !q.pinch) trails.push('tip' + s, q.tip, 0.005 + Math.min(0.009, v * 0.003), c, 0.30); if (!session && !testHands) lumps.add(q.p, 0.012, c, { look: 1, heat: q.pinch ? 1 : 0.2 }); }
  menus(dt, t); names.step(dt, head);
  lumps.end(); trails.step(dt);

  // the score, small, over the hole; large when a game ends
  shown.keep -= dt; const live = S.phase === 'play' && ((S.game === 'rally' || S.game === 'slice') && S.hits > 0); if (live && shown.keep <= 0) { const was = shown.n; digits(scores(false)); if (shown.n !== was) shown.pop = 1; }
  shown.pop *= Math.exp(-dt * 6); const big = shown.keep > 0 && S.phase === 'bloom'; shown.a += ((big ? 1 : live ? 0.5 + 0.4 * shown.pop : 0) - shown.a) * (1 - Math.exp(-dt * 4)); num.material.uniforms.a.value = shown.a;
  num.visible = shown.a > 0.01; num.position.set(0, big ? 0.40 : 0.30, 0); num.scale.setScalar((big ? 2.1 : 0.8) * (1 + shown.pop * 0.12)); num.lookAt(head);

  renderer.render(scene, camera);
  // if the headset falls behind, the river thins before anything else does
  const cpu = performance.now() - t0; perf.cpu += (cpu - perf.cpu) * 0.05; perf.max = Math.max(perf.max, cpu); perf.n++;
  if (ms - perf.at > 1000) { perf.fps = perf.n * 1000 / (ms - perf.at); perf.at = ms; perf.n = 0; if (session) { const hz = session.frameRate || 72; slow = perf.fps < hz * 0.82 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 5) { want = Math.max(1100, want * 0.88); slow = 1; } else if (!slow) want = Math.min(1900, want + 8); } }
  if (ms - lastTell > 3500) { lastTell = ms; if (session) music.tell('play_status', { game: S.game, phase: S.phase, space, fps: +perf.fps.toFixed(1), dropped: perf.drop, rate: session.frameRate || 0, cpuMs: +perf.cpu.toFixed(1), cpuMax: +perf.max.toFixed(1), streaks: streaks.alive, want: Math.round(want), things: S.things.length, score: S.score, round: S.round, hits: S.hits, moves: { ...moves }, hands: ['left', 'right'].filter((s) => gest.hands[s]).length, live: music.live, bpm: Math.round(60 / music.period), sure: +music.sure.toFixed(2), players: net.count(), host: net.host, with: net.with(), lag: +(net.lag * 1000).toFixed(0), look: headDir.toArray().map((x) => +x.toFixed(2)) }); perf.drop = 0; perf.max = 0; $('beat').textContent = music.live ? `Hearing your music · ${Math.round(60 / music.period)} beats a minute` : (music.online ? 'No music: it keeps its own pulse' : 'No music playing on the Mac: it keeps its own pulse'); $('note').textContent = net.on && net.ids.length > 1 ? `${net.ids.length} players round the hole` : ''; }
}
// one bad moment must not stop everything: three.js only asks for the next picture when this one has come back
let stumbled = 0; const steady = (...a) => { try { frame(...a); } catch (e) { if (stumbled++ < 5) { console.error('frame', e); music.tell('js_error', { where: 'play', message: `frame: ${e?.message || e}`.slice(0, 300) }); } } };
renderer.setAnimationLoop(steady);
addEventListener('error', (e) => music.tell('js_error', { where: 'play', message: String(e.message).slice(0, 300) }));
addEventListener('unhandledrejection', (e) => music.tell('js_error', { where: 'play', message: String(e.reason).slice(0, 300) }));
if (Q.has('join')) net.join();                                   // a computer can sit in too
if (Q.get('game')) W.start(Q.get('game'));
window.__play = { W, net, music, gest, hole, streaks, lumps, trails, sky, menu, T, stage, camera, renderer, scene, perf, headS, setSpace, set hands(h) { testHands = h; }, get want() { return want; }, set want(v) { want = v; } };
