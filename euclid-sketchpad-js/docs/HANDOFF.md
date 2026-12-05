# euclid-sketchpad-js — Handoff Document

**Date:** 2026-12-03
**Branch:** `feature/euclid-sketchpad-js`

## Current State

- **Stage:** implemented, not yet released. Everything in `docs/SPEC.md` is built; the release step is pending.
- **Build:** `npm test` (Vitest with happy-dom) and `npm run build` (typecheck, `.d.ts`, `dist/euclid-sketchpad.min.js` as a classic script with global `EuclidSketchpad`, and an ESM build) pass. Runtime dependencies: none.
- **Source:** `src/` is pure TypeScript where possible. `parse.ts` (validation and defaults), `geometry.ts` (object computation, intersections, label anchors), `clip.ts` (Liang-Barsky, circle arcs, arrowheads, grid spacing), `frame.ts` (auto-fit frame, sizing, pixel mapping), `drag.ts` (drag rules) are DOM-free. `scene.ts` builds the SVG once and updates it in place, `view.ts` owns resize tracking and pointer dragging, `element.ts` defines `<euclid-diagram>` lazily, `index.ts` exports `render()`.
- **Tests:** unit tests per module plus DOM tests for the SVG, dragging and the element, and `test/parity.test.ts`, which compares every `fixtures/*.json` with its Kotlin-written golden in `fixtures/golden/` within 1e-9. The parity test fails if no fixtures are found.
- **Demo:** `../docs/euclid-sketchpad-js/index.html` (static and interactive diagram, `demo.json`, and a built copy of the minified file). Refresh the copy with `npm run update-demo`. Linked from the landing page `../docs/index.html`.
- **CI:** `.github/workflows/js.yml` runs `npm ci`, `npm test`, `npm run build`.
- **npm:** the name `euclid-sketchpad-js` was unclaimed when checked on 2026-12-02. Nothing is published.

## Next Steps

1. Release 1.0.0 (the version in `package.json` is already 1.0.0): run `npm run update-demo` and commit the refreshed copy, tag `js-v1.0.0`, attach `dist/euclid-sketchpad.min.js` to the GitHub Release, `npm publish` by hand, then remove the "implemented, not yet released" note from `README.md`.
2. Keyboard dragging (deferred, not designed).

## Design Notes

- **Why a custom element and not React:** a React component would make every static page load React. A custom element works in plain HTML and inside any framework.
- **Why reimplement the geometry:** the file stores only free data (point coordinates and parameters) plus parent IDs. Nothing computed is saved.
- **Why compute a frame:** the file stores no viewport. The format declares viewport fields but the app never writes or reads them.
- **Version policy differs from the app on purpose.** The app checks only the name and major version. The library also looks at the minor version, to warn when a file is newer than the library understands, and fails on unknown object types or style values rather than drawing a wrong picture.
- **Semi-free drag clamping differs from the app on purpose.** The app lets points on lines leave the view because it can pan. The embed cannot, so moves that would leave the frame are ignored.
- **MIT, not GPL.** The app is GPL v3; the library shares no code with it and is MIT so that sites can embed it freely.
- **Old sample files:** files saved before the app was renamed carry `"appName": "EuclideanSketchpad"` and are rejected by both the app and the library. The author's local `custom/diagrams/commonSide.json` is one of these and cannot be used as a fixture without re-saving.

## Known Issues / Gaps

- Labels do not count toward the computed frame, so a label near the edge can be cut off. The workaround is the `bounds` attribute.
- Label text metrics vary by platform font, as they do in the app.
- Keyboard dragging is not designed yet.
- `render()` throws a `DiagramError` on an invalid diagram (the spec defines the inline error message only for the element).
- An angle whose two arms coincide has a 360 degree sweep; the library draws the full disc, as the app's canvas and PNG export do. The app's SVG export draws only a radius line (a degenerate arc).
- Changing any attribute on `<euclid-diagram>` re-renders from the saved positions, so dragged points snap back. The spec does not say what should happen.
- Parsing is lenient in two places: a version such as `"2x"` reads as 2.0, and a non-integer `sign` is accepted and leaves the intersection undefined.
- Verified in Chrome with a mouse only. Firefox, Safari, touch and pen are untested, and the per-pointer drag tracking is covered only by unit tests.
