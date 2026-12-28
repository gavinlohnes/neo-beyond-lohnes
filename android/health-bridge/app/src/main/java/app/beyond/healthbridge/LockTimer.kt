package app.beyond.healthbridge

import android.app.Activity
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Bundle

/**
 * GRAYSON-DAILY-CHECKS-001 L16f (brief L16f, idea 2): the lock screen timer. One quiet ongoing notification while a fast
 * or an open window is live: a running chronometer (counting up through a fast, down to the close of a window), the next
 * time, and END FAST or CLOSE WINDOW. Its channel has no sound and no vibration, so it never sounds or buzzes (0.20.1: default importance, so the lock screen shows it), and it is marked
 * local only, so watches that honour that (Wear OS) don't mirror it; whether Garmin Connect mirrors it is the phone
 * test's question. A tap on the action is kept here with its time and reaches BEYOND on the next page the Bridge opens
 * (see Timer.kt). A swipe hides this fast or window; the next one shows again. Nothing here reads health data.
 */
object LockTimer {
    private const val PREFS = "lock_timer"
    private const val TAPS = "taps"
    private const val HIDDEN = "hidden"
    /**
     * GRAYSON-FAST-TIMER-001 (0.20.1): Gavin's phone filed the timer under "Silent", which the lock screen hides. Android
     * can't raise a channel's importance in place, so the timer moved to a new channel at default importance, still
     * with no sound and no vibration, and the old silent one is removed.
     */
    const val CHANNEL = "window_timer_lock"
    private const val OLD_CHANNEL = "window_timer"
    const val ID = 4301
    /** GRAYSON-FAST-TIMER-001: the last try to post the timer (see [TimerTry]), for the Bridge's own screen. */
    private const val LAST_TRY = "last_try"
    private const val ALARM = 4302
    const val ACTION_TAP = "app.beyond.healthbridge.TIMER_TAP"
    const val ACTION_HIDE = "app.beyond.healthbridge.TIMER_HIDE"
    const val ACTION_TICK = "app.beyond.healthbridge.TIMER_TICK"
    const val EXTRA_BOUNDARY = "boundary"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** The taps still to reach BEYOND, as of the stored plan. */
    fun taps(context: Context, now: Long = System.currentTimeMillis()): List<TimerTap> =
        pendingTaps(parseTaps(prefs(context).getString(TAPS, null)), MomentAlerts.plan(context)?.timer, now)

    /** END FAST or CLOSE WINDOW on the lock screen: kept with its time, and the timer follows at once. */
    @Synchronized
    fun tap(context: Context, boundary: String, now: Long = System.currentTimeMillis()) {
        if (boundary != "OPENED" && boundary != "CLOSED") return
        val kept = taps(context, now) + TimerTap(boundary, now)
        prefs(context).edit().putString(TAPS, tapsJson(kept)).apply()
        refresh(context, now)
    }

    /** A swipe: this fast or window stays hidden until the next one. */
    fun hide(context: Context) {
        val view = current(context, System.currentTimeMillis()) ?: return
        prefs(context).edit().putString(HIDDEN, view.key).apply()
    }

    fun lastTry(context: Context): TimerTry? = parseTimerTry(prefs(context).getString(LAST_TRY, null))

    /** GRAYSON-FAST-TIMER-001: what the Bridge's screen says about the alerts and the timer, as of now. */
    fun facts(context: Context, now: Long = System.currentTimeMillis()): AlertsFacts {
        val plan = MomentAlerts.plan(context)
        val view = current(context, now)
        val manager = context.getSystemService(NotificationManager::class.java)
        val showing = try { manager?.activeNotifications?.any { it.id == ID } == true } catch (_: Exception) { false }
        return AlertsFacts(
            planAt = MomentAlerts.planAt(context), alertsAhead = plan?.let { upcoming(it, now).size } ?: 0,
            badPlanAt = MomentAlerts.badPlanAt(context), timerInPlan = plan?.timer != null, view = view,
            hidden = view != null && view.key == prefs(context).getString(HIDDEN, null),
            appBlocked = manager?.areNotificationsEnabled() == false,
            channelBlocked = manager?.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE,
            showing = showing, lastTry = lastTry(context),
        )
    }

