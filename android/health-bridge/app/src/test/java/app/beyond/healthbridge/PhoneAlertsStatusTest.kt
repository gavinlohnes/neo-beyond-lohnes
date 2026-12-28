package app.beyond.healthbridge

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

/** GRAYSON-FAST-TIMER-001: the Bridge's own line on BEYOND's plan and the lock screen timer. */
class PhoneAlertsStatusTest {
    private val zone = ZoneId.of("America/Chicago")
    private fun at(h: Int, m: Int = 0) = ZonedDateTime.of(2026, 12, 27, h, m, 0, 0, zone).toInstant().toEpochMilli()
    private val fasting = TimerView("Fasting", "Window opens at 14:00.", at(18), false, "OPENED", "END FAST", "FASTING|${at(18)}")
    private val base = AlertsFacts(
        planAt = at(19, 58), alertsAhead = 34, badPlanAt = null, timerInPlan = true, view = fasting, hidden = false,
        appBlocked = false, channelBlocked = false, showing = false, lastTry = null,
    )
    private fun lines(f: AlertsFacts) = alertsStatus(f, zone).text.split("\n")

    @Test fun showingSaysSoAndNeedsNoFix() {
        val s = alertsStatus(base.copy(showing = true, lastTry = TimerTry(at(19, 58), "POSTED")), zone)
        assertEquals(listOf("PHONE ALERTS", "BEYOND's plan: got Sun 19:58, 34 alerts ahead.", "Lock screen timer: fasting, showing now."), s.text.split("\n"))
        assertEquals(AlertsFix.NONE, s.fix)
    }

    @Test fun aBlockNamesTheSwitchAndOffersItsPage() {
        val app = alertsStatus(base.copy(appBlocked = true, channelBlocked = true), zone)
        assertEquals(AlertsFix.APP_NOTIFICATIONS, app.fix)
        assertTrue(app.text.endsWith("Android has Health Bridge's notifications off."))
        val channel = alertsStatus(base.copy(channelBlocked = true), zone)
        assertEquals(AlertsFix.TIMER_CHANNEL, channel.fix)
        assertTrue(channel.text.endsWith("Android has \"Eating window timer\" off."))
    }

    @Test fun postedButNotShowingAndFailedAreTold() {
        assertEquals("Lock screen timer: fasting. It was posted at Sun 19:58, but Android isn't showing it.",
            lines(base.copy(lastTry = TimerTry(at(19, 58), "POSTED"))).last())
        assertEquals("Lock screen timer: fasting, but it couldn't be shown at Sun 19:58 (IllegalArgumentException).",
            lines(base.copy(lastTry = TimerTry(at(19, 58), "FAILED:IllegalArgumentException"))).last())
        assertEquals("Lock screen timer: fasting, not posted yet.", lines(base).last())
    }

    @Test fun whatThePlanCarries() {
        assertEquals("BEYOND's plan: not here yet. Tap SYNC GARMIN in BEYOND.", lines(base.copy(planAt = null, view = null, timerInPlan = false))[1])
        assertEquals("Lock screen timer: waits for BEYOND's plan.", lines(base.copy(planAt = null, view = null, timerInPlan = false)).last())
        assertTrue(lines(base.copy(view = null, timerInPlan = false)).last().startsWith("Lock screen timer: no fast or window in BEYOND's plan."))
        assertEquals("Lock screen timer: the fast or window in BEYOND's plan is over.", lines(base.copy(view = null)).last())
        assertEquals("Lock screen timer: hidden until the next fast or window, because it was swiped away.", lines(base.copy(hidden = true)).last())
        assertEquals("BEYOND's plan: got Sun 19:58, 1 alert ahead.", lines(base.copy(alertsAhead = 1))[1])
        // A plan that came after the kept one and couldn't be read is named; an older one isn't.
        assertEquals("The plan that came at Sun 20:10 couldn't be read, so the one before it is kept.", lines(base.copy(badPlanAt = at(20, 10)))[2])
        assertEquals(3, lines(base.copy(badPlanAt = at(19))).size)
    }

    @Test fun theLastTryReadsBack() {
        val t = TimerTry(at(19, 58), "FAILED:SecurityException")
        assertEquals(t, parseTimerTry(timerTryText(t)))
        assertNull(parseTimerTry(null))
        assertNull(parseTimerTry("junk"))
        assertNull(parseTimerTry("123|"))
    }
}
