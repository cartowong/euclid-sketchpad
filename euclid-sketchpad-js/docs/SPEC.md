# euclid-sketchpad-js — Specification

The agreed design for a JavaScript library that renders Euclid Sketchpad diagram files on web pages. Paths starting with `src/` or `docs/` refer to the main project at the repository root; other paths are relative to `euclid-sketchpad-js/`.

## 1. Scope

**In scope (v1)**

- Read a diagram JSON file saved by the app and draw it as inline SVG.
- Static mode, and an interactive mode where free and semi-free points can be dragged and all dependent objects follow.
- All 18 object types and all per-object styles.
- A `<euclid-diagram>` custom element and a small imperative JS API.

**Out of scope (v1)**

- Editing, creating objects, selection, hover highlights, undo.
- Pan and zoom.
- Measurements (the app shows them only in its sidebar table).
- Construction files (`isInput`/`isLocked` recordings) as a separate input kind.
- Keyboard dragging of points.
- A React wrapper, dark-mode adaptation, polyfills for old browsers.

## 2. Project

| Decision | Value |
|---|---|
| Location | `euclid-sketchpad-js/` in the main repository |
| Relationship to the app | No shared code and no shared build. Shared data only (§11). |
| Language | TypeScript, zero runtime dependencies |
| Build | esbuild |
| Tests | Vitest |
| Outputs | `dist/euclid-sketchpad.min.js` (classic script, global `EuclidSketchpad`), an ESM build, and `.d.ts` types |
| Target | ES2020, current evergreen browsers, no polyfills |
| npm package | `euclid-sketchpad-js` |
| License | MIT (the app is GPL v3) |
| Version | Independent of the app, starting at 1.0.0 |
| Release | Tags `js-v<version>`; minified file attached to the GitHub Release; `npm publish` run by hand |
| CI | A separate GitHub Actions job runs tests and build. Path filters: JS-only changes skip the Gradle workflow, app-only changes skip the JS job. Changes to shared fixtures run both. |
| Demo | A page under `docs/` on the GitHub Pages site showing a static and an interactive diagram, linked from the landing page. A built copy of the minified file is committed there and refreshed at release time. |

## 3. Public interface

### 3.1 Custom element

```html
<euclid-diagram src="triangle.json" width="400" interactive></euclid-diagram>
```

| Attribute | Type | Meaning |
|---|---|---|
| `src` | URL | Diagram JSON, fetched. |
| `width`, `height` | CSS pixels | Maximum size (§6). |
| `interactive` | boolean | Enables dragging. Static is the default. |
| `bounds` | `minX,minY,maxX,maxY` | Overrides the computed frame, in math coordinates. |
| `grid` | boolean | Draws the grid and axes (§7.6). Off by default. |
| `background` | CSS colour | Background fill. Transparent by default. |
| `alt` | text | Becomes the SVG `<title>`; the SVG has `role="img"`. |

- Inline data: a child `<script type="application/json">` is used when `src` is absent.
- The element renders inside a shadow DOM so host-page CSS cannot restyle the diagram.
- Changing an attribute re-renders.
- Method: `reset()` restores the saved point positions.
- Events: `load` (rendered), `change` (during a drag, `detail = { id, x, y }` in math coordinates), `error` (`detail = { message }`).

### 3.2 JS API

```ts
EuclidSketchpad.render(target: Element, diagram: object | string, options?: {
  width?: number; height?: number; interactive?: boolean;
  bounds?: [number, number, number, number];
  grid?: boolean; background?: string; alt?: string;
}): { reset(): void; destroy(): void }
```

### 3.3 Errors

On a fetch failure, malformed JSON, failed validation (§5) or unknown content, the element:

1. shows a small visible inline message in place of the diagram,
2. fires an `error` event,
3. logs the details to the console.

## 4. File format (as the app writes it)

Source of truth: `src/main/kotlin/euclidsketchpad/persistence/DiagramSerializer.kt`.