    private fun current(context: Context, now: Long): TimerView? {
        val plan = MomentAlerts.plan(context) ?: return null
        return timerView(withTaps(plan.timer, taps(context, now)), now)
    }

    /** Shows, updates or removes the notification, and sets the alarm for its next change. After a plan, a tap, a boot. */
    @Synchronized
    fun refresh(context: Context, now: Long = System.currentTimeMillis()) {
        val plan = MomentAlerts.plan(context)
        val kept = taps(context, now)
        prefs(context).edit().putString(TAPS, tapsJson(kept)).apply()
        val timer = withTaps(plan?.timer, kept)
        val view = timerView(timer, now)
        val manager = context.getSystemService(NotificationManager::class.java)
        val hidden = prefs(context).getString(HIDDEN, null)
        if (view == null || plan == null || view.key == hidden) {
            manager?.cancel(ID)
        } else if (manager != null) {
            manager.deleteNotificationChannel(OLD_CHANNEL)
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "Eating window timer", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "While a fast or an eating window is live: a timer on the lock screen with END FAST or CLOSE WINDOW. Never sounds or buzzes."
                setSound(null, null)
                enableVibration(false)
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            })
            val builder = Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_launcher_monochrome)
                .setContentTitle(view.title)
                .setContentText(view.text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setLocalOnly(true)
                .setShowWhen(view.base != null)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_STATUS)
                .setContentIntent(MomentAlerts.openBeyond(context, plan.home, ID))
                .setDeleteIntent(broadcast(context, ACTION_HIDE, null, 1))
                .addAction(Notification.Action.Builder(Icon.createWithResource(context, R.drawable.ic_launcher_monochrome), view.actionLabel,
                    broadcast(context, ACTION_TAP, view.action, 2)).build())
            if (view.base != null) builder.setWhen(view.base).setUsesChronometer(true).setChronometerCountDown(view.countDown)
            // GRAYSON-FAST-TIMER-001: any failure is kept (it used to pass silently) and named on the Bridge's screen.
            val outcome = try { manager.notify(ID, builder.build()); "POSTED" } catch (e: Exception) { "FAILED:${e.javaClass.simpleName}" }
            prefs(context).edit().putString(LAST_TRY, timerTryText(TimerTry(now, outcome))).apply()
        }
        arm(context, nextTimerChange(timer, now))
    }

    private fun arm(context: Context, at: Long?) {
        val alarms = context.getSystemService(AlarmManager::class.java) ?: return
        val pending = broadcast(context, ACTION_TICK, null, 3)
        alarms.cancel(pending)
        // Inexact, like the moments: the text may change a few minutes late; the chronometer itself is always live.
        if (at != null) alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
    }

    private fun broadcast(context: Context, action: String, boundary: String?, code: Int): PendingIntent {
        val intent = Intent(context, TimerReceiver::class.java).setAction(action)
        if (boundary != null) intent.putExtra(EXTRA_BOUNDARY, boundary)
        return PendingIntent.getBroadcast(context, ALARM + code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
}

class TimerReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            LockTimer.ACTION_TAP -> LockTimer.tap(context, intent.getStringExtra(LockTimer.EXTRA_BOUNDARY) ?: return)
            LockTimer.ACTION_HIDE -> LockTimer.hide(context)
            else -> LockTimer.refresh(context)
        }
    }
}

/**
 * L16f: every BEYOND page the Bridge opens (a moment, the widget, the timer, the run notification) goes through here, so
 * the lock screen taps still to reach BEYOND are added to the address at the moment it opens, not when the notification
 * was made. No screen; it opens BEYOND and finishes.
 */
class OpenBeyondActivity : Activity() {
    companion object { const val EXTRA_URL = "url" }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        try {
            val url = intent?.getStringExtra(EXTRA_URL)
            val home = MomentAlerts.plan(this)?.home
            // Only a page of BEYOND's own address, as the plan names it.
            if (url != null && home != null && url.startsWith(home)) {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(urlWithTaps(url, LockTimer.taps(this)))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        } catch (_: Exception) { /* nothing opens */ }
        finally { finish() }
    }
}
