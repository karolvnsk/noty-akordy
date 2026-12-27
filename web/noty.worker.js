// Vlastná práca s obrazom nôt: nájdenie osnov, výrezy a spojenie s čítaním modelu.
import { narovnaj, neprazdne, vyrovnaj, vystrihni, zoskup } from "./osnovy.js";
import { upravZnacky } from "./znacky.js";
import { zluc } from "./zluc.js";
import { kopie, spojCitania } from "./hlasuj.js";
import { najdiObluky, predely } from "./obluky.js";
import { osnovaSloh, pasMedzi, pasSloh, pasyTextu, priradText } from "./text-not.js";
import { spojSustavy, zlozSustavu } from "./partitura.js";
import { doplnZalm } from "./zalm-noty.js";
import { hlavneOsnovy, kusyStrany } from "./zalm-strana.js";
import { SIRKA, VYSKA, bodyToniny, hlavicky, nacitajVahy, precitajRiadok, toninaRiadka, zmensi } from "./rukopis.js";

/** Oblúčiky a krátke predely riadka i. Predel sa zapíše k vrchnej note pred ním, pokiaľ tam už nie je taktová čiara. */
function znackyZObrazu(v, z, i) {
  najdiObluky(v, z.stlpce, z.bezNoziciek, `${i}.`); if (z.bezNoziciek) return;
  for (const x of predely(v, v.lavo + v.s * 6)) { const p = z.stlpce.findLastIndex((c) => c.x != null && c.x < x && c.noty.some((q) => q.os === 0 && !q.pomlcka)), d = z.stlpce.findIndex((c, k) => k > p && c.x != null && c.x > x); if (p < 0 || d < 0 || z.stlpce.slice(p, d).some((c) => c.ciara)) continue;
    z.stlpce[p].noty.filter((q) => q.os === 0 && !q.pomlcka).sort((a, b) => b.vyska - a.vyska)[0].predel = true; }
}
/** Fotka -> sivý obraz vhodnej veľkosti */
async function sivy(obrazok) {
  const b = await createImageBitmap(obrazok), k = b.width < 1400 && b.height < 1400 ? 1950 / b.width : Math.min(1, 3000 / Math.max(b.width, b.height)), c = new OffscreenCanvas(b.width * k, b.height * k), x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, c.width, c.height); b.close();
  const q = x.getImageData(0, 0, c.width, c.height).data, d = new Uint8Array(c.width * c.height); for (let a = 0; a < d.length; a++) d[a] = (q[a * 4] * 77 + q[a * 4 + 1] * 150 + q[a * 4 + 2] * 29) >> 8; const obr = { w: c.width, h: c.height, d }; c.width = c.height = 1; return obr;
}
const ALTER = { "#": 1, b: -1 };
/** Sekcie skladby v tvare, ktorý sa ukladá: noty dostanú čísla a zahodia sa pomocné údaje. */
function doSkladby(von) {
  let id = 0; for (const s of von) for (const c of s.stlpce) if (c.noty) c.noty = c.noty.map((q) => ({ id: `n${++id}`, os: q.os, vyska: q.vyska ?? 0, alter: ALTER[q.lift] ?? 0, dlzka: q.dlzka, ...(q.pomlcka && { pomlcka: true }), ...(q.ozac && { ozac: q.ozac }), ...(q.okon && { okon: q.okon }), ...(q.predel && { predel: true }), ...(q.neiste && { neiste: true }), ...(q.hlas !== undefined && { hlas: q.hlas }), ...(q.tram && { tram: q.tram }), ...(q.art && { art: q.art }), ...(q.mala && { mala: true }), ...(q.ciarka && { ciarka: true }), ...(q.zlava && { zlava: q.zlava }) }));
  for (const s of von) delete s.okraj; return von;
}
const PRACA = {
  /** Rukou písané noty: všetko naraz, veľké modely na to netreba. */
  async rukopis({ obrazok }) {
    const r = await fetch(new URL("./rukopis.bin", import.meta.url)); if (!r.ok) throw new Error("chýba súbor na čítanie rukopisu"); const N = nacitajVahy(await r.arrayBuffer());
    const n = narovnaj(vyrovnaj(await sivy(obrazok))); n.osnovy = neprazdne(n.obr, n.osnovy); const casti = zoskup(n.obr, n.osnovy).flatMap((s, i) => s.map((c) => ({ i, osnov: c.length, okraj: c[0].x1 >= n.obr.w - 6, v: vystrihni(n.obr, c, n.osnovy, SIRKA, VYSKA) })));
    casti.forEach((c, j) => { self.postMessage({ druh: "postup", n: j + 1, spolu: casti.length }); c.m = zmensi(c.v); c.h = hlavicky(c.m, N.H); }); const plne = casti.filter((c) => c.h.length > 1); if (!plne.length) return { sekcie: [], uhol: n.uhol };
    const body = plne.map((c) => bodyToniny(c.m, N.Z)), sustavy = []; plne.forEach((c, j) => (sustavy[c.i] ??= []).push({ ...precitajRiadok(c.v, c.m, c.h, N, toninaRiadka(body, j)), osnov: c.osnov, okraj: c.okraj, x0: c.v.x0, k: c.v.k, s: c.v.s }));
    return { sekcie: doSkladby(spojSustavy(sustavy.filter(Boolean).map((c) => { const s = zlozSustavu(c); for (const q of s.stlpce) delete q.x; return s; }))), uhol: n.uhol };
  },
  /** Fotka -> výrezy jednotlivých riadkov. Malý obrázok zväčší, obrovskú fotku zmenší. */
  async vyrezy({ obrazok, zalm }) {
    const n = narovnaj(vyrovnaj(await sivy(obrazok))), riadky = [], pasy = []; n.osnovy = neprazdne(n.obr, n.osnovy); if (zalm) n.obr.zalm = true; const skupiny = zoskup(n.obr, n.osnovy), hlavne = zalm && hlavneOsnovy(n.osnovy); skupiny.forEach((s, sustava) => { const f = s.flat(), i = n.osnovy.indexOf(f[0]); for (const p of pasyTextu(n.obr, f, n.osnovy[i - 1], n.osnovy[i + f.length])) pasy.push({ sustava, ...p }); const mz = (!zalm || (hlavne.includes(f[0]) && hlavne.includes(n.osnovy[i + f.length]))) && pasMedzi(n.obr, f.at(-1), n.osnovy[i + f.length], f.length === 1); if (mz) pasy.push({ sustava: -1, medzi: true, ...mz }); for (const cast of s) { const v = vystrihni(n.obr, cast, n.osnovy); riadky.push({ sustava, osnov: cast.length, okraj: cast[0].x1 >= n.obr.w - 6, v, zn: upravZnacky(v) }); } });
    const posl = n.osnovy.length ? osnovaSloh(n.osnovy) : null, jej = zoskup(n.obr, n.osnovy).find((q) => q.flat().includes(posl)), sl = posl && riadky.length ? pasSloh(n.obr, posl, jej?.flat().length === 1) : null; if (sl) pasy.push({ sustava: -1, ...sl });
    for (const r of riadky) r.kopie = kopie(r.v.obraz); return { riadky, pasy, uhol: n.uhol, ...(zalm && { kusy: kusyStrany(n.obr, skupiny, hlavne), bok: skupiny.map((s) => !hlavne.includes(s[0][0])) }) };
  },
  /** Výrezy a znaky z modelu -> sekcie skladby. */
  async spoj({ riadky, symboly, texty = [], zalm }) {
    const sustavy = []; riadky.forEach((r, i) => { const z = spojCitania(zluc, r.v, r.zn, symboly[i]); znackyZObrazu(r.v, z, i); if (zalm) doplnZalm(r.v, z, i); (sustavy[r.sustava] ??= []).push({ ...z, osnov: r.osnov, okraj: r.okraj, x0: r.v.x0, k: r.v.k, s: r.v.s }); });
    const spoj = zalm ? (s) => s : spojSustavy; return doSkladby(spoj(sustavy.map((c, i) => { const s = zlozSustavu(c); priradText(s.stlpce, texty.filter((t) => t.sustava === i), c[0].s / c[0].k); for (const q of s.stlpce) delete q.x; return s; })));
  },
};
self.onmessage = async ({ data }) => { try { self.postMessage({ druh: "hotovo", vysledok: await PRACA[data.rola](data.vstup) }); } catch (e) { self.postMessage({ druh: "chyba", sprava: `${e?.name ?? ""}: ${e?.message ?? e}` }); } };
