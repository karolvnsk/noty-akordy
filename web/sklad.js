// Skladby uložené v telefóne (IndexedDB) a záloha do súboru.
let db; const otvor = () => db ??= new Promise((ok, zle) => { const r = indexedDB.open("noty-akordy", 1); r.onupgradeneeded = () => r.result.createObjectStore("skladby", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; zle(r.error); }; });
const rob = async (rezim, f) => { const d = await otvor(); return new Promise((ok, zle) => { const t = d.transaction("skladby", rezim), q = f(t.objectStore("skladby")); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => zle(t.error); }); };
export const uloz = (s) => rob("readwrite", (o) => o.put({ ...s, zmenene: Date.now() }));
export const nacitaj = (id) => rob("readonly", (o) => o.get(id));
export const zmaz = (id) => rob("readwrite", (o) => o.delete(id));
export const zoznam = async () => (await rob("readonly", (o) => o.getAll())).sort((a, b) => b.zmenene - a.zmenene);

const naText = (b) => new Promise((ok, zle) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => zle(r.error); r.readAsDataURL(b); });
export async function zaloha() {
  const s = []; for (const x of await zoznam()) s.push({ ...x, fotky: await Promise.all(x.fotky.map(naText)) });
  return new Blob([JSON.stringify({ druh: "noty-akordy", verzia: 1, skladby: s })], { type: "application/json" });
}
export async function obnov(subor) {
  const d = JSON.parse(await subor.text()); if (d.druh !== "noty-akordy" || !Array.isArray(d.skladby)) throw new Error("iný súbor");
  const nove = []; for (const x of d.skladby) {
    if (typeof x.id !== "string" || !Array.isArray(x.riadky) || !x.riadky.every((r) => typeof r.text === "string" && Array.isArray(r.akordy))) throw new Error("poškodená záloha");
    const fotky = []; for (const f of x.fotky ?? []) if (/^data:image\//.test(f)) fotky.push(await (await fetch(f)).blob()); nove.push({ ...x, fotky });
  }
  for (const x of nove) await rob("readwrite", (o) => o.put(x)); return nove.length;
}
