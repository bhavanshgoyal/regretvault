package com.regretvault.service;

import com.regretvault.dto.TelemetryResponse;
import com.regretvault.entity.EscrowStatus;
import com.regretvault.repository.EscrowOrderRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Aggregates live escrow counts, Redis idempotency hits, and PostgreSQL lock latency metrics.
 */
@Service
public class TelemetryService {

    public static final String IDEMPOTENCY_HITS_KEY = "telemetry:idempotency_hits";
    private static final int MAX_RECENT_SAMPLES = 30;
    private static final Logger log = LoggerFactory.getLogger(TelemetryService.class);

    private final EscrowOrderRepository escrowOrderRepository;
    private final StringRedisTemplate stringRedisTemplate;
    private final AtomicLong totalLockLatencyNanos = new AtomicLong(0);
    private final AtomicLong lockSamplesCount = new AtomicLong(0);
    private final ConcurrentLinkedDeque<Double> recentLatenciesMs = new ConcurrentLinkedDeque<>();

    public TelemetryService(
            EscrowOrderRepository escrowOrderRepository,
            StringRedisTemplate stringRedisTemplate
    ) {
        this.escrowOrderRepository = escrowOrderRepository;
        this.stringRedisTemplate = stringRedisTemplate;
    }

    public void recordIdempotencyHit() {
        try {
            stringRedisTemplate.opsForValue().increment(IDEMPOTENCY_HITS_KEY);
        } catch (Exception ex) {
            log.warn("Failed to increment Redis idempotency hit counter: {}", ex.getMessage());
        }
    }

    public void recordLockLatencyNanos(long durationNanos) {
        long clamped = Math.max(0L, durationNanos);
        totalLockLatencyNanos.addAndGet(clamped);
        lockSamplesCount.incrementAndGet();

        double ms = roundTwoDecimals(clamped / 1_000_000.0);
        recentLatenciesMs.addLast(ms);
        while (recentLatenciesMs.size() > MAX_RECENT_SAMPLES) {
            recentLatenciesMs.pollFirst();
        }
    }

    public TelemetryResponse getTelemetry() {
        long locked = escrowOrderRepository.countByStatus(EscrowStatus.ESCROW_LOCKED);
        long finalized = escrowOrderRepository.countByStatus(EscrowStatus.FINALIZED);
        long rolledBack = escrowOrderRepository.countByStatus(EscrowStatus.ROLLED_BACK);
        long idempotencyHits = readIdempotencyHits();

        long count = lockSamplesCount.get();
        double avgMs = count == 0 ? 0.0 : roundTwoDecimals((totalLockLatencyNanos.get() / (double) count) / 1_000_000.0);
        List<Double> recent = new ArrayList<>(recentLatenciesMs);

        return new TelemetryResponse(locked, finalized, rolledBack, idempotencyHits, avgMs, recent);
    }

    private long readIdempotencyHits() {
        try {
            String value = stringRedisTemplate.opsForValue().get(IDEMPOTENCY_HITS_KEY);
            return value == null ? 0L : Long.parseLong(value);
        } catch (Exception ex) {
            log.warn("Failed to read Redis idempotency hit counter: {}", ex.getMessage());
            return 0L;
        }
    }

    private static double roundTwoDecimals(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
