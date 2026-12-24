// A stand-in second player on the far side of the hole. It uses exactly what a person elsewhere
// would send (head, hands, strikes), so playing against it also tests that path. ?bot
export function createBot(W, id = 'bot', skill = 0.86) {
  const p = W.join(id); let at = [0.25, 0, -0.75], aim = null, luck = {}, next = 1;
  return { id, step(dt) {
    if (!W.state.players[id]) return; const S = W.state, head = [0, 0.28, -1.2]; let pinch = false, fist = 0, goal = [0.22 + Math.sin(S.t) * 0.03, -0.05, -0.80 + Math.cos(S.t * 0.7) * 0.03];
    if (S.game === 'feed' || S.game === 'lobby') {
      const q = (S.t + 1.3) % 4.2; pinch = q < 1.3; goal = [-0.10 + q * 0.18, -0.03, -0.70]; if (q > 1.35) goal = [0.42, 0, -0.62];
      if (S.t > next) { next = S.t + 6; W.strike(id, { kind: 'chop', p: [0.1, 0, -0.75], d: [-0.2, 0, 1], n: [0, 1, 0], power: 1 }); }
    } else {
      const t = S.things.find((x) => x.to === id && x.mode === 'fly' && S.t > x.arrive - 0.32); // it does not serve: a person starts
      if (t) { luck[t.arrive] ??= Math.random(); if (luck[t.arrive] < skill) { goal = [t.p[0], t.p[1], t.p[2] + 0.02]; fist = t.kind === 'burst' ? 1 : 0; } }
    }
    const was = at, e = 1 - Math.exp(-dt * (aim ? 20 : 13)); at = at.map((x, i) => x + (goal[i] - x) * e);
    const v = at.map((x, i) => (x - was[i]) / Math.max(dt, 1e-3));
    W.hands(id, head, { right: { on: true, p: at, v, n: [0, 0, 1], tip: at, pinchAt: at, pinch, fist }, left: null });
  } };
}
