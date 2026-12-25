/**
 * Port of the data half of homr's bounding_boxes.py, plus the pure arithmetic
 * that decides what a rotated rect means: the angle-convention ladder and
 * homr's own normalisation. Everything that needs opencv.js to fit or redraw a
 * shape is in src/cv/box*.ts, the grouping is in src/geometry/boxMerge.ts, and
 * the DebugDrawable hierarchy and every draw method are not ported.
 *
 * The shapes are plain readonly objects so they cross the Worker boundary
 * by structured clone and compare structurally in tests. homr's __eq__ and
 * __hash__ on AngledBoundingBox (tuple equality on the rect) become
 * sameRect and rectKey; the Python `in` and set membership that depend on
 * them are ported through those two.
 */
export class GeometryError extends Error {
}
/** Validates even length; no copy. The way opencv.js contour data enters. */
export function pointListFromInt32(data) {
    if (data.length % 2 !== 0) {
        throw new GeometryError(`a point list needs an even length, got ${data.length}`);
    }
    return data;
}
/** From `[[x, y], ...]` pairs, the golden JSON form; values are truncated to int32. */
export function pointListFromPairs(pairs) {
    const data = new Int32Array(pairs.length * 2);
    for (const [i, [x, y]] of pairs.entries()) {
        data[i * 2] = Math.trunc(x);
        data[i * 2 + 1] = Math.trunc(y);
    }
    return data;
}
export function pointCount(list) {
    return list.length / 2;
}
/** Throws on an index out of range rather than returning undefined. */
export function pointAt(list, index) {
    const x = list[index * 2];
    const y = list[index * 2 + 1];
    if (x === undefined || y === undefined) {
        throw new GeometryError(`point ${index} is outside a list of ${pointCount(list)}`);
    }
    return { x, y };
}
/** `np.concatenate(contours)`: what merged groups carry as their contour. */
export function concatPointLists(lists) {
    let length = 0;
    for (const list of lists) {
        length += list.length;
    }
    const out = new Int32Array(length);
    let offset = 0;
    for (const list of lists) {
        out.set(list, offset);
        offset += list.length;
    }
    return out;
}
/** The list-comprehension filters of staff_detection.break_wide_fragments. */
export function filterPoints(list, keep) {
    const kept = [];
    for (let i = 0; i < pointCount(list); i += 1) {
        const { x, y } = pointAt(list, i);
        if (keep(x, y, i)) {
            kept.push(x, y);
        }
    }
    return Int32Array.from(kept);
}
/** `sorted(contours, key=lambda c: c[0][0])`: stable, ascending x. */
export function sortPointsByX(list) {
    const indices = Array.from({ length: pointCount(list) }, (_, i) => i);
    indices.sort((a, b) => (list[a * 2] ?? 0) - (list[b * 2] ?? 0));
    const out = new Int32Array(list.length);
    for (const [slot, i] of indices.entries()) {
        out[slot * 2] = list[i * 2] ?? 0;
        out[slot * 2 + 1] = list[i * 2 + 1] ?? 0;
    }
    return out;
}
export function rawMinAreaRectOf(native) {
    return {
        angle: native.angle,
        cx: native.center.x,
        cy: native.center.y,
        h: native.size.height,
        w: native.size.width,
    };
}
export function rawFitEllipseRectOf(native) {
    return {
        angle: native.angle,
        cx: native.center.x,
        cy: native.center.y,
        h: native.size.height,
        w: native.size.width,
    };
}
/**
 * opencv.js's minAreaRect angle convention to opencv-python's: subtract 90 and
 * swap w with h, while the angle is at or above zero.
 *
 * homr's own normalisation absorbs the difference almost everywhere, because a
 * rectangle at -90 and one at +90 normalise alike. It does not absorb it at
 * exactly +-45, where homr's comparisons are strict, so +45 stays +45 while
 * -45 stays -45 with the dimensions the other way round: 86 of 717 golden
 * rotated-box entries disagreed before this conversion existed and none after.
 *
 * A loop and not an `if`, because an angle of exactly 90 needs two iterations:
 * the two swaps cancel and the result is -90 with the size unchanged, which is
 * what opencv-python reports for an axis-aligned rect. The loop is also why no
 * range check guards it -- an angle already in [-90, 0) passes through
 * untouched, so a pre-4.5.1 build would still be handled correctly and a check
 * would only refuse it.
 */
export function toLegacyAngleConvention(raw) {
    let { angle, h, w } = raw;
    while (angle >= 0) {
        angle -= 90;
        [w, h] = [h, w];
    }
    return { angle, cx: raw.cx, cy: raw.cy, h, w };
}
/**
 * A relabel, not a computation: fitEllipse's angle never changed across the
 * 4.5.1 split. It is a function rather than a cast at the call site so that a
 * future measurement saying otherwise has one body to change.
 */
export function legacyFromFitEllipse(raw) {
    const { angle, cx, cy, h, w } = raw;
    return { angle, cx, cy, h, w };
}
/**
 * For numbers that were already in opencv-python's convention when they were
 * written down: the hand-authored rects in the tests. Not a third producer of
 * measured values -- everything fitted here comes through
 * toLegacyAngleConvention or legacyFromFitEllipse.
 */
