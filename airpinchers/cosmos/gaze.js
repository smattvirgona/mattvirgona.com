// Looking into a world. Lift one that lies in your palm toward your eyes, keep still and look at it: after two seconds
// a view of its ground opens behind it. It stays while you look at it or at the world, also when you carry the world
// nearer to a sun to see what that does. It closes when you look away, and when the world leaves your hand.
// Rules only, like sim.js: no drawing here.
const sub = (a, b) => a.map((x, i) => x - b[i]), len = (a) => Math.hypot(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const LOOK = { near: 0.50, still: 0.25, fill: 2, cone: 0.42, keep: 0.62, away: 1.2, far: 0.95 };      // metres, metres a second, seconds, radians, radians, seconds, metres
const angle = (d, to) => { const l = len(to) || 1; return Math.acos(clamp((d[0] * to[0] + d[1] * to[1] + d[2] * to[2]) / l, -1, 1)); };

export function createGaze(S, emit) {
  // id: the world being looked at. k: how far the two seconds have got. open: the view is there. at, yaw: where it stands
  const G = { id: 0, k: 0, open: false, at: [0, 0, 0], yaw: 0, off: 0, spent: 0 };
  // a world with ground, or a sky, to look at: not a sun, nor one that is still being made or is coming apart
  G.fits = (w) => !w.star && !w.raw && w.form === undefined && !w.dying && !w.clash && !w.cut && !w.flat && !w.persp && !w.gone && !w.sunk;
  const shut = () => { const w = S.worlds.find((x) => x.id === G.id); emit('lookaway', { p: G.at.slice(), id: G.id }); G.open = false; G.k = 0; G.off = 0; G.spent = w ? w.id : 0; G.id = 0; };
  G.close = () => { if (G.open) shut(); };
  G.step = (dt, hands, head, dir) => {
    if (G.open) {
      const w = S.worlds.find((x) => x.id === G.id); if (!w || !w.palm || !G.fits(w)) return shut();
      const seen = Math.min(angle(dir, sub(w.p, head)), angle(dir, sub(G.at, head))) < LOOK.keep; G.off = seen ? 0 : G.off + dt; if (G.off > LOOK.away) shut(); return;
    }
    let best = null, bd = 9; for (const w of S.worlds) { if (!w.palm || !G.fits(w)) continue; const d = len(sub(w.p, head)); if (d < bd) { bd = d; best = w; } }
    // seen once, it has to be lowered or looked away from before it opens again
    if (G.spent) { const s = S.worlds.find((x) => x.id === G.spent); if (!s || !s.palm || len(sub(s.p, head)) > LOOK.near + 0.06 || angle(dir, sub(s.p, head)) > LOOK.keep) G.spent = 0; }
    const h = best && hands[best.palm === 'both' ? 'left' : best.palm], ok = h && best.id !== G.spent && bd < LOOK.near && len(h.v) < LOOK.still && angle(dir, sub(best.p, head)) < LOOK.cone;
    if (ok && best.id !== G.id) { G.id = best.id; G.k = 0; }
    G.k = clamp(G.k + (ok ? dt / LOOK.fill : -dt / 0.8), 0, 1); if (G.k <= 0 && !ok) G.id = 0; if (G.k < 1) return;
    // it opens behind the world and a little above it, level with the eyes at most
    const to = sub(best.p, head), flat = Math.hypot(to[0], to[2]) || 1e-3, up = clamp(Math.atan2(to[1], flat) + 0.50, -0.14, 0.06); G.yaw = Math.atan2(-to[0], -to[2]);
    G.at = [head[0] + to[0] / flat * LOOK.far * Math.cos(up), Math.max(0.55, head[1] + LOOK.far * Math.sin(up)), head[2] + to[2] / flat * LOOK.far * Math.cos(up)]; G.open = true; G.off = 0; emit('look', { p: G.at.slice(), id: best.id, from: best.p.slice() });
  };
  return G;
}
