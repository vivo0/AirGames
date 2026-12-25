# Zwip

Giochi da browser che si comandano davanti alla webcam. Per ora sono cinque: **Macedonia** (si taglia la frutta
con un dito), **Dodgeball** (si schivano le palle con la faccia), **Portiere** (si parano i tiri con le mani),
**Testate** (pallavolo di testa per due) e **Pompieri** (in due, una mano a testa, si regge il telo per chi salta).

    npm install
    npm run dev

Il riconoscimento di mani e volto (MediaPipe) gira nel browser: il video non lascia il computer.
Fuori da `localhost` la webcam funziona solo in https.

## Aggiungere un gioco

1. Crea `src/games/<nome>/index.ts` ed esporta un `GameInfo` (vedi `src/games/types.ts`).
   Ogni gioco può avere più modalità (`modes`), con la home che mostra un pulsante per ciascuna.
2. Aggiungilo alla lista in `src/games/registry.ts`: home, webcam, mouse e pausa funzionano già.

A ogni fotogramma il gioco riceve le dita in `update(dt, fingers)`: `finger.tip` è la posizione
(per schivare o puntare), `finger.fresh` i tratti appena percorsi (per tagliare o colpire).
Con `face: true` nella modalità arriva invece il volto: `finger.tip` è il centro e `finger.radius` il raggio.
Per giocare in due con la faccia si aggiunge `faces: 2`.
Con `palm: true` arriva la mano aperta: `finger.tip` è il centro della mano, `finger.radius` la sua grandezza.

Per quello che vola verso chi gioca c'è `src/games/flight.ts`, che calcola la prospettiva.
