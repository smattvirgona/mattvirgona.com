// The real room: what things can bump into (and which of them are soft), what hides things behind
// it, and how the light of the suns falls on your walls and furniture.
import * as THREE from 'three';
import { LIGHTS, NL } from './worlds.js?v=11';
import { FLUID } from './fluid.js?v=3';

const SOFT = /couch|bed|sofa|cushion|pillow|chair/;
export const NO = 6;
export function createRoom(parent, L, sea, { vol, fluid }) {
  const U = { uGw: { value: new THREE.Vector4(0, 0, 0, -1) }, ...L, ...fluid.U, uVol: { value: vol }, uSky: { value: 0.6 }, uO: { value: Array.from({ length: NO }, () => new THREE.Vector4()) }, uShell: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uShellC: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] }, uShow: { value: 0 }, uY: sea.U.uY, uMock: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `precision highp sampler3D; uniform sampler3D uVol; uniform vec4 uO[${NO}], uGw; uniform float uSky; ${FLUID} varying vec3 vW; uniform vec4 uShell[2]; uniform vec3 uShellC[2]; uniform float uShow, uY, uMock, uTime; ${LIGHTS}
      void main() { if (vW.y < uY + 0.045) discard; vec3 N = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(N, cameraPosition - vW) < 0.0) N = -N; vec3 c = uDeepC * exp(-(vW.y - uY) * 2.0) * 0.34 * (0.6 + 0.4 * sin(vW.x * 3.0 + vW.z * 2.3 + uTime * 0.35) * sin(vW.x * 1.7 - vW.z * 3.1 - uTime * 0.27));
        for (int i = 0; i < ${NL}; i++) { vec3 q = uLp[i].xyz - vW; float d = dot(q, q); float l = sqrt(d); vec3 D = q / l; vec3 k = uLc[i] * max(dot(N, D), 0.0) * 1.9 / (0.45 + d); if (k.r + k.g + k.b < 0.003) continue;
          if (uLs[i].w > 0.0) { vec3 X = normalize(cross(uLs[i].xyz, vec3(0.31, 0.9, 0.17))), Y = cross(uLs[i].xyz, X); float z = atan(dot(D, Y), dot(D, X)); k *= beam(i, -D) * mix(vec3(1.0), 0.45 + 0.75 * cos(z * 2.0 + uTime * 0.2 + vec3(0.0, 2.1, 4.2)), 0.45) * (0.5 + 1.0 * texture(uVol, D * 0.8 + uTime * 0.01).r); }      // a blade, with the colours of a prism along it
          else if (uLs[i].w < 0.0) k *= beam(i, -D);      // the sweep of a pulsar
          else { vec4 g = texture(uVol, D * 0.42 + vec3(0.0, uTime * 0.008, 0.0)); k *= 0.62 + 0.9 * pow(g.g, 3.0); }                 // sunlight as it falls through water
          if (i < 2) for (int j = 0; j < ${NO}; j++) { if (uO[j].w <= 0.0) break; vec3 o = uO[j].xyz - vW; float t = dot(o, D); if (t < 0.0 || t > l - uO[j].w - uLp[i].w) continue; k *= mix(0.06, 1.0, smoothstep(uO[j].w * 0.80, uO[j].w * 1.05 + uLp[i].w * t / l * 0.7, length(o - D * t))); }      // and planets throw their shadows on your walls
          c += k; }
        // space itself rippling: a fine net on every surface, dragged about as the wave goes through
        if (uGw.w > 0.0) { vec3 o = vW - uGw.xyz; float r = length(o), d = r - uGw.w * 0.62, e = exp(-d * d * 5.0) * exp(-uGw.w * 0.16); if (e > 0.01) { vec3 p = vW + o / r * sin(d * 16.0) * 0.055 * e; vec3 g = abs(fract(p / 0.16) - 0.5) * 0.16, f = fwidth(p) * 1.2 + 0.0012; vec3 on = 1.0 - smoothstep(vec3(0.0), f, g); on *= 1.0 - smoothstep(0.55, 0.95, abs(N)); c += vec3(0.55, 0.75, 1.0) * max(on.x, max(on.y, on.z)) * e * 1.5 + vec3(0.25, 0.4, 0.7) * e * 0.15; } }
        c += fluid(normalize(vW - cameraPosition)) * uSky * smoothstep(uY + 0.1, uY + 1.6, vW.y);
        for (int i = 0; i < 2; i++) { float d = distance(vW, uShell[i].xyz) - uShell[i].w; c += uShellC[i] * (exp(-d * d * 60.0) + 0.25 * exp(-max(-d, 0.0) * 1.6) * step(d, 0.0)); }      // the shell of a supernova, going over the walls
        c = 1.0 - exp(-c); if (uMock > 0.0) c = c * 0.7 + (vec3(0.20, 0.19, 0.18) * (0.35 + 0.65 * abs(N.y) * 0.5 + 0.3 * abs(N.x))) * uMock; gl_FragColor = vec4(c * uShow, uMock); }` });
  const group = new THREE.Group(); parent.add(group); const seen = new Map(), planes = new Map(); let dirty = false, count = 0;
  const Rm = { U, group, solid: null, known: false, floor: 0 };
  const add = (key, geo) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = 1; m.frustumCulled = false; group.add(m); return m; };
  const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][2] > p[2]) !== (poly[j][2] > p[2]) && p[0] < (poly[j][0] - poly[i][0]) * (p[2] - poly[i][2]) / (poly[j][2] - poly[i][2]) + poly[i][0]) c = !c; return c; };
  // boxes: { label, pts: [[x,y,z] × 8] } · flats: { label, up: bool, poly: [[x,y,z]…] }
  function solids(boxes, flats) {
    const out = { walls: [], boxes: [], top: 0 }, soft = flats.filter((f) => SOFT.test(f.label));
    for (const b of boxes) {
      let lo = 1e9, hi = -1e9; for (const p of b.pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } const base = b.pts.filter((p) => p[1] < lo + 0.02); if (base.length < 3 || hi - lo < 0.02) continue;
      // the longest edge gives its direction
      let u = [1, 0, 0], best = 0; for (let i = 0; i < base.length; i++) for (let j = i + 1; j < base.length; j++) { const d = [base[j][0] - base[i][0], 0, base[j][2] - base[i][2]], l = Math.hypot(d[0], d[2]); const others = base.filter((_, k) => k !== i && k !== j), n = [-d[2] / l, 0, d[0] / l], s = others.map((p) => (p[0] - base[i][0]) * n[0] + (p[2] - base[i][2]) * n[2]); if (l > best && (s.every((x) => x > -0.02) || s.every((x) => x < 0.02))) { best = l; u = [d[0] / l, 0, d[2] / l]; } }
      let a = 1e9, c = -1e9, e = 1e9, f = -1e9; for (const p of base) { const x = p[0] * u[0] + p[2] * u[2], z = -p[0] * u[2] + p[2] * u[0]; a = Math.min(a, x); c = Math.max(c, x); e = Math.min(e, z); f = Math.max(f, z); } const x = (a + c) / 2, z = (e + f) / 2, ctr = [x * u[0] - z * u[2], (lo + hi) / 2, x * u[2] + z * u[0]];
      // a couch is found as a seat (flat, labelled) inside a box that also takes in its back: the seat is what catches things
      const seat = soft.find((s) => { const m = s.poly.reduce((q, p) => [q[0] + p[0] / s.poly.length, 0, q[2] + p[2] / s.poly.length], [0, 0, 0]), X = m[0] * u[0] + m[2] * u[2], Z = -m[0] * u[2] + m[2] * u[0]; return X > a && X < c && Z > e && Z < f && s.poly[0][1] > lo && s.poly[0][1] < hi + 0.08; });
      if (seat) { hi = seat.poly[0][1]; ctr[1] = (lo + hi) / 2; }
      out.boxes.push({ c: ctr, h: [(c - a) / 2, (hi - lo) / 2, (f - e) / 2], u, label: seat ? seat.label : b.label, soft: !!seat || SOFT.test(b.label) });
    }
    let mid = [0, 0, 0], n = 0; const floor = flats.find((f) => f.label === 'floor'); if (floor) { for (const p of floor.poly) { mid = mid.map((x, i) => x + p[i]); n++; } mid = mid.map((x) => x / n); }
    for (const f of flats) {
      if (f.label === 'ceiling') out.top = f.poly[0][1];
      if (f.label !== 'wall') continue; const P = f.poly, lo = Math.min(...P.map((p) => p[1])), hi = Math.max(...P.map((p) => p[1])); let a = P[0], b = P[0], best = 0; for (const p of P) for (const q of P) { const l = Math.hypot(p[0] - q[0], p[2] - q[2]); if (l > best) { best = l; a = p; b = q; } } if (best < 0.1) continue; const u = [(b[0] - a[0]) / best, 0, (b[2] - a[2]) / best], c = [(a[0] + b[0]) / 2, (lo + hi) / 2, (a[2] + b[2]) / 2]; let nn = [-u[2], 0, u[0]]; if ((mid[0] - c[0]) * nn[0] + (mid[2] - c[2]) * nn[2] < 0) nn = nn.map((x) => -x); out.walls.push({ p: c, n: nn, u, w: best / 2, lo, hi });
    }
    Rm.solid = out; Rm.known = out.walls.length + out.boxes.length > 0; sea.U.uEdges.value = 0;
    if (floor) { Rm.floor = floor.poly[0][1]; const P = floor.poly; if (P.length <= 8) { P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1; let nx = -(q[2] - p[2]) / l, nz = (q[0] - p[0]) / l; if ((mid[0] - p[0]) * nx + (mid[2] - p[2]) * nz < 0) { nx = -nx; nz = -nz; } sea.U.uEdge.value[i].set(nx, nz, -(p[0] * nx + p[2] * nz), 0); }); sea.U.uEdges.value = P.length; } }
    return out;
  }
  Rm.solids = solids;
  const M = new THREE.Matrix4(), V = new THREE.Vector3();
  // called now and then: what the headset has found of the room
  Rm.look = (frame, ref) => {
    if (++count % (count < 900 ? 45 : 360) !== 1) return; const ms = frame.detectedMeshes, ps = frame.detectedPlanes;
    if (ms) { for (const [k, e] of seen) if (!ms.has(k)) { group.remove(e.mesh); e.mesh.geometry.dispose(); seen.delete(k); dirty = true; }
      for (const m of ms) { const pose = frame.getPose(m.meshSpace, ref); if (!pose) continue; let e = seen.get(m); const sig = m.vertices.length + ':' + m.vertices[0].toFixed(2) + ':' + m.vertices[m.vertices.length - 1].toFixed(2); if (!e || e.sig !== sig) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.vertices), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(m.indices), 1)); if (e) { group.remove(e.mesh); e.mesh.geometry.dispose(); } e = { mesh: add(m, g), sig, label: (m.semanticLabel || 'other').toLowerCase(), v: m.vertices }; e.mesh.matrixAutoUpdate = false; seen.set(m, e); dirty = true; } e.mesh.matrix.fromArray(pose.transform.matrix); e.mesh.matrixWorldNeedsUpdate = true; } }
    if (ps) { for (const k of planes.keys()) if (!ps.has(k)) { const e = planes.get(k); if (e.mesh) { group.remove(e.mesh); e.mesh.geometry.dispose(); } planes.delete(k); dirty = true; }
      for (const p of ps) { let e = planes.get(p); const pose = frame.getPose(p.planeSpace, ref); if (!pose) continue; const sig = p.polygon.map((q) => q.x.toFixed(1) + q.z.toFixed(1)).join() + pose.transform.position.x.toFixed(1) + pose.transform.position.z.toFixed(1); if (e && e.sig === sig) continue; M.fromArray(pose.transform.matrix); const poly = p.polygon.map((q) => V.set(q.x, q.y, q.z).applyMatrix4(M).toArray()); if (e?.mesh) { group.remove(e.mesh); e.mesh.geometry.dispose(); } e = { sig, label: (p.semanticLabel || '').toLowerCase(), poly }; if (e.label === 'wall' || e.label === 'ceiling') e.mesh = add(p, flat(poly)); planes.set(p, e); dirty = true; } }
    if (dirty) { dirty = false; solids([...seen.values()].filter((e) => e.v.length <= 72).map((e) => { const a = []; for (let i = 0; i < e.v.length; i += 3) a.push(V.set(e.v[i], e.v[i + 1], e.v[i + 2]).applyMatrix4(e.mesh.matrix).toArray()); return { label: e.label, pts: a }; }), [...planes.values()]); return true; }
    return false;
  };
  const flat = (P) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); const ix = []; for (let i = 1; i < P.length - 1; i++) ix.push(0, i, i + 1); g.setIndex(ix); return g; };
  Rm.forget = () => { for (const e of [...seen.values(), ...planes.values()]) if (e.mesh) { group.remove(e.mesh); e.mesh.geometry.dispose(); } seen.clear(); planes.clear(); Rm.solid = null; Rm.known = false; count = 0; sea.U.uEdges.value = 0; };
  // a saved scan, for trying the room on a computer (?mock)
  Rm.mock = async (url) => {
    const m = await (await fetch(url)).json(), up = -m.floorY || 1.17, tri = (a) => { const o = []; for (let i = 0; i < a.length; i += 3) o.push([a[i], a[i + 1] + up, a[i + 2]]); return o; }, boxes = [], flats = m.planes.map((p) => ({ label: p.label, poly: tri(p.poly) }));
    for (const e of m.meshes) if (e.verts === 8) { const pts = tri(e.pts); boxes.push({ label: e.label, pts }); const lo = Math.min(...pts.map((p) => p[1])), base = pts.filter((p) => p[1] < lo + 0.02), hi = Math.max(...pts.map((p) => p[1])); const c = base.reduce((a, p) => [a[0] + p[0] / base.length, 0, a[2] + p[2] / base.length], [0, 0, 0]); base.sort((a, b) => Math.atan2(a[2] - c[2], a[0] - c[0]) - Math.atan2(b[2] - c[2], b[0] - c[0])); add(null, flat(base.map((p) => [p[0], hi, p[2]]))); base.forEach((p, i) => { const q = base[(i + 1) % base.length]; add(null, flat([[p[0], lo, p[2]], [q[0], lo, q[2]], [q[0], hi, q[2]], [p[0], hi, p[2]]])); }); }
    for (const f of flats) if (f.label === 'wall' || f.label === 'ceiling') add(null, flat(f.poly)); U.uMock.value = 1; mat.blending = THREE.NormalBlending; mat.transparent = false; return solids(boxes, flats);
  };
  return Rm;
}
