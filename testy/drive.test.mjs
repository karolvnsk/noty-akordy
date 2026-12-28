// Spevník na Drive: samostatné priečinky Žalmy, Aleluja a Sekvencie (skutočný drive/Kod.gs s náhradným Drive).
import test from "node:test"; import assert from "node:assert/strict"; import { nahradnyDrive } from "../nastroje/nahradny-drive.mjs";
const data = (id) => JSON.stringify({ druh: "noty-akordy-spevnik", zalmy: [{ id, nazov: "Skúška " + id, original: { cislo: "S 1" }, zdroj: { strana: 1 }, overene: { odtlacok: "a" } }] });
const kde = (D, id) => { const f = D.drive.find((x) => x.description && JSON.parse(x.description).id === id); return f.parents.map((p) => D.drive.find((x) => x.id === p).name); };
test("nová strana ide do svojho priečinka, stará sa doň presunie a zoznam ostane celý", async (t) => {
  const D = await nahradnyDrive(); t.after(() => D.koniec()); const spravca = D.vlast.get("spravca"), kluc = D.vlast.get("kluc"), pridaj = (id) => D.posli({ akcia: "pridaj-zalm", spravca, subor: id + ".json", data: data(id) });
  D.drive.push({ id: "stary", name: "stary.json", parents: [D.vlast.get("spevnik")], description: JSON.stringify({ id: "skuska-1" }), blob: { d: Buffer.from(JSON.stringify({ text: data("skuska-1") })) } });
  for (const id of ["skuska-2", "skuska-3-aleluja", "skuska-4-sekvencia-cast1", "skuska-5-sekvencia-cast2"]) assert.ok(pridaj(id).ok);
  assert.deepEqual(["skuska-1", "skuska-2", "skuska-3-aleluja", "skuska-4-sekvencia-cast1", "skuska-5-sekvencia-cast2"].map((x) => kde(D, x).join()), ["spevnik žalmy", "Žalmy", "Aleluja", "Sekvencie", "Sekvencie"]);
  const zoznam = () => D.posli({ kluc, akcia: "zalmy" }).zalmy.map((z) => z.id).sort(); assert.equal(zoznam().length, 5);
  assert.equal(D.posli({ akcia: "zorad-spevnik", spravca: kluc }).chyba, "kluc"); assert.deepEqual(D.posli({ akcia: "zorad-spevnik", spravca }), { ok: true, presunute: 1, zostava: 0 });
  assert.deepEqual(kde(D, "skuska-1"), ["Žalmy"]); assert.equal(zoznam().length, 5); assert.ok(D.posli({ kluc, akcia: "zalm", ids: ["skuska-1"] }).ok);
  assert.equal(D.posli({ akcia: "zorad-spevnik", spravca }).presunute, 0); assert.ok(pridaj("skuska-1").uz); assert.equal(zoznam().length, 5); assert.equal(D.drive.filter((x) => x.name === "Žalmy").length, 1);
});
test("zber: každá funkcia má vlastný priečinok, staršie skladby sa doň presunú aj so súbormi", async (t) => {
  const D = await nahradnyDrive(); t.after(() => D.koniec()); const spravca = D.vlast.get("spravca"), kluc = D.vlast.get("kluc"), koren = D.vlast.get("koren"), posli = (priecinok, subor = "fotka-1.jpg") => D.posli({ kluc, priecinok, subor, data: "e30=" });
  const v = (meno) => { const f = D.drive.filter((x) => x.name === meno); assert.equal(f.length, 1, meno); return D.drive.find((x) => x.id === f[0].parents[0]).name; };
  D.drive.push({ id: "stara", name: "2026-01-01 100000 noty akordy 11111111", parents: [koren] }, { id: "foto", name: "fotka-1.jpg", parents: ["stara"], blob: { d: Buffer.from("") } });
  const L = { "2026-01-02 100000 Eva akordy 22222222": "Akordy zlepšovanie", "2026-01-02 100001 Eva noty 33333333": "Noty zlepšovanie", "2026-01-02 100002 Eva rukopis 44444444": "Noty písané rukou zlepšovanie", "2026-01-02 100003 Eva zalm 55555555": "Žalmy zlepšovanie", "2026-01-02 100004 Eva undefined 66666666": "Akordy zlepšovanie", "2026-01-02 Test": "Noty a akordy - zber" };
  for (const [m, kam] of Object.entries(L)) { assert.ok(posli(m).ok); assert.ok(posli(m, "precitane.json").ok); assert.equal(v(m), kam); }
  assert.equal(D.posli({ akcia: "zorad-zber", spravca: kluc }).chyba, "kluc"); assert.deepEqual(D.posli({ akcia: "zorad-zber", spravca }), { ok: true, presunute: 1, zostava: 0 });
  assert.equal(v("2026-01-01 100000 noty akordy 11111111"), "Akordy zlepšovanie"); assert.ok(posli("2026-01-01 100000 noty akordy 11111111").uz); assert.equal(D.posli({ akcia: "zorad-zber", spravca }).presunute, 0);
  const E = await nahradnyDrive(); t.after(() => E.koniec()); assert.ok(E.posli({ akcia: "zorad-zber", spravca: E.vlast.get("spravca") }).ok); for (const m of ["Akordy zlepšovanie", "Noty zlepšovanie", "Noty písané rukou zlepšovanie", "Žalmy zlepšovanie"]) assert.equal(E.drive.filter((x) => x.name === m).length, 1, m);
});
test("piesne JKS majú na Drive vlastný priečinok a sú v zozname", async (t) => {
  const D = await nahradnyDrive(); t.after(() => D.koniec()); const spravca = D.vlast.get("spravca"), kluc = D.vlast.get("kluc");
  assert.ok(D.posli({ akcia: "pridaj-zalm", spravca, subor: "JKS 900 - Skúška.json", data: data("jks-900") }).ok); assert.equal(kde(D, "jks-900").join(), "Jednotný katolícky spevník");
  assert.equal(D.posli({ kluc, akcia: "zalmy" }).zalmy.map((z) => z.id).join(), "jks-900"); assert.ok(D.posli({ kluc, akcia: "zalm", ids: ["jks-900"] }).ok);
});
