/**
 * homr's EncodedSymbol: one musical symbol split across the six decoder
 * heads, plus the attention-derived coordinates. Two types share the
 * fields: DecodedSymbol, what the transformer emits, is closed over the
 * vocabularies; EncodedSymbol, what the post-processing and the MusicXML
 * writer handle, is open in three fields because homr rewrites them into
 * strings outside the tables ("newline" from parse_staffs, note_14 from
 * remove_tuplet, re-joined articulation and slur lists). A DecodedSymbol is
 * assignable to an EncodedSymbol; the reverse needs the guards below.
 */
import { isToken, NONOTE, } from "./vocabulary.js";
/** The rhythm parse_staffs appends between staffs of a voice; not in RHYTHM_TOKENS. */
export const NEWLINE = "newline";
const CONTROL_RHYTHMS = new Set(["BOS", "EOS", "PAD"]);
/**
 * EncodedSymbol(rhythm, ...) with homr's defaults: every other head
 * NONOTE and no coordinates.
 */
export function createEncodedSymbol(rhythm, fields = {}) {
    return {
        articulation: fields.articulation ?? NONOTE,
        coordinates: fields.coordinates ?? null,
        lift: fields.lift ?? NONOTE,
        pitch: fields.pitch ?? NONOTE,
        position: fields.position ?? NONOTE,
        rhythm,
        slur: fields.slur ?? NONOTE,
    };
}
/** EncodedSymbol.is_control_symbol: rhythm is BOS, EOS or PAD. */
export function isControlSymbol(symbol) {
    return CONTROL_RHYTHMS.has(symbol.rhythm);
}
/** vocabulary.has_rhythm_symbol_a_position: rhythm starts with note, rest or clef. */
export function hasPosition(rhythm) {
    return (rhythm.startsWith("note") ||
        rhythm.startsWith("rest") ||
        rhythm.startsWith("clef"));
}
/** True when every open field is still a table token; narrows to DecodedSymbol. */
export function isDecodedSymbol(symbol) {
    return (isToken("rhythm", symbol.rhythm) &&
        isToken("articulation", symbol.articulation) &&
        isToken("slur", symbol.slur));
}
/** EncodedSymbol.__eq__: the six heads equal, coordinates ignored. */
export function sameSymbol(a, b) {
    return (a.rhythm === b.rhythm &&
        a.pitch === b.pitch &&
        a.lift === b.lift &&
        a.articulation === b.articulation &&
        a.slur === b.slur &&
        a.position === b.position);
}
const TUPLET_RHYTHM = /^(note|rest)_(\d+)(.*)/;
/**
 * EncodedSymbol.remove_tuplet: a duration divisible by 3, 5 or 7 (tested in
 * that order) is scaled back to the plain value it subdivides.
 */
export function removeTuplet(symbol) {
    const match = symbol.rhythm.match(TUPLET_RHYTHM);
    if (!match) {
        return symbol;
    }
    const [, kind, digits, tail] = match;
    let duration = Number.parseInt(digits ?? "", 10);
    if (duration % 3 === 0) {
        duration = Math.floor(duration / 3) * 2;
    }
    else if (duration % 5 === 0) {
        duration = Math.floor(duration / 5) * 4;
    }
    else if (duration % 7 === 0) {
        duration = Math.floor(duration / 7) * 4;
    }
    else {
        return symbol;
    }
    return { ...symbol, rhythm: `${kind}_${duration}${tail}` };
}
/** EncodedSymbol.to_upper_position. */
export const toUpperPosition = (symbol) => symbol.position === "lower" ? { ...symbol, position: "upper" } : symbol;
