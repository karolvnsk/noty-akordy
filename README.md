# Čítačka nôt

Prečíta noty z fotky priamo v prehliadači a vráti MusicXML. Nič neposiela na server.

Stojí na [homr](https://github.com/liebharc/homr) a [homr-web](https://github.com/jymen/homr-web), preto má licenciu **AGPL-3.0** (súbor LICENSE).

## Čím sa líši od homr-web
- Každý model beží vo vlastnom workeri, ktorý sa po práci ukončí. V pamäti je vždy len jeden.
- OpenCV sa po každom kroku tiež uvoľní.
- Strop pamäte WebAssembly je 1 GB namiesto 4 GB.
- Malé obrázky sa pred čítaním zväčšia.
- Tabulatúry a text sa nečítajú.

## Príkazy (Node.js 26)
- `npm ci --ignore-scripts` stiahne knižnice
- `node nastroje/priprav-kniznice.mjs` pripraví `web/lib`
- `node nastroje/server.mjs` spustí stránku na http://localhost:8123
- `node nastroje/meranie/meraj.mjs <priečinok> lahka <obrázok>` zmeria pamäť

Na hosting patrí priečinok `web`.

## Použité diela
| Dielo | Licencia |
|---|---|
| homr (modely), homr-web | AGPL-3.0 |
| ONNX Runtime Web | MIT |
| OpenCV.js (@techstark/opencv-js) | Apache-2.0 |
| delaunator | ISC |
| robust-predicates | Unlicense |