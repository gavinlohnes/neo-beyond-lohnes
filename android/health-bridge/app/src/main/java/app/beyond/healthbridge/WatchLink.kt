package app.beyond.healthbridge

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.garmin.android.connectiq.ConnectIQ
import com.garmin.android.connectiq.IQApp
import com.garmin.android.connectiq.IQDevice

/**
 * GRAYSON-WATCH-TEST-001 (Health Bridge 0.19.0): hands a rest to the "BEYOND Set" watch app through Garmin's Connect IQ
 * Mobile SDK, which talks to the Garmin Connect app on this phone (no Internet permission; nothing leaves the phone
 * except over Garmin Connect's own watch link). Best effort and quiet: without Garmin Connect, a connected watch or the
 * watch app, nothing is sent, and the rest alert works exactly as before. Each step is noted in [RestLog].
 */
object WatchLink {
    private val main = Handler(Looper.getMainLooper())
    private var iq: ConnectIQ? = null
    private var ready = false
    private var failed = false
    private var failedAt = 0L

    /** After a failed start (Garmin Connect missing or mid-update), try again at most once a minute. */
    private const val RETRY_MS = 60_000L
    private var pending: Map<String, Any>? = null

    /** Sends [message] to BEYOND Set on each connected watch that has it; the newest message wins while Garmin starts. */
    fun send(context: Context, message: Map<String, Any>?) {
        if (message == null) return
        val app = context.applicationContext
        main.post {
            if (failed) {
                if (SystemClock.elapsedRealtime() - failedAt < RETRY_MS) return@post
                iq?.let { sdk -> try { sdk.shutdown(app) } catch (e: Exception) { /* already down */ } }
                iq = null
                failed = false
            }
            if (ready) deliver(app, message)
            else {
                pending = message
                if (iq != null) RestLog.add(app, "watch: still waiting for Garmin Connect")
                start(app)
            }
        }
    }

    private fun start(context: Context) {
        if (iq != null) return
        val sdk = ConnectIQ.getInstance(context, ConnectIQ.IQConnectType.WIRELESS)
        iq = sdk
        RestLog.add(context, "watch: connecting to Garmin Connect")
        try {
            // autoUI false: never shows Garmin's own install prompt; a phone without Garmin Connect just logs it.
            sdk.initialize(context, false, object : ConnectIQ.ConnectIQListener {
                override fun onSdkReady() {
                    ready = true
                    RestLog.add(context, "watch: Garmin Connect ready")
                    pending?.let { pending = null; deliver(context, it) }
                }
                override fun onInitializeError(status: ConnectIQ.IQSdkErrorStatus?) {
                    failed = true
                    failedAt = SystemClock.elapsedRealtime()
                    pending = null
                    RestLog.add(context, "watch: Garmin Connect not available (${status?.name ?: "unknown"})")
                }
                override fun onSdkShutDown() { ready = false }
            })
        } catch (e: Exception) {
            failed = true
            failedAt = SystemClock.elapsedRealtime()
            RestLog.add(context, "watch: couldn't start Garmin's link (${e.javaClass.simpleName})")
        }
    }

    private fun deliver(context: Context, message: Map<String, Any>) {
        val sdk = iq ?: return
        // Any error from Garmin's side is logged, never thrown: the Bridge also runs the rest alarm.
        val devices: List<IQDevice> = try { sdk.connectedDevices ?: emptyList() } catch (e: Exception) {
            RestLog.add(context, "watch: couldn't list watches (${e.javaClass.simpleName})"); return
        }
        if (devices.isEmpty()) { RestLog.add(context, "watch: no watch connected"); return }
        for (device in devices) {
            try {
                sdk.getApplicationInfo(WATCH_APP_ID, device, object : ConnectIQ.IQApplicationInfoListener {
                    override fun onApplicationInfoReceived(app: IQApp?) {
                        try {
                            sdk.sendMessage(device, app ?: IQApp(WATCH_APP_ID), message) { _, _, status ->
                                RestLog.add(context, "watch: ${message["op"]} sent (${status?.name ?: "no status"})")
                            }
                        } catch (e: Exception) {
                            RestLog.add(context, "watch: send failed (${e.javaClass.simpleName})")
                        }
                    }
                    override fun onApplicationNotInstalled(applicationId: String?) {
                        RestLog.add(context, "watch: BEYOND Set isn't on the watch")
                    }
                })
            } catch (e: Exception) {
                RestLog.add(context, "watch: couldn't check for BEYOND Set (${e.javaClass.simpleName})")
            }
        }
    }
}
