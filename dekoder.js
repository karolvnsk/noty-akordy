// Rovnaký postup ako runDecoder v homr-web, ale šetrí pamäť: údaje o obrázku ("cross" cache)
// sa po prvom kroku nemenia, preto si ich z modelu pýtame len raz.
import { Tensor } from "./lib/ort/ort.wasm.min.js";
import { DECODER_CACHE_IN, DECODER_CACHE_OUT } from "./lib/homr/models/manifest.js";
import { MAX_SEQ_LEN } from "./lib/homr/transformer/decoder.js";
import { tokenAt, tokenIndex } from "./lib/homr/transformer/vocabulary.js";
import { argmax } from "./lib/homr/image/numeric.js";
const HLAVY = { rhythm: "rhythms", pitch: "pitchs", lift: "lifts", articulation: "articulations", slur: "slurs", position: "positions" };
const EOS = tokenIndex("rhythm", "EOS"), BOS = tokenIndex("rhythm", "BOS");
const LOGITY = [...Object.values(HLAVY).map((x) => `out_${x}`), "attention"];

export async function dekoduj(session, kontext) {
  const sirka = 512, f = {}, ids = {};
  for (const h of Object.keys(HLAVY)) if (h !== "position") { ids[h] = new BigInt64Array(1); f[HLAVY[h]] = new Tensor("int64", ids[h], [1, 1]); }
  ids.rhythm[0] = BigInt(BOS);
  const dlzka = new BigInt64Array(1); f.cache_len = new Tensor("int64", dlzka, [1]);
  f.context = new Tensor("float32", kontext.data, kontext.dims);
  for (const n of DECODER_CACHE_IN) f[n] = new Tensor("float32", new Float32Array(0), [1, 8, 0, 64]);
  const riadkov = kontext.dims[1], symboly = [];
  let menia = DECODER_CACHE_OUT;
  for (let krok = 0; krok < MAX_SEQ_LEN; krok += 1) {
    dlzka[0] = BigInt(krok);
    const von = await session.run(f, [...LOGITY, ...menia]);
    DECODER_CACHE_OUT.forEach((n, i) => { if (von[n]) { f[DECODER_CACHE_IN[i]].dispose(); f[DECODER_CACHE_IN[i]] = von[n]; } });
    if (krok === 0) {
      f.context = new Tensor("float32", kontext.data.slice(0, sirka), [1, 1, sirka]);
      // Vlastná pamäť má po prvom kroku dĺžku 1, údaje o obrázku majú dĺžku kontextu.
      menia = DECODER_CACHE_OUT.filter((n) => von[n].dims[2] !== riadkov);
    }
    const id = {}; for (const [h, x] of Object.entries(HLAVY)) id[h] = argmax(von[`out_${x}`].data);
    if (id.rhythm === EOS) break;
    for (const h of Object.keys(ids)) ids[h][0] = BigInt(id[h]);
    const [x, y] = von.attention.data;
    symboly.push({ ...Object.fromEntries(Object.keys(HLAVY).map((h) => [h, tokenAt(h, id[h])])), coordinates: { x: x ?? NaN, y: y ?? NaN } });
  }
  return { symboly, menia: menia.length };
}
