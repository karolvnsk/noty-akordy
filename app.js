import { citajAkord, odhadniZapis, posunAkord, posunKvint, vypisAkord } from "./akordy.js";
import { precitajAkordy } from "./citaj-akordy.js";
import { zmensi } from "./obraz.js";
import { opravAkord } from "./skladba.js";
import { PRAH, najblizsi, nauc, skupiny } from "./ruka.js";
import { slova } from "./rozlozenie.js";
import { vytvorPdf } from "./pdf.js";
import * as sklad from "./sklad.js";
import { citajNoty, citajZalm, musicXml, notyPdf, prekresliNoty, ukazNoty, ukazNotyZalmu, zalmPdf, zatvorNoty } from "./noty.js";
import * as moje from "./moje.js";
import { pripravOmse } from "./omsa-obrazovka.js";
import * as spevnik from "./spevnik.js";
import { KROKY } from "./omsa.js";
import { OBDOBIA, zaradenie } from "./zaradenie.js";
import { versSvg } from "./zalm-kresli.js";
import { listZalmu, vrstvyPdf } from "./zalm-vrstvy.js";
import { ukazZalm, zatvorZalm } from "./zalm-obrazovka.js";
import * as zber from "./zber.js";
import { jePdf, otvorPdf, stranaNaObrazok, textStrany } from "./vstup-pdf.js";

const $ = (id) => document.getElementById(id), PRIEBEH = "noty.priebeh", ZOBRAZENIE = "noty.zapis";
let skladba = null, bezi = false, adresy = [];

// ---------- obrazovky ----------
const listok = listZalmu($("sp-list"));
function obrazovka(meno, titul) {
  for (const o of ["uvod", "fotenie", "strany", "citanie", "pismo", "skladba", "noty", "spevnik", "zalm", "omse", "omsa", "vyber", "knaz"]) $("o-" + o).hidden = o !== meno;
  $("spat").hidden = meno === "uvod" || meno === "citanie"; $("titul").textContent = titul; document.body.classList.toggle("siroke", meno === "skladba" || meno === "noty"); if (meno !== "zalm") listok.zavri(); if (meno !== "noty") { zatvorNoty(); zatvorZalm(); } scrollTo(0, 0);
}
function hlas(t, zle = false) { $("hlasenie").hidden = !t; $("hlasenie").textContent = t; $("hlasenie").classList.toggle("zle", zle); }
async function uvod() {
  await ulozTeraz(); skladba = null; obrazovka("uvod", "Noty a akordy");
  let s = []; try { s = await sklad.zoznam(); } catch { hlas("Úložisko telefónu nie je dostupné, skladby sa neuložia. V súkromnom okne Safari to nefunguje.", true); }
  zber.skontroluj(s).catch((x) => console.warn(x)); ukazZber();
  $("prazdne").hidden = s.length > 0; $("zaloha").disabled = !s.length; if (!s.length) moje.prazdne().then((p) => { $("zaloha").disabled = p; }).catch(() => {}); sklad.pismo().then((v) => { $("zabudni").hidden = !v.length; }).catch(() => {});
  $("zoznam").replaceChildren(...s.map((x) => { const li = document.createElement("li"), b = document.createElement("button"), m = document.createElement("small"); b.textContent = x.nazov || "Bez názvu"; m.textContent = (x.druh === "noty" ? "Noty · " : x.druh === "zalm" ? "Žalm · " : "Akordy · ") + new Date(x.zmenene).toLocaleString("sk-SK", { dateStyle: "medium", timeStyle: "short" }); b.append(m); b.onclick = () => otvor(x.id); li.append(b); return li; }));
}
$("spat").onclick = () => { hlas(""); if (omse.spat()) return; if (!$("o-zalm").hidden) return ukazSpevnik(); if (!$("o-spevnik").hidden && priecinok) { priecinok = ""; $("sp-hladaj").value = ""; return ukazSpevnik(); } zrusVyber?.(); zrusPismo?.(); uvod(); };

