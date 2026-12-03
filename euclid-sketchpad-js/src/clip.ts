import type { Bounds } from "./types";

/** Lines and rays are extended this far (math units) before clipping, as in the app. */
export const LINE_EXTENT = 100000;
export const ARROWHEAD_SIZE = 8;
export const CLIP_MARGIN = 0.02;

/** The frame inset by `fraction` of each dimension on every side. */
export function inset(b: Bounds, fraction: number): Bounds {
  const mx = (b[2] - b[0]) * fraction;
  const my = (b[3] - b[1]) * fraction;
  return [b[0] + mx, b[1] + my, b[2] - mx, b[3] - my];
}

/** Liang-Barsky clipping of the segment (x1,y1)-(x2,y2) to a rectangle; null if fully outside. */
export function clipLine(
  x1: number, y1: number, x2: number, y2: number, rect: Bounds,
): [number, number, number, number] | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - rect[0], rect[2] - x1, y1 - rect[1], rect[3] - y1];
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return null;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

const TAU = 2 * Math.PI;

function normalize(a: number): number {
  const r = a % TAU;
  return r < 0 ? r + TAU : r;
}

/**
 * The parts of a circle inside a rectangle, as [start, sweep] pairs in radians,
 * counter-clockwise from the positive x axis (y up). A single sweep of 2π means the whole circle.
 */
export function clipCircle(cx: number, cy: number, r: number, rect: Bounds): [number, number][] {
  const [xmin, ymin, xmax, ymax] = rect;
  if (r <= 0) return [];
  if (cx + r < xmin || cx - r > xmax || cy + r < ymin || cy - r > ymax) return [];
  if (cx - r >= xmin && cx + r <= xmax && cy - r >= ymin && cy + r <= ymax) return [[0, TAU]];

  const angles: number[] = [];
  for (const ex of [xmin, xmax]) {
    const dx = ex - cx;
    if (Math.abs(dx) > r) continue;
    const dy = Math.sqrt(r * r - dx * dx);
    if (cy + dy >= ymin && cy + dy <= ymax) angles.push(normalize(Math.atan2(dy, dx)));
    if (cy - dy >= ymin && cy - dy <= ymax && Math.abs(dy) > 1e-12) angles.push(normalize(Math.atan2(-dy, dx)));
  }
  for (const ey of [ymin, ymax]) {
    const dy = ey - cy;
    if (Math.abs(dy) > r) continue;
    const dx = Math.sqrt(r * r - dy * dy);
    if (cx + dx >= xmin && cx + dx <= xmax) angles.push(normalize(Math.atan2(dy, dx)));
    if (cx - dx >= xmin && cx - dx <= xmax && Math.abs(dx) > 1e-12) angles.push(normalize(Math.atan2(dy, -dx)));
  }

  if (angles.length === 0) {
    // The circle crosses no edge: it either encloses the rectangle or lies outside it.
    return cx + r >= xmin && cx + r <= xmax && cy >= ymin && cy <= ymax ? [[0, TAU]] : [];
  }

  angles.sort((a, b) => a - b);
  const unique = [angles[0]];
  for (const a of angles) if (a - unique[unique.length - 1] > 1e-9) unique.push(a);

  const arcs: [number, number][] = [];
  const tol = 1e-9;
  unique.forEach((a1, i) => {
    const a2 = i + 1 < unique.length ? unique[i + 1] : unique[0] + TAU;
    const mid = (a1 + a2) / 2;
    const mx = cx + r * Math.cos(mid);
    const my = cy + r * Math.sin(mid);
    if (mx >= xmin - tol && mx <= xmax + tol && my >= ymin - tol && my <= ymax + tol) arcs.push([a1, a2 - a1]);
  });
  return arcs;
}

/** Arrowhead triangle with its tip at (tx,ty) pointing along the unit vector (ux,uy): tip, base1, base2. */
export function arrowhead(tx: number, ty: number, ux: number, uy: number): [number, number][] {
  const bx = tx - ux * ARROWHEAD_SIZE;
  const by = ty - uy * ARROWHEAD_SIZE;
  const w = ARROWHEAD_SIZE * 0.4;
  return [[tx, ty], [bx - uy * w, by + ux * w], [bx + uy * w, by - ux * w]];
}

/** Grid spacing for about 50 pixels between lines: 1, 2 or 5 times a power of ten. */
export function gridSpacing(pixelsPerUnit: number): number {
  const raw = 50 / pixelsPerUnit;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const n = raw / magnitude;
  return n < 2 ? magnitude : n < 5 ? 2 * magnitude : 5 * magnitude;
}
