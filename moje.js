// Moje veci: hviezdičky, moje tóniny a omše. Majú vlastnú databázu, preto ich aktualizácia ani vymazanie spevníka nezmaže.
import { platnaOmsa } from "./omsa.js";
import { celok } from "./spevnik.js";

const SKLADY = ["hviezdy", "toniny", "omse"];
let db; const otvor = () => db ??= new Promise((ok, zle) => { const r = indexedDB.open("noty-akordy-moje", 1); r.onupgradeneeded = () => { for (const s of SKLADY) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: "id" }); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); }; r.onerror = () => { db = null; zle(r.error); }; });
const rob = async (sklad, rezim, f) => { const d = await otvor(); return new Promise((ok, zle) => { const t = d.transaction(sklad, rezim), q = f(t.objectStore(sklad)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => zle(t.error); }); };
const vsetko = (s) => rob(s, "readonly", (o) => o.getAll());

/** Hviezdička patrí celej skladbe, aj keď má viac častí. */
export const hviezdy = async () => new Set((await vsetko("hviezdy")).map((x) => x.id));
export async function prepniHviezdu(id) { const k = celok(id), je = (await hviezdy()).has(k); await rob("hviezdy", "readwrite", (o) => (je ? o.delete(k) : o.put({ id: k }))); return !je; }

/** Moja tónina: posun v poltónoch, ktorý používateľ uložil tlačidlom. Skúšaním inej tóniny sa nemení. */
export const toniny = async () => new Map((await vsetko("toniny")).map((x) => [x.id, x.posun]));
export const mojaTonina = async (id) => (await rob("toniny", "readonly", (o) => o.get(celok(id))))?.posun;
export const ulozToninu = (id, posun) => rob("toniny", "readwrite", (o) => o.put({ id: celok(id), posun }));
export const zrusToninu = (id) => rob("toniny", "readwrite", (o) => o.delete(celok(id)));

export const omse = async () => (await vsetko("omse")).sort((a, b) => b.zmenene - a.zmenene);
export const omsa = (id) => rob("omse", "readonly", (o) => o.get(id));
export const ulozOmsu = (o) => { o.zmenene = Date.now(); const x = structuredClone(o); return rob("omse", "readwrite", (s) => s.put(x)); };
export const zmazOmsu = (id) => rob("omse", "readwrite", (o) => o.delete(id));

// ---------- záloha ----------
export async function zaloha() { return { hviezdy: [...await hviezdy()], toniny: [...await toniny()], omse: await omse() }; }
export const prazdne = async () => { const z = await zaloha(); return !z.hviezdy.length && !z.toniny.length && !z.omse.length; };
const dobryPosun = (p) => Number.isInteger(p) && p >= -5 && p <= 6, dobreId = (x) => typeof x === "string" && x.length > 0 && x.length < 80;
/** Pridá hviezdičky, tóniny a omše zo zálohy. Čo je v zariadení navyše, ostane. Z dvoch podôb tej istej omše vyhrá novšia. */
export async function obnov(z) {
  if (!z) return 0; const h = z.hviezdy ?? [], t = z.toniny ?? [], o = z.omse ?? [];
  if (![h, t, o].every(Array.isArray) || !h.every(dobreId) || !t.every((x) => Array.isArray(x) && dobreId(x[0]) && dobryPosun(x[1])) || !o.every(platnaOmsa)) throw new Error("poškodená záloha");
  const tu = new Map((await omse()).map((x) => [x.id, x])), nove = o.filter((x) => !(tu.get(x.id)?.zmenene > x.zmenene));
  await rob("hviezdy", "readwrite", (s) => { for (const id of h) s.put({ id }); }); await rob("toniny", "readwrite", (s) => { for (const [id, posun] of t) s.put({ id, posun }); }); await rob("omse", "readwrite", (s) => { for (const x of nove) s.put(x); });
  return h.length + t.length + nove.length;
}