export function legacyConventionRectOf(params) {
    return params;
}
export function normalizeRotatedRect(raw) {
    const { cx, cy, w, h } = raw;
    let { angle } = raw;
    let width = w;
    let height = h;
    if (angle > 135) {
        angle -= 180;
    }
    else if (angle < -135) {
        angle += 180;
    }
    else if (angle > 45) {
        angle -= 90;
        width = h;
        height = w;
    }
    else if (angle < -45) {
        angle += 90;
        width = h;
        height = w;
    }
    return { angle, cx, cy, h: height, w: width };
}
/** The golden decoder's entry: accepts a triple homr already normalised, refusing one it did not. */
export function assertNormalizedRect(rect) {
    if (!(rect.angle >= -45 && rect.angle <= 45)) {
        throw new GeometryError(`angle ${rect.angle} is outside homr's normalised range [-45, 45]`);
    }
    return rect;
}
/**
 * homr's _has_box_valid_size. Applied to the raw fit before the convention
 * conversion, as Python does; the conversion only swaps the dimensions, so the
 * answer is the same either side of it.
 */
export function hasValidRectSize(rect) {
    return (!(Number.isNaN(rect.w) || Number.isNaN(rect.h)) && rect.w > 0 && rect.h > 0);
}
export function cornersOf(rect) {
    const halfW = rect.w / 2;
    const halfH = rect.h / 2;
    return {
        bottomLeft: { x: rect.cx - halfW, y: rect.cy + halfH },
        bottomRight: { x: rect.cx + halfW, y: rect.cy + halfH },
        topLeft: { x: rect.cx - halfW, y: rect.cy - halfH },
        topRight: { x: rect.cx + halfW, y: rect.cy - halfH },
    };
}
/** homr's AngledBoundingBox.__eq__: the rect triples are equal, component for component. */
export function sameRect(a, b) {
    return (a.cx === b.cx &&
        a.cy === b.cy &&
        a.w === b.w &&
        a.h === b.h &&
        a.angle === b.angle);
}
/**
 * Stands in for __hash__ where Python uses a set or `in` on boxes
 * (used_stems, StaffLineSegment's frozenset, MultiStaff.merge). A string
 * of the five components; equal rects give equal keys and nothing else does.
 */
export function rectKey(rect) {
    return `${rect.cx},${rect.cy},${rect.w},${rect.h},${rect.angle}`;
}
// Boxes
export const BOX_KINDS = {
    axis: "axis",
    ellipse: "ellipse",
    rotated: "rotated",
};
/** Assembles a rotated box from parts homr already computed (the golden decoder, and phase 4 after boxPoints). */
export function rotatedBoxFromParts(rect, polygon, contour, debugId) {
    return { contour, debugId, kind: "rotated", polygon, rect };
}
/** Assembles an ellipse from parts homr already computed (the golden decoder, and phase 4 after ellipse2Poly). */
export function ellipseFromParts(rect, polygon, contour, debugId) {
    return { contour, debugId, kind: "ellipse", polygon, rect };
}
export function createAxisBox(x1, y1, x2, y2, contour, debugId = 0) {
    return { contour, debugId, kind: "axis", x1, x2, y1, y2 };
}
/** The box's rect: stored for angled shapes, (centre, size, 0) for an AxisBox (homr's rotated_box). */
export function rotatedRectOf(box) {
    if (box.kind === "axis") {
        return {
            angle: 0,
            cx: (box.x1 + box.x2) / 2,
            cy: (box.y1 + box.y2) / 2,
            h: box.y2 - box.y1,
            w: box.x2 - box.x1,
        };
    }
    return box.rect;
}
/** The outline for polygon tests: stored for angled shapes, the four corners for an AxisBox. */
export function polygonOf(box) {
    if (box.kind === "axis") {
        return Int32Array.from([
            box.x1,
            box.y1,
            box.x2,
            box.y1,
            box.x2,
            box.y2,
            box.x1,
            box.y2,
        ]);
    }
    return box.polygon;
}
/**
 * homr's _can_shapes_possibly_touch: the centres are no further apart than the
 * sum of the two longer sides.
 *
 * Not the circumscribing radius, so not a conservative bound either -- it can
 * reject a pair that does touch. It is what homr does, and the merge grouping
 * depends on the answer.
 *
 * Math.sqrt where Python writes `** 0.5`, which is libm's pow: for an exponent
 * of 0.5 both are the correctly rounded square root on every platform this runs
 * on, and JavaScript's `**` carries no such guarantee.
 */
export function canShapesPossiblyTouch(a, b) {
    const first = rotatedRectOf(a);
    const second = rotatedRectOf(b);
    const dx = first.cx - second.cx;
    const dy = first.cy - second.cy;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return !(distance >
        Math.max(first.w, first.h) + Math.max(second.w, second.h));
}
export function centerOf(box) {
    const rect = rotatedRectOf(box);
    return { x: rect.cx, y: rect.cy };
}
export function sizeOf(box) {
    const rect = rotatedRectOf(box);
    return { h: rect.h, w: rect.w };
}
/**
 * RotatedBoundingBox.to_bounding_box: the axis-aligned corners truncated to
 * int, contour and id carried over. Rotated boxes only -- BoundingEllipse does
 * not inherit this, the method is defined on RotatedBoundingBox and not on
 * AngledBoundingBox, so an Ellipse never reaches it in homr either.
 */
export function axisBoxOf(box) {
    const corners = cornersOf(box.rect);
    return createAxisBox(Math.trunc(corners.topLeft.x), Math.trunc(corners.topLeft.y), Math.trunc(corners.bottomRight.x), Math.trunc(corners.bottomRight.y), box.contour, box.debugId);
}