```json
{
  "appName": "EuclidSketchpad",
  "version": "2.5.0",
  "objects": [ { "id": 0, "type": "FreePoint", "x": -557.56, "y": 311.0 }, … ],
  "metadata": { "0": { "label": "B", "labelVisible": true, … }, … }
}
```

- **Coordinates are math coordinates**: y points up. The renderer flips y.
- **Only free data is stored.** Everything else is recomputed from parent IDs.
- **No viewport, canvas size, bounding box or grid setting is stored.** The format declares `viewportPanX/Y/Zoom` but the app never writes or reads them. The library ignores them.
- **Fields equal to their defaults are omitted**, so the reader must apply the defaults below.
- Unknown JSON keys are ignored.

### 4.1 Object fields

`id` (int), `type` (string), `parentIds` (default `[]`), and optional `x`, `y`, `t`, `theta`, `sign`, `pointIds`.

Missing-value fallbacks: `x`/`y` → 0; `t` → 0 (0.5 for `FreePointOnSegment`); `theta` → 0; `sign` → 1.

Objects are processed in ascending `id` order. A parent's id is always lower than its children's, so id order is a valid computation order.

### 4.2 Metadata fields

| Field | Default |
|---|---|
| `visible` | `true` |
| `label` | `null` |
| `labelVisible` | `false` |
| `labelOffsetX` | `10` |
| `labelOffsetY` | `-10` |
| `labelAnchorAngle` | `null` |
| `labelAnchorT` | `null` |
| `isLocked` | `false` |
| `color` | Angle → `green`; Region → `yellow`; otherwise `black` |
| `size` | `medium` |
| `strokeStyle` | `solid` |
| `strokeThickness` | `normal` |

`inMeasurementTable` and `isInput` are ignored. An object with no metadata entry gets all defaults.

## 5. Validation

The library carries one constant: the newest format it understands (`2.5` for library 1.0.0).

| Condition | Result |
|---|---|
| `appName` or `version` missing, or `version` not parseable | Error |
| `appName !== "EuclidSketchpad"` | Error |
| Major version differs from the supported major | Error |
| Same major, minor ≤ supported | Render |
| Same major, minor > supported | Render with a console warning |
| Unknown object `type`, or unknown `color`/`size`/`strokeStyle`/`strokeThickness` value | Error, whatever the version |

The app itself checks only the name and the major version. The app's compatibility contract says changes within a major version are additive only, which is what makes "warn and try" safe.

## 6. Frame and sizing

### 6.1 Frame

Computed once at load from the saved positions, with the app's auto-fit rule (`ExportRenderer.computeAutoFitBounds`):

- Skip objects that are hidden, locked or undefined.
- Points contribute themselves.
- Linears and regions contribute their defined point parents (even hidden ones).
- Circles contribute `(cx ± r, cy)` and `(cx, cy ± r)`.
- Angles contribute nothing. Labels contribute nothing.
- Nothing contributing → `[-100, -100, 100, 100]`. A dimension under 1e-9 is padded by ±50.
- Margin: 8% of each dimension per side.

The `bounds` attribute replaces this computation. The frame never changes during a drag.

### 6.2 Size

Let *a* be the frame's aspect ratio.

- **Only `width`:** height = width / *a*. **Only `height`:** width = height × *a*.
- **Both:** the frame is expanded in math space, symmetrically about its centre, until its aspect ratio matches the box. No blank bands.
- **Neither:** the element fills its container's width; height follows from *a*.

`width` and `height` are maximums: the SVG shrinks with a narrower container and keeps its aspect ratio.

### 6.3 Constant pixel sizes

Geometry scales with the rendered size. Point radii, stroke widths, dash lengths, arrowheads, angle arc radii, label offsets and label font size stay at their fixed CSS pixel values, as they do in the app when zooming. The renderer therefore tracks the element's actual rendered size and redraws on resize.

## 7. Rendering

Match the app's SVG export (`src/main/kotlin/euclidsketchpad/export/ExportRenderer.kt`). Output need not be byte-identical.

### 7.1 Transform

