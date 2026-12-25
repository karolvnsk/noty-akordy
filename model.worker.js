// Jeden model = jeden worker. Po práci ho stránka celý ukončí, čím sa pamäť vráti telefónu.
import "./strop.js";
import { wasmMB } from "./pamat.js";
import { env, InferenceSession } from "./lib/ort/ort.wasm.min.js";
import { DEFAULT_CATALOG, resolveRole } from "./lib/homr/models/manifest.js";
import { segmentPage } from "./lib/homr/segmentation/segment.js";
import { encoderInput } from "./lib/homr/transformer/normalize.js";
import { dekoduj } from "./dekoder.js";

env.wasm.numThreads = 1;
env.wasm.wasmPaths = { mjs: new URL("./lib/ort/ort-wasm-simd-threaded.js", import.meta.url).href, wasm: new URL("./lib/ort/ort-wasm-simd-threaded.wasm", import.meta.url).href };
const SKLAD = "noty-modely-v1";
const post = (m, t) => self.postMessage(m, t ?? []);

/** Model z telefónu, alebo stiahnutý a overený kontrolným súčtom. */
async function bajty(rola, artefakt) {
  const url = new URL(`./modely/${rola}.onnx`, import.meta.url).href, kluc = `${url}?${artefakt.sha256}`;
  const sklad = await globalThis.caches?.open(SKLAD).catch(() => undefined);
  const mam = await sklad?.match(kluc);
  if (mam) { const b = new Uint8Array(await mam.arrayBuffer()); if (b.length === artefakt.bytes) return b; await sklad.delete(kluc); }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Model ${rola} sa nepodarilo stiahnuť (${r.status})`);
  const b = new Uint8Array(artefakt.bytes); let n = 0, hlas = 0;
  for (const c = r.body.getReader(); ;) {
    const { done, value } = await c.read(); if (done) break;
    if (n + value.length > b.length) throw new Error(`Model ${rola} má nesprávnu veľkosť`);
    b.set(value, n); n += value.length;
    if (n - hlas > 2e6) { hlas = n; post({ druh: "stahovanie", rola, n, spolu: b.length }); }
  }
  if (n !== b.length) throw new Error(`Model ${rola} sa stiahol neúplný`);
  if (globalThis.crypto?.subtle) {
    const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
    if (h !== artefakt.sha256) throw new Error(`Model ${rola} je poškodený`);
  }
  await sklad?.put(kluc, new Response(b)).catch(() => undefined);
  return b;
}

async function otvor(rola, davka) {
  const plan = resolveRole(DEFAULT_CATALOG, rola, { artifactsFor: "wasm", provider: "wasm" });
  let b = await bajty(rola, plan.artifact);
  const session = await InferenceSession.create(b, {
    executionProviders: ["wasm"], graphOptimizationLevel: "all", logSeverityLevel: 3,
    enableCpuMemArena: false, enableMemPattern: false,
    extra: { session: { disable_prepacking: "1" } },
    ...(davka ? { freeDimensionOverrides: { batch_size: davka } } : {}),
  });
  b = null;
  const typ = (zoznam) => (meno) => zoznam.find((x) => x.name === meno);
  return { session, plan, inputSpec: typ(plan.artifact.inputs), outputSpec: typ(plan.artifact.outputs) };
}

const PRACA = {
  async segnet({ strana }) {
    const m = await otvor("segnet", 1);
    const { masks } = await segmentPage(m, strana, { batch: 1, onProgress: (n, spolu) => post({ druh: "postup", rola: "segnet", n, spolu }) });
    return [masks];
  },
  async encoder({ platna }) {
    const m = await otvor("encoder"), von = [];
    for (const [i, p] of platna.entries()) {
      const vstup = encoderInput(p, m.inputSpec("input").type);
      const { output } = await m.session.run({ input: vstup });
      von.push({ data: output.data.slice(), dims: [...output.dims] }); output.dispose();
      post({ druh: "postup", rola: "encoder", n: i + 1, spolu: platna.length });
    }
    return [von, von.map((v) => v.data.buffer)];
  },
  async decoder({ kontexty }) {
    const m = await otvor("decoder"), von = [];
    for (const [i, k] of kontexty.entries()) {
      von.push((await dekoduj(m.session, k)).symboly);
      post({ druh: "postup", rola: "decoder", n: i + 1, spolu: kontexty.length });
    }
    return [von];
  },
};
self.onmessage = async ({ data }) => {
  try { const [vysledok, prenos] = await PRACA[data.rola](data.vstup); post({ druh: "hotovo", vysledok, wasmMB: wasmMB() }, prenos); }
  catch (e) { post({ druh: "chyba", sprava: `${e?.name ?? ""}: ${e?.message ?? e}`, wasmMB: wasmMB() }); }
};