// ---------- čítanie ----------
async function sleduj(druh, praca) {
  bezi = true; hlas(""); obrazovka("citanie", druh === "noty" ? "Čítam noty" : "Čítam akordy"); let krok = "začiatok", t0 = Date.now(), zamok;
  const ukaz = () => { const s = Math.round((Date.now() - t0) / 1000); $("stav").textContent = `${krok} · ${s} s`; try { localStorage.setItem(PRIEBEH, JSON.stringify({ krok, sekund: s })); } catch {} };
  const cas = setInterval(ukaz, 1000); ukaz(); try { zamok = await navigator.wakeLock?.request("screen"); } catch {}
  try { return await praca((t) => { krok = t; ukaz(); }); } finally { clearInterval(cas); localStorage.removeItem(PRIEBEH); zamok?.release?.().catch(() => {}); bezi = false; }
}
function nahlad(f) { const u = URL.createObjectURL(f); $("nahlad").hidden = false; $("nahlad").src = u; $("nahlad").onload = () => URL.revokeObjectURL(u); }
// Zo súborov spraví strany: fotka je jedna strana, z PDF si strany vyberie používateľ. null = výber zrušený
let zrusVyber = null;
async function naStrany(subory, jedna) {
  const von = [];
  for (const f of subory) {
    if (!jePdf(f)) { von.push({ foto: f }); continue; }
    obrazovka("citanie", "Otváram PDF"); $("stav").textContent = "Otváram PDF"; $("nahlad").hidden = true;
    const pdf = await otvorPdf(f), cisla = pdf.numPages === 1 ? [1] : await vyberStrany(pdf, f.name, jedna); if (!cisla) { pdf.loadingTask.destroy(); return null; }
    for (const c of cisla) von.push({ pdf, cislo: c });
  }
  return von;
}
function vyberStrany(pdf, meno, jedna) {
  obrazovka("strany", meno.replace(/\.pdf$/i, "")); $("s-rada").textContent = jedna ? "Ťukni na stranu, ktorú mám prečítať." : "Ťukni na strany jednej skladby, ktoré mám prečítať."; const vybrane = new Set(); let koniec = false, rad = Promise.resolve();
  const stav = () => { $("s-citaj").disabled = !vybrane.size; $("s-citaj").textContent = vybrane.size > 1 ? `Prečítať (${vybrane.size})` : "Prečítať"; }; stav(); $("s-lista").hidden = jedna; $("s-vsetky").hidden = pdf.numPages > 10;
  return new Promise((ok) => {
    const hotovo = (v) => { koniec = true; zrusVyber = null; io.disconnect(); for (const i of $("s-nahlady").querySelectorAll("img")) URL.revokeObjectURL(i.src); $("s-nahlady").replaceChildren(); ok(v); };
    // náhľady sa kreslia po jednom a len tie, ktoré je vidno
    const io = new IntersectionObserver((z) => { for (const { target: b, isIntersecting } of z) if (isIntersecting) { io.unobserve(b); rad = rad.then(async () => { if (koniec) return; const u = URL.createObjectURL(await stranaNaObrazok(pdf, +b.dataset.c, 360)); if (koniec) return URL.revokeObjectURL(u); b.prepend(Object.assign(new Image(), { src: u, alt: "" })); }).catch(() => {}); } }, { rootMargin: "300px" });
    zrusVyber = () => hotovo(null);
    $("s-nahlady").replaceChildren(...Array.from({ length: pdf.numPages }, (_, i) => { const b = document.createElement("button"), t = document.createElement("span"); b.dataset.c = i + 1; b.setAttribute("aria-pressed", "false"); t.textContent = `Strana ${i + 1}`; b.append(t); b.onclick = () => { if (jedna) return hotovo([i + 1]); const je = !vybrane.delete(i + 1); if (je) vybrane.add(i + 1); b.setAttribute("aria-pressed", je); stav(); }; io.observe(b); return b; }));
    $("s-vsetky").onclick = () => { for (const b of $("s-nahlady").children) { vybrane.add(+b.dataset.c); b.setAttribute("aria-pressed", "true"); } stav(); };
    $("s-citaj").onclick = () => hotovo([...vybrane].sort((a, b) => a - b));
  });
}
// ---------- akordy písané rukou ----------
let zrusPismo = null;
async function urciRukopis(s) {
  const znaky = s.riadky.flatMap((r) => r.akordy).filter((a) => a.tvar); if (!znaky.length) return true;
  const vzory = await sklad.pismo().catch(() => []), nezname = [];
  for (const k of znaky) { const n = najblizsi(k.tvar, vzory); if (n && n.r < PRAH) { k.text = n.text; k.neiste = n.r > 0.1; } else nezname.push(k); }
  if (nezname.length) {
    const sk = skupiny(nezname), odp = await spytajSa(sk); if (!odp) return false;
    sk.forEach((q, i) => { for (const k of q) { k.text = odp[i]; k.neiste = false; } if (odp[i]) nauc(vzory, odp[i], q.map((k) => k.tvar)); });
    await sklad.ulozPismo(vzory).catch(() => hlas("Písmo sa nepodarilo zapamätať.", true));
  }
  for (const r of s.riadky) r.akordy = r.akordy.filter((a) => a.text);
  const texty = s.riadky.flatMap((r) => r.akordy).map((a) => a.text); s.zapis = odhadniZapis(texty.map((t) => t[0].toUpperCase() + t.slice(1)));
  for (const r of s.riadky) for (const a of r.akordy) { a.a = citajAkord(a.text, s.zapis); if (!a.a) a.neiste = true; delete a.nahlad; delete a.tip; }
  return true;
}
// Čo človek napísal pri jednom znaku, to sa predvyplní pri podobných, ktorých sa ešte nedotkol.
function doplnPodobne(riadky) {
  const zname = riadky.filter((r) => !r.sam && r.v.value.trim() && r.stav()).flatMap((r) => r.q.slice(0, 8).map((k) => ({ text: r.v.value.trim(), tvar: k.tvar })));
  for (const r of riadky) if (r.sam) { const t = r.q[0].tvar, n = najblizsi(t, zname), druhy = n && najblizsi(t, zname.filter((z) => z.text !== n.text));
    const iste = n && n.r < 0.24 && (!druhy || n.r < druhy.r * 0.8); r.v.value = iste ? n.text : ""; r.stav(); r.d.classList.toggle("tip", !!iste); }
}
function spytajSa(sk) {
  obrazovka("pismo", "Tvoje písmo");
  return new Promise((ok) => {
    const riadky = sk.map((q) => {
      const d = document.createElement("div"), ob = document.createElement("span"), v = document.createElement("input"), o = document.createElement("output"); d.className = "pz"; ob.className = "ob";
      ob.append(...q.slice(0, 2).map((k) => Object.assign(new Image(), { src: k.nahlad, alt: "" }))); Object.assign(v, { autocapitalize: "none", autocomplete: "off", spellcheck: false, placeholder: "akord" }); v.setAttribute("autocorrect", "off"); v.setAttribute("aria-label", "Čo znamená tento znak"); v.enterKeyHint = "next";
      const pocty = new Map(); for (const k of q) if (k.tip) pocty.set(k.tip, (pocty.get(k.tip) ?? 0) + 1); const naj = [...pocty].sort((a, b) => b[1] - a[1])[0]; if (naj && naj[1] >= q.length * 0.6) v.value = naj[0];
      const stav = () => { const t = v.value.trim(), a = t && citajAkord(opravAkord(t), "sk"); o.textContent = !t ? "doplň" : a ? vypisAkord(a, "sk") : "nerozumiem"; o.classList.toggle("zle", !a); return !t || !!a; }; v.oninput = stav; stav();
      const m = document.createElement("small"); m.textContent = q.length === 1 ? "1-krát na strane" : `${q.length}-krát na strane`; d.append(ob, v, o, m); const r = { d, v, stav, q, sam: true }; v.addEventListener("input", () => { r.sam = false; d.classList.remove("tip"); }); v.onchange = () => doplnPodobne(riadky); return r;
    });
    $("p-skupiny").replaceChildren(...riadky.map((r) => r.d)); const koniec = (h) => { zrusPismo = null; $("p-skupiny").replaceChildren(); ok(h); }; zrusPismo = () => koniec(null);
    let upozornene = false; $("p-prazdne").hidden = true;
    $("p-form").onsubmit = (e) => { e.preventDefault(); const zle = riadky.find((r) => !r.stav()); if (zle) return zle.v.focus(); const prazdne = riadky.filter((r) => !r.v.value.trim()); if (prazdne.length && !upozornene) { upozornene = true; $("p-prazdne").hidden = false; return prazdne[0].v.focus(); } koniec(riadky.map((r) => opravAkord(r.v.value.trim()))); };
  });
}
$("zabudni").onclick = async () => { await sklad.ulozPismo([]); $("zabudni").hidden = true; hlas("Naučené písmo je zabudnuté. Pri ďalšej skladbe sa opýtam znova."); };

const zavriPdf = (strany) => new Set(strany.map((s) => s.pdf).filter(Boolean)).forEach((p) => p.loadingTask.destroy());

