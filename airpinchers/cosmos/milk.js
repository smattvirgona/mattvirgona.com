// MilkDrop, used sparingly: a short list of presets (PICKS), run slowly in a worker at a modest size.
// It is never a flat picture on the sky. It is the light in the deep of the lake and the weather in
// the gas worlds and suns.
import * as THREE from 'three';

// chosen by eye from 48 candidates: dark, with light deep inside. See sheet.html
export const PICKS = [
  "martin - mandelbox explorer - wreck diver nz+ liquititty",
  "xtramartin (558)",
  "Halfbreak - Plasmic Lava",
  "martin - mandelbox explorer - wreck diver nz+ phranq",
  "amandio c - typhoon season - shf fab tetragrammaton structure, prime number resonance coriolis, wolfram fractal info xfer",
  "placebo heal drift backfire",
  "stahlregen & EoS + geiss + krash + pieturp + zylot - dandelion (vaque mix)_1",
];

export function createMilk({ w = 512, h = 512, picks = PICKS, tell = () => {} } = {}) {
  const tex = () => { const t = new THREE.Texture(); t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t; };
  const a = tex(), b = tex(), M = { ready: false, on: false, name: '', ms: 0, frames: 0, mean: 0.15, gain: 1, U: { tMilk: { value: a }, tMilk0: { value: b }, uMilkMix: { value: 1 }, uMilk: { value: 0 } }, bitmap: null };
  let worker = null, newest = a, older = b, waiting = false, sent = 0, came = 0, gap = 90, clock = 0, drive = 0, i = -1, loaded = 0, pending = false, slow = 0;
  const osc = [64, 108, 690, 1560, 5200].map((f) => ({ f, ph: 0 }));
  function pcm(dt, bass, mid) {
    const L = new Float32Array(1024), R = new Float32Array(1024), amp = [0.05 + 0.42 * bass ** 1.3, 0.03 + 0.22 * bass, 0.03 + 0.18 * mid, 0.02 + 0.12 * mid, 0.015 + 0.06 * mid], T = Math.PI * 2;
    for (let k = 0; k < 1024; k++) { let s = 0; for (let q = 0; q < 5; q++) s += Math.sin(T * osc[q].f * k / 44100 + osc[q].ph) * amp[q]; const n = (Math.random() * 2 - 1) * (0.02 + 0.05 * mid); L[k] = s + n; R[k] = s - n * 0.6; }
    for (const o of osc) o.ph = (o.ph + T * o.f * dt) % T; return [L, R];
  }
  M.load = (n, blend = 7) => { if (!worker || !picks.length) return; i = ((n % picks.length) + picks.length) % picks.length; pending = true; worker.postMessage({ type: 'load', url: new URL(`../md2/presets/${encodeURIComponent(picks[i])}.milk`, import.meta.url).href, blend }); };
  M.next = (blend) => M.load(i + 1, blend);
  M.start = () => {
    if (worker || !navigator.gpu || typeof OffscreenCanvas === 'undefined') return false;
    try {
      const off = document.createElement('canvas').transferControlToOffscreen(); worker = new Worker(new URL('../md2worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: m }) => {
        if (m.type === 'ready') { M.ready = true; M.load(Math.floor(Math.random() * picks.length), 0); }
        else if (m.type === 'loaded') { pending = false; loaded = performance.now(); M.name = picks[i]; slow = 0; tell('milk', { name: M.name, ms: Math.round(m.ms) }); }
        else if (m.type === 'load_failed') { pending = false; M.failed = m.msg; tell('milk_failed', { name: picks[i], msg: m.msg }); picks = picks.filter((_, k) => k !== i); if (picks.length) M.load(i, 1); }
        else if (m.type === 'frame') {
          const t = older; if (t.image?.close) t.image.close(); if (t.image && (t.image.width !== m.bitmap.width)) t.dispose(); t.image = m.bitmap; t.needsUpdate = true; older = newest; newest = t; M.U.tMilk.value = newest; M.U.tMilk0.value = older; M.bitmap = m.bitmap;
          const now = performance.now(); gap = Math.min(300, Math.max(40, now - came)); came = now; waiting = false; if (m.mean) M.mean += (m.mean - M.mean) * 0.08; M.frames++; M.on = M.frames > 3; M.ms += (m.ms - M.ms) * 0.1;
          if (now - loaded > 4000 && M.ms > 60) { if (++slow > 40 && !pending) { tell('milk_slow', { name: M.name, ms: Math.round(M.ms) }); slow = 0; M.ms = 20; M.next(1.5); } } else slow = Math.max(0, slow - 1);
        } else if (m.type === 'error') { waiting = false; tell('milk_error', { msg: m.msg }); }
      };
      worker.postMessage({ type: 'init', canvas: off, w, h }, [off]);
    } catch (e) { tell('milk_error', { msg: String(e.message || e) }); return false; }
    return true;
  };
  M.stop = () => { worker?.terminate(); worker = null; M.on = M.ready = false; };
  // once a frame. speed: how fast it flows (1 = its own slow pace)
  M.step = (dt, { bass = 0, mid = 0, loud = 0 }, fps = 14, speed = 1) => {
    M.U.uMilk.value += ((M.on ? 1 : 0) - M.U.uMilk.value) * (1 - Math.exp(-dt * 0.6)); if (!M.ready) return;
    M.gain += (Math.min(2.8, Math.max(0.45, 0.15 / Math.max(0.02, M.mean))) - M.gain) * (1 - Math.exp(-dt * 0.8));      // dark ones are lifted, glaring ones held back
    const now = performance.now(); M.U.uMilkMix.value = Math.min(1, (now - came) / gap);
    drive += (Math.min(1, Math.max(0, (0.6 * loud + 0.4 * bass - 0.06) / 0.5)) - drive) * Math.min(1, dt / 5); clock += dt * 1000 * (0.12 + 0.3 * drive) * speed;
    if (!waiting && now - sent > 1000 / fps - 3) { const g = sent ? Math.min(0.25, (now - sent) / 1000) : 1 / fps, [L, R] = pcm(Math.min(0.1, dt * 2), bass, mid); sent = now; waiting = true; worker.postMessage({ type: 'frame', mean: true, now: clock, L, R, k: Math.min(1, (1.2 + 3.8 * drive) * g * speed) }, [L.buffer, R.buffer]); }
    if (waiting && now - sent > 1500) waiting = false;
    if (now - loaded > 270000 && !pending && loaded) M.next(9);
  };
  return M;
}
