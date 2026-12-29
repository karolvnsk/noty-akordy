/**
 * Port of the symbol half of homr's model.py (SymbolOnStaff and its five
 * subclasses) and of note_detection.NoteheadWithStem. A discriminated
 * union replaces the class hierarchy: Staff.get_notes / get_bar_lines /
 * get_clefs become one filter on `kind`, and the values clone across the
 * Worker boundary.
 *
 * Deliberately dropped from Note: has_dot, circle_of_fifth, beams, flags.
 * In homr 0.7.0 they are set to their defaults in the constructor and only
 * read by draw_onto_image and __str__ (checked with grep over the installed
 * package); the golden files carry them as constants and the decoder
 * asserts they still are, so the day upstream starts using one the test
 * says so. NoteHeadType is likewise unused outside its own __str__ and is
 * not ported.
 */
import { centerOf } from "../geometry/boxes.js";
export const STEM_DIRECTIONS = { down: "DOWN", up: "UP" };
export const SYMBOL_KINDS = {
    accidental: "accidental",
    barLine: "barLine",
    clef: "clef",
    note: "note",
    rest: "rest",
};
/** Note(box, position, stem, stem_direction): center = box centre. */
export function createNote(box, position, stem) {
    return { box, center: centerOf(box), kind: "note", position, stem };
}
export function createBarLine(box) {
    return { box, center: centerOf(box), kind: "barLine" };
}
export function createClef(box) {
    return { box, center: centerOf(box), kind: "clef" };
}
export function createRest(box) {
    return { box, center: centerOf(box), kind: "rest" };
}
export function createAccidental(box, position) {
    return { box, center: centerOf(box), kind: "accidental", position };
}
/**
 * SymbolOnStaff.transform_coordinates: a copy with `center` mapped and
 * everything else, the box included, shared with the original. Phase 6's
 * dewarp is the caller.
 */
export function transformSymbol(symbol, map) {
    return { ...symbol, center: map(symbol.center) };
}
/** Staff.get_notes, get_bar_lines, get_clefs, get_all_except_notes as one typed filter. */
export function symbolsOfKind(symbols, kind) {
    const out = [];
    for (const symbol of symbols) {
        if (symbol.kind === kind) {
            out.push(symbol);
        }
    }
    return out;
}