$("fotit").onclick = () => { hlas(""); obrazovka("fotenie", "Odfotiť"); };
$("f-akordy").onchange = async (e) => {
  const subory = [...e.target.files]; e.target.value = ""; if (!subory.length || bezi) return; let strany = [];
  try {
    strany = await naStrany(subory, false); if (!strany?.length) return uvod(); if (strany[0].foto) nahlad(strany[0].foto); else $("nahlad").hidden = true;
    let plne = []; const nova = await sleduj("akordy", async (h) => {
      const f = [], vstup = [];
      for (const s of strany) { if (s.foto) { f.push(s.foto); vstup.push(s.foto); continue; } h(`Otváram stranu ${s.cislo}`); const o = await stranaNaObrazok(s.pdf, s.cislo); f.push(o); vstup.push(await textStrany(s.pdf, s.cislo) ?? o); }
      const v = await precitajAkordy(vstup, h); h("Ukladám"); const fotky = []; for (const x of f) fotky.push(await zmensi(x)); plne = await naZber(f);
      const prvy = v.riadky.findIndex((r) => r.text.trim()), nadpis = prvy >= 0 && !v.riadky[prvy].akordy.length && v.riadky[prvy].text.length < 60 ? v.riadky.splice(0, prvy + 1).at(-1).text : "";
      while (v.riadky.length && !v.riadky[0].text && !v.riadky[0].akordy.length) v.riadky.shift();
      return { id: crypto.randomUUID(), druh: "akordy", nazov: nadpis || v.riadky.find((r) => r.text.trim())?.text.trim().slice(0, 60) || "Nová skladba", zapis: v.zapis, zobrazenie: localStorage.getItem(ZOBRAZENIE) ?? "sk", posun: 0, riadky: v.riadky, fotky, zmenene: Date.now() };
    });
    if (!nova.riadky.length) { await uvod(); return hlas("Na fotke som nenašiel text. Skús ju odfotiť rovno, zblízka a pri dobrom svetle.", true); }
    if (!(await urciRukopis(nova))) return uvod();
    zapamataj(nova, plne, "akordy"); skladba = nova; ukazSkladbu(); zmena(); navigator.storage?.persist?.().catch(() => {});
    if (!nova.riadky.some((r) => r.akordy.length)) hlas("Prečítal som text, ale nenašiel som akordy. Pridaj ich ťuknutím na slabiku.", true);
  } catch (x) { console.warn(x); skladba = null; await uvod(); hlas(`Čítanie sa nepodarilo: ${x?.message ?? x}`, true); } finally { zavriPdf(strany ?? []); }
};
for (const vstup of ["f-noty", "f-rukou", "f-zalmy"]) $(vstup).onchange = async (e) => {
  const subory = [...e.target.files]; e.target.value = ""; if (!subory.length || bezi) return; let s = [];
  try {
    s = await naStrany(subory, false); if (!s?.length) return uvod(); if (s[0].foto) nahlad(s[0].foto); else $("nahlad").hidden = true;
    let plne = []; const nova = await sleduj("noty", async (h) => { const f = []; for (const x of s) f.push(x.foto ?? await stranaNaObrazok(x.pdf, x.cislo, 2400)); zavriPdf(s); const v = await (vstup === "f-zalmy" ? citajZalm(f, h) : citajNoty(f, h, vstup === "f-rukou")); plne = await naZber(f); return v; });
    if (!nova.sekcie.some((q) => q.stlpce.some((c) => c.noty))) { await uvod(); return hlas("Na strane som našiel osnovy, ale žiadne noty.", true); }
    zapamataj(nova, plne, { "f-noty": "noty", "f-rukou": "rukopis", "f-zalmy": "zalm" }[vstup]); skladba = nova; ukazPartituru(); zmena(); navigator.storage?.persist?.().catch(() => {});
  } catch (x) { console.warn(x); zavriPdf(s ?? []); skladba = null; await uvod(); hlas(`Čítanie sa nepodarilo: ${x?.message ?? x}`, true); }
};
function fotky(box, cast) {
  adresy.forEach(URL.revokeObjectURL); adresy = skladba.fotky.map((f) => URL.createObjectURL(f)); $(box).replaceChildren(...adresy.map((u) => Object.assign(new Image(), { src: u, alt: "Pôvodná strana" }))); $(box).classList.remove("velka"); fotka(cast, skladba.fotky.length > 0);
}
function ukazPartituru() { obrazovka("noty", "Kontrola nôt"); $("n-nazov").value = skladba.nazov; fotky("n-fotky", "n-"); $("n-skryfotku").hidden = !skladba.fotky.length; ukazZber(); ukazNoty(skladba, zmena, (t) => hlas(t, true)); if (skladba.druh === "zalm") ukazZalm(skladba, zmena, prekresliNoty); else zatvorZalm(); }

// ---------- ukladanie ----------
let casovac = null;
function zmena() { clearTimeout(casovac); casovac = setTimeout(ulozTeraz, 400); for (const c of ["", "n-"]) $(c + "zber-stav").textContent = ""; }
async function ulozTeraz() { if (!casovac) return; clearTimeout(casovac); casovac = null; if (!skladba) return; try { await sklad.uloz(skladba); ukazZber(); } catch (x) { hlas(`Skladbu sa nepodarilo uložiť: ${x?.message ?? x}`, true); } }
addEventListener("pagehide", ulozTeraz); document.addEventListener("visibilitychange", () => document.hidden && ulozTeraz());
async function otvor(id) { const s = await sklad.nacitaj(id); if (!s) return uvod(); skladba = s; hlas(""); if (s.druh === "noty" || s.druh === "zalm") ukazPartituru(); else ukazSkladbu(); }

// ---------- skladba ----------
const vsetkyAkordy = () => skladba.riadky.flatMap((r) => r.akordy).filter((a) => a.a);
const kvinty = () => posunKvint(vsetkyAkordy().map((a) => a.a), skladba.posun);
const nazovAkordu = (a, d) => a.a ? vypisAkord(posunAkord(a.a, d), skladba.zobrazenie) : a.text;
function ukazSkladbu() {
  obrazovka("skladba", "Kontrola skladby"); $("nazov").value = skladba.nazov; fotky("fotky", ""); $("skryfotku").hidden = !skladba.fotky.length; ukazZber(); vykresli();
}
function fotka(c, ano) { $(c + "fotky").hidden = !ano; $(c ? "o-noty" : "o-skladba").classList.toggle("bezfotky", !ano); $(c + "skryfotku").textContent = ano ? "Skryť fotku" : "Ukázať fotku"; }
for (const c of ["", "n-"]) {
  $(c + "skryfotku").onclick = () => fotka(c, $(c + "fotky").hidden);
  $(c + "fotky").onclick = (e) => { const f = $(c + "fotky"), r = f.getBoundingClientRect(), x = (e.clientX - r.left + f.scrollLeft) / f.scrollWidth, y = (e.clientY - r.top + f.scrollTop) / f.scrollHeight; f.classList.toggle("velka"); f.scrollLeft = x * f.scrollWidth - r.width / 2; f.scrollTop = y * f.scrollHeight - r.height / 2; };
}
$("n-nazov").oninput = () => { skladba.nazov = $("n-nazov").value; zmena(); };
$("nazov").oninput = () => { skladba.nazov = $("nazov").value; zmena(); };

