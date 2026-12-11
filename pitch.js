// Tonigenkänning med autokorrelation (samma metod som stämapparaten). Ger frekvens i Hz, eller -1 vid tystnad/brus.
const Pitch = (() => {
  function detect(b, sr, fmin = 45) {
    let e0 = 0; for (let i = 0; i < b.length; i++) e0 += b[i] * b[i];
    const rms = Math.sqrt(e0 / b.length); if (rms < .012) return -1;
    const n = b.length, maxLag = Math.min(n - 1, Math.floor(sr / fmin)), minLag = Math.floor(sr / 1400), c = new Float32Array(maxLag + 1);
    for (let l = minLag; l <= maxLag; l++) { let s = 0; for (let i = 0; i < n - l; i++) s += b[i] * b[i + l]; c[l] = s; }
    let d = minLag; while (d < maxLag - 1 && c[d] > c[d + 1]) d++;
    let mv = -1, mp = -1; for (let i = d; i < maxLag; i++) if (c[i] > mv) { mv = c[i]; mp = i; }
    if (mp < 1 || mv / e0 < .3) return -1; // för brusigt för att vara en ton
    const y1 = c[mp - 1], y2 = c[mp], y3 = c[mp + 1] || y2, a = (y1 + y3 - 2 * y2) / 2, bb = (y3 - y1) / 2;
    return sr / (a ? mp - bb / (2 * a) : mp);
  }
  // Klingande MIDI-tal med decimaler (69 = A4)
  const midi = (f, a4 = 440) => 69 + 12 * Math.log2(f / a4);
  return { detect, midi };
})();
