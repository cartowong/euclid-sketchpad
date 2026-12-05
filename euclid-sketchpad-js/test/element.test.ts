import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { attr, drag } from "./dom";
import { file, fp, obj } from "./helpers";

const triangle = file([fp(0, 20, 20), fp(1, 120, 20), fp(2, 20, 80), obj(3, "Segment", [0, 1]), obj(4, "Midpoint", [0, 1])],
  { 0: { label: "A", labelVisible: true } });

type El = HTMLElement & { reset(): void };

function make(attrs: Record<string, string> = {}, inner = ""): El {
  const el = document.createElement("euclid-diagram") as El;
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  el.innerHTML = inner;
  return el;
}

const inline = (data: unknown) => `<script type="application/json">${JSON.stringify(data)}</script>`;
const svgOf = (el: Element) => el.shadowRoot!.querySelector("svg")!;
const settled = (el: Element) =>
  new Promise<Event>((resolve) => {
    el.addEventListener("load", resolve, { once: true });
    el.addEventListener("error", resolve, { once: true });
  });

/** Attaches the element and waits for its first load or error. */
async function mount(el: El): Promise<Event> {
  const done = settled(el);
  document.body.append(el);
  return done;
}

function stubFetch(body: string, status = 200) {
  const fetchMock = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  document.body.replaceChildren();
  vi.spyOn(console, "error").mockImplementation(() => {});
  if (!("setPointerCapture" in Element.prototype)) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: vi.fn(), configurable: true });
  }
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loading", () => {
  it("is registered as <euclid-diagram>, with a shadow root", () => {
    expect(customElements.get("euclid-diagram")).toBeDefined();
    const el = make();
    document.body.append(el);
    expect(el.shadowRoot).not.toBeNull();
  });

  it("fetches src and renders into its shadow DOM, then fires load", async () => {
    const fetchMock = stubFetch(JSON.stringify(triangle));
    const el = make({ src: "triangle.json", width: "300" });
    const event = await mount(el);
    expect(event.type).toBe("load");
    expect(fetchMock).toHaveBeenCalledWith("triangle.json");
    expect(svgOf(el).getAttribute("width")).toBe("300");
    expect(el.querySelector("svg")).toBeNull(); // nothing leaks into the light DOM
  });

  it("uses an inline JSON script when src is absent", async () => {
    const el = make({ width: "300" }, inline(triangle));
    expect((await mount(el)).type).toBe("load");
    expect(svgOf(el).querySelectorAll("circle")).toHaveLength(4);
  });

  it("prefers src over inline data", async () => {
    stubFetch(JSON.stringify(file([fp(0, 1, 1)])));
    const el = make({ src: "x.json" }, inline(triangle));
    await mount(el);
    expect(svgOf(el).querySelectorAll("circle")).toHaveLength(1);
  });

  it("fetches again when src changes", async () => {
    const fetchMock = stubFetch(JSON.stringify(triangle));
    const el = make({ src: "a.json" });
    await mount(el);
    const done = settled(el);
    el.setAttribute("src", "b.json");
    await done;
    expect(fetchMock).toHaveBeenLastCalledWith("b.json");
  });
});

describe("errors", () => {
  async function expectError(el: El, message: RegExp) {
    const event = (await mount(el)) as CustomEvent;
    expect(event.type).toBe("error");
    expect(event.detail.message).toMatch(message);
    const box = el.shadowRoot!.querySelector('[role="alert"]')!;
    expect(box.textContent).toMatch(message);
    expect(svgOf(el)).toBeNull();
    expect(console.error).toHaveBeenCalled();
  }

  it("shows a message, fires error and logs on a fetch failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expectError(make({ src: "x.json" }), /Failed to fetch/);
  });

  it("reports an HTTP error status", async () => {
    stubFetch("nope", 404);
    await expectError(make({ src: "missing.json" }), /404/);
  });

  it("reports malformed JSON", async () => {
    stubFetch("{not json");
    await expectError(make({ src: "x.json" }), /not valid JSON/);
  });

  it("reports a failed validation and an unknown object type", async () => {
    stubFetch(JSON.stringify({ ...triangle, appName: "Other" }));
    await expectError(make({ src: "x.json" }), /not a Euclid Sketchpad file/);
    stubFetch(JSON.stringify(file([{ id: 0, type: "Spiral" }])));
    await expectError(make({ src: "x.json" }), /Spiral/);
  });

  it("reports a missing src and inline script", async () => {
    await expectError(make(), /src/);
  });

  it("reports an invalid bounds attribute, and recovers when it is fixed", async () => {
    const el = make({ bounds: "1,2,3" }, inline(triangle));
    await expectError(el, /bounds/);
    const done = settled(el);
    el.setAttribute("bounds", "0,0,200,100");
    expect((await done).type).toBe("load");
    expect(svgOf(el)).not.toBeNull();
  });

  it("does not touch the page when the diagram is bad", async () => {
    stubFetch("[]");
    const el = make({ src: "x.json" });
    await mount(el);
    expect(document.body.querySelector("svg")).toBeNull();
  });
});