function vykresli() {
  const d = kvinty();
  $("posun").textContent = (skladba.posun > 0 ? "+" : skladba.posun < 0 ? "−" : "") + Math.abs(skladba.posun); $("zapis").textContent = skladba.zobrazenie === "sk" ? "Zápis: H, B" : "Zápis: B, Bb";
  const maB = !skladba.riadky.some((r) => r.akordy.some((a) => /^H/.test(a.text))) && skladba.riadky.some((r) => r.akordy.some((a) => !a.rucne && /^B(?!b|♭)|\/B$/.test(a.text))); $("originalB").hidden = !maB;
  if (maB) { const b = Object.assign(document.createElement("button"), { className: "vedl", textContent: skladba.zapis === "sk" ? "Nie, je to H" : "Nie, je to B (slovenské)", onclick: prepniOriginal }); $("originalB").replaceChildren(skladba.zapis === "sk" ? "Na fotke je akord B. Čítam ho ako slovenské B (anglicky Bb)." : "Na fotke je akord B. Čítam ho ako anglické B, teda slovenské H.", b); }
  $("text").replaceChildren(...skladba.riadky.map((r, ri) => {
    const el = document.createElement("div"); el.className = "r" + (r.text.trim() ? "" : r.akordy.length ? " bezslov" : " medzera"); el.dataset.r = ri;
    if (r.text.trim() || r.akordy.length) for (const s of slova(r)) {
      const w = document.createElement("span"); w.className = "slovo";
      for (const u of s) {
        const k = document.createElement("span"), t = document.createElement("span"); k.className = "usek"; t.className = "t"; t.textContent = u.text; t.dataset.od = u.od;
        if (r.akordy.length) { const h = document.createElement("span"); h.className = "a"; if (u.akord) { const b = document.createElement("button"); b.textContent = nazovAkordu(u.akord, d); b.classList.toggle("neisty", !!u.akord.neiste); b.dataset.a = u.akord.i; h.append(b); } k.append(h); }
        k.append(t); w.append(k);
      }
      el.append(w);
    }
    return el;
  }));
}
function prepniOriginal() { skladba.zapis = skladba.zapis === "sk" ? "en" : "sk"; for (const r of skladba.riadky) for (const a of r.akordy) if (!a.rucne) a.a = citajAkord(a.text, skladba.zapis); vykresli(); zmena(); }
const posun = (n) => { skladba.posun = Math.max(-11, Math.min(11, skladba.posun + n)); vykresli(); zmena(); };
$("nizsie").onclick = () => posun(-1); $("vyssie").onclick = () => posun(1);
$("zapis").onclick = () => { skladba.zobrazenie = skladba.zobrazenie === "sk" ? "en" : "sk"; localStorage.setItem(ZOBRAZENIE, skladba.zobrazenie); vykresli(); zmena(); };

// ---------- opravy ----------
let ciel = null; // { ri, ai, poz }
$("text").onclick = (e) => {
  const r = e.target.closest(".r"); if (!r) return; const ri = +r.dataset.r, b = e.target.closest("button[data-a]");
  if (b) return upravAkord({ ri, ai: +b.dataset.a });
  const riadok = skladba.riadky[ri]; if (!riadok.text.trim()) return riadok.akordy.length ? null : upravRiadok(ri);
  // písmeno, ktoré je k ťuknutiu najbližšie
  let naj = null; for (const t of r.querySelectorAll(".t")) { const uzol = t.firstChild; if (!uzol) continue; for (let i = 0; i < uzol.length; i++) { const g = document.createRange(); g.setStart(uzol, i); g.setEnd(uzol, i + 1); const q = g.getBoundingClientRect(), v = Math.max(0, q.left - e.clientX, e.clientX - q.right) + 4 * Math.max(0, q.top - e.clientY, e.clientY - q.bottom); if (!naj || v < naj.v) naj = { v, poz: +t.dataset.od + i }; } }
  const ai = riadok.akordy.findIndex((a) => a.poz === naj.poz); upravAkord(ai >= 0 ? { ri, ai } : { ri, ai: -1, poz: naj.poz });
};
function upravAkord(c) {
  ciel = c; const r = skladba.riadky[c.ri], a = r.akordy[c.ai]; popisCiela(); $("da-vstup").value = a ? nazovAkordu(a, kvinty()) : ""; $("da-chyba").textContent = a && !a.a ? "Tomuto akordu nerozumiem. Oprav ho podľa fotky." : ""; $("da-zmaz").hidden = !a; $("d-akord").showModal(); $("da-vstup").select();
}
function popisCiela() { const r = skladba.riadky[ciel.ri], poz = r.akordy[ciel.ai]?.poz ?? ciel.poz, m = r.text.slice(poz).match(/^\S{1,10}/); $("da-titul").textContent = `${ciel.ai >= 0 ? "Akord" : "Nový akord"}${m ? ` nad „${m[0]}“` : ""}`; }
$("d-akord").querySelector("form").onsubmit = (e) => {
  const v = $("da-vstup").value.trim(), r = skladba.riadky[ciel.ri], stary = r.akordy[ciel.ai];
  if (!v) { if (stary) r.akordy.splice(ciel.ai, 1); }
  else if (!(stary && v === nazovAkordu(stary, kvinty()) && stary.a)) {
    const c = v, a = citajAkord(c, skladba.zobrazenie) ?? citajAkord(opravAkord(c), skladba.zobrazenie);
    if (!a) { e.preventDefault(); $("da-chyba").textContent = "Toto nie je akord. Skús napríklad C, Ami, G7 alebo D/Fis."; return; }
    // skladba je uložená v pôvodnej tónine, zadaný akord sa preto posunie späť
    const p = posunAkord(a, -kvinty()), novy = { a: p, text: vypisAkord(p, skladba.zapis), neiste: false, rucne: true };
    if (stary) { if (stary.tvar && !skladba.posun) sklad.pismo().then((z) => sklad.ulozPismo(nauc(z, v, [stary.tvar]))).catch(() => {}); Object.assign(stary, novy); } else { r.akordy.push({ ...novy, poz: ciel.poz }); r.akordy.sort((x, y) => x.poz - y.poz); }
  } else stary.neiste = false;
  vykresli(); zmena();
};
function posunPolohu(n) { const r = skladba.riadky[ciel.ri], a = r.akordy[ciel.ai]; let p = (a?.poz ?? ciel.poz) + n; while (r.akordy.some((x) => x !== a && x.poz === p)) p += n; if (p < 0) return; if (a) { a.poz = p; r.akordy.sort((x, y) => x.poz - y.poz); ciel.ai = r.akordy.indexOf(a); vykresli(); zmena(); } else ciel.poz = p; popisCiela(); }
$("da-vlavo").onclick = () => posunPolohu(-1); $("da-vpravo").onclick = () => posunPolohu(1);
$("da-zmaz").onclick = () => { skladba.riadky[ciel.ri].akordy.splice(ciel.ai, 1); $("d-akord").close(); vykresli(); zmena(); };
$("da-zrus").onclick = () => $("d-akord").close(); $("da-riadok").onclick = () => { $("d-akord").close(); upravRiadok(ciel.ri); };

