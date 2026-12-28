plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "app.beyond.healthbridge"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.beyond.healthbridge"
        minSdk = 28
        targetSdk = 35
        versionCode = 24
        versionName = "0.19.0"
    }
    buildFeatures { buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    // GARMIN-AUTO-001: the 3-hourly background check (Android Jetpack WorkManager).
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    // GRAYSON-WATCH-TEST-001 (Gavin, 2026-12-23: "Yes, accept and add it"): Garmin's Connect IQ Mobile SDK, to hand a rest
    // to the BEYOND Set watch app through the Garmin Connect app. Adds no permission and no service; it brings only a
    // <queries> entry for Garmin Connect.
    implementation("com.garmin.connectiq:ciq-companion-app-sdk:2.2.0@aar")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
