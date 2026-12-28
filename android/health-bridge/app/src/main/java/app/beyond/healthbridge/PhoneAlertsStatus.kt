package app.beyond.healthbridge

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * GRAYSON-FAST-TIMER-001: what the Bridge's own screen says about the phone alerts, pure. When the lock screen timer
 * doesn't show, one look here tells which link broke: BEYOND's plan never arrived, it arrived without a fast, Android
 * blocks the notification, or the post failed. Nothing here reads health data.
 */

/** The last time the Bridge tried to post the timer: "POSTED", or "FAILED:" and the error's name. */
data class TimerTry(val at: Long, val outcome: String)

fun parseTimerTry(raw: String?): TimerTry? {
    val at = raw?.substringBefore('|', "")?.toLongOrNull() ?: return null
    val outcome = raw.substringAfter('|', "")
    return if (outcome.isEmpty()) null else TimerTry(at, outcome.take(80))
}

fun timerTryText(t: TimerTry): String = "${t.at}|${t.outcome}"

/** Which settings page a fix opens, or none. */
enum class AlertsFix { NONE, APP_NOTIFICATIONS, TIMER_CHANNEL }

data class AlertsFacts(
    /** When BEYOND's plan last arrived and could be read, and how many alerts it holds ahead. */
    val planAt: Long?,
    val alertsAhead: Int,
    /** When a plan last arrived that couldn't be read (the one before it is kept). */
    val badPlanAt: Long?,
    /** Whether the stored plan carries a fast or window at all. */
    val timerInPlan: Boolean,
    /** What the timer would show now, or null for nothing live. */
    val view: TimerView?,
    /** He swiped this fast or window away. */
    val hidden: Boolean,
    /** Android's switches: all of Health Bridge's notifications, and the Eating window timer's own. */
    val appBlocked: Boolean,
    val channelBlocked: Boolean,
    /** Whether the timer is in the notification shade right now. */
    val showing: Boolean,
    val lastTry: TimerTry?,
)

data class AlertsStatus(val text: String, val fix: AlertsFix)

private fun dayClock(at: Long, zone: ZoneId): String =
    DateTimeFormatter.ofPattern("EEE HH:mm", Locale.US).format(Instant.ofEpochMilli(at).atZone(zone))

fun alertsStatus(f: AlertsFacts, zone: ZoneId = ZoneId.systemDefault()): AlertsStatus {
    val plan = when {
        f.planAt == null -> "BEYOND's plan: not here yet. Tap SYNC GARMIN in BEYOND."
        else -> "BEYOND's plan: got ${dayClock(f.planAt, zone)}, ${f.alertsAhead} ${if (f.alertsAhead == 1) "alert" else "alerts"} ahead."
    }
    val bad = if (f.badPlanAt != null && (f.planAt == null || f.badPlanAt > f.planAt))
        "\nThe plan that came at ${dayClock(f.badPlanAt, zone)} couldn't be read, so the one before it is kept." else ""
    var fix = AlertsFix.NONE
    val view = f.view
    val name = view?.title?.lowercase(Locale.US)
    val tried = f.lastTry
    val timer = when {
        f.appBlocked -> { fix = AlertsFix.APP_NOTIFICATIONS; "Lock screen timer: Android has Health Bridge's notifications off." }
        f.channelBlocked -> { fix = AlertsFix.TIMER_CHANNEL; "Lock screen timer: Android has \"Eating window timer\" off." }
        view != null && f.hidden -> "Lock screen timer: hidden until the next fast or window, because it was swiped away."
        view != null && f.showing -> "Lock screen timer: $name, showing now."
        view != null && tried != null && tried.outcome.startsWith("FAILED:") ->
            "Lock screen timer: $name, but it couldn't be shown at ${dayClock(tried.at, zone)} (${tried.outcome.removePrefix("FAILED:")})."
        view != null && tried != null -> "Lock screen timer: $name. It was posted at ${dayClock(tried.at, zone)}, but Android isn't showing it."
        view != null -> "Lock screen timer: $name, not posted yet."
        f.timerInPlan -> "Lock screen timer: the fast or window in BEYOND's plan is over."
        f.planAt == null -> "Lock screen timer: waits for BEYOND's plan."
        else -> "Lock screen timer: no fast or window in BEYOND's plan. BEYOND sends one while a fast or window is running and its Lock screen timer is ON."
    }
    return AlertsStatus("PHONE ALERTS\n$plan$bad\n$timer", fix)
}
