/**
 * homr's process_image without file IO or debug images, then the app server's
 * chord OCR: one BGR page in, the app server's result shape out. The Worker
 * and the Node golden test both call `recognizePage`; neither has to know
 * what a stage is. Before homr, the tab guard reads line tablature's frets
 * and paints it white, so homr never reads a tab as a staff, and paints out
 * the push/pull bands of a melodeon button tab and the letter line under
 * them, so homr reads neither as notes nor chords.
 */
import { createInputPredictions, DetectionError } from "../model/pipeline.js";
import { ModelError } from "../models/errors.js";
import { generateMusicXmlWithColumns } from "../musicxml/generate.js";
import { ctcCharacters } from "../ocr/ctc.js";
import { detectTitle, readStripTexts } from "../ocr/page.js";
import { RapidOcr, recognizeCrops } from "../ocr/rapid-ocr.js";
import { failedResult, isTimeoutAbort, tablatureOnlyResult, } from "../result.js";
import { preprocessPage } from "../segmentation/preprocess.js";
import { DEFAULT_SEGNET_BATCH, segmentPage } from "../segmentation/segment.js";
import { detectButtonTabs, whitenButtonTabs, withStaves, } from "../tab/button.js";
import { readButtonTabs } from "../tab/button-read.js";
import { detectTablature, whitenTablature, } from "../tab/detect.js";
import { classifyDigits } from "../tab/digits.js";
import { glyphsOf, linesIn } from "../tab/layer.js";
import { readTablature } from "../tab/read.js";
import { readTabText } from "../tab/text.js";
import { detectStaffsInImage } from "./detect.js";
import { pageCrop, staffInPage, WHOLE_PAGE } from "./page-crop.js";
import { parseStaffs } from "./parse-staffs.js";
import { staffBoxes, staffPositions } from "./staff-positions.js";
const NOT_MUSIC = new Set(["no-noteheads", "no-staffs"]);
const MODELS_MISSING = new Set([
    "digest-mismatch",
    "fetch-failed",
]);
/**
 * The code for an error out of the pipeline. A detection failure homr itself
 * crashes on is `engine_failed`, as the server reports it; only a page with
 * no staff or no notehead is `not_music`.
 */
export function classifyFailure(cause, signal) {
    if (signal?.aborted) {
        return isTimeoutAbort(signal) ? "timeout" : "cancelled";
    }
    if (cause instanceof DetectionError) {
        return NOT_MUSIC.has(cause.code) ? "not_music" : "engine_failed";
    }
    if (cause instanceof ModelError) {
        return MODELS_MISSING.has(cause.code) ? "engine_missing" : "engine_failed";
    }
    return "engine_failed";
}
export const describeError = (cause) => cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause);
async function openOcr(engine, signal) {
    const detect = await engine.open("ocrDetect", undefined, signal);
    const classify = await engine.open("ocrClassify", undefined, signal);
    const recognize = await engine.open("ocrRecognize", undefined, signal);
    return new RapidOcr(engine.cv, { classify, detect, recognize });
}
/**
 * The chord strips and, given the first staff, the title. Each fails alone,
 * into an empty result and a log line, as the server's OCR never fails a job;
 * a cancel still cancels.
 */
async function readPageText(engine, { page, staves, title: titleBand }, log, { minTextScore, onProgress, signal }) {
    const total = staves.length + (titleBand === undefined ? 0 : 1);
    const report = (done) => onProgress?.({ done, stage: "ocr", total });
    signal?.throwIfAborted();
    const ocr = await openOcr(engine, signal);
    report(0);
    const attempt = async (what, read, empty) => {
        try {
            return await read();
        }
        catch (cause) {
            signal?.throwIfAborted();
            log.push(`${what} failed: ${describeError(cause)}`);
            return empty;
        }
    };
    const texts = await attempt("chord OCR", () => readStripTexts(ocr, page, staves, {
        ...(minTextScore === undefined ? {} : { minTextScore }),
        onStrip: (done) => {
            signal?.throwIfAborted();
            report(done);
        },
    }), []);
    if (titleBand === undefined) {
        return { texts, title: "" };
    }
    const title = await attempt("title detection", () => detectTitle(ocr, titleBand.resized, titleBand.topStaff), "");
    report(total);
    return { texts, title };
}
/**
 * Rows the guard paints white beyond a tab's outer lines, in line spacings:
 * the fret numbers on them reach half a spacing out. Measured on the
 * TablEdit Cripple Creek page, where it turns homr's four grand staves (the
 * tab read as a bass staff) into the four treble staves.
 */
