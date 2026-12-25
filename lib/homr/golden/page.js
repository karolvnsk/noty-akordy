/**
 * One golden fixture behind one object. `page.staffs()` replaces composing
 * a filename, reading a file, JSON.parse and a decoder call, so the
 * dumper's naming lives in exactly one place. The reader is injected: the
 * vitest helper passes node:fs and pngjs, a browser bench page passes fetch
 * and a canvas, and the library itself depends on neither.
 *
 * Golden data is the *input* of every stage test from phase 4 on (each
 * stage consumes the Python output of the stage before it), which is why
 * this lives in src/ and not in test/.
 */
import { NOISE_GRID_DIVISIONS } from "../geometry/noise-filter.js";
import { floorDiv } from "../image/numeric.js";
import { colorImageFromRgba, planeFromBytes, } from "../image/plane.js";
import { ENCODER_CANVAS, MASK_CLASSES, } from "../model/pipeline.js";
import { createStaff } from "../model/staff.js";
import { decodeBarLines, decodeBraces, decodeDewarp, decodeEllipses, decodeMultiStaffs, decodeNoise, decodeNoteheadSplits, decodeNoteheadsWithStems, decodeNotes, decodeRawStaffs, decodeRotatedBoxes, decodeStaff, decodeStaffAnchors, decodeStaffPositions, decodeStaffs, decodeTokens, decodeVoices, GoldenError, } from "./decode.js";
export const GOLDEN_BOX_FILES = {
    barLines: "boxes-bar_lines.json",
    braceDot: "boxes-brace_dot.json",
    clefsKeys: "boxes-clefs_keys.json",
    staffFragments: "boxes-staff_fragments.json",
    staffFragmentsBroken: "boxes-staff_fragments-broken.json",
    stemsRest: "boxes-stems_rest.json",
};
const CANVAS_FILE = /^canvas-\d+\.png$/;
function memo(compute) {
    let value;
    return () => {
        if (value === undefined) {
            value = { v: compute() };
        }
        return value.v;
    };
}
function memoBy(compute) {
    const cache = new Map();
    return (key) => {
        const hit = cache.get(key);
        if (hit !== undefined) {
            return hit;
        }
        const value = compute(key);
        cache.set(key, value);
        return value;
    };
}
function isMeta(value) {
    if (typeof value !== "object" || value === null) {
        return false;
    }
    const v = value;
    return (typeof v.fixture === "string" &&
        typeof v.imageSha256 === "string" &&
        typeof v.homrVersion === "string" &&
        Array.isArray(v.stages) &&
        typeof v.models === "object");
}
export function createGoldenPage(reader) {
    const json = (name) => JSON.parse(reader.text(name));
    /** Channel 0 is the pixel: an 8-bit grayscale PNG decodes to R = G = B. */
    const gray = (name) => {
        const png = reader.png(name);
        const data = new Uint8Array(png.width * png.height);
        for (let i = 0; i < data.length; i += 1) {
            data[i] = png.rgba[i * 4] ?? 0;
        }
        return planeFromBytes("gray", png.width, png.height, data);
    };
    const color = (name) => {
        const png = reader.png(name);
        return colorImageFromRgba(png.width, png.height, png.rgba);
    };
    /**
     * Keyed on the filename rather than on the class, because the raw and the
     * filtered mask of one class are two different files and a key that cannot
     * tell them apart is how `mask(name, true)` used to return the raw mask.
     */
    const maskOf = memoBy((file) => {
        const png = reader.png(file);
        const data = new Uint8Array(png.width * png.height);
        for (let i = 0; i < data.length; i += 1) {
            data[i] = (png.rgba[i * 4] ?? 0) > 0 ? 1 : 0;
        }
        return planeFromBytes("mask", png.width, png.height, data);
    });
    const meta = memo(() => {
        const value = json("meta.json");
        if (!isMeta(value)) {
            throw new GoldenError("meta.json", "not a golden meta file");
        }
        return value;
    });
    const staffCount = memo(() => meta().stages.filter((name) => CANVAS_FILE.test(name)).length);
    const boxes = memoBy((kind) => decodeRotatedBoxes(json(GOLDEN_BOX_FILES[kind]), GOLDEN_BOX_FILES[kind]));
    const staffs = memo(() => decodeStaffs(json("staffs.json"), "staffs.json"));
    const notes = memo(() => decodeNotes(json("notes.json"), "notes.json"));
    const noteheadsWithStems = memo(() => decodeNoteheadsWithStems(json("noteheads-with-stems.json"), "noteheads-with-stems.json"));
    const staffAnchors = memo(() => decodeStaffAnchors(json("staff-anchors.json"), boxes("staffFragmentsBroken"), "staff-anchors.json"));
    const rawStaffs = memo(() => {
        const raw = decodeRawStaffs(json("raw-staffs.json"), boxes("staffFragmentsBroken"), staffAnchors().kept, "raw-staffs.json");
        if (raw.resampledFrom.length !== staffs().length) {
            throw new GoldenError("raw-staffs.json.resampledFrom", `${raw.resampledFrom.length} entries for the ${staffs().length} staffs of staffs.json`);
        }
        return raw;
    });
    const braces = memo(() => {
        const decoded = decodeBraces(json("braces.json"), "braces.json");
        if (decoded.notesPerStaff.length !== staffs().length) {
            throw new GoldenError("braces.json.notesPerStaff", `${decoded.notesPerStaff.length} counts for the ${staffs().length} staffs of staffs.json`);
        }
        const dealt = decoded.notesPerStaff.reduce((n, count) => n + count, 0);
        if (dealt !== notes().length) {
            throw new GoldenError("braces.json.notesPerStaff", `${dealt} notes dealt out, notes.json has ${notes().length}`);
        }
        const braceDotCount = boxes("braceDot").length;
        const beyond = decoded.tall.find((index) => index >= braceDotCount);
        if (beyond !== undefined) {
            throw new GoldenError("braces.json.tall", `index ${beyond} is outside boxes-brace_dot.json (${braceDotCount} entries)`);
        }
        return decoded;
    });
    const noise = memo(() => {
        const decoded = decodeNoise(json("noise.json"), "noise.json");
        const staff = maskOf("mask-denoised-staff.png");
        const tile = {
            height: floorDiv(staff.height, NOISE_GRID_DIVISIONS),
            width: floorDiv(staff.width, NOISE_GRID_DIVISIONS),
        };
        const rows = Math.ceil(staff.height / tile.height);
        const columns = Math.ceil(staff.width / tile.width);
        if (decoded.tile.height !== tile.height ||
            decoded.tile.width !== tile.width ||
            decoded.grid.length !== rows ||
            decoded.grid[0]?.length !== columns) {
            throw new GoldenError("noise.json", `a ${staff.width}x${staff.height} mask has ${columns}x${rows} tiles of ${tile.width}x${tile.height}`);
        }
        return decoded;
    });
    return {
        autocropped: memo(() => color("autocropped.png")),
        barLines: memo(() => decodeBarLines(json("barlines.json"), "barlines.json")),
        boxes,
        braceDotMask: () => maskOf("mask-brace_dot.png"),
        braces,
        canvas: memoBy((index) => {
            const image = gray(`canvas-${index}.png`);
            if (image.width !== ENCODER_CANVAS.width ||
                image.height !== ENCODER_CANVAS.height) {
                throw new GoldenError(`canvas-${index}.png`, `expected ${ENCODER_CANVAS.width}x${ENCODER_CANVAS.height}, got ${image.width}x${image.height}`);
            }
            return image;
        }),
        canvasStaff: memoBy((index) => decodeStaff(json(`canvas-${index}-staff.json`), { space: "canvas" }, `canvas-${index}-staff.json`)),
        denoisedStaffMask: () => maskOf("mask-denoised-staff.png"),
        dewarp: memoBy((index) => decodeDewarp(json(`dewarp-${index}.json`), `dewarp-${index}.json`)),
        dewarpImage: (index, stage) => gray(`dewarp-${index}-${stage}.png`),
        mask: (name, filtered = false) => maskOf(`mask-${filtered ? "filtered-" : ""}${MASK_CLASSES[name].golden}.png`),
        meta,
        multiStaffs: memo(() => decodeMultiStaffs(json("multistaffs.json"), "multistaffs.json")),
        musicXml: memo(() => reader.text("page.musicxml")),
        noise,
        noiseMask: () => noise().outcome === "masked" ? maskOf("mask-noise.png") : null,
        noteheadSplits: memo(() => {
            const splits = decodeNoteheadSplits(json("notehead-splits.json"), "notehead-splits.json");
            for (const [i, split] of splits.entries()) {
                if (split.staff >= staffs().length ||
                    split.notehead >= noteheadsWithStems().length) {
                    throw new GoldenError(`notehead-splits.json[${i}]`, `staff ${split.staff} of ${staffs().length}, notehead ${split.notehead} of ${noteheadsWithStems().length}`);
                }
            }
            return splits;
        }),
        noteheads: memo(() => decodeEllipses(json("boxes-noteheads.json"), "boxes-noteheads.json")),
        noteheadsWithStems,
        notes,
        otherClefCandidates: memo(() => decodeRotatedBoxes(json("other-clefs.json"), "other-clefs.json")),
        preprocessed: memo(() => gray("preprocessed.png")),
        rawStaffs,
        resized: memo(() => color("resized.png")),
        staffAnchors,
        staffCount,
        staffPositions: memo(() => decodeStaffPositions(reader.text("staff-positions.txt"))),
        staffPositionsText: memo(() => reader.text("staff-positions.txt")),
        staffs,
        staffsWithNotes: () => {
            let next = 0;
            return staffs().map((staff, i) => {
                const count = braces().notesPerStaff[i] ?? 0;
                const symbols = notes().slice(next, next + count);
                next += count;
                return createStaff(staff.grid, {
                    isGrandstaff: staff.isGrandstaff,
                    space: staff.space,
                    symbols,
                });
            });
        },
        tokens: memoBy((index) => decodeTokens(json(`tokens-${index}.json`), `tokens-${index}.json`)),
        voices: memo(() => decodeVoices(json("voices.json"), "voices.json")),
    };
}
