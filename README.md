# Noty a akordy

Webová aplikácia pre telefón: odfotíš skladbu, prečíta sa priamo v prehliadači, opravíš ju, transponuješ a uložíš PDF. Bez súhlasu nič neposiela.

- **Akordy:** čítanie cez Tesseract.js, slovenský (H, B) aj anglický zápis, transpozícia, opravy, uložené skladby, PDF.
- **Posielanie (nepovinné):** kto dostane prístupový kód a súhlasí, tomu sa fotky, výsledky a opravy uložia na Google Drive správcu. Prijíma ich skript v priečinku `drive`, ktorý si správca nasadí vo vlastnom účte.
- **Spevník:** priečinky Žalmy, Aleluja a Sekvencie; hotové prepisy sa stiahnu zo súkromného úložiska alebo vložia zo súboru, transponujú sa bez čítania z fotky. Aplikácia ani tento repozitár žiadne žalmy neobsahujú.
- **Noty:** všetky hlasy v oboch osnovách, žalmy s recitačnými notami, transpozícia, text piesne pod notami, opravy nôt aj textu, PDF a MusicXML.

Čítanie nôt stojí na [homr](https://github.com/liebharc/homr) a [homr-web](https://github.com/jymen/homr-web), preto má celá aplikácia licenciu **AGPL-3.0** (súbor LICENSE).

## Čím sa líši od homr-web
- Každý model beží vo vlastnom workeri, ktorý sa po práci ukončí. V pamäti je vždy len jeden.
- Osnovy hľadá vlastný program (`web/osnovy.js`) bez modelu a bez OpenCV, takže zvládne aj otočenú stranu a rôzne zoskupenia osnov.
- Výsledok modelu sa porovná s tým, čo je vidno v obraze (`web/hlavicky.js`, `web/zluc.js`): výšky, posuvky a recitačné noty.
- Takty, transpozíciu a MusicXML robí `web/partitura.js`, noty kreslí Verovio vo vlastnom workeri.
- Strop pamäte WebAssembly je 1 GB namiesto 4 GB.
- Malé obrázky sa pred čítaním zväčšia.
- Tabulatúry a text sa nečítajú.

## Príkazy (Node.js 26)
- `npm ci --ignore-scripts` stiahne knižnice
- `node nastroje/priprav-kniznice.mjs` pripraví `web/lib`
- `node nastroje/server.mjs` spustí stránku na http://localhost:8123
- `node --test testy/` skontroluje transpozíciu a zápis akordov
- `node nastroje/server-skusky.mjs` a stránka `/nastroje/skuska-akordov.html` skúšajú čítanie akordov
- `node nastroje/skuska-aplikacie.mjs <priečinok>` prejde celú aplikáciu v Chrome
- `node nastroje/skuska-zberu.mjs <priečinok>` skúša posielanie s náhradným Drive
- `node nastroje/skuska-pdf.mjs <priečinok>` skúša rôzne druhy PDF

Na hosting patrí priečinok `web`.

## Použité diela
| Dielo | Licencia |
|---|---|
| homr (modely), homr-web | AGPL-3.0 |
| Tesseract.js a jadro | Apache-2.0 |
| PDF.js (pdfjs-dist) | Apache-2.0, dekodéry a písma v priečinku lib/pdfjs majú vlastné licencie |
| slovenské dáta pre Tesseract | MIT (balík @tesseract.js-data/slk) |
| ONNX Runtime Web | MIT |
| Verovio | LGPL-3.0 (zdrojový kód: https://github.com/rism-digital/verovio) |
| delaunator | ISC |
| robust-predicates | Unlicense |
## Noty písané rukou

Číta ich `web/rukopis.js` s malými sieťami v `web/rukopis.bin` (hlavičky, zástavky, bodky, posuvky). Text piesne pri nich nečíta.

Skúška celej aplikácie: `node nastroje/skuska-aplikacie.mjs <výstupy> <obrázok> f-rukou`

## Akordy písané rukou
Tlačený text a akordy dopísané farebným perom (modrým, červeným) sa oddelia podľa farby (`web/obraz.js`). Rovnaké tvary sa zoskupia a používateľ raz napíše, čo znamenajú (`web/ruka.js`). Ukážky písma ostávajú v telefóne a v zálohe. Ceruzka sa oddelí podľa toho, že je bledšia než tlač. Sýte čierne pero na čiernej tlači sa takto oddeliť nedá. Farebné tlačené akordy vyvýšené priamo v riadku sa priradia k slovu, ktoré za nimi nasleduje.

Skúška: `node nastroje/skuska-rukopisu.mjs <výstupy> <pravda.json>`

Čierne akordy vytlačené v riadku ako horný index sa oddelia podľa toho, že stoja vyššie než spodok okolitých písmen. Slovo, ktoré akord rozdelil, sa znova spojí.

Tlačené akordy, ktoré sú perom prečiarknuté a nahradené novými, sa vynechajú spolu so zátvorkami a poznámkami vpravo od textu. Pero sa tu oddeľuje po bodoch podľa vyhladenej farby, takže sa môže dotýkať tlače.

Pero a ceruzka môžu byť na jednej strane naraz: najprv sa oddelí pero podľa farby, potom bledé ťahy ceruzky. Vsuvkové značky „V“ sa zmažú a akord dotýkajúci sa písmena sa odreže nad riadkom.

Každý riadok nôt sa číta trikrát z mierne upravených kópií a o rozdieloch rozhoduje väčšina (`web/hlasuj.js`). Slohy vytlačené bez nôt pod poslednou osnovou číta Tesseract.js.

## Omša

Sekcia OMŠA pripraví kroky omše podľa dňa a obdobia (`web/omsa.js`, `web/zaradenie.js`), ukáže ich na celú obrazovku a dá sa ovládať šípkami alebo pedálom (`web/omsa-obrazovka.js`). Hviezdičky, moje tóniny a omše sú v samostatnej databáze v zariadení (`web/moje.js`). Skúška: `node nastroje/skuska-omse.mjs <priečinok>`. Skúšobnú adresu pripraví `nastroje/skusobna-verzia.sh`.
