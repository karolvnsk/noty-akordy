// Omša: kroky, pravidlá, čo sa spieva v ktorý deň, a zoradenie skladieb pri výbere. Bez obrazoviek, aby sa to dalo skúšať.
import { alelujaNaDen, hodiSa, zalmyNaDen } from "./zaradenie.js";
import { celok, priecinok } from "./spevnik.js";

export const KROKY = [["predohra", "Predohra"], ["uvod", "Úvodná pieseň"], ["pane", "Pane, zmiluj sa"], ["slava", "Sláva"], ["zalm", "Žalm"], ["sekvencia", "Sekvencia"], ["aleluja", "Aleluja"], ["verim", "Verím"], ["obetovanie", "Obetovanie"], ["svaty", "Svätý"], ["aklamacia", "Aklamácia po premenení"], ["amen", "Amen"], ["otcenas", "Otče náš"], ["baranok", "Baránok Boží"], ["prijimanie", "Prijímanie"], ["podakovanie", "Poďakovanie"], ["zaver", "Záverečná pieseň"], ["dohra", "Dohra"]].map(([typ, nazov]) => ({ typ, nazov }));
const poradie = (typ) => KROKY.findIndex((k) => k.typ === typ);
const noveId = () => "k" + Math.random().toString(36).slice(2, 10);
export const novyKrok = (typ) => ({ id: noveId(), typ, skladba: null, nazov: "", posun: 0, recitovane: false, vynechane: false });

/** Sláva: nedele mimo adventu a pôstu, sviatky a slávnosti. Verím: nedele a slávnosti. Sekvencia: Veľká noc a Turíce. */
export const pravidla = ({ druh, obdobie, sekvencia }) => ({ slava: druh === "sviatok" || druh === "slavnost" || (druh === "nedela" && obdobie !== "advent" && obdobie !== "post"), verim: druh === "nedela" || druh === "slavnost", sekvencia: !!sekvencia });
/** Kroky, ktoré sa pri zmene dňa ukážu alebo skryjú samy. */
const PODLA_DNA = ["slava", "verim", "sekvencia"];
export function navrhKrokov(d) { const p = pravidla(d); return KROKY.filter((k) => p[k.typ] ?? true).map((k) => novyKrok(k.typ)); }
export const nazovKroku = (k, o) => {
  if (k.typ === "vlastny") return k.vlastny || "Ďalší krok"; if (k.typ === "aleluja" && o?.obdobie === "post") return "Spev pred evanjeliom";
  const meno = KROKY.find((x) => x.typ === k.typ)?.nazov ?? "Krok", R = o?.kroky.filter((x) => x.typ === k.typ && !x.vynechane) ?? []; return R.length > 1 && R.includes(k) ? `${meno} ${R.indexOf(k) + 1}` : meno;
};

export const novaOmsa = (d) => ({ id: "o" + Date.now().toString(36) + noveId(), nazov: "", vzor: false, den: d.den ?? "", druh: d.druh, obdobie: d.obdobie, rok: d.rok, sekvencia: !!d.sekvencia, kroky: navrhKrokov(d), knaz: {}, zmenene: 0 });
/** Vloží krok na jeho miesto podľa poriadku omše: za posledný krok rovnakého typu, inak pred prvý, ktorý ide v poriadku až po ňom. */
export function vlozKrok(o, k, za = null) {
  if (za) { const i = o.kroky.findIndex((x) => x.id === za); if (i >= 0) { o.kroky.splice(i + 1, 0, k); return k; } }
  const rovnake = o.kroky.findLastIndex((x) => x.typ === k.typ && k.typ !== "vlastny"), p = poradie(k.typ), i = rovnake >= 0 ? rovnake + 1 : p < 0 ? o.kroky.length : o.kroky.findIndex((x) => poradie(x.typ) > p); o.kroky.splice(i < 0 ? o.kroky.length : i, 0, k); return k;
}
/** Zmení deň: Sláva, Verím a sekvencia sa pridajú alebo vynechajú podľa pravidiel, ostatné kroky ostanú. Ktorý krok sa pravidlom nemení, ten sa nechá, ako ho používateľ upravil. */
export function zmenDen(o, d) {
  const pred = pravidla(o), po = pravidla(d); Object.assign(o, { den: d.den ?? "", druh: d.druh, obdobie: d.obdobie, rok: d.rok, sekvencia: !!d.sekvencia });
  for (const typ of PODLA_DNA) { if (pred[typ] === po[typ]) continue; const k = o.kroky.filter((x) => x.typ === typ); if (k.length) for (const x of k) x.vynechane = !po[typ]; else if (po[typ]) vlozKrok(o, novyKrok(typ)); } return o;
}
/** Nová omša podľa vzoru: tie isté kroky, skladby a tóniny. Odpovede kňaza sa neprenášajú, treba sa opýtať znova. */
export function zoVzoru(v, d) {
  const o = { ...structuredClone(v), id: "o" + Date.now().toString(36) + noveId(), nazov: "", vzor: false, knaz: {} }; for (const k of o.kroky) { k.id = noveId(); k.recitovane = false; } return d ? zmenDen(o, d) : o;
}
export function akoVzor(o, nazov) { return { ...zoVzoru(o), nazov, vzor: true }; }

