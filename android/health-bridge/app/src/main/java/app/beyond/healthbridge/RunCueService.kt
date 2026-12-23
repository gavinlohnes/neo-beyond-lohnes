package app.beyond.healthbridge

import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener

/**
 * GRAYSON-TRAIN-RUN-CUES-001: speaks and buzzes the cues BEYOND sent, with the phone locked. GRAYSON-REST-ALERT-001
 * reuses it for the end of a rest or a timed set: BEYOND sends one short REST timeline per rest, and it stops itself
 * 10 seconds after the rest ends.
 *
 * A foreground service of type `health` (Android names exercise trackers for it), so it keeps running with the screen
 * off. It holds the payload in memory only: nothing is written to disk, nothing is read from any sensor, and it never
 * restarts by itself (START_NOT_STICKY, no boot receiver). BEYOND stays the one record of the run; this only speaks.
 *
 * Timing: a Handler on the main looper waits for the next cue, and every time it wakes it re-checks the wall clock
 * through [nextRunCue], so a late wake-up says a cue late inside its interval or skips it, never out of order.
 */
class RunCueService : Service(), TextToSpeech.OnInitListener {
    companion object {
        const val ACTION_OP = "app.beyond.healthbridge.RUN_CUES"
        const val EXTRA_OP = "op"
        const val EXTRA_PAYLOAD = "p"
        private const val ACTION_MUTE = "app.beyond.healthbridge.RUN_CUES_MUTE"
        private const val ACTION_STOP = "app.beyond.healthbridge.RUN_CUES_STOP"
        private const val CHANNEL = "run_cues"
        private const val ID = 4201
        private const val ID_PERMISSION = 4202

        private fun channel(context: Context) {
            context.getSystemService(NotificationManager::class.java)?.createNotificationChannel(
                NotificationChannel(CHANNEL, "Run and rest cues", NotificationManager.IMPORTANCE_LOW).apply {
                    description = "While a BEYOND run or rest is going: this interval and the next change, or when the rest ends"
                })
        }

        /** The running service, if any: the rest alarm hands it the rest it rang for (same process, main thread). */
        private var live: RunCueService? = null
        val running: Boolean get() = live != null

        /** 0.17.2: the rest alarm rang for rest [id]; if this service still holds that rest, say and buzz it now. */
        fun restDue(id: String) {
            val service = live ?: return
            if (service.payload?.id == id) service.fire()
        }

        /** The run carries on in BEYOND with its on-screen cues; this says why the Bridge didn't start. */
        fun notifyNeedsPermission(context: Context) {
            channel(context)
            val n = Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_launcher_monochrome)
                .setContentTitle("Run cues are off")
                .setContentText("Voice cues need the physical activity permission. Allow it in Health Bridge's settings.")
                .setStyle(Notification.BigTextStyle().bigText("Voice cues need the physical activity permission. Allow it in Health Bridge's settings."))
                .setAutoCancel(true)
                .build()
            try { context.getSystemService(NotificationManager::class.java)?.notify(ID_PERMISSION, n) } catch (e: SecurityException) { /* notifications are off */ }
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private var payload: RunCuePayload? = null
    private var done = -1
    private var muted = false
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private val waiting = ArrayList<String>()
    private var focus: AudioFocusRequest? = null
    private val speech = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
    private var awake: PowerManager.WakeLock? = null
    private val tick = Runnable { fire() }
    private val stopper = Runnable { RestLog.add(this, "stopped 10 s after the end, as planned"); stopCues() }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        live = this
        tts = TextToSpeech(this, this)
    }

