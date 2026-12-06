# Getting Started — content draft

This is the source text and asset list for the "Getting Started" page of the product website. The page itself is `docs/getting-started/index.html`, built from this text on 2026-12-06; when the text changes, change both.

**Status**

- Text: complete, checked against the source code and against headless renders of the stage diagrams. It has not yet been followed click by click in the running app.
- Stage diagrams: written to `docs/getting-started/` (see [Stage files](#stage-files)).
- Screenshots: all 14 captured on 2026-12-06, in `docs/images/getting-started/`. They are **1× (72 dpi), not Retina**, because they were taken on a non-HiDPI external display; this set was accepted for the first version of the page. `01-window.png` is 1552×864 pixels, so the window was larger than its 1440×720 opening size. The canvas shots are cropped to the diagram rather than the whole canvas. To retake any of them, see [Capturing the screenshots](#capturing-the-screenshots).

**Conventions for the page**

- Screenshots are macOS, no window shadow, grid off, no annotations baked in. The target is a 1440×720 window on a Retina display; the current set is 1× (see Status), so the page should show each image at its pixel size or smaller, never enlarged.
- Each `[Screenshot: …]` line marks where an image goes; the text after the file name is its alt text.
- Tip boxes are marked `> **Tip**`.
- UI names are bold and spelled exactly as in the app.

---

## Page text

# Getting started

In about ten minutes you will draw an equilateral triangle the way Euclid did in the first proposition of the *Elements*, measure it, save it, and turn it into a construction you can reuse.

If you have not installed Euclid Sketchpad yet, [download it](https://github.com/cartowong/euclid-sketchpad/releases) first. Shortcuts on this page are written for macOS; on Windows, use Ctrl in place of ⌘.

## The window

[Screenshot: `01-window.png` — The Euclid Sketchpad window with a finished triangle on the canvas and all three tables filled in.]

Markers for this screenshot (added by the page design as an overlay):

1. **Menu bar** — File, Action, Construction, Style, View, About.
2. **Toolbar** — the nine drawing tools.
3. **Canvas** — where you draw.
4. **Object List** — every object in the diagram, one per row.
5. **Custom Constructions** — constructions you have loaded.
6. **Measurements** — lengths, angles and areas you have asked for.

The tools, from left to right, are **Select**, **Point**, **Segment**, **Ray**, **Line**, **Circle**, **Angle**, **Region** and **Label**. Hover over a button to see its name.

[Screenshot: `02-toolbar.png` — The toolbar with its nine tool buttons.]

## 1. Draw an equilateral triangle

Start with a segment.

1. Click **Point**, then click two places on the canvas, a few centimetres apart.
2. Click **Label**, then click the left point and the right point. They are named A and B.
3. Click **Segment**. Click A, then B.

[Screenshot: `03-segment.png` — Points A and B joined by a segment.]

**Ray** and **Line** work the same way as **Segment**: two clicks.

Now draw two circles, each centered on one end of the segment and passing through the other.

4. Click **Circle**. Click A (the center), then B (a point on the circle).
5. Click B, then A.

The circles cross at two places. Each crossing is a point you can build on.

6. Click **Point** and move the pointer to the upper crossing. A gray dot appears when you are close enough. Click it.
7. Click **Label**, then click the new point. It is named C.

[Screenshot: `04-intersection.png` — Two overlapping circles with a gray dot under the pointer at their upper crossing.]

8. Click **Segment**. Click A, then C. Click B, then C.

[Screenshot: `05-triangle.png` — Triangle ABC drawn inside two overlapping circles.]

All three sides are radii of equal circles, so the triangle is equilateral. It also stays equilateral:

9. Click **Select** and drag A or B.

The circles, point C and the triangle follow. C cannot be dragged, because it is defined by the circles. Try it here:

[Live diagram: `docs/getting-started/stage-3-triangle.json`, interactive, `bounds="-230,-205,230,105"`, with a Reset button. Alt text: Triangle ABC inside two overlapping circles; points A and B can be dragged.]

> **Tip — getting around.** Hold Space and drag to move the view. Scroll to zoom. **Action → Undo** (⌘Z) takes back the last step, and Esc cancels a shape you have started.

> **Tip — points that slide.** Click a line or a circle with the **Point** tool to make a point that stays on it and can be dragged along it. The other tools do not attach to lines and circles this way; they snap only to existing points and crossings.

## 2. Tidy up

The circles have done their job. Hide them.

1. Click **Select**. Click one circle, then hold ⌘ and click the other.
2. Choose **Action → Hide** (⌘I).

[Screenshot: `06-hidden.png` — Triangle ABC with the circles hidden.]

Hide, do not delete. A hidden object is still part of the construction, so C is still where the circles cross. **Action → Delete** removes an object together with everything built from it: deleting a circle would take C and two sides of the triangle with it.

Next, make the triangle stand out.

3. Click one side, then hold ⌘ and click the other two.
4. Right-click the canvas. Choose **Color → Red**.
5. Right-click again. Choose **Stroke Thickness → Thick**.

[Screenshot: `07-style-menu.png` — Three selected sides of the triangle with the right-click menu open on Color.]

The right-click menu appears when everything selected is the same kind of object. The **Style** menu offers the same choices.

> **Tip.** With nothing selected, the **Style** menu sets the style for objects you draw from then on.

## 3. The Object List

The table on the left lists every object in the diagram. Each row shows the object's **ID**, its **Type**, the IDs of its **Parents** (the objects it was built from), and its **Label**.

- Click a row to select the object on the canvas. Hold ⌘ to select several.
- Untick **Show** to hide an object.
- Tick **Show hidden objects** above the table to list hidden objects again. Tick an object's **Show** box to bring it back.
- Double-click a **Label** cell to rename the object.
- Click **X** in the **Del** column to delete an object and everything built from it.

[Screenshot: `08-object-list.png` — The Object List with "Show hidden objects" ticked; the two circle rows have their Show boxes unticked.]

## 4. Measure

First give the triangle an interior and mark one of its angles.

1. Click **Region**. Click A, B and C, then click A again to close the shape.
2. Click **Angle**. Click A, then B, then C. This marks angle ABC, with B as the vertex.

Now measure.

3. Click **Select**. Click a side, then hold ⌘ and click the other two sides, the angle mark, and the inside of the triangle.
4. Choose **Action → Measure** (⌘M).

The **Measurements** table on the right shows the length of each side, the angle in degrees, and the area. The three lengths are equal and the angle is 60.0°.

[Screenshot: `09-measure.png` — The filled triangle with an angle mark at B, beside the Measurements table showing three equal lengths, 60.0° and an area.]

5. Drag A or B. The lengths and the area change as you drag. The angle stays at 60.0°.

You can also measure a circle, which gives its circumference.

> **Tip.** An angle is measured clockwise from the first point you click to the third. If you see 300.0° where you expected 60.0°, click the points in the opposite order.

## 5. Save and export

1. Choose **File → Save** (⌘S) and pick a name. The diagram is saved as a `.json` file.
2. Open it again at any time with **File → Open** (⌘O).

The file stores the construction, labels, styles and measurements. It does not store the zoom or position of the view.

To use the diagram in a document or on a web page, export it as a picture.

3. Choose **File → Export** (⌘E).
4. Under **Method**, choose **Auto-fit**. Under **Format**, choose **PNG**.
5. Click **Export** and pick a name.

[Screenshot: `10-export.png` — The Export window with Auto-fit and PNG selected.]

**Auto-fit** frames everything visible with a small margin. **Canvas** exports the view exactly as you see it, and **Custom** lets you set the size and position the diagram yourself. Choose **SVG** or **PDF** for a picture that stays sharp at any size.

## 6. Constructions

A construction is a recipe: you give it a few objects and it builds the rest.

### Use a built-in construction

The **Construction** menu has four: **Midpoint**, **Parallel Line**, **Perpendicular Line** and **Reflection Point**.

1. Choose **Construction → Midpoint**. A hint at the bottom of the canvas asks for the first input.
2. Click A.
3. Move the pointer to B. An orange preview shows the midpoint. Click B.

[Screenshot: `11-midpoint.png` — The pointer over B, an orange preview point halfway along AB, and the hint "Input 2: select a Point".]

### Record your own

You built the triangle by hand. Record those steps once and the app can repeat them from any two points.

1. Save your diagram, then choose **File → New** (⌘N).
2. Click **Point** and place two points.
3. Choose **Construction → Start Recording** (⌘R). An orange border appears around the canvas. The two points are the inputs of your construction.
4. Build the triangle as before: the segment, the two circles, the point where they cross, and the other two sides.
5. Hide the two circles.

[Screenshot: `12-recording.png` — The canvas with an orange border and the banner "Recording Construction", with the triangle partly built.]

6. Choose **Construction → Save Recording** (⌘⇧S). Name the file `equilateralTriangle`. The file name becomes the construction's name.

> **Tip.** When you start recording, every visible point, line and circle becomes an input. Hide anything that should not be one before you start.

### Apply it

1. Choose **Construction → Load Construction** (⌘L) and pick `equilateralTriangle.json`. It appears in the **Custom Constructions** table.

[Screenshot: `13-constructions-table.png` — The Custom Constructions table with one row, equilateralTriangle, taking two points as inputs.]

2. Click **Point** and place two new points.
3. Click **Apply** in the table. Click the first new point, then move to the second. An orange preview shows the triangle. Click.

[Screenshot: `14-applied.png` — Two equilateral triangles on the canvas, the second one built by the construction.]

The circles you hid while recording stay hidden in the result. Click the two points in the other order and the triangle appears on the other side of the segment.

Loaded constructions are not remembered when you quit. Keep them in one folder and load them all at once with **Construction → Load from Folder...** (⌘⇧L).

## Where next

- Questions or problems: the [support page](../support/).
- New versions and what changed: [releases](https://github.com/cartowong/euclid-sketchpad/releases) and the [changelog](https://github.com/cartowong/euclid-sketchpad/blob/main/docs/CHANGELOG.md).
- Put your diagrams on a web page, with draggable points: see the [euclid-sketchpad-js demo](../euclid-sketchpad-js/).

---

## Stage files

All in `docs/getting-started/`. Each is a diagram the app can open with **File → Open**, so any screenshot can be retaken from a known state. A and B are at (−70, −50) and (70, −50), so each side measures 140.00 and the area is 8487.05.

| File | State | Used for |
|---|---|---|
| `stage-1-segment.json` | A, B labelled, segment AB | `03-segment.png` |
| `stage-2-circles.json` | plus both circles | `04-intersection.png` (hover the upper crossing with **Point**) |
| `stage-3-triangle.json` | plus C and sides AC, BC | `05-triangle.png`, the live diagram |
| `stage-3b-hidden.json` | circles hidden | `06-hidden.png`, `07-style-menu.png` |
| `stage-4-tidy.json` | plus sides red and thick | `08-object-list.png` |
| `stage-5-measured.json` | plus region, angle ABC and five measurements | `01-window.png`, `02-toolbar.png`, `09-measure.png`, `10-export.png`, `11-midpoint.png` |
| `recording-start.json` | two unlabelled points | `12-recording.png` (start recording, build part of the triangle) |
| `equilateralTriangle.json` | the recorded construction | `13-constructions-table.png` (load it) |
| `stage-6-applied.json` | two triangles | `14-applied.png` |

The files were written by hand in the app's format and render correctly through the headless export. They contain only the fields that differ from the defaults, so a file saved by the app from the same state will list more fields.

## Capturing the screenshots

Captured by hand on macOS. Save each file under `docs/images/getting-started/` with the name given.

- Launch the app and leave the window at its opening size (1440×720). Keep the grid off.
- **Whole window, no shadow:** press ⌘⇧4, then Space, then hold Option and click the window. This does not work for the Export window: macOS captures it together with the main window, so capture it as a part of the window instead.
- **Part of the window:** press ⌘⇧4 and drag over the area.
- **A shot with an open menu or a hover:** press ⌘⇧5, choose "Capture Selected Portion", set a 5-second timer under Options, and enable "Show Mouse Pointer" for shots 4 and 11. Set up the menu or hover while the timer runs.

| # | File | Open | Then | Capture |
|---|---|---|---|---|
| 1 | `01-window.png` | `stage-5-measured.json` | Load `equilateralTriangle.json` with **Construction → Load Construction** | Whole window |
| 2 | `02-toolbar.png` | same | – | The toolbar row |
| 3 | `03-segment.png` | `stage-1-segment.json` | – | Canvas |
| 4 | `04-intersection.png` | `stage-2-circles.json` | Click **Point**, hover the upper crossing until the gray dot shows | Canvas, with pointer |
| 5 | `05-triangle.png` | `stage-3-triangle.json` | – | Canvas |
| 6 | `06-hidden.png` | `stage-3b-hidden.json` | – | Canvas |
| 7 | `07-style-menu.png` | `stage-3b-hidden.json` | Select the three sides, right-click, open **Color** | Canvas with the open menu |
| 8 | `08-object-list.png` | `stage-4-tidy.json` | Tick **Show hidden objects** | Object List pane |
| 9 | `09-measure.png` | `stage-5-measured.json` | – | Canvas and the Measurements table together |
| 10 | `10-export.png` | same | **File → Export**, choose **Auto-fit** and **PNG** | The Export window (drag over it) |
| 11 | `11-midpoint.png` | same | **Construction → Midpoint**, click A, hover B | Canvas including the hint line, with pointer |
| 12 | `12-recording.png` | `recording-start.json` | **Construction → Start Recording**, draw the segment and both circles | Canvas including the orange border and banner |
| 13 | `13-constructions-table.png` | any | Load `equilateralTriangle.json` | Custom Constructions pane |
| 14 | `14-applied.png` | `stage-6-applied.json` | – | Canvas |

After shot 12, choose **Construction → Cancel Recording** so nothing is overwritten.

Two things the draft could not confirm from the code are still open; the capture session did not check them:

- Whether the Backspace key deletes the selection on a Mac laptop, or only Fn+Delete does. The page text avoids naming a key either way.
- That following sections 1–6 of the page text click by click gives the states in the stage files.

## Notes for the design session

- The site has no navigation today, only footer links. A "Getting Started" tab means adding a nav to every page.
- `01-window.png` needs six numbered markers as an overlay (listed under "The window").
- The live diagram uses the same `<euclid-diagram>` element and script as the product page.
- Toolbar icons are available at `src/main/resources/icons/*.png` (24×24) if the page wants them inline next to tool names.
