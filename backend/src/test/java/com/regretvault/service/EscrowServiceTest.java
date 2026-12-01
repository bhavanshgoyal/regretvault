package com.regretvault.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.regretvault.dto.EscrowOrderResponse;
import com.regretvault.entity.EscrowOrder;
import com.regretvault.entity.EscrowStatus;
import com.regretvault.entity.Item;
import com.regretvault.exception.EscrowConflictException;
import com.regretvault.exception.InvalidRequestException;
import com.regretvault.repository.EscrowOrderRepository;
import com.regretvault.repository.ItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EscrowServiceTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-12-01T18:00:00Z");

    @Mock
    private ItemRepository itemRepository;

    @Mock
    private EscrowOrderRepository escrowOrderRepository;

    @Mock
    private StringRedisTemplate stringRedisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    @Mock
    private TelemetryService telemetryService;

    private ObjectMapper objectMapper;
    private Clock fixedClock;
    private EscrowService escrowService;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().findAndRegisterModules();
        fixedClock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
        TransactionTemplate transactionTemplate = new TransactionTemplate(new NoOpTransactionManager());
        escrowService = new EscrowService(
                itemRepository,
                escrowOrderRepository,
                stringRedisTemplate,
                objectMapper,
                transactionTemplate,
                telemetryService,
                fixedClock
        );
    }

    @Test
    void lockItem_decrementsStockCreatesLockedOrderAndCachesInRedis() throws Exception {
        Item item = new Item("OP-1 Field Portable Synth", "AUDIO", 199900, 3, "/drops/op1-field.svg");
        ReflectionTestUtils.setField(item, "id", 1L);

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("idempotency:escrow:key-123")).thenReturn(null);
        when(escrowOrderRepository.findByIdempotencyKey("key-123")).thenReturn(Optional.empty());
        when(itemRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(item));
        when(escrowOrderRepository.save(any(EscrowOrder.class))).thenAnswer(inv -> {
            EscrowOrder saved = inv.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 42L);
            return saved;
        });

        EscrowOrderResponse response = escrowService.lockItem(1L, "buyer-1", "key-123");

        assertThat(response.id()).isEqualTo(42L);
        assertThat(response.itemId()).isEqualTo(1L);
        assertThat(response.buyerId()).isEqualTo("buyer-1");
        assertThat(response.status()).isEqualTo(EscrowStatus.ESCROW_LOCKED);
        assertThat(response.createdAt()).isEqualTo(FIXED_NOW);
        assertThat(response.expiresAt()).isEqualTo(FIXED_NOW.plusSeconds(60));
        assertThat(response.replayed()).isFalse();
        assertThat(item.getStockCount()).isEqualTo(2);

        verify(itemRepository).save(item);
        verify(telemetryService).recordEscrowLocked();
        verify(telemetryService).recordLockLatencyNanos(any(Long.class));

        ArgumentCaptor<String> jsonCaptor = ArgumentCaptor.forClass(String.class);
        verify(valueOperations).set(eq("idempotency:escrow:key-123"), jsonCaptor.capture(), eq(Duration.ofHours(24)));
        EscrowOrderResponse cached = objectMapper.readValue(jsonCaptor.getValue(), EscrowOrderResponse.class);
        assertThat(cached.id()).isEqualTo(42L);
    }

    @Test
    void lockItem_duplicateIdempotencyKey_returnsCachedOrderWithoutTouchingStock() throws Exception {
        EscrowOrderResponse cached = new EscrowOrderResponse(
                42L, 1L, "buyer-1", "key-dup",
                EscrowStatus.ESCROW_LOCKED, FIXED_NOW.plusSeconds(60), FIXED_NOW, false
        );
        String cachedJson = objectMapper.writeValueAsString(cached);

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("idempotency:escrow:key-dup")).thenReturn(cachedJson);

        EscrowOrderResponse response = escrowService.lockItem(1L, "buyer-1", "key-dup");

        assertThat(response.id()).isEqualTo(42L);
        assertThat(response.replayed()).isTrue();
        assertThat(response.status()).isEqualTo(EscrowStatus.ESCROW_LOCKED);

        verify(telemetryService).recordIdempotencyHit();
        verifyNoInteractions(itemRepository);
        verifyNoInteractions(escrowOrderRepository);
    }

    @Test
    void lockItem_outOfStock_throwsConflict() {
        Item emptyItem = new Item("Leica M6", "OPTICS", 345000, 0, "/drops/leica-m6.svg");
        ReflectionTestUtils.setField(emptyItem, "id", 2L);

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("idempotency:escrow:key-oos")).thenReturn(null);
        when(escrowOrderRepository.findByIdempotencyKey("key-oos")).thenReturn(Optional.empty());
        when(itemRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(emptyItem));

        assertThatThrownBy(() -> escrowService.lockItem(2L, "buyer-2", "key-oos"))
                .isInstanceOf(EscrowConflictException.class)
                .hasMessageContaining("out of stock");

        verify(itemRepository, never()).save(any());
        verify(escrowOrderRepository, never()).save(any());
        verify(valueOperations, never()).set(anyString(), anyString(), any(Duration.class));
    }

    @Test
    void lockItem_missingIdempotencyKey_throwsInvalidRequest() {
        assertThatThrownBy(() -> escrowService.lockItem(1L, "buyer-1", "   "))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("Idempotency-Key");

        verifyNoInteractions(itemRepository, escrowOrderRepository, stringRedisTemplate);
    }

    @Test
    void lockItem_concurrentUniqueConstraintRace_replaysCommittedOrder() {
        Item item = new Item("OP-1", "AUDIO", 199900, 2, "/drops/op1.svg");
        ReflectionTestUtils.setField(item, "id", 1L);
        EscrowOrder committed = new EscrowOrder(
                1L, "buyer-1", "key-race", EscrowStatus.ESCROW_LOCKED, FIXED_NOW.plusSeconds(60), FIXED_NOW
        );
        ReflectionTestUtils.setField(committed, "id", 77L);

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("idempotency:escrow:key-race")).thenReturn(null);
        when(escrowOrderRepository.findByIdempotencyKey("key-race"))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(committed));
        when(itemRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(item));
        when(escrowOrderRepository.save(any(EscrowOrder.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key"));

        EscrowOrderResponse response = escrowService.lockItem(1L, "buyer-1", "key-race");

        assertThat(response.id()).isEqualTo(77L);
        assertThat(response.replayed()).isTrue();
        verify(telemetryService).recordIdempotencyHit();
    }

    @Test
    void cancelEscrow_activeLockedOrder_restoresStockAndMarksRolledBack() {
        EscrowOrder order = new EscrowOrder(
                1L, "buyer-1", "key-cancel", EscrowStatus.ESCROW_LOCKED, FIXED_NOW.plusSeconds(45), FIXED_NOW
        );
        ReflectionTestUtils.setField(order, "id", 10L);

        Item item = new Item("OP-1", "AUDIO", 199900, 1, "/drops/op1.svg");
        ReflectionTestUtils.setField(item, "id", 1L);

        when(escrowOrderRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(order));
        when(itemRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(item));
        when(escrowOrderRepository.save(order)).thenReturn(order);

        EscrowOrderResponse response = escrowService.cancelEscrow(10L);

        assertThat(response.status()).isEqualTo(EscrowStatus.ROLLED_BACK);
        assertThat(item.getStockCount()).isEqualTo(2);
        verify(itemRepository).save(item);
        verify(telemetryService).recordEscrowRolledBack();
    }

    @Test
    void cancelEscrow_alreadyFinalizedOrder_throwsConflict() {
        EscrowOrder finalized = new EscrowOrder(
                1L, "buyer-1", "key-fin", EscrowStatus.FINALIZED, FIXED_NOW.plusSeconds(30), FIXED_NOW
        );
        ReflectionTestUtils.setField(finalized, "id", 15L);

        when(escrowOrderRepository.findByIdForUpdate(15L)).thenReturn(Optional.of(finalized));

        assertThatThrownBy(() -> escrowService.cancelEscrow(15L))
                .isInstanceOf(EscrowConflictException.class)
                .hasMessageContaining("FINALIZED");

        verifyNoInteractions(itemRepository);
        verify(escrowOrderRepository, never()).save(any());
    }

    @Test
    void cancelEscrow_expiredWindow_throwsConflict() {
        EscrowOrder expired = new EscrowOrder(
                1L, "buyer-1", "key-exp", EscrowStatus.ESCROW_LOCKED, FIXED_NOW, FIXED_NOW.minusSeconds(60)
        );
        ReflectionTestUtils.setField(expired, "id", 16L);

        when(escrowOrderRepository.findByIdForUpdate(16L)).thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> escrowService.cancelEscrow(16L))
                .isInstanceOf(EscrowConflictException.class)
                .hasMessageContaining("expired");

        verifyNoInteractions(itemRepository);
        verify(escrowOrderRepository, never()).save(any());
    }

    private static final class NoOpTransactionManager extends AbstractPlatformTransactionManager {
        @Override
        protected Object doGetTransaction() {
            return new Object();
        }

        @Override
        protected void doBegin(Object transaction, TransactionDefinition definition) {
        }

        @Override
        protected void doCommit(DefaultTransactionStatus status) {
        }

        @Override
        protected void doRollback(DefaultTransactionStatus status) {
        }
    }
}
