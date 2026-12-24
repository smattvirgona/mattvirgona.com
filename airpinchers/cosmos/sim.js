// The rules of the cosmos. No drawing, sound or headset in here: plain numbers in metres, y up, the lake
// (or your floor) at y = 0. The same rules run in your room and in space; a room only adds things to bump into.
//
// One idea to learn: size decides what a world IS, warmth decides how it LOOKS.
//   rock world → gas world → sun → supernova → white dwarf, or a black hole
// Everything grows by taking in something else, so any world can still become the next thing.
// Two hands pull a blob of raw gas out of the dark. Held, it cooks (both hands still, or a palm near it) or
// cools (a fist near it): cooked, it sets as a glowing world, then lights up as a sun, then gives way altogether.
import { createChem } from './chem.js?v=3';
import { createOdd } from './odd.js?v=3';
import { createBang } from './bang.js?v=1';

export const R = { pebble: 0.009, rock: 0.045, gas: 0.056, pull: 0.096, sun: 0.112, full: 0.172 };
const G = 0.0105, MAX_WORLDS = 14, MAX_CRUMBS = 90, MARKS = 6;
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const unit = (a) => { const l = len(a); return l > 1e-9 ? mul(a, 1 / l) : [0, 1, 0]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => add(a, sub(b, a), t), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const mass = (r) => (r / 0.1) ** 3, size = (m) => 0.1 * Math.cbrt(m);
const turn = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a); return add(add(mul(v, c), cross(k, v), s), k, dot(k, v) * (1 - c)); };
export const room4 = (r) => clamp(Math.round(1 + r * 70), 2, 7);      // how many lights of life a world of this size can carry
export const isStar = (w) => w.star > 0, isGas = (w) => !w.star && (w.raw > 0 || w.r >= R.gas), isHole = (w) => w.star === 3;
const inHand = (w) => w.held.length > 0 || !!w.palm;
const M = (w) => (w.star === 3 ? 2.2 + 40 * w.r : mass(w.r));      // what a thing weighs; a hole far more than its size

