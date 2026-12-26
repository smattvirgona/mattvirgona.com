// What people do, counted, for the public website only: how many suns, how many people who found the menu, whether it
// runs smoothly. Only numbers leave the headset: no names, no number for you or your visit, no hand movements, no room,
// nothing you say or write. Once a minute, what has been counted since the last time is sent and forgotten.
// At home (no data-relay) this does nothing at all. The other half is relay/tally.js; to read it: node tools/counts.mjs
const KEY = 'airpinchers.counts', MARKS = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60];

// what one thing that happened is called in the list, or nothing if it is not counted
export function nameOf(event, o = {}) {
  const w = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16), e = event.replace(/^cosmos_/, '');
  switch (e) {
    case 'formed': return `made.${w(o.want)}`; case 'sun': return 'made.sun'; case 'heavy': return 'made.greatsun'; case 'hole': return 'made.hole'; case 'gate': return `gate.${w(o.odd || 'plain')}`; case 'cell': return 'made.cell';
    case 'bang': return `bang.${w(o.kind)}`; case 'alive': return `alive.${w(o.kind)}`; case 'turned': return o.back ? 'turned.back' : `turned.${w(o.kind)}`; case 'look': return 'looked.in'; case 'fall': return 'fell.in'; case 'peep': return 'peeped.in';
    case 'shelf': return 'menu.open'; case 'pick': return `menu.${w(o.name)}`; case 'take': return `take.${w(o.what)}`; case 'show': return `show.${w(o.what)}`; case 'hands': return `hands.${w(o.look)}`; case 'dark': return 'found.dark'; case 'relit': return 'relit'; case 'halfway': return 'letgo.early'; case 'cut': return 'cut';
    case 'share_lined': return 'lined'; case 'keepers_start': return `start.${w(o.mode)}.${Math.min(8, o.players | 0) || 1}`; case 'keepers_end': return `end.${w(o.mode)}.${o.won ? 'won' : 'lost'}`; case 'play_start': return `game.${w(o.game)}`; case 'play_burst': return `gamewon.${w(o.game)}`;
    default: return null;
  }
}
// what is worth knowing when it came for the first time in a visit, and how many ever get that far
const FIRST = /^(made\.(rock|giant|sun|greatsun|hole|cell)|alive\.\w+|menu\.open|gate\.\w+|looked\.in|fell\.in|bang\.sn|start\.\w+)/;

export function createCounts({ relay, version, place, send = null, now = () => performance.now() / 1000 }) {
  const wants = () => { try { const v = localStorage.getItem(KEY); if (v !== null) return v === '1'; } catch { /* private window */ } return !(navigator.globalPrivacyControl || navigator.doNotTrack === '1'); };
  const C = { available: !!relay, on: !!relay && wants() }; let c = {}, inside = null, seen = new Set(), at = 0, errs = 0;
  const add = (k, n = 1) => { if (C.on && k) c[k] = (c[k] || 0) + n; };
  C.set = (v) => { C.on = !!v && C.available; if (!C.on) c = {}; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private window */ } };
  C.flush = () => { if (!C.on || !Object.keys(c).length) return; const body = JSON.stringify({ v: version, c }); c = {}; try { if (send) send(body); else navigator.sendBeacon(`${relay.replace(/^ws/, 'http')}/count`, body); } catch { /* not worth a word */ } };
  C.opened = (headset) => add(`open.${place}.${headset ? 'headset' : 'screen'}`);
  C.note = (event, o = {}) => {
    if (!C.on) return; const t = now();
    if (event === 'js_error') { if (errs++ < 5) add(`error.${String(o.message || '').replace(/https?:\S+/g, '').replace(/[^\w .'-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90)}`); return; }
    if (/_enter$/.test(event)) { inside = { t, marks: new Set() }; seen = new Set(); add(`enter.${place}.${o.space ? 'space' : 'room'}`); return; }
    if (/_exit$/.test(event)) { C.tick(); inside = null; C.flush(); return; }
    if (/_status$/.test(event)) { C.tick(); if (inside && t - inside.t > 20 && o.rate) { const q = o.fps / o.rate; inside.fps = q > 0.93 ? 'smooth' : q > 0.75 ? 'uneven' : 'slow'; } return; }
    if (!inside) return; const k = nameOf(event, o); if (!k) return; add(k);
    if (FIRST.test(k) && !seen.has(k)) { seen.add(k); const m = (t - inside.t) / 60; add(`first.${k}.${MARKS.find((x) => m <= x) || 'later'}`); }
  };
  // how long people stay: one for every mark a visit gets to. And how it ran, once, at the third minute
  C.tick = () => { if (!C.on) return; const t = now(); if (inside) { const m = (t - inside.t) / 60; for (const x of MARKS) if (m >= x && !inside.marks.has(x)) { inside.marks.add(x); add(`stayed.${x}`); if (x === 3 && inside.fps) add(`ran.${inside.fps}`); } } if (t - at > 60) { at = t; C.flush(); } };
  if (C.available && typeof addEventListener === 'function') { addEventListener('pagehide', C.flush); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { C.tick(); C.flush(); } }); }
  // the one line about it on the page, and the switch
  C.line = (el) => { if (!el || !C.available) return; const b = document.createElement('button'); b.type = 'button'; const show = () => { b.textContent = C.on ? 'Turn it off' : 'Turn it on'; b.setAttribute('aria-pressed', C.on); p.textContent = C.on ? 'This page counts what people make and how long they stay. Only totals: nothing about who you are. ' : 'Nothing is counted here. '; }, p = document.createElement('span'); b.onclick = () => { C.set(!C.on); show(); }; el.replaceChildren(p, b); el.hidden = false; show(); };
  return C;
}
