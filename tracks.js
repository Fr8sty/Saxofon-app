// Egna spår och inspelningar: sparas i telefonen (IndexedDB), spelas upp med ljudfil eller YouTube.
// Används av spar.html (biblioteket), latar.html (spela med noterna) och inspelning.html.
const Tracks = (() => {
  // ---------- lagring ----------
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((ok, no) => {
      const r = indexedDB.open('sax', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('tracks')) d.createObjectStore('tracks', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('recs')) d.createObjectStore('recs', { keyPath: 'id' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    // be om att få behålla filerna även när telefonen behöver plats
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
    return dbp;
  }
  const tx = (store, mode, fn) => db().then(d => new Promise((ok, no) => {
    const t = d.transaction(store, mode), s = t.objectStore(store), r = fn(s);
    t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
  }));
  const store = name => ({
    all: () => tx(name, 'readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.added - x.added)),
    get: id => tx(name, 'readonly', s => s.get(id)),
    put: rec => tx(name, 'readwrite', s => s.put(rec)).then(() => rec),
    del: id => tx(name, 'readwrite', s => s.delete(id)),
  });
  const T = store('tracks'), R = store('recs');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- lägga till ----------
  function ytId(s) {
    s = String(s || '').trim();
    if (/^[\w-]{11}$/.test(s)) return s;
    try {
      const u = new URL(s.startsWith('http') ? s : 'https://' + s);
      const h = u.hostname.replace(/^(www|m|music)\./, '');
      if (h === 'youtu.be') return (u.pathname.slice(1).match(/^[\w-]{11}/) || [])[0] || null;
      if (h === 'youtube.com' || h === 'youtube-nocookie.com') {
        if (u.searchParams.get('v')) return (u.searchParams.get('v').match(/^[\w-]{11}/) || [])[0] || null;
        const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/);
        return m ? m[1] : null;
      }
    } catch (e) {}
    return null;
  }
  const clean = n => String(n || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').trim() || 'Namnlöst spår';
  async function addFile(file) {
    // som vanlig Blob: Safari sparar inte alltid File-objekt direkt
    const blob = new Blob([await file.arrayBuffer()], { type: file.type || 'audio/mpeg' });
    const rec = { id: uid(), kind: 'file', name: clean(file.name), blob, type: file.type || 'audio/mpeg', size: file.size, added: Date.now(), rate: 1, parts: [] };
    return T.put(rec);
  }
  async function addYT(url) {
    const id = ytId(url);
    if (!id) throw new Error('Det där ser inte ut som en YouTube-länk.');
    const rec = { id: uid(), kind: 'yt', yt: id, name: 'YouTube-video', added: Date.now(), rate: 1, parts: [] };
    return T.put(rec);
  }

  // ---------- vågform för ljudfiler ----------
  async function peaks(rec, n = 600) {
    if (rec.peaks && rec.peaks.length === n) return rec.peaks;
    const buf = await rec.blob.arrayBuffer();
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new Off(1, 1, 22050);
    const ab = await new Promise((ok, no) => { const p = ctx.decodeAudioData(buf, ok, no); if (p && p.then) p.then(ok, no); });
    const d = ab.getChannelData(0), step = Math.max(1, Math.floor(d.length / n)), out = [];
    for (let i = 0; i < n; i++) { let mx = 0; for (let j = i * step, e = Math.min(d.length, j + step); j < e; j += 4) { const v = Math.abs(d[j]); if (v > mx) mx = v; } out.push(Math.round(mx * 1000) / 1000); }
    const top = Math.max(.01, ...out);
    rec.peaks = out.map(v => Math.round(v / top * 100) / 100); rec.dur = ab.duration;
    try { await T.put(rec); } catch (e) {}
    return rec.peaks;
  }

  // ---------- YouTube ----------
  let ytp = null;
  function ytApi() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (ytp) return ytp;
    ytp = new Promise((ok, no) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) try { prev(); } catch (e) {} ok(window.YT); };
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
      s.onerror = () => { ytp = null; no(new Error('YouTube gick inte att nå. Kolla att telefonen är uppkopplad.')); };
      document.head.appendChild(s);
    });
    return ytp;
  }

  // ---------- spelare ----------
  // Ett gemensamt gränssnitt för ljudfil och YouTube: play, pause, time, dur, seek, rate, rates, playing, destroy.
  // Tiden är alltid i spårets egen tid (sekunder), oavsett tempo.
  async function player(rec, box, on = {}) {
    const emit = (k, v) => { try { on[k] && on[k](v); } catch (e) {} };
    if (rec.kind === 'file') {
      const a = new Audio(), url = URL.createObjectURL(rec.blob);
      a.preload = 'auto'; a.src = url; a.setAttribute('playsinline', '');
      const keep = () => { a.preservesPitch = true; a.mozPreservesPitch = true; a.webkitPreservesPitch = true; };
      keep();
      ['play', 'pause', 'ended'].forEach(e => a.addEventListener(e, () => emit('state', !a.paused)));
      a.addEventListener('loadedmetadata', () => emit('ready'));
      a.addEventListener('error', () => emit('error', 'Ljudfilen gick inte att spela. Pröva mp3 eller m4a.'));
      await new Promise(ok => { if (a.readyState >= 1) ok(); else { a.addEventListener('loadedmetadata', ok, { once: true }); a.addEventListener('error', ok, { once: true }); } });
      return {
        kind: 'file', el: a,
        play: () => { keep(); return a.play().catch(e => emit('error', 'Tryck på spela igen för att starta ljudet.')); },
        pause: () => a.pause(),
        time: () => a.currentTime,
        dur: () => isFinite(a.duration) ? a.duration : (rec.dur || 0),
        seek: t => { a.currentTime = Math.max(0, t); },
        rate: r => { if (r) { keep(); a.playbackRate = r; a.defaultPlaybackRate = r; } return a.playbackRate; },
        rates: () => null, // fritt tempo
        playing: () => !a.paused && !a.ended,
        destroy: () => { a.pause(); a.removeAttribute('src'); a.load(); URL.revokeObjectURL(url); },
      };
    }
    const YT = await ytApi();
    box.innerHTML = '<div></div>';
    let p, raw = 0, at = 0, st = -1, rt = 1;
    await new Promise((ok, no) => {
      p = new YT.Player(box.firstChild, {
        host: 'https://www.youtube-nocookie.com', videoId: rec.yt, width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1, origin: location.origin },
        events: {
          onReady: () => { ok(); emit('ready'); const d = p.getVideoData && p.getVideoData(); if (d && d.title) emit('title', d.title); },
          onStateChange: e => { st = e.data; raw = p.getCurrentTime(); at = performance.now(); emit('state', st === 1); },
          onPlaybackRateChange: e => { rt = e.data; emit('rate', rt); },
          onError: e => { const c = e.data; emit('error', c === 101 || c === 150 ? 'Den här videon får inte spelas i andra appar. Välj en annan version.' : c === 100 ? 'Videon finns inte längre.' : 'YouTube kunde inte spela videon.'); ok(); },
        },
      });
      setTimeout(() => no(new Error('YouTube svarar inte. Kolla nätet.')), 20000);
    });
    return {
      kind: 'yt', el: box,
      play: () => p.playVideo(), pause: () => p.pauseVideo(),
      // YouTube uppdaterar tiden ryckigt, så appen räknar fram den mellan uppdateringarna
      time: () => {
        const t = p.getCurrentTime ? p.getCurrentTime() : 0, now = performance.now();
        if (t !== raw) { raw = t; at = now; }
        return st === 1 ? raw + (now - at) / 1000 * rt : raw;
      },
      dur: () => (p.getDuration && p.getDuration()) || 0,
      seek: t => { p.seekTo(Math.max(0, t), true); raw = Math.max(0, t); at = performance.now(); },
      rate: r => { if (r) { p.setPlaybackRate(r); rt = p.getPlaybackRate ? p.getPlaybackRate() || r : r; } return rt; },
      rates: () => (p.getAvailablePlaybackRates ? p.getAvailablePlaybackRates() : [0.25, 0.5, 0.75, 1, 1.25]),
      playing: () => st === 1,
      destroy: () => { try { p.destroy(); } catch (e) {} box.innerHTML = ''; },
    };
  }

  const fmt = t => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1).replace('.', ','); };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return { tracks: T, recs: R, uid, ytId, addFile, addYT, peaks, player, ytApi, fmt, esc };
})();
