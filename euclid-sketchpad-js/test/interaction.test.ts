import { beforeEach, describe, expect, it, vi } from "vitest";
import { dragValues } from "../src/drag";
import { attr, drag, hits, mount, pointer, UNIT } from "./dom";
import { fp, load, obj } from "./helpers";

beforeEach(() => {
  document.body.replaceChildren();
  // Not every DOM implementation has pointer capture; the real one is tested in browsers.
  if (!("setPointerCapture" in Element.prototype)) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: vi.fn(), configurable: true });
  }
});

/** Frame [0,0,200,100] at scale 1: pixel (x, y) is math (x, 100 - y); the clip rectangle is [4,2,196,98]. */
const px = (x: number, y: number): [number, number] => [x, 100 - y];

describe("dragging a free point", () => {
  const scene = [fp(0, 50, 50), fp(1, 100, 50), obj(2, "Midpoint", [0, 1]), obj(3, "Segment", [0, 1])];

  it("moves the point and everything built from it, in place", () => {
    const { div, svg } = mount(scene, {}, { ...UNIT, interactive: true });
    const before = [...svg().querySelectorAll("circle")].filter((c) => c.getAttribute("r") === "4");
    drag(hits(div)[0], ...px(20, 30));
    const after = [...svg().querySelectorAll("circle")].filter((c) => c.getAttribute("r") === "4");
    expect(after).toEqual(before); // the same elements, updated
    expect([attr(after[0], "cx"), attr(after[0], "cy")]).toEqual([20, 70]);
    expect([attr(after[2], "cx"), attr(after[2], "cy")]).toEqual([60, 60]); // midpoint of (20,30) and (100,50)
    const line = svg().querySelector("line")!;
    expect([attr(line, "x1"), attr(line, "y1")]).toEqual([20, 70]);
  });

  it("emits change with the new math position while dragging", () => {
    const { div, changes } = mount(scene, {}, { ...UNIT, interactive: true });
    drag(hits(div)[0], ...px(20, 30), true);
    pointer(hits(div)[0], "pointermove", ...px(25, 35));
    expect(changes).toEqual([{ id: 0, x: 20, y: 30 }, { id: 0, x: 25, y: 35 }]);
  });

  it("ignores pointer moves when no drag has started or after release", () => {
    const { div, changes } = mount(scene, {}, { ...UNIT, interactive: true });
    pointer(hits(div)[0], "pointermove", 10, 10);
    drag(hits(div)[0], ...px(20, 30));
    pointer(hits(div)[0], "pointermove", 70, 70);
    expect(changes).toHaveLength(1);
  });

  it("keeps two simultaneous drags independent", () => {
    const { div, changes } = mount(scene, {}, { ...UNIT, interactive: true });
    const [a, b] = hits(div);
    pointer(a, "pointerdown", 50, 50, { id: 1 });
    pointer(b, "pointerdown", 100, 50, { id: 2 });
    pointer(a, "pointerup", 50, 50, { id: 1 });
    pointer(b, "pointermove", ...px(120, 40), { id: 2 });
    pointer(b, "pointermove", ...px(10, 10), { id: 1 }); // a different pointer over the same point
    expect(changes).toEqual([{ id: 1, x: 120, y: 40 }]);
  });

  it("does not start a drag from a secondary button", () => {
    const { div, changes } = mount(scene, {}, { ...UNIT, interactive: true });
    pointer(hits(div)[0], "pointerdown", 50, 50, { button: 2 });
    pointer(hits(div)[0], "pointermove", ...px(20, 30));
    expect(changes).toEqual([]);
  });

  it("stops dragging when pointer capture is lost", () => {
    const { div, changes } = mount(scene, {}, { ...UNIT, interactive: true });
    drag(hits(div)[0], ...px(20, 30), true);
    pointer(hits(div)[0], "lostpointercapture", 0, 0);
    pointer(hits(div)[0], "pointermove", ...px(25, 35));
    expect(changes).toHaveLength(1);
  });

  it("clamps the point to the frame inset by 2%", () => {
    const { div, changes } = mount(scene, {}, { ...UNIT, interactive: true });
    drag(hits(div)[0], 1000, -1000);
    expect(changes[0]).toEqual({ id: 0, x: 196, y: 98 });
    drag(hits(div)[0], -1000, 1000);
    expect(changes[1]).toEqual({ id: 0, x: 4, y: 2 });
  });

  it("reset() puts the saved positions back", () => {
    const { div, view, svg } = mount(scene, {}, { ...UNIT, interactive: true });
    drag(hits(div)[0], ...px(20, 30));
    view.reset();
    const c = svg().querySelectorAll("circle")[0];
    expect([attr(c, "cx"), attr(c, "cy")]).toEqual([50, 50]);
    expect(attr(hits(div)[0], "cx")).toBe(50);
  });

  it("keeps the frame fixed during a drag: other objects do not move on screen", () => {
    const { div, svg } = mount(scene, {}, { width: 200, interactive: true });
    const cx = () => attr(svg().querySelectorAll("circle")[1], "cx");
    const before = cx();
    drag(hits(div)[0], 5000, 5000);
    expect(cx()).toBe(before);
    expect(svg().getAttribute("width")).toBe("200");
  });
});

