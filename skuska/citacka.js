// Riadi čítanie: naraz beží vždy len jeden worker a po práci sa celý ukončí.
const NAZOV = { vyrezy: "Hľadám osnovy", encoder: "Čítam riadky", decoder: "Rozpoznávam noty", spoj: "Kontrolujem noty", rukopis: "Čítam rukopis, riadok" };
import { precitajText, zoradSlohy } from "./text-not.js";
const MODELY = new Set(["encoder", "decoder"]);

function krok(rola, vstup, hlas, denik) {
  return new Promise((ok, zle) => {
    const w = new Worker(new URL(MODELY.has(rola) ? "./model.worker.js" : "./noty.worker.js", import.meta.url), { type: "module" }), t0 = performance.now();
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

/** Rukou písané noty (Blob). Text piesne sa z rukopisu nečíta. */
export async function precitajRukou(obrazok, hlas = () => {}) {
  const denik = []; try { const v = await krok("rukopis", { obrazok }, hlas, denik); if (!v.sekcie.length) throw Object.assign(new Error("Na strane som nenašiel notové osnovy."), { kod: "no-staffs", rola: "rukopis" }); return { ...v, slohy: [], denik }; } catch (e) { throw Object.assign(e, { denik }); }
}

/** Prečíta obrázok (Blob) a vráti { sekcie, slohy, uhol, denik }. */
export async function precitaj(obrazok, hlas = () => {}, zalm = false) {
  const denik = [], t0 = performance.now(), rob = (rola, vstup) => krok(rola, vstup, hlas, denik);
  try {
    const { riadky, pasy, uhol, kusy, bok } = await rob("vyrezy", { obrazok, zalm }); if (!riadky.length) throw Object.assign(new Error("Na strane som nenašiel notové osnovy."), { kod: "no-staffs", rola: "vyrezy" });
    const K = riadky[0].kopie.length; // každý riadok sa číta viackrát, o rozdieloch rozhodne väčšina
    const kontexty = await rob("encoder", { platna: riadky.flatMap((r) => r.kopie.map((data) => ({ kind: "gray", width: r.v.obraz.w, height: r.v.obraz.h, data }))) }); for (const r of riadky) delete r.kopie;
    const vsetky = await rob("decoder", { kontexty }), symboly = riadky.map((_, i) => vsetky.slice(i * K, i * K + K)), tt = performance.now(); let texty = [], slohy = [], ozdoba = null;
    try { if (zalm) { ozdoba = await (await import("./citaj-zalm.js")).precitajTextZalmu(pasy, kusy, hlas); texty = ozdoba.texty; } else { const r = await precitajText(pasy, hlas); texty = pasy.map(({ sustava, os, kde, medzi }, i) => ({ sustava, os, kde, medzi, riadky: r[i] })); slohy = zoradSlohy(texty.filter((t) => t.kde === "slohy").flatMap((t) => t.medzi ? t.riadky.filter((q) => /^\d{1,2}\. .{12}/.test(q)) : t.riadky)); texty = texty.filter((t) => t.kde !== "slohy"); } } catch (e) { console.warn(e); denik.push({ rola: "text", chyba: String(e?.message ?? e) }); } // bez textu sú noty stále použiteľné
    denik.push({ rola: "text", sekund: +((performance.now() - tt) / 1000).toFixed(1) });
    const sekcie = await rob("spoj", { riadky, symboly, texty, zalm });
    denik.push({ rola: "spolu", sekund: +((performance.now() - t0) / 1000).toFixed(1) });
    return { sekcie, slohy, uhol, denik, ...(zalm && { ozdoba, bok }) };
  } catch (e) { throw Object.assign(e, { denik }); }
}
