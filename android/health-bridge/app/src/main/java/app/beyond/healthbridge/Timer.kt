package app.beyond.healthbridge

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/**
 * GRAYSON-DAILY-CHECKS-001 L16f (brief L16f, idea 2): the lock screen timer, pure. BEYOND's plan carries what's live
 * (a fast since a mark, or a window open since a mark), sent only while the timer is on. The Bridge shows it as one quiet
 * ongoing notification and offers END FAST or CLOSE WINDOW. The Bridge can't write to BEYOND, so a tap is kept here with
 * its time ([TimerTap]) and added to every BEYOND page the Bridge opens (`bm=`); BEYOND writes it as the same mark its
 * own buttons write. A tap BEYOND already has comes back in the plan's `marks` and is dropped here.
 */
data class TimerMark(val boundary: String, val at: Long)

data class BridgeTimer(
    /** "FASTING" or "OPEN". */
    val state: String,
    val since: Long,
    /** FASTING: the planned opening (may have passed), or null. OPEN: when it closes. */
    val until: Long?,
    /** The planned openings ahead, for a CLOSE WINDOW tap here. */
    val opens: List<Long>,
    /** Today's window length, for an END FAST tap here. */
    val hoursMs: Long,
    /** The marks BEYOND holds from the last two days. */
    val marks: List<TimerMark>,
)

/** A tap on the lock screen: "OPENED" (END FAST) or "CLOSED" (CLOSE WINDOW), at the tap's time. */
typealias TimerTap = TimerMark

/** A tap counts as already in BEYOND when a mark of its kind sits within this of it. */
const val TAP_SAME_MS = 60_000L
/** A tap not yet in BEYOND is kept this long, then dropped (BEYOND won't take one older either). */
const val TAP_KEEP_MS = 48 * 60 * 60 * 1000L
/** BEYOND shows an open window for a day after its mark; the lock screen does the same. */
const val OPEN_SHOWN_MS = 24 * 60 * 60 * 1000L
/** A fast with no planned opening stops showing after three days. */
const val FAST_SHOWN_MS = 72 * 60 * 60 * 1000L
private const val MAX_TAPS = 8

private fun isBoundary(b: String) = b == "OPENED" || b == "CLOSED"

fun parseTimer(o: JSONObject?): BridgeTimer? = try {
    if (o == null) null else {
        val state = o.getString("state")
        if (state != "FASTING" && state != "OPEN") null else {
            val opens = o.optJSONArray("opens")
            val marks = o.optJSONArray("marks")
            BridgeTimer(
                state = state,
                since = o.getLong("since"),
                until = if (o.isNull("until") || !o.has("until")) null else o.getLong("until"),
                opens = (0 until (opens?.length() ?: 0)).map { opens!!.getLong(it) }.sorted(),
                hoursMs = o.optLong("hoursMs", 0L).coerceIn(0L, OPEN_SHOWN_MS),
                marks = (0 until (marks?.length() ?: 0)).mapNotNull { i ->
                    val m = marks!!.getJSONObject(i)
                    val b = m.optString("boundary", "")
                    if (isBoundary(b)) TimerMark(b, m.getLong("at")) else null
                },
            )
        }
    }
} catch (e: Exception) { null }

fun timerJson(t: BridgeTimer): JSONObject = JSONObject()
    .put("state", t.state).put("since", t.since).put("until", t.until ?: JSONObject.NULL)
    .put("opens", JSONArray(t.opens)).put("hoursMs", t.hoursMs)
    .put("marks", JSONArray().also { a -> t.marks.forEach { a.put(JSONObject().put("boundary", it.boundary).put("at", it.at)) } })

/** The taps still to reach BEYOND: not yet among the plan's marks and not too old. */
fun pendingTaps(taps: List<TimerTap>, timer: BridgeTimer?, now: Long): List<TimerTap> =
    taps.filter { tap ->
        tap.at > now - TAP_KEEP_MS && timer?.marks?.none { it.boundary == tap.boundary && kotlin.math.abs(it.at - tap.at) <= TAP_SAME_MS } != false
    }.sortedBy { it.at }.takeLast(MAX_TAPS)

/**
 * The timer as the phone shows it: BEYOND's, then each of his taps newer than what BEYOND knows, in order. CLOSE WINDOW
 * starts a fast counting to the next planned opening; END FAST opens a window for today's length, as BEYOND's own
 * buttons do.
 */
