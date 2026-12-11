// Delat för alla sidor: offline-stöd, ljud på ljudlöst, valt instrument, övningslogg och påminnelse på ikonen.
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
  const data = () => { const d = load(); d.days = d.days || {}; d.done = d.done || {}; d.goal = d.goal || 15; d.kinds = d.kinds || {}; return d; };

  // Övningstid: räknas medan sidan syns och du har rört appen eller ljud spelas de senaste 2 minuterna.
  // Tiden sparas per dag och per aktivitet (låtar, metronom, egna spår, stämapparat, inspelning, notläsning).
  const PAGE = { latar: 'latar', metronom: 'metronom', stamapparat: 'stam', notlasning: 'noter', spar: 'spar', inspelning: 'insp' };
  const page = PAGE[(location.pathname.split('/').pop() || '').replace('.html', '')] || 'annat';
  let lastAct = Date.now(), busy = false, kind = page;
  const act = () => { lastAct = Date.now(); };
  ['pointerdown', 'keydown', 'touchstart'].forEach(e => addEventListener(e, act, { passive: true }));
  setInterval(() => {
    if (document.hidden) return;
    if (!busy && Date.now() - lastAct > 120000) return;
    const d = data(), k = day(), w = busy ? kind : page;
    d.days[k] = (d.days[k] || 0) + 10;
    const a = d.kinds[k] = d.kinds[k] || {};
    a[w] = (a[w] || 0) + 10;
    save(d);
    badge(d);
  }, 10000);

  // Påminnelse på appikonen: en etta tills dagens mål är nått (kräver tillåtna notiser på iPhone).
  function badge(d = data()) {
    try {
      if (!d.badge || !('setAppBadge' in navigator)) return;
      if ((d.days[day()] || 0) / 60 >= d.goal) navigator.clearAppBadge().catch(() => {}); else navigator.setAppBadge(1).catch(() => {});
    } catch (e) {}
  }
  addEventListener('load', () => badge());
  addEventListener('pagehide', () => badge());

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
    busy(v, k) { busy = v; if (k) kind = k; else if (!v) kind = page; if (v) act(); },
    badge,
    KINDS: { latar: 'Låtar', spar: 'Egna spår', metronom: 'Metronom', stam: 'Stämapparat', insp: 'Inspelning', noter: 'Notläsning', annat: 'Övrigt' },
    done(id, v) { const d = data(); if (v === undefined) return !!d.done[id]; if (v) d.done[id] = day(); else delete d.done[id]; save(d); },
  };
})();
