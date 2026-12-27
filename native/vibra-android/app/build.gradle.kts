import java.util.Base64

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.hbg.universe"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.hbg.universe"
        manifestPlaceholders["applicationLabel"] = "Universo HBG"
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
        getByName("debug") {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            manifestPlaceholders["applicationLabel"] = "Universo HBG (Prueba)"
        }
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
    testImplementation("junit:junit:4.13.2")
}

val copyWebAssets by tasks.registering(Copy::class) {
    from(rootProject.file("../../artifacts/universo-hbg/dist/public"))
    into(layout.projectDirectory.dir("src/main/assets/web"))
}

tasks.named("preBuild").configure {
    dependsOn(copyWebAssets)
}

/* Generate the native launcher bitmap from the checked-in, text-safe WebP source. */
val generatedLauncherResDir = layout.buildDirectory.dir("generated/res/launcherIcon")
val generateLauncherIcon by tasks.registering {
    val encodedIcon = layout.projectDirectory.file("src/main/launcher/hbg-launcher.webp.base64")
    outputs.dir(generatedLauncherResDir)
    doLast {
        val target = generatedLauncherResDir.get().file("mipmap-nodpi/hbg_launcher.webp").asFile
        target.parentFile.mkdirs()
        target.writeBytes(Base64.getMimeDecoder().decode(encodedIcon.asFile.readText()))
    }
}
android.sourceSets.getByName("main").res.srcDir(generatedLauncherResDir)
tasks.named("preBuild").configure {
    dependsOn(generateLauncherIcon)
}
