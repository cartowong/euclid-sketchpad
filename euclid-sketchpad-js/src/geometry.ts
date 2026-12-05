import type { Computed, DefinedOf, FreeValues, Kind, LinearType, Meta, ObjectDef } from "./types";

export const EPS = 1e-5;

export function kindOf(type: ObjectDef["type"]): Kind {
  switch (type) {
    case "Line": case "Ray": case "Segment": case "ParallelLine": case "PerpendicularLine":
      return "linear";
    case "Circle": return "circle";
    case "Angle": return "angle";
    case "Region": return "region";
    default: return "point";
  }
}

const point = (x: number, y: number): Computed => ({ defined: true, kind: "point", x, y });

const linear = (x1: number, y1: number, x2: number, y2: number, linearType: LinearType): Computed => ({
  defined: true, kind: "linear", x1, y1, x2, y2, linearType,
});

/** Closest parameter on the infinite line through (x1,y1)-(x2,y2): 0 at the first point, 1 at the second. */
export function closestParameter(px: number, py: number, l: DefinedOf<"linear">): number {
  const dx = l.x2 - l.x1;
  const dy = l.y2 - l.y1;
  const lenSq = dx * dx + dy * dy;
  return lenSq === 0 ? 0 : ((px - l.x1) * dx + (py - l.y1) * dy) / lenSq;
}

function inRange(t: number, type: LinearType): boolean {
  if (type === "line") return true;
  return type === "ray" ? t >= -EPS : t >= -EPS && t <= 1 + EPS;
}

function lineCircle(l: DefinedOf<"linear">, c: DefinedOf<"circle">): [number, number][] {
  const dx = l.x2 - l.x1;
  const dy = l.y2 - l.y1;
  const fx = l.x1 - c.cx;
  const fy = l.y1 - c.cy;
  const a = dx * dx + dy * dy;
  if (a < EPS * EPS) return [];
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * (fx * fx + fy * fy - c.r * c.r);
  if (disc < -EPS) return [];
  const root = Math.sqrt(Math.max(disc, 0));
  const t1 = (-b - root) / (2 * a);
  const t2 = (-b + root) / (2 * a);
  const out: [number, number][] = [[l.x1 + t1 * dx, l.y1 + t1 * dy]];
  if (Math.abs(t1 - t2) > EPS) out.push([l.x1 + t2 * dx, l.y1 + t2 * dy]);
  return out;
}

function circleCircle(c1: DefinedOf<"circle">, c2: DefinedOf<"circle">): [number, number][] {
  const dx = c2.cx - c1.cx;
  const dy = c2.cy - c1.cy;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < EPS || d > c1.r + c2.r + EPS || d < Math.abs(c1.r - c2.r) - EPS) return [];
  const a = (c1.r * c1.r - c2.r * c2.r + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(c1.r * c1.r - a * a, 0));
  const mx = c1.cx + (a * dx) / d;
  const my = c1.cy + (a * dy) / d;
  if (h < EPS) return [[mx, my]];
  const px = (-dy / d) * h;
  const py = (dx / d) * h;
  return [[mx + px, my + py], [mx - px, my - py]];
}

/** Which side of the reference direction a candidate lies on: +1 or -1. */
function assignSign(ix: number, iy: number, refX: number, refY: number, dx: number, dy: number): number {
  return (ix - refX) * dy - (iy - refY) * dx >= 0 ? 1 : -1;
}

/**
 * Computes every object from the free data, in ascending id order.
 * `free` holds the current values; objects missing from it use their saved values.
 */
