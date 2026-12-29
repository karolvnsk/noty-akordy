// Spevník: hotové prepisy žalmov vložené zo súkromného súboru. Originál sa v aplikácii nedá zmeniť, úpravy pre tlač (tónina, otočenie strany) sú uložené zvlášť.
// Má vlastnú databázu, aby sa skladieb používateľa nedotkol. Aplikácia sama žiadne žalmy neobsahuje.
import { posunKvint } from "./partitura.js";
import { platnyZalm } from "./sklad.js";
import { tonina } from "./zalm.js";
import { platneVrstvy } from "./zalm-vrstvy.js";

let db; const otvor = () => db ??= new Promise((ok, zle) => { const r = indexedDB.open("noty-akordy-spevnik", 2); r.onupgradeneeded = () => { for (const s of ["zalmy", "tlac", "vrstvy"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: "id" }); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); }; r.onerror = () => { db = null; zle(r.error); }; });
const rob = async (sklad, rezim, f) => { const d = await otvor(); return new Promise((ok, zle) => { const t = d.transaction(sklad, rezim), q = f(t.objectStore(sklad)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => zle(t.error); }); };

const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const odtlacokVrstiev = (v) => sha(JSON.stringify([v.spolocne, ...v.noty]));
/** Odtlačok žalmu: „overený“ platí len pre presne ten prepis (a tie nakreslené vrstvy), ktorý bol schválený. Žalm bez vrstiev má odtlačok len z prepisu. */
export async function odtlacok(original, vrstvy, hotovy) { const h = vrstvy ? await odtlacokVrstiev(vrstvy) : hotovy; return (await sha(JSON.stringify(original) + (h ? "\n" + h : ""))).slice(0, 24); }
/** V zozname sú žalmy bez vrstiev, len s ich odtlačkom. Pri otvorení sa overia aj samotné vrstvy. */
export const jeOvereny = async (z) => !!z.overene && z.overene.odtlacok === await odtlacok(z.original, z.vrstvy, z.vrstvyOdtlacok);

const veta = (t) => typeof t === "string";
/** Skontroluje súbor so spevníkom. Vráti zoznam žalmov, pri chybe vyhodí výnimku a nič sa neuloží. */
export function precitajSpevnik(text) {
  let d; try { d = JSON.parse(text); if (d?.druh === "noty-akordy-spevnik" && veta(d.text)) d = JSON.parse(d.text); /* súbor z Drive */ } catch { throw new Error("súbor je poškodený"); }
  if (d?.druh !== "noty-akordy-spevnik" || !Array.isArray(d.zalmy) || !d.zalmy.length) throw new Error("toto nie je súbor so spevníkom"); if (d.verzia !== 1) throw new Error("súbor je z novšej verzie, najprv aktualizuj aplikáciu");
  const id = new Set(); for (const z of d.zalmy) { if (!veta(z?.id) || !z.id || id.has(z.id) || !veta(z.nazov) || !z.original || !platnyZalm({ ...z.original, posun: 0 }) || (z.zdroj?.strana !== undefined && !Number.isInteger(z.zdroj.strana)) || (z.vrstvy !== undefined && !platneVrstvy(z.vrstvy))) throw new Error(`žalm „${z?.nazov ?? z?.id ?? "?"}“ je poškodený`); delete z.vrstvyOdtlacok; id.add(z.id); }
  return d.zalmy;
}
/** Vloží alebo obnoví žalmy. Tónina zvolená pre tlač ostane. */
export async function vlozSpevnik(text) { const z = precitajSpevnik(text), h = []; for (const x of z) h.push(x.vrstvy && await odtlacokVrstiev(x.vrstvy)); const d = await otvor();
  await new Promise((ok, zle) => { const t = d.transaction(["zalmy", "vrstvy"], "readwrite"), o = t.objectStore("zalmy"), v = t.objectStore("vrstvy"); t.oncomplete = ok; t.onerror = t.onabort = () => zle(t.error); z.forEach(({ vrstvy, ...x }, i) => { if (vrstvy) { o.put({ ...x, vrstvyOdtlacok: h[i] }); v.put({ id: x.id, spolocne: vrstvy.spolocne, noty: vrstvy.noty }); } else { o.put(x); v.delete(x.id); } }); }); return z.length;
}
/** Žalm aj s vrstvami, ak ich má. Načítajú sa až pri otvorení, aby zoznam ostal rýchly. Ak sa stratili, žalm prestane byť overený a ponúkne sa znova na stiahnutie. */
export async function sVrstvami(z) { if (!z.vrstvyOdtlacok) return z; const v = await rob("vrstvy", "readonly", (o) => o.get(z.id)); if (v && platneVrstvy(v)) return { ...z, vrstvy: { spolocne: v.spolocne, noty: v.noty } }; const { vrstvyOdtlacok, ...x } = z; x.overene = null; await rob("zalmy", "readwrite", (o) => o.put(x)); return x; }
/** Zoznam z Drive bez poškodených položiek, v podobe, v akej sa dá hľadať a zoradiť spolu s vloženými žalmami. */
export const precitajZoznam = (z) => (Array.isArray(z) ? z : []).filter((x) => veta(x?.id) && veta(x.nazov) && veta(x.odtlacok)).map((x) => ({ id: x.id, nazov: x.nazov, odtlacok: x.odtlacok, naDrive: true, ...(x.zaradenie && { zaradenie: x.zaradenie }), zdroj: { strana: Number.isInteger(x.strana) ? x.strana : undefined }, original: { cislo: veta(x.cislo) ? x.cislo : "", hlava: { nad: "", titul: "" }, sekcie: [] } }));
/** Zaradenie skladby sa mení na Drive bez nového sťahovania, preto sa v zariadení len prepíše. */
export async function obnovZaradenie(zoznam, tu) { const m = new Map(zoznam.filter((x) => x.zaradenie).map((x) => [x.id, x.zaradenie])), ine = tu.filter((z) => m.has(z.id) && JSON.stringify(m.get(z.id)) !== JSON.stringify(z.zaradenie)); if (ine.length) await rob("zalmy", "readwrite", (o) => { for (const z of ine) o.put(Object.assign(z, { zaradenie: m.get(z.id) })); }); return ine.length; }
/** Čo treba stiahnuť: žalmy, ktoré tu nie sú, alebo ich Drive má v novšej podobe. */
export const naStiahnutie = (zoznam, tu) => zoznam.filter((x) => { const z = tu.find((y) => y.id === x.id); return !z || z.overene?.odtlacok !== x.odtlacok; });
/** Stiahne žalmy po štyroch, lebo s vrstvami má jeden aj 1 MB. vypytaj pošle otázku na Drive, postup dostane počet hotových. */
export async function stiahni(ids, vypytaj, postup = () => {}) {
  let n = 0; for (let i = 0; i < ids.length; i += 4) { const cast = ids.slice(i, i + 4), o = await vypytaj({ akcia: "zalm", ids: cast }); for (const t of o.subory) { for (const z of precitajSpevnik(t)) if (!cast.includes(z.id) || !await jeOvereny(z)) throw new Error(`žalm „${z.nazov}“ prišiel poškodený`); n += await vlozSpevnik(t); } postup(n); } return n;
}
export const zorad = (z) => z.sort((a, b) => cisloPiesne(a) - cisloPiesne(b) || (a.zdroj?.strana ?? 0) - (b.zdroj?.strana ?? 0) || a.nazov.localeCompare(b.nazov, "sk"));
export const zalmy = async () => zorad(await rob("zalmy", "readonly", (o) => o.getAll()));
/** Vymaže stiahnuté strany. Zvolené tóniny ostanú. */
export async function vymazSpevnik() { await rob("zalmy", "readwrite", (o) => o.clear()); await rob("vrstvy", "readwrite", (o) => o.clear()); }
export const uprava = async (id) => (await rob("tlac", "readonly", (o) => o.get(id))) ?? { id, posun: 0, nasirku: true };
/** Naposledy zvolené tóniny všetkých skladieb. */
export const upravy = async () => new Map((await rob("tlac", "readonly", (o) => o.getAll())).map((x) => [x.id, x.posun]));
export const ulozUpravu = (t) => rob("tlac", "readwrite", (o) => o.put(t));

/** Pieseň z Jednotného katolíckeho spevníka má označenie „jks-005“. Oddiel spevníka určuje jej číslo. */
const jePiesen = (z) => z.id.startsWith("jks-"), cisloPiesne = (z) => jePiesen(z) ? Number(/^jks-(\d+)/.exec(z.id)?.[1] ?? 0) : 0;
const ODDIELY = [[1, "advent"], [34, "vianoce"], [121, "post"], [192, "velkanoc"], [227, "srdce"], [236, "omsa"], [260, "oltarna"], [304, "litanie"], [328, "maria"], [417, "svati"], [460, "zosnuli"], [479, "ine"], [542, "dodatok"]];
export const oddiel = (z) => ODDIELY.findLast(([od]) => cisloPiesne(z) >= od)?.[1] ?? "dodatok";
/** Ponuka filtra v JKS. „Cez rok“ spevník ako oddiel nemá, sú v ňom oddiely, ktoré sa neviažu na obdobie. */
export const OBDOBIA = [["advent", "Advent"], ["vianoce", "Vianoce"], ["post", "Pôst"], ["velkanoc", "Veľká noc a Turíce"], ["cezrok", "Cez rok"], ["omsa", "Omšové"], ["oltarna", "Sviatosť oltárna"], ["srdce", "Božské Srdce"], ["maria", "Mariánske"], ["svati", "K svätým"], ["zosnuli", "Za zosnulých"], ["litanie", "Litánie a adorácia"], ["ine", "Prosebné, ďakovné a iné"], ["dodatok", "Dodatok"]].map(([id, nazov]) => ({ id, nazov }));
export const vObdobi = (z, id) => !id || oddiel(z) === id || (id === "cezrok" && ["omsa", "oltarna", "srdce", "ine"].includes(oddiel(z)));

/** Priečinky spevníka. Kam strana patrí, hovorí jej označenie, preto sa dá triediť aj to, čo ešte nie je stiahnuté. */
export const PRIECINKY = [{ id: "zalmy", nazov: "Žalmy", popis: "Refrén, nápev a verše", hladaj: "Číslo žalmu, strana alebo názov" }, { id: "aleluja", nazov: "Aleluja", popis: "Aleluja a verše pred evanjeliom", hladaj: "Nedeľa, sviatok alebo strana" }, { id: "sekvencie", nazov: "Sekvencie", popis: "Sekvencie na slávnosti", hladaj: "Názov alebo strana" }, { id: "jks", nazov: "Jednotný katolícky spevník", popis: "Piesne na celý cirkevný rok", hladaj: "Číslo alebo názov piesne" }, { id: "omsove", nazov: "Omšové spevy", popis: "Pane, zmiluj sa, Sláva, Svätý a ďalšie", hladaj: "Názov spevu" }, { id: "predohry", nazov: "Predohry a dohry", popis: "Hudba na začiatok a koniec", hladaj: "Názov skladby" }];
export const priecinok = (z) => jePiesen(z) ? "jks" : z.id.startsWith("spev-") ? "omsove" : z.id.startsWith("predohra-") ? "predohry" : ({ aleluja: "aleluja", sekvencia: "sekvencie" })[/-(aleluja|sekvencia)(?=-|$)/.exec(z.id)?.[1]] ?? "zalmy";
/** Skladba na viacerých stranách má označenia „…-cast1“, „…-cast2“. Jej časti majú spoločnú tóninu. */
export const celok = (id) => id.replace(/-cast\d+$/, "");
export const casti = (zoznam, z) => { const c = zoznam.filter((x) => celok(x.id) === celok(z.id)); return c.length > 1 ? c : []; };
/** Názov strany a zvlášť nedele, na ktoré sú verše (len pri Aleluja): „Aleluja I – 1. nedeľa“. */
export const meno = (z) => { const i = priecinok(z) === "aleluja" ? z.nazov.indexOf(" – ") : -1; return i < 0 ? [z.nazov, ""] : [z.nazov.slice(0, i), z.nazov.slice(i + 3)]; };
/** Má strana noty, alebo je na nej len text? */
export const maNoty = (z) => z.original.sekcie.length > 0;

export const bezDiakritiky = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Číslo žalmu a strana v pôvodnom spevníku, napríklad „Ž 128 · strana 21“. */
export const kdeJe = (z) => [z.original.cislo, z.zdroj?.strana && `strana ${z.zdroj.strana}`].filter(Boolean).join(" · ");
/** Hľadanie v spevníku: číslo nájde žalm s týmto číslom alebo stranu, „s 21“ len stranu, „ž 128“ len žalm, inak slová z názvu a refrénu. */
export function najdi(zoznam, hladane) {
  const h = bezDiakritiky(hladane).trim(); if (!h) return zoznam; const m = /^(z|zalm|s|str|strana)?[.\s]*(\d+)$/.exec(h);
  if (m) return zoznam.filter((z) => jePiesen(z) && !m[1] ? cisloPiesne(z) === +m[2] : (!m[1]?.startsWith("s") && (z.original.cislo.match(/\d+/g) ?? []).includes(m[2])) || (!m[1]?.startsWith("z") && String(z.zdroj?.strana) === m[2]));
  const slova = h.split(/\s+/); return zoznam.filter((z) => { const o = z.original, refren = o.sekcie.find((q) => q.typ === "refren")?.stlpce.map((c) => c.text?.r?.[0] ?? "").filter(Boolean).join(" ").replace(/- /g, "") ?? "", t = bezDiakritiky([z.nazov, kdeJe(z), o.hlava.nad, o.hlava.titul, refren].join(" ")); return slova.every((s) => t.includes(s)); });
}

/** Pre názov tóniny: posledný tón basu, aj keď ho bas drží a vyššie hlasy ešte idú ďalej. Pri žalme na konci refrénu, pri sekvencii na konci strany. */
function sPoslednymBasom(o) {
  const q = /^(Sekvencia|JKS|Omšový spev|Predohra)/.test(o.cislo) ? o.sekcie.at(-1) : o.sekcie[0], N = (q?.stlpce ?? []).flatMap((c) => (c.noty ?? []).filter((n) => !n.pomlcka)); if (!N.length) return o;
  const os = Math.max(...N.map((n) => n.os)), dolu = N.filter((n) => n.os === os), hlas = Math.max(...dolu.map((n) => n.hlas ?? 0));
  return { sekcie: [{ ...q, stlpce: [{ noty: [dolu.filter((n) => (n.hlas ?? 0) === hlas).at(-1)] }] }] };
}
/** Názov tóniny po posune, napríklad „D dur“. */
export const nazovToniny = (original, posun) => tonina(sPoslednymBasom(original), posunKvint(original.sekcie[0]?.tonina ?? 0, posun));
/** Riadok na spodok žalmu (hotové vrstvy z knihy ho v strane už majú), napríklad „Znížené o 2 poltóny oproti originálu (z C dur do B dur)“. Pri origináli je prázdny. */
export function popisPosunu(original, posun) { const n = Math.abs(posun); return n ? `${posun < 0 ? "Znížené" : "Zvýšené"} o ${n} ${n === 1 ? "poltón" : n < 5 ? "poltóny" : "poltónov"} oproti originálu (z ${nazovToniny(original, 0)} do ${nazovToniny(original, posun)})` : ""; }
/** Moja tónina slovami, napríklad „o 2 poltóny nižšie než originál (F dur)“. Názov tóniny sa dá určiť, len keď je skladba stiahnutá. */
export function popisMojej(z, posun) { const n = Math.abs(posun), t = maNoty(z) ? ` (${nazovToniny(z.original, posun)})` : ""; return n ? `o ${n} ${n === 1 ? "poltón" : n < 5 ? "poltóny" : "poltónov"} ${posun < 0 ? "nižšie" : "vyššie"} než originál${t}` : `ako originál${t}`; }
/** Ponuka tónin: originál a najbližšie posuny nadol aj nahor, každá tónina raz. */
export const toniny = (original) => Array.from({ length: 12 }, (_, i) => i - 5).map((posun) => ({ posun, nazov: nazovToniny(original, posun) }));
/** Kópia na zobrazenie a tlač. Originál ostane nedotknutý. */
export function pohlad(z, t) { const o = structuredClone(z.original); for (const q of o.sekcie) q.spevnik = true; return { ...o, druh: "zalm", id: z.id, nazov: maNoty(z) ? `${meno(z)[0]}, ${nazovToniny(z.original, t.posun)}` : meno(z)[0], posun: t.posun, nasirku: t.nasirku, spodok: maNoty(z) ? popisPosunu(z.original, t.posun) : "", fotky: [], ...(z.vrstvy && { vrstvy: z.vrstvy }) }; }
