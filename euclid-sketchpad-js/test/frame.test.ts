import { describe, expect, it } from "vitest";
import { autoFit, expandToAspect, layout, makeView, parseBounds } from "../src/frame";
import { fp, load, obj } from "./helpers";

const fit = (objects: ReturnType<typeof fp>[], meta = {}) => {
  const { diagram, computed } = load(objects, meta);
  return autoFit(diagram, computed);
};

describe("autoFit", () => {
  it("fits points with an 8% margin per side", () => {
    expect(fit([fp(0, 0, 0), fp(1, 100, 50)])).toEqual([-8, -4, 108, 54]);
  });

  it("falls back to [-100,-100,100,100] when nothing contributes (no 8% margin)", () => {
    expect(fit([])).toEqual([-100, -100, 100, 100]);
    expect(fit([fp(0, 5, 5)], { 0: { visible: false } })).toEqual([-100, -100, 100, 100]);
  });

  it("pads a dimension that is zero by 50 each way before the margin", () => {
    expect(fit([fp(0, 10, 3)])).toEqual([10 - 50 - 8, 3 - 50 - 8, 10 + 50 + 8, 3 + 50 + 8]);
    const f = fit([fp(0, 0, 0), fp(1, 10, 0)]);
    expect(f[1]).toBeCloseTo(-58, 9); // padded to 100 tall, then 8% of 100
    expect(f[3]).toBeCloseTo(58, 9);
  });

  it("skips hidden and locked objects", () => {
    const pts = [fp(0, 0, 0), fp(1, 10, 10), fp(2, 1000, 1000), fp(3, -1000, 1000)];
    expect(fit(pts, { 2: { visible: false }, 3: { isLocked: true } })).toEqual([-0.8, -0.8, 10.8, 10.8]);
  });

  it("skips undefined points", () => {
    const pts = [fp(0, 0, 0), fp(1, 10, 10), obj(2, "Midpoint", [0, 99])];
    expect(fit(pts)).toEqual([-0.8, -0.8, 10.8, 10.8]);
  });

  it("a linear contributes its point parents even when they are hidden", () => {
    const pts = [fp(0, 0, 0), fp(1, 10, 0), obj(2, "Line", [0, 1]), fp(3, 5, 5)];
    expect(fit(pts, { 0: { visible: false }, 1: { visible: false }, 3: { visible: false } }))
      .toEqual([-0.8, -58, 10.8, 58]);
  });

  it("a linear whose own metadata hides it contributes nothing", () => {
    const pts = [fp(0, 0, 0), fp(1, 10, 0), obj(2, "Line", [0, 1]), fp(3, 1, 1), fp(4, 2, 2), obj(5, "Line", [3, 4])];
    expect(fit(pts, { 0: { visible: false }, 1: { visible: false }, 2: { visible: false }, 3: { visible: false }, 4: { visible: false } }))
      .toEqual([1 - 0.08, 1 - 0.08, 2 + 0.08, 2 + 0.08]);
  });

  it("a circle contributes its four extreme points, an angle nothing", () => {
    const pts = [fp(0, 0, 0), fp(1, 5, 0), obj(2, "Circle", [0, 1])];
    const hidden = { 0: { visible: false }, 1: { visible: false } };
    expect(fit(pts, hidden)).toEqual([-5 - 0.8, -5 - 0.8, 5 + 0.8, 5 + 0.8]);
    const withAngle = [...pts, fp(3, 100, 0), fp(4, 0, 100), obj(5, "Angle", [3, 0, 4])];
    expect(fit(withAngle, { ...hidden, 3: { visible: false }, 4: { visible: false } }))
      .toEqual([-5 - 0.8, -5 - 0.8, 5 + 0.8, 5 + 0.8]);
  });

  it("a region contributes its point parents; labels contribute nothing", () => {
    const pts = [fp(0, 0, 0), fp(1, 4, 0), fp(2, 0, 4), { id: 3, type: "Region", pointIds: [0, 1, 2, 0] }];
    const meta = { 0: { visible: false, label: "X", labelVisible: true, labelOffsetX: 1000 }, 1: { visible: false }, 2: { visible: false } };
    expect(fit(pts, meta)).toEqual([-0.32, -0.32, 4.32, 4.32]);
  });
});

describe("bounds attribute", () => {
  it("parses four numbers with max greater than min", () => {
    expect(parseBounds("-1, -2, 3, 4")).toEqual([-1, -2, 3, 4]);
  });
  it.each(["1,2,3", "a,b,c,d", "0,0,0,5", "5,0,1,1", "1,2,3,", ""])("rejects %j", (text) => {
    expect(parseBounds(text)).toBeUndefined();
  });
});

describe("expandToAspect", () => {
  it("widens symmetrically about the centre when the box is wider", () => {
    expect(expandToAspect([0, 0, 10, 10], 2)).toEqual([-5, 0, 15, 10]);
  });
  it("heightens symmetrically when the box is taller", () => {
    expect(expandToAspect([0, 0, 10, 10], 0.5)).toEqual([0, -5, 10, 15]);
  });
});

describe("layout (sizing rules)", () => {
  const frame: [number, number, number, number] = [0, 0, 200, 100]; // aspect 2

  it("only width: height follows", () => {
    expect(layout(frame, { width: 400 })).toEqual({ frame, width: 400, height: 200 });
  });
  it("only height: width follows", () => {
    expect(layout(frame, { height: 100 })).toEqual({ frame, width: 200, height: 100 });
  });
  it("neither: fills the container width, height follows", () => {
    expect(layout(frame, {}, 500)).toEqual({ frame, width: 500, height: 250 });
  });
  it("both: the frame is expanded to the box's aspect ratio", () => {
    const r = layout(frame, { width: 400, height: 400 });
    expect(r.width).toBe(400);
    expect(r.height).toBe(400);
    expect(r.frame).toEqual([0, -50, 200, 150]);
  });
  it("width and height are maximums: a narrower container shrinks the size, keeping the aspect ratio", () => {
    expect(layout(frame, { width: 400 }, 100)).toEqual({ frame, width: 100, height: 50 });
    const both = layout(frame, { width: 400, height: 400 }, 200);
    expect(both.width).toBe(200);
    expect(both.height).toBe(200);
    expect(both.frame).toEqual([0, -50, 200, 150]);
  });
  it("a wider container does not enlarge past the maximum", () => {
    expect(layout(frame, { width: 400 }, 1000).width).toBe(400);
  });
});

describe("makeView", () => {
  const v = makeView([0, 0, 200, 100], 400, 200);
  it("maps math to pixels with y flipped and back", () => {
    expect(v.scale).toBe(2);
    expect([v.tx(10), v.ty(10)]).toEqual([20, 180]);
    expect(v.fromPixel(20, 180)).toEqual([10, 10]);
  });
  it("insets the clip rectangle by 2% per side", () => {
    expect(v.clip).toEqual([4, 2, 196, 98]);
  });
});
