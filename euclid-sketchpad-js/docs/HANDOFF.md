# euclid-sketchpad-js — Handoff Document

**Date:** 2026-12-02
**Branch:** `feature/euclid-sketchpad-js`

## Current State

- **Stage:** design agreed, nothing implemented. This folder contains documentation only: `README.md` (the intended user-facing interface), `docs/SPEC.md` (the full design) and this file.
- **No `package.json`, source, tests, fixtures, CI job or demo page exist yet.**
- **npm:** the name `euclid-sketchpad-js` was unclaimed when checked on 2026-12-02. Nothing is published.
- **Main project:** no app code was changed for this sub-project.

## Next Steps

1. Scaffold the project: `package.json`, TypeScript, esbuild, Vitest, MIT `LICENSE`.
2. Add fixtures: copy `demo.json` from the author's local `custom/diagrams/` (gitignored), and write the small extra fixtures listed in SPEC §11.
3. Add the Kotlin golden-writing test to the main project (a test-only change) and check in the goldens.
4. Implement in this order: parse and validate → geometry → frame and sizing → static SVG → interaction → custom element.
5. Add the JS CI job and the path filters on the existing workflows (`.github/workflows/ci.yml`, `release.yml`).
6. Build the demo page under the main project's `docs/` and link it from the landing page.
7. Release 1.0.0: tag `js-v1.0.0`, attach the minified file, `npm publish` by hand, then remove the "design stage" note from `README.md`.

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
