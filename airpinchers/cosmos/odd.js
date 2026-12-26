// The stranger things: wormholes, dead stars that sweep the room, slow time, ripples in space, matter nobody
// can see, bubbles with their own laws, worlds pressed flat, worlds that have not decided where they are, and
// far things picked up at the size they look. Rules only; sim.js calls in here at a few places.
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), unit = (a) => { const l = len(a); return l > 1e-9 ? mul(a, 1 / l) : [0, 1, 0]; }, mix = (a, b, t) => add(a, sub(b, a), t), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), turn = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a); return add(add(mul(v, c), cross(k, v), s), k, dot(k, v) * (1 - c)); };
export const LAWS = ['back', 'up', 'slow'];      // time runs backwards · gravity turned over, colours too · time crawls

export function createOdd({ S, emit, any, rnd, inHand, chem, weigh, G, strange = () => {} }) {
  Object.assign(S, { gates: [], bubbles: [], dark: null, ripple: null, images: [] }); let head = [0, 1.3, 0], look = [0, 0, -1], hands = { left: null, right: null }; const framed = { left: null, right: null }, O = {};
  const part = (h, k) => h?.solid?.find((q) => q.k === k)?.p, live = (w) => !w.gone && !w.sunk;

  // ---- wormhole: two mouths. What goes into one comes out of the other, at the same place in it and just as fast
  // How the hands pull a black hole in two decides what kind of wormhole it becomes, and what that does to life. A plain, straight pull
  // makes a plain one. Each of the others is somebody's real idea of what one could be:
  // twin: twisted like a Moebius strip, it turns what goes through into its mirror image. echo: one mouth is older than the other. maybe: its
  // mouths are entangled. lift: what holds it open pushes instead of pulls, and some of that sticks. fold: space stays bent round what came through
  // twin: turned like a wheel. echo: slowly. maybe: apart, together, and apart again. lift: raised. fold: one hand toward you, one away
  O.pulling = (w, l, r, dt) => {
    const d = sub(r, l), span = len(d), a = unit(d), f = unit([w.p[0] - head[0], 0, w.p[2] - head[2]]), tilt = Math.abs(a[1]), deep = Math.abs(dot(a, f)), P = w.pull ??= { t: 0, y: w.p[1], span, tilt, deep, far: 0, again: 0, kind: 'plain' };
    const out = span - P.span; if (out > 0.025) P.t += dt; P.far = Math.max(P.far, out); if (P.far > 0.06 && out < P.far * 0.45) P.again = 1;
    const kind = tilt > 0.70 && P.tilt < 0.5 ? 'twin' : w.p[1] - P.y > 0.16 ? 'lift' : deep > 0.75 && P.deep < 0.5 ? 'fold' : P.again ? 'maybe' : P.t > 3.2 ? 'echo' : 'plain'; if (kind !== P.kind) { P.kind = kind; emit('shaping', { p: w.p, r: w.r, id: w.id, kind }); } return kind;
  };
  O.openGate = (w, l, r, odd = 'plain') => { S.gates = [l, r].map((p) => ({ id: S.nextId++, odd, p: p.slice(), v: [0, 0, 0], r: 0.105, k: 0, held: null, grip: null, seed: rnd(0, 9) })); S.gates[0].held = 'left'; S.gates[1].held = 'right'; w.gone = true; emit('gate', { p: w.p, a: l, b: r, odd }); };
  O.closeGate = () => { for (const g of S.gates) emit('gateshut', { p: g.p }); S.gates = []; };
  const far = (g) => S.gates[0] === g ? S.gates[1] : S.gates[0];
  // where a point really is, if it has been put into a mouth
  O.through = (p, slack = 1) => { for (const g of S.gates) if (g.k > 0.6 && dist(p, g.p) < g.r * 0.92 * slack) return add(far(g).p, sub(p, g.p)); return null; };
  function pass(x, r = 0) {        // things that fly in come out on the far side of the other mouth
    if (x.held?.length || x.palm || (x.held && !Array.isArray(x.held))) return; x.gated = Math.max(0, (x.gated || 0) - 1); if (x.gated) return;
    for (const g of S.gates) { if (g.k < 0.6) continue; const d = sub(x.p, g.p), l = len(d); if (l > g.r * 0.9 || dot(x.v, d) > 0.02) continue; const o = far(g), v = len(x.v) > 0.12 ? x.v : mul(unit(sub(mul(d, -1), [0, 0, 0])), 0.25); x.p = add(o.p, unit(v), o.r + r + 0.02); x.v = v.slice(); x.gated = 40; x.hist = null; x.loop = null; emit('passed', { p: g.p, to: o.p, r, hue: x.hue }); if (x.life) strange(x, g.odd); return; }
  }
  // a hand that reaches in is, from there on, on the other side: it touches and pinches what is over there
  O.hands = (hs, h0, dir) => {
    head = h0; if (dir) look = dir; const out = {};
    for (const side of ['left', 'right']) {
      const h = hs[side]; O.reach = O.reach || {}; O.reach[side] = null; if (!h || !h.on || !S.gates.length || S.gates.some((g) => g.held === side)) { out[side] = h; continue; } let g = null; for (const q of S.gates) if (q.k > 0.6 && dist(h.pinchAt, q.p) < q.r * 0.95) g = q;
      // once in, it stays in until the wrist has come back out
      if (!g && O.was?.[side] && S.gates.includes(O.was[side]) && dist(h.pinchAt, O.was[side].p) < O.was[side].r * 1.25) g = O.was[side];
      if (!g) { out[side] = h; continue; } const o = far(g), m = (p) => add(o.p, sub(p, g.p)); O.reach[side] = { g, o }; out[side] = { ...h, pinchAt: m(h.pinchAt), tip: m(h.tip), solid: h.solid?.map((q) => (dist(q.p, g.p) < g.r * 1.1 ? { ...q, p: m(q.p), over: 1 } : q)) };
    }
    O.was = { left: O.reach?.left?.g, right: O.reach?.right?.g }; hands = out; O.now = out; return out;
  };

  // ---- pinching: a mouth by its rim, a bubble by its skin, or something far away that has just been framed ----
  O.pinch = (side, h, worlds) => {
    for (const g of S.gates) { const d = dist(h.pinchAt, g.p); if (d > g.r * 0.8 && d < g.r + 0.045 && !O.reach?.[side]) { g.held = side; g.grip = sub(g.p, h.pinchAt); emit('grab', { p: g.p, hue: 0.6 }); return true; } }
    for (const b of S.bubbles) { const d = Math.abs(dist(h.pinchAt, b.p) - b.r); if (d < 0.035) { b.held = side; b.grip = sub(b.p, h.pinchAt); emit('grab', { p: h.pinchAt, hue: 0.8 }); return true; } }
    const f = framed[side]; if (f && S.t - f.t < 0.45 && worlds.includes(f.w) && live(f.w) && !inHand(f.w) && !f.w.clash && f.w.star !== 3) { const w = f.w; w.real ??= w.r; w.persp = w.r / Math.max(0.3, dist(w.p, head)); w.held.push(side); w.grip = [0, 0, 0]; w.gap = 0; w.from = w.p.slice(); emit('plucked', { p: w.p, to: h.pinchAt, r: w.r, hue: w.hue }); return true; }
    return false;
  };
  O.release = (side, v) => { for (const x of [...S.gates, ...S.bubbles]) if (x.held === side) { x.held = null; x.v = mul(v, Math.min(0.9, 1.4 / (len(v) + 0.01))); } };
  // held up between finger and thumb, just fitting between them: about to be picked out of the distance
  function frame(side) {
    const h = hands[side], a = part(h, 'thumb-tip'), b = part(h, 'index-finger-tip'); if (!a || !b || h.pinch) return; const gap = dist(a, b); if (gap < 0.012 || gap > 0.11) return; const u = unit(sub(a, head)), v = unit(sub(b, head)), m = unit(add(u, v)), wide = Math.acos(clamp(dot(u, v), -1, 1)), arm = dist(mix(a, b, 0.5), head); if (arm < 0.22 || dot(m, look) < 0.80) return;
    let best = null, bd = 1e9; for (const w of S.worlds) { const d = dist(w.p, head); if (!live(w) || d < arm + 0.35 || d < 0.75) continue; const off = Math.acos(clamp(dot(m, unit(sub(w.p, head))), -1, 1)), size = 2 * Math.asin(clamp(w.r / d, 0, 0.9)); if (off < wide * 0.42 && size < wide * 1.5 && size > wide * 0.22 && off < bd) { bd = off; best = w; } }
    if (best) framed[side] = { w: best, t: S.t };
  }

  // ---- pocket universes: only taken ready-made out of the water (shelf.js), so that none is there by accident ----
  O.inside = (p) => S.bubbles.find((b) => !b.grow && dist(p, b.p) < b.r) || null;

  // ---- how fast time goes for something: slow in a crawling bubble, slower the nearer a black hole ----
  O.rate = (w) => {
    if (inHand(w)) { w.slow = (w.slow || 0) * 0.9; return 1; } let k = 1; for (const h of S.worlds) if (h.star === 3 && h !== w && !h.gone) k = Math.min(k, Math.sqrt(Math.max(0.0025, 1 - h.r * 2.1 / Math.max(h.r * 2.1, dist(h.p, w.p) - w.r * 0.3))));
    if (w.star === 3) k = 1; const b = O.inside(w.p); if (b?.law === 'slow' && w.star !== 3) k *= 0.10; w.slow = (w.slow || 0) + (1 - k - (w.slow || 0)) * 0.12; return k;
  };
  // ---- backwards: it goes back the way it came, and heals ----
  O.rewind = (w, dt) => {
    const b = w.star !== 3 && O.inside(w.p), held = inHand(w); w.tape ??= 0; w.tape += dt; if (held && w.back) w.back = 0;
    if (!w.back) { if (b?.law === 'back' && !held && !w.clash && !w.dying && w.hist?.length > 12) { w.back = 1; w.tape = 0; emit('rewind', { p: w.p, r: w.r }); } else { if (w.tape > 0.04) { w.tape = 0; (w.hist ??= []).push(w.p.slice()); if (w.hist.length > 260) w.hist.shift(); } return false; } }
    if (held || !w.hist?.length) { w.back = 0; return false; } let go = dt / 0.042 + (w.owe || 0); const was = w.p; while (go >= 1 && w.hist.length) { w.at = w.hist.pop(); go--; } w.owe = go; if (w.at) w.p = mix(w.p, w.at, 1 - Math.exp(-dt * 22)); w.v = mul(sub(w.p, was), 1 / Math.max(dt, 1e-3)); w.ang -= 2 * w.spin * dt; w.molten = Math.max(0, w.molten - dt * 0.3); if (w.marks.length && (w.heal = (w.heal || 0) + dt) > 0.5) { w.heal = 0; w.marks.pop(); }
    if (w.hist.length < 2) { w.back = 0; w.v = mul(w.v, 0.2); w.hist = []; w.calmT = 3; } return true;
  };

  // ---- flat: everything on a world's surface, laid out as one picture ----
  O.flatten = (w, p, n, wall) => { if (w.flat || w.star || w.clash || w.dying || w.cut || w.growing) return false; w.flat = { n: unit(n), k: 0, p: p.slice(), wall, t: 0 }; w.held = []; w.palm = null; w.v = [0, 0, 0]; w.squash = 1; w.squashV = 0; w.loop = null; emit('flat', { p, n, r: w.r, hue: w.hue }); return true; };
  O.flat = (w, dt) => {
    const f = w.flat; f.t += dt; w.ang = (w.ang + w.spin * dt * 0.4) % 6.283185307; w.feel = [];
    if (f.peel) { f.k -= dt * 1.7; const h = hands[w.held[0]]; if (h) w.p = mix(w.p, h.pinchAt, 1 - Math.exp(-dt * 14)); f.p = w.p; if (f.k <= 0) { w.flat = null; w.squash = 0.7; w.grip = null; if (!w.held.length) w.v = mul(f.n, 0.15); emit('peeled', { p: w.p, r: w.r, hue: w.hue }); } return; }
    f.k = Math.min(1, f.k + dt * 1.6); w.p = mix(w.p, f.p, 1 - Math.exp(-dt * 12)); const h = w.held.length && hands[w.held[0]]; if (h) { f.pull ??= h.pinchAt.slice(); const out = sub(h.pinchAt, f.pull); if (dot(out, f.n) > 0.05 || (!f.wall && len(out) > 0.10)) f.peel = 1; } else f.pull = null;
  };
  // pushed into a wall with a hand behind it
  O.press = (w, goal, room, dt) => { if (!room || w.star || w.r > 0.10) return; for (const p of room.walls) { const g = dot(sub(goal, p.p), p.n), q = sub(goal, p.p); if (g > w.r * 0.15 || g < -0.6 || Math.abs(dot(q, p.u)) > p.w || q[1] < p.lo || q[1] > p.hi) continue; w.pressT = (w.pressT || 0) + dt; if (w.pressT > 0.35) { w.pressT = 0; O.flatten(w, add(goal, p.n, -g + 0.012), p.n, 1); } return; } w.pressT = 0; };

  // ---- undecided: looked away from, it is in several places at once. Looked at, it is in one of them ----
  O.maybe = (w, dt) => {
    if (inHand(w) || w.clash || w.dying || w.cut) { w.spread = null; w.away = 0; return; } const see = (p) => dot(unit(sub(p, head)), look);
    if (!w.spread) { w.away = see(w.p) < 0.90 ? (w.away || 0) + dt : 0; if (w.away > 0.5) { w.spread = [{ p: w.p.slice(), s: rnd(0, 9) }]; for (let i = 0; i < 5; i++) { const o = any(), p = add(w.p, [o[0], o[1] * 0.45, o[2]], rnd(0.28, 0.62)); p[1] = clamp(p[1], 0.45, 2.1); if (dist(p, head) > 0.55) w.spread.push({ p, s: rnd(0, 9) }); } w.blur = 0; } return; }
    w.blur = Math.min(1, w.blur + dt * 1.4); w.v = [0, 0, 0]; for (const s of w.spread) s.p = add(s.p, [Math.sin(S.t * 0.7 + s.s) * 0.02 * dt, Math.sin(S.t * 0.9 + s.s * 2) * 0.03 * dt, Math.cos(S.t * 0.6 + s.s) * 0.02 * dt]);
    let hit = null, b = 0.955; for (const s of w.spread) { const k = see(s.p); if (k > b) { b = k; hit = s; } } if (hit) { const lost = w.spread.filter((s) => s !== hit).map((s) => s.p); w.p = hit.p.slice(); w.hist = null; w.spread = null; w.away = 0; emit('decided', { p: w.p, r: w.r, hue: w.hue, lost }); }
  };

  // ---- dark matter: a lump that shows only by its pull. Enough asteroids round it give it away ----
  O.pull = (p) => { const d = S.dark; if (!d) return null; const o = sub(d.p, p), l = len(o); return l > 1.5 ? null : mul(o, G * d.m / ((l * l + 0.02) * (l + 0.02))); };
  function dark(dt) {
    if (!S.dark) { if (S.t < 25) return; const a = Math.atan2(look[0], look[2]) + rnd(-0.9, 0.9); S.dark = { p: [head[0] + Math.sin(a) * 1.15, clamp(head[1] + rnd(-0.25, 0.15), 0.8, 1.8), head[2] + Math.cos(a) * 1.15], v: any().map((x) => x * 0.012), m: 1.5, seen: 0, found: 0 }; }
    const d = S.dark; d.p = add(d.p, d.v, dt); const o = sub(d.p, head), l = Math.hypot(o[0], o[2]); if (l > 1.7 || l < 0.7) d.v = add(d.v, [o[0] / l, 0, o[2] / l], (l > 1.7 ? -0.02 : 0.03) * dt); d.v[1] += (1.25 - d.p[1]) * 0.004 * dt; d.v = mul(d.v, len(d.v) > 0.03 ? 0.99 : 1);
    let n = 0; for (const c of S.crumbs) { const k = dist(c.p, d.p); c.dark = clamp((c.dark || 0) + (k < 0.42 ? dt * 1.5 : -dt), 0, 1); if (k < 0.36) n++; } d.seen += ((n >= 4 ? 1 : 0) - d.seen) * dt * 0.5; if (d.seen > 0.7 && !d.found) { d.found = 1; emit('darkfound', { p: d.p }); } d.show = (d.show || 0) + ((d.found ? 0.55 : clamp(n / 6, 0, 0.5)) - (d.show || 0)) * dt * 0.8;
  }

  O.gravityWave = (p, k = 1) => { S.ripple = { p: p.slice(), t: 0, k }; };
  O.step = (dt) => {
    for (const s of ['left', 'right']) frame(s); dark(dt);
    // a world carried through by hand has gone through as well
    for (const w of S.worlds) { const s = w.held?.[0], q = s && O.reach?.[s], over = q ? 1 : 0; if (!s) { w.over = undefined; continue; } if (w.over !== undefined && w.over !== over && w.held.length === 1 && S.gates.length) { emit('passed', { p: S.gates[0].p, to: S.gates[1].p, r: w.r, hue: w.hue }); if (w.life) strange(w, S.gates[0].odd); } w.over = over; }
    for (const g of S.gates) { g.k += (1 - g.k) * (1 - Math.exp(-dt * 1.6)); const h = g.held && hands[g.held]; if (g.held && !h?.pinch) g.held = null; if (h && g.held) { g.grip ??= sub(g.p, h.pinchAt); const was = g.p; g.p = mix(g.p, add(h.pinchAt, g.grip), 1 - Math.exp(-dt * 18)); g.v = mul(sub(g.p, was), 1 / Math.max(dt, 1e-3)); } else { g.v = mul(g.v, Math.exp(-dt * 1.6)); g.p = add(g.p, g.v, dt); } g.p[1] = Math.max(g.r + 0.05, g.p[1]); }
    if (S.gates.length === 2) { const [a, b] = S.gates, d = sub(b.p, a.p), l = len(d) || 1, need = a.r + b.r + 0.05; if (l < need) { const o = mul(d, (need - l) / l / 2); a.p = add(a.p, o, -1); b.p = add(b.p, o); } for (const w of S.worlds) if (live(w) && !w.clash && !w.flat && !w.spread) pass(w, w.r); for (const x of [...S.crumbs, ...S.cells, ...S.atoms.filter((q) => !q.bonds.length)]) pass(x, x.r || 0.012); }
    for (const b of S.bubbles) { b.age += dt; if (b.bloom) { b.r += (b.bloom - b.r) * (1 - Math.exp(-dt * 2.2)); if (b.held) b.grip = [0, b.r * 0.9, 0]; if (b.bloom - b.r < 0.003) b.bloom = 0; } const h = b.held && hands[b.held]; if (b.held && !h?.pinch) b.held = null; if (h && b.held) { const was = b.p; b.p = mix(b.p, add(h.pinchAt, b.grip), 1 - Math.exp(-dt * 12)); b.v = mul(sub(b.p, was), 1 / Math.max(dt, 1e-3)); } else if (!b.grow) { b.v = mul(b.v, Math.exp(-dt * 0.8)); b.p = add(b.p, b.v, dt); b.p[1] = Math.max(b.r + 0.05, b.p[1]); }
      // a quick fingertip through the skin bursts it
      if (!b.grow && b.age > 2) for (const s of ['left', 'right']) { const q = hands[s]; if (q && !q.pinch && len(q.v) > 1.5 && Math.abs(dist(q.tip, b.p) - b.r) < 0.05) { b.gone = 1; emit('pop', { p: b.p, r: b.r, law: b.law }); } }
      if (b.age > 240) { b.gone = 1; emit('pop', { p: b.p, r: b.r, law: b.law }); } }
    S.bubbles = S.bubbles.filter((b) => !b.gone);
    // the ripple goes out at a walking pace, so it can be watched; whatever it passes is drawn long and pressed flat in turn
    if (S.ripple) { const q = S.ripple; q.t += dt; for (const w of S.worlds) { const d = dist(w.p, q.p) - q.t * 0.62, e = Math.exp(-d * d * 5) * q.k * Math.exp(-q.t * 0.16); w.gw = 0.30 * e * Math.sin(d * 16); } if (q.t > 9) { S.ripple = null; for (const w of S.worlds) w.gw = 0; } }
    for (const i of S.images) i.t += dt; S.images = S.images.filter((i) => i.t < 9);
    for (const w of S.worlds) { if (w.persp) { const h = w.held.length && hands[w.held[0]]; if (h) w.r = clamp(w.persp * dist(w.p, head), 0.012, w.real); else w.persp = 0; } else if (w.real && !w.palm && !w.held.length && !w.clash) { w.r += (w.real - w.r) * (1 - Math.exp(-dt * 0.35)); if (w.real - w.r < 0.002) w.real = 0; } w.lived = (w.lived || 0) + dt * (1 - (w.slow || 0)); }
  };
  O.clear = () => { S.gates = []; S.bubbles = []; S.images = []; S.ripple = null; if (S.dark) S.dark.found = S.dark.show = 0; };
  void chem; void weigh; return O;
}
