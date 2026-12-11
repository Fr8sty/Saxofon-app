// Spela med ett eget spår (ljudfil eller YouTube) medan noterna följer med.
// Ersätter den gamla Spotify-kopplingen. Spåren ligger i biblioteket (Egna spår, tracks.js).
(() => {
  const $ = id => document.getElementById(id);
  const S = window.SONG;
  if (!S || typeof Tracks === 'undefined') return;
  const esc = Tracks.esc;
  // städa bort gamla Spotify-inställningar
  try { Object.keys(localStorage).filter(k => k.startsWith('saxSp')).forEach(k => localStorage.removeItem(k)); } catch (e) {}
  const ls = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: k => { try { localStorage.removeItem(k); } catch (e) {} },
  };
  const cfg = pc => ls.get('saxMed-' + pc, null);
  const setCfg = (pc, c) => ls.set('saxMed-' + pc, c);

  // tidslinje i slag för varje låt
  const TL = {};
  for (const pc in S.ALL) {
    let b = 0; TL[pc] = S.ALL[pc].map(n => { const o = { n, s: b, e: b + n.d }; b += n.d; return o; });
    TL[pc].total = b;
    TL[pc].first = (TL[pc].find(o => !o.n.r) || { s: 0 }).s;
    const sg = S.SONGS[pc];
    TL[pc].pick = sg && sg.pickup ? sg.bars[0].reduce((a, n) => a + n.d, 0) : 0;
  }
  const songTs = pc => (S.SONGS[pc] && S.SONGS[pc].ts) || 4;
  const title = pc => { const h = document.querySelector(`#${pc} h2`); return h ? h.firstChild.textContent.trim() : pc; };

  // ---------- stil, panel och spelarlist ----------
  const css = document.createElement('style');
  css.textContent = `
  .msd{border:0;padding:0;border-radius:18px 18px 0 0;width:100%;max-width:640px;margin:auto auto 0;background:var(--bg);color:var(--ink);max-height:88vh}
  .msd::backdrop{background:rgba(0,0,0,.45)}
  .msd .b{padding:20px 18px calc(20px + env(safe-area-inset-bottom))}
  .msd h2{font-size:22px;margin:0 0 6px;padding-right:40px}
  .msd p{font-size:15px}
  .msd .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}
  .msd button{background:var(--ink);color:var(--bg);border-color:var(--ink)}
  .msd button.sec{background:transparent;color:var(--ink)}
  .msd .x{position:absolute;right:10px;top:10px;min-width:44px;padding:0;background:transparent;color:var(--ink);border:0;font-size:26px}
  .msd .tr{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
  .msd .tr i{width:40px;height:40px;border-radius:9px;display:grid;place-items:center;background:var(--brass);color:#17140e;font-style:normal;font-weight:800}
  .msd .tr i.yt{background:#cf2f25;color:#fff}
  .msd .tr b{display:block;font-size:15px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.msd .tr span{font-size:13px;color:var(--mute)}
  .msd input[type=url]{flex:1;min-width:0;font:inherit;font-size:16px;padding:10px 12px;border-radius:10px;border:1.5px solid var(--line);background:var(--paper);color:var(--ink);min-height:48px}
  .msd .file{position:relative;overflow:hidden;display:inline-flex}.msd .file input{position:absolute;inset:0;opacity:0;font-size:200px;cursor:pointer}
  .msd .err{color:var(--hot);font-weight:600}
  .msd .fine{display:grid;grid-template-columns:auto auto auto;gap:6px 10px;align-items:center;justify-content:start;font-size:15px;margin-top:12px}
  .msd .fine button{min-width:52px;padding:4px 10px;min-height:44px}
  .msb{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:8;background:#17140e;color:#fff;border-radius:16px;padding:10px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:640px;margin:0 auto;display:grid;gap:8px}
  .msb[hidden]{display:none}
  .msb .hd{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px;align-items:center}
  .msb .v{width:160px;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:#000;position:relative}
  .msb .v[hidden]{display:none}
  .msb .v iframe,.msb .v>div{position:absolute;inset:0;width:100%;height:100%;border:0}
  .msb .t{min-width:0;font-size:14px;line-height:1.3}.msb .t b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .msb .t span{color:#cfc6b3}
  .msb .c{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  .msb button,.msb select{min-height:46px;background:#d9a536;border:1.5px solid #d9a536;color:#17140e;padding:6px 12px;border-radius:10px;font-weight:700}
  .msb button.s{background:transparent;color:#fff;border-color:#5d5545}
  .msb select{font:inherit;font-weight:700;font-size:15px}
  body.mson{padding-bottom:var(--msb,120px)}`;
  document.head.appendChild(css);
  const dlg = document.createElement('dialog'); dlg.className = 'msd';
  dlg.innerHTML = '<button class="x" aria-label="Stäng">×</button><div class="b" id="msbd"></div>';
  document.body.appendChild(dlg);
  dlg.querySelector('.x').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  const bar = document.createElement('div'); bar.className = 'msb'; bar.hidden = true;
  bar.innerHTML = `<div class="hd"><div class="v" id="msv" hidden></div><div class="t"><b id="mst"></b><span id="mss"></span></div></div>
<div class="c"><button id="msgo">▶ Från början</button><button id="mspp" class="s" aria-label="Pausa">❚❚</button><button id="mstap">Tappa slaget</button><select id="msr" aria-label="Tempo"></select><button class="s" id="msset" aria-label="Inställningar">⚙</button><button class="s" id="msx" aria-label="Stäng spåret">×</button></div>`;
  document.body.appendChild(bar);
  const body = h => { $('msbd').innerHTML = h; };

  // ---------- välja spår ----------
  let P = null, cur = null, rec = null; // spelare, låt, spår
  async function choose(pc, msg = '') {
    if (!dlg.open) dlg.showModal();
    let all = []; try { all = await Tracks.tracks.all(); } catch (e) {}
    body(`<h2>Spela med spår: ${esc(title(pc))}</h2>${msg ? `<p class="err">${esc(msg)}</p>` : ''}
<p>Välj en inspelning av låten. Den spelas här i appen och noterna följer med. Du kan sakta ner utan att tonhöjden ändras.</p>
${all.length ? `<div>${all.map(t => `<div class="tr"><i class="${t.kind === 'yt' ? 'yt' : ''}">${t.kind === 'yt' ? '▶' : '♪'}</i><div><b>${esc(t.name)}</b><span>${t.kind === 'yt' ? 'YouTube' : 'Ljudfil'}</span></div><button data-id="${t.id}">Välj</button></div>`).join('')}</div>` : ''}
<div class="row"><span class="file"><button tabindex="-1">📁 Ny ljudfil</button><input type="file" id="msf" accept="audio/*,.mp3,.m4a,.aac,.wav" aria-label="Välj ljudfil"></span></div>
<form class="row" id="msy"><input type="url" id="msu" placeholder="eller klistra in en YouTube-länk" autocomplete="off" autocapitalize="off" spellcheck="false"><button>Lägg till</button></form>
<p class="mute" style="margin-top:12px">Inspelningar går ofta i en annan tonart än noterna här. Välj gärna en version gjord för saxofon eller ett komp utan melodi.</p>`);
    const pick = id => { const old = cfg(pc); setCfg(pc, { id, start: null, bpm: S.T[pc] || 100, rate: 1, ...(old && old.id === id ? old : {}) }); dlg.close(); ready(pc); };
    $('msbd').querySelectorAll('[data-id]').forEach(b => b.onclick = () => pick(b.dataset.id));
    $('msf').onchange = async () => { const f = $('msf').files[0]; if (!f) return; try { const r = await Tracks.addFile(f); pick(r.id); } catch (e) { choose(pc, 'Filen gick inte att spara.'); } };
    $('msy').onsubmit = async e => { e.preventDefault(); try { const r = await Tracks.addYT($('msu').value); pick(r.id); } catch (er) { choose(pc, er.message); } };
  }

  // ---------- inställningar för synken ----------
  function settings(pc) {
    const c = cfg(pc); if (!c) return choose(pc);
    if (!dlg.open) dlg.showModal();
    body(`<h2>${esc(title(pc))}</h2>
<p><b>${esc(rec ? rec.name : '')}</b></p>
<p>${c.start == null ? 'Inte synkad än. Tryck <b>Från början</b>, och när melodin börjar trycker du på <b>Tappa slaget</b> på varje slag, minst fyra gånger. Då räknar appen ut var noterna ska ligga.' : `Synkad: melodin börjar vid ${(c.start).toFixed(1).replace('.', ',')} s, tempo ${Math.round(c.bpm)}. Finjustera om markeringen ligger före eller efter musiken.`}</p>
${c.start == null ? '' : `<div class="fine"><span>Start</span><button class="sec" data-f="s-">−0,1 s</button><button class="sec" data-f="s+">+0,1 s</button><span>Tempo</span><button class="sec" data-f="b-">−1</button><button class="sec" data-f="b+">+1</button></div>`}
<div class="row">${c.start == null ? '' : '<button class="sec" id="msrs">Synka om</button>'}<button class="sec" id="msch">Byt spår</button><a href="spar.html?t=${esc(c.id)}">Öppna i Egna spår ›</a></div>`);
    $('msch').onclick = () => choose(pc);
    if ($('msrs')) $('msrs').onclick = () => { c.start = null; setCfg(pc, c); taps = []; status(); settings(pc); };
    dlg.querySelectorAll('[data-f]').forEach(b => b.onclick = () => {
      const f = b.dataset.f; if (f === 's-') c.start -= .1; if (f === 's+') c.start += .1; if (f === 'b-') c.bpm -= 1; if (f === 'b+') c.bpm += 1;
      setCfg(pc, c); settings(pc);
    });
  }

  // ---------- spelaren ----------
  async function ready(pc) {
    const c = cfg(pc); if (!c) return choose(pc);
    S.stop();
    if (P && cur === pc && rec && rec.id === c.id) { show(); return; }
    end();
    rec = await Tracks.tracks.get(c.id);
    if (!rec) { ls.del('saxMed-' + pc); return choose(pc, 'Spåret finns inte längre. Välj ett nytt.'); }
    cur = pc; $('mst').textContent = title(pc) + ' · ' + rec.name; $('mss').textContent = 'Laddar…';
    $('msv').hidden = rec.kind !== 'yt'; show();
    try {
      P = await Tracks.player(rec, $('msv'), { state: on => { $('mspp').textContent = on ? '❚❚' : '▶'; $('mspp').setAttribute('aria-label', on ? 'Pausa' : 'Spela'); Sax.busy(on, 'latar'); status(); }, error: m => { $('mss').textContent = m; } });
    } catch (e) { $('mss').textContent = e.message; return; }
    const rs = P.rates(), opts = rs ? rs.filter(r => r >= .25 && r <= 1.25) : [.5, .6, .7, .75, .8, .85, .9, .95, 1, 1.1];
    if (!opts.includes(c.rate)) c.rate = 1;
    $('msr').innerHTML = opts.map(r => `<option value="${r}" ${r === c.rate ? 'selected' : ''}>${Math.round(r * 100)} %</option>`).join('');
    P.rate(c.rate); status();
    if (rec.kind === 'yt') $('mss').textContent = 'Tryck på videon en gång om den inte startar.';
  }
  function show() { bar.hidden = false; document.body.classList.add('mson'); requestAnimationFrame(() => document.body.style.setProperty('--msb', (bar.offsetHeight + 24) + 'px')); }
  function end() {
    cancelAnimationFrame(raf); raf = null; showCnt(0);
    if (P) { P.destroy(); P = null; }
    if (cur) S.mark('');
    cur = null; rec = null; taps = []; bar.hidden = true; document.body.classList.remove('mson'); Sax.busy(false);
  }
  function status() {
    if (!P || !cur) return;
    const c = cfg(cur);
    $('mss').textContent = !P.playing() ? (c.start == null ? 'Tryck Från början och sedan Tappa slaget när melodin börjar' : 'Pausad') : c.start == null ? 'Tryck Tappa slaget på varje slag när melodin börjar' : `Synkad · tempo ${Math.round(c.bpm)}${c.rate !== 1 ? ' · spåret i ' + Math.round(c.rate * 100) + ' %' : ''}`;
    $('mstap').hidden = c.start != null && !taps.length;
  }

  // ---------- inräkning: siffror på inspelningens slag ----------
  function showCnt(n) {
    const el = $('cnt'); if (!el) return;
    if (!n) { el.hidden = true; return; }
    if (el.textContent === String(n) && !el.hidden) return;
    el.hidden = false; el.textContent = n; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
  }

  // ---------- start och följa noterna ----------
  let raf = null, last = '', taps = [];
  function go() {
    if (!P || !cur) return;
    const c = cfg(cur), beat = 60 / c.bpm, bar1 = (songTs(cur) - TL[cur].pick) * beat;
    S.stop();
    // börja en takt före melodin, så att inspelningen räknar in
    P.seek(c.start == null ? 0 : Math.max(0, c.start - bar1)); P.play();
    taps = []; $('mstap').textContent = 'Tappa slaget';
    const first = document.querySelector(`[data-score="${cur}"] .sys`);
    if (first && $('follow').checked) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    loop();
  }
  function loop() {
    cancelAnimationFrame(raf);
    const frame = () => {
      if (!P || !cur) return;
      const c = cfg(cur);
      if (c.start != null && P.playing()) {
        const tl = TL[cur], ts = songTs(cur), pick = tl.pick || 0;
        let b = (P.time() - c.start) / (60 / c.bpm);
        if (b < 0 && b >= -(ts - pick)) showCnt(Math.floor(b + ts - pick) + 1); else showCnt(0);
        if (b >= tl.total) b = b % tl.total; // vers två, tre …
        const o = b >= 0 ? tl.find(x => b >= x.s && b < x.e) : null, k = o ? cur + ':' + o.n.i : '';
        if (k !== last) { last = k; S.mark(k); if (k) S.follow(k); }
      } else showCnt(0);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }
  $('msgo').onclick = go;
  $('mspp').onclick = () => { if (!P) return; if (P.playing()) P.pause(); else { P.play(); loop(); } };
  $('msr').onchange = () => { const c = cfg(cur); c.rate = +$('msr').value; setCfg(cur, c); if (P) P.rate(c.rate); status(); };
  $('msset').onclick = () => cur && settings(cur);
  $('msx').onclick = () => end();
  $('mstap').onclick = () => {
    if (!P || !cur) return;
    const p = P.time();
    if (taps.length && p - taps[taps.length - 1] > 3) taps = []; // ny början
    taps.push(p); $('mstap').textContent = `Tappa slaget (${taps.length})`;
    if (taps.length >= 4) {
      // linjär regression: tap i = start + i*slag (i spårets egen tid)
      const n = taps.length, mx = (n - 1) / 2, my = taps.reduce((a, b) => a + b, 0) / n;
      let num = 0, den = 0; taps.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) ** 2; });
      const beat = num / den, c = cfg(cur);
      c.bpm = 60 / beat; c.start = (my - mx * beat) - TL[cur].first * beat;
      setCfg(cur, c); status(); loop();
    }
  };
  // appens egen melodi stoppar spåret
  document.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => { if (P && P.playing()) P.pause(); }, true));
  document.addEventListener('visibilitychange', () => { if (document.hidden && P && P.kind === 'yt' && P.playing()) P.pause(); });
  document.querySelectorAll('[data-track]').forEach(b => b.onclick = () => (cfg(b.dataset.track) ? ready(b.dataset.track) : choose(b.dataset.track)));
})();