const TAB_MARGIN = 0.75;
/** RapidOCR's recogniser, opened on the first line group that needs it, read text only. */
function digitReader(engine, signal) {
    let opened;
    return async (crops) => {
        opened ??= engine
            .open("ocrRecognize", undefined, signal)
            .then((recognizer) => ({
            characters: ctcCharacters(recognizer.metadata.get("character") ?? ""),
            session: recognizer,
        }));
        const { characters, session } = await opened;
        signal?.throwIfAborted();
        const read = await recognizeCrops(engine.cv, session, characters, crops);
        return read.map((text) => text.text);
    };
}
/** The tab digit classifier, opened on the first tab read off the page's ink. */
function digitClassifier(engine, signal) {
    let opened;
    return async (crops) => {
        opened ??= engine.open("tabDigits", undefined, signal);
        const session = await opened;
        signal?.throwIfAborted();
        return await classifyDigits(session, crops);
    };
}
async function readPage(page, engine, log, options) {
    const { onProgress, signal } = options;
    const { cv } = engine;
    const report = (stage, done, total) => onProgress?.({ done, stage, total });
    signal?.throwIfAborted();
    const { paper, preprocessed, resized } = await preprocessPage(page, cv);
    const segnet = await engine.open("segnet", DEFAULT_SEGNET_BATCH, signal);
    signal?.throwIfAborted();
    const { masks } = await segmentPage(segnet, preprocessed, {
        batch: DEFAULT_SEGNET_BATCH,
        onProgress: (done, total) => report("segment", done, total),
    });
    signal?.throwIfAborted();
    report("detect", 0, 1);
    const detection = detectStaffsInImage(cv, createInputPredictions(resized, preprocessed, masks));
    report("detect", 1, 1);
    const staves = staffBoxes(staffPositions(detection.multiStaffs, detection.preprocessed));
    const crop = pageCrop(paper, page);
    const encoder = await engine.open("encoder", undefined, signal);
    const decoder = await engine.open("decoder", undefined, signal);
    const voices = await parseStaffs(cv, { decoder, encoder }, detection.multiStaffs, detection.preprocessed, { onStaff: report, ...(signal === undefined ? {} : { signal }) });
    const { texts, title } = options.ocr === false
        ? { texts: [], title: "" }
        : await readPageText(engine, {
            page,
            // The strips are cut from the page given, the staves measured
            // on the autocropped one.
            staves: staves.map((staff) => staffInPage(staff, crop)),
            title: { resized, topStaff: detection.topStaff },
        }, log, options);
    report("xml", 0, 1);
    const { musicXml, noteColumns } = generateMusicXmlWithColumns(voices, title, (line) => log.push(line));
    report("xml", 1, 1);
    log.push(`Finished parsing ${voices.length} staves`);
    return {
        crop,
        engine: "browser",
        error: "",
        musicXml,
        noteColumns,
        ok: true,
        staves,
        texts,
    };
}
/**
 * The tuning and capo printed around the tabs, or nothing for every system
 * and a log line when the OCR fails: the frets stand without them, as the
 * chord strips fail alone. A cancel still cancels.
 */
async function readTabTextOrNothing(engine, page, tabs, log, { signal, textLayer = [] }) {
    if (textLayer.length > 0) {
        const glyphs = glyphsOf(textLayer, page.width, page.height);
        return readTabText((_image, _score, _limit, region) => Promise.resolve(linesIn(glyphs, region)), page, tabs);
    }
    try {
        const ocr = await openOcr(engine, signal);
        signal?.throwIfAborted();
        return await readTabText((image, minScore, limit) => ocr.read(image, minScore, limit), page, tabs);
    }
    catch (cause) {
        signal?.throwIfAborted();
        log.push(`tab text failed: ${describeError(cause)}`);
        return tabs.map(() => ({}));
    }
}
const describeTabText = ({ capo, tuning }) => [
    tuning === undefined
        ? "no tuning"
        : `tuning ${tuning.status === "unknown_name" ? "unknown" : `${tuning.status} ${tuning.strings.join(" ")}`} from ${JSON.stringify(tuning.text)}`,
    capo === undefined ? "no capo" : `capo ${capo.fret}`,
].join(", ");
const describeButtonTabs = (tabs) => `Button tab guard: ${tabs.length} push/pull bands painted out, under staves ${tabs.map(({ band }) => band.staff ?? "?").join(", ")}`;
const describeButtonReadings = (readings) => `Button tab reader: ${readings.map(({ marks }) => marks.length).join(", ")} marks, ${readings.reduce((sum, { unread }) => sum + unread, 0)} unread`;
const hasTabs = (tablature) => tablature.length > 0;
/**
 * Never throws: every failure is `ok: false` with its reason as the last log
 * line. A page homr finds no staff on once its tabs are painted out is
 * `tablature_only`, not `not_music`.
 */
