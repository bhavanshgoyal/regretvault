package com.regretvault.service;

import com.regretvault.dto.TelemetryResponse;
import com.regretvault.entity.EscrowStatus;
import com.regretvault.repository.EscrowOrderRepository;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TelemetryServiceTest {

    @Mock
    private EscrowOrderRepository escrowOrderRepository;

    @Mock
    private StringRedisTemplate stringRedisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    private SimpleMeterRegistry meterRegistry;
    private TelemetryService telemetryService;

    @BeforeEach
    void setUp() {
        meterRegistry = new SimpleMeterRegistry();
        telemetryService = new TelemetryService(escrowOrderRepository, stringRedisTemplate, meterRegistry);
    }

    @Test
    void getTelemetry_aggregatesPostgresCountsRedisHitsAndLockLatency() {
        when(escrowOrderRepository.countByStatus(EscrowStatus.ESCROW_LOCKED)).thenReturn(2L);
        when(escrowOrderRepository.countByStatus(EscrowStatus.FINALIZED)).thenReturn(5L);
        when(escrowOrderRepository.countByStatus(EscrowStatus.ROLLED_BACK)).thenReturn(3L);
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(TelemetryService.IDEMPOTENCY_HITS_KEY)).thenReturn("4");

        telemetryService.recordEscrowLocked();
        telemetryService.recordEscrowRolledBack();
        telemetryService.recordEscrowFinalized(2);
        telemetryService.recordIdempotencyHit();
        telemetryService.recordLockLatencyNanos(10_000_000L); // 10.0 ms
        telemetryService.recordLockLatencyNanos(20_000_000L); // 20.0 ms

        TelemetryResponse response = telemetryService.getTelemetry();

        assertThat(response.locked()).isEqualTo(2L);
        assertThat(response.finalized()).isEqualTo(5L);
        assertThat(response.rolledBack()).isEqualTo(3L);
        assertThat(response.idempotencyHits()).isEqualTo(4L);
        assertThat(response.avgLockLatencyMs()).isEqualTo(15.0);
        assertThat(response.recentLockLatenciesMs()).containsExactly(10.0, 20.0);

        assertThat(meterRegistry.get("regretvault.escrow.locks").counter().count()).isEqualTo(1.0);
        assertThat(meterRegistry.get("regretvault.escrow.rollbacks").counter().count()).isEqualTo(1.0);
        assertThat(meterRegistry.get("regretvault.escrow.finalized").counter().count()).isEqualTo(2.0);
        assertThat(meterRegistry.get("regretvault.idempotency.hits").counter().count()).isEqualTo(1.0);
    }
}
