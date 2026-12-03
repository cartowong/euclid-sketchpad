import { describe, expect, it } from "vitest";
import { computeAll, labelAnchor } from "../src/geometry";
import { fp, load, obj, point } from "./helpers";

const near = (a: [number, number] | undefined, x: number, y: number) => {
  expect(a).toBeDefined();
  expect(a![0]).toBeCloseTo(x, 9);
  expect(a![1]).toBeCloseTo(y, 9);
};

describe("construction rules", () => {
  it("midpoint and reflection across the infinite line of any linear", () => {
    const { computed } = load([
      fp(0, 0, 0), fp(1, 4, 2), obj(2, "Midpoint", [0, 1]),
      fp(3, 1, 0), fp(4, 2, 0), obj(5, "Segment", [3, 4]), fp(6, 7, 3), obj(7, "ReflectionPoint", [6, 5]),
    ]);
    near(point(computed[2]), 2, 1);
    near(point(computed[7]), 7, -3); // across y = 0, though the segment is short
  });

  it("reflection across a zero-length linear is undefined", () => {
    const { computed } = load([fp(0, 1, 1), fp(1, 1, 1), obj(2, "Line", [0, 1]), fp(3, 5, 5), obj(4, "ReflectionPoint", [3, 2])]);
    expect(computed[4].defined).toBe(false);
  });

  it("parallel and perpendicular lines through a point, from a ray", () => {
    const { computed } = load([
      fp(0, 0, 0), fp(1, 2, 1), obj(2, "Ray", [0, 1]), fp(3, 5, 5),
      obj(4, "ParallelLine", [3, 2]), obj(5, "PerpendicularLine", [3, 2]),
    ]);
    expect(computed[4]).toMatchObject({ kind: "linear", linearType: "line", x1: 5, y1: 5, x2: 7, y2: 6 });
    expect(computed[5]).toMatchObject({ kind: "linear", linearType: "line", x1: 5, y1: 5, x2: 4, y2: 7 });
  });

  it("parallel and perpendicular lines to a zero-length reference are undefined", () => {
    const { computed } = load([
      fp(0, 1, 1), obj(1, "Segment", [0, 0]), fp(2, 5, 5), obj(3, "ParallelLine", [2, 1]), obj(4, "PerpendicularLine", [2, 1]),
    ]);
    expect(computed[3].defined).toBe(false);
    expect(computed[4].defined).toBe(false);
  });

  it("circle radius is the centre to radius-point distance", () => {
    const { computed } = load([fp(0, 1, 1), fp(1, 4, 5), obj(2, "Circle", [0, 1])]);
    expect(computed[2]).toMatchObject({ kind: "circle", cx: 1, cy: 1, r: 5 });
  });

  it("angle is clockwise from the first arm to the third, in (0, 2pi]", () => {
    const { computed } = load([
      fp(0, 1, 0), fp(1, 0, 0), fp(2, 0, 1), obj(3, "Angle", [0, 1, 2]), obj(4, "Angle", [2, 1, 0]), obj(5, "Angle", [0, 1, 0]),
    ]);
    const sweep = (i: number) => (computed[i] as { sweep: number }).sweep;
    expect(computed[3]).toMatchObject({ kind: "angle", vx: 0, vy: 0, start: 0 });
    expect(sweep(3)).toBeCloseTo(1.5 * Math.PI, 12);
    expect(sweep(4)).toBeCloseTo(Math.PI / 2, 12);
    expect(sweep(5)).toBeCloseTo(2 * Math.PI, 12);
  });

  it("region is the polygon through its points, closing duplicate included", () => {
    const { computed } = load([fp(0, 0, 0), fp(1, 1, 0), fp(2, 0, 1), { id: 3, type: "Region", pointIds: [0, 1, 2, 0] }]);
    expect(computed[3]).toEqual({ defined: true, kind: "region", points: [[0, 0], [1, 0], [0, 1], [0, 0]] });
  });
});

