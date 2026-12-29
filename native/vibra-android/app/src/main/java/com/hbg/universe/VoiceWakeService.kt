package com.hbg.universe

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import android.speech.ModelDownloadListener
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.app.NotificationCompat
import java.text.Normalizer
import java.util.Locale

/**
 * Explicitly enabled, on-device-only wake-word listener.
 * Uses the offline language model already installed on this device, selecting
 * the best match for the device locale and falling back to another installed
 * on-device language when necessary. It never requests a model download.
 */
class VoiceWakeService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var listening = false
    private var stopping = false
    private var pausedForSpeech = false
    private var userPaused = false
    private val voicePreferences by lazy { getSharedPreferences("hbg_voice_wake", Context.MODE_PRIVATE) }
    private var taskActive = false
    private var consecutiveErrors = 0
    private var target: String? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var recognitionLanguage = Locale.getDefault().toLanguageTag()
    private var partialWakeActivated = false
    private var partialCommandAnnounced = false
    private var listenRequestedAtMs = 0L
    private var speechStartedAtMs = 0L
    private var restartScheduledAtMs = 0L

    private val restartListening = Runnable {
        val restartedAt = SystemClock.elapsedRealtime()
        Log.d(TAG, "recognizer_restart_fired gap_ms=${if (restartScheduledAtMs > 0L) restartedAt - restartScheduledAtMs else -1L}")
        restartScheduledAtMs = 0L
        startListening()
    }
    private val clearTarget = Runnable {
        target = null
        sendStatus("wake-timeout")
    }

    override fun onCreate() {
        super.onCreate()
        userPaused = voicePreferences.getBoolean(KEY_USER_PAUSED, false)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            voicePreferences.edit().putBoolean(KEY_USER_PAUSED, false).apply()
            userPaused = false
            stopSelf()
            return START_NOT_STICKY
        }
        if (intent?.action == ACTION_USER_PAUSE) {
            userPaused = true
            voicePreferences.edit().putBoolean(KEY_USER_PAUSED, true).apply()
            handler.removeCallbacks(restartListening)
            try { recognizer?.cancel() } catch (_: Exception) { }
            listening = false
            releaseScreenOffWakeLock()
            sendStatus("user-paused")
            updateNotification()
            return START_STICKY
        }
        if (intent?.action == ACTION_USER_RESUME) {
            userPaused = false
            voicePreferences.edit().putBoolean(KEY_USER_PAUSED, false).apply()
            startForeground(NOTIFICATION_ID, buildNotification())
            if (pausedForSpeech) releaseScreenOffWakeLock() else acquireScreenOffWakeLock()
            sendStatus(if (pausedForSpeech) "temporarily-paused" else "user-resumed")
            updateNotification()
            if (!pausedForSpeech) {
                if (recognizer == null) initializeRecognizer() else scheduleRestart()
            }
            return START_STICKY
        }
        if (intent?.action == ACTION_TASK_ACTIVE) {
            taskActive = true
            return START_STICKY
        }
        if (intent?.action == ACTION_TASK_IDLE) {
            taskActive = false
            return START_STICKY
        }
        if (intent?.action == ACTION_PAUSE_FOR_SPEECH) {
            pausedForSpeech = true
            handler.removeCallbacks(restartListening)
            try { recognizer?.cancel() } catch (_: Exception) { }
            listening = false
            sendStatus(if (userPaused) "user-paused" else "temporarily-paused")
            updateNotification()
            return START_STICKY
        }
        if (intent?.action == ACTION_RESUME_AFTER_SPEECH) {
            pausedForSpeech = false
            if (userPaused) {
                updateNotification()
                return START_STICKY
            }
            if (recognizer == null) {
                stopping = false
                startForeground(NOTIFICATION_ID, buildNotification())
                acquireScreenOffWakeLock()
                if (isOnDeviceRecognitionAvailable(this)) initializeRecognizer()
                else {
                    sendStatus("offline-recognition-unavailable")
                    stopSelf()
                }
            } else {
                scheduleRestart()
            }
            return START_STICKY
        }
        stopping = false
        if (intent?.action == ACTION_START) {
            userPaused = false
            voicePreferences.edit().putBoolean(KEY_USER_PAUSED, false).apply()
        }
        taskActive = false
        startForeground(NOTIFICATION_ID, buildNotification())
        if (userPaused) {
            releaseScreenOffWakeLock()
            sendStatus("user-paused")
            updateNotification()
            return START_STICKY
        }
        acquireScreenOffWakeLock()
        if (!isOnDeviceRecognitionAvailable(this)) {
            sendStatus("offline-recognition-unavailable")
            stopSelf()
            return START_NOT_STICKY
        }
        if (!listening) initializeRecognizer()
        return START_STICKY
    }

    private fun acquireScreenOffWakeLock() {
        try {
            val manager = getSystemService(Context.POWER_SERVICE) as PowerManager
            if (wakeLock?.isHeld != true) {
                wakeLock = manager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "UniversoHBG:VoiceWake").apply {
                    setReferenceCounted(false)
                    acquire()
                }
            }
        } catch (_: Exception) {
            sendStatus("wake-lock-unavailable")
        }
    }

    private fun releaseScreenOffWakeLock() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) { }
        wakeLock = null
    }

    private fun initializeRecognizer() {
        try {
            recognizer = if (Build.VERSION.SDK_INT >= 31) {
                SpeechRecognizer.createOnDeviceSpeechRecognizer(this)
            } else {
                null
            }
            if (recognizer == null) {
                sendStatus("offline-recognition-unavailable")
                stopSelf()
                return
            }
            recognizer?.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    listening = true
                    val readyAt = SystemClock.elapsedRealtime()
                    Log.d(TAG, "recognizer_ready startup_ms=${if (listenRequestedAtMs > 0L) readyAt - listenRequestedAtMs else -1L}")
                    consecutiveErrors = 0
                    partialWakeActivated = false
                    partialCommandAnnounced = false
                    sendStatus(if (target == null) "listening-wake-word" else "listening-command")
                    updateNotification()
                }
                override fun onBeginningOfSpeech() {
                    speechStartedAtMs = SystemClock.elapsedRealtime()
                    Log.d(TAG, "speech_begin_ms=${if (listenRequestedAtMs > 0L) speechStartedAtMs - listenRequestedAtMs else -1L}")
                }
                override fun onRmsChanged(rmsdB: Float) = Unit
                override fun onBufferReceived(buffer: ByteArray?) = Unit
                override fun onEndOfSpeech() {
                    listening = false
                    val endedAt = SystemClock.elapsedRealtime()
                    Log.d(TAG, "speech_end duration_ms=${if (speechStartedAtMs > 0L) endedAt - speechStartedAtMs else -1L}")
                }
                override fun onError(error: Int) {
                    listening = false
                    partialWakeActivated = false
                    if (pausedForSpeech || userPaused || stopping) {
                        Log.d(TAG, "recognition_cancelled_for_speech_or_shutdown code=$error")
                        return
                    }
                    Log.w(TAG, "recognition_error code=$error consecutive=${consecutiveErrors + 1}")
                    when (error) {
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> {
                            sendStatus("microphone-permission-denied")
                            stopSelf()
                        }
                        SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> {
                            requestOnDeviceModelDownload(recognitionLanguage)
                        }
                        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> {
                            sendStatus("offline-language-unavailable")
                            stopSelf()
                        }
                        SpeechRecognizer.ERROR_NO_MATCH,
                        SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                            scheduleRestart(VoiceRestartPolicy.NO_SPEECH_RESTART_DELAY_MS)
                        else -> {
                            val reason = when (error) {
                                SpeechRecognizer.ERROR_AUDIO -> "audio"
                                SpeechRecognizer.ERROR_CLIENT -> "client"
                                SpeechRecognizer.ERROR_NETWORK -> "network"
                                SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "network-timeout"
                                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "recognizer-busy"
                                SpeechRecognizer.ERROR_SERVER -> "server"
                                else -> "android-$error"
                            }
                            sendStatus("recognition-error-$reason")
                            consecutiveErrors += 1
                            if (consecutiveErrors >= VoiceRestartPolicy.MAX_CONSECUTIVE_ERRORS) {
                                sendStatus("recognition-failed-$reason")
                                stopSelf()
                            } else {
                                val busy = error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY
                                scheduleRestart(VoiceRestartPolicy.errorDelayMs(consecutiveErrors, busy))
                            }
                        }
                    }
                }
                override fun onResults(results: Bundle?) {
                    listening = false
                    if (pausedForSpeech || stopping) {
                        Log.d(TAG, "recognition_result_ignored_while_paused")
                        return
                    }
                    val finalAt = SystemClock.elapsedRealtime()
                    Log.d(TAG, "recognition_final total_ms=${if (listenRequestedAtMs > 0L) finalAt - listenRequestedAtMs else -1L} after_speech_end_ms=${if (speechStartedAtMs > 0L) finalAt - speechStartedAtMs else -1L}")
                    listenRequestedAtMs = 0L
                    speechStartedAtMs = 0L
                    consecutiveErrors = 0
                    val candidates = results
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        .orEmpty()
                        .map { it.trim() }
                        .filter { it.isNotBlank() }

                    // Always execute only the final transcript. Partial speech often
                    // contains an incomplete verb ("pon", "repro...") and dispatching
                    // it early caused valid full commands to be discarded as UNKNOWN.
                    val transcript = if (target != null) {
                        candidates.firstOrNull { hasWakeCommand(it) }
                            ?: candidates.firstOrNull {
                                !hasWakePrefix(it) && (!isCancelPhrase(normalize(it)) || VoiceCommandPolicy.isCancellationAllowed(normalize(it), taskActive))
                            }
                            // A final wake-only transcript is authoritative even
                            // when Android did not deliver partial results.
                            ?: candidates.firstOrNull { hasWakePrefix(it) }
                    } else {
                        candidates.firstOrNull {
                            hasWakePrefix(it) ||
                                isShutdownPhrase(normalize(it)) ||
                                VoiceCommandPolicy.isCancellationAllowed(normalize(it), taskActive)
                        }
                    }
                    val completedWakeOnly = partialWakeActivated && transcript != null &&
                        hasWakePrefix(transcript) && !hasWakeCommand(transcript)
                    if (completedWakeOnly) {
                        // Acknowledge only after the final result confirms the
                        // user said the wake phrase alone. This avoids speaking
                        // over a command that follows the wake phrase in one utterance.
                        sendStatus("wake-ack-${target ?: "hbg"}")
                    } else {
                        transcript?.let { processTranscript(it) }
                    }
                    partialWakeActivated = false
                    partialCommandAnnounced = false
                    scheduleRestart()
                }
                override fun onPartialResults(partialResults: Bundle?) {
                    if (pausedForSpeech || userPaused || stopping) return
                    val candidates = partialResults
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        .orEmpty()
                        .map { it.trim() }
                        .filter { it.isNotBlank() }
                    val wakeCandidate = candidates.firstOrNull { hasWakePrefix(it) }
                    if (wakeCandidate != null) {
                        if (!partialWakeActivated) {
                            // Partial results may arm a target, but never execute a command.
                            partialWakeActivated = true
                            detectWakePhrase(wakeCandidate, dispatchCommand = false)
                        }
                        return
                    }
                    // Once a target has been explicitly woken, attenuate music only
                    // after the user actually starts saying the next command.
                    if (target != null && candidates.isNotEmpty() && !partialCommandAnnounced) {
                        partialCommandAnnounced = true
                        sendStatus("wake-command-heard")
                    }
                }
                override fun onEvent(eventType: Int, params: Bundle?) = Unit
            })
            if (Build.VERSION.SDK_INT >= 33) checkInstalledOnDeviceModel() else startListening()
        } catch (_: Exception) {
            sendStatus("offline-recognition-unavailable")
            stopSelf()
        }
    }

    @android.annotation.TargetApi(33)
    private fun checkInstalledOnDeviceModel() {
        val speechRecognizer = recognizer ?: return
        try {
            speechRecognizer.checkRecognitionSupport(
                buildRecognitionIntent(),
                mainExecutor,
                object : RecognitionSupportCallback {
                    override fun onSupportResult(support: RecognitionSupport) {
                        val deviceLocaleTags = android.os.LocaleList.getDefault()
                            .toLanguageTags().split(",").filter { it.isNotBlank() }
                            .ifEmpty { listOf(Locale.getDefault().toLanguageTag()) }
                        val installed = support.installedOnDeviceLanguages.orEmpty()
                            .map { it.replace('_', '-') }
                            .filter { it.isNotBlank() }

                        val preferredInstalled = SpeechLocaleSelector.selectPreferredLanguage(deviceLocaleTags, installed)
                        if (preferredInstalled != null) {
                            recognitionLanguage = preferredInstalled
                            sendStatus("offline-language-ready-$recognitionLanguage")
                            startListening()
                            return
                        }

                        val pending = SpeechLocaleSelector.selectPreferredLanguage(
                            deviceLocaleTags,
                            support.pendingOnDeviceLanguages.orEmpty(),
                        )
                        if (pending != null) {
                            recognitionLanguage = pending
                            sendStatus("offline-language-download-scheduled-$recognitionLanguage")
                            stopSelf()
                            return
                        }

                        val supported = SpeechLocaleSelector.selectPreferredLanguage(
                            deviceLocaleTags,
                            support.supportedOnDeviceLanguages.orEmpty(),
                        )
                        if (supported != null) {
                            requestOnDeviceModelDownload(supported)
                            return
                        }

                        // HBG voice commands are Spanish-first. Never pretend an
                        // unrelated installed model can correctly understand Spanish.
                        val primaryDeviceLanguage = deviceLocaleTags.firstOrNull()
                            ?.let { Locale.forLanguageTag(it).language }
                        val fallback = if (primaryDeviceLanguage.equals("es", ignoreCase = true)) {
                            null
                        } else {
                            SpeechLocaleSelector.selectInstalledLanguage(deviceLocaleTags, installed)
                        }
                        if (fallback != null) {
                            recognitionLanguage = fallback
                            sendStatus("offline-language-ready-$recognitionLanguage")
                            startListening()
                        } else {
                            sendStatus("offline-language-unavailable")
                            stopSelf()
                        }
                    }

                    override fun onError(error: Int) {
                        // If the provider cannot enumerate model support, request
                        // the device locale only after the user explicitly enabled voice.
                        val preferredLocale = android.os.LocaleList.getDefault()
                            .toLanguageTags().split(",").firstOrNull { it.isNotBlank() }
                            ?: Locale.getDefault().toLanguageTag()
                        requestOnDeviceModelDownload(preferredLocale)
                    }
                },
            )
        } catch (_: Exception) {
            requestOnDeviceModelDownload(Locale.getDefault().toLanguageTag())
        }
    }

    @android.annotation.TargetApi(33)
    private fun requestOnDeviceModelDownload(languageTag: String) {
        val speechRecognizer = recognizer ?: return
        recognitionLanguage = SpeechLocaleSelector.normalizeLanguageTag(languageTag)
            ?: Locale.getDefault().toLanguageTag()
        val requestIntent = buildRecognitionIntent()
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                sendStatus("offline-language-download-requested-$recognitionLanguage")
                speechRecognizer.triggerModelDownload(
                    requestIntent,
                    mainExecutor,
                    object : ModelDownloadListener {
                        override fun onProgress(progress: Int) {
                            sendStatus("offline-language-download-progress-$progress")
                        }

                        override fun onSuccess() {
                            if (stopping || pausedForSpeech) return
                            sendStatus("offline-language-ready-$recognitionLanguage")
                            startListening()
                        }

                        override fun onScheduled() {
                            sendStatus("offline-language-download-scheduled-$recognitionLanguage")
                            stopSelf()
                        }

                        override fun onError(error: Int) {
                            sendStatus("offline-language-download-failed-$error")
                            stopSelf()
                        }
                    },
                )
            } else {
                // Android 13 can schedule the model but does not expose progress callbacks.
                speechRecognizer.triggerModelDownload(requestIntent)
                sendStatus("offline-language-download-scheduled-$recognitionLanguage")
                stopSelf()
            }
        } catch (_: Exception) {
            sendStatus("offline-language-download-failed")
            stopSelf()
        }
    }

    private fun buildRecognitionIntent(): Intent =
        Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, recognitionLanguage)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, recognitionLanguage)
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
            // Android 13+ can bias the offline recognizer toward the actual
            // HBG/VIBRA vocabulary without sending audio to a network service.
            if (Build.VERSION.SDK_INT >= 33) {
                putStringArrayListExtra(
                    RecognizerIntent.EXTRA_BIASING_STRINGS,
                    arrayListOf(
                        "Hola HBG", "Hey HBG", "Ok HBG", "Oye HBG", "Hola VIBRA", "Hey VIBRA", "Ok VIBRA", "Oye VIBRA", "Hola INSTINTO", "Hey INSTINTO", "Ok INSTINTO", "Oye INSTINTO", "Auto DJ", "modo fiesta",
                        "sube el volumen", "baja el volumen", "ajusta el volumen",
                        "pausa", "reanuda", "siguiente canción", "canción anterior",
                        "playlist", "lista de reproducción", "música para bailar",
                        "música para cantar", "música de antes", "música viejita",
                        "más bailable", "más para cantar", "más suave", "más energía",
                        "salsa", "bachata", "merengue", "cumbia", "reggaetón",
                        "rock", "pop", "karaoke", "INSTINTO", "VIBRA", "HBG",
                    ),
                )
            }
            putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
        }

    private fun startListening() {
        if (stopping || pausedForSpeech || userPaused || recognizer == null || listening) return
        try {
            listenRequestedAtMs = SystemClock.elapsedRealtime()
            speechStartedAtMs = 0L
            Log.d(TAG, "recognizer_start language=$recognitionLanguage")
            recognizer?.startListening(buildRecognitionIntent())
            listening = true
        } catch (_: Exception) {
            listening = false
            consecutiveErrors += 1
            if (consecutiveErrors >= VoiceRestartPolicy.MAX_CONSECUTIVE_ERRORS) {
                sendStatus("recognition-failed-start")
                stopSelf()
            } else {
                scheduleRestart(VoiceRestartPolicy.errorDelayMs(consecutiveErrors))
            }
        }
    }

    private fun processTranscript(transcript: String) {
        val normalized = normalize(transcript)
        // Cancellation is a global interrupt: it remains available even after
        // the conversational wake target expires, but only for explicit phrases.
        if (VoiceCommandPolicy.isCancellationAllowed(normalized, taskActive)) {
            sendCommand("Oye HBG $normalized")
            return
        }
        // In hands-free wake mode, allow a direct shutdown phrase without
        // requiring the user to say the wake word again.
        if (isShutdownPhrase(normalized)) {
            // Clear the conversational target before returning to wake-only standby.
            target = null
            handler.removeCallbacks(clearTarget)
            sendCommand("Oye HBG $normalized")
            return
        }
        // A fresh explicit wake phrase takes precedence over the previous
        // conversational target and can switch directly between HBG apps.
        if (hasWakePrefix(normalized)) {
            detectWakePhrase(normalized, dispatchCommand = true)
            return
        }
        val currentTarget = target
        val currentModule = currentTarget?.let(VoiceWakeModuleRegistry::findById)
        if (currentModule != null) {
            handler.removeCallbacks(clearTarget)
            sendCommand("Oye ${currentModule.commandPrefix} $normalized")
            // Keep the selected public app as conversational context until idle timeout.
            handler.postDelayed(clearTarget, CONVERSATION_IDLE_TIMEOUT_MS)
            return
        }
        detectWakePhrase(normalized, dispatchCommand = true)
    }

    private fun hasWakePrefix(value: String): Boolean =
        VoiceWakeModuleRegistry.match(normalize(value)) != null

    private fun hasWakeCommand(value: String): Boolean =
        VoiceWakeModuleRegistry.match(normalize(value))?.remainder?.isNotBlank() == true

    private fun isShutdownPhrase(value: String): Boolean =
        Regex("^(?:apagate|apagame|apaga el asistente|apaga hbg|entra en espera|ponte en espera|(?:desactiva|deten|apaga) (?:(?:el|la) )?(?:asistente|microfono|manos libres|escucha)|deja de escuchar(?:me)?|para de escuchar|ya no escuches|no escuches mas|desconectate|duerme|callate|silencio|termina la sesion|finaliza la sesion)(?: por favor)?$")
            .matches(value)

    private fun isCancelPhrase(value: String): Boolean =
        VoiceCommandPolicy.isCancellationPhrase(value)

    private fun detectWakePhrase(value: String, dispatchCommand: Boolean) {
        val match = VoiceWakeModuleRegistry.match(normalize(value)) ?: return
        val selectedTarget = match.module.id
        val remainder = match.remainder
        if (remainder.isNotEmpty() && dispatchCommand) {
            sendCommand("Oye ${match.module.commandPrefix} $remainder")
            target = null
            return
        }
        target = selectedTarget
        handler.removeCallbacks(clearTarget)
        handler.postDelayed(clearTarget, COMMAND_WINDOW_MS)
        sendStatus("wake-$selectedTarget")
        // A wake-only utterance is acknowledged immediately; a combined
        // wake phrase and command remains a single uninterrupted request.
        if (dispatchCommand) sendStatus("wake-ack-$selectedTarget")
    }

    private fun normalize(value: String): String =
        Normalizer.normalize(value.lowercase(Locale.ROOT), Normalizer.Form.NFD)
            .replace(Regex("\\p{M}+"), "")
            .replace(Regex("[^\\p{L}\\p{N}\\s]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
            .replace(Regex("\\bhache\\s+(?:be|ve)\\s+ge\\b"), "hbg")
            .replace(Regex("\\bh\\s+[bv]\\s+g\\b"), "hbg")
            .replace(Regex("\\bhvg\\b"), "hbg")

    private fun scheduleRestart(delayMs: Long = VoiceRestartPolicy.NORMAL_RESTART_DELAY_MS) {
        if (stopping || pausedForSpeech) return
        if (target != null) {
            handler.removeCallbacks(clearTarget)
            handler.postDelayed(clearTarget, CONVERSATION_IDLE_TIMEOUT_MS)
        }
        handler.removeCallbacks(restartListening)
        restartScheduledAtMs = SystemClock.elapsedRealtime()
        Log.d(TAG, "recognizer_restart_scheduled delay_ms=$delayMs target=${target ?: "none"}")
        handler.postDelayed(restartListening, delayMs)
    }

    private fun sendCommand(text: String) {
        Log.d(TAG, "voice_command_dispatched")
        sendBroadcast(Intent(ACTION_COMMAND).setPackage(packageName).putExtra(EXTRA_TEXT, text))
        sendStatus("command-received")
    }

    private fun sendStatus(status: String) {
        sendBroadcast(Intent(ACTION_STATUS).setPackage(packageName).putExtra(EXTRA_STATUS, status))
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT < 26) return
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Manos Libres HBG", NotificationManager.IMPORTANCE_LOW)
                .apply {
                    description = "Indica cuándo la activación por voz local está habilitada."
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                },
        )
    }

    private fun buildNotification(): Notification {
        val toggleAction = if (userPaused) ACTION_USER_RESUME else ACTION_USER_PAUSE
        val toggleTitle = if (userPaused) "Reanudar escucha" else "Pausar escucha"
        val toggleIcon = if (userPaused) android.R.drawable.ic_media_play else android.R.drawable.ic_media_pause
        val toggleIntent = Intent(this, VoiceWakeService::class.java).setAction(toggleAction)
        val togglePendingIntent = PendingIntent.getService(
            this, 1, toggleIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val stopIntent = Intent(this, VoiceWakeService::class.java).setAction(ACTION_STOP)
        val stopPendingIntent = PendingIntent.getService(
            this, 2, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val temporarilyPaused = pausedForSpeech && !userPaused
        val content = when {
            userPaused -> "Escucha pausada. Puedes reanudarla desde esta notificación."
            temporarilyPaused -> "La palabra de activación está pausada mientras HBG responde o VIBRA analiza el ambiente."
            else -> "Escucha local «${VoiceWakeModuleRegistry.notificationPhrases()}»."
        }
        val title = when {
            userPaused -> "Manos Libres HBG en pausa"
            temporarilyPaused -> "Manos Libres HBG temporalmente pausado"
            else -> "Manos Libres HBG activo"
        }
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(title)
            .setContentText(content)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(toggleIcon, toggleTitle, togglePendingIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Desactivar", stopPendingIntent)
            .build()
    }

    private fun updateNotification() {
        try {
            getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, buildNotification())
        } catch (_: Exception) {
            Log.w(TAG, "voice_notification_update_failed")
        }
    }

    override fun onDestroy() {
        stopping = true
        handler.removeCallbacksAndMessages(null)
        try { recognizer?.cancel() } catch (_: Exception) { }
        try { recognizer?.destroy() } catch (_: Exception) { }
        recognizer = null
        listening = false
        releaseScreenOffWakeLock()
        sendStatus("stopped")
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_START = "com.hbg.universe.voice.START"
        const val ACTION_STOP = "com.hbg.universe.voice.STOP"
        const val ACTION_USER_PAUSE = "com.hbg.universe.voice.USER_PAUSE"
        const val ACTION_USER_RESUME = "com.hbg.universe.voice.USER_RESUME"
        const val ACTION_PAUSE_FOR_SPEECH = "com.hbg.universe.voice.PAUSE_FOR_SPEECH"
        const val ACTION_RESUME_AFTER_SPEECH = "com.hbg.universe.voice.RESUME_AFTER_SPEECH"
        const val ACTION_TASK_ACTIVE = "com.hbg.universe.voice.TASK_ACTIVE"
        const val ACTION_TASK_IDLE = "com.hbg.universe.voice.TASK_IDLE"
        const val ACTION_COMMAND = "com.hbg.universe.voice.COMMAND"
        const val ACTION_STATUS = "com.hbg.universe.voice.STATUS"
        const val EXTRA_TEXT = "transcript"
        const val EXTRA_STATUS = "status"
        private const val TAG = "HBGVoiceWake"
        private const val CHANNEL_ID = "hbg_hands_free_controls_v2"
        private const val KEY_USER_PAUSED = "user_paused"
        private const val NOTIFICATION_ID = 8102
        private const val COMMAND_WINDOW_MS = 12_000L
        private const val CONVERSATION_IDLE_TIMEOUT_MS = 30_000L

        fun isOnDeviceRecognitionAvailable(context: Context): Boolean =
            Build.VERSION.SDK_INT >= 31 &&
                SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
    }
}
