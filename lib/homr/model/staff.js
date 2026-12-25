/**
 * Port of the staff half of homr's model.py: StaffPoint, Staff, MultiStaff,
 * with their methods as free functions. extend_to_x_range has no caller in
 * 0.7.0's inference path and is not ported.
 *
 * homr computes several fields in constructors from other fields
 * (Staff.min_x from the grid, average_unit_size as a median). They are
 * kept as stored fields, filled by the factories below and never written
 * afterwards, because they are read in the hot loops of note and brace
 * detection and a median is not something to recompute per read. The
 * factories are the single writer; the golden decoder recomputes each one
 * and asserts it matches what Python stored, which is also the test that
 * the port's median and mean are numpy's.
 *
 * Coordinate space. A staff exists in two spaces during one page: page
 * pixels for detection, and the 1280 x 256 encoder canvas after phase 6's
 * dewarp (canvas-<n>-staff.json). The two are structurally identical, so
 * `space` is the field that tells them apart and lets a stage signature
 * refuse the wrong one.
 */
import { centerOf, createAxisBox, pointListFromPairs, sameRect, } from "../geometry/boxes.js";
import { argmin, mean, median, roundHalfEven, truncToInt, } from "../image/numeric.js";
import { LINES_PER_STAFF, MAX_LEDGER_LINES, STAFF_POSITION_TOLERANCE, } from "./constants.js";
import { DetectionError } from "./pipeline.js";
import { transformSymbol } from "./symbols.js";
/** A staff or multi-staff that cannot exist. Named for what it is about, as PlaneError, GoldenError and VocabularyError are; phase 2's src/models/ owns the separate ModelError. */
export class StaffError extends Error {
}
export const COORDINATE_SPACES = { canvas: "canvas", page: "page" };
/** StaffPoint(x, y, angle): throws unless y.length is 5 or 10; computes averageUnitSize. */
export function createStaffPoint(x, y, angle) {
    if (y.length !== LINES_PER_STAFF && y.length !== 2 * LINES_PER_STAFF) {
        throw new StaffError(`a staff point needs 5 or 10 line ordinates, got ${y.length}`);
    }
    const diffs = [];
    for (let i = 1; i < y.length; i += 1) {
        diffs.push((y[i] ?? 0) - (y[i - 1] ?? 0));
    }
    return {
        angle,
        averageUnitSize: mean(diffs),
        x,
        y: [...y],
    };
}
export function lineCount(point) {
    return point.y.length === LINES_PER_STAFF ? 5 : 10;
}
/** `point.y[-1]`. */
export function lastLineY(point) {
    return point.y.at(-1) ?? point.y[4];
}
/**
 * Staff(grid), plus the fields homr sets after construction. Throws a
 * StaffError on an empty grid, so a caller standing where Python's
 * Staff([]) raises IndexError checks first and throws its DetectionError.
 * Defaults to page space.
 */
export function createStaff(grid, options = {}) {
    const [first, ...rest] = grid;
    if (first === undefined) {
        throw new StaffError("a staff needs at least one grid point");
    }
    const last = rest.at(-1) ?? first;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const point of grid) {
        minY = Math.min(minY, ...point.y);
        maxY = Math.max(maxY, ...point.y);
    }
    return {
        averageUnitSize: median(grid.map((p) => p.averageUnitSize)),
        grid: [first, ...rest],
        isGrandstaff: options.isGrandstaff ?? false,
        maxX: last.x,
        maxY,
        minX: first.x,
        minY,
        space: options.space ?? "page",
        symbols: options.symbols ?? [],
    };
}
/**
 * homr's Staff._y_tolerance, MAX_LEDGER_LINES * averageUnitSize. A
 * constant times a stored field, so it is derived on demand rather than
 * stored; the golden decoder checks the stored Python value against it.
 */
export function yTolerance(staff) {
    return MAX_LEDGER_LINES * staff.averageUnitSize;
}
export function createMultiStaff(staffs, connections = []) {
    const sorted = [...staffs].sort((a, b) => a.minY - b.minY);
    const [first, ...rest] = sorted;
    if (first === undefined) {
        throw new StaffError("a multi staff needs at least one staff");
    }
    return { connections, staffs: [first, ...rest] };
}
/**
 * Staff.get_at: the grid point nearest `x`, or null when even that one is
 * more than STAFF_POSITION_TOLERANCE away.
 *
 * The first minimum in grid order wins, and the grid is neither sorted nor
 * free of duplicate x values, so this is a scan with a strict `<` and must
 * never become a binary search.
 */
