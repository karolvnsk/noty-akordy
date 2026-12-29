// Pravidlá omše a zaradenie skladieb. Všetky skladby sú vymyslené.
import assert from "node:assert/strict"; import test from "node:test";
import { akoVzor, chybajuSkladby, dalsiKrok, hraSa, naVyber, navrhniSkladby, navrhKrokov, nazovKroku, novaOmsa, novyKrok, odpoved, platnaOmsa, pravidla, prirad, vlozKrok, vratKrok, zmenDen, zoVzoru } from "../web/omsa.js";
import { alelujaNaDen, den, dni, hodiSa, obdobieDatumu, rokCitani, velkaNoc, zalmyNaDen, zaradenie } from "../web/zaradenie.js";
import { popisMojej, precitajZoznam } from "../web/spevnik.js";
const z = (id, nazov, x = {}) => ({ id, nazov, zdroj: { strana: 1 }, original: { cislo: "", aleluja: "", hlava: { nad: "", titul: "", pod: "" }, verse: [], sekcie: [], ...x } });
const SPEV = [z("k-001-z1", "Ž 1 – 1. adventná nedeľa (rok A)", { aleluja: "Aleluja II, č. 3" }), z("k-002-z2", "Ž 2 – 1. adventná nedeľa (nápev a) (rok B)"), z("k-003-z3", "Ž 3 – 27. decembra – Svätého Jána, apoštola a evanjelistu"), z("k-004-z4", "Ž 4 – 2. pôstna nedeľa (rok A)", { aleluja: "Verš pred evanjeliom II, č. 1" }), z("k-005-z5", "Ž 5 – 5. nedeľa (rok A)"), z("k-006-z6", "Ž 6 – 29. júna Sv. Petra a Pavla, apoštolov, vo dne"), z("k-007-z7", "Ž 7 – Zoslanie Ducha Svätého, vo dne"), z("k-008-z8", "Ž 8 – Nedeľa v oktáve Narodenia Pána – Svätej rodiny (rok B)"), z("k-009-z9", "Ž 9 – 2. nedeľa po Narodení Pána (rok A)"),
  z("k-101-aleluja", "Aleluja I – 5. cezročná nedeľa B"), z("k-102-aleluja", "Aleluja II – 1. adventná nedeľa A; 5. cezročná nedeľa A, C"), z("k-103-aleluja", "Pôstne obdobie, Verš pred evanjeliom II – 2. pôstna nedeľa A, B, C"),
  z("k-050-sekvencia-cast1", "Skúšobná – svätodušná sekvencia"), z("k-050-sekvencia-cast2", "Skúšobná – svätodušná sekvencia"), z("jks-003", "3. Skúška"), z("jks-040", "40. Skúška"), z("jks-250", "250. Skúška", { verse: [{ text: "Glória: 2. La la." }, { text: "Sanktus: 3. La." }] }), z("jks-340", "340. Skúška")];
const nedela = (obdobie, x = {}) => ({ druh: "nedela", obdobie, rok: "A", ...x }), typy = (o) => o.kroky.filter(hraSa).map((k) => k.typ);

