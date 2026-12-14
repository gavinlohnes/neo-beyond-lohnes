package app.beyond.healthbridge

import android.content.Context
import java.time.LocalTime
import java.time.format.DateTimeFormatter

/**
 * GRAYSON-REST-ALERT-001, Health Bridge 0.17.2: what the Bridge did with the last few rests, shown under
 * TEST REST ALERT, so a phone check says exactly where a rest's end stops (link received, timer fired, buzz tried,
 * voice ready, alarm rang, stopped and why). Kept on the phone only: times and what happened, never a set, a weight or
 * any health data.
 */
object RestLog {
    private const val PREFS = "rest_log"
    private const val KEY = "lines"
    private val CLOCK = DateTimeFormatter.ofPattern("HH:mm:ss.SSS")

    fun add(context: Context, line: String) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val lines = prefs.getString(KEY, null)?.split('\n')?.filter { it.isNotEmpty() } ?: emptyList()
        prefs.edit().putString(KEY, restLogAdd(lines, "${LocalTime.now().format(CLOCK)} $line").joinToString("\n")).commit()
    }

    /** Newest first, for the Bridge's screen. */
    fun read(context: Context): List<String> =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)?.split('\n')?.filter { it.isNotEmpty() }?.reversed() ?: emptyList()

    fun clear(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY).commit()
    }
}

/** The log keeps its last [max] lines. */
fun restLogAdd(lines: List<String>, line: String, max: Int = 40): List<String> = (lines + line.replace('\n', ' ')).takeLast(max)

/** TEST REST ALERT: a 10-second rest made on the phone, the same shape BEYOND sends, so the Bridge can be checked alone. */
fun testRestJson(nowMs: Long, seconds: Int = 10): String =
    """{"v":1,"id":"test:$nowMs","title":"Test rest","startedAt":$nowMs,"pausedMs":0,"cues":[{"at":$seconds,"kind":"REST","text":"Rest's up. This is a test.","speak":true,"buzz":true}]}"""
