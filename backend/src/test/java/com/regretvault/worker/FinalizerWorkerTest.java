package com.regretvault.worker;

import com.regretvault.entity.EscrowOrder;
import com.regretvault.entity.EscrowStatus;
import com.regretvault.repository.EscrowOrderRepository;
import com.regretvault.service.TelemetryService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FinalizerWorkerTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-12-01T18:05:00Z");

    @Mock
    private EscrowOrderRepository escrowOrderRepository;

    @Mock
    private TelemetryService telemetryService;

    private FinalizerWorker finalizerWorker;

    @BeforeEach
    void setUp() {
        finalizerWorker = new FinalizerWorker(
                escrowOrderRepository,
                telemetryService,
                Clock.fixed(FIXED_NOW, ZoneOffset.UTC)
        );
    }

    @Test
    void finalizeExpiredOrders_transitionsExpiredRowsAndRecordsMetrics() {
        EscrowOrder o1 = new EscrowOrder(
                1L, "b1", "k1", EscrowStatus.ESCROW_LOCKED, FIXED_NOW.minusSeconds(2), FIXED_NOW.minusSeconds(62)
        );
        ReflectionTestUtils.setField(o1, "id", 101L);

        EscrowOrder o2 = new EscrowOrder(
                2L, "b2", "k2", EscrowStatus.ESCROW_LOCKED, FIXED_NOW, FIXED_NOW.minusSeconds(60)
        );
        ReflectionTestUtils.setField(o2, "id", 102L);

        when(escrowOrderRepository.findExpiredLockedOrdersForUpdateSkipLocked(FIXED_NOW))
                .thenReturn(List.of(o1, o2));

        finalizerWorker.finalizeExpiredOrders();

        assertThat(o1.getStatus()).isEqualTo(EscrowStatus.FINALIZED);
        assertThat(o2.getStatus()).isEqualTo(EscrowStatus.FINALIZED);
        verify(escrowOrderRepository).saveAll(List.of(o1, o2));
        verify(telemetryService).recordEscrowFinalized(2);
    }

    @Test
    void finalizeExpiredOrders_noExpiredRows_doesNothing() {
        when(escrowOrderRepository.findExpiredLockedOrdersForUpdateSkipLocked(FIXED_NOW))
                .thenReturn(List.of());

        finalizerWorker.finalizeExpiredOrders();

        verify(escrowOrderRepository, never()).saveAll(any());
        verify(telemetryService, never()).recordEscrowFinalized(org.mockito.ArgumentMatchers.anyInt());
    }
}
