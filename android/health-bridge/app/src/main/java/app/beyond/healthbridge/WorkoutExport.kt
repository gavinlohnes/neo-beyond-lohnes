package app.beyond.healthbridge

import androidx.health.connect.client.records.ExerciseSessionRecord
import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.Instant

/**
 * GRAYSON-GARMIN-WORKOUTS-001 (Gavin's brief, approved on merge), step 1: Garmin's workouts from Health Connect.
 *
 * One Garmin exercise session and, over the session's own time, its summary values, each only if Health Connect has
 * it. No route, no GPS points, no per-second samples. Read only; nothing is written back.
 */
data class ExportWorkout(
    val id: String, val origin: String, val modified: Instant,
    /** Health Connect's exercise type number, and BEYOND's kind for it. */
    val exerciseType: Int, val kind: String,
    val title: String?, val start: Instant, val end: Instant, val startZoneOffset: Int?, val endZoneOffset: Int?,
    val distanceMeters: Double? = null, val averageSpeedMetersPerSecond: Double? = null,
    val heartRateAvgBpm: Long? = null, val heartRateMaxBpm: Long? = null,
    val elevationGainedMeters: Double? = null, val activeCaloriesKcal: Long? = null,
)

/** The summary values a source returns for one session's time; every value may be missing. */
data class WorkoutSummary(
    val distanceMeters: Double? = null, val averageSpeedMetersPerSecond: Double? = null,
    val heartRateAvgBpm: Long? = null, val heartRateMaxBpm: Long? = null,
    val elevationGainedMeters: Double? = null, val activeCaloriesKcal: Long? = null,
)

/** One exercise session as Health Connect lists it. */
data class WorkoutSession(
    val id: String, val origin: String, val modified: Instant, val exerciseType: Int, val title: String?,
    val start: Instant, val end: Instant, val startZoneOffset: Int?, val endZoneOffset: Int?,
)

/**
 * What the reader needs from Health Connect, so tests can stand in a fake: the Garmin sessions in a window, and the
 * summary over one session's own time. The app's implementation wraps HealthConnectClient.
 */
interface WorkoutSource {
    suspend fun sessions(start: Instant, end: Instant): List<WorkoutSession>
    suspend fun summary(start: Instant, end: Instant): WorkoutSummary
}

/** BEYOND's kinds (brief default 2): runs and walks go to running history; strength and other to TRAIN's history. */
fun workoutKind(exerciseType: Int): String = when (exerciseType) {
    ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "RUN"
    ExerciseSessionRecord.EXERCISE_TYPE_WALKING, ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "WALK"
    ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING, ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING,
    ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS -> "STRENGTH"
    else -> "OTHER"
}

const val WORKOUTS_SCHEMA_VERSION = 1
/** Brief default 1: the last 90 days. */
const val WORKOUT_WINDOW_DAYS = 90L
const val MAX_WORKOUTS = 2000

/** Drops implausible values on their own rather than failing the file (as the activity reader does). */
fun plausible(summary: WorkoutSummary, start: Instant, end: Instant): WorkoutSummary {
    val hours = Duration.between(start, end).seconds / 3600.0
    return WorkoutSummary(
        distanceMeters = summary.distanceMeters?.takeIf { it > 0 && it <= 1_000_000 },
        averageSpeedMetersPerSecond = summary.averageSpeedMetersPerSecond?.takeIf { it > 0 && it <= 30 },
        heartRateAvgBpm = summary.heartRateAvgBpm?.takeIf { it in 20..300 },
        heartRateMaxBpm = summary.heartRateMaxBpm?.takeIf { it in 20..300 },
        elevationGainedMeters = summary.elevationGainedMeters?.takeIf { it in 0.0..20_000.0 },
        activeCaloriesKcal = summary.activeCaloriesKcal?.takeIf { it >= 0 && it <= 2_000 * maxOf(1.0, hours) },
    )
}

/** Reads every Garmin session in [start, end) and its summary. Sessions from any other app are left out. */
suspend fun readWorkouts(source: WorkoutSource, start: Instant, end: Instant, since: Instant? = null): List<ExportWorkout> =
    source.sessions(start, end)
        .filter { it.origin == GARMIN_PACKAGE && it.start >= start && it.end <= end && it.start < it.end }
        .distinctBy { it.id }
        // Distance or heart rate may arrive after the exercise row. Refresh recent summaries as well as changed records.
        .filter { since == null || it.modified >= since || it.end >= since.minusSeconds(86400) }
        .take(MAX_WORKOUTS)
        .map { s ->
            val v = plausible(source.summary(s.start, s.end), s.start, s.end)
            ExportWorkout(s.id, s.origin, s.modified, s.exerciseType, workoutKind(s.exerciseType), s.title?.trim()?.take(200)?.ifEmpty { null },
                s.start, s.end, s.startZoneOffset, s.endZoneOffset, v.distanceMeters, v.averageSpeedMetersPerSecond,
                v.heartRateAvgBpm, v.heartRateMaxBpm, v.elevationGainedMeters, v.activeCaloriesKcal)
        }

