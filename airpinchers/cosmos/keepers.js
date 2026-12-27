// Keepers: free play, with neighbours. Everybody has a corner of their own, about six metres from the next, and in it
// the cosmos exactly as it always is: the rules are sim.js, and nothing here changes them. You make your own sun, your
// own planets, and life on them; life grows where there is sunlight. What you throw hard toward somebody leaves your
// corner and arrives in theirs, where it is simply one more world: it collides, bursts, swallows, or is caught.
//
// When everybody is in one real room and has touched the same two spots (K.room), a corner is wherever its keeper is
// really standing, and you see each other where you are.
//
// Every headset runs its own corner and nobody else's. The others are told what it looks like a dozen times a second.
// A thing on its way belongs to whoever threw it until it is halfway, and from then on to whoever it is heading for.
import { solve, roomId, same } from './align.js?v=2';
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1), mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), dist = (a, b) => len(sub(a, b)), unit = (a) => { const l = len(a); return l > 1e-9 ? mul(a, 1 / l) : [0, 1, 0]; }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), r3 = (x) => Math.round(x * 1000) / 1000;
export const APART = 6, LONG = 420, CALM = 75;      // metres between neighbours · seconds in a game · before anything can be sent
export const levels = (w) => (w.life && !(w.twin && !w.lead) ? 1 + Math.floor(w.grown || 0) : 0);

// where each seat is, and which way it looks: the corners of a square, two people on opposite sides of it
export function corner(seat, of, share) { if (share) { const n = Math.max(2, of), a = of <= 2 ? seat * Math.PI : seat / n * 2 * Math.PI, R = Math.max(0.95, 0.30 * n); return { a, p: [Math.sin(a) * R, 0, Math.cos(a) * R] }; }      // one world: everybody stands round the same middle
  if (of > 4) { const a = seat / of * 2 * Math.PI, R = APART / 2 / Math.sin(Math.PI / of); return { a, p: [Math.sin(a) * R, 0, Math.cos(a) * R] }; }
  const a = of <= 2 ? seat * Math.PI : [0, Math.PI, Math.PI / 2, -Math.PI / 2][seat % 4], R = of <= 2 ? APART / 2 : APART / Math.SQRT2; return { a, p: [Math.sin(a) * R, 0, Math.cos(a) * R] }; }

