// MilkDrop 2 Web in a worker, so heavy presets can never stall the VR frame.
// main → worker: init {canvas, w, h} · load {url, blend} · frame {now, L, R}
// worker → main: ready · loaded {url, ms} · load_failed {url, msg} · frame {bitmap, ms} · error {msg}

// Small stand-ins for the few page APIs the engine touches.
self.window = self;
self.devicePixelRatio = 1;
self.document = {
  baseURI: new URL('./', self.location.href).href,
  createElement: (tag) => (tag === 'canvas' ? new OffscreenCanvas(256, 64) : null),
  getElementById: () => null,
};

let md = null;
let canvas = null;
let busy = false;
let count = 0, mean = 0, tiny = null;      // how bright the picture is on average, looked at now and then

function post(msg, transfer) { self.postMessage(msg, transfer || []); }

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      canvas = m.canvas;
      Object.defineProperty(canvas, 'clientWidth', { value: m.w });
      Object.defineProperty(canvas, 'clientHeight', { value: m.h });
      const { create_milkdrop } = await import('./md2/milkdrop_embed.js');
      md = await create_milkdrop({
        canvas,
        on_error: (err) => post({ type: 'error', msg: String(err && err.message || err) }),
      });
      post({ type: 'ready' });
    } else if (m.type === 'load' && md) {
      const t0 = performance.now();
      try {
        await md.load_preset_url(m.url, { blend_seconds: m.blend || 0 });
        post({ type: 'loaded', url: m.url, ms: performance.now() - t0 });
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        post({ type: 'load_failed', url: m.url, msg: String(err && err.message || err).slice(0, 300) });
      }
    } else if (m.type === 'frame' && md && !busy) {
      busy = true;
      const t0 = performance.now();
      if (typeof m.k === 'number') self.MD_MOTION_SCALE = m.k;
      md.set_pcm(m.L, m.R);
      md.render(m.now);
      // ImageBitmaps ignore WebGL's flipY, so flip here once.
      const raw = canvas.transferToImageBitmap();
      const bitmap = await createImageBitmap(raw, { imageOrientation: 'flipY' });
      raw.close();
      if (m.mean && count++ % 12 === 0) {
        tiny ??= new OffscreenCanvas(12, 12).getContext('2d', { willReadFrequently: true });
        tiny.drawImage(bitmap, 0, 0, 12, 12);
        const d = tiny.getImageData(0, 0, 12, 12).data;
        let s = 0;
        for (let i = 0; i < d.length; i += 4) { const l = (d[i] * 0.33 + d[i + 1] * 0.45 + d[i + 2] * 0.22) / 255; s += l * l * 1.7 + l * 0.14; }
        mean = s / 144;
      }
      post({ type: 'frame', bitmap, mean, ms: performance.now() - t0 }, [bitmap]);
      busy = false;
    }
  } catch (err) {
    busy = false;
    post({ type: 'error', msg: String(err && err.message || err).slice(0, 300) });
  }
};
