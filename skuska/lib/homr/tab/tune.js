/**
 * From tab readings to a tune, through what processing a tab needs to know
 * first. By design, not as a fallback: a tab gives positions and an order,
 * and five facts turn them into music.
 *
 * To turn positions into pitches:
 *   1. instrument: its string count, a short string (a five-string banjo's
 *      fifth) and whether strings are doubled in courses;
 *   2. tuning: one pitch per string;
 *   3. capo: 0 when the page prints none, reported as assumed.
 * To turn the order into a tune:
 *   4. meter;
 *   5. note durations, from the stems and beams; a page without rhythm
 *      marks needs them from the musician.
 *
 * Each is read from the page (with its source and confidence), assumed (with
 * the default, only the capo), or missing (with what was read and the
 * candidates). `tabPrerequisites` says which; `resolveTab` builds the tune
 * only when none is missing, and otherwise answers the needs, so the app can
 * ask the musician for exactly those and call `resolveTab` again with the
 * answers, on the same readings: the page is never read twice.
 *
 * Pure: no image, no model.
 */
import { midiOfPitch, tuningCandidates, } from "./tuning.js";
// ---------------------------------------------------------------- values
export const NOTE_VALUES = [
    "whole",
    "half",
    "quarter",
    "eighth",
    "16th",
    "32nd",
];
export const TAB_INSTRUMENTS = {
    banjo5: {
        courses: 1,
        kind: "banjo5",
        shortStrings: [{ startFret: 5, string: 5 }],
        strings: 5,
    },
    guitar: { courses: 1, kind: "guitar", shortStrings: [], strings: 6 },
    mandolin: { courses: 2, kind: "mandolin", shortStrings: [], strings: 4 },
    tenorBanjo: {
        courses: 1,
        kind: "tenorBanjo",
        shortStrings: [],
        strings: 4,
    },
};
// ---------------------------------------------------------------- durations
/** Ticks in a whole note: down to a double-dotted 32nd. */
const WHOLE = 3840;
const VALUE_TICKS = {
    "16th": WHOLE / 16,
    "32nd": WHOLE / 32,
    eighth: WHOLE / 8,
    half: WHOLE / 2,
    quarter: WHOLE / 4,
    whole: WHOLE,
};
export const ticksOf = (d) => VALUE_TICKS[d.value] * (2 - 2 ** -d.dots);
const barTicks = (meter) => (WHOLE * meter.num) / meter.den;
const quarters = (ticks) => ticks / (WHOLE / 4);
/** Beams under a stem to a value: none a quarter, one an eighth, two a sixteenth, three a 32nd. */
const BEAMED = ["quarter", "eighth", "16th", "32nd"];
/** What a stem says, or undefined for no stem: a half note or longer, the bar decides. */
export function durationOfStem(stem) {
    if (stem.kind === "none") {
        return;
    }
    const value = BEAMED[stem.beams];
    return value === undefined
        ? undefined
        : { dots: Math.min(2, stem.dots), value };
}
const lengthOf = (d) => (d === "grace" ? 0 : ticksOf(d));
/** Whether a bar ends a part (its repeat end, or the tune's end) and completes the part's upbeat. */
const closesPart = (bar, last, known, upbeat, full) => (bar.repeatEnd || last) && upbeat !== undefined && known + upbeat === full;
/** The long value of `ticks`, when an unstemmed note can take it. */
const longOf = (ticks) => LONG.find((d) => ticksOf(d) === ticks);
/** Long values an unstemmed note may take, longest first. */
const LONG = [
    { dots: 0, value: "whole" },
    { dots: 1, value: "half" },
    { dots: 0, value: "half" },
];
/** The events and unread frets of each system cut at its barlines; bars holding neither are dropped. */
export function barsOf(systems) {
    const bars = [];
    for (const [system, reading] of systems.entries()) {
        const lines = [...reading.barlines].sort((a, b) => a.x - b.x);
        const edges = [undefined, ...lines, undefined];
        let first = true;
        for (let k = 0; k + 1 < edges.length; k += 1) {
            const left = edges[k];
            const right = edges[k + 1];
            const within = (x) => (left === undefined || x > left.x) &&
                (right === undefined || x < right.x);
            const events = reading.events.flatMap((event, index) => within(event.x) ? [index] : []);
            const unreadFrets = reading.unreadFrets ?? [];
            const unread = unreadFrets.flatMap((fret, index) => within(fret.x) ? [index] : []);
            if (events.length + unread.length === 0) {
                continue;
            }
            bars.push({
                events,
                repeatEnd: right?.repeatEnd ?? false,
                repeatStart: left?.repeatStart ?? false,
                system,
                systemBreakBefore: first && system > 0,
                unread,
                unreadTicks: unread.reduce((sum, at) => {
                    const held = unreadFrets[at]?.stem;
                    const value = held === undefined ? undefined : durationOfStem(held);
                    return sum + (value === undefined ? 0 : ticksOf(value));
                }, 0),
            });
            first = false;
        }
    }
    return bars;
}
/**
 * Each bar measured against the meter, and its unstemmed notes given what the
 * bar has left when that is one long value shared evenly. `read` holds the
 * stemmed values, undefined for no stem.
 */
