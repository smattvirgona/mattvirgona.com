// When the choices rise out of the water, and when they sink again. Hold either hand flat over the water, palm down,
// keep it still and look at it: a ring closes under it in a little over a second, and they come up. They stay where they
// came up, so both hands are free. They sink when your hands have left, when you walk off, or when you press them down.
// Rules only: what is on it and how it looks is in shelf.js.
const sub = (a, b) => a.map((x, i) => x - b[i]), len = (a) => Math.hypot(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const MENU = { flat: 0.80, still: 0.16, fill: 1.1, cone: 0.62, reach: 0.42, away: 1.8, up: 1.3, down: 0.8 };      // how level the palm is, metres a second, seconds, radians, metres, seconds, seconds to rise and to sink

export function createMenu({ S, emit = () => {} }) {
  // k: how far the ring has closed. lift: how far they have come up. base, f, r: where they stand, which way they look
  const M = { open: false, k: 0, lift: 0, side: null, base: null, f: [0, 0, -1], r: [1, 0, 0], off: 0, spent: { left: 0, right: 0 } };
  const busy = (h) => S.worlds.some((w) => !w.gone && len(sub(w.p, h.p)) < w.r + 0.14) || S.atoms?.some((a) => a.held || len(sub(a.p, h.p)) < 0.07) || S.gates?.some((g) => g.held);
  M.close = () => { if (!M.open) return; M.open = false; M.k = 0; M.off = 0; M.spent.left = M.spent.right = 1; emit('sink', { p: [M.base[0], 0, M.base[2]] }); };
  M.step = (dt, hands, head, dir, floor = 0) => {
    const flat = (h) => h && !h.pinch && h.fist < 0.42 && h.n[1] < -MENU.flat, both = ['left', 'right'];
    if (M.open) {
      const near = both.some((s) => hands[s] && len(sub(hands[s].p, M.base)) < MENU.reach), gone = len(sub([head[0], 0, head[2]], [M.base[0], 0, M.base[2]])) > 1.3; M.off = near ? 0 : M.off + dt;
      const push = M.lift > 0.9 && both.some((s) => flat(hands[s]) && hands[s].v[1] < -0.45 && len(sub(hands[s].p, M.base)) < 0.30); if (gone || push || M.off > MENU.away) M.close();
    } else {
      // once it has sunk, a hand must turn or leave before it calls it again. And not while the other one holds something
      for (const s of both) if (!flat(hands[s])) M.spent[s] = 0;
      let on = null; for (const s of M.side && M.k > 0 ? [M.side] : both) { const h = hands[s]; if (M.spent[s] || hands[s === 'left' ? 'right' : 'left']?.pinch || !flat(h) || len(h.v) > MENU.still || busy(h)) continue; const to = sub(h.p, head), l = len(to), ahead = Math.hypot(to[0], to[2]); if (ahead < 0.18 || l > 0.85 || h.p[1] < floor + 0.45 || h.p[1] > head[1] - 0.12) continue; if (Math.acos(clamp((to[0] * dir[0] + to[1] * dir[1] + to[2] * dir[2]) / l, -1, 1)) > MENU.cone) continue; on = s; break; }
      if (on) M.side = on; M.k = clamp(M.k + (on ? dt / MENU.fill : -dt / 0.5), 0, 1);
      if (M.k >= 1) { const h = hands[M.side], to = sub(h.p, head), q = Math.hypot(to[0], to[2]) || 1; M.f = [to[0] / q, 0, to[2] / q]; M.r = [-M.f[2], 0, M.f[0]]; M.base = [h.p[0] + M.f[0] * 0.13, Math.min(h.p[1] + 0.045, head[1] - 0.16), h.p[2] + M.f[2] * 0.13]; M.open = true; M.off = 0; emit('rise', { p: [M.base[0], 0, M.base[2]] }); }
    }
    M.lift = clamp(M.lift + (M.open ? dt / MENU.up : -dt / MENU.down), 0, 1);
  };
  return M;
}
