import { beforeEach, describe, expect, it } from "vitest";
import { render } from "../src/index";
import { attr, mount, UNIT } from "./dom";
import { file, fp, obj } from "./helpers";

beforeEach(() => {
  document.body.replaceChildren();
});

const tags = (svg: Element) => [...svg.querySelectorAll("*")].map((e) => e.tagName.toLowerCase());
const shown = (e: Element | null) => e !== null && e.getAttribute("display") !== "none";

describe("svg element", () => {
  it("is sized in CSS pixels with a matching viewBox, and has role=img", () => {
    const { svg } = mount([fp(0, 10, 10)], {}, { width: 300, bounds: [0, 0, 200, 100] });
    expect(svg().getAttribute("width")).toBe("300");
    expect(svg().getAttribute("height")).toBe("150");
    expect(svg().getAttribute("viewBox")).toBe("0 0 300 150");
    expect(svg().getAttribute("role")).toBe("img");
  });

  it("has a title from alt, and none without alt", () => {
    expect(mount([fp(0, 1, 1)], {}, { ...UNIT, alt: "A point" }).svg().querySelector("title")!.textContent).toBe("A point");
    expect(mount([fp(0, 1, 1)]).svg().querySelector("title")).toBeNull();
  });

  it("is transparent by default and fills with the background colour when given", () => {
    expect(mount([fp(0, 1, 1)]).svg().querySelector("rect")).toBeNull();
    const rect = mount([fp(0, 1, 1)], {}, { ...UNIT, background: "#fffbe6" }).svg().querySelector("rect")!;
    expect(rect.getAttribute("fill")).toBe("#fffbe6");
  });

  it("render() puts it into the target and destroy() removes it", () => {
    const target = document.createElement("div");
    const handle = render(target, JSON.stringify(file([fp(0, 1, 1)])), UNIT);
    expect(target.querySelector("svg")).not.toBeNull();
    handle.destroy();
    expect(target.querySelector("svg")).toBeNull();
  });

  it("render() throws on an invalid diagram", () => {
    expect(() => render(document.createElement("div"), { appName: "Nope" })).toThrow(/not a Euclid Sketchpad file/);
  });
});

describe("pass order and skipping", () => {
  const scene = [
    fp(0, 20, 20), fp(1, 120, 20), fp(2, 20, 80),
    obj(3, "Segment", [0, 1]), obj(4, "Circle", [0, 1]),
    obj(5, "Angle", [1, 0, 2]), { id: 6, type: "Region", pointIds: [0, 1, 2, 0] },
  ];
  const labels = { 0: { label: "A", labelVisible: true } };

  it("draws regions, angles, linears and circles, points, then labels", () => {
    const { svg } = mount(scene, labels);
    expect(tags(svg()).filter((t) => t !== "g")).toEqual([
      "polygon", "path", "line", "path", "circle", "circle", "circle", "text",
    ]);
  });

  it("skips hidden and locked objects, in every pass, and does not draw hidden labels", () => {
    const meta = { ...labels, 0: { ...labels[0], visible: false }, 1: { isLocked: true }, 3: { visible: false } };
    const { svg } = mount(scene, meta);
    expect(svg().querySelectorAll("circle")).toHaveLength(1); // only point 2
    expect(svg().querySelector("text")).toBeNull();
    expect(svg().querySelector("line")).toBeNull();
  });

  it("does not draw undefined objects", () => {
    const { svg } = mount([fp(0, 20, 20), obj(1, "Midpoint", [0, 99]), obj(2, "Line", [0, 99])]);
    expect(shown(svg().querySelectorAll("circle")[1])).toBe(false);
    expect(shown(svg().querySelector("g g"))).toBe(false);
  });
});

