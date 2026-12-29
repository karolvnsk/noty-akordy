// Zaradenie skladby: druh, obdobie a časti omše, na ktoré sa hodí. Nové skladby ho majú zapísané v zozname z Drive (pole „zaradenie“), pri starších sa odvodí z označenia, čísla a názvu.
import { oddiel, priecinok, bezDiakritiky } from "./spevnik.js";

export const OBDOBIA = [["advent", "Advent"], ["vianoce", "Vianoce"], ["cezrok", "Cez rok"], ["post", "Pôst"], ["velkanoc", "Veľká noc"]].map(([id, nazov]) => ({ id, nazov }));
export const DRUHY_DNA = [["nedela", "Nedeľa"], ["slavnost", "Slávnosť"], ["sviatok", "Sviatok"], ["vsedny", "Všedný deň"]].map(([id, nazov]) => ({ id, nazov }));

const PIESEN = ["uvod", "obetovanie", "prijimanie", "podakovanie", "zaver"];
const JKS = { advent: PIESEN, vianoce: PIESEN, post: PIESEN, velkanoc: PIESEN, srdce: PIESEN, omsa: PIESEN, oltarna: ["obetovanie", "prijimanie", "podakovanie"], maria: ["uvod", "podakovanie", "zaver"], svati: ["uvod", "zaver"], zosnuli: PIESEN, ine: ["uvod", "podakovanie", "zaver"], litanie: [], dodatok: [] };
/** Omšové piesne v JKS majú pri slohách napísané, kam patria, napríklad „Krédo: 4.“ */
const NAPISY = [[/^kyrie/, "pane"], [/^gloria/, "slava"], [/^kredo/, "verim"], [/^ofert/, "obetovanie"], [/^sanktus/, "svaty"], [/^agnus/, "baranok"], [/^(komunio|prijimanie)/, "prijimanie"]];
function castiZoSloh(o) {
  const t = [...o.verse ?? [], ...(o.sekcie ?? []).flatMap((s) => s.stlpce.flatMap((c) => c.text?.r ?? [])).map((text) => ({ text }))], von = new Set();
  for (const { text } of t) { const m = /^\s*(\p{Lu}[\p{L}. ]{2,18}):/u.exec(text); if (m) for (const [re, cast] of NAPISY) if (re.test(bezDiakritiky(m[1]))) von.add(cast); } return [...von];
}
export const platneZaradenie = (x) => !!x && typeof x.druh === "string" && ["obdobia", "casti"].every((k) => Array.isArray(x[k]) && x[k].every((y) => typeof y === "string"));
const pamat = new WeakMap();
/** { druh, obdobia, casti }. Prázdne obdobia = hodí sa po celý rok. */
export function zaradenie(z) {
  let v = pamat.get(z); if (v) return v; const p = priecinok(z);
  if (platneZaradenie(z.zaradenie)) v = z.zaradenie;
  else if (p === "jks") { const o = oddiel(z); v = { druh: "jks", obdobia: ["advent", "vianoce", "post", "velkanoc"].includes(o) ? [o] : [], casti: [...new Set([...JKS[o], ...castiZoSloh(z.original)])] }; }
  else if (p === "aleluja") { const n = bezDiakritiky(z.nazov), post = n.startsWith("postne"); v = { druh: "aleluja", obdobia: post ? ["post"] : ["advent", "vianoce", "cezrok", "velkanoc"], casti: ["aleluja"] }; }
  else if (p === "sekvencie") v = { druh: "sekvencia", obdobia: [], casti: ["sekvencia"] };
  else if (p === "predohry") v = { druh: "predohra", obdobia: [], casti: ["predohra", "dohra"] };
  else if (p === "omsove") v = { druh: "spev", obdobia: [], casti: [] };
  else { const d = den(z); v = { druh: "zalm", obdobia: d ? [d.obdobie] : [], casti: ["zalm"] }; }
  pamat.set(z, v); return v;
}
export const hodiSa = (z, typ, obdobie) => { const x = zaradenie(z); return x.casti.includes(typ) && (!x.obdobia.length || !obdobie || x.obdobia.includes(obdobie)); };

