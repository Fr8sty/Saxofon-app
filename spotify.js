// Spotify-synk: styr Spotify-appen (Spotify Connect) härifrån och följer med i noterna.
// Kräver Spotify Premium och ett eget Client ID från developer.spotify.com.
(() => {
  const $ = id => document.getElementById(id);
  const S = window.SONG;
  if (!S) return;
  const REDIRECT = location.origin + location.pathname;
  const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
  const ls = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: k => { try { localStorage.removeItem(k); } catch (e) {} },
  };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- inloggning (PKCE, ingen server behövs) ----------
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function login(pc) {
    const id = ls.get('saxSpClient', '');
    const v = b64(crypto.getRandomValues(new Uint8Array(48)));
    const ch = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
    ls.set('saxSpVerifier', v);
    const u = new URL('https://accounts.spotify.com/authorize');
    Object.entries({ client_id: id, response_type: 'code', redirect_uri: REDIRECT, code_challenge_method: 'S256', code_challenge: ch, scope: SCOPES, state: pc })
      .forEach(([k, x]) => u.searchParams.set(k, x));
    location.href = u;
  }
  async function token(body) {
    const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: ls.get('saxSpClient', ''), ...body }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error_description || j.error || 'Inloggningen misslyckades');
    const old = ls.get('saxSpTok', {});
    ls.set('saxSpTok', { access: j.access_token, refresh: j.refresh_token || old.refresh, exp: Date.now() + (j.expires_in - 60) * 1000 });
  }
  async function access() {
    const t = ls.get('saxSpTok', null);
    if (!t) return null;
    if (Date.now() < t.exp) return t.access;
    try { await token({ grant_type: 'refresh_token', refresh_token: t.refresh }); return ls.get('saxSpTok').access; }
    catch (e) { ls.del('saxSpTok'); return null; }
  }
  async function api(path, opt = {}) {
    const a = await access();
    if (!a) throw Object.assign(new Error('Inte inloggad'), { status: 401 });
    const r = await fetch('https://api.spotify.com/v1' + path, { ...opt, headers: { Authorization: 'Bearer ' + a, 'Content-Type': 'application/json' } });
    if (r.status === 204) return null;
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
    if (!r.ok) throw Object.assign(new Error((j && j.error && j.error.message) || ('Fel ' + r.status)), { status: r.status, reason: j && j.error && j.error.reason });
    return j;
  }

  // ---------- tidslinje för noterna ----------
  const TL = {};
  for (const pc in S.ALL) {
    let b = 0; TL[pc] = S.ALL[pc].map(n => { const o = { n, s: b, e: b + n.d }; b += n.d; return o; });
    TL[pc].total = b;
    TL[pc].first = (TL[pc].find(o => !o.n.r) || { s: 0 }).s;
    const sg = S.SONGS[pc];
    TL[pc].pick = sg && sg.pickup ? sg.bars[0].reduce((a, n) => a + n.d, 0) : 0;
  }
  const cfg = pc => ls.get('saxSp-' + pc, null);
  const setCfg = (pc, c) => ls.set('saxSp-' + pc, c);

  // ---------- panel ----------
  const css = document.createElement('style');
  css.textContent = `
  .spd{border:0;padding:0;border-radius:18px 18px 0 0;width:100%;max-width:640px;margin:auto auto 0;background:var(--bg);color:var(--ink);max-height:88vh}
  .spd::backdrop{background:rgba(0,0,0,.45)}
  .spd .b{padding:20px 18px calc(20px + env(safe-area-inset-bottom))}
  .spd h2{font-size:22px;margin:0 0 6px}
  .spd p{font-size:15px}
  .spd ol{padding-left:20px;font-size:15px;margin:6px 0 12px}.spd li{margin-bottom:6px}
  .spd code{background:var(--tint);padding:1px 5px;border-radius:5px;word-break:break-all;font-size:13px}
  .spd input[type=text]{width:100%;font:inherit;padding:12px;border-radius:10px;border:1.5px solid var(--line);background:var(--paper);color:var(--ink);min-height:48px}
  .spd .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}
  .spd button{background:var(--ink);color:var(--bg);border-color:var(--ink)}
  .spd button.sec{background:transparent;color:var(--ink)}
  .spd button.g{background:#1db954;border-color:#1db954;color:#0b0b0b}
  .spd .x{position:absolute;right:10px;top:10px;min-width:44px;padding:0;background:transparent;color:var(--ink);border:0;font-size:26px}
  .spd .tr{display:grid;grid-template-columns:48px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
  .spd .tr img{width:48px;height:48px;border-radius:6px;background:var(--tint)}
  .spd .tr b{display:block;font-size:15px;line-height:1.25}.spd .tr span{font-size:13px;color:var(--mute)}
.spd .steps{display:grid;gap:6px;margin:12px 0}.spd .stp{display:flex;align-items:center;justify-content:center;min-height:52px;border-radius:12px;background:#1db954;color:#0b0b0b;font-weight:700;text-decoration:none;font-size:17px;border:0}.spd .steps .mute{font-size:14px;margin-bottom:8px}
  .spd .err{color:var(--hot);font-weight:600}
  .spd .fine{display:grid;grid-template-columns:auto auto auto;gap:6px 10px;align-items:center;justify-content:start;font-size:15px}
  .spd .fine button{min-width:52px;padding:4px 10px;min-height:44px}
  .spb{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:8;display:flex;gap:8px;align-items:center;background:#121212;color:#fff;border-radius:14px;padding:8px 8px 8px 14px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:640px;margin:0 auto}
  .spb[hidden]{display:none}
  .spb .t{flex:1;min-width:0;font-size:14px;line-height:1.3}.spb .t b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .spb .t span{color:#b3b3b3}
  .spb button{min-height:48px;background:#1db954;border-color:#1db954;color:#0b0b0b;padding:6px 14px}
  .spb button.s{background:transparent;color:#fff;border-color:#555}
  body.spon{padding-bottom:90px}`;
  document.head.appendChild(css);
  const dlg = document.createElement('dialog'); dlg.className = 'spd';
  dlg.innerHTML = '<button class="x" aria-label="Stäng">×</button><div class="b" id="spb"></div>';
  document.body.appendChild(dlg);
  dlg.querySelector('.x').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  const bar = document.createElement('div'); bar.className = 'spb'; bar.hidden = true;
  bar.innerHTML = '<div class="t"><b id="spt"></b><span id="sps"></span></div><button id="sptap">Tappa slaget</button><button class="s" id="spstop" aria-label="Stoppa Spotify">■</button>';
  document.body.appendChild(bar);

  let cur = null; // låten panelen visar
  const title = pc => (document.querySelector(`#${pc} h2`) || {}).firstChild?.textContent?.trim() || pc;
  const body = h => { $('spb').innerHTML = h; };
  function open(pc, msg) { cur = pc; if (!dlg.open) dlg.showModal(); render(pc, msg); }

  async function render(pc, msg = '') {
    const btn = document.querySelector(`[data-spot="${pc}"]`), q = btn ? btn.dataset.q : title(pc);
    const search = 'https://open.spotify.com/search/' + encodeURIComponent(q);
    const id = ls.get('saxSpClient', '');
    const err = msg ? `<p class="err">${esc(msg)}</p>` : '';
    if (!id || !ls.get('saxSpTok', null)) {
      body(`<h2>Spela med Spotify</h2>${err}
<p>Appen kan starta låten i Spotify, stanna kvar här och markera noterna i takt med inspelningen. Det kräver <b>Spotify Premium</b> och en engångsinställning på några minuter:</p>
<ol><li>Gå till <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a>, logga in och tryck <b>Create app</b>.</li>
<li>Namn: <i>Saxofon</i>. Redirect URI: <code>${esc(REDIRECT)}</code>. Kryssa i <b>Web API</b> och spara.</li>
<li>Kopiera <b>Client ID</b> från appens sida och klistra in här:</li></ol>
<input type="text" id="spid" placeholder="Client ID" value="${esc(id)}" autocomplete="off" autocapitalize="off" spellcheck="false">
<div class="row"><button class="g" id="splog">Logga in med Spotify</button><a href="${search}" target="_blank" rel="noopener">Bara öppna i Spotify ↗</a></div>`);
      $('splog').onclick = () => { const v = $('spid').value.trim(); if (!/^[0-9a-f]{32}$/i.test(v)) { render(pc, 'Client ID ska vara 32 tecken, siffror och a–f.'); return; } ls.set('saxSpClient', v); login(pc); };
      return;
    }
    const c = cfg(pc);
    if (!c || msg === 'byt') {
      body(`<h2>Välj inspelning: ${esc(title(pc))}</h2><p>Välj en version där melodin hörs tydligt och tempot är jämnt. Inspelningar går ofta i en annan tonart än noterna här, så det kan låta annorlunda när du spelar med.</p>
<div class="row" style="margin-top:0"><input type="text" id="spq" value="${esc(q)}" style="flex:1"><button id="spgo">Sök</button></div><div id="spres"><p class="mute">Söker…</p></div>`);
      const run = async () => {
        $('spres').innerHTML = '<p class="mute">Söker…</p>';
        try {
          const j = await api('/search?type=track&limit=10&q=' + encodeURIComponent($('spq').value));
          const items = (j && j.tracks && j.tracks.items) || [];
          $('spres').innerHTML = items.length ? items.map((t, i) => `<div class="tr"><img alt="" src="${esc((t.album.images.at(-1) || {}).url || '')}"><div><b>${esc(t.name)}</b><span>${esc(t.artists.map(a => a.name).join(', '))} · ${Math.floor(t.duration_ms / 60000)}:${String(Math.floor(t.duration_ms / 1000) % 60).padStart(2, '0')}</span></div><button data-i="${i}">Välj</button></div>`).join('') : '<p>Inga träffar. Pröva ett annat sökord.</p>';
          $('spres').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const t = items[+b.dataset.i]; setCfg(pc, { uri: t.uri, name: t.name, artist: t.artists.map(a => a.name).join(', '), start: null, bpm: S.T[pc] || 100 }); render(pc); };
        } catch (e) { $('spres').innerHTML = `<p class="err">${esc(fail(e))}</p>`; }
      };
      $('spgo').onclick = run; run();
      return;
    }
    body(`<h2>${esc(title(pc))} med Spotify</h2>${err}
<p><b>${esc(c.name)}</b><br><span class="mute">${esc(c.artist)}</span></p>
<p>${c.start == null ? 'Inte synkad än. Kör steg 1 och 2, och när melodin börjar trycker du på <b>Tappa slaget</b> på varje slag, minst fyra gånger. Då räknar appen ut var noterna ska ligga.' : `Synkad: melodin börjar vid ${(c.start / 1000).toFixed(1).replace('.', ',')} s, tempo ${Math.round(c.bpm)}. Finjustera om markeringen ligger före eller efter.`}</p>
<div class="steps"><a class="g stp" id="spopen" href="https://open.spotify.com/track/${c.uri.split(':').pop()}">1. Öppna låten i Spotify ↗</a>
<span class="mute">Låten startar i Spotify. Gå tillbaka hit, så pausar appen den och spolar till början.</span>
<button class="g stp" id="spplay">2. Nedräkning och start ▶</button>
<span class="mute" id="spready">${ready === pc ? '<b style="color:var(--ok)">Redo!</b> ' : ''}Appen räknar in en takt och startar sedan låten i Spotify${c.start != null ? ' precis där melodin börjar' : ''}.</span></div>
<div class="row"><button class="sec" id="spch">Byt inspelning</button></div>
${c.start == null ? '' : `<div class="fine" style="margin-top:14px"><span>Start</span><button class="sec" data-f="s-">−0,1 s</button><button class="sec" data-f="s+">+0,1 s</button><span>Tempo</span><button class="sec" data-f="b-">−1</button><button class="sec" data-f="b+">+1</button></div>
<div class="row"><button class="sec" id="sprs">Synka om från början</button></div>`}
<p class="mute" style="margin-top:14px">Spotify-appen måste vara öppen i bakgrunden på telefonen. Den här appen styr den och stannar kvar på skärmen. <a href="#" id="splo">Logga ut</a></p>`);
    $('spplay').onclick = () => start(pc);
    $('spopen').onclick = () => { opened = pc; };
    $('spch').onclick = () => render(pc, 'byt');
    $('splo').onclick = e => { e.preventDefault(); ls.del('saxSpTok'); render(pc); };
    if ($('sprs')) $('sprs').onclick = () => { c.start = null; setCfg(pc, c); render(pc); };
    dlg.querySelectorAll('[data-f]').forEach(b => b.onclick = () => {
      const f = b.dataset.f; if (f === 's-') c.start -= 100; if (f === 's+') c.start += 100; if (f === 'b-') c.bpm -= 1; if (f === 'b+') c.bpm += 1;
      setCfg(pc, c); render(pc);
    });
  }
  function fail(e) {
    if (e.status === 401) return 'Inloggningen har gått ut. Logga in igen.';
    if (e.status === 403) return e.reason === 'PREMIUM_REQUIRED' ? 'Det här kräver Spotify Premium.' : 'Spotify nekade. Kolla att ditt konto finns under User Management i din Spotify-app på developer.spotify.com.';
    if (e.status === 404) return 'Hittar ingen aktiv Spotify-spelare.';
    return e.message || 'Något gick fel.';
  }

  // ---------- inräkning ----------
  const cntEl = () => document.getElementById('cnt');
  function showCnt(n) {
    const c = cntEl(); if (!c) return;
    if (!n) { c.hidden = true; return; }
    if (c.textContent === String(n) && !c.hidden) return;
    c.hidden = false; c.textContent = n; c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse');
  }
  let ac2 = null;
  function tick(t, acc) {
    const o = ac2.createOscillator(), g = ac2.createGain();
    o.type = 'square'; o.frequency.value = acc ? 1760 : 1320;
    g.gain.setValueAtTime(acc ? .22 : .14, t); g.gain.exponentialRampToValueAtTime(.001, t + .06);
    o.connect(g); g.connect(ac2.destination); o.start(t); o.stop(t + .07);
  }
  const songTs = pc => (S.SONGS[pc] && S.SONGS[pc].ts) || 4;
  // Räknar in ett takt i låtens tempo (med klick) innan Spotify startar.
  async function countIn(pc, bpm) {
    const n = songTs(pc) - ((TL[pc] && TL[pc].pick) || 0), beat = 60 / bpm;
    try { ac2 = ac2 || new (window.AudioContext || window.webkitAudioContext)(); await ac2.resume(); } catch (e) { ac2 = null; }
    const t0 = ac2 ? ac2.currentTime + .1 : 0;
    for (let i = 0; i < n; i++) {
      if (ac2) tick(t0 + i * beat, i === 0);
      setTimeout(() => showCnt(i + 1), (.1 + i * beat) * 1000);
    }
    await new Promise(r => setTimeout(r, (.1 + n * beat) * 1000 - 250)); // Spotify behöver en kort stund på sig
  }

  // ---------- uppspelning och synk ----------
  let sync = null, poll = null, raf = null, pending = null, opened = null, ready = null;
  async function start(pc, retry) {
    const c = cfg(pc);
    S.stop();
    // Har inspelningen ett intro som är minst en takt långt räknar appen in på slagen i inspelningen.
    // Annars räknar appen in själv innan Spotify startar.
    const bpm = c.bpm || S.T[pc] || 100, own = true, from = c.start != null ? Math.max(0, Math.round(c.start)) : 0;
    try {
      if (own) { if (dlg.open) dlg.close(); await countIn(pc, bpm); }
      try { await api('/me/player/play', { method: 'PUT', body: JSON.stringify({ uris: [c.uri], position_ms: from }) }); }
      catch (e) {
        if (e.status !== 404) throw e;
        const d = await api('/me/player/devices');
        const dev = d && d.devices && (d.devices.find(x => x.type === 'Smartphone') || d.devices[0]);
        if (!dev) throw e;
        await api('/me/player/play?device_id=' + dev.id, { method: 'PUT', body: JSON.stringify({ uris: [c.uri], position_ms: from }) });
      }
      pending = null; ready = null;
      if (dlg.open) dlg.close();
      begin(pc);
      if (own) setTimeout(() => showCnt(0), 400);
    } catch (e) {
      if (e.status === 404 && !retry) {
        pending = pc;
        open(pc);
        body(`<h2>Öppna Spotify en gång</h2><p>Spotify-appen är inte igång. Tryck på knappen, tryck på play i Spotify och gå sedan tillbaka hit (”◀ Saxofon” uppe till vänster eller svep tillbaka). Då startar låten om från början med noterna.</p>
<div class="row"><a class="g" style="display:inline-flex;align-items:center;min-height:48px;padding:8px 18px;border-radius:10px;background:#1db954;color:#0b0b0b;font-weight:700;text-decoration:none" href="https://open.spotify.com/track/${c.uri.split(':').pop()}">Öppna Spotify ↗</a><button class="sec" id="spagain">Försök igen</button></div>`);
        $('spagain').onclick = () => start(pc, true);
        return;
      }
      open(pc, fail(e));
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && pending) { const pc = pending; pending = null; setTimeout(() => start(pc, true), 600); return; }
    // tillbaka från steg 1: pausa Spotify och spola till början, så väntar låten på nedräkningen
    if (!document.hidden && opened) {
      const pc = opened; opened = null;
      setTimeout(async () => {
        try { await api('/me/player/pause', { method: 'PUT' }); } catch (e) {}
        try { await api('/me/player/seek?position_ms=0', { method: 'PUT' }); } catch (e) {}
        ready = pc; if (dlg.open && cur === pc) render(pc);
      }, 500);
    }
  });

  function begin(pc) {
    end(true);
    const c = cfg(pc);
    sync = { pc, c, pos: 0, t: performance.now(), playing: true, taps: [], last: '' };
    $('spt').textContent = c.name; bar.hidden = false; document.body.classList.add('spon');
    status();
    Sax.busy(true);
    const first = document.querySelector(`[data-score="${pc}"] .sys`);
    if (first && $('follow').checked) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const tick = async () => {
      if (!sync) return;
      const t0 = performance.now();
      try {
        const j = await api('/me/player');
        const t1 = performance.now();
        if (!sync) return;
        if (!j || !j.item || j.item.uri !== sync.c.uri) { sync.playing = false; $('sps').textContent = 'Spotify spelar inte låten'; return; }
        sync.pos = j.progress_ms; sync.t = (t0 + t1) / 2; sync.playing = j.is_playing;
        status();
      } catch (e) { $('sps').textContent = fail(e); }
    };
    tick(); poll = setInterval(tick, 1000);
    const frame = () => {
      if (!sync) return;
      const p = sync.pos + (sync.playing ? performance.now() - sync.t : 0);
      const c = sync.c;
      if (c.start != null && sync.playing) {
        const tl = TL[pc], beatMs = 60000 / c.bpm;
        let b = (p - c.start) / beatMs;
        const ts = songTs(pc), pick = tl.pick || 0;
        // inräkning på inspelningens slag, takten före melodin
        if (b < 0 && b >= -(ts - pick) && c.start >= ts * beatMs) { sync.cnt = true; showCnt(Math.floor(b + ts - pick) + 1); }
        else if (sync.cnt) { sync.cnt = false; showCnt(0); }
        if (b >= tl.total) b = b % tl.total; // vers två, tre …
        const o = b >= 0 ? tl.find(x => b >= x.s && b < x.e) : null;
        const k = o ? pc + ':' + o.n.i : '';
        if (k !== sync.last) { sync.last = k; S.mark(k); if (k) S.follow(k); }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }
  function status() {
    if (!sync) return;
    const c = sync.c;
    $('sps').textContent = !sync.playing ? 'Pausad' : c.start == null ? 'Tryck Tappa slaget på varje slag när melodin börjar' : `Synkad · tempo ${Math.round(c.bpm)}`;
    $('sptap').hidden = c.start != null && !sync.taps.length;
  }
  function end(keep) {
    showCnt(0);
    clearInterval(poll); cancelAnimationFrame(raf); poll = raf = null;
    if (sync) S.mark('');
    sync = null; bar.hidden = true; document.body.classList.remove('spon');
    if (!keep) Sax.busy(false);
  }
  $('sptap').onclick = () => {
    if (!sync) return;
    const p = sync.pos + (sync.playing ? performance.now() - sync.t : 0);
    const T = sync.taps; T.push(p);
    if (T.length > 1 && T[T.length - 1] - T[T.length - 2] > 3000) T.splice(0, T.length - 1); // ny början
    $('sptap').textContent = `Tappa slaget (${T.length})`;
    if (T.length >= 4) {
      // linjär regression: tap i = start + i*slag
      const n = T.length, mx = (n - 1) / 2, my = T.reduce((a, b) => a + b, 0) / n;
      let num = 0, den = 0; T.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) ** 2; });
      const beat = num / den, tl = TL[sync.pc];
      sync.c.bpm = 60000 / beat;
      sync.c.start = (my - mx * beat) - tl.first * beat;
      setCfg(sync.pc, sync.c);
      status();
    }
  };
  $('spstop').onclick = async () => { const pc = sync && sync.pc; end(); try { await api('/me/player/pause', { method: 'PUT' }); } catch (e) {} if (pc) $('sptap').textContent = 'Tappa slaget'; };
  // när du trycker ▶ på appens eget ljud stoppas synken
  document.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => { if (sync) end(); }, true));

  document.querySelectorAll('[data-spot]').forEach(b => b.onclick = () => open(b.dataset.spot));

  // tillbaka från Spotify-inloggningen
  const qs = new URLSearchParams(location.search);
  if (qs.get('code') || qs.get('error')) {
    const pc = qs.get('state') || 'ode', code = qs.get('code');
    history.replaceState(null, '', REDIRECT + '#' + pc);
    if (!code) { open(pc, 'Inloggningen avbröts.'); return; }
    token({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: ls.get('saxSpVerifier', '') })
      .then(() => { ls.del('saxSpVerifier'); open(pc); })
      .catch(e => open(pc, e.message));
  }
})();
