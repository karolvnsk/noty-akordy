/**
 * What the library answers with: the app server's `OmrRecognizeResult`
 * (AbcGoDb, abcsql/omr.go) field for field, plus `backend`, so the app's
 * transcriber page reads a browser result and a server result the same way.
 * `tablature` is browser-only for now: the server has no tab guard, so its
 * result has no such field. Each of its systems carries the frets read on it.
 */
export const BACKENDS = ["webgpu", "wasm-threads", "wasm"];
/**
 * `models` counts bytes of the six models, cached ones as done, on the first
 * page a recognizer reads. The segmentation model opens before `segment`, the
 * transformer's two after `detect` and the three OCR models before `ocr`, so
 * `models` appears three times on a first page, and a page that is not
 * music, or read with `ocr: false`, stops short of the total. A page with
 * tablature adds two openings before the rest: the OCR recogniser for the
 * guard and the frets, then the OCR detector and classifier for the tuning
 * and capo text. `tab` counts the tab systems read plus one for that text,
 * and appears only on a page that has a tab. `segment` counts segnet
 * batches, `dewarp` and `staff` count staffs, `ocr` counts the chord strips
 * and the title band, `detect` and `xml` go from 0/1 to 1/1.
 */
export const PROGRESS_STAGES = [
    "models",
    "tab",
    "segment",
    "detect",
    "dewarp",
    "staff",
    "ocr",
    "xml",
];
/**
 * The server's codes where the meaning is the same, and two of the library's
 * own. `engine_missing` is a model that could not be downloaded, verified or
 * opened; `not_music` is a page on which homr finds no staff or notehead,
 * where the server would fail too; `cancelled` is the caller's signal or
 * `dispose()`; `timeout` is a signal aborted with a TimeoutError, which is
 * what `AbortSignal.timeout` does; `busy` is a second page asked for while
 * one is running; `worker_lost` means the Worker crashed or broke the
 * protocol, and this recognizer answers nothing else from then on: dispose it
 * and create another. `tablature_only` is a page whose every system is line
 * tablature, which homr cannot read: the result's `tablature` lists them.
 */
export const RECOGNIZE_ERRORS = [
    "bad_input",
    "busy",
    "cancelled",
    "engine_failed",
    "engine_missing",
    "not_music",
    "tablature_only",
    "timeout",
    "worker_lost",
];
export const failedResult = (backend, error, log, durationMs = 0) => ({
    backend,
    durationMs,
    engine: "browser",
    error,
    log,
    musicXml: "",
    ok: false,
    staves: [],
    tablature: [],
    texts: [],
});
export const tablatureOnlyResult = (backend, tablature, log, durationMs) => ({
    backend,
    durationMs,
    engine: "browser",
    error: "tablature_only",
    log,
    musicXml: "",
    ok: false,
    staves: [],
    tablature,
    texts: [],
});
/** An abort whose reason is a TimeoutError, as `AbortSignal.timeout()` gives. */
export const isTimeoutAbort = (signal) => signal.reason instanceof Error && signal.reason.name === "TimeoutError";
