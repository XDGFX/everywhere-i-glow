import java.util.Properties

plugins { id("com.android.application") }

// Kept outside the repo; see docs/reference/android-build.md.
val signing = File(System.getProperty("user.home"), ".config/have-been/signing.properties")

android {
    namespace = "io.github.xdgfx.havebeen"
    compileSdk = 36
    defaultConfig {
        applicationId = "io.github.xdgfx.havebeen"
        minSdk = 33
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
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
    buildFeatures { buildConfig = true; resValues = true }
    buildTypes {
        debug {
            applicationIdSuffix = ".prototype"
            resValue("string", "app_label", "Lights prototype")
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
        release {
            resValue("string", "app_label", "Have Been")
            signingConfig = signingConfigs.findByName("release") }
    }
}
