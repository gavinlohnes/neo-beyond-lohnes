package app.beyond.healthbridge

import java.time.Duration
import java.time.Instant
import java.util.TreeMap

/**
 * GRAYSON-BRISK-001 slice A: brisk minutes from Garmin's raw step records, counted on the phone so BEYOND
 * logs nothing. A record's cadence is its steps per minute; every minute of a record at or above a cadence
 * counts as brisk at that cadence, in the clock hour it falls in. Pure, so it is unit-tested without Health
 * Connect.
 */
data class StepSpan(val id: String, val start: Instant, val end: Instant, val count: Long, val modified: Instant)

/** The five cadences, steps a minute, BEYOND can pick from without a new export. 100 is the default. */
val BRISK_CADENCES = listOf(90L, 100L, 110L, 120L, 130L)
/** Records longer than this are too coarse to say whether any minute of them was brisk. */
const val MAX_JUDGED_RECORD_SECONDS = 15L * 60
/** Faster than any person walks or runs: such a record is a bad reading and is left out entirely. */
const val MAX_CADENCE = 400L
/**
 * Past this many records the raw read stops and only brisk minutes are left out, so a full-history read stays well
 * inside the phone's memory (a few tens of megabytes of records). A year of Garmin's one-minute records for every waking minute
 * would pass it; a normal 7-day sync is a few thousand.
 */
const val MAX_STEP_RECORDS = 250_000

/**
 * One hour's result. [briskMinutesAt] holds the minutes at each of [BRISK_CADENCES], or null when no record
 * in the hour was short enough to judge. [stepsTooCoarse] is the steps in records too long to judge.
 */
data class BriskHour(val briskMinutesAt: List<Long>?, val stepsTooCoarse: Long)

/** The part of a record that no newer record covers. */
data class StepPiece(val record: StepSpan, val start: Long, val end: Long)

private fun seconds(r: StepSpan) = Duration.between(r.start, r.end).seconds

/** Records that can be judged at all: a real length, a count, and a humanly possible cadence. */
fun usableRecord(r: StepSpan): Boolean {
    val length = seconds(r)
    return length > 0 && r.count >= 0 && r.count * 60 <= MAX_CADENCE * length
}

/**
 * Overlaps count once: where records overlap, the newest [StepSpan.modified] wins (then the larger id, so
 * the result never depends on read order). Returns each record's uncovered pieces in epoch seconds,
 * clipped to [from, to).
 */
fun resolveOverlaps(records: List<StepSpan>, from: Instant, to: Instant): List<StepPiece> {
    val lo = from.epochSecond; val hi = to.epochSecond
    val claimed = TreeMap<Long, Long>() // disjoint claimed intervals, start -> end
    val pieces = mutableListOf<StepPiece>()
    records.filter(::usableRecord).sortedWith(compareByDescending<StepSpan> { it.modified }.thenByDescending { it.id }).forEach { r ->
        val s = maxOf(r.start.epochSecond, lo); val e = minOf(r.end.epochSecond, hi)
        if (s >= e) return@forEach
        var cursor = s
        var entry = claimed.floorEntry(s)?.takeIf { it.value > s } ?: claimed.ceilingEntry(s)
        while (cursor < e) {
            if (entry == null || entry.key >= e) { pieces.add(StepPiece(r, cursor, e)); claimed[cursor] = e; break }
            if (entry.key > cursor) { pieces.add(StepPiece(r, cursor, entry.key)); claimed[cursor] = entry.key }
            cursor = maxOf(cursor, entry.value)
            entry = claimed.higherEntry(entry.key)
        }
    }
    return pieces
}

/**
 * Brisk minutes and too-coarse steps per clock hour (keyed by the hour's start). Within an hour, the seconds
 * at or above each cadence add up and are cut to whole minutes. A too-coarse record's steps are shared across
 * its hours by time.
 */
fun briskByHour(records: List<StepSpan>, from: Instant, to: Instant): Map<Instant, BriskHour> {
    val briskSeconds = HashMap<Long, LongArray>()
    val coarse = HashMap<Long, Double>()
    resolveOverlaps(records, from, to).forEach { p ->
        val length = seconds(p.record)
        var t = p.start
        while (t < p.end) {
            val hour = Math.floorDiv(t, 3600L) * 3600
            val next = minOf(p.end, hour + 3600)
            val part = next - t
            if (length > MAX_JUDGED_RECORD_SECONDS) {
                coarse[hour] = (coarse[hour] ?: 0.0) + p.record.count.toDouble() * part / length
            } else {
                val at = briskSeconds.getOrPut(hour) { LongArray(BRISK_CADENCES.size) }
                // count / (length / 60) >= cadence, kept in whole numbers so 100.0 is never 99.999
                BRISK_CADENCES.forEachIndexed { i, cadence -> if (p.record.count * 60 >= cadence * length) at[i] += part }
            }
            t = next
        }
    }
    return (briskSeconds.keys + coarse.keys).associate { hour ->
        Instant.ofEpochSecond(hour) to BriskHour(
            briskSeconds[hour]?.map { minOf(60L, it / 60) },
            Math.round(coarse[hour] ?: 0.0))
    }
}

/**
 * The phone check line: how long Garmin's step records are and how many steps couldn't be judged, over the
 * last 7 days. This is how we learn Garmin's write interval, which isn't published.
 */
fun stepDetailLine(records: List<StepSpan>, end: Instant): String {
    val from = end.minus(Duration.ofDays(7))
    val recent = records.filter { usableRecord(it) && it.end > from && it.start < end }
    if (recent.isEmpty()) return "Step detail: no Garmin step records in the last 7 days."
    val lengths = recent.map { seconds(it) }.sorted()
    val median = if (lengths.size % 2 == 1) lengths[lengths.size / 2] else (lengths[lengths.size / 2 - 1] + lengths[lengths.size / 2]) / 2
    var coarseSteps = 0.0; var allSteps = 0.0
    resolveOverlaps(recent, from, end).forEach { p ->
        val share = p.record.count.toDouble() * (p.end - p.start) / seconds(p.record)
        allSteps += share
        if (seconds(p.record) > MAX_JUDGED_RECORD_SECONDS) coarseSteps += share
    }
    val percent = if (allSteps > 0) Math.round(100 * coarseSteps / allSteps) else 0L
    return "Step detail: median record ${lengthText(median)} over the last 7 days; $percent% too coarse to judge."
}

private fun lengthText(seconds: Long): String = when {
    seconds < 60 -> "$seconds s"
    seconds < 2 * 3600 -> "${Math.round(seconds / 60.0)} min"
    else -> "${Math.round(seconds / 3600.0)} h"
}
