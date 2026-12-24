// MIDI as light: notes become bass, middle and treble, the kick drum the beat, and the clock the tempo.
// Knobs (control changes) are passed on by name, to be given a job on the party page.
const KICK = new Set([35, 36]), TOP = new Set([42, 44, 46, 49, 51, 52, 53, 54, 55, 56, 57, 59, 69, 70, 80, 81, 82]);

export function createMidi() {
  const held = new Map(), ring = { bass: 0, mid: 0, treble: 0 }, M = { last: 0, ticks: 0, notes: 0, beat: 0, controls: new Map(), playing: false };
  let clock = [], tick = -1, period = 0, on = 0, level = { bass: 0, mid: 0, treble: 0 };
  const band = (ch, n) => (ch === 9 ? (KICK.has(n) ? 'bass' : TOP.has(n) ? 'treble' : 'mid') : n < 48 ? 'bass' : n < 72 ? 'mid' : 'treble');
  // bytes as they come from the wire; t in milliseconds, the time the port gave them
  M.feed = ([st, a = 0, b = 0], t) => {
    M.last = t;
    if (st === 0xf8) {
      const was = clock[clock.length - 1]; if (was && t - was > 250) { clock = []; }
      clock.push(t); if (clock.length > 97) clock.shift(); tick++; M.ticks++;
      if (clock.length > 24) period = (clock[clock.length - 1] - clock[0]) / (clock.length - 1) * 24 / 1000;
      if (tick % 24 === 0) on = t; return;
    }
    if (st === 0xfa) { tick = -1; M.playing = true; return; } if (st === 0xfb) { M.playing = true; return; }
    if (st === 0xfc) { M.playing = false; clock = []; period = 0; held.clear(); return; }
    if (st >= 0xf0) return;
    const ch = st & 15, kind = st & 0xf0, key = ch * 128 + a;
    if (kind === 0x90 && b > 0) { const k = band(ch, a); held.set(key, { k, v: b / 127, t, drum: ch === 9 }); ring[k] = Math.max(ring[k], 0.25 + 0.75 * b / 127); M.notes++; if (ch === 9 && KICK.has(a)) M.beat = 1; }
    else if (kind === 0x80 || kind === 0x90) held.delete(key);
    else if (kind === 0xb0) { if (a === 123 || a === 120) held.clear(); else if (a < 120) M.controls.set(`midi/ch${ch + 1}/cc${a}`, b / 127); }
  };
  // what to send, now: call it about forty times a second
  M.take = (t, dt) => {
    const keep = { bass: 0, mid: 0, treble: 0 }; for (const [k, h] of held) { if (h.drum) { if (t - h.t > 120) held.delete(k); continue; } if (t - h.t > 60000) { held.delete(k); continue; } keep[h.k] = Math.max(keep[h.k], (0.25 + 0.75 * h.v) * (0.55 + 0.45 * Math.exp(-(t - h.t) / 500))); }
    for (const k in ring) { ring[k] *= Math.exp(-dt * 7); level[k] = Math.max(keep[k], ring[k]); if (level[k] < 0.004) level[k] = 0; }
    const live = clock.length > 24 && t - clock[clock.length - 1] < 250, out = {}; let any = false;
    if (level.bass || level.mid || level.treble || M.sounding) { Object.assign(out, level); any = true; } M.sounding = !!(level.bass || level.mid || level.treble);      // and once more, to say it stopped
    if (M.beat) { out.beat = 1; M.beat = 0; any = true; }
    if (live && period) { out.tempo = [period, Math.max(0, (t - on) / 1000)]; any = true; }
    if (M.controls.size) { const [k, v] = M.controls.entries().next().value; M.controls.delete(k); out.control = [k, v]; any = true; }
    return any ? out : null;
  };
  M.level = () => level; M.bpm = () => (period ? 60 / period : 0); return M;
}
