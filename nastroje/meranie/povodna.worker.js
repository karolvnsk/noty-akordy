import { wasmMB } from "/pamat.js";
import "/lib/homr/worker.js";
const k = new BroadcastChannel("mb"); k.onmessage = () => k.postMessage(wasmMB());