describe("what can be dragged", () => {
  it("static diagrams have no hit areas", () => {
    expect(mount([fp(0, 5, 5)]).svg().querySelectorAll("circle[r='12']")).toHaveLength(0);
  });

  it("only visible, unlocked free and semi-free points get a hit area of 12px radius", () => {
    const scene = [
      fp(0, 10, 10), fp(1, 50, 10), fp(2, 90, 10), obj(3, "Midpoint", [0, 1]), obj(4, "Segment", [0, 1]),
      obj(5, "FreePointOnSegment", [4], { t: 0.5 }), obj(6, "FreePointOnSegment", [4], { t: 0.2 }),
      obj(7, "FreePointOnSegment", [4], { t: 0.8 }),
    ];
    const { div } = mount(scene, { 2: { visible: false }, 6: { isLocked: true } }, { ...UNIT, interactive: true });
    expect(hits(div)).toHaveLength(4); // 0, 1, 5, 7
    expect(hits(div)[0].getAttribute("r")).toBe("12");
  });

  it("a hit area has a grab cursor and touch-action none, and only the hit areas do", () => {
    const { div, svg } = mount([fp(0, 10, 10)], {}, { ...UNIT, interactive: true });
    expect(hits(div)[0].style.cursor).toBe("grab");
    expect(hits(div)[0].style.touchAction).toBe("none");
    expect(svg().style.touchAction).toBe("");
  });

  it("a point that is undefined cannot be grabbed", () => {
    const scene = [fp(0, 10, 10), fp(1, 50, 10), obj(2, "Line", [0, 1]), fp(3, 10, 40), fp(4, 50, 40), obj(5, "Line", [3, 4]),
      obj(6, "LinearLinearIntersection", [2, 5]), obj(7, "FreePointOnLine", [6])];
    const { div } = mount(scene, {}, { ...UNIT, interactive: true });
    const last = hits(div)[hits(div).length - 1];
    expect(last.getAttribute("display")).toBe("none");
    drag(hits(div)[0], 0, 0);
    expect(hits(div)[hits(div).length - 1].getAttribute("display")).toBe("none");
  });

  it("an intersection disappears when the geometry stops allowing it, and comes back", () => {
    const scene = [fp(0, 20, 50), fp(1, 80, 50), obj(2, "Segment", [0, 1]), fp(3, 150, 20), fp(4, 150, 80), obj(5, "Line", [3, 4]),
      obj(6, "LinearLinearIntersection", [2, 5])];
    const { div, svg } = mount(scene, {}, { ...UNIT, interactive: true });
    const dots = () => [...svg().querySelectorAll("circle")].filter((c) => c.getAttribute("r") === "4");
    expect(dots()[4].getAttribute("display")).toBe("none"); // the segment stops at x=80, the line is at x=150
    drag(hits(div)[1], ...px(170, 50));
    expect(dots()[4].getAttribute("display")).toBeNull();
    expect(attr(dots()[4], "cx")).toBe(150);
    drag(hits(div)[1], ...px(100, 50));
    expect(dots()[4].getAttribute("display")).toBe("none");
  });
});

