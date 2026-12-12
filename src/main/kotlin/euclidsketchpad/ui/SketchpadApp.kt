package euclidsketchpad.ui

import euclidsketchpad.export.ExportDialog
import euclidsketchpad.export.ExportRenderer
import euclidsketchpad.geometry.*
import euclidsketchpad.model.ConstructionApplicator
import euclidsketchpad.model.ConstructionRecorder
import euclidsketchpad.model.GeometricObjectManager
import euclidsketchpad.model.StyleSettings
import euclidsketchpad.model.UndoManager
import euclidsketchpad.model.Viewport
import euclidsketchpad.APP_VERSION
import euclidsketchpad.persistence.ConstructionSerializer
import euclidsketchpad.persistence.DiagramSerializer
import javafx.application.Application
import javafx.geometry.Insets
import javafx.geometry.Pos
import javafx.scene.Scene
import javafx.scene.control.*
import javafx.scene.image.Image
import javafx.scene.image.ImageView
import javafx.scene.input.KeyCombination
import javafx.scene.layout.BorderPane
import javafx.scene.layout.Priority
import javafx.scene.layout.VBox
import javafx.stage.DirectoryChooser
import javafx.stage.FileChooser
import javafx.stage.Stage
import atlantafx.base.theme.PrimerLight
import java.io.File

class SketchpadApp : Application() {

