// One real room, several headsets, each with its own numbers for it. Two ways to agree on them: touching marks on the
// floor (keepers.js, marking), or touching fingertips with somebody, which is here. Every touch gives two places that
// are known in both; all of them together say how one room lies on the other, so each further touch makes it better.
//
// The first version of this went off by itself when two people stood about with curled hands. So now both have to
// point with both forefingers and keep still, the distance between the fingers has to be the same for both, and once
// two people are lined up the fingertips have to be where they would meet.
//
// Below that: an anchor, a place in the room that the headset itself keeps hold of. It puts things right when the
// headset changes its numbers, and is still there after leaving and coming back.
const add = (a, b, s = 1) => a.map((x, i) => x + b[i] * s), sub = (a, b) => add(a, b, -1), len = (a) => Math.hypot(...a), dist = (a, b) => len(sub(a, b)), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), r3 = (x) => Math.round(x * 1000) / 1000;
export const HOLD = 0.8, KEEP = 12 * 3600e3;

// pairs: [mine, everybody's]. The turn and the move that fit them best, level with the floor
export function solve(pairs) {
  const n = pairs.length, c0 = [0, 0, 0], c1 = [0, 0, 0]; for (const [p, q] of pairs) for (let i = 0; i < 3; i++) { c0[i] += p[i] / n; c1[i] += q[i] / n; }
  let C = 0, s = 0; for (const [p, q] of pairs) { const x = p[0] - c0[0], z = p[2] - c0[2], X = q[0] - c1[0], Z = q[2] - c1[2]; C += X * x + Z * z; s += X * z - Z * x; }
  return { th: Math.atan2(s, C), at: c0, c: [c1[0], 0, c1[2]], up: clamp(c1[1] - c0[1], -0.4, 0.4) };
}
export const over = (f, p) => { const C = Math.cos(f.th), s = Math.sin(f.th), x = p[0] - f.at[0], z = p[2] - f.at[2]; return [x * C + z * s + f.c[0], p[1] + f.up, -x * s + z * C + f.c[2]]; };
export const roomId = () => Math.random().toString(36).slice(2, 8);
// do two people already mean the same thing by the same numbers?
export const same = (a, b) => !!(a && b && ((a.id && a.id === b.id) || (a.mark && b.mark && Math.abs(a.mark[0] - b.mark[0]) < 0.08)));

// K: keepers.js. info: Map(id → { tips, rid, mark, pos, t }). ids(): everybody, first come first. me(): my name in it
export function createTouch({ K, info, ids, me, open }) {
  const T = { tips: null, rest: 0, cool: 0, head: null }; const points = (h) => h && h.tip && !h.pinch && h.fist > 0.50 && dist(h.tip, h.p) > 0.072 && h.tip[1] > 0.5 && len(h.v || [0, 0, 0]) < 0.16;
  const end = (h) => { const d = sub(h.tip, h.p); return add(h.tip, d, 0.009 / (len(d) || 1)); }, of = (o) => (o?.rid ? { id: o.rid, mark: o.mark } : null);
  T.told = () => { const t = T.tips; if (!t || t.still < 0.15) return 0; const f = K.room?.fix, g = (p) => (f ? over(f, p) : p).map(r3); return [g(t.a), g(t.b), g(T.head), open() ? 1 : 0]; };
  T.step = (dt, hands, head) => {
    T.head = head; T.cool = Math.max(0, T.cool - dt); const L = hands.left, R = hands.right;
    if (!points(L) || !points(R)) { T.gone = (T.gone || 0) + dt; if (T.gone > 0.25) { T.tips = null; T.rest = 0; } return; } T.gone = 0; const a = end(L), b = end(R), t = T.tips;      // fingers that meet hide each other now and then
    if (!t || dist(a, t.a) > 0.06 || dist(b, t.b) > 0.06) { T.tips = { a, b, still: 0 }; T.rest = 0; return; } const e = 1 - Math.exp(-dt * 5); t.a = add(t.a, sub(a, t.a), e); t.b = add(t.b, sub(b, t.b), e); t.still += dt;
    if (t.still < 0.2 || T.cool || Math.hypot(t.a[0] - t.b[0], t.a[2] - t.b[2]) < 0.14) { T.rest = 0; return; }
    const mine = K.room, all = ids(), now = performance.now(), many = (id) => (mine?.id === id ? 1 : 0) + [...info.values()].filter((o) => o.rid === id).length; let best = null, off = 0.045;
    for (const [id, o] of info) {
      if (!o.tips || now - o.t > 700) continue; const [oa, ob, oh, oo] = o.tips, d = Math.abs(dist(oa, ob) - dist(t.a, t.b)); if (d > off) continue; const theirs = of(o), agree = same(mine, theirs); let far0 = false;
      // my left meets their right. If they are lined up but not where they would meet, it went wrong before: whoever asked to line up again moves
      if (agree) { if (dist(over(mine.fix, t.a), ob) > 0.45 || dist(over(mine.fix, t.b), oa) > 0.45) { if (!open() && !oo) continue; far0 = true; } } else if (!open() && !(mine && theirs)) continue;
      const f = solve([[t.a, ob], [t.b, oa]]), h = over(f, head), far = Math.hypot(h[0] - oh[0], h[2] - oh[2]); if (far < 0.35 || far > 2.1 || (!agree && Math.abs(f.up) > 0.25)) continue;
      const later = all.indexOf(me()) > all.indexOf(id), move = far0 && !!oo !== open() ? open() : agree ? later : mine && theirs ? (many(mine.id) === many(theirs.id) ? later : many(mine.id) < many(theirs.id)) : !mine && !!theirs; off = d; best = { o, theirs, agree, move, first: !mine && !theirs && !later, pairs: [[t.a.slice(), ob], [t.b.slice(), oa]] };
    }
    if (!best) { T.rest = Math.max(0, T.rest - dt * 2); return; } T.rest += dt; if (T.rest < HOLD) return; const at = add(t.a, t.b).map((x) => x / 2);
    if (best.first) { K.settle({ fix: { th: 0, at: [0, 0, 0], c: [0, 0, 0], up: 0 }, pairs: [[t.a.slice(), t.a.slice()], [t.b.slice(), t.b.slice()]], mark: null, id: roomId() }, at); T.rest = 0; T.cool = 1.6; return; }      // nobody has a room yet: mine it is, and the other one moves over
    if (!best.move) { if (!mine) { T.rest = HOLD; return; } T.cool = 3; T.rest = 0; K.touched?.(at); return; }
    let pairs = best.agree ? [...mine.pairs, ...best.pairs].slice(-10) : best.pairs, fix = solve(pairs); if (best.agree && best.pairs.some(([p, q]) => dist(over(fix, p), q) > 0.10)) { pairs = best.pairs; fix = solve(pairs); }      // too far out to be averaged: what is touched now is what is true
    T.cool = 3; T.rest = 0; K.settle({ fix, pairs, mark: best.theirs.mark || (best.agree ? mine.mark : null), id: best.theirs.id }, at);
  };
  return T;
}

