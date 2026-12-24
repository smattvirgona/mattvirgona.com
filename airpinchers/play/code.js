// On the website: the four signs that say which party this headset belongs to. Remembered until they are changed.
import { SIGNS, valid, words } from './signs.js?v=1';
const $ = (id) => document.getElementById(id), KEY = 'airpinchers.party';

export function askCode(music, net) {
  let code = ''; const hall = (t) => { $('hall').textContent = t; };
  const slots = () => { $('slots').replaceChildren(...[0, 1, 2, 3].map((i) => { const s = document.createElement('span'); if (code[i]) s.innerHTML = SIGNS[code.charCodeAt(i) - 97].svg; return s; })); const x = document.createElement('button'); x.textContent = 'Clear'; x.onclick = () => set(''); x.hidden = !code; $('slots').append(x); $('slots').setAttribute('aria-label', code ? words(code) : 'No signs yet'); };
  function set(c) {
    code = c; slots(); $('signs').hidden = code.length === 4; $('signs').style.display = code.length === 4 ? 'none' : '';
    if (code.length === 4) net?.codeChanged?.(); if (valid(code)) { hall('Looking for the party…'); music.connect(code); } else { music.hangUp(); hall(''); try { localStorage.removeItem(KEY); } catch { /* private window */ } }
  }
  music.onhall = (m) => {
    if (m.open) { try { localStorage.setItem(KEY, code); } catch { /* private window */ } }
    hall(!m.open ? 'No party has these signs. Check the laptop, and that its page is open.' : m.full ? 'This party is full.' : m.players ? `Found it. ${m.players} playing. Now go in.` : 'Found it. Now go in.');
  };
  $('signs').replaceChildren(...SIGNS.map((s) => { const b = document.createElement('button'); b.innerHTML = s.svg; b.title = s.name; b.setAttribute('aria-label', s.name); b.onclick = () => { if (code.length < 4) set(code + s.k); }; return b; }));
  let was = null; try { was = localStorage.getItem(KEY); } catch { /* private window */ }
  const link = location.hash.slice(1); set(valid(link) ? link : valid(was) ? was : ''); addEventListener('hashchange', () => { const h = location.hash.slice(1); if (valid(h)) set(h); });
}