export async function recognizePage(page, engine, options = {}) {
    const started = performance.now();
    const log = [];
    const elapsed = () => Math.round(performance.now() - started);
    let tablature = [];
    try {
        options.signal?.throwIfAborted();
        const tabs = await detectTablature(engine.cv, page, digitReader(engine, options.signal));
        const reportTab = (done) => options.onProgress?.({ done, stage: "tab", total: tabs.length + 1 });
        tablature = await readTablature(engine.cv, page, tabs, digitReader(engine, options.signal), reportTab, options.textLayer, digitClassifier(engine, options.signal));
        // Only a system the tab reader read notes on is painted out: one it
        // read nothing on gives the caller nothing, and if the guard was wrong
        // it is a staff homr can still read (Reel de Mattawa, 0.5.2: two staves
        // taken for four-line tabs, read as 0 events and painted white).
        const read = tabs.filter((_, k) => (tablature[k]?.events.length ?? 0) > 0);
        if (hasTabs(tablature)) {
            const texts = await readTabTextOrNothing(engine, page, tabs, log, options);
            reportTab(tabs.length + 1);
            tablature = tablature.map((system, k) => ({ ...system, ...texts[k] }));
            const kept = tabs.length - read.length;
            log.push(`Tab guard: ${tabs.length} tablature systems (${tablature.map((t) => t.lines).join(", ")} lines), ${read.length} painted out${kept === 0 ? "" : `, ${kept} with no event left to the staff reader`}`, `Tab reader: ${tablature.map((t) => t.events.length).join(", ")} events`, `Tab text: ${tablature.map(describeTabText).join("; ")}`);
        }
        const buttonTabs = await detectButtonTabs(engine.cv, page, digitReader(engine, options.signal));
        const withoutTabs = read.length === 0 ? page : whitenTablature(page, read, TAB_MARGIN);
        const reading = await readPage(buttonTabs.length === 0
            ? withoutTabs
            : whitenButtonTabs(withoutTabs, buttonTabs), engine, log, options);
        // The bands are on the page given, the staves on the autocropped one.
        const placed = withStaves(buttonTabs, reading.staves.map((staff) => staffInPage(staff, reading.crop ?? WHOLE_PAGE)));
        // Read off the page as given, as the guard found the bands on it.
        const buttonReadings = await readButtonTabs(engine.cv, page, placed, digitReader(engine, options.signal), digitClassifier(engine, options.signal));
        if (buttonTabs.length > 0) {
            log.push(describeButtonTabs(placed), describeButtonReadings(buttonReadings));
        }
        return {
            ...reading,
            backend: engine.backend,
            buttonTabs: buttonReadings,
            durationMs: elapsed(),
            log: log.join("\n"),
            tablature,
        };
    }
    catch (cause) {
        log.push(describeError(cause));
        const error = classifyFailure(cause, options.signal);
        if (error === "not_music" && hasTabs(tablature)) {
            log.push("Every system on the page is tablature");
            return tablatureOnlyResult(engine.backend, tablature, log.join("\n"), elapsed());
        }
        return failedResult(engine.backend, classifyFailure(cause, options.signal), log.join("\n"), Math.round(performance.now() - started));
    }
}
/**
 * The chord strips alone, above staves the caller already has (the server's,
 * or an earlier page result's): `musicXml` is empty and `staves` are the ones
 * given. Never throws.
 */
export async function recognizeTexts(page, staves, engine, options = {}) {
    const started = performance.now();
    const log = [];
    try {
        const { texts } = await readPageText(engine, { page, staves }, log, options);
        log.push(`Read ${texts.length} texts above ${staves.length} staves`);
        return {
            backend: engine.backend,
            buttonTabs: [],
            crop: WHOLE_PAGE,
            durationMs: Math.round(performance.now() - started),
            engine: "browser",
            error: "",
            log: log.join("\n"),
            musicXml: "",
            noteColumns: [],
            ok: true,
            staves: [...staves],
            tablature: [],
            texts,
        };
    }
    catch (cause) {
        log.push(describeError(cause));
        return failedResult(engine.backend, classifyFailure(cause, options.signal), log.join("\n"), Math.round(performance.now() - started));
    }
}