// ---- the place the headset keeps hold of ----
const KEY = 'airpinchers.place', turned = (q) => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)), poseOf = (p) => ({ p: [p.transform.position.x, p.transform.position.y, p.transform.position.z], a: turned(p.transform.orientation) });
const spin = (p, a) => { const C = Math.cos(a), s = Math.sin(a); return [p[0] * C + p[2] * s, p[1], -p[0] * s + p[2] * C]; }, out = (b, p) => add(spin(p, b.a), b.p), into = (b, p) => spin(sub(p, b.p), -b.a);
export function createPlace({ K }) {
  let session = null, anchor = null, base = null, busy = false, uuid = null, back = null, lost = 0, saved = null; const A = { get held() { return !!base; }, back: false };
  const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && Date.now() - o.t < KEEP && Array.isArray(o.pairs) ? o : null; } catch { return null; } };
  function save() { if (!uuid || !base || !K.room || saved === K.room) return; saved = K.room; try { localStorage.setItem(KEY, JSON.stringify({ uuid, id: K.room.id, mark: K.room.mark, pairs: K.room.pairs.map(([p, q]) => [into(base, p), q]), t: Date.now() })); } catch { /* private window */ } }
  // coming in: is the place from last time still here?
  A.enter = (s, again) => { session = s; anchor = base = uuid = back = saved = null; busy = false; lost = 0; A.back = false; const o = again && read(); if (o && s.restorePersistentAnchor) { busy = true; s.restorePersistentAnchor(o.uuid).then((x) => { if (session !== s) return; anchor = x; uuid = o.uuid; back = o; busy = false; }).catch(() => { busy = false; }); } };
  A.leave = () => { session = anchor = base = back = null; };
  A.reset = () => { if (base) lost = 3; else K.lost(); };
  A.step = (dt, frame, ref) => {
    if (!session || !frame || !ref) return; const pose = anchor && frame.getPose(anchor.anchorSpace, ref);
    if (lost && !pose && (lost -= dt) <= 0) { lost = 0; anchor = base = null; K.lost(); return; }
    if (pose) { const now = poseOf(pose); lost = 0;
      if (back) { const o = back; if (!K.room) { back = null; base = now; const pairs = o.pairs.map(([p, q]) => [out(base, p), q]); A.back = true; K.settle({ fix: solve(pairs), pairs, mark: o.mark, id: o.id }, null); saved = K.room; return; } back = null; }
      if (!base) base = now; const m = dist(now.p, base.p), t = Math.abs(Math.atan2(Math.sin(now.a - base.a), Math.cos(now.a - base.a))); if (m > 0.015 || t > 0.006) { const was = base; base = now; if (K.room) K.shift((p) => out(now, into(was, p)), m > 0.10 || t > 0.10); } save(); return; }
    if (!K.room || anchor || busy || !frame.createAnchor) return; busy = true; const s = session, c = K.room.fix.at;
    let made; try { made = frame.createAnchor(new XRRigidTransform({ x: c[0], y: 0, z: c[2] }), ref); } catch { setTimeout(() => { busy = false; }, 4000); return; }      /* only while this frame lasts. It is tried again a little later */
    made.then((x) => { if (session !== s) return; anchor = x; const old = read()?.uuid; if (!x.requestPersistentHandle) return; return x.requestPersistentHandle().then((u) => { uuid = u; if (old && old !== u) s.deletePersistentAnchor?.(old)?.catch?.(() => {}); }); }).catch(() => {});      // busy stays: one try is enough
  };
  return A;
}
