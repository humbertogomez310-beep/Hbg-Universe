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
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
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
