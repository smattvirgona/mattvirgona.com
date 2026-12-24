// The laptop's page for a party: where the headsets go, who is here, and music by MIDI or OSC.
import { createMidi } from './midi.js?v=1';
import { createMixer } from './mixer.js?v=1';
import { art, words, fresh, valid } from '../play/signs.js?v=1';
const $ = (id) => document.getElementById(id), COLORS = ['#ffb45a', '#6fd0ff', '#ff7aa8', '#9ce87a'], midi = createMidi(), JOBS = { '': 'nothing', bass: 'bass', mid: 'middle', treble: 'treble', beat: 'the beat', tempo: 'tempo' };
let ws = null, lan = '', shown = '';
// on the website there is no Mac behind this page: a relay joins the headsets by four signs, and the music is worked out here
const relay = document.documentElement.dataset.relay, mixer = relay ? createMixer() : null; let code = null;
if (relay) {
  try { code = sessionStorage.getItem('airpinchers.code'); } catch { /* private window */ }
  const show = () => { $('signs').innerHTML = art(code); $('signs').setAttribute('aria-label', words(code)); $('words').textContent = words(code); };
  const renew = () => { code = fresh(); try { sessionStorage.setItem('airpinchers.code', code); } catch { /* private window */ } show(); }; if (valid(code)) show(); else renew();
  $('renew').onclick = () => { renew(); const old = ws; ws = null; old?.close(); connect(); };
  $('address').textContent = document.documentElement.dataset.short || `${location.host}${new URL('../play/', location.href).pathname}`;
  $('copy').onclick = async () => { const url = `${new URL('../play/', location.href)}#${code}`; try { await navigator.clipboard.writeText(url); $('copied').textContent = 'Copied'; } catch { $('copied').textContent = url; } };
}
const send = (o) => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };

function connect() {
  const me = ws = new WebSocket(relay ? `${relay}/${code}` : `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`);
  ws.onopen = () => { $('lost').hidden = true; send({ type: 'register', role: 'party' }); };
  ws.onmessage = (e) => { if (ws !== me) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === 'party') status(m); else if (typeof m.bass === 'number' && !relay) meters(m); };
  ws.onclose = (e) => { if (ws !== me) return; if (e.code === 4000) { $('rested').hidden = false; return; } $('lost').hidden = false; setTimeout(() => { if (ws === me) connect(); }, 1500); }; ws.onerror = () => ws.close();
}
function meters(m) { for (const k of ['bass', 'mid', 'treble']) $(`m-${k}`).style.transform = `scaleX(${Math.min(1, m[k] || 0)})`; $('dot').style.opacity = 0.12 + 0.88 * (m.beat || 0); }
function status(m) {
  if (relay) return people(m);
  if (m.lan !== lan) { lan = m.lan; $('address').textContent = `https://${lan}/play/`; }
  $('moved').hidden = m.served;
  $('osc').textContent = m.osc_port ? `${lan}, port ${m.osc_port}` : 'off'; people(m); music(m.music);
}
function people(m) {
  const n = m.players.length, look = m.looking.length, key = JSON.stringify([m.players, m.host, look]);
  if (key !== shown) {
    shown = key; $('seats').replaceChildren(...Array.from({ length: Math.max(4, n) }, (_, i) => i).map((i) => { const li = document.createElement('li'), dot = document.createElement('i'); li.style.setProperty('--c', COLORS[i % 4]); if (i < n) li.className = 'in'; li.append(dot, i < n ? `Player ${i + 1}` : 'Free'); return li; }));
    $('who').textContent = n ? (look ? `${look} more with the page open, not yet in.` : '') : look ? `Nobody is in yet. ${look} ${look === 1 ? 'has' : 'have'} the page open.` : 'Nobody is in yet.';
    for (const b of $('games').children) b.disabled = !n;
  }
}
function music(m) {
  $('bpm').textContent = m.bpm ? `${m.bpm} beats a minute` : m.midi || m.osc ? '' : 'nothing playing in';
  rows(m.seen);
}
function rows(seen) {
  $('heard').hidden = !seen.length; const body = $('rows'), have = new Map([...body.children].map((r) => [r.dataset.a, r]));
  for (const [a, v, now, job] of seen) {
    let r = have.get(a);
    if (!r) { r = body.insertRow(); r.dataset.a = a; r.insertCell().textContent = a; r.insertCell(); const s = document.createElement('select'); s.setAttribute('aria-label', `What ${a} moves`); for (const [k, t] of Object.entries(JOBS)) s.add(new Option(t, k)); s.onchange = () => (mixer ? mixer.assign(a, s.value) : send({ type: 'music_map', address: a, job: s.value })); r.insertCell().append(s); }
    r.className = now ? 'now' : ''; r.cells[1].textContent = v; const s = r.cells[2].firstChild; if (document.activeElement !== s) s.value = job; have.delete(a);
  }
  for (const r of have.values()) r.remove();
}

for (const b of $('games').children) b.onclick = () => send({ type: 'party_go', game: b.dataset.g });
const tap = () => (mixer ? mixer.page({ beat: 1 }, performance.now() / 1000) : send({ type: 'music', beat: 1 }));
$('tap').onpointerdown = tap; addEventListener('keydown', (e) => { if (e.code === 'Space' && !/SELECT|INPUT/.test(e.target.tagName)) { e.preventDefault(); if (!e.repeat) tap(); } });
$('tap').onkeydown = (e) => { if (e.key === 'Enter' && !e.repeat) tap(); };

// ---- MIDI: asked for with the button, never before ----
const off = new Set();
async function useMidi() {
  if (!navigator.requestMIDIAccess) { $('midi-note').textContent = 'This browser cannot read MIDI. Use Chrome.'; return; }
  let access; try { access = await navigator.requestMIDIAccess({ sysex: false }); } catch { $('midi-note').textContent = 'The browser was not allowed to use MIDI.'; return; }
  const list = () => {
    const ports = [...access.inputs.values()].filter((p) => p.state === 'connected'); $('midi').hidden = true; $('midi-note').textContent = ports.length ? 'Listening to:' : 'No MIDI inputs found. Plug one in and it appears here.';
    $('ports').replaceChildren(...ports.map((p) => { const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = !off.has(p.id); c.onchange = () => { if (c.checked) off.delete(p.id); else off.add(p.id); }; l.append(c, [p.manufacturer, p.name].filter(Boolean).join(' ')); return l; }));
    for (const p of ports) p.onmidimessage = (e) => { if (!off.has(p.id)) midi.feed(e.data, e.timeStamp || performance.now()); };
  };
  access.onstatechange = list; list();
}
$('midi').onclick = useMidi;

// the timer lives in a worker, so that it keeps time when this page is behind another window
let last = performance.now(); const pump = () => { const t = performance.now(), o = midi.take(t, Math.min(0.2, (t - last) / 1000)); last = t; if (!mixer) { if (o) send({ type: 'music', ...o }); return; } mix(t / 1000, o); };
let n = 0, quiet = true; function mix(t, o) {      // forty times a second here; the headsets are told twenty-five times, and at once on a beat
  if (o) mixer.page(o, t); const f = mixer.features(t); n++;
  if (f || !quiet) { const g = f || { bass: 0, mid: 0, treble: 0, beat: 0 }; meters(g); if (g.beat === 1 || n % 8 < 5 || !f) send({ type: 'music', ...g }); } quiet = !f; if (n % 8 === 0) music(mixer.status(t));
}
setInterval(() => { if (relay) send({ type: 'awake' }); }, 25000);
new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 25)'], { type: 'text/javascript' }))).onmessage = pump;
connect(); window.__party = { midi, send };