function fitBars(bars, read, meter) {
    const durations = read.map((system) => system.map((d) => d ?? { dots: 0, value: "half" }));
    const full = barTicks(meter);
    const lengthOfBar = (bar) => bar.events.reduce((sum, e) => {
        const d = read[bar.system]?.[e];
        return sum + (d === undefined ? Number.NaN : lengthOf(d));
    }, bar.unreadTicks);
    const upbeatOf = (bar, count) => {
        const length = lengthOfBar(bar);
        return count > 1 && length > 0 && length <= full / 2 ? length : undefined;
    };
    let upbeat;
    const checks = bars.map((bar, index) => {
        const values = bar.events.map((e) => read[bar.system]?.[e]);
        const known = values.reduce((sum, d) => sum + (d ? lengthOf(d) : 0), bar.unreadTicks);
        const open = values.filter((d) => d === undefined).length;
        const long = open === 0 ? undefined : longOf((full - known) / open);
        for (const [k, e] of bar.events.entries()) {
            if (long !== undefined && values[k] === undefined) {
                durations[bar.system][e] = long;
            }
        }
        const opens = index === 0 || bar.repeatStart;
        upbeat = opens ? upbeatOf(bar, bars.length) : upbeat;
        const pickup = opens && upbeat !== undefined;
        const closing = !opens &&
            open === 0 &&
            closesPart(bar, index === bars.length - 1, known, upbeat, full);
        return {
            bar: index,
            expected: quarters(full),
            fits: open === 0 ? known === full || pickup || closing : long !== undefined,
            open,
            pickup,
            read: quarters(known + (long === undefined ? 0 : open * ticksOf(long))),
            system: bar.system,
            ...(bar.unread.length === 0 ? {} : { unreadFrets: bar.unread.length }),
        };
    });
    return { checks, durations };
}
// ---------------------------------------------------------------- deciding
const METERS = [
    { den: 4, num: 4 },
    { den: 4, num: 2 },
    { den: 4, num: 3 },
    { den: 8, num: 6 },
    { den: 2, num: 2 },
    { den: 8, num: 9 },
    { den: 8, num: 12 },
];
/** Stems found on less than this share of the events: the page has no rhythm marks. */
const MIN_STEMMED = 0.25;
const meterText = (m) => `${m.num}/${m.den}`;
/** Where the page's text was read: the PDF's text layer when the frets were, the recogniser otherwise. */
const textSource = (systems) => systems.some((s) => s.readFrom === "text_layer") ? "text_layer" : "page_text";
function instrumentOf(systems) {
    const lines = systems[0]?.lines ?? 5;
    const named = systems.find((s) => s.instrumentName !== undefined)
        ?.instrumentName;
    const byCount = Object.values(TAB_INSTRUMENTS).filter((i) => i.strings === lines);
    if (named !== undefined && TAB_INSTRUMENTS[named.kind].strings === lines) {
        return {
            confidence: named.confidence,
            evidence: `"${named.text}" over ${lines}-line tab`,
            source: textSource(systems),
            status: "read",
            value: TAB_INSTRUMENTS[named.kind],
        };
    }
    const tuning = systems.find((s) => s.tuning?.status === "read")?.tuning;
    if (lines === 5 && tuning?.status === "read") {
        const [top, , , fourth, fifth] = tuning.strings.map(midiOfPitch);
        if (fifth !== undefined &&
            fourth !== undefined &&
            top !== undefined &&
            fifth > fourth) {
            return {
                confidence: tuning.confidence,
                evidence: `5 lines and a tuning whose bottom line, ${tuning.strings[4]}, is above the line over it ("${tuning.text}"): a five-string banjo's short string`,
                source: textSource(systems),
                status: "read",
                value: TAB_INSTRUMENTS.banjo5,
            };
        }
    }
    return {
        candidates: byCount,
        confidence: named?.confidence ?? 0,
        evidence: named === undefined
            ? `${lines} lines and no instrument named on the page`
            : `"${named.text}" names a ${TAB_INSTRUMENTS[named.kind].strings}-string instrument over a ${lines}-line tab`,
        read: named?.text ?? null,
        status: "missing",
    };
}
function tuningEvidence(read, lines) {
    if (read === undefined) {
        return "no tuning printed";
    }
    return read.status === "unknown_name"
        ? `"${read.text}" names a tuning the reader does not know`
        : `"${read.text}" is a ${read.strings.length}-string tuning over a ${lines}-line tab`;
}
function tuningOfSystems(systems, instrument) {
    const lines = systems[0]?.lines ?? 5;
    const candidates = tuningCandidates(instrument?.kind ?? lines);
    const read = systems.map((s) => s.tuning).find((t) => t !== undefined);
    if (read?.status === "read") {
        return {
            confidence: read.confidence,
            evidence: `"${read.text}"${read.source === "named" ? ", a named tuning" : ""}`,
            source: textSource(systems),
            status: "read",
            value: read.strings,
        };
    }
    return {
        candidates,
        confidence: read?.confidence ?? 0,
        evidence: tuningEvidence(read, lines),
        read: read?.text ?? null,
        status: "missing",
    };
}
function capoOfSystems(systems) {
    const capo = systems.map((s) => s.capo).find((c) => c !== undefined);
    return capo === undefined
        ? { evidence: "no capo printed", status: "assumed", value: 0 }
        : {
            confidence: capo.confidence,
            evidence: `"${capo.text}"`,
            source: textSource(systems),
            status: "read",
            value: capo.fret,
        };
}
function meterOfSystems(systems, bars, read) {
    const printed = systems.find((s) => s.timeSignature !== undefined)?.timeSignature;
    if (printed !== undefined) {
        return {
            confidence: 1,
            evidence: `${printed.text} printed at the start of a system`,
            source: textSource(systems) === "text_layer" ? "text_layer" : "page_marks",
            status: "read",
            value: { den: printed.den, num: printed.num },
        };
    }
    const ranked = METERS.map((meter) => ({
        fit: fitBars(bars, read, meter).checks.filter((c) => c.fits).length,
        meter,
    })).sort((a, b) => b.fit - a.fit);
    return {
        candidates: ranked.map((r) => r.meter),
        confidence: 0,
        evidence: `no time signature printed; bars that fit: ${ranked
            .map((r) => `${meterText(r.meter)} ${r.fit}/${bars.length}`)
            .join(", ")}`,
        read: null,
        status: "missing",
    };
}
function durationsOf(systems, bars, read, meter, answered) {
    const events = systems.reduce((n, s) => n + s.events.length, 0);
    const stemmed = read.flat().filter((d) => d !== undefined).length;
    const offer = [
        { dots: 0, value: "eighth" },
        { dots: 0, value: "quarter" },
    ];
    if (!answered && stemmed < MIN_STEMMED * events) {
        const uniform = (d) => read.map((row) => row.map((e) => (e === "grace" ? e : d)));
        return {
            checks: [],
            prerequisite: {
                candidates: offer.map(uniform),
                confidence: 0,
                evidence: `stems under ${stemmed} of ${events} notes: the page draws no rhythm; the candidates give every note ${offer.map((d) => `an ${d.value}`).join(", or ")}`,
                read: null,
                status: "missing",
            },
        };
    }
    if (meter === undefined) {
        return {
            checks: [],
            prerequisite: {
                candidates: [],
                confidence: 0,
                evidence: "durations are checked against the meter, which is missing",
                read: `stems under ${stemmed} of ${events} notes`,
                status: "missing",
            },
        };
    }
    const { checks, durations } = fitBars(bars, read, meter);
    const fitting = checks.filter((c) => c.fits).length;
    const unfit = checks.filter((c) => !c.fits);
    const evidence = `${fitting} of ${checks.length} bars sum to ${meterText(meter)}`;
    return {
        checks,
        prerequisite: unfit.length === 0
            ? {
                confidence: 1,
                evidence,
                source: answered ? "musician" : "page_marks",
                status: "read",
                value: durations,
            }
            : {
                candidates: [durations],
                confidence: checks.length === 0 ? 0 : fitting / checks.length,
                evidence: `${evidence}; not: ${unfit
                    .map((c) => `bar ${c.bar + 1} (system ${c.system + 1}) holds ${c.read} of ${c.expected} quarters${unstemmed(c.open)}`)
                    .join(", ")}`,
                read: `stems under ${stemmed} of ${events} notes`,
                status: "missing",
            },
    };
}
/** The unstemmed notes a bar check counts, as words after its quarters. */
const unstemmed = (open) => {
    if (open === 0) {
        return "";
    }
    return open === 1
        ? " and a note with no stem"
        : ` and ${open} notes with no stem`;
};
const settled = (p) => p.status === "missing" ? undefined : p.value;
const answeredWith = (value) => ({
    confidence: 1,
    evidence: "the musician's answer",
    source: "musician",
    status: "read",
    value,
});
/** The stemmed values, with the musician's durations laid over them. */
function readDurations(systems, answer) {
    const read = systems.map((s) => s.events.map((e) => e.grace ? "grace" : durationOfStem(e.stem)));
    if (answer === undefined) {
        return read;
    }
    if ("uniform" in answer) {
        return read.map((system) => system.map((d) => (d === "grace" ? d : answer.uniform)));
    }
    for (const { duration, event, system } of answer.events) {
        const row = read[system];
        if (row !== undefined && event >= 0 && event < row.length) {
            row[event] = duration;
        }
    }
    return read;
}
/**
 * What the readings say about the five prerequisites, with the musician's
 * answers laid over them. An answer that does not fit the tab (a tuning for
 * another string count, an instrument with another, a capo off the neck) is
 * not taken: the prerequisite stays missing and its evidence says why.
 */
