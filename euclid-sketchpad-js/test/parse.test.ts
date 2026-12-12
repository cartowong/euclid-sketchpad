import { afterEach, describe, expect, it, vi } from "vitest";
import { DiagramError, parseDiagram } from "../src/parse";
import { file, fp, obj } from "./helpers";

afterEach(() => vi.restoreAllMocks());

describe("validation", () => {
  const ok = file([fp(0, 1, 2)]);

  it.each([
    ["not JSON", "{oops", /not valid JSON/],
    ["not an object", "[]", /not a Euclid Sketchpad file/],
    ["appName missing", { ...ok, appName: undefined }, /not a Euclid Sketchpad file/],
    ["old appName", { ...ok, appName: "EuclideanSketchpad" }, /not a Euclid Sketchpad file/],
    ["version missing", { ...ok, version: undefined }, /version/],
    ["version unparseable", { ...ok, version: "two" }, /version/],
    ["different major (newer)", { ...ok, version: "4.0.0" }, /4\.0\.0/],
    ["old major 2.x", { ...ok, version: "2.5.0" }, /2\.5\.0/],
    ["different major (older)", { ...ok, version: "1.9.0" }, /1\.9\.0/],
    ["unknown object type", file([{ id: 0, type: "Hyperbola" }]), /unknown object type "Hyperbola"/],
    ["unknown colour", file([fp(0, 0, 0)], { 0: { color: "pink" } }), /unknown color "pink"/],
    ["unknown size", file([fp(0, 0, 0)], { 0: { size: "huge" } }), /unknown size/],
    ["unknown stroke style", file([fp(0, 0, 0)], { 0: { strokeStyle: "dotted" } }), /unknown strokeStyle/],
    ["unknown thickness", file([fp(0, 0, 0)], { 0: { strokeThickness: "bold" } }), /unknown strokeThickness/],
    ["missing parents", file([fp(0, 0, 0), obj(1, "Line", [0])]), /needs 2 parents/],
    ["duplicate id", file([fp(0, 0, 0), fp(0, 1, 1)]), /twice/],
    ["wrong field type", file([{ id: 0, type: "FreePoint", x: "3" }]), /"x" must be a number/],
  ])("rejects %s", (_name, input, message) => {
    const input2 = typeof input === "string" ? input : JSON.parse(JSON.stringify(input));
    expect(() => parseDiagram(input2)).toThrow(DiagramError);
    expect(() => parseDiagram(input2)).toThrow(message);
  });

  it("accepts every minor version of the same major, without a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const version of ["3.0.0", "3.3.4", "3.99.0"]) {
      expect(parseDiagram({ ...ok, version }).objects).toHaveLength(1);
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it("rejects an unknown style value whatever the minor version", () => {
    const bad = file([fp(0, 0, 0)], { 0: { color: "teal" } }, { version: "3.9.0" });
    expect(() => parseDiagram(bad)).toThrow(/teal/);
  });

  it("accepts a JSON string and ignores unknown keys", () => {
    const text = JSON.stringify({ ...ok, whatever: 1 });
    expect(parseDiagram(text).objects).toHaveLength(1);
  });

  it("reads a file that has a viewport and ignores it", () => {
    const withView = { ...ok, viewport: { scale: 2.5, translateX: 10, translateY: -4 } };
    expect(parseDiagram(withView)).toEqual(parseDiagram(ok));
  });
});

describe("defaults", () => {
  it("applies the metadata defaults, including per-type colours, when there is no entry", () => {
    const d = parseDiagram(file([
      fp(0, 0, 0), fp(1, 1, 0), fp(2, 0, 1),
      obj(3, "Angle", [1, 0, 2]),
      { id: 4, type: "Region", pointIds: [0, 1, 2, 0] },
      obj(5, "Segment", [0, 1]),
    ]));
    const m = (i: number) => d.objects[i].meta;
    expect(m(0)).toEqual({
      visible: true, label: null, labelVisible: false, labelOffsetX: 10, labelOffsetY: -10,
      labelAnchorAngle: null, labelAnchorT: null, isLocked: false,
      color: "black", size: "medium", strokeStyle: "solid", strokeThickness: "normal",
    });
    expect(m(3).color).toBe("green");
    expect(m(4).color).toBe("yellow");
    expect(m(5).color).toBe("black");
  });

  it("applies the defaults for omitted fields in a metadata entry and ignores the app-only fields", () => {
    const d = parseDiagram(file([fp(0, 0, 0)], {
      0: { label: "A", labelVisible: true, inMeasurementTable: true, isInput: true, color: "red" },
    }));
    expect(d.objects[0].meta).toMatchObject({
      label: "A", labelVisible: true, color: "red", size: "medium", labelOffsetX: 10, isLocked: false,
    });
  });

  it("uses the missing-value fallbacks for x, y, t, theta and sign", () => {
    const d = parseDiagram(file([
      { id: 0, type: "FreePoint" },
      fp(1, 1, 1), fp(2, 2, 2), obj(3, "Segment", [1, 2]), obj(4, "Circle", [1, 2]),
      obj(5, "FreePointOnLine", [3]), obj(6, "FreePointOnSegment", [3]), obj(7, "FreePointOnCircle", [4]),
      obj(8, "LinearCircleIntersection", [3, 4]),
    ]));
    const o = d.objects;
    expect(o[0]).toMatchObject({ x: 0, y: 0 });
    expect(o[5]).toMatchObject({ t: 0 });
    expect(o[6]).toMatchObject({ t: 0.5 });
    expect(o[7]).toMatchObject({ theta: 0 });
    expect(o[8]).toMatchObject({ sign: 1 });
  });

  it("sorts objects by id", () => {
    const d = parseDiagram(file([fp(2, 0, 0), fp(0, 0, 0), fp(1, 0, 0)]));
    expect(d.objects.map((o) => o.id)).toEqual([0, 1, 2]);
  });
});
