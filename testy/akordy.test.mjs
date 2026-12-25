import test from "node:test"; import assert from "node:assert/strict";
import { citajAkord, vypisAkord, transponuj, odhadniZapis, odhadniToninu, nazovTonu, poltony } from "../web/akordy.js";
const tr = (s, n, z = "sk", von = z) => transponuj(s.split(" ").map((x) => { const a = citajAkord(x, z); assert.ok(a, x); return a; }), n).map((a) => vypisAkord(a, von)).join(" ");
test("zadaný príklad: C G Ami F o 2 nižšie", () => assert.equal(tr("C G Ami F", -2), "B F Gmi Es"));
test("rovnaký príklad anglicky", () => assert.equal(tr("C G Ami F", -2, "sk", "en"), "Bb F Gm Eb"));
test("krížikové a béčkové tóniny", () => {
  assert.equal(tr("C G Ami F", 2), "D A Hmi G"); assert.equal(tr("C G Ami F", 4), "E H Cismi A");
  assert.equal(tr("C G Ami F", 1), "Des As Bmi Ges"); assert.equal(tr("C G Ami F", 3), "Es B Cmi As");
  assert.equal(tr("G D Emi C", -1), "Fis Cis Dismi H"); assert.equal(tr("Ami Dmi E Ami", 2), "Hmi Emi Fis Hmi");
  assert.equal(tr("Ami Dmi E Ami", -2), "Gmi Cmi D Gmi"); assert.equal(tr("E H Cismi A", -4), "C G Ami F");
});
test("H a B sa nepomýlia", () => {
  assert.equal(vypisAkord(citajAkord("B", "sk"), "en"), "Bb"); assert.equal(vypisAkord(citajAkord("H", "sk"), "en"), "B");
  assert.equal(vypisAkord(citajAkord("B", "en"), "sk"), "H"); assert.equal(vypisAkord(citajAkord("Bb", "en"), "sk"), "B"); assert.equal(vypisAkord(citajAkord("Bm7", "en"), "sk"), "Hmi7");
});
test("prípony a bas", () => {
  for (const x of ["Asus4", "Esus4", "Es", "As", "Cmaj7", "Fismi7", "Dmi7", "G7", "Hdim", "Cadd9", "D/Fis", "Ami/G", "Es/B", "C+", "Gsus2", "Asmi", "Dis", "F6", "G13", "Hmi7b5"]) assert.equal(vypisAkord(citajAkord(x)), x);
  assert.equal(vypisAkord(citajAkord("F#m")), "Fismi"); assert.equal(vypisAkord(citajAkord("a")), "Ami"); assert.equal(vypisAkord(citajAkord("fis")), "Fismi");
  assert.equal(tr("D/Fis G", -2), "C/E F");
});
test("slová nie sú akordy", () => { for (const x of ["Ahoj", "Boh", "Ako", "Do", "Emil", "Dal", "Gitara", "", "Ale", "Aj", "I"]) assert.equal(citajAkord(x), null, x); });
test("každý posun sedí na poltóny, ide späť a nemá dvojité znamienka", () => {
  for (const p of ["C G Ami F", "E A H7 Cismi", "Es B Cmi As", "Dmi Gmi A7 B", "Fis H Cis Dismi", "Ges Ces Des Esmi"]) for (let n = -11; n <= 11; n++) {
    const a = p.split(" ").map((x) => citajAkord(x)), b = transponuj(a, n);
    a.forEach((x, i) => { assert.equal((poltony(x.f) + n + 24) % 12, poltony(b[i].f)); assert.ok(!/isis|eses/.test(nazovTonu(b[i].f)));
      if (n) assert.deepEqual(citajAkord(vypisAkord(b[i], "en"), "en").f, b[i].f); assert.equal(citajAkord(vypisAkord(b[i])).f, b[i].f); });
  }
  assert.equal(tr("C G Ami F", 0), "C G Ami F");
});
test("odhad zápisu a tóniny", () => {
  assert.equal(odhadniZapis(["C", "H7", "Emi"]), "sk"); assert.equal(odhadniZapis(["F", "Bb", "C"]), "en"); assert.equal(odhadniZapis(["E", "A", "B", "C#m"]), "en");
  assert.equal(odhadniZapis(["F", "B", "C", "Dmi"]), "sk"); assert.equal(odhadniZapis(["C", "G"]), "sk"); assert.equal(odhadniZapis(["G", "D", "Bm", "C"]), "en");
  const t = odhadniToninu(["Ami", "F", "C", "G", "Ami"].map((x) => citajAkord(x))); assert.deepEqual(t, { f: 3, mol: true });
});
