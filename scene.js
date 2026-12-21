// The moving picture behind the name.
// Sandcraft's country in voxels (red sand, a dry creek, spinifex, ghost gums, two
// ranges each broken by a gap) with voxel towers standing either side of the gap,
// painted over MilkDrop-style: every frame starts from the last one, zoomed out a
// little, turned and warped, faded, and new paint goes on top (a ring round the
// name, a scope line across the sky, the pointer, and the glow of the towers).
// If WebGL or the library can't load, the page keeps its plain CSS background.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js";

// ---- Tweak the feel here ------------------------------------------------------
const LOOK = {
  decay: 0.958,       // how long paint lasts (closer to 1 = longer trails)
  ringPaint: 0.5,     // brightness of the ring painted round the name
  wavePaint: 0.35,    // brightness of the scope line across the sky
  pointerPaint: 0.5,  // brightness of the pointer's brush
  towerPaint: 0.14,   // how much of the towers' glow bleeds into the paint
  glaze: 0.16,        // how much paint shows over the land
  drift: 7,           // how far the camera sways side to side
  maxPixelRatio: 1.5, // lower this if the page is slow on big screens
};

const canvas = document.getElementById("scene");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch {
  renderer = null;
}
if (renderer) start();
else canvas.remove();

function start() {
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc4603c, 70, 190);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 420);

  scene.add(new THREE.HemisphereLight(0xb08ab8, 0x3a1a10, 0.75));
  const sun = new THREE.DirectionalLight(0xffc08a, 1.05);
  sun.position.set(-60, 45, 50);
  scene.add(sun);

  // ---- The land ----------------------------------------------------------------
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const creekX = (z) => 2.5 * Math.sin(z * 0.045) + 1.5 * Math.sin(z * 0.11);
  function ground(x, z) {
    let h = 1 + 2.2 * noise(x * 0.08, z * 0.08) + noise(x * 0.2, z * 0.2);
    // the near range, cut through where the creek runs (the Gap)
    const gap1 = 1 - 0.94 * Math.exp(-(((x - creekX(z)) / 6) ** 2));
    h += 30 * Math.exp(-((((z + 72) + 4 * Math.sin(x * 0.07)) / 7) ** 2)) * gap1 * (0.75 + 0.5 * noise(x * 0.15, 3));
    // the far range, lower, its gap off to one side
    const gap2 = 1 - 0.8 * Math.exp(-(((x - 12) / 9) ** 2));
    h += 22 * Math.exp(-(((z + 102) / 8) ** 2)) * gap2 * (0.65 + 0.6 * noise(x * 0.1, 9));
    const bed = Math.abs(x - creekX(z)) < 2.4 && z > -84;
    if (bed) h = Math.min(h, 0.6);
    return { h: Math.max(0.5, Math.round(h)), bed };
  }
  const pick = (list, x, z) => list[Math.floor(hash(x * 1.7, z * 2.3) * list.length)];
  const SAND = ["#b4553a", "#c0643f", "#a94e33", "#b85d3c", "#9c472f"];
  const BED = ["#d9c39a", "#cdb48a", "#e0cca6"];
  const ROCK = ["#8b4a2e", "#a35a36", "#7a3f2c", "#94523a", "#6e3a2e"];

  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0); // a box stands on its base
  const solid = new THREE.MeshLambertMaterial();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color();

  function instanced(list, material) {
    const mesh = new THREE.InstancedMesh(box, material, list.length);
    list.forEach((b, i) => {
      m4.compose(pos.set(b.x, b.y, b.z), q.identity(), scl.set(b.sx, b.sy, b.sz));
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, col.set(b.c));
    });
    return mesh;
  }

  const columns = [];
  const heightAt = (x, z) => ground(Math.round(x), Math.round(z)).h;
  for (let z = 46; z >= -120; ) {
    const step = z > -30 ? 1 : 2;
    const half = 45 + (46 - z) * 1.05;
    for (let x = -Math.round(half); x <= half; x += step) {
      const g = ground(x, z);
      const c = g.bed ? pick(BED, x, z) : g.h > 6 ? pick(ROCK, x, z) : pick(SAND, x, z);
      columns.push({ x, y: -4, z, sx: step, sy: g.h + 4, sz: step, c });
    }
    z -= step;
  }
  scene.add(instanced(columns, solid));

  // spinifex hummocks, ghost gums along the creek, and small loose voxels
  const bits = [];
  const cube = (x, y, z, s, c) => bits.push({ x, y, z, sx: s, sy: s, sz: s, c });
  for (let i = 0; i < 420; i++) {
    const x = (hash(i, 1) - 0.5) * 120, z = 40 - hash(i, 2) * 95;
    const g = ground(Math.round(x), Math.round(z));
    if (g.bed || g.h > 5) continue;
    const c = hash(i, 3) < 0.5 ? "#b8a94a" : "#9aa04a";
    for (let k = 0; k < 5; k++) cube(x + (hash(i, k + 4) - 0.5) * 1.2, g.h, z + (hash(i, k + 9) - 0.5) * 1.2, 0.45 + hash(i, k) * 0.2, c);
  }
  const GUMS = [[-7, -2], [6, -10], [-6, -19], [7, -27], [-8, -36], [5, 4]];
  GUMS.forEach(([dx, z], n) => {
    const x0 = creekX(z) + dx, base = heightAt(x0, z);
    const tall = 6 + Math.round(hash(n, 7) * 3);
    let x = x0, xz = z;
    for (let y = 0; y < tall; y++) {
      cube(x, base + y, xz, 0.7, "#ece6da");
      if (y > 2 && hash(n, y) < 0.3) x += hash(n, y + 30) < 0.5 ? 0.4 : -0.4;
    }
    for (let b = 0; b < 3; b++) {
      const ang = b * 2.1 + n, len = 3 + Math.round(hash(n, b + 40) * 2);
      let bx = x, by = base + tall - 2, bz = xz;
      for (let s = 0; s < len; s++) {
        bx += Math.cos(ang) * 0.6; bz += Math.sin(ang) * 0.6; by += 0.6;
        cube(bx, by, bz, 0.45, "#e2dccf");
      }
      for (let l = 0; l < 14; l++) {
        cube(bx + (hash(n * 9 + b, l) - 0.5) * 3, by + (hash(n * 7 + b, l + 1) - 0.3) * 1.8,
             bz + (hash(n * 5 + b, l + 2) - 0.5) * 3, 0.8, hash(l, b) < 0.5 ? "#7d9254" : "#93a35f");
      }
    }
  });
  scene.add(instanced(bits, solid));

  // ---- The towers ----------------------------------------------------------------
  // Stepped voxel towers: each storey a little narrower, a glowing band at its top,
  // a lit spire, and a ring of blocks turning round the crown.
  const GLOW = ["#40c9b5", "#c94f9b", "#ffd24a", "#d0582f"];
  const STONE = ["#d9a066", "#c98f58", "#e3b27a", "#b87d4b", "#8b5a3c"];
  const TOWERS = [
    { x: -23, z: -30, h: 34, w: 7 }, { x: -14, z: -44, h: 50, w: 6 }, { x: -34, z: -48, h: 26, w: 8 },
    { x: 20, z: -36, h: 42, w: 7 }, { x: 31, z: -26, h: 24, w: 6 }, { x: 12, z: -54, h: 56, w: 5 },
  ];
  const stone = [], glow = [], crowns = [];
  TOWERS.forEach((t, n) => {
    let y = heightAt(t.x, t.z), w = t.w;
    const top = y + t.h, hue = GLOW[n % GLOW.length];
    while (y < top - 2 && w >= 1.5) {
      const seg = 3 + Math.round(hash(n, y) * 4);
      stone.push({ x: t.x, y, z: t.z, sx: w, sy: seg, sz: w, c: pick(STONE, n, y) });
      // corner buttresses on the lower storeys
      if (w > 4) for (const [ox, oz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
        stone.push({ x: t.x + ox * w / 2, y, z: t.z + oz * w / 2, sx: 1.2, sy: seg + 0.5, sz: 1.2, c: "#8b5a3c" });
      glow.push({ x: t.x, y: y + seg - 0.45, z: t.z, sx: w + 0.3, sy: 0.35, sz: w + 0.3, c: hue });
      y += seg;
      w = Math.round((w * 0.8) * 2) / 2;
    }
    glow.push({ x: t.x, y, z: t.z, sx: 0.6, sy: 7, sz: 0.6, c: "#ffd24a" });
    const ring = new THREE.Group();
    ring.position.set(t.x, y + 3, t.z);
    ring.rotation.set(0.35 * (hash(n, 1) - 0.5), 0, 0.5 * (hash(n, 2) - 0.5));
    const blocks = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2, r = 3 + w;
      blocks.push({ x: Math.cos(a) * r, y: -0.4, z: Math.sin(a) * r, sx: 0.8, sy: 0.8, sz: 0.8, c: k % 2 ? hue : "#ffd24a" });
    }
    ring.add(instanced(blocks, glowMaterial()));
    ring.userData.speed = (hash(n, 5) < 0.5 ? -1 : 1) * (0.15 + hash(n, 6) * 0.25);
    crowns.push(ring);
    scene.add(ring);
  });
  scene.add(instanced(stone, solid));
  scene.add(instanced(glow, glowMaterial()));

  // Lit things are drawn four times too bright into a float target, so the paint
  // pass can tell them apart from the land (anything over 1.6) and bleed them.
  function glowMaterial() {
    const m = new THREE.MeshBasicMaterial({ fog: false });
    m.color.setScalar(4);
    return m;
  }

  // loose sandstone blocks drifting up past the towers
  const FLOATERS = 36;
  const floaters = new THREE.InstancedMesh(box, solid, FLOATERS);
  const fl = [];
  for (let i = 0; i < FLOATERS; i++) {
    const side = i % 2 ? 1 : -1;
    fl.push({ x: side * (10 + hash(i, 1) * 30), z: -20 - hash(i, 2) * 40, y0: hash(i, 3) * 70, s: 0.6 + hash(i, 4) * 1.3, v: 0.6 + hash(i, 5), spin: hash(i, 6) * 2 - 1 });
    floaters.setColorAt(i, col.set(pick(STONE, i, 3)));
  }
  scene.add(floaters);

  // ---- The paint ------------------------------------------------------------------
  const quadScene = new THREE.Scene();
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quadScene.add(quad);
  const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const target = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  let rtScene = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  let paintA = target(2, 2), paintB = target(2, 2);

  const PAL = `
    vec3 pal(float x) {           // sand, terracotta, magenta, turquoise, sun
      x = fract(x) * 5.0;
      vec3 c0 = vec3(.91,.79,.58), c1 = vec3(.82,.35,.18), c2 = vec3(.79,.31,.61), c3 = vec3(.25,.79,.71), c4 = vec3(1.,.82,.29);
      if (x < 1.) return mix(c0, c1, x);
      if (x < 2.) return mix(c1, c2, x - 1.);
      if (x < 3.) return mix(c2, c3, x - 2.);
      if (x < 4.) return mix(c3, c4, x - 3.);
      return mix(c4, c0, x - 4.);
    }`;

  const paint = new THREE.ShaderMaterial({
    vertexShader: VERT,
    uniforms: {
      prev: { value: null }, scene: { value: null }, t: { value: 0 }, aspect: { value: 1 },
      mouse: { value: new THREE.Vector2(-1, -1) }, mouseOn: { value: 0 }, centre: { value: new THREE.Vector2(0.5, 0.55) },
      decay: { value: LOOK.decay }, ringPaint: { value: LOOK.ringPaint }, wavePaint: { value: LOOK.wavePaint },
      pointerPaint: { value: LOOK.pointerPaint }, towerPaint: { value: LOOK.towerPaint },
    },
    fragmentShader: `
      uniform sampler2D prev, scene; uniform float t, aspect, mouseOn, decay, ringPaint, wavePaint, pointerPaint, towerPaint;
      uniform vec2 mouse, centre; varying vec2 vUv;
      ${PAL}
      vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }
      void main() {
        vec2 p = vUv - centre; p.x *= aspect;
        float r = length(p), a = atan(p.y, p.x);
        // where this pixel's paint was last frame: a touch nearer the middle (so paint
        // flows outward), turned, and rippled
        vec2 q = turn(p, 0.0025 + 0.004 * sin(t * 0.11));
        q *= 0.988 + 0.006 * sin(r * 9.0 - t * 0.6);
        q += 0.0025 * vec2(sin(q.y * 11.0 + t * 0.8), cos(q.x * 9.0 - t * 0.7));
        q.x /= aspect;
        vec3 c = texture2D(prev, q + centre).rgb * decay;

        // the ring round the name, wide to fit it, wobbling
        float rr = length(vec2(p.x * 0.42, p.y));
        float ring = 0.17 + 0.025 * sin(a * 5.0 + t * 0.9) + 0.018 * sin(a * 3.0 - t * 1.3) + 0.02 * sin(t * 0.37);
        c += smoothstep(0.0045, 0.0, abs(rr - ring)) * pal(t * 0.05 + a / 6.2832) * ringPaint;

        // a scope line across the sky, like a song's waveform
        float x = vUv.x;
        float wy = 0.82 + 0.035 * sin(x * 17.0 + t * 2.1) * sin(x * 4.0 - t * 0.6) + 0.018 * sin(x * 41.0 - t * 3.3) * sin(t * 0.5);
        c += smoothstep(0.003, 0.0, abs(vUv.y - wy)) * pal(t * 0.05 + 0.4 + x * 0.3) * wavePaint;

        // the pointer is a brush
        vec2 m = vUv - mouse; m.x *= aspect;
        c += mouseOn * smoothstep(0.018, 0.0, length(m)) * pal(t * 0.08 + 0.6) * pointerPaint;

        // the towers' lights bleed into the paint
        vec3 s = texture2D(scene, vUv).rgb;
        float lit = step(1.6, max(s.r, max(s.g, s.b)));
        c += lit * pow(clamp(s / 4.0, 0.0, 1.0), vec3(0.4545)) * towerPaint;

        gl_FragColor = vec4(min(c, vec3(1.4)), 1.0);
      }`,
  });

  const show = new THREE.ShaderMaterial({
    vertexShader: VERT,
    uniforms: { paint: { value: null }, scene: { value: null }, glaze: { value: LOOK.glaze }, centre: paint.uniforms.centre },
    fragmentShader: `
      uniform sampler2D paint, scene; uniform float glaze; uniform vec2 centre; varying vec2 vUv;
      void main() {
        float y = vUv.y;
        vec3 sky = y > 0.72 ? mix(vec3(.33,.12,.22), vec3(.08,.05,.13), (y - .72) / .28)
                            : mix(vec3(.80,.38,.21), vec3(.33,.12,.22), smoothstep(.38, .72, y));
        vec3 f = texture2D(paint, vUv).rgb;
        vec4 s = texture2D(scene, vUv);
        vec3 land = s.rgb;
        if (max(land.r, max(land.g, land.b)) > 1.6) land /= 4.0;
        land = pow(clamp(land, 0.0, 1.0), vec3(0.4545));

        vec3 c = sky + f - sky * f * 0.6;   // paint laid over the sky
        c = mix(c, land, s.a);
        c += f * glaze * s.a;               // a glaze of paint over the land
        // a soft shade behind the name so it reads, and a vignette
        vec2 n = vUv - centre; n.x *= 0.45;
        c *= 1.0 - 0.32 * exp(-dot(n, n) / 0.02);
        vec2 v = vUv - 0.5;
        c *= 1.0 - dot(v, v) * 0.9;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });

  // ---- Size, pointer, loop --------------------------------------------------------
  function resize() {
    const w = innerWidth, h = innerHeight, aspect = w / h;
    renderer.setPixelRatio(Math.min(devicePixelRatio, LOOK.maxPixelRatio));
    renderer.setSize(w, h, false);
    const W = renderer.domElement.width, H = renderer.domElement.height;
    rtScene.setSize(W, H);
    paintA.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
    paintB.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 62 : 50;   // phones in portrait see more of the towers
    camera.updateProjectionMatrix();
    paint.uniforms.aspect.value = aspect;
  }
  addEventListener("resize", resize);
  resize();

  const pointer = { x: 0, y: 0, on: 0 };
  if (!reduceMotion) {
    addEventListener("pointermove", (e) => {
      pointer.x = e.clientX / innerWidth;
      pointer.y = 1 - e.clientY / innerHeight;
      pointer.on = 1;
    });
    document.addEventListener("pointerleave", () => (pointer.on = 0));
  }
  let camX = 0, camY = 0;

  function frame(t) {
    const portrait = camera.aspect < 1;
    // the camera sways slowly and leans a little toward the pointer
    const sway = reduceMotion ? 0 : Math.sin(t * 0.04) * LOOK.drift;
    camX += ((pointer.x - 0.5) * 6 - camX) * 0.03;
    camY += ((pointer.y - 0.5) * 3 - camY) * 0.03;
    camera.position.set(sway + camX, 13 + camY + (portrait ? 6 : 0), portrait ? 62 : 46);
    camera.lookAt(sway * 0.4, 12, -40);

    crowns.forEach((r) => (r.rotation.y = t * r.userData.speed));
    fl.forEach((f, i) => {
      const y = ((f.y0 + t * f.v) % 70) - 4;
      m4.compose(pos.set(f.x, y, f.z), q.setFromEuler(new THREE.Euler(t * f.spin, t * f.spin * 0.7, 0)), scl.setScalar(f.s));
      floaters.setMatrixAt(i, m4);
    });
    floaters.instanceMatrix.needsUpdate = true;

    renderer.setRenderTarget(rtScene);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);

    paint.uniforms.prev.value = paintA.texture;
    paint.uniforms.scene.value = rtScene.texture;
    paint.uniforms.t.value = t;
    paint.uniforms.mouse.value.set(pointer.x, pointer.y);
    paint.uniforms.mouseOn.value = pointer.on;
    quad.material = paint;
    renderer.setRenderTarget(paintB);
    renderer.render(quadScene, flat);
    [paintA, paintB] = [paintB, paintA];

    show.uniforms.paint.value = paintA.texture;
    show.uniforms.scene.value = rtScene.texture;
    quad.material = show;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, flat);
  }

  if (reduceMotion) {
    // paint a still: run the paint for a few seconds' worth, then stop
    for (let i = 0; i < 200; i++) frame(i / 60);
    canvas.classList.add("on");
    addEventListener("resize", () => { for (let i = 0; i < 200; i++) frame(i / 60); });
  } else {
    const t0 = performance.now();
    renderer.setAnimationLoop(() => frame((performance.now() - t0) / 1000));
    canvas.classList.add("on");
  }
}
