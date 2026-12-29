// Omša na obrazovke: zoznam omší, príprava, výber skladby, otázky pre kňaza a hranie.
import * as moje from "./moje.js";
import * as spevnik from "./spevnik.js";
import { ukazNotyZalmu } from "./noty.js";
import { versSvg } from "./zalm-kresli.js";
import { listZalmu } from "./zalm-vrstvy.js";
import { DRUHY_DNA, OBDOBIA, dni, obdobieDatumu, rokCitani, zalmyNaDen } from "./zaradenie.js";
import { KROKY, akoVzor, chybajuSkladby, dalsiKrok, hraSa, naVyber, navrhniSkladby, nazovKroku, novaOmsa, novyKrok, odpoved, poznamka, prirad, vlozKrok, vratKrok, zmenDen, zoVzoru } from "./omsa.js";

const $ = (id) => document.getElementById(id), KDE = "noty.omsa", PLATI = 12 * 3600e3;
const el = (t, x = {}, ...deti) => { const e = Object.assign(document.createElement(t), x); e.append(...deti.filter((d) => d !== null && d !== undefined && d !== false)); return e; };
const tlacidlo = (text, onclick, x = {}) => el("button", { textContent: text, onclick, type: "button", ...x });
const nazovZo = (z, id) => z.find((x) => x.id === id)?.nazov ?? "";
/** Meno omše: čo napísal používateľ, inak deň, rok a obdobie. */
export const menoOmse = (o) => o.nazov || (o.den ? `${o.den}${/nedeľa/i.test(o.den) && o.rok ? `, rok ${o.rok}` : ""}` : `${nazovZo(DRUHY_DNA, o.druh)}, ${nazovZo(OBDOBIA, o.obdobie).toLowerCase()}`);
const tvarSlova = (n, jedna, dve, vela) => `${n} ${n === 1 ? jedna : n > 1 && n < 5 ? dve : vela}`;

