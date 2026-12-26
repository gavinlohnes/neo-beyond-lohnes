package app.beyond.healthbridge

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/** GRAYSON-WATCH-TEST-001: the message BEYOND Set on his watch gets for each rest BEYOND sends. */
class WatchMessagesTest {
    private val start = 1_800_000_000_000L

    private fun payload(cues: String, pausedAt: Long? = null) = parseRunCues(
        """{"v":1,"id":"w-1:rest:${start + 90_000}","title":"Rest · next Bench press set 3","startedAt":$start,"pausedMs":0${if (pausedAt != null) ",\"pausedAt\":$pausedAt" else ""},"cues":[$cues]}"""
    )!!

    private fun cue(at: Int, kind: String, text: String = "") =
        """{"at":$at,"kind":"$kind","text":"$text","speak":${kind == "REST"},"buzz":true}"""

    @Test fun aRestSendsItsLineAndEnd() {
        val m = watchRestMessage(payload(cue(80, "SOON") + "," + cue(90, "REST", "Rest's up. Bench press, set 3 of 4, 185 for 8.")))!!
        assertEquals("rest", m["op"])
        assertEquals("w-1:rest:${start + 90_000}", m["id"])
        assertEquals(((start + 90_000) / 1000).toInt(), m["endsAt"])
        assertEquals("Rest's up. Bench press, set 3 of 4, 185 for 8.", m["line"])
        assertEquals(false, m["timed"])
    }

    @Test fun aRestWithNoSetLineSendsOnlyRestsUpNeverTheTitle() {
        val m = watchRestMessage(payload(cue(90, "REST", "Rest's up.")))!!
        assertEquals("Rest's up.", m["line"])
        assertEquals(setOf("op", "id", "endsAt", "line", "timed"), m.keys)
        assertFalse(m.values.any { it == "Rest · next Bench press set 3" })
    }

    @Test fun aTimedSetIsMarkedTimed() {
        val m = watchRestMessage(payload(cue(45, "REST", "Time. Plank done.")))!!
        assertEquals(true, m["timed"])
    }

    @Test fun aPausedRestClearsTheWatch() {
        assertEquals(mapOf("op" to "end"), watchRestMessage(payload(cue(90, "REST", "Rest's up."), pausedAt = start + 10_000)))
    }

    @Test fun runCuesSendNothing() {
        assertNull(watchRestMessage(payload(cue(0, "WARMUP") + "," + cue(300, "RUN"))))
    }

    @Test fun aHeadsUpWithNoRestSendsNothing() {
        assertNull(watchRestMessage(payload(cue(80, "SOON"))))
    }

    @Test fun theEndMessageIsJustEnd() {
        assertEquals(mapOf("op" to "end"), watchEndMessage())
    }
}