export function computeAll(objects: ObjectDef[], free?: FreeValues): Computed[] {
  const byId = new Map<number, Computed>();
  const result: Computed[] = [];

  const pt = (id: number) => {
    const c = byId.get(id);
    return c?.defined && c.kind === "point" ? c : undefined;
  };
  const lin = (id: number) => {
    const c = byId.get(id);
    return c?.defined && c.kind === "linear" ? c : undefined;
  };
  const circ = (id: number) => {
    const c = byId.get(id);
    return c?.defined && c.kind === "circle" ? c : undefined;
  };

  for (const o of objects) {
    const undef: Computed = { defined: false, kind: kindOf(o.type) };
    let c: Computed = undef;
    const v = free?.get(o.id);

    switch (o.type) {
      case "FreePoint":
        c = point(v?.[0] ?? o.x, v?.[1] ?? o.y);
        break;
      case "FreePointOnLine":
      case "FreePointOnRay":
      case "FreePointOnSegment": {
        const l = lin(o.parent);
        if (!l) break;
        let t = v?.[0] ?? o.t;
        if (o.type === "FreePointOnRay") t = Math.max(t, 0);
        if (o.type === "FreePointOnSegment") t = Math.min(Math.max(t, 0), 1);
        c = point(l.x1 + t * (l.x2 - l.x1), l.y1 + t * (l.y2 - l.y1));
        break;
      }
      case "FreePointOnCircle": {
        const k = circ(o.parent);
        if (!k) break;
        const theta = v?.[0] ?? o.theta;
        c = point(k.cx + k.r * Math.cos(theta), k.cy + k.r * Math.sin(theta));
        break;
      }
      case "Midpoint": {
        const a = pt(o.parents[0]);
        const b = pt(o.parents[1]);
        if (a && b) c = point((a.x + b.x) / 2, (a.y + b.y) / 2);
        break;
      }
      case "ReflectionPoint": {
        const p = pt(o.parents[0]);
        const l = lin(o.parents[1]);
        if (!p || !l) break;
        const dx = l.x2 - l.x1;
        const dy = l.y2 - l.y1;
        if (dx * dx + dy * dy === 0) break;
        const t = closestParameter(p.x, p.y, l);
        c = point(2 * (l.x1 + t * dx) - p.x, 2 * (l.y1 + t * dy) - p.y);
        break;
      }
      case "Line":
      case "Ray":
      case "Segment": {
        const a = pt(o.parents[0]);
        const b = pt(o.parents[1]);
        if (a && b) c = linear(a.x, a.y, b.x, b.y, o.type === "Line" ? "line" : o.type === "Ray" ? "ray" : "segment");
        break;
      }
      case "ParallelLine":
      case "PerpendicularLine": {
        const p = pt(o.parents[0]);
        const l = lin(o.parents[1]);
        if (!p || !l) break;
        const dx = l.x2 - l.x1;
        const dy = l.y2 - l.y1;
        if (dx === 0 && dy === 0) break;
        c = o.type === "ParallelLine"
          ? linear(p.x, p.y, p.x + dx, p.y + dy, "line")
          : linear(p.x, p.y, p.x - dy, p.y + dx, "line");
        break;
      }
      case "Circle": {
        const a = pt(o.parents[0]);
        const b = pt(o.parents[1]);
        if (a && b) c = { defined: true, kind: "circle", cx: a.x, cy: a.y, r: Math.hypot(b.x - a.x, b.y - a.y) };
        break;
      }
      case "Angle": {
        const a = pt(o.parents[0]);
        const vtx = pt(o.parents[1]);
        const e = pt(o.parents[2]);
        if (!a || !vtx || !e) break;
        const start = Math.atan2(a.y - vtx.y, a.x - vtx.x);
        let sweep = -(Math.atan2(e.y - vtx.y, e.x - vtx.x) - start);
        if (sweep <= 0) sweep += 2 * Math.PI;
        c = { defined: true, kind: "angle", vx: vtx.x, vy: vtx.y, start, sweep };
        break;
      }
      case "Region": {
        const points: [number, number][] = [];
        for (const id of o.pointIds) {
          const p = pt(id);
          if (!p) break;
          points.push([p.x, p.y]);
        }
        if (points.length === o.pointIds.length) c = { defined: true, kind: "region", points };
        break;
      }
      case "LinearLinearIntersection": {
        const l1 = lin(o.parents[0]);
        const l2 = lin(o.parents[1]);
        if (!l1 || !l2) break;
        const dx1 = l1.x2 - l1.x1;
        const dy1 = l1.y2 - l1.y1;
        const dx2 = l2.x2 - l2.x1;
        const dy2 = l2.y2 - l2.y1;
        const denom = dx1 * dy2 - dy1 * dx2;
        if (Math.abs(denom) < EPS) break;
        const s = ((l2.x1 - l1.x1) * dy2 - (l2.y1 - l1.y1) * dx2) / denom;
        const x = l1.x1 + s * dx1;
        const y = l1.y1 + s * dy1;
        if (inRange(paramOnLinear(x, y, l1), l1.linearType) && inRange(paramOnLinear(x, y, l2), l2.linearType)) {
          c = point(x, y);
        }
        break;
      }
      case "LinearCircleIntersection": {
        const l = lin(o.parents[0]);
        const k = circ(o.parents[1]);
        if (!l || !k) break;
        const found = lineCircle(l, k).filter(([x, y]) => inRange(paramOnLinear(x, y, l), l.linearType));
        const pick = found.length === 1
          ? found[0]
          : found.find(([x, y]) => assignSign(x, y, k.cx, k.cy, -(l.y2 - l.y1), l.x2 - l.x1) === o.sign);
        if (pick) c = point(pick[0], pick[1]);
        break;
      }
      case "CircleCircleIntersection": {
        const k1 = circ(o.parents[0]);
        const k2 = circ(o.parents[1]);
        if (!k1 || !k2) break;
        const found = circleCircle(k1, k2);
        const pick = found.length === 1
          ? found[0]
          : found.find(([x, y]) => assignSign(x, y, k1.cx, k1.cy, k2.cx - k1.cx, k2.cy - k1.cy) === o.sign);
        if (pick) c = point(pick[0], pick[1]);
        break;
      }
    }
    byId.set(o.id, c);
    result.push(c);
  }
  return result;
}

/** Like closestParameter, but 0 for a degenerate linear (the app's rule for intersection range tests). */
function paramOnLinear(px: number, py: number, l: DefinedOf<"linear">): number {
  const dx = l.x2 - l.x1;
  const dy = l.y2 - l.y1;
  const lenSq = dx * dx + dy * dy;
  return lenSq < EPS * EPS ? 0 : ((px - l.x1) * dx + (py - l.y1) * dy) / lenSq;
}

/** Where an object's label is anchored, in math coordinates. */
export function labelAnchor(c: Computed, meta: Meta): [number, number] | null {
  if (!c.defined) return null;
  switch (c.kind) {
    case "point": return [c.x, c.y];
    case "linear": {
      const t = meta.labelAnchorT ?? (c.linearType === "ray" ? 0 : 0.5);
      return [c.x1 + t * (c.x2 - c.x1), c.y1 + t * (c.y2 - c.y1)];
    }
    case "circle": {
      const a = meta.labelAnchorAngle ?? Math.PI / 2;
      return [c.cx + c.r * Math.cos(a), c.cy + c.r * Math.sin(a)];
    }
    case "angle": return [c.vx, c.vy];
    case "region": {
      if (c.points.length === 0) return null;
      let x = 0;
      let y = 0;
      for (const p of c.points) { x += p[0]; y += p[1]; }
      return [x / c.points.length, y / c.points.length];
    }
  }
}
