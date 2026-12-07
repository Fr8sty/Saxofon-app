// Delat för alla sidor: offline-stöd, ljud på ljudlöst, valt instrument och övningslogg.
if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}

const Sax = (() => {
  const KEY = 'saxLog';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} };
  const day = (dt = new Date()) => {
    const z = n => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${z(dt.getMonth() + 1)}-${z(dt.getDate())}`;
  };
  const data = () => { const d = load(); d.days = d.days || {}; d.done = d.done || {}; d.goal = d.goal || 15; return d; };

  // Övningstid: räknas medan sidan syns och du har rört appen eller ljud spelas de senaste 2 minuterna.
  let lastAct = Date.now(), busy = false;
  const act = () => { lastAct = Date.now(); };
  ['pointerdown', 'keydown', 'touchstart'].forEach(e => addEventListener(e, act, { passive: true }));
  setInterval(() => {
    if (document.hidden) return;
    if (!busy && Date.now() - lastAct > 120000) return;
    const d = data(), k = day();
    d.days[k] = (d.days[k] || 0) + 10;
    save(d);
  }, 10000);

  function streak(d = data()) {
    let n = 0; const t = new Date();
    if (!(d.days[day(t)] >= 60)) t.setDate(t.getDate() - 1); // dagen är inte slut än
    while (d.days[day(t)] >= 60) { n++; t.setDate(t.getDate() - 1); }
    return n;
  }

  // Valt instrument delas mellan sidorna.
  addEventListener('DOMContentLoaded', () => {
    const s = document.getElementById('inst');
    if (!s) return;
    try { const v = localStorage.getItem('saxInst'); if (v && [...s.options].some(o => o.value === v)) s.value = v; } catch (e) {}
    s.addEventListener('change', () => { try { localStorage.setItem('saxInst', s.value); } catch (e) {} });
  });

  return {
    data, save, day, streak,
    busy(v) { busy = v; if (v) act(); },
    done(id, v) { const d = data(); if (v === undefined) return !!d.done[id]; if (v) d.done[id] = day(); else delete d.done[id]; save(d); },
  };
})();
