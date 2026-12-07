// Delat för alla sidor: offline-stöd och ljud även när iPhone står på ljudlöst.
if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