describe("points on objects", () => {
  const base = [fp(0, 0, 0), fp(1, 10, 0), obj(2, "Line", [0, 1]), obj(3, "Ray", [0, 1]), obj(4, "Segment", [0, 1])];

  it("uses t without clamping on a line, and clamps on a ray and a segment", () => {
    const { computed } = load([
      ...base,
      obj(5, "FreePointOnLine", [2], { t: -0.5 }), obj(6, "FreePointOnRay", [3], { t: -0.5 }),
      obj(7, "FreePointOnSegment", [4], { t: 2 }), obj(8, "FreePointOnRay", [3], { t: 3 }),
    ]);
    near(point(computed[5]), -5, 0);
    near(point(computed[6]), 0, 0);
    near(point(computed[7]), 10, 0);
    near(point(computed[8]), 30, 0);
  });

  it("a point on a segment sits mid-way by default, and the parent may be any linear", () => {
    const { computed } = load([...base, obj(5, "FreePointOnSegment", [4]), obj(6, "FreePointOnLine", [4], { t: 2 })]);
    near(point(computed[5]), 5, 0);
    near(point(computed[6]), 20, 0);
  });

  it("a point on a circle uses theta in radians, y up", () => {
    const { computed } = load([fp(0, 1, 1), fp(1, 3, 1), obj(2, "Circle", [0, 1]), obj(3, "FreePointOnCircle", [2], { theta: Math.PI / 2 })]);
    near(point(computed[3]), 1, 3);
  });

  it("is undefined when its parent is undefined", () => {
    const { computed } = load([
      fp(0, 0, 0), fp(1, 1, 0), obj(2, "Line", [0, 1]), fp(3, 0, 1), fp(4, 1, 1), obj(5, "Line", [3, 4]),
      obj(6, "LinearLinearIntersection", [2, 5]), fp(7, 5, 5), obj(8, "Line", [6, 7]), obj(9, "FreePointOnLine", [8], { t: 0.5 }),
      obj(10, "Midpoint", [9, 7]), obj(11, "Circle", [10, 7]), obj(12, "Angle", [10, 7, 0]),
      { id: 13, type: "Region", pointIds: [0, 6, 7] },
    ]);
    for (const i of [6, 8, 9, 10, 11, 12, 13]) expect(computed[i].defined).toBe(false);
    expect(computed[2].defined).toBe(true);
  });

  it("treats a parent that does not exist as undefined", () => {
    const { computed } = load([fp(0, 0, 0), obj(1, "Midpoint", [0, 99])]);
    expect(computed[1].defined).toBe(false);
  });
});

describe("linear-linear intersection", () => {
  const frame = [fp(0, 0, 0), fp(1, 1, 0), fp(2, 5, -1), fp(3, 5, 1)];

  it("intersects the infinite lines", () => {
    const { computed } = load([...frame, obj(4, "Line", [0, 1]), obj(5, "Line", [2, 3]), obj(6, "LinearLinearIntersection", [4, 5])]);
    near(point(computed[6]), 5, 0);
  });

  it("is undefined for parallel lines", () => {
    const { computed } = load([
      fp(0, 0, 0), fp(1, 1, 0), fp(2, 0, 1), fp(3, 1, 1), obj(4, "Line", [0, 1]), obj(5, "Line", [2, 3]),
      obj(6, "LinearLinearIntersection", [4, 5]),
    ]);
    expect(computed[6].defined).toBe(false);
  });

  it("respects the range of a segment and of a ray", () => {
    const { computed } = load([
      ...frame, obj(4, "Segment", [0, 1]), obj(5, "Line", [2, 3]), obj(6, "Ray", [0, 1]), obj(7, "Ray", [1, 0]),
      obj(8, "LinearLinearIntersection", [4, 5]), obj(9, "LinearLinearIntersection", [6, 5]), obj(10, "LinearLinearIntersection", [7, 5]),
    ]);
    expect(computed[8].defined).toBe(false);
    near(point(computed[9]), 5, 0);
    expect(computed[10].defined).toBe(false);
  });

  it("includes an endpoint of a segment, within the tolerance", () => {
    const { computed } = load([
      fp(0, 0, 0), fp(1, 5, 0), fp(2, 5, -1), fp(3, 5, 1), obj(4, "Segment", [0, 1]), obj(5, "Line", [2, 3]),
      obj(6, "LinearLinearIntersection", [4, 5]),
    ]);
    near(point(computed[6]), 5, 0);
  });
});

