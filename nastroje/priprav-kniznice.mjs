// Skopíruje knižnice z node_modules do web/lib a prepíše importy na relatívne cesty,
// aby stránka fungovala na obyčajnom statickom hostingu bez ďalších nástrojov.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const nm = join(root, "node_modules"), lib = join(root, "web/lib");
rmSync(lib, { recursive: true, force: true }); mkdirSync(lib, { recursive: true });
const licencia = (z, n) => cpSync(join(nm, z), join(lib, n));

mkdirSync(join(lib, "ort"));
for (const f of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) cpSync(join(nm, "onnxruntime-web/dist", f), join(lib, "ort", f.replace(/\.mjs$/, ".js")));
// Niektoré hostingy nepoznajú príponu .mjs, preto sa všetko volá .js
const ort = join(lib, "ort/ort.wasm.min.js");
writeFileSync(ort, readFileSync(ort, "utf8").replaceAll("ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.js").replace(/\n\/\/# sourceMappingURL.*/, ""));

cpSync(join(nm, "robust-predicates/esm"), join(lib, "robust-predicates"), { recursive: true });
cpSync(join(nm, "robust-predicates/index.js"), join(lib, "robust-predicates/index.js"));
writeFileSync(join(lib, "robust-predicates/index.js"), readFileSync(join(lib, "robust-predicates/index.js"), "utf8").replaceAll("./esm/", "./"));
writeFileSync(join(lib, "delaunator.js"), readFileSync(join(nm, "delaunator/index.js"), "utf8").replace("'robust-predicates'", "'./robust-predicates/index.js'").replace(/\n\/\/# sourceMappingURL.*/, ""));

const ciele = { "onnxruntime-web": "ort/ort.wasm.min.js", delaunator: "delaunator.js" };
cpSync(join(nm, "homr-web/dist"), join(lib, "homr"), { recursive: true, filter: (s) => !/\.(d\.ts|map)$/.test(s) });
for (const f of readdirSync(join(lib, "homr"), { recursive: true })) {
  if (!f.endsWith(".js")) continue;
  const p = join(lib, "homr", f);
  let t = readFileSync(p, "utf8").replace(/\n\/\/# sourceMappingURL.*/, "");
  for (const [meno, ciel] of Object.entries(ciele)) {
    let r = relative(dirname(p), join(lib, ciel)).replaceAll("\\", "/"); if (!r.startsWith(".")) r = "./" + r;
    t = t.replaceAll(`from "${meno}"`, `from "${r}"`).replaceAll(`import("${meno}")`, `import("${r}")`);
  }
  writeFileSync(p, t);
}
licencia("homr-web/LICENSE", "homr/LICENSE"); licencia("homr-web/NOTICE", "homr/NOTICE");
licencia("delaunator/LICENSE", "delaunator.LICENSE"); licencia("robust-predicates/LICENSE", "robust-predicates/LICENSE");
console.log("knižnice pripravené");

// Tesseract (čítanie akordov a textu): len jadrá LSTM a malé slovenské dáta
const tess = join(lib, "tesseract"); mkdirSync(tess);
for (const f of ["tesseract.esm.min.js", "worker.min.js"]) writeFileSync(join(tess, f), readFileSync(join(nm, "tesseract.js/dist", f), "utf8").replace(/\n\/\/# sourceMappingURL.*/, ""));
for (const f of ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"]) cpSync(join(nm, "tesseract.js-core", f), join(tess, f));
cpSync(join(nm, "@tesseract.js-data/slk/4.0.0_best_int/slk.traineddata.gz"), join(tess, "slk.traineddata.gz"));
licencia("tesseract.js/LICENSE.md", "tesseract/LICENSE.md"); licencia("tesseract.js-core/LICENSE", "tesseract/jadro.LICENSE");

// PDF.js (otváranie PDF): zostava pre staršie Safari, písma a dekodéry skenov
const pj = join(lib, "pdfjs"), pz = join(nm, "pdfjs-dist"); mkdirSync(join(pj, "wasm"), { recursive: true });
for (const f of ["pdf", "pdf.worker"]) writeFileSync(join(pj, f + ".min.js"), readFileSync(join(pz, "legacy/build", f + ".min.mjs"), "utf8").replace(/\n\/\/# sourceMappingURL.*/, ""));
for (const f of ["cmaps", "standard_fonts"]) cpSync(join(pz, f), join(pj, f), { recursive: true });
for (const f of readdirSync(join(pz, "wasm"))) if (!/quickjs/i.test(f)) cpSync(join(pz, "wasm", f), join(pj, "wasm", f));
licencia("pdfjs-dist/LICENSE", "pdfjs/LICENSE");

// Verovio (kreslenie nôt)
const ver = join(lib, "verovio"), vz = join(nm, "verovio/dist"); mkdirSync(ver);
for (const f of ["verovio", "verovio-module"]) cpSync(join(vz, f + ".mjs"), join(ver, f + ".js"));
// Text licencie v balíku chýba, preto je uložený v nastroje/
cpSync(join(root, "nastroje/LGPL-3.0.txt"), join(ver, "LICENSE"));
