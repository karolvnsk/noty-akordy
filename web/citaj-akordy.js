// Prečíta fotku skladby s akordmi cez Tesseract priamo v telefóne.
import { pripravStranu, vyrez } from "./obraz.js";
import { jeAkord, jeAkordovy, opravAkord, podielAkordov, zlozSkladbu } from "./skladba.js";
const LIB = new URL("./lib/tesseract/", import.meta.url).href;
const AKORDOVE_ZNAKY = "ABCDEFGHabdegijmnsu#/0123456789+()";

const naSlovo = (w, dx = 0, dy = 0, k = 1) => ({ text: w.text, x0: w.bbox.x0 / k + dx, x1: w.bbox.x1 / k + dx, y0: w.bbox.y0 / k + dy, y1: w.bbox.y1 / k + dy, istota: w.confidence, znaky: w.symbols.map((s) => ({ text: s.text, x0: s.bbox.x0 / k + dx, x1: s.bbox.x1 / k + dx })) });
const riadkyZ = (data) => (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).filter((l) => l.words.length);

/** Strany: fotka (Blob) alebo hotové riadky textu z PDF. Vráti { zapis, riadky }. Fotky sa čítajú po jednej, worker sa na konci ukončí. */
export async function precitajAkordy(fotky, hlas = () => {}) {
  if (!fotky.some((f) => f instanceof Blob)) return zlozSkladbu(fotky.flatMap((r, n) => r.map((x) => ({ ...x, stlpec: `${n}.${x.stlpec}` }))));
  const { default: T } = await import("./lib/tesseract/tesseract.esm.min.js");
  let cast = "";
  hlas("Pripravujem čítanie textu");
  const w = await T.createWorker("slk", 1, { workerPath: LIB + "worker.min.js", corePath: LIB, langPath: LIB, workerBlobURL: false, cacheMethod: "none", gzip: true,
    logger: (m) => { if (m.status === "recognizing text" && cast) hlas(`${cast} ${Math.round(m.progress * 100)} %`); } });
  const vsetky = [];
  try {
    for (const [n, f] of fotky.entries()) {
      if (!(f instanceof Blob)) { vsetky.push(...f.map((x) => ({ ...x, stlpec: `${n}.${x.stlpec}` }))); continue; }
      hlas("Pripravujem fotku"); const platna = await pripravStranu(f);
      for (const [s, platno] of platna.entries()) {
        cast = fotky.length > 1 ? `Čítam stranu ${n + 1} z ${fotky.length}` : "Čítam stranu";
        await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1", tessedit_char_whitelist: "" });
        const { data } = await w.recognize(platno, {}, { blocks: true, text: false });
        const riadky = riadkyZ(data).map((l) => ({ stlpec: `${n}.${s}`, bbox: l.bbox, slova: l.words.map((x) => naSlovo(x)) }));
        cast = ""; hlas("Kontrolujem akordy");
        await w.setParameters({ tessedit_pageseg_mode: "8", tessedit_char_whitelist: AKORDOVE_ZNAKY });
        for (const r of riadky) await spresni(w, platno, r);
        vsetky.push(...riadky); platno.width = platno.height = 0;
      }
    }
  } finally { await w.terminate(); }
  return zlozSkladbu(vsetky);
}

// Miesta s atramentom v riadku: medzera širšia než tretina výšky oddeľuje dva akordy.
function useky(platno, y0, h) {
  const w = platno.width, d = platno.getContext("2d", { willReadFrequently: true }).getImageData(0, y0, w, h).data, von = []; let od = -1, posl = -1;
  for (let x = 0; x < w; x++) { let n = 0; for (let y = 0; y < h; y++) if (d[(y * w + x) * 4] < 130) n++; if (!n) continue; if (od < 0) od = x; else if (x - posl > h * 0.33) { von.push([od, posl + 1]); od = x; } posl = x; }
  if (od >= 0) von.push([od, posl + 1]); return von.filter(([a, b]) => b - a > h * 0.12);
}

// Riadok, ktorý vyzerá na akordy, sa prečíta ešte raz po jednotlivých akordoch a povolené sú len ich znaky.
async function spresni(w, platno, r) {
  const { x0: X0, x1: X1, y0: Y0, y1: Y1 } = r.bbox, podiel = podielAkordov(r.slova), plne = r.slova.reduce((a, s) => a + s.x1 - s.x0, 0) / (X1 - X0);
  if (podiel < 0.35 && !(r.slova.length > 1 && plne < 0.55)) return;
  const y0 = Math.max(0, Y0 - 3), h = Math.min(platno.height, Y1 + 3) - y0, k = Math.max(1, Math.min(3, 60 / h)), nove = [];
  await w.setParameters({ tessedit_pageseg_mode: "7" });
  const o = 20, pas = vyrez(platno, 0, y0, platno.width, h, k, o), cely = await w.recognize(pas, {}, { blocks: true, text: false }); pas.width = 0;
  const znaky1 = r.slova.flatMap((s) => s.znaky), znaky2 = riadkyZ(cely.data).flatMap((l) => l.words).flatMap((x) => naSlovo(x, -o / k, 0, k).znaky);
  await w.setParameters({ tessedit_pageseg_mode: "8" });
  for (const [a, b] of useky(platno, y0, h)) {
    if (b < X0 - h || a > X1 + h) continue;
    const q = vyrez(platno, a - 2, y0, b - a + 4, h, k, 24), { data } = await w.recognize(q); q.width = 0;
    const zo = (z) => z.filter((s) => { const c = (s.x0 + s.x1) / 2; return c >= a - 2 && c <= b + 2; }).map((s) => s.text).join("");
    // tri čítania toho istého akordu hlasujú, pri zhode počtu vyhráva dlhšie (chýbajúca sedmička je častejšia než vymyslená)
    const hlasy = [zo(znaky2), zo(znaky1), data.text.replace(/\s+/g, "")], platne = hlasy.map(opravAkord).filter(jeAkord), pocet = (x) => platne.filter((y) => y === x).length;
    const velke = (x) => (/^[A-H]/.test(x) ? 1 : 0);
    const naj = [...platne].sort((x, y) => pocet(y) - pocet(x) || velke(y) - velke(x) || y.length - x.length)[0];
    const text = naj ?? hlasy.find(Boolean); if (!text) continue;
    nove.push({ text, x0: a, x1: b, y0: Y0, y1: Y1, istota: naj && pocet(naj) >= 2 ? 95 : 40, znaky: [] });
  }
  if (nove.length && jeAkordovy(nove) && podielAkordov(nove) >= podiel) r.slova = nove;
}
