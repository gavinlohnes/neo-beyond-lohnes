package app.beyond.healthbridge

import org.junit.Test
import org.junit.Assert.*
import java.time.Instant

class BriskMinutesTest {
    private val start = Instant.parse("2026-12-13T00:00:00Z")
    private val end = Instant.parse("2026-12-14T00:00:00Z")
    private val hour12 = Instant.parse("2026-12-13T12:00:00Z")
    private var ids = 0
    /** A record from [fromMinute] (minutes after 12:00 UTC) lasting [minutes], modified at [modified] seconds. */
    private fun record(fromMinute: Long, minutes: Long, count: Long, modified: Long = 0) =
        StepSpan("synthetic-${ids++}", hour12.plusSeconds(fromMinute * 60), hour12.plusSeconds((fromMinute + minutes) * 60), count,
            Instant.EPOCH.plusSeconds(modified))
    private fun brisk(vararg records: StepSpan) = briskByHour(records.toList(), start, end)

    @Test fun tenMinutesAt1100StepsIsTenBriskMinutes() {
        val h = brisk(record(5, 10, 1100))[hour12]!!
        assertEquals(listOf(10L, 10L, 10L, 0L, 0L), h.briskMinutesAt) // 110 a minute: brisk at 90, 100 and 110
        assertEquals(0L, h.stepsTooCoarse)
    }
    @Test fun tenMinutesAt900StepsIsNoBriskMinutesAt100() {
        val h = brisk(record(5, 10, 900))[hour12]!!
        assertEquals(listOf(10L, 0L, 0L, 0L, 0L), h.briskMinutesAt)
    }
    @Test fun aTwentyMinuteRecordIsTooCoarseToJudge() {
        val h = brisk(record(5, 20, 2400))[hour12]!!
        assertNull(h.briskMinutesAt)
        assertEquals(2400L, h.stepsTooCoarse)
    }
    @Test fun aFifteenMinuteRecordIsStillJudged() {
        assertEquals(listOf(15L, 15L, 15L, 15L, 15L), brisk(record(0, 15, 15 * 130))[hour12]!!.briskMinutesAt)
    }
    @Test fun anHourWithJudgedAndCoarseRecordsHasBoth() {
        val h = brisk(record(0, 5, 600), record(30, 20, 1000))[hour12]!!
        assertEquals(listOf(5L, 5L, 5L, 5L, 0L), h.briskMinutesAt)
        assertEquals(1000L, h.stepsTooCoarse)
    }
    @Test fun overlappingRecordsCountOnceAndTheNewestWins() {
        // An older slow record and a newer brisk one cover the same 10 minutes: only the newer counts.
        val h = brisk(record(0, 10, 500, modified = 1), record(0, 10, 1200, modified = 2))[hour12]!!
        assertEquals(listOf(10L, 10L, 10L, 10L, 0L), h.briskMinutesAt)
        // The newer one covers only the first half: the older one keeps the rest.
        val half = brisk(record(0, 10, 500, modified = 1), record(0, 5, 600, modified = 2))[hour12]!!
        assertEquals(listOf(5L, 5L, 5L, 5L, 0L), half.briskMinutesAt)
        // Read order never matters.
        assertEquals(half, brisk(record(0, 5, 600, modified = 2), record(0, 10, 500, modified = 1))[hour12]!!)
    }
    @Test fun aRecordThatCrossesTheHourSplitsItsMinutes() {
        val result = brisk(record(55, 10, 1200))
        assertEquals(listOf(5L, 5L, 5L, 5L, 0L), result[hour12]!!.briskMinutesAt)
        assertEquals(listOf(5L, 5L, 5L, 5L, 0L), result[hour12.plusSeconds(3600)]!!.briskMinutesAt)
    }
    @Test fun aCoarseRecordThatCrossesTheHourSharesItsStepsByTime() {
        val result = brisk(record(50, 20, 2000))
        assertEquals(1000L, result[hour12]!!.stepsTooCoarse)
        assertEquals(1000L, result[hour12.plusSeconds(3600)]!!.stepsTooCoarse)
    }
    @Test fun eachOfTheFiveCadences() {
        // One minute at each cadence, minutes 0 to 4, plus one at 89.
        val h = brisk(record(0, 1, 90), record(1, 1, 100), record(2, 1, 110), record(3, 1, 120), record(4, 1, 130), record(5, 1, 89))[hour12]!!
        assertEquals(listOf(5L, 4L, 3L, 2L, 1L), h.briskMinutesAt)
    }
    @Test fun exactlyTheCadenceCounts() {
        assertEquals(listOf(3L, 3L, 0L, 0L, 0L), brisk(record(0, 3, 300))[hour12]!!.briskMinutesAt)
    }
    @Test fun partMinutesAreDropped() {
        val r = StepSpan("synthetic-part", hour12, hour12.plusSeconds(90), 180, Instant.EPOCH)
        assertEquals(listOf(1L, 1L, 1L, 1L, 0L), briskByHour(listOf(r), start, end)[hour12]!!.briskMinutesAt) // 120 a minute for 90 s
    }
    @Test fun anHourWithOnlySlowRecordsSaysZeroNotUnknown() {
        assertEquals(listOf(0L, 0L, 0L, 0L, 0L), brisk(record(0, 10, 300))[hour12]!!.briskMinutesAt)
    }
    @Test fun hoursWithNoRecordsAreLeftOut() {
        assertEquals(setOf(hour12), brisk(record(0, 10, 1000)).keys)
    }
    @Test fun leavesOutImpossibleAndEmptyRecords() {
        val impossible = brisk(record(0, 1, 5000), StepSpan("synthetic-empty", hour12, hour12, 10, Instant.EPOCH), record(10, 1, -5))
        assertTrue(impossible.isEmpty())
    }
    @Test fun clipsRecordsToTheWindow() {
        val r = StepSpan("synthetic-edge", start.minusSeconds(300), start.plusSeconds(300), 1200, Instant.EPOCH)
        assertEquals(listOf(5L, 5L, 5L, 5L, 0L), briskByHour(listOf(r), start, end)[start]!!.briskMinutesAt)
    }
    @Test fun neverCountsMoreThanAnHour() {
        val all = (0L until 60L).map { record(it, 1, 140) } + record(0, 15, 15 * 140, modified = 9)
        assertEquals(listOf(60L, 60L, 60L, 60L, 60L), briskByHour(all, start, end)[hour12]!!.briskMinutesAt)
    }

    @Test fun stepDetailLineShowsTheMedianRecordAndTheCoarseShare() {
        val records = listOf(record(0, 1, 100), record(1, 1, 100), record(2, 1, 100), record(30, 20, 100))
        assertEquals("Step detail: median record 1 min over the last 7 days; 25% too coarse to judge.", stepDetailLine(records, end))
    }
    @Test fun stepDetailLineSaysWhenThereAreNoRecords() {
        assertEquals("Step detail: no Garmin step records in the last 7 days.", stepDetailLine(emptyList(), end))
        val old = StepSpan("synthetic-old", end.minusSeconds(8 * 86400), end.minusSeconds(8 * 86400 - 60), 100, Instant.EPOCH)
        assertEquals("Step detail: no Garmin step records in the last 7 days.", stepDetailLine(listOf(old), end))
    }
    @Test fun stepDetailLineShowsLongRecordsInHours() {
        val day = StepSpan("synthetic-day", start, end, 9000, Instant.EPOCH)
        assertEquals("Step detail: median record 24 h over the last 7 days; 100% too coarse to judge.", stepDetailLine(listOf(day), end))
    }
}
