// The words on the start page: what the hands can do, on both sides of them; the hands to choose from; the way in.
const $ = (id) => document.getElementById(id);
export const LOOK_NAMES = [['stars', 'Stars'], ['glass', 'Glass'], ['outline', 'Outline'], ['monkey', 'Monkey'], ['skeleton', 'Skeleton'], ['brass', 'Brass'], ['frog', 'Frog'], ['lava', 'Lava'], ['real', 'Your own']];

const RULES = { share: 'One world, no clock and no score. Everything you make, the others see, and anybody can pick up anything.', battle: 'Everyone has a corner of their own. Make your sun, then planets, then life on them: life grows in sunlight. Throw planets, suns and black holes hard at a neighbour and they cross over. Catch or knock away what comes at you. After seven minutes, the most life wins.', together: 'Everyone has a corner of their own, and space sends planets, suns and black holes at all of you. Make your sun, then planets, then life. After seven minutes, count what still lives.' };
export function createPage({ lessons, model, sound, play, rest, pick }) {
  const P = {}, items = new Map(); let current = null;
  for (const L of lessons) {
    const b = document.createElement('button'), n = document.createElement('b'), t = document.createElement('span'); n.textContent = L.name; t.textContent = L.text; b.append(n, t); b.type = 'button'; b.className = 'how';
    b.onclick = () => { if (current === L.k) rest(); else { play(L.k); if (innerWidth < 1000) scrollBox().scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } }; $(L.side ? 'strange' : 'make').append(b); items.set(L.k, b);
  }
  const scrollBox = () => $('panel');
  P.now = (k) => { if (current) items.get(current)?.removeAttribute('aria-current'); current = k; if (k) items.get(k)?.setAttribute('aria-current', 'true'); };
  const looks = LOOK_NAMES.map(([k, name]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.look = k; b.setAttribute('role', 'radio'); const i = document.createElement('img'); i.src = `looks/${k}.webp`; i.alt = ''; i.width = i.height = 64; const s = document.createElement('span'); s.textContent = name; b.append(i, s); b.onclick = () => { model.choose(k); if (k === 'real') model.setStyle('outline'); chosen = k; P.looks(); }; return b; });
  let chosen = null; try { chosen = localStorage.getItem('airpinchers.hands.space'); if (localStorage.getItem('airpinchers.hands.room') === 'real' && !chosen) chosen = 'stars'; } catch { /* private window */ }
  $('looks').replaceChildren(...looks); $('looks').onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = looks.indexOf(document.activeElement), n = looks[(i + d + looks.length) % looks.length]; n.focus(); n.click(); };
  P.looks = () => { const k = chosen || 'stars'; for (const b of looks) { const on = b.dataset.look === k; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } $('own').hidden = k !== 'real'; };
  P.sound = () => { $('sound').setAttribute('aria-pressed', sound.on); $('sound').textContent = sound.on ? 'Sound effects on' : 'Sound effects off'; };
  const modes = [...document.querySelectorAll('[data-mode]')]; P.mode = (m) => { for (const b of modes) { const on = b.dataset.mode === m; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } $('rules').hidden = !RULES[m]; $('rules').textContent = RULES[m] || ''; $('same').hidden = m === 'free'; $('code').hidden = m === 'free' || !document.documentElement.dataset.relay; document.documentElement.dataset.mode = m; }; for (const b of modes) b.onclick = () => { P.mode(b.dataset.mode); pick(b.dataset.mode); }; P.mode('free');
  const same = $('sameroom'); try { same.checked = localStorage.getItem('airpinchers.same') !== '0'; } catch { /* private window */ } same.onchange = () => { try { localStorage.setItem('airpinchers.same', same.checked ? '1' : '0'); } catch { /* private window */ } }; P.same = () => same.checked;
  $('sound').onclick = () => { sound.set(!sound.on); P.sound(); }; P.looks(); P.sound(); return P;
}