describe("styles", () => {
  it("maps colour, point size, thickness and dashes to the app's values", () => {
    const { svg } = mount(
      [fp(0, 50, 50), fp(1, 80, 50), obj(2, "Segment", [0, 1])],
      { 0: { color: "purple", size: "large" }, 1: { size: "small" }, 2: { color: "brown", strokeStyle: "dashed", strokeThickness: "thick" } },
    );
    const [p0, p1] = [...svg().querySelectorAll("circle")];
    expect([p0.getAttribute("r"), p0.getAttribute("fill")]).toEqual(["6", "#9C27B0"]);
    expect(p1.getAttribute("r")).toBe("3");
    const line = svg().querySelector("line")!;
    expect(line.getAttribute("stroke")).toBe("#795548");
    expect(line.getAttribute("stroke-width")).toBe("3");
    expect(line.getAttribute("stroke-dasharray")).toBe("6 4");
  });

  it("solid lines have no dash array; the default thickness is 2 and the default point radius 4", () => {
    const { svg } = mount([fp(0, 50, 50), fp(1, 80, 50), obj(2, "Segment", [0, 1])]);
    expect(svg().querySelector("line")!.hasAttribute("stroke-dasharray")).toBe(false);
    expect(svg().querySelector("line")!.getAttribute("stroke-width")).toBe("2");
    expect(svg().querySelector("circle")!.getAttribute("r")).toBe("4");
  });

  it("draws a region at 0.3 opacity with no stroke, and not at all under 3 vertices", () => {
    const tri = mount([fp(0, 10, 10), fp(1, 100, 10), fp(2, 10, 90), { id: 3, type: "Region", pointIds: [0, 1, 2, 0] }]);
    const poly = tri.svg().querySelector("polygon")!;
    expect(poly.getAttribute("fill")).toBe("#FFEB3B");
    expect(poly.getAttribute("fill-opacity")).toBe("0.3");
    expect(poly.getAttribute("stroke")).toBe("none");
    expect(poly.getAttribute("points")).toBe("10.00,90.00 100.00,90.00 10.00,10.00 10.00,90.00");
    const two = mount([fp(0, 10, 10), fp(1, 100, 10), { id: 2, type: "Region", pointIds: [0, 1] }]);
    expect(shown(two.svg().querySelector("polygon"))).toBe(false);
  });

  it("draws an angle as a clockwise wedge at 0.3 fill and 0.7 stroke opacity, sized by its size", () => {
    const { svg } = mount(
      [fp(0, 100, 50), fp(1, 50, 50), fp(2, 50, 90), obj(3, "Angle", [0, 1, 2])], { 3: { size: "large" } },
    );
    const path = svg().querySelector("path")!;
    expect(path.getAttribute("fill")).toBe("#4CAF50");
    expect(path.getAttribute("fill-opacity")).toBe("0.3");
    expect(path.getAttribute("stroke-opacity")).toBe("0.7");
    expect(path.getAttribute("stroke-width")).toBe("1");
    // Vertex (50,50) -> pixel (50,50); first arm along +x at radius 30; sweeps 270 degrees clockwise.
    expect(path.getAttribute("d")).toMatch(/^M 50\.00 50\.00 L 80\.00 50\.00 A 30\.00 30\.00 0 0 1 /);
  });
});

describe("angles with coincident arms", () => {
  it("draw the full 360 degree wedge as two half arcs, not a degenerate arc", () => {
    const { svg } = mount([fp(0, 100, 50), fp(1, 50, 50), obj(2, "Angle", [0, 1, 0])]);
    const d = svg().querySelector("path")!.getAttribute("d")!;
    expect(d).toMatch(/A 25\.00 25\.00 0 0 1 25\.00 50\.00 A 25\.00 25\.00 0 0 1 75\.00 50\.00 Z$/);
  });
});

