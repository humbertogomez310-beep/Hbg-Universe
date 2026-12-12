package com.hbg.universe

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.media.AudioManager
import android.media.ToneGenerator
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
import java.util.Locale

/**
 * Explicitly enabled, on-device-only wake-word listener.
 * Uses only Android's on-device recognizer. If the preferred offline language
 * is supported but missing, it asks Android to download that model after the
 * user explicitly enables the microphone. Captured audio is never sent remotely.
 */
class VoiceWakeService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var wakeAckTone: ToneGenerator? = null
    private var listening = false
    private var stopping = false
    private var pausedForSpeech = false
    private var taskActive = false
    private var consecutiveErrors = 0
    private var consecutiveNoSpeechTimeouts = 0
    private var consecutiveWatchdogTimeouts = 0
    private var ignoreClientErrorUntilMs = 0L
    private var target: String? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var recognitionLanguage = Locale.getDefault().toLanguageTag()
    private var partialWakeActivated = false
    private var listenRequestedAtMs = 0L
    private var speechStartedAtMs = 0L
    private var restartScheduledAtMs = 0L

    private val restartListening = Runnable {
        val restartedAt = SystemClock.elapsedRealtime()
        Log.d(TAG, "recognizer_restart_fired gap_ms=${if (restartScheduledAtMs > 0L) restartedAt - restartScheduledAtMs else -1L}")
        restartScheduledAtMs = 0L
        startListening()
    }
    private val recognitionWatchdog = Runnable {
        if (stopping || pausedForSpeech || !listening) return@Runnable
        listening = false
        partialWakeActivated = false
        target = null
        handler.removeCallbacks(clearTarget)
        consecutiveWatchdogTimeouts += 1
        sendStatus("recognition-watchdog-recovery-$consecutiveWatchdogTimeouts")
        Log.w(TAG, "recognition_watchdog_timeout attempt=$consecutiveWatchdogTimeouts")
        if (consecutiveWatchdogTimeouts >= VoiceRestartPolicy.MAX_WATCHDOG_RECOVERIES) {
            sendStatus("recognition-failed-watchdog")
            stopSelf()
            return@Runnable
        }
        ignoreClientErrorUntilMs = SystemClock.elapsedRealtime() + 5_000L
        try { recognizer?.cancel() } catch (_: Exception) { }
        scheduleRestart(VoiceRestartPolicy.watchdogRecoveryDelayMs(consecutiveWatchdogTimeouts))
    }
    private val clearTarget = Runnable {
        target = null
        sendStatus("wake-timeout")
    }

    override fun onCreate() {
        super.onCreate()
        wakeAckTone = try {
            ToneGenerator(AudioManager.STREAM_NOTIFICATION, 65)
        } catch (_: Exception) {
            null
        }
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            partialWakeActivated = false
            target = null
            handler.removeCallbacks(clearTarget)
            stopSelf()
            return START_NOT_STICKY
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
            partialWakeActivated = false
            handler.removeCallbacks(restartListening)
            handler.removeCallbacks(recognitionWatchdog)
            try { recognizer?.cancel() } catch (_: Exception) { }
            listening = false
            return START_STICKY
        }
        if (intent?.action == ACTION_RESUME_AFTER_SPEECH) {
            pausedForSpeech = false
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
        taskActive = false
        partialWakeActivated = false
        startForeground(NOTIFICATION_ID, buildNotification())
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
                    handler.removeCallbacks(recognitionWatchdog)
                    handler.postDelayed(recognitionWatchdog, VoiceRestartPolicy.READY_WATCHDOG_MS)
                    partialWakeActivated = false
                    sendStatus(if (target == null) "listening-wake-word" else "listening-command")
                }
                override fun onBeginningOfSpeech() {
                    consecutiveNoSpeechTimeouts = 0
                    speechStartedAtMs = SystemClock.elapsedRealtime()
                    handler.removeCallbacks(recognitionWatchdog)
                    handler.postDelayed(recognitionWatchdog, VoiceRestartPolicy.SPEECH_WATCHDOG_MS)
                    Log.d(TAG, "speech_begin_ms=${if (listenRequestedAtMs > 0L) speechStartedAtMs - listenRequestedAtMs else -1L}")
                }
                override fun onRmsChanged(rmsdB: Float) = Unit
                override fun onBufferReceived(buffer: ByteArray?) = Unit
                override fun onEndOfSpeech() {
                    handler.removeCallbacks(recognitionWatchdog)
                    handler.postDelayed(recognitionWatchdog, VoiceRestartPolicy.FINAL_RESULT_WATCHDOG_MS)
                    val endedAt = SystemClock.elapsedRealtime()
                    Log.d(TAG, "speech_end duration_ms=${if (speechStartedAtMs > 0L) endedAt - speechStartedAtMs else -1L}")
                }
                override fun onError(error: Int) {
                    handler.removeCallbacks(recognitionWatchdog)
                    listening = false
                    partialWakeActivated = false
                    if (error == SpeechRecognizer.ERROR_CLIENT && SystemClock.elapsedRealtime() < ignoreClientErrorUntilMs) {
                        Log.d(TAG, "recognition_client_error_ignored_after_watchdog")
                        return
                    }
                    if (pausedForSpeech || stopping) {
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
                            // Android reports this when the requested language is
                            // supported but its offline model is not ready yet.
                            requestOnDeviceModelDownload(recognitionLanguage)
                        }
                        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> {
                            sendStatus("offline-language-unavailable")
                            stopSelf()
                        }
                        SpeechRecognizer.ERROR_NO_MATCH ->
                            scheduleRestart(VoiceRestartPolicy.NO_SPEECH_RESTART_DELAY_MS)
                        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> {
                            consecutiveNoSpeechTimeouts += 1
                            scheduleRestart(VoiceRestartPolicy.noSpeechRestartDelayMs(consecutiveNoSpeechTimeouts))
                        }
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
                    handler.removeCallbacks(recognitionWatchdog)
                    listening = false
                    consecutiveWatchdogTimeouts = 0
                    ignoreClientErrorUntilMs = 0L
                    if (pausedForSpeech || stopping) {
                        Log.d(TAG, "recognition_result_ignored_while_paused")
                        return
                    }
                    val finalAt = SystemClock.elapsedRealtime()
                    Log.d(TAG, "recognition_final total_ms=${if (listenRequestedAtMs > 0L) finalAt - listenRequestedAtMs else -1L} after_speech_end_ms=${if (speechStartedAtMs > 0L) finalAt - speechStartedAtMs else -1L}")
                    listenRequestedAtMs = 0L
                    speechStartedAtMs = 0L
                    consecutiveErrors = 0
                    consecutiveNoSpeechTimeouts = 0
                    val candidates = results
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        .orEmpty()
                        .mapNotNull { raw ->
                            val trimmed = raw.trim()
                            if (trimmed.isBlank()) null
                            else VoiceTranscriptCandidate(trimmed, VoiceTextNormalizer.normalize(trimmed))
                        }

                    // Always execute only the final transcript. Partial speech often
                    // contains an incomplete verb ("pon", "repro...") and dispatching
                    // it early caused valid full commands to be discarded as UNKNOWN.
                    val selectedCandidate = if (target != null) {
                        candidates.firstOrNull { hasWakeCommandNormalized(it.normalized) }
                            ?: candidates.firstOrNull {
                                !hasWakePrefixNormalized(it.normalized) &&
                                    (!isCancelPhrase(it.normalized) || VoiceCommandPolicy.isCancellationAllowed(it.normalized, taskActive))
                            }
                            // A final wake-only transcript is authoritative even
                            // when Android did not deliver partial results.
                            ?: candidates.firstOrNull { hasWakePrefixNormalized(it.normalized) }
                    } else {
                        candidates.firstOrNull {
                            hasWakePrefixNormalized(it.normalized) ||
                                isShutdownPhrase(it.normalized) ||
                                VoiceCommandPolicy.isCancellationAllowed(it.normalized, taskActive)
                        }
                    }?.let { it }
                    val transcript = selectedCandidate?.raw
                    val normalizedTranscript = selectedCandidate?.normalized
                    val completedWakeOnly = partialWakeActivated && normalizedTranscript != null &&
                        hasWakePrefixNormalized(normalizedTranscript) && !hasWakeCommandNormalized(normalizedTranscript)
                    if (partialWakeActivated && transcript == null) {
                        // A partial wake may tentatively arm a target, but an empty
                        // final result cannot authorize carrying that target forward.
                        target = null
                        handler.removeCallbacks(clearTarget)
                    }
                    if (completedWakeOnly) {
                        // Acknowledge only after the final result confirms the
                        // user said the wake phrase alone. This avoids speaking
                        // over a command that follows the wake phrase in one utterance.
                        sendStatus("wake-ack-${target ?: "hbg"}")
                    } else {
                        transcript?.let { processTranscript(it, normalizedTranscript ?: VoiceTextNormalizer.normalize(it)) }
                    }
                    partialWakeActivated = false
                    scheduleRestart()
                }
                override fun onPartialResults(partialResults: Bundle?) {
                    if (pausedForSpeech || stopping) return
                    val candidate = partialResults
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        .orEmpty()
                        .asSequence()
                        .map { it.trim() to VoiceTextNormalizer.normalize(it.trim()) }
                        .firstOrNull { it.first.isNotBlank() && hasWakePrefixNormalized(it.second) }
                        ?: return

                    if (!partialWakeActivated) {
                        // Partial results may arm the wake target, but never execute
                        // the command: the recognizer may still be transcribing the
                        // verb or object. The complete final result is authoritative.
                        partialWakeActivated = true
                        detectWakePhrase(candidate.second, dispatchCommand = false)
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

                        // Spanish is the command language of the current HBG
                        // voice experience. Never silently switch a Spanish device
                        // to an unrelated English/French model and pretend it is ready.
                        val primaryDeviceLanguage = deviceLocaleTags.firstOrNull()
                            ?.let { Locale.forLanguageTag(it).language }
                        if (primaryDeviceLanguage.equals("es", ignoreCase = true)) {
                            // Some Android speech providers return an empty supported-language
                            // list until a model is requested. Do not mistake that incomplete
                            // inventory for device incompatibility: ask the on-device provider
                            // to prepare the primary Spanish locale and let it accept/reject.
                            val spanishLocale = deviceLocaleTags.firstOrNull {
                                Locale.forLanguageTag(it).language.equals("es", ignoreCase = true)
                            } ?: "es"
                            val downloadLocale = SpeechLocaleSelector.selectModelDownloadLanguage(
                                listOf(spanishLocale),
                                support.supportedOnDeviceLanguages.orEmpty(),
                            ) ?: spanishLocale
                            requestOnDeviceModelDownload(downloadLocale)
                            return
                        }
                        val fallback = SpeechLocaleSelector.selectInstalledLanguage(deviceLocaleTags, installed)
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
                        // Some providers cannot enumerate model support. The
                        // explicit microphone action still permits Android to
                        // request the device-language model through its own UI.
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
                // API 33 exposes the request but not download progress callbacks.
                // The user can retry after Android completes its scheduled download.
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
                    ArrayList(resources.getStringArray(R.array.hbg_voice_biasing_strings).toList()),
                )
            }
            putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
        }

    private fun startListening() {
        if (stopping || pausedForSpeech || recognizer == null || listening) return
        try {
            listenRequestedAtMs = SystemClock.elapsedRealtime()
            speechStartedAtMs = 0L
            handler.removeCallbacks(recognitionWatchdog)
            handler.postDelayed(recognitionWatchdog, VoiceRestartPolicy.STARTUP_WATCHDOG_MS)
            Log.d(TAG, "recognizer_start language=$recognitionLanguage")
            recognizer?.startListening(buildRecognitionIntent())
            listening = true
        } catch (_: Exception) {
            handler.removeCallbacks(recognitionWatchdog)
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

    private fun processTranscript(
        transcript: String,
        normalized: String = VoiceTextNormalizer.normalize(transcript),
    ) {
        // Cancellation is a global interrupt: it remains available even after
        // the conversational wake target expires, but only for explicit phrases.
        if (VoiceCommandPolicy.isCancellationAllowed(normalized, taskActive)) {
            sendCommand("HBG $normalized")
            return
        }
        // In hands-free wake mode, allow a direct shutdown phrase without
        // requiring the user to say the wake word again.
        if (isShutdownPhrase(normalized)) {
            // Clear the conversational target before returning to wake-only standby.
            target = null
            handler.removeCallbacks(clearTarget)
            sendCommand("HBG $normalized")
            return
        }
        // A fresh explicit wake phrase takes precedence over the previous
        // conversational target and can switch directly between HBG apps.
        if (hasWakePrefixNormalized(normalized)) {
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

    private fun hasWakePrefixNormalized(normalized: String): Boolean =
        VoiceWakeModuleRegistry.match(normalized) != null

    private fun hasWakeCommandNormalized(normalized: String): Boolean =
        VoiceWakeModuleRegistry.match(normalized)?.remainder?.isNotBlank() == true

    private fun isShutdownPhrase(value: String): Boolean =
        Regex("^(?:apagate|apagame|apaga el asistente|apaga hbg|desactiva (?:el )?(?:asistente|microfono|manos libres|escucha)|deten (?:el )?(?:asistente|microfono|manos libres|escucha)|deja de escuchar(?:me)?|para de escuchar|ya no escuches|no escuches mas|desconectate|duerme|callate|silencio|termina la sesion|finaliza la sesion)(?: por favor)?$")
            .matches(value)

    private fun isCancelPhrase(value: String): Boolean =
        VoiceCommandPolicy.isCancellationPhrase(value)

    private fun detectWakePhrase(normalized: String, dispatchCommand: Boolean) {
        val match = VoiceWakeModuleRegistry.match(normalized) ?: return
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

    private data class VoiceTranscriptCandidate(val raw: String, val normalized: String)

    private fun scheduleRestart(delayMs: Long = VoiceRestartPolicy.NORMAL_RESTART_DELAY_MS) {
        if (stopping || pausedForSpeech) return
        if (target != null) {
            handler.removeCallbacks(clearTarget)
            handler.postDelayed(clearTarget, CONVERSATION_IDLE_TIMEOUT_MS)
        }
        handler.removeCallbacks(restartListening)
        handler.removeCallbacks(recognitionWatchdog)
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
        if (status.startsWith("wake-ack-")) {
            try { wakeAckTone?.startTone(ToneGenerator.TONE_PROP_ACK, 110) } catch (_: Exception) { }
        }
        sendBroadcast(Intent(ACTION_STATUS).setPackage(packageName).putExtra(EXTRA_STATUS, status))
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT < 26) return
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Manos Libres HBG", NotificationManager.IMPORTANCE_LOW)
                .apply { description = "Indica cuándo la activación por voz local está habilitada." },
        )
    }

    private fun buildNotification(): Notification {
        val stopIntent = Intent(this, VoiceWakeService::class.java).setAction(ACTION_STOP)
        val stopPendingIntent = PendingIntent.getService(
            this, 0, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("Manos Libres HBG activo")
            .setContentText("Escucha local «${VoiceWakeModuleRegistry.notificationPhrases()}».")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(android.R.drawable.ic_media_pause, "Detener", stopPendingIntent)
            .build()
    }

    override fun onDestroy() {
        stopping = true
        partialWakeActivated = false
        target = null
        handler.removeCallbacksAndMessages(null)
        try { recognizer?.cancel() } catch (_: Exception) { }
        try { recognizer?.destroy() } catch (_: Exception) { }
        recognizer = null
        listening = false
        try { wakeAckTone?.release() } catch (_: Exception) { }
        wakeAckTone = null
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) { }
        wakeLock = null
        sendStatus("stopped")
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_START = "com.hbg.universe.voice.START"
        const val ACTION_STOP = "com.hbg.universe.voice.STOP"
        const val ACTION_PAUSE_FOR_SPEECH = "com.hbg.universe.voice.PAUSE_FOR_SPEECH"
        const val ACTION_RESUME_AFTER_SPEECH = "com.hbg.universe.voice.RESUME_AFTER_SPEECH"
        const val ACTION_TASK_ACTIVE = "com.hbg.universe.voice.TASK_ACTIVE"
        const val ACTION_TASK_IDLE = "com.hbg.universe.voice.TASK_IDLE"
        const val ACTION_COMMAND = "com.hbg.universe.voice.COMMAND"
        const val ACTION_STATUS = "com.hbg.universe.voice.STATUS"
        const val EXTRA_TEXT = "transcript"
        const val EXTRA_STATUS = "status"
        private const val TAG = "HBGVoiceWake"
        private const val CHANNEL_ID = "hbg_hands_free"
        private const val NOTIFICATION_ID = 8102
        private const val COMMAND_WINDOW_MS = 12_000L
        private const val CONVERSATION_IDLE_TIMEOUT_MS = 30_000L

        // This answers whether Android exposes the on-device recognition API,
        // not whether the current provider has a model installed. The provider
        // and language model are checked after the user explicitly starts HBG.
        fun isOnDeviceRecognitionAvailable(context: Context): Boolean =
            Build.VERSION.SDK_INT >= 31
    }
}