test("Sláva, Verím a sekvencia podľa dňa", () => {
  assert.deepEqual(pravidla(nedela("cezrok")), { slava: true, verim: true, sekvencia: false }); for (const o of ["advent", "post"]) assert.deepEqual(pravidla(nedela(o)), { slava: false, verim: true, sekvencia: false });
  assert.deepEqual(pravidla({ druh: "slavnost", obdobie: "post" }), { slava: true, verim: true, sekvencia: false }); assert.deepEqual(pravidla({ druh: "sviatok", obdobie: "cezrok" }), { slava: true, verim: false, sekvencia: false }); assert.deepEqual(pravidla({ druh: "vsedny", obdobie: "cezrok" }), { slava: false, verim: false, sekvencia: false });
});
test("navrhnuté kroky idú v poradí omše", () => {
  assert.deepEqual(navrhKrokov(nedela("cezrok")).map((k) => k.typ), ["predohra", "uvod", "pane", "slava", "zalm", "aleluja", "verim", "obetovanie", "svaty", "aklamacia", "amen", "otcenas", "baranok", "prijimanie", "podakovanie", "zaver", "dohra"]);
  const s = navrhKrokov({ druh: "slavnost", obdobie: "velkanoc", sekvencia: true }).map((k) => k.typ); assert.equal(s.indexOf("sekvencia"), s.indexOf("aleluja") - 1); const o = novaOmsa(nedela("post")); assert.equal(nazovKroku(o.kroky.find((k) => k.typ === "aleluja"), o), "Spev pred evanjeliom");
});
test("deň zo žalmu: druh, obdobie a rok", () => {
  assert.deepEqual(den(SPEV[1]), { nazov: "1. adventná nedeľa", rok: "B", druh: "nedela", obdobie: "advent", sekvencia: false }); const d = (i) => { const x = den(SPEV[i]); return `${x.druh} ${x.obdobie} ${x.sekvencia}`; };
  assert.equal(d(2), "sviatok vianoce false"); assert.equal(d(3), "nedela post false"); assert.equal(d(4), "nedela cezrok false"); assert.equal(d(5), "slavnost cezrok false"); assert.equal(d(6), "slavnost velkanoc true"); assert.equal(den(SPEV[7]).nazov, "Svätej rodiny"); assert.equal(d(8), "nedela vianoce false");
  const D = dni(SPEV); assert.deepEqual(D.find((x) => x.nazov === "1. adventná nedeľa").roky, ["A", "B"]); assert.ok(D.find((x) => x.nazov === "Veľkonočná nedeľa").sekvencia);
});
test("žalm a Aleluja na zvolený deň", () => {
  assert.deepEqual(zalmyNaDen(SPEV, "1. adventná nedeľa", "B").map((x) => x.id), ["k-002-z2"]); assert.equal(zalmyNaDen(SPEV, "", "A").length, 0);
  assert.deepEqual([alelujaNaDen(SPEV, "1. adventná nedeľa", "A", SPEV[0])].map((a) => [a.z.id, a.vers]), [["k-102-aleluja", "3"]]); assert.equal(alelujaNaDen(SPEV, "2. pôstna nedeľa", "A", SPEV[3]).z.id, "k-103-aleluja");
  assert.equal(alelujaNaDen(SPEV, "5. nedeľa", "A", null).z.id, "k-102-aleluja"); assert.equal(alelujaNaDen(SPEV, "5. nedeľa", "B", null).z.id, "k-101-aleluja"); assert.equal(alelujaNaDen(SPEV, "7. nedeľa", "A", null), null);
});
test("návrh skladieb neprepíše, čo vybral používateľ", () => {
  const o = novaOmsa(nedela("advent", { den: "1. adventná nedeľa" })), k = (t) => o.kroky.find((x) => x.typ === t); navrhniSkladby(o, SPEV, (id) => (id === "k-001-z1" ? -2 : 0)); assert.equal(k("zalm").skladba, "k-001-z1"); assert.equal(k("zalm").posun, -2); assert.equal(k("aleluja").vers, "3");
  zmenDen(o, nedela("advent", { den: "1. adventná nedeľa", rok: "B" })); navrhniSkladby(o, SPEV, () => 0); assert.equal(k("zalm").skladba, "k-002-z2"); prirad(k("zalm"), SPEV[4], 1); delete k("zalm").navrh; navrhniSkladby(o, SPEV, () => 0); assert.equal(k("zalm").skladba, "k-005-z5"); assert.equal(k("zalm").posun, 1);
});
test("zmena dňa pridá alebo vynechá len to, čo určujú pravidlá", () => {
  const o = novaOmsa(nedela("cezrok")); prirad(o.kroky[3], SPEV[16], 0); zmenDen(o, nedela("advent")); assert.ok(!typy(o).includes("slava")); assert.equal(o.kroky[3].skladba, "jks-250", "skladba ostane, keby sa Sláva vrátila"); zmenDen(o, { druh: "slavnost", obdobie: "velkanoc", rok: "A", sekvencia: true }); const t = typy(o); assert.ok(t.includes("slava")); assert.equal(t.indexOf("sekvencia"), t.indexOf("aleluja") - 1);
  o.kroky.find((k) => k.typ === "verim").vynechane = true; zmenDen(o, nedela("velkanoc")); assert.ok(!typy(o).includes("verim"), "ručne vynechané ostane vynechané");
});
test("kroky: pridanie na správne miesto a viac piesní na prijímanie", () => {
  const o = novaOmsa(nedela("cezrok")), p = o.kroky.find((k) => k.typ === "prijimanie"), d = vlozKrok(o, novyKrok("prijimanie")); assert.equal(o.kroky.indexOf(d), o.kroky.indexOf(p) + 1); assert.equal(nazovKroku(d, o), "Prijímanie 2"); const e = vlozKrok(o, novyKrok("prijimanie"), p.id); assert.equal(o.kroky.indexOf(e), o.kroky.indexOf(p) + 1);
  assert.equal(o.kroky.indexOf(vlozKrok(o, novyKrok("sekvencia"))), o.kroky.findIndex((k) => k.typ === "aleluja") - 1); assert.equal(o.kroky.at(-1).typ, "dohra"); vlozKrok(o, novyKrok("vlastny")); assert.equal(o.kroky.at(-1).typ, "vlastny");
});
test("recitované kroky sa preskočia a dajú sa vrátiť", () => {
  const o = novaOmsa(nedela("cezrok")), k = (t) => o.kroky.find((x) => x.typ === t), n = chybajuSkladby(o); odpoved(o, "slava", false); odpoved(o, "prefacia", true); assert.equal(chybajuSkladby(o), n - 1); assert.equal(dalsiKrok(o, k("pane").id).typ, "zalm"); assert.equal(dalsiKrok(o, k("zalm").id, -1).typ, "pane"); vratKrok(o, k("slava")); assert.equal(dalsiKrok(o, k("pane").id).typ, "slava"); assert.equal(o.knaz.slava, true);
  assert.equal(dalsiKrok(o, o.kroky.at(-1).id), null); assert.equal(dalsiKrok(o, o.kroky[0].id, -1), null);
});
test("vzor: nová omša má iné označenie a nemá odpovede kňaza", () => {
  const o = novaOmsa(nedela("cezrok")); prirad(o.kroky[1], SPEV[14], -3); odpoved(o, "verim", false); const v = akoVzor(o, "Bežná nedeľa"), n = zoVzoru(v, nedela("advent")); assert.ok(v.vzor && !n.vzor && n.id !== v.id && v.id !== o.id); assert.equal(n.kroky[1].skladba, "jks-003"); assert.equal(n.kroky[1].posun, -3); assert.deepEqual(n.knaz, {}); assert.ok(n.kroky.every((k) => !k.recitovane)); assert.ok(!typy(n).includes("slava")); n.kroky[1].posun = 4; assert.equal(o.kroky[1].posun, -3);
});
test("zaradenie: odvodené aj zapísané na Drive", () => {
  assert.deepEqual(zaradenie(SPEV[14]).obdobia, ["advent"]); assert.ok(hodiSa(SPEV[14], "uvod", "advent") && !hodiSa(SPEV[14], "uvod", "cezrok")); assert.ok(hodiSa(SPEV[16], "slava", "cezrok") && hodiSa(SPEV[16], "svaty", "post") && !hodiSa(SPEV[14], "slava", "advent")); assert.ok(!hodiSa(SPEV[17], "obetovanie", "cezrok"));
  assert.ok(hodiSa(SPEV[11], "aleluja", "post") && !hodiSa(SPEV[10], "aleluja", "post")); const [n] = precitajZoznam([{ id: "spev-001", nazov: "Skúšobný spev", odtlacok: "x", zaradenie: { druh: "spev", obdobia: [], casti: ["baranok"] } }]); assert.ok(hodiSa(n, "baranok", "post") && !hodiSa(n, "svaty", "post")); assert.equal(zaradenie({ ...SPEV[14], zaradenie: { druh: 1 } }).druh, "jks", "poškodené zaradenie sa nepoužije"); assert.deepEqual(zaradenie(z("predohra-1", "Skúška")).casti, ["predohra", "dohra"]);
});
test("výber: najprv obľúbené, ktoré sa hodia", () => {
  const o = novaOmsa(nedela("advent", { den: "1. adventná nedeľa" })), v = naVyber(SPEV, "uvod", o, new Set(["jks-250", "k-005-z5"])); assert.deepEqual(v.oblubeneVhodne.map((x) => x.id), ["jks-250"]); assert.deepEqual(v.vhodne.map((x) => x.id), ["jks-003", "jks-340"]); assert.deepEqual(v.oblubene.map((x) => x.id), ["k-005-z5"]); assert.equal(v.vsetky.filter((x) => x.id.includes("sekvencia")).length, 1, "skladba s viacerými stranami je v ponuke raz"); assert.equal(naVyber(SPEV, "zalm", o, new Set()).vhodne[0].id, "k-001-z1", "žalm na zvolený deň je prvý");
});
test("dátumy: Veľká noc, obdobie a rok čítaní", () => {
  assert.deepEqual([2024, 2026, 2027].map((r) => velkaNoc(r).toDateString()), ["Sun Mar 31 2024", "Sun Apr 05 2026", "Sun Mar 28 2027"]); const d = (r, m, x) => new Date(r, m - 1, x, 12);
  assert.deepEqual([d(2026, 11, 28), d(2026, 11, 29), d(2026, 12, 24), d(2026, 12, 29), d(2027, 1, 10), d(2027, 1, 11), d(2027, 2, 9), d(2027, 2, 10), d(2027, 3, 28), d(2027, 5, 16), d(2027, 5, 17)].map(obdobieDatumu), ["cezrok", "advent", "advent", "vianoce", "vianoce", "cezrok", "cezrok", "post", "velkanoc", "velkanoc", "cezrok"]); assert.deepEqual([d(2026, 11, 28), d(2026, 11, 29), d(2027, 6, 1), d(2027, 11, 28)].map(rokCitani), ["A", "B", "B", "C"]);
});
test("moja tónina slovami a kontrola uloženej omše", () => {
  assert.equal(popisMojej(SPEV[0], -2), "o 2 poltóny nižšie než originál"); assert.equal(popisMojej(SPEV[0], 1), "o 1 poltón vyššie než originál"); assert.equal(popisMojej(SPEV[0], 0), "ako originál"); const o = novaOmsa(nedela("cezrok")); assert.ok(platnaOmsa(o)); assert.ok(!platnaOmsa({ ...o, kroky: [{ ...o.kroky[0], posun: 9 }] })); assert.ok(!platnaOmsa({ ...o, kroky: null })); assert.ok(!platnaOmsa(null));
});