export function staffPointAt(staff, x) {
    let [closest] = staff.grid;
    let distance = Math.abs(closest.x - x);
    for (const point of staff.grid) {
        const candidate = Math.abs(point.x - x);
        if (candidate < distance) {
            closest = point;
            distance = candidate;
        }
    }
    return distance > STAFF_POSITION_TOLERANCE ? null : closest;
}
/** What Staff.y_distance_to answers where the staff has no point near x: "something large to mimic infinity". */
const NO_STAFF_AT_X = 1e10;
/** Staff.y_distance_to: the distance from `point` to the nearest line of the staff at its x. */
export function yDistanceTo(staff, point) {
    const staffPoint = staffPointAt(staff, point.x);
    if (staffPoint === null) {
        return NO_STAFF_AT_X;
    }
    return Math.min(...staffPoint.y.map((y) => Math.abs(y - point.y)));
}
/** Staff.is_on_staff_zone: within the ledger-line tolerance of the outer lines, both ends inclusive. */
export function isOnStaffZone(staff, item) {
    const center = centerOf(item);
    const point = staffPointAt(staff, center.x);
    if (point === null) {
        return false;
    }
    const tolerance = yTolerance(staff);
    return !(center.y > lastLineY(point) + tolerance || center.y < point.y[0] - tolerance);
}
/**
 * StaffPoint.find_position_in_unit_sizes:
 * `2 * (len(y) - idx) + round(2 * distance / unit) - 1`, from the first
 * nearest line and with Python's round, so a centre midway between a line
 * and a space goes to the even side.
 */
export function findPositionInUnitSizes(point, box) {
    const centerY = centerOf(box).y;
    const nearest = argmin(point.y.map((y) => Math.abs(y - centerY)));
    const distance = (point.y[nearest] ?? Number.NaN) - centerY;
    return (2 * (point.y.length - nearest) +
        roundHalfEven((2 * distance) / point.averageUnitSize) -
        1);
}
/** The debug id homr gives the box of a staff point. */
const STAFF_POINT_BOX_DEBUG_ID = -2;
/**
 * StaffPoint.to_bounding_box: a zero-width box at `int(x)` from `int(y[0])`
 * to `int(y[-1])`, with an empty contour.
 */
export function staffPointToAxisBox(point) {
    const x = truncToInt(point.x);
    return createAxisBox(x, truncToInt(point.y[0]), x, truncToInt(lastLineY(point)), pointListFromPairs([]), STAFF_POINT_BOX_DEBUG_ID);
}
/** How far apart in x StaffPoint.merge lets two points be. */
const MERGE_X_TOLERANCE = 1e-3;
/**
 * StaffPoint.merge: the lines of both at the first point's x, sorted, and the
 * mean of the two angles. Throws a StaffError where Python raises ValueError.
 */
export function mergeStaffPoints(a, b) {
    if (Math.abs(a.x - b.x) > MERGE_X_TOLERANCE) {
        throw new StaffError(`cannot merge staff points at different positions: x ${a.x} and ${b.x}`);
    }
    return createStaffPoint(a.x, [...a.y, ...b.y].sort((first, second) => first - second), (a.angle + b.angle) / 2);
}
/** `{int(round(p.x)): p for p in grid}`: a later point at the same key replaces the earlier one. */
function pointsByRoundedX(staff) {
    const points = new Map();
    for (const point of staff.grid) {
        points.set(truncToInt(roundHalfEven(point.x)), point);
    }
    return points;
}
/**
 * Staff.merge: the grand staff of two staffs, over the x positions both
 * have, ascending, with the symbols of `self` before those of `other`.
 *
 * Throws DetectionError `staff-without-points` when the two share no x,
 * where Python's Staff([]) raises IndexError.
 */
export function mergeStaffs(self, other) {
    const others = pointsByRoundedX(other);
    const shared = [];
    for (const [key, point] of pointsByRoundedX(self)) {
        const match = others.get(key);
        if (match !== undefined) {
            shared.push([key, point, match]);
        }
    }
    if (shared.length === 0) {
        throw new DetectionError("staff-without-points");
    }
    shared.sort(([first], [second]) => first - second);
    return createStaff(shared.map(([, point, match]) => mergeStaffPoints(point, match)), {
        isGrandstaff: true,
        space: self.space,
        symbols: [...self.symbols, ...other.symbols],
    });
}
/**
 * The same staff carrying `symbols`, in place of homr's add_symbol. Not
 * createStaff: nothing derived changes.
 */
export function withSymbols(staff, symbols) {
    return { ...staff, symbols };
}
/**
 * MultiStaff.merge: staffs deduplicated by identity (Staff has no __eq__),
 * connections by the value of their rect, first seen first, then the staffs
 * sorted by minY.
 */
export function mergeMultiStaffs(self, other) {
    const staffs = [];
    for (const staff of [...self.staffs, ...other.staffs]) {
        if (!staffs.includes(staff)) {
            staffs.push(staff);
        }
    }
    const connections = [];
    for (const connection of [...self.connections, ...other.connections]) {
        if (!connections.some((kept) => sameRect(kept.rect, connection.rect))) {
            connections.push(connection);
        }
    }
    return createMultiStaff(staffs, connections);
}
/**
 * Staff.transform_coordinates: every line ordinate and every symbol centre
 * mapped through `map`. A point's x becomes the mean of its mapped x values,
 * as StaffPoint.transform_coordinates does, and the unit sizes are
 * recomputed by the factories.
 */
export function transformStaffCoordinates(staff, map, space) {
    const grid = staff.grid.map((point) => {
        const mapped = point.y.map((y) => map({ x: point.x, y }));
        return createStaffPoint(mean(mapped.map((p) => p.x)), mapped.map((p) => p.y), point.angle);
    });
    return createStaff(grid, {
        isGrandstaff: staff.isGrandstaff,
        space,
        symbols: staff.symbols.map((symbol) => transformSymbol(symbol, map)),
    });
}
