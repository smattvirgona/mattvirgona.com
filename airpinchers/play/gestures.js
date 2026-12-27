// Turns tracked joints into the few things the games need: where the hand is, how fast,
// pinching, how closed, and the three strikes (chop, punch, open palm).
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
const unit = (a) => { const l = len(a) || 1; return a.map((x) => x / l); }, mid = (a, b) => a.map((x, i) => (x + b[i]) / 2), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// every part of a hand that can touch something: name, and how thick it is there
const SOLID = [['thumb-tip', 0.009], ['thumb-phalanx-distal', 0.010], ['thumb-phalanx-proximal', 0.012], ...['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'].flatMap((f, i) => [[`${f}-tip`, 0.0075 - i * 0.0004], [`${f}-phalanx-distal`, 0.008], [`${f}-phalanx-intermediate`, 0.009], [`${f}-phalanx-proximal`, 0.011]])];
const FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];

export function createGestures(onStrike) {
  const st = { left: { cool: 0, v: [0, 0, 0] }, right: { cool: 0, v: [0, 0, 0] } };
  const G = { hands: { left: null, right: null } };
  // J: joint name → [x, y, z] in the shared frame; null if the hand is not seen. head: same frame, the hole is at 0
  G.read = (side, J, head, dt) => {
    const s = st[side];
    if (!J || !J.wrist || !J['index-finger-tip'] || !J['middle-finger-metacarpal']) { s.p = null; s.solid = null; s.pinch = false; s.v = [0, 0, 0]; return (G.hands[side] = null); }
    const p = mid(J['middle-finger-metacarpal'], J['middle-finger-phalanx-proximal']), tip = J['index-finger-tip'];
    const fwd = unit(sub(J['middle-finger-phalanx-proximal'], J.wrist));
    let n = unit(cross(sub(J['index-finger-phalanx-proximal'], J.wrist), sub(J['pinky-finger-phalanx-proximal'], J.wrist))); if (side === 'left') n = n.map((x) => -x);
    let curl = 0; for (const f of FINGERS.slice(1)) curl += dot(unit(sub(J[`${f}-phalanx-intermediate`], J[`${f}-phalanx-proximal`])), fwd) + dot(unit(sub(J[`${f}-tip`], J[`${f}-phalanx-intermediate`])), fwd);
    const fist = Math.min(1, Math.max(0, (1 - curl / 6) / 1.15));
    const gap = len(sub(J['thumb-tip'], tip));
    const solid = [{ p, r: 0.020, palm: 1 }]; for (const [k, r] of SOLID) if (J[k]) solid.push({ p: J[k], r, tip: k.endsWith('-tip'), k });
    // where a thing lies best in an open hand: over the knuckles, a little toward the fingers. Not from the fingertips: when they curl, as
    // they do in any hand that rests, they would draw it back to the wrist
    const hub = [0, 1, 2].map((i) => FINGERS.reduce((q, f) => q + J[`${f}-phalanx-proximal`][i], 0) / 4 + fwd[i] * 0.016);
    return G.feel(side, { p, tip, n, fwd, fist, gap, solid, hub, pinchAt: mid(J['thumb-tip'], tip) }, head, dt);
  };
  // the same from anything else that can point: a controller, a mouse, a test
  G.feel = (side, h, head, dt) => {
    const s = st[side];
    if (s.p && dt > 0) { const raw = sub(h.p, s.p).map((x) => x / dt), l = len(raw), e = 1 - Math.exp(-dt / 0.035); if (l < 12) s.v = s.v.map((x, i) => x + (raw[i] - x) * e); }
    s.p = h.p;
    s.pinch = h.pinch ?? (s.pinch ? h.gap < 0.036 : h.gap < 0.017 && h.fist < 0.85);
    const speed = len(s.v), d = unit(s.v); s.cool -= dt;
    s.run = speed > 0.9 ? (s.run || 0) + speed * dt : 0;            // how far it has swung, so a twitch does not count
    if (s.cool <= 0 && !s.pinch && speed > 1.35 && s.run > 0.07) {
      const toHole = G.toward ? G.toward(h.p, head) : unit(h.p.map((x) => -x)), ahead = dot(d, toHole), flat = dot(d, h.n);
      const kind = h.fist > 0.6 && ahead > 0.35 ? 'punch' : flat > 0.62 && ahead > 0.25 && h.fist < 0.5 ? 'palm' : Math.abs(flat) < 0.75 && ahead > -0.35 && h.fist < 0.6 ? 'chop' : null;
      if (kind) { s.cool = 0.32; onStrike({ side, kind, p: h.p.slice(), d, n: h.fwd, power: Math.min(1.6, speed / 2) }); }
    }
    // how fast each part moves, so that it can push
    const old = s.solid; if (h.solid) for (const q of h.solid) { const o = old && dt > 0 && old.find((x) => x.k === q.k); q.v = o ? q.p.map((x, i) => { const v = (x - o.p[i]) / dt; return Math.abs(v) < 8 ? o.v[i] + (v - o.v[i]) * (1 - Math.exp(-dt / 0.03)) : 0; }) : [0, 0, 0]; } s.solid = h.solid || null;
    return (G.hands[side] = { on: true, solid: h.solid, p: h.p, hub: h.hub, v: s.v.slice(), n: h.n, fwd: h.fwd, tip: h.tip, pinchAt: h.pinchAt, pinch: s.pinch, fist: h.fist });
  };
  return G;
}
