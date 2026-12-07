// Lyssna och rätta: appen hör dig spela via mikrofonen och markerar varje not.
(() => {
  const S = window.SONG;
  if (!S) return;
  const $ = id => document.getElementById(id);
  const NM = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
  const nm = m => NM[((m % 12) + 12) % 12];
  const LAT = 0.06; // ungefärlig fördröjning i mikrofonen, sekunder

  // ---------- stil, panel ----------
  const css = document.createElement('style');
  css.textContent = `
  .n.res-ok .hd{fill:var(--ok,#1f7a3a);stroke:var(--ok,#1f7a3a)}.n.res-ok .hd[fill=none]{fill:none}.n.res-ok .st{stroke:var(--ok,#1f7a3a)}
  .n.res-bad .hd,.n.res-oct .hd,.n.res-miss .hd{fill:#cf2f25;stroke:#cf2f25}.n.res-bad .hd[fill=none],.n.res-oct .hd[fill=none],.n.res-miss .hd[fill=none]{fill:none}
  .n.res-bad .st,.n.res-oct .st,.n.res-miss .st{stroke:#cf2f25}
  .n.res-late .hd{fill:#d98a00;stroke:#d98a00}.n.res-late .hd[fill=none]{fill:none}
  .n .rl{font-size:11px;font-weight:700}
  .lsd{border:0;padding:0;border-radius:18px 18px 0 0;width:100%;max-width:640px;margin:auto auto 0;background:var(--bg);color:var(--ink);max-height:85vh}
  .lsd::backdrop{background:rgba(0,0,0,.45)}
  .lsd .b{padding:20px 18px calc(20px + env(safe-area-inset-bottom))}
  .lsd h2{font-size:22px;margin:0 0 4px}
  .lsd .sc{font-size:54px;font-weight:800;line-height:1;margin:6px 0}
  .lsd ul{padding-left:18px;margin:8px 0 14px;font-size:15px}.lsd li{margin-bottom:4px}
  .lsd .leg{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:14px;color:var(--mute);margin:6px 0 10px}
  .lsd .leg i{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:5px;vertical-align:-1px}
  .lsd .row{display:flex;flex-wrap:wrap;gap:8px}
  .lsd button{background:var(--ink);color:var(--bg);border-color:var(--ink)}.lsd button.sec{background:transparent;color:var(--ink)}
  .hear{position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9;background:var(--ink);color:var(--bg);border-radius:14px;padding:8px 14px;font-weight:700;font-size:15px;box-shadow:0 6px 20px rgba(0,0,0,.3);min-width:120px;text-align:center}
  .hear[hidden]{display:none}.hear b{font-size:26px;display:block;line-height:1.1}`;
  document.head.appendChild(css);
  const dlg = document.createElement('dialog'); dlg.className = 'lsd'; dlg.innerHTML = '<div class="b" id="lsb"></div>';
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  const hear = document.createElement('div'); hear.className = 'hear'; hear.hidden = true; hear.innerHTML = 'Hör<b id="hrn">–</b>';
  document.body.appendChild(hear);

  // ---------- tonigenkänning (samma metod som stämapparaten) ----------
  function pitch(b, sr, fmin) {
    let rms = 0; for (let i = 0; i < b.length; i++) rms += b[i] * b[i];
    rms = Math.sqrt(rms / b.length); if (rms < .015) return -1;
    const n = b.length, maxLag = Math.min(n - 1, Math.floor(sr / fmin)), minLag = Math.floor(sr / 1400), c = new Float32Array(maxLag + 1);
    for (let l = minLag; l <= maxLag; l++) { let s = 0; for (let i = 0; i < n - l; i++) s += b[i] * b[i + l]; c[l] = s; }
    let d = minLag; while (d < maxLag - 1 && c[d] > c[d + 1]) d++;
    let mv = -1, mp = -1; for (let i = d; i < maxLag; i++) if (c[i] > mv) { mv = c[i]; mp = i; }
    if (mp < 1) return -1;
    let e0 = 0; for (let i = 0; i < n; i++) e0 += b[i] * b[i];
    if (mv / e0 < .3) return -1; // för brusigt för att vara en ton
    const y1 = c[mp - 1], y2 = c[mp], y3 = c[mp + 1] || y2, a = (y1 + y3 - 2 * y2) / 2, bb = (y3 - y1) / 2;
    return sr / (a ? mp - bb / (2 * a) : mp);
  }

  // ---------- resultat på noterna ----------
  const RES = {}; // pc -> { i: {k:'ok'|'bad'|'oct'|'miss'|'late', heard} }
  function apply() {
    document.querySelectorAll('.n[class*="res-"]').forEach(g => g.classList.remove('res-ok', 'res-bad', 'res-oct', 'res-miss', 'res-late'));
    for (const pc in RES) for (const i in RES[pc]) {
      const g = document.querySelector(`.n[data-k="${pc}:${i}"]`);
      if (g) g.classList.add('res-' + RES[pc][i].k);
    }
  }
  window.onScoreDrawn = apply;

  // ---------- en genomspelning ----------
  let run = null;
  async function start(pc, btn) {
    S.stop(); stop(true);
    const song = S.SONGS[pc], notes = S.ALL[pc], bpm = S.T[pc] || song.tempo, beat = 60 / bpm, inst = +$('inst').value;
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (e) { result(pc, null, 'Appen fick inte använda mikrofonen. Tillåt den för Safari i iPhonens Inställningar och försök igen.'); return; }
    const ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
    const src = ac.createMediaStreamSource(stream), an = ac.createAnalyser(); an.fftSize = 2048; src.connect(an);
    const buf = new Float32Array(an.fftSize), fmin = inst <= -21 ? 60 : 95;
    const n0 = song.ts, pick = song.pickup ? song.bars[0].reduce((a, n) => a + n.d, 0) : 0, ci = n0 - pick;
    const t0 = ac.currentTime + .2, m0 = t0 + ci * beat;
    // tidslinje
    let b = 0; const tl = notes.map(n => { const o = { n, s: m0 + b * beat, e: m0 + (b + n.d) * beat, f: [] }; b += n.d; return o; });
    const tEnd = m0 + b * beat;
    // inräkning med klick (bara före melodin, så att klicken inte stör lyssnandet)
    const cnt = $('cnt');
    for (let i = 0; i < ci; i++) {
      const o = ac.createOscillator(), g = ac.createGain(), t = t0 + i * beat;
      o.type = 'square'; o.frequency.value = i === 0 ? 1760 : 1320; g.gain.setValueAtTime(i === 0 ? .22 : .14, t); g.gain.exponentialRampToValueAtTime(.001, t + .06);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + .07);
    }
    run = { pc, ac, stream, btn, tl, tEnd, timer: null, raf: null, last: -1, cntShown: 0 };
    delete RES[pc]; apply();
    btn.textContent = '■ Stopp'; btn.classList.add('live'); Sax.busy(true); hear.hidden = false;
    const first = document.querySelector(`[data-score="${pc}"] .sys`);
    if ($('follow').checked && first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // mät ungefär 30 gånger i sekunden
    run.timer = setInterval(() => {
      const now = ac.currentTime;
      an.getFloatTimeDomainData(buf);
      const f = pitch(buf, ac.sampleRate, fmin);
      const heard = f > 0 ? Math.round(69 + 12 * Math.log2(f / 440)) - inst : -1; // skriven ton
      $('hrn').textContent = heard < 0 ? '–' : nm(heard);
      const t = now - LAT - (an.fftSize / ac.sampleRate) / 2;
      const o = tl.find(x => t >= x.s && t < x.e);
      if (o) o.f.push({ p: (t - o.s) / (o.e - o.s), m: heard });
      if (now > tEnd + .3) finish();
    }, 33);
    const frame = () => {
      if (!run) return;
      const now = ac.currentTime;
      if (now < m0) { const k = Math.floor((now - t0) / beat) + 1; if (k >= 1 && k !== run.cntShown) { run.cntShown = k; cnt.hidden = false; cnt.textContent = k; cnt.classList.remove('pulse'); void cnt.offsetWidth; cnt.classList.add('pulse'); } }
      else if (!cnt.hidden) cnt.hidden = true;
      const i = tl.findIndex(x => now >= x.s && now < x.e);
      if (i !== run.last) {
        // utvärdera noten som just tog slut
        if (run.last >= 0) judge(pc, tl, run.last);
        run.last = i;
        if (i >= 0) { const k = pc + ':' + tl[i].n.i; S.mark(k); S.follow(k); }
      }
      run.raf = requestAnimationFrame(frame);
    };
    run.raf = requestAnimationFrame(frame);
  }

  function judge(pc, tl, i) {
    const o = tl[i], n = o.n;
    if (n.r) return;
    const want = S.F[n.k][2], mid = o.f.filter(x => x.p >= .15 && x.p <= .9), sound = mid.filter(x => x.m > 0);
    let r;
    if (mid.length < 2 || sound.length < mid.length * .4) r = { k: 'miss' };
    else {
      const cnt = {}; sound.forEach(x => cnt[x.m] = (cnt[x.m] || 0) + 1);
      const right = cnt[want] || 0, top = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      if (right >= sound.length * .45) {
        r = { k: 'ok' };
        // sen: rätt ton kommer först efter en tredjedel av noten (bara längre noter som inte upprepar förra tonen)
        const prev = tl[i - 1] && tl[i - 1].n;
        const same = prev && !prev.r && S.F[prev.k][2] === want;
        if (n.d >= 1 && !same) { const on = o.f.find(x => x.m === want); if (on && on.p > .35) r = { k: 'late' }; }
      } else if (top % 12 === want % 12) r = { k: 'oct', heard: top };
      else r = { k: 'bad', heard: top };
    }
    (RES[pc] = RES[pc] || {})[n.i] = r;
    const g = document.querySelector(`.n[data-k="${pc}:${n.i}"]`);
    if (g) { g.classList.remove('res-ok', 'res-bad', 'res-oct', 'res-miss', 'res-late'); g.classList.add('res-' + r.k); }
  }

  function finish() {
    if (!run) return;
    const { pc, tl } = run;
    tl.forEach((o, i) => { if (!o.n.r && !(RES[pc] && RES[pc][o.n.i])) judge(pc, tl, i); });
    stop();
    result(pc, tl);
  }

  function stop(quiet) {
    if (!run) return;
    clearInterval(run.timer); cancelAnimationFrame(run.raf);
    try { run.stream.getTracks().forEach(t => t.stop()); run.ac.close(); } catch (e) {}
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    run.btn.textContent = run.btn.dataset.label; run.btn.classList.remove('live');
    $('cnt').hidden = true; hear.hidden = true; S.mark(''); Sax.busy(false);
    run = null;
  }

  function result(pc, tl, err) {
    const title = (document.querySelector(`[data-play="${pc}"]`)?.closest('.exh')?.querySelector('h2,h3')?.firstChild?.textContent || '').trim();
    if (err) { $('lsb').innerHTML = `<h2>Lyssna och rätta</h2><p>${err}</p><div class="row"><button id="lsok">OK</button></div>`; }
    else {
      const R = RES[pc] || {}, list = tl.filter(o => !o.n.r).map(o => ({ o, r: R[o.n.i] || { k: 'miss' } }));
      const ok = list.filter(x => x.r.k === 'ok').length, late = list.filter(x => x.r.k === 'late').length, tot = list.length;
      const pct = Math.round((ok + late * .5) / tot * 100);
      const bad = list.filter(x => x.r.k !== 'ok');
      const song = S.SONGS[pc], tak = bar => song.pickup ? (bar === 0 ? 'Upptakten' : 'Takt ' + bar) : 'Takt ' + (bar + 1);
      const txt = x => { const want = S.F[x.o.n.k][0]; return x.r.k === 'bad' ? `${want}: du spelade ${nm(x.r.heard)}` : x.r.k === 'oct' ? `${want}: rätt ton men fel oktav${S.F[x.o.n.k][1].includes('o') ? ' (glömde oktavklaffen?)' : ' (släpp oktavklaffen)'}` : x.r.k === 'miss' ? `${want}: hördes inte` : `${want}: kom lite sent`; };
      const byBar = {}; bad.forEach(x => (byBar[x.o.n.bar] = byBar[x.o.n.bar] || []).push(txt(x)));
      const best = +(localStorage.getItem('saxScore-' + pc) || 0); if (pct > best) try { localStorage.setItem('saxScore-' + pc, pct); } catch (e) {}
      $('lsb').innerHTML = `<h2>${title || 'Resultat'}</h2><div class="sc">${pct} %</div>
<p>${ok} av ${tot} toner rätt${late ? `, ${late} lite sena` : ''}. ${pct >= 90 ? 'Snyggt spelat!' : pct >= 70 ? 'Bra, öva på takterna nedan.' : 'Ta ner tempot och öva takt för takt.'}${pct > best && best ? ` Nytt rekord (förra ${best} %).` : ''}</p>
<div class="leg"><span><i style="background:#1f7a3a"></i>rätt</span><span><i style="background:#d98a00"></i>sen</span><span><i style="background:#cf2f25"></i>fel eller missad</span></div>
${bad.length ? `<ul>${Object.keys(byBar).map(k => `<li><b>${tak(+k)}</b>: ${byBar[k].join(', ')}</li>`).join('')}</ul>` : ''}
<div class="row"><button id="lsok">Visa noterna</button><button class="sec" id="lsagain">Spela igen</button><button class="sec" id="lsclr">Rensa färgerna</button></div>`;
      $('lsagain').onclick = () => { dlg.close(); start(pc, document.querySelector(`[data-play="${pc}"]`)); };
      $('lsclr').onclick = () => { delete RES[pc]; apply(); dlg.close(); };
    }
    $('lsok').onclick = () => dlg.close();
    if (!dlg.open) dlg.showModal();
  }

  // Fånga Spela-knapparna när lyssnaläget är på.
  document.addEventListener('click', e => {
    const bt = e.target.closest('[data-play]'); if (!bt) return;
    if (!$('listen').checked && !(run && run.btn === bt)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (run && run.btn === bt) { finish(); return; }
    start(bt.dataset.play, bt);
  }, true);
  $('stop').addEventListener('click', () => stop());
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  try { $('listen').checked = localStorage.getItem('saxListen') === '1'; } catch (e) {}
  $('listen').addEventListener('change', () => { try { localStorage.setItem('saxListen', $('listen').checked ? '1' : '0'); } catch (e) {} });
})();