export function tabPrerequisites(systems, answers = {}) {
    const lines = systems[0]?.lines ?? 5;
    const instrument = answers.instrument !== undefined &&
        TAB_INSTRUMENTS[answers.instrument].strings === lines
        ? answeredWith(TAB_INSTRUMENTS[answers.instrument])
        : refused(instrumentOf(systems), answers.instrument, "instrument");
    const tuning = answers.tuning !== undefined &&
        answers.tuning.length === lines &&
        answers.tuning.every(isPitch)
        ? answeredWith(answers.tuning)
        : refused(tuningOfSystems(systems, settled(instrument)), answers.tuning, "tuning");
    const capo = answers.capo !== undefined &&
        Number.isInteger(answers.capo) &&
        answers.capo >= 0 &&
        answers.capo <= 12
        ? answeredWith(answers.capo)
        : capoOfSystems(systems);
    const bars = barsOf(systems);
    const read = readDurations(systems, answers.durations);
    const meter = answers.meter !== undefined && barTicks(answers.meter) > 0
        ? answeredWith(answers.meter)
        : meterOfSystems(systems, bars, read);
    const durations = durationsOf(systems, bars, read, settled(meter), answers.durations !== undefined);
    return {
        bars: durations.checks,
        capo,
        durations: durations.prerequisite,
        instrument,
        meter,
        tuning,
    };
}
const isPitch = (name) => {
    try {
        midiOfPitch(name);
        return true;
    }
    catch {
        return false;
    }
};
/** A prerequisite as read, its evidence noting an answer that was not taken. */
function refused(p, answer, field) {
    return answer === undefined || p.status !== "missing"
        ? p
        : {
            ...p,
            evidence: `${p.evidence}; the answer ${JSON.stringify(answer)} does not fit this ${field}`,
        };
}
const FIELDS = [
    "instrument",
    "tuning",
    "capo",
    "meter",
    "durations",
];
/** The prerequisites still missing, in the order to ask them: instrument first, durations last. */
export function needsOf(prerequisites) {
    return FIELDS.flatMap((field) => {
        const p = prerequisites[field];
        return p.status === "missing" ? [{ field, ...p }] : [];
    });
}
/**
 * The tune the readings make with the musician's answers, or the
 * prerequisites still missing. Call it with no answers first; ask for each
 * need; call it again with the answers on the same readings.
 */