fun withTaps(timer: BridgeTimer?, taps: List<TimerTap>): BridgeTimer? {
    if (timer == null) return null
    return taps.sortedBy { it.at }.fold(timer) { t, tap ->
        if (tap.at <= t.since) t
        else if (tap.boundary == "CLOSED") t.copy(state = "FASTING", since = tap.at, until = t.opens.firstOrNull { it > tap.at })
        else t.copy(state = "OPEN", since = tap.at, until = tap.at + t.hoursMs)
    }
}

/** What the notification shows. [base] is the chronometer's, or null for no running clock. */
data class TimerView(
    val title: String,
    val text: String,
    val base: Long?,
    val countDown: Boolean,
    /** "OPENED" for END FAST, "CLOSED" for CLOSE WINDOW. */
    val action: String,
    val actionLabel: String,
    /** Which fast or window this is: a swipe hides it until this changes. */
    val key: String,
)

fun clockOf(at: Long, zone: ZoneId = ZoneId.systemDefault()): String =
    DateTimeFormatter.ofPattern("HH:mm").format(Instant.ofEpochMilli(at).atZone(zone))

/** The view now, or null when nothing should show (no timer, or a fast or window too old to be live). */
fun timerView(timer: BridgeTimer?, now: Long, zone: ZoneId = ZoneId.systemDefault()): TimerView? {
    if (timer == null) return null
    val key = "${timer.state}|${timer.since}"
    return if (timer.state == "FASTING") {
        if (now - timer.since > FAST_SHOWN_MS && (timer.until == null || timer.until < now)) return null
        val text = when {
            timer.until == null -> "No window planned yet."
            timer.until > now -> "Window opens at ${clockOf(timer.until, zone)}."
            else -> "Window was due to open at ${clockOf(timer.until, zone)}."
        }
        TimerView("Fasting", text, timer.since, false, "OPENED", "END FAST", key)
    } else {
        if (now - timer.since > OPEN_SHOWN_MS) return null
        val until = timer.until
        if (until != null && until > now) TimerView("Window open", "Closes at ${clockOf(until, zone)}.", until, true, "CLOSED", "CLOSE WINDOW", key)
        else TimerView("Window open", if (until != null) "Was due to close at ${clockOf(until, zone)}." else "Open since ${clockOf(timer.since, zone)}.", null, false, "CLOSED", "CLOSE WINDOW", key)
    }
}

/** When the view next changes by itself (the opening or close passing, or it going stale), or null. */
fun nextTimerChange(timer: BridgeTimer?, now: Long): Long? {
    if (timer == null) return null
    val stale = timer.since + if (timer.state == "FASTING") FAST_SHOWN_MS else OPEN_SHOWN_MS
    return listOfNotNull(timer.until, stale).filter { it > now }.minOrNull()
}

/** The taps as BEYOND reads them: `O<ms>` for END FAST, `C<ms>` for CLOSE WINDOW, joined with dots. */
fun tapsParam(taps: List<TimerTap>): String =
    taps.sortedBy { it.at }.takeLast(MAX_TAPS).joinToString(".") { "${if (it.boundary == "OPENED") "O" else "C"}${it.at}" }

/** A BEYOND page with the taps still to reach it added (`bm=`), or the page as it is when there are none. */
fun urlWithTaps(url: String, taps: List<TimerTap>): String {
    if (taps.isEmpty()) return url
    val (base, fragment) = url.indexOf('#').let { if (it < 0) url to "" else url.substring(0, it) to url.substring(it) }
    return "$base${if (base.contains('?')) "&" else "?"}bm=${tapsParam(taps)}$fragment"
}

/** The kept taps as stored, and back. */
fun tapsJson(taps: List<TimerTap>): String =
    JSONArray().also { a -> taps.forEach { a.put(JSONObject().put("boundary", it.boundary).put("at", it.at)) } }.toString()

fun parseTaps(json: String?): List<TimerTap> = try {
    val a = JSONArray(json ?: "[]")
    (0 until a.length()).mapNotNull { i ->
        val o = a.getJSONObject(i)
        val b = o.optString("boundary", "")
        if (isBoundary(b)) TimerTap(b, o.getLong("at")) else null
    }
} catch (e: Exception) { emptyList() }
