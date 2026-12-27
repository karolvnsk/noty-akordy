// Prečíta fotku skladby s akordmi cez Tesseract priamo v telefóne.
import { pripravStranu, vyrez, tvary } from "./obraz.js";
import { rozdiel, znakyPera } from "./ruka.js";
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
      for (const [s, { text: platno, pero, horne, diery }] of platna.entries()) {
        cast = fotky.length > 1 ? `Čítam stranu ${n + 1} z ${fotky.length}` : "Čítam stranu";
        let znaky = null;
        const vrat = (zoznam) => { const c = platno.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "multiply"; for (const k of zoznam) c.drawImage(pero, k.x0 - 3, k.y0 - 3, k.x1 - k.x0 + 7, k.y1 - k.y0 + 7, k.x0 - 3, k.y0 - 3, k.x1 - k.x0 + 7, k.y1 - k.y0 + 7); c.globalCompositeOperation = "source-over"; };
        if (pero && horne) { // akordy v hornom indexe: čo sa nedá prečítať ako akord, vráti sa do textu
          hlas("Čítam akordy v riadku"); const z = znakyPera(pero), slova = await citajPero(w, pero); await precitajTlac(w, pero, z, slova);
          const dobre = z.filter((k) => /^[A-H]/.test(k.tlac) && jeAkord(k.tlac)), ine = z.filter((k) => !dobre.includes(k)); if (dobre.length >= 3 && dobre.length >= z.length * 0.5) { znaky = dobre; vrat(ine); } else vrat(z); pero.width = 0;
        } else if (pero) { hlas("Hľadám akordy písané perom"); const z = znakyPera(pero); const tlac = await suTlacene(w, pero, z); if (tlac && vRiadku(platno, z)) { await precitajTlac(w, pero, z, tlac); znaky = z; } else if (tlac) vrat([{ x0: 3, y0: 3, x1: pero.width - 4, y1: pero.height - 4 }]); else znaky = z.map((k) => ({ ...k, nahlad: nahladZnaku(pero, k) })); pero.width = 0; }
        await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1", tessedit_char_whitelist: "" });
        const { data } = await w.recognize(platno, {}, { blocks: true, text: false });
        const riadky = riadkyZ(data).map((l) => ({ stlpec: `${n}.${s}`, bbox: l.bbox, istota: l.confidence, slova: l.words.map((x) => naSlovo(x)) }));
        cast = ""; hlas("Kontrolujem akordy");
        await w.setParameters({ tessedit_pageseg_mode: "8", tessedit_char_whitelist: AKORDOVE_ZNAKY });
        for (const r of riadky) await spresni(w, platno, r);
        const dobre = riadky.filter((r) => jeAkordovy(r.slova) || r.istota >= 55 || r.istota >= 35 && r.slova.some((x) => x.istota > 70 && x.text.replace(/[^\p{L}]/gu, "").length >= 4)); // smeti z okolia papiera
        if (diery?.length) { for (const r of dobre.filter((r) => jeAkordovy(r.slova))) dobre.splice(dobre.indexOf(r), 1); priradDiery(dobre, diery, znaky ?? []); } if (znaky && !horne) for (const r of dobre.filter((r) => jeAkordovy(r.slova) && r.slova.filter((s) => s.istota < 90).length > r.slova.length / 2)) dobre.splice(dobre.indexOf(r), 1); // zvyšky ťahov, nie tlačené akordy
        vsetky.push(...(znaky ? pripojZnaky(dobre, znaky, `${n}.${s}`) : dobre)); platno.width = platno.height = 0;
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

async function citajPero(w, pero) {
  await w.setParameters({ tessedit_pageseg_mode: "6", tessedit_char_whitelist: AKORDOVE_ZNAKY, preserve_interword_spaces: "1" });
  const { data } = await w.recognize(pero, {}, { blocks: true }); return data.blocks.flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
}

// Farebne vytlačené akordy (napríklad modré) sa čítajú ako tlač. Tlač prečíta Tesseract po celých riadkoch s istotou, rukopis nie.
async function suTlacene(w, pero, znaky) {
  if (!znaky.length) return [];
  const slova = await citajPero(w, pero);
  const iste = slova.filter((s) => s.confidence >= 70 && /^[A-H]/.test(s.text) && jeAkord(opravAkord(s.text))), kryte = znaky.filter((k) => iste.some((s) => { const x = (k.x0 + k.x1) / 2, y = (k.y0 + k.y1) / 2; return x >= s.bbox.x0 && x <= s.bbox.x1 && y >= s.bbox.y0 && y <= s.bbox.y1; }));
  // rovnaké tlačené akordy majú takmer rovnaký tvar, písané sa vždy trochu líšia
  const kto = znaky.map((k) => { let naj = 1; for (const q of znaky) if (q !== k) naj = Math.min(naj, rozdiel(k.tvar, q.tvar)); return naj; }).sort((a, b) => a - b), rovnake = kto[Math.floor(kto.length / 2)] < 0.022;
  if (kryte.length >= znaky.length * (rovnake || znaky.length < 5 ? 0.4 : 0.65)) return iste;
  // odhad pre obrazovku s otázkami
  await w.setParameters({ tessedit_pageseg_mode: "8" });
  for (const k of znaky) { const h = k.y1 - k.y0 + 1, q = vyrez(pero, k.x0 - 2, k.y0 - 2, k.x1 - k.x0 + 5, h + 4, Math.max(1, Math.min(3, 50 / h)), 24), { data: d } = await w.recognize(q); q.width = 0; const x = opravAkord(d.text.replace(/\s+/g, "")); if (d.confidence >= 75 && jeAkord(x)) k.tip = x; }
  return false;
}

// Stoja akordy priamo v riadku textu, len trochu vyššie ako slovo, ku ktorému patria?
function vRiadku(platno, znaky) {
  const p = tvary(platno).zoznam.filter((k) => k.n > 30), v = p.map((k) => k.y1 - k.y0 + 1).sort((a, b) => a - b)[Math.floor(p.length / 2)] ?? 0;
  return znaky.filter((k) => p.some((q) => q.y1 - q.y0 > v * 0.6 && q.x0 - k.x1 > -v * 0.3 && q.x0 - k.x1 < v * 2.5 && Math.min(q.y1, k.y1) - Math.max(q.y0, k.y0) > (k.y1 - k.y0) * 0.12 && (q.y0 + q.y1) / 2 - (k.y0 + k.y1) / 2 < v * 1.3)).length > znaky.length * 0.5;
}

// Každý akord sa prečíta trikrát (celý riadok, výrez ako riadok, výrez ako slovo) a rozhodne väčšina.
async function precitajTlac(w, pero, znaky, slova) {
  for (const k of znaky) {
    const hlasy = slova.filter((s) => (k.x0 + k.x1) / 2 >= s.bbox.x0 && (k.x0 + k.x1) / 2 <= s.bbox.x1 && (k.y0 + k.y1) / 2 >= s.bbox.y0 && (k.y0 + k.y1) / 2 <= s.bbox.y1).map((s) => ({ t: opravAkord(s.text), c: s.confidence })), h = k.y1 - k.y0 + 1;
    for (const rezim of ["7", "8"]) { await w.setParameters({ tessedit_pageseg_mode: rezim }); const q = vyrez(pero, k.x0 - 2, k.y0 - 2, k.x1 - k.x0 + 5, h + 4, Math.max(0.6, Math.min(3, 45 / h)), 24), { data } = await w.recognize(q); q.width = 0; hlasy.push({ t: opravAkord(data.text.replace(/\s+/g, "")), c: data.confidence }); }
    const body = new Map(); for (const x of hlasy) if (jeAkord(x.t)) body.set(x.t, (body.get(x.t) ?? 0) + 50 + x.c);
    const [naj] = [...body].sort((a, b) => b[1] - a[1]); k.tlac = naj?.[0] ?? (hlasy[0].t || "?"); k.neiste = !naj || naj[1] < 180;
  }
}

function nahladZnaku(pero, k) { const w = k.x1 - k.x0 + 1, h = k.y1 - k.y0 + 1, q = vyrez(pero, k.x0, k.y0, w, h, 56 / Math.max(w, h), 8), u = q.toDataURL("image/png"); q.width = 0; return u; }

// Kde bol prečiarknutý akord, tam sa rozdelené slovo znova spojí. Nový akord napísaný tesne pri ňom patrí k slabike za ním.
function priradDiery(riadky, diery, znaky) {
  for (const d of diery) { const x = (d.x0 + d.x1) / 2, y = (d.y0 + d.y1) / 2, h = d.y1 - d.y0; let naj = null;
    for (const r of riadky) { const s = r.slova.reduce((a, b) => (Math.max(b.x0 - x, x - b.x1, 0) < Math.max(a.x0 - x, x - a.x1, 0) ? b : a)), m = Math.abs((s.y0 + s.y1) / 2 - y); if (m < h && (!naj || m < naj.m)) naj = { m, r }; }
    if (naj) (naj.r.diery ??= []).push(d);
    const k = znaky.filter((k) => k.za === undefined && Math.max(k.x0 - d.x1, d.x0 - k.x1) < h * 0.7 && y - (k.y0 + k.y1) / 2 > -h * 0.3 && y - (k.y0 + k.y1) / 2 < h * 2).sort((a, b) => Math.abs(a.x0 - d.x1) - Math.abs(b.x0 - d.x1))[0]; if (k) k.za = d.x1; }
}

// Každý znak patrí k najbližšiemu riadku textu pod ním. Rad znakov bez textu ostane ako samostatný riadok akordov.
function pripojZnaky(riadky, znaky, stlpec) {
  const texty = riadky.filter((r) => !jeAkordovy(r.slova)), vysky = texty.flatMap((r) => r.slova.map((s) => s.y1 - s.y0)).sort((a, b) => a - b), v = vysky[Math.floor(vysky.length / 2)] ?? 40, volne = [];
  for (const k of znaky) { const x = (k.x0 + k.x1) / 2, y = (k.y0 + k.y1) / 2; let naj = null;
    for (const r of texty) { const s = r.slova.reduce((a, b) => (Math.max(b.x0 - x, x - b.x1, 0) < Math.max(a.x0 - x, x - a.x1, 0) ? b : a)), d = (s.y0 + s.y1) / 2 - y; if (d > (k.tlac ? 0 : v * 0.3) && d < v * 3.2 && (!naj || d < naj.d)) naj = { d, r }; }
    if (naj) (naj.r.rukou ??= []).push(k); else volne.push(k); }
  // osamotený znak vysoko nad riadkom (akord dopísaný nad iný akord) patrí k najbližšiemu riadku pod ním
  for (const k of [...volne]) { if (k.x1 - k.x0 < v * 0.4) { volne.splice(volne.indexOf(k), 1); continue; } const y = (k.y0 + k.y1) / 2; if (volne.some((q) => q !== k && Math.abs((q.y0 + q.y1) / 2 - y) < v)) continue; const r = texty.map((r) => ({ r, d: r.bbox.y0 - y })).filter((q) => q.d > 0 && q.d < v * 5).sort((a, b) => a.d - b.d)[0]; if (r) { (r.r.rukou ??= []).push(k); volne.splice(volne.indexOf(k), 1); } }
  const rady = []; for (const k of volne.sort((a, b) => a.y0 - b.y0)) { const r = rady.at(-1); if (r && k.y0 < r.at(-1).y1 - v * 0.2) r.push(k); else rady.push([k]); }
  const von = [...riadky]; for (const r of rady) if (r.length > 1) von.push({ stlpec, slova: [], rukou: r, bbox: { y0: r[0].y0 } });
  return von.sort((a, b) => a.bbox.y0 - b.bbox.y0);
}
