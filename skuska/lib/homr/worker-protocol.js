/**
 * The messages between `createRecognizer`'s client and the Worker's
 * `WorkerHost`, and the two parsers that are the only place either side
 * looks at an `unknown`.
 */
import { BACKENDS, } from "./result.js";
const isRecord = (value) => typeof value === "object" && value !== null;
const isId = (value) => typeof value === "number" && Number.isInteger(value);
const isBackend = (value) => BACKENDS.some((backend) => backend === value);
/** instanceof only where the class exists: a Worker has all three, Node has Blob alone. */
const isInstance = (value, name) => {
    const type = globalThis[name];
    return typeof type === "function" && value instanceof type;
};
export const isPageInput = (value) => isInstance(value, "Blob") ||
    isInstance(value, "ImageBitmap") ||
    isInstance(value, "ImageData");
const refuse = (why) => ({ ok: false, why });
const accept = (value) => ({ ok: true, value });
function parseSettings(value) {
    if (!isRecord(value)) {
        return undefined;
    }
    const { baseUrl, prefer, wasmPaths } = value;
    if (typeof baseUrl !== "string" ||
        !isBackend(prefer) ||
        !(wasmPaths === null || typeof wasmPaths === "string")) {
        return undefined;
    }
    return { baseUrl, prefer, wasmPaths };
}
const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
function parseStaffBox(value) {
    if (!isRecord(value)) {
        return undefined;
    }
    const { cx, cy, h, index, w } = value;
    return isFiniteNumber(cx) &&
        isFiniteNumber(cy) &&
        isFiniteNumber(h) &&
        isFiniteNumber(w) &&
        isId(index)
        ? { cx, cy, h, index, w }
        : undefined;
}
/** A text layer item as PageTextItem says, every number finite; absent is no layer. */
function parseTextLayer(value) {
    if (value === undefined) {
        return [];
    }
    if (!Array.isArray(value)) {
        return;
    }
    const items = value.flatMap((item) => {
        if (!isRecord(item)) {
            return [];
        }
        const { text, x0, x1, y0, y1 } = item;
        return typeof text === "string" &&
            isFiniteNumber(x0) &&
            isFiniteNumber(x1) &&
            isFiniteNumber(y0) &&
            isFiniteNumber(y1)
            ? [{ text, x0, x1, y0, y1 }]
            : [];
    });
    return items.length === value.length ? items : undefined;
}
function parseTask(value) {
    if (!(isRecord(value) && isFiniteNumber(value.minTextScore))) {
        return undefined;
    }
    const { kind, minTextScore } = value;
    if (kind === "page") {
        const textLayer = parseTextLayer(value.textLayer);
        return typeof value.ocr === "boolean" && textLayer !== undefined
            ? { kind, minTextScore, ocr: value.ocr, textLayer }
            : undefined;
    }
    if (kind !== "texts" || !Array.isArray(value.staves)) {
        return undefined;
    }
    const staves = value.staves
        .map(parseStaffBox)
        .filter((staff) => staff !== undefined);
    return staves.length === value.staves.length
        ? { kind, minTextScore, staves }
        : undefined;
}
export function parseCommand(data) {
    if (!isRecord(data)) {
        return refuse(`a message that is ${data === null ? "null" : typeof data}`);
    }
    const { id, kind, page, settings, task, timeout } = data;
    if (kind === "close") {
        return accept({ kind });
    }
    if (kind === "init") {
        const parsed = parseSettings(settings);
        return parsed === undefined
            ? refuse("an init whose settings are not { baseUrl, prefer, wasmPaths }")
            : accept({ kind, settings: parsed });
    }
    if (kind !== "recognize" && kind !== "cancel") {
        return refuse(`the command ${JSON.stringify(kind) ?? typeof kind}`);
    }
    if (!isId(id)) {
        return refuse(`a ${kind} with no integer id`);
    }
    if (kind === "cancel") {
        return accept({ id, kind, timeout: timeout === true });
    }
    if (!isPageInput(page)) {
        return refuse("a recognize whose page is not a Blob, ImageBitmap or ImageData");
    }
    const parsedTask = parseTask(task);
    return parsedTask === undefined
        ? refuse("a recognize whose task is not a page or a texts task")
        : accept({ id, kind, page, task: parsedTask });
}
/**
 * The client trusts the payload of its own Worker once the envelope is right:
 * a result is built by `recognizePage` on the other side of this same
 * package version.
 */
export function parseEvent(data) {
    if (!isRecord(data)) {
        return refuse(`a message that is ${data === null ? "null" : typeof data}`);
    }
    const { id, kind } = data;
    switch (kind) {
        case "ready":
            return isBackend(data.backend) &&
                typeof data.numThreads === "number" &&
                typeof data.reason === "string"
                ? accept({
                    backend: data.backend,
                    kind,
                    numThreads: data.numThreads,
                    reason: data.reason,
                })
                : refuse("a ready with no backend");
        case "init-failed":
            return accept({ kind, message: String(data.message) });
        case "progress":
            return isId(id) && isRecord(data.progress)
                ? accept({ id, kind, progress: data.progress })
                : refuse("a progress with no id");
        case "result":
            return isId(id) &&
                isRecord(data.result) &&
                typeof data.result.ok === "boolean"
                ? accept({
                    id,
                    kind,
                    result: data.result,
                })
                : refuse("a result with no id or no ok");
        case "error":
            return accept({
                id: isId(id) ? id : null,
                kind,
                message: String(data.message),
            });
        case "closed":
            return accept({ kind });
        default:
            return refuse(`the event ${JSON.stringify(kind) ?? typeof kind}`);
    }
}
