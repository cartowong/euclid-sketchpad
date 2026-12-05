import { arrowhead, clipCircle, clipLine, gridSpacing, LINE_EXTENT } from "./clip";
import type { View } from "./frame";
import { kindOf, labelAnchor } from "./geometry";
import type { Computed, Diagram, Meta, ObjectDef, Options } from "./types";

const SVG_NS = "http://www.w3.org/2000/svg";
const COLORS = {
  black: "#000000", brown: "#795548", green: "#4CAF50", purple: "#9C27B0", red: "#F44336", yellow: "#FFEB3B",
};
const POINT_RADIUS = { small: 3, medium: 4, large: 6 };
const ANGLE_RADIUS = { small: 20, medium: 25, large: 30 };
const STROKE_WIDTH = { thin: 1, normal: 2, thick: 3 };
const FONT_SIZE = 12;
/** Distance from a label's top-anchored position to its baseline for the 12px font, as in the app's export. */
const BASELINE_SHIFT = 9.07;
export const HIT_RADIUS = 12;

const f = (n: number) => n.toFixed(2);

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) node.setAttribute(k, String(attrs[k]));
  return node;
}

export const isDraggable = (o: ObjectDef): boolean =>
  (o.type === "FreePoint" || o.type.startsWith("FreePointOn")) && o.meta.visible && !o.meta.isLocked;

export interface Scene {
  svg: SVGSVGElement;
  /** Moves the elements to match freshly computed geometry. */
  update(computed: Computed[]): void;
  /** Invisible grab targets, by object id (only when interactive). */
  hits: Map<number, SVGCircleElement>;
}

type Updater = (c: Computed) => void;

function show(node: Element, visible: boolean) {
  if (visible) node.removeAttribute("display");
  else node.setAttribute("display", "none");
}

function strokeAttrs(meta: Meta) {
  const a: Record<string, string | number> = {
    stroke: COLORS[meta.color], "stroke-width": STROKE_WIDTH[meta.strokeThickness], fill: "none",
  };
  if (meta.strokeStyle === "dashed") a["stroke-dasharray"] = "6 4";
  return a;
}

function arcPath(cx: number, cy: number, r: number, start: number, sweep: number, move: boolean): string {
  // Screen y points down, so counter-clockwise (positive sweep) subtracts the sine; SVG sweep-flag 0 is counter-clockwise.
  const end = start + sweep;
  const x1 = cx + r * Math.cos(start);
  const y1 = cy - r * Math.sin(start);
  const x2 = cx + r * Math.cos(end);
  const y2 = cy - r * Math.sin(end);
  const arc = `A ${f(r)} ${f(r)} 0 ${Math.abs(sweep) > Math.PI ? 1 : 0} ${sweep < 0 ? 1 : 0} ${f(x2)} ${f(y2)}`;
  return `${move ? `M ${f(x1)} ${f(y1)} ` : ""}${arc}`;
}

function buildGrid(view: View): SVGGElement {
  const g = el("g");
  const spacing = gridSpacing(view.scale);
  const [minX, minY, maxX, maxY] = view.frame;
  const add = (vertical: boolean, at: number, axis: boolean) => {
    const p = vertical ? view.tx(at) : view.ty(at);
    if (p < 0 || p > (vertical ? view.width : view.height)) return;
    g.append(el("line", {
      x1: vertical ? f(p) : 0, y1: vertical ? 0 : f(p),
      x2: vertical ? f(p) : view.width, y2: vertical ? view.height : f(p),
      stroke: axis ? "#808080" : "#d9d9d9", "stroke-width": axis ? 1 : 0.5,
    }));
  };
  for (let k = Math.floor(minX / spacing); k * spacing <= maxX; k++) add(true, k * spacing, Math.abs(k) < 0.01);
  for (let k = Math.floor(minY / spacing); k * spacing <= maxY; k++) add(false, k * spacing, Math.abs(k) < 0.01);
  return g;
}

