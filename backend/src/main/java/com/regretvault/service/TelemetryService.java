package com.regretvault.service;

import com.regretvault.dto.TelemetryResponse;
import com.regretvault.entity.EscrowStatus;
import com.regretvault.repository.EscrowOrderRepository;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Aggregates live escrow counts, Redis idempotency hits, lock latencies, and Micrometer metrics.
 */
@Service
public class TelemetryService {

    public static final String IDEMPOTENCY_HITS_KEY = "telemetry:idempotency_hits";
    private static final int MAX_RECENT_SAMPLES = 30;
    private static final Logger log = LoggerFactory.getLogger(TelemetryService.class);

    private final EscrowOrderRepository escrowOrderRepository;
    private final StringRedisTemplate stringRedisTemplate;
    private final Counter escrowLockedCounter;
    private final Counter escrowRolledBackCounter;
    private final Counter escrowFinalizedCounter;
    private final Counter idempotencyHitsCounter;
    private final Timer lockLatencyTimer;
    private final AtomicLong totalLockLatencyNanos = new AtomicLong(0);
    private final AtomicLong lockSamplesCount = new AtomicLong(0);
    private final ConcurrentLinkedDeque<Double> recentLatenciesMs = new ConcurrentLinkedDeque<>();

    public TelemetryService(
            EscrowOrderRepository escrowOrderRepository,
            StringRedisTemplate stringRedisTemplate
    ) {
        this(escrowOrderRepository, stringRedisTemplate, new SimpleMeterRegistry());
    }

    @Autowired
    public TelemetryService(
            EscrowOrderRepository escrowOrderRepository,
            StringRedisTemplate stringRedisTemplate,
            MeterRegistry meterRegistry
    ) {
        this.escrowOrderRepository = escrowOrderRepository;
        this.stringRedisTemplate = stringRedisTemplate;
        this.escrowLockedCounter = Counter.builder("regretvault.escrow.locks")
                .description("Total escrow holds created")
                .register(meterRegistry);
        this.escrowRolledBackCounter = Counter.builder("regretvault.escrow.rollbacks")
                .description("Total escrow holds rolled back by users")
                .register(meterRegistry);
        this.escrowFinalizedCounter = Counter.builder("regretvault.escrow.finalized")
                .description("Total expired escrow holds finalized")
                .register(meterRegistry);
        this.idempotencyHitsCounter = Counter.builder("regretvault.idempotency.hits")
                .description("Total idempotency replays served without re-locking")
                .register(meterRegistry);
        this.lockLatencyTimer = Timer.builder("regretvault.escrow.lock.latency")
                .description("PostgreSQL pessimistic row-lock transaction duration")
                .register(meterRegistry);
    }

    public void recordEscrowLocked() {
        escrowLockedCounter.increment();
    }

    public void recordEscrowRolledBack() {
        escrowRolledBackCounter.increment();
    }

    public void recordEscrowFinalized(int count) {
        if (count > 0) {
            escrowFinalizedCounter.increment(count);
        }
    }

    public void recordIdempotencyHit() {
        idempotencyHitsCounter.increment();
        try {
            stringRedisTemplate.opsForValue().increment(IDEMPOTENCY_HITS_KEY);
        } catch (Exception ex) {
            log.warn("event=TELEMETRY_REDIS_ERROR key={} message=\"{}\"", IDEMPOTENCY_HITS_KEY, ex.getMessage());
        }
    }

    public void recordLockLatencyNanos(long durationNanos) {
        long clamped = Math.max(0L, durationNanos);
        lockLatencyTimer.record(clamped, TimeUnit.NANOSECONDS);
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
            log.warn("event=TELEMETRY_REDIS_ERROR key={} message=\"{}\"", IDEMPOTENCY_HITS_KEY, ex.getMessage());
            return 0L;
        }
    }

    private static double roundTwoDecimals(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
