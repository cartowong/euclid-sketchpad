export type ColorName = "black" | "brown" | "green" | "purple" | "red" | "yellow";
export type SizeName = "small" | "medium" | "large";
export type StrokeStyleName = "solid" | "dashed";
export type ThicknessName = "thin" | "normal" | "thick";

export interface Meta {
  visible: boolean;
  label: string | null;
  labelVisible: boolean;
  labelOffsetX: number;
  labelOffsetY: number;
  labelAnchorAngle: number | null;
  labelAnchorT: number | null;
  isLocked: boolean;
  color: ColorName;
  size: SizeName;
  strokeStyle: StrokeStyleName;
  strokeThickness: ThicknessName;
}

interface Base {
  id: number;
  meta: Meta;
}

export type TwoParentType =
  | "Midpoint"
  | "ReflectionPoint"
  | "Line"
  | "Ray"
  | "Segment"
  | "ParallelLine"
  | "PerpendicularLine"
  | "Circle"
  | "LinearLinearIntersection";

export type SemiFreeLinearType = "FreePointOnLine" | "FreePointOnRay" | "FreePointOnSegment";

/** A parsed and validated object. Only free data is stored; everything else is computed. */
export type ObjectDef = Base &
  (
    | { type: "FreePoint"; x: number; y: number }
    | { type: SemiFreeLinearType; parent: number; t: number }
    | { type: "FreePointOnCircle"; parent: number; theta: number }
    | { type: TwoParentType; parents: [number, number] }
    | { type: "LinearCircleIntersection" | "CircleCircleIntersection"; parents: [number, number]; sign: number }
    | { type: "Angle"; parents: [number, number, number] }
    | { type: "Region"; pointIds: number[] }
  );

/** A parsed diagram: objects in ascending id order. */
export interface Diagram {
  objects: ObjectDef[];
}

export type Kind = "point" | "linear" | "circle" | "angle" | "region";
export type LinearType = "line" | "ray" | "segment";

/** The result of computing one object from the current free data. */
export type Computed =
  | { defined: false; kind: Kind }
  | { defined: true; kind: "point"; x: number; y: number }
  | { defined: true; kind: "linear"; x1: number; y1: number; x2: number; y2: number; linearType: LinearType }
  | { defined: true; kind: "circle"; cx: number; cy: number; r: number }
  | { defined: true; kind: "angle"; vx: number; vy: number; start: number; sweep: number }
  | { defined: true; kind: "region"; points: [number, number][] };

export type DefinedOf<K extends Kind> = Extract<Computed, { defined: true; kind: K }>;

/** Free data per free object id: [x, y] for FreePoint, [t] for points on a linear, [theta] on a circle. */
export type FreeValues = Map<number, number[]>;

/** minX, minY, maxX, maxY in math coordinates. */
export type Bounds = [number, number, number, number];

export interface Options {
  width?: number;
  height?: number;
  interactive?: boolean;
  bounds?: Bounds;
  grid?: boolean;
  background?: string;
  alt?: string;
}
