// The same sums as musicin.py, for the website, where the party page does them itself: what MIDI and tapping say,
// as the few numbers every headset moves to.
const BANDS = ['bass', 'mid', 'treble'], JOBS = [...BANDS, 'beat', 'tempo'], HOLD = 8, FADE = 1.5, KEY = 'airpinchers.knobs';
const pulse = (ago) => (ago < 0.03 ? 1 : Math.exp(-(ago - 0.03) * 8)), r = (x, n = 4) => +x.toFixed(n), mod = (a, b) => ((a % b) + b) % b;

export function createMixer() {
  const M = { seen: new Map(), map: {} }, level = Object.fromEntries(BANDS.map((b) => [b, [0, -1e9]])); let beatAt = -1e9, period = 0, phase = 0, sure = 0, clocked = -1e9, taps = [], loud = 0, fed = -1e9;
  try { for (const [a, j] of Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}'))) if (JOBS.includes(j)) M.map[a] = j; } catch { /* start again */ }
  const tempo = (p, ago, t) => { if (p >= 0.24 && p <= 1.6 && ago >= 0 && ago < 8) { period = p; phase = t - ago; sure = 1; clocked = t; } };
  function hit(t) {
    if (t - beatAt < 0.12) return; beatAt = t; if (t - clocked < 4) return;
    if (taps.length && t - taps[taps.length - 1] > 2.5) taps = []; taps = [...taps, t].slice(-9); const gaps = taps.slice(1).map((x, i) => x - taps[i]); if (gaps.length < 3) return;
    const mid = [...gaps].sort((a, b) => a - b)[gaps.length >> 1], good = gaps.filter((g) => Math.abs(g - mid) < 0.09 * mid); if (good.length / gaps.length <= 0.6) return;
    let p = good.reduce((a, b) => a + b, 0) / good.length; while (p < 0.33) p *= 2; while (p > 1) p /= 2; period = p; phase = t; sure = good.length / gaps.length;
  }
  M.page = (m, t) => {
    fed = t; for (const b of BANDS) if (typeof m[b] === 'number') level[b] = [Math.min(1, Math.max(0, m[b])), t]; if (m.beat) hit(t); if (m.tempo) tempo(m.tempo[0], m.tempo[1], t);
    if (m.control) { const [a, v] = m.control, job = M.map[a]; if (M.seen.has(a) || M.seen.size < 48) M.seen.set(a, [v, t]); if (BANDS.includes(job)) level[job] = [v, t]; else if (job === 'beat' && v > 0) hit(t); else if (job === 'tempo') tempo(60 / (60 + 120 * v), mod(t - phase, 60 / (60 + 120 * v)), t); }      // a knob on tempo runs from 60 to 180
  };
  M.assign = (a, job) => { if (JOBS.includes(job)) M.map[a] = job; else delete M.map[a]; try { localStorage.setItem(KEY, JSON.stringify(M.map)); } catch { /* private window */ } };
  M.features = (t) => {
    let v = {}; for (const b of BANDS) { const [x, at] = level[b], age = t - at - HOLD; v[b] = age < 0 ? x : x * Math.exp(-age / FADE); }
    const since = t - beatAt, ticking = period > 0 && (t - clocked < 4 || since < 4 * period), most = Math.max(v.bass, v.mid, v.treble); if (most < 0.01 && since > 2.5 && !ticking) { loud *= 0.97; return null; }
    let beat = since < 2 ? pulse(since) : 0; if (most < 0.05) { const ago = since < 1.6 ? since : ticking ? mod(t - phase, period) : 9; v = { bass: 0.75 * Math.exp(-ago * 6), mid: 0.22, treble: 0.12 }; if (ticking && since > 1.6) beat = pulse(ago); }
    loud += (Math.max(v.bass, v.mid) - loud) * 0.03; const o = { bass: r(v.bass), mid: r(v.mid), treble: r(v.treble), beat: r(beat, 3), flux: r(beat * 0.8), loud: r(loud), bright: r(v.treble / (v.bass + v.mid + v.treble + 1e-6)) }; if (ticking) o.tempo = [r(period), r(mod(t - phase, period)), r(sure, 2)]; return o;
  };
  M.status = (t) => ({ midi: t - fed < 2, bpm: period && t - Math.max(clocked, beatAt) < 4 ? r(60 / period, 1) : null, seen: [...M.seen].filter(([, [, at]]) => t - at < 600).sort(([a], [b]) => (a < b ? -1 : 1)).map(([a, [v, at]]) => [a, r(v, 3), t - at < 0.6, M.map[a] || '']) });
  return M;
}
