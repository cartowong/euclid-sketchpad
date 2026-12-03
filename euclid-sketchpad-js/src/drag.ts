import { closestParameter } from "./geometry";
import type { Bounds, Computed, ObjectDef } from "./types";

const inside = (x: number, y: number, r: Bounds) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * The new free values for a draggable point moved towards the math position (mx, my), or null if the move
 * must be ignored. Free points are clamped to `clip`; points on a line, ray, segment or circle are
 * projected onto their parent and the move is ignored if the result would leave `clip`.
 * `parent` returns the computed parent.
 */
export function dragValues(
  o: ObjectDef, parent: (id: number) => Computed | undefined, mx: number, my: number, clip: Bounds,
): number[] | null {
  switch (o.type) {
    case "FreePoint":
      return [clamp(mx, clip[0], clip[2]), clamp(my, clip[1], clip[3])];
    case "FreePointOnLine":
    case "FreePointOnRay":
    case "FreePointOnSegment": {
      const l = parent(o.parent);
      if (!l?.defined || l.kind !== "linear") return null;
      let t = closestParameter(mx, my, l);
      if (o.type === "FreePointOnRay") t = Math.max(t, 0);
      if (o.type === "FreePointOnSegment") t = clamp(t, 0, 1);
      return inside(l.x1 + t * (l.x2 - l.x1), l.y1 + t * (l.y2 - l.y1), clip) ? [t] : null;
    }
    case "FreePointOnCircle": {
      const c = parent(o.parent);
      if (!c?.defined || c.kind !== "circle") return null;
      const theta = Math.atan2(my - c.cy, mx - c.cx);
      return inside(c.cx + c.r * Math.cos(theta), c.cy + c.r * Math.sin(theta), clip) ? [theta] : null;
    }
    default:
      return null;
  }
}
