/**
 * The fret numbers of line tablature, read off the tab systems the guard
 * found. homr never sees them: this is the guard's own connected-component
 * pass carried to the end. Every digit-sized mark sitting on a line is cut out
 * with its own ink only, read by RapidOCR's recogniser, and kept as a fret on
 * that line, a technique letter beside it, or an unread mark.
 *
 * Built for born-digital tabs. The prototype (.scratch/tab-sketch, 2026-10-08)
 * read every event of four vector pages right against a hand transcription or
 * the staff above; on a scan whose lines strike through the digits it read 3
 * of 21, so a scan's reading is not to be trusted (docs/design/tab-2-findings.md).
 */
import { withMatScope } from "../cv/opencv.js";
import { cropOf, grayOf, HAND_MARK, inkOf, inkWithoutLines, marksOf, penLevelOf, READ_MARK, readFret, } from "./detect.js";
import { fuseDigit, NOT_A_DIGIT, } from "./digits.js";
import { glyphsOf, onLines, textIn } from "./layer.js";
import { rhythmGeometry, } from "./rhythm.js";
export const TAB_SLUR_KINDS = [
    "tie",
    "hammer-on",
    "pull-off",
    "slide",
    "slur",
];
export const TAB_TECHNIQUES = [
    "Sl",
    "Po",
    "H",
    "R",
    "p",
    "h",
    "x",
    "Harm.",
];
/**
 * Recogniser text to technique, tried before a fret so "Po" is not a P stuck
 * to a 0. TablEdit's "Sl" and "Po" can reach the recogniser as their
 * capital alone: the second letter is a short mark, and joinWords adds it
 * back only when it stands close enough.
 */
const TECHNIQUE_READS = [
    // "arm." is x-height: the recogniser has read its crop as "ar"
    [/^har/i, "Harm."],
    [/^[Ss][lI1|]?$/, "Sl"],
    [/^P[oO0]?$/, "Po"],
    [/^H$/, "H"],
    [/^R$/, "R"],
    [/^p$/, "p"],
    [/^h$/, "h"],
    [/^[xX×]$/, "x"],
];
const techniqueOf = (text) => TECHNIQUE_READS.find(([pattern]) => pattern.test(text))?.[1];
export function readMark(text) {
    const trimmed = text.trim();
    const technique = techniqueOf(trimmed);
    if (technique !== undefined) {
        return { kind: "technique", technique };
    }
    const fret = readFret(trimmed);
    return fret === undefined
        ? { kind: "unread" }
        : { fret: fret.fret, kind: "fret", technique: techniqueOf(fret.letters) };
}
/** Frets closer than this, in line spacings, to an event's first fret belong to it, one per string. */
const CHORD_REACH = 0.45;
/** Frets left to right into columns: a fret joins the open column when it is within reach and its string is free. */
function columnsOf(frets, spacing) {
    const open = [];
    for (const fret of [...frets].sort((a, b) => a.centre - b.centre)) {
        const last = open.at(-1);
        if (last !== undefined &&
            fret.centre - last.centre < CHORD_REACH * spacing &&
            !last.frets.some((f) => f.note.string === fret.note.string)) {
            last.frets.push(fret);
        }
        else {
            open.push({ centre: fret.centre, frets: [fret] });
        }
    }
    for (const column of open) {
        column.frets.sort((a, b) => a.note.string - b.note.string);
    }
    return open;
}
const placedOf = (column, pageWidth) => ({
    notes: column.frets.map((f) => f.note),
    x: column.centre / pageWidth,
});
/** Frets left to right into events: a fret joins the open event when it is within reach and its string is free. */
export function eventsOf(frets, spacing, pageWidth) {
    return columnsOf(frets, spacing).map((column) => placedOf(column, pageWidth));
}
/** A short mark this close to a letter, in line spacings, continues its word ("H" + "arm" is "Harm"). */
const WORD_GAP = 0.35;
const LETTERS = /^[A-Za-z.]+$/;
/**
 * Tall letter marks with the short letter marks that follow them on their
 * line joined in: the lowercase tail of "Harm." or "Po" is x-height, so the
 * capital comes out as a tall mark and the rest as short ones.
 */
