// Skladby uložené v telefóne (IndexedDB) a záloha do súboru.
let db; const otvor = () => db ??= new Promise((ok, zle) => { const r = indexedDB.open("noty-akordy", 3); r.onupgradeneeded = () => { const m = r.result.objectStoreNames; if (!m.contains("skladby")) r.result.createObjectStore("skladby", { keyPath: "id" }); if (!m.contains("pismo")) r.result.createObjectStore("pismo"); if (!m.contains("fronta")) r.result.createObjectStore("fronta", { keyPath: "kluc" }); if (!m.contains("zber")) r.result.createObjectStore("zber", { keyPath: "id" }); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); }; r.onerror = () => { db = null; zle(r.error); }; });
const rob = async (rezim, f, sklad = "skladby") => { const d = await otvor(); return new Promise((ok, zle) => { const t = d.transaction(sklad, rezim), q = f(t.objectStore(sklad)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => zle(t.error); }); };
export const uloz = (s) => rob("readwrite", (o) => o.put({ ...s, zmenene: Date.now() }));
export const nacitaj = (id) => rob("readonly", (o) => o.get(id));
export const zmaz = (id) => rob("readwrite", (o) => o.delete(id));
export const zoznam = async () => (await rob("readonly", (o) => o.getAll())).sort((a, b) => b.zmenene - a.zmenene);

// Naučené písmo: ukážky rukou písaných akordov [{ text, tvar }]
export const pismo = async () => (await rob("readonly", (o) => o.get("vzory"), "pismo")) ?? [];
export const ulozPismo = (v) => rob("readwrite", (o) => o.put(v, "vzory"), "pismo");

// Posielanie na Drive (zber.js): fronta = súbory, ktoré ešte neodišli, zber = čo sa o skladbe už poslalo
const tabulka = (t) => ({ uloz: (x) => rob("readwrite", (o) => o.put(x), t), nacitaj: (k) => rob("readonly", (o) => o.get(k), t), zmaz: (k) => rob("readwrite", (o) => o.delete(k), t), kluce: () => rob("readonly", (o) => o.getAllKeys(), t), vycisti: () => rob("readwrite", (o) => o.clear(), t) });
export const fronta = tabulka("fronta"), zber = tabulka("zber");

const naText = (b) => new Promise((ok, zle) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => zle(r.error); r.readAsDataURL(b); });
/** moje = hviezdičky, moje tóniny a omše, ktoré sú v inej databáze. */
export async function zaloha(moje) {
  const s = []; for (const { denik, ...x } of await zoznam()) s.push({ ...x, fotky: await Promise.all(x.fotky.map(naText)) });
  return new Blob([JSON.stringify({ druh: "noty-akordy", verzia: 1, skladby: s, pismo: await pismo(), ...(moje && { moje }) })], { type: "application/json" });
}
const cele = Number.isInteger, veta = (t) => typeof t === "string", dobryZalm = (x) => x.hlava && ["nad", "titul", "pod"].every((k) => veta(x.hlava[k])) && ["cislo", "aleluja", "zdroj", "poznamka"].every((k) => veta(x[k])) && Array.isArray(x.verse) && x.verse.every((v) => veta(v.text) && Array.isArray(v.neiste) && Array.isArray(v.zn) && v.zn.every((z) => cele(z.od) && cele(z.po) && /^[a-zA-Z]{4,8}$/.test(z.d))), dobreNoty = (x) => cele(x.posun) && (x.slohy === undefined || typeof x.slohy === "string") && Array.isArray(x.sekcie) && x.sekcie.every((s) => cele(s.tonina) && Array.isArray(s.casti) && s.casti.every((c) => Array.isArray(c) && c.every(cele)) && Array.isArray(s.kluc) && s.kluc.every((k) => /^[A-G][1-5]$/.test(k)) && Array.isArray(s.stlpce)
  && s.stlpce.every((c) => (!c.text || (cele(c.text.os) && Array.isArray(c.text.r) && c.text.r.every((t) => typeof t === "string"))) && c.noty ? Array.isArray(c.noty) && c.noty.every((n) => /^n\d+$/.test(n.id) && cele(n.os) && cele(n.vyska) && cele(n.alter) && /^(x|\d+G?\.*)$/.test(n.dlzka)) : true));
/** Je záznam celý žalm so správnymi údajmi? */
export const platnyZalm = (x) => dobreNoty(x) && dobryZalm(x);
/** vlozMoje dostane zo zálohy hviezdičky, tóniny a omše a vráti ich počet. Staršie zálohy ich nemajú. */
export async function obnov(subor, vlozMoje = () => 0) {
  const d = JSON.parse(await subor.text()); if (d.druh !== "noty-akordy" || !Array.isArray(d.skladby)) throw new Error("iný súbor");
  const nove = []; for (const x of d.skladby) {
    if (typeof x.id !== "string" || !(x.druh === "noty" ? dobreNoty(x) : x.druh === "zalm" ? dobreNoty(x) && dobryZalm(x) : Array.isArray(x.riadky) && x.riadky.every((r) => typeof r.text === "string" && Array.isArray(r.akordy)))) throw new Error("poškodená záloha");
    const fotky = []; for (const f of x.fotky ?? []) if (/^data:image\//.test(f)) fotky.push(await (await fetch(f)).blob()); nove.push({ ...x, fotky });
  }
  const moje = await vlozMoje(d.moje);
  if (Array.isArray(d.pismo) && d.pismo.every((v) => typeof v.text === "string" && Array.isArray(v.tvar?.a) && v.tvar.a.length === 784) && !(await pismo()).length) await ulozPismo(d.pismo);
  for (const x of nove) await rob("readwrite", (o) => o.put(x)); return { skladby: nove.length, moje };
}
