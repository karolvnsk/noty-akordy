// Vlastná práca s obrazom nôt: nájdenie osnov, výrezy a spojenie s čítaním modelu.
import { narovnaj, vyrovnaj, vystrihni, zoskup } from "./osnovy.js";
import { upravZnacky } from "./znacky.js";
import { zluc } from "./zluc.js";
import { kopie, spojCitania } from "./hlasuj.js";
import { najdiObluky, predely } from "./obluky.js";
import { osnovaSloh, pasSloh, pasyTextu, priradText } from "./text-not.js";
import { spojSustavy, zlozSustavu } from "./partitura.js";

/** Oblúčiky a krátke predely riadka i. Predel sa zapíše k vrchnej note pred ním, pokiaľ tam už nie je taktová čiara. */
function znackyZObrazu(v, z, i) {
  najdiObluky(v, z.stlpce, z.bezNoziciek, `${i}.`); if (z.bezNoziciek) return;
  for (const x of predely(v, v.lavo + v.s * 6)) { const p = z.stlpce.findLastIndex((c) => c.x != null && c.x < x && c.noty.some((q) => q.os === 0 && !q.pomlcka)), d = z.stlpce.findIndex((c, k) => k > p && c.x != null && c.x > x); if (p < 0 || d < 0 || z.stlpce.slice(p, d).some((c) => c.ciara)) continue;
    z.stlpce[p].noty.filter((q) => q.os === 0 && !q.pomlcka).sort((a, b) => b.vyska - a.vyska)[0].predel = true; }
}
const PRACA = {
  /** Fotka -> výrezy jednotlivých riadkov. Malý obrázok zväčší, obrovskú fotku zmenší. */
  async vyrezy({ obrazok }) {
    const b = await createImageBitmap(obrazok), k = b.width < 1400 && b.height < 1400 ? 1950 / b.width : Math.min(1, 3000 / Math.max(b.width, b.height)), c = new OffscreenCanvas(b.width * k, b.height * k), x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, c.width, c.height); b.close();
    const q = x.getImageData(0, 0, c.width, c.height).data, d = new Uint8Array(c.width * c.height); for (let a = 0; a < d.length; a++) d[a] = (q[a * 4] * 77 + q[a * 4 + 1] * 150 + q[a * 4 + 2] * 29) >> 8; const obr = { w: c.width, h: c.height, d }; c.width = c.height = 1;
    const n = narovnaj(vyrovnaj(obr)), riadky = [], pasy = []; zoskup(n.obr, n.osnovy).forEach((s, sustava) => { const f = s.flat(), i = n.osnovy.indexOf(f[0]); for (const p of pasyTextu(n.obr, f, n.osnovy[i - 1], n.osnovy[i + f.length])) pasy.push({ sustava, ...p }); for (const cast of s) { const v = vystrihni(n.obr, cast, n.osnovy); riadky.push({ sustava, osnov: cast.length, okraj: cast[0].x1 >= n.obr.w - 6, v, zn: upravZnacky(v) }); } });
    const posl = n.osnovy.length ? osnovaSloh(n.osnovy) : null, jej = zoskup(n.obr, n.osnovy).find((q) => q.flat().includes(posl)), sl = posl && riadky.length ? pasSloh(n.obr, posl, jej?.flat().length === 1) : null; if (sl) pasy.push({ sustava: -1, ...sl });
    for (const r of riadky) r.kopie = kopie(r.v.obraz); return { riadky, pasy, uhol: n.uhol };
  },
  /** Výrezy a znaky z modelu -> sekcie skladby. */
  async spoj({ riadky, symboly, texty = [] }) {
    const sustavy = []; riadky.forEach((r, i) => { const z = spojCitania(zluc, r.v, r.zn, symboly[i]); znackyZObrazu(r.v, z, i); (sustavy[r.sustava] ??= []).push({ ...z, osnov: r.osnov, okraj: r.okraj, x0: r.v.x0, k: r.v.k, s: r.v.s }); });
    const alter = { "#": 1, b: -1 }; const von = spojSustavy(sustavy.map((c, i) => { const s = zlozSustavu(c); priradText(s.stlpce, texty.filter((t) => t.sustava === i), c[0].s / c[0].k); for (const q of s.stlpce) delete q.x; return s; })); let id = 0;
    for (const s of von) for (const c of s.stlpce) if (c.noty) c.noty = c.noty.map((q) => ({ id: `n${++id}`, os: q.os, vyska: q.vyska ?? 0, alter: alter[q.lift] ?? 0, dlzka: q.dlzka, ...(q.pomlcka && { pomlcka: true }), ...(q.ozac && { ozac: q.ozac }), ...(q.okon && { okon: q.okon }), ...(q.predel && { predel: true }), ...(q.neiste && { neiste: true }) }));
    for (const s of von) delete s.okraj; return von;
  },
};
self.onmessage = async ({ data }) => { try { self.postMessage({ druh: "hotovo", vysledok: await PRACA[data.rola](data.vstup) }); } catch (e) { self.postMessage({ druh: "chyba", sprava: `${e?.name ?? ""}: ${e?.message ?? e}` }); } };
