// What a black hole does to whoever puts their head in. Nobody dies, and nothing is turned back: near it time runs slower
// for you than for everything else. The sky closes to a small circle, it is quiet for a few seconds, and when you are out
// again ten minutes have gone by for your worlds. In a game with others only the seconds are lost.
// Rules only: how it looks is in fallview.js.
const sub = (a, b) => a.map((x, i) => x - b[i]), len = (a) => Math.hypot(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const FALL = { near: 0.40, touch: 0.11, hold: 0.45, close: 2.6, dark: 4.4, most: 10, open: 3.4, age: 600, step: 0.05 };      // metres from its rim, metres, then seconds. age: how much later it is outside

export function createFall({ emit = () => {} } = {}) {
  // lean: how far the dark has grown round the hole as you come near. k: how far the sky has closed. left: seconds of the world still to be run through
  const F = { on: false, t: 0, k: 0, lean: 0, held: 0, left: 0, ran: 0, spent: false, dir: [0, 0, -1], up: [0, 0.6, -0.8], out: 0 };
  F.clear = () => { Object.assign(F, { on: false, t: 0, k: 0, lean: 0, held: 0, left: 0, spent: true, out: 0 }); };
  // holes: those there are. alone: whether the worlds are yours only, so that they may run ahead
  F.step = (dt, head, look, holes, alone) => {
    let h = null, d = 9; for (const o of holes) { const q = len(sub(o.p, head)) - o.r; if (q < d) { d = q; h = o; } }
    if (!F.on) {
      if (F.spent && d > FALL.near + 0.05) F.spent = false; const want = F.spent ? 0 : 0.5 * smooth(FALL.near, FALL.touch, d); F.lean += (want - F.lean) * (1 - Math.exp(-dt * 4)); if (F.lean < 0.002) F.lean = 0;
      if (h && d < FALL.near) { const to = sub(h.p, head), l = len(to) || 1; if (l > 0.03) F.dir = to.map((x) => x / l); }
      F.held = !F.spent && d < FALL.touch ? F.held + dt : 0; if (F.held < FALL.hold) return;
      F.up = look.map((x, i) => x + (i === 1 ? 0.45 : 0));  Object.assign(F, { on: true, t: 0, held: 0, left: alone ? FALL.age : 0, ran: 0, out: 0 }); emit('fallin', { p: h.p.slice() }); return;
    }
    F.up = F.up.map((x, i) => x + (look[i] + (i === 1 ? 0.10 : 0) - x) * (1 - Math.exp(-dt * 0.9)));      // what is left of the sky drifts to where you look
    F.t += dt; if (!F.out) { F.k = smooth(0, FALL.close, F.t); if (F.t > FALL.close + FALL.dark && (F.left <= 0 || F.t > FALL.close + FALL.most)) { F.out = F.t; F.left = 0; emit('fallout', { p: head.slice(), sec: F.ran }); } }
    else { F.k = 1 - smooth(0, FALL.open, F.t - F.out); F.lean = Math.min(F.lean, 0.5 * F.k); if (F.t - F.out >= FALL.open) { F.on = false; F.k = 0; F.lean = 0; F.spent = true; } }
  };
  // whether the world is running ahead now, out of sight
  F.running = () => F.on && !F.out && F.k >= 1 && F.left > 0;
  F.ran1 = (sec) => { F.left -= sec; F.ran += sec; };
  return F;
}