export function createWorld(seed = 1) {
  const S = { t: 0, seed, nextId: 1, worlds: [], crumbs: [], guests: [], clashes: [], novas: [], marks: 0 };
  const W = { S, events: [], room: null, wide: 3.2 };          // wide: in space nothing drifts further from you than this
  const emit = (type, o = {}) => { if (W.events.length < 160) W.events.push({ type, ...o }); };
  const rnd = (a = 0, b = 1) => { S.seed = (S.seed + 0x6D2B79F5) | 0; let x = Math.imul(S.seed ^ (S.seed >>> 15), 1 | S.seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return a + (b - a) * (((x ^ (x >>> 14)) >>> 0) / 4294967296); };
  const any = () => { const z = rnd(-1, 1), a = rnd(0, 6.2832), q = Math.sqrt(1 - z * z); return [Math.cos(a) * q, z, Math.sin(a) * q]; };
  const hands = { left: null, right: null }; let head = [0, 1.3, 0]; W.hands_ = hands;

  // ---- worlds ---------------------------------------------------------------------------
  const make = (o) => {
    if (S.worlds.length >= MAX_WORLDS) { const w = S.worlds.filter((x) => !inHand(x) && !x.clash).sort((a, b) => a.r - b.r)[0]; if (!w) return null; crumble(w, 3, 0.1); w.gone = true; S.worlds = S.worlds.filter((x) => x !== w); }
    const tilt = unit([rnd(-0.5, 0.5), 1, rnd(-0.5, 0.5)]);
    const w = { id: S.nextId++, p: [0, 1, 0], v: [0, 0, 0], r: 0.01, star: 0, held: [], age: 0, seed: rnd(0, 100), hue: rnd(), warm: rnd(-0.25, 0.45), wet: rnd(0, 0.75), air: rnd(0, 0.8), axis: tilt, palm: null, ang: rnd(0, 6), spin: rnd(0.12, 0.35), marks: [], ring: null, cut: null, life: null, twin: 0, squash: 1, squashV: 0, squashD: [0, 1, 0], molten: 0, shock: null, glow: 0, swell: 0, ...o };
    S.worlds.push(w); return w;
  };
  W.make = make;
  const crumb = (p, v, r, o = {}) => { if (S.crumbs.length >= MAX_CRUMBS) S.crumbs.splice(Math.max(0, S.crumbs.findIndex((c) => !c.held)), 1); S.crumbs.push({ id: S.nextId++, p: p.slice(), v: v.slice(), r, seed: rnd(0, 100), hue: rnd(), heat: 0, age: 0, ...o }); };
  const mark = (w, dir, s, heat = 1) => {   // a scar, kept in the world's own frame so it turns with it
    const d = turn(unit(dir), w.axis, -w.ang), near = w.marks.find((m) => dot(m.d, d) > 0.97 && Math.abs(m.s - s) < 0.12);
    if (near) { near.heat = Math.max(near.heat, heat); near.s = Math.min(1.2, near.s + 0.01); return; }
    if (w.marks.length >= MARKS) w.marks.splice(w.marks.reduce((b, m, i, l) => (m.s * (0.3 + m.heat) < l[b].s * (0.3 + l[b].heat) ? i : b), 0), 1);
    w.marks.push({ d, s, heat, age: 0 });
  };
  const ringOn = (w, n, amt, hue, arc = 0.35) => {
    if (!w.ring) w.ring = { n: unit(n), a: 1.55, b: 1.9, amt: 0, hue, arc, at: 0 };
    const g = w.ring; g.amt = Math.min(1, g.amt + amt); g.b = Math.min(isStar(w) ? 4.2 : 2.75, Math.max(g.b, 1.7 + g.amt * 1.2)); g.hue += (hue - g.hue) * 0.2; g.arc = Math.min(g.arc, Math.max(arc, g.arc * 0.92));
  };
  const crumble = (w, n, speed, plane = null) => {
    for (let i = 0; i < n; i++) {
      let d = any(); if (plane) d = unit(add(d, plane, -dot(d, plane) * 0.93));
      const tan = plane ? cross(plane, d) : any();
      crumb(add(w.p, d, w.r * rnd(1.02, 1.35)), add(add(w.v, d, speed * rnd(0.25, 1)), tan, speed * rnd(0, 0.7)), w.r * rnd(0.05, 0.20), { hue: w.hue + rnd(-0.05, 0.05), heat: rnd(0.5, 1) });
    }
  };
  // a change of size: may turn it into the next kind of thing
  const resize = (w, r) => {
    const was = w.r; w.r = r;
    if (!w.star && was < R.gas && r >= R.gas) emit('swirl', { p: w.p, r, hue: w.hue, id: w.id });
    if (!w.star && r >= R.sun) { w.star = 1; w.lit = 0; w.marks = []; w.molten = 0; emit('ignite', { p: w.p, r, id: w.id }); }
  };

  // ---- hands ----------------------------------------------------------------------------
  const other = (s) => (s === 'left' ? 'right' : 'left');
  const free = (w) => !w.flat && !w.spread && !w.clash && !w.sunk && !w.dying && !w.gone;
  W.hands = (h0, hs, dir) => {
    head = h0; W.head = h0; hs = odd.hands(hs, h0, dir);
    for (const side of ['left', 'right']) {
      const h = hs[side], was = hands[side]; hands[side] = h && h.on ? h : null; chem.hands(head, hands);
      if (hands[side]?.pinch && !was?.pinch) pinch(side); else if (was?.pinch && !hands[side]?.pinch) release(side, was);
    }
  };
  // things taken ready-made from the shelf: they start small between the fingers and open out
  const LAWS = ['up', 'back', 'slow']; let nextLaw = 0;
  W.take = (kind, side) => {
    const p = hands[side].pinchAt.slice(), hold = (w, size) => { if (!w) return; w.held = [side]; w.grip = [0, 0, 0]; w.bloom = size; emit('taken', { p, r: size, kind, hue: w.hue }); };
    if (kind === 'sun') hold(make({ p, r: 0.016, star: 1, lit: 0.2 }), R.sun * 1.05); else if (kind === 'pulsar') { const w = make({ p, r: 0.008, star: 2, lit: 1, spin: 2.4, pulse: 0.2 }); hold(w, 0.027); }
    else if (kind === 'hole') { const w = make({ p, r: 0.016, star: 1, lit: 0 }); if (w) { collapse(w); w.r = 0.018; w.feed = 0.6; hold(w, 0.042); } }
    else if (kind === 'gate') { odd.closeGate(); const f = unit([p[0] - head[0], 0, p[2] - head[2]]), rt = [-f[2], 0, f[0]]; odd.openGate({ p }, p, add(add([head[0], p[1] + 0.04, head[2]], f, 0.80), rt, -0.32)); S.gates[0].held = side; S.gates[0].grip = [0, 0.10, 0]; S.gates[1].held = null; }
    else if (kind === 'bubble') { if (S.bubbles.length >= 2) S.bubbles.shift(); S.bubbles.push({ id: S.nextId++, p, v: [0, 0, 0], r: 0.03, bloom: 0.19, law: LAWS[nextLaw++ % 3], age: 0, held: side, grip: [0, 0, 0], grow: 0, seed: rnd(0, 9) }); emit('bubble', { p, law: S.bubbles[S.bubbles.length - 1].law }); }
  };
  function pinch(side) {
    const got = W.intercept?.(side, hands[side]); if (got) { if (got !== true) W.take(got, side); return; }
    if (!hands[other(side)]?.pinch && odd.pinch(side, hands[side], S.worlds)) return;
    const h = hands[side], o = hands[other(side)]; let best = null, bd = 1e9;
    for (const w of S.worlds) { if (w.sunk || w.gone || w.spread) continue; const d = w.flat ? (dist(w.p, h.pinchAt) < w.r * 2.2 ? Math.abs(dot(sub(h.pinchAt, w.p), w.flat.n)) - 0.02 : 9) : dist(w.p, h.pinchAt) - w.r; if (d < Math.max(0.045, w.r * 0.5) && d < bd) { best = w; bd = d; } }
    // a supernova can be taken hold of anywhere in its cloud while it is young: its core comes along
    if (!best) for (const n of S.novas) { const w = n.t < 9 && S.worlds.find((x) => x.id === n.core); if (w && dist(n.p, h.pinchAt) < Math.min(0.7, W.shell(n))) best = w; }
    if (best) { best.grip = null; best.palm = null; best.held.push(side); if (best.held.length > 1) best.gap = dist(h.pinchAt, o.pinchAt); emit('grab', { p: best.p, hue: best.hue }); return; }
    if (o?.pinch && dist(o.pinchAt, h.pinchAt) < 0.24) {
      const w = S.worlds.find((x) => x.growing && x.held.includes(other(side))); if (w) { w.held.push(side); return; }
      if (chem.takeFresh(other(side))) { const b = make({ p: mix(h.pinchAt, o.pinchAt, 0.5), r: 0.014, growing: true, raw: 1, cook: 0, warm: 0.15, air: 0.7, held: ['left', 'right'] }); if (b) emit('make', { p: b.p, hue: b.hue }); return; }
    }
    if (chem.grab(side)) return; let rock = null, rd = 0.034; for (const c of S.crumbs) { const d = dist(c.p, h.pinchAt) - c.r; if (d < rd) { rd = d; rock = c; } }
    if (rock) { rock.held = side; emit('grab', { p: rock.p, hue: rock.hue }); return; }
    chem.begin(side);
  }
  function release(side, was) {
    for (const c of S.crumbs) if (c.held === side) { c.held = null; c.v = mul(was.v, Math.min(1, 2.6 / (len(was.v) + 0.01))); c.age = 0; c.round = 0; }
    // a quick pinch is a handful of asteroids; an atom needs to be held a moment
    const quick = S.atoms.find((a) => a.held === side && a.fresh && a.age < 0.28); if (quick) { chem.takeFresh(side); const hue = rnd(), sp = len(was.v); for (let k = 0; k < 5; k++) crumb(add(quick.p, any(), 0.016), add(mul(was.v, 0.9), any(), 0.05 + sp * 0.10), rnd(0.0045, 0.0125) * (k ? 0.8 : 1.15), { hue: hue + rnd(-0.05, 0.05) }); emit('pebbles', { p: quick.p, hue }); }
    chem.release(side, was.v); odd.release(side, was.v);
    for (const w of S.worlds) {
      const i = w.held.indexOf(side); if (i < 0) continue; w.held.splice(i, 1); if (w.held.length) { w.gap = 0; w.growing = false; continue; }
      let v = mul(was.v, 1.05); const s = len(v); if (s > 3) v = mul(v, 3 / s);
      if (w.growing && w.r < 0.018) { w.gone = true; emit('pebbles', { p: w.p, hue: w.hue }); continue; }
      if (w.clash) { w.grip = null; heave(w, v); emit('throw', { p: w.p, v, r: w.r, hue: w.hue }); continue; }
      w.growing = false; w.grip = null; w.v = v; w.thrown = s > 0.7 ? 1.5 : 0; if (!w.dying) settle(w, s); emit('throw', { p: w.p, v, r: w.r, hue: w.hue }); W.flung?.(w, v);
    }
  }
  const chem = createChem({ S, emit, any, worlds: () => S.worlds, wake: (w, k) => wake(w, k) }); W.chem = chem;
  const odd = createOdd({ S, emit, any, rnd, inHand, chem, weigh: M, G }); W.odd = odd;
  // ---- cooking ----------------------------------------------------------------------------
  // k: how much, this moment. above 0 it cooks, below it cools
  function cook(w, k) {
    if (w.dying || w.clash || w.star > 1 || w.cut) return;
    if (w.raw) { w.cook = clamp((w.cook || 0) + k, -1, 1); w.warm += (w.cook * 0.95 - w.warm) * 0.12; if (Math.abs(w.cook) >= 1) condense(w, w.cook > 0); return; }
    if (w.star === 1) { if (!inHand(w) && k > 0) return; w.press = clamp((w.press || 0) + k, -2.6, 9); w.chill = clamp(-(w.press || 0) / 2.6, 0, 1); if (w.press >= 2.6) collapse(w); else if (w.press <= -2.6) { w.star = 2; w.press = 0; w.chill = 0; w.shrink = 0.027; w.lit = 1; w.ring = null; w.marks = []; emit('dead', { p: w.p, r: w.r, hue: w.hue, id: w.id }); } return; }
    w.warm = clamp(w.warm + k * 0.32, -1, 1); if (k < 0) { w.cook = Math.min(0, w.cook || 0); w.molten = Math.max(0, w.molten + k * 0.8); return; }
    if (w.warm >= 1 || isGas(w)) { w.cook = Math.max(0, w.cook || 0) + k; w.molten = Math.max(w.molten, Math.min(1, w.cook)); if (inHand(w) && w.cook > 1.7 && !w.growTo) { w.growTo = R.sun * 1.04; emit('kindle', { p: w.p, r: w.r, id: w.id }); } }
  }
  W.cook = cook;
  function condense(w, hot) {          // the gas sets: hot, as a world of fire that will cool; cold, as one with seas
    w.raw = 0; w.growing = false; w.cook = 0; w.shrink = clamp(w.r * 0.66, 0.018, R.gas * 0.96); if (hot) { w.warm = 1; w.molten = 1; w.wet = rnd(0, 0.5); w.air = rnd(0.1, 0.6); w.settle = 1; } else { w.warm = rnd(-0.15, 0.12); w.molten = 0; w.wet = rnd(0.45, 0.85); w.air = rnd(0.35, 0.85); }
    emit('condense', { p: w.p, r: w.r, hot, hue: w.hue, id: w.id });
  }
  function collapse(w) {               // pressed too far, it falls in on itself and does not stop
    if (S.worlds.filter(isHole).length >= 2) { const o = S.worlds.find((x) => isHole(x) && x !== w); if (o) o.fade = 1; }
    unlink(w); emit('collapse', { p: w.p, r: w.r, hue: w.hue, id: w.id }); Object.assign(w, { star: 3, r: 0.034, life: null, ring: null, cut: null, marks: [], molten: 0, swell: 0, dying: null, press: 0, growTo: 0, shrink: 0, lit: 0, hungry: 0, squash: 1, squashV: 0, feed: 1, raw: 0 });
  }
  W.collapse = collapse;
  // left quietly near something heavier, it goes round it instead of falling in
  function settle(w, speed) {
    let host = null, pull = 0; for (const o of S.worlds) { if (o === w || o.r < w.r * 1.35 || !free(o)) continue; const d = dist(o.p, w.p), a = mass(o.r) / (d * d); if (d < o.r * 9 + 0.15 && a > pull) { host = o; pull = a; } }
    if (!host || speed > 0.9) return;
    const d = sub(w.p, host.p), n = Math.abs(unit(d)[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let tan = unit(cross(n, d)); if (dot(tan, w.v) < 0) tan = mul(tan, -1);
    const k = clamp(1 - speed * 0.8, 0.2, 0.95); w.v = mix(w.v, add(host.v, tan, Math.sqrt(G * mass(host.r) / len(d))), k); w.orbit = host.id;
  }
  // chop: slices a piece off, and the pieces become a ring. punch: knocks away, or breaks. palm: pushes
  W.strike = (s) => {
    const d = unit(s.d); let hit = null, best = 1e9, bestOff = 0;
    for (const w of S.worlds) { if (!free(w) || inHand(w) || w.freed > 0 || isHole(w)) continue; const q = sub(w.p, s.p), along = dot(q, d), off = len(add(q, d, -along)); if (along < -0.06 || along > 0.42 || off > w.r + (s.kind === 'palm' ? 0.12 : 0.05)) continue; if (along < best) { best = along; bestOff = off; hit = w; } }
    for (const c of S.crumbs) { const q = sub(c.p, s.p), a = dot(q, d); if (a > -0.05 && a < 0.4 && len(add(q, d, -a)) < 0.12) c.v = add(c.v, d, 0.6 * s.power); }
    if (!hit && s.kind !== 'palm') for (const g of S.gates) { const q = sub(g.p, s.p), a = dot(q, d); if (!g.held && a > -0.05 && a < 0.4 && len(add(q, d, -a)) < g.r) { odd.closeGate(); break; } }
    emit('strike', { ...s, hit: !!hit }); if (!hit) return;
    const w = hit; w.v = add(w.v, d, (s.kind === 'palm' ? 0.45 : s.kind === 'chop' ? 0.10 : 0.75) * s.power / (0.6 + mass(w.r)));
    bump(w, d, 0.25 * s.power);
    // through the middle it opens like a fruit; a glancing cut takes a ring off it
    if (s.kind === 'chop') { if (w.cut) w.cut.shut = 1; else if (w.r >= 0.024 && bestOff < w.r * 0.8) open(w, d, s.n); else slice(w, d, s.n); } else if (s.kind === 'punch') { mark(w, mul(d, -1), 0.35, 0.8); if (!w.star && s.power > 1.15 && !isGas(w)) shatter(w, 0.35); else emit('thud', { p: w.p, r: w.r }); }
  };
  function slice(w, d, n) {
    if (w.star) { ringOn(w, cross(d, n), 0.2, 0.08); emit('flare', { p: w.p, r: w.r, d }); return; }
    if (w.r < 0.02) return shatter(w, 0.25);
    const plane = unit(add(cross(d, unit(n)), any(), 0.08)), side = unit(cross(plane, d)), m = mass(w.r), lost = isGas(w) ? 0.16 : 0.24;
    mark(w, side, 0.75, 1); w.molten = Math.max(w.molten, 0.35); ringOn(w, plane, 0.36, w.hue, 0.22); w.ring.at = 0; w.ring.dir = side;
    for (let i = 0; i < 14; i++) { const a = rnd(-0.6, 0.6), o = turn(side, plane, a), rr = w.r * rnd(1.5, 2.5); crumb(add(w.p, o, rr), add(w.v, cross(plane, o), Math.sqrt(G * m / rr) * rnd(0.92, 1.08)), w.r * rnd(0.03, 0.10), { hue: w.hue, heat: rnd(0.3, 1), host: w.id }); }
    resize(w, size(m * (1 - lost))); emit('slice', { p: w.p, r: w.r, d, n: plane, side, hue: w.hue, id: w.id });
  }
  // two halves part, slowly, and what is inside shines out between them. They close again by themselves
  function open(w, d, n) {
    w.v = mul(w.v, 0.2); w.spin = clamp(w.spin, -0.35, 0.35); w.cut = { n: unit(add(cross(d, unit(n)), any(), 0.05)), k: 0, t: 0 }; emit('open', { p: w.p, r: w.r, n: w.cut.n, hue: w.hue, id: w.id, life: w.life });
    if (w.life) { const c = chem.cell(w.life, add(w.p, w.cut.n, w.r * 0.4), add(w.v, unit(add(any(), [0, 1, 0])), 0.22), 5); c.shy = 9; emit('escape', { p: w.p, r: w.r, kind: w.life }); unlink(w); w.life = null; }
  }
  function halves(w, dt) {
    const c = w.cut; c.t += dt; const near = ['left', 'right'].some((s) => hands[s] && dist(hands[s].p, w.p) < w.r + 0.22); if (near && !c.shut) c.t = Math.min(c.t, 9);
    if (c.t > 15) c.shut = 1; c.k += ((c.shut ? 0 : 1) - c.k) * (1 - Math.exp(-dt * (c.shut ? 1.3 : 0.9))); if (c.shut && c.k < 0.02) { w.cut = null; emit('close', { p: w.p, r: w.r, hue: w.hue, id: w.id }); if (w.seedling) { wake(w, w.seedling); w.seedling = null; } }
    else c.n = turn(c.n, w.axis, w.spin * 0.35 * dt);
  }
  // ---- life inside a world gives it a law of its own ------------------------------------------
  // lift: it falls up, and so does everything near it · echo: it repeats, for ever, the last thing your hand did with it
  // twin: there are two, and whatever happens to one happens to the other in a mirror · fold: it is a hole full of sky, and space is twisted round it
  W.plant = (w, kind) => { if (!w.cut || w.seedling || w.dying) return false; w.seedling = kind; w.cut.shut = 1; emit('plant', { p: w.p, r: w.r, kind }); return true; };
  function wake(w, kind) {
    if (w.life || isHole(w)) return; w.life = kind; w.lifeT = 0; w.grown = 0; w.loop = null; w.path = []; emit('alive', { p: w.p, r: w.r, kind, id: w.id });
    if (kind === 'twin') { const f = unit([w.p[0] - head[0], 0, w.p[2] - head[2]]), rt = [-f[2], 0, f[0]], side = dot(sub(w.p, head), rt) > 0 ? -1 : 1, at = add(w.p, rt, side * (w.r + 0.17)); w.mirror = { p: at, n: rt }; const t = make({ ...w, id: undefined, held: [], marks: w.marks.map((m) => ({ ...m })), ring: w.ring ? { ...w.ring } : null, cut: null, p: reflect(w.p, w.mirror), twin: w.id }); if (t) { t.id = S.nextId++; w.twin = t.id; w.lead = 1; t.lead = 0; } }
  }
  W.wake = wake;
  const reflect = (p, m) => add(p, m.n, -2 * dot(sub(p, m.p), m.n)), flip = (v, m) => add(v, m.n, -2 * dot(v, m.n));
  const unlink = (w) => { if (!w.twin) return; const o = S.worlds.find((x) => x.id === w.twin); if (o) { o.twin = 0; if (o.life === 'twin') o.life = null; } w.twin = 0; };
  function living(w, dt) {
    w.lifeT += dt; if (!w.voyage && !(w.twin && !w.lead)) {      // where there is sunlight, life spreads: one more light at a time, as many as the world has room for
      let sunlit = 0; for (const o of S.guests.length ? S.worlds.concat(S.guests) : S.worlds) if (o.star === 1 && !o.dying && !o.voyage && (o.lit || 0) > 0.4) { const d = dist(o.p, w.p) - o.r; if (d > 0.03 && d < 1.3) sunlit = 1; } w.sunlit = sunlit; const was = Math.floor(w.grown || 0); if (sunlit) w.grown = Math.min(room4(w.r) - 1, (w.grown || 0) + dt / 22); if (Math.floor(w.grown || 0) > was) emit('grew', { p: w.p, r: w.r, kind: w.life, n: was + 2 }); }
    w.squashV += Math.sin(w.lifeT * 1.7) * 0.10 * dt * 8; w.squashD = w.axis;                    // it breathes
    if (w.life === 'echo') {
      w.path ??= []; (w.trail ??= []).push(w.p.slice()); if (w.trail.length > 170) w.trail.shift();
      if (inHand(w)) { w.loop = null; w.path.push(w.p.slice()); if (w.path.length > 260) w.path.shift(); }
      else if (!w.loop && w.path.length > 24) { w.loop = { p: w.path, t: w.path.length - 1, dir: -1 }; w.path = []; }
      if (w.loop && !w.clash && !inHand(w)) { const l = w.loop, n = l.p.length - 1; l.t += dt * 72 * 0.62; const cyc = 2 * n, q = l.t % cyc, x = n * (0.5 - 0.5 * Math.cos((q / n) * Math.PI)), i = Math.min(n - 1, Math.floor(x)), g = mix(l.p[i], l.p[i + 1], x - i); w.v = mul(sub(g, w.p), 1 / Math.max(dt, 1e-3) * 0.08); w.p = mix(w.p, g, 1 - Math.exp(-dt * 7)); }
    }
    if (w.life === 'lift' && !inHand(w) && !w.clash) w.v = add(w.v, [0, 1, 0], clamp((head[1] + 0.05 - w.p[1]) * 0.25, -0.05, 0.12) * dt * 3);
    if (w.twin) { const o = S.worlds.find((x) => x.id === w.twin); if (!o || o.gone) { w.twin = 0; w.life = null; return; } if (inHand(w) && !w.lead) { w.lead = 1; o.lead = 0; } }
  }
  // the one that was touched last leads; the other is its reflection in everything
  function mirrors() {
    for (const w of S.worlds) { if (!w.twin || !w.lead || w.gone) continue; const o = S.worlds.find((x) => x.id === w.twin); if (!o) continue; if (o.clash && w.clash) continue; if (o.clash && !w.clash) { w.lead = 0; o.lead = 1; continue; } const m = w.mirror || (w.mirror = o.mirror); o.mirror = m; o.p = reflect(w.p, m); o.v = flip(w.v, m); o.r = w.r; o.warm = w.warm; o.wet = w.wet; o.air = w.air; o.hue = w.hue; o.seed = w.seed; o.molten = w.molten; o.squash = w.squash; o.squashD = flip(w.squashD, m); o.star = w.star; o.lit = w.lit; o.swell = w.swell; o.axis = flip(w.axis, m); o.ang = -w.ang; o.spin = -w.spin; o.cut = w.cut ? { ...w.cut, n: flip(w.cut.n, m) } : null; if (w.dying && !o.dying) { o.dying = w.dying; o.dieT = w.dieT; o.dieFor = w.dieFor; o.dieV = w.dieV; } }
  }
  const bump = (w, d, a) => { w.squashD = unit(d); w.squashV -= a * 9; };
  function shatter(w, speed, how = 'shatter') {      // slow: the cracks glow, then the pieces drift apart
    if (w.dying || w.star) return; w.dying = how; w.dieT = 0; w.dieFor = 2.6; w.dieV = speed; emit('crack', { p: w.p, r: w.r, hue: w.hue, id: w.id });
  }
  W.shatter = shatter; W.slice = slice;

  // ---- meeting ---------------------------------------------------------------------------
  // Any number can meet at once. Each meeting has a bigger one (a) and a smaller one sinking into it (b); a world can
  // carry several smaller ones, and be sinking into a bigger one itself, so a pile-up is a tree of meetings.
  const child = (w) => S.clashes.some((c) => !c.done && c.b === w.id);
  const above = (w, id) => { for (let i = 0, c; i < 9 && (c = S.clashes.find((x) => !x.done && x.b === w.id)); i++) { if (c.a === id) return true; w = S.worlds.find((x) => x.id === c.a); if (!w) return false; } return false; };
  function meet(a, b) {
    if (isHole(a) || isHole(b)) return;
    if (b.r > a.r) [a, b] = [b, a]; if (child(b)) { if (child(a)) return; [a, b] = [b, a]; } if (above(a, b.id) || S.clashes.some((c) => !c.done && ((c.a === a.id && c.b === b.id) || (c.a === b.id && c.b === a.id)))) return;
    for (const w of [a, b]) if (w.cut) w.cut.shut = 1; const d = sub(b.p, a.p), n = unit(d), u = len(sub(a.v, b.v)), q = mass(b.r) / mass(a.r);
    a.growing = b.growing = false; a.grip = b.grip = null;
    const both = a.star && b.star, stars = a.star || b.star, gas = isGas(a), hard = !stars && !gas && u > 1.1 && q > 0.3 && q < 1.8 && !a.clash && !b.clash;
    const c = { a: a.id, b: b.id, n, t: 0, T: both ? 9 : a.star ? 6 : hard ? 6 : gas ? 9 : 7 + 5 * Math.min(1, q * 1.4), kind: both ? 'stars' : a.star ? 'fed' : hard ? 'hard' : gas ? 'gas' : 'rock', q, u, from: len(d), v: mul(add(mul(a.v, mass(a.r)), b.v, mass(b.r)), 0.35 / (mass(a.r) + mass(b.r))), rb: b.r, ra: a.r, side: unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])) };
    a.clash = (a.clash || 0) + 1; b.clash = (b.clash || 0) + 1; S.clashes.push(c); emit('touch', { p: add(a.p, n, a.r), n, r: b.r, kind: c.kind, hue: b.hue, a: a.id, b: b.id });
  }
  // Worlds that are meeting can still be handled. Holding any of them moves the whole pile; let go with a swing and it
  // flies, still merging. Hold two of them and pull, and if they have not gone too far they come apart again.
  const pile = (w) => { const l = [w]; for (let i = 0; i < l.length && l.length < 20; i++) for (const c of S.clashes) if (!c.done && c.a === l[i].id) { const b = S.worlds.find((x) => x.id === c.b); if (b && !l.includes(b)) l.push(b); } return l; };
  const root = (w) => { for (let i = 0, c; i < 12 && (c = S.clashes.find((x) => !x.done && x.b === w.id)); i++) { const a = S.worlds.find((x) => x.id === c.a); if (!a) break; w = a; } return w; };
  function heave(w, v) { const r0 = root(w); r0.v = v; for (const c of S.clashes) if (!c.done && c.a === r0.id) { c.v = v; c.loose = 1; } }
  function aim(w) { const at = w.held.map((s) => hands[s]).filter(Boolean); if (at.length) { const c = at.length > 1 ? mix(at[0].pinchAt, at[1].pinchAt, 0.5) : at[0].pinchAt; w.grip ??= sub(w.p, c); return add(c, w.grip); } w.held = []; const h = w.palm && w.palm !== 'both' && hands[w.palm]; if (h && !h.pinch) return spot(w, h); w.palm = null; return null; }
  function haul(dt) {
    for (const a of S.worlds) { a.hauled = 0; if (!a.clash || a.gone || child(a)) continue; const all = pile(a), got = []; let flung = null;
      for (const m of all) { const t = aim(m); if (!t) continue; if (m.palm) { flung = fling(m, hands[m.palm].v, dt); if (flung) { m.palm = null; m.freed = 0.45; break; } } got.push([m, t]); }
      if (flung) { heave(a, flung); emit('throw', { p: a.p, v: flung, r: a.r, hue: a.hue }); continue; }
      if (!got.length) { const c = S.clashes.find((x) => !x.done && x.a === a.id); if (c?.loose) { a.v = c.v; const p = a.p.slice(); bounds(a, dt); if (a.p[1] < a.r * 0.4) { a.p[1] = a.r * 0.4; a.v[1] = Math.abs(a.v[1]) * 0.5; } if (!a.dying) heave(a, a.v); void p; } continue; }
      let d = [0, 0, 0]; for (const [m, t] of got) d = add(d, sub(t, m.p), 1 / got.length); d = mul(d, 1 - Math.exp(-dt * 22)); a.p = add(a.p, d); a.hauled = 1; for (const c of S.clashes) if (!c.done && c.a === a.id) { c.v = mix(c.v, mul(d, 1 / Math.max(dt, 1e-3)), 0.4); c.loose = 0; }
      for (const c of S.clashes) { if (c.done) continue; const x = got.find((g) => g[0].id === c.a), y = got.find((g) => g[0].id === c.b); if (!x || !y) continue; const z = sub(y[1], x[1]), l = len(z); if (l > 0.02) c.n = unit(add(c.n, unit(z), Math.min(1, dt * 9)));      // turned about between two hands
        const now = dist(x[0].p, y[0].p); if (c.t / c.T < 0.6 && l > now + 0.09) { c.done = true; for (const [w, o] of [[x[0], c.n], [y[0], mul(c.n, -1)]]) { w.clash = Math.max(0, w.clash - 1); w.apart = 1.6; w.grip = null; w.molten = Math.min(1, w.molten + 0.45); if (!w.star) mark(w, o, 0.55, 1); w.squashV = 1.2; } emit('torn', { p: c.at || x[0].p, d: c.n, r: y[0].r, hue: y[0].hue }); } }
    }
  }
  // a meeting takes many seconds. They push into each other, a front of fire goes round the bigger one, and what is thrown up falls back or stays as a ring
  function meeting(c, dt) {
    const a = S.worlds.find((w) => w.id === c.a), b = S.worlds.find((w) => w.id === c.b); if (!a || !b || a.dying || b.dying) { for (const w of [a, b]) if (w) w.clash = Math.max(0, w.clash - 1); c.done = true; return; } const anchor = !child(a);
    c.t += dt; const s = clamp(c.t / c.T, 0, 1), e = c.kind === 'hard' ? s * 0.5 : s * s * (3 - 2 * s) * 0.55 + s * 0.45, deep = c.from + (Math.max(0, c.ra - c.rb * 0.75) - c.from) * e;
    c.v = mul(c.v, Math.exp(-dt * (c.loose ? 0.05 : 0.25))); if (anchor) { a.v = c.v; if (!a.hauled && S.clashes.find((x) => !x.done && x.a === a.id) === c) a.p = add(a.p, c.v, dt); } else c.v = a.v; b.v = c.v;
    if (c.kind === 'gas' || c.kind === 'stars') c.n = unit(add(c.n, c.side, dt * (0.25 + 0.6 * s)));      // gas worlds spiral into each other
    b.p = add(a.p, c.n, deep); const at = add(a.p, c.n, a.r * 1.02); c.at = at;
    a.squashD = b.squashD = c.n; a.squash += (1 - 0.10 * Math.sin(s * 3.14) - a.squash) * dt * 2; b.squash += (1 - 0.34 * s - b.squash) * dt * 2; a.squashV = b.squashV = 0;
    a.glow = Math.max(a.glow, s * (1 - s) * 4); if (c.kind === 'rock' || c.kind === 'hard') { if (!(a.shock?.by && a.shock.by !== c && !a.shock.by.done)) a.shock = { d: turn(c.n, a.axis, -a.ang), a: 3.3 * smooth(0.12, 1, s), by: c }; b.molten = Math.min(1, b.molten + dt * 0.35); a.molten = Math.min(0.9, a.molten + dt * 0.05 * (0.4 + c.q)); a.warm = Math.min(1, a.warm + dt * 0.04 * c.q); }
    c.spray = (c.spray || 0) - dt; if (c.spray <= 0 && s < 0.85) { c.spray = 0.05; emit('spray', { p: at, n: c.n, r: b.r * Math.sqrt(Math.max(0.05, s * (1.6 - s))), k: 1 - s, kind: c.kind, hue: b.hue, hue2: a.hue, v: c.v, id: a.id }); }
    if ((c.kind === 'rock' || c.kind === 'hard') && rnd() < dt * 7 * (1 - s)) { const o = unit(add(turn(c.side, c.n, rnd(0, 6.28)), c.n, rnd(0.25, 0.9))); crumb(add(at, o, b.r * 0.5), add(c.v, o, rnd(0.05, 0.14)), b.r * rnd(0.05, 0.16), { hue: rnd() < 0.5 ? a.hue : b.hue, heat: 1, host: a.id }); }
    if (s < 1) return;
    c.done = true; a.clash = Math.max(0, a.clash - 1); a.squashV = -0.8; const m = mass(a.r) + mass(b.r) * (c.kind === 'rock' ? 0.8 : 1);
    if (c.kind === 'hard') { b.clash = Math.max(0, b.clash - 1); shatter(a, 0.30); shatter(b, 0.42); emit('break', { p: at, n: c.n, r: a.r, hue: a.hue, hue2: b.hue }); return; }
    if (b.held.length) { a.held = [...new Set([...a.held, ...b.held])]; a.grip = null; a.gap = 0; } if (b.palm && !a.palm && !a.held.length && a.r < 0.075) a.palm = b.palm;
    b.gone = true; a.raw = 0; a.tally = (a.tally || 1) + (b.tally || 1); unlink(b); if (b.life && !a.life && !a.star) { a.life = b.life; a.lifeT = 0; a.grown = b.grown || 0; }
    // whatever was sinking into the one that is gone now sinks into the one that took it
    for (const x of S.clashes) if (!x.done && x.a === b.id) { const w = S.worlds.find((y) => y.id === x.b); if (!w) continue; x.a = a.id; a.clash++; const z = sub(w.p, a.p), s2 = clamp(x.t / x.T, 0, 0.9), e2 = s2 * s2 * (3 - 2 * s2) * 0.55 + s2 * 0.45, to = Math.max(0, a.r - x.rb * 0.75); x.n = unit(z); x.ra = a.r; x.from = Math.max(to, (len(z) - to * e2) / (1 - e2)); x.kind = a.star && w.star ? 'stars' : a.star ? 'fed' : isGas(a) ? 'gas' : 'rock'; }
    if (c.kind === 'stars' && !a.clash) { a.r = Math.min(0.21, size(m)); a.swell = 1; a.p = mix(a.p, b.p, 0.4); return bang.end(a, a.tally >= 3 ? 'hyper' : 'sn'); }
    if (c.kind === 'rock') { mark(a, c.n, clamp(0.35 + c.q * 0.8, 0.3, 1.1), 1); a.molten = Math.min(1, a.molten + c.q); a.wet = (a.wet + b.wet * c.q) / (1 + c.q); a.air = Math.min(1, a.air + 0.2 * b.wet); if (c.q > 0.12) ringOn(a, cross(c.n, c.side), 0.12 + c.q * 0.4, b.hue, 0.5); }
    if (c.kind === 'gas') { mark(a, c.n, 0.3 + 0.4 * c.q, isGas(b) ? 0 : 0.5); a.hue += (b.hue - a.hue) * c.q * 0.5; a.spin = Math.min(1.4, a.spin + 0.25 * c.q); if (b.ring && !a.ring) a.ring = b.ring; }
    if (!a.star) a.warm = clamp(a.warm + 0.10 * c.q, -1, 1); 
    resize(a, size(m)); emit('merged', { p: a.p, r: a.r, kind: c.kind, id: a.id, q: c.q });
  }
  const bang = createBang({ S, emit, any, rnd, inHand, collapse, shatter: (w, v) => shatter(w, v), unlink, wave: odd.gravityWave }); W.bang = bang;
  W.nova = (w, power = 1) => bang.end(w, power >= 1.3 ? 'hyper' : 'sn');
  function dying(w, dt) {
    w.dieT += dt; if (!inHand(w)) w.v = mul(w.v, Math.exp(-dt * 0.12));
    if (w.dying === 'nova') {
      const kind = w.bang; bang.dying(w, dt); if (w.dying) return; chem.scatter(w.p, 7, 0.45);
      for (let i = 0; i < 26; i++) { const d = any(); crumb(add(w.p, d, 0.09), mul(d, rnd(0.22, 0.75)), rnd(0.005, 0.014), { heat: 1, hue: kind === 'kilo' ? 0.12 : rnd(), fresh: true }); }
    } else {
      const q = w.dieT / w.dieFor; w.crack = q; if (q < 1) return;
      const gas = isGas(w), n = gas ? 3 : clamp(Math.round(w.r * 170), 3, 7), m = mass(w.r) * 0.72; let left = 1; w.gone = true;
      if (w.r > 0.02) for (let i = 0; i < n; i++) { const f = i === n - 1 ? left : left * rnd(0.22, 0.5), r = size(m * f), d = any(); left -= f; if (r < 0.011 || S.worlds.length > MAX_WORLDS - 2) { crumb(add(w.p, d, w.r * 0.5), add(w.v, d, w.dieV), Math.min(r, 0.014), { hue: w.hue, heat: 1 }); continue; } make({ p: add(w.p, d, w.r * 0.62), v: add(w.v, d, w.dieV * rnd(0.5, 1)), r, hue: w.hue + rnd(-0.05, 0.05), warm: Math.min(1, w.warm + 0.35), wet: w.wet * 0.4, air: 0, molten: 1, shard: gas ? 0 : 1, apart: 6, spin: rnd(0.3, 1.1) }); }
      crumble(w, 16, w.dieV * 1.1); emit('shatter', { p: w.p, r: w.r, hue: w.hue, v: w.v, gas });
    }
  }

  // ---- one step --------------------------------------------------------------------------
  W.step = (dt) => {
    dt = clamp(dt, 0, 0.05); S.t += dt; const ws = S.worlds;
    const real = dt; for (const w of ws) { const dt = real * odd.rate(w) * (w.dying === 'nova' || inHand(w) ? 1 : 1 - 0.88 * S.hush); if (w.flat) { odd.flat(w, real); continue; } if (odd.rewind(w, real)) continue; if (w.life === 'maybe') odd.maybe(w, real); if (w.spread) continue; if (w.calmT) w.calmT = Math.max(0, w.calmT - dt);
      // a dead star, flicked, spins up and stays up: a pulsar
      if (w.star === 2) { const k = Math.abs(w.spin); if (k > 0.9) { w.pulse = Math.min(1, (w.pulse || 0) + dt * 0.7); const want = W.turn || 2.4; w.spin += (Math.sign(w.spin) * want - w.spin) * dt * 0.8; } else w.pulse = Math.max(0, (w.pulse || 0) - dt * 0.5); w.beam = turn(unit(add(w.axis, unit(cross(w.axis, [0.31, 0.2, 0.93])), 0.9)), w.axis, w.ang); }
      w.age += dt; w.ang = (w.ang + w.spin * dt) % 6.283185307; w.glow *= Math.exp(-dt * 0.5); w.molten = Math.max(0, w.molten - dt * (0.014 + 0.02 * Math.max(0, 0.6 - w.warm))); if (w.apart) w.apart = Math.max(0, w.apart - dt); if (w.shard) w.shard = Math.max(0, w.shard - dt / 40); if (w.thrown) w.thrown = Math.max(0, w.thrown - dt);
      for (const m of w.marks) { m.age += dt; m.heat *= Math.exp(-dt * 0.055); } w.marks = w.marks.filter((m) => m.s > 0.05 && (!isGas(w) || m.age < 90));
      if (w.shock && !w.clash) { w.shock.a += dt * 0.25; if (w.shock.a > 4.2) w.shock = null; }
      if (w.ring) { w.ring.arc = Math.min(1, w.ring.arc + dt * 0.055); w.ring.at += dt * 0.35; w.ring.a = Math.max(1.3, w.ring.a - dt * 0.002); }
      // it wobbles like something soft after every knock
      if (!w.clash) { w.squashV += (-(w.squash - 1) * 70 - w.squashV * (isGas(w) || w.star ? 3.2 : 7)) * dt; w.squash = clamp(w.squash + w.squashV * dt, 0.62, 1.35); }
      if (w.bloom) { w.r += (w.bloom - w.r) * (1 - Math.exp(-dt * 2.4)); if (w.held.length) w.grip = mul(unit(add(unit(sub(w.p, head)), [0, 0.35, 0])), w.r * 0.85); if (w.bloom - w.r < 0.002) w.bloom = 0; }
      if (w.shrink) { w.r += (w.shrink - w.r) * (1 - Math.exp(-dt * 1.5)); if (Math.abs(w.r - w.shrink) < 0.0008) w.shrink = 0; }
      if (w.growTo) { resize(w, w.r + (w.growTo * 1.03 - w.r) * (1 - Math.exp(-dt * 1.3))); if (w.star) w.growTo = 0; }
      if (w.settle && !inHand(w)) { w.warm += (0.12 - w.warm) * dt * 0.045; if (w.warm < 0.35) w.settle = 0; }      // what was cooked cools by itself, slowly, and gets its seas
      if (isHole(w)) hole(w, dt);
      if (w.dying) dying(w, dt); if (w.gone) { unlink(w); continue; } if (w.cut) halves(w, dt); if (w.life) living(w, dt); if (w.twin && !w.lead && !inHand(w) && !w.clash) continue; w.freed = Math.max(0, (w.freed || 0) - dt); if (!w.held.length && !w.sunk && !isHole(w)) inPalm(w, dt); else if (w.held.length) w.palm = null;
      if (w.clash) { if (!w.dying) w.feel = []; } else if (w.held.length) carry(w, dt); else if (w.palm) rest(w, dt); else if (w.sunk) sink(w, dt); else if (w.dying) drift(w, dt); else if (!w.clash && !w.dying) { fly(w, dt); if (!w.sunk && !w.gone && !w.dying) contact(w, dt); }
      if (!w.clash && !w.dying && !w.sunk && !isHole(w)) touch(w, dt);
      if (w.star === 1 && !w.dying && !w.clash) { w.lit = Math.min(1, (w.lit || 0) + dt / 4); w.r += dt * 0.00016; if (w.r >= R.full) bang.end(w, (w.tally || 1) >= 3 ? 'hyper' : 'sn'); }
    }
    for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) pair(ws[i], ws[j], dt);
    haul(dt); for (const c of [...S.clashes].sort((x, y) => (S.clashes.some((z) => z.b === x.a) ? 1 : 0) - (S.clashes.some((z) => z.b === y.a) ? 1 : 0))) meeting(c, dt); mirrors(); S.clashes = S.clashes.filter((c) => !c.done);
    for (const n of S.novas) { n.t += dt; const core = n.t < 16 && ws.find((x) => x.id === n.core && !x.gone && !x.clash); if (core) { n.p = core.p.slice(); n.v = core.v; } else { n.p = add(n.p, n.v || [0, 0, 0], dt); n.v = mul(n.v || [0, 0, 0], Math.exp(-dt * 0.3)); } const front = W.shell(n), was = n.front || 0; n.front = front; for (const w of ws) { const d = dist(w.p, n.p); if (w.id !== n.core && !inHand(w) && d > 0.05 && d >= was && d < front && free(w)) { const o = unit(sub(w.p, n.p)); w.v = add(w.v, o, 0.075 * n.rank / (1 + mass(w.r))); bump(w, o, 0.22); bang.reached(w, n, d); if (!w.star) { w.warm = Math.min(1, w.warm + 0.45); w.molten = Math.max(w.molten, 0.5); } if (w.ring) w.ring.amt *= 0.5; } } }
    S.novas = S.novas.filter((n) => n.t < 26); { const slow = dt * (1 - 0.88 * S.hush); rubble(slow); chem.step(slow); } odd.step(dt); bang.step(dt); S.worlds = S.worlds.filter((w) => !w.gone);
  };
  W.shell = (n) => 0.06 + 4.6 * (1 - Math.exp(-n.t / 9)) * (0.7 + 0.3 * n.power);

  function carry(w, dt) {
    const at = w.held.map((s) => hands[s]).filter(Boolean); if (!at.length) { w.held = []; return; }
    const two = at.length > 1, c = two ? mix(at[0].pinchAt, at[1].pinchAt, 0.5) : w.growing ? at[0].pinchAt : add(at[0].pinchAt, w.grip || (w.grip = sub(w.p, at[0].pinchAt)));
    if (w.growing || two) w.grip = null; const was = w.p; w.p = mix(w.p, c, 1 - Math.exp(-dt * 26)); w.v = mix(w.v, mul(sub(w.p, was), 1 / Math.max(dt, 1e-3)), 0.4);
    const span = two ? dist(at[0].pinchAt, at[1].pinchAt) : 0;
    const calm = two && Math.abs(span - (w.span ?? span)) / Math.max(dt, 1e-3) < 0.09 && len(at[0].v) < 0.28 && len(at[1].v) < 0.28; w.span = (w.span ?? span) + (span - (w.span ?? span)) * (1 - Math.exp(-dt * 9)); w.still = calm && (!w.growing || span > 0.09) ? (w.still || 0) + dt : 0;
    if (w.still > 0.6 && !isHole(w)) { cook(w, dt * 0.45); w.cooking = 1; tick(w, dt, 'cook', at[0]); } else w.cooking = 0;
    if (w.growing) {      // two hands pull gas out of the dark, as big as you pull it
      const want = clamp(0.022 + span * 0.17, 0.014, R.pull); if (want > w.r) resize(w, w.r + (want - w.r) * (1 - Math.exp(-dt * 1.9))); if (span > 0.05) { w.squashD = unit(sub(at[1].pinchAt, at[0].pinchAt)); w.squash += (1 + Math.min(0.22, span * 0.4) - w.squash) * dt * 5; w.squashV = 0; } emitGather(w, dt, span);
    } else if (two && isHole(w)) { if (w.gap && span - w.gap > 0.15) { odd.openGate(w, hands.left.pinchAt, hands.right.pinchAt); return; } } else if (two && w.gap && !w.star && !w.growTo) {     // hold a finished world with both hands and pull: it comes apart in two
      const far = span - w.gap; if (far > 0.02) { w.squashD = unit(sub(at[1].pinchAt, at[0].pinchAt)); w.squash = clamp(1 + far * 1.6, 1, 1.35); w.squashV = 0; }
      if (far > 0.14 + w.r && w.r > 0.022) { const [l, rr] = w.held, m = mass(w.r) / 2, d = w.squashD, twin = make({ ...w, id: undefined, r: size(m), p: add(w.p, d, w.r * 0.8), held: [rr], marks: [], ring: null, seed: rnd(0, 100), hue: w.hue + rnd(-0.08, 0.08), age: 0 }); if (twin) { twin.id = S.nextId++; w.held = [l]; w.r = size(m); w.p = add(w.p, d, -w.r * 0.8); w.gap = 0; w.apart = twin.apart = 3; mark(w, d, 0.8, 1); mark(twin, mul(d, -1), 0.8, 1); emit('torn', { p: w.p, d, r: w.r, hue: w.hue }); } }
    }
    if (!two && !w.growing && !w.persp) odd.press(w, c, W.room, dt);
    if (w.p[1] - w.r < 0 && !w.star) { w.wet = Math.min(1, w.wet + dt * 0.25); w.warm += (0.1 - w.warm) * dt * 0.3; w.dip = (w.dip || 0) - dt; if (w.dip <= 0) { w.dip = 0.4; emit('dip', { p: [w.p[0], 0, w.p[2]], r: w.r }); } }
  }
  const emitGather = (w, dt, k) => { w.gather = (w.gather || 0) - dt; if (w.gather <= 0) { w.gather = 0.045; emit('gather', { p: w.p, r: w.r, k, hue: w.hue }); } };

  // hands that are not holding: an open palm warms, a fist cools, a stroke spins, a fingertip leaves a mark
  function touch(w, dt) {
    if (w.dying) return;
    for (const side of ['left', 'right']) {
      const h = hands[side]; if (!h || h.pinch || w.held.includes(side) || w.palm === side || w.palm === 'both') continue; const to = sub(w.p, h.p), d = len(to) - w.r, sp = len(h.v);
      if (d > (inHand(w) ? 0.24 : 0.17) || w.growing) continue;
      if (sp < 0.25 && d > 0.042 && w.star < 2) {
        if (h.fist > 0.65) { cook(w, -dt * 0.5); w.settle = 0; w.touched = -1; w.touchT = 0.2; tick(w, dt, 'cool', h); }
        else if (h.fist < 0.4 && dot(h.n, unit(to)) > 0.5) { cook(w, dt * 0.5); w.touched = 1; w.touchT = 0.2; tick(w, dt, 'heat', h); }
      }
    }
    if (w.touchT) { w.touchT = Math.max(0, w.touchT - dt); if (!w.touchT) w.touched = 0; }
  }
  const tick = (w, dt, type, h) => { w.tk = (w.tk || 0) - dt; if (w.tk <= 0) { w.tk = 0.06; emit(type, { p: h.p, to: w.p, r: w.r, hue: w.hue }); } };

  // ---- solid hands ------------------------------------------------------------------------
  // Every joint of every finger is a small ball that a world cannot pass. It is pushed out, takes on some of the
  // finger's speed, and rolls. Gas gives way more than rock. w.feel: where it is being touched, for drawing
  const parts = (h) => h.solid || [{ p: h.p, r: 0.022, v: h.v, palm: 1 }, { p: h.tip, r: 0.009, v: h.v, tip: 1 }];
  function rub(w, o, slip, k) { const spin = cross(o, slip), s = len(spin); if (s < 0.01) return; const u = mul(spin, 1 / s); w.spin = clamp(w.spin + dot(spin, w.axis) / Math.max(0.03, w.r) * k, -3, 3); if (s > 0.08) w.axis = unit(add(w.axis, u, Math.min(0.25, s * k * 5) * (dot(spin, w.axis) < 0 ? -1 : 1))); }
  function feelAt(w, q, deep, dt) { const o = unit(sub(q.p, w.p)); w.feel.push({ d: o, k: clamp(deep / 0.012, 0.15, 1), tip: q.tip }); if (q.tip && deep > 0.002 && !w.star) { w.poke = (w.poke || 0) - dt; if (w.poke <= 0 && len(q.v) < 0.6) { w.poke = 0.10; mark(w, o, isGas(w) ? 0.20 : 0.11, isGas(w) ? 0.15 : 0.35); emit('poke', { p: add(w.p, o, w.r), hue: w.hue, r: w.r, wet: w.wet }); } } }
  function contact(w, dt) {
    if (w.growing || w.freed > 0.25) { w.feel = []; return; } w.feel = []; const give = isGas(w) ? 0.30 : w.star ? 0.45 : 0.92; let hit = 0, axis = [0, 0, 0];
    for (const side of ['left', 'right']) { const h = hands[side]; if (!h || dist(h.p, w.p) > w.r + 0.24) continue;
      for (const q of parts(h)) { if (h.pinch && (q.k === 'index-finger-tip' || q.k === 'thumb-tip')) continue; const d = sub(w.p, q.p), l = len(d), deep = w.r + q.r - l; if (deep <= 0) { if (deep > -0.004) feelAt(w, q, 0.001, dt); continue; }
        const o = l > 1e-4 ? mul(d, 1 / l) : h.n; w.p = add(w.p, o, deep * give * 0.55); const rel = sub(q.v, w.v), into = dot(rel, o), slip = add(rel, o, -into);
        if (into > 0) w.v = add(w.v, o, into * give * 0.7); w.v = add(w.v, slip, Math.min(1, dt * 5)); rub(w, mul(o, -1), slip, dt * 0.55); feelAt(w, q, deep, dt); axis = add(axis, [o[0] * o[0], o[1] * o[1], o[2] * o[2]]); hit++; } }
    if (hit) { w.v = mul(w.v, Math.exp(-dt * 3.5)); w.thrown = 0; w.touching = 0.3; if (hit > 1 && (isGas(w) || w.star)) { const m = Math.max(...axis), k = axis.indexOf(m); w.squashD = [0, 1, 2].map((i) => (i === k ? 1 : 0)); w.squash += (0.90 - w.squash) * dt * 5; } } else w.touching = Math.max(0, (w.touching || 0) - dt);
  }
  // it lies in the palm: any world small enough for one hand, or a big one between two
  const spot = (w, h) => add(h.p, h.n, w.r + 0.020 + 0.012 * h.fist);
  function inPalm(w, dt) {
    if (w.palm) return; if (w.growing || w.flat || w.persp || w.freed > 0 || w.cut?.k > 0.2) { w.lie = 0; return; } let best = null;
    for (const side of ['left', 'right']) { const h = hands[side]; if (!h || h.pinch || h.fist > 0.8 || w.r > 0.068 || S.worlds.some((x) => x !== w && (x.palm === side || x.palm === 'both'))) continue; if (dist(w.p, spot(w, h)) < 0.028 + w.r * 0.30 && len(sub(w.v, h.v)) < 0.9) best = side; }
    const L = hands.left, Rr = hands.right; if (!best && L && Rr && !L.pinch && !Rr.pinch && w.r > 0.05) { const a = sub(w.p, L.p), b = sub(w.p, Rr.p); if (len(a) < w.r + 0.055 && len(b) < w.r + 0.055 && dot(unit(a), L.n) > 0.3 && dot(unit(b), Rr.n) > 0.3 && dot(unit(a), unit(b)) < -0.25) best = 'both'; }
    w.lie = best ? (w.lie || 0) + dt : 0; if (w.lie > 0.10) { w.palm = best; w.lie = 0; w.top = 0; w.down = 0; w.crush = 0; w.thrown = 0; w.loose = 0; emit('settled', { p: w.p, r: w.r, hue: w.hue, side: best }); }
  }
  // the hand was fast and is stopping: that is a throw. Gives back how fast it leaves
  function fling(w, v, dt) { const sp = len(v); if (sp > (w.top || 0)) { w.top = sp; w.topV = v; } else w.top *= Math.exp(-dt * 2.5); if (w.top > 1.25 && sp < w.top * 0.70) { const o = mul(w.topV, Math.min(1.1, 3 / w.top)); w.top = 0; return o; } return null; }
  // what is coming apart still flies, and bounces. A sun about to burst goes off as soon as it hits something hard enough
  function drift(w, dt) { w.p = add(w.p, w.v, dt); if (w.voyage) return; const v = len(w.v); if (v > 0.02) bounds(w, dt); if (w.p[1] < w.r * 0.4) { if (w.v[1] < -0.9) set(w); w.p[1] = w.r * 0.4; w.v[1] = Math.abs(w.v[1]) * 0.5; } if (w.dying === 'nova' && v > 0.5) for (const o of S.worlds) if (o !== w && !o.gone && !o.sunk && dist(o.p, w.p) < o.r + w.r) { set(w); break; } }
  const set = (w) => { if (w.dying === 'nova' && w.dieT < (w.wait ?? 11)) { w.dieT = w.wait ?? 11; emit('trigger', { p: w.p, r: w.r }); } };
  function rest(w, dt) {
    w.feel = []; const drop = (v, why) => { w.palm = null; w.freed = 0.45; w.v = v; const s = len(v); w.thrown = s > 0.7 ? 1.5 : 0; if (!w.dying) settle(w, s); emit('throw', { p: w.p, v, r: w.r, hue: w.hue, why }); W.flung?.(w, v); };
    const both = w.palm === 'both', hs = (both ? ['left', 'right'] : [w.palm]).map((s) => hands[s]); if (hs.some((h) => !h || h.pinch)) return drop(mul(w.v, 0.6), 'lost');
    const h = hs[0], v = both ? mix(hs[0].v, hs[1].v, 0.5) : h.v, sp = len(v), goal = both ? mix(hs[0].p, hs[1].p, 0.5) : spot(w, h), was = w.p; w.p = mix(w.p, goal, 1 - Math.exp(-dt * (both ? 16 : 24))); w.v = mul(sub(w.p, was), 1 / Math.max(dt, 1e-3));
    for (const q of hs.flatMap(parts)) { const deep = w.r + q.r + 0.004 - dist(q.p, w.p); if (deep > 0) { feelAt(w, q, deep, dt); const o = unit(sub(q.p, w.p)), rel = sub(q.v, v); if (!q.palm && len(rel) > 0.05) rub(w, o, add(rel, o, -dot(rel, o)), dt * 0.5); } }      // fingers turn it where it lies
    // thrown: the hand was fast and is stopping. tipped out: palm to the floor, fingers open
    const out = fling(w, v, dt); if (out) return drop(out, 'thrown');
    if (both) { if (dist(hs[0].p, hs[1].p) > w.r * 2 + 0.17) return drop(mul(v, 0.8), 'opened'); const near = dist(hs[0].p, hs[1].p), k = clamp((w.r * 2 + 0.05 - near) / 0.10, 0, 0.3); w.flatT = near < w.r * 1.25 + 0.02 ? (w.flatT || 0) + dt : 0; if (w.flatT > 0.3 && !w.star) { w.flatT = 0; const c = w.p.slice(); if (odd.flatten(w, c, unit(sub(head, c)), 0)) return; } w.squashD = unit(sub(hs[1].p, hs[0].p)); w.squash += (1 - k - w.squash) * dt * 7; w.squashV = 0; return; }
    w.down = h.n[1] < -0.55 && h.fist < 0.35 ? w.down + dt : 0; if (w.down > 0.35) return drop([v[0] * 0.5, -0.16, v[2] * 0.5], 'tipped');
    // closed hard round a small world, it breaks into asteroids
    if (isGas(w) || w.star) { w.squashD = h.n; w.squash += (1 - 0.24 * smooth(0.3, 0.9, h.fist) - w.squash) * dt * 7; w.squashV = 0; } else { w.crush = h.fist > 0.86 ? (w.crush || 0) + dt : Math.max(0, (w.crush || 0) - dt * 2); w.crack = w.crush / 0.8; if (w.crush > 0.8) { w.gone = true; w.crack = 0; for (let i = 0; i < 6 + w.r * 260; i++) { const d = any(); crumb(add(w.p, d, w.r * rnd(0.2, 0.9)), add(v, d, rnd(0.05, 0.28)), w.r * rnd(0.12, 0.30), { hue: w.hue + rnd(-0.05, 0.05), heat: rnd(0.3, 1) }); } if (w.life) { const c = chem.cell(w.life, w.p, add(v, [0, 0.2, 0]), 5); c.shy = 6; } emit('crush', { p: w.p, r: w.r, hue: w.hue }); } }
  }
  function fly(w, dt) {
    if (w.voyage) { w.p = add(w.p, w.v, dt); w.orbit = 0; return; }      // on its way from one keeper to another (keepers.js)
    let a = [0, 0, 0], host = null, best = 0;
    for (const o of S.guests.length ? S.worlds.concat(S.guests) : S.worlds) { if (o === w || o.gone || o.sunk || (w.apart && o.apart)) continue; const d = sub(o.p, w.p), l = Math.max(len(d), o.r + w.r * 0.5), g = G * M(o) * (w.star && o.star ? 2.6 : 1) / (l * l); if (o.life === 'lift' && l < 1.1) { a = add(a, unit(d), -0.10 * (1.1 - l)); a = add(a, [0, 1, 0], 0.09 * (1.1 - l)); continue; } if (o.life === 'fold' && l < 0.9) a = add(a, unit(cross([0, 1, 0], d)), 0.20 * (0.9 - l)); if (l < 2.4) { a = add(a, unit(d), g); if ((isHole(o) ? !isHole(w) : o.r > w.r * 1.35 && !isHole(w)) && g > best) { best = g; host = o; } } }
    if (w.orbit && !w.thrown && !w.star) for (const o of S.worlds) if (o !== w && o.orbit === w.orbit && !o.thrown && !o.star && !o.voyage && !o.gone) { const d = sub(w.p, o.p), l = len(d), room = (w.r + o.r) * 2.6; if (l < room) a = add(a, unit(d), 0.34 * (1 - l / room)); }      // round the same sun they give each other room
    { const q = odd.pull(w.p); if (q) a = add(a, q, w.star === 3 ? 0 : 0.8); const b = odd.inside(w.p); if (b?.law === 'up') { a = mul(a, -1.5); a[1] += 0.14; } if (w.calmT) a = [0, 0, 0]; }
    for (const n of S.novas) if (n.t < 3) a = add(a, unit(sub(w.p, n.p)), 0.02);
    const dh = sub(w.p, head), lh = len(dh); if (lh < 0.42 + w.r) a = add(a, unit(dh), 3 * (0.42 + w.r - lh));       // nothing comes at a face
    w.v = add(w.v, a, dt);
    // round something heavier: eased toward a circle, so systems last. Otherwise it slowly comes to rest
    if (w.loop) return bounds(w, dt); if (host && !w.thrown && dist(host.p, w.p) < host.r * 9 + (isHole(host) ? 0.7 : 0.2)) {
      const d = sub(w.p, host.p), l = len(d), o = unit(d), rel = sub(w.v, host.v), tan = add(rel, o, -dot(rel, o)), st = len(tan), need = Math.sqrt(best * l);
      const inward = -dot(rel, o), aimed = inward > need * 1.5;      // pushed straight at it: let it hit. Anything else is swept into a circle, even from rest
      if (!aimed) { const way = st > need * 0.2 ? unit(tan) : unit(cross(Math.abs(o[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], o)), wish = add(mul(way, need), o, clamp((host.r * (isHole(host) ? 5.2 : host.star ? 3.3 : 2.5) + w.r * 1.7 - l) * 0.6, 0, 0.12)); w.v = add(host.v, mix(rel, wish, 1 - Math.exp(-dt * (st > need * 0.6 ? 0.8 : 3)))); w.orbit = host.id; }
    } else { w.v = mul(w.v, Math.exp(-dt * (w.thrown ? 0.12 : w.star === 1 ? 1.5 : 0.45))); w.orbit = 0; }      // a sun left alone stays where it was put
    const s = len(w.v); if (s > 3) w.v = mul(w.v, 3 / s); w.p = add(w.p, w.v, dt);
    bounds(w, dt); water(w);
  }
  // your room: hard things break or bounce what hits them, soft things (beds, couches) catch it
  function hitSurface(w, n, gap, soft, dt, what) {
    const into = -dot(w.v, n); if (soft) {
      const deep = -gap; w.v = add(w.v, n, deep * 46 * dt); w.v = mul(w.v, Math.exp(-dt * 7)); if (into > 0.12 && !w.soft) { emit('cushion', { p: add(w.p, n, -w.r), n, r: w.r, v: into }); bump(w, n, Math.min(0.5, into * 0.4)); } w.soft = 0.4; w.v = add(w.v, n, 0.02 * dt); if (deep > w.r * 0.9) w.p = add(w.p, n, deep - w.r * 0.9); return;
    }
    if (into > 0.8) set(w); w.p = add(w.p, n, -gap); if (into <= 0) return; const at = add(w.p, n, -w.r);
    if (into > 1.9 && !w.star && !isGas(w)) { mark(w, mul(n, -1), 0.6, 1); w.v = add(mul(w.v, 0.1), n, 0.15); emit('smash', { p: at, n, r: w.r, v: into, hue: w.hue }); return shatter(w, 0.4); }
    const bounce = isGas(w) ? 0.45 : w.star ? 0.35 : 0.6; w.v = add(w.v, n, into * (1 + bounce)); w.v = mul(w.v, 0.85); if (into > 0.06) { bump(w, n, Math.min(0.6, into * 0.35)); emit('bounce', { p: at, n, r: w.r, v: into, hue: w.hue, star: w.star, what }); if (into > 0.7 && !w.star) mark(w, mul(n, -1), 0.3, 0.8); }
  }
  function bounds(w, dt) {
    if (w.soft) w.soft = Math.max(0, w.soft - dt); const room = W.room;
    if (!room) { const o = [w.p[0] - head[0], 0, w.p[2] - head[2]], l = len(o); if (l > W.wide) w.v = add(w.v, o, -0.5 * (l - W.wide) / l * dt); if (w.p[1] > 3) w.v[1] -= (w.p[1] - 3) * 0.6 * dt; return; }
    for (const p of room.walls) { const g = dot(sub(w.p, p.p), p.n) - w.r; if (g > 0 || g < -0.5) continue; const q = sub(w.p, p.p); if (Math.abs(dot(q, p.u)) > p.w + w.r || q[1] < p.lo || q[1] > p.hi) continue; hitSurface(w, p.n, g, false, dt, 'wall'); if (w.dying) return; }
    if (room.top && w.p[1] + w.r > room.top) hitSurface(w, [0, -1, 0], room.top - w.p[1] - w.r, false, dt, 'ceiling');
    for (const b of room.boxes) {
      const q = sub(w.p, b.c), x = q[0] * b.u[0] + q[2] * b.u[2], z = -q[0] * b.u[2] + q[2] * b.u[0], y = q[1], c = [clamp(x, -b.h[0], b.h[0]), clamp(y, -b.h[1], b.h[1]), clamp(z, -b.h[2], b.h[2])], d = [x - c[0], y - c[1], z - c[2]]; let l = len(d), n;
      if (l > w.r) continue; if (l > 1e-4) n = mul(d, 1 / l); else { const m = [b.h[0] - Math.abs(x), b.h[1] - y, b.h[2] - Math.abs(z)], k = m[1] <= m[0] && m[1] <= m[2] ? 1 : m[0] < m[2] ? 0 : 2; n = [0, 0, 0]; n[k] = k === 1 ? 1 : Math.sign([x, y, z][k]) || 1; l = -m[k]; }
      hitSurface(w, [n[0] * b.u[0] - n[2] * b.u[2], n[1], n[0] * b.u[2] + n[2] * b.u[0]], l - w.r, b.soft, dt, b.label); if (w.dying) return;
    }
  }
  function water(w) {
    if (w.p[1] - w.r * 0.3 > 0) return; const flat = Math.hypot(w.v[0], w.v[2]);
    if (flat > 0.9 && -w.v[1] < flat * 0.5 && !w.star) { w.v[1] = Math.abs(w.v[1]) * 0.55 + 0.22; w.p[1] = w.r * 0.31; emit('skip', { p: [w.p[0], 0, w.p[2]], r: w.r, v: flat }); return; }
    w.sunk = 0.001; w.orbit = 0; emit('plunge', { p: [w.p[0], 0, w.p[2]], r: w.r, v: len(w.v), hue: w.hue, star: w.star, gas: isGas(w), warm: w.warm, wet: w.wet });
  }
  // the lake takes it: it goes down slowly, comes apart as light, and something lives there afterwards
  function sink(w, dt) {
    w.sunk += dt; const k = Math.exp(-dt * 1.6); w.v = [w.v[0] * k, w.v[1] * k - 0.16 * (1 - k), w.v[2] * k]; w.p = add(w.p, w.v, dt); if (w.sunk > 9) { w.gone = true; emit('dissolve', { p: w.p, r: w.r, hue: w.hue, star: w.star, gas: isGas(w), warm: w.warm, wet: w.wet }); }
  }

  // a hole left hungry leaks away, and at the very end gives back what it was made of
  function hole(w, dt) {
    w.feed = Math.max(0, (w.feed || 0) - dt * 0.16); w.hungry = (w.hungry || 0) + dt; if (w.hungry > 70 || w.fade) w.r -= dt * (w.fade ? 0.006 : 0.00045);
    if (w.r < 0.014) { w.gone = true; chem.scatter(w.p, 14, 0.5); emit('evaporate', { p: w.p, hue: w.hue }); }
  }
  function pair(a, b, dt) {
    if (a.gone || b.gone || a.sunk || b.sunk || a.dying || b.dying || a.flat || b.flat || a.spread || b.spread || a.back || b.back || (a.apart && b.apart) || (a.twin && a.twin === b.id)) return;
    if ((a.voyage && !a.voyage.in) || (b.voyage && !b.voyage.in)) return;      // on its way out it passes clear of what is at home
    if (a.spiral || b.spiral || bang.circle(a, b) || bang.eats(a, b, dt)) return;
    if (isHole(a) || isHole(b)) {
      const h = isHole(a) && (!isHole(b) || a.r >= b.r) ? a : b, w = h === a ? b : a, d = dist(h.p, w.p), n = unit(sub(h.p, w.p));
      if (d > h.r * 3.4 + w.r) return;           // near it, a world is drawn out long and pulled away in a stream
      w.full ??= w.r; w.squashD = n; w.squash = Math.min(1.35, w.squash + dt * 0.9); w.squashV = 0; w.held = []; w.palm = null; w.growing = false; w.warm = Math.min(1, w.warm + dt * 0.3); w.molten = Math.min(1, w.molten + dt * 0.4); w.v = mix(w.v, h.v, dt * 0.8);
      const was = mass(w.r), take = (0.25 + 2.2 * smooth(h.r * 3.4 + w.r, h.r + w.r * 0.4, d)) * Math.max(was, 0.02) * dt * (w.star === 1 ? 0.22 : 1); if (w.star === 1) { w.v = mix(w.v, h.v, Math.min(1, dt * 5)); const near = h.r + w.r * 0.95; if (d < near) w.p = add(h.p, n, -near); } w.r = size(Math.max(1e-6, was - take)); h.r = Math.min(0.085, Math.cbrt(h.r ** 3 + take * 9e-5)); h.feed = Math.min(1.5, (h.feed || 0) + dt * 1.4); h.hungry = 0;
      w.stream = (w.stream || 0) - dt; if (w.stream <= 0) { w.stream = 0.022; emit('drain', { from: w.p, to: h.p, r: w.r, R: h.r, hue: w.hue, star: w.star }); } if (w.r < 0.011 || d < h.r) { w.gone = true; unlink(w); h.feed = 1.5; if (S.images.length < 3) S.images.push({ w: { ...w, r: Math.max(0.02, w.full || 0.03), held: [], feel: [], marks: w.marks, cut: null, clash: 0, dying: null, shock: null, id: S.nextId++ }, o: mul(unit(sub(w.p, h.p)), 1), h: h.id, t: 0 }); emit('swallowed', { p: h.p, r: h.r, id: w.id }); if (w.star === 1) bang.blast(h, 'torn'); } return;
    }
    const d = dist(a.p, b.p), sum = a.r + b.r; if (d < sum * 0.985) { if (a.growing || b.growing) return; return meet(a, b); } if (a.clash || b.clash) return;
    // near enough, the bigger one draws a stream off the smaller
    const [big, small] = a.r >= b.r ? [a, b] : [b, a]; if (big.r < R.gas || small.star === 2 || big.star === 2 || small.growing || big.growing) return;
    const reach = big.r * (big.star ? 2.6 : 1.7) + small.r; if (d > reach || big.r < small.r * 1.1) return;
    const m = Math.min(mass(small.r) * 0.10, 0.02) * dt; small.r = size(Math.max(1e-6, mass(small.r) - m)); resize(big, size(mass(big.r) + m)); small.warm = Math.min(1, small.warm + dt * (big.star ? 0.05 : 0.01)); if (small.r < 0.0105) { small.gone = true; crumble(small, 3, 0.05); }
    small.stream = (small.stream || 0) - dt; if (small.stream <= 0) { small.stream = 0.03; emit('stream', { from: small.p, to: big.p, r: small.r, R: big.r, hue: small.hue, star: big.star }); }
  }

  // ---- pebbles and broken pieces: they fall round whatever is heavy, and turn into its ring or belt
  function rubble(dt) {
    for (const c of S.crumbs) {
      c.age += dt; c.heat *= Math.exp(-dt * 0.16); let host = null, best = 0, l = 0;
      if (c.held) { const h = hands[c.held]; if (!h || !h.pinch) c.held = null; else { const was = c.p; c.p = mix(c.p, h.pinchAt, 1 - Math.exp(-dt * 28)); c.v = mul(sub(c.p, was), 1 / Math.max(dt, 1e-3)); c.age = 1; c.free = 1.2; for (const w of S.worlds) if (!w.gone && !w.sunk && !isHole(w) && dist(w.p, c.p) < w.r + c.r) { const o = unit(sub(c.p, w.p)); if (w.star === 2) bang.fed(w, mass(c.r) * 14); else resize(w, size(mass(w.r) + mass(c.r))); if (!w.star) mark(w, o, 0.12 + Math.min(0.14, c.r * 5), 1); c.gone = true; emit('meteor', { p: c.p, n: o, r: c.r, hue: c.hue, star: w.star }); break; } continue; } }
      c.free = Math.max(0, (c.free || 0) - dt); for (const s of ['left', 'right']) { const h = hands[s]; if (!h || dist(h.p, c.p) > 0.22) continue; for (const q of parts(h)) { const d = sub(c.p, q.p), dl = len(d), deep = c.r + q.r + 0.003 - dl; if (deep <= 0) continue; const o = dl > 1e-4 ? mul(d, 1 / dl) : [0, 1, 0]; c.p = add(c.p, o, deep); const into = dot(sub(q.v, c.v), o); if (into > 0) c.v = add(c.v, o, into * 1.3); c.free = Math.max(c.free, 0.8); } }
      for (const w of S.worlds) { if (w.gone || w.sunk) continue; const d = dist(w.p, c.p), g = G * M(w) / (d * d); if (w.life === 'lift' && d < 0.8) { c.v = add(add(c.v, [0, 1, 0], 0.35 * dt), unit(sub(c.p, w.p)), 0.12 * dt); continue; } if (g > best && d < w.r * 9 + 0.25) { best = g; host = w; l = d; } }
      if (host) {
        const d = sub(c.p, host.p), o = unit(d), rel = sub(c.v, host.v), up = host.ring?.n || host.axis; let tan = add(rel, o, -dot(rel, o)); if (len(tan) < 0.01) tan = cross(up, o); if (dot(cross(o, tan), up) < 0) tan = mul(tan, -1);
        c.v = add(c.v, o, -best * dt); const lane = host.r * (host.star ? 2.4 + (c.seed % 1) * 2.6 : 1.7 + (c.seed % 1) * 0.9), wait = smooth(0.3, 2.5, c.age);
        // led into a circle in the plane of the ring, each in its own lane
        const flat = unit(add(tan, up, -dot(tan, up))), wish = add(add(mul(flat, Math.sqrt(best * l)), o, clamp((lane - l) * 0.9, -0.12, 0.12)), up, -dot(d, up) * 0.9); c.v = add(host.v, mix(rel, wish, (1 - Math.exp(-dt * 1.5)) * wait * (1 - clamp(c.free || 0, 0, 1))));
        if (l < host.r + c.r) { c.gone = true; if (isHole(host)) host.feed = Math.min(1.5, (host.feed || 0) + 0.08); else if (!host.dying) { if (host.star === 2) bang.fed(host, mass(c.r) * 14); else resize(host, size(mass(host.r) + mass(c.r))); if (!host.star) mark(host, o, 0.10 + Math.min(0.12, c.r * 5), 1); emit('meteor', { p: c.p, n: o, r: c.r, hue: c.hue, star: host.star }); } continue; }
        c.round = Math.abs(l - lane) < host.r * 0.6 ? (c.round || 0) + dt : 0;
        if (c.round > (host.star ? 60 : 5) && (!host.star || S.crumbs.length > 60)) { c.gone = true; ringOn(host, up, 0.035, c.hue, host.ring ? host.ring.arc : 0.3); emit('settle', { p: c.p }); continue; }
      } else { const q = odd.pull(c.p); if (q) { const d = sub(c.p, S.dark.p), l = len(d), o = unit(d), rel = sub(c.v, S.dark.v), tan = add(rel, o, -dot(rel, o)); c.v = add(c.v, q, dt); if (len(tan) > 0.02 && l < 0.6) c.v = add(S.dark.v, mix(rel, add(mul(unit(tan), Math.sqrt(len(q) * l) * 1.15), o, clamp((0.15 + (c.seed % 1) * 0.16 - l) * 0.9, -0.14, 0.14)), 1 - Math.exp(-dt * 1.4))); } else c.v = mul(c.v, Math.exp(-dt * 0.35)); const b = odd.inside(c.p); if (b?.law === 'up') c.v[1] += 0.3 * dt; else if (b?.law === 'slow') c.p = add(c.p, c.v, -dt * 0.9); }
      c.p = add(c.p, c.v, dt); const h = sub(c.p, head); if (len(h) < 0.35) c.p = add(head, unit(h), 0.35);
      if (c.p[1] < 0) { c.gone = true; emit('plop', { p: [c.p[0], 0, c.p[2]], r: c.r, hue: c.hue, fresh: !!c.fresh }); }
      if (W.room) for (const p of W.room.walls) { const g = dot(sub(c.p, p.p), p.n); if (g < 0 && g > -0.4 && Math.abs(dot(sub(c.p, p.p), p.u)) < p.w) { c.p = add(c.p, p.n, -g); const i = dot(c.v, p.n); if (i < 0) c.v = add(c.v, p.n, -1.5 * i); } }
      if (!host && c.age > 120) c.gone = true;
    }
    S.crumbs = S.crumbs.filter((c) => !c.gone);
  }
  // how much light each source gives: suns, dying suns, dwarfs, and anything that is being hit
  W.lights = () => {
    const l = []; for (const w of S.guests.length ? S.worlds.concat(S.guests) : S.worlds) { if (w.flat || w.spread) continue; if (isHole(w)) { l.push({ p: w.p, k: 0.22 + 0.75 * (w.feed || 0), heat: 0.05, swell: 0, r: w.r * 2, star: 3 }); continue; } if (w.cut && !w.dying) { l.push({ p: w.p, k: (w.star ? 2.6 : 1.15) * w.cut.k, heat: w.star ? 0.6 : 0, swell: 0, r: w.r, slit: w.cut.n, wide: 0.05 + 0.10 * w.cut.k, hue: w.hue, star: w.star }); if (w.star) continue; } if (w.star === 1) { const g = smooth(R.sun * 0.9, R.full, w.r); l.push({ p: w.p, k: (w.lit || 0) * (0.45 + 1.0 * g + 1.3 * w.swell) * (w.fell ? 0.06 : 1) * (1 - 0.7 * (w.chill || 0)), heat: g - 1.1 * (w.chill || 0), swell: w.swell, r: w.r, star: 1 }); } else if (w.star === 2) l.push({ p: w.p, k: 0.42 + 0.9 * (w.pulse || 0), heat: 1.6, swell: 0, r: w.r, star: 2, cone: w.pulse > 0.05 ? w.beam : null }); else if (w.life) l.push({ p: w.p, k: 0.20 * Math.min(1, w.lifeT / 3), heat: 0, swell: 0, r: w.r, life: w.life, spin: w.ang }); else if (w.dying) l.push({ p: w.p, k: 0.25 * (w.crack || 0), heat: -0.4, swell: 0, r: w.r }); }
    for (const c of S.clashes) if (c.at) { const s = c.t / c.T; l.push({ p: c.at, k: (0.10 + 0.5 * Math.min(1, c.rb / 0.05)) * Math.sin(Math.min(1, s * 1.1) * 3.14) + 0.35 * Math.exp(-c.t * 2.5), heat: -0.3, swell: 0, r: c.rb }); }
    for (const n of S.novas) l.push({ p: n.p, k: ({ holes: 0.12, ia: 0.6, gamma: 0.5, turn: 0.8 }[n.kind] || Math.min(1.4, n.power)) * (2.2 * Math.exp(-n.t * 0.45) + 0.5 * Math.exp(-n.t * 0.12)), heat: 1.2 - n.t * 0.08, swell: 0, r: 0.05, nova: 1 });
    return l.sort((a, b) => b.k - a.k);
  };
  W.clear = () => { for (const w of S.worlds) { crumble(w, 2, 0.1); emit('vanish', { p: w.p, hue: w.hue }); } S.worlds = []; S.clashes = []; chem.clear(); odd.clear(); bang.clear(); emit('clear'); };
  return W;
}
