// Riadi čítanie: naraz beží vždy len jeden worker a po práci sa celý ukončí.
const NAZOV = { priprav: "Pripravujem obrázok", segnet: "Hľadám noty na strane", osnovy: "Hľadám osnovy", encoder: "Čítam riadky", decoder: "Rozpoznávam noty", zapis: "Zapisujem noty" };
const MODELY = new Set(["segnet", "encoder", "decoder"]);

function krok(rola, vstup, hlas, denik) {
  return new Promise((ok, zle) => {
    const w = new Worker(new URL(MODELY.has(rola) ? "./model.worker.js" : "./strana.worker.js", import.meta.url), { type: "module" }), t0 = performance.now();
    const koniec = (f, v, mb) => { w.terminate(); denik.push({ rola, sekund: +((performance.now() - t0) / 1000).toFixed(1), wasmMB: mb }); f(v); };
    w.onmessage = ({ data }) => {
      if (data.druh === "stahovanie") hlas(`Sťahujem model (${rola}) ${Math.round(data.n / 1e6)} z ${Math.round(data.spolu / 1e6)} MB`, rola);
      else if (data.druh === "postup") hlas(`${NAZOV[rola]} ${data.n} / ${data.spolu}`, rola);
      else if (data.druh === "hotovo") koniec(ok, data.vysledok, data.wasmMB);
      else koniec(zle, Object.assign(new Error(data.sprava), { kod: data.kod, rola }), data.wasmMB);
    };
    w.onerror = (e) => { e.preventDefault?.(); koniec(zle, Object.assign(new Error(e.message || "krok sa nepodarilo spustiť"), { rola })); };
    hlas(NAZOV[rola], rola);
    w.postMessage({ rola, vstup });
  });
}

/** Prečíta obrázok (Blob) a vráti { musicXml, riadkov, denik }. */
export async function precitaj(obrazok, hlas = () => {}) {
  const denik = [], t0 = performance.now(), rob = (rola, vstup) => krok(rola, vstup, hlas, denik);
  try {
    let strana = await rob("priprav", { obrazok });
    const masky = await rob("segnet", { strana: strana.preprocessed });
    let riadky = await rob("osnovy", { ...strana, masky }); strana = null;
    const kontexty = await rob("encoder", { platna: riadky.map((r) => r.platno) });
    riadky = riadky.map(({ h, dvojita }) => ({ h, dvojita }));
    const symboly = await rob("decoder", { kontexty });
    const musicXml = await rob("zapis", { riadky, symboly });
    denik.push({ rola: "spolu", sekund: +((performance.now() - t0) / 1000).toFixed(1) });
    return { musicXml, riadkov: riadky.length, denik };
  } catch (e) { throw Object.assign(e, { denik }); }
}
