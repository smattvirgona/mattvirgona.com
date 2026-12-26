// Several headsets together: who is there, who is ready, who starts, and passing on what each one says.
// The same connection as the games use (play/music.js), and straight from headset to headset where that is possible.
//
// Everybody here is in one of three states: 'line' (still touching the two spots), 'ready', or 'on' (in it). Only the
// last two count. The one who leads is the first who is on, or else the first who is ready: they start it, and they
// bring in whoever gets ready later.
import { createLink } from '../play/link.js?v=1';

export function createParty({ music, K, begin, people, wish = () => {} }) {
  const P = { on: false, me: 'me', ids: [], host: null, at: 'ready', info: new Map() }; let want = false, retry = 0, due = 0, alive = 0, call = 0; const put = (o) => { if (music.ws?.readyState === 1) music.ws.send(JSON.stringify(o)); };
  const link = music.online ? createLink({ signal: (to, data) => put({ type: 'rtc', to, data }), hear: (m) => music.onplay(m), changed: () => {} }) : null; if (link) music.onrtc = (m) => link.signal(m.from, m.data);
  const others = () => P.ids.filter((x) => x !== P.me), tell = (keep, extra = {}) => { const m = { type: 'play', k: 'h', to: 'all', keep, ...extra }, s = JSON.stringify(m); if (!link) return put(m); const far = others().filter((id) => !link.send(id, s)); if (far.length) put({ ...m, to: far }); }; P.tell = tell;
  const state = (id) => (id === P.me ? (K.on ? 'on' : P.at) : P.info.get(id)?.at), counts = (id) => { const s = state(id); return s === 'on' || s === 'ready' || (s === undefined && K.on && K.order.includes(id)); };
  P.inn = () => P.ids.filter(counts); P.lining = () => P.ids.filter((id) => !counts(id)).length;
  P.lead = () => (P.on ? P.ids.find((id) => state(id) === 'on') ?? P.ids.find((id) => state(id) === 'ready') ?? null : P.me);
  P.join = (at = 'ready') => { P.at = at; want = true; put({ type: 'play', k: 'in', max: 8 }); }; P.leave = () => { if (want) put({ type: 'play', k: 'out' }); want = false; P.on = false; P.ids = []; P.host = null; P.at = 'ready'; P.info.clear(); link?.end(); };
  // anybody may ask; the one who leads says when
  P.ask = (mode) => { if (P.lead() === P.me) P.start(mode); else put({ type: 'play', k: 'go', to: 'host', game: mode === 'together' ? 'keepers' : mode }); };
  P.start = (mode) => { const order = P.on ? P.inn() : [P.me]; begin(mode, { me: P.me, order }); if (P.on) tell({ m: 'start', mode: K.mode, order, left: K.left, fresh: 1 }); };
  const again = () => tell({ m: 'start', mode: K.mode, order: P.inn(), left: K.left });
  music.onopen = () => { if (want) put({ type: 'play', k: 'in', max: 8 }); }; music.onclose = () => { P.on = false; P.ids = []; P.info.clear(); link?.end(); };
  music.onplay = (m) => {
    if (m.k === 'room') { if (!want) return; P.on = true; P.me = m.you; P.ids = m.ids; P.host = m.host; for (const id of [...P.info.keys()]) if (!m.ids.includes(id)) P.info.delete(id); link?.with(m.ids, m.you); people(P.inn(), m.you); return; }
    if (m.k === 'full') { want = false; return; } if (m.k === 'none') { clearTimeout(retry); retry = setTimeout(() => { if (want && !P.on) put({ type: 'play', k: 'in', max: 8 }); }, 2500); return; }      // the laptop is not there just now: asked again until it is, or until they leave
    if (!P.on) return;
    if (m.k === 'go') { const mode = { battle: 'battle', share: 'share' }[m.game] || 'together', laptop = !P.ids.includes(m.from); if (laptop) { if (P.lead() === P.me) P.start(mode); else { wish(mode); tell({ m: 'go', mode }); } } else if (K.on) again(); else if (P.lead() === P.me) P.start(mode); return; }      // somebody joining does not change what is going on; the laptop may
    if (m.k !== 'h' || !m.keep) return; const k = m.keep;
    if (k.m === 'here' || k.m === 'sys') { const was = state(m.from); P.info.set(m.from, { at: k.m === 'sys' ? 'on' : k.at === 'line' ? 'line' : 'ready', mark: Array.isArray(k.mark) ? k.mark : null, pos: Array.isArray(k.pos) ? k.pos : null, rid: typeof k.rid === 'string' ? k.rid : null, tips: Array.isArray(k.tips) && k.tips.length === 4 ? k.tips : null, t: performance.now() }); if (state(m.from) !== was) { call = 0; people(P.inn(), P.me); } if (k.m === 'here') return; }
    if (k.m === 'go') { wish(k.mode); if (P.lead() === P.me && ['battle', 'share', 'together'].includes(k.mode)) P.start(k.mode); return; }
    if (k.m === 'start') { if (!K.on ? P.at !== 'line' : k.fresh || k.mode !== K.mode) begin(k.mode, { me: P.me, order: k.order.includes(P.me) ? k.order : P.inn(), left: k.left }); return; }
    K.hear(m.from, k);
  };
  // whoever got ready while it was going on is brought in, and asked again until they are
  P.step = (dt, sys, here) => { if (!P.on) return; if (link && (alive -= dt) <= 0) { alive = 0.4; put({ type: 'play', k: 'a' }); } if (K.on && (call -= dt) <= 0) { call = 1.5; if (P.lead() === P.me && others().some((id) => state(id) === 'ready')) again(); } if ((due -= dt) > 0) return; const h = here?.(); due = K.share ? 1 / 20 : K.on ? 1 / 12 : h?.tips ? 0.1 : 0.4; tell(K.on ? { ...sys(), ...h } : { m: 'here', at: P.at, ...h }); };
  return P;
}
