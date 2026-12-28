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
