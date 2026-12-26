// The other keeper when nobody else is there. It has a whole cosmos of its own to look after, under the same rules
// (sim.js, keepers.js), and does in it what a person does, at about the speed of one. Also shows how it goes on a screen.
import { createWorld, R } from './sim.js?v=19';
import { createKeepers, levels, CALM } from './keepers.js?v=16';
import { band } from './climate.js?v=3';
const add = (a, b, s = 1) => a.map((x, i) => x + b[i] * s), sub = (a, b) => add(a, b, -1), len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((x) => x / l); }, rnd = (a = 1, b = 0) => b + (a - b) * Math.random();

// what somebody does with a corner. W: the cosmos in it. K: its keeper. Works on any of them
export function createMind({ W, K, skill = 0.55 }) {
  let wait = 5, busy = 0, throwIn = CALM * rnd(1.3, 1.02); const seen = new Map(), M = { hands: [null, null] };
  M.step = (dt) => {
    const S = W.S, f = [-Math.sin(K.front), 0, -Math.cos(K.front)], r = [-f[2], 0, f[0]], at = add(add(K.at, f, 0.85), [0, 1.22, 0]), sun = S.worlds.find((w) => w.star === 1 && !w.voyage && !w.dying), mine = S.worlds.filter((w) => !w.star && !w.voyage && !w.gone && !w.sunk && !w.raw), t = K.t; busy = Math.max(0, busy - dt);
    M.hands = [add(add(at, r, -0.16 - 0.04 * Math.sin(t * 0.8)), [0, -0.18 + 0.05 * busy, 0]), add(add(at, r, 0.16 + 0.04 * Math.sin(t * 0.7)), [0, -0.18 + 0.05 * busy, 0])]; if (K.over) return;
    // whatever is coming is met, if it is seen in time
    for (const w of S.worlds) if (w.voyage?.in && len(sub(w.p, at)) < 1.15 && !seen.has(w.id)) { const ahead = K.mine() - Math.max(0, ...[...K.others.values()].map((o) => o.score)); seen.set(w.id, Math.random() < skill * (w.star === 1 ? 0.75 : w.star === 3 ? 0.6 : 1) - Math.max(0, ahead) * 0.02 ? 0.35 + rnd(0.5) : -1); }
    for (const [id, left] of seen) if (left > 0) { const w = S.worlds.find((x) => x.id === id); if (!w?.voyage) { seen.set(id, -1); continue; } seen.set(id, Math.max(0.001, left - dt)); if (left - dt <= 0.001) { const out = unit(add(sub(w.p, at), [rnd(0.6, -0.6), 0.35, rnd(0.6, -0.6)])); w.v = out.map((x) => x * 1.3); busy = 1; M.hands[0] = w.p.slice(); seen.set(id, -1); } }
    if (seen.size > 24) for (const id of seen.keys()) if (!S.worlds.some((x) => x.id === id && x.voyage)) seen.delete(id);
    if ((wait -= dt) > 0) return; wait = rnd(9, 5) * (1.35 - 0.5 * skill);
    if (!sun) { M.none ??= t; if (t - M.none < 55) { wait = 4; return; } const w = W.make({ p: at.slice(), r: 0.016, star: 1, lit: 0.2 }); if (w) { w.bloom = R.sun * 1.05; busy = 1; } wait += 5; return; }
    M.none = undefined; const bare = mine.find((w) => !w.life && w.age > 5 && w.r > 0.03); if (bare) { W.wake(bare, 'small', [3, 3, 5, 5, 8, 13][(Math.random() * 6) | 0]); busy = 1; return; }
    if (mine.length < 4) { const a = rnd(6.283), b = band(sun.r), d = rnd(b.far - 0.06, b.near + 0.06), w = W.make({ p: add(sun.p, [Math.cos(a) * d, rnd(0.08, -0.08), Math.sin(a) * d]), r: 0.014, wet: rnd(0.8, 0.4), air: rnd(0.8, 0.4), warm: 0.12, molten: 1 }); if (w) { w.bloom = rnd(0.062, 0.040); busy = 1; } return; }
    if (K.mode === 'battle' && t > throwIn) { throwIn = t + rnd(30, 17) * (1.4 - 0.6 * skill); const foes = [...K.others].filter(([, o]) => o.sun); if (!foes.length) return; const [to] = foes[(Math.random() * foes.length) | 0], d = unit(sub(K.place(to), at)), x = Math.random(), p = add(at, d, 0.45), w = W.make(x < 0.62 ? { p, r: rnd(0.058, 0.034), warm: 0.8, molten: 0.8 } : x < 0.86 ? { p, r: 0.125, star: 1, lit: 1 } : { p, r: 0.030, star: 3 }); if (w) { w.age = 9; K.thrown(w, d.map((q) => q * rnd(1.9, 1.3))); if (!w.voyage) w.gone = true; busy = 1; } }
  };
  return M;
}

// a rival at home in the far corner, told about you and telling you, exactly as another headset would
export function createRival({ K, name = 'rival', skill = 0.55 }) {
  const W = createWorld((Math.random() * 1e9) | 0), Q = createKeepers({ W, emit: () => {} }), mind = createMind({ W, K: Q, skill }), head = [0, 1.55, 0]; W.flung = null; let due = 0;
  Q.start(K.mode, { me: name, order: K.order, at: [0, 0, 0], front: 0, left: K.left }); Q.send = (m) => K.hear(name, m); W.hands(head, { left: null, right: null }, [0, 0, -1]);
  return { name, W, K: Q, hear: (m) => Q.hear(K.me, m), step(dt, tell) { Q.step(dt); W.hands(head, { left: null, right: null }, [0, 0, -1]); mind.step(dt); W.step(dt); const out = W.events.filter((e) => e.type === 'blast'); W.events.length = 0; if ((due -= dt) <= 0) { due = 1 / 12; K.hear(name, Q.tell(head, { left: { p: mind.hands[0] }, right: { p: mind.hands[1] } })); Q.hear(K.me, tell()); } return out.map((e) => ({ ...e, p: K.toMine(Q.toAll(e.p)) })); } };
}
void levels;