describe("dragValues", () => {
  const clip: [number, number, number, number] = [0, 0, 100, 100];
  const world = (objects: ReturnType<typeof fp>[]) => {
    const { diagram, computed } = load(objects);
    const byId = new Map(diagram.objects.map((o, i) => [o.id, computed[i]]));
    return { o: (i: number) => diagram.objects[i], parent: (id: number) => byId.get(id) };
  };

  it("clamps a free point to the clip rectangle, each coordinate independently", () => {
    const w = world([fp(0, 5, 5)]);
    expect(dragValues(w.o(0), w.parent, 150, 50, clip)).toEqual([100, 50]);
    expect(dragValues(w.o(0), w.parent, -3, -4, clip)).toEqual([0, 0]);
  });

  describe("semi-free points", () => {
    const base = [fp(0, 20, 20), fp(1, 60, 20)];

    it("projects the pointer onto a line (closest parameter, unclamped)", () => {
      const w = world([...base, obj(2, "Line", [0, 1]), obj(3, "FreePointOnLine", [2])]);
      const [t] = dragValues(w.o(3), w.parent, 40, 90, clip)!;
      expect(t).toBeCloseTo(0.5, 12);
      expect(dragValues(w.o(3), w.parent, 100, 90, clip)![0]).toBeCloseTo(2, 12); // point (100,20): inside the clip
    });

    it("clamps to a ray's start and to a segment's ends", () => {
      const w = world([...base, obj(2, "Ray", [0, 1]), obj(3, "FreePointOnRay", [2]), obj(4, "Segment", [0, 1]),
        obj(5, "FreePointOnSegment", [4])]);
      expect(dragValues(w.o(3), w.parent, 0, 50, clip)).toEqual([0]);
      expect(dragValues(w.o(5), w.parent, 0, 50, clip)).toEqual([0]);
      expect(dragValues(w.o(5), w.parent, 90, 50, clip)).toEqual([1]);
    });

    it("ignores the move when the projected point would leave the clip rectangle", () => {
      const w = world([...base, obj(2, "Line", [0, 1]), obj(3, "FreePointOnLine", [2]), obj(4, "Ray", [0, 1]),
        obj(5, "FreePointOnRay", [4])]);
      expect(dragValues(w.o(3), w.parent, 500, 20, clip)).toBeNull();
      expect(dragValues(w.o(5), w.parent, 500, 20, clip)).toBeNull();
      expect(dragValues(w.o(3), w.parent, -500, 20, clip)).toBeNull();
    });

    it("projects onto a circle with atan2, and ignores moves that leave the clip rectangle", () => {
      const w = world([fp(0, 50, 50), fp(1, 80, 50), obj(2, "Circle", [0, 1]), obj(3, "FreePointOnCircle", [2]),
        fp(4, 90, 50), fp(5, 130, 50), obj(6, "Circle", [4, 5]), obj(7, "FreePointOnCircle", [6])]);
      const [theta] = dragValues(w.o(3), w.parent, 50, 200, clip)!;
      expect(theta).toBeCloseTo(Math.PI / 2, 12);
      expect(dragValues(w.o(3), w.parent, 0, 50, clip)![0]).toBeCloseTo(Math.PI, 12);
      expect(dragValues(w.o(7), w.parent, 500, 50, clip)).toBeNull(); // (130, 50) is outside
      expect(dragValues(w.o(7), w.parent, 50, 50, clip)![0]).toBeCloseTo(Math.PI, 12); // (50, 50) is inside
    });

    it("does nothing when the parent is undefined", () => {
      const w = world([fp(0, 1, 1), obj(1, "Line", [0, 9]), obj(2, "FreePointOnLine", [1])]);
      expect(dragValues(w.o(2), w.parent, 5, 5, clip)).toBeNull();
    });
  });

  it("a semi-free point stays at its last valid position when a move is ignored (end to end)", () => {
    const scene = [fp(0, 50, 50), fp(1, 120, 50), obj(2, "Ray", [0, 1]), obj(3, "FreePointOnRay", [2], { t: 0.5 })];
    const { div, svg, changes } = mount(scene, {}, { ...UNIT, interactive: true });
    drag(hits(div)[2], ...px(100, 50), true);
    expect(changes[changes.length - 1]).toEqual({ id: 3, x: 100, y: 50 });
    pointer(hits(div)[2], "pointermove", ...px(900, 50)); // projects to x = 900: outside the clip, ignored
    expect(changes).toHaveLength(1);
    const dot = [...svg().querySelectorAll("circle")].filter((c) => c.getAttribute("r") === "4")[2];
    expect(attr(dot, "cx")).toBe(100);
  });
});
