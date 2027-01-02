package com.hbg.universe

import android.Manifest
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.BroadcastReceiver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.provider.MediaStore
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import android.webkit.PermissionRequest
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private var textToSpeech: TextToSpeech? = null
    @Volatile private var deviceTtsReady = false
    @Volatile private var ttsLanguageTag: String? = null
    @Volatile private var ttsOffline: Boolean? = null
    @Volatile private var voiceWakeRequested = false
    @Volatile private var voiceWakeUserPaused = false
    @Volatile private var voiceWakeServiceMicPaused = false
    @Volatile private var voiceCommandOnceActive = false
    @Volatile private var voiceCommandTaskActive = false
    private val voiceWakePauseReasons = mutableSetOf<String>()
    @Volatile private var lastVoiceCommandAtMs = 0L
    @Volatile private var ttsStartedAtMs = 0L
    private val backInvokedCallback = OnBackInvokedCallback { handleBackNavigation() }
    private val audioPermissionRequest = 4101
    private val microphonePermissionRequest = 4102
    private val ambientMicrophonePermissionRequest = 4103
    private var pendingAmbientPermissionRequest: PermissionRequest? = null

    // Voice interaction asks other apps to duck, never to pause. Universo's own
    // playback is attenuated separately by the shared audio manager.
    private val voiceAudioFocusManager by lazy {
        getSystemService(Context.AUDIO_SERVICE) as AudioManager
    }
    private val voiceAudioFocusRequest by lazy {
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build(),
            )
            .setOnAudioFocusChangeListener({ change ->
                if (change == AudioManager.AUDIOFOCUS_LOSS ||
                    change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT
                ) {
                    Log.d("HBGVoiceAudioFocus", "transient_voice_focus_lost")
                }
            }, Handler(Looper.getMainLooper()))
            .setAcceptsDelayedFocusGain(false)
            .build()
    }
    private val voiceAudioFocusLease by lazy {
        VoiceAudioFocusLease(
            requestFocus = {
                val granted = voiceAudioFocusManager.requestAudioFocus(voiceAudioFocusRequest) ==
                    AudioManager.AUDIOFOCUS_REQUEST_GRANTED
                if (!granted) Log.d("HBGVoiceAudioFocus", "transient_voice_focus_denied")
                granted
            },
            abandonFocus = {
                voiceAudioFocusManager.abandonAudioFocusRequest(voiceAudioFocusRequest)
            },
        )
    }

    private fun beginVoiceAudioFocus(): Boolean = voiceAudioFocusLease.acquire()

    private fun endVoiceAudioFocus() = voiceAudioFocusLease.release()

    private val voiceReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                VoiceWakeService.ACTION_COMMAND -> {
                    val text = intent.getStringExtra(VoiceWakeService.EXTRA_TEXT) ?: return
                    voiceCommandTaskActive = true
                    lastVoiceCommandAtMs = SystemClock.elapsedRealtime()
                    Log.d("HBGVoiceTiming", "command_received")
                    dispatchEvent("hbg:voice-command", JSONObject().put("text", text))
                }
                VoiceWakeService.ACTION_STATUS -> {
                    val status = intent.getStringExtra(VoiceWakeService.EXTRA_STATUS) ?: "unknown"
                    if (!voiceCommandOnceActive && (status == "user-paused" || status == "temporarily-paused" || status == "user-resumed" || status == "listening-wake-word" || status == "listening-command")) voiceWakeRequested = true
                    if (status == "user-paused" || status == "temporarily-paused") voiceWakeServiceMicPaused = true
                    if (status == "user-paused") voiceWakeUserPaused = true
                    if (status == "user-resumed" || status == "listening-wake-word" || status == "listening-command") voiceWakeUserPaused = false
                    if (status == "user-resumed" || status == "listening-wake-word" || status == "listening-command") voiceWakeServiceMicPaused = false
                    if (status == "command-once-complete") {
                        voiceCommandOnceActive = false
                        if (!voiceWakeRequested && !voiceCommandTaskActive) setVoicePlaybackEnabled(false)
                    }
                    if (status == "stopped" || status == "offline-recognition-unavailable" ||
                        status == "offline-language-unavailable" || status.startsWith("offline-language-download-scheduled-") ||
                        status.startsWith("offline-language-download-failed") || status.startsWith("recognition-failed") ||
                        status == "microphone-permission-denied" || status == "start-failed") {
                        voiceWakeRequested = false
                        voiceCommandOnceActive = false
                        voiceWakeUserPaused = false
                        voiceWakeServiceMicPaused = false
                        synchronized(voiceWakePauseReasons) { voiceWakePauseReasons.remove("speech") }
                        if (!voiceCommandTaskActive) setVoicePlaybackEnabled(false)
                    }
                    dispatchEvent("hbg:voice-status", JSONObject().put("status", status))
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Hardware volume keys must adjust media playback, not ringtone volume.
        setVolumeControlStream(AudioManager.STREAM_MUSIC)
        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    runOnUiThread { handleWebViewMicrophonePermission(request) }
                }

                override fun onPermissionRequestCanceled(request: PermissionRequest) {
                    if (pendingAmbientPermissionRequest === request) {
                        pendingAmbientPermissionRequest = null
                    }
                }
            }
            webViewClient = LocalOnlyWebViewClient()
            addJavascriptInterface(NativeBridge(), "HBGAndroidBridge")
        }
        // Android 15 enforces edge-to-edge for targetSdk 35. Apply system-bar and
        // display-cutout insets to the WebView so HBG content never sits under
        // the camera cutout/status bar or the gesture/three-button navigation bar.
        androidx.core.view.WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = android.graphics.Color.rgb(2, 8, 23)
        window.navigationBarColor = android.graphics.Color.rgb(2, 8, 23)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
        setContentView(webView)
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, windowInsets ->
            val safeInsets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(safeInsets.left, safeInsets.top, safeInsets.right, safeInsets.bottom)
            windowInsets
        }
        ViewCompat.requestApplyInsets(webView)
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                backInvokedCallback,
            )
        }
        initializeDeviceTextToSpeech()

        val filter = IntentFilter().apply {
            addAction(VoiceWakeService.ACTION_COMMAND)
            addAction(VoiceWakeService.ACTION_STATUS)
        }
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(voiceReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(voiceReceiver, filter)
        }

        webView.loadUrl("https://appassets.androidplatform.net/index.html")
    }

    override fun onDestroy() {
        try { unregisterReceiver(voiceReceiver) } catch (_: IllegalArgumentException) { }
        // Do not leave microphone capture running after the application activity is closed.
        pendingAmbientPermissionRequest?.deny()
        pendingAmbientPermissionRequest = null
        voiceWakeRequested = false
        voiceWakeUserPaused = false
        voiceWakeServiceMicPaused = false
        voiceCommandOnceActive = false
        voiceCommandTaskActive = false
        synchronized(voiceWakePauseReasons) { voiceWakePauseReasons.clear() }
        voiceAudioFocusLease.releaseAll()
        setVoicePlaybackEnabled(false)
        stopService(Intent(this, VoiceWakeService::class.java))
        if (::webView.isInitialized) webView.destroy()
        textToSpeech?.stop()
        textToSpeech?.shutdown()
        textToSpeech = null
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.unregisterOnBackInvokedCallback(backInvokedCallback)
        }
        super.onDestroy()
    }

    private fun handleBackNavigation() {
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            finish()
        }
    }

    @Deprecated("Use OnBackInvokedCallback on Android 13 and newer")
    override fun onBackPressed() {
        if (Build.VERSION.SDK_INT < 33) handleBackNavigation()
        else super.onBackPressed()
    }

    private fun initializeDeviceTextToSpeech() {
        textToSpeech = TextToSpeech(this) { status ->
            if (status != TextToSpeech.SUCCESS) {
                deviceTtsReady = false
                ttsLanguageTag = null
                ttsOffline = null
                dispatchEvent("hbg:tts-status", JSONObject().put("available", false))
                return@TextToSpeech
            }
            val engine = textToSpeech ?: return@TextToSpeech
            val deviceLocales = android.os.LocaleList.getDefault().let { locales ->
                (0 until locales.size()).map { locales[it] }
            }.ifEmpty { listOf(Locale.getDefault()) }
            val deviceLocale = deviceLocales.first()
            val availableVoices = engine.voices?.toList().orEmpty()
            // Prefer higher-quality voices, then lower-latency voices, while
            // preserving the existing offline-first and device-language policy.
            val qualityOrderedVoices = availableVoices.sortedWith(
                compareByDescending<android.speech.tts.Voice> { it.quality }.thenBy { it.latency },
            )
            // Speech stays on-device: if no offline voice is installed, spoken
            // responses are unavailable instead of falling back to a network TTS.
            val selectedVoice = SpeechLocaleSelector.selectOfflineVoice(
                qualityOrderedVoices,
                deviceLocales,
                { !it.isNetworkConnectionRequired },
            ) { it.locale }
            selectedVoice?.let {
                Log.d("HBGVoiceTTS", "voice_selected locale=${it.locale.toLanguageTag()} quality=${it.quality} latency=${it.latency} offline=${!it.isNetworkConnectionRequired}")
            }

            if (selectedVoice == null) {
                deviceTtsReady = false
                ttsLanguageTag = null
                ttsOffline = false
                dispatchEvent(
                    "hbg:tts-status",
                    JSONObject().put("available", false).put("offline", false),
                )
                return@TextToSpeech
            }

            if (selectedVoice != null) {
                engine.voice = selectedVoice
                deviceTtsReady = true
                ttsLanguageTag = selectedVoice.locale.toLanguageTag()
                ttsOffline = !selectedVoice.isNetworkConnectionRequired
                dispatchEvent(
                    "hbg:tts-status",
                    JSONObject()
                        .put("available", true)
                        .put("language", ttsLanguageTag)
                        .put("offline", ttsOffline),
                )
            } else {
                val languageStatus = engine.setLanguage(deviceLocale)
                deviceTtsReady = languageStatus != TextToSpeech.LANG_MISSING_DATA &&
                    languageStatus != TextToSpeech.LANG_NOT_SUPPORTED
                ttsLanguageTag = deviceLocale.toLanguageTag()
                ttsOffline = engine.voice?.let { !it.isNetworkConnectionRequired }
                dispatchEvent(
                    "hbg:tts-status",
                    JSONObject()
                        .put("available", deviceTtsReady)
                        .put("language", ttsLanguageTag)
                        .put("offline", ttsOffline),
                )
                if (!deviceTtsReady) return@TextToSpeech
            }
            engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    ttsStartedAtMs = SystemClock.elapsedRealtime()
                    Log.d("HBGVoiceTiming", "tts_started")
                }
                override fun onDone(utteranceId: String?) {
                    val finishedAt = SystemClock.elapsedRealtime()
                    Log.d("HBGVoiceTiming", "tts_completed duration_ms=${if (ttsStartedAtMs > 0L) finishedAt - ttsStartedAtMs else -1L}")
                    ttsStartedAtMs = 0L
                    resumeVoiceWakeAfterSpeech()
                    dispatchEvent("hbg:tts-complete", JSONObject())
                }
                override fun onStop(utteranceId: String?, interrupted: Boolean) {
                    Log.d("HBGVoiceTiming", "tts_stopped interrupted=$interrupted")
                    ttsStartedAtMs = 0L
                    resumeVoiceWakeAfterSpeech()
                    dispatchEvent("hbg:tts-complete", JSONObject().put("interrupted", interrupted))
                }
                @Deprecated("Deprecated in API 21")
                override fun onError(utteranceId: String?) {
                    resumeVoiceWakeAfterSpeech()
                    dispatchEvent("hbg:tts-complete", JSONObject())
                }
                override fun onError(utteranceId: String?, errorCode: Int) {
                    resumeVoiceWakeAfterSpeech()
                    dispatchEvent("hbg:tts-complete", JSONObject())
                }
            })
        }
    }

    private fun audioPermission(): String =
        if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_AUDIO
        else Manifest.permission.READ_EXTERNAL_STORAGE

    private fun hasAudioPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, audioPermission()) == PackageManager.PERMISSION_GRANTED

    private fun hasMicrophonePermission(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    private fun requestAudioPermission() {
        if (hasAudioPermission()) {
            dispatchEvent("hbg:audio-permission", JSONObject().put("granted", true))
            return
        }
        runOnUiThread {
            AlertDialog.Builder(this)
                .setTitle("Acceso a tu música")
                .setMessage("VIBRA necesita permiso para descubrir los archivos de audio del dispositivo y organizarlos localmente con Auto DJ. Tus archivos originales no se moverán ni se subirán a servidores.")
                .setNegativeButton("Ahora no") { _, _ ->
                    dispatchEvent("hbg:audio-permission", JSONObject().put("granted", false))
                }
                .setPositiveButton("Continuar") { _, _ ->
                    ActivityCompat.requestPermissions(this, arrayOf(audioPermission()), audioPermissionRequest)
                }
                .show()
        }
    }

    private fun handleWebViewMicrophonePermission(request: PermissionRequest) {
        val requestedResources = request.resources.toSet()
        val allowedOrigin = request.origin.scheme == "https" &&
            request.origin.host == "appassets.androidplatform.net"
        val allowedResources = requestedResources.size == 1 &&
            requestedResources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
        if (!allowedOrigin || !allowedResources) {
            request.deny()
            return
        }
        if (hasMicrophonePermission()) {
            request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
            return
        }

        pendingAmbientPermissionRequest?.deny()
        pendingAmbientPermissionRequest = request
        AlertDialog.Builder(this)
            .setTitle("Análisis ambiental de DJ VIBRA")
            .setMessage("Permite el micrófono para medir localmente la intensidad sonora durante Modo Fiesta. No se graba ni se envía audio. Puedes detener la medición desde la cabina DJ.")
            .setNegativeButton("Ahora no") { _, _ ->
                if (pendingAmbientPermissionRequest === request) {
                    pendingAmbientPermissionRequest = null
                    request.deny()
                }
            }
            .setPositiveButton("Permitir") { _, _ ->
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.RECORD_AUDIO),
                    ambientMicrophonePermissionRequest,
                )
            }
            .setOnCancelListener {
                if (pendingAmbientPermissionRequest === request) {
                    pendingAmbientPermissionRequest = null
                    request.deny()
                }
            }
            .show()
    }

    private fun requestMicrophonePermission() {
        if (hasMicrophonePermission()) {
            if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) {
                runOnUiThread {
                    AlertDialog.Builder(this)
                        .setTitle("Controles de Manos Libres")
                        .setMessage("Permite las notificaciones para ver el estado de escucha y pausar, reanudar o desactivar HBG CORE desde la pantalla bloqueada. Si prefieres no permitirlas, Manos Libres podrá funcionar dentro de la aplicación, pero no tendrás esos controles en la pantalla bloqueada.")
                        .setNegativeButton("Continuar sin notificaciones") { _, _ -> startVoiceWakeService() }
                        .setPositiveButton("Permitir controles") { _, _ ->
                            ActivityCompat.requestPermissions(
                                this,
                                arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                                microphonePermissionRequest,
                            )
                        }
                        .show()
                }
            } else {
                startVoiceWakeService()
            }
            return
        }
        runOnUiThread {
            AlertDialog.Builder(this)
                .setTitle("Manos Libres")
                .setMessage("Permite el micrófono para que el asistente local detecte «Hola», «Hey» u «Ok» antes de HBG, VIBRA o INSTINTO. La escucha se muestra mediante una notificación y puedes detenerla cuando quieras.")
                .setNegativeButton("Cancelar") { _, _ ->
                    dispatchEvent("hbg:voice-status", JSONObject().put("status", "permission-denied"))
                }
                .setPositiveButton("Permitir") { _, _ ->
                    val requested = mutableListOf(Manifest.permission.RECORD_AUDIO)
                    if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        requested.add(Manifest.permission.POST_NOTIFICATIONS)
                    }
                    ActivityCompat.requestPermissions(this, requested.toTypedArray(), microphonePermissionRequest)
                }
                .show()
        }
    }

    @Deprecated("Deprecated in Android API 33; retained for runtime permission compatibility")
    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray,
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        when (requestCode) {
            audioPermissionRequest -> {
                val granted = hasAudioPermission()
                dispatchEvent("hbg:audio-permission", JSONObject().put("granted", granted))
            }
            microphonePermissionRequest -> {
                if (hasMicrophonePermission()) startVoiceWakeService()
                else dispatchEvent("hbg:voice-status", JSONObject().put("status", "microphone-permission-denied"))
            }
            ambientMicrophonePermissionRequest -> {
                val request = pendingAmbientPermissionRequest
                pendingAmbientPermissionRequest = null
                if (hasMicrophonePermission() && request != null) {
                    request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    dispatchEvent("hbg:ambient-mic-permission", JSONObject().put("granted", true))
                } else {
                    request?.deny()
                    dispatchEvent("hbg:ambient-mic-permission", JSONObject().put("granted", false))
                }
            }
        }
    }

    private fun startVoiceWakeService(): Boolean {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            dispatchEvent("hbg:voice-status", JSONObject().put("status", "notification-permission-denied"))
        }
        if (Build.VERSION.SDK_INT < 31 || !VoiceWakeService.isOnDeviceRecognitionAvailable(this)) {
            dispatchEvent("hbg:voice-status", JSONObject().put("status", "offline-recognition-unavailable"))
            return false
        }
        return try {
            val intent = Intent(this, VoiceWakeService::class.java).setAction(VoiceWakeService.ACTION_START)
            voiceWakeUserPaused = false
            voiceWakeServiceMicPaused = false
            voiceWakeRequested = true
            setVoicePlaybackEnabled(true)
            ContextCompat.startForegroundService(this, intent)
            val hasPendingPause = synchronized(voiceWakePauseReasons) { voiceWakePauseReasons.isNotEmpty() }
            if (hasPendingPause) {
                startService(Intent(this, VoiceWakeService::class.java).setAction(VoiceWakeService.ACTION_PAUSE_FOR_SPEECH))
            }
            true
        } catch (_: Exception) {
            voiceWakeRequested = false
            voiceWakeUserPaused = false
            voiceWakeServiceMicPaused = false
            synchronized(voiceWakePauseReasons) { voiceWakePauseReasons.remove("speech") }
            setVoicePlaybackEnabled(false)
            dispatchEvent("hbg:voice-status", JSONObject().put("status", "start-failed"))
            false
        }
    }

    private fun acquireVoiceWakePause(reason: String): Boolean {
        if (!voiceWakeRequested) return false
        val shouldPause = synchronized(voiceWakePauseReasons) {
            val wasEmpty = voiceWakePauseReasons.isEmpty()
            voiceWakePauseReasons.add(reason)
            wasEmpty
        }
        if (shouldPause) {
            if (!voiceWakeRequested) {
                synchronized(voiceWakePauseReasons) { voiceWakePauseReasons.remove(reason) }
                return false
            }
            try {
                startService(Intent(this, VoiceWakeService::class.java).setAction(VoiceWakeService.ACTION_PAUSE_FOR_SPEECH))
            } catch (_: Exception) {
                synchronized(voiceWakePauseReasons) { voiceWakePauseReasons.remove(reason) }
                return false
            }
        }
        return true
    }

    private fun releaseVoiceWakePause(reason: String) {
        val shouldResume = synchronized(voiceWakePauseReasons) {
            val removed = voiceWakePauseReasons.remove(reason)
            removed && voiceWakePauseReasons.isEmpty()
        }
        if (shouldResume && voiceWakeRequested) {
            try {
                startService(Intent(this, VoiceWakeService::class.java).setAction(VoiceWakeService.ACTION_RESUME_AFTER_SPEECH))
            } catch (_: Exception) { }
        }
    }

    private fun pauseVoiceWakeForSpeech() {
        acquireVoiceWakePause("speech")
    }

    private fun resumeVoiceWakeAfterSpeech() {
        releaseVoiceWakePause("speech")
    }

    private fun pauseVoiceWakeForAmbient(): Boolean =
        acquireVoiceWakePause("party-ambient")

    private fun resumeVoiceWakeAfterAmbient() {
        releaseVoiceWakePause("party-ambient")
    }

    /** Allow voice-triggered music only during an explicitly enabled hands-free session. */
    private fun setVoicePlaybackEnabled(enabled: Boolean) {
        if (!::webView.isInitialized) return
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.settings.mediaPlaybackRequiresUserGesture = !enabled
            }
        }
    }

    private fun listAudioFiles(): String {
        if (!hasAudioPermission()) return "[]"
        val rows = JSONArray()
        val projection = arrayOf(
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.DISPLAY_NAME,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.ALBUM,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.MIME_TYPE,
        )
        val sortOrder = "${MediaStore.Audio.Media.TITLE} COLLATE NOCASE ASC"
        val collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val cursor: Cursor? = contentResolver.query(collection, projection, null, null, sortOrder)
        cursor?.use {
            val idColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
            val nameColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME)
            val titleColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
            val artistColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
            val albumColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
            val durationColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
            val sizeColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.SIZE)
            val mimeColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.MIME_TYPE)
            while (it.moveToNext()) {
                val id = it.getLong(idColumn)
                val contentUri = ContentUris.withAppendedId(collection, id)
                val displayName = it.getString(nameColumn) ?: "audio-$id"
                val item = JSONObject()
                    .put("id", id.toString())
                    .put("displayName", displayName)
                    .put("title", it.getString(titleColumn) ?: displayName)
                    .put("artist", it.getString(artistColumn) ?: "")
                    .put("album", it.getString(albumColumn) ?: "")
                    .put("durationMs", it.getLong(durationColumn))
                    .put("size", it.getLong(sizeColumn))
                    .put("mimeType", it.getString(mimeColumn) ?: contentResolver.getType(contentUri) ?: "application/octet-stream")
                    .put("url", "https://appassets.androidplatform.net/audio/$id")
                rows.put(item)
            }
        }
        return rows.toString()
    }

    private fun dispatchEvent(name: String, detail: JSONObject) {
        if (!::webView.isInitialized) return
        val safeName = JSONObject.quote(name)
        val safeDetail = detail.toString()
        webView.post {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent($safeName,{detail:$safeDetail}));",
                null,
            )
        }
    }

    private inner class NativeBridge {
        @JavascriptInterface fun hasAudioPermission(): Boolean = this@MainActivity.hasAudioPermission()
        @JavascriptInterface fun requestAudioPermission() = this@MainActivity.requestAudioPermission()
        @JavascriptInterface fun listAudioFiles(): String = this@MainActivity.listAudioFiles()
        @JavascriptInterface fun isVoiceWakeAvailable(): Boolean =
            Build.VERSION.SDK_INT >= 31 && VoiceWakeService.isOnDeviceRecognitionAvailable(this@MainActivity)
        @JavascriptInterface fun openAppNotificationSettings() {
            runOnUiThread {
                try {
                    val intent = if (Build.VERSION.SDK_INT >= 26) {
                        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                    } else {
                        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                    try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
                    catch (_: Exception) { dispatchEvent("hbg:voice-status", JSONObject().put("status", "notification-settings-unavailable")) }
                }
            }
        }
        @JavascriptInterface fun openVoiceInputSettings() {
            runOnUiThread {
                try {
                    startActivity(Intent(Settings.ACTION_VOICE_INPUT_SETTINGS))
                } catch (_: Exception) {
                    try {
                        startActivity(Intent(Settings.ACTION_SETTINGS))
                    } catch (_: Exception) {
                        dispatchEvent("hbg:voice-status", JSONObject().put("status", "voice-settings-unavailable"))
                    }
                }
            }
        }
        @JavascriptInterface fun getTtsStatus(): String = JSONObject()
            .put("available", deviceTtsReady)
            .put("language", ttsLanguageTag ?: JSONObject.NULL)
            .put("offline", ttsOffline ?: JSONObject.NULL)
            .toString()
        @JavascriptInterface fun isVoiceWakeRequested(): Boolean = voiceWakeRequested
        @JavascriptInterface fun isVoiceWakeUserPaused(): Boolean = voiceWakeUserPaused
        @JavascriptInterface fun isVoiceWakeTemporarilyPaused(): Boolean = voiceWakeServiceMicPaused
        @JavascriptInterface fun pauseVoiceWakeByUser(): Boolean {
            if (!voiceWakeRequested) return false
            return try {
                startService(Intent(this@MainActivity, VoiceWakeService::class.java).setAction(VoiceWakeService.ACTION_USER_PAUSE))
                true
            } catch (_: Exception) { false }
        }
        @JavascriptInterface fun resumeVoiceWakeByUser(): Boolean {
            if (!voiceWakeRequested) return false
            return try {
                startService(Intent(this@MainActivity, VoiceWakeService::class.java).setAction(VoiceWakeService.ACTION_USER_RESUME))
                true
            } catch (_: Exception) { false }
        }
        @JavascriptInterface fun cancelVoiceCommandOnce(): Boolean {
            if (!voiceCommandOnceActive) return false
            voiceCommandOnceActive = false
            return try {
                startService(Intent(this@MainActivity, VoiceWakeService::class.java).setAction(VoiceWakeService.ACTION_CANCEL_COMMAND_ONCE))
                true
            } catch (_: Exception) { false }
        }
        @JavascriptInterface fun startVoiceCommandOnce(): Boolean {
            if (!hasMicrophonePermission()) {
                requestMicrophonePermission()
                return false
            }
            if (Build.VERSION.SDK_INT < 31 || !VoiceWakeService.isOnDeviceRecognitionAvailable(this@MainActivity)) {
                dispatchEvent("hbg:voice-status", JSONObject().put("status", "offline-recognition-unavailable"))
                return false
            }
            return try {
                voiceCommandOnceActive = true
                setVoicePlaybackEnabled(true)
                val intent = Intent(this@MainActivity, VoiceWakeService::class.java)
                    .setAction(VoiceWakeService.ACTION_COMMAND_ONCE)
                    .putExtra(VoiceWakeService.EXTRA_RETURN_TO_WAKE, voiceWakeRequested)
                ContextCompat.startForegroundService(this@MainActivity, intent)
                true
            } catch (_: Exception) {
                voiceCommandOnceActive = false
                setVoicePlaybackEnabled(false)
                dispatchEvent("hbg:voice-status", JSONObject().put("status", "start-failed"))
                false
            }
        }
        @JavascriptInterface fun startVoiceWake(): Boolean {
            if (!hasMicrophonePermission()) {
                requestMicrophonePermission()
                return false
            }
            return startVoiceWakeService()
        }
        @JavascriptInterface fun stopVoiceWake() {
            voiceWakeRequested = false
            voiceWakeUserPaused = false
            voiceWakeServiceMicPaused = false
            synchronized(voiceWakePauseReasons) { voiceWakePauseReasons.remove("speech") }
            setVoicePlaybackEnabled(false)
            stopService(Intent(this@MainActivity, VoiceWakeService::class.java))
        }
        @JavascriptInterface fun pauseVoiceWake() = pauseVoiceWakeForSpeech()
        @JavascriptInterface fun resumeVoiceWake() = resumeVoiceWakeAfterSpeech()
        @JavascriptInterface fun pauseVoiceWakeForAmbient(): Boolean = this@MainActivity.pauseVoiceWakeForAmbient()
        @JavascriptInterface fun resumeVoiceWakeAfterAmbient() = this@MainActivity.resumeVoiceWakeAfterAmbient()
        @JavascriptInterface fun beginVoiceAudioFocus(): Boolean = this@MainActivity.beginVoiceAudioFocus()
        @JavascriptInterface fun endVoiceAudioFocus() = this@MainActivity.endVoiceAudioFocus()
        @JavascriptInterface fun setVoiceTaskActive(active: Boolean) {
            voiceCommandTaskActive = active
            if (voiceWakeRequested) {
                val action = if (active) VoiceWakeService.ACTION_TASK_ACTIVE else VoiceWakeService.ACTION_TASK_IDLE
                try {
                    startService(Intent(this@MainActivity, VoiceWakeService::class.java).setAction(action))
                } catch (_: Exception) { }
            } else if (active) {
                // A one-shot capture is an explicit user action. Keep WebView
                // playback enabled until its accepted command and response finish.
                setVoicePlaybackEnabled(true)
            } else if (!voiceCommandOnceActive) {
                setVoicePlaybackEnabled(false)
            }
        }
        @JavascriptInterface fun speak(text: String): Boolean {
            val engine = textToSpeech ?: return false
            if (!deviceTtsReady || text.isBlank()) return false
            pauseVoiceWakeForSpeech()
            Log.d("HBGVoiceTiming", "tts_requested after_command_ms=${if (lastVoiceCommandAtMs > 0L) SystemClock.elapsedRealtime() - lastVoiceCommandAtMs else -1L}")
            val id = "hbg-${System.nanoTime()}"
            val accepted = engine.speak(text.take(500), TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS
            if (!accepted) resumeVoiceWakeAfterSpeech()
            return accepted
        }
        @JavascriptInterface fun stopSpeaking() {
            textToSpeech?.stop()
        }
    }

    private inner class LocalOnlyWebViewClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
            val url = request?.url ?: return true
            return url.host != "appassets.androidplatform.net"
        }

        override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
            val uri = request?.url ?: return null
            if (uri.host != "appassets.androidplatform.net") return blockedResponse()
            val path = uri.path ?: "/index.html"
            return try {
                if (path.startsWith("/audio/")) {
                    val id = path.removePrefix("/audio/").toLongOrNull() ?: return blockedResponse()
                    val contentUri: Uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id)
                    val stream = contentResolver.openInputStream(contentUri) ?: return blockedResponse()
                    WebResourceResponse(contentResolver.getType(contentUri) ?: "application/octet-stream", null, stream)
                } else {
                    val assetPath = path.removePrefix("/").ifBlank { "index.html" }
                    val mime = when {
                        assetPath.endsWith(".js") -> "text/javascript"
                        assetPath.endsWith(".css") -> "text/css"
                        assetPath.endsWith(".html") -> "text/html"
                        assetPath.endsWith(".json") || assetPath.endsWith(".webmanifest") -> "application/json"
                        assetPath.endsWith(".svg") -> "image/svg+xml"
                        assetPath.endsWith(".png") -> "image/png"
                        assetPath.endsWith(".jpg") || assetPath.endsWith(".jpeg") -> "image/jpeg"
                        assetPath.endsWith(".webp") -> "image/webp"
                        assetPath.endsWith(".woff2") -> "font/woff2"
                        else -> "application/octet-stream"
                    }
                    WebResourceResponse(mime, "UTF-8", assets.open("web/$assetPath"))
                }
            } catch (_: Exception) {
                blockedResponse()
            }
        }

        private fun blockedResponse() = WebResourceResponse(
            "text/plain",
            "UTF-8",
            404,
            "Not Found",
            emptyMap(),
            ByteArray(0).inputStream(),
        )
    }

    companion object {
        const val AUDIO_PERMISSION_REQUEST = 4101
        const val MICROPHONE_PERMISSION_REQUEST = 4102
    }
}
