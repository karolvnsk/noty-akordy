// Kontrola žalmu: nadpis a údaje, verše so značkami. Ťuknutím na slabiku sa značka pridá, zmení alebo zmaže.
import { DRUHY, prenesZnacky } from "./znacky-textu.js";
import { slabikyTextu, znackyPodNoty } from "./zalm.js";
import { tahyZnacky, versSvg } from "./zalm-kresli.js";
const $ = (id) => document.getElementById(id), POLIA = [["nad", "Nad nadpisom", "hlava"], ["titul", "Nadpis", "hlava"], ["pod", "Pod nadpisom", "hlava"], ["cislo", "Číslo žalmu"], ["aleluja", "Aleluja"], ["zdroj", "Zdroj"], ["poznamka", "Poznámka"]];
let s = null, zmena = () => {}, noty = () => {}, vyber = null, historia = [], sirka = 0;
export function ukazZalm(skladba, naZmenu, prekresliNoty) {
  s = skladba; zmena = naZmenu; noty = prekresliNoty; vyber = null; historia = []; $("z-uprava").hidden = true; $("z-hlava").hidden = $("z-verse").hidden = false; $("n-slohyL").hidden = true;
  $("z-polia").replaceChildren(...POLIA.map(([k, meno, kde]) => { const o = kde ? s[kde] : s, l = document.createElement("label"), n = document.createElement("span"), t = document.createElement("textarea"); t.rows = 1; t.spellcheck = false; t.value = o[k] ?? ""; n.textContent = meno; const ne = s.neiste?.includes(kde ?? k) && t.value; if (ne) { n.textContent += " – skontroluj"; l.className = "neiste"; } const v = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + 4 + "px"; }; t.oninput = () => { o[k] = t.value; v(); zmena(); }; l.append(n, t); requestAnimationFrame(v); return l; }),
    (() => { const l = document.createElement("label"), i = document.createElement("input"); l.className = "suhlas"; i.type = "checkbox"; i.checked = !!s.man; i.onchange = () => { s.man = i.checked; zmena(); }; l.append(i, " man. (len manuál)"); return l; })());
  if (s.neiste?.length) $("z-hlava").open = true;
  kresli();
}
export function zatvorZalm() { s = null; vyber = null; for (const i of ["z-hlava", "z-verse", "z-uprava"]) $(i).hidden = true; $("n-slohyL").hidden = false; }
function kresli() {
  const box = $("z-zoznam"); sirka = Math.max(280, box.clientWidth - 8); const f = 19; let ne = 0;
  box.replaceChildren(...s.verse.map((v, i) => { const e = versSvg(v, f, sirka, slabikyTextu(v.text), vyber?.i === i ? vyber : null); ne += v.neiste.length + v.zn.filter((z) => z.neiste).length; e.onclick = (x) => { const r = x.target.closest(".slab"); if (r) vyberSlabiku(i, +r.dataset.od, +r.dataset.po); else vyberSlabiku(i, -1, -1); }; return e; }));
  $("z-rada").textContent = ne ? `Ťukni na slabiku a pridaj, zmeň alebo zmaž značku. Oranžové miesta som neprečítal isto, skontroluj ich podľa fotky (${ne}).` : "Ťukni na slabiku a pridaj, zmeň alebo zmaž značku. Porovnaj verše s fotkou.";
}
const prekryv = (z) => z.od < vyber.po && z.po > vyber.od;
function vyberSlabiku(i, od, po) {
  vyber = { i, od, po }; const n = $("n-uprava"); if (!n.hidden) $("u-hotovo").click(); $("z-uprava").hidden = false; document.body.classList.add("panel"); const v = s.verse[i], t = od >= 0 ? v.text.slice(od, po) : "", zvl = /^(?:_+|[*+|])$/.test(t); $("z-meno").textContent = zvl ? { "_": "Linka na vyplnenie", "*": "Hviezdička", "+": "Krížik", "|": "Zvislá značka" }[t[0]] : t ? `Slabika „${t}“` : `Verš ${i + 1}`;
  $("z-znacky").hidden = !t || zvl; $("z-vloz").hidden = !t; $("z-zmazznak").hidden = !zvl; $("z-text").value = v.text; $("z-spat").disabled = !historia.length;
  for (const b of $("z-znacky").querySelectorAll("button[data-d]")) b.setAttribute("aria-pressed", v.zn.some((z) => z.d === b.dataset.d && prekryv(z))); $("z-ok").hidden = !(v.neiste.some(([a, b]) => a < po && b > od) || v.zn.some((z) => z.neiste && prekryv(z))); kresli();
  // vybraná slabika musí ostať viditeľná nad panelom
  const e = $("z-zoznam").querySelector(".vybrany") ?? $("z-zoznam").children[i], r = e?.getBoundingClientRect(), dno = $("z-uprava").getBoundingClientRect().top; if (r && (r.bottom > dno - 24 || r.top < 130)) scrollBy(0, r.top - (130 + dno) / 2);
}
const uloz = () => { historia.push(JSON.stringify(s.verse)); if (historia.length > 60) historia.shift(); };
function hotovo(prekresli = true) { znackyPodNoty(s); zmena(); if (prekresli) noty(); }
function novyText(v, t) { const st = v.text; v.zn = prenesZnacky(st, t, v.zn); v.neiste = prenesZnacky(st, t, v.neiste.map(([od, po]) => ({ od, po }))).map((q) => [q.od, q.po]); v.text = t; }
for (const [d, meno] of Object.entries(DRUHY)) { const b = document.createElement("button"), g = document.createElementNS("http://www.w3.org/2000/svg", "svg"); b.className = "vedl"; b.dataset.d = d; b.setAttribute("aria-label", meno); g.setAttribute("viewBox", "0 0 44 26"); g.setAttribute("width", 44); g.setAttribute("height", 26); const t = document.createElementNS(g.namespaceURI, "text"); t.setAttribute("x", 8); t.setAttribute("y", 15); t.setAttribute("font-size", 18); t.setAttribute("fill", "currentColor"); t.textContent = "sla"; g.append(t); for (const k of tahyZnacky(d, 7, 34, 13, 24)) { const p = document.createElementNS(g.namespaceURI, "path"); p.setAttribute("d", k.d); p.setAttribute("stroke-width", k.w * 1.2); p.setAttribute("stroke", "currentColor"); p.setAttribute("fill", "none"); g.append(p); } b.append(g);
  b.onclick = () => { uloz(); const v = s.verse[vyber.i], je = v.zn.some((z) => z.d === d && prekryv(z)); if (je) v.zn = v.zn.filter((z) => !(z.d === d && prekryv(z))); else { // schodík s oblúčikom a šikmá čiarka s oblúčikom patria k sebe, ostatné sa nahradia
      const spolu = d === "obluk" ? /^(schodik|sikma|hruba.)/ : /^(schodik|sikma|hruba.)/.test(d) ? /^obluk$/ : /^$/; v.zn = v.zn.filter((z) => !prekryv(z) || spolu.test(z.d)); v.zn.push({ od: vyber.od, po: vyber.po, d }); v.zn.sort((a, b) => a.od - b.od); } hotovo(); vyberSlabiku(vyber.i, vyber.od, vyber.po); }; $("z-znacky").append(b); }