/** "Found 23 Garmin workouts in the last 90 days: 11 runs (11 with distance), 4 walks, 8 strength." */
fun workoutsLine(workouts: List<ExportWorkout>, days: Long = WORKOUT_WINDOW_DAYS): String {
    if (workouts.isEmpty()) return "Found no Garmin workouts in the last $days days."
    fun count(kind: String) = workouts.count { it.kind == kind }
    val runs = count("RUN"); val walks = count("WALK"); val strength = count("STRENGTH"); val other = count("OTHER")
    val withDistance = workouts.count { (it.kind == "RUN" || it.kind == "WALK") && it.distanceMeters != null }
    val parts = listOfNotNull(
        if (runs > 0) "$runs run${if (runs == 1) "" else "s"}" else null,
        if (walks > 0) "$walks walk${if (walks == 1) "" else "s"}" else null,
        if (strength > 0) "$strength strength" else null,
        if (other > 0) "$other other" else null,
    )
    val distance = if (runs + walks > 0) " $withDistance of ${runs + walks} runs and walks carry distance." else ""
    return "Found ${workouts.size} Garmin workout${if (workouts.size == 1) "" else "s"} in the last $days days: ${parts.joinToString(", ")}.$distance"
}

private fun nullable(value: Any?): Any = value ?: JSONObject.NULL

/** Versioned interchange, BEYOND_HEALTH_CONNECT_WORKOUTS schema 1, beside the sleep and activity files (unchanged). */
fun workoutsExport(workouts: List<ExportWorkout>, start: Instant, end: Instant, exported: Instant, version: String): String {
    require(start < end && Duration.between(start, end).seconds <= MAX_EXPORT_DAYS * 86400 && end <= exported)
    require(workouts.size <= MAX_WORKOUTS && workouts.map { it.id }.distinct().size == workouts.size)
    val rows = JSONArray()
    workouts.sortedBy { it.start }.forEach { w ->
        require(w.origin == GARMIN_PACKAGE && w.start >= start && w.end <= end && w.start < w.end)
        require(w.id.isNotEmpty() && w.id.length <= 200)
        rows.put(JSONObject().put("id", w.id).put("dataOriginPackage", w.origin).put("lastModifiedTime", w.modified.toString())
            .put("exerciseType", w.exerciseType).put("kind", w.kind).put("title", nullable(w.title))
            .put("startTime", w.start.toString()).put("endTime", w.end.toString())
            .put("startZoneOffsetSeconds", nullable(w.startZoneOffset)).put("endZoneOffsetSeconds", nullable(w.endZoneOffset))
            .put("distanceMeters", nullable(w.distanceMeters)).put("averageSpeedMetersPerSecond", nullable(w.averageSpeedMetersPerSecond))
            .put("heartRateAvgBpm", nullable(w.heartRateAvgBpm)).put("heartRateMaxBpm", nullable(w.heartRateMaxBpm))
            .put("elevationGainedMeters", nullable(w.elevationGainedMeters)).put("activeCaloriesKcal", nullable(w.activeCaloriesKcal)))
    }
    val result = JSONObject().put("format", "BEYOND_HEALTH_CONNECT_WORKOUTS").put("schemaVersion", WORKOUTS_SCHEMA_VERSION)
        .put("producer", JSONObject().put("name", "BEYOND Health Bridge").put("version", version))
        .put("source", GARMIN_PACKAGE).put("exportedAt", exported.toString())
        .put("window", JSONObject().put("startTime", start.toString()).put("endTime", end.toString()))
        .put("workouts", rows).toString()
    require(result.toByteArray(Charsets.UTF_8).size <= MAX_EXPORT_BYTES) { "Export exceeds the file limit." }
    return result
}

/**
 * The app's WorkoutSource: Garmin-origin exercise sessions, and each session's summary from only the records he
 * allowed (asking Health Connect for a metric without its permission would fail the whole read).
 */
