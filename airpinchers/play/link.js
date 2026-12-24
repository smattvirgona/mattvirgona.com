// Straight from headset to headset, when the two networks allow it: quicker, and nothing in between. The relay is
// only used to find each other, and carries everything itself for as long as there is no direct way.
const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];

export function createLink({ signal, hear, changed }) {
  const L = { peers: new Map(), off: false }; let me = null; const order = (id) => +String(id).slice(1) || 0;
  const drop = (id) => { const q = L.peers.get(id); if (!q) return; L.peers.delete(id); clearTimeout(q.retry); try { q.pc.close(); } catch { /* gone */ } if (q.open) changed?.(id, false); };
  function meet(id, tries = 0) {
    const pc = new RTCPeerConnection({ iceServers: ICE }), ch = pc.createDataChannel('play', { negotiated: true, id: 0 }), q = { pc, ch, open: false, wait: [], retry: 0, calls: order(me) < order(id) }; L.peers.set(id, q);
    const mine = () => L.peers.get(id) === q;
    ch.onopen = () => { if (mine()) { q.open = true; changed?.(id, true); } }; ch.onclose = () => { if (mine() && q.open) { q.open = false; changed?.(id, false); } };
    ch.onmessage = (e) => { if (!mine() || typeof e.data !== 'string' || e.data.length > 262144) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m?.type === 'play' && ['s', 'h', 'hit', 'go', 'tips'].includes(m.k)) { m.from = id; hear(m); } };      // who is in the room is only ever the relay's word
    pc.onicecandidate = (e) => { if (e.candidate && mine()) signal(id, { ice: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (mine() && pc.connectionState === 'failed') { drop(id); if (tries < 3) { const n = { pc, ch, open: false, wait: [], retry: setTimeout(() => { if (L.peers.get(id) === n) { L.peers.delete(id); meet(id, tries + 1); } }, 3000 * (tries + 1)), calls: q.calls }; L.peers.set(id, n); } } };
    if (q.calls) pc.setLocalDescription().then(() => signal(id, { sdp: pc.localDescription.toJSON() })).catch(() => {});
    return q;
  }
  // everyone in the party, me among them
  L.with = (ids, who) => { if (L.off || typeof RTCPeerConnection === 'undefined') return; if (who !== me) { for (const id of [...L.peers.keys()]) drop(id); me = who; } for (const id of [...L.peers.keys()]) if (!ids.includes(id)) drop(id); for (const id of ids) if (id !== me && !L.peers.has(id)) meet(id); };
  L.signal = async (id, d) => {
    if (L.off || !me || !d || typeof RTCPeerConnection === 'undefined') return; let q = L.peers.get(id);
    try {
      if (d.sdp?.type === 'offer') { if (!q || q.pc.remoteDescription || q.pc.signalingState === 'closed') { if (q) drop(id); q = meet(id); } await q.pc.setRemoteDescription(d.sdp); await q.pc.setLocalDescription(); signal(id, { sdp: q.pc.localDescription.toJSON() }); }
      else if (d.sdp && q) await q.pc.setRemoteDescription(d.sdp);
      if (d.ice && q) { if (q.pc.remoteDescription) await q.pc.addIceCandidate(d.ice); else q.wait.push(d.ice); }
      if (d.sdp && q) for (const i of q.wait.splice(0)) await q.pc.addIceCandidate(i);
    } catch { /* no direct way with this one: the relay goes on carrying it */ }
  };
  L.open = (id) => !!L.peers.get(id)?.open;
  L.send = (id, s) => { const q = L.peers.get(id); if (!q?.open || q.ch.readyState !== 'open' || q.ch.bufferedAmount > 200000) return false; try { q.ch.send(s); return true; } catch { return false; } };
  L.end = () => { for (const id of [...L.peers.keys()]) drop(id); me = null; };
  return L;
}
