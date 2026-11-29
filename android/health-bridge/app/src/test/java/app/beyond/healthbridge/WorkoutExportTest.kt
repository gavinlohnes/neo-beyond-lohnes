package app.beyond.healthbridge

import androidx.health.connect.client.records.ExerciseSessionRecord
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.time.Instant

/** GRAYSON-GARMIN-WORKOUTS-001 step 1: the workouts reader (with a fake Health Connect) and its file. */
class WorkoutExportTest {
    private val start = Instant.parse("2026-09-01T00:00:00Z")
    private val end = Instant.parse("2026-11-30T00:00:00Z")
    private fun session(id: String, type: Int, at: String, minutes: Long, origin: String = GARMIN_PACKAGE) =
        WorkoutSession(id, origin, Instant.parse("2026-11-28T00:00:00Z"), type, null, Instant.parse(at), Instant.parse(at).plusSeconds(minutes * 60), -21600, -21600)

    /** A fake Health Connect: sessions in a window, and a summary per session start. */
    private class FakeSource(private val sessions: List<WorkoutSession>, private val summaries: Map<Instant, WorkoutSummary>) : WorkoutSource {
        val summaryCalls = mutableListOf<Pair<Instant, Instant>>()
        override suspend fun sessions(start: Instant, end: Instant) = sessions
        override suspend fun summary(start: Instant, end: Instant): WorkoutSummary { summaryCalls.add(start to end); return summaries[start] ?: WorkoutSummary() }
    }

    private val run = session("run-1", ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, "2026-11-20T12:00:00Z", 30)
    private val lift = session("lift-1", ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING, "2026-11-21T18:00:00Z", 45)
    private val walkNoDistance = session("walk-1", ExerciseSessionRecord.EXERCISE_TYPE_WALKING, "2026-11-22T09:00:00Z", 20)

    @Test fun readsGarminSessionsWithTheirSummaryOverTheirOwnTime() = runBlocking<Unit> {
        val source = FakeSource(listOf(run, lift), mapOf(
            run.start to WorkoutSummary(distanceMeters = 4828.0, averageSpeedMetersPerSecond = 2.68, heartRateAvgBpm = 152, heartRateMaxBpm = 171, elevationGainedMeters = 12.0, activeCaloriesKcal = 310),
            lift.start to WorkoutSummary(heartRateAvgBpm = 118, heartRateMaxBpm = 149, activeCaloriesKcal = 220),
        ))
        val workouts = readWorkouts(source, start, end)
        assertEquals(listOf("run-1", "lift-1"), workouts.map { it.id })
        assertEquals(listOf("RUN", "STRENGTH"), workouts.map { it.kind })
        assertEquals(4828.0, workouts[0].distanceMeters!!, 0.0)
        assertEquals(152L, workouts[0].heartRateAvgBpm)
        assertNull(workouts[1].distanceMeters)
        // Each summary is read over that session's own start and end.
        assertEquals(listOf(run.start to run.end, lift.start to lift.end), source.summaryCalls)
    }

    @Test fun aSessionWithNoDistanceStillComesInWithItsDistanceMissing() = runBlocking<Unit> {
        val workouts = readWorkouts(FakeSource(listOf(walkNoDistance), mapOf(walkNoDistance.start to WorkoutSummary(heartRateAvgBpm = 101))), start, end)
        assertEquals(1, workouts.size)
        assertEquals("WALK", workouts[0].kind)
        assertNull(workouts[0].distanceMeters)
        assertNull(workouts[0].averageSpeedMetersPerSecond)
        val row = JSONObject(workoutsExport(workouts, start, end, end, "0.14.0")).getJSONArray("workouts").getJSONObject(0)
        assertTrue(row.isNull("distanceMeters"))
        assertEquals(101, row.getInt("heartRateAvgBpm"))
        assertEquals("Found 1 Garmin workout in the last 90 days: 1 walk. 0 of 1 runs and walks carry distance.", workoutsLine(workouts))
    }

    @Test fun twoGarminRunsKeepTheirDistanceAvailability() = runBlocking<Unit> {
        val withoutDistance = session("run-2", ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, "2026-11-23T12:00:00Z", 25)
        val source = FakeSource(listOf(run, withoutDistance), mapOf(run.start to WorkoutSummary(distanceMeters = 4828.0)))
        val workouts = readWorkouts(source, start, end)
        val rows = JSONObject(workoutsExport(workouts, start, end, end, "0.15.0")).getJSONArray("workouts")
        assertEquals(4828.0, rows.getJSONObject(0).getDouble("distanceMeters"), 0.0)
        assertTrue(rows.getJSONObject(1).isNull("distanceMeters"))
        assertEquals("Found 2 Garmin workouts in the last 90 days: 2 runs. 1 of 2 runs and walks carry distance.", workoutsLine(workouts))
    }