function joinWords(tall, short, spacing) {
    const rest = [...short].sort((a, b) => a.mark.x - b.mark.x);
    const joined = tall.map((word) => {
        if (!LETTERS.test(word.text)) {
            return word;
        }
        let { mark, text } = word;
        for (let k = 0; k < rest.length;) {
            const next = rest[k];
            const gap = next.mark.x - (mark.x + mark.w);
            if (next.mark.line === mark.line &&
                gap >= -mark.w / 2 &&
                gap < WORD_GAP * spacing &&
                LETTERS.test(next.text)) {
                const right = Math.max(mark.x + mark.w, next.mark.x + next.mark.w);
                const top = Math.min(mark.y, next.mark.y);
                const bottom = Math.max(mark.y + mark.h, next.mark.y + next.mark.h);
                mark = { ...mark, h: bottom - top, w: right - mark.x, y: top };
                text = `${text}${next.text}`;
                rest.splice(k, 1);
            }
            else {
                k += 1;
            }
        }
        return text === word.text ? word : { mark, text };
    });
    return { short: rest, tall: joined };
}
/**
 * A system's frets, annotations and unread count from its read marks. A
 * short mark (under 0.75 of the median height) counts only as a technique
 * letter: it is an x-height "x" or a piece of a pull-off arc, never a fret,
 * and an arc is not unread.
 */
function placementOf(tab, tallMarks, shortMarks, pageWidth) {
    const { short, tall } = joinWords(tallMarks, shortMarks, tab.group.spacing);
    const frets = [];
    const annotations = [];
    const loose = [];
    let unread = 0;
    const annotate = (mark, technique) => annotations.push({
        string: mark.line + 1,
        technique,
        x: (mark.x + mark.w / 2) / pageWidth,
    });
    for (const word of tall) {
        const { mark, text } = word;
        const reading = readMark(text);
        if (reading.kind === "unread") {
            unread += 1;
            loose.push(word);
            continue;
        }
        if (reading.technique !== undefined) {
            annotate(mark, reading.technique);
        }
        if (reading.kind === "technique") {
            loose.push(word);
        }
        if (reading.kind === "fret") {
            frets.push({
                box: mark,
                centre: mark.x + mark.w / 2,
                note: { fret: reading.fret, string: mark.line + 1 },
            });
        }
    }
    for (const word of short) {
        const reading = readMark(word.text);
        if (reading.kind === "technique") {
            annotate(word.mark, reading.technique);
        }
        else {
            loose.push(word);
        }
    }
    annotations.sort((a, b) => a.x - b.x || a.string - b.string);
    return { annotations, frets, loose, unread };
}
/** The slur letters the reader knows, as printed beside an arc: TablEdit's Po and Sl, Peghead Nation's capitals, LilyPond's lowercase. */
const SLUR_LETTERS = [
    [/^[Hh]$/, "hammer-on"],
    [/^(?:[Pp]|Po|PO)$/, "pull-off"],
    [/^(?:[Ss]|Sl|SL|S1|SI)$/, "slide"],
];
const slurLetterKind = (text) => SLUR_LETTERS.find(([pattern]) => pattern.test(text))?.[1];
/** What an arc means, from its letter or, without one the reader knows, from its two frets. */
export function slurKindOf(letter, fromFret, toFret) {
    const known = letter === undefined ? undefined : slurLetterKind(letter);
    if (known !== undefined) {
        return known;
    }
    return fromFret === toFret ? "tie" : "slur";
}
/** A time signature's number, with a repeat dot or a space the text may carry after it. */
const TIME_NUMBER = /^(\d{1,2})[.\s]*$/;
const DENOMINATORS = new Set([1, 2, 4, 8, 16, 32]);
/** Two recognised numbers as a time signature, or undefined when they are not one. */
export function timeSignatureOf(upper, lower) {
    const num = upper.trim().match(TIME_NUMBER)?.[1];
    const den = lower.trim().match(TIME_NUMBER)?.[1];
    if (num === undefined || den === undefined) {
        return;
    }
    const signature = { den: Number(den), num: Number(num) };
    return signature.num >= 1 &&
        signature.num <= 16 &&
        DENOMINATORS.has(signature.den)
        ? { ...signature, text: `${num}/${den}` }
        : undefined;
}
/**
 * Whether the mark's line runs into it from both sides: a number printed
 * without a knock-out. A knocked-out number keeps its own ink untouched,
 * since erasing a line through it also takes a digit's middle bar held on
 * one side only (the bar of a 3 or a 5).
 */
