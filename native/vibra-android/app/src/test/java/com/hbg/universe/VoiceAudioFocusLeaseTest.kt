package com.hbg.universe

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceAudioFocusLeaseTest {
    @Test
    fun repeatedAcquireAndReleaseAreIdempotent() {
        var requests = 0
        var abandons = 0
        val lease = VoiceAudioFocusLease(
            requestFocus = { requests += 1; true },
            abandonFocus = { abandons += 1 },
        )

        assertTrue(lease.acquire())
        assertTrue(lease.acquire())
        lease.release()
        lease.release()

        assertEquals(1, requests)
        assertEquals(1, abandons)
    }


    @Test
    fun nestedVoiceCaptureAndTtsLeasesKeepFocusUntilBothFinish() {
        var requests = 0
        var abandons = 0
        val lease = VoiceAudioFocusLease(
            requestFocus = { requests += 1; true },
            abandonFocus = { abandons += 1 },
        )

        assertTrue(lease.acquire())
        assertTrue(lease.acquire())
        lease.release()
        assertEquals(0, abandons)
        lease.release()

        assertEquals(1, requests)
        assertEquals(1, abandons)
    }

    @Test
    fun deniedFocusDoesNotAbandonAndCanBeRetried() {
        var requests = 0
        var abandons = 0
        val lease = VoiceAudioFocusLease(
            requestFocus = { requests += 1; requests > 1 },
            abandonFocus = { abandons += 1 },
        )

        assertFalse(lease.acquire())
        assertTrue(lease.acquire())
        lease.release()
        assertEquals(0, abandons)
        lease.release()

        assertEquals(2, requests)
        assertEquals(1, abandons)
    }


    @Test
    fun releaseAllAbandonsOnceAndMakesOutstandingReleasesHarmless() {
        var requests = 0
        var abandons = 0
        val lease = VoiceAudioFocusLease(
            requestFocus = { requests += 1; true },
            abandonFocus = { abandons += 1 },
        )

        assertTrue(lease.acquire())
        assertTrue(lease.acquire())
        lease.releaseAll()
        lease.release()
        lease.releaseAll()

        assertEquals(1, requests)
        assertEquals(1, abandons)
    }

    @Test
    fun releasedLeaseCanBeAcquiredAgain() {
        var requests = 0
        var abandons = 0
        val lease = VoiceAudioFocusLease(
            requestFocus = { requests += 1; true },
            abandonFocus = { abandons += 1 },
        )

        assertTrue(lease.acquire())
        lease.release()
        assertTrue(lease.acquire())
        lease.release()

        assertEquals(2, requests)
        assertEquals(2, abandons)
    }
}