describe("lines, rays and segments", () => {
  // Frame 200x100 at scale 1: the clip rectangle is [4,2,196,98].
  const pts = [fp(0, 50, 50), fp(1, 100, 50)];

  it("a line is clipped to the frame inset by 2% and has an arrowhead at both ends", () => {
    const { svg } = mount([...pts, obj(2, "Line", [0, 1])]);
    const line = svg().querySelector("line")!;
    expect([attr(line, "x1"), attr(line, "y1"), attr(line, "x2"), attr(line, "y2")]).toEqual([4, 50, 196, 50]);
    const arrows = [...svg().querySelectorAll("polygon")];
    expect(arrows).toHaveLength(2);
    expect(arrows[0].getAttribute("points")!.startsWith("196.00,50.00 ")).toBe(true);
    expect(arrows[1].getAttribute("points")!.startsWith("4.00,50.00 ")).toBe(true);
    expect(arrows[0].getAttribute("points")).toBe("196.00,50.00 188.00,53.20 188.00,46.80");
  });

  it("a ray starts at its endpoint and has one arrowhead at the far end", () => {
    const { svg } = mount([...pts, obj(2, "Ray", [0, 1])]);
    const line = svg().querySelector("line")!;
    expect([attr(line, "x1"), attr(line, "x2")]).toEqual([50, 196]);
    const arrows = [...svg().querySelectorAll("polygon")].filter(shown);
    expect(arrows).toHaveLength(1);
    expect(arrows[0].getAttribute("points")!.startsWith("196.00,50.00 ")).toBe(true);
  });

  it("a segment is drawn as is, even beyond the frame, with no arrowheads", () => {
    const { svg } = mount([fp(0, -50, 50), fp(1, 300, 50), obj(2, "Segment", [0, 1])]);
    const line = svg().querySelector("line")!;
    expect([attr(line, "x1"), attr(line, "x2")]).toEqual([-50, 300]);
    expect(svg().querySelectorAll("polygon")).toHaveLength(0);
  });

  it("a line that misses the clip rectangle is not drawn", () => {
    const { svg } = mount([fp(0, 50, 150), fp(1, 100, 150), obj(2, "Line", [0, 1])]);
    expect(shown(svg().querySelector("line")!.parentElement)).toBe(false);
  });

  it("a linear whose points coincide is not drawn", () => {
    const { svg } = mount([fp(0, 50, 50), fp(1, 50, 50), obj(2, "Line", [0, 1]), obj(3, "Segment", [0, 1])]);
    for (const g of svg().querySelectorAll("g g")) expect(shown(g)).toBe(false);
  });
});

describe("circles", () => {
  it("draws a circle inside the clip rectangle as a full circle", () => {
    const { svg } = mount([fp(0, 100, 50), fp(1, 130, 50), obj(2, "Circle", [0, 1])]);
    const d = svg().querySelector("path")!.getAttribute("d")!;
    expect(d.match(/A /g)).toHaveLength(2);
    expect(d.startsWith("M 130.00 50.00")).toBe(true);
  });

  it("draws only the arcs inside the clip rectangle", () => {
    // Centre on the clip rectangle's right edge (x = 196): the left half is inside.
    const { svg } = mount([fp(0, 196, 50), fp(1, 216, 50), obj(2, "Circle", [0, 1])]);
    const d = svg().querySelector("path")!.getAttribute("d")!;
    expect(d.match(/A /g)).toHaveLength(1);
    expect(d).toBe("M 196.00 30.00 A 20.00 20.00 0 0 0 196.00 70.00");
  });

  it("does not draw a circle fully outside the clip rectangle", () => {
    const { svg } = mount([fp(0, 500, 50), fp(1, 510, 50), obj(2, "Circle", [0, 1])]);
    expect(shown(svg().querySelector("path"))).toBe(false);
  });

  it("each visible arc is dashed independently when the style is dashed", () => {
    const { svg } = mount([fp(0, 100, 50), fp(1, 130, 50), obj(2, "Circle", [0, 1])], { 2: { strokeStyle: "dashed" } });
    expect(svg().querySelector("path")!.getAttribute("stroke-dasharray")).toBe("6 4");
  });
});

