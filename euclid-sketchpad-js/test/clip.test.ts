import { describe, expect, it } from "vitest";
import { arrowhead, clipCircle, clipLine, gridSpacing, inset } from "../src/clip";

const rect: [number, number, number, number] = [0, 0, 10, 10];

describe("clipLine (Liang-Barsky)", () => {
  it("clips a long diagonal to the rectangle", () => {
    clipLine(-100, -100, 100, 100, rect)!.forEach((v, i) => expect(v).toBeCloseTo([0, 0, 10, 10][i], 9));
  });
  it("keeps the direction of the input", () => {
    expect(clipLine(100, 5, -100, 5, rect)).toEqual([10, 5, 0, 5]);
  });
  it("leaves a segment inside unchanged", () => {
    expect(clipLine(2, 3, 4, 5, rect)).toEqual([2, 3, 4, 5]);
  });
  it("returns null when outside, including parallel to an edge", () => {
    expect(clipLine(-5, 11, 20, 11, rect)).toBeNull();
    expect(clipLine(-5, -1, -1, 20, rect)).toBeNull();
    expect(clipLine(11, 0, 20, 5, rect)).toBeNull();
  });
  it("clips a ray's far side only", () => {
    expect(clipLine(5, 5, 5 + 1e5, 5, rect)).toEqual([5, 5, 10, 5]);
  });
});

describe("clipCircle", () => {
  it("is the whole circle when inside, nothing when outside", () => {
    expect(clipCircle(5, 5, 3, rect)).toEqual([[0, 2 * Math.PI]]);
    expect(clipCircle(50, 5, 3, rect)).toEqual([]);
    expect(clipCircle(5, 5, 0, rect)).toEqual([]);
  });
  it("is nothing for a circle enclosing the rectangle, which crosses no edge", () => {
    expect(clipCircle(5, 5, 100, rect)).toEqual([]);
  });
  it("gives one arc for a circle poking out of one side", () => {
    // Centre on the right edge: the left half is inside.
    const arcs = clipCircle(10, 5, 3, rect);
    expect(arcs).toHaveLength(1);
    expect(arcs[0][0]).toBeCloseTo(Math.PI / 2, 9);
    expect(arcs[0][1]).toBeCloseTo(Math.PI, 9);
  });
  it("gives several arcs when the circle crosses the rectangle repeatedly", () => {
    // A circle centred in the rectangle, bigger than the half-width but smaller than the half-diagonal.
    const arcs = clipCircle(5, 5, 6, rect);
    expect(arcs).toHaveLength(4);
    const total = arcs.reduce((s, a) => s + a[1], 0);
    expect(total).toBeLessThan(2 * Math.PI);
    for (const [start, sweep] of arcs) {
      const mid = start + sweep / 2;
      expect(5 + 6 * Math.cos(mid)).toBeGreaterThanOrEqual(0);
      expect(5 + 6 * Math.cos(mid)).toBeLessThanOrEqual(10);
      expect(5 + 6 * Math.sin(mid)).toBeGreaterThanOrEqual(0);
      expect(5 + 6 * Math.sin(mid)).toBeLessThanOrEqual(10);
    }
  });
  it("gives an arc across a corner", () => {
    const arcs = clipCircle(0, 0, 5, rect);
    expect(arcs).toHaveLength(1);
    expect(arcs[0][0]).toBeCloseTo(0, 9);
    expect(arcs[0][1]).toBeCloseTo(Math.PI / 2, 9);
  });
});

describe("helpers", () => {
  it("insets a frame by a fraction of each dimension per side", () => {
    expect(inset([0, 0, 100, 50], 0.02)).toEqual([2, 1, 98, 49]);
  });
  it("builds an arrowhead 8px long with a 3.2px half-width", () => {
    const [tip, b1, b2] = arrowhead(10, 0, 1, 0);
    expect(tip).toEqual([10, 0]);
    expect(b1[0]).toBeCloseTo(2, 12);
    expect(Math.abs(b1[1])).toBeCloseTo(3.2, 12);
    expect(b2).toEqual([2, -b1[1]].map((v) => v + 0));
  });
  it("snaps the grid spacing to 1, 2 or 5 times a power of ten for about 50px", () => {
    expect(gridSpacing(1)).toBe(50);
    expect(gridSpacing(10)).toBe(5);
    expect(gridSpacing(20)).toBe(2);
    expect(gridSpacing(40)).toBe(1);
    expect(gridSpacing(500)).toBeCloseTo(0.1, 12);
  });
});
