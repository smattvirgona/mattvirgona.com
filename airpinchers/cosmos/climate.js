// What a sun does to its planets. How far away one goes round decides how warm it gets; warmth, water, air and size
// decide what kind of world it is. Nothing is fixed: move it, wet it, give it air, and it becomes something else.
// Rules only, like sim.js: no drawing here.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const SMALL = 0.030;      // a world smaller than this cannot keep its air

// the band round a sun where water neither boils nor freezes, in metres from its middle. A bigger sun pushes it outward
export const band = (r) => ({ near: 0.30 + 1.65 * r, far: 0.48 + 2.8 * r });
// a black hole has an edge, and pulls at nothing beyond it (metres from its middle)
export const edge = (r) => 0.28 + 3.5 * r;
export const REACH = 0.55;       // how far beyond the band a sun is still felt
// how warm a world becomes at a distance d, on the scale worlds are drawn with: 1 is lava, 0 is mild, -1 is hard ice
export function heatAt(d, r) {
  const b = band(r), line = (x, x0, x1, y0, y1) => y0 + (y1 - y0) * clamp((x - x0) / (x1 - x0), 0, 1);
  return d < b.near ? line(d, b.near - 0.20, b.near, 1, 0.42) : d < b.far ? line(d, b.near, b.far, 0.42, -0.10) : line(d, b.far, b.far + 0.40, -0.10, -0.85);
}
export const zone = (d, r) => { const b = band(r); return d < b.near ? 'hot' : d > b.far ? 'cold' : 'band'; };

// how much of it is one thick storm: hot, with water that has all gone up into the air
export const stormy = (w) => (w.star || w.raw || w.form !== undefined ? 0 : smooth(0.40, 0.55, w.warm) * (1 - smooth(0.86, 0.98, w.warm)) * smooth(0.35, 0.65, w.air) * smooth(0.12, 0.30, w.wet));
export const KINDS = { gas: 'Gas giant', stone: 'Asteroid', lava: 'Lava world', storm: 'Storm world', ice: 'Ice world', desert: 'Desert world', ocean: 'Ocean world', land: 'Land and sea' };
export function kindOf(w, gas) {
  if (gas) return 'gas'; if (w.lump) return 'stone'; if (stormy(w) > 0.5) return 'storm'; if (w.warm > 0.62 || w.molten > 0.55) return 'lava'; if (w.wet < 0.22 || w.air < 0.10) return w.warm < -0.30 && w.wet > 0.12 ? 'ice' : 'desert';
  return w.warm < -0.24 ? 'ice' : w.wet > 0.74 ? 'ocean' : 'land';
}

export function createClimate({ S, emit, inHand, isGas }) {
  const C = {};
  // the sun that matters most to something at p
  C.sun = (p, but = null) => { let best = null, bd = 9; for (const o of S.guests.length ? S.worlds.concat(S.guests) : S.worlds) { if (o === but || o.star !== 1 || o.dying || o.voyage || o.gone || o.sunk || (o.lit ?? 1) < 0.3) continue; const d = dist(o.p, p), x = d - band(o.r).far; if (x < REACH && x < bd) { bd = x; best = { o, d }; } } return best; };
  C.step = (w, dt) => {
    if (w.star || w.raw || w.form !== undefined || w.clash || w.dying || w.sunk || w.flat || w.voyage || (w.twin && !w.lead)) { w.sunny = 0; return; }
    const s = C.sun(w.p), held = inHand(w); w.sunny = s ? 1 : 0;
    // a hand at work on it counts for more than a sun
    if (!w.touchT && !w.cooking && !(held && w.p[1] < w.r)) {
      if (s) { w.hadSun = 1; w.settle = 0; w.warm += (heatAt(s.d, s.o.r) - w.warm) * (1 - Math.exp(-dt / (held ? 2.2 : 11))); }
      else if (w.hadSun && !held) w.warm += (-0.5 - w.warm) * (1 - Math.exp(-dt / 45));      // its sun is gone: it slowly freezes
    }
    if (isGas(w)) return;
    // hot: the sea goes up into the sky, and from there it is slowly lost. Too small: the air goes first, and then the water
    if (w.warm > 0.5) { if (w.wet > 0.25) w.air += (0.95 - w.air) * (1 - Math.exp(-dt / 14)); w.wet = Math.max(0, w.wet - dt * 0.006 * w.warm); }
    if (w.r < SMALL) { w.air += (0.10 - w.air) * (1 - Math.exp(-dt / 30)); if (w.warm > -0.2 && w.wet > 0.14) w.wet += (0.14 - w.wet) * (1 - Math.exp(-dt / 60)); }
    if (w.warm > 0.8 && w.wet < 0.12) w.air += (0.05 - w.air) * (1 - Math.exp(-dt / 40));
    if (held && s && (w.vent = (w.vent || 0) - dt) <= 0) { w.vent = 0.05; const T = heatAt(s.d, s.o.r); if (T > 0.45 && w.wet > 0.1) emit('steam', { p: w.p, r: w.r, from: s.o.p }); else if (T < -0.15) emit('frost', { p: w.p, r: w.r }); }
  };
  // ice that falls on a world becomes its water
  C.rain = (w, c) => { if (!(c.ice > 0.5) || w.star || isGas(w)) return; w.wet = Math.min(1, w.wet + 0.09 + c.r * 5); w.rained = 1; if (w.r >= SMALL) w.air = Math.min(1, w.air + 0.02); emit('steam', { p: c.p, r: 0.004, from: null, n: 12 }); };
  return C;
}
