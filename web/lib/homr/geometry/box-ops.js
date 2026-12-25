/**
 * The five things homr's detection asks of OpenCV about a box, as an interface
 * the algorithms take instead of a `cv` handle.
 *
 * mergeOverlappingGroups already takes its overlap test as a predicate so the
 * grouping can be tested without opencv.js. Detection has the same reason many
 * times over, so the predicate becomes one object. src/cv/box-ops.ts holds the
 * only implementation that runs in production; a test of an ordering rule
 * passes a literal.
 */
/** is_overlapping_with_any. */
export function overlapsAny(ops, box, others) {
    for (const other of others) {
        if (ops.overlaps(box, other)) {
            return true;
        }
    }
    return false;
}