export function resolveTab(systems, answers = {}) {
    const prerequisites = tabPrerequisites(systems, answers);
    const needs = needsOf(prerequisites);
    const [first, ...rest] = needs;
    if (first !== undefined) {
        return { needs: [first, ...rest], ok: false, prerequisites };
    }
    const { capo, durations, instrument, meter, tuning } = prerequisites;
    if (instrument.status === "missing" ||
        tuning.status === "missing" ||
        capo.status === "missing" ||
        meter.status === "missing" ||
        durations.status === "missing") {
        throw new Error("unreachable: a missing prerequisite with no need");
    }
    return {
        ok: true,
        prerequisites,
        tune: tuneOf(systems, {
            capo: capo.value,
            durations: durations.value,
            instrument: instrument.value,
            meter: meter.value,
            tuning: tuning.value,
        }),
    };
}
function tuneOf(systems, known) {
    const open = known.tuning.map(midiOfPitch);
    const techniques = new Map();
    const tiedTo = new Set();
    const tiedFrom = new Set();
    const key = (system, event, string) => `${system}:${event}:${string}`;
    for (const [system, reading] of systems.entries()) {
        for (const slur of reading.slurs) {
            if (slur.kind === "tie") {
                tiedFrom.add(key(system, slur.from, slur.string));
                tiedTo.add(key(system, slur.to, slur.string));
                continue;
            }
            const at = key(system, slur.from, slur.string);
            techniques.set(at, [...(techniques.get(at) ?? []), slur.kind]);
        }
    }
    const raw = barsOf(systems);
    const { checks } = fitBars(raw, known.durations.map((row) => [...row]), known.meter);
    const noteOf = (system, event) => (note) => ({
        fret: note.fret,
        midi: open[note.string - 1] + known.capo + note.fret,
        string: note.string,
        techniques: techniques.get(key(system, event, note.string)) ?? [],
        tieFromPrevious: tiedTo.has(key(system, event, note.string)),
        tieToNext: tiedFrom.has(key(system, event, note.string)),
    });
    const bars = raw.map((bar, index) => {
        const events = [];
        let graces = [];
        for (const event of bar.events) {
            const read = systems[bar.system].events[event]?.notes;
            if (read === undefined) {
                continue;
            }
            const [first, ...rest] = read.map(noteOf(bar.system, event));
            if (first === undefined) {
                continue;
            }
            const notes = [first, ...rest];
            const duration = known.durations[bar.system]?.[event];
            if (duration === "grace") {
                graces.push(notes);
                continue;
            }
            events.push({
                duration: duration ?? { dots: 0, value: "quarter" },
                event,
                graces,
                notes,
                system: bar.system,
            });
            graces = [];
        }
        const reading = systems[bar.system];
        const xOf = (event) => reading.events[event.event]?.x ?? 0;
        const unread = bar.unread.flatMap((k) => {
            const fret = reading.unreadFrets?.[k];
            const duration = fret === undefined ? undefined : durationOfStem(fret.stem);
            if (fret === undefined || duration === undefined) {
                return [];
            }
            return [
                {
                    before: events.filter((e) => xOf(e) < fret.x).length,
                    duration,
                    index: k,
                    ...(fret.string === undefined ? {} : { string: fret.string }),
                    system: bar.system,
                    ...(fret.text === undefined ? {} : { text: fret.text }),
                },
            ];
        });
        return {
            events,
            pickup: checks[index]?.pickup ?? false,
            repeatEnd: bar.repeatEnd,
            repeatStart: bar.repeatStart,
            systemBreakBefore: bar.systemBreakBefore,
            ...(unread.length === 0 ? {} : { unread }),
        };
    });
    return {
        bars,
        capo: known.capo,
        instrument: known.instrument,
        meter: known.meter,
        tuning: { midi: open, names: known.tuning },
    };
}
