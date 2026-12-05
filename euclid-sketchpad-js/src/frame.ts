import { CLIP_MARGIN, inset } from "./clip";
import type { Bounds, Computed, Diagram, Options } from "./types";

const AUTO_FIT_MARGIN = 0.08;

/** The frame that shows the saved diagram: the app's auto-fit export rule. */
export function autoFit(diagram: Diagram, computed: Computed[]): Bounds {
  const byId = new Map(diagram.objects.map((o, i) => [o.id, computed[i]]));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const include = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  const includeParents = (ids: number[]) => {
    for (const id of ids) {
      const p = byId.get(id);
      if (p?.defined && p.kind === "point") include(p.x, p.y);
    }
  };

  diagram.objects.forEach((o, i) => {
    const c = computed[i];
    if (!o.meta.visible || o.meta.isLocked || !c.defined) return;
    if (c.kind === "point") include(c.x, c.y);
    else if (c.kind === "circle") {
      include(c.cx + c.r, c.cy);
      include(c.cx - c.r, c.cy);
      include(c.cx, c.cy + c.r);
      include(c.cx, c.cy - c.r);
    } else if (c.kind === "linear") {
      includeParents("parents" in o ? o.parents : []);
    } else if (c.kind === "region" && o.type === "Region") includeParents(o.pointIds);
  });

  if (minX > maxX) return [-100, -100, 100, 100];
  if (maxX - minX < 1e-9) { minX -= 50; maxX += 50; }
  if (maxY - minY < 1e-9) { minY -= 50; maxY += 50; }
  const mx = (maxX - minX) * AUTO_FIT_MARGIN;
  const my = (maxY - minY) * AUTO_FIT_MARGIN;
  return [minX - mx, minY - my, maxX + mx, maxY + my];
}

/** Parses the `bounds` attribute "minX,minY,maxX,maxY"; undefined if it is not a valid rectangle. */
export function parseBounds(text: string): Bounds | undefined {
  const n = text.split(",").map((s) => (s.trim() === "" ? NaN : Number(s)));
  return n.length === 4 && n.every(Number.isFinite) && n[2] > n[0] && n[3] > n[1] ? (n as Bounds) : undefined;
}

/** Widens the frame about its centre, in math space, until its aspect ratio is `aspect` (width / height). */
export function expandToAspect(b: Bounds, aspect: number): Bounds {
  const w = b[2] - b[0];
  const h = b[3] - b[1];
  if (w / h < aspect) {
    const grow = (h * aspect - w) / 2;
    return [b[0] - grow, b[1], b[2] + grow, b[3]];
  }
  const grow = (w / aspect - h) / 2;
  return [b[0], b[1] - grow, b[2], b[3] + grow];
}

/**
 * The frame to draw, and the largest size in CSS pixels it may occupy.
 * `available` is the container's width (undefined or 0 if unknown).
 */
export function layout(
  frame: Bounds, opts: Pick<Options, "width" | "height">, available?: number,
): { frame: Bounds; width: number; height: number } {
  const { width, height } = opts;
  let w: number;
  let h: number;
  if (width && height) {
    frame = expandToAspect(frame, width / height);
    w = width;
    h = height;
  } else {
    const aspect = (frame[2] - frame[0]) / (frame[3] - frame[1]);
    w = width ?? (height ? height * aspect : available || 300);
    h = height ?? w / aspect;
  }
  if (available && available < w) {
    h = (h * available) / w;
    w = available;
  }
  return { frame, width: w, height: h };
}

/** Maps math coordinates to pixels for a frame drawn at a given size. */
export interface View {
  scale: number;
  tx(x: number): number;
  ty(y: number): number;
  /** Pixel position back to math coordinates. */
  fromPixel(px: number, py: number): [number, number];
  /** The frame inset by 2%: lines are clipped to it and dragged points kept inside it. */
  clip: Bounds;
  frame: Bounds;
  width: number;
  height: number;
}

export function makeView(frame: Bounds, width: number, height: number): View {
  const scale = Math.min(width / (frame[2] - frame[0]), height / (frame[3] - frame[1]));
  return {
    scale,
    tx: (x) => (x - frame[0]) * scale,
    ty: (y) => (frame[3] - y) * scale,
    fromPixel: (px, py) => [frame[0] + px / scale, frame[3] - py / scale],
    clip: inset(frame, CLIP_MARGIN),
    frame,
    width,
    height,
  };
}