/** Priradí skladbu do kroku. posun je tónina, z ktorej sa bude hrať v tejto omši. */
export function prirad(k, z, posun = 0, vers = "") { k.skladba = z?.id ?? null; k.nazov = z?.nazov ?? ""; k.posun = posun; k.vers = vers || ""; return k; }
/** Navrhne žalm, Aleluja a povinnú sekvenciu na zvolený deň. Prepíše len to, čo navrhla sama aplikácia, nie to, čo vybral používateľ. */
export function navrhniSkladby(o, zoznam, posunPre, oblubene = new Set()) {
  const nastav = (typ, z, vers) => { const k = o.kroky.find((x) => x.typ === typ && !x.vynechane); if (!k || (k.skladba && !k.navrh)) return; prirad(k, z, z ? posunPre(z.id) : 0, vers); k.navrh = !!z; };
  const Z = zalmyNaDen(zoznam, o.den, o.rok), z = Z.find((x) => oblubene.has(celok(x.id))) ?? Z[0]; nastav("zalm", z); const zk = o.kroky.find((x) => x.typ === "zalm" && x.skladba), a = alelujaNaDen(zoznam, o.den, o.rok, zoznam.find((x) => x.id === zk?.skladba) ?? z); nastav("aleluja", a?.z, a?.vers);
  if (o.sekvencia) nastav("sekvencia", zoznam.find((x) => priecinok(x) === "sekvencie" && /svätodušn/i.test(x.nazov) && o.obdobie === "velkanoc" && /zoslanie/i.test(o.den))); return o;
}

/** Skladby na výber do kroku: obľúbené, ktoré sa hodia, potom ostatné vhodné a ďalšie obľúbené. */
export function naVyber(zoznam, typ, o, oblubene) {
  const jedna = zoznam.filter((z) => priecinok(z) === "aleluja" || !/-cast(?!1$)\d+$/.test(z.id)), je = (z) => oblubene.has(celok(z.id)), sadne = (z) => typ === "vlastny" ? false : hodiSa(z, typ, o.obdobie);
  const dnes = new Set((typ === "zalm" ? [zalmyNaDen(zoznam, o.den, o.rok), zalmyNaDen(zoznam, o.den)].find((x) => x.length) ?? [] : []).map((z) => z.id)), prv = (a) => [...a.filter((z) => dnes.has(z.id)), ...a.filter((z) => !dnes.has(z.id))];
  return { oblubeneVhodne: prv(jedna.filter((z) => je(z) && sadne(z))), vhodne: prv(jedna.filter((z) => !je(z) && sadne(z))), oblubene: jedna.filter((z) => je(z) && !sadne(z)), vsetky: jedna };
}

export const hraSa = (k) => !k.recitovane && !k.vynechane;
export const chybajuSkladby = (o) => o.kroky.filter((k) => hraSa(k) && !k.skladba).length;
/** Odpoveď kňaza: true = spieva sa, false = recituje sa, undefined = ešte som sa nepýtal. */
export function odpoved(o, co, spieva) { o.knaz[co] = spieva; for (const k of o.kroky) if (k.typ === co) k.recitovane = spieva === false; return o; }
/** Krok, ktorý sa mal recitovať alebo bol vynechaný, sa bude predsa hrať. */
export function vratKrok(o, k) { k.recitovane = k.vynechane = false; if (k.typ in o.knaz) o.knaz[k.typ] = true; return k; }
export const dalsiKrok = (o, id, smer = 1) => { const i = o.kroky.findIndex((k) => k.id === id); for (let j = i + smer; j >= 0 && j < o.kroky.length; j += smer) if (hraSa(o.kroky[j])) return o.kroky[j]; return null; };
export const poznamka = (o, k) => [k.vers && `č. ${k.vers}`, k.typ === "svaty" && o.knaz.prefacia === true && "Prefácia je spievaná"].filter(Boolean).join(" · ");

const veta = (t, n = 300) => typeof t === "string" && t.length <= n;
export const platnaOmsa = (o) => !!o && veta(o.id, 60) && o.id && veta(o.nazov) && veta(o.den) && veta(o.druh) && veta(o.obdobie) && Number.isFinite(o.zmenene) && !!o.knaz && typeof o.knaz === "object" && Array.isArray(o.kroky) && o.kroky.length < 200 && o.kroky.every((k) => k && veta(k.id, 60) && veta(k.typ, 30) && (k.skladba === null || veta(k.skladba, 80)) && veta(k.nazov) && Number.isInteger(k.posun) && k.posun >= -5 && k.posun <= 6);