function struck(ink, width, tab, mark) {
    const line = tab.group.lines[mark.line];
    if (line === undefined) {
        return false;
    }
    const touches = (x) => {
        for (let y = line.y0; y <= line.y1; y += 1) {
            if (ink[y * width + x] === 1) {
                return true;
            }
        }
        return false;
    };
    return touches(mark.x - 1) && touches(mark.x + mark.w);
}
/**
 * Each tab's frets, techniques, unread marks and rhythm marks, in the tabs'
 * order. A system's digit-height marks go to `read` in one call, the batch
 * the prototype measured, its short marks in a second, and the letters by
 * its arcs with its time signature's digits in a third. `onSystem` is told
 * after each system. `classify`, the tab digit classifier, second-reads the
 * digit-height marks of a system read off the page's ink (fuseDigit); without
 * it RapidOCR's reads stand alone.
 */
export async function readTablature(cv, page, tabs, read, onSystem, layer = [], classify) {
    if (tabs.length === 0) {
        return [];
    }
    const ink = withMatScope((scope) => new Uint8Array(inkOf(cv, scope, page).data));
    const gray = grayOf(cv, page);
    const glyphs = glyphsOf(layer, page.width, page.height);
    const readings = [];
    for (const tab of tabs) {
        const printed = onLines(glyphs, tab.group);
        const fromLayer = printed.filter((g) => readFret(g.text) !== undefined).length >=
            LAYER_MIN_FRETS;
        const placement = fromLayer
            ? placementOf(tab, printed.map((g) => ({
                mark: { ...g.box, line: g.line },
                text: g.text,
            })), [], page.width)
            : // biome-ignore lint/performance/noAwaitInLoops: one recogniser session, one system at a time
                await placementByRecogniser(cv, page, ink, gray, tab, read, classify);
        const readBoxes = async (wanted) => {
            const inLayer = wanted.map((box) => fromLayer ? textIn(glyphs, box, LAYER_PAD * tab.group.spacing) : "");
            const unprinted = wanted.filter((_, k) => inLayer[k] === "");
            const recognised = unprinted.length === 0
                ? []
                : await read(unprinted.map((box) => cropOf(page, ink, { ...box, line: 0 }, tab.group.spacing)));
            return inLayer.map((text, k) => text === ""
                ? (recognised[inLayer.slice(0, k).filter((t) => t === "").length] ??
                    "")
                : text);
        };
        const geometryOf = (frets) => {
            const cols = columnsOf(frets, tab.group.spacing);
            return {
                columns: cols,
                geometry: rhythmGeometry(cv, ink, page.width, page.height, tab.group, cols.map(fretColumnOf)),
            };
        };
        const first = geometryOf(placement.frets);
        // A stem with its beam under no fret proves a note: the mark over it
        // that read as no fret is that note's fret when it reads as a digit at
        // all (stemFretOf). Read again with those frets in.
        const proven = first.geometry.strays.flatMap((stray) => {
            const over = markOver(stray, placement.loose, tab.group.spacing);
            const fret = over === undefined ? undefined : stemFretOf(over, tab.group.spacing);
            return over === undefined || fret === undefined
                ? []
                : [
                    {
                        over,
                        placed: {
                            box: over.mark,
                            centre: over.mark.x + over.mark.w / 2,
                            note: { fret, string: over.mark.line + 1 },
                        },
                    },
                ];
        });
        const loose = placement.loose.filter((mark) => !proven.some((p) => p.over === mark));
        const { columns, geometry } = proven.length === 0
            ? first
            : geometryOf([...placement.frets, ...proven.map((p) => p.placed)]);
        const boxes = [
            ...geometry.timeDigits.flat(),
            ...geometry.slurs.flatMap((slur) => slur.letters),
        ];
        const texts = (boxes.length === 0 ? [] : await readBoxes(boxes)).map((text) => text.trim());
        const timeOf = (said) => geometry.timeDigits
            .map((_, k) => timeSignatureOf(said[2 * k] ?? "", said[2 * k + 1] ?? ""))
            .find((t) => t !== undefined);
        const time = timeOf(texts) ??
            (fromLayer && geometry.timeDigits.length > 0
                ? timeOf(await read(geometry.timeDigits
                    .flat()
                    .map((box) => cropOf(page, ink, { ...box, line: 0 }, tab.group.spacing))))
                : undefined);
        let next = 2 * geometry.timeDigits.length;
        const slurs = geometry.slurs.map((slur) => {
            const letters = texts.slice(next, next + slur.letters.length);
            next += slur.letters.length;
            const letter = letters.find((text) => slurLetterKind(text) !== undefined);
            const fretOn = (k) => columns[k]?.frets.find((f) => f.note.string === slur.string)?.note
                .fret ?? 0;
            return {
                from: slur.from,
                kind: slurKindOf(letter, fretOn(slur.from), fretOn(slur.to)),
                ...(letter === undefined ? {} : { letter }),
                string: slur.string,
                to: slur.to,
            };
        });
        // A stem under a dead note's "x" is that note's (Moon over Shanghai): it
        // is read, not unread, and is not reported here. Other letters stand
        // beside a fret, and a hand's 5 can read as an S.
        const lettered = (stray) => placement.annotations.some((a) => a.technique === "x" &&
            Math.abs(a.x * page.width - stray.x) <=
                UNREAD_REACH * tab.group.spacing &&
            (tab.group.lines[a.string - 1]?.y ?? Number.POSITIVE_INFINITY) <
                stray.top);
        const unreadFrets = geometry.strays
            .filter((stray) => !lettered(stray))
            .map((stray) => unreadFretOf(stray, loose, tab.group.spacing, page.width));
        readings.push({
            ...tab.system,
            annotations: placement.annotations,
            barlines: geometry.barlines.map(({ px: _px, ...bar }) => bar),
            events: columns.map((column, k) => ({
                ...placedOf(column, page.width),
                grace: isGrace(column, k, columns, slurs),
                stem: geometry.stems[k] ?? { kind: "none" },
            })),
            readFrom: fromLayer ? "text_layer" : "image",
            slurs,
            ...(time === undefined ? {} : { timeSignature: time }),
            unread: placement.unread,
            ...(unreadFrets.length === 0 ? {} : { unreadFrets }),
        });
        onSystem?.(readings.length, tabs.length);
    }
    return readings;
}
/** A mark standing over a stray stem's top within this many line spacings across names its string. */
const UNREAD_REACH = 0.5;
/**
 * A stray stem as a note whose fret was not read, with the string and text of
 * the lowest mark over it that read as no fret, if any.
 */
