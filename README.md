# Saxofon

Övningsapp för saxofon som webbapp (PWA). Öppna sidan i Safari på iPhone, tryck på dela-knappen och välj "Lägg till på hemskärmen".

- `index.html`: startmeny
- `notlasning.html`: notläsning, greppschema för hela registret och quiz
- `latar.html`: uppvärmning och låtar, med "Spela med spår" där noterna följer en egen ljudfil eller YouTube-video (`medspel.js`)
- `spar.html`: egna spår (ljudfiler och YouTube-länkar), tempo utan tonhöjdsändring och A–B-loop
- `inspelning.html`: spela in dig själv, lyssna direkt och se tonhöjdskurvan
- `metronom.html`, `stamapparat.html`: verktyg
- `framsteg.html`: övningslogg per dag och aktivitet, dagsmål, streak och påminnelse (kalender och ikonsiffra)
- `app.js`: delat för alla sidor (övningslogg, valt instrument)
- `tracks.js`: lagring i IndexedDB och spelare för ljudfil/YouTube
- `grepp.js`: greppen för varje skriven ton och ritningen av dem
- `pitch.js`: tonigenkänning
- `sw.js`: offline-stöd. Höj `VERSION` när filer ändras.
