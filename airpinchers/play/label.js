// A name in the air, beside something a finger is near. One or two short lines, always turned to the eye.
import * as THREE from 'three';

export function createLabel(parent, { size = 0.20, order = 40 } = {}) {
  const W = 640, H = 176, cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); let said = null, a = 0, want = 0; const at = new THREE.Vector3();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size * H / W), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: tex }, a: { value: 0 } },
    vertexShader: 'varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 q; uniform sampler2D t; uniform float a; void main() { vec4 c = texture2D(t, q); gl_FragColor = vec4(c.rgb, c.a) * a; }' }));
  mesh.renderOrder = order; mesh.visible = false; parent.add(mesh);
  function write(title, line) {
    const key = `${title}|${line}`; if (key === said) return; said = key; g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; const fit = (t, px, weight) => { do { g.font = `${weight} ${px}px system-ui, "Segoe UI", sans-serif`; px -= 2; } while (g.measureText(t).width > W - 48 && px > 18); };
    fit(title, 62, 600); let w = g.measureText(title).width; if (line) { fit(line, 36, 400); w = Math.max(w, g.measureText(line).width); } const x = (W - w) / 2 - 26, y = line ? 10 : 34, h = line ? H - 20 : H - 68;
    g.fillStyle = 'rgba(6, 8, 16, 0.72)'; g.beginPath(); g.roundRect(x, y, w + 52, h, 30); g.fill(); fit(title, 62, 600); g.fillStyle = '#fff3df'; g.fillText(title, W / 2, line ? 60 : H / 2 + 3); if (line) { fit(line, 36, 400); g.fillStyle = '#d6cdc2'; g.fillText(line, W / 2, 124); } tex.needsUpdate = true;
  }
  return { mesh, get text() { return want ? said : null; },
    say(title, line, p) { write(title, line || ''); at.set(p[0], p[1], p[2]); if (a < 0.05) mesh.position.copy(at); want = 1; },
    // head: a THREE.Vector3 in the room. Not asked for this frame: it fades
    step(dt, head) { a += (want - a) * (1 - Math.exp(-dt * (want ? 14 : 7))); want = 0; mesh.visible = a > 0.02; if (!mesh.visible) return; mesh.position.lerp(at, 1 - Math.exp(-dt * 16)); mesh.lookAt(head); mesh.material.uniforms.a.value = a; } };
}
