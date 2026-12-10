package app.beyond.healthbridge

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

/** GRAYSON-DAILY-CHECKS-001 L16f: the lock screen timer's payload, view, taps and the address they travel on. */
class TimerTest {
    private val zone = ZoneId.of("America/Chicago")
    private fun at(h: Int, m: Int = 0, day: Int = 10) = ZonedDateTime.of(2026, 12, day, h, m, 0, 0, zone).toInstant().toEpochMilli()
    private val hour = 60 * 60 * 1000L
    private val home = "https://example.test/beyond/"

    private fun planJson(timer: String) = """{"home":"$home","brief":"","moments":[],"timer":$timer}"""
    private val fasting = """{"state":"FASTING","since":${at(22)},"until":${at(14, day = 11)},"opens":[${at(14, day = 11)},${at(14, day = 12)}],"hoursMs":${8 * hour},"marks":[{"boundary":"CLOSED","at":${at(22)}}]}"""

    @Test fun thePlanCarriesTheTimerAndSavesItBack() {
        val plan = parsePlan(planJson(fasting))!!
        val t = plan.timer!!
        assertEquals("FASTING", t.state)
        assertEquals(at(22), t.since)
        assertEquals(at(14, day = 11), t.until)
        assertEquals(8 * hour, t.hoursMs)
        assertEquals(listOf(TimerMark("CLOSED", at(22))), t.marks)
        // What the Bridge stores reads back the same.
        assertEquals(plan, parsePlan(planJson(plan)))
        // A plan without one (timer off, nothing live) has none; a bad one is dropped, the plan still reads.
        assertNull(parsePlan("""{"home":"$home","brief":"","moments":[]}""")!!.timer)
        assertNull(parsePlan(planJson("""{"state":"SNACKING","since":1}"""))!!.timer)
    }

    @Test fun aFastCountsUpAndSaysWhenTheWindowOpens() {
        val t = parsePlan(planJson(fasting))!!.timer
        val v = timerView(t, at(6, day = 11), zone)!!
        assertEquals("Fasting", v.title)
        assertEquals("Window opens at 14:00.", v.text)
        assertEquals(at(22), v.base)
        assertFalse(v.countDown)
        assertEquals("END FAST", v.actionLabel)
        assertEquals("OPENED", v.action)
        // Past the planned opening with no mark, it still counts and says so, as TODAY does.
        assertEquals("Window was due to open at 14:00.", timerView(t, at(15, day = 11), zone)!!.text)
        assertEquals(at(14, day = 11), nextTimerChange(t, at(6, day = 11)))
    }

    @Test fun anOpenWindowCountsDownToItsClose() {
        val t = BridgeTimer("OPEN", at(14), at(22), listOf(at(14, day = 11)), 8 * hour, emptyList())
        val v = timerView(t, at(18), zone)!!
        assertEquals("Window open", v.title)
        assertEquals("Closes at 22:00.", v.text)
        assertEquals(at(22), v.base)
        assertTrue(v.countDown)
        assertEquals("CLOSE WINDOW", v.actionLabel)
        // After the close it stays until he closes it, without a running clock, and goes a day after it opened.
        val late = timerView(t, at(23), zone)!!
        assertEquals("Was due to close at 22:00.", late.text)
        assertNull(late.base)
        assertNull(timerView(t, at(14) + OPEN_SHOWN_MS + 1, zone))
        assertNull(timerView(null, at(18), zone))
    }

    @Test fun tapsMoveTheTimerAtOnceAndWaitForBeyond() {
        val t = parsePlan(planJson(fasting))!!.timer!!
        // END FAST at 12:30: a window of today's length from the tap.
        val opened = withTaps(t, listOf(TimerTap("OPENED", at(12, 30, day = 11))))!!
        assertEquals("OPEN", opened.state)
        assertEquals(at(20, 30, day = 11), opened.until)
        // Then CLOSE WINDOW at 19:00: a fast counting to the next planned opening.
        val closed = withTaps(t, listOf(TimerTap("OPENED", at(12, 30, day = 11)), TimerTap("CLOSED", at(19, day = 11))))!!
        assertEquals("FASTING", closed.state)
        assertEquals(at(14, day = 12), closed.until)
        // A tap no newer than what BEYOND already shows changes nothing.
        assertEquals(t, withTaps(t, listOf(TimerTap("CLOSED", at(21)))))
    }

    @Test fun aTapBeyondHasIsDropped() {
        val t = parsePlan(planJson(fasting))!!.timer!!
        val now = at(13, day = 11)
        val taps = listOf(TimerTap("CLOSED", at(22) + 30_000), TimerTap("OPENED", at(12, day = 11)), TimerTap("OPENED", now - TAP_KEEP_MS - 1))
        // The first is the mark BEYOND holds (within a minute); the last is too old for BEYOND to take.
        assertEquals(listOf(TimerTap("OPENED", at(12, day = 11))), pendingTaps(taps, t, now))
        // With no timer in the plan the taps still wait for BEYOND.
        assertEquals(2, pendingTaps(taps, null, now).size)
    }

    @Test fun tapsRideOnTheAddressBeyondOpens() {
        val taps = listOf(TimerTap("CLOSED", 1765400000000), TimerTap("OPENED", 1765380000000))
        assertEquals("O1765380000000.C1765400000000", tapsParam(taps))
        assertEquals("${home}?bm=O1765380000000.C1765400000000", urlWithTaps(home, taps))
        assertEquals("${home}?alfred=meal&bm=O1765380000000.C1765400000000", urlWithTaps("${home}?alfred=meal", taps))
        assertEquals("$home?go=meal", urlWithTaps("$home?go=meal", emptyList()))
        assertEquals(taps, parseTaps(tapsJson(taps)))
        assertEquals(emptyList<TimerTap>(), parseTaps("not json"))
    }
}
