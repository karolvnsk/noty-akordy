/**
 * The shapes that travel between phases: the segnet output, homr's
 * InputPredictions and main.py's PredictedSymbols, the detection result,
 * and the staff canvas the transformer reads. Each is a plain readonly
 * object; a stage that changes one member (filter_predictions,
 * make_lines_stronger, break_wide_fragments) builds a new object with the
 * rest shared.
 */
import { maskOfClass, PlaneError } from "../image/plane.js";
/**
 * The five masks homr keeps, by the segnet output channel that produces
 * each (inference_segnet.inference: `merged == 1` is stems_rests, and so
 * on; channel 0 is background and discarded) and by the name the golden
 * dumper gives its PNG. One table, so the argmax split, the golden loader
 * and the tests read the same mapping.
 */
export const MASK_CLASSES = {
    clefsKeys: { channel: 3, golden: "clefs_keys" },
    notehead: { channel: 2, golden: "notehead" },
    staff: { channel: 4, golden: "staff" },
    stemsRest: { channel: 1, golden: "stems_rest" },
    symbols: { channel: 5, golden: "symbols" },
};
/** The mask names in homr's InputPredictions field order, which is also the dumper's. */
export const MASK_CLASS_NAMES = [
    "staff",
    "symbols",
    "stemsRest",
    "notehead",
    "clefsKeys",
];
export const SEGNET_INPUT = {
    /** The gray page is fed as three identical channels (cv2.COLOR_GRAY2BGR). */
    channels: 3,
    classes: 6,
    /**
     * main.py passes step_size = window, so interior tiles do not overlap;
     * but the last row and column are pulled back inside the page, and
     * merge_patches averages the overlap before the class comparison. Phase
     * 3 reproduces that averaging; it must not overwrite.
     */
    step: 320,
    /** Square tile side the model was trained on (win_size). */
    window: 320,
};
/** Split a class map into the five masks with maskOfClass. */
export function createSegmentationResult(classes) {
    const masks = {
        clefsKeys: maskOfClass(classes, MASK_CLASSES.clefsKeys.channel),
        notehead: maskOfClass(classes, MASK_CLASSES.notehead.channel),
        staff: maskOfClass(classes, MASK_CLASSES.staff.channel),
        stemsRest: maskOfClass(classes, MASK_CLASSES.stemsRest.channel),
        symbols: maskOfClass(classes, MASK_CLASSES.symbols.channel),
    };
    return { classes, height: classes.height, masks, width: classes.width };
}
function assertSameSize(name, a, b) {
    if (a.width !== b.width || a.height !== b.height) {
        throw new PlaneError(`${name} is ${a.width}x${a.height}, expected ${b.width}x${b.height}`);
    }
}
export function createInputPredictions(original, preprocessed, masks) {
    assertSameSize("original", original, preprocessed);
    for (const name of MASK_CLASS_NAMES) {
        assertSameSize(`mask ${name}`, masks[name], preprocessed);
    }
    return { masks, original, preprocessed };
}
/**
 * Why a page yields no PageDetection. The first two are homr's own
 * exceptions with homr's messages, and are what a page that is not music
 * produces. The last two are where homr 0.7.0 crashes with an IndexError; the
 * port fails at the same place with a name.
 */
export const DETECTION_FAILURES = {
    "no-noteheads": "No noteheads found",
    "no-staffs": "No staffs found",
    "staff-without-points": "A staff has no position with all five lines",
    "zone-without-lines": "No staff line found in the column under a clef",
};
/**
 * The one error detection throws for a page it cannot read, whichever module
 * notices. Any other error out of detection is a defect, not an outcome.
 */
export class DetectionError extends Error {
    code;
    constructor(code) {
        super(DETECTION_FAILURES[code]);
        this.name = "DetectionError";
        this.code = code;
    }
}
/** The transformer's fixed input size (Config.max_height, max_width): canvas-<n>.png is 1280 x 256. */
export const ENCODER_CANVAS = { height: 256, width: 1280 };
export function createStaffCanvas(image, staff) {
    assertSameSize("staff canvas", image, ENCODER_CANVAS);
    if (staff.space !== "canvas") {
        throw new PlaneError(`a staff canvas needs a staff in canvas space, got ${staff.space}`);
    }
    return { image, staff };
}
