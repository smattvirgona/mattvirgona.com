// How somebody else stands, worked out from the little that is known: where their eyes are and which way they look, and
// where their palms are. The rest (chest, elbows, hips, knees) is a good guess that never leaves what is known: the head
// is where the head is, an arm ends in the palm, and the feet are on the floor. Rules only; bodies.js draws it.
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a); return l > 1e-6 ? a.map((x) => x / l) : [0, -1, 0]; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), turn = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, near = (dt, k) => 1 - Math.exp(-dt * k);
export const EYES = 1.62;      // the figure is modelled with its eyes this high, and made as tall as you are

// the figure at rest, arms held a little out: where each part begins and ends, and what comes before it
const up = (s) => [s * 0.176, 1.375, 0.015], el = (s) => [s * 0.355, 1.160, 0.015], pa = (s) => [s * 0.575, 0.898, 0.015], hj = (s) => [s * 0.085, 0.90, 0], kn = (s) => [s * 0.10, 0.49, -0.012], an = (s) => [s * 0.11, 0.07, 0.02];
export const REST = [[[0, 0.93, 0], [0, 1.12, 0.004]], [[0, 1.12, 0.004], [0, 1.40, 0.018]], [[0, 1.40, 0.018], [0, 1.515, 0.004]], ...[-1, 1].flatMap((s) => [[up(s), el(s)], [el(s), pa(s)], [hj(s), kn(s)], [kn(s), an(s)]]), [[0, 1.545, 0], [0, 1.685, 0]]];
export const BONES = REST.length;      // 0 hips · 1 chest · 2 head · then for left and right: upper arm, forearm, thigh, shin · last the skull, which nods and turns by itself
const L = REST.map(([a, b]) => len(sub(b, a)));

// two bones from a to b, bending toward pole. What is out of reach is reached all the same: the arm grows a little
// was: which way it bent a moment ago, so that it swings round and never flips
function bend(a, b, l1, l2, pole, was, k0) {
  const d = sub(b, a), far = Math.max(len(d), 1e-4), k = Math.max(1, far / ((l1 + l2) * 0.998)), p = l1 * k, q = l2 * k, x = clamp((far * far + p * p - q * q) / (2 * far), -p, p), u = unit(d), h = Math.sqrt(Math.max(0, p * p - x * x)), to = unit(sub(pole, u.map((v) => v * dot(pole, u)))), mid = was.d ? add(was.d, sub(to, was.d), k0) : to, side = unit(sub(mid, u.map((v) => v * dot(mid, u)))); was.d = side; return add(add(a, u, x), side, h);
}

