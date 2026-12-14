package app.beyond.healthbridge

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build

/**
 * GRAYSON-REST-ALERT-001, Health Bridge 0.17.2: the end of a rest no longer hangs on the Bridge staying awake.
 *
 * 0.17.1 buzzed and spoke from a Handler inside [RunCueService]. On his phone the rest notification posted at the
 * start (his watch showed it) but nothing came at the end: the phone had paused the Bridge mid-rest, so the Handler
 * never ran. Two things now carry the end of a rest:
 *
 * 1. An alarm at the rest's end ([arm]): an alarm-clock alarm where Android allows exact alarms, which wakes the phone
 *    and the Bridge even in battery saving. When it rings, [RestAlarmReceiver] hands the rest to the service if it's
 *    still running (so it speaks and buzzes) and posts "Rest's up".
 * 2. "Rest's up" ([alert]): a notification on its own high-priority channel that vibrates, so the phone buzzes even if
 *    the service was stopped, and Garmin Connect passes it to his watch, which buzzes too.
 *
 * Whichever of the service or the alarm gets there first posts it; the other sees the rest id already alerted. Nothing
 * here reads any health data; the alarm's extras hold the rest's id, end and next-set line, in memory only.
 */
object RestAlarm {
    private const val CHANNEL = "rest_up"
    private const val ID = 4203
    private const val CODE = 4203
    const val ACTION = "app.beyond.healthbridge.REST_UP"
    const val EXTRA_ID = "id"
    const val EXTRA_AT = "at"
    const val EXTRA_TEXT = "text"
    const val EXTRA_TITLE = "title"
    private const val PREFS = "rest_alarm"
    private const val ALERTED = "alerted"

    /** The same buzz as the Bridge's own at a rest's end (runCueBuzzPattern("REST")). */
    private val PATTERN = longArrayOf(0, 300, 150, 300, 150, 300)

    private fun channel(context: Context) {
        context.getSystemService(NotificationManager::class.java)?.createNotificationChannel(
            NotificationChannel(CHANNEL, "Rest's up", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "When a BEYOND rest or timed set ends: buzzes the phone and your watch"
                enableVibration(true)
                vibrationPattern = PATTERN
                setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                    AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
            })
    }

    private fun pending(context: Context, p: RunCuePayload?, at: Long): PendingIntent {
        val intent = Intent(context, RestAlarmReceiver::class.java).setAction(ACTION)
        if (p != null) intent.putExtra(EXTRA_ID, p.id).putExtra(EXTRA_AT, at).putExtra(EXTRA_TEXT, restAlertText(p)).putExtra(EXTRA_TITLE, restAlertTitle(p))
        return PendingIntent.getBroadcast(context, CODE, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    /** Sets (or moves) the one rest alarm to [at], the end of rest [p]. A new rest replaces the last one's alarm. */
    fun arm(context: Context, p: RunCuePayload, at: Long) {
        val alarms = context.getSystemService(AlarmManager::class.java) ?: return
        val ring = pending(context, p, at)
        val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()
        try {
            if (exact) {
                // An alarm-clock alarm: the one kind phones with strict battery saving still ring on time. Android shows
                // its alarm icon until the rest ends; tapping the alarm opens BEYOND.
                val show = MomentAlerts.plan(context)?.let { MomentAlerts.openBeyond(context, it.home, CODE) }
                    ?: PendingIntent.getActivity(context, CODE, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
                alarms.setAlarmClock(AlarmManager.AlarmClockInfo(at, show), ring)
                RestLog.add(context, "alarm set for the rest's end (exact)")
            } else {
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ring)
                RestLog.add(context, "alarm set for the rest's end (not exact: Android allows no exact alarms)")
            }
        } catch (e: SecurityException) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ring)
            RestLog.add(context, "alarm set for the rest's end (not exact: refused)")
        }
    }

    /** No rest is waiting: ended early, muted, paused, or a run instead. */
    fun cancel(context: Context) {
        context.getSystemService(AlarmManager::class.java)?.cancel(pending(context, null, 0))
    }

    /** Posts "Rest's up" once per rest. Returns false if this rest already had it. */
    fun alert(context: Context, id: String, title: String, text: String): Boolean {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (prefs.getString(ALERTED, null) == id) return false
        prefs.edit().putString(ALERTED, id).commit()
        channel(context)
        val builder = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_monochrome)
            .setContentTitle(title)
            .setContentText(text)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setTimeoutAfter(REST_ALERT_LATE_MS)
        MomentAlerts.plan(context)?.let { builder.setContentIntent(MomentAlerts.openBeyond(context, it.home, ID)) }
        val manager = context.getSystemService(NotificationManager::class.java)
        val shown = manager?.areNotificationsEnabled() == true &&
            manager.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
        try { manager?.notify(ID, builder.build()) } catch (e: SecurityException) { /* notifications are off */ }
        RestLog.add(context, if (shown) "\"$title\" notification posted" else "\"$title\" notification blocked: notifications or its channel are off")
        return true
    }
}

/** The rest alarm rang: the service speaks and buzzes if it's still running, and "Rest's up" shows either way. */
class RestAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != RestAlarm.ACTION) return
        val id = intent.getStringExtra(RestAlarm.EXTRA_ID) ?: return
        val at = intent.getLongExtra(RestAlarm.EXTRA_AT, 0L)
        val late = System.currentTimeMillis() - at
        if (!restAlertStillDue(at, System.currentTimeMillis())) {
            RestLog.add(context, "alarm rang ${kotlin.math.abs(late) / 1000} s ${if (late < 0) "early" else "late"}: skipped"); return
        }
        RestLog.add(context, "alarm rang ${kotlin.math.abs(late)} ms ${if (late < 0) "early" else "late"}; cue service ${if (RunCueService.running) "running" else "not running"}")
        RunCueService.restDue(id)
        RestAlarm.alert(context, id, intent.getStringExtra(RestAlarm.EXTRA_TITLE) ?: "Rest's up", intent.getStringExtra(RestAlarm.EXTRA_TEXT) ?: "Next set")
    }
}
