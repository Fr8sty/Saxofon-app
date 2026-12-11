// Greppschema för saxofon: vilka klaffar som trycks för varje skriven ton, och en ritning av dem.
// Används av notläsningen, stämapparaten och inspelningen. Tonerna är skrivna toner (MIDI), samma på alla saxar.
const Grepp = (() => {
  const NM = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
  const name = m => NM[((m % 12) + 12) % 12];
  const L = ['L1', 'L2', 'L3'], R = ['R4', 'R5', 'R6'];
  const low = [...L, ...R];
  // grundregistret, låga B♭ till C♯ i mitten
  const T = {
    58: [...low, 'lbb'], 59: [...low, 'lb'], 60: [...low, 'lc'], 61: [...low, 'lcs'], 62: low, 63: [...low, 'es'],
    64: [...L, 'R4', 'R5'], 65: [...L, 'R4'], 66: [...L, 'R5'], 67: L, 68: [...L, 'gs'], 69: ['L1', 'L2'],
    70: ['L1', 'bis'], 71: ['L1'], 72: ['L2'], 73: [],
  };
  // övre oktaven: samma grepp plus oktavklaffen
  for (let m = 62; m <= 73; m++) T[m + 12] = ['oct', ...T[m]];
  // handflateklaffarna och sidoklaffarna
  T[86] = ['oct', 'pD']; T[87] = ['oct', 'pD', 'pEb']; T[88] = ['oct', 'pD', 'pEb', 'sE'];
  T[89] = ['oct', 'pD', 'pEb', 'sE', 'pF']; T[90] = ['oct', 'pD', 'pEb', 'sE', 'pF', 'hFs'];
  const ALT = {
    66: 'Det finns också ett grepp med höger ringfinger i stället för långfingret, men långfingret ger renast ton.',
    70: 'Andra grepp för B♭: pekfingret plus höger pekfinger (1 + 4), eller B-greppet plus sidoklaffen B♭ med höger hand.',
    72: 'Alternativ: B-greppet plus sidoklaffen C med höger hand. Bra mellan B och C snabbt.',
    73: 'C♯ i mitten låter lätt högt och tunt. Pröva att lägga ner höger hands fingrar för att sänka den.',
    82: 'Samma alternativ som för B♭ i nedre oktaven, plus oktavklaffen.',
    84: 'Alternativ: B-greppet plus oktavklaffen och sidoklaffen C.',
    90: 'Höga F♯ kräver en F♯-klaff som inte alla saxar har. Utan den får du pröva alternativgrepp med din lärare.',
  };
  const WORD = {
    bis: 'bis-klaffen (vänster pekfinger)', gs: 'G♯-klaffen (vänster lillfinger)', lcs: 'låga C♯-klaffen (vänster lillfinger)',
    lb: 'låga B-klaffen (vänster lillfinger)', lbb: 'låga B♭-klaffen (vänster lillfinger)', es: 'E♭-klaffen (höger lillfinger)',
    lc: 'låga C-klaffen (höger lillfinger)', pD: 'handflateklaffen D', pEb: 'handflateklaffen E♭', pF: 'handflateklaffen F',
    sE: 'sidoklaffen höga E (höger hand)', sC: 'sidoklaffen C (höger hand)', sBb: 'sidoklaffen B♭ (höger hand)', hFs: 'höga F♯-klaffen (höger hand)',
  };
  const get = m => T[m] || null;
  const words = ks => {
    if (!ks) return 'inget vanligt grepp';
    const a = [];
    if (ks.includes('oct')) a.push('oktavklaffen (vänster tumme)');
    const l = L.filter(k => ks.includes(k)).map(k => k[1]), r = R.filter(k => ks.includes(k)).map(k => k[1]);
    if (l.length) a.push('vänster ' + l.join(' ')); if (r.length) a.push('höger ' + r.join(' '));
    Object.keys(WORD).forEach(k => { if (ks.includes(k)) a.push(WORD[k]); });
    return a.length ? a.join(', ') : 'inga klaffar alls, helt öppet';
  };
  // Ritning: vänster hand överst (1–3), höger hand under (4–6). Små klaffar röda när de trycks.
  function svg(ks, o = {}) {
    ks = ks || [];
    const on = k => ks.includes(k), ink = 'var(--ink)', hot = 'var(--hot)', mute = 'var(--mute)';
    const main = (k, y) => `<circle cx="46" cy="${y}" r="12" fill="${on(k) ? ink : 'none'}" stroke="${ink}" stroke-width="2.2"/>`;
    const key = (k, x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${on(k) ? hot : 'none'}" stroke="${on(k) ? hot : mute}" stroke-width="1.6"/>`;
    let g = `<ellipse cx="12" cy="30" rx="7" ry="11" fill="${on('oct') ? hot : 'none'}" stroke="${on('oct') ? hot : mute}" stroke-width="2"/>`;
    g += key('pD', 70, 6, 16, 9) + key('pEb', 70, 18, 16, 9) + key('pF', 70, 30, 16, 9);
    g += main('L1', 30) + main('L2', 64) + main('L3', 98);
    g += `<circle cx="46" cy="47" r="4.5" fill="${on('bis') ? hot : 'none'}" stroke="${on('bis') ? hot : mute}" stroke-width="1.6"/>`;
    g += key('gs', 68, 92, 16, 9) + key('lcs', 68, 104, 16, 9) + key('lb', 68, 116, 16, 9) + key('lbb', 68, 128, 16, 9);
    g += `<line x1="24" x2="66" y1="143" y2="143" stroke="${mute}" stroke-width="2" stroke-dasharray="3 4"/>`;
    g += key('sE', 6, 152, 9, 16) + key('sC', 6, 172, 9, 16) + key('sBb', 6, 192, 9, 16) + key('hFs', 70, 160, 16, 9);
    g += main('R4', 166) + main('R5', 200) + main('R6', 234);
    g += key('es', 68, 238, 16, 9) + key('lc', 68, 250, 16, 9);
    const lab = o.label || 'Grepp: ' + words(ks);
    return `<svg class="${o.cls || 'dia'}" viewBox="0 0 92 262" role="img" aria-label="${lab}">${g}</svg>`;
  }
  return { T, ALT, NM, name, get, words, svg, low: 58, high: 90 };
})();