// s: what is remembered from before. head: the eyes. look: which way they look, if it is known. hands: [left, right] palms, or nothing
export function pose(s, dt, { head, look, hands = [], floor = 0 }) {
  const first = !s.head; s.head = first || len(sub(head, s.head)) > 1.2 ? head.slice() : add(s.head, sub(head, s.head), near(dt, 15)); if (first) { s.palm = [null, null]; s.tall = 1.5; s.lost = [9, 9]; s.sure = [0, 0]; s.bent = [{}, {}, {}, {}]; }
  const both = hands[0] && hands[1] ? add(hands[0], sub(hands[1], hands[0]), 0.5) : hands[0] || hands[1], ahead = both && Math.hypot(both[0] - head[0], both[2] - head[2]) > 0.16 ? Math.atan2(head[0] - both[0], head[2] - both[2]) : null;
  const want = look ? Math.atan2(-look[0], -look[2]) : ahead ?? s.yaw ?? 0, flat = look ? Math.hypot(look[0], look[2]) : 1; if (first) s.yaw = s.face = want; s.look = look ? unit(add(s.look || look, sub(look, s.look || look), near(dt, 12))) : [-Math.sin(s.face), 0, -Math.cos(s.face)];
  if (flat > 0.35) s.face += turn(want - s.face) * near(dt, 12); const to = s.face + (ahead === null ? 0 : clamp(turn(ahead - s.face), -0.7, 0.7) * 0.35), off = turn(to - s.yaw); s.yaw += off * near(dt, Math.abs(off) > 0.9 ? 6 : 2.6);      // a glance turns the head, looking longer turns the body
  const high = s.head[1] - floor; s.tall = clamp(Math.max(s.tall - dt * 0.002, high), 1.42, 2.05); const k = s.tall / EYES, fw = [-Math.sin(s.yaw), 0, -Math.cos(s.yaw)], rt = [Math.cos(s.yaw), 0, -Math.sin(s.yaw)], low = clamp(s.tall - high, 0, 1.2);
  const top = add(s.head, s.look, -0.085 * k), neck = add(add(top, [0, -0.215 * k, 0]), fw, -0.012 * k);      // the middle of the skull, and where the neck begins
  const nod = unit([-s.look[0] * s.look[1], 1 - s.look[1] * s.look[1] + 1e-4, -s.look[2] * s.look[1]]);
  const lean = Math.min(0.30, low * 0.45), aim = add(neck, fw, -lean - 0.015 * k), H = s.hip || [aim[0], 0, aim[2]]; s.hip = [H[0] + (aim[0] - H[0]) * near(dt, 5), 0, H[2] + (aim[2] - H[2]) * near(dt, 5)]; const T = (L[0] + L[1]) * k; let o = [s.hip[0] - neck[0], 0, s.hip[2] - neck[2]]; const w = len(o); if (w > T * 0.8) { o = o.map((x) => x / w * T * 0.8); s.hip = [neck[0] + o[0], 0, neck[2] + o[2]]; }
  const hip = [s.hip[0], Math.max(floor + 0.16, neck[1] - Math.sqrt(T * T - dot(o, o))), s.hip[2]], waist = add(add(hip, sub(neck, hip), L[0] / (L[0] + L[1])), fw, -0.10 * lean); const out = [[hip, waist], [waist, neck], [neck, add(top, nod, -0.10 * k)]];
  const foot = s.foot || s.hip; s.foot = [foot[0] + (hip[0] + fw[0] * lean * 0.8 - foot[0]) * near(dt, 3), 0, foot[2] + (hip[2] + fw[2] * lean * 0.8 - foot[2]) * near(dt, 3)];
  for (const i of [0, 1]) {
    const e = i ? 1 : -1, h = hands[i], tilt = h ? clamp((h[1] - neck[1]) * 0.16, -0.01, 0.05) : 0, sh = add(add(neck, rt, e * 0.176 * k), [0, -0.025 * k + tilt, 0]), hang = add(add(add(sh, rt, e * 0.10 * k), fw, 0.10 * k), [0, -0.57 * k, 0]); hang[1] = Math.max(hang[1], floor + 0.10); if (h && s.lost[i] > 0.4) s.sure[i] = 0; s.lost[i] = h ? 0 : s.lost[i] + dt; s.sure[i] = h ? Math.min(1, s.sure[i] + dt * 1.6) : s.sure[i];      // a hand seen again: the arm swings up to it, it does not snap
   
    const goal = h || (s.lost[i] < 0.4 && s.palm[i] ? s.palm[i] : hang); s.palm[i] = s.palm[i] && len(sub(goal, s.palm[i])) < 1.4 ? add(s.palm[i], sub(goal, s.palm[i]), near(dt, h ? 1 + 14 * s.sure[i] * s.sure[i] : Math.min(3, Math.max(0, s.lost[i] - 0.4) * 4))) : goal.slice(); const j = 3 + i * 4;
    const elbow = bend(sh, s.palm[i], L[j] * k, L[j + 1] * k, add(add([0, -1, 0], rt, e * 0.55), fw, -0.45), s.bent[i], near(dt, 6)), root = add(hip, rt, e * 0.085 * k), ankle = add([s.foot[0], floor + 0.07 * k, s.foot[2]], rt, e * 0.11 * k), knee = bend(root, ankle, L[j + 2] * k, L[j + 3] * k, add(fw, rt, e * 0.25), s.bent[2 + i], near(dt, 6));
    out.push([sh, elbow], [elbow, s.palm[i]], [root, knee], [knee, ankle]);
  }
  out.push([add(top, nod, -0.07 * k), add(top, nod, 0.07 * k)]);
  return { bones: out, k, look: s.look, fw, rt, floor, head: s.head, palms: s.palm };
}
