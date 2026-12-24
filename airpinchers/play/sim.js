// The rules of all three games, with nothing about drawing, sound or headsets in here.
//
// Built so several people can play: every player sits round the same hole, everything is
// in one shared frame (origin = the hole, y up, metres), players only send what their hands do
// (`hands`, `strike`, `start`), and the whole state is plain data (`snapshot` / `load`).
// One copy of this runs the game (`step`). The others `take` what it sends and `follow` it in
// between: they move things along but never decide anything. See net.js.

export const GAMES = ['feed', 'rally', 'slice'];
export const R_EAT = 0.088;          // closer than this and the hole has it
const GM = 0.62;                     // about 0.9 m/s round the hole at arm's length
const MAX_THINGS = 36;

const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function createWorld(seed = 1) {
  let S = {
    t: 0, seed, nextId: 1, game: 'lobby', phase: 'play', pt: 0,   // pt: time in this phase
    palette: 0, round: 0, charge: 0, score: 0, streak: 0, best: 0, lives: 3, left: 0,
    burstAt: 0, power: 0, lastBeat: -1, hits: 0, missed: null,
    things: [], waves: [], players: {}, frame: null,           // frame: see net.js
  };
  const W = { events: [], get state() { return S; } };
  const emit = (type, o = {}) => { if (W.events.length < 200) W.events.push({ type, ...o }); };
  const rnd = (a = 0, b = 1) => {      // the seed is part of the state
    S.seed = (S.seed + 0x6D2B79F5) | 0;
    let x = Math.imul(S.seed ^ (S.seed >>> 15), 1 | S.seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return a + (b - a) * (((x ^ (x >>> 14)) >>> 0) / 4294967296);
  };

  // ---- players -------------------------------------------------------------------------
  W.join = (id) => {
    const taken = Object.values(S.players).map((p) => p.seat);
    let seat = 0; while (taken.includes(seat)) seat++;
    S.players[id] = { id, seat, tone: seat % 4, score: 0, streak: 0, pace: 0.6, head: [0, 0.28, 1.2], hands: {} };
    return S.players[id];
  };
  W.leave = (id) => { delete S.players[id]; S.things = S.things.filter((t) => t.to !== id || t.kind === 'blob'); for (const t of S.things) t.held = (t.held || []).filter((h) => h[0] !== id); };
  W.rename = (a, b) => {
    const p = S.players[a]; if (!p || a === b) return; delete S.players[a]; p.id = b; S.players[b] = p;
    for (const t of S.things) { if (t.to === a) t.to = b; if (t.by === a) t.by = b; for (const h of t.held || []) if (h[0] === a) h[0] = b; }
    for (const w of S.waves) if (w.by === a) w.by = b;
  };
  // the way a player faces (toward the hole, level) and their right
  const facing = (p) => { const f = unit([-p.head[0], 0, -p.head[2]]); return { f, r: cross(f, [0, 1, 0]) }; };
  const place = (p, x, y, d) => { const { f, r } = facing(p); return add(add(add(p.head, f, d), r, x), [0, 1, 0], y); };

  W.hands = (id, head, hands) => {
    const p = S.players[id]; if (!p) return;
    p.head = head;
    for (const side of ['left', 'right']) {
      const h = hands[side], was = p.hands[side];
      if (!h || !h.on) { if (was?.pinch) release(p, side); p.hands[side] = null; continue; }
      p.hands[side] = h;
      if (h.pinch && !was?.pinch) pinch(p, side);
      if (!h.pinch && was?.pinch) release(p, side);
    }
  };
  // a chop, a punch or an open palm: a front of force leaves the hand
  W.strike = (id, s) => {
    const p = S.players[id]; if (!p) return;
    S.waves.push({ by: id, kind: s.kind, p: s.p.slice(), d: unit(s.d), n: s.n || [0, 1, 0], power: clamp(s.power || 1, 0.5, 1.6), age: 0, hit: [] });
    emit('strike', { by: id, tone: p.tone, kind: s.kind, p: s.p, d: unit(s.d), n: s.n, power: s.power || 1 });
  };
  W.start = (game) => {
    for (const t of S.things) emit('fade', { p: t.p, tone: t.tone });
    Object.assign(S, { game, phase: GAMES.includes(game) && game !== 'feed' ? 'serve' : 'play', pt: 0, charge: 0, score: 0, streak: 0, best: 0, lives: 3, left: 90, round: 0, hits: 0, missed: null, things: [], waves: [], lastBeat: -1 });
    for (const p of Object.values(S.players)) { p.score = 0; p.streak = 0; p.pace = 0.6; }
    emit('start', { game });
    if (S.phase === 'serve') serve();
  };

  // ---- things --------------------------------------------------------------------------
  const make = (o) => {
    if (S.things.length >= MAX_THINGS) {      // the oldest loose one goes
      const i = S.things.findIndex((t) => t.kind === 'blob' && !t.held.length); if (i < 0) return null;
      emit('fade', { p: S.things[i].p, tone: S.things[i].tone }); S.things.splice(i, 1);
    }
    const t = { id: S.nextId++, kind: 'blob', p: [0, 0, 0], v: [0, 0, 0], r: 0.012, tone: 0, held: [], turn: 0, laps: 0, age: 0, ...o };
    S.things.push(t); return t;
  };
  const players = () => Object.values(S.players).sort((a, b) => a.seat - b.seat);
  // whose turn after this player: the next seat round
  const nextPlayer = (p) => { const l = players(); return l.length ? l[(l.findIndex((q) => q.id === p?.id) + 1) % l.length] : null; };
  const hitBy = (p) => { p.streak++; S.streak = Math.max(...players().map((q) => q.streak)); S.best = Math.max(S.best, S.streak); };
  const missBy = (p) => { p.streak = 0; S.streak = Math.max(...players().map((q) => q.streak)); };

  function pinch(p, side) {
    if ((S.game !== 'feed' && S.game !== 'lobby') || S.phase !== 'play') return;
    const h = p.hands[side], other = p.hands[side === 'left' ? 'right' : 'left'];
    let best = null, bd = 1e9;
    for (const t of S.things) { const d = dist(t.p, h.pinchAt) - t.r; if (d < 0.075 && d < bd) { best = t; bd = d; } }
    // the second hand takes hold of what the first has just made
    if (!best && other?.pinch && dist(other.pinchAt, h.pinchAt) < 0.12) best = S.things.find((t) => t.held.some((x) => x[0] === p.id));
    if (best) { best.held.push([p.id, side]); best.tone = p.tone; emit('grab', { p: best.p, tone: best.tone }); return; }
    const t = make({ p: h.pinchAt.slice(), r: 0.008, tone: p.tone, by: p.id, held: [[p.id, side]] });
    if (t) emit('make', { p: t.p, tone: t.tone });
  }
  function release(p, side) {
    for (const t of S.things) {
      const i = t.held.findIndex((h) => h[0] === p.id && h[1] === side); if (i < 0) continue;
      t.held.splice(i, 1);
      if (t.held.length) continue;
      const h = p.hands[side], v = h?.v || [0, 0, 0];
      let out = mul(v, 1.25); const s = len(out); if (s > 2.4) out = mul(out, 2.4 / s);
      // help it into an orbit: soft hands get most help, a hard throw goes where it was thrown
      const level = [t.p[0], 0, t.p[2]], r = len(level);
      let tan = unit(cross([0, 1, 0], level)); const { r: right } = facing(p);
      const want = Math.abs(dot(out, right)) > 0.12 ? Math.sign(dot(out, right)) : 1;
      if (dot(tan, right) * want < 0) tan = mul(tan, -1);
      const round = mul(tan, Math.sqrt(GM / Math.max(0.3, r)) * 0.86);
      t.v = mix(out, round, clamp(1.05 - s * 0.42, 0.15, 0.95)); t.turn = 0; t.laps = 0; t.by = p.id;
      emit('throw', { p: t.p, v: t.v, tone: t.tone, r: t.r });
    }
  }

  // ---- the end of every game: the hole takes everything, silence, and it bursts on the beat
  function swallow(power) { S.phase = 'swallow'; S.pt = 0; S.power = clamp(power, 0.4, 1); S.burstAt = 0; emit('swallow', { power: S.power }); }
  function endings(dt, music) {
    if (S.phase === 'swallow') {
      if (S.pt > 2.6 && !S.burstAt) S.burstAt = Math.min(music.after(S.t + 0.15), S.t + 1.2);
      if (S.burstAt && S.t >= S.burstAt) {
        S.phase = 'bloom'; S.pt = 0; S.palette++; S.round++; S.things = []; S.waves = []; S.charge = 0;
        emit('burst', { power: S.power, score: S.score, palette: S.palette });
      }
    } else if (S.phase === 'bloom' && S.pt > (S.game === 'feed' ? 2.2 : 5.5)) {
      if (S.game === 'feed' || S.game === 'lobby') { S.phase = 'play'; S.pt = 0; }
      else { const r = S.round; W.start(S.game); S.round = r; }
    }
  }

  // ---- one step ------------------------------------------------------------------------
  // music: { period, after(t) → time of the first beat after t, beat(t) → which beat it is, kick 0..1 }
  W.step = (dt, music) => {
    dt = clamp(dt, 0, 0.05);
    S.t += dt; S.pt += dt;
    endings(dt, music);
    for (const w of S.waves) { w.age += dt; w.p = add(w.p, w.d, 2.6 * dt); }
    S.waves = S.waves.filter((w) => w.age < 0.55);
    if (S.game === 'rally' && S.phase !== 'swallow') rally(dt, music);
    else if (S.game === 'slice' && S.phase !== 'swallow') slice(dt, music);
    loose(dt);
    for (const t of S.things) { t.age += dt; if (t.o) delete t.o; }
    S.things = S.things.filter((t) => !t.gone);
  };

  function carry(t, dt) {                // light between the fingers goes where they go
    const at = t.held.map(([id, side]) => S.players[id]?.hands[side]).filter(Boolean);
    if (!at.length) return false;
    const c = at.length > 1 ? mix(at[0].pinchAt, at[1].pinchAt, 0.5) : at[0].pinchAt;
    const was = t.p; t.p = mix(t.p, c, 1 - Math.exp(-dt * 30)); t.v = mul(sub(t.p, was), 1 / Math.max(dt, 1e-3));
    t.span = at.length > 1 ? dist(at[0].pinchAt, at[1].pinchAt) : 0;
    t.axis = at.length > 1 ? unit(sub(at[1].pinchAt, at[0].pinchAt)) : null;
    const want = at.length > 1 ? clamp(0.016 + t.span * 0.10, 0.018, 0.052) : Math.max(t.r, 0.030);
    t.r += (want - t.r) * (1 - Math.exp(-dt * (at.length > 1 ? 9 : 1.5)));
    return true;
  }
  const fall = (t, r, pull) => add(mul(t.p, -GM * pull / Math.pow(r * r + 0.002, 1.5)), [0, -(0.9 * t.p[1] + 0.8 * t.v[1]), 0]);   // and settle into the plane of the disc
  function loose(dt) {
    const heads = players().map((p) => p.head), pull = S.phase === 'swallow' ? 3 + S.pt * 3 : 1;
    const born = [];
    for (const t of S.things) {
      if (t.kind !== 'blob') continue;
      if (t.held.length) {
        if (!carry(t, dt)) { t.held = []; continue; }
        if (S.phase === 'swallow') t.held = [];
        continue;
      }
      t.span = 0; t.axis = null;
      const r = Math.max(0.04, len(t.p));
      let a = fall(t, r, pull);
      if (r > 1.25) a = add(a, t.p, -1.6 * (r - 1.25) / r);                 // nothing gets lost
      for (const h of heads) {                                             // and nothing comes at a face
        const d = sub(t.p, h), l = len(d); if (l < 0.50) a = add(a, d, 22 * (0.50 - l) / Math.max(l, 0.05));
      }
      for (const p of players()) for (const side of ['left', 'right']) {   // a hand held out leans on what passes
        const h = p.hands[side]; if (!h || h.pinch || h.fist > 0.6) continue;
        const d = sub(t.p, h.p), l = len(d); if (l < 0.22) a = add(a, d, 5 * (0.22 - l) / Math.max(l, 0.04));
      }
      t.v = add(t.v, a, dt);
      t.v = mul(t.v, Math.exp(-dt * (S.phase === 'swallow' || t.missed ? 1.4 : r < 0.45 ? 0.13 : 0.05)));
      const s = len(t.v); if (s > 4) t.v = mul(t.v, 4 / s);
      const a0 = Math.atan2(t.p[0], t.p[2]);
      t.p = add(t.p, t.v, dt);
      for (const h of heads) { const d = sub(t.p, h), l = len(d); if (l < 0.38) { const n = unit(d), q = dot(t.v, n); t.p = add(h, n, 0.38); if (q < 0) t.v = add(t.v, n, -q); } }
      let da = Math.atan2(t.p[0], t.p[2]) - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      t.turn += da;
      const laps = Math.min(5, Math.floor(Math.abs(t.turn) / (2 * Math.PI)));
      if (laps > t.laps) { t.laps = laps; emit('lap', { p: t.p, n: laps, tone: t.tone }); }
      for (const w of S.waves) {
        if (w.hit.includes(t.id) || w.age < 0.0) continue;
        const d = sub(t.p, w.p), along = dot(d, w.d), side = len(add(d, w.d, -along));
        const wide = (w.kind === 'palm' ? 0.34 : w.kind === 'chop' ? 0.22 : 0.17) * (0.6 + w.age * 1.2);
        if (Math.abs(along) > 0.10 || side > wide) continue;
        w.hit.push(t.id);
        if (w.kind === 'chop' && t.r > 0.013 && S.things.length + born.length < MAX_THINGS) {
          const ax = unit(cross(w.d, w.n)), q = len(ax) > 0.5 ? ax : [0, 1, 0];
          t.r *= 0.82; const v = t.v;
          born.push({ p: add(t.p, q, -t.r), v: add(v, q, -0.28), r: t.r, tone: t.tone, by: w.by, laps: t.laps, turn: t.turn });
          t.p = add(t.p, q, t.r); t.v = add(v, q, 0.28);
          emit('cut', { p: t.p, d: w.d, axis: q, tone: t.tone, n: t.laps });
        } else {
          t.v = add(t.v, w.d, (w.kind === 'palm' ? 0.7 : 1.3) * w.power);
          emit('knock', { p: t.p, d: w.d, tone: t.tone });
        }
      }
      if (len(t.p) < R_EAT) {
        t.gone = true;
        const worth = Math.pow(t.r / 0.03, 2) * (1 + t.laps * 0.7);
        if (S.game === 'feed') {
          const pl = S.players[t.by]; if (pl) pl.score += Math.round(worth * 10);
          S.score += Math.round(worth * 10);
          if (S.phase === 'play') S.charge = Math.min(1, S.charge + worth * 0.036 / (1 + S.round * 0.2) / Math.sqrt(Math.max(1, players().length)));
        }
        emit('eat', { p: t.p, r: t.r, n: t.laps, tone: t.tone, charge: S.charge });
      }
    }
    for (const b of born) make({ ...b, held: [] });
    if (S.game === 'feed' && S.phase === 'play' && S.charge >= 1) swallow(1);
  }

  // is a hand of p's hitting something at `at`? returns how
  function touching(p, at, reach, minSpeed) {
    for (const side of ['left', 'right']) {
      const h = p.hands[side]; if (!h) continue;
      const d = Math.min(dist(h.p, at), dist(h.tip || h.p, at), dist(h.pinchAt || h.p, at));
      if (d < reach && len(h.v) >= minSpeed) return h;
    }
    return null;
  }

  // ---- rally: a comet goes round the hole and comes back to be hit again -----------------
  function serve() {
    for (const p of S.game === 'rally' ? players().slice(0, 1) : players()) {
      if (S.game === 'rally') make({ kind: 'comet', mode: 'serve', to: p.id, tone: p.tone, r: 0.034, at: [0, -0.18, 0.52], p: place(p, 0, -0.18, 0.52) });
      else make({ kind: 'slice', mode: 'serve', to: p.id, tone: p.tone, r: 0.026, axis: unit([1, 0.5, 0]), at: [0.06, -0.18, 0.52], p: place(p, 0.06, -0.18, 0.52) });
    }
  }
  const spline = (P, s) => {
    const n = P.length - 1, x = clamp(s, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), u = x - i;
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)];
    return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u));
  };
  function sendRound(t, from, dir, music) {
    const to = nextPlayer(from); if (!to) return;
    const { r } = facing(from), side = Math.abs(dot(dir, r)) > 0.15 ? Math.sign(dot(dir, r)) : (rnd() < 0.5 ? -1 : 1);
    const lift = clamp(dir[1], -0.6, 0.8) * 0.30, rad = 0.46;
    const out = mul(r, side * rad), away = mul(facing(from).f, rad), end = facing(to);
    const hard = clamp(S.hits / 16, 0, 1);                               // starts easy: near the middle, and it waits for you
    t.at = [rnd(0.05 + 0.05 * hard, 0.15 + 0.15 * hard) * (rnd() < 0.5 ? -1 : 1), rnd(-0.26 - 0.06 * hard, -0.12 + 0.04 * hard), rnd(0.44, 0.50 + 0.04 * hard)];
    const T = place(to, ...t.at);
    t.path = [t.p.slice(), add(out, [0, 1, 0], lift), add(away, [0, 1, 0], lift * 0.3), add(mul(out, -1), [0, 1, 0], -lift * 0.6), add(T, end.f, 0.22), T];
    const base = Math.max(1.45, 3.3 * Math.pow(0.955, S.hits));
    let arrive = music.after(S.t + base - music.period * 0.5); if (arrive - S.t < 1.2) arrive += music.period;
    Object.assign(t, { mode: 'fly', from: S.t, arrive, to: to.id, tone: to.tone, hold: 1.0 - 0.6 * hard, reach: 0.175 - 0.045 * hard });
  }
  // where a comet, or a note in slice, is at this moment. Only the clock and its own plan decide, so every headset agrees
  function ride(t, p, dt) {
    const was = t.p, { f, r } = facing(p), T = place(p, ...t.at);
    if (t.mode === 'serve') t.p = mix(t.p, add(T, [0, Math.sin(S.t * 1.7) * 0.012, 0]), 1 - Math.exp(-dt * 5));
    else if (t.mode === 'fly') {
      const s = (S.t - t.from) / (t.arrive - t.from);
      if (t.kind === 'comet') {               // slow to leave the hole's far side, quick round it, and gentle as it arrives
        t.path[t.path.length - 1] = mix(t.path[t.path.length - 1], T, 0.05);
        t.p = spline(t.path, s < 1 ? clamp(s - 0.10 * Math.sin(2 * Math.PI * clamp(s, 0, 1)), 0, 1) : 1);
      } else if (s <= 1) {
        const e = 1 - Math.pow(1 - s, 1.6);
        t.p = add(add(mul(T, e), r, t.bow[0] * Math.sin(Math.PI * e)), [0, 1, 0], t.bow[1] * Math.sin(Math.PI * e));
      } else {                                // past you: out to the side and down, never at the face
        const q = S.t - t.arrive, side = Math.sign(t.at[0]) || 1;
        t.p = add(add(add(T, r, side * (q * 0.45 + q * q)), [0, 1, 0], -q * q * 0.9), f, q * 0.10);
      }
    }
    t.v = mul(sub(t.p, was), 1 / Math.max(dt, 1e-3));
  }
  function rally(dt, music) {
    let extra = 0;
    for (const t of S.things) {
      if (t.kind !== 'comet') continue;
      const p = S.players[t.to] || players()[0]; if (!p) continue;
      ride(t, p, dt);
      if (t.mode === 'fly' && S.t > t.arrive + t.hold) { t.mode = 'lost'; t.kind = 'blob'; t.missed = true; t.v = mul(facing(p).f, 0.5); S.lives--; missBy(p); S.missed = p.id; emit('miss', { p: t.p, tone: t.tone, lives: S.lives }); continue; }
      const open = t.mode === 'serve' ? t.age > 0.5 : S.t > t.arrive - 0.32;
      if (!open) continue;
      const h = touching(p, t.p, t.reach || 0.17, 0.35);
      const w = h ? null : S.waves.find((q) => q.by === p.id && q.age < 0.16 && dist(q.p, t.p) < 0.2);
      if (!h && !w) continue;
      const dir = h ? unit(h.v) : w.d, perfect = t.mode === 'fly' && Math.abs(S.t - t.arrive) < 0.13;
      if (t.mode === 'serve') { S.phase = 'play'; S.pt = 0; }
      S.hits++; hitBy(p); S.score += perfect ? 2 : 1; p.score += perfect ? 2 : 1;
      emit('hit', { p: t.p, d: dir, tone: t.tone, n: S.hits, perfect });
      sendRound(t, p, dir, music);
      if (S.hits === 8 || S.hits === 20) extra++;
    }
    if (extra) {
      const c = S.things.find((t) => t.kind === 'comet'), p = c && S.players[c.to];
      const n = p && make({ kind: 'comet', r: 0.030, p: [0.02, 0.18, 0], to: p.id, tone: p.tone });
      if (n) { sendRound(n, p, [-0.6, 0.6, 0], music); n.arrive += music.period; emit('split', { p: n.p, tone: n.tone }); }
    }
    if (S.lives <= 0 && S.phase === 'play') { for (const t of S.things) if (t.kind === 'comet') { t.kind = 'blob'; t.held = []; } swallow(0.4 + S.score / 60); }
    else if (S.phase === 'play' && !S.things.some((t) => t.kind === 'comet')) {      // lost one, but lives left: it comes round again
      const l = players(), p = l.find((q) => q.id === S.missed) || l[0], n = p && make({ kind: 'comet', r: 0.034, p: [0, 0.16, 0], to: p.id, tone: p.tone });
      if (n) { const before = l[(l.indexOf(p) + l.length - 1) % l.length], h = S.hits; S.hits = Math.max(0, h - 5); sendRound(n, before, [rnd(-1, 1), 0.4, 0], music); emit('split', { p: n.p, tone: n.tone }); }
    }
  }

  // ---- slice: light comes out of the hole in time with the music -------------------------
  // slice: a long blade of light, any fast hand across it. burst: a ball, a fist. catch: a bubble, an open, quiet hand
  function slice(dt, music) {
    if (S.phase === 'play') {
      S.left = Math.max(0, 90 - S.pt); S.charge = 1 - S.left / 90;
      const lead = Math.ceil(2.3 / music.period), b = music.beat(S.t);
      if (b !== S.lastBeat) {
        S.lastBeat = b;
        if (S.left > 2.8) for (const p of players()) {
          // everyone gets their own pace: a note every four beats, then two, then every one, and it eases off after misses
          const every = p.pace < 1 ? 4 : p.pace < 2 ? 2 : 1; if (b % every) continue;
          const n = Math.floor(b / every), count = p.pace > 2.7 && n % 4 === 3 ? 2 : 1, side0 = n % 2 ? 1 : -1;
          for (let k = 0; k < count; k++) {
            const x = rnd(), kind = S.pt < 10 || x < 0.5 ? 'slice' : S.pt < 26 || x < 0.8 ? 'burst' : 'catch';
            const side = k ? -side0 : side0, ang = rnd(-1.1, 1.1);
            make({ kind, mode: 'fly', to: p.id, tone: kind === 'slice' ? p.tone : (p.tone + (kind === 'burst' ? 1 : 2)) % 4, r: kind === 'catch' ? 0.040 : kind === 'burst' ? 0.034 : 0.024,
              at: [side * rnd(0.08, 0.24), rnd(-0.32, -0.12), rnd(0.46, 0.53)], bow: [side * rnd(0.15, 0.4), rnd(0.05, 0.3)], axis: unit([Math.sin(ang), Math.cos(ang), 0]), from: S.t, arrive: music.after(S.t) + (lead - 1) * music.period, p: [0, 0.01, 0] });
          }
        }
      }
      if (S.left <= 0 && !S.things.some((t) => t.mode === 'fly')) swallow(0.4 + S.score / 160 / Math.max(1, players().length));
    }
    for (const t of S.things) {
      if (!t.mode || t.kind === 'blob') continue;
      const p = S.players[t.to]; if (!p) { t.gone = true; continue; }
      ride(t, p, dt);
      if (t.mode === 'fly' && S.t > t.arrive + 0.42) {
        const { f, r } = facing(p), side = Math.sign(t.at[0]) || 1;
        t.kind = 'blob'; t.mode = null; t.missed = true; t.v = add(mul(r, side * 0.7), f, 0.3); missBy(p); p.pace = Math.max(0, p.pace - 0.22);
        emit('miss', { p: t.p, tone: t.tone, lives: 3 }); continue;
      }
      if (t.mode === 'fly' && S.t < t.arrive - 0.32 || t.age < 0.4) continue;
      // any touch counts, so nobody has to be told the rules; the move that suits the shape is worth double
      const h = touching(p, t.p, t.kind === 'catch' ? 0.13 : 0.15, t.kind === 'slice' ? 0.6 : t.kind === 'burst' ? 0.4 : 0);
      if (!h) continue;
      const right = t.kind === 'burst' ? h.fist > 0.5 : t.kind === 'catch' ? len(h.v) < 0.9 && h.fist < 0.6 : false;
      const perfect = Math.abs(S.t - t.arrive) < 0.12, { f, r } = facing(p);
      t.gone = true;
      if (t.mode === 'serve') { S.phase = 'play'; S.pt = 0; S.lastBeat = music.beat(S.t); for (const o of S.things) if (o.mode === 'serve') o.gone = true; }
      else p.pace = Math.min(3, p.pace + (p.pace < 2 ? 0.09 : 0.04));
      S.hits++; hitBy(p);
      const pts = (right ? 2 : 1) * (perfect ? 2 : 1) * (p.streak >= 16 ? 2 : 1); S.score += pts; p.score += pts;
      const ax = add(mul(r, t.axis[0]), [0, 1, 0], t.axis[1]);
      emit(t.kind === 'slice' ? 'cut' : t.kind === 'catch' && right ? 'catch' : 'pop', { p: t.p, d: len(h.v) > 0.05 ? unit(h.v) : f, axis: ax, tone: t.tone, n: p.streak, perfect, right, by: p.id, note: true });
    }
  }
  W.facing = (id) => facing(S.players[id]);
  W.place = (id, x, y, d) => place(S.players[id], x, y, d);
  W.snapshot = () => JSON.stringify(S);
  W.load = (s) => { S = JSON.parse(s); };

  // ---- following a game that runs on another headset ---------------------------------------
  W.pack = () => JSON.stringify(S, (k, v) => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v);
  // own hands, for drawing only: the headset that runs the game decides what they did
  W.pose = (id, head, hands) => { const p = S.players[id]; if (p) { p.head = head; p.hands = hands; } };
  // a newer state arrives, `ahead` seconds old by now. Things glide from where they were drawn (o: what is left to make up)
  W.take = (s, ahead, me) => {
    const was = S; S = typeof s === 'string' ? JSON.parse(s) : s; W.follow(ahead);
    const glide = (n, b) => { if (!b) return; const o = sub(b.o ? add(b.p, b.o) : b.p, n.p); if (len(o) < 0.4) n.o = o; };
    const old = new Map(was.things.map((t) => [t.id, t])); for (const t of S.things) glide(t, old.get(t.id));
    for (const p of Object.values(S.players)) {
      const b = was.players[p.id]; if (!b || p.id === me) continue;
      const h = { p: p.head }; glide(h, { p: b.head, o: b.o }); p.o = h.o;
      for (const side of ['left', 'right']) if (p.hands[side]) glide(p.hands[side], b.hands[side]);
    }
  };
  W.follow = (dt) => {
    S.t += dt; S.pt += dt; const k = Math.exp(-dt * 14);
    for (const w of S.waves) { w.age += dt; w.p = add(w.p, w.d, 2.6 * dt); }
    S.waves = S.waves.filter((w) => w.age < 0.55);
    for (const t of S.things) {
      t.age += dt; if (t.o) t.o = mul(t.o, k);
      if (t.kind !== 'blob') { const p = S.players[t.to]; if (p && dt > 0) ride(t, p, dt); }
      else if (!t.held.length || !carry(t, Math.max(dt, 1e-3))) { t.v = add(t.v, fall(t, Math.max(0.04, len(t.p)), S.phase === 'swallow' ? 3 + S.pt * 3 : 1), dt); t.p = add(t.p, t.v, dt); }
    }
    for (const p of Object.values(S.players)) { if (p.o) p.o = mul(p.o, k); for (const h of Object.values(p.hands)) if (h) { if (h.o) h.o = mul(h.o, k); } }
  };
  return W;
}