for (const b of document.querySelectorAll("#z-vloz button")) b.onclick = () => { uloz(); const v = s.verse[vyber.i]; let k = vyber.po; while (k < v.text.length && !/\s/.test(v.text[k])) k++; novyText(v, `${v.text.slice(0, k)} ${b.dataset.z}${v.text.slice(k)}`); hotovo(); vyberSlabiku(vyber.i, vyber.od, vyber.po); };
$("z-zmazznak").onclick = () => { uloz(); const v = s.verse[vyber.i]; novyText(v, (v.text.slice(0, vyber.od).trimEnd() + " " + v.text.slice(vyber.po).trimStart()).trim()); hotovo(); vyberSlabiku(vyber.i, -1, -1); };
$("z-ok").onclick = () => { uloz(); const v = s.verse[vyber.i]; v.neiste = v.neiste.filter(([a, b]) => !(a < vyber.po && b > vyber.od)); for (const z of v.zn) if (prekryv(z)) delete z.neiste; hotovo(); vyberSlabiku(vyber.i, vyber.od, vyber.po); };
$("z-text").onchange = () => { if (!s || !vyber) return; uloz(); novyText(s.verse[vyber.i], $("z-text").value.trim()); hotovo(); vyberSlabiku(vyber.i, -1, -1); };
$("z-spat").onclick = () => { if (!historia.length) return; s.verse = JSON.parse(historia.pop()); hotovo(); vyberSlabiku(Math.min(vyber.i, s.verse.length - 1), -1, -1); };
$("z-hotovo").onclick = () => { vyber = null; $("z-uprava").hidden = true; document.body.classList.remove("panel"); kresli(); };
$("z-zmazvers").onclick = () => { uloz(); s.verse.splice(vyber.i, 1); hotovo(); $("z-hotovo").click(); };
$("z-pridaj").onclick = () => { uloz(); const c = Math.max(0, ...s.verse.map((v) => parseInt(v.text) || 0)) + 1; s.verse.push({ text: `${c}. Nový verš`, zn: [], neiste: [] }); hotovo(false); vyberSlabiku(s.verse.length - 1, -1, -1); $("z-text").focus(); };
addEventListener("resize", () => { if (s && Math.abs($("z-zoznam").clientWidth - 8 - sirka) > 4) kresli(); });
