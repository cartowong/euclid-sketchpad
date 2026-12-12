package euclidsketchpad.ui

import euclidsketchpad.model.GeometricObjectManager
import euclidsketchpad.model.UndoManager
import euclidsketchpad.model.Viewport
import javafx.application.Platform
import javafx.event.Event
import javafx.scene.input.KeyCode
import javafx.scene.input.KeyEvent
import javafx.scene.input.ScrollEvent
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.Test
import java.util.concurrent.CountDownLatch

class CanvasPaneViewTest {

    companion object {
        @JvmStatic
        @BeforeAll
        fun initJfx() {
            val latch = CountDownLatch(1)
            try {
                Platform.startup { latch.countDown() }
            } catch (e: IllegalStateException) {
                latch.countDown()
            }
            latch.await()
        }
    }

    private fun canvas(): CanvasPane {
        val manager = GeometricObjectManager()
        return CanvasPane(manager, UndoManager(manager)).apply { resize(1000.0, 700.0) }
    }

    private fun scrollUp(pane: CanvasPane, x: Double, y: Double) = Event.fireEvent(
        pane,
        ScrollEvent(
            ScrollEvent.SCROLL, x, y, x, y, false, false, false, false, false, false,
            0.0, 40.0, 0.0, 40.0,
            ScrollEvent.HorizontalTextScrollUnits.NONE, 0.0,
            ScrollEvent.VerticalTextScrollUnits.NONE, 0.0, 0, null
        )
    )

    private fun key(pane: CanvasPane, type: javafx.event.EventType<KeyEvent>, code: KeyCode) =
        Event.fireEvent(pane, KeyEvent(type, "", "", code, false, false, false, false))

    @Test
    fun `resizing keeps the view`() {
        val pane = canvas()
        pane.viewport = Viewport(2.0, 30.0, -40.0)
        pane.resize(800.0, 600.0)
        assertEquals(Viewport(2.0, 30.0, -40.0), pane.viewport)
        // Maths origin sits at centre + flipY(t)
        val origin = pane.transform.transform(0.0, 0.0)
        assertEquals(400.0 + 30.0, origin.x, 1e-9)
        assertEquals(300.0 + 40.0, origin.y, 1e-9)
    }

    @Test
    fun `plain scroll does not zoom`() {
        val pane = canvas()
        var changed = false
        pane.onViewChanged = { changed = true }
        scrollUp(pane, 600.0, 200.0)
        assertEquals(Viewport.DEFAULT, pane.viewport)
        assertFalse(changed)
    }

    @Test
    fun `space plus scroll zooms about the cursor and marks the view changed`() {
        val pane = canvas()
        var changed = false
        pane.onViewChanged = { changed = true }
        val before = pane.transform.inverseTransform(600.0, 200.0)
        key(pane, KeyEvent.KEY_PRESSED, KeyCode.SPACE)
        scrollUp(pane, 600.0, 200.0)
        assertEquals(1.1, pane.viewport.scale, 1e-9)
        val after = pane.transform.inverseTransform(600.0, 200.0)
        assertEquals(before.x, after.x, 1e-9)
        assertEquals(before.y, after.y, 1e-9)
        assertTrue(changed)

        key(pane, KeyEvent.KEY_RELEASED, KeyCode.SPACE)
        scrollUp(pane, 600.0, 200.0)
        assertEquals(1.1, pane.viewport.scale, 1e-9)
    }
}
