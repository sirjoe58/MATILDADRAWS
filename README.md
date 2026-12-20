# Matilda Draws

Impara a disegnare i volti col **metodo Loomis**, passo dopo passo. App per **Windows** e **Android**.

## Cosa fa
- **Loomis**: carichi la foto di un volto e l'app la trasforma in una lezione in 8 passi
  (sfera del cranio → piani laterali → linea centrale → linea delle sopracciglia → tre fasce del viso →
  mascella e mento → lineamenti → rifinitura). Il riconoscimento del volto funziona **offline**.
  Puoi regolare a mano rotazione, inclinazione e dimensione della costruzione.
- **Disegna**: foglio con livelli sopra un riferimento (foto, guida Loomis o immagine) che non viene salvato né stampato.
  Matita, penna, pennarello, pennello morbido, carboncino, aerografo, gomme, secchiello, linea, rettangolo, cerchio,
  testo, contagocce; pressione della penna, stabilizzatore, simmetria, griglia, annulla/ripeti.
  Effetti: bianco e nero, seppia, colori vivaci, negativo, acquerello, schizzo a matita, carboncino, fumetto/manga,
  pop art, mezzitoni, neon, rilievo, ripassa contorni, sfumato, pixel art, pergamena.
  Salva PNG (con carta o trasparente), stampa, e riapri i disegni da "I miei lavori".
- **Ricalco**: un'immagine semitrasparente da ricalcare, sullo schermo (anche con tavoletta grafica)
  o sopra la fotocamera puntata sul foglio. Viste: originale, solo contorni, bianco e nero; griglia, specchio, blocco.
- **Modelli**: 10 teste già costruite in varie posizioni (frontale, tre quarti, profilo, dall'alto, dal basso).
- **I miei lavori**: le lezioni salvate restano sul dispositivo.
- Esporta il passo corrente o la **scheda con tutti gli 8 passi** in PNG.

## Compilare
- Windows: `npm ci` poi `npx electron-builder --win nsis portable --x64`
- Android: `npm ci`, `npx cap sync android`, poi `cd android && ./gradlew assembleDebug`
- Su GitHub: quando cambia la versione in package.json il workflow pubblica la Release con installer Windows, versione portable e APK.

Riconoscimento del volto: [@vladmandic/face-api](https://github.com/vladmandic/face-api) (licenza MIT).