function regionNode(o: ObjectDef & { type: "Region" }, view: View): [Element, Updater] {
  const node = el("polygon", { fill: COLORS[o.meta.color], "fill-opacity": 0.3, stroke: "none" });
  return [node, (c) => {
    const ok = c.defined && c.kind === "region" && c.points.length >= 3;
    show(node, ok);
    if (ok) node.setAttribute("points", c.points.map((p) => `${f(view.tx(p[0]))},${f(view.ty(p[1]))}`).join(" "));
  }];
}

function angleNode(o: ObjectDef, view: View): [Element, Updater] {
  const color = COLORS[o.meta.color];
  const r = ANGLE_RADIUS[o.meta.size];
  const node = el("path", {
    fill: color, "fill-opacity": 0.3, stroke: color, "stroke-opacity": 0.7, "stroke-width": 1,
  });
  return [node, (c) => {
    show(node, c.defined);
    if (!c.defined || c.kind !== "angle") return;
    const cx = view.tx(c.vx);
    const cy = view.ty(c.vy);
    // Clockwise on screen. Two half arcs, so a full 360 degree sweep still draws.
    const half = -c.sweep / 2;
    const x1 = cx + r * Math.cos(c.start);
    const y1 = cy - r * Math.sin(c.start);
    node.setAttribute("d",
      `M ${f(cx)} ${f(cy)} L ${f(x1)} ${f(y1)} ${arcPath(cx, cy, r, c.start, half, false)} ` +
      `${arcPath(cx, cy, r, c.start + half, half, false)} Z`);
  }];
}

function linearNode(o: ObjectDef, view: View): [Element, Updater] {
  const g = el("g");
  const color = COLORS[o.meta.color];
  const line = el("line", strokeAttrs(o.meta));
  g.append(line);
  const arrows = o.type === "Segment" ? [] : [el("polygon", { fill: color }), el("polygon", { fill: color })];
  g.append(...arrows);
  return [g, (c) => {
    if (!c.defined || c.kind !== "linear") return show(g, false);
    const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    const ux = (c.x2 - c.x1) / len;
    const uy = (c.y2 - c.y1) / len;
    const from = c.linearType === "line" ? -LINE_EXTENT : 0;
    const seg = len === 0 ? null
      : c.linearType === "segment" ? [c.x1, c.y1, c.x2, c.y2]
      : clipLine(c.x1 + ux * from, c.y1 + uy * from, c.x1 + ux * LINE_EXTENT, c.y1 + uy * LINE_EXTENT, view.clip);
    show(g, seg !== null);
    if (!seg) return;
    const [x1, y1, x2, y2] = [view.tx(seg[0]), view.ty(seg[1]), view.tx(seg[2]), view.ty(seg[3])];
    line.setAttribute("x1", f(x1));
    line.setAttribute("y1", f(y1));
    line.setAttribute("x2", f(x2));
    line.setAttribute("y2", f(y2));
    const d = Math.hypot(x2 - x1, y2 - y1);
    // The far end always has an arrowhead; the start has one only on a line.
    arrows.forEach((a, i) => {
      show(a, d > 0 && (i === 0 || c.linearType === "line"));
      if (d === 0) return;
      const s = i === 0 ? 1 : -1;
      const tip = i === 0 ? [x2, y2] : [x1, y1];
      a.setAttribute("points",
        arrowhead(tip[0], tip[1], (s * (x2 - x1)) / d, (s * (y2 - y1)) / d)
          .map((p) => `${f(p[0])},${f(p[1])}`).join(" "));
    });
  }];
}

