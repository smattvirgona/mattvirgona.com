// A few words in the air. They gather out of dust, and when they have been said they go back to dust, which drifts off
// and falls round whatever is near. No box behind them: only a soft shade, so that they can be read against a bright room.
import * as THREE from 'three';

// steady: words that change all the time, like a clock, are simply rewritten. quick: they follow a finger, and do not wait.
// All others take their time: once they are there they stay until they can be read, there is a breath before the next, and
// what was overtaken meanwhile is left out. began(tag): these words have come up. dust(p, v, colour, seconds): a grain set loose
export function createWords(parent, { size = 0.20, order = 40, steady = false, quick = false, dust = null, began = null } = {}) {
  const W = 768, H = 288, wide = size * 1.2, high = wide * H / W, cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d', { willReadFrequently: true }), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; let said = null, k = 0, want = 0, going = false, hurry = false, pts = []; const at = new THREE.Vector3(), P = new THREE.Vector3();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: tex }, uK: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // each grain has its own moment to come and to go; on its way it is smaller, and off its place
    fragmentShader: `varying vec2 q; uniform sampler2D t; uniform float uK, uT; float h1(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float sm(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() { if (uK > 0.995) { gl_FragColor = texture2D(t, q); return; } vec2 G = vec2(256.0, 96.0), c = floor(q * G); float h = h1(c + 3.7), n = sm(q * vec2(7.0, 3.0) + 11.0), p = clamp((uK * 1.55 - 0.30 * h - 0.25 * n) / 1.0, 0.0, 1.0), a = 1.0 - p; vec2 way = vec2(sm(q * 5.0 + uT * 0.3) - 0.45, 0.35 + 0.65 * h) * vec2(0.10, 0.30) * a * a;
        vec4 s = texture2D(t, clamp(q - way, 0.0, 1.0)); float r = mix(0.10, 0.80, p), grain = smoothstep(r, r - 0.22, length(fract(q * G) - 0.5)); gl_FragColor = s * mix(grain, 1.0, smoothstep(0.80, 1.0, p)) * smoothstep(0.0, 0.35, p); }` }));
  mesh.renderOrder = order; mesh.visible = false; parent.add(mesh);
  function write(title, line, key) {
    said = key; g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; const mid = W / 2, SERIF = '"Iowan Old Style", "Palatino Linotype", "Noto Serif", Georgia, serif', SANS = 'system-ui, Roboto, sans-serif';
    const font = (t, px, style, face, gap, min) => { do { g.font = `${style} ${px}px ${face}`; g.letterSpacing = `${(px * gap).toFixed(1)}px`; px -= 2; } while (g.measureText(t).width > W - 70 && px > min); return g.measureText(t).width; };
    // twice: first the shade, wide and soft, then the letters
    const put = (t, y, fill) => { g.save(); g.shadowColor = 'rgba(3, 4, 12, 0.95)'; g.fillStyle = 'rgba(3, 4, 12, 0.55)'; for (const b of [34, 16, 7]) { g.shadowBlur = b; g.fillText(t, mid, y); } g.restore(); g.fillStyle = fill; g.fillText(t, mid, y); };
    const y0 = line ? 112 : 144, w = font(title, 66, '400', SERIF, 0.035, 24), warm = g.createLinearGradient(mid - w / 2, 0, mid + w / 2, 0); warm.addColorStop(0, '#f6cf9d'); warm.addColorStop(0.5, '#fff8ea'); warm.addColorStop(1, '#f6cf9d'); put(title, y0, warm);
    if (line) {
      const half = Math.min(150, w * 0.42 + 24), fade = g.createLinearGradient(mid - half, 0, mid + half, 0); fade.addColorStop(0, 'rgba(246, 207, 157, 0)'); fade.addColorStop(0.42, 'rgba(246, 207, 157, 0.75)'); fade.addColorStop(0.47, 'rgba(246, 207, 157, 0)'); fade.addColorStop(0.53, 'rgba(246, 207, 157, 0)'); fade.addColorStop(0.58, 'rgba(246, 207, 157, 0.75)'); fade.addColorStop(1, 'rgba(246, 207, 157, 0)'); g.fillStyle = fade; g.fillRect(mid - half, 156, half * 2, 2); g.fillStyle = '#ffe9c6'; g.beginPath(); g.arc(mid, 157, 3.4, 0, 7); g.fill();
      font(line, 34, '400', SANS, 0.03, 18); put(line, 192, '#ece4d8');
    }
    tex.needsUpdate = true; pts = []; if (!dust) return; const d = g.getImageData(0, 0, W, H).data; for (let i = 0; i < 9000 && pts.length < 170; i++) { const x = (Math.random() * W) | 0, y = 60 + ((Math.random() * 160) | 0), j = (y * W + x) * 4; if (d[j] > 170 && d[j + 3] > 200) pts.push([(x / W - 0.5) * wide, (0.5 - y / H) * high]); }
  }
  // the letters let go: grains leave from where they stood
  function loose() { if (!dust || going || !pts.length) return; going = true; mesh.updateMatrix(); for (const [x, y] of pts) { P.set(x, y, 0).applyMatrix4(mesh.matrix); dust([P.x, P.y, P.z], [(Math.random() - 0.5) * 0.035, 0.012 + Math.random() * 0.035, (Math.random() - 0.5) * 0.035], 1.4 + Math.random() * 2.2); } }
  let ask = null, stay = false, read = 0, shown = 0, gap = 0, spent = null, away = 0, who = ''; const slow = !steady && !quick, id = (tag) => tag.slice(tag.indexOf(':'));
  function turn(dt) {
    const a = ask; ask = null; if (a && id(a.tag) === who) at.set(...a.p);
    if (stay) { if (k > 0.9) shown += dt; if (shown > read + (a && a.key !== said ? 0 : a ? 2.5 : 0.4)) { stay = false; spent = said; away = 0; gap = 0.7; loose(); } return; }
    if (k > 0.02) return; gap -= dt; if (!a || a.key !== spent) { away += dt; if (away > 1.5 || a) spent = null; } if (!a || gap > 0 || a.key === spent) return;
    write(a.title, a.line, a.key); who = id(a.tag); at.set(...a.p); mesh.position.copy(at); stay = true; going = false; shown = 0; read = 1.6 + 0.055 * a.key.length; began?.(a.tag);
  }
  return { mesh, get text() { return stay || want ? said : null; }, get seen() { return k; },
    say(title, line, p, tag = '') { if (slow) { ask = { title, line: line || '', key: `${title}|${line || ''}`, p: p.slice(), tag }; return; } const key = `${title}|${line || ''}`; if (key !== said) { if (steady || k < 0.05) write(title, line || '', key); else { if (k > 0.4) loose(); hurry = true; at.set(...p); return; } } at.set(p[0], p[1], p[2]); if (k < 0.05) mesh.position.copy(at); want = 1; going = false; hurry = false; },      // other words have to go before new ones come
    // head: a THREE.Vector3 in the room. Not asked for this frame: it goes
    step(dt, head) { if (slow) { turn(dt); want = stay ? 1 : 0; } else if (!want && k > 0.6) loose(); k = want ? Math.min(1, k + dt / (steady ? 0.25 : quick ? 0.5 : 1.1)) : Math.max(0, k - dt / (steady ? 0.4 : hurry ? 0.5 : 1.3)); want = 0; mesh.visible = k > 0.02; if (!mesh.visible) return; mesh.position.lerp(at, 1 - Math.exp(-dt * 16)); mesh.lookAt(head); if (!steady) mesh.scale.setScalar(Math.min(3, Math.max(1, mesh.position.distanceTo(P.copy(head).sub(parent.position)) / 0.65))); mesh.material.uniforms.uK.value = k; mesh.material.uniforms.uT.value += dt; } };
}