describe("attributes", () => {
  async function ready(attrs: Record<string, string>) {
    const el = make(attrs, inline(triangle));
    await mount(el);
    return el;
  }
  const rerender = async (el: El, change: () => void) => {
    const done = settled(el);
    change();
    await done;
  };

  it("width and height size the SVG; with both, the frame is expanded to the box", async () => {
    const w = await ready({ width: "400", bounds: "0,0,200,100" });
    expect([svgOf(w).getAttribute("width"), svgOf(w).getAttribute("height")]).toEqual(["400", "200"]);
    const h = await ready({ height: "100", bounds: "0,0,200,100" });
    expect([svgOf(h).getAttribute("width"), svgOf(h).getAttribute("height")]).toEqual(["200", "100"]);
    const both = await ready({ width: "400", height: "400", bounds: "0,0,200,100" });
    expect([svgOf(both).getAttribute("width"), svgOf(both).getAttribute("height")]).toEqual(["400", "400"]);
    // Frame [0,-50,200,150] at 2 px/unit: the point (20,20) is at x=40, y=(150-20)*2.
    const pt = svgOf(both).querySelector("circle")!;
    expect([attr(pt, "cx"), attr(pt, "cy")]).toEqual([40, 260]);
  });

  it("bounds overrides the computed frame", async () => {
    const el = await ready({ width: "200", bounds: "0,0,200,100" });
    const pt = svgOf(el).querySelector("circle")!;
    expect([attr(pt, "cx"), attr(pt, "cy")]).toEqual([20, 80]);
  });

  it("re-renders when an attribute changes", async () => {
    const el = await ready({ width: "200", bounds: "0,0,200,100" });
    await rerender(el, () => el.setAttribute("width", "400"));
    expect(svgOf(el).getAttribute("width")).toBe("400");
    await rerender(el, () => el.setAttribute("grid", ""));
    expect(svgOf(el).querySelector("line[stroke='#808080']")).not.toBeNull();
    await rerender(el, () => el.setAttribute("background", "white"));
    expect(svgOf(el).querySelector("rect")!.getAttribute("fill")).toBe("white");
    await rerender(el, () => el.setAttribute("alt", "A triangle"));
    expect(svgOf(el).querySelector("title")!.textContent).toBe("A triangle");
    await rerender(el, () => el.removeAttribute("grid"));
    expect(svgOf(el).querySelector("line[stroke='#808080']")).toBeNull();
  });

  it("coalesces several attribute changes into one render", async () => {
    const el = await ready({ width: "200" });
    const loads = vi.fn();
    el.addEventListener("load", loads);
    const done = settled(el);
    el.setAttribute("width", "300");
    el.setAttribute("grid", "");
    el.setAttribute("alt", "x");
    await done;
    await new Promise((r) => setTimeout(r, 0));
    expect(loads).toHaveBeenCalledTimes(1);
  });

  it("interactive toggles dragging", async () => {
    const el = await ready({ width: "200", bounds: "0,0,200,100" });
    expect(svgOf(el).querySelectorAll("circle[r='12']")).toHaveLength(0);
    await rerender(el, () => el.setAttribute("interactive", ""));
    expect(svgOf(el).querySelectorAll("circle[r='12']").length).toBeGreaterThan(0);
    await rerender(el, () => el.removeAttribute("interactive"));
    expect(svgOf(el).querySelectorAll("circle[r='12']")).toHaveLength(0);
  });

  it("ignores a width that is not a positive number", async () => {
    const el = await ready({ width: "wide", bounds: "0,0,200,100" });
    expect(svgOf(el).getAttribute("width")).toBe("300"); // no size and no layout: the 300px fallback
  });
});

describe("interaction events", () => {
  it("fires change with { id, x, y } while dragging, and reset() restores the saved positions", async () => {
    const el = make({ width: "200", bounds: "0,0,200,100", interactive: "" }, inline(triangle));
    await mount(el);
    const changes: unknown[] = [];
    el.addEventListener("change", (e) => changes.push((e as CustomEvent).detail));
    const root = el.shadowRoot!;
    const hitCircles = [...root.querySelectorAll<SVGCircleElement>("circle[r='12']")];
    drag(hitCircles[0], 50, 70);
    expect(changes).toEqual([{ id: 0, x: 50, y: 30 }]);
    const dot = () => root.querySelector("circle")!;
    expect([attr(dot(), "cx"), attr(dot(), "cy")]).toEqual([50, 70]);
    el.reset();
    expect([attr(dot(), "cx"), attr(dot(), "cy")]).toEqual([20, 80]);
  });

  it("reset() before anything is loaded does nothing", () => {
    expect(() => make().reset()).not.toThrow();
  });
});

describe("lifecycle", () => {
  it("renders again when re-attached, and cleans up when removed", async () => {
    const el = make({ width: "200" }, inline(triangle));
    await mount(el);
    el.remove();
    expect(svgOf(el)).toBeNull();
    expect((await mount(el)).type).toBe("load");
    expect(svgOf(el)).not.toBeNull();
  });
});