    override fun onInit(status: Int) {
        val engine = tts ?: return
        if (status != TextToSpeech.SUCCESS) { RestLog.add(this, "voice engine failed to start (status $status)"); return }
        engine.setAudioAttributes(speech)
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {}
            override fun onDone(utteranceId: String?) { handler.post { releaseFocusWhenQuiet() } }
            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) { handler.post { RestLog.add(this@RunCueService, "voice error"); releaseFocusWhenQuiet() } }
        })
        ttsReady = true
        RestLog.add(this, "voice ready (${engine.defaultEngine ?: "no engine"})")
        val lines = waiting.toList()
        waiting.clear()
        lines.forEach { speak(it) }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_MUTE -> { RestLog.add(this, "MUTE tapped"); muted = true; tts?.stop(); RestAlarm.cancel(this); letSleep(); refresh() }
            ACTION_STOP -> {
                RestLog.add(this, "END CUES tapped")
                if (payload?.let { isRestCues(it) } == true) WatchLink.send(this, watchEndMessage())
                stopCues()
            }
            ACTION_OP -> {
                val op = intent.getStringExtra(EXTRA_OP)
                if (op == "end") {
                    RestLog.add(this, "BEYOND sent end: stopping")
                    // GRAYSON-WATCH-TEST-001: clear BEYOND Set on the watch too (only if a rest was showing).
                    if (payload?.let { isRestCues(it) } == true) WatchLink.send(this, watchEndMessage())
                    stopCues(); return START_NOT_STICKY
                }
                // Started with startForegroundService: go foreground before anything else.
                if (!goForeground()) { RestLog.add(this, "couldn't start: physical activity permission missing"); notifyNeedsPermission(this); stopCues(); return START_NOT_STICKY }
                val next = parseRunCues(intent.getStringExtra(EXTRA_PAYLOAD))
                if (next == null) { RestLog.add(this, "BEYOND's cues couldn't be read"); if (payload == null) stopCues(); return START_NOT_STICKY }
                if (isRestCues(next)) {
                    val endsIn = (restEndsAt(next) ?: 0L) - System.currentTimeMillis()
                    RestLog.add(this, "${if (next.id.startsWith("test:")) "test rest" else "rest"} received${if (payload?.id == next.id) " again" else ""}: ends in ${endsIn / 1000} s${if (next.pausedAt != null) ", paused" else ""}")
                } else RestLog.add(this, "run cues received")
                // A new run starts fresh; the same run (pause, resume, a changed switch) keeps what's been said.
                if (payload?.id != next.id) { done = -1; muted = false }
                payload = next
                // GRAYSON-WATCH-TEST-001: a rest also goes to BEYOND Set on his watch, if it's there. Runs don't.
                WatchLink.send(this, watchRestMessage(next))
                schedule()
            }
            else -> if (payload == null) stopCues()
        }
        return START_NOT_STICKY
    }

    private fun goForeground(): Boolean = try {
        channel(this)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH)
        } else {
            startForeground(ID, notification())
        }
        true
    } catch (e: SecurityException) { false } catch (e: IllegalStateException) { false }

    private fun schedule() {
        handler.removeCallbacks(tick)
        handler.removeCallbacks(stopper)
        val p = payload ?: return
        val now = System.currentTimeMillis()
        val stopAt = runCuesStopAt(p)
        if (now >= stopAt) { RestLog.add(this, "stopped: already past the end"); stopCues(); return }
        handler.postDelayed(stopper, stopAt - now)
        nextRunCue(p, now, done)?.let { handler.postDelayed(tick, it.delayMs) }
        // 0.17.2: a rest also gets an alarm at its end and keeps the phone's processor awake until then, so a phone
        // that pauses the Bridge mid-rest still buzzes and speaks when it's over (RestAlarm).
        val alarmAt = if (muted) null else restAlarmAt(p, now)
        if (alarmAt != null) RestAlarm.arm(this, p, alarmAt) else RestAlarm.cancel(this)
        // Awake through the rest's end and its 10 seconds after, so the voice line finishes with the screen off.
        if (!muted && isRestCues(p) && p.pausedAt == null) stayAwake(stopAt - now) else letSleep()
        refresh()
    }

    private fun stayAwake(forMs: Long) {
        val lock = awake ?: getSystemService(PowerManager::class.java)
            ?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "BEYOND:rest")?.also { it.setReferenceCounted(false); awake = it }
            ?: return
        // A rest is short; never longer than 15 minutes whatever BEYOND sent.
        lock.acquire(minOf(forMs + 5_000L, 15 * 60 * 1000L))
    }

    private fun letSleep() {
        awake?.let { if (it.isHeld) it.release() }
    }

    private fun fire() {
        val p = payload ?: return
        val next = nextRunCue(p, System.currentTimeMillis(), done)
        if (next == null) { schedule(); return }
        if (next.delayMs > 0) { handler.postDelayed(tick, next.delayMs); return }
        done = next.index
        if (isRestCues(p)) RestLog.add(this, "${next.cue.kind} cue fired ${-((p.startedAt + p.pausedMs + next.cue.at * 1000L) - System.currentTimeMillis())} ms after it was due${if (muted) ", muted" else ""}")
        if (!muted) {
            if (next.cue.speak) speak(next.cue.text)
            // A run with the screen on: BEYOND's own buzz does it. A rest always buzzes here (bridgeBuzzes).
            if (next.cue.buzz && bridgeBuzzes(p, screenInUse())) buzz(next.cue.kind)
            // 0.17.2: "Rest's up" on its own channel buzzes the phone again if this one didn't, and reaches his watch.
            if (next.cue.kind == "REST" && isRestCues(p)) RestAlarm.alert(this, p.id, restAlertTitle(p), restAlertText(p))
        }
        schedule()
    }

    private fun speak(text: String) {
        val engine = tts
        if (engine == null || !ttsReady) { RestLog.add(this, "voice not ready yet: line waits"); waiting.add(text); return }
        val audio = getSystemService(AudioManager::class.java)
        if (audio != null && focus == null) {
            val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(speech).build()
            if (audio.requestAudioFocus(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) focus = request
        }
        val result = engine.speak(text, TextToSpeech.QUEUE_ADD, Bundle(), "cue-${System.nanoTime()}")
        val volume = audio?.let { "${it.getStreamVolume(AudioManager.STREAM_MUSIC)} of ${it.getStreamMaxVolume(AudioManager.STREAM_MUSIC)}" } ?: "unknown"
        RestLog.add(this, if (result == TextToSpeech.SUCCESS) "voice line queued (media volume $volume)" else "voice line refused by the engine")
    }

    /** Music comes back once nothing is left to say. */
    private fun releaseFocusWhenQuiet() {
        if (tts?.isSpeaking == true) return
        val request = focus ?: return
        getSystemService(AudioManager::class.java)?.abandonAudioFocusRequest(request)
        focus = null
    }

    private fun screenInUse(): Boolean {
        val interactive = getSystemService(PowerManager::class.java)?.isInteractive ?: true
        val locked = getSystemService(KeyguardManager::class.java)?.isKeyguardLocked ?: false
        return interactive && !locked
    }

    private fun buzz(kind: String) {
        val pattern = runCueBuzzPattern(kind) ?: return
        val effect = VibrationEffect.createWaveform(pattern, -1)
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            getSystemService(VibratorManager::class.java)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        } ?: run { RestLog.add(this, "buzz skipped: no vibrator found"); return }
        val ringer = when (getSystemService(AudioManager::class.java)?.ringerMode) {
            AudioManager.RINGER_MODE_SILENT -> "silent"; AudioManager.RINGER_MODE_VIBRATE -> "vibrate"; AudioManager.RINGER_MODE_NORMAL -> "sound"; else -> "unknown"
        }
        RestLog.add(this, "buzz sent (${if (vibrator.hasVibrator()) "vibrator found" else "phone says no vibrator"}, ringer on $ringer)")
        // 0.17.1: marked as an alarm, the alert he set, so a phone on silent still buzzes (Android drops an unmarked
        // buzz on silent). Alarm vibration is its own switch in Android's Vibration settings.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
        }
    }

    private fun action(name: String, code: Int): PendingIntent =
        PendingIntent.getService(this, code, Intent(this, RunCueService::class.java).setAction(name),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun notification(): Notification {
        val p = payload
        val now = System.currentTimeMillis()
        // GRAYSON-REST-ALERT-001: a rest counts down to its end; a run to its next change.
        val rest = p != null && isRestCues(p)
        val interval = if (p != null && !rest) runInterval(p, now) else null
        val line = when {
            p == null -> "Starting cues"
            rest -> restLine(p, now)
            p.pausedAt != null -> "Paused"
            interval == null -> "Run cues"
            else -> runIntervalLine(interval)
        } + if (muted) " · muted" else ""
        val icon = Icon.createWithResource(this, R.drawable.ic_launcher_monochrome)
        val builder = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_monochrome)
            .setContentTitle(p?.title ?: "Running")
            .setContentText(line)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
        // Android's countdown chronometer, so the line needn't be posted every second.
        val change = if (rest) restEndsAt(p!!) else interval?.nextChangeAt
        if (p != null && p.pausedAt == null && change != null && change > now) {
            builder.setUsesChronometer(true).setChronometerCountDown(true).setWhen(change).setShowWhen(true)
        } else builder.setShowWhen(false)
        MomentAlerts.plan(this)?.let { builder.setContentIntent(MomentAlerts.openBeyond(this, it.home, ID)) }
        if (!muted) builder.addAction(Notification.Action.Builder(icon, "MUTE", action(ACTION_MUTE, 1)).build())
        builder.addAction(Notification.Action.Builder(icon, "END CUES", action(ACTION_STOP, 2)).build())
        return builder.build()
    }

    private fun refresh() {
        if (payload == null) return
        try { getSystemService(NotificationManager::class.java)?.notify(ID, notification()) } catch (e: SecurityException) { /* notifications are off */ }
    }

    private fun stopCues() {
        handler.removeCallbacksAndMessages(null)
        RestAlarm.cancel(this)
        letSleep()
        payload = null
        done = -1
        waiting.clear()
        tts?.stop()
        releaseFocusWhenQuiet()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        if (payload != null) RestLog.add(this, "cue service closed by the phone while a rest was held")
        handler.removeCallbacksAndMessages(null)
        letSleep()
        if (live === this) live = null
        tts?.shutdown()
        tts = null
        focus?.let { getSystemService(AudioManager::class.java)?.abandonAudioFocusRequest(it) }
        focus = null
        super.onDestroy()
    }
}