    @Test fun incrementalReadsSkipOldSummariesButKeepEditsAndRecentSessions() = runBlocking<Unit> {
        val changed = lift.copy(modified = end)
        val recent = session("recent", ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, "2026-11-29T20:00:00Z", 30)
        val source = FakeSource(listOf(run, changed, recent), emptyMap())
        val since = Instant.parse("2026-11-29T22:00:00Z")
        val workouts = readWorkouts(source, start, end, since)
        assertEquals(listOf(changed.id, recent.id), workouts.map { it.id })
        assertEquals(listOf(changed.start to changed.end, recent.start to recent.end), source.summaryCalls)
    }

    @Test fun leavesOutOtherAppsSessionsOutsideTheWindowAndDuplicates() = runBlocking<Unit> {
        val other = session("strava-1", ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, "2026-11-20T12:00:00Z", 30, origin = "com.strava")
        val early = session("old-1", ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, "2026-08-01T12:00:00Z", 30)
        val workouts = readWorkouts(FakeSource(listOf(run, run, other, early), emptyMap()), start, end)
        assertEquals(listOf("run-1"), workouts.map { it.id })
    }

    @Test fun dropsImplausibleValuesOnTheirOwn() {
        val v = plausible(WorkoutSummary(distanceMeters = -5.0, averageSpeedMetersPerSecond = 99.0, heartRateAvgBpm = 400, heartRateMaxBpm = 160, activeCaloriesKcal = 50_000),
            run.start, run.end)
        assertNull(v.distanceMeters); assertNull(v.averageSpeedMetersPerSecond); assertNull(v.heartRateAvgBpm); assertNull(v.activeCaloriesKcal)
        assertEquals(160L, v.heartRateMaxBpm)
    }

    @Test fun kindsCoverRunsWalksStrengthAndOther() {
        assertEquals("RUN", workoutKind(ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL))
        assertEquals("WALK", workoutKind(ExerciseSessionRecord.EXERCISE_TYPE_HIKING))
        assertEquals("STRENGTH", workoutKind(ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING))
        assertEquals("OTHER", workoutKind(ExerciseSessionRecord.EXERCISE_TYPE_BIKING))
    }

    @Test fun writesAVersionedFileWithProvenanceAndRejectsBadInput() = runBlocking<Unit> {
        val workouts = readWorkouts(FakeSource(listOf(run), mapOf(run.start to WorkoutSummary(distanceMeters = 4828.0))), start, end)
        val json = JSONObject(workoutsExport(workouts, start, end, end, "0.14.0"))
        assertEquals("BEYOND_HEALTH_CONNECT_WORKOUTS", json.getString("format"))
        assertEquals(1, json.getInt("schemaVersion"))
        assertEquals(GARMIN_PACKAGE, json.getString("source"))
        val row = json.getJSONArray("workouts").getJSONObject(0)
        assertEquals("run-1", row.getString("id"))
        assertEquals("RUN", row.getString("kind"))
        assertEquals(ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, row.getInt("exerciseType"))
        assertEquals("2026-11-20T12:00:00Z", row.getString("startTime"))
        assertEquals(-21600, row.getInt("startZoneOffsetSeconds"))
        assertFalse(row.has("route"))
        assertThrows(IllegalArgumentException::class.java) { workoutsExport(workouts + workouts, start, end, end, "0.14.0") }
        assertThrows(IllegalArgumentException::class.java) { workoutsExport(workouts.map { it.copy(origin = "com.strava") }, start, end, end, "0.14.0") }
    }

    @Test fun theCountLineSaysWhatWasFound() {
        assertEquals("Found no Garmin workouts in the last 90 days.", workoutsLine(emptyList()))
        val w = listOf(
            ExportWorkout("a", GARMIN_PACKAGE, end, 56, "RUN", null, run.start, run.end, null, null, distanceMeters = 5000.0),
            ExportWorkout("b", GARMIN_PACKAGE, end, 56, "RUN", null, lift.start, lift.end, null, null),
            ExportWorkout("c", GARMIN_PACKAGE, end, 70, "STRENGTH", null, walkNoDistance.start, walkNoDistance.end, null, null),
        )
        assertEquals("Found 3 Garmin workouts in the last 90 days: 2 runs, 1 strength. 1 of 2 runs and walks carry distance.", workoutsLine(w))
    }
}
