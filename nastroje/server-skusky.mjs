// Skúšobný server: aplikácia aj so stránkou nastroje/skuska-akordov.html
import { dirname } from "node:path"; import { fileURLToPath } from "node:url"; import { spusti } from "./server.mjs";
const tu = dirname(fileURLToPath(import.meta.url)); await spusti({ "/": tu + "/../web", "/nastroje/": tu }, 8123); console.log("http://localhost:8123");