function circleNode(o: ObjectDef, view: View): [Element, Updater] {
  const node = el("path", strokeAttrs(o.meta));
  return [node, (c) => {
    show(node, c.defined);
    if (!c.defined || c.kind !== "circle") return;
    const arcs = clipCircle(c.cx, c.cy, c.r, view.clip);
    show(node, arcs.length > 0);
    const cx = view.tx(c.cx);
    const cy = view.ty(c.cy);
    const r = c.r * view.scale;
    node.setAttribute("d", arcs.length === 1 && arcs[0][1] > 2 * Math.PI - 1e-4
      ? `M ${f(cx + r)} ${f(cy)} A ${f(r)} ${f(r)} 0 0 0 ${f(cx - r)} ${f(cy)} A ${f(r)} ${f(r)} 0 0 0 ${f(cx + r)} ${f(cy)}`
      : arcs.map(([s, sw]) => arcPath(cx, cy, r, s, sw, true)).join(" "));
  }];
}

/** Builds the SVG for a diagram at a given view. Call `update` to fill in (and later move) the geometry. */
export function buildScene(diagram: Diagram, view: View, opts: Options): Scene {
  const svg = el("svg", {
    xmlns: SVG_NS, width: view.width, height: view.height, viewBox: `0 0 ${view.width} ${view.height}`,
    role: "img",
  });
  svg.style.display = "block";
  if (opts.alt) {
    const title = el("title");
    title.textContent = opts.alt;
    svg.append(title);
  }
  if (opts.background) svg.append(el("rect", { width: view.width, height: view.height, fill: opts.background }));
  if (opts.grid) svg.append(buildGrid(view));

  const shown = diagram.objects.map((o, i) => ({ o, i })).filter(({ o }) => o.meta.visible && !o.meta.isLocked);
  const updaters: [number, Updater][] = [];
  const layer = (build: (o: ObjectDef) => [Element, Updater] | null, filter: (o: ObjectDef) => boolean) => {
    const g = el("g");
    for (const { o, i } of shown) {
      if (!filter(o)) continue;
      const built = build(o);
      if (!built) continue;
      g.append(built[0]);
      updaters.push([i, built[1]]);
    }
    svg.append(g);
  };

  layer((o) => regionNode(o as ObjectDef & { type: "Region" }, view), (o) => o.type === "Region");
  layer((o) => angleNode(o, view), (o) => o.type === "Angle");
  layer((o) => (o.type === "Circle" ? circleNode(o, view) : linearNode(o, view)),
    (o) => kindOf(o.type) === "linear" || o.type === "Circle");
  layer((o) => {
    const node = el("circle", { r: POINT_RADIUS[o.meta.size], fill: COLORS[o.meta.color] });
    return [node, (c) => {
      show(node, c.defined);
      if (c.defined && c.kind === "point") {
        node.setAttribute("cx", f(view.tx(c.x)));
        node.setAttribute("cy", f(view.ty(c.y)));
      }
    }];
  }, (o) => kindOf(o.type) === "point");

  layer((o) => {
    if (!o.meta.labelVisible || o.meta.label === null) return null;
    const node = el("text", { "font-size": FONT_SIZE, "font-family": "system-ui, sans-serif", fill: "black" });
    node.textContent = o.meta.label;
    return [node, (c) => {
      const a = labelAnchor(c, o.meta);
      show(node, a !== null);
      if (!a) return;
      node.setAttribute("x", f(view.tx(a[0]) + o.meta.labelOffsetX));
      node.setAttribute("y", f(view.ty(a[1]) - o.meta.labelOffsetY + BASELINE_SHIFT));
    }];
  }, () => true);

  const hits = new Map<number, SVGCircleElement>();
  if (opts.interactive) {
    const g = el("g");
    for (const { o, i } of shown) {
      if (!isDraggable(o)) continue;
      const hit = el("circle", { r: HIT_RADIUS, fill: "transparent" });
      hit.style.cursor = "grab";
      hit.style.touchAction = "none";
      g.append(hit);
      hits.set(o.id, hit);
      updaters.push([i, (c) => {
        show(hit, c.defined);
        if (c.defined && c.kind === "point") {
          hit.setAttribute("cx", f(view.tx(c.x)));
          hit.setAttribute("cy", f(view.ty(c.y)));
        }
      }]);
    }
    svg.append(g);
  }

  return { svg, hits, update: (computed) => updaters.forEach(([i, u]) => u(computed[i])) };
}
