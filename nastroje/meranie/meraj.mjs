// Použitie: node meraj.mjs <priečinok s obrázkami> <povodna|lahka> <obrázok> [zväčšenie] [výstup.xml]
import { execFileSync, spawn } from "node:child_process"; import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
import { spusti } from "../server.mjs";
const tu = dirname(fileURLToPath(import.meta.url)), web = join(tu, "../../web");
const [priecinok, verzia, obrazok, zv = "1", vystup] = process.argv.slice(2);
const docasny = mkdtempSync(join(tmpdir(), "noty-")), pov = join(docasny, "m"); 
if (verzia === "povodna") { const man = readFileSync(join(tu, "../../node_modules/homr-web/dist/models/manifest.js"), "utf8");
  for (const [r, z] of [["segnet", "segnet_308-[0-9a-f]+"], ["encoder", "encoder_pytorch_model_396-[0-9a-f]+"], ["decoder", "decoder_pytorch_model_396-[0-9a-f]+"]]) { const c = man.match(new RegExp(`"([0-9a-f]{64}/${z}\\.onnx)"`))[1]; mkdirSync(dirname(join(pov, c)), { recursive: true }); copyFileSync(join(web, "modely", r + ".onnx"), join(pov, c)); } } else mkdirSync(pov);
// Pôvodná verzia hľadá aj tabulatúry ďalšími modelmi. To tu vynechávame, takže jej skutočná spotreba je ešte vyššia.
const rura = join(docasny, "rura"); cpSync(join(web, "lib/homr/pipeline"), rura, { recursive: true });
{ const f = join(rura, "recognize.js"); let a = readFileSync(f, "utf8"); for (const v of ["const tabs = await detectTablature(", "const buttonTabs = await detectButtonTabs("]) { if (!a.includes(v)) throw new Error("nenašlo sa " + v); a = a.replace(v, v.replace("await ", "await (async () => [])(")).replace("(async () => [])(detectTablature(", "(async (..._) => [])(").replace("(async () => [])(detectButtonTabs(", "(async (..._) => [])("); } writeFileSync(f, a); }
const srv = await spusti({ "/": web, ...(verzia === "povodna" ? { "/lib/homr/pipeline/": rura } : {}), "/meranie/": tu, "/skusky/": priecinok, "/povodne-modely/": pov }, 0), port = srv.address().port;
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${join(docasny, "p")}`, "--no-first-run", `http://localhost:${port}/meranie/index.html`], { stdio: ["ignore", "ignore", "pipe"] });
const ws = await new Promise((ok) => { let t = ""; chrome.stderr.on("data", (d) => { t += d; const m = t.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); });
const p2 = new URL(ws).port; let ciel; while (!(ciel = (await (await fetch(`http://127.0.0.1:${p2}/json`)).json()).find((x) => x.url.includes("/meranie/")))) await new Promise((r) => setTimeout(r, 200));
const c = new WebSocket(ciel.webSocketDebuggerUrl); await new Promise((r) => (c.onopen = r)); let id = 0; const cak = new Map(); c.onmessage = (e) => { const m = JSON.parse(e.data); cak.get(m.id)?.(m); };
const js = (kod) => new Promise((ok) => { cak.set(++id, (m) => ok(m.result?.exceptionDetails ? { chyba: m.result.exceptionDetails.exception?.description } : m.result?.result?.value)); c.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression: kod, awaitPromise: true, returnByValue: true } })); });
while (!(await js("window.pripravene"))) await new Promise((r) => setTimeout(r, 200));
// Najväčšia pamäť procesu stránky, meraná Windowsom každých ~100 ms
const mer = spawn("powershell.exe", ["-NoProfile", "-Command", `$m=0;while($true){$p=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | ? {$_.CommandLine -like '*--type=renderer*' -and $_.CommandLine -like '*${docasny.split("\\").pop()}*'};if($p){break}};$ids=$p.ProcessId;while($true){$s=(Get-Process -Id $ids -ErrorAction SilentlyContinue | Measure-Object PrivateMemorySize64 -Maximum).Maximum;if($s -gt $m){$m=$s};[Console]::WriteLine([string][math]::Round($s/1MB)+' '+[math]::Round($m/1MB));Start-Sleep -Milliseconds 60}`]);
let mb = 0; const rad = []; mer.stdout.on("data", (d) => { const [a, n] = String(d).trim().split(/\r?\n/).pop().split(" ").map(Number); if (n) { mb = n; rad.push([Date.now(), a]); } }); while (!mb) await new Promise((r) => setTimeout(r, 200)); const pred = mb;
const t0 = Date.now(); const v = await js(`${verzia}(${JSON.stringify(obrazok)}, ${+zv})`); await new Promise((r) => setTimeout(r, 300));
if (vystup && v?.musicXml) writeFileSync(vystup, v.musicXml);
console.log(JSON.stringify({ verzia, obrazok, zv, procesMB: { pred, najviac: mb }, not: (v?.musicXml?.match(/<pitch>/g) ?? []).length, denik: v?.denik, casMB: process.env.RAD ? rad.filter(([t]) => t >= t0).filter((_, i, r) => i % Math.ceil(r.length / 60) === 0).map(([t, a]) => `${((t - t0) / 1000).toFixed(1)}:${a}`).join(' ') : undefined, chyba: v?.chyba, log: v?.log?.slice(-600) }));
mer.kill(); chrome.kill(); srv.close(); srv.closeAllConnections?.(); await new Promise((r) => setTimeout(r, 1500)); try { rmSync(docasny, { recursive: true, force: true, maxRetries: 5 }); } catch {} process.exit(0);
