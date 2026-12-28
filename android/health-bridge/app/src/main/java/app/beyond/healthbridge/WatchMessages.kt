package app.beyond.healthbridge

/**
 * GRAYSON-WATCH-TEST-001 (Health Bridge 0.19.0): what the Bridge sends the "BEYOND Set" watch app on his Instinct 3.
 * Pure, so it's unit tested; [WatchLink] does the sending. The watch app reads exactly these keys
 * (watch/connect-iq/beyond-set/source/BeyondSetApp.mc):
 *
 * - `op`: "rest" while a rest or timed set counts down, "end" to clear the watch.
 * - `id`: the rest's id, `endsAt`: its end in Unix seconds, `line`: the REST cue's words as BEYOND sent them
 *   ("Rest's up. Bench press, set 3 of 4, 185 for 8." or just "Rest's up."; the watch strips "Rest's up." itself),
 *   `timed`: true for a timed set ("Time. ..."), which the watch shows as a countdown only.
 *
 * Nothing here reads health data. The payload's title is never sent: the brief keeps the watch to the cue's own words.
 */

/** The Connect IQ app id of BEYOND Set, from its manifest. */
const val WATCH_APP_ID = "18a149cfb7f44e24bb1c56b2ab3c6d62"

/** Clears the watch: SKIP REST, a removed set, the workout ending, REST ALERT off, or END CUES on the phone. */
fun watchEndMessage(): Map<String, Any> = mapOf("op" to "end")

/**
 * The message for a rest BEYOND just sent: null for run cues (the watch test is rests only), and "end" for a paused
 * rest, whose end isn't known until it resumes (BEYOND sends the rest again then).
 */
fun watchRestMessage(p: RunCuePayload): Map<String, Any>? {
    if (!isRestCues(p)) return null
    if (p.pausedAt != null) return watchEndMessage()
    val rest = p.cues.lastOrNull { it.kind == "REST" } ?: return null
    val endsAt = restEndsAt(p) ?: return null
    val line = rest.text.take(120)
    return mapOf(
        "op" to "rest",
        "id" to p.id.take(64),
        // Unix seconds fit the watch's 32-bit Number until 2038.
        "endsAt" to (endsAt / 1000L).toInt(),
        "line" to line,
        "timed" to line.startsWith("Time."),
    )
}
