import { DiagramView, type ChangeDetail } from "../src/view";
import { parseDiagram } from "../src/parse";
import type { Options } from "../src/types";
import { file, type Raw } from "./helpers";

/** Frame [0,0,200,100] drawn at 200x100 px: scale 1, so pixel = (x, 100 - y). */
export const UNIT: Options = { width: 200, height: 100, bounds: [0, 0, 200, 100] };

export function mount(objects: Raw[], metadata: Record<string, Raw> = {}, opts: Options = UNIT) {
  const div = document.createElement("div");
  document.body.append(div);
  const changes: ChangeDetail[] = [];
  const view = new DiagramView(div, parseDiagram(file(objects, metadata)), opts, (d) => changes.push(d));
  const svg = () => div.querySelector("svg")!;
  return { div, view, svg, changes };
}

export const attr = (e: Element | null | undefined, name: string) => Number(e!.getAttribute(name));

/** The hit circles, in ascending object id. */
export function hits(div: HTMLElement): SVGCircleElement[] {
  return [...(div.querySelector("svg")!.lastElementChild!.children as unknown as SVGCircleElement[])];
}

export function pointer(target: Element, type: string, x: number, y: number, init: { id?: number; button?: number } = {}) {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: init.button ?? 0 });
  Object.defineProperty(e, "pointerId", { value: init.id ?? 1 });
  target.dispatchEvent(e);
}

/** Presses on a hit circle, moves to pixel (x, y), and releases (unless `hold`). */
export function drag(hit: Element, x: number, y: number, hold = false) {
  pointer(hit, "pointerdown", attr(hit, "cx"), attr(hit, "cy"));
  pointer(hit, "pointermove", x, y);
  if (!hold) pointer(hit, "pointerup", x, y);
}
