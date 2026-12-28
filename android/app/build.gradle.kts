import java.util.Properties

plugins { id("com.android.application") }

// Kept outside the repo; see docs/reference/android-build.md.
val signing = File(System.getProperty("user.home"), ".config/have-been/signing.properties")

android {
    namespace = "io.github.xdgfx.everywhereiglow"
    compileSdk = 36
    defaultConfig {
        applicationId = "io.github.xdgfx.everywhereiglow"
        minSdk = 33
        targetSdk = 36
        versionCode = 12
        versionName = "0.8.0"
    }
    sourceSets["main"].assets.directories.add("../../dist/android")
    if (signing.exists()) {
        val keys = Properties().apply { signing.inputStream().use { load(it) } }
        signingConfigs.create("release") {
            storeFile = signing.resolveSibling(keys.getProperty("storeFile"))
            storePassword = keys.getProperty("storePassword")
            keyAlias = keys.getProperty("keyAlias")
            keyPassword = keys.getProperty("storePassword")
        }
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
        release { signingConfig = signingConfigs.findByName("release") }
    }
}
