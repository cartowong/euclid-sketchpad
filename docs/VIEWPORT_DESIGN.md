# Euclid Sketchpad 3.0.0: Saved View Design

**Status:** Agreed 2026-12-12, not yet implemented.

## Concepts

- **The view** is how the drawing is placed on screen. A maths point **p** appears at `canvasCentre + flipY(s·p + t)`. The scale `s` is in pixels per unit and the translation `t = (tx, ty)` is in pixels, with y pointing up.
- **The default view** is `s = 1, t = (0, 0)`, the same as the 2.x starting view: origin at the canvas centre, 1 pixel per unit.
- Rotation is never possible, so any sequence of pans and zooms reduces to one scale followed by one translation.
- The view never changes the geometry's maths coordinates.

## Changing the view

- **Space + Drag** pans. This is unchanged.
- **Space + Scroll** zooms around the cursor, 1.1× per notch. A plain scroll without Space no longer zooms.
- **Dragging when everything is selected** still pans. **Dragging in the export dialog's Custom mode** still pans the real view.
- **Scale is limited to 0.01–100**, both when zooming and when loading a file.
- **Resizing the window or a pane keeps `s` and `t`** and only re-centres. It no longer resets the view.
- The view is **not part of undo/redo**.
- A separate **view-changed flag** is set by any pan, zoom or Reset View. Save, Open and New clear it. While it is set, the app asks about unsaved changes on close, Open and New.

## View menu

The two new items go right after Show/Hide Grid, in this order:

1. Show/Hide Grid
2. **Transform View**: shows a hint below the canvas, styled like the construction hint: *"Space + Drag to translate, Space + Scroll to dilate. Press ESC to dismiss."* There is no mode; the gestures always work.
3. **Reset View**: sets the default view.
4. Separator, then the object list and table toggles.

Neither new item has a keyboard shortcut.

### How the hint behaves

- Only one hint shows at a time. Starting to apply a construction replaces the Transform View hint, and clicking Transform View replaces the construction hint.
- **ESC:**
  - while applying a construction, it cancels the construction, as in 2.x;
  - otherwise, if the Transform View hint is showing, it hides the hint;
  - otherwise, it does what it did in 2.x (the tool's own ESC handling, then cancelling a recording).
- Picking a tool leaves the hint showing.

## Open and New

- **Open** applies the file's view. If a 3.x file has no `viewport`, it opens with the default view.
- **New** resets to the default view.

## File format

- **The version rule is unchanged:** the major number must match exactly. 3.0 rejects 2.x diagram and construction files.
- **The old unused fields go away.** `viewportPanX`, `viewportPanY` and `viewportZoom` are removed from `SerializedDiagram` and replaced by one object, always written in diagram files:

  ```json
  "viewport": { "scale": 1.0, "translateX": 0.0, "translateY": 0.0 }
  ```

- **Construction files never contain `viewport`.** They still carry `version` 3.0.0.

## Export

- **Interactive export:** the Canvas and Custom methods already use the current view, so they don't change. Auto-fit ignores the view.
- **Headless export (`--export`):** the Canvas and Custom outputs use the file's saved view, applied to the default 1000×700 canvas, instead of a fixed ±500 × ±350 window. Auto-fit is unchanged.

## Version

- `APP_VERSION` becomes `"3.0.0"`. That covers the About dialog, the PDF creator field, the jpackage version and the version written into saved files.

## JSON files in the project (all become 3.0.0)

| Files | Change |
|---|---|
| `custom/diagrams/*.json` | Version 3.0.0 and the default view. `commonSide.json`'s app name corrected to `EuclidSketchpad` |
| `custom/constructions/*.json` | Version 3.0.0 only, no view |
| `docs/getting-started/*.json` (9 files) | Version 3.0.0 and the default view. Screenshots not retaken |
| `docs/euclid-sketchpad-js/demo.json` | Version 3.0.0 and the default view |
| `euclid-sketchpad-js/fixtures/*.json` | Version 3.0.0 and the default view. The golden files stay as they are |

## euclid-sketchpad-js (part of this same change)

- `SUPPORTED_MAJOR` changes from 2 to 3, so the library rejects 2.x files.
- It reads `viewport` without error and ignores it. Applying the view on web pages is a possible later feature.
- The library stays at 1.0.0, since it has never been released. Its README says "1.0.0 reads files saved by Euclid Sketchpad 3.x."
- Its SPEC, README and HANDOFF get matching updates.
- The demo copy under `docs/euclid-sketchpad-js/` is rebuilt with `npm run update-demo`.

## Tests

- **Kotlin serializer tests:**
  - 3.x files are accepted and 2.x files are rejected.
  - The view is saved and loaded back unchanged.
  - Constructions never contain `viewport`.
  - A missing `viewport` gives the default view.
  - Out-of-range scales are clamped.
- **Viewport logic:** Reset View, resize keeping the view, and the scroll zoom needing Space.
- **Headless export** uses the saved view.
- **JS:** the version check and the parity tests are updated for 3.x. Both test suites have to pass.

## Docs

- **`docs/SPEC.md`:**
  - pan and zoom;
  - the two new View menu items and the hint;
  - the view format and its meaning;
  - the version rules;
  - corrects the export section, where panning in Custom mode needs no Space.
- **`docs/GETTING_STARTED.md`** and **`docs/getting-started/index.html`** are edited together: the tips about pan and zoom, and the line saying the file "does not store the view" now says it does.
- **`docs/CHANGELOG.md`** gets a 3.0.0 entry that calls out the breaking change: 2.x files no longer open.
- **`docs/HANDOFF.md`** is brought up to date.
