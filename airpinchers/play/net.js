// Several headsets round one hole. The Mac only passes messages on (server.py, "play").
//
// One headset runs the rules (the host: whoever has been here longest). The others send their head and
// hands about 36 times a second and get back the whole state plus what happened. If the host takes the
// headset off, the Mac names another within a second and the game goes on from the state it already has.
//
// Where people sit: each new player gets a seat round the hole, so two people in different rooms face each
// other through it. In the same room, two people touch both index fingertips together for a moment: each
// headset knows where its own wearer's fingertips are, so that one touch says how the two rooms line up, and
// from then on both see the hole in the same spot. `S.frame` names that shared spot; `mine` is the one we hold.
import { createLink } from './link.js?v=1';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], len = (a) => Math.hypot(...a), mid = (a, b) => a.map((x, i) => (x + b[i]) / 2);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), EVERY = 0.0265;
const short = (o) => JSON.stringify(o, (k, v) => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v);

export function createNet({ W, music, me, onMe, onEvent, onSeat, onMove, onAlign }) {
  const N = { me, on: false, host: true, hostId: null, ids: [], lag: 0, mine: null, tipping: 0, heard: 0 };
  let want = false, retry = 0, due = 0, out = [], best = 1e9, first = true, still = 0, sum = null, tipDue = 0, at = [0, 0, 0]; const tips = {};
  const now = () => performance.now() / 1000;
  // online, each other headset is reached directly if it can be. `ways`: how the state goes out, and what has happened since it last did
  const link = music.online ? createLink({ signal: (to, data) => { if (music.ws?.readyState === 1) music.ws.send(JSON.stringify({ type: 'rtc', to, data })); }, hear: (m) => music.onplay(m), changed: (id, open) => { if (open) ways.set(id, { due: 0, out: (ways.get('relay')?.out || []).slice() }); else ways.delete(id); } }) : null, ways = new Map([['relay', { due: 0, out: [] }]]); let alive = 0;
  N.link = link; if (link) music.onrtc = (m) => link.signal(m.from, m.data);
  const relayed = (s) => { if (music.ws?.readyState === 1) music.ws.send(s); };
  const send = (k, o = {}) => {
    const s = short({ type: 'play', k, ...o }); if (!link || !o.to) return relayed(s);
    const far = (o.to === 'host' ? [N.hostId] : others()).filter((id) => id && !link.send(id, s)); if (far.length) relayed(o.to === 'host' ? s : short({ type: 'play', k, ...o, to: far }));
  };
  const others = () => N.ids.filter((x) => x !== N.me);
  N.count = () => Object.keys(W.state.players).length;
  N.with = () => !!N.mine && N.mine === W.state.frame?.id;
  const claim = () => { N.mine = Math.random().toString(36).slice(2, 9); at = [0, 0, 0]; W.state.frame = { id: N.mine, at: [0, 0, 0] }; };

  N.join = () => { want = true; first = true; send('in'); };
  N.leave = () => { if (want) send('out'); want = false; alone(); };
  function alone() {
    N.on = false; N.host = true; N.hostId = null; N.ids = []; out = []; N.tipping = 0; link?.end(); ways.clear(); ways.set('relay', { due: 0, out: [] });
    for (const id of Object.keys(W.state.players)) if (id !== N.me && id !== 'bot') W.leave(id);
    if (!W.state.players[N.me]) W.join(N.me);
  }
  music.onopen = () => { if (want) { first = true; send('in'); } };
  music.onclose = () => { if (N.on) alone(); };              // the Mac went away: everyone plays on by themselves until it is back

  // a game starts from any headset; only the host's rules start it
  N.start = (game) => { if (N.host) W.start(game); else send('go', { to: 'host', game }); };
  N.strike = (s) => { if (N.host) return W.strike(N.me, s); send('hit', { to: 'host', s }); onEvent({ type: 'strike', by: N.me, tone: W.state.players[N.me]?.tone, kind: s.kind, p: s.p, d: s.d, n: s.n, power: s.power }); };
  // the hole was put in a new place for this wearer: whoever shared the old one no longer does
  N.recentred = () => { if (N.host && (N.with() || !W.state.frame)) claim(); else N.mine = null; };

  music.onplay = (m) => {
    if (m.k === 'room') {
      if (!want) return;
      if (m.you !== N.me) { W.rename(N.me, m.you); N.me = m.you; onMe(m.you); }
      const was = N.host; N.on = true; N.hostId = m.host; N.host = m.host === N.me; N.ids = m.ids; link?.with(m.ids, N.me);
      if (N.host) { for (const id of Object.keys(W.state.players)) if (id !== 'bot' && !m.ids.includes(id)) W.leave(id); if (!W.state.players[N.me]) W.join(N.me); if (!was) { for (const p of Object.values(W.state.players)) delete p.o; } }
      else if (was) { best = 1e9; first = true; }
      onSeat(); return;
    }
    if (m.k === 'none') { N.refused = m.k; clearTimeout(retry); retry = setTimeout(() => { if (want && !N.on) { first = true; send('in'); } }, 2500); return alone(); }      // the laptop is not there just now: asked again until it is
    if (m.k === 'full') { want = false; N.refused = m.k; return alone(); }
    if (!N.on) return;
    if (m.k === 's' && !N.host && m.from === N.hostId) {
      const s = m.s, d = now() - s.t; if (first || d > best + 0.4) { best = d; first = false; } best = Math.min(best + 0.0004, d);
      N.lag = d - best; N.heard = now();
      const mine = W.state.players[N.me], seat = mine?.seat, held = N.with();
      W.take(s, clamp(N.lag + 0.012, 0, 0.15), N.me);
      if (!W.state.players[N.me]) W.join(N.me);
      if (mine) { W.state.players[N.me].head = mine.head; W.state.players[N.me].hands = mine.hands; }
      const f = W.state.frame;
      if (N.with()) { const step = sub(f.at, at); if (len(step) > 1e-3) { onMove(step); at = f.at.slice(); } }
      else if (held) { N.mine = null; onSeat(true); }
      if (W.state.players[N.me].seat !== seat) onSeat();
      if (m.mu) music.lead(m.mu[0], m.mu[1] + now() - W.state.t);
      for (const e of m.ev || []) if (!(e.type === 'strike' && e.by === N.me)) onEvent(e);
    } else if (m.k === 'h' && N.host) {
      const new_ = !W.state.players[m.from], p = W.state.players[m.from] || W.join(m.from), had = p.with;
      W.hands(m.from, m.head, m.hands); p.with = !!m.w && m.w === W.state.frame?.id;
      if (new_) W.events.push({ type: 'meet', p: [0, 0, 0], tone: p.tone, far: true });
      if (p.with && !had) gather(p, m.m);
    } else if (m.k === 'hit' && N.host) W.strike(m.from, m.s);
    else if (m.k === 'go' && N.host) W.start(m.game);
    else if (m.k === 'tips') tips[m.from] = { ...m, seen: now() };
  };

  // someone in this room has just lined up: slide the hole so it is as near to them as to us
  function gather(p, where) {
    const S = W.state, a = S.players[N.me]; W.events.push({ type: 'meet', p: where || [0, 0, 0.6], tone: p.tone });
    if (!a || !N.with()) return;
    const l = Math.hypot(a.head[0], a.head[2]) || 1, f = [-a.head[0] / l, 0, -a.head[2] / l], r = [-f[2], 0, f[0]], gap = sub(p.head, a.head);
    const fwd = gap[0] * f[0] + gap[2] * f[2], side = gap[0] * r[0] + gap[2] * r[2], mine = Object.values(S.players).filter((q) => q.with).length;
    // sitting across from each other: halfway. side by side: in front of the two of them
    const goal = fwd > 0.9 ? fwd / 2 : 1.2 + clamp(fwd, -0.4, 0.6) / 2, step = add(add([0, 0, 0], f, goal - l), r, side / (mine + 1));
    if (len(step) < 0.03 || len(step) > 1.2) return;
    S.frame.at = add(S.frame.at, step); at = S.frame.at.slice(); onMove(step);
  }

  // both hands pointing, held still, and someone else doing the same with their fingertips the same distance apart
  function touchTips(hands, dt) {
    const L = hands.left, R = hands.right, t = now(), ok = (h) => h && !h.pinch && h.fist > 0.4 && len(sub(h.tip, h.p)) > 0.075 && len(h.v) < 0.16;
    if (others().length && ok(L) && ok(R)) {
      const end = (h) => { const d = sub(h.tip, h.p); return add(h.tip, d, 0.009 / len(d)); }, a = end(L), b = end(R);   // the skin is a little beyond the joint
      if (!sum || len(sub(a, sum.a)) > 0.03 || len(sub(b, sum.b)) > 0.03) { sum = { a, b }; still = 0; } else { const e = 1 - Math.exp(-dt * 6); sum.a = add(sum.a, sub(a, sum.a), e); sum.b = add(sum.b, sub(b, sum.b), e); still += dt; }
    } else { sum = null; still = 0; }
    tipDue -= dt; if (sum && tipDue <= 0) { tipDue = 0.08; send('tips', { to: 'all', a: sum.a, b: sum.b, still, frame: N.with() ? N.mine : null, at }); }
    let o = null, close = false; const gap = sum ? len(sub(sum.a, sum.b)) : 0;
    if (sum && gap > 0.10 && Math.hypot(sum.a[0] - sum.b[0], sum.a[2] - sum.b[2]) > 0.08) for (const id of others()) { const q = tips[id]; if (!q || t - q.seen > 0.3) continue; const off = Math.abs(len(sub(q.a, q.b)) - gap); if (off < 0.06) close = true; if (off < 0.03 && q.still > 0.25) o = { id, ...q }; }
    N.touching = close || (!!sum && still > 0.15);                                       // so that nothing else is picked by those fingers
    N.tipping = o && still > 0.25 ? N.tipping + dt : 0; N.tips = N.tipping > 0 ? sum : null; if (!o) N.done = false;
    if (N.tipping < 0.7 || N.done) return;
    // whoever does not yet hold the shared spot moves to the one who does
    if (o.frame && (!N.with() || (o.id === N.hostId && !N.host))) {
      N.done = true;                                            // once for each touch
      onAlign(sum, { a: o.b, b: o.a }); N.mine = o.frame; at = o.at.slice(); N.met = mid(o.a, o.b);      // my left meets their right
    }
  }

  N.beforeStep = (dt, head, hands) => {
    if (N.host) {
      W.hands(N.me, head, hands); const me = W.state.players[N.me];
      if (!W.state.frame || (!N.with() && !Object.values(W.state.players).some((p) => p.id !== N.me && p.with))) claim();
      if (me) me.with = N.with();
    } else W.pose(N.me, head, hands);
    if (N.on) touchTips(hands, dt);
  };
  // after the rules have run: tell the others, or tell the host
  N.afterStep = (dt) => {
    if (!N.on) { out = []; return; }
    if (link) {      // say we are awake, which is all the relay needs to know when the rest goes directly
      alive -= dt; if (alive <= 0) { alive = 0.4; send('a'); }
      if (N.host) {
        let S = null; for (const [id, w] of ways) {
          const to = id === 'relay' ? others().filter((x) => !link.open(x)) : [id]; if (!to.length) { w.out = []; continue; } for (const e of W.events) w.out.push(e); w.due -= dt; if (w.due > 0) continue;
          w.due = Math.max(0, w.due + (id === 'relay' ? 0.05 : EVERY)); S ??= short(W.state); const s = `{"type":"play","k":"s","to":${JSON.stringify(to)},"s":${S},"ev":${short(w.out)},"mu":${JSON.stringify([music.period, music.at() - (now() - W.state.t)])}}`; if (id === 'relay') relayed(s); else if (!link.send(id, s)) continue; w.out = [];
        }
        return;
      }
    }
    due -= dt;
    if (N.host) {
      if (!others().length) { out = []; if (due <= 0) { due = 0.5; send('h', { to: 'host' }); } return; }
      for (const e of W.events) out.push(e);
      if (due <= 0) { due = Math.max(0, due + EVERY); send('s', { to: 'all', s: W.state, ev: out.splice(0), mu: [music.period, music.at() - (now() - W.state.t)] }); }
    } else if (due <= 0) {
      due = Math.max(0, due + (link && !link.open(N.hostId) ? 0.05 : EVERY)); const p = W.state.players[N.me]; if (p) send('h', { to: 'host', head: p.head, hands: p.hands, w: N.with() ? N.mine : null, m: N.met });
    }
  };
  return N;
}