describe("labels", () => {
  it("are drawn at the anchor plus offsets with the baseline shift, in black 12px system-ui", () => {
    const { svg } = mount([fp(0, 50, 40)], { 0: { label: "A", labelVisible: true, labelOffsetX: 10, labelOffsetY: -10 } });
    const t = svg().querySelector("text")!;
    expect(t.textContent).toBe("A");
    expect(attr(t, "x")).toBe(60);
    expect(attr(t, "y")).toBeCloseTo(60 + 10 + 9.07, 2);
    expect(t.getAttribute("font-size")).toBe("12");
    expect(t.getAttribute("font-family")).toBe("system-ui, sans-serif");
    expect(t.getAttribute("fill")).toBe("black");
  });

  it("are drawn only when visible and non-null", () => {
    expect(mount([fp(0, 5, 5)], { 0: { label: "A" } }).svg().querySelector("text")).toBeNull();
    expect(mount([fp(0, 5, 5)], { 0: { labelVisible: true } }).svg().querySelector("text")).toBeNull();
  });

  it("is plain text, never markup", () => {
    const { svg } = mount([fp(0, 5, 5)], { 0: { label: "<b>x</b>", labelVisible: true } });
    expect(svg().querySelector("text")!.textContent).toBe("<b>x</b>");
    expect(svg().querySelector("b")).toBeNull();
  });
});

describe("constant pixel sizes", () => {
  const scene = [
    fp(0, 20, 20), fp(1, 120, 20), fp(2, 20, 80), obj(3, "Segment", [0, 1]), obj(4, "Angle", [1, 0, 2]),
    obj(5, "Line", [1, 2]),
  ];
  const meta = { 0: { label: "A", labelVisible: true } };

  it("point radius, stroke width, angle radius, arrowhead and label offset do not change with the drawn size", () => {
    const small = mount(scene, meta, { width: 200, bounds: [0, 0, 200, 100] });
    const large = mount(scene, meta, { width: 800, bounds: [0, 0, 200, 100] });
    const sizes = (svg: SVGSVGElement) => ({
      r: svg.querySelector("circle")!.getAttribute("r"),
      sw: svg.querySelector("line")!.getAttribute("stroke-width"),
      angleRadius: /A ([\d.]+)/.exec(svg.querySelector("path")!.getAttribute("d")!)![1],
    });
    expect(sizes(large.svg())).toEqual(sizes(small.svg()));
    const arrow = (svg: SVGSVGElement) => {
      const pts = svg.querySelector("polygon")!.getAttribute("points")!.split(" ").map((p) => p.split(",").map(Number));
      return Math.hypot(pts[0][0] - (pts[1][0] + pts[2][0]) / 2, pts[0][1] - (pts[1][1] + pts[2][1]) / 2);
    };
    expect(arrow(large.svg())).toBeCloseTo(8, 1);
    expect(arrow(small.svg())).toBeCloseTo(8, 1);
    // The geometry itself scales: point 1 is 4 times further from point 0.
    const cx = (svg: SVGSVGElement, i: number) => attr(svg.querySelectorAll("circle")[i], "cx");
    expect((cx(large.svg(), 1) - cx(large.svg(), 0)) / (cx(small.svg(), 1) - cx(small.svg(), 0))).toBeCloseTo(4, 9);
    // The label offset stays 10px from its anchor.
    expect(attr(large.svg().querySelector("text"), "x") - cx(large.svg(), 0)).toBe(10);
    expect(attr(small.svg().querySelector("text"), "x") - cx(small.svg(), 0)).toBe(10);
  });
});

describe("grid", () => {
  it("is absent by default", () => {
    expect(mount([fp(0, 1, 1)]).svg().querySelectorAll("line")).toHaveLength(0);
  });

  it("draws thin light lines and axes beneath the diagram", () => {
    const { svg } = mount([fp(0, 1, 1)], {}, { ...UNIT, grid: true, bounds: [-100, -50, 100, 50] });
    const lines = [...svg().querySelectorAll("line")];
    const axes = lines.filter((l) => l.getAttribute("stroke") === "#808080");
    expect(axes).toHaveLength(2);
    expect(axes.every((l) => l.getAttribute("stroke-width") === "1")).toBe(true);
    const light = lines.filter((l) => l.getAttribute("stroke") === "#d9d9d9");
    expect(light.length).toBeGreaterThan(4);
    expect(light[0].getAttribute("stroke-width")).toBe("0.5");
    // Spacing for 1 px per unit is 50 units: 5 vertical lines in [-100, 100], the middle one an axis.
    expect(lines.filter((l) => l.getAttribute("y1") === "0")).toHaveLength(5);
    expect(svg().firstElementChild!.querySelector("line")).not.toBeNull(); // grid group comes first
  });
});
