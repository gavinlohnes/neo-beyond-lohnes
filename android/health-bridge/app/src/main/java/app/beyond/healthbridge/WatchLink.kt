package app.beyond.healthbridge

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.garmin.android.connectiq.ConnectIQ
import com.garmin.android.connectiq.IQApp
import com.garmin.android.connectiq.IQDevice
import com.garmin.android.connectiq.exception.InvalidStateException
import com.garmin.android.connectiq.exception.ServiceUnavailableException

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
    private var pending: Map<String, Any>? = null

    /** Sends [message] to BEYOND Set on each connected watch that has it; the newest message wins while Garmin starts. */
    fun send(context: Context, message: Map<String, Any>?) {
        if (message == null) return
        val app = context.applicationContext
        main.post {
            if (failed) return@post
            if (ready) deliver(app, message) else { pending = message; start(app) }
        }
    }

    private fun start(context: Context) {
        if (iq != null) return
        val sdk = ConnectIQ.getInstance(context, ConnectIQ.IQConnectType.WIRELESS)
        iq = sdk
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
                    pending = null
                    RestLog.add(context, "watch: Garmin Connect not available (${status?.name ?: "unknown"})")
                }
                override fun onSdkShutDown() { ready = false }
            })
        } catch (e: RuntimeException) {
            failed = true
            RestLog.add(context, "watch: couldn't start Garmin's link (${e.javaClass.simpleName})")
        }
    }

    private fun deliver(context: Context, message: Map<String, Any>) {
        val sdk = iq ?: return
        val devices: List<IQDevice> = try { sdk.connectedDevices ?: emptyList() } catch (e: InvalidStateException) { emptyList() } catch (e: ServiceUnavailableException) { emptyList() }
        if (devices.isEmpty()) { RestLog.add(context, "watch: no watch connected"); return }
        for (device in devices) {
            try {
                sdk.getApplicationInfo(WATCH_APP_ID, device, object : ConnectIQ.IQApplicationInfoListener {
                    override fun onApplicationInfoReceived(app: IQApp?) {
                        try {
                            sdk.sendMessage(device, app ?: IQApp(WATCH_APP_ID), message) { _, _, status ->
                                RestLog.add(context, "watch: ${message["op"]} sent (${status?.name ?: "no status"})")
                            }
                        } catch (e: InvalidStateException) {
                            RestLog.add(context, "watch: send failed (not ready)")
                        } catch (e: ServiceUnavailableException) {
                            RestLog.add(context, "watch: send failed (Garmin Connect unavailable)")
                        }
                    }
                    override fun onApplicationNotInstalled(applicationId: String?) {
                        RestLog.add(context, "watch: BEYOND Set isn't on the watch")
                    }
                })
            } catch (e: InvalidStateException) {
                RestLog.add(context, "watch: not ready")
            } catch (e: ServiceUnavailableException) {
                RestLog.add(context, "watch: Garmin Connect unavailable")
            }
        }
    }
}