function upravRiadok(ri) { ciel = { ri }; $("dr-vstup").value = skladba.riadky[ri].text; $("dr-akordy").hidden = skladba.riadky[ri].akordy.length > 0; $("d-riadok").showModal(); }
$("d-riadok").querySelector("form").onsubmit = () => {
  const r = skladba.riadky[ciel.ri], stary = r.text, novy = $("dr-vstup").value.replace(/\s*\n\s*/g, " ").trimEnd(); let z = 0, k = 0;
  while (z < stary.length && z < novy.length && stary[z] === novy[z]) z++; while (k < stary.length - z && k < novy.length - z && stary.at(-1 - k) === novy.at(-1 - k)) k++;
  // akordy ostanú nad tými istými slabikami aj po oprave textu
  const uz = new Set(); for (const a of r.akordy) { let p = a.poz <= z ? a.poz : a.poz >= stary.length - k ? a.poz + novy.length - stary.length : Math.min(a.poz, Math.max(z, novy.length - k - 1)); while (uz.has(p)) p++; uz.add(p); a.poz = p; }
  r.text = novy; vykresli(); zmena();
};
$("dr-akordy").onclick = () => {
  const ri = ciel.ri, t = $("dr-vstup").value, zoz = [...t.matchAll(/\S+/g)].map((m) => { const x = opravAkord(m[0]), a = citajAkord(x, skladba.zapis); return { poz: m.index, text: a ? x : m[0], a, neiste: true }; });
  if (!zoz.length) return; const dalsi = skladba.riadky[ri + 1];
  if (dalsi?.text.trim() && !dalsi.akordy.length) { dalsi.akordy = zoz; skladba.riadky.splice(ri, 1); } else skladba.riadky[ri] = { text: "", akordy: zoz };
  $("d-riadok").close(); vykresli(); zmena();
};
$("dr-pridaj").onclick = () => { const ri = ciel.ri + 1; $("d-riadok").querySelector("form").onsubmit(); $("d-riadok").close(); skladba.riadky.splice(ri, 0, { text: "", akordy: [] }); vykresli(); zmena(); upravRiadok(ri); };
$("dr-zmaz").onclick = () => { skladba.riadky.splice(ciel.ri, 1); $("d-riadok").close(); vykresli(); zmena(); }; $("dr-zrus").onclick = () => $("d-riadok").close();
$("n-zmazat").onclick = $("zmazat").onclick = () => { $("do-text").textContent = `Zmazať skladbu „${skladba.nazov}“? Nedá sa to vrátiť.`; $("d-otazka").showModal(); };
$("do-nie").onclick = () => $("d-otazka").close(); $("do-ano").onclick = async () => { const id = skladba.id; clearTimeout(casovac); casovac = null; skladba = null; $("d-otazka").close(); await sklad.zmaz(id); await zber.zabudni(id).catch(() => {}); uvod(); };

// ---------- PDF a záloha ----------
let adresaSuboru = null, adresaNahladu = null;
function ponukniSubor(blob, meno, titul, obr) {
  const f = new File([blob], meno, { type: blob.type }); for (const u of [adresaSuboru, adresaNahladu]) if (u) URL.revokeObjectURL(u); adresaSuboru = URL.createObjectURL(blob); adresaNahladu = obr ? URL.createObjectURL(obr) : null;
  $("ds-smer").hidden = true; $("ds-titul").textContent = titul; $("ds-nahlad").hidden = !obr; if (obr) $("ds-nahlad").src = adresaNahladu; const vie = !!navigator.canShare?.({ files: [f] }); $("ds-zdielat").hidden = !vie; $("ds-stiahnut").classList.toggle("vedl", vie); $("ds-stiahnut").href = adresaSuboru; $("ds-stiahnut").download = meno;
  $("ds-zdielat").onclick = async () => { try { await navigator.share({ files: [f] }); } catch (x) { if (x.name !== "AbortError") $("ds-titul").textContent = "Zdieľanie sa nepodarilo, skús Stiahnuť."; } }; if (!$("d-subor").open) $("d-subor").showModal();
}
$("ds-zavri").onclick = () => $("d-subor").close();
const suborove = () => skladba.nazov.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "Skladba";
// PDF sa dá prepnúť na výšku alebo na šírku. Voľba sa pamätá pri každej skladbe.
const strana = (n) => (n === 1 ? "1 strana" : n < 5 ? `${n} strany` : `${n} strán`), smery = [...document.querySelectorAll("#ds-smer button")];
async function vyrobPdf() { if (skladba.vrstvy) return vrstvyPdf(skladba.nazov, skladba.vrstvy, skladba.posun); if (skladba.druh === "zalm") return zalmPdf(skladba); const noty = skladba.druh === "noty", d = noty ? 0 : kvinty(); return noty ? await notyPdf(skladba) : await vytvorPdf(skladba.nazov.trim() || "Skladba", skladba.riadky.map((r) => ({ text: r.text, akordy: r.akordy.map((a) => ({ poz: a.poz, nazov: nazovAkordu(a, d) })) })), skladba.nasirku, Math.max(1, skladba.fotky?.length ?? 1)); }
async function ponukniPdf(tl) {
  const zamkni = (z) => [tl, ...smery, $("ds-zdielat")].forEach((b) => (b.disabled = z)); zamkni(true);
  try {
    await ulozTeraz(); const s = skladba, v = await vyrobPdf(); if (s.vrstvy && skladba !== s) return; // medzitým sa zmenila tónina alebo žalm
    ponukniSubor(v.blob, suborove() + ".pdf", `PDF je hotové (${strana(v.stran)})`, v.nahlad); $("ds-smer").hidden = !!skladba.vrstvy; for (const b of smery) { b.setAttribute("aria-pressed", !!b.dataset.sirka === !!skladba.nasirku); b.onclick = () => { if (!!b.dataset.sirka === !!skladba.nasirku) return; skladba.nasirku = !!b.dataset.sirka; $("ds-titul").textContent = "Pripravujem PDF…"; return ponukniPdf(tl); }; }
  } catch (x) { if ($("d-subor").open) $("d-subor").close(); hlas(`PDF sa nepodarilo vytvoriť: ${x?.message ?? x}`, true); } finally { zamkni(false); }
}
$("pdf").onclick = () => ponukniPdf($("pdf")); $("n-pdf").onclick = () => ponukniPdf($("n-pdf"));
$("n-xml").onclick = () => ponukniSubor(musicXml(skladba), suborove() + ".musicxml", "Súbor MusicXML je pripravený");
$("zaloha").onclick = async () => ponukniSubor(await sklad.zaloha(await moje.zaloha()), `noty-akordy-zaloha-${new Date().toISOString().slice(0, 10)}.json`, "Záloha je pripravená");
$("f-obnova").onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { const n = await sklad.obnov(f, moje.obnov); await uvod(); hlas(`Obnovené skladby: ${n.skladby}${n.moje ? `. Hviezdičky, tóniny a omše: ${n.moje}` : ""}`); } catch { hlas("Tento súbor nie je záloha z tejto aplikácie.", true); } };

