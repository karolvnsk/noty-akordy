// Spevník: hotové prepisy žalmov vložené zo súkromného súboru. Originál sa v aplikácii nedá zmeniť, úpravy pre tlač (tónina, otočenie strany) sú uložené zvlášť.
// Má vlastnú databázu, aby sa skladieb používateľa nedotkol. Aplikácia sama žiadne žalmy neobsahuje.
import { posunKvint } from "./partitura.js";
import { platnyZalm } from "./sklad.js";
import { tonina } from "./zalm.js";

let db; const otvor = () => db ??= new Promise((ok, zle) => { const r = indexedDB.open("noty-akordy-spevnik", 1); r.onupgradeneeded = () => { r.result.createObjectStore("zalmy", { keyPath: "id" }); r.result.createObjectStore("tlac", { keyPath: "id" }); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); }; r.onerror = () => { db = null; zle(r.error); }; });
const rob = async (sklad, rezim, f) => { const d = await otvor(); return new Promise((ok, zle) => { const t = d.transaction(sklad, rezim), q = f(t.objectStore(sklad)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => zle(t.error); }); };

/** Odtlačok originálu: „overený“ platí len pre presne ten prepis, ktorý bol schválený. */
export async function odtlacok(original) { const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(original)))); return [...d.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
export const jeOvereny = async (z) => !!z.overene && z.overene.odtlacok === await odtlacok(z.original);

const veta = (t) => typeof t === "string";
/** Skontroluje súbor so spevníkom. Vráti zoznam žalmov, pri chybe vyhodí výnimku a nič sa neuloží. */
export function precitajSpevnik(text) {
  let d; try { d = JSON.parse(text); } catch { throw new Error("súbor je poškodený"); }
  if (d?.druh !== "noty-akordy-spevnik" || !Array.isArray(d.zalmy) || !d.zalmy.length) throw new Error("toto nie je súbor so spevníkom"); if (d.verzia !== 1) throw new Error("súbor je z novšej verzie, najprv aktualizuj aplikáciu");
  const id = new Set(); for (const z of d.zalmy) { if (!veta(z?.id) || !z.id || id.has(z.id) || !veta(z.nazov) || !z.original || !platnyZalm({ ...z.original, posun: 0 }) || (z.zdroj?.strana !== undefined && !Number.isInteger(z.zdroj.strana))) throw new Error(`žalm „${z?.nazov ?? z?.id ?? "?"}“ je poškodený`); id.add(z.id); }
  return d.zalmy;
}
/** Vloží alebo obnoví žalmy. Tónina zvolená pre tlač ostane. */
export async function vlozSpevnik(text) { const z = precitajSpevnik(text); await rob("zalmy", "readwrite", (o) => { for (const x of z) o.put(x); }); return z.length; }
export const zalmy = async () => (await rob("zalmy", "readonly", (o) => o.getAll())).sort((a, b) => (a.zdroj?.strana ?? 0) - (b.zdroj?.strana ?? 0) || a.nazov.localeCompare(b.nazov, "sk"));
export async function vymazSpevnik() { await rob("zalmy", "readwrite", (o) => o.clear()); await rob("tlac", "readwrite", (o) => o.clear()); }
export const uprava = async (id) => (await rob("tlac", "readonly", (o) => o.get(id))) ?? { id, posun: 0, nasirku: true };
export const ulozUpravu = (t) => rob("tlac", "readwrite", (o) => o.put(t));

const bezDiakritiky = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Číslo žalmu a strana v pôvodnom spevníku, napríklad „Ž 128 · strana 21“. */
export const kdeJe = (z) => [z.original.cislo, z.zdroj?.strana && `strana ${z.zdroj.strana}`].filter(Boolean).join(" · ");
/** Hľadanie v spevníku: číslo nájde žalm s týmto číslom alebo stranu, „s 21“ len stranu, „ž 128“ len žalm, inak slová z názvu a refrénu. */
export function najdi(zoznam, hladane) {
  const h = bezDiakritiky(hladane).trim(); if (!h) return zoznam; const m = /^(z|zalm|s|str|strana)?[.\s]*(\d+)$/.exec(h);
  if (m) return zoznam.filter((z) => (!m[1]?.startsWith("s") && (z.original.cislo.match(/\d+/g) ?? []).includes(m[2])) || (!m[1]?.startsWith("z") && String(z.zdroj?.strana) === m[2]));
  const slova = h.split(/\s+/); return zoznam.filter((z) => { const o = z.original, refren = o.sekcie.find((q) => q.typ === "refren")?.stlpce.map((c) => c.text?.r?.[0] ?? "").filter(Boolean).join(" ").replace(/- /g, "") ?? "", t = bezDiakritiky([z.nazov, kdeJe(z), o.hlava.nad, o.hlava.titul, refren].join(" ")); return slova.every((s) => t.includes(s)); });
}

/** Názov tóniny po posune, napríklad „D dur“. */
export const nazovToniny = (original, posun) => tonina(original, posunKvint(original.sekcie[0]?.tonina ?? 0, posun));
/** Ponuka tónin: originál a najbližšie posuny nadol aj nahor, každá tónina raz. */
export const toniny = (original) => Array.from({ length: 12 }, (_, i) => i - 5).map((posun) => ({ posun, nazov: nazovToniny(original, posun) }));
/** Kópia na zobrazenie a tlač. Originál ostane nedotknutý. */
export function pohlad(z, t) { const o = structuredClone(z.original); for (const q of o.sekcie) q.spevnik = true; return { ...o, druh: "zalm", id: z.id, nazov: `${z.nazov}, ${nazovToniny(z.original, t.posun)}`, posun: t.posun, nasirku: t.nasirku, fotky: [] }; }