`scale = min(W / (maxX − minX), H / (maxY − minY))`, `px = (x − minX) · scale`, `py = (maxY − y) · scale`.

### 7.2 Pass order

1. Regions 2. Angles 3. Lines, rays, segments, circles 4. Points 5. Labels

Within a pass, ascending id. Objects that are hidden (`visible == false`), locked or undefined are skipped.

### 7.3 Style values

| Name | Values |
|---|---|
| Colour | black `#000000`, brown `#795548`, green `#4CAF50`, purple `#9C27B0`, red `#F44336`, yellow `#FFEB3B` |
| Point radius | small 3, medium 4, large 6 |
| Angle arc radius | small 20, medium 25, large 30 |
| Stroke width | thin 1, normal 2, thick 3 |
| Dash pattern | `6 4` (linears and circles only) |

- Point: filled disc in its colour.
- Region: filled polygon at opacity 0.3, no stroke. Fewer than 3 vertices → not drawn. `pointIds` repeats the first vertex at the end.
- Angle: filled wedge at fill opacity 0.3, stroke in the same colour at opacity 0.7, width 1.
- Labels: always black.

### 7.4 Linears, circles and clipping

The clip rectangle is the frame inset by 2% per side.

- **Line:** extended far in both directions, clipped (Liang–Barsky), arrowhead at both clipped ends.
- **Ray:** from its endpoint, clipped, arrowhead at the far end only.
- **Segment:** drawn as is, no clipping, no arrowheads.
- **Arrowhead:** filled triangle in the line's colour, tip at the clipped end, 8px long, 3.2px half-width.
- **Circle:** only the arcs inside the clip rectangle are drawn; fully inside → full circle; fully outside → nothing.
- A linear whose two defining points coincide is not drawn.

### 7.5 Labels

Drawn when `labelVisible` and `label` is non-null. 12px, `system-ui, sans-serif`.

Anchor:

- Point: its position.
- Linear: `p1 + t·(p2 − p1)`, `t = labelAnchorT ?? (ray ? 0 : 0.5)`.
- Circle: the point at angle `labelAnchorAngle ?? π/2`.
- Angle: the vertex.
- Region: the mean of its vertex list (closing duplicate included, as in the app).

