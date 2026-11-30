plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.hbg.universe"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.hbg.universe"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "1.0.1"
    }

    val releaseStoreFile = providers.environmentVariable("HBG_ANDROID_KEYSTORE_PATH").orNull
    val releaseStorePassword = providers.environmentVariable("HBG_ANDROID_STORE_PASSWORD").orNull
    val releaseKeyAlias = providers.environmentVariable("HBG_ANDROID_KEY_ALIAS").orNull
    val releaseKeyPassword = providers.environmentVariable("HBG_ANDROID_KEY_PASSWORD").orNull
    val releaseSigningReady = !releaseStoreFile.isNullOrBlank() &&
        !releaseStorePassword.isNullOrBlank() &&
        !releaseKeyAlias.isNullOrBlank() &&
        !releaseKeyPassword.isNullOrBlank()

    signingConfigs {
        if (releaseSigningReady) {
            create("hbgRelease") {
                storeFile = file(releaseStoreFile!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            if (releaseSigningReady) {
                signingConfig = signingConfigs.getByName("hbgRelease")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
}

val copyWebAssets by tasks.registering(Copy::class) {
    from(rootProject.file("../../artifacts/universo-hbg/dist/public"))
    into(layout.projectDirectory.dir("src/main/assets/web"))
}

tasks.named("preBuild").configure {
    dependsOn(copyWebAssets)
}
