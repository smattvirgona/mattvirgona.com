// What life needs, and what it does. How many atoms its molecule had decides which of four it is: the small ones are
// quick to make, live almost anywhere and get a world ready; the great ones take long, ask for more, and give more.
// Life has no strange powers of its own. It only gets one by going through a wormhole (odd.js). Rules only, no drawing here.
import { kindOf, SMALL } from './climate.js?v=3';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// from: atoms. most: lights on one world. sec: seconds of sun for each new light
export const LIVES = [null,
  { name: 'Small life', from: 2, most: 3, sec: 11, does: 'It needs little, and slowly makes air' },
  { name: 'Green life', from: 4, most: 5, sec: 22, does: 'With air and water, it turns the land green' },
  { name: 'Bright life', from: 7, most: 7, sec: 30, does: 'Left in peace, it lights up the night' },
  { name: 'Great life', from: 12, most: 9, sec: 36, does: 'It outlives impacts, and seeds other worlds' }];
export const sortOf = (n) => (n >= 12 ? 4 : n >= 7 ? 3 : n >= 4 ? 2 : 1);
// ordinary life is called after how great it is; the strange kinds are what a wormhole can make of it
export const plain = (n) => [null, 'small', 'green', 'bright', 'great'][sortOf(n)], ODD = { twin: 1, echo: 1, maybe: 1, lift: 1, fold: 1 };
// the greatest life each kind of world can carry
export const BEARS = { stone: 0, lava: 0, storm: 1, desert: 1, ice: 1, gas: 2, ocean: 4, land: 4 };
const PEACE = 30, SEED = 40;      // seconds left alone on its path before bright life begins · between two seeds

export function createLife({ S, emit, inHand, isGas, room4, cell }) {
  const L = {}; L.kind = (w) => kindOf(w, isGas(w)); L.bears = (w) => (w.star ? 0 : BEARS[L.kind(w)]);
  L.sort = (w) => sortOf(w.links || 4);
  L.room = (w) => { const s = L.sort(w); return clamp(room4(w.r) + Math.max(0, s - 2), 1, LIVES[s].most); };
  // a world big enough stays warm inside: under its ice, or deep in its gas, small life goes on without any sun
  L.deep = (w) => !w.sunny && L.sort(w) === 1 && w.r >= SMALL && (isGas(w) || w.wet > 0.22) && w.warm < 0.5;
  // what it is waiting for, in words, or nothing when it can grow
  L.needs = (w) => {
    const s = L.sort(w), k = L.kind(w); if (k === 'stone') return 'It needs a bigger world'; if (k === 'lava') return 'It waits for the ground to cool'; if (L.deep(w)) return null; if (!w.sunny) return 'It waits for a sun'; if (s > BEARS[k]) return k === 'storm' ? 'It waits for the storm to end' : k === 'ice' ? 'It waits for a warmer path' : k === 'gas' ? 'It needs firm ground' : w.wet < 0.22 ? 'It waits for water' : 'It waits for air';
    return s > 2 && (w.peace || 0) < PEACE ? 'Leave it on its path for a while' : null;
  };
  L.step = (w, dt) => {
    const s = L.sort(w), I = LIVES[s], deep = L.deep(w); w.peace = inHand(w) || !w.hub || w.hub.dead ? 0 : (w.peace || 0) + dt; w.rained = Math.max(0, (w.rained || 0) - dt / 18); w.need = L.needs(w);
    const can = !w.need, was = Math.floor(w.grown || 0), top = (deep ? Math.min(2, L.room(w)) : L.room(w)) - 1; w.sunlit = can ? 1 : 0;
    if (can) { if ((w.grown || 0) < top) w.grown = Math.min(top, (w.grown || 0) + dt / (deep ? 60 : I.sec)); else if (w.grown > top) w.grown = Math.max(top, w.grown - dt / 30); }
    else if (w.grown && (w.warm > 0.78 || w.warm < -0.55 || w.hub?.dead)) w.grown = Math.max(0, w.grown - dt / 30);      // far too hot or too cold, or in the dark: it dwindles to one light, and that one waits
    const now = Math.floor(w.grown || 0); if (now < was) emit('waned', { p: w.p, r: w.r, kind: w.life }); if (now > was) emit('grew', { p: w.p, r: w.r, kind: w.life, n: now + 1 });
    if (!can || deep || isGas(w)) return; const to = s === 1 ? 0.55 : 0.75; if (w.r >= SMALL && w.air < to) w.air += (to - w.air) * (1 - Math.exp(-dt / (s === 1 ? 50 : 35)));      // it makes the air that greater life will need
    // great life sends a small one across to a neighbour that has none
    if (s === 4 && w.grown >= 1 && !(w.twin && !w.lead)) { w.seedT = (w.seedT || 0) + dt; if (w.seedT > SEED) { const t = S.worlds.filter((x) => x !== w && !x.star && !x.life && !x.raw && x.form === undefined && !x.clash && !x.dying && !inHand(x) && x.hub?.id === w.hub?.id && L.bears(x) > 0).sort((a, b) => dist(a.p, w.p) - dist(b.p, w.p))[0]; w.seedT = t ? 0 : SEED - 5; if (t) { const d = t.p.map((x, i) => x - w.p[i]), l = Math.hypot(...d) || 1, c = cell('small', w.p.map((x, i) => x + d[i] / l * (w.r + 0.05)), d.map((x) => x / l * 0.25), 3); c.goal = t.id; emit('seeded', { p: w.p, to: t.p, r: w.r, kind: c.kind }); } } }
  };
  return L;
}