export function createKeepers({ W, emit, rnd = Math.random }) {
  const S = W.S, K = { on: false, mode: 'battle', t: 0, left: LONG, me: 'me', seat: 0, order: ['me'], others: new Map(), front: 0, over: 0, win: null, sent: 0, stopped: 0, fixed: false, send: () => {}, next: 20 };
  // from a neighbour's floor to mine and back: turn, then move. front: which way I was looking when it began, and how my floor is turned
  // fix: the two rooms have been lined up by touch, and that is what counts from then on
  const frame = () => { if (K.fix) return K.fix; const c = corner(K.seat, K.order.length, K.share); return { th: c.a - K.front, at: K.at, c: c.p }; };
  const mineToAll = (p) => { const f = frame(), C = Math.cos(f.th), s = Math.sin(f.th), x = p[0] - f.at[0], z = p[2] - f.at[2]; return [x * C + z * s + f.c[0], p[1] + (f.up || 0), -x * s + z * C + f.c[2]]; }, allToMine = (p) => { const f = frame(), C = Math.cos(f.th), s = -Math.sin(f.th), x = p[0] - f.c[0], z = p[2] - f.c[2]; return [x * C + z * s + f.at[0], p[1] - (f.up || 0), -x * s + z * C + f.at[2]]; };
  const turnOut = (v) => sub(mineToAll(add(K.at, v)), mineToAll(K.at)), turnIn = (v) => sub(allToMine(v), allToMine([0, 0, 0])); K.at = [0, 0, 0]; K.toMine = allToMine; K.toAll = mineToAll; K.turnIn = turnIn;
  const seatOf = (id) => K.order.indexOf(id), place = (id) => { const at = K.others.get(id)?.at, c = at || corner(Math.max(0, seatOf(id)), K.order.length, K.share).p, p = allToMine([c[0], 0, c[2]]); return [p[0], 1.2, p[2]]; };      // where they say they are, or else their seat
  K.room = null; K.refs = () => []; const wide = () => !K.order.includes('rival');
  K.place = place;
  const suns = () => S.worlds.filter((w) => w.star === 1 && !w.voyage && !w.dying), foes = () => (K.mode === 'battle' ? K.order.filter((id) => id !== K.me) : []); K.mine = () => S.worlds.reduce((n, w) => n + (w.voyage ? 0 : levels(w)), 0);

  K.start = (mode, { me, order, at, front, left = LONG }) => { const room = K.room && !order.includes('rival') ? K.room : null; Object.assign(K, { on: true, mode, share: mode === 'share', fix: room?.fix || null, line: null, mark: room?.mark || null, again: 0, fixed: !!room, t: LONG - left, left, me, order: order.slice(), seat: order.indexOf(me), at: [at[0], 0, at[2]], front, over: 0, win: null, sent: 0, stopped: 0, next: CALM * 0.8, began: 0 }); S.guests = []; K.others = new Map(order.filter((id) => id !== me).map((id) => [id, { worlds: [], hands: [], head: null, score: 0, seen: 0 }])); };
  K.stop = () => { ids.clear(); K.on = false; K.share = false; K.fix = null; K.line = null; K.fixed = false; S.guests = []; K.others.clear(); for (const w of S.worlds) w.voyage = null; };
  // somebody came or went: the corners are dealt again, and things on their way turn back
  K.people = (order) => { if (order.join() === K.order.join()) return; K.order = order.slice(); K.seat = order.indexOf(K.me); for (const id of [...K.others.keys()]) if (!order.includes(id)) { if (K.share && order[0] === K.me) for (const g of K.others.get(id).worlds) if (!g.held.length) adopt(g); K.others.delete(id); /* what somebody leaves behind stays, with whoever was here first */ } for (const id of order) if (id !== K.me && !K.others.has(id)) K.others.set(id, { worlds: [], hands: [], head: null, score: 0, seen: 0 }); for (const w of S.worlds) if (w.voyage && !w.voyage.in) w.voyage = null; };

  // ---- leaving: thrown hard, and more or less toward somebody ----
  K.thrown = (w, v) => {
    if (!K.on || K.share || K.over || K.t < CALM || w.raw || w.cut || w.dying === 'nova' && w.fell > 1) return; const s = len(v); if (s < 0.75) return; let to = null, best = 0.62;
    for (const id of foes()) { const d = sub(place(id), w.p), c = dot(unit([d[0], 0, d[2]]), unit([v[0], 0, v[2]])); if (c > best && (K.others.get(id)?.sun ?? 1)) { best = c; to = id; } } if (!to) return;
    w.voyage = { to, by: K.me, t: 0, speed: clamp(s * 0.55, 0.65, 1.25) * clamp(dist(place(to), w.p) / 4.5, 0.4, 1), from: w.p.slice() }; w.orbit = 0; w.loop = null; w.thrown = 9; K.sent++; emit('sent', { p: w.p, v, r: w.r, star: w.star });
  };
  // ---- arriving ----
  const pack = (w) => ({ r: r3(w.r), star: w.star, nt: w.nt ? 1 : 0, gas: w.gas ? 1 : 0, lump: w.lump ? 1 : 0, shard: w.lump ? 1 : 0, seed: w.seed, hue: r3(w.hue), warm: r3(w.warm), wet: r3(w.wet), air: r3(w.air), molten: r3(w.molten), spin: r3(w.spin), pulse: w.pulse ? 1 : 0, hoard: w.hoard || 0, tally: w.tally || 1, lit: w.lit ?? 1, life: w.life, links: w.links || 0, grown: w.grown || 0, ring: w.ring, dying: w.dying === 'nova' ? 1 : 0, dieT: w.dieT || 0, bang: w.bang || null, wait: w.wait ?? null, swell: w.swell || 0, feed: w.feed || 0 });
  K.arrive = (o, p, v, by) => { const w = W.make({ ...o, p, v, held: [], life: null, dying: o.dying ? 'nova' : null, age: 5, apart: 0 }); if (!w) return null; if (o.life) { w.life = o.life; w.lifeT = 9; w.path = []; w.grown = o.grown || 0; w.links = o.links || 4; } w.voyage = { in: 1, by, t: 0, speed: clamp(len(v), 0.25, 1.2) }; emit('coming', { p, r: w.r, star: w.star, by }); return w; };
  function steer(w, dt) {
    const q = w.voyage; q.t += dt; if (w.held.length || w.palm || w.clash || w.gone || w.sunk) { if (q.in && !w.clash) { K.stopped++; emit('caught', { p: w.p, r: w.r, star: w.star }); } w.voyage = null; w.thrown = 0; return; }
    let goal; if (q.in) {      // it makes for the sun if it is a sun or a hole, or else for whatever lives, and slows as it comes near
      const l = S.worlds.filter((x) => x !== w && !x.voyage && !x.gone && !x.sunk && x.star !== 3), pickSun = l.filter((x) => x.star === 1), alive = l.filter((x) => x.life), pool = (w.star && pickSun.length ? pickSun : alive.length ? alive : pickSun.length ? pickSun : l); q.aim = pool.find((x) => x.id === q.aim) ? q.aim : pool.sort((a, b) => dist(a.p, w.p) - dist(b.p, w.p))[0]?.id; const t = pool.find((x) => x.id === q.aim); goal = t ? t.p : [K.at[0], 1.2, K.at[2]]; const d = dist(goal, w.p), knocked = dot(unit(w.v), unit(sub(goal, w.p))) < 0.35 && len(w.v) > 0.25;
      if (knocked && q.t > 0.4) { K.stopped++; w.voyage = null; w.thrown = 1.5; emit('batted', { p: w.p, r: w.r, star: w.star }); return; } if (!t && d < 0.5 || q.t > 30) { w.voyage = null; w.thrown = 0; return; } const s = q.speed * clamp(0.42 + (d - 0.5) * 0.28, 0.42, 1); w.v = add(mul(w.v, Math.exp(-dt * 2.2)), unit(sub(goal, w.p)), s * (1 - Math.exp(-dt * 2.2))); return;
    }
    goal = place(q.to); const d = sub(goal, w.p); w.v = add(mul(w.v, Math.exp(-dt * 1.6)), unit(d), q.speed * (1 - Math.exp(-dt * 1.6)));
    if (dist(w.p, q.from) > len(sub(goal, q.from)) / 2) { K.send({ m: 'send', to: q.to, w: pack(w), p: mineToAll(w.p).map(r3), v: turnOut(w.v).map(r3) }); w.gone = true; }
  }
  // ---- together: nobody is against you but space. It sends the same things, from beyond the edge of the light
  function space(dt) {
    if ((K.next -= dt) > 0) return; const u = K.t / LONG; K.next = (24 - 13 * u) * (0.7 + 0.6 * rnd()); if (!S.worlds.some((w) => w.life || w.star === 1)) return; const a = K.front + (rnd() - 0.5) * 2.4, p = [K.at[0] - Math.sin(a) * 4.6, 1.0 + rnd() * 1.4, K.at[2] - Math.cos(a) * 4.6], x = rnd(), base = { seed: rnd() * 90, hue: rnd(), warm: rnd() * 0.6, wet: rnd() * 0.4, air: rnd() * 0.5, molten: 0, spin: 0.4 }, v = mul(unit(sub([K.at[0], 1.2, K.at[2]], p)), 0.55 + 0.35 * u);
    const o = x < 0.62 || K.t < 130 ? { ...base, r: 0.028 + 0.035 * rnd(), star: 0 } : x < 0.80 ? { ...base, r: 0.13, star: 1, lit: 1 } : x < 0.92 ? { ...base, r: 0.026, star: 2, lit: 1, hoard: 0.55 } : { ...base, r: 0.030, star: 3 }; K.arrive(o, p, v, 'space');
  }

  // ---- one world ('share'): no corners, no clock. Whoever last touched a thing looks after it, and the others see it.
  // To take hold of what somebody else looks after, you simply do: it is yours at once, and they are told
  const mass = (w) => (w.star === 3 ? 2.2 + 40 * w.r : (w.r / 0.1) ** 3);
  function adopt(g, held = []) { const w = W.make({ r: g.r, star: g.star, nt: g.pulse ? 1 : 0, gas: g.gas ? 1 : 0, lump: g.lump ? 1 : 0, shard: g.shard || 0, seed: g.seed, hue: g.hue, warm: g.warm, wet: g.wet, air: g.air, molten: g.molten, spin: g.spin, ring: g.ring && { ...g.ring }, lit: g.lit, pulse: g.pulse, axis: g.axis, ang: g.ang, swell: 0, age: 9, p: (g.o ? add(g.p, g.o) : g.p).slice(), v: g.v.slice(), held }); if (w && g.life) { w.life = g.life; w.lifeT = 9; w.path = []; w.grown = Math.max(0, (g.lv || 1) - 1); w.links = g.links || 4; } return w; }
  const seenAt = (g) => (g.o ? add(g.p, g.o) : g.p), solid = (h) => h.solid || [{ p: h.p, r: 0.02 }];      // where it is drawn, which is where anybody will reach for it
  function claim(id, g, side) { const o = K.others.get(id); if (!o) return null; o.worlds = o.worlds.filter((x) => x !== g); (o.taken ??= new Map()).set(g.of, 1.2); const w = adopt(g, side ? [side] : []); if (w) { w.was = { id, of: g.of }; w.mineFor = 1.2; K.send({ m: 'take', to: id, id: g.of }); } return w; }
  K.reach = (side, h) => {      // a pinch: is the nearest thing somebody else's?
    if (K.line) return true; if (!K.share || !h) return null; let best = null, bd = 9; for (const [id, o] of K.others) for (const g of o.worlds) { if (g.held.length) continue; const d = dist(seenAt(g), h.pinchAt) - g.r; if (d < Math.max(0.055, g.r * 0.5) && d < bd) { bd = d; best = [id, g]; } } if (!best) return null; for (const w of S.worlds) if (!w.gone && dist(w.p, h.pinchAt) - w.r < bd) return null;
    const w = claim(best[0], best[1], side); if (!w) return null; w.grip = null; emit('grab', { p: w.p, r: w.r, hue: w.hue }); return true;
  };
  // a swing reaches further than the hand: whatever of somebody else's lies in its way is taken first, and then struck like anything else
  K.strike = (st) => { if (!K.share || K.line) return; const d = unit(st.d); for (const [id, o] of K.others) for (const g of [...o.worlds]) { if (g.held.length) continue; const q = sub(seenAt(g), st.p), along = dot(q, d), side = len(add(q, d, -along)); if (along > -0.12 && along < 0.75 && side < g.r + 0.14) claim(id, g, null); } };
  function sharing(dt, hands) {
    for (const w of S.worlds) if (w.mineFor) w.mineFor = Math.max(0, w.mineFor - dt); K.hush = 0; for (const o of K.others.values()) if (o.seen < 1) K.hush = Math.max(K.hush, o.hush || 0);      // just taken: nobody else takes it for a moment, unless by hand
    S.guests = []; for (const [id, o] of K.others) { if (o.taken) for (const [k, t] of o.taken) { if (t < dt) o.taken.delete(k); else o.taken.set(k, t - dt); } for (const g of [...o.worlds]) {
      if (g.held.length && !g.fresh) { S.guests.push(g); continue; } let mine = false; const at = seenAt(g), theirs = Math.min(9, ...o.hands.filter(Boolean).flatMap((l) => l.filter(Boolean).map((q) => dist(q, at) - g.r)));
      // it goes to whoever's hand is nearest, a little before it is touched, so that a push, a chop or a palm finds it already theirs. A fast hand counts from further off
      for (const side of ['left', 'right']) { const h = hands[side]; if (!h || K.line || K.menu) continue; const near = Math.min(...solid(h).map((q) => dist(q.p, at) - q.r)) - g.r, reach = clamp(0.10 + 0.14 * len(h.v || [0, 0, 0]), 0.10, 0.40); if (near < reach && near + 0.05 < theirs) mine = true; }
      if (!mine && !g.fresh) for (const w of S.worlds) { if (w.gone || w.sunk || w.growing) continue; const heavy = Math.max(w.star === 3 ? w.r * 3.4 : 0, g.star === 3 ? g.r * 3.4 : 0, w.star === 2 || g.star === 2 ? 0.10 : 0.03); if (dist(w.p, g.p) > (w.r + g.r) * 1.15 + heavy) continue; const a = w.held.length || w.palm ? 1 : 0, mw = mass(w), mg = mass(g); if (a || mw > mg * 1.02 || (mw >= mg * 0.98 && seatOf(K.me) < seatOf(id))) { mine = true; break; } }      // two things are about to meet: one headset has to see it through
      if (mine) claim(id, g, null); else S.guests.push(g); } }
  }
  // ---- lining up real rooms, the sure way: everybody touches the same two spots, one after the other, by themselves.
  // On the floor, either forefinger resting on the spot for a moment is enough: whoever bends down has the other hand
  // out of sight. Higher up (a table, a chair) it is the right forefinger and a pinch of the left hand, since a hand
  // is often still in the air. The middle between the two spots is then the
  // middle of the world for all who have done it, and the line from the first to the second points the same way
  const LOW = 0.35, REST = 1.1; K.REST = REST;
  K.lineUp = () => { K.line = { pts: [], tip: null, was: true, bad: 0, t: 0, rest: 0, from: null, away: 0, low: false }; };
  function marking(dt, hands) {
    const l = K.line, o = hands.left; l.t += dt; if (l.t > 120 && K.on) { K.line = null; return; } l.bad = Math.max(0, l.bad - dt);
    const low = [hands.right, hands.left].filter((x) => x?.tip && x.tip[1] < LOW + (K.floor || 0)).sort((a, b) => a.tip[1] - b.tip[1])[0], h = low || hands.right; l.low = !!low;
    if (h?.tip) { const d = sub(h.tip, h.p), end = add(h.tip, d, 0.009 / (len(d) || 1)); l.tip = l.tip && dist(end, l.tip) < 0.05 ? add(l.tip, sub(end, l.tip), 1 - Math.exp(-dt * 7)) : end; l.away = 0; } else if ((l.away += dt) > 0.4) l.tip = null;      // a hand near the floor comes and goes
    const again = l.tip && l.pts.length && dist(l.tip, l.pts[0]) < 0.25;
    if (low && !again) { if (!l.from || dist(l.tip, l.from) > 0.035) { l.from = l.tip.slice(); l.rest = 0; } else l.rest += dt; } else if (!h?.tip && l.away < 0.4) { /* wait for it to come back */ } else { l.rest = 0; l.from = null; }
    const now = !!o?.pinch, click = now && !l.was && !low; if (o) l.was = now; if (!click && l.rest < REST) return; if (!l.tip) { l.bad = 2.5; l.why = 'Your right hand is not seen'; return; } if (again) { l.bad = 2.5; l.why = 'Pick a spot further from the first'; return; } l.pts.push(l.tip.slice()); l.rest = 0; l.from = null; emit('mark', { p: l.tip }); if (l.pts.length < 2) return;
    const [a, b] = l.pts, ang = (d) => Math.atan2(d[0], d[2]), apart = Math.hypot(b[0] - a[0], b[2] - a[2]), high = (a[1] + b[1]) / 2, floor = high < LOW + (K.floor || 0), ref = K.refs().find((m) => m[1] > LOW), up = floor ? clamp(-high, -0.35, 0.35) : ref ? clamp(ref[1] - high, -0.3, 0.3) : 0;      // spots on the floor also say where the floor is
    const f = { th: Math.PI / 2 - ang(sub(b, a)), at: mul(add(a, b), 0.5), c: [0, 0, 0], up }, mark = [r3(apart), floor ? 0 : r3(high + up)], known = K.rooms().find((o) => same({ mark }, o)); K.settle({ fix: f, mark, id: known?.id || roomId(), pairs: [[a, [-apart / 2, mark[1], 0]], [b, [apart / 2, mark[1], 0]]] }, mul(add(a, b), 0.5));
  }
  // this is how my room lies on everybody's, from now on
  K.rooms = () => []; K.settle = (room, at) => { const old = K.on && K.again && K.fix ? { at: mineToAll(K.at), w: S.worlds.map((w) => [w, mineToAll(w.p)]) } : null; K.room = room; if (K.on && wide()) { K.fix = room.fix; K.mark = room.mark; K.fixed = true; if (old) { const p = allToMine(old.at); K.at = [p[0], 0, p[2]]; for (const [w, q] of old.w) w.p = allToMine(q); } } K.again = 0; K.line = null; emit('lined', { p: at }); };
  // the headset has changed its numbers, and by how much is known: everything moves with it, and nobody notices
  K.shift = (f, far) => { if (!K.room) return; const pairs = K.room.pairs.map(([p, q]) => [f(p), q]); K.room = { ...K.room, pairs, fix: solve(pairs) }; if (!K.on) return; if (K.fix) K.fix = K.room.fix; const p = f(K.at); K.at = [p[0], 0, p[2]]; if (far) for (const w of S.worlds) w.p = f(w.p); };
  K.lining = (dt, hands) => { if (K.line) marking(dt, hands); };
  K.inRoom = (p) => { if (!K.room) return null; const was = K.fix; K.fix = K.room.fix; const q = mineToAll(p); K.fix = was; return q.map(r3); };
  // the headset has moved its idea of where the middle of the room is: what was lined up no longer is
  K.lost = () => { if (K.line) { K.line.pts = []; return; } if (!K.room) return; K.room = null; K.fixed = false; K.mark = null; K.lineUp(); K.again = 1; };
  // ---- every step, after the hands and before the rules ----
  K.step = (dt, clock = true, hands = {}) => {
    if (!K.on) return; if (K.share) { for (const o of K.others.values()) { o.seen += dt; for (const w of o.worlds) { w.p = add(w.p, w.v, dt); w.ang += w.spin * dt; if (w.o) { const k = Math.exp(-dt * 12); w.p = add(w.p, w.o, 0); w.o = mul(w.o, k); } } } sharing(dt, hands); K.lining(dt, hands); K.t += dt; return; } K.lining(dt, hands); if (K.fix && !K.began && !K.over && K.eye) { K.at = [K.eye[0], 0, K.eye[2]]; K.front = K.eye[3]; }      /* a corner is settled by the first sun in it: until then it goes where you go */ for (const w of S.worlds) if (w.voyage) steer(w, dt); else if (w.star === 1 && !w.held.length && !w.dying) { const d = sub([K.at[0], clamp(w.p[1], 0.9, 1.6), K.at[2]], w.p), l = len(d); if (l > 1.15) w.v = add(w.v, unit(d), 0.10 * dt); } for (const o of K.others.values()) { o.seen += dt; for (const w of o.worlds) { w.p = add(w.p, w.v, dt); w.ang += w.spin * dt; if (w.o) { w.o = mul(w.o, Math.exp(-dt * 9)); } } } if (K.over) { K.over += dt; return; }
    if (clock) { K.t += dt; K.left = Math.max(0, LONG - K.t); } if (K.mode === 'together') space(dt); if (!K.began && suns().length) { K.began = 1; emit('begin', { p: suns()[0].p }); }
    if (K.left <= 0) { const l = [[K.me, K.mine()], ...[...K.others].map(([id, o]) => [id, o.score])].sort((a, b) => b[1] - a[1]); K.table = l; K.win = K.mode === 'together' ? (l.reduce((n, x) => n + x[1], 0) ? 'all' : null) : l.length > 1 && l[0][1] > l[1][1] ? l[0][0] : null; K.over = 0.001; emit(K.mode === 'together' ? (K.win ? 'won' : 'lost') : K.win === K.me || !K.win ? 'won' : 'lost', { p: [K.at[0], 1.3, K.at[2]] }); }
  };
  // ---- what the others are told, and what they tell ----
  K.tell = (head, hands) => ({ m: 'sys', at: mineToAll(K.at).map(r3), s: K.mine(), sun: suns().length ? 1 : 0, h: mineToAll(head).map(r3), d: K.look ? turnOut(K.look).map(r3) : 0, hs: ['left', 'right'].map((s) => hands[s] && [hands[s].p, ...(hands[s].solid || []).filter((q) => q.tip).map((q) => q.p)].map((q) => mineToAll(q).map(r3))), fixed: K.fixed ? 1 : 0, mark: K.mark || 0, bits: K.share ? [...S.crumbs.slice(0, 36).map((c) => [...mineToAll(c.p).map(r3), r3(c.r), r3((c.hue % 1) + (c.ice > 0.5 ? 4 : 0)), 0]), ...S.atoms.slice(0, 16).map((c) => [...mineToAll(c.p).map(r3), 0.013, 0.8, 1]), ...S.cells.slice(0, 8).map((c) => [...mineToAll(c.p).map(r3), 0.024, 0.4, 2])] : 0, left: Math.round(K.left), w: S.worlds.filter((w) => !w.sunk && !w.gone).map((w) => [w.id, ...mineToAll(w.p).map(r3), ...turnOut(w.v).map(r3), r3(w.r), w.star, r3(w.seed), r3(w.hue), r3(w.warm), r3(w.wet), r3(w.air), r3(Math.max(w.molten, w.raw ? 0.2 : 0)), w.life || 0, levels(w), r3(w.swell || 0), w.lit === undefined ? 1 : r3(w.lit), w.ring ? [w.ring.n.map(r3), r3(w.ring.a), r3(w.ring.b), r3(w.ring.amt), r3(w.ring.hue), w.ring.arc, 0] : 0, r3(w.spin), w.pulse > 0.4 ? 1 : 0, w.held.length || w.palm || w.growing || w.dying || w.clash || w.cut || w.flat || w.spread || w.cradled ? 1 : w.mineFor ? 2 : 0, w.raw ? r3(Math.max(0.05, w.tat ?? 1)) : 0, r3(w.heart || 0), w.gas ? 1 : 0, w.life ? w.links || 4 : 0, w.shard ? r3(w.shard) : 0, w.lump ? 1 : 0]), q: r3(S.hush) });
  let nid = -1000; const ids = new Map(), real = (p, n = 3) => Array.isArray(p) && p.length >= n && p.slice(0, n).every((x) => Number.isFinite(x) && Math.abs(x) < 1e4);      // what comes from outside is looked at before it is used
  K.hear = (from, m) => {
    const o = K.others.get(from); if (m.m === 'burst') { if (real(m.p) && Number.isFinite(m.r)) K.burst?.({ type: 'burst', p: allToMine(m.p), r: clamp(m.r, 0.01, 0.3), kind: ['rock', 'gas', 'stars', 'fed'].includes(m.kind) ? m.kind : 'rock', hue: +m.hue || 0, hue2: +m.hue2 || 0, id: 0, sec: 1, far: 1 }); return; }
    if (m.m === 'boom') { if (!real(m.p)) return; K.boom?.({ kind: m.kind, rank: +m.rank || 3, hue: +m.hue || 0, p: allToMine(m.p) }); return; } if (m.m === 'send') { if (m.to === K.me && K.on && !K.over && real(m.p) && real(m.v) && m.w && Number.isFinite(m.w.r) && [0, 1, 2, 3].includes(m.w.star)) K.arrive({ ...m.w, r: clamp(m.w.r, 0.008, 0.21) }, allToMine(m.p), turnIn(m.v), from); return; }
    if (K.share && m.to === K.me && m.m === 'take') { const w = S.worlds.find((x) => x.id === m.id && !x.gone); if (!w || w.held.length || w.palm || w.clash || w.dying) { K.send({ m: 'deny', to: from, id: m.id }); return; } K.send({ m: 'give', to: from, id: m.id, w: pack(w) }); S.worlds = S.worlds.filter((x) => x !== w); w.gone = true; return; }
    if (K.share && m.to === K.me && (m.m === 'give' || m.m === 'deny')) { const w = S.worlds.find((x) => x.was && x.was.id === from && x.was.of === m.id); if (!w) return; w.was = null; if (m.m === 'deny' || !m.w) { w.held = []; w.gone = true; S.worlds = S.worlds.filter((x) => x !== w); o?.taken?.delete(m.id); return; } for (const k of ['tally', 'hoard', 'grown', 'feed', 'links']) if (m.w[k] !== undefined) w[k] = m.w[k]; return; }
    if (K.share && m.m === 'clear') { emit('cleared', {}); return; }
    if (!o || m.m !== 'sys' || !Array.isArray(m.w) || !real(m.h)) return; o.seen = 0; o.score = +m.s || 0; o.sun = m.sun; o.at = real(m.at) ? m.at : null; o.head = allToMine(m.h); o.look = real(m.d) ? turnIn(m.d) : null; o.hands = (Array.isArray(m.hs) ? m.hs : []).slice(0, 2).map((l) => (Array.isArray(l) && l.length && l.every((p) => real(p)) ? l.slice(0, 6).map((p) => allToMine(p)) : null)); o.fixed = m.fixed; o.ver = m.ver || 0; o.hush = +m.q || 0; o.mark = Array.isArray(m.mark) ? m.mark : null; o.bits = (Array.isArray(m.bits) ? m.bits : []).slice(0, 64).filter((b) => real(b, 5)).map((b) => ({ p: allToMine(b), r: b[3], hue: b[4], k: b[5] })); const was = new Map(o.worlds.map((w) => [w.of, w]));
    o.worlds = m.w.slice(0, 16).filter((x) => real(x, 9) && x[7] > 0 && x[7] < 0.5 && !o.taken?.has(x[0])).map((x) => { const key = `${from}:${x[0]}`; if (!ids.has(key)) ids.set(key, nid--); const p = allToMine([x[1], x[2], x[3]]), b = was.get(x[0]), w = b || { id: ids.get(key), of: x[0], held: [], axis: [0.2, 0.95, 0.2], ang: 0, marks: [], feel: [], cut: null, squash: 1, squashD: [0, 1, 0], glow: 0, lived: 0, shock: null, lifeT: 0, clash: 0 }; if (b) w.o = sub(b.o ? add(b.p, b.o) : b.p, p); if (w.o && len(w.o) > 0.8) w.o = null; Object.assign(w, { p, v: turnIn([x[4], x[5], x[6]]), r: x[7], star: x[8], seed: x[9], hue: x[10], warm: x[11], wet: x[12], air: x[13], molten: x[14], life: x[15] || null, lv: x[16], swell: x[17], lit: x[18], ring: x[19] ? { n: x[19][0], a: x[19][1], b: x[19][2], amt: x[19][3], hue: x[19][4], arc: x[19][5], at: 0 } : null, spin: x[20], pulse: x[21], held: x[22] === 1 ? ['them'] : [], fresh: x[22] === 2 ? 1 : 0, raw: x[23] ? 1 : 0, tat: +x[23] || 0, heart: +x[24] || 0, gas: x[25] ? 1 : 0, links: +x[26] || 4, shard: +x[27] || 0, lump: x[28] ? 1 : 0, cook: 0 }); w.lifeT = w.life ? 9 : 0; return w; });
  };
  return K;
}