function unreadFretOf(stray, loose, spacing, pageWidth) {
    const over = markOver(stray, loose, spacing);
    const text = over?.text.trim() ?? "";
    return {
        reason: "stem_without_fret",
        stem: stray.stem,
        ...(over === undefined ? {} : { string: over.mark.line + 1 }),
        ...(text === "" ? {} : { text }),
        x: stray.x / pageWidth,
    };
}
/** The lowest mark read as no fret standing over a stray stem's top, if any. */
function markOver(stray, loose, spacing) {
    return loose
        .filter(({ mark }) => Math.abs(mark.x + mark.w / 2 - stray.x) <= UNREAD_REACH * spacing &&
        mark.y + mark.h / 2 < stray.top)
        .sort((a, b) => b.mark.y - a.mark.y)[0];
}
/**
 * Over a stem that proves a note, the classifier is believed down to this
 * probability: a hand's 2 RapidOCR reads "Z" (0.91), a tick it reads "f"
 * (0.81). Without a stem under it a mark needs DIGIT_SURE.
 */
const STEM_DIGIT_SURE = 0.8;
/** A tick read as a 1 is at least this tall, in line spacings; a stroke's stub is shorter. */
const TICK_HEIGHT = 0.6;
/** A stroke's median row, in line spacings (the guard's strokeWidth). */
const TICK_WIDTH = 0.4;
/**
 * A tick is at most this wide for its height: Weeping Willow's lean 0.36 and
 * 0.47, a hand's 5, whose rows are single strokes too, 0.72.
 */
const TICK_LEAN = 0.6;
/**
 * The fret a mark that read as no fret names when a stray stem under it
 * proves a note: the classifier's digit when it is STEM_DIGIT_SURE, or 1 for
 * a single stroke at least TICK_HEIGHT tall and no wider than TICK_LEAN of
 * its height, a 1 drawn as a tick (the
 * recogniser reads it "1" on a mark too short for a fret, or "f"). A
 * technique letter stays a letter. Undefined when it names none.
 */