export function pripravOmse(app) {
  const { hlas } = app, obrazovka = (m, t) => app.obrazovka(m, t), chyba = (x) => hlas(`Omšu sa nepodarilo uložiť: ${x?.message ?? x}.`, true);
  let o = null, zoznam = [], upravuje = null; // otvorená omša, skladby v spevníku, krok s otvorenými tlačidlami
  let vyber = null, karta = "hodia", ide = 0; // vyber = { krok, spat }: do ktorého kroku sa vyberá skladba a kam sa potom vrátiť
  const nacitaj = async () => { zoznam = await app.zoznam(); return zoznam; }, najdi = (id) => zoznam.find((z) => z.id === id), tu = (id) => { const z = najdi(id); return z && !z.naDrive ? z : null; };
  const uloz = async () => { try { await moje.ulozOmsu(o); navigator.storage?.persist?.().catch(() => {}); } catch (x) { chyba(x); } };
  /** Tónina, v ktorej sa skladba otvorí: moja, inak naposledy zvolená. */
  const posuny = async () => { const [m, t] = await Promise.all([moje.toniny(), spevnik.upravy()]); return (id) => m.get(spevnik.celok(id)) ?? t.get(spevnik.celok(id)) ?? 0; };
  /** Všetky strany skladby. Pri Aleluja len vybraná, lebo každá strana má verše na iné dni. */
  const strany = (id) => { const z = najdi(id); if (!z) return []; const c = spevnik.priecinok(z) === "aleluja" ? [] : spevnik.casti(zoznam, z); return c.length ? c : [z]; };
  const chybajuTu = () => [...new Set(o.kroky.filter((k) => hraSa(k) && k.skladba).flatMap((k) => { const s = strany(k.skladba); return s.length ? s.filter((z) => z.naDrive).map((z) => z.id) : [k.skladba]; }))];

  // ---------- zoznam omší ----------
  async function ukazOmse() {
    o = null; vyber = null; obrazovka("omse", "Omša"); let v = []; try { v = await moje.omse(); } catch { hlas("Úložisko nie je dostupné, omše sa neuložia.", true); }
    const omse = v.filter((x) => !x.vzor), vzory = v.filter((x) => x.vzor); $("om-prazdne").hidden = omse.length > 0; $("om-vzoryB").hidden = !vzory.length;
    $("om-zoznam").replaceChildren(...omse.map((x) => { return el("li", {}, tlacidlo("", () => otvor(x), { className: "otvor" }), tlacidlo("▶", () => { o = x; nacitaj().then(() => hraj()); }, { className: "hrajm", ariaLabel: `Hrať: ${menoOmse(x)}` })); }));
    [...$("om-zoznam").children].forEach((li, i) => { const x = omse[i], n = chybajuSkladby(x); li.firstChild.append(menoOmse(x), el("small", { textContent: [new Date(x.zmenene).toLocaleDateString("sk-SK", { dateStyle: "medium" }), n ? `chýba ${tvarSlova(n, "skladba", "skladby", "skladieb")}` : "všetky skladby vybrané"].join(" · ") })); });
    $("om-vzory").replaceChildren(...vzory.map((x) => el("li", {}, tlacidlo(x.nazov, async () => { await zVzoru(x); }, { className: "otvor" }), tlacidlo("Upraviť", () => otvor(x), { className: "upravm" }))));
    await nacitaj(); app.obnovZoznam().then(nacitaj).catch(() => {});
  }
  const dnes = () => ({ druh: "nedela", obdobie: obdobieDatumu(), rok: rokCitani() });
  async function zVzoru(v) { o = zoVzoru(v); o.den = ""; o.sekvencia = false; zmenDen(o, { ...dnes(), druh: v.druh, obdobie: v.obdobie }); $("om-den").open = true; await uloz(); await ukazOmsu(); }
  async function otvor(x) { o = x; upravuje = null; $("om-den").open = false; await nacitaj(); await ukazOmsu(); }

  // ---------- príprava ----------
  const cipy = (box, moznosti, zvolene, zmena) => box.replaceChildren(...moznosti.map(({ id, nazov }) => { const b = tlacidlo(nazov, () => zmena(id)); b.setAttribute("aria-pressed", id === zvolene); return b; }));
  async function zmen(x) {
    const k = ++ide, ta = o, plati = () => k === ide && o === ta, d = { den: o.den, druh: o.druh, obdobie: o.obdobie, rok: o.rok, sekvencia: o.sekvencia, ...x }, D = dni(zoznam).find((y) => y.nazov === d.den);
    if (!D || D.druh !== d.druh || D.obdobie !== d.obdobie) d.den = "", d.sekvencia = false; else d.sekvencia = D.sekvencia;
    zmenDen(o, d); await navrhni(); if (!plati()) return; await uloz(); await ukazOmsu(); if (!plati() || !o.den) return;
    // Číslo Aleluja je napísané pri žalme, preto sa po stiahnutí žalmu návrh spresní
    const ok = await stiahniChybajuce(true); if (!plati()) return; if (ok) { await navrhni(); if (!plati()) return; await uloz(); await stiahniChybajuce(true); } if (plati() && !$("o-omsa").hidden) await ukazOmsu();
  }
  async function navrhni() { const ta = o, [p, h] = await Promise.all([posuny(), moje.hviezdy()]); navrhniSkladby(ta, zoznam, p, h); }
  async function stiahniChybajuce(potichu) {
    const ids = chybajuTu().filter((id) => najdi(id)?.naDrive); if (!ids.length) return true; const ok = await app.stiahni(ids, potichu ? $("om-stav") : $("om-stiahni")); await nacitaj(); return ok;
  }
  async function ukazOmsu() {
    obrazovka("omsa", o.vzor ? "Vzor" : "Priprav omšu"); $("om-nazov").value = o.nazov; $("om-nazov").placeholder = menoOmse({ ...o, nazov: "" });
    $("om-kedy").textContent = `${o.den || nazovZo(DRUHY_DNA, o.druh)} · ${nazovZo(OBDOBIA, o.obdobie)} · rok ${o.rok}`;
    cipy($("om-druhy"), DRUHY_DNA, o.druh, (druh) => zmen({ druh })); cipy($("om-obdobia"), OBDOBIA, o.obdobie, (obdobie) => zmen({ obdobie })); cipy($("om-roky"), ["A", "B", "C"].map((id) => ({ id, nazov: id })), o.rok, (rok) => zmen({ rok }));
    const D = dni(zoznam).filter((d) => d.druh === o.druh && d.obdobie === o.obdobie); $("om-dni").replaceChildren(new Option(D.length ? "Vyber deň" : "V spevníku nie je", ""), ...D.map((d) => new Option(d.nazov, d.nazov))); $("om-dni").value = o.den; $("om-dni").disabled = !D.length;
    const n = chybajuSkladby(o), ch = chybajuTu(), mimo = ch.filter((id) => !najdi(id)).length, hotova = !n && !ch.length;
    $("om-stav").textContent = [n && `Chýba ${tvarSlova(n, "skladba", "skladby", "skladieb")}.`, ch.length ? `Ešte nie sú stiahnuté: ${ch.length}.${mimo ? " Bez pripojenia k Drive sa nedajú stiahnuť." : ""}` : n ? o.kroky.some((k) => hraSa(k) && k.skladba) && "Vybrané skladby fungujú aj bez internetu." : "Hotová, funguje aj bez internetu."].filter(Boolean).join(" "); $("om-stav").classList.toggle("ok", hotova);
    $("om-stiahni").hidden = !ch.some((id) => najdi(id)); $("om-stiahni").textContent = "Stiahnuť skladby do zariadenia"; $("om-hraj").hidden = $("om-knaz").hidden = $("om-kopia").hidden = $("om-vzor").hidden = o.vzor;
    const m = miesto(), kde = m?.id === o.id && o.kroky.find((k) => k.id === m.krok); $("om-pokracuj").hidden = !kde || o.vzor || kde === dalsiKrok(o, null); if (kde) $("om-pokracuj").textContent = `Pokračovať od kroku: ${nazovKroku(kde, o)}`;
    const vZozname = [...o.kroky]; $("om-kroky").replaceChildren(...await Promise.all(vZozname.map(krokNaPripravu)));
    $("om-pridaj").replaceChildren(new Option("Vyber, čo pridať", ""), ...KROKY.map((k) => new Option(k.nazov, k.typ)), new Option("Iný krok s vlastným názvom", "vlastny")); $("om-zmaz").textContent = o.vzor ? "Zmazať vzor" : "Zmazať omšu";
  }
  function volbaToniny(z, posun, zmena) { const s = el("select", { onchange: () => zmena(+s.value), ariaLabel: "Tónina" }, ...spevnik.toniny(z.original).map((t) => new Option(`${t.nazov}${t.posun ? ` (${t.posun > 0 ? "+" : "−"}${Math.abs(t.posun)})` : " (originál)"}`, t.posun))); s.value = posun; return s; }
  async function krokNaPripravu(k) {
    const z = k.skladba && tu(k.skladba), i = o.kroky.indexOf(k), prazdny = hraSa(k) && !k.skladba, li = el("li", { className: ["krok", prazdny && "prazdny", !hraSa(k) && "mimo"].filter(Boolean).join(" ") });
    const sprava = k.vynechane ? "Vynechané" : k.recitovane ? "Recitované, pri hraní sa preskočí" : k.skladba ? spevnik.meno(najdi(k.skladba) ?? { id: k.skladba, nazov: k.nazov })[0] : "Vybrať skladbu", zmena = async (f) => { f(); await uloz(); await ukazOmsu(); };
    li.append(tlacidlo("", () => (hraSa(k) ? otvorVyber(k, ukazOmsu) : zmena(() => vratKrok(o, k))), { className: "otvor" })); li.firstChild.append(el("b", { textContent: nazovKroku(k, o) }), el("span", { textContent: sprava }), el("small", { textContent: [poznamka(o, k), hraSa(k) && k.navrh && "navrhnuté podľa dňa", hraSa(k) && k.skladba && !z && "nie je v zariadení", !hraSa(k) && "ťuknutím vrátiť"].filter(Boolean).join(" · ") }));
    if (hraSa(k) && z && spevnik.maNoty(z)) li.append(volbaToniny(z, k.posun, (p) => zmena(() => { k.posun = p; })));
    li.append(tlacidlo("⋯", () => { upravuje = upravuje === k.id ? null : k.id; ukazOmsu(); }, { className: "viac", ariaLabel: `Upraviť krok ${nazovKroku(k, o)}`, ariaExpanded: String(upravuje === k.id) }));
    if (upravuje === k.id) { const posun = (s) => zmena(() => { o.kroky.splice(i, 1); o.kroky.splice(i + s, 0, k); }), navyse = k.typ === "vlastny" || o.kroky.filter((x) => x.typ === k.typ).length > 1;
      li.append(el("div", { className: "cipy" }, tlacidlo("↑ Vyššie", () => posun(-1), { disabled: !i }), tlacidlo("↓ Nižšie", () => posun(1), { disabled: i === o.kroky.length - 1 }), hraSa(k) ? tlacidlo("Vynechať", () => zmena(() => { k.vynechane = true; upravuje = null; })) : tlacidlo("Vrátiť", () => zmena(() => { vratKrok(o, k); upravuje = null; })), navyse && tlacidlo("Zmazať krok", () => zmena(() => { o.kroky.splice(i, 1); upravuje = null; })))); }
    return li;
  }
  $("om-otvor").onclick = () => { hlas(""); ukazOmse(); };
  $("om-nova").onclick = async () => { o = novaOmsa(dnes()); upravuje = null; $("om-den").open = true; await nacitaj(); await ukazOmsu(); };
  $("om-dni").onchange = (e) => zmen({ den: e.target.value }); $("om-nazov").onchange = () => { o.nazov = $("om-nazov").value.trim().slice(0, 120); if (o.vzor && !o.nazov) o.nazov = menoOmse(o); uloz(); };
  $("om-stiahni").onclick = async () => { await stiahniChybajuce(false); if (o && !$("o-omsa").hidden) await ukazOmsu(); };
  $("om-pridaj").onchange = async (e) => { const typ = e.target.value; if (!typ) return; const k = novyKrok(typ); if (typ === "vlastny") { const n = prompt("Ako sa má krok volať?")?.trim(); if (!n) { e.target.value = ""; return; } k.vlastny = n.slice(0, 60); } vlozKrok(o, k); if (typ === "vlastny") upravuje = k.id; await uloz(); await ukazOmsu(); [...$("om-kroky").children][o.kroky.indexOf(k)]?.scrollIntoView({ block: "center" }); };
  $("om-vzor").onclick = async () => { const n = prompt("Názov vzoru", menoOmse(o))?.trim(); if (!n) return; try { await moje.ulozOmsu(akoVzor(o, n.slice(0, 120))); hlas(`Vzor „${n}“ je uložený. Nájdeš ho v časti Omša.`); scrollTo(0, 0); } catch (x) { chyba(x); } };
  $("om-kopia").onclick = async () => { const v = o; await zVzoru(v); hlas("Toto je nová omša s rovnakými skladbami. Vyber jej deň."); };
  $("om-zmaz").onclick = async () => { if (!confirm(`Zmazať „${menoOmse(o)}“?`)) return; if (miesto()?.id === o.id) localStorage.removeItem(KDE); await moje.zmazOmsu(o.id); ukazOmse(); };

  // ---------- výber skladby ----------
  const KARTY = [["hodia", "Hodia sa"], ["oblubene", "★ Obľúbené"], ["vsetky", "Všetky"]].map(([id, nazov]) => ({ id, nazov }));
  async function otvorVyber(krok, spat) { vyber = { krok, spat }; karta = krok.typ === "vlastny" ? "vsetky" : "hodia"; $("vy-hladaj").value = ""; $("hraj").hidden = true; document.body.classList.remove("hrajem"); await ukazVyber(); }
  async function ukazVyber() {
    const { krok } = vyber, [h, t] = await Promise.all([moje.hviezdy(), moje.toniny()]), V = naVyber(zoznam, krok.typ, o, h), hladane = $("vy-hladaj").value.trim(), vhodne = [...V.oblubeneVhodne, ...V.vhodne], hv = [...V.oblubeneVhodne, ...V.oblubene]; obrazovka("vyber", nazovKroku(krok, o));
    cipy($("vy-karty"), KARTY, hladane ? "" : karta, (id) => { karta = id; $("vy-hladaj").value = ""; ukazVyber(); });
    const poradie = [...hv, ...V.vhodne, ...V.vsetky.filter((z) => !h.has(spevnik.celok(z.id)) && !V.vhodne.includes(z))], z = hladane ? spevnik.najdi(poradie, hladane) : karta === "hodia" ? [...vhodne, ...V.oblubene] : karta === "oblubene" ? hv : V.vsetky, naDnes = new Set(krok.typ === "zalm" ? zalmyNaDen(zoznam, o.den, o.rok).map((x) => x.id) : []);
    let nadpis = ""; const von = []; for (const x of z) { const n = hladane || karta !== "hodia" ? "" : V.oblubene.includes(x) ? "Ďalšie obľúbené" : V.oblubeneVhodne.includes(x) ? "Obľúbené, ktoré sa hodia" : "Hodia sa"; if (n && n !== nadpis) { nadpis = n; von.push(el("li", { className: "oddiel", textContent: n })); } von.push(riadok(x, h, t, krok, naDnes)); }
    $("vy-zoznam").replaceChildren(...von); $("vy-nic").hidden = z.length > 0; $("vy-nic").textContent = !zoznam.length ? "Spevník je prázdny. Prihlás sa na úvode a otvor SPEVNÍK, skladby sa ukážu aj tu." : hladane ? "Nič som nenašiel." : karta === "oblubene" ? "Zatiaľ nemáš obľúbené skladby. Ťukni pri skladbe na hviezdičku." : "Na tento krok zatiaľ v spevníku nič nie je. Pozri kartu Všetky alebo nechaj krok bez skladby."; $("vy-bez").hidden = !krok.skladba;
  }
  function riadok(x, h, t, krok, naDnes) {
    const [meno, kedy] = spevnik.meno(x), mt = t.get(spevnik.celok(x.id)), b = tlacidlo(meno, () => vyberSkladbu(x), { className: "otvor" }); b.setAttribute("aria-current", krok.skladba === x.id);
    b.append(...kedy ? [el("small", { textContent: kedy, className: "kedy" })] : [], el("small", { textContent: [naDnes.has(x.id) && "na tento deň", spevnik.kdeJe(x), x.naDrive && "stiahne sa po výbere"].filter(Boolean).join(" · ") }), ...mt === undefined ? [] : [el("small", { className: "mojat", textContent: `moja tónina: ${spevnik.popisMojej(x, mt)}` })]); return el("li", {}, b, app.hviezdicka(x, h));
  }
  async function vyberSkladbu(x) {
    const { krok, spat } = vyber, p = await posuny(); prirad(krok, x, p(x.id)); delete krok.navrh; krok.vynechane = krok.recitovane = false; if (!o.kroky.includes(krok)) vlozKrok(o, krok, krok.za); delete krok.za; await uloz(); vyber = null;
    const treba = strany(x.id).filter((z) => z.naDrive).map((z) => z.id); if (treba.length) { obrazovka("citanie", "Sťahujem skladbu"); $("nahlad").hidden = true; await app.stiahni(treba, $("stav")); await nacitaj(); } await spat(krok);
  }
  $("vy-hladaj").oninput = () => ukazVyber(); $("vy-bez").onclick = async () => { const { krok, spat } = vyber; prirad(krok, null); delete krok.navrh; vyber = null; await uloz(); await spat(krok); };

  // ---------- opýtaj sa kňaza ----------
  const OTAZKY = [["slava", "Sláva", "Spievaná", "Recitovaná"], ["verim", "Verím", "Spievané", "Recitované"], ["prefacia", "Prefácia", "Spievaná", "Recitovaná"], ["otcenas", "Otče náš", "Spievaný", "Recitovaný"]];
  function ukazKnaza() {
    obrazovka("knaz", "Opýtaj sa kňaza"); $("kn-omsa").textContent = menoOmse(o); $("kn-navyse").value = o.knaz.navyse ?? "";
    $("kn-otazky").replaceChildren(...OTAZKY.map(([co, nazov, ano, nie]) => {
      const k = o.kroky.filter((x) => x.typ === co), niejeTu = co !== "prefacia" && (!k.length || k.every((x) => x.vynechane)), v = (t, h) => { const b = tlacidlo(t, async () => { if (niejeTu && h) { if (!k.length) vlozKrok(o, novyKrok(co)); else for (const x of k) x.vynechane = false; } odpoved(o, co, o.knaz[co] === h ? undefined : h); await uloz(); ukazKnaza(); }); b.setAttribute("aria-pressed", o.knaz[co] === h); return b; };
      return el("div", { className: "otazka" }, el("h2", { textContent: nazov }), niejeTu && el("small", { textContent: "V tento deň nebýva. Ak predsa bude, ťukni na odpoveď." }), el("div", { className: "prepinac" }, v(ano, true), v(nie, false)));
    }));
  }
  $("om-knaz").onclick = ukazKnaza; $("kn-navyse").onchange = () => { o.knaz.navyse = $("kn-navyse").value.trim(); uloz(); }; $("kn-hotovo").onclick = () => ukazOmsu();

  // ---------- hranie ----------
  const listok = listZalmu($("h-list")), plocha = $("h-plocha"); let hram = null, zamok = null, displej = "", kresba = 0; // hram = { krok, strana, z }
  const miesto = () => { try { const m = JSON.parse(localStorage.getItem(KDE)); return m && Date.now() - m.kedy < PLATI ? m : null; } catch { return null; } }, zapisMiesto = (hra = true) => { try { localStorage.setItem(KDE, JSON.stringify({ id: o.id, krok: hram.krok, strana: hram.strana, hra, kedy: Date.now() })); } catch { /* bez miesta sa hrá ďalej */ } };
  async function nezhasinaj() {
    if (!hram || document.hidden || zamok) return; if (!navigator.wakeLock) { displej = "Toto zariadenie nevie samo udržať displej zapnutý. Pred omšou v nastaveniach predĺž čas do uzamknutia."; return; }
    try { const x = await navigator.wakeLock.request("screen"); if (!hram) return x.release(); zamok = x; displej = "Displej počas hrania nezhasne."; x.addEventListener("release", () => { if (zamok === x) zamok = null; }); } catch { displej = "Displej sa teraz nedá udržať zapnutý. Skontroluj, či nie je zapnutý režim nízkej spotreby."; }
  }
  document.addEventListener("visibilitychange", nezhasinaj);
  async function hraj(m = null) {
    const prvy = o.kroky.find(hraSa); if (!prvy) { obrazovka("omsa", "Priprav omšu"); await ukazOmsu(); return hlas("V omši nie je žiadny krok na hranie.", true); }
    const k = (m && o.kroky.find((x) => x.id === m.krok && hraSa(x))) ?? prvy; hram = { krok: k.id, strana: m?.krok === k.id ? m.strana ?? 0 : 0, z: null }; $("hraj").hidden = false; document.body.classList.add("hrajem"); await nezhasinaj(); await ukazKrok();
  }
  function skonci() { zapisMiesto(false); hram = null; kresba++; $("hraj").hidden = true; document.body.classList.remove("hrajem"); for (const d of ["d-kroky", "d-tonina"]) if ($(d).open) $(d).close(); listok.zavri(); zamok?.release().catch(() => {}); zamok = null; return ukazOmsu(); }
  const krok = () => o.kroky.find((k) => k.id === hram.krok), rozmery = () => { const w = plocha.clientWidth, h = plocha.clientHeight, p = Number($("h-list").firstElementChild.style.aspectRatio.split("/")[1]) || 0.7; return { w, h, p }; };
  /** Strana sa zmestí celá, ak sa kvôli tomu nemusí veľmi zmenšiť. Inak ide na celú šírku a Ďalej ju posúva. */
  function rozloz() { if (!hram?.z?.vrstvy) return; const { w, h, p } = rozmery(); $("h-list").style.width = `${w * p <= h ? w : w * p <= h * 1.35 ? Math.floor(h / p) : w}px`; }
  /** Prázdne miesta medzi notovými riadkami ako podiel výšky strany. Riadok drží pohromade zátvorka vľavo, preto v ňom prázdne miesto nie je. */
  function najdiMedzery() {
    try {
      const I = [...$("h-list").querySelectorAll("img")], w = 360, h = Math.round(w * rozmery().p), c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); for (const i of I) g.drawImage(i, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data, plny = (y) => { for (let x = 0, i = y * w * 4; x < w; x++, i += 4) if (d[i] < 200) return true; return false; }, von = []; let od = -1;
      for (let y = 0; y < h; y++) if (plny(y)) { if (od >= 0 && y - od >= h * 0.006) von.push((y - Math.min(3, (y - od) / 2)) / h); od = -1; } else if (od < 0) od = y; return von;
    } catch { return []; }
  }
  /** Kam posunúť stranu, aby sa začínala celým riadkom, ktorý sa predtým nezmestil. */
  function dalsiPosun() {
    const h = plocha.clientHeight, y0 = plocha.scrollTop, i = $("h-list").hidden ? null : $("h-list").querySelector("img"), bezne = y0 + h * 0.85; if (!i || !hram.medzery?.length) return bezne;
    const r = i.getBoundingClientRect(), hore = r.top - plocha.getBoundingClientRect().top + y0; return hram.medzery.map((m) => hore + m * r.height).findLast((y) => y <= y0 + h && y > y0 + h * 0.25) ?? bezne;
  }
  async function ukazKrok(naZaciatok = true) {
    const k = krok(), c = ++kresba, plati = () => c === kresba && !!hram, S = k.skladba ? strany(k.skladba) : []; hram.strana = Math.min(hram.strana, Math.max(0, S.length - 1)); const zo = S[hram.strana]; zapisMiesto();
    $("h-cast").textContent = nazovKroku(k, o); $("h-skladba").textContent = [k.skladba && spevnik.meno(zo ?? { id: k.skladba, nazov: k.nazov })[0], S.length > 1 && `${hram.strana + 1}. strana z ${S.length}`, poznamka(o, k)].filter(Boolean).join(" · "); $("h-pridaj").hidden = k.typ !== "prijimanie"; naviguj();
    const jeTu = zo && !zo.naDrive; $("h-list").hidden = $("h-prepis").hidden = true; $("h-prazdne").hidden = jeTu; $("h-tonina").hidden = !jeTu || !spevnik.maNoty(zo);
    if (!jeTu) { hram.z = null; $("h-prazdne").firstElementChild.textContent = !k.skladba ? "K tomuto kroku nie je vybraná skladba." : `Skladba „${spevnik.meno(zo ?? { id: k.skladba, nazov: k.nazov })[0]}“ nie je v tomto zariadení.`; $("h-vyber").textContent = k.skladba ? "Vybrať inú skladbu" : "Vybrať skladbu"; plocha.scrollTop = 0; return naviguj(); }
    try {
      if (hram.z?.id !== zo.id) { const z = await spevnik.sVrstvami(zo); if (!plati()) return; hram.z = z; } const z = hram.z; if (spevnik.maNoty(z)) $("h-tonina").textContent = `♪ ${spevnik.nazovToniny(z.original, k.posun)}`;
      if (z.vrstvy) { $("h-list").hidden = false; await listok.ukaz(z.vrstvy, k.posun, plati); if (!plati()) return; rozloz(); hram.medzery = najdiMedzery(); }
      else { $("h-prepis").hidden = false; const s = spevnik.pohlad(z, { posun: k.posun, nasirku: true }), w = Math.max(280, $("h-verse").clientWidth); $("h-verse").replaceChildren(...s.verse.map((v) => versSvg(v, 24, w, [], null))); await ukazNotyZalmu($("h-noty"), s, plati); if (!plati()) return; }
    } catch (x) { if (plati()) { $("h-list").hidden = $("h-prepis").hidden = true; $("h-prazdne").hidden = false; $("h-prazdne").firstElementChild.textContent = `Noty sa nepodarilo zobraziť: ${x?.message ?? x}`; } return; }
    if (naZaciatok) { plocha.scrollTop = plocha.scrollLeft = 0; hram.posuny = []; } naviguj();
  }
  const dole = () => plocha.scrollTop + plocha.clientHeight < plocha.scrollHeight - 12;
  function naviguj() {
    if (!hram) return; const k = krok(), S = k.skladba ? strany(k.skladba).length : 0, d = dalsiKrok(o, k.id), dalsia = dole() || hram.strana < S - 1;
    $("h-potom").replaceChildren(el("small", { textContent: dalsia ? "Pokračuje" : d ? "Nasleduje" : "" }), el("span", { textContent: dalsia ? "táto skladba" : d ? `${nazovKroku(d, o)}${d.skladba ? `: ${spevnik.meno(najdi(d.skladba) ?? { id: d.skladba, nazov: d.nazov })[0]}` : ""}` : "Koniec omše" }));
    $("h-dalej").disabled = !dalsia && !d; $("h-spat").disabled = plocha.scrollTop < 8 && !hram.strana && !dalsiKrok(o, k.id, -1);
  }
  const naKrok = async (id, strana = 0) => { hram.krok = id; hram.strana = strana; await ukazKrok(); };
  /** Ďalej: najprv zvyšok strany, potom ďalšia strana skladby, potom ďalší krok. */
  async function dalej() {
    if (!hram) return; if (dole()) { (hram.posuny ??= []).push(plocha.scrollTop); plocha.scrollTop = dalsiPosun(); return naviguj(); } const k = krok(); if (k.skladba && hram.strana < strany(k.skladba).length - 1) return naKrok(k.id, hram.strana + 1);
    const d = dalsiKrok(o, k.id); if (d) await naKrok(d.id);
  }
  async function dozadu() { if (!hram) return; if (plocha.scrollTop >= 8) { const y = hram.posuny?.pop(); plocha.scrollTop = y < plocha.scrollTop ? y : plocha.scrollTop - plocha.clientHeight * 0.85; return naviguj(); } const k = krok(); if (hram.strana) return naKrok(k.id, hram.strana - 1); const d = dalsiKrok(o, k.id, -1); if (d) await naKrok(d.id); }
  $("h-dalej").onclick = dalej; $("h-spat").onclick = dozadu; $("h-zavri").onclick = skonci; plocha.addEventListener("scroll", naviguj, { passive: true });
  // Šípky, Page Up a Page Down posielajú aj Bluetooth pedále
  const KLAVESY = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, " ": 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 };
  addEventListener("keydown", (e) => {
    const s = KLAVESY[e.key]; if (!hram || $("hraj").hidden || !s || e.ctrlKey || e.metaKey || e.altKey || $("d-kroky").open || $("d-tonina").open || document.querySelector("dialog[open]")) return;
    if ((e.key === " " || e.key === "Enter") && e.target.closest?.("button, select, input")) return; e.preventDefault(); if (!e.repeat) (s > 0 ? dalej : dozadu)();
  });
  let sirka = 0; new ResizeObserver(() => { if (!hram || !plocha.clientWidth) return; const w = `${plocha.clientWidth}x${plocha.clientHeight}`; if (w === sirka) return; sirka = w; if (hram.z?.vrstvy) { rozloz(); naviguj(); } else if (hram.z) ukazKrok(false); }).observe(plocha);
  $("om-hraj").onclick = () => hraj(); $("om-pokracuj").onclick = () => hraj(miesto());

  // výber skladby počas hrania; po ňom sa hrá ďalej
  const spatHrat = async (k) => { $("hraj").hidden = false; document.body.classList.add("hrajem"); for (const m of ["vyber", "citanie"]) $("o-" + m).hidden = true; const uPrijimania = krok().typ === "prijimanie"; await naKrok(k.typ !== "prijimanie" || (uPrijimania && o.kroky.includes(k)) ? k.id : hram.krok); };
  $("h-vyber").onclick = () => otvorVyber(krok(), spatHrat);
  const pridajPiesen = () => { if ($("d-kroky").open) $("d-kroky").close(); const k = novyKrok("prijimanie"); if (krok().typ === "prijimanie") k.za = krok().id; otvorVyber(k, spatHrat); }; $("h-pridaj").onclick = $("dk-pridaj").onclick = pridajPiesen;

  function ukazKroky() {
    const i = o.kroky.findIndex((k) => k.id === hram.krok); $("dk-navyse").hidden = !o.knaz.navyse; $("dk-navyse").textContent = o.knaz.navyse ? `Navyše: ${o.knaz.navyse}` : ""; $("dk-displej").textContent = displej;
    $("dk-zoznam").replaceChildren(...o.kroky.map((k, j) => { const hra = hraSa(k), b = tlacidlo("", async () => { $("d-kroky").close(); await naKrok(k.id); }, { className: "otvor", disabled: !hra }); b.setAttribute("aria-current", j === i);
      b.append(el("b", { textContent: nazovKroku(k, o) }), el("small", { textContent: !hra ? k.vynechane ? "Vynechané" : "Recitované, preskočí sa" : [j < i && "✓ zahraté", k.skladba ? spevnik.meno(najdi(k.skladba) ?? { id: k.skladba, nazov: k.nazov })[0] : "bez skladby"].filter(Boolean).join(" · ") }));
      return el("li", { className: [!hra && "mimo", j < i && "zahrate"].filter(Boolean).join(" ") }, b, !hra && tlacidlo("Vrátiť", async () => { vratKrok(o, k); await uloz(); ukazKroky(); naviguj(); }, { className: "upravm" })); }));
  }
  $("h-krokyB").onclick = () => { ukazKroky(); $("d-kroky").showModal(); $("dk-zoznam").querySelector("[aria-current=true]")?.scrollIntoView({ block: "center" }); }; $("dk-zavri").onclick = () => $("d-kroky").close();

  async function ukazToninu() {
    const k = krok(), z = hram.z, m = await moje.mojaTonina(z.id); $("dt-vyber").replaceChildren(...volbaToniny(z, k.posun, () => {}).children); $("dt-vyber").value = k.posun; $("dt-nizsie").disabled = k.posun <= -5; $("dt-vyssie").disabled = k.posun >= 6;
    $("dt-moja").textContent = m === undefined ? "Moju tóninu pri tejto skladbe ešte nemáš uloženú." : `Moja tónina: ${spevnik.popisMojej(z, m)}`; $("dt-spat").hidden = m === undefined || m === k.posun; if (m !== undefined) { $("dt-spat").textContent = `Späť na moju (${spevnik.nazovToniny(z.original, m)})`; $("dt-spat").onclick = () => nastavToninu(m); } $("dt-uloz").hidden = m === k.posun;
  }
  async function nastavToninu(p) { const k = krok(); k.posun = Math.max(-5, Math.min(6, p)); await uloz(); await ukazKrok(false); await ukazToninu(); }
  $("h-tonina").onclick = async () => { await ukazToninu(); $("d-tonina").showModal(); }; $("dt-zavri").onclick = () => $("d-tonina").close(); $("dt-vyber").onchange = (e) => nastavToninu(+e.target.value); $("dt-nizsie").onclick = () => nastavToninu(krok().posun - 1); $("dt-vyssie").onclick = () => nastavToninu(krok().posun + 1);
  $("dt-uloz").onclick = async () => { try { await moje.ulozToninu(hram.z.id, krok().posun); await ukazToninu(); } catch (x) { chyba(x); } };

  return {
    /** Tlačidlo Späť v hlavičke. Vráti true, ak ho vybavila omša. */
    spat() {
      if (!$("o-vyber").hidden) { const { krok: k, spat } = vyber; vyber = null; spat(k); return true; } if (!$("o-knaz").hidden) { ukazOmsu(); return true; } if (!$("o-omsa").hidden) { ukazOmse(); return true; } if (!$("o-omse").hidden) { app.uvod(); return true; } return false;
    },
    rozohrana: () => !!miesto()?.hra,
    /** Po náhodnom zavretí aplikácie sa hrá ďalej na tom istom mieste. */
    async pokracuj() { const m = miesto(); if (!m?.hra) return; try { const x = await moje.omsa(m.id); if (!x) return; o = x; await nacitaj(); await hraj(m); } catch (x) { console.warn(x); } },
  };
}