// ---------- dni ----------
const SLAVNOSTI = /narodenie pana|bohorodick|zjavenie pana|nanebovstupenie|zoslanie|trojice|tela a krvi|najsvatejsieho srdca|krista krala|sv\. jozefa|zvestovanie|jana krstitela|petra a pavla|cyrila a metoda|nanebovzatie|sedembolestnej|vsetkych svatych|neposkvrnene|posvatenia chramu|velkonocna nedela$/;
const SVIATKY = /stefana|jana, apostola|nevinia|obetovanie pana|premenenie|povysenie|narodenie panny|lateran/;
const obdobieDna = (n) => /advent|neposkvrnene/.test(n) ? "advent" : /^\d+\. postna|kvetna|popolc|sv\. jozefa|zvestovanie/.test(n) ? "post" : /velkonocna|nanebovstupenie|zoslanie/.test(n) ? "velkanoc" : /(narodeni[ea]? pana|rodiny|bohorodick|zjavenie pana|krst krista|stefana|jana, apostola|nevinia)/.test(n) ? "vianoce" : "cezrok";
const druhDna = (n) => /^\d+\. (adventna |postna |velkonocna )?nedela$|rodiny|krst krista|po narodeni|kvetna/.test(n) ? "nedela" : SLAVNOSTI.test(n) ? "slavnost" : SVIATKY.test(n) ? "sviatok" : "vsedny";
/** Kedy je v omši sekvencia povinná. */
const maSekvenciu = (n) => n === "velkonocna nedela" || /zoslanie.*vo dne/.test(n);
const opisDna = (nazov) => { const n = bezDiakritiky(nazov); return { nazov, druh: druhDna(n), obdobie: obdobieDna(n), sekvencia: maSekvenciu(n) }; };
/** Deň, na ktorý je žalm: z „Ž 122 – 1. adventná nedeľa (nápev a) (rok A)“ spraví { nazov, rok, druh, obdobie }. */
export function den(z) {
  const i = z.nazov.indexOf(" – "); if (i < 0) return null; let nazov = z.nazov.slice(i + 3), rok = null; nazov = nazov.replace(/ \(rok ([ABC])\)/, (_, r) => ((rok = r), "")).replace(/ \((nápev [a-z]|\d)\)/, "").replace(/^Nedeľa v oktáve Narodenia Pána – /, "").trim(); return { ...opisDna(nazov), rok };
}
/** Dni bez žalmu v tomto spevníku, ktoré sa však v omši menia podľa pravidiel. */
const NAVYSE = ["Popolcová streda", "Kvetná nedeľa", "Veľkonočná nedeľa"].map((n) => ({ ...opisDna(n), roky: [] }));
/** Všetky dni zo spevníka, každý raz a v poradí, v akom idú v knihe. */
export function dni(zoznam) {
  const m = new Map(); for (const z of zoznam) { if (priecinok(z) !== "zalmy") continue; const d = den(z); if (!d) continue; const { rok, ...x } = d, y = m.get(d.nazov) ?? { ...x, roky: [] }; if (rok && !y.roky.includes(rok)) y.roky.push(rok); m.set(d.nazov, y); }
  const poradie = OBDOBIA.map((o) => o.id); return [...m.values(), ...NAVYSE.filter((x) => !m.has(x.nazov))].map((x, i) => [x, i]).sort(([a, i], [b, j]) => poradie.indexOf(a.obdobie) - poradie.indexOf(b.obdobie) || i - j).map(([x]) => x);
}
/** Žalmy na daný deň a rok. Sviatky, pri ktorých rok v knihe nie je, platia pre všetky roky. */
export const zalmyNaDen = (zoznam, nazov, rok) => zoznam.filter((z) => { if (!nazov || priecinok(z) !== "zalmy") return false; const d = den(z); return d?.nazov === nazov && (!rok || !d.rok || d.rok === rok); });

const RIMSKE = /(?:Aleluja|Verš pred evanjeliom) ([IVXL]+)(?:, č\. (\d+))?/g;
const cislaAleluja = (t) => [...t.matchAll(RIMSKE)].map((m) => ({ cislo: m[1], vers: m[2] }));
const naDen = (z, nazov, rok) => { const i = z.nazov.indexOf(" – "); if (i < 0) return false; const h = bezDiakritiky(nazov).replace(/^(\d+\.) nedela/, "$1 cezrocna nedela").replace(/^\d+\. (januara|februara|marca|aprila|maja|juna|jula|augusta|septembra|oktobra|novembra|decembra) (– )?/, "").replace(/[,.]/g, "").trim();
  return z.nazov.slice(i + 3).split(";").some((k) => { const m = /^(.*?)((?:\s[ABC],?)*)$/.exec(k.trim()), d = bezDiakritiky(m[1]).replace(/[,.]/g, "").trim(), H = h.replace(/[,.]/g, ""), roky = m[2].match(/[ABC]/g); return (d === H || d.startsWith(H + " ") || H.startsWith(d + " ")) && (!roky || !rok || roky.includes(rok)); }); };
/** Aleluja na daný deň: podľa čísla pri žalme, prípadne podľa zoznamu nedieľ pri Aleluja. Vráti { z, vers } alebo null. */
export function alelujaNaDen(zoznam, nazov, rok, zalm) {
  const A = zoznam.filter((z) => priecinok(z) === "aleluja"), C = cislaAleluja(zalm?.original.aleluja ?? ""); const cislo = (z) => cislaAleluja(z.nazov.split(" – ")[0])[0]?.cislo, post = (z) => bezDiakritiky(z.nazov).startsWith("postne"), jePost = /Verš pred/.test(zalm?.original.aleluja ?? "");
  for (const c of C) { const k = A.filter((z) => cislo(z) === c.cislo && post(z) === jePost); if (k.length) return { z: k.find((z) => naDen(z, nazov, rok)) ?? k[0], vers: c.vers }; }
  const k = nazov && A.find((z) => naDen(z, nazov, rok)); return k ? { z: k } : null;
}

/** Veľkonočná nedeľa podľa gregoriánskeho kalendára. */
export function velkaNoc(r) { const a = r % 19, b = Math.floor(r / 100), c = r % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return new Date(r, Math.floor(n / 31) - 1, (n % 31) + 1); }
const advent = (r) => new Date(r, 11, 25 - (new Date(r, 11, 25).getDay() || 7) - 21);
/** Obdobie cirkevného roka v daný deň, aby nová omša začínala správnou voľbou. */
export function obdobieDatumu(d = new Date()) {
  const r = d.getFullYear(), den = new Date(r, d.getMonth(), d.getDate()), posun = (x, n) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n), krst = posun(new Date(r, 0, 6), 7 - new Date(r, 0, 6).getDay()), V = velkaNoc(r);
  return den <= krst || den >= new Date(r, 11, 25) ? "vianoce" : den >= advent(r) ? "advent" : den >= posun(V, -46) && den < V ? "post" : den >= V && den <= posun(V, 49) ? "velkanoc" : "cezrok";
}

/** Rok nedeľných čítaní v daný deň. Nový sa začína prvou adventnou nedeľou. */
export function rokCitani(d = new Date()) { const r = d.getFullYear(); return "CAB"[(r + (d >= advent(r) ? 1 : 0)) % 3]; }
