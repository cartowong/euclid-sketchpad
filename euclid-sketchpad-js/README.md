# euclid-sketchpad-js

Show diagrams made with [Euclid Sketchpad](https://cartowong.github.io/euclid-sketchpad/) on any web page. Load one script, add one tag, and point it at the `.json` file the app saved. Diagrams can be static pictures or interactive: readers drag the free points and the whole construction follows.

> **Status: implemented, not yet released or published.** The library works and is tested, but no release exists yet, so the CDN and npm instructions below do not work yet. Try it on the [demo page](https://cartowong.github.io/euclid-sketchpad/euclid-sketchpad-js/index.html). See [docs/SPEC.md](docs/SPEC.md) for the full design and [docs/HANDOFF.md](docs/HANDOFF.md) for the current state.

- No framework and no dependencies: one minified JavaScript file.
- Works in plain HTML, in Markdown-generated sites, and inside React, Vue or Svelte.
- Renders crisp SVG at any size, with the same colours, dashes, thicknesses, arrowheads and labels as the app.

## Quick start

```html
<script src="https://cdn.jsdelivr.net/npm/euclid-sketchpad-js@1/dist/euclid-sketchpad.min.js"></script>

<!-- A static picture, 400 pixels wide. The height follows from the diagram. -->
<euclid-diagram src="triangle.json" width="400"></euclid-diagram>

<!-- The same diagram, with draggable points. -->
<euclid-diagram src="triangle.json" width="400" interactive></euclid-diagram>
```

The script tag can go anywhere on the page, and one script serves any number of diagrams.

## Installing

**From a CDN.** Use the script tag above. `@1` follows the latest 1.x release; pin an exact version (`@1.0.0`) if you prefer.

**Self-hosted.** Download `euclid-sketchpad.min.js` from the [Releases](https://github.com/cartowong/euclid-sketchpad/releases) page (tags named `js-v…`), put it next to your pages, and load it:

```html
<script src="euclid-sketchpad.min.js"></script>
```

**With a bundler.**

```bash
npm install euclid-sketchpad-js
```

```js
import "euclid-sketchpad-js";            // registers <euclid-diagram>
import { render } from "euclid-sketchpad-js"; // optional JS API
```

TypeScript type definitions are included.

## The `<euclid-diagram>` element

| Attribute | Meaning |
|---|---|
| `src` | URL of a diagram `.json` file saved by Euclid Sketchpad. |
| `width` | Maximum width in CSS pixels. |
| `height` | Maximum height in CSS pixels. |
| `interactive` | Present: free and semi-free points can be dragged. Absent: a static picture. |
| `bounds` | `"minX,minY,maxX,maxY"` in the diagram's own coordinates, to choose the visible frame yourself instead of the automatic one. |
| `grid` | Present: draw a background grid and axes, like the app's export option. |
| `background` | A CSS colour for the background. The default is transparent. |
| `alt` | A text description for screen readers. |

### Sizing

The diagram file does not store a view, so the library computes a frame that fits the visible objects with a small margin (the same rule as the app's auto-fit export).

- **Only `width`, or only `height`:** the other dimension follows from the frame's aspect ratio.
- **Both:** the frame is widened to fill the whole box, with the diagram centred, so lines run to the edges.
- **Neither:** the diagram fills the width of its container.

The sizes are maximums. On a narrow screen the diagram shrinks to fit its container and keeps its shape. Points, line thicknesses and label text keep the same pixel size however large or small the diagram is drawn.

### Inline diagrams

Instead of `src`, you can put the JSON inside the element. Use this when the page is opened straight from disk (`file://`), where browsers block loading a separate file, or when your site generator makes inlining easier.

```html
<euclid-diagram width="400" interactive>
  <script type="application/json">
    { "appName": "EuclidSketchpad", "version": "2.5.0", "objects": [ … ], "metadata": { … } }
  </script>
</euclid-diagram>
```

### Interactive diagrams

With `interactive`, readers can drag:

- free points, anywhere inside the frame;
- points on a line, ray, segment or circle, along that object.

Everything built from those points (intersections, midpoints, parallels, perpendiculars, reflections, circles, angles, regions, labels) is recomputed as they move, exactly as in the app. An intersection that stops existing disappears, and comes back when the geometry allows.

Dragging works with mouse, touch and pen. There is no pan or zoom, so a diagram never fights with page scrolling beyond the drag itself. Dragged points cannot leave the frame.

### Methods and events

```js
const diagram = document.querySelector("euclid-diagram");

diagram.reset();   // put every point back where the file saved it

diagram.addEventListener("load",   () => { /* rendered */ });
diagram.addEventListener("change", (e) => { /* e.detail = { id, x, y } while a point is dragged */ });
diagram.addEventListener("error",  (e) => { /* e.detail.message */ });
```

## JavaScript API

```js
const response = await fetch("triangle.json");
const diagram = EuclidSketchpad.render(
  document.getElementById("target"),   // any element
  await response.json(),               // a parsed object or a JSON string
  { width: 400, interactive: true, grid: false, background: "white", alt: "A triangle" }
);

diagram.reset();
```

The options mirror the element's attributes (`width`, `height`, `interactive`, `bounds` as `[minX, minY, maxX, maxY]`, `grid`, `background`, `alt`).

## File compatibility

The library reads the `appName` and `version` fields that Euclid Sketchpad writes into every diagram.

| File | Result |
|---|---|
| `appName` is not `EuclidSketchpad` | Error. |
| Different major version (for example a 3.x file with a library built for 2.x) | Error. |
| Same major version, same or older minor version | Rendered. |
| Same major version, newer minor version | Rendered, with a console warning. If the file uses an object type or style the library does not know, it is an error: update the library. |

Each library release states the newest file format it understands. Version 1.0.0 understands files up to Euclid Sketchpad 2.5.

## What is drawn

- All object types: points, lines, rays, segments, circles, angles, regions, intersections and the built-in constructions.
- Per-object colour, point size, dashed or solid stroke, stroke thickness, angle arc size, and translucent region and angle fills.
- Visible labels, at the positions chosen in the app, in the page's system font.
- Hidden objects stay hidden.

Not drawn: measurements (the app shows them only in its side table) and the app's selection or hover highlights.

## Troubleshooting

When a diagram cannot be shown, a short message appears in its place, an `error` event fires, and the details go to the browser console.

- **Nothing loads when I open the page from disk.** Browsers block `src` loading on `file://` pages. Serve the folder with a local web server, or use an [inline diagram](#inline-diagrams).
- **"This file is not a Euclid Sketchpad file."** The `appName` is wrong. Very old files say `EuclideanSketchpad`; open and re-save them in a current version of the app.
- **A label is cut off at the edge.** Labels are not counted when the frame is computed. Set `bounds` a little wider.
- **The diagram loads from another site but fails.** That site must allow cross-origin requests (CORS), or host the `.json` file alongside your page.

## Browser support

Current versions of Chrome, Edge, Firefox and Safari. No polyfills are included.

## Developing

```bash
npm install
npm test         # unit tests and parity tests against the app's geometry
npm run build    # writes dist/euclid-sketchpad.min.js and the ESM build
```

The library shares no code with the Kotlin app. It shares only data: fixture diagrams and golden coordinates, described in [docs/SPEC.md](docs/SPEC.md).

## License

[MIT](LICENSE). The Euclid Sketchpad application itself is licensed separately under GPL v3.