function stemFretOf(over, spacing) {
    if (readMark(over.text).kind === "technique") {
        return;
    }
    const { guess } = over;
    if (guess !== undefined &&
        guess.digit !== NOT_A_DIGIT &&
        guess.probability >= STEM_DIGIT_SURE) {
        return guess.digit;
    }
    const { h, w } = over.mark;
    return over.stroke === true &&
        h >= TICK_HEIGHT * spacing &&
        w <= TICK_LEAN * h
        ? 1
        : undefined;
}
/**
 * Whether a crop's ink is one stroke: every inked row a single run, the
 * median run no wider than TICK_WIDTH line spacings (a row along a line
 * comes out wider, where the pen and the line's blur meet).
 */
function isStroke(crop, spacing) {
    const widths = [];
    for (let y = 0; y < crop.height; y += 1) {
        let runs = 0;
        let width = 0;
        for (let x = 0; x < crop.width; x += 1) {
            const inked = (crop.data[(y * crop.width + x) * 3] ?? 255) < 128;
            const before = x > 0 && (crop.data[(y * crop.width + x - 1) * 3] ?? 255) < 128;
            runs += inked && !before ? 1 : 0;
            width += inked ? 1 : 0;
        }
        if (runs > 1) {
            return false;
        }
        if (runs === 1) {
            widths.push(width);
        }
    }
    widths.sort((a, b) => a - b);
    return (widths[Math.floor(widths.length / 2)] ?? 0) <= TICK_WIDTH * spacing;
}
/** Grace frets stand under this share of the system's median fret height. */
const GRACE_HEIGHT = 0.88;
/** Smaller than the system's frets, every one of them, and slurred into the next column. */
function isGrace(column, index, columns, slurs) {
    const heights = columns
        .flatMap((c) => c.frets.map((f) => f.box?.h ?? 0))
        .sort((a, b) => a - b);
    const median = heights[Math.floor(heights.length / 2)] ?? 0;
    return (column.frets.every((f) => f.box !== undefined && f.box.h < GRACE_HEIGHT * median) && slurs.some((slur) => slur.from === index && slur.to === index + 1));
}
/** A text layer speaks for a system when it holds at least this many frets on its lines. */
const LAYER_MIN_FRETS = 4;
/** A letter or digit box takes the layer's glyphs whose centre lies within this many line spacings of it. */
const LAYER_PAD = 0.2;
/** The frets and letters of a system read by the recogniser off the page's ink: the digit-height marks in one call, the short ones in a second. */
async function placementByRecogniser(cv, page, ink, gray, tab, read, classify) {
    // A fret over its lines may have a stroke turning along one; a knocked-out fret never does.
    const jogs = tab.knocksOut !== true;
    const below = penLevelOf(gray, page.width, tab.group);
    const pen = below === undefined ? undefined : { below, gray };
    const { marks, short } = marksOf(cv, ink, page.width, page.height, tab.group, tab.hand === true ? HAND_MARK : READ_MARK, jogs, pen);
    const lineless = inkWithoutLines(ink, page.width, page.height, tab.group, jogs, pen);
    const readAll = async (list, fuse) => {
        const crops = list.map((mark) => cropOf(page, struck(ink, page.width, tab, mark) ? lineless : ink, mark, tab.group.spacing));
        const texts = crops.length === 0 ? [] : await read(crops);
        const guesses = fuse === undefined || crops.length === 0 ? [] : await fuse(crops);
        return list.map((mark, k) => {
            const text = texts[k] ?? "";
            const guess = guesses[k];
            const crop = crops[k];
            return {
                mark,
                ...(guess === undefined ? {} : { guess }),
                ...(crop !== undefined && isStroke(crop, tab.group.spacing)
                    ? { stroke: true }
                    : {}),
                text: guess === undefined
                    ? text
                    : fuseDigit(text, readMark(text).kind !== "unread", guess),
            };
        });
    };
    // The classifier reads the digit-height marks only: a short mark is a
    // technique letter or a piece of a glyph far more often than a fret.
    const tall = await readAll(marks, classify);
    return placementOf(tab, tall, await readAll(short, undefined), page.width);
}
const fretColumnOf = (column) => ({
    bottom: Math.max(...column.frets.map((f) => (f.box === undefined ? 0 : f.box.y + f.box.h))),
    centre: column.centre,
    notes: column.frets.flatMap((f) => f.box === undefined ? [] : [{ box: f.box, string: f.note.string }]),
});
