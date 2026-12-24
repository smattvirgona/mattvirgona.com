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
  M.tell = (event, o = {}) => { if (!relay && M.ws?.readyState === 1) M.ws.send(JSON.stringify({ type: 'telemetry', event, ...o })); };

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

  // ---- sounds: soft, all from one five-note scale so they sit under most music --------------
  let ac = null, out = null, noise = null;
  M.wake = () => {
    try {
      if (!ac) {
        ac = new AudioContext(); out = ac.createDynamicsCompressor(); const g = ac.createGain(); g.gain.value = 0.55; out.connect(g).connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      ac.resume();
    } catch { ac = null; }
  };
  const NOTE = [0, 3, 5, 7, 10];
  const hz = (n) => 220 * Math.pow(2, (NOTE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
  const env = (v, a, d, pan) => { const g = ac.createGain(), t = ac.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -0.9, 0.9); g.connect(p).connect(out); return g; };
  const tone = (type, f0, f1, v, a, d, pan = 0) => { const o = ac.createOscillator(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d); o.connect(env(v, a, d, pan)); o.start(t); o.stop(t + a + d + 0.05); };
  const hiss = (f0, f1, q, v, a, d, pan = 0) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), t = ac.currentTime; s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d); s.connect(f).connect(env(v, a, d, pan)); s.start(t, Math.random()); s.stop(t + a + d + 0.05); };
  const SOUND = {
    make: (o) => tone('sine', hz(2), hz(5), 0.10, 0.05, 0.35, o.pan),
    grab: (o) => tone('sine', hz(5), hz(4), 0.08, 0.01, 0.15, o.pan),
    throw: (o) => hiss(500, 1500, 1.2, 0.14, 0.05, 0.3, o.pan),
    strike: (o) => hiss(o.kind === 'chop' ? 2600 : 900, o.kind === 'chop' ? 700 : 260, 0.9, 0.22, 0.015, 0.22, o.pan),
    lap: (o) => tone('triangle', hz(4 + o.n), hz(4 + o.n), 0.10, 0.005, 0.5, o.pan),
    cut: (o) => { hiss(5200, 1400, 1.5, 0.20, 0.004, 0.16, o.pan); tone('triangle', hz(3 + (o.n || 0) % 10), hz(3 + (o.n || 0) % 10), 0.16, 0.004, 0.55, o.pan); },
    pop: (o) => { tone('sine', 190, 60, 0.4, 0.004, 0.22, o.pan); tone('triangle', hz(1 + (o.n || 0) % 10), hz(1 + (o.n || 0) % 10), 0.14, 0.004, 0.5, o.pan); },
    catch: (o) => { tone('sine', hz(8 + (o.n || 0) % 5), hz(8 + (o.n || 0) % 5), 0.13, 0.03, 1.0, o.pan); },
    knock: (o) => tone('sine', 160, 80, 0.2, 0.004, 0.2, o.pan),
    hit: (o) => { tone('sine', 150, 55, 0.45, 0.004, 0.25, o.pan); tone('triangle', hz(2 + (o.n || 0) % 12), hz(2 + (o.n || 0) % 12), o.perfect ? 0.22 : 0.14, 0.004, 0.7, o.pan); },
    split: (o) => tone('triangle', hz(7), hz(12), 0.12, 0.02, 0.6, o.pan),
    miss: (o) => tone('sine', 130, 62, 0.18, 0.02, 0.5, o.pan),
    eat: (o) => tone('sine', 88, 34, 0.32, 0.01, 0.5),
    swallow: () => { tone('sawtooth', 70, 22, 0.10, 1.2, 1.5); hiss(1800, 60, 0.8, 0.20, 1.6, 1.0); },
    burst: () => { tone('sine', 110, 24, 0.9, 0.006, 1.7); hiss(3800, 120, 0.5, 0.42, 0.01, 1.6); [5, 7, 9, 12].forEach((n) => tone('triangle', hz(n), hz(n), 0.07, 0.3, 2.6, (n - 8) * 0.15)); },
    meet: () => { [2, 5, 7, 10].forEach((n, i) => tone('triangle', hz(n), hz(n), 0.10, 0.02 + i * 0.09, 1.4, (i - 1.5) * 0.3)); },
    start: () => { [3, 5, 8].forEach((n) => tone('triangle', hz(n), hz(n), 0.08, 0.02, 0.8)); },
  };
  M.kit = { tone, hiss, hz, SOUND };
  M.play = (name, o = {}) => { if (ac && M.sound && ac.state === 'running' && SOUND[name]) try { SOUND[name]({ pan: 0, ...o }); } catch { /* a missed sound is no matter */ } };
  return M;
}
