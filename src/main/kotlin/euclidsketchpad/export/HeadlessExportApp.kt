package euclidsketchpad.export

import euclidsketchpad.model.GeometricObjectManager
import euclidsketchpad.persistence.DiagramSerializer
import javafx.application.Application
import javafx.application.Platform
import javafx.stage.Stage
import java.io.File

/**
 * Headless JavaFX application that loads a diagram and exports it in all
 * method/format combinations (9 files total), then exits.
 *
 * Usage: --export <diagram.json> [outputDir]
 */
class HeadlessExportApp : Application() {

    override fun start(stage: Stage) {
        try {
            val diagramPath = exportArgs[0]
            val outputDir = if (exportArgs.size > 1) exportArgs[1] else "exports"

            val diagramFile = File(diagramPath)
            require(diagramFile.exists()) { "Diagram file not found: $diagramPath" }

            val outDir = File(outputDir)
            outDir.mkdirs()

            val json = diagramFile.readText()
            val manager = GeometricObjectManager()
            val viewport = DiagramSerializer.deserialize(json, manager)

            val baseName = diagramFile.nameWithoutExtension
            val autoBounds = ExportRenderer.computeAutoFitBounds(manager)

            // The saved view applied to the default 1000x700 canvas
            val canvasBounds = viewport.mathBounds(1000.0, 700.0)
            val customBounds = viewport.customExportBounds(1000.0, 700.0, 1920, 1080)

            // Canvas at 1000x700
            for (format in ExportFormat.entries) {
                val settings = ExportSettings(
                    method = ExportMethod.CANVAS,
                    format = format,
                    outputWidth = 1000,
                    outputHeight = 700,
                    transparentBackground = false,
                    includeGrid = false,
                    boundsMinX = canvasBounds[0],
                    boundsMinY = canvasBounds[1],
                    boundsMaxX = canvasBounds[2],
                    boundsMaxY = canvasBounds[3]
                )
                val ext = format.name.lowercase()
                val file = File(outDir, "${baseName}_canvas.$ext")
                val warnings = ExportRenderer.export(settings, manager, file)
                println("Exported: ${file.path}")
                warnings.forEach { System.err.println("Warning: $it") }
            }

            // Custom: the saved view's overlay at 1920x1080
            for (format in ExportFormat.entries) {
                val settings = ExportSettings(
                    method = ExportMethod.CUSTOM,
                    format = format,
                    outputWidth = 1920,
                    outputHeight = 1080,
                    transparentBackground = false,
                    includeGrid = false,
                    boundsMinX = customBounds[0],
                    boundsMinY = customBounds[1],
                    boundsMaxX = customBounds[2],
                    boundsMaxY = customBounds[3]
                )
                val ext = format.name.lowercase()
                val file = File(outDir, "${baseName}_custom.$ext")
                val warnings = ExportRenderer.export(settings, manager, file)
                println("Exported: ${file.path}")
                warnings.forEach { System.err.println("Warning: $it") }
            }

            // Auto-fit: auto-fit bounds, width=1920, height from aspect ratio
            val boundsW = autoBounds[2] - autoBounds[0]
            val boundsH = autoBounds[3] - autoBounds[1]
            val autoHeight = ((1920.0 * boundsH) / boundsW).toInt().coerceAtLeast(1)
            for (format in ExportFormat.entries) {
                val settings = ExportSettings(
                    method = ExportMethod.AUTO_FIT,
                    format = format,
                    outputWidth = 1920,
                    outputHeight = autoHeight,
                    transparentBackground = false,
                    includeGrid = false,
                    boundsMinX = autoBounds[0],
                    boundsMinY = autoBounds[1],
                    boundsMaxX = autoBounds[2],
                    boundsMaxY = autoBounds[3]
                )
                val ext = format.name.lowercase()
                val file = File(outDir, "${baseName}_autofit.$ext")
                val warnings = ExportRenderer.export(settings, manager, file)
                println("Exported: ${file.path}")
                warnings.forEach { System.err.println("Warning: $it") }
            }

            println("Done. 9 files written to $outputDir")
        } catch (e: Exception) {
            System.err.println("Export failed: ${e.message}")
            e.printStackTrace()
        } finally {
            Platform.exit()
        }
    }

    companion object {
        private lateinit var exportArgs: Array<String>

        fun run(args: Array<String>) {
            exportArgs = args
            launch(HeadlessExportApp::class.java)
        }
    }
}
