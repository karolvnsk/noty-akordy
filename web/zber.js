// Posielanie skladieb na Google Drive správcu. Vypnuté, kým používateľ nevloží kód a nesúhlasí.
// Všetko ide najprv do frontu v telefóne a odošle sa, keď je internet. Zo servera sa čítajú len schválené žalmy do spevníka.
import { fronta, zber } from "./sklad.js";
const KDE = "noty.zber", TVAR = /^(?:https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/)?([\w-]{40,})(?:\/exec)?[.#]([0-9a-f]{64})$/;
let nast = null; try { nast = JSON.parse(localStorage.getItem(KDE)); } catch {}
let posiela = false, znova = false, chyba = "", prekaza = () => false, naZmenu = () => {};
export const zapnute = () => !!nast, nastavenie = () => nast, poslednaChyba = () => chyba;
export function spusti(jeZaneprazdnene, zmena) { prekaza = jeZaneprazdnene; naZmenu = zmena; addEventListener("online", posli); document.addEventListener("visibilitychange", () => { if (!document.hidden) posli(); }); posli(); }

/** Kód je „číslo nasadenia.kľúč“. Vráti adresu a kľúč, alebo null. */
export function rozoberKod(t) {
  const c = t.replace(/\s+/g, ""), m = TVAR.exec(c); if (m) return { url: `https://script.google.com/macros/s/${m[1]}/exec`, kluc: m[2] };
  const s = location.hostname === "localhost" && /^(http:\/\/localhost:\d+\/\w+)#([0-9a-f]{64})$/.exec(c); return s ? { url: s[1], kluc: s[2] } : null; // skúšky na tomto počítači
}
const volaj = async (n, telo) => { const r = await fetch(n.url, { method: "POST", credentials: "omit", referrerPolicy: "no-referrer", headers: { "content-type": "text/plain;charset=utf-8" }, body: JSON.stringify({ kluc: n.kluc, ...telo }), signal: AbortSignal.timeout?.(180000) }); if (!r.ok) throw new Error("server neodpovedá"); return r.json(); };
/** Otázka na spevník na Drive. Pri chybe vyhodí výnimku so zrozumiteľným textom. */
export async function vypytaj(telo) {
  if (!nast) throw new Error("najprv sa prihlás"); let o; try { o = await volaj(nast, telo); } catch { throw new Error("Drive neodpovedá, skontroluj internet"); }
  if (o.chyba === "kluc") { nast.neplati = true; localStorage.setItem(KDE, JSON.stringify(nast)); throw new Error("prístupový kód už neplatí"); } if (!o.ok) throw new Error("Drive je nedostupný, skús to neskôr"); return o;
}
export async function zapni(kod, meno) {
  const k = rozoberKod(kod); if (!k) throw new Error("Kód nie je celý. Skopíruj ho znova.");
  let o; try { o = await volaj(k, { akcia: "skuska" }); } catch { throw new Error("Nepodarilo sa spojiť. Skontroluj internet a kód."); }
  if (!o.ok) throw new Error("Tento kód neplatí."); nast = { ...k, meno: meno.normalize("NFC").replace(/[^\p{L}\p{N} -]/gu, "").trim().slice(0, 30) || "Bez mena" }; chyba = ""; localStorage.setItem(KDE, JSON.stringify(nast)); posli();
}
export async function vypni() { nast = null; chyba = ""; localStorage.removeItem(KDE); await fronta.vycisti(); await zber.vycisti(); naZmenu(); }

const ZALM = ["hlava", "cislo", "man", "aleluja", "zdroj", "poznamka", "verse"];
const obsah = (s) => ({ druh: s.druh, nazov: s.nazov, zapis: s.zapis, posun: s.posun, riadky: s.riadky, sekcie: s.sekcie, slohy: s.slohy, ...(s.druh === "zalm" && Object.fromEntries(ZALM.map((k) => [k, s[k]]))) }), noty = (s) => JSON.stringify([s.riadky, s.sekcie, s.slohy, ...(s.druh === "zalm" ? ZALM.map((k) => s[k]) : [])]);
async function odtlacok(s) { const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(noty(s)))); return [...d.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
const cas = (t = new Date()) => { const p = (n) => String(n).padStart(2, "0"); return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}${p(t.getMinutes())}${p(t.getSeconds())}`; }, subor = (m, pr) => `${m}-${cas().replace(/ /g, "-")}.${pr}`;
const json = (s, x = {}) => new Blob([JSON.stringify({ aplikacia: "noty-akordy", ...x, ...obsah(s) })], { type: "application/json" });
const daj = (z, meno, data) => fronta.uloz({ kluc: `${z.id}/${meno}`, id: z.id, priecinok: z.priecinok, subor: meno, data, cas: Date.now() });

/** Nová skladba: fotky v plnej veľkosti a to, čo aplikácia prečítala. rezim = akordy, noty alebo rukopis. */
export async function nova(s, fotky, rezim) {
  if (!nast) return; const z = { id: s.id, priecinok: `${cas()} ${nast.meno} ${rezim} ${s.id.slice(0, 8)}`, rezim, hash: await odtlacok(s), hotovo: false };
  await zber.uloz(z); for (const [i, f] of fotky.entries()) await daj(z, `fotka-${i + 1}.jpg`, f); await daj(z, "precitane.json", json(s, { rezim })); posli();
}
/** Potvrdená skladba: správna podoba a PDF. Staršej skladbe bez záznamu sa priloží aj uložená fotka. */
export async function hotovo(s, pdf) {
  if (!nast) return; let z = await zber.nacitaj(s.id); if (!z) { z = { id: s.id, priecinok: `${cas()} ${nast.meno} ${s.druh ?? "akordy"} ${s.id.slice(0, 8)}`, rezim: s.druh ?? "akordy" }; for (const [i, f] of (s.fotky ?? []).entries()) await daj(z, `fotka-${i + 1}.jpg`, f); }
  await daj(z, subor("skontrolovane", "json"), json(s, { rezim: z.rezim })); if (pdf) await daj(z, subor("vystup", "pdf"), pdf); await zber.uloz({ ...z, hash: await odtlacok(s), hotovo: true }); posli();
}
/** Skladby zmenené od posledného odoslania. Volá sa na úvodnej obrazovke. */
export async function skontroluj(skladby) {
  if (!nast) return; for (const s of skladby) { const z = await zber.nacitaj(s.id); if (!z) continue; const h = await odtlacok(s); if (h === z.hash) continue; await daj(z, subor("upravene", "json"), json(s, { rezim: z.rezim })); await zber.uloz({ ...z, hash: h, hotovo: false }); } posli();
}
/** Zmazaná skladba: čo ešte neodišlo, sa už nepošle. */
export async function zabudni(id) { for (const k of await fronta.kluce()) if (k.startsWith(id + "/")) await fronta.zmaz(k); await zber.zmaz(id); }
export async function stav(s) { if (!nast) return null; const z = await zber.nacitaj(s.id); if (!z) return { znama: false }; return { znama: true, caka: (await fronta.kluce()).some((k) => k.startsWith(s.id + "/")), hotovo: z.hotovo && z.hash === await odtlacok(s) }; }
export const caka = async () => (await fronta.kluce()).length;

const naText = (b) => new Promise((ok, zle) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = () => zle(r.error); r.readAsDataURL(b); });
export async function posli() {
  if (posiela) { znova = true; return; } if (!nast || navigator.onLine === false || prekaza()) return; posiela = true;
  try {
    do { znova = false; for (const k of await fronta.kluce()) {
      if (!nast || prekaza()) return; const q = await fronta.nacitaj(k); if (!q) continue; const o = await volaj(nast, { priecinok: q.priecinok, subor: q.subor, data: await naText(q.data) });
      if (o.ok) { chyba = ""; await fronta.zmaz(k); naZmenu(); continue; }
      if (o.chyba === "tvar" || o.chyba === "velke") { console.warn("Drive odmietol", q.subor, o.chyba); await fronta.zmaz(k); continue; }
      if (o.chyba === "kluc") { nast.neplati = true; localStorage.setItem(KDE, JSON.stringify(nast)); }
      chyba = o.chyba === "kluc" ? "Kód už neplatí. Vypýtaj si nový." : o.chyba === "limit" ? "Na dnes je odoslaných priveľa skladieb, zvyšok odíde zajtra." : "Drive je nedostupný, skúsim to neskôr."; return;
    } } while (znova);
  } catch (x) { console.warn(x); chyba = "Odosielanie sa prerušilo, skúsim to neskôr."; } finally { posiela = false; naZmenu(); }
}
