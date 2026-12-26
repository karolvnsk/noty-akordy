// Akordy písané rukou v celej aplikácii: naučenie písma na prvej fotke, potom ďalšie fotky.
// Použitie: node skuska-rukopisu.mjs <výstupy> <pravda.json>   pravda: [{ "fotka": "...", "odpovede": ["D", ...], "riadky": ["D A Emi A", ...] }]
// "prve": { "0": "C" } vyplní len niektoré políčka a ostatné nechá na aplikáciu.
// Bez "odpovede" a "prve" len odfotí obrazovku s otázkami a skončí.
import { spawn } from "node:child_process"; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url"; import { spusti } from "./server.mjs";
const tu = dirname(fileURLToPath(import.meta.url)), [von, pravda] = process.argv.slice(2), prof = mkdtempSync(join(tmpdir(), "noty-")), srv = await spusti({ "/": join(tu, "../web"), "/nastroje/": tu }, 0), U = `http://localhost:${srv.address().port}`;
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${prof}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const ws = await new Promise((ok) => { let t = ""; chrome.stderr.on("data", (d) => { t += d; const m = t.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); });
const ciel = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json`)).json()).find((x) => x.type === "page"), c = new WebSocket(ciel.webSocketDebuggerUrl); await new Promise((r) => (c.onopen = r));
let id = 0; const cak = new Map(), chyby = []; c.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) cak.get(m.id)(m.result ?? m); else if (m.method === "Runtime.exceptionThrown") chyby.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); };
const pr = (method, params = {}) => new Promise((ok) => { cak.set(++id, ok); c.send(JSON.stringify({ id, method, params })); });
const js = async (k) => { const r = await pr("Runtime.evaluate", { expression: `(async()=>{${k}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
const chod = async (u) => { await pr("Page.navigate", { url: u }); await new Promise((r) => setTimeout(r, 1500)); };
await pr("Page.enable"); await pr("Runtime.enable"); await pr("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const vloz = (vstup, zdroj, typ) => js(`const b=await (${zdroj}); const d=new DataTransfer(); d.items.add(new File([b],'x.${typ === "application/json" ? "json" : "jpg"}',{type:'${typ}'})); const i=document.getElementById('${vstup}'); i.files=d.files; i.dispatchEvent(new Event('change'));`);
const akordy = `[...document.querySelectorAll('.a button')].map(b=>b.textContent).join(' ')`, pockaj = (p, s = 60) => js(`for(let i=0;i<${s * 5};i++){if(${p})return true;await new Promise(r=>setTimeout(r,200))}return false`);
const fot = async (m, cela) => writeFileSync(join(von, m), Buffer.from((await pr("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!cela })).data, "base64"));
const vidno = (o) => "!document.getElementById('o-" + o + "').hidden";
try {
  await chod(U + "/"); let n = 0;
  for (const p of JSON.parse(readFileSync(pravda, "utf8"))) {
    n++; const b = readFileSync(p.fotka).toString("base64"); await vloz("f-akordy", "(async()=>(await fetch('data:image/jpeg;base64," + b + "')).blob())()", "image/jpeg");
    if (!(await pockaj(vidno("pismo") + "||" + vidno("skladba"), 90))) throw new Error("fotka " + n + " sa neprečítala");
    if (await js("return " + vidno("pismo"))) { await fot("pismo-" + n + ".png", true); console.log("fotka", n, "otázky:", await js("return [...document.querySelectorAll('.pz')].map(d=>d.querySelector('input').value+'|'+d.querySelector('small').textContent).join('  ')"));
      if (p.prve) { await js("const p=" + JSON.stringify(p.prve) + ";const i=[...document.querySelectorAll('.pz input')];for(const [k,v] of Object.entries(p)){i[k].value=v;i[k].dispatchEvent(new Event('input'));i[k].dispatchEvent(new Event('change'))}"); console.log("predvyplnené:", await js("return [...document.querySelectorAll('.pz input')].map(e=>e.value||'—').join(' ')")); await fot("pismo-" + n + "b.png", true); }
      if (!p.odpovede && !p.prve) break; if (!p.odpovede) p.odpovede = await js("return [...document.querySelectorAll('.pz input')].map(e=>e.value)"); await js("const v=" + JSON.stringify(p.odpovede) + ";[...document.querySelectorAll('.pz input')].forEach((e,i)=>{e.value=v[i]??'';e.dispatchEvent(new Event('input'))});document.getElementById('p-form').requestSubmit()"); if (!(await pockaj(vidno("skladba"), 10))) throw new Error("skladba sa neotvorila"); }
    else console.log("fotka", n, "bez otázok, písmo už pozná");
    const riadky = await js("return [...document.querySelectorAll('.r')].map(r=>[...r.querySelectorAll('.a button')].map(b=>b.textContent).join(' ')).filter(Boolean)"); await fot("rukopis-" + n + ".png", true);
    const zle = p.riadky.map((r, i) => r === riadky[i] ? null : (i + 1) + ". " + r + " <> " + riadky[i]).filter(Boolean); console.log("fotka", n, "riadkov", riadky.length, "z", p.riadky.length, zle.length ? zle : "všetko sedí"); if (zle.length || riadky.length !== p.riadky.length) process.exitCode = 1;
    console.log("červených:", await js("return document.querySelectorAll('.a button.neisty').length"));
    await js("document.getElementById('spat').click()"); await pockaj(vidno("uvod"), 10);
  }
  console.log("chyby na stránke:", chyby.length ? chyby : "žiadne");
} catch (x) { console.log("ZLYHALO", x.message, chyby); process.exitCode = 1; }
chrome.kill(); srv.close(); srv.closeAllConnections?.(); await new Promise((r) => setTimeout(r, 1500)); try { rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); } catch {} process.exit();