    override fun start(stage: Stage) {
        Application.setUserAgentStylesheet(PrimerLight().userAgentStylesheet)

        val manager = GeometricObjectManager()
        val styleSettings = StyleSettings()
        manager.onObjectAdded = { obj ->
            manager.getMetadata(obj.id)?.let { styleSettings.applyDefaults(it, obj) }
        }
        val undoManager = UndoManager(manager)
        val recorder = ConstructionRecorder(manager)

        val canvasPane = CanvasPane(manager, undoManager)
        val hitTester = canvasPane.hitTester
        hitTester.rebuildIntersectionCache()

        // Initial checkpoint (empty state)
        undoManager.checkpoint()
        undoManager.markSaved()

        // Set by any pan, zoom or Reset View; cleared by Save, Open and New. Not part of undo.
        var viewChanged = false
        canvasPane.onViewChanged = { viewChanged = true }
        fun hasUnsaved() = undoManager.hasUnsavedChanges() || viewChanged

        // Forward declarations
        lateinit var selectionTool: SelectionTool
        lateinit var sidebar: Sidebar

        val requestRender: () -> Unit = {
            canvasPane.selectedIds = selectionTool.selectedIds
            canvasPane.renderAll()
            sidebar.setSelectedIds(selectionTool.selectedIds)
            sidebar.refresh()
        }

        fun clearSelection() {
            selectionTool.selectedIds.clear()
            canvasPane.selectedIds = emptySet()
            sidebar.setSelectedIds(emptySet())
        }

        fun setSelection(ids: Set<Int>) {
            selectionTool.selectedIds.clear()
            selectionTool.selectedIds.addAll(ids)
            canvasPane.selectedIds = ids
            sidebar.setSelectedIds(ids)
        }

        // Create sidebar (with onApplyConstruction callback, wired below)
        sidebar = Sidebar(manager, undoManager, hitTester, { ids ->
            // Sync selection to selectionTool and canvasPane only — don't call back
            // into sidebar.setSelectedIds() since the change originated from the sidebar
            selectionTool.selectedIds.clear()
            selectionTool.selectedIds.addAll(ids)
            canvasPane.selectedIds = ids
            canvasPane.renderAll()
        }, requestRender, onApplyConstruction = { loaded ->
            if (loaded.inputTypes.isEmpty()) {
                // Zero inputs: apply immediately
                ConstructionApplicator.apply(loaded, emptyList(), manager)
                hitTester.rebuildIntersectionCache()
                undoManager.checkpoint()
                requestRender()
            } else {
                clearSelection()
                canvasPane.startApplyMode(
                    loaded.inputTypes,
                    onComplete = { selectedIds ->
                        ConstructionApplicator.apply(loaded, selectedIds, manager)
                        hitTester.rebuildIntersectionCache()
                        undoManager.checkpoint()
                        requestRender()
                    },
                    onCancel = {
                        canvasPane.renderAll()
                    },
                    previewProvider = { collectedIds, hoveredId ->
                        ConstructionApplicator.computePreview(loaded, collectedIds + hoveredId, manager)
                    }
                )
                requestRender()
            }
        })

        // Create tools
        val viewportProvider = { canvasPane.getViewportMathBounds() }
        selectionTool = SelectionTool(
            manager, hitTester, undoManager, requestRender, viewportProvider,
            allObjectsSelected = {
                val sel = selectionTool.selectedIds
                sel.isNotEmpty() && manager.allObjects().all { sel.contains(it.id) }
            },
            panViewport = { dx, dy -> canvasPane.panBy(dx, dy) }
        )
        val pointTool = PointTool(manager, hitTester, undoManager, canvasPane.previewGroup, canvasPane.transform, requestRender, viewportProvider)
        val lineTool = LineTool(manager, hitTester, undoManager, canvasPane.previewGroup, canvasPane.transform, requestRender, viewportProvider)
        val circleTool = CircleTool(manager, hitTester, undoManager, canvasPane.previewGroup, canvasPane.transform, requestRender, viewportProvider)
        val angleTool = AngleTool(manager, hitTester, undoManager, canvasPane.previewGroup, canvasPane.transform, requestRender, viewportProvider)
        val regionTool = RegionTool(manager, hitTester, undoManager, canvasPane.previewGroup, canvasPane.transform, requestRender, viewportProvider)
        val labelTool = LabelTool(manager, hitTester, undoManager, canvasPane.transform, canvasPane, requestRender)

        val toolbar = Toolbar { toolType ->
            when (toolType) {
                ToolType.SELECT -> {
                    clearSelection()
                    canvasPane.setTool(selectionTool)
                }
                ToolType.POINT -> {
                    clearSelection()
                    canvasPane.setTool(pointTool)
                }
                ToolType.SEGMENT -> {
                    clearSelection()
                    lineTool.subMode = LineSubMode.SEGMENT
                    canvasPane.setTool(lineTool)
                }
                ToolType.RAY -> {
                    clearSelection()
                    lineTool.subMode = LineSubMode.RAY
                    canvasPane.setTool(lineTool)
                }
                ToolType.LINE -> {
                    clearSelection()
                    lineTool.subMode = LineSubMode.LINE
                    canvasPane.setTool(lineTool)
                }
                ToolType.CIRCLE -> {
                    clearSelection()
                    canvasPane.setTool(circleTool)
                }
                ToolType.ANGLE -> {
                    clearSelection()
                    canvasPane.setTool(angleTool)
                }
                ToolType.REGION -> {
                    clearSelection()
                    canvasPane.setTool(regionTool)
                }
                ToolType.LABEL -> {
                    clearSelection()
                    canvasPane.setTool(labelTool)
                }
            }
            requestRender()
        }

        // Menu bar
        val menuBar = MenuBar()
        val fileMenu = Menu("File")

        val saveItem = MenuItem("Save")
        saveItem.accelerator = KeyCombination.valueOf("Shortcut+S")
        saveItem.setOnAction {
            val chooser = FileChooser()
            chooser.extensionFilters.add(FileChooser.ExtensionFilter("JSON files", "*.json"))
            chooser.title = "Save Diagram"
            val file = chooser.showSaveDialog(stage) ?: return@setOnAction
            val json = DiagramSerializer.serialize(manager, canvasPane.viewport)
            file.writeText(json)
            undoManager.markSaved()
            viewChanged = false
        }

        val openItem = MenuItem("Open")
        openItem.accelerator = KeyCombination.valueOf("Shortcut+O")
        openItem.setOnAction {
            if (confirmUnsaved(hasUnsaved())) {
                val chooser = FileChooser()
                chooser.extensionFilters.add(FileChooser.ExtensionFilter("JSON files", "*.json"))
                chooser.title = "Open Diagram"
                val file = chooser.showOpenDialog(stage) ?: return@setOnAction
                try {
                    val json = file.readText()
                    // Parse and validate version before resetting the current diagram
                    val diagram = DiagramSerializer.parseDiagram(json)
                    DiagramSerializer.validateAppName(diagram.appName)
                    DiagramSerializer.validateVersion(diagram.version)
                    resetDiagram(manager, undoManager, hitTester)
                    canvasPane.viewport = DiagramSerializer.deserialize(json, manager)
                    viewChanged = false
                    undoManager.checkpoint()
                    undoManager.markSaved()
                    hitTester.rebuildIntersectionCache()
                    requestRender()
                } catch (e: Exception) {
                    Alert(Alert.AlertType.ERROR, e.message ?: "Failed to open file.").showAndWait()
                }
            }
        }

        val resetItem = MenuItem("New")
        resetItem.accelerator = KeyCombination.valueOf("Shortcut+N")
        resetItem.setOnAction {
            if (confirmUnsaved(hasUnsaved())) {
                resetDiagram(manager, undoManager, hitTester)
                canvasPane.viewport = Viewport.DEFAULT
                viewChanged = false
                requestRender()
            }
        }

        // Forward declarations for view menu items disabled during export
        lateinit var toggleObjectsItem: MenuItem
        lateinit var toggleConstructionsItem: MenuItem
        lateinit var toggleMeasurementsItem: MenuItem

        val exportItem = MenuItem("Export")
        exportItem.accelerator = KeyCombination.valueOf("Shortcut+E")
        exportItem.setOnAction {
            clearSelection()
            canvasPane.hoveredId = null
            requestRender()
            toggleObjectsItem.isDisable = true
            toggleConstructionsItem.isDisable = true
            toggleMeasurementsItem.isDisable = true
            sidebar.setCloseButtonsDisabled(true)
            val dialog = ExportDialog(stage, canvasPane, manager,
                onExport = { settings, file ->
                    ExportRenderer.export(settings, manager, file)
                },
                onCustomModeChanged = { custom ->
                    toolbar.isDisable = custom
                },
                onDialogClosed = {
                    toggleObjectsItem.isDisable = false
                    toggleConstructionsItem.isDisable = false
                    toggleMeasurementsItem.isDisable = false
                    sidebar.setCloseButtonsDisabled(false)
                }
            )
            dialog.show()
        }

        fileMenu.items.addAll(resetItem, SeparatorMenuItem(), saveItem, openItem, SeparatorMenuItem(), exportItem)

        val actionMenu = Menu("Action")
        val selectAllItem = MenuItem("Select All")
        selectAllItem.accelerator = KeyCombination.valueOf("Shortcut+A")
        selectAllItem.setOnAction {
            setSelection(manager.allObjects().map { it.id }.toSet())
            requestRender()
        }
        val deselectAllItem = MenuItem("Deselect All")
        deselectAllItem.accelerator = KeyCombination.valueOf("Shortcut+Shift+A")
        deselectAllItem.setOnAction {
            clearSelection()
            requestRender()
        }
        val selectParentsItem = MenuItem("Select Parents")
        selectParentsItem.accelerator = KeyCombination.valueOf("Shortcut+Shift+P")
        selectParentsItem.setOnAction {
            val currentIds = selectionTool.selectedIds.toSet()
            if (currentIds.isNotEmpty()) {
                var parentIds: Set<Int>? = null
                for (id in currentIds) {
                    val obj = manager.getObject(id) ?: continue
                    val objParents = obj.parentIds.toSet()
                    parentIds = parentIds?.intersect(objParents) ?: objParents
                }
                setSelection(parentIds ?: emptySet())
                requestRender()
            }
        }
        val selectChildrenItem = MenuItem("Select Children")
        selectChildrenItem.accelerator = KeyCombination.valueOf("Shortcut+Shift+C")
        selectChildrenItem.setOnAction {
            val currentIds = selectionTool.selectedIds.toSet()
            if (currentIds.isNotEmpty()) {
                val childIds = mutableSetOf<Int>()
                for (obj in manager.allObjects()) {
                    if (currentIds.all { it in obj.parentIds }) {
                        childIds.add(obj.id)
                    }
                }
                setSelection(childIds)
                requestRender()
            }
        }
        val showItem = MenuItem("Show")
        showItem.accelerator = KeyCombination.valueOf("Shortcut+Shift+I")
        showItem.setOnAction {
            val ids = selectionTool.selectedIds.toList()
            if (ids.isNotEmpty()) {
                var changed = false
                for (id in ids) {
                    val meta = manager.getMetadata(id) ?: continue
                    if (!meta.visible) {
                        meta.visible = true
                        changed = true
                    }
                }
                if (changed) {
                    hitTester.rebuildIntersectionCache()
                    undoManager.checkpoint()
                    requestRender()
                }
            }
        }
        val hideItem = MenuItem("Hide")
        hideItem.accelerator = KeyCombination.valueOf("Shortcut+I")
        hideItem.setOnAction {
            val ids = selectionTool.selectedIds.toList()
            if (ids.isNotEmpty()) {
                for (id in ids) {
                    val meta = manager.getMetadata(id) ?: continue
                    meta.visible = false
                    meta.labelVisible = false
                }
                clearSelection()
                hitTester.rebuildIntersectionCache()
                undoManager.checkpoint()
                requestRender()
            }
        }
        val deleteItem = MenuItem("Delete")
        deleteItem.accelerator = KeyCombination.valueOf("Delete")
        deleteItem.setOnAction {
            val ids = selectionTool.selectedIds.toList()
            if (ids.isEmpty()) return@setOnAction
            val alert = Alert(Alert.AlertType.CONFIRMATION, "Delete ${ids.size} selected object(s) and their descendants?")
            alert.showAndWait().ifPresent { result ->
                if (result == ButtonType.OK) {
                    for (id in ids) {
                        if (manager.getObject(id) != null) {
                            manager.removeWithDescendants(id)
                        }
                    }
                    clearSelection()
                    hitTester.rebuildIntersectionCache()
                    undoManager.checkpoint()
                    requestRender()
                }
            }
        }
        val measureItem = MenuItem("Measure")
        measureItem.accelerator = KeyCombination.valueOf("Shortcut+M")
        measureItem.setOnAction {
            val ids = selectionTool.selectedIds.toList()
            if (ids.isNotEmpty()) {
                var changed = false
                for (id in ids) {
                    val obj = manager.getObject(id) ?: continue
                    if (MeasurementUtils.measure(obj) == null) continue
                    val meta = manager.getMetadata(id) ?: continue
                    if (!meta.inMeasurementTable) {
                        changed = true
                        meta.inMeasurementTable = true
                    }
                }
                if (changed) {
                    undoManager.checkpoint()
                    requestRender()
                }
            }
        }
        val undoItem = MenuItem("Undo")
        undoItem.accelerator = KeyCombination.valueOf("Shortcut+Z")
        undoItem.setOnAction {
            if (undoManager.undo()) {
                clearSelection()
                hitTester.rebuildIntersectionCache()
                requestRender()
            }
        }
        val redoItem = MenuItem("Redo")
        redoItem.accelerator = KeyCombination.valueOf("Shortcut+Shift+Z")
        redoItem.setOnAction {
            if (undoManager.redo()) {
                clearSelection()
                hitTester.rebuildIntersectionCache()
                requestRender()
            }
        }
        val clearMeasurementsItem = MenuItem("Clear Measurements")
        clearMeasurementsItem.accelerator = KeyCombination.valueOf("Shortcut+Shift+M")
        clearMeasurementsItem.setOnAction {
            var changed = false
            for (obj in manager.allObjects()) {
                val meta = manager.getMetadata(obj.id) ?: continue
                if (meta.inMeasurementTable) {
                    meta.inMeasurementTable = false
                    changed = true
                }
            }
            if (changed) {
                undoManager.checkpoint()
                requestRender()
            }
        }
        actionMenu.items.addAll(selectAllItem, deselectAllItem, selectParentsItem, selectChildrenItem, SeparatorMenuItem(), showItem, hideItem, deleteItem, SeparatorMenuItem(), undoItem, redoItem, SeparatorMenuItem(), measureItem, clearMeasurementsItem)

        // Construction menu
        val constructionMenu = Menu("Construction")
        val startRecordingItem = MenuItem("Start Recording")
        startRecordingItem.accelerator = KeyCombination.valueOf("Shortcut+R")
        val saveRecordingItem = MenuItem("Save Recording")
        saveRecordingItem.accelerator = KeyCombination.valueOf("Shortcut+Shift+S")
        val cancelRecordingItem = MenuItem("Cancel Recording")
        val loadRecordingItem = MenuItem("Load Construction")
        loadRecordingItem.accelerator = KeyCombination.valueOf("Shortcut+L")

        // Initial states: not recording
        saveRecordingItem.isDisable = true
        cancelRecordingItem.isDisable = true

        // Forward declarations for items created after setRecordingMenuState
        lateinit var loadFolderItem: MenuItem
        lateinit var unloadAllItem: MenuItem

        fun setRecordingMenuState(recording: Boolean) {
            startRecordingItem.isDisable = recording
            loadRecordingItem.isDisable = recording
            loadFolderItem.isDisable = recording
            unloadAllItem.isDisable = recording
            saveRecordingItem.isDisable = !recording
            cancelRecordingItem.isDisable = !recording
            // Disable file menu items during recording
            saveItem.isDisable = recording
            openItem.isDisable = recording
            resetItem.isDisable = recording
            exportItem.isDisable = recording
        }

        startRecordingItem.setOnAction {
            recorder.startRecording()
            canvasPane.setRecordingMode(true)
            hitTester.rebuildIntersectionCache()
            undoManager.checkpoint()
            undoManager.setMinIndex(undoManager.currentIndex())
            setRecordingMenuState(true)
            requestRender()
        }

        saveRecordingItem.setOnAction {
            val chooser = FileChooser()
            chooser.extensionFilters.add(FileChooser.ExtensionFilter("JSON files", "*.json"))
            chooser.title = "Save Construction"
            val file = chooser.showSaveDialog(stage) ?: return@setOnAction
            ConstructionSerializer.saveConstruction(manager, file)
            recorder.endRecording()
            canvasPane.setRecordingMode(false)
            undoManager.setMinIndex(null)
            setRecordingMenuState(false)
            hitTester.rebuildIntersectionCache()
            undoManager.checkpoint()
            requestRender()
        }

        cancelRecordingItem.setOnAction {
            recorder.cancelRecording()
            canvasPane.setRecordingMode(false)
            undoManager.setMinIndex(null)
            setRecordingMenuState(false)
            hitTester.rebuildIntersectionCache()
            requestRender()
        }

        // ESC fallthrough from canvas: cancel recording when no tool/apply-mode handled it
        canvasPane.onEscapeFallthrough = {
            if (recorder.isRecording) {
                cancelRecordingItem.fire()
            }
        }

        fun loadConstructionFiles(files: List<File>) {
            if (files.isEmpty()) return
            val failures = mutableListOf<String>()
            for (file in files) {
                try {
                    val loaded = ConstructionSerializer.loadFromFile(file)
                    sidebar.addConstruction(loaded)
                } catch (e: Exception) {
                    failures.add("${file.name}: ${e.message}")
                }
            }
            if (failures.isNotEmpty()) {
                val msg = "Failed to load ${failures.size} file(s):\n" +
                    failures.joinToString("\n") { "- $it" }
                Alert(Alert.AlertType.ERROR, msg).showAndWait()
            }
        }

        loadRecordingItem.setOnAction {
            val chooser = FileChooser()
            chooser.extensionFilters.add(FileChooser.ExtensionFilter("JSON files", "*.json"))
            chooser.title = "Load Construction"
            val files = chooser.showOpenMultipleDialog(stage) ?: return@setOnAction
            loadConstructionFiles(files)
        }

        loadFolderItem = MenuItem("Load from Folder...")
        loadFolderItem.accelerator = KeyCombination.valueOf("Shortcut+Shift+L")
        loadFolderItem.setOnAction {
            val chooser = DirectoryChooser()
            chooser.title = "Load Constructions from Folder"
            val dir = chooser.showDialog(stage) ?: return@setOnAction
            val files = dir.listFiles { f: File -> f.extension.equals("json", ignoreCase = true) }
                ?.sortedBy { it.name }
                ?: emptyList()
            loadConstructionFiles(files)
        }

        unloadAllItem = MenuItem("Unload All")
        unloadAllItem.accelerator = KeyCombination.valueOf("Shortcut+U")
        unloadAllItem.setOnAction {
            sidebar.clearAllConstructions()
        }

        fun builtInPreviewProvider(
            factory: (id: Int, parentIds: List<Int>) -> GeometricObject
        ): (List<Int>, Int) -> List<GeometricObject> = { collectedIds, hoveredId ->
            val allIds = collectedIds + hoveredId
            val obj = factory(-1, allIds)
            val tempObjects = linkedMapOf<Int, GeometricObject>()
            tempObjects.putAll(manager.objectMap())
            tempObjects[-1] = obj
            obj.recompute(tempObjects)
            if (obj.isDefined) listOf(obj) else emptyList()
        }

        val midpointItem = MenuItem("Midpoint").apply {
            setOnAction {
                clearSelection()
                canvasPane.startApplyMode(
                    listOf("Point", "Point"),
                    onComplete = { ids ->
                        manager.addObject { id -> Midpoint(id, ids[0], ids[1]) }
                        manager.propagateFrom(0)
                        hitTester.rebuildIntersectionCache()
                        undoManager.checkpoint()
                        requestRender()
                    },
                    onCancel = { canvasPane.renderAll() },
                    previewProvider = builtInPreviewProvider { id, ids -> Midpoint(id, ids[0], ids[1]) }
                )
                requestRender()
            }
        }
        val parallelLineItem = MenuItem("Parallel Line").apply {
            setOnAction {
                clearSelection()
                canvasPane.startApplyMode(
                    listOf("Point", "Linear"),
                    onComplete = { ids ->
                        manager.addObject { id -> ParallelLine(id, ids[0], ids[1]) }
                        manager.propagateFrom(0)
                        hitTester.rebuildIntersectionCache()
                        undoManager.checkpoint()
                        requestRender()
                    },
                    onCancel = { canvasPane.renderAll() },
                    previewProvider = builtInPreviewProvider { id, ids -> ParallelLine(id, ids[0], ids[1]) }
                )
                requestRender()
            }
        }
        val perpendicularLineItem = MenuItem("Perpendicular Line").apply {
            setOnAction {
                clearSelection()
                canvasPane.startApplyMode(
                    listOf("Point", "Linear"),
                    onComplete = { ids ->
                        manager.addObject { id -> PerpendicularLine(id, ids[0], ids[1]) }
                        manager.propagateFrom(0)
                        hitTester.rebuildIntersectionCache()
                        undoManager.checkpoint()
                        requestRender()
                    },
                    onCancel = { canvasPane.renderAll() },
                    previewProvider = builtInPreviewProvider { id, ids -> PerpendicularLine(id, ids[0], ids[1]) }
                )
                requestRender()
            }
        }
        val reflectionPointItem = MenuItem("Reflection Point").apply {
            setOnAction {
                clearSelection()
                canvasPane.startApplyMode(
                    listOf("Point", "Linear"),
                    onComplete = { ids ->
                        manager.addObject { id -> ReflectionPoint(id, ids[0], ids[1]) }
                        manager.propagateFrom(0)
                        hitTester.rebuildIntersectionCache()
                        undoManager.checkpoint()
                        requestRender()
                    },
                    onCancel = { canvasPane.renderAll() },
                    previewProvider = builtInPreviewProvider { id, ids -> ReflectionPoint(id, ids[0], ids[1]) }
                )
                requestRender()
            }
        }

        constructionMenu.items.addAll(
            startRecordingItem, saveRecordingItem, cancelRecordingItem,
            SeparatorMenuItem(),
            loadRecordingItem, loadFolderItem, unloadAllItem,
            SeparatorMenuItem(),
            midpointItem, parallelLineItem, perpendicularLineItem, reflectionPointItem
        )

        // Center column: toolbar on top, canvas below
        val centerColumn = VBox()
        centerColumn.children.addAll(toolbar, canvasPane)
        VBox.setVgrow(canvasPane, Priority.ALWAYS)

        // 3-column horizontal SplitPane
        val mainSplit = SplitPane()
        mainSplit.orientation = javafx.geometry.Orientation.HORIZONTAL
        mainSplit.items.addAll(sidebar.leftPane, centerColumn, sidebar.rightPane)
        mainSplit.setDividerPositions(0.30, 0.70)

        val viewMenu = Menu("View")
        val toggleGridItem = MenuItem("Show Grid")
        toggleGridItem.accelerator = KeyCombination.valueOf("Shortcut+G")
        toggleGridItem.setOnAction {
            canvasPane.gridVisible = !canvasPane.gridVisible
            toggleGridItem.text = if (canvasPane.gridVisible) "Hide Grid" else "Show Grid"
            requestRender()
        }
        val transformViewItem = MenuItem("Transform View")
        transformViewItem.setOnAction { canvasPane.showViewHint() }
        val resetViewItem = MenuItem("Reset View")
        resetViewItem.setOnAction {
            canvasPane.viewport = Viewport.DEFAULT
            viewChanged = true
            requestRender()
        }
        // Table visibility toggles
        var objectsVisible = true
        var constructionsVisible = true
        var measurementsVisible = true

        fun updateMainSplitLayout() {
            mainSplit.items.clear()
            if (objectsVisible) mainSplit.items.add(sidebar.leftPane)
            mainSplit.items.add(centerColumn)
            if (!sidebar.isRightPaneEmpty) mainSplit.items.add(sidebar.rightPane)
            when {
                objectsVisible && !sidebar.isRightPaneEmpty -> mainSplit.setDividerPositions(0.30, 0.70)
                objectsVisible -> mainSplit.setDividerPositions(0.30)
                !sidebar.isRightPaneEmpty -> mainSplit.setDividerPositions(0.70)
            }
        }

        toggleObjectsItem = MenuItem("Hide Object List")
        toggleObjectsItem.setOnAction {
            objectsVisible = !objectsVisible
            toggleObjectsItem.text = if (objectsVisible) "Hide Object List" else "Show Object List"
            if (objectsVisible) requestRender()
            updateMainSplitLayout()
        }

        toggleConstructionsItem = MenuItem("Hide Custom Constructions")
        toggleConstructionsItem.setOnAction {
            constructionsVisible = !constructionsVisible
            toggleConstructionsItem.text = if (constructionsVisible) "Hide Custom Constructions" else "Show Custom Constructions"
            sidebar.setConstructionsVisible(constructionsVisible)
            updateMainSplitLayout()
        }

        toggleMeasurementsItem = MenuItem("Hide Measurements")
        toggleMeasurementsItem.setOnAction {
            measurementsVisible = !measurementsVisible
            toggleMeasurementsItem.text = if (measurementsVisible) "Hide Measurements" else "Show Measurements"
            sidebar.setMeasurementsVisible(measurementsVisible)
            updateMainSplitLayout()
        }

        viewMenu.items.addAll(toggleGridItem, transformViewItem, resetViewItem, SeparatorMenuItem(), toggleObjectsItem, toggleConstructionsItem, toggleMeasurementsItem)

        sidebar.onCloseObjectList = { toggleObjectsItem.fire() }
        sidebar.onCloseConstructions = { toggleConstructionsItem.fire() }
        sidebar.onCloseMeasurements = { toggleMeasurementsItem.fire() }

        val aboutMenu = Menu("About")
        val aboutItem = MenuItem("About Euclid Sketchpad")
        aboutItem.setOnAction {
            val dialog = Dialog<Void>()
            dialog.title = "About Euclid Sketchpad"
            dialog.dialogPane.buttonTypes.add(ButtonType.CLOSE)

            val content = VBox(12.0)
            content.alignment = Pos.CENTER
            content.padding = Insets(16.0)

            val iconStream = javaClass.getResourceAsStream("/icons/app-icon.png")
            if (iconStream != null) {
                val imageView = ImageView(Image(iconStream))
                imageView.fitWidth = 96.0
                imageView.fitHeight = 96.0
                imageView.isPreserveRatio = true
                content.children.add(imageView)
            }

            content.children.addAll(
                Label("Euclid Sketchpad").apply { style = "-fx-font-size: 18px; -fx-font-weight: bold;" },
                Label("Version $APP_VERSION"),
                Label("A compass-and-straightedge construction tool for geometry education."),
                Label("Copyright \u00a9 2026 Carto Wong"),
                Label("Licensed under the GNU General Public License v3.0"),
                Hyperlink("github.com/cartowong/euclid-sketchpad").apply {
                    setOnAction {
                        hostServices.showDocument("https://github.com/cartowong/euclid-sketchpad")
                    }
                },
                Hyperlink("Third-Party Licenses").apply {
                    setOnAction {
                        val noticesDialog = Dialog<Void>()
                        noticesDialog.title = "Third-Party Licenses"
                        noticesDialog.dialogPane.buttonTypes.add(ButtonType.CLOSE)
                        val noticesText = SketchpadApp::class.java.getResourceAsStream("/THIRD_PARTY_NOTICES")
                            ?.bufferedReader()?.readText() ?: "Could not load third-party notices."
                        val textArea = javafx.scene.control.TextArea(noticesText)
                        textArea.isEditable = false
                        textArea.isWrapText = true
                        textArea.prefWidth = 600.0
                        textArea.prefHeight = 400.0
                        noticesDialog.dialogPane.content = textArea
                        noticesDialog.initOwner(stage)
                        noticesDialog.showAndWait()
                    }
                }
            )

            dialog.dialogPane.content = content
            dialog.initOwner(stage)
            dialog.showAndWait()
        }
        aboutMenu.items.add(aboutItem)

        // --- Style Menu ---
        val styleMenu = Menu("Style")

        fun colorSubMenu(label: String, category: String, getter: () -> String, setter: (String) -> Unit): Menu {
            val menu = Menu(label)
            val group = ToggleGroup()
            for (name in StyleSettings.COLOR_MAP.keys) {
                val item = RadioMenuItem(name.replaceFirstChar { ch -> ch.uppercase() })
                item.toggleGroup = group
                item.isSelected = getter() == name
                item.setOnAction {
                    val matchingIds = selectionTool.selectedIds.filter { id ->
                        manager.getObject(id)?.let { obj -> StyleSettings.categoryOf(obj) } == category
                    }
                    if (matchingIds.isNotEmpty()) {
                        for (id in matchingIds) { manager.getMetadata(id)?.color = name }
                        undoManager.checkpoint()
                        requestRender()
                    } else {
                        setter(name)
                    }
                }
                menu.items.add(item)
            }
            menu.setOnShowing {
                val current = getter()
                for (item in menu.items) {
                    if (item is RadioMenuItem) {
                        item.isSelected = item.text.lowercase() == current
                    }
                }
            }
            return menu
        }

        fun sizeSubMenu(label: String, category: String, getter: () -> String, setter: (String) -> Unit): Menu {
            val menu = Menu(label)
            val group = ToggleGroup()
            for (size in listOf("small", "medium", "large")) {
                val item = RadioMenuItem(size.replaceFirstChar { ch -> ch.uppercase() })
                item.toggleGroup = group
                item.isSelected = getter() == size
                item.setOnAction {
                    val matchingIds = selectionTool.selectedIds.filter { id ->
                        manager.getObject(id)?.let { obj -> StyleSettings.categoryOf(obj) } == category
                    }
                    if (matchingIds.isNotEmpty()) {
                        for (id in matchingIds) { manager.getMetadata(id)?.size = size }
                        undoManager.checkpoint()
                        requestRender()
                    } else {
                        setter(size)
                    }
                }
                menu.items.add(item)
            }
            menu.setOnShowing {
                val current = getter()
                for (item in menu.items) {
                    if (item is RadioMenuItem) {
                        item.isSelected = item.text.lowercase() == current
                    }
                }
            }
            return menu
        }

        fun strokeStyleSubMenu(category: String, getter: () -> String, setter: (String) -> Unit): Menu {
            val menu = Menu("Stroke Style")
            val group = ToggleGroup()
            for (style in listOf("solid", "dashed")) {
                val item = RadioMenuItem(style.replaceFirstChar { ch -> ch.uppercase() })
                item.toggleGroup = group
                item.isSelected = getter() == style
                item.setOnAction {
                    val matchingIds = selectionTool.selectedIds.filter { id ->
                        manager.getObject(id)?.let { obj -> StyleSettings.categoryOf(obj) } == category
                    }
                    if (matchingIds.isNotEmpty()) {
                        for (id in matchingIds) { manager.getMetadata(id)?.strokeStyle = style }
                        undoManager.checkpoint()
                        requestRender()
                    } else {
                        setter(style)
                    }
                }
                menu.items.add(item)
            }
            menu.setOnShowing {
                val current = getter()
                for (item in menu.items) {
                    if (item is RadioMenuItem) {
                        item.isSelected = item.text.lowercase() == current
                    }
                }
            }
            return menu
        }

        fun strokeThicknessSubMenu(category: String, getter: () -> String, setter: (String) -> Unit): Menu {
            val menu = Menu("Stroke Thickness")
            val group = ToggleGroup()
            for (thickness in listOf("thin", "normal", "thick")) {
                val item = RadioMenuItem(thickness.replaceFirstChar { ch -> ch.uppercase() })
                item.toggleGroup = group
                item.isSelected = getter() == thickness
                item.setOnAction {
                    val matchingIds = selectionTool.selectedIds.filter { id ->
                        manager.getObject(id)?.let { obj -> StyleSettings.categoryOf(obj) } == category
                    }
                    if (matchingIds.isNotEmpty()) {
                        for (id in matchingIds) { manager.getMetadata(id)?.strokeThickness = thickness }
                        undoManager.checkpoint()
                        requestRender()
                    } else {
                        setter(thickness)
                    }
                }
                menu.items.add(item)
            }
            menu.setOnShowing {
                val current = getter()
                for (item in menu.items) {
                    if (item is RadioMenuItem) {
                        item.isSelected = item.text.lowercase() == current
                    }
                }
            }
            return menu
        }

        val pointStyleMenu = Menu("Point")
        pointStyleMenu.items.addAll(
            colorSubMenu("Color", "Point", { styleSettings.pointColor }, { styleSettings.pointColor = it }),
            sizeSubMenu("Size", "Point", { styleSettings.pointSize }, { styleSettings.pointSize = it })
        )

        val linearStyleMenu = Menu("Linear")
        linearStyleMenu.items.addAll(
            colorSubMenu("Color", "Linear", { styleSettings.linearColor }, { styleSettings.linearColor = it }),
            strokeStyleSubMenu("Linear", { styleSettings.linearStrokeStyle }, { styleSettings.linearStrokeStyle = it }),
            strokeThicknessSubMenu("Linear", { styleSettings.linearStrokeThickness }, { styleSettings.linearStrokeThickness = it })
        )

        val circleStyleMenu = Menu("Circle")
        circleStyleMenu.items.addAll(
            colorSubMenu("Color", "Circle", { styleSettings.circleColor }, { styleSettings.circleColor = it }),
            strokeStyleSubMenu("Circle", { styleSettings.circleStrokeStyle }, { styleSettings.circleStrokeStyle = it }),
            strokeThicknessSubMenu("Circle", { styleSettings.circleStrokeThickness }, { styleSettings.circleStrokeThickness = it })
        )

        val angleStyleMenu = Menu("Angle")
        angleStyleMenu.items.addAll(
            colorSubMenu("Color", "Angle", { styleSettings.angleColor }, { styleSettings.angleColor = it }),
            sizeSubMenu("Size", "Angle", { styleSettings.angleSize }, { styleSettings.angleSize = it })
        )

        val regionStyleMenu = Menu("Region")
        regionStyleMenu.items.add(
            colorSubMenu("Color", "Region", { styleSettings.regionColor }, { styleSettings.regionColor = it })
        )

        styleMenu.items.addAll(pointStyleMenu, linearStyleMenu, circleStyleMenu, angleStyleMenu, regionStyleMenu)

        menuBar.menus.addAll(fileMenu, actionMenu, constructionMenu, styleMenu, viewMenu, aboutMenu)

        // --- Right-click context menu for per-object styling ---
        fun buildStyleContextMenu(screenX: Double, screenY: Double) {
            val selectedIds = selectionTool.selectedIds.toSet()
            if (selectedIds.isEmpty()) return

            // Determine category of all selected objects
            val categories = selectedIds.mapNotNull { id ->
                manager.getObject(id)?.let { StyleSettings.categoryOf(it) }
            }.toSet()
            if (categories.size != 1) return
            val category = categories.first()

            val contextMenu = ContextMenu()

            fun colorContextSubMenu(): Menu {
                val menu = Menu("Color")
                val group = ToggleGroup()
                val colors = selectedIds.mapNotNull { manager.getMetadata(it)?.color }.toSet()
                val current = if (colors.size == 1) colors.first() else null
                for (name in StyleSettings.COLOR_MAP.keys) {
                    val item = RadioMenuItem(name.replaceFirstChar { it.uppercase() })
                    item.toggleGroup = group
                    item.isSelected = name == current
                    item.setOnAction {
                        for (id in selectedIds) {
                            manager.getMetadata(id)?.color = name
                        }
                        undoManager.checkpoint()
                        requestRender()
                    }
                    menu.items.add(item)
                }
                return menu
            }

            fun sizeContextSubMenu(): Menu {
                val menu = Menu("Size")
                val group = ToggleGroup()
                val sizes = selectedIds.mapNotNull { manager.getMetadata(it)?.size }.toSet()
                val current = if (sizes.size == 1) sizes.first() else null
                for (size in listOf("small", "medium", "large")) {
                    val item = RadioMenuItem(size.replaceFirstChar { it.uppercase() })
                    item.toggleGroup = group
                    item.isSelected = size == current
                    item.setOnAction {
                        for (id in selectedIds) {
                            manager.getMetadata(id)?.size = size
                        }
                        undoManager.checkpoint()
                        requestRender()
                    }
                    menu.items.add(item)
                }
                return menu
            }

            fun strokeStyleContextSubMenu(): Menu {
                val menu = Menu("Stroke Style")
                val group = ToggleGroup()
                val styles = selectedIds.mapNotNull { manager.getMetadata(it)?.strokeStyle }.toSet()
                val current = if (styles.size == 1) styles.first() else null
                for (style in listOf("solid", "dashed")) {
                    val item = RadioMenuItem(style.replaceFirstChar { it.uppercase() })
                    item.toggleGroup = group
                    item.isSelected = style == current
                    item.setOnAction {
                        for (id in selectedIds) {
                            manager.getMetadata(id)?.strokeStyle = style
                        }
                        undoManager.checkpoint()
                        requestRender()
                    }
                    menu.items.add(item)
                }
                return menu
            }

            fun strokeThicknessContextSubMenu(): Menu {
                val menu = Menu("Stroke Thickness")
                val group = ToggleGroup()
                val thicknesses = selectedIds.mapNotNull { manager.getMetadata(it)?.strokeThickness }.toSet()
                val current = if (thicknesses.size == 1) thicknesses.first() else null
                for (thickness in listOf("thin", "normal", "thick")) {
                    val item = RadioMenuItem(thickness.replaceFirstChar { it.uppercase() })
                    item.toggleGroup = group
                    item.isSelected = thickness == current
                    item.setOnAction {
                        for (id in selectedIds) {
                            manager.getMetadata(id)?.strokeThickness = thickness
                        }
                        undoManager.checkpoint()
                        requestRender()
                    }
                    menu.items.add(item)
                }
                return menu
            }

            when (category) {
                "Point" -> {
                    contextMenu.items.addAll(colorContextSubMenu(), sizeContextSubMenu())
                }
                "Linear" -> {
                    contextMenu.items.addAll(colorContextSubMenu(), strokeStyleContextSubMenu(), strokeThicknessContextSubMenu())
                }
                "Circle" -> {
                    contextMenu.items.addAll(colorContextSubMenu(), strokeStyleContextSubMenu(), strokeThicknessContextSubMenu())
                }
                "Angle" -> {
                    contextMenu.items.addAll(colorContextSubMenu(), sizeContextSubMenu())
                }
                "Region" -> {
                    contextMenu.items.add(colorContextSubMenu())
                }
            }

            contextMenu.show(canvasPane, screenX, screenY)
        }

        canvasPane.setOnContextMenuRequested { e ->
            buildStyleContextMenu(e.screenX, e.screenY)
            e.consume()
        }

        sidebar.onContextMenuRequested = { screenX, screenY ->
            buildStyleContextMenu(screenX, screenY)
        }

        val root = BorderPane()
        root.top = menuBar
        root.center = mainSplit

        val scene = Scene(root, 1440.0, 720.0)
        scene.stylesheets.add(javaClass.getResource("/styles/geometry.css")?.toExternalForm() ?: "")

        // Backspace also deletes the selection: the key labeled "delete" on Mac keyboards
        // sends BACK_SPACE, while the menu accelerator only matches DELETE (a menu item
        // can carry one accelerator). A handler, not a filter, so text fields that consume
        // Backspace keep it; the focus check covers non-editable ones that do not.
        scene.addEventHandler(javafx.scene.input.KeyEvent.KEY_PRESSED) { e ->
            if (e.code != javafx.scene.input.KeyCode.BACK_SPACE) return@addEventHandler
            if (e.isShortcutDown || e.isAltDown || e.isShiftDown) return@addEventHandler
            if (scene.focusOwner is TextInputControl) return@addEventHandler
            e.consume()
            deleteItem.fire()
        }

        stage.title = "Euclid Sketchpad"
        val appIconStream = javaClass.getResourceAsStream("/icons/app-icon.png")
        if (appIconStream != null) {
            stage.icons.add(Image(appIconStream))
        }
        stage.scene = scene

        // Window close handler
        stage.setOnCloseRequest { event ->
            if (hasUnsaved()) {
                val alert = Alert(Alert.AlertType.CONFIRMATION, "You have unsaved changes. Close anyway?")
                val result = alert.showAndWait()
                if (result.isEmpty || result.get() != ButtonType.OK) {
                    event.consume()
                    return@setOnCloseRequest
                }
            }
        }

        stage.show()

        // Default tool: selection
        canvasPane.setTool(selectionTool)

        // Render after layout pass so canvas has dimensions
        canvasPane.widthProperty().addListener { _, _, _ -> canvasPane.renderAll() }
        canvasPane.heightProperty().addListener { _, _, _ -> canvasPane.renderAll() }
        canvasPane.renderAll()
    }

    private fun confirmUnsaved(hasUnsaved: Boolean): Boolean {
        if (!hasUnsaved) return true
        val alert = Alert(Alert.AlertType.CONFIRMATION, "You have unsaved changes. Continue?")
        val result = alert.showAndWait()
        return result.isPresent && result.get() == ButtonType.OK
    }

    private fun resetDiagram(manager: GeometricObjectManager, undoManager: UndoManager, hitTester: HitTester) {
        manager.clear()
        undoManager.clear()
        undoManager.checkpoint()
        undoManager.markSaved()
        hitTester.rebuildIntersectionCache()
    }
}
