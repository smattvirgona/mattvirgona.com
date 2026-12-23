// Atoms, molecules, cells. A pinch with one hand makes an atom; the longer it is held, the more arms it
// has (one to four). Arms that meet join. A molecule left alone closes up, a skin grows round it, and it is
// a cell: it looks for a world to live in. The shape of the molecule decides what kind of life it is.
// Rules only, like sim.js: no drawing here.
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], len = (a) => Math.hypot(a[0], a[1], a[2]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), unit = (a) => { const l = len(a); return l > 1e-9 ? mul(a, 1 / l) : [0, 1, 0]; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), BOND = 0.052, MAX = 44, CELLS = 8;
export const ATOM_R = 0.0125;

// a pair, a chain, something with branches, a ring, or a ring with a tail
export const kindOf = (atoms) => { const n = atoms.length, edges = atoms.reduce((s, a) => s + a.bonds.length, 0) / 2, most = Math.max(...atoms.map((a) => a.bonds.length)); return edges >= n && most >= 3 ? 'maybe' : edges >= n ? 'fold' : n === 2 ? 'twin' : most >= 3 ? 'lift' : 'echo'; };

export function createChem({ S, emit, any, worlds, wake }) {
  S.atoms = []; S.cells = []; const hands = { left: null, right: null }; let head = [0, 1.3, 0], groups = [];
  const C = { get groups() { return groups; } }, byId = (id) => S.atoms.find((a) => a.id === id);
  C.hands = (h, hs) => { head = h; hands.left = hs.left; hands.right = hs.right; };
  // ---- fingers ----
  C.grab = (side) => { const h = hands[side]; let best = null, bd = 0.045; for (const a of S.atoms) { const d = dist(a.p, h.pinchAt); if (d < bd) { bd = d; best = a; } } for (const c of S.cells) { const d = dist(c.p, h.pinchAt) - c.r; if (d < 0.03 && d < bd) { bd = d; best = c; } } if (!best) return false; best.held = side; best.idle = 0; emit('grab', { p: best.p, hue: 0.55 }); return true; };
  C.begin = (side) => { if (S.atoms.length >= MAX) { const o = S.atoms.find((a) => !a.held && !a.bonds.length) || S.atoms[0]; drop(o); } const a = { id: S.nextId++, p: hands[side].pinchAt.slice(), v: [0, 0, 0], val: 1, bonds: [], held: side, fresh: 1, age: 0, idle: 0, seed: Math.random() * 90 }; S.atoms.push(a); emit('atom', { p: a.p }); return a; };
  // the other hand pinched close by: what was going to be an atom becomes a cloud of gas between the two
  C.takeFresh = (side) => { const a = S.atoms.find((x) => x.held === side && x.fresh && x.age < 1.2 && !x.bonds.length); if (a) drop(a); return a; };
  C.release = (side, v) => { for (const x of [...S.atoms, ...S.cells]) if (x.held === side) { x.held = null; x.fresh = 0; x.idle = 0; x.v = mul(v, Math.min(1, 1.6 / (len(v) + 0.01))); } };
  const drop = (a) => { for (const id of a.bonds) { const b = byId(id); if (b) b.bonds = b.bonds.filter((x) => x !== a.id); } S.atoms = S.atoms.filter((x) => x !== a); };
  C.cell = (kind, p, v, n = 4, shape = null) => { if (S.cells.length >= CELLS) S.cells.shift(); const c = { id: S.nextId++, kind, p: p.slice(), v: v.slice(), r: 0.022 + 0.0045 * Math.min(8, n), n, age: 0, held: null, idle: 0, shy: 0, seed: Math.random() * 90, spin: Math.random() * 6, shape: shape || Array.from({ length: n }, (_, i) => ({ o: mul(unit(any()), 0.5), val: 1 + (i % 4), to: i ? [i - 1] : [] })) }; S.cells.push(c); return c; };
  C.scatter = (p, n, speed) => { for (let i = 0; i < n && S.atoms.length < MAX; i++) { const d = any(); S.atoms.push({ id: S.nextId++, p: add(p, d, 0.04), v: mul(d, speed * (0.5 + Math.random())), val: 1 + (Math.random() * 4 | 0), bonds: [], held: null, fresh: 0, age: 1, idle: 0, seed: Math.random() * 90 }); } };
  C.clear = () => { S.atoms = []; S.cells = []; };

  C.step = (dt) => {
    const A = S.atoms;
    for (const a of A) { a.age += dt; a.f = [0, 0, 0]; if (a.held && a.fresh) { const v = a.age < 0.75 ? 1 : a.age < 1.25 ? 2 : a.age < 1.75 ? 3 : 4; if (v !== a.val) { a.val = v; emit('arm', { p: a.p, n: v }); } } }
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j], d = sub(b.p, a.p), l = Math.max(1e-4, len(d)); if (l > 0.26) continue; const u = mul(d, 1 / l), joined = a.bonds.includes(b.id); let f = 0;
      if (joined) f = (l - BOND) * 85; else { const open = a.bonds.length < a.val && b.bonds.length < b.val && !(a.held && a.fresh) && !(b.held && b.fresh);
        if (open && l < BOND * 1.35) { a.bonds.push(b.id); b.bonds.push(a.id); a.idle = b.idle = 0; emit('bond', { p: add(a.p, d, 0.5) }); continue; }
        f = open ? 0.55 * (1 - l / 0.26) : 0; if (l < 0.088 && !open) f -= (0.088 - l) * 34; }
      a.f = add(a.f, u, f); b.f = add(b.f, u, -f);
    }
    for (const a of A) {
      for (const w of worlds()) { if (w.gone || w.sunk) continue; const d = sub(w.p, a.p), l = len(d); if (w.star === 3 && l < 1) { a.f = add(a.f, unit(d), 0.06 / (l * l + 0.02)); if (l < w.r * 1.3) a.gone = 1; } else if (l < w.r + 0.03) a.f = add(a.f, unit(d), -8 * (w.r + 0.03 - l) / 0.03); }
      const h = a.held && hands[a.held]; if (a.held && !h) a.held = null;
      if (h) { const was = a.p; a.p = add(a.p, sub(h.pinchAt, a.p), 1 - Math.exp(-dt * 28)); a.v = mul(sub(a.p, was), 1 / Math.max(dt, 1e-3)); }
      else { bat(a, ATOM_R * 0.9); a.v = mul(add(a.v, a.f, dt), Math.exp(-dt * (a.bonds.length ? 2.8 : 0.9))); const s = len(a.v); if (s > 2) a.v = mul(a.v, 2 / s); a.p = add(a.p, a.v, dt); keep(a, 0.02); }
    }
    for (const a of A) if (a.gone || (!a.held && !a.bonds.length && a.age > 150)) drop(a);
    // which belong together
    groups = []; const seen = new Set(); for (const a of S.atoms) { if (seen.has(a.id)) continue; const g = [], st = [a]; seen.add(a.id); while (st.length) { const x = st.pop(); g.push(x); for (const id of x.bonds) if (!seen.has(id)) { const y = byId(id); if (y) { seen.add(id); st.push(y); } } } if (g.length > 1) groups.push({ atoms: g, kind: kindOf(g), c: mul(g.reduce((s, x) => add(s, x.p), [0, 0, 0]), 1 / g.length) }); }
    for (const g of groups) {
      const held = g.atoms.some((x) => x.held), full = g.atoms.every((x) => x.bonds.length >= x.val); g.wait = full ? 1.2 : 4.5; for (const x of g.atoms) x.idle = held ? 0 : x.idle + dt; g.idle = Math.min(...g.atoms.map((x) => x.idle)); g.ripe = clamp(g.idle / g.wait, 0, 1);
      if (g.ripe < 1) continue; const R = Math.max(...g.atoms.map((x) => dist(x.p, g.c)), 0.02), ix = new Map(g.atoms.map((x, i) => [x.id, i])), v = mul(g.atoms.reduce((s, x) => add(s, x.v), [0, 0, 0]), 1 / g.atoms.length);
      C.cell(g.kind, g.c, v, g.atoms.length, g.atoms.slice(0, 12).map((x, i) => ({ o: mul(sub(x.p, g.c), 0.62 / R), val: x.val, to: x.bonds.map((id) => ix.get(id)).filter((q) => q < i) }))); S.atoms = S.atoms.filter((x) => !g.atoms.includes(x)); emit('cell', { p: g.c, kind: g.kind, n: g.atoms.length });
    }
    for (const c of S.cells) {
      c.age += dt; c.spin += dt * 0.35; c.shy = Math.max(0, c.shy - dt); const h = c.held && hands[c.held]; if (c.held && !h) c.held = null; let near = null, bd = 1.5;
      for (const w of worlds()) { if (w.gone || w.sunk || w.dying || w.clash || w.life || w.seedling || w.growing) continue; const d = dist(w.p, c.p) - w.r; if (w.star === 3) { if (d < 0.5) c.v = add(c.v, unit(sub(w.p, c.p)), 0.25 * dt / (d + 0.1)); if (d < 0.01) c.gone = 1; continue; } if (d < bd) { bd = d; near = w; } }
      if (h) { const was = c.p; c.p = add(c.p, sub(h.pinchAt, c.p), 1 - Math.exp(-dt * 24)); c.v = mul(sub(c.p, was), 1 / Math.max(dt, 1e-3)); }
      else { const e = 0.02 * dt; c.v = add(c.v, [Math.sin(c.age * 0.7 + c.seed) * e, Math.sin(c.age * 0.5 + c.seed * 2) * e, Math.cos(c.age * 0.6 + c.seed) * e]); if (near && !c.shy) { const u = unit(sub(near.p, c.p)), k = 0.5 + 0.5 * Math.sin(c.age * 3.1); c.v = add(c.v, u, dt * 0.28 * k); } bat(c, c.r * 0.85); c.v = mul(c.v, Math.exp(-dt * 1.1)); c.p = add(c.p, c.v, dt); keep(c, c.r); }
      if (near && !c.shy && bd < c.r * 0.7) { c.gone = 1; emit('join', { p: c.p, to: near.p, r: near.r, kind: c.kind, id: near.id }); wake(near, c.kind); }
    }
    S.cells = S.cells.filter((c) => !c.gone);
  };
  // any part of any finger can push it
  function bat(x, r) { for (const s of ['left', 'right']) { const h = hands[s]; if (!h || dist(h.p, x.p) > 0.24) continue; for (const q of h.solid || [{ p: h.p, r: 0.03, v: h.v }]) { const d = sub(x.p, q.p), l = len(d), deep = r + q.r - l; if (deep <= 0) continue; const o = l > 1e-4 ? mul(d, 1 / l) : [0, 1, 0]; x.p = add(x.p, o, deep * 0.6); const into = (q.v[0] - x.v[0]) * o[0] + (q.v[1] - x.v[1]) * o[1] + (q.v[2] - x.v[2]) * o[2]; if (into > 0) x.v = add(x.v, o, into * 0.9); } } }
  // stays about: out of faces, off the water, not too far away
  function keep(x, r) { const d = sub(x.p, head), l = len(d); if (l < 0.34 + r) { x.p = add(head, unit(d), 0.34 + r); } if (x.p[1] < 0.15) { x.p[1] = 0.15; x.v[1] = Math.abs(x.v[1]) * 0.4; } if (l > 1.7) x.v = add(x.v, unit(d), -0.02 * (l - 1.7)); }
  return C;
}
