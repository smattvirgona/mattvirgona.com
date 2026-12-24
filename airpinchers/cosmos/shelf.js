// The shelf: turn your left palm to your face, as if it were a mirror, and it is there. The top row is small
// living things to pinch and pull out into the world; rest a finger on one and see-through hands act out how to
// make it yourself. The bottom row is what is around you: room or space, the sky, listening, how your hands look, starting over.
import * as THREE from 'three';

const C = (h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ss = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const THINGS = ['sun', 'hole', 'gate', 'pulsar', 'bubble'], AROUND = ['space', 'sky', 'ear', 'hand', 'clear'];
const SKIN = { sun: C('#ffb45a'), hole: C('#ff8a5a'), gate: C('#9cc8ff'), pulsar: C('#cfe0ff'), bubble: C('#a8ff9c') }, WARM = C('#ffb066'), BLUE = C('#8fc4ff'), PALE = C('#e8f0ff'), SKINS = { stars: C('#8a6cff'), real: C('#e8b48c'), monkey: C('#a8683a'), skeleton: C('#efe2c0'), brass: C('#f0b050'), frog: C('#6fe04a'), lava: C('#ff5a1e'), glass: C('#bfe6ff'), outline: C('#6fd0ff') }, RED = C('#ff9a70'), GREY = C('#7f8aa0');

export function createShelf({ W, S, gest, lumps, skins, holes, sparks, model, stage, look, act, tell }) {
  // small copies that only the drawing knows about; the rules never see them
  let nid = -1; const fake = (o) => ({ id: nid--, p: [0, 0, 0], v: [0, 0, 0], r: 0.016, star: 0, held: [], seed: 7.3, hue: 0.1, warm: 0.1, wet: 0.5, air: 0.4, axis: [0.2, 0.95, 0.2], ang: 0, spin: 0.6, marks: [], feel: [], ring: null, cut: null, life: null, squash: 1, squashD: [0, 1, 0], molten: 0, swell: 0, lit: 1, glow: 0, lived: 0, ...o });
  const F = { sun: fake({ star: 1, seed: 4, hot: 0.55 }), pulsar: fake({ star: 2, r: 0.007, seed: 5 }), inside: fake({ r: 0.008, inv: true, hue: 0.2, seed: 10.1 }), sky: fake({ r: 0.0165, life: 'fold', lifeT: 99, seed: 2 }), blob: fake({ raw: 1, r: 0.07, hue: 0.12, seed: 10.1, air: 0.7 }), star: fake({ star: 1, r: 0.07, seed: 4, hot: 0.5 }), dead: fake({ star: 2, r: 0.026, seed: 5 }) };
  const all = [...THINGS, ...AROUND], at = Object.fromEntries(all.map((k) => [k, [0, 0, 0]])), near = Object.fromEntries(all.map((k) => [k, 0])), M = { show: 0, t: 0, cool: 1, open: false, extras: [], at, demo: null }; let base = null, mini = 0, recent = null, now = 0;
  const put = (w, p, r, fade = 1) => { w.p = p; if (r) w.r = r; M.extras.push([w, p, fade]); };
  const hole = (p, r, k = 1) => { const h = holes[mini++]; if (!h) return; h.mesh.visible = true; h.mesh.position.set(...p); const U = h.U, q = r / 2.6; U.uRs.value = q; U.uSize.value = 15.4 * q; U.uOut.value = 8.6; U.uHeat.value = 0.7; U.uFade.value = k; U.uTilt.value.set(0.25, 0.93, 0.25).normalize(); };
  const beams = (p, ax, r, k) => { for (const s of [1, -1]) lumps.add(p.map((x, i) => x + ax[i] * s * r * 1.9), r * 0.42, PALE, { look: 2, heat: 0.9, axis: ax, stretch: 4.2, alpha: k }); };
  const spun = (t, w) => { const a = t * w; return [Math.cos(a) * 0.72, 0.62, Math.sin(a) * 0.72].map((x) => x / 1.14); };

  // ---- taking and touching ----
  W.intercept = (side, h) => { if (side !== 'right' || M.show < 0.6) return null; let b = null, bd = 0.036; for (const k of THINGS) { const d = dist(h.pinchAt, at[k]); if (d < bd) { bd = d; b = k; } } if (!b && recent && now - recent.t < 0.4) b = recent.k; if (b && M.cool <= 0) { M.t = 0; M.cool = 1.6; M.open = false; stop(); tell('cosmos_take', { what: b }); return b; } return base && dist(h.pinchAt, base) < 0.22 ? true : null; };

  M.step = (dt, t, head, dir, state) => {
    now = t; M.extras.length = 0; mini = 0; for (const h of holes) h.mesh.visible = false; for (const w of Object.values(F)) w.ang = (w.ang + w.spin * dt) % 6.283;
    const h = gest.hands.left, R = gest.hands.right; M.cool -= dt; let facing = 0, ok = false;
    if (h) { const to = head.map((x, i) => x - h.p[i]), l = Math.hypot(...to) || 1; facing = to.reduce((s, x, i) => s + x / l * h.n[i], 0); ok = l > 0.15 && l < (M.open ? 0.72 : 0.62) && !h.pinch && h.fist < 0.55 && facing > (M.open ? 0.50 : 0.76) && (M.open || Math.hypot(...h.v) < 0.45) && !S.worlds.some((w) => w.palm === 'left' || w.palm === 'both') && !S.gates.some((g) => g.held === 'left'); }
    M.t = ok && M.cool < 1 ? Math.min(0.9, M.t + dt) : Math.max(0, M.t - dt * 2.5); if (M.t > 0.42) { if (!M.open) tell('cosmos_shelf', {}); M.open = true; } else if (M.t < 0.12) M.open = false;
    M.show += ((M.open ? 1 : 0) - M.show) * (1 - Math.exp(-dt * 8)); play(dt, t, head, dir); if (M.show < 0.03) { base = null; return; }
    const f = Math.hypot(dir[0], dir[2]) || 1, r = [-dir[2] / f, 0, dir[0] / f];
    if (h) { const to = head.map((x, i) => x - h.p[i]), l = Math.hypot(...to) || 1, goal = [h.p[0] + to[0] / l * 0.045, h.p[1] + 0.205, h.p[2] + to[2] / l * 0.045]; if (!base || M.show < 0.12) base = goal; else { const busy = R && dist(R.tip, base) < 0.22, e = 1 - Math.exp(-dt * (busy ? 1.4 : 9)); base = base.map((x, i) => x + (goal[i] - x) * e); } }      // it holds still while the other hand is reaching
    if (!base) return; const s = M.show, lay = (row, y, gap) => row.forEach((k, i) => { const x = (i - (row.length - 1) / 2) * gap; at[k] = [base[0] + r[0] * x, base[1] + y + Math.sin(t * 1.1 + i) * 0.0015, base[2] + r[2] * x]; }); lay(THINGS, 0.034, 0.064); lay(AROUND, -0.034, 0.064);
    // closing the fingers moves the pinch, so what they were on a moment ago is what is meant
    if (R && !R.pinch) { let b = 0.042; for (const k of THINGS) { const d = Math.min(dist(R.pinchAt, at[k]), dist(R.tip, at[k])); if (d < b) { b = d; recent = { k, t }; } } }
    for (const k of all) { const top = THINGS.includes(k), need = top ? 0.65 : k === 'clear' ? 1.1 : 0.22, on = R && !R.pinch && M.cool <= 0 && s > 0.7 && dist(R.tip, at[k]) < 0.027; near[k] = on ? near[k] + dt : Math.max(0, near[k] - dt * 3); const n = clamp(near[k] / need, 0, 1); icon(k, at[k], s, n, t, r, state);
      if (n >= 1) { near[k] = top ? -1.5 : 0; if (top) start(k, head, dir); else { M.cool = 0.9; act(k); tell('cosmos_pick', { name: k }); } } }
  };
  function icon(k, p, s, n, t, r, state) {
    const z = s * (1 + 0.22 * n), off = (x, y, d = 0) => [p[0] + r[0] * x * z + r[2] * d * z, p[1] + y * z, p[2] + r[2] * x * z - r[0] * d * z]; skins.add(p, 0.0245 * z, SKIN[k] || BLUE, { look: 4, heat: 0.15 + n * 0.8, seed: 0.4, alpha: 0.55 * s });
    if (k === 'sun') put(F.sun, p, 0.0125 * z, s); else if (k === 'hole') hole(p, 0.0062 * z, s);
    else if (k === 'gate') { const q = (t * 0.5) % 1, a = off(-0.0095, 0.003), b = off(0.0095, -0.003); lumps.add(a, 0.0078 * z, BLUE, { look: 4, heat: 0.9 }); lumps.add(b, 0.0078 * z, WARM, { look: 4, heat: 0.9 }); const x = q < 0.42 ? [a, -0.012 + q * 0.028] : [b, (q - 0.42) * 0.028]; lumps.add([x[0][0] + r[0] * x[1] * z, x[0][1], x[0][2] + r[2] * x[1] * z], 0.0019 * z * (Math.abs(q - 0.42) < 0.05 ? 0.3 : 1), PALE, { look: 1, heat: 1 }); }
    else if (k === 'pulsar') { put(F.pulsar, p, 0.0042 * z, s); beams(p, spun(t, 2.6), 0.0046 * z, s); }
    else if (k === 'bubble') { skins.add(p, 0.0165 * z, SKIN.bubble, { look: 4, heat: 0.6, seed: 0.9, alpha: s }); put(F.inside, off(0, Math.sin(t * 1.3) * 0.004), 0.0066 * z, s); }
    else if (k === 'space') { if (state.space) for (let i = 0; i < 8; i++) lumps.add(off(((i & 1) - 0.5) * 0.017 + ((i >> 2) - 0.5) * 0.006, (((i >> 1) & 1) - 0.5) * 0.015 + ((i >> 2) - 0.5) * 0.004), 0.0017 * z, WARM, { look: 1, heat: 0.7 }); else { for (let i = 0; i < 9; i++) { const a = i * 2.4 + t * 0.15, q = 0.004 + 0.0014 * i; lumps.add(off(Math.cos(a) * q, Math.sin(a) * q), 0.0010 * z * (1 + (i % 3) * 0.5), PALE, { look: 1, heat: 0.8 }); } } }      // it shows where a touch would take you: the corners of a room, or stars
    else if (k === 'sky') put(F.sky, p, 0.0165 * z, s);
    else if (k === 'ear') for (let i = 0; i < 4; i++) { const v = state.heard ? 0.35 + 0.65 * clamp([state.bass, state.mid, state.treble, state.mid * 0.7][i] * 1.4, 0, 1) : 0.30; lumps.add(off((i - 1.5) * 0.0066, 0), 0.0021 * z, state.heard ? WARM : GREY, { look: 0, heat: state.heard ? 0.8 : 0.1, axis: [0, 1, 0], stretch: 1 + v * 3.2 }); }
    else if (k === 'hand') {      // a small right hand, wearing what yours wear
      const c = SKINS[state.hand] || PALE, thin = state.hand === 'outline' || state.hand === 'glass', L = { look: thin ? 4 : 1, heat: thin ? 0.9 : 0.25 };
      lumps.add(off(0.0007, -0.0062), 0.0072 * z, c, L);
      for (const [x, y, lean, len] of [[-0.0062, 0.0056, -0.16, 2.3], [-0.0020, 0.0080, -0.04, 2.7], [0.0023, 0.0074, 0.06, 2.5], [0.0062, 0.0048, 0.18, 2.0], [-0.0102, -0.0042, -0.85, 1.9]]) { const m = Math.hypot(lean, 1); lumps.add(off(x, y), 0.0020 * z, c, { ...L, axis: [r[0] * lean / m, 1 / m, r[2] * lean / m], stretch: len }); }
    }
    else if (k === 'clear') for (let i = 0; i < 10; i++) { const a = i * 0.628 + t * (0.4 + n * 5), q = 0.0125 * (1 - n * 0.9) * (0.7 + 0.3 * (i % 2)); lumps.add(off(Math.cos(a) * q, Math.sin(a) * q), 0.0014 * z, RED, { look: 1, heat: 0.4 + n }); }
  }

  // ---- see-through hands that show how -----------------------------------------------------------------
  const V = (x, y, z) => new THREE.Vector3(x, y, z), HOW = { pin: { left: [V(0.72, 0.35, -0.62), V(-0.45, 0.85, 0.15)], right: [V(-0.72, 0.35, -0.62), V(0.45, 0.85, 0.15)] }, fist: { left: [V(0.35, 0.10, -1), V(-0.85, 0.50, 0.1)], right: [V(-0.75, 0.10, -0.7), V(0.35, 0.90, 0.1)] }, ring: { left: [V(0.80, 0.42, -0.42), V(-0.35, 0.55, 0.75)], right: [V(-0.80, 0.42, -0.42), V(0.35, 0.55, 0.75)] }, flat: { left: [V(0.1, 0.3, -1), V(-0.9, 0.3, 0.1)], right: [V(-0.55, 0.35, -0.8), V(0.75, 0.55, 0.2)] } };
  const group = new THREE.Group(); stage.add(group); group.visible = false; let ghosts = null, loading = null, d = null; const cur = { left: { at: V(0, 0, 0), fwd: V(0, 0, -1), up: V(0, 1, 0), pinch: 0, fist: 0 }, right: { at: V(0, 0, 0), fwd: V(0, 0, -1), up: V(0, 1, 0), pinch: 0, fist: 0 } };
  // keys: [time, x, y, z, how held, pinch 0..1, seen 0..1]
  const both = (l) => ({ left: l.map((k) => [k[0], -k[1], ...k.slice(2)]), right: l });
  const DEMO = {
    sun: { len: 8.5, ...both([[0, 0.012, 0, 0, 'pin', 1, 0], [0.7, 0.012, 0, 0, 'pin', 1, 1], [2.1, 0.115, 0, 0, 'pin', 1, 1], [6.6, 0.115, 0, 0, 'pin', 1, 1], [7.2, 0.16, 0, 0.03, 'pin', 0, 1], [8.3, 0.28, -0.08, 0.08, 'flat', 0, 0]]), run(u, p) { const hot = ss(u, 2.6, 4.2); if (u < 5.2) { F.blob.raw = hot < 0.98 ? 1 : 0; F.blob.cook = hot; F.blob.molten = hot; F.blob.warm = 0.1 + hot * 0.9; put(F.blob, p(0, 0, 0), 0.012 + 0.052 * ss(u, 0.8, 2.1) - 0.012 * ss(u, 3.6, 4.4), ss(u, 0.6, 0.9)); if (u > 2.4) stream(p(0, 0, 0), 0.06); } else put(F.star, p(0, 0, 0), 0.05 + 0.024 * ss(u, 5.2, 6.4)); } },
    hole: { len: 7.5, ...both([[0, 0.24, -0.06, 0.05, 'flat', 0, 0], [0.9, 0.085, 0, 0, 'pin', 0, 1], [1.3, 0.080, 0, 0, 'pin', 1, 1], [5.4, 0.066, 0, 0, 'pin', 1, 1], [6.0, 0.13, 0, 0.03, 'pin', 0, 1], [7.2, 0.28, -0.08, 0.08, 'flat', 0, 0]]), run(u, p) { if (u < 4.6) { put(F.star, p(0, 0, 0), 0.072 * (1 - 0.35 * ss(u, 1.6, 4.4) - 0.6 * ss(u, 4.3, 4.6))); if (u > 1.4) stream(p(0, 0, 0), 0.08); } else hole(p(0, 0, 0), 0.030 * ss(u, 4.55, 5.0)); } },
    gate: { len: 7, ...both([[0, 0.24, -0.06, 0.05, 'flat', 0, 0], [0.9, 0.055, 0, 0, 'pin', 0, 1], [1.4, 0.045, 0, 0, 'pin', 1, 1], [2.0, 0.045, 0, 0, 'pin', 1, 1], [3.6, 0.17, 0, 0, 'pin', 1, 1], [4.4, 0.20, 0, 0.02, 'pin', 0, 1], [6.6, 0.30, -0.1, 0.08, 'flat', 0, 0]]), run(u, p) { const x = 0.045 + 0.125 * ss(u, 2.0, 3.6), k = ss(u, 2.7, 3.3); if (k < 1) hole(p(0, 0, 0), 0.030 * (1 - k), 1); if (k > 0) { skins.add(p(-x, 0, 0), 0.046 * k, BLUE, { look: 4, heat: 1, seed: 0.1 }); skins.add(p(x, 0, 0), 0.046 * k, WARM, { look: 4, heat: 1, seed: 0.6 }); const q = clamp((u - 4.4) / 1.8, 0, 1); if (q > 0 && q < 1) lumps.add(q < 0.5 ? p(-x - 0.12 + q * 0.24, 0, 0.0) : p(x + (q - 0.5) * 0.26, 0, 0), 0.008 * (Math.abs(q - 0.5) < 0.08 ? 0.2 : 1), PALE, { look: 1, heat: 1 }); } } },
    pulsar: { len: 8, right: [[0, 0.24, -0.04, 0.05, 'fist', 0, 0], [0.9, 0.135, 0, 0.02, 'fist', 0, 1], [3.9, 0.135, 0, 0.02, 'fist', 0, 1], [4.5, 0.11, 0.05, 0.05, 'flat', 0, 1], [4.95, -0.10, 0.02, 0.05, 'flat', 0, 1], [6.2, -0.25, -0.05, 0.08, 'flat', 0, 0]], run(u, p) { const c = ss(u, 1.2, 3.8); if (u < 4) { F.star.chill = c; put(F.star, p(0, 0, 0), lerp(0.062, 0.024, c)); } else { F.star.chill = 0; put(F.dead, p(0, 0, 0), 0.022); if (u > 4.8) beams(p(0, 0, 0), spun(u - 4.8, 4), 0.03, ss(u, 4.8, 5.6)); } } },
    bubble: { len: 6.5, ...both([[0, 0.16, -0.05, 0.05, 'ring', 0.35, 0], [0.9, 0.030, 0, 0, 'ring', 0.55, 1], [1.7, 0.030, 0, 0, 'ring', 0.55, 1], [3.6, 0.165, 0, 0, 'ring', 0.45, 1], [4.3, 0.20, 0, 0.02, 'flat', 0, 1], [6.0, 0.30, -0.08, 0.08, 'flat', 0, 0]]), run(u, p) { if (u > 1.3) skins.add(p(0, 0, -0.01), 0.018 + 0.095 * ss(u, 1.7, 3.6), SKIN.bubble, { look: 4, heat: 0.4, seed: 0.9 }); } },
  };
  const stream = (p, r) => { for (let i = 0; i < 2; i++) { const z = Math.random() * 2 - 1, a = Math.random() * 6.283, q = Math.sqrt(1 - z * z), o = [Math.cos(a) * q, z, Math.sin(a) * q]; sparks.add(p.map((x, k) => x + o[k] * (r + 0.06)), o.map((x) => -x * 0.16), WARM, 0.55, 0.0011, 3, 0.8); } };
  function start(k, head, dir) { loading ??= model.ghosts(group).then((g) => { ghosts = g; }).catch(() => {}); const f = Math.hypot(dir[0], dir[2]) || 1, x = dir[0] / f, z = dir[2] / f; d = M.demo = { k, u: 0 }; group.position.set(head[0] + x * 0.52 - z * 0.23, head[1] - 0.13, head[2] + z * 0.52 + x * 0.23); group.rotation.y = Math.atan2(-x, -z); group.updateMatrixWorld(true); tell('cosmos_show', { what: k }); }
  function stop() { d = M.demo = null; group.visible = false; if (ghosts) for (const s of ['left', 'right']) ghosts[s].show(cur[s], 0); }
  function play(dt, t, head) {
    if (!d) return; const D = DEMO[d.k]; if (!ghosts) return; group.visible = true; d.u += dt; if (d.u > D.len || dist(head, group.position.toArray()) > 1.3) return stop();
    const e = Math.min(1, d.u * 2, (D.len - d.u) * 2); for (const s of ['left', 'right']) { const keys = D[s]; if (!keys) { ghosts[s].show(cur[s], 0); continue; } let i = 0; while (i < keys.length - 1 && d.u >= keys[i + 1][0]) i++; const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)], k = a === b ? 0 : ss(d.u, a[0], b[0]), c = cur[s], A = HOW[a[4]][s], B = HOW[b[4]][s]; c.at.set(lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)); c.fwd.copy(A[0]).lerp(B[0], k); c.up.copy(A[1]).lerp(B[1], k); c.pinch = lerp(a[5], b[5], k); c.fist = lerp(a[4] === 'fist' ? 1 : 0, b[4] === 'fist' ? 1 : 0, k); ghosts[s].show(c, lerp(a[6], b[6], k) * e * 0.9); }
    const m = group.matrix, v = new THREE.Vector3(); D.run(d.u, (x, y, z) => v.set(x, y, z).applyMatrix4(m).toArray());
  }
  M.start = start; M.stop = stop; void look; return M;
}
