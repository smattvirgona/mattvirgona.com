// How things end. Every great explosion comes the same way: something gives, it falls in on itself, everything goes
// quiet for a long breath, and then it goes. What goes, and how hard, depends on what it was. Rules only.
//
//   rank 1  a meal burning off a dead star                        flareup
//        2  a sun torn apart by a black hole                      torn
//        2  a small sun swells red and lets its gas go, gently;
//           leaves a white dwarf                                  shed
//        3  a big sun bursts; leaves a pulsar, thrown aside       sn
//        4  more than any sun can carry; leaves a black hole      hyper
//        4  a pulsar fed until it falls in; leaves a black hole   turn
//        4  a white dwarf fed until it goes; leaves nothing       ia
//           (fed with stones and rock worlds. Gas, or another sun, lights it again)
//        5  two pulsars: this is where gold comes from            kilo
//        5  a pulsar and a black hole: two jets                   gamma
//        6  two black holes: no light at all, only the ripple     holes
//
// One soon after another counts for more, and a blast can set off what it reaches. Dark matter takes no part, but its
// pull bends the light, so a blast near it is seen a second time, late and from the side. It also makes white dwarfs go early.
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1), mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], len = (a) => Math.hypot(a[0], a[1], a[2]), dist = (a, b) => len(sub(a, b)), unit = (a) => { const l = len(a); return l > 1e-9 ? mul(a, 1 / l) : [0, 1, 0]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mass = (r) => (r / 0.1) ** 3, size = (m) => 0.1 * Math.cbrt(m);
export const RANK = { flareup: 1, torn: 2, shed: 2, sn: 3, hyper: 4, turn: 4, ia: 4, kilo: 5, gamma: 5, holes: 6 }, QUIET = { sn: 5.5, hyper: 7.5, turn: 4.5, ia: 5, kilo: 4, gamma: 3, holes: 5 };
// a sun that bursts breaks what is nearer than this, and tears loose what went round it further out. What a hand holds is safe
export const BREAKS = 0.72, BURSTS = { sn: 1, hyper: 1, ia: 1 };
const FULL = 0.15, FULLER = 0.30;      // how much a white dwarf, and a pulsar, can take

export function createBang({ S, emit, any, rnd, inHand, collapse, shatter, unlink, wave }) {
  Object.assign(S, { spirals: [], waiting: [], dust: null, chain: { n: 0, t: -99 }, hush: 0, quiet: null }); const B = {}, echoes = [];
  const spins = (w) => !!w.nt, dark = (p, far) => !!S.dark && dist(p, S.dark.p) < far, live = (w) => w && !w.gone && !w.sunk;

  // ---- it goes ----
  B.blast = (w, kind, o = {}) => {
    if (kind === 'shed') { S.novas.push({ p: w.p.slice(), v: [0, 0, 0], core: w.id, t: 0, power: 0.5, rank: 2, kind, hue: w.hue }); emit('blast', { p: w.p.slice(), kind, rank: 2, hue: w.hue, chain: 0, axis: unit(w.axis || any()) }); return 2; }      // no silence, no stardust, and nothing is pushed
    const near = S.t - S.chain.t < 25; S.chain = { n: near ? S.chain.n + 1 : 0, t: S.t }; const dk = dark(w.p, 1.0), rank = Math.min(8, RANK[kind] + (kind === 'holes' ? clamp((w.r - 0.04) * 40, 0, 1.5) : 0) + Math.min(2, S.chain.n * 0.5)), p = w.p.slice();
    if (rank >= 3) S.novas.push({ p, v: kind === 'sn' ? [0, 0, 0] : (w.v || [0, 0, 0]).slice(), core: w.gone ? 0 : w.id, t: 0, power: 0.55 + rank * 0.18, rank, kind, hue: w.hue, stay: kind === 'sn' });
    if (rank >= 3 && kind !== 'holes') S.dust = { p, t: 0, of: 75, r: 0.9, hue: w.hue };      // what later life is made of hangs here for a while
    const ax = unit(w.axis || any()); emit('blast', { p, kind, rank, hue: w.hue, dark: dk, chain: S.chain.n, axis: ax, ...o });
    if (dk && rank >= 3) { S.dark.found = 1; echoes.push({ t: 4.5, p: add(S.dark.p, unit(sub(S.dark.p, p)), 0.35), kind, rank, hue: w.hue }); }
    return rank;
  };
  // it has given way: from here on it is falling, then silent, then gone
  B.end = (w, kind, wait = 11) => { if (w.dying) return; w.dying = 'nova'; w.dieT = 0; w.bang = kind; w.wait = wait; emit('swell', { p: w.p, r: w.r, id: w.id, kind, wait }); };
  // a red giant takes in the planets that are too near. One in a hand is safe
  function swallow(s, dt) {
    for (const o of S.worlds) { if (o === s || o.star || o.gone || o.sunk || inHand(o) || dist(o.p, s.p) > s.r * 2.2) continue; const d = dist(o.p, s.p), q = unit(sub(s.p, o.p)), side = unit(cross([0, 1, 0], q)); o.hub = null; o.thrown = 0.5; o.v = add(add(o.v, sub(add(mul(q, 0.085), side, 0.10), o.v), 1 - Math.exp(-dt * 2)), s.v); o.warm = Math.min(1, o.warm + dt * 0.4); o.molten = Math.min(1, o.molten + dt * 0.4); if (d < s.r + o.r + 0.03) o.r -= dt * 0.014; o.stream = (o.stream || 0) - dt; if (o.stream <= 0) { o.stream = 0.04; emit('drain', { from: o.p, to: s.p, r: o.r, R: s.r, hue: o.hue, star: 0 }); } if (o.r < 0.011) { o.gone = true; unlink(o); emit('engulfed', { p: o.p, r: s.r, hue: o.hue }); } }
  }
  B.dying = (w, dt) => {
    const t = w.dieT, r0 = w.r0 ?? (w.r0 = w.r), W0 = w.wait ?? 11, fall = 1.6, quiet = QUIET[w.bang] || 5, big = w.star === 1;
    // a small sun: it swells, slowly and red, and then what is outside drifts off and the white heart of it is left
    if (w.bang === 'shed') { const q = clamp(t / W0, 0, 1), s = q * q * (3 - 2 * q); if (t < W0) { w.swell = s; w.r = r0 * (1 + 0.85 * s); swallow(w, dt); return; } if (!w.let) { w.let = 1; B.blast(w, 'shed'); for (const o of S.worlds) if (o.hub?.id === w.id && o.lane) o.widen = Math.min(1.12, o.lane * 1.35); } swallow(w, dt); /* lighter now, it holds its planets less: they drift further out */ const u = clamp((t - W0) / 7, 0, 1), e = u * u * (3 - 2 * u); w.r = r0 * 1.85 * (1 - e) + 0.021 * e; w.swell = 1 - Math.min(1, u * 1.6); w.hot = 1.7 * e; if (u < 1) return; Object.assign(w, { dying: null, bang: null, let: 0, swell: 0, hot: undefined, r0: undefined, star: 2, nt: 0, r: 0.021, lit: 1, ring: null, marks: [], age: 0, grip: null, hoard: 0, cold: 0, chill: 0, pulse: 0 }); emit('dead', { p: w.p, r: w.r, hue: w.hue, id: w.id }); return; }
    if (t < W0) { if (big) { w.swell = Math.min(1, w.swell + dt / (W0 * 0.8)); const q = clamp(t / W0, 0, 1), s = q * q * (3 - 2 * q); w.r = r0 * (1 + 0.42 * s + 0.02 * q * Math.sin(t * t * 0.55)); } else w.glow = Math.min(1.5, w.glow + dt); return; }
    if (t < W0 + fall) { if (!w.fell) { w.fell = 1; emit('fall', { p: w.p, r: w.r, kind: w.bang }); } const q = (t - W0) / fall; w.r = (big ? r0 * 1.42 : r0) * (1 - q * q) + (big ? 0.016 : 0.010); return; }
    if (t < W0 + fall + quiet) { if (w.fell === 1) { w.fell = 2; emit('hush', { p: w.p, sec: quiet, kind: w.bang }); } w.r = 0.013 + 0.0012 * Math.sin(t * 9) * ((t - W0 - fall) / quiet); return; }
    const kind = w.bang || 'sn'; Object.assign(w, { dying: null, swell: 0, r0: undefined, fell: 0, ring: null, age: 0, grip: null, hoard: 0, bang: null });
    if (kind === 'ia') { w.gone = true; w.held = []; unlink(w); } else if (kind === 'sn') { const h = S.head ? sub(w.p, S.head) : any(), side = unit([h[0], 0, h[2]]); Object.assign(w, { star: 2, nt: 1, r: 0.021, lit: 1, chill: 0, cold: 0, pulse: 0.1, spin: 2.4 * Math.sign(w.spin || 1), beam: unit(w.axis || [0, 1, 0]), marks: [] }); if (!w.held.length && !w.palm) w.v = add(w.v, unit(add(add([0, 1, 0], side, 0.35), any(), 0.18)), 0.40); } else { w.r = 0.05; collapse(w); w.pulse = 0; if (kind === 'turn') w.r = 0.026; } B.blast(w, kind);
  };

  // ---- a dead star eats what comes near, and burns off each meal in a flash. It gets smaller and brighter the more it has
  B.fed = (w, m) => {
    if (w.dying || w.star !== 2) return; const pulsar = spins(w), limit = (pulsar ? FULLER : FULL) * (!pulsar && dark(w.p, 0.6) ? 0.5 : 1), was = Math.floor((w.hoard || 0) * 5); w.hoard = (w.hoard || 0) + m / limit; w.lit = 1 + w.hoard * 0.8; w.shrink = 0; w.r = 0.024 - 0.007 * Math.min(1, w.hoard);
    if (w.hoard >= 1) return B.end(w, pulsar ? 'turn' : 'ia', 1.2); const k = Math.floor(w.hoard * 5); if (k > was) { w.glow = 1; emit('flareup', { p: w.p, r: w.r, k: k / 5, hue: w.hue }); }
  };
  // gas or a new sun brought to a white dwarf: it lights again, and the planets that waited round it have a sun
  function relight(s, w, d) {
    if (w.growing || w.dying || s.dying || w.clash || d > w.r + s.r + 0.03) return true; if (w.star === 1) { s.gone = true; s.held = []; w.lit = Math.max(w.lit || 0, 0.6); emit('relit', { p: w.p, r: w.r, id: w.id }); return true; }
    w.gone = true; w.held = []; unlink(w); Object.assign(s, { star: 1, lit: 0, hoard: 0, tally: 1, shrink: 0, pulse: 0, cold: 0, chill: 0, bloom: 0.1176, age: 0 }); emit('relit', { p: s.p, r: s.r, id: s.id }); emit('ignite', { p: s.p, r: s.r, id: s.id }); return true;
  }
  // true when these two are a dead star and its meal, and nothing else should be done with them
  B.eats = (a, b, dt) => {
    if ((a.star === 2) === (b.star === 2) || a.star === 3 || b.star === 3) return false; const s = a.star === 2 ? a : b, w = s === a ? b : a; const d = dist(s.p, w.p); if (d > w.r + 0.095) return false;
    if (!spins(s) && (s.hoard || 0) < 0.45 && (w.star === 1 || w.raw || w.gas)) return relight(s, w, d);
    if (d < w.r + s.r && !s.held.length && !s.palm) s.p = add(w.p, unit(sub(s.p, w.p)), w.r + s.r);      // it skims the surface: it never sinks in
    if (w.growing || w.cut || w.clash || w.r > 0.2) return true; const m = mass(w.r), take = Math.min(m, 0.016 * dt * (1.6 - (d - w.r) / 0.095)); w.r = size(Math.max(1e-6, m - take)); w.real = 0; w.squashD = unit(sub(s.p, w.p)); w.squash = Math.min(1.22, w.squash + dt * 0.6); w.squashV = 0; if (w.star === 1) w.lit = Math.max(0.35, (w.lit || 0) - dt * 0.03);
    if (!s.held.length) s.v = add(mul(s.v, Math.exp(-dt)), cross(w.squashD, [0, 1, 0]), 0.05 * dt); w.stream = (w.stream || 0) - dt; if (w.stream <= 0) { w.stream = 0.03; emit('drain', { from: w.p, to: s.p, r: w.r, R: s.r, hue: w.hue, star: w.star }); }
    if (w.r < 0.011) { w.gone = true; unlink(w); } B.fed(s, take); return true;
  };

  // ---- two heavy dead things circle each other, closer and faster, as the real ones do, until they touch
  const pair = (a, b) => { const ap = a.star === 3 ? 'hole' : spins(a) ? 'pulsar' : 'dwarf', bp = b.star === 3 ? 'hole' : spins(b) ? 'pulsar' : 'dwarf', k = [ap, bp].sort().join(' '); return { 'hole hole': 'holes', 'hole pulsar': 'gamma', 'pulsar pulsar': 'kilo', 'dwarf dwarf': 'ia', 'dwarf pulsar': 'turn' }[k] || null; };
  B.circle = (a, b) => {
    if (a.star < 2 || b.star < 2) return false; const kind = pair(a, b); if (!kind) return false; if (a.spiral || b.spiral) return true; const d = dist(a.p, b.p), sum = a.r + b.r, held = a.held.length || b.held.length || a.palm || b.palm;
    if (a.dying || b.dying || d > Math.max(sum * 3.4, 0.17) || (held && d > Math.max(sum * 1.5, 0.05))) return true;
    for (const w of [a, b]) { w.held = []; w.palm = null; w.grip = null; w.spiral = 1; w.clash = (w.clash || 0) + 1; } const o = unit(sub(b.p, a.p)), T = held ? 5 : 8; S.spirals.push({ a: a.id, b: b.id, kind, t: 0, T, from: d, o, side: unit(cross(Math.abs(o[1]) > 0.9 ? [1, 0, 0] : [0.12, 1, 0.1], o)), ang: 0, p: null }); emit('chirp', { p: a.p, T, kind, r: sum }); return true;
  };
  function circling(s, dt) {
    const a = S.worlds.find((w) => w.id === s.a), b = S.worlds.find((w) => w.id === s.b), free = () => { for (const w of [a, b]) if (w) { w.spiral = 0; w.clash = Math.max(0, w.clash - 1); } s.done = true; };
    if (!live(a) || !live(b)) return free(); if (a.held.length || b.held.length) { free(); a.apart = b.apart = 1.5; return; }      // taken hold of: it stops, for as long as you can keep them apart
    const heavy = (w) => (w.star === 3 ? 2 + 40 * w.r : 1), A = heavy(a), Bm = heavy(b), f = Bm / (A + Bm); s.p ??= add(a.p, sub(b.p, a.p), f); s.t += dt; const x = Math.min(0.996, s.t / s.T), touch = (a.r + b.r) * 0.75, d = Math.max(touch, s.from * (1 - x) ** 0.25); s.ang += dt * 1.25 * (1 - x) ** -0.375; s.x = x;
    const u = add(mul(s.o, Math.cos(s.ang)), s.side, Math.sin(s.ang)), pa = add(s.p, u, -d * f), pb = add(s.p, u, d * (1 - f)); a.v = mul(sub(pa, a.p), 1 / Math.max(dt, 1e-3)); b.v = mul(sub(pb, b.p), 1 / Math.max(dt, 1e-3)); a.p = pa; b.p = pb; for (const w of [a, b]) { w.gw = 0.10 * x * Math.sin(s.ang * 2); w.glow = Math.max(w.glow, x); if (w.star === 3) w.feed = Math.max(w.feed || 0, x * (s.kind === 'holes' ? 0.15 : 0.8)); }
    if (s.t < s.T) return; free(); const keep = a.star === 3 && (b.star !== 3 || a.r >= b.r) ? a : b.star === 3 ? b : a, lost = keep === a ? b : a; keep.p = s.p; keep.v = [0, 0, 0]; keep.gw = 0; if (keep.star === 3) keep.r = Math.min(0.085, Math.cbrt(keep.r ** 3 + (lost.star === 3 ? lost.r ** 3 : 8e-6))); lost.gone = true; unlink(lost);
    if (s.kind === 'holes' || s.kind === 'gamma') { keep.feed = s.kind === 'gamma' ? 1.5 : 0; S.waiting.push({ id: keep.id, kind: s.kind, t: 0, of: QUIET[s.kind] }); emit('hush', { p: keep.p, sec: QUIET[s.kind], kind: s.kind }); }
    else { keep.pulse = 0; keep.hoard = 1; keep.r = 0.02; B.end(keep, s.kind, 0.4); }
  }

  B.step = (dt) => {
    if (S.dust && (S.dust.t += dt) > S.dust.of) S.dust = null;
    for (const s of S.spirals) circling(s, dt); S.spirals = S.spirals.filter((s) => !s.done);
    for (const q of S.waiting) { q.t += dt; const w = S.worlds.find((x) => x.id === q.id); if (!live(w)) { q.done = true; continue; } if (q.t < q.of) continue; q.done = true; const rank = B.blast(w, q.kind); if (!w.held.length) w.v = add(w.v, any(), 0.16); if (q.kind === 'holes') { wave(w.p, 0.7 + rank * 0.16); emit('ripple', { p: w.p, k: rank / 6 }); } } S.waiting = S.waiting.filter((q) => !q.done);
    for (const e of echoes) { e.t -= dt; if (e.t <= 0) { e.done = true; emit('echo', e); } } for (let i = echoes.length; i--;) if (echoes[i].done) echoes.splice(i, 1);
    // the quiet: deep while something waits to go
    let q = null; for (const w of S.worlds) if (w.dying === 'nova' && w.fell && !w.gone) { const into = w.dieT - (w.wait ?? 11), of = 1.6 + (QUIET[w.bang] || 5); if (!q || of - into < q.left) q = { p: w.p, left: of - into, of }; } for (const w of S.waiting) if (!q || w.of - w.t < q.left) q = { p: S.worlds.find((x) => x.id === w.id)?.p || [0, 1, 0], left: w.of - w.t, of: w.of };
    S.quiet = q; S.hush += ((q ? 1 : 0) - S.hush) * (1 - Math.exp(-dt * (q ? 1.6 : 9)));
  };
  // what the front of a blast does to a world it reaches: pushes it, breaks it if it is close and the blast is great, or sets it off
  B.reached = (w, n, d) => {
    if (w.star === 1 && !w.dying) { if (d < 0.8) w.bloom = Math.max(w.bloom || 0, w.r) + 0.004 * n.rank; return; } if (w.star === 2 && (w.hoard || 0) > 0.45 && !w.dying) { B.end(w, spins(w) ? 'turn' : 'ia', 0.6); return; }
    if (w.life && w.grown >= 1) { w.grown = 0; emit('waned', { p: w.p, r: w.r, kind: w.life }); }      // one light is left, and waits
    if (!w.star && BURSTS[n.kind]) { const loose = w.hub && dist(w.hub.p, n.p) < 0.3; if (d < BREAKS) return shatter(w, 0.34); if (loose) { w.hub = null; w.orbit = 0; w.lane = 0; w.widen = 0; w.adrift = 1; w.v = add(mul(w.v, 0.6), unit(sub(w.p, n.p)), 0.16); emit('adrift', { p: w.p, r: w.r, id: w.id, hue: w.hue }); } return; }
    if (!w.star && n.rank >= 4.5 && d < 0.07 * n.rank && n.kind !== 'holes') shatter(w, 0.2 + n.rank * 0.05);
  };
  B.clear = () => { S.spirals = []; S.waiting = []; S.novas = []; echoes.length = 0; S.quiet = null; S.dust = null; S.hush = 0; S.chain = { n: 0, t: -99 }; };
  void inHand; void rnd; return B;
}
