package euclidsketchpad.model

/**
 * How the drawing is placed on the canvas: maths point p appears at
 * canvasCentre + flipY(scale * p + translate). Translation is in pixels, y up.
 */
data class Viewport(
    val scale: Double = 1.0,
    val translateX: Double = 0.0,
    val translateY: Double = 0.0
) {
    init {
        require(scale in MIN_SCALE..MAX_SCALE) { "Scale out of range: $scale" }
    }

    /** Pans by a screen-pixel delta (screen y points down). */
    fun panBy(dxScreen: Double, dyScreen: Double) =
        copy(translateX = translateX + dxScreen, translateY = translateY - dyScreen)

    /** Zooms about a cursor position in canvas pixels; the maths point under it stays put. */
    fun zoomAt(factor: Double, cursorX: Double, cursorY: Double, canvasW: Double, canvasH: Double): Viewport {
        val newScale = (scale * factor).coerceIn(MIN_SCALE, MAX_SCALE)
        val k = newScale / scale
        val vx = cursorX - canvasW / 2
        val vy = canvasH / 2 - cursorY
        return Viewport(newScale, vx - k * (vx - translateX), vy - k * (vy - translateY))
    }

    /** Visible maths window as [minX, minY, maxX, maxY]. */
    fun mathBounds(canvasW: Double, canvasH: Double): DoubleArray = doubleArrayOf(
        (-canvasW / 2 - translateX) / scale,
        (-canvasH / 2 - translateY) / scale,
        (canvasW / 2 - translateX) / scale,
        (canvasH / 2 - translateY) / scale
    )

    /**
     * Maths bounds of the Custom-export overlay: the largest centred rectangle with the
     * output's aspect that fits in 80% of the canvas. Returns [minX, minY, maxX, maxY].
     */
    fun customExportBounds(canvasW: Double, canvasH: Double, outW: Int, outH: Int): DoubleArray {
        val aspect = outW.toDouble() / outH.toDouble()
        val maxW = canvasW * 0.8
        val maxH = canvasH * 0.8
        val overlayW: Double
        val overlayH: Double
        if (maxW / aspect <= maxH) {
            overlayW = maxW
            overlayH = maxW / aspect
        } else {
            overlayH = maxH
            overlayW = maxH * aspect
        }
        val left = (canvasW - overlayW) / 2.0
        val top = (canvasH - overlayH) / 2.0
        // Screen y points down, so the overlay's top edge is the maths maxY.
        fun mx(sx: Double) = (sx - canvasW / 2 - translateX) / scale
        fun my(sy: Double) = (canvasH / 2 - sy - translateY) / scale
        return doubleArrayOf(mx(left), my(top + overlayH), mx(left + overlayW), my(top))
    }

    companion object {
        const val MIN_SCALE = 0.01
        const val MAX_SCALE = 100.0
        val DEFAULT = Viewport()

        /** For untrusted input (files): clamps scale instead of rejecting. */
        fun clamped(scale: Double, translateX: Double, translateY: Double) =
            Viewport(scale.coerceIn(MIN_SCALE, MAX_SCALE), translateX, translateY)
    }
}
