// Putting your head into a wormhole: you look out of its other end. The sky closes like an iris for a moment, and when it
// opens you see the same worlds from where the other mouth is. Take your head out, on any side, and you are back.
// Rules only: main.js moves the world, fallview.js draws the iris.
const sub = (a, b) => a.map((x, i) => x - b[i]), len = (a) => Math.hypot(...a), clamp = (x) => Math.min(1, Math.max(0, x));
export const PEEP = { in: 0.02, out: 0.10, hold: 0.25, shut: 0.45, open: 0.7 };      // metres beyond the rim: near enough to go in, far enough to be out · then seconds

export function createPeep({ emit = () => {} } = {}) {
  // on: the head is at the other end. k: how far the iris is closed. off: by how much the world has moved, for you
  const P = { on: false, k: 0, off: [0, 0, 0], held: 0, turn: 0, odd: null, a: 0, b: 0 };
  P.clear = () => { Object.assign(P, { on: false, k: 0, off: [0, 0, 0], held: 0, turn: 0 }); };
  // head: where it really is, before anything was moved. may: not in a game with others, and not while a hand holds something
  P.step = (dt, head, gates, may) => {
    if (P.turn) { P.k = clamp(P.k + dt / PEEP.shut); if (P.k < 1) return; P.turn = 0; const a = gates.find((g) => g.id === P.a), b = gates.find((g) => g.id === P.b); P.on = P.want && !!a && !!b; P.off = P.on ? sub(a.p, b.p) : [0, 0, 0]; emit(P.on ? 'peep' : 'unpeep', { p: head.slice(), odd: P.odd }); return; }
    P.k = clamp(P.k - dt / PEEP.open);
    if (P.on) { const a = gates.find((g) => g.id === P.a), b = gates.find((g) => g.id === P.b); if (!a || !b || !may || len(sub(head, a.p)) > a.r + PEEP.out) { P.turn = 1; P.want = false; return; } P.off = sub(a.p, b.p); return; }
    const a = may && gates.length === 2 && gates.find((g) => g.k > 0.9 && !g.held && len(sub(head, g.p)) < g.r + PEEP.in); P.held = a ? P.held + dt : 0; if (P.held < PEEP.hold) return;
    P.held = 0; P.a = a.id; P.b = gates.find((g) => g !== a).id; P.odd = a.odd; P.want = true; P.turn = 1;
  };
  return P;
}