describe("intersection branch selection", () => {
  // Circle: centre (0,0), radius 5. The line runs left to right through the centre.
  const lc = [fp(0, 0, 0), fp(1, 5, 0), obj(2, "Circle", [0, 1]), fp(3, -10, 0), fp(4, 10, 0), obj(5, "Line", [3, 4])];

  it("linear-circle: sign picks the candidate on that side of the perpendicular (-dy, dx)", () => {
    const { computed } = load([...lc, obj(6, "LinearCircleIntersection", [5, 2], { sign: 1 }), obj(7, "LinearCircleIntersection", [5, 2], { sign: -1 })]);
    near(point(computed[6]), 5, 0);
    near(point(computed[7]), -5, 0);
  });

  it("linear-circle: reversing the line direction swaps the branches", () => {
    const { computed } = load([
      fp(0, 0, 0), fp(1, 5, 0), obj(2, "Circle", [0, 1]), fp(3, 10, 0), fp(4, -10, 0), obj(5, "Line", [3, 4]),
      obj(6, "LinearCircleIntersection", [5, 2], { sign: 1 }),
    ]);
    near(point(computed[6]), -5, 0);
  });

  it("linear-circle: keeps only candidates inside a segment's range, ignoring sign when one is left", () => {
    const { computed } = load([
      fp(0, 0, 0), fp(1, 5, 0), obj(2, "Circle", [0, 1]), fp(3, 0, 0), fp(4, 10, 0), obj(5, "Segment", [3, 4]),
      obj(6, "LinearCircleIntersection", [5, 2], { sign: -1 }),
    ]);
    near(point(computed[6]), 5, 0);
  });

  it("linear-circle: undefined when nothing is in range, or the line misses", () => {
    const { computed } = load([
      ...lc, fp(6, 6, 0), fp(7, 20, 0), obj(8, "Segment", [6, 7]), obj(9, "LinearCircleIntersection", [8, 2]),
      fp(10, -10, 9), fp(11, 10, 9), obj(12, "Line", [10, 11]), obj(13, "LinearCircleIntersection", [12, 2]),
    ]);
    expect(computed[9].defined).toBe(false);
    expect(computed[13].defined).toBe(false);
  });

  it("linear-circle: a tangent line gives its single point whatever the sign", () => {
    const { computed } = load([
      fp(0, 0, 0), fp(1, 5, 0), obj(2, "Circle", [0, 1]), fp(3, -10, 5), fp(4, 10, 5), obj(5, "Line", [3, 4]),
      obj(6, "LinearCircleIntersection", [5, 2], { sign: -1 }),
    ]);
    near(point(computed[6]), 0, 5);
  });

  const cc = [fp(0, 0, 0), fp(1, 5, 0), obj(2, "Circle", [0, 1]), fp(3, 6, 0), fp(4, 6, 5), obj(5, "Circle", [3, 4])];

  it("circle-circle: sign picks the side of the line between the centres", () => {
    const { computed } = load([...cc, obj(6, "CircleCircleIntersection", [2, 5], { sign: 1 }), obj(7, "CircleCircleIntersection", [2, 5], { sign: -1 })]);
    near(point(computed[6]), 3, -4);
    near(point(computed[7]), 3, 4);
  });

  it("circle-circle: swapping the circles swaps the sides", () => {
    const { computed } = load([...cc, obj(6, "CircleCircleIntersection", [5, 2], { sign: 1 })]);
    near(point(computed[6]), 3, 4);
  });

  it("circle-circle: tangent circles give one point whatever the sign", () => {
    const { computed } = load([
      fp(0, 0, 0), fp(1, 5, 0), obj(2, "Circle", [0, 1]), fp(3, 10, 0), fp(4, 10, 5), obj(5, "Circle", [3, 4]),
      obj(6, "CircleCircleIntersection", [2, 5], { sign: -1 }),
    ]);
    near(point(computed[6]), 5, 0);
  });

  it.each([
    ["concentric", [fp(0, 0, 0), fp(1, 5, 0), fp(2, 7, 0)], [[0, 1], [0, 2]]],
    ["too far apart", [fp(0, 0, 0), fp(1, 1, 0), fp(2, 10, 0), fp(3, 11, 0)], [[0, 1], [2, 3]]],
    ["one inside the other", [fp(0, 0, 0), fp(1, 5, 0), fp(2, 1, 0), fp(3, 2, 0)], [[0, 1], [2, 3]]],
  ])("circle-circle: %s is undefined", (_n, pts, [a, b]) => {
    const { computed } = load([...pts, obj(10, "Circle", a), obj(11, "Circle", b), obj(12, "CircleCircleIntersection", [10, 11])]);
    expect(computed[pts.length + 2].defined).toBe(false);
  });

  it("has no continuity: the same sign picks a different point when the configuration flips", () => {
    const { diagram } = load([...cc, obj(6, "CircleCircleIntersection", [2, 5], { sign: 1 })]);
    const flipped = computeAll(diagram.objects, new Map([[3, [-6, 0]], [4, [-6, 5]]]));
    near(point(flipped[6]), -3, 4);
  });
});

describe("labels", () => {
  it("anchors at the right place for each kind", () => {
    const { diagram, computed } = load([
      fp(0, 0, 0), fp(1, 4, 0), fp(2, 0, 4), obj(3, "Segment", [0, 1]), obj(4, "Ray", [0, 1]), obj(5, "Circle", [0, 1]),
      obj(6, "Angle", [1, 0, 2]), { id: 7, type: "Region", pointIds: [0, 1, 2, 0] },
    ]);
    const a = (i: number, extra = {}) => labelAnchor(computed[i], { ...diagram.objects[i].meta, ...extra });
    expect(a(1)).toEqual([4, 0]);
    expect(a(3)).toEqual([2, 0]);
    expect(a(3, { labelAnchorT: 0.25 })).toEqual([1, 0]);
    expect(a(4)).toEqual([0, 0]);
    expect(a(5)![0]).toBeCloseTo(0, 12);
    expect(a(5)![1]).toBeCloseTo(4, 12);
    expect(a(5, { labelAnchorAngle: 0 })).toEqual([4, 0]);
    expect(a(6)).toEqual([0, 0]);
    expect(a(7)).toEqual([1, 1]); // mean of the four listed vertices, closing duplicate included
  });
});
