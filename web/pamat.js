// Musí sa načítať pred onnxruntime. Sleduje pamäť WebAssembly a znižuje jej strop:
// onnxruntime si inak pýta rezerváciu až 4 GB, čo iPhone nemusí povoliť.
const NOVY_STROP = globalThis.__stropStranok ?? 0; // 1 stránka = 64 KB, 0 = nemeniť
const pamati = [];
const Povodna = WebAssembly.Memory;
WebAssembly.Memory = new Proxy(Povodna, {
  construct(ciel, [o]) {
    const strop = globalThis.__stropStranok ?? NOVY_STROP;
    const m = new ciel(strop && o.maximum > strop ? { ...o, maximum: strop } : o);
    pamati.push(m);
    return m;
  },
});
const sleduj = (exporty) => { for (const v of Object.values(exporty)) if (v instanceof Povodna && !pamati.includes(v)) pamati.push(v); };
const povInst = WebAssembly.instantiate;
WebAssembly.instantiate = async (...a) => { const r = await povInst.apply(WebAssembly, a); sleduj((r.instance ?? r).exports); return r; };
/** Koľko MB pamäte si WebAssembly v tomto procese vzal. Nikdy neklesá, takže je to maximum. */
export const wasmMB = () => Math.round(pamati.reduce((s, m) => s + m.buffer.byteLength, 0) / 1048576);