// ---------- spevník ----------
let zalm = null, kresba = 0;
let naDrive = [], stahuje = false, lenOblubene = false, priecinok = ""; /* otvorený priečinok, prázdny = výber priečinka */ const pytajDrive = (telo) => zber.vypytaj(telo);
/** Všetko, čo je v zariadení, a k tomu to, čo je zatiaľ len na Drive. */
const spolu = (tu, treba) => spevnik.zorad([...tu, ...treba.filter((x) => !tu.some((y) => y.id === x.id))]);
async function ukazSpevnik() {
  const p = spevnik.PRIECINKY.find((x) => x.id === priecinok), sem = (x) => !p || spevnik.priecinok(x) === p.id; zalm = null; skladba = null; obrazovka("spevnik", p?.nazov ?? "Spevník"); let tu = []; try { tu = await spevnik.zalmy(); } catch { hlas("Úložisko telefónu nie je dostupné, spevník sa nedá otvoriť.", true); }
  const treba = spevnik.naStiahnutie(naDrive, tu), nove = new Set(treba.map((x) => x.id)), [hviezdy, toniny] = await Promise.all([moje.hviezdy(), moje.toniny()]).catch(() => [new Set(), new Map()]), vsetky = spolu(tu, treba), jks = p?.id === "jks", vPiesnach = (x) => sem(x) && (!lenOblubene || hviezdy.has(spevnik.celok(x.id))) && (!jks || spevnik.vObdobi(x, $("sp-obdobie").value)), vnutri = vsetky.filter(vPiesnach), chyba = treba.filter(vPiesnach), hladane = $("sp-hladaj").value.trim(), z = p || hladane || lenOblubene ? spevnik.najdi(vnutri, hladane) : [];
  $("sp-priecinky").replaceChildren(...p || hladane || lenOblubene || !vsetky.length ? [] : spevnik.PRIECINKY.filter((x) => !["omsove", "predohry"].includes(x.id) || vsetky.some((y) => spevnik.priecinok(y) === x.id)).map((x) => { const b = document.createElement("button"), n = document.createElement("b"), m = document.createElement("small"); n.textContent = x.nazov; m.textContent = `${x.popis} · ${vsetky.filter((y) => spevnik.priecinok(y) === x.id).length}`; b.className = `velke priecinok ${x.id}`; b.append(n, m); b.onclick = () => { hlas(""); priecinok = x.id; ukazSpevnik(); }; return b; }));
  $("sp-obdobie").hidden = !jks || !vsetky.some(sem);
  $("sp-hladaj").placeholder = p?.hladaj ?? "Hľadať v celom spevníku"; $("sp-prazdne").hidden = vnutri.length > 0 || lenOblubene; $("sp-bezhviezd").hidden = vnutri.length > 0 || !lenOblubene; $("sp-oblub").hidden = !vsetky.length; $("sp-oblub").setAttribute("aria-pressed", lenOblubene); $("sp-sprava").hidden = !!p; $("sp-vymaz").hidden = !tu.length; $("sp-hladaj").hidden = !vnutri.length; $("sp-nic").hidden = !vnutri.length || !hladane || z.length > 0;
  $("sp-vsetky").hidden = !chyba.length || (!p && !!hladane); $("sp-vsetky").disabled = stahuje; if (!stahuje) $("sp-vsetky").textContent = `Stiahnuť všetky (${chyba.length})`;
  $("sp-zoznam").replaceChildren(...await Promise.all(z.map(async (x) => {
    const li = document.createElement("li"), b = Object.assign(document.createElement("button"), { className: "otvor" }), m = document.createElement("small"), mt = toniny.get(spevnik.celok(x.id)), chce = nove.has(x.id), [meno, kedy] = spevnik.meno(x); b.textContent = meno;
    if (kedy) b.append(Object.assign(document.createElement("small"), { textContent: kedy, className: "kedy" }));
    m.textContent = [spevnik.kdeJe(x), ...x.naDrive ? ["ťuknutím stiahnuť"] : [spevnik.maNoty(x) && spevnik.nazovToniny(x.original, 0), await spevnik.jeOvereny(x) ? "overený" : "na kontrolu", chce && "na Drive je novšia verzia"]].filter(Boolean).join(" · ");
    b.append(m); if (mt !== undefined) b.append(Object.assign(document.createElement("small"), { className: "mojat", textContent: `moja tónina: ${spevnik.popisMojej(x, mt)}` })); b.classList.toggle("nedrzi", !!x.naDrive); b.onclick = () => vyberZalm(x, chce, m); li.append(b, hviezdicka(x, hviezdy, () => lenOblubene && ukazSpevnik())); return li;
  })));
}
/** Tlačidlo s hviezdičkou. Patrí celej skladbe, aj keď má viac častí. */
function hviezdicka(x, hviezdy, potom = () => {}) {
  const b = Object.assign(document.createElement("button"), { className: "hviezda" }), ukaz = (je) => { b.textContent = je ? "★" : "☆"; b.setAttribute("aria-pressed", je); b.setAttribute("aria-label", `${je ? "Odobrať z obľúbených" : "Pridať k obľúbeným"}: ${spevnik.meno(x)[0]}`); };
  ukaz(hviezdy.has(spevnik.celok(x.id))); b.onclick = async () => { try { ukaz(await moje.prepniHviezdu(x.id)); potom(); } catch { hlas("Hviezdičku sa nepodarilo uložiť.", true); } }; return b;
}
/** Otvorí stranu, a ak ju Drive má novšiu alebo tu ešte nie je, najprv ju stiahne. */
async function vyberZalm(x, chce, m) {
  if (!chce) return otvorZalm(x);
  if (await stiahniZalmy([x.id], m)) { const y = (await spevnik.zalmy()).find((q) => q.id === x.id); if (y) return otvorZalm(y); }
  if (!x.naDrive) { const chyba = $("hlasenie").textContent; await otvorZalm(x); hlas(chyba, true); } else if (zalm) await ukazCasti(zalm.z);
}
/** Tlačidlá na ostatné strany tej istej skladby. */
async function ukazCasti(z) {
  const tu = await spevnik.zalmy(), treba = spevnik.naStiahnutie(naDrive, tu), c = spevnik.casti(spolu(tu, treba), z); if (zalm?.z !== z) return;
  $("sp-casti").hidden = !c.length; $("sp-casti").replaceChildren(...c.map((x, i) => { const b = document.createElement("button"); b.className = "vedl"; b.textContent = `${i + 1}. časť`; b.setAttribute("aria-pressed", x.id === z.id); b.onclick = () => { if (x.id !== z.id) vyberZalm(x, treba.some((y) => y.id === x.id), b); }; return b; }));
}
/** Opýta sa Drive na schválené žalmy. Bez prihlásenia alebo internetu ostane spevník taký, aký je v zariadení. */
async function obnovZoznam() {
  const stav = (t) => ($("sp-drive").firstElementChild.textContent = t);
  if (!zber.zapnute() || zber.nastavenie().neplati) { naDrive = []; return stav("Po prihlásení na úvodnej obrazovke sa ti tu ukáže spevník z Drive."); }
  if (navigator.onLine === false) return stav("Bez internetu vidíš len stiahnuté strany."); stav("Pozerám spevník na Drive…");
  try { naDrive = spevnik.precitajZoznam((await pytajDrive({ akcia: "zalmy" })).zalmy); await spevnik.obnovZaradenie(naDrive, await spevnik.zalmy()); stav(`Strany spevníka na Drive: ${naDrive.length}`); } catch (x) { stav(`Spevník z Drive sa nepodarilo načítať: ${x.message}.`); }
  if (!$("o-spevnik").hidden && !stahuje) await ukazSpevnik();
}
async function stiahniZalmy(ids, kam) {
  if (stahuje) return false; stahuje = true; hlas(""); $("sp-vsetky").disabled = true; kam.textContent = "Sťahujem…";
  try { const n = await spevnik.stiahni(ids, pytajDrive, (k) => { if (ids.length > 1) kam.textContent = `Sťahujem… ${k} z ${ids.length}`; }); navigator.storage?.persist?.().catch(() => {}); if (n < ids.length) hlas("Niektoré strany už na Drive nie sú.", true); return n > 0; }
  catch (x) { hlas(`Stranu sa nepodarilo stiahnuť: ${x?.message ?? x}.`, true); return false; } finally { stahuje = false; if (!$("o-spevnik").hidden) await ukazSpevnik(); }
}
$("sp-vsetky").onclick = async () => { const ids = spevnik.naStiahnutie(naDrive, await spevnik.zalmy()).filter((x) => !priecinok || (spevnik.priecinok(x) === priecinok && (priecinok !== "jks" || spevnik.vObdobi(x, $("sp-obdobie").value)))).map((x) => x.id); if (await stiahniZalmy(ids, $("sp-vsetky")) && $("hlasenie").hidden) hlas("Všetko je stiahnuté."); };
/** Na ktoré časti omše a v ktorom období sa skladba hodí. */
function popisZaradenia(z) { const x = zaradenie(z), c = KROKY.filter((k) => x.casti.includes(k.typ)).map((k) => k.nazov), o = OBDOBIA.filter((y) => x.obdobia.includes(y.id)).map((y) => y.nazov); return c.length ? `V omši: ${c.join(", ")}. Obdobie: ${o.length ? o.join(", ") : "celý rok"}.` : ""; }
async function otvorZalm(zo) {
  const z = await spevnik.sVrstvami(zo), t = await spevnik.uprava(spevnik.celok(z.id)), mt = await moje.mojaTonina(z.id).catch(() => undefined), taIsta = zalm && spevnik.celok(zalm.z.id) === t.id; if (mt !== undefined && !taIsta) t.posun = mt; const ov = await spevnik.jeOvereny(z), kniha = !!z.vrstvy; zalm = { z, t, moja: mt }; for (const i of ["sp-hlava", "sp-noty", "sp-verse", "sp-pata"]) $(i).hidden = kniha; $("sp-kniha").hidden = !kniha; $("sp-otoc").hidden = spevnik.priecinok(z) === "jks"; obrazovka("zalm", z.original.cislo || z.nazov); document.body.classList.toggle("siroke", kniha); hlas(""); $("sp-lista").hidden = !spevnik.maNoty(z); moje.hviezdy().then((h) => { if (zalm?.z !== z) return; const b = hviezdicka(z, h); b.id = "sp-hviezda"; $("sp-hviezda").replaceWith(b); }).catch((x) => console.warn(x)); $("sp-casti").hidden = true; ukazCasti(z).catch((x) => console.warn(x));
  $("sp-stav").textContent = `${z.zdroj?.strana ? `${z.zdroj.kniha ?? "Spevník"}, strana ${z.zdroj.strana}. ` : ""}${ov ? "Overený prepis." : "Na kontrolu: tento prepis ešte nie je schválený."}`; $("sp-stav").classList.toggle("zle", !ov); $("sp-zarad").firstElementChild.textContent = popisZaradenia(z);
  $("sp-tonina").replaceChildren(...spevnik.toniny(z.original).map(({ posun, nazov }) => new Option(`${nazov}${posun ? ` (${posun > 0 ? "+" : "−"}${Math.abs(posun)})` : " (originál)"}`, posun)));
  const o = z.original, p = (txt, trieda) => Object.assign(document.createElement("p"), { textContent: txt, className: trieda }); $("sp-hlava").replaceChildren(...[[o.hlava.nad, "nad"], [o.hlava.titul, "titul"], [o.hlava.pod, "pod"]].filter(([x]) => x).map(([x, c]) => p(x, c)));
  $("sp-pata").replaceChildren(...[[o.aleluja, "titul"], [o.poznamka, "pod"], [o.zdroj, "pod"]].filter(([x]) => x).map(([x, c]) => p(x, c))); ukazZalmVTonine();
}
/** Pre PDF je „skladba“ kópia žalmu, otočenie strany sa zapíše len do úprav pre tlač. */
async function ukazZalmVTonine() {
  const { z, t } = zalm, k = ++kresba, plati = () => k === kresba && zalm?.z === z, s = spevnik.pohlad(z, t); Object.defineProperty(s, "nasirku", { get: () => t.nasirku, set: (v) => { t.nasirku = v; spevnik.ulozUpravu(t).catch((x) => console.warn(x)); }, enumerable: true }); skladba = s;
  $("sp-tonina").value = t.posun; $("sp-nizsie").disabled = t.posun <= -5; $("sp-vyssie").disabled = t.posun >= 6;
  $("sp-spodok").textContent = s.spodok; ukazMoju();
  if (z.vrstvy) { try { await listok.ukaz(z.vrstvy, t.posun, plati); } catch (x) { if (plati()) hlas(`Žalm sa nepodarilo zobraziť: ${x.message}.`, true); } return; }
  const w = Math.max(280, $("sp-verse").clientWidth - 12); $("sp-verse").replaceChildren(...s.verse.map((v) => versSvg(v, 19, w, [], null)));
  try { await ukazNotyZalmu($("sp-noty"), s, plati); } catch (x) { if (plati()) hlas(`Noty sa nepodarilo nakresliť: ${x.message}`, true); }
}
/** Moja tónina: čo je uložené a čo sa s tým dá spraviť. Skúšanie inej tóniny ju nemení. */
function ukazMoju() {
  const { z, t, moja } = zalm, noty = spevnik.maNoty(z), ma = noty && moja !== undefined; $("sp-moja").textContent = ma ? `Moja tónina: ${spevnik.popisMojej(z, moja)}` : ""; $("sp-moja-uloz").hidden = !noty || moja === t.posun; $("sp-moja-spat").hidden = !ma || moja === t.posun; if (ma) $("sp-moja-spat").textContent = `Späť na moju (${spevnik.nazovToniny(z.original, moja)})`;
}
$("sp-moja-uloz").onclick = async () => { const x = zalm; try { await moje.ulozToninu(x.z.id, x.t.posun); x.moja = x.t.posun; navigator.storage?.persist?.().catch(() => {}); if (zalm === x) ukazMoju(); } catch { hlas("Tóninu sa nepodarilo uložiť.", true); } };
$("sp-moja-spat").onclick = () => zmenToninu(zalm.moja);
$("sp-oblub").onclick = () => { lenOblubene = !lenOblubene; ukazSpevnik(); };
function zmenToninu(posun) { if (!zalm) return; zalm.t.posun = Math.max(-5, Math.min(6, posun)); spevnik.ulozUpravu(zalm.t).catch(() => hlas("Tóninu sa nepodarilo uložiť.", true)); ukazZalmVTonine(); }
$("sp-otvor").onclick = () => { hlas(""); lenOblubene = false; priecinok = ""; $("sp-hladaj").value = ""; ukazSpevnik(); obnovZoznam(); }; $("sp-hladaj").oninput = () => ukazSpevnik(); $("sp-obdobie").replaceChildren(new Option("Všetky piesne", ""), ...spevnik.OBDOBIA.map((x) => new Option(x.nazov, x.id))); $("sp-obdobie").onchange = () => ukazSpevnik(); $("sp-tonina").onchange = (e) => zmenToninu(+e.target.value); $("sp-nizsie").onclick = () => zmenToninu(zalm.t.posun - 1); $("sp-vyssie").onclick = () => zmenToninu(zalm.t.posun + 1); $("sp-pdf").onclick = () => ponukniPdf($("sp-pdf"));
$("f-spevnik").onchange = async (e) => { const s = [...e.target.files]; e.target.value = ""; if (!s.length) return; try { let n = 0; for (const f of s) n += await spevnik.vlozSpevnik(await f.text()); $("sp-hladaj").value = ""; navigator.storage?.persist?.().catch(() => {}); await ukazSpevnik(); hlas(`Vložené strany: ${n}`); } catch (x) { hlas(`Súbor sa nedá vložiť: ${x?.message ?? x}.`, true); } };
$("sp-vymaz").onclick = async () => { if (!confirm("Vymazať spevník z tohto zariadenia? Strany si môžeš stiahnuť alebo vložiť znova. Hviezdičky, moje tóniny a omše ostanú.")) return; await spevnik.vymazSpevnik(); ukazSpevnik(); };
let sirkaOkna = innerWidth; addEventListener("resize", () => { if (zalm && Math.abs(innerWidth - sirkaOkna) > 4) { sirkaOkna = innerWidth; ukazZalmVTonine(); } });

