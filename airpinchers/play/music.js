// What the Mac hears (server.py sends bass, mid and kicks 40 times a second), turned into a beat
// the games can plan ahead with. With no music it keeps its own quiet pulse. Also the sounds.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function createMusic({ quiet = false } = {}) {        // quiet: make no pulse and no sound of its own
  const M = { bass: 0, mid: 0, treble: 0, kick: 0, loud: 0, live: false, period: 60 / 108, sure: 0, ws: null, sound: true };
  const now = () => performance.now() / 1000;
  let phase = now(), last = 0, wasBeat = 0, led = -9, raw = { bass: 0, mid: 0, treble: 0 };
  M.now = now;
  M.beat = (t) => Math.floor((t - phase) / M.period);
  M.after = (t) => phase + (Math.floor((t - phase) / M.period) + 1) * M.period;
  M.at = () => phase;
  // several headsets, one beat: the others count from the one that runs the game
  M.lead = (period, at) => { M.period = period; phase = at; led = now(); };
  M.pulse = (t) => 1 - (((t - phase) / M.period) % 1 + 1) % 1;       // 1 on the beat, falling to 0

  // the Mac says how long a beat is, how long ago the last one was, and how sure it is (beat.py).
  // keep counting from the same beat numbers: nudge, do not jump
  M.tempo = ([p, ago, sure], t) => {
    M.sure = sure; if (t - led < 1 || !M.live || sure < 0.2) return;
    const near = Math.round((t - phase) / M.period), same = Math.abs(p / M.period - 1) < 0.04, have = phase + near * M.period;
    let e = t - ago - 0.008 - have; e -= Math.round(e / p) * p;          // 8 ms: the trip here
    M.period = p; phase = have + e * (same ? 0.12 : 1) - near * p;
  };

  // at home: the Mac this page came from. on the website (data-relay): a party's code, passed on by relay/
  const relay = document.documentElement.dataset.relay; M.online = !!relay; M.code = null;
  M.hangUp = () => { const ws = M.ws; M.ws = null; M.code = null; if (ws) { M.onclose?.(); ws.close(); } };
  M.connect = (code = M.code) => {
    if (relay) { if (!code) return; if (code !== M.code) M.hangUp(); M.code = code; }
    if (document.documentElement.hasAttribute('data-alone')) return;      // on a website there is no Mac to listen to, and nothing is sent anywhere
    const ws = new WebSocket(relay ? `${relay}/${code}` : `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`); M.ws = ws;
    ws.onopen = () => { ws.send(JSON.stringify({ type: 'register', role: 'player' })); M.onopen?.(); };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (M.ws !== ws) return;
      if (m.type === 'play') return M.onplay?.(m); if (m.type === 'rtc') return M.onrtc?.(m); if (m.type === 'hall') return M.onhall?.(m);
      if (typeof m.bass !== 'number') return;
      raw = m; last = now();
      if (m.beat > 0.99 && wasBeat < 0.9) M.kick = 1;
      if (m.tempo) M.tempo(m.tempo, last);
      wasBeat = m.beat;
    };
    ws.onclose = () => { if (M.ws !== ws) return; M.onclose?.(); setTimeout(() => { if (M.ws === ws) M.connect(); }, 1800); };
    ws.onerror = () => ws.close();
  };
  M.tell = (event, o = {}) => { M.count?.(event, o); if (!relay && M.ws?.readyState === 1) M.ws.send(JSON.stringify({ type: 'telemetry', event, ...o })); };

  let ticked = 0, heard = 0; M.ext = null;
  M.update = (dt) => {
    const t = now(), fresh = t - last < 0.5, e = 1 - Math.exp(-dt * 14);
    const mac = fresh ? Math.max(raw.bass, raw.mid) : 0; heard += (mac - heard) * (1 - Math.exp(-dt * 0.8)); let f = heard > 0.04 || !M.ext ? raw : M.ext;      // ext: what a microphone hears, when the Mac plays nothing
    M.loud += ((f === raw ? mac : Math.max(f.bass, f.mid)) - M.loud) * (1 - Math.exp(-dt * 0.8));
    M.live = M.loud > 0.04;
    const b = M.beat(t);
    if (!M.live) f = quiet ? { bass: 0, mid: 0, treble: 0 } : { bass: 0.42 * Math.pow(M.pulse(t), 3), mid: 0.2, treble: 0.1 };      // nobody is playing anything: a soft, silent pulse
    if (!M.live && !quiet && b !== ticked) M.kick = 0.7;
    ticked = b;
    M.bass += (f.bass - M.bass) * e; M.mid += (f.mid - M.mid) * e; M.treble += ((f.treble || 0) - M.treble) * e;
    M.kick *= Math.exp(-dt * 7);
  };

  // ---- sounds: the same recordings as in the cosmos (sounds.js). fx is given by the page --------------
  M.fx = null; M.wake = () => M.fx?.wake(); M.play = (name, o = {}) => { if (M.sound) M.fx?.play(name, o, o.pan ?? 0); };
  return M;
}
