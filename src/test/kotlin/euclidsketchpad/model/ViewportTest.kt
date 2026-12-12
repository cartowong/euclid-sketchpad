package euclidsketchpad.model

import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import kotlin.test.assertEquals

class ViewportTest {

    private val eps = 1e-9
    private val w = 1000.0
    private val h = 700.0

    /** Screen position of a maths point under this view. */
    private fun Viewport.toScreen(x: Double, y: Double) =
        Pair(w / 2 + scale * x + translateX, h / 2 - (scale * y + translateY))

    @Test
    fun `default matches the 2x window`() {
        val b = Viewport.DEFAULT.mathBounds(w, h)
        assertEquals(listOf(-500.0, -350.0, 500.0, 350.0), b.toList())
    }

    @Test
    fun `pan moves content with the cursor, y inverted`() {
        val v = Viewport.DEFAULT.panBy(10.0, 20.0)
        assertEquals(10.0, v.translateX, eps)
        assertEquals(-20.0, v.translateY, eps)
        // A point at the origin moves right 10 and down 20 on screen.
        val (sx, sy) = v.toScreen(0.0, 0.0)
        assertEquals(510.0, sx, eps)
        assertEquals(370.0, sy, eps)
    }

    @Test
    fun `zoom keeps the point under the cursor fixed`() {
        val v = Viewport(1.7, 40.0, -25.0)
        val cx = 300.0
        val cy = 120.0
        // Maths point under the cursor.
        val mx = (cx - w / 2 - v.translateX) / v.scale
        val my = (h / 2 - cy - v.translateY) / v.scale
        val z = v.zoomAt(1.1, cx, cy, w, h)
        val (sx, sy) = z.toScreen(mx, my)
        assertEquals(cx, sx, eps)
        assertEquals(cy, sy, eps)
        assertEquals(1.7 * 1.1, z.scale, eps)
    }

    @Test
    fun `zoom is clamped and still keeps the cursor point fixed`() {
        val v = Viewport(90.0, 5.0, 5.0)
        val z = v.zoomAt(10.0, 700.0, 100.0, w, h)
        assertEquals(Viewport.MAX_SCALE, z.scale, eps)
        val mx = (700.0 - w / 2 - v.translateX) / v.scale
        val my = (h / 2 - 100.0 - v.translateY) / v.scale
        val (sx, sy) = z.toScreen(mx, my)
        assertEquals(700.0, sx, eps)
        assertEquals(100.0, sy, eps)
        assertEquals(Viewport.MIN_SCALE, Viewport(0.011, 0.0, 0.0).zoomAt(0.1, 0.0, 0.0, w, h).scale, eps)
    }

    @Test
    fun `out of range scale cannot be constructed`() {
        assertThrows<IllegalArgumentException> { Viewport(0.001) }
        assertThrows<IllegalArgumentException> { Viewport(101.0) }
        assertEquals(Viewport.MAX_SCALE, Viewport.clamped(500.0, 0.0, 0.0).scale)
    }

    @Test
    fun `mathBounds follows scale and translation`() {
        val b = Viewport(2.0, 100.0, -50.0).mathBounds(w, h)
        assertEquals(-300.0, b[0], eps)
        assertEquals(-150.0, b[1], eps)
        assertEquals(200.0, b[2], eps)
        assertEquals(200.0, b[3], eps)
    }

    @Test
    fun `resizing the canvas keeps scale and translation`() {
        val v = Viewport(2.0, 100.0, -50.0)
        // Same view, wider canvas: the centre of the window stays at the same maths point.
        val small = v.mathBounds(1000.0, 700.0)
        val big = v.mathBounds(1200.0, 700.0)
        assertEquals((small[0] + small[2]) / 2, (big[0] + big[2]) / 2, eps)
    }

    @Test
    fun `custom export bounds at default view for matching aspect`() {
        // 1000x700 canvas, 80% box is 800x560, same aspect as output 1000x700.
        val b = Viewport.DEFAULT.customExportBounds(w, h, 1000, 700)
        assertEquals(listOf(-400.0, -280.0, 400.0, 280.0), b.toList())
    }

    @Test
    fun `custom export bounds are limited by height for wide output and follow the view`() {
        // Output 1920x1080 on 1000x700: width-limited, 800 x 450.
        val b = Viewport(2.0, 100.0, 0.0).customExportBounds(w, h, 1920, 1080)
        assertEquals((-400.0 - 100.0) / 2, b[0], eps)
        assertEquals(-112.5, b[1], eps)
        assertEquals((400.0 - 100.0) / 2, b[2], eps)
        assertEquals(112.5, b[3], eps)
    }
}