class HealthConnectWorkoutSource(
    private val client: androidx.health.connect.client.HealthConnectClient,
    private val granted: Set<String>,
) : WorkoutSource {
    private val garmin = setOf(androidx.health.connect.client.records.metadata.DataOrigin(GARMIN_PACKAGE))
    override suspend fun sessions(start: Instant, end: Instant): List<WorkoutSession> {
        val out = mutableListOf<WorkoutSession>()
        var token: String? = null
        val seen = mutableSetOf<String>()
        do {
            val response = client.readRecords(androidx.health.connect.client.request.ReadRecordsRequest(ExerciseSessionRecord::class,
                timeRangeFilter = androidx.health.connect.client.time.TimeRangeFilter.between(start, end), dataOriginFilter = garmin,
                pageSize = 500, pageToken = token))
            response.records.forEach { r ->
                out.add(WorkoutSession(r.metadata.id, r.metadata.dataOrigin.packageName, r.metadata.lastModifiedTime, r.exerciseType,
                    r.title, r.startTime, r.endTime, r.startZoneOffset?.totalSeconds, r.endZoneOffset?.totalSeconds))
            }
            require(out.size <= MAX_WORKOUTS * 2)
            token = response.pageToken
            if (token != null) require(seen.add(token))
        } while (token != null)
        return out
    }
    override suspend fun summary(start: Instant, end: Instant): WorkoutSummary {
        val metrics = buildSet<androidx.health.connect.client.aggregate.AggregateMetric<*>> {
            if (WorkoutPermissions.DISTANCE in granted) add(androidx.health.connect.client.records.DistanceRecord.DISTANCE_TOTAL)
            if (WorkoutPermissions.SPEED in granted) add(androidx.health.connect.client.records.SpeedRecord.SPEED_AVG)
            if (WorkoutPermissions.HEART_RATE in granted) { add(androidx.health.connect.client.records.HeartRateRecord.BPM_AVG); add(androidx.health.connect.client.records.HeartRateRecord.BPM_MAX) }
            if (WorkoutPermissions.ELEVATION in granted) add(androidx.health.connect.client.records.ElevationGainedRecord.ELEVATION_GAINED_TOTAL)
            if (WorkoutPermissions.ACTIVE_CALORIES in granted) add(androidx.health.connect.client.records.ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
        }
        if (metrics.isEmpty()) return WorkoutSummary()
        val r = client.aggregate(androidx.health.connect.client.request.AggregateRequest(metrics,
            androidx.health.connect.client.time.TimeRangeFilter.between(start, end), garmin))
        return WorkoutSummary(
            distanceMeters = r[androidx.health.connect.client.records.DistanceRecord.DISTANCE_TOTAL]?.inMeters,
            averageSpeedMetersPerSecond = r[androidx.health.connect.client.records.SpeedRecord.SPEED_AVG]?.inMetersPerSecond,
            heartRateAvgBpm = r[androidx.health.connect.client.records.HeartRateRecord.BPM_AVG],
            heartRateMaxBpm = r[androidx.health.connect.client.records.HeartRateRecord.BPM_MAX],
            elevationGainedMeters = r[androidx.health.connect.client.records.ElevationGainedRecord.ELEVATION_GAINED_TOTAL]?.inMeters,
            activeCaloriesKcal = r[androidx.health.connect.client.records.ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories?.let { Math.round(it) },
        )
    }
}

/** The reads this step adds (brief Scope): exercise, distance, speed and elevation; heart rate and active calories exist. */
object WorkoutPermissions {
    val EXERCISE = androidx.health.connect.client.permission.HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    val DISTANCE = androidx.health.connect.client.permission.HealthPermission.getReadPermission(androidx.health.connect.client.records.DistanceRecord::class)
    val SPEED = androidx.health.connect.client.permission.HealthPermission.getReadPermission(androidx.health.connect.client.records.SpeedRecord::class)
    val ELEVATION = androidx.health.connect.client.permission.HealthPermission.getReadPermission(androidx.health.connect.client.records.ElevationGainedRecord::class)
    val HEART_RATE = androidx.health.connect.client.permission.HealthPermission.getReadPermission(androidx.health.connect.client.records.HeartRateRecord::class)
    val ACTIVE_CALORIES = androidx.health.connect.client.permission.HealthPermission.getReadPermission(androidx.health.connect.client.records.ActiveCaloriesBurnedRecord::class)
    /** Asked with ALLOW ACCESS AND READ; all optional: sleep, steps and the rest work when these are declined. */
    val NEW = setOf(EXERCISE, DISTANCE, SPEED, ELEVATION)
}