// ---------- omša ----------
const omse = pripravOmse({ obrazovka, hlas, uvod, hviezdicka, zoznam: async () => { const tu = await spevnik.zalmy(); return spolu(tu, spevnik.naStiahnutie(naDrive, tu)); }, obnovZoznam, stiahni: stiahniZalmy });

// ---------- posielanie na Drive ----------
/** Fotky na odoslanie: takmer plná veľkosť, bez údajov o mieste a čase, ktoré sú v pôvodnom súbore. */
async function naZber(f) { if (!zber.zapnute()) return []; const v = []; for (const x of f) v.push(await zmensi(x, 4000, 0.9)); return v; }
// čo sa prečítalo, sa odloží hneď, skôr než to používateľ začne opravovať
function zapamataj(s, plne, rezim) { if (plne.length) zber.nova(structuredClone({ ...s, fotky: [], denik: null }), plne, rezim).then(ukazZber).catch((x) => console.warn(x)); }
async function ukazZber() {
  const n = zber.nastavenie(); $("zber").textContent = n ? `Prihlásený: ${n.meno}` : "Prihlásiť sa"; for (const c of ["", "n-"]) $(c + "zber-box").hidden = !n; if (!n) return;
  const s = skladba, [z, caka] = await Promise.all([s && zber.stav(s), zber.caka()]).catch(() => [null, 0]), kolko = caka ? ` Čaká súborov: ${caka}.` : ""; if (s !== skladba) return;
  $("dz-stav").textContent = zber.poslednaChyba() ? zber.poslednaChyba() + kolko : caka ? "Odosielam." + kolko : "Všetko je odoslané.";
  if (z && !casovac) for (const c of ["", "n-"]) $(c + "zber-stav").textContent = zber.poslednaChyba() || (z.caka ? "Čaká na odoslanie." : z.hotovo ? "Odoslané ako skontrolované. Ďakujeme!" : z.znama ? "Fotka a prečítaná skladba sú odoslané." : "Táto skladba sa zatiaľ neposlala.");
}
for (const c of ["", "n-"]) $(c + "zber-ok").onclick = async (e) => {
  const b = e.currentTarget, s = skladba; b.disabled = true; try { await ulozTeraz(); $(c + "zber-stav").textContent = "Pripravujem na odoslanie…"; const v = await vyrobPdf(); await zber.hotovo(s, v.blob); await ukazZber(); } catch (x) { hlas(`Skladbu sa nepodarilo pripraviť na odoslanie: ${x?.message ?? x}`, true); } finally { b.disabled = false; }
};
function oknoZberu() {
  const n = zber.nastavenie(), dnu = n && !n.neplati; $("dz-vyp").hidden = dnu; $("dz-zap").hidden = !dnu; $("dz-titul").textContent = dnu ? "Posielanie skladieb" : "Prihlásenie"; $("dz-zavri").textContent = dnu ? "Zavrieť" : "Pokračovať bez prihlásenia";
  $("dz-kto").textContent = n?.meno ?? ""; if (n?.neplati && !$("dz-meno").value) $("dz-meno").value = n.meno; $("dz-chyba").textContent = n?.neplati ? "Tvoj kód už neplatí. Vypýtaj si nový." : "";
}
const prihlasenie = () => { oknoZberu(); if (!$("d-zber").open) $("d-zber").showModal(); };
$("zber").onclick = () => { prihlasenie(); ukazZber(); zber.posli(); };
$("dz-form").onsubmit = async (e) => { e.preventDefault(); if (!$("dz-suhlas").checked) { $("dz-chyba").textContent = "Najprv potvrď súhlas."; return; } $("dz-ok").disabled = true; $("dz-chyba").textContent = "Overujem kód…"; try { await zber.zapni($("dz-kod").value, $("dz-meno").value); $("dz-kod").value = ""; $("dz-suhlas").checked = false; oknoZberu(); $("d-zber").close(); ukazZber(); } catch (x) { $("dz-chyba").textContent = x.message; } finally { $("dz-ok").disabled = false; } };
$("dz-vypnut").onclick = async () => { await zber.vypni(); oknoZberu(); ukazZber(); }; $("dz-zavri").onclick = () => $("d-zber").close();
zber.spusti(() => bezi, ukazZber);
// kto ešte nie je prihlásený, uvidí prihlásenie ako prvé; bez internetu by sa kód nedal overiť
if (!omse.rozohrana() && navigator.onLine !== false && (!zber.zapnute() || zber.nastavenie().neplati)) prihlasenie();

// ---------- štart ----------
const stare = JSON.parse(localStorage.getItem(PRIEBEH) ?? "null"); await uvod();
if (stare) { localStorage.removeItem(PRIEBEH); hlas(`Minulé čítanie sa nedokončilo. Posledný krok: ${stare.krok} (${stare.sekund} s).`, true); }
await omse.pokracuj();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
