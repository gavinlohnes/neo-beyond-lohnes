package app.beyond.healthbridge

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** GRAYSON-REST-ALERT-001: the rest timeline BEYOND sends after DONE, as restCuePayload() builds it. */
class RestCuesTest {
    private val start = 1_800_000_000_000L

    private fun json(cues: String) =
        """{"v":1,"id":"w-1:rest:${start + 90_000}","title":"Rest · next Bench press set 3","startedAt":$start,"pausedMs":0,"cues":[$cues]}"""

    private fun cue(at: Int, kind: String, text: String = "", speak: Boolean = kind == "REST", buzz: Boolean = true) =
        """{"at":$at,"kind":"$kind","text":"$text","speak":$speak,"buzz":$buzz}"""

    private val plain get() = parseRunCues(json(cue(90, "REST", "Rest's up. Bench press, set 3 of 4, 185 for 8.")))!!
    private val headsUp get() = parseRunCues(json(cue(80, "SOON") + "," + cue(90, "REST", "Rest's up.")))!!

    @Test fun parsesARestAndItsHeadsUp() {
        assertTrue(isRestCues(plain))
        assertTrue(isRestCues(headsUp))
        assertEquals(listOf("SOON", "REST"), headsUp.cues.map { it.kind })
        assertFalse(headsUp.cues[0].speak)
    }

    @Test fun theRestIsSaidAtItsEndAndNotBefore() {
        val waiting = nextRunCue(plain, start + 30_000)!!
        assertEquals("REST", waiting.cue.kind)
        assertEquals(60_000L, waiting.delayMs)
        assertEquals(start + 90_000, restEndsAt(plain))
        // A wake-up a few seconds late still says it; after the grace it's dropped and the Bridge stops.
        assertEquals(0L, nextRunCue(plain, start + 93_000)!!.delayMs)
        assertNull(nextRunCue(plain, start + 90_000 + RUN_CUES_FINISH_GRACE_MS))
        assertNull(nextRunCue(plain, start + 90_500, doneIndex = 0))
        assertEquals(start + 90_000 + RUN_CUES_FINISH_GRACE_MS, runCuesStopAt(plain))
    }

    @Test fun theHeadsUpComesFirstThenTheEnd() {
        val soon = nextRunCue(headsUp, start)!!
        assertEquals("SOON", soon.cue.kind)
        assertEquals(80_000L, soon.delayMs)
        val end = nextRunCue(headsUp, start + 80_000, doneIndex = soon.index)!!
        assertEquals("REST", end.cue.kind)
        assertEquals(10_000L, end.delayMs)
    }

    @Test fun restAndItsHeadsUpBuzzUnlikeARun() {
        assertArrayEquals(longArrayOf(0, 300, 150, 300, 150, 300), runCueBuzzPattern("REST"))
        assertArrayEquals(longArrayOf(0, 120), runCueBuzzPattern("SOON"))
        assertNotNull(runCueBuzzPattern("RUN"))
    }

    @Test fun theLockScreenLineCountsDownThenSaysRestsUp() {
        assertEquals("Ends in", restLine(plain, start + 18_000))
        assertEquals("Rest's up", restLine(plain, start + 90_000))
    }

    @Test fun aRunIsNotARest() {
        val run = parseRunCues(json(cue(0, "WARMUP", "Warm-up walk") + "," + cue(300, "FINISH", "Finished")))!!
        assertFalse(isRestCues(run))
        assertNull(restEndsAt(run))
        // A rest kind mixed into a run is parsed (a kind it knows) but isn't a rest timeline.
        assertFalse(isRestCues(parseRunCues(json(cue(0, "RUN", "Run") + "," + cue(90, "REST", "Rest's up.")))!!))
    }

    @Test fun aRestBuzzesWithTheScreenOnButARunDoesNot() {
        assertTrue(bridgeBuzzes(plain, screenInUse = true))
        assertTrue(bridgeBuzzes(headsUp, screenInUse = false))
        val run = parseRunCues("""{"v":1,"id":"r-1","title":"Run","startedAt":$start,"pausedMs":0,"cues":[${cue(0, "RUN", "Run", speak = true)}]}""")!!
        assertFalse(bridgeBuzzes(run, screenInUse = true))
        assertTrue(bridgeBuzzes(run, screenInUse = false))
    }

    @Test fun aRestGetsAnAlarmAtItsEndButARunOrAPausedRestDoesNot() {
        assertEquals(start + 90_000, restAlarmAt(plain, start + 1_000))
        assertEquals(start + 90_000, restAlarmAt(headsUp, start + 85_000))
        // Once the rest has ended its REST cue has fired: no alarm set again for a time already past.
        assertNull(restAlarmAt(plain, start + 90_000))
        val paused = parseRunCues(json(cue(90, "REST", "Rest's up.")).replace("\"pausedMs\":0", "\"pausedMs\":0,\"pausedAt\":${start + 30_000}"))!!
        assertNull(restAlarmAt(paused, start + 31_000))
        val run = parseRunCues(json(cue(0, "WARMUP", "Warm-up walk") + "," + cue(300, "FINISH", "Finished")))!!
        assertNull(restAlarmAt(run, start))
    }

    @Test fun aLateAlarmStillSaysRestsUpButAStaleOneDoesNot() {
        val end = start + 90_000
        assertTrue(restAlertStillDue(end, end))
        assertTrue(restAlertStillDue(end, end - 1_000))
        assertTrue(restAlertStillDue(end, end + REST_ALERT_LATE_MS))
        assertFalse(restAlertStillDue(end, end - 10_000))
        assertFalse(restAlertStillDue(end, end + REST_ALERT_LATE_MS + 1))
    }

    @Test fun restsUpSaysWhatsNext() {
        assertEquals("Bench press, set 3 of 4, 185 for 8.", restAlertText(plain))
        assertEquals("Rest · next Bench press set 3", restAlertText(headsUp))
        assertEquals("Rest's up", restAlertTitle(plain))
        val timed = parseRunCues(json(cue(45, "REST", "Time. Plank done.")))!!
        assertEquals("Time's up", restAlertTitle(timed))
        assertEquals("Plank done.", restAlertText(timed))
    }

    @Test fun theTestRestIsARestTheBridgeTakes() {
        val test = parseRunCues(testRestJson(start))!!
        assertTrue(isRestCues(test))
        assertEquals(start + 10_000, restEndsAt(test))
        assertEquals(start + 10_000, restAlarmAt(test, start))
    }

    @Test fun theLogKeepsItsLastLines() {
        val lines = (1..45).fold(emptyList<String>()) { acc, i -> restLogAdd(acc, "line $i") }
        assertEquals(40, lines.size)
        assertEquals("line 45", lines.last())
        assertEquals("a b", restLogAdd(emptyList(), "a\nb").single())
    }
}
