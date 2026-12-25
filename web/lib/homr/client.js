/**
 * The main-thread half: `createRecognizer` starts the Worker and answers a
 * `Recognizer` once the Worker has chosen its backend; `recognizePage` posts
 * one page and settles with the Worker's result. Nothing here throws after
 * `createRecognizer` resolves.
 */
import { failedResult, isTimeoutAbort, } from "./result.js";
import { isPageInput, parseEvent, } from "./worker-protocol.js";
const DEFAULT_MIN_TEXT_SCORE = 0.5;
/** How long dispose waits for the Worker to release its sessions before terminating it. */
const CLOSE_GRACE_MS = 2000;
/** How long createRecognizer waits for the Worker to answer init: a WebGPU probe and opencv.js take about a second. */
const INIT_TIMEOUT_MS = 30_000;
const pageBase = () => globalThis.document?.baseURI ??
    globalThis.location?.href;
const absolute = (url) => new URL(url, pageBase()).href;
class WorkerRecognizer {
    backend;
    backendReason;
    numThreads;
    #closed;
    #dead;
    #disposing;
    /** The job whose result the Worker still owes, cancelled or not, and what resolves when it arrives. */
    #inWorker;
    #live;
    #nextId = 1;
    #workerIdle = Promise.resolve();
    #worker;
    constructor(worker, report) {
        this.backend = report.backend;
        this.backendReason = report.reason;
        this.numThreads = report.numThreads;
        this.#worker = worker;
        worker.addEventListener("message", (event) => this.#onMessage(event.data));
        worker.addEventListener("error", (event) => this.#die(`the worker failed: ${event.message || "no message"}`));
        worker.addEventListener("messageerror", () => this.#die("the worker sent a message that could not be read"));
    }
    recognizePage(page, options = {}) {
        return this.#read(page, options, {
            kind: "page",
            minTextScore: options.minTextScore ?? DEFAULT_MIN_TEXT_SCORE,
            ocr: options.ocr ?? true,
            textLayer: options.textLayer ?? [],
        });
    }
    readTextStrips(page, staves, options = {}) {
        return this.#read(page, options, {
            kind: "texts",
            minTextScore: options.minTextScore ?? DEFAULT_MIN_TEXT_SCORE,
            staves: staves.map(({ cx, cy, h, index, w }) => ({
                cx,
                cy,
                h,
                index,
                w,
            })),
        });
    }
    #read(page, options, task) {
        const { onProgress, signal } = options;
        const fail = (error, log) => Promise.resolve(failedResult(this.backend, error, log));
        if (this.#disposing !== undefined) {
            return fail("cancelled", "the recognizer was disposed");
        }
        if (this.#dead !== undefined) {
            return fail("worker_lost", this.#dead);
        }
        if (!isPageInput(page)) {
            return fail("bad_input", "the page is not a Blob, ImageBitmap or ImageData");
        }
        if (signal?.aborted) {
            return fail(isTimeoutAbort(signal) ? "timeout" : "cancelled", "aborted before it started");
        }
        if (this.#live !== undefined) {
            return fail("busy", `page ${this.#live.id} is still being read`);
        }
        const id = this.#nextId;
        this.#nextId += 1;
        return new Promise((resolve) => {
            const onAbort = () => {
                const timeout = signal !== undefined && isTimeoutAbort(signal);
                this.#post({ id, kind: "cancel", timeout });
                this.#settle(id, failedResult(this.backend, timeout ? "timeout" : "cancelled", "aborted by the caller"));
            };
            this.#live = {
                id,
                onProgress,
                settle: (result) => {
                    signal?.removeEventListener("abort", onAbort);
                    resolve(result);
                },
            };
            signal?.addEventListener("abort", onAbort, { once: true });
            // A cancelled page may still be running in the Worker; this one waits for it.
            this.#workerIdle
                .then(() => this.#start(id, page, task))
                .catch(() => undefined);
        });
    }
    dispose() {
        this.#disposing ??= this.#shutdown();
        return this.#disposing;
    }
    #start(id, page, task) {
        if (this.#live?.id !== id || this.#dead !== undefined) {
            return;
        }
        let done = () => undefined;
        this.#workerIdle = new Promise((resolve) => {
            done = resolve;
        });
        this.#inWorker = { done, id };
        this.#post({ id, kind: "recognize", page, task });
    }
    #settle(id, result) {
        const live = this.#live;
        if (live?.id === id) {
            this.#live = undefined;
            live.settle(result);
        }
    }
    #onMessage(data) {
        const parsed = parseEvent(data);
        if (!parsed.ok) {
            this.#die(`the worker sent ${parsed.why}`);
            return;
        }
        const event = parsed.value;
        if (event.kind === "progress") {
            if (this.#live?.id === event.id) {
                this.#live.onProgress?.(event.progress);
            }
        }
        else if (event.kind === "result") {
            if (this.#inWorker?.id === event.id) {
                this.#inWorker.done();
                this.#inWorker = undefined;
            }
            this.#settle(event.id, event.result);
        }
        else if (event.kind === "error") {
            this.#die(`protocol error from the worker: ${event.message}`);
        }
        else if (event.kind === "closed") {
            this.#closed?.();
        }
    }
    #post(command) {
        this.#worker.postMessage(command);
    }
    /** The Worker cannot be trusted any more: the page in flight fails and every later call answers at once. */
    #die(why) {
        if (this.#dead !== undefined) {
            return;
        }
        this.#dead = why;
        const live = this.#live;
        if (live !== undefined) {
            this.#settle(live.id, failedResult(this.backend, "worker_lost", why));
        }
        this.#inWorker?.done();
        this.#closed?.();
        this.#worker.terminate();
    }
    async #shutdown() {
        const live = this.#live;
        if (live !== undefined) {
            this.#settle(live.id, failedResult(this.backend, "cancelled", "the recognizer was disposed"));
        }
        if (this.#dead === undefined) {
            let timer;
            const closed = new Promise((resolve) => {
                this.#closed = resolve;
                timer = setTimeout(resolve, CLOSE_GRACE_MS);
            });
            this.#post({ kind: "close" });
            await closed;
            clearTimeout(timer);
        }
        this.#dead ??= "the recognizer was disposed";
        this.#worker.terminate();
    }
}
/** Waits for the Worker's answer to `init`; any other first answer is a failed start. */
function started(worker) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error(`homr-web's worker did not answer init within ${INIT_TIMEOUT_MS / 1000} s`));
        }, INIT_TIMEOUT_MS);
        const onMessage = (event) => {
            const parsed = parseEvent(event.data);
            cleanup();
            if (parsed.ok && parsed.value.kind === "ready") {
                resolve(parsed.value);
            }
            else if (parsed.ok && parsed.value.kind === "init-failed") {
                reject(new Error(`homr-web could not start: ${parsed.value.message}`));
            }
            else {
                reject(new Error(`homr-web's worker answered init with ${parsed.ok ? parsed.value.kind : parsed.why}`));
            }
        };
        const onError = (event) => {
            cleanup();
            reject(new Error(`homr-web's worker did not load: ${event.message || "no message"}`));
        };
        const cleanup = () => {
            clearTimeout(timer);
            worker.removeEventListener("message", onMessage);
            worker.removeEventListener("error", onError);
        };
        worker.addEventListener("message", onMessage);
        worker.addEventListener("error", onError);
    });
}
/**
 * Starts a Worker, which probes WebGPU and cross-origin isolation, picks a
 * backend and loads OpenCV, and resolves once it has. No model is fetched
 * until the first page. Rejects when the Worker cannot start; the app's
 * answer to that is the server.
 */
export async function createRecognizer(options) {
    const init = {
        kind: "init",
        settings: {
            baseUrl: absolute(options.baseUrl),
            prefer: options.prefer ?? "webgpu",
            wasmPaths: options.wasmPaths === undefined ? null : absolute(options.wasmPaths),
        },
    };
    const worker = options.createWorker?.() ??
        new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    try {
        const ready = started(worker);
        worker.postMessage(init);
        return new WorkerRecognizer(worker, await ready);
    }
    catch (cause) {
        worker.terminate();
        throw cause;
    }
}
