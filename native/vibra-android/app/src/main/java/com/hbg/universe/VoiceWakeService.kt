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
 * It fails closed when Android has no offline speech model; it never falls
 * back to a cloud speech endpoint.
 */
class VoiceWakeService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var listening = false
    private var stopping = false
    private var pausedForSpeech = false
    private var consecutiveErrors = 0
    private var target: String? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var recognitionLanguage = "es-MX"
    private var modelDownloadChecks = 0
    private val checkModelDownload = Runnable { checkSpanishOfflineModel() }
    private val preferredSpanishLocales = listOf("es-MX", "es-419", "es-US", "es-ES", "es")

    private val restartListening = Runnable { startListening() }
    private val clearTarget = Runnable {
        target = null
        sendStatus("wake-timeout")
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (intent?.action == ACTION_PAUSE_FOR_SPEECH) {
            pausedForSpeech = true
            handler.removeCallbacks(restartListening)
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
                    consecutiveErrors = 0
                    sendStatus(if (target == null) "listening-wake-word" else "listening-command")
                }
                override fun onBeginningOfSpeech() = Unit
                override fun onRmsChanged(rmsdB: Float) = Unit
                override fun onBufferReceived(buffer: ByteArray?) = Unit
                override fun onEndOfSpeech() { listening = false }
                override fun onError(error: Int) {
                    listening = false
                    when (error) {
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> {
                            sendStatus("microphone-permission-denied")
                            stopSelf()
                        }
                        SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE,
                        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> {
                            sendStatus("offline-language-unavailable")
                            stopSelf()
                        }
                        SpeechRecognizer.ERROR_NO_MATCH,
                        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> scheduleRestart()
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
                            if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
                                sendStatus("recognition-failed-$reason")
                                stopSelf()
                            } else {
                                scheduleRestart()
                            }
                        }
                    }
                }
                override fun onResults(results: Bundle?) {
                    listening = false
                    consecutiveErrors = 0
                    val transcript = results
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        .orEmpty()
                    if (transcript.isNotBlank()) processTranscript(transcript)
                    scheduleRestart()
                }
                override fun onPartialResults(partialResults: Bundle?) = Unit
                override fun onEvent(eventType: Int, params: Bundle?) = Unit
            })
            if (Build.VERSION.SDK_INT >= 33) checkSpanishOfflineModel() else startListening()
        } catch (_: Exception) {
            sendStatus("offline-recognition-unavailable")
            stopSelf()
        }
    }

    @android.annotation.TargetApi(33)
    private fun checkSpanishOfflineModel() {
        val speechRecognizer = recognizer ?: return
        try {
            speechRecognizer.checkRecognitionSupport(
                buildRecognitionIntent(),
                mainExecutor,
                object : RecognitionSupportCallback {
                    override fun onSupportResult(support: RecognitionSupport) {
                        val installed = support.installedOnDeviceLanguages.orEmpty()
                            .map { it.replace('_', '-').lowercase(Locale.ROOT) }
                        val installedSpanish = preferredSpanishLocales.firstOrNull { preferred ->
                            installed.any { available -> available == preferred.lowercase(Locale.ROOT) }
                        } ?: installed.firstOrNull { it == "es" || it.startsWith("es-") }

                        if (installedSpanish != null) {
                            recognitionLanguage = installedSpanish
                            modelDownloadChecks = 0
                            sendStatus("offline-language-ready-$recognitionLanguage")
                            startListening()
                            return
                        }

                        val supported = support.supportedOnDeviceLanguages.orEmpty()
                            .map { it.replace('_', '-').lowercase(Locale.ROOT) }
                        val downloadableSpanish = preferredSpanishLocales.firstOrNull { preferred ->
                            supported.any { available -> available == preferred.lowercase(Locale.ROOT) }
                        } ?: supported.firstOrNull { it == "es" || it.startsWith("es-") }

                        if (downloadableSpanish == null) {
                            sendStatus("offline-language-unavailable")
                            stopSelf()
                            return
                        }

                        recognitionLanguage = downloadableSpanish
                        if (modelDownloadChecks == 0) {
                            modelDownloadChecks = 1
                            sendStatus("offline-language-downloading-$recognitionLanguage")
                            try {
                                speechRecognizer.triggerModelDownload(buildRecognitionIntent())
                                handler.postDelayed(checkModelDownload, MODEL_DOWNLOAD_RECHECK_MS)
                            } catch (_: Exception) {
                                sendStatus("offline-language-download-failed")
                                stopSelf()
                            }
                        } else if (modelDownloadChecks < MAX_MODEL_DOWNLOAD_CHECKS) {
                            modelDownloadChecks += 1
                            sendStatus("offline-language-downloading-$recognitionLanguage")
                            handler.postDelayed(checkModelDownload, MODEL_DOWNLOAD_RECHECK_MS)
                        } else {
                            sendStatus("offline-language-download-pending")
                            stopSelf()
                        }
                    }

                    override fun onError(error: Int) {
                        sendStatus("offline-language-check-failed-$error")
                        stopSelf()
                    }
                },
            )
        } catch (_: Exception) {
            sendStatus("offline-language-check-failed")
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
            putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
        }

    private fun startListening() {
        if (stopping || pausedForSpeech || recognizer == null || listening) return
        try {
            recognizer?.startListening(buildRecognitionIntent())
            listening = true
        } catch (_: Exception) {
            listening = false
            consecutiveErrors += 1
            if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
                sendStatus("recognition-failed-start")
                stopSelf()
            } else {
                scheduleRestart()
            }
        }
    }

    private fun processTranscript(transcript: String) {
        val normalized = normalize(transcript)
        // In hands-free wake mode, allow a direct shutdown phrase without
        // requiring the user to say the wake word again.
        if (Regex("^(?:apagate|apagame|apaga el asistente|apaga hbg|desactiva (?:el )?(?:asistente|microfono|manos libres|escucha)|deten (?:el )?(?:asistente|microfono|manos libres|escucha)|deja de escuchar(?:me)?|para de escuchar|ya no escuches|no escuches mas|desconectate|duerme|callate|silencio|termina la sesion|finaliza la sesion)(?: por favor)?$").matches(normalized)) {
            sendCommand("HBG $normalized")
            return
        }
        val currentTarget = target
        if (currentTarget != null) {
            handler.removeCallbacks(clearTarget)
            sendCommand("Oye ${currentTarget.uppercase(Locale.ROOT)} $normalized")
            // Keep the selected app as conversational context until idle timeout.
            handler.postDelayed(clearTarget, CONVERSATION_IDLE_TIMEOUT_MS)
            return
        }
        detectWakePhrase(normalized, dispatchCommand = true)
    }

    private fun detectWakePhrase(value: String, dispatchCommand: Boolean) {
        val normalized = normalize(value)
        val match = Regex("^(?:(?:oye|hey|hola)\\s+)?(vibra|instinto|hbg)\\b").find(normalized) ?: return
        val selectedTarget = match.groupValues[1]
        val remainder = normalized.substring(match.range.last + 1).trim()
        if (remainder.isNotEmpty() && dispatchCommand) {
            sendCommand("Oye ${selectedTarget.uppercase(Locale.ROOT)} $remainder")
            target = null
            return
        }
        target = selectedTarget
        handler.removeCallbacks(clearTarget)
        handler.postDelayed(clearTarget, COMMAND_WINDOW_MS)
        sendStatus("wake-$selectedTarget")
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

    private fun scheduleRestart() {
        if (stopping || pausedForSpeech) return
        if (target != null) {
            handler.removeCallbacks(clearTarget)
            handler.postDelayed(clearTarget, CONVERSATION_IDLE_TIMEOUT_MS)
        }
        handler.removeCallbacks(restartListening)
        handler.postDelayed(restartListening, RESTART_DELAY_MS)
    }

    private fun sendCommand(text: String) {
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
            .setContentText("Escucha local «Oye VIBRA», «Oye INSTINTO» y «Oye HBG».")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(android.R.drawable.ic_media_pause, "Detener", stopPendingIntent)
            .build()
    }

    override fun onDestroy() {
        stopping = true
        handler.removeCallbacksAndMessages(null)
        try { recognizer?.cancel() } catch (_: Exception) { }
        try { recognizer?.destroy() } catch (_: Exception) { }
        recognizer = null
        listening = false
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
        const val ACTION_COMMAND = "com.hbg.universe.voice.COMMAND"
        const val ACTION_STATUS = "com.hbg.universe.voice.STATUS"
        const val EXTRA_TEXT = "transcript"
        const val EXTRA_STATUS = "status"
        private const val CHANNEL_ID = "hbg_hands_free"
        private const val NOTIFICATION_ID = 8102
        private const val RESTART_DELAY_MS = 450L
        private const val COMMAND_WINDOW_MS = 12_000L
        private const val CONVERSATION_IDLE_TIMEOUT_MS = 30_000L
        private const val MAX_CONSECUTIVE_ERRORS = 5
        private const val MAX_MODEL_DOWNLOAD_CHECKS = 30
        private const val MODEL_DOWNLOAD_RECHECK_MS = 10_000L

        fun isOnDeviceRecognitionAvailable(context: Context): Boolean =
            Build.VERSION.SDK_INT >= 31 &&
                SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
    }
}
