/**
 * The three constructors bounding_boxes.py exposes, and the filters that are
 * their only reason to exist.
 *
 * Order mirrors Python exactly: findContours, then per contour fit and filter,
 * then either return as-is or thicken, merge and refit. `skipMerging` returns
 * before the thickening too, which is why that is not a separate step.
 *
 * The two max-size predicates differ and are deliberately not shared.
 * create_rotated_bounding_boxes guards each dimension with `max_size[k] > 0`,
 * so a bound of zero or less disables that one dimension -- brace_dot's
 * `max_size=(100, -1)` is the only caller anywhere that uses it, and it is a
 * phase-5 call site, so the rule must not be trimmed as dead.
 * create_bounding_ellipses has no such guard at all, so the same `(100, -1)`
 * would reject every ellipse. Both reject when *either* dimension exceeds its
 * bound.
 */
import { mergeOverlappingGroups } from "../geometry/box-merge.js";
import { fitEllipseForGating, fitRotatedRect, fitRotatedRectUnchecked, refitEllipseFromGroup, refitRotatedBoxFromGroup, } from "./box-fitting.js";
import { OverlapTester } from "./box-overlap.js";
import { makeBoxThicker } from "./box-transforms.js";
import { findContoursOf } from "./mat-points.js";
import { withMatScope } from "./opencv.js";
const belowMinSize = (rect, min) => min !== undefined && (rect.w < min.w || rect.h < min.h);
const exceedsBoxMaxSize = (rect, max) => max !== undefined &&
    ((max.w > 0 && rect.w > max.w) || (max.h > 0 && rect.h > max.h));
const exceedsEllipseMaxSize = (rect, max) => max !== undefined && (rect.w > max.w || rect.h > max.h);
function mergedGroups(cv, scope, boxes) {
    const tester = new OverlapTester(cv, scope);
    return mergeOverlappingGroups(boxes, (a, b) => tester.overlaps(a, b));
}
export function createRotatedBoundingBoxes(cv, image, options = {}) {
    return withMatScope((scope) => {
        const boxes = [];
        for (const [index, contour] of findContoursOf(cv, scope, image).entries()) {
            const box = fitRotatedRect(cv, scope, contour, index);
            if (box === null ||
                belowMinSize(box.rect, options.minSize) ||
                exceedsBoxMaxSize(box.rect, options.maxSize)) {
                continue;
            }
            boxes.push(box);
        }
        if (options.skipMerging) {
            return boxes;
        }
        const thickness = options.thickenBoxes;
        const thickened = thickness === undefined
            ? boxes
            : boxes.map((box) => makeBoxThicker(cv, scope, box, thickness));
        return mergedGroups(cv, scope, thickened).map((group) => refitRotatedBoxFromGroup(cv, scope, group));
    });
}
/** create_rotated_bounding_box, singular, with no size check. */
export function createRotatedBoundingBox(cv, contour, debugId) {
    return withMatScope((scope) => fitRotatedRectUnchecked(cv, scope, contour, debugId));
}
export function createBoundingEllipses(cv, image, options = {}) {
    return withMatScope((scope) => {
        const ellipses = [];
        for (const [index, contour] of findContoursOf(cv, scope, image).entries()) {
            const ellipse = fitEllipseForGating(cv, scope, contour, index);
            if (ellipse === null ||
                belowMinSize(ellipse.rect, options.minSize) ||
                exceedsEllipseMaxSize(ellipse.rect, options.maxSize)) {
                continue;
            }
            ellipses.push(ellipse);
        }
        if (options.skipMerging) {
            return ellipses;
        }
        return mergedGroups(cv, scope, ellipses).map((group) => refitEllipseFromGroup(cv, scope, group));
    });
}
