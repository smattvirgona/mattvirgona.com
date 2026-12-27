// A world comes to be between your hands, for as long as you hold it, and never all at once: gas draws together, its
// heart begins to glow, it is a ball of fire, a crust grows over it in patches, and last come air, clouds and seas.
// Let go at any time and it is what it is by then. How far apart the hands drew the gas decides what it wants to be.
// Held with two pinches or between two open palms; one hand near it warms or cools what comes. Rules only.
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), dist = (a, b) => len(sub(a, b)), unit = (a) => { const l = len(a); return l > 1e-9 ? a.map((x) => x / l) : [0, 1, 0]; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t;
export const TIME = 12, GIANT = 0.085, FIRM = 0.42;      // seconds to hold · how big the gas has to be drawn for a giant · when it stops being gas
export const ROUND = 0.053, HEAVY = 0.026;      // less gas than this only makes an asteroid · how big one has to become to pull itself round
export const wants = (r) => (r >= GIANT ? 'giant' : r >= ROUND ? 'rock' : 'stone');

export function createForm({ S, emit, rnd, settle, R }) {
  const F = {};
  const begin = (w) => { w.form = 0; w.full = w.pulled || w.r; w.want = wants(w.full); w.lean = 0; w.born = w.want === 'stone' ? { wet: 0, air: 0, warm: 0.05 } : { wet: rnd(0.38, 0.92), air: rnd(0.45, 0.85), warm: rnd(0.04, 0.20) }; w.squash = 1; };
  // everything that shows is worked out from how far it has come, so it can also sink back
  function shape(w) {
    const f = w.form, b = w.born, giant = w.want === 'giant', to = giant ? clamp(w.full * 0.80, 0.062, 0.080) : w.want === 'stone' ? clamp(w.full * 0.40, 0.012, 0.022) : clamp(w.full * 0.66, HEAVY + 0.002, R.gas * 0.96); w.r = lerp(w.full, to, smooth(0.03, 0.94, f));
    if (giant) { w.tat = 1 - smooth(0.12, 0.92, f); w.heart = 0.75 * smooth(0.05, 0.35, f) * (1 - smooth(0.45, 0.95, f)); w.warm = lerp(0.15, 0.7, smooth(0.05, 0.4, f)) * (1 - smooth(0.5, 1, f)) + smooth(0.5, 1, f) * (b.warm + 0.5 * w.lean); w.molten = 0; if (f > 0.6) { w.raw = 0; w.gas = 1; } return; }
    w.tat = 1 - smooth(0.06, 0.38, f); w.heart = smooth(0.05, 0.30, f) * (1 - smooth(0.33, 0.50, f)); w.molten = smooth(0.18, 0.40, f) * (1 - smooth(0.50, 0.90, f));
    w.warm = f < 0.45 ? lerp(0.15, 1, smooth(0.10, 0.40, f)) : lerp(1, b.warm + 0.42 * w.lean, smooth(0.50, 0.90, f)); w.wet = clamp(b.wet - 0.3 * w.lean, 0, 1) * smooth(0.68, 1, f); w.air = b.air * smooth(0.60, 0.94, f);
    if (f >= FIRM && w.raw) { w.raw = 0; if (w.want === 'stone') { w.lump = 1; w.shard = 1; } emit('firm', { p: w.p, r: w.r, hue: w.hue, id: w.id }); }
  }
  // k: how much further, this moment. lean: above 0 it will be a hot dry world, below it a cold wet one
  F.more = (w, k, lean = 0) => { const was = w.r;
    if (w.form === undefined) begin(w); w.busy = 0.25; w.growing = false; w.lean = clamp(w.lean + lean, -1, 1); w.form = Math.min(1, w.form + k); shape(w); if (w.form < 0.5) w.r = was + clamp(w.r - was, -0.0006, 0.0006); if (w.form < 1) return;
    const kind = w.want; w.raw = 0; w.gas = kind === 'giant' ? 1 : 0; w.form = undefined; w.heart = 0; w.tat = 0; w.cook = 0; w.whole = S.t; w.settle = 0; emit('formed', { p: w.p, r: w.r, hue: w.hue, id: w.id, want: kind });
  };
  // held with both hands, and still. Once it is whole it is finished: holding it is only holding it (law 1)
  F.hold = (w, dt) => { if (!w.raw && w.form === undefined) return false; F.more(w, dt / TIME); return true; };
  // nobody is holding it: gas thins out again, and what is already rock stays as it is, and cools
  F.idle = (w, dt) => { if (w.busy) w.busy = Math.max(0, w.busy - dt); if (w.form === undefined || w.busy || w.held.length || w.cradled) return; if (w.raw) { w.form -= dt * 0.03; if (w.form <= 0) { w.form = undefined; w.heart = 0; w.tat = 1; } else shape(w); return; } F.stop(w); };
  F.stop = (w) => { if (w.form === undefined || w.raw) return; w.form = undefined; w.heart = 0; w.tat = 0; w.cook = 0; if (w.warm > 0.35) w.settle = 1; emit('halfway', { p: w.p, r: w.r, hue: w.hue, id: w.id }); };

  // ---- between two open palms that face each other. Nothing has to touch, and the hands need not press
  // held between them means over the knuckles of both, not between the wrists
  F.palms = (dt, hands) => {
    const L = hands.left, Q = hands.right, at = (h) => h.hub || h.p; let c = F.now; const on = !!c, a = L && Q ? sub(at(Q), at(L)) : null, span = a ? len(a) : 0, ax = a ? unit(a) : null, need = on ? 0.15 : 0.38;
    let ok = a && !L.pinch && !Q.pinch && L.fist < 0.62 && Q.fist < 0.62 && span > 0.07 && span < 0.75 && dot(L.n, ax) > need && dot(Q.n, ax) < -need && len(L.v) < (on ? 1 : 0.5) && len(Q.v) < (on ? 1 : 0.5); const mid = a ? add(at(L), a, 0.5) : null;
    if (c) { if (ok) c.near = Math.min(c.near, span); if (c.w.gone || c.w.dying || c.w.clash || c.w.held.length || c.w.sunk || c.w.star > 1) { c.w.cradled = 0; F.now = c = null; } else if (ok && (span > c.near + 0.17 || dist(c.w.p, mid) > 0.16 + c.w.r)) ok = false; }
    if (!c) { if (!ok) return; let best = null, bd = Math.max(0.09, span * 0.34); for (const w of S.worlds) { if (!(w.raw || w.form !== undefined) || w.star || w.gone || w.sunk || w.held.length || w.clash || w.dying || w.flat) continue; const d = dist(w.p, mid); if (d < bd) { bd = d; best = w; } } if (!best) return; c = F.now = { w: best, t: 0, lost: 0, near: span }; best.palm = null; best.cradled = 1; best.growing = false; emit('cradle', { p: best.p, r: best.r, hue: best.hue }); }
    const w = c.w; if (!ok) { c.lost += dt; w.v = w.v.map((x) => x * Math.exp(-dt * 6)); if (c.lost < 0.35) return; w.cradled = 0; F.now = null; w.freed = 0.45; w.busy = 0; F.stop(w); settle(w, 0); return; }
    c.lost = 0; c.t += dt; const was = w.p; w.p = add(w.p, sub(mid, w.p), 1 - Math.exp(-dt * 8)); w.v = sub(w.p, was).map((x) => x / Math.max(dt, 1e-3)); w.feel = []; if (c.t > 0.3) { w.cooking = F.hold(w, dt) ? 1 : 0; if (w.cooking && (c.tick = (c.tick || 0) - dt) <= 0) { c.tick = 0.05; c.side = !c.side; emit('cook', { p: at(c.side ? L : Q), to: w.p, r: w.r, hue: w.hue }); } }
  };
  return F;
}