Position in pixels: `x = px(anchor) + labelOffsetX`, `y = py(anchor) − labelOffsetY + baselineShift`, with `baselineShift ≈ 9.07` (the app's value for its 12px font; the library uses this constant). Labels follow their anchors during a drag.

### 7.6 Grid

Only with the `grid` attribute. Spacing: `raw = 50 / pixelsPerUnit`, snapped to 1, 2 or 5 × 10ⁿ. Lines `#d9d9d9` at 0.5px, axes `#808080` at 1px. Drawn beneath everything.

## 8. Geometry

Reimplements `src/main/kotlin/euclidsketchpad/geometry/`; see also `docs/GEOMETRY.md`. Tolerance `EPS = 1e-5` throughout.

### 8.1 Object types

| Type | Parents / data | Rule |
|---|---|---|
| `FreePoint` | `x`, `y` | Always defined. |
| `FreePointOnLine` | linear, `t` | `p1 + t·(p2 − p1)`, `t` unclamped. The parent may be any linear. |
| `FreePointOnRay` | linear, `t` | Same, `t ≥ 0`. |
| `FreePointOnSegment` | linear, `t` | Same, `0 ≤ t ≤ 1`. |
| `FreePointOnCircle` | circle, `theta` | `c + r·(cos θ, sin θ)`, radians, y-up. |
| `Midpoint` | p1, p2 | Average. |
| `ReflectionPoint` | point, linear | Reflection across the infinite line through the linear's two points. Undefined if they coincide. |
| `Line`, `Ray`, `Segment` | p1, p2 | The two points; type LINE / RAY / SEGMENT. |
| `ParallelLine` | point P, linear | `P` and `P + (dx, dy)`; type LINE. Undefined if the reference has zero length. |
| `PerpendicularLine` | point P, linear | `P` and `P + (−dy, dx)`; type LINE. Same degenerate rule. |
| `Circle` | centre, radius point | Radius = distance between them. |
| `Angle` | A, vertex V, C | `start = atan2(A − V)`; `sweep = −(atan2(C − V) − start)`, plus 2π if ≤ 0. Clockwise in y-up terms, range (0, 2π]. |
| `Region` | `pointIds` | Polygon through the listed points. |
| `LinearLinearIntersection` | l1, l2 | Intersection of the infinite lines. Undefined if parallel (`|denom| < EPS`) or outside either parent's range. |
| `LinearCircleIntersection` | linear, circle, `sign` | See §8.2. |
| `CircleCircleIntersection` | c1, c2, `sign` | See §8.2. |

Range test for a parameter `t` on a linear: LINE always; RAY `t ≥ −EPS`; SEGMENT `−EPS ≤ t ≤ 1 + EPS`.

### 8.2 Intersection branches

`assignSign(i, ref, d) = ((ix − refX)·dy − (iy − refY)·dx ≥ 0) ? 1 : −1`

**Linear–circle.** Solve the quadratic; no candidates if the discriminant is below `−EPS`; two roots within EPS count as one. Keep the candidates inside the linear's range. None → undefined. Exactly one → use it, whatever `sign` says. Two → the one where `assignSign(candidate, circleCentre, (−dy, dx)) == sign`, with `(dx, dy) = p2 − p1` of the linear.

**Circle–circle.** No candidates if concentric (`d < EPS`), too far apart, or one inside the other. Tangent (`h < EPS`) → the single point, whatever `sign` says. Otherwise the candidate where `assignSign(candidate, c1Centre, c2Centre − c1Centre) == sign`.

There is no continuity tracking; a point may switch branch when the configuration flips, exactly as in the app.

### 8.3 Undefined objects

Each object has a runtime `defined` flag. An object with an undefined parent is undefined. Undefined objects are not drawn and reappear when the geometry allows.

## 9. Interaction

Enabled by `interactive`. Dragging points is the only interaction.

- **Draggable:** `FreePoint`, `FreePointOnLine`, `FreePointOnRay`, `FreePointOnSegment`, `FreePointOnCircle`, when visible, unlocked and defined.
- **Input:** Pointer Events, with pointer capture, so mouse, touch and pen all work. `touch-action: none` applies only to the point hit areas, so the page still scrolls elsewhere.
- **Affordance:** a grab cursor and an invisible hit circle of about 12px radius. No visible change to the diagram.
- **Free point:** the new position is clamped to the clip rectangle (frame inset by 2%).
- **Semi-free point:** the pointer position is projected onto the parent (closest parameter on the line, clamped by the type's own rule; `atan2` for a circle). If the resulting point would lie outside the clip rectangle, the move is ignored and the point stays at its last valid position. (The app does not clamp these; the embed cannot pan, so it does.)
- **Recomputation:** after each move, every object with a higher id is recomputed in id order, then the SVG elements are updated in place.
- **`reset()`** restores the saved `x`, `y`, `t` and `theta` values.

## 10. Accessibility

`role="img"` and a `<title>` from `alt`. Keyboard dragging is deferred.

## 11. Testing and shared data

- **Fixtures:** `fixtures/` holds diagram JSON files. `demo.json` is copied from the author's local `custom/diagrams/` folder (which is gitignored). Small hand-written fixtures cover the types it lacks: circle–circle intersection, midpoint, reflection, points on a line, segment and circle.
- **Goldens:** one Kotlin test in the main project loads each fixture and writes every object's computed coordinates and defined flag to a JSON golden file, which is checked in. The JS tests load the same fixtures and compare within a tight tolerance. This is the only link between the two projects, and it is data, not code.
- **Unit tests:** validation, defaults, frame and sizing rules, clipping, branch selection, drag clamping.
- **Visual reference:** `src/test/resources/export-snapshots/fixture.svg` shows the app's SVG output for a known scene.
- **Manual test:** the demo page.
