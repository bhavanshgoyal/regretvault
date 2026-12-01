package com.regretvault.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.regretvault.dto.EscrowOrderResponse;
import com.regretvault.entity.EscrowOrder;
import com.regretvault.entity.EscrowStatus;
import com.regretvault.entity.Item;
import com.regretvault.exception.EscrowConflictException;
import com.regretvault.exception.InvalidRequestException;
import com.regretvault.exception.ResourceNotFoundException;
import com.regretvault.repository.EscrowOrderRepository;
import com.regretvault.repository.ItemRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

/**
 * Coordinates Redis idempotency checks, PostgreSQL pessimistic locking, and escrow rollbacks.
 */
@Service
public class EscrowService {

    public static final Duration ESCROW_WINDOW = Duration.ofSeconds(60);
    public static final String IDEMPOTENCY_KEY_PREFIX = "idempotency:escrow:";
    private static final Duration IDEMPOTENCY_TTL = Duration.ofHours(24);
    private static final String DEFAULT_BUYER_ID = "guest-buyer";
    private static final Logger log = LoggerFactory.getLogger(EscrowService.class);

    private final ItemRepository itemRepository;
    private final EscrowOrderRepository escrowOrderRepository;
    private final StringRedisTemplate stringRedisTemplate;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate transactionTemplate;
    private final TelemetryService telemetryService;
    private final Clock clock;

    public EscrowService(
            ItemRepository itemRepository,
            EscrowOrderRepository escrowOrderRepository,
            StringRedisTemplate stringRedisTemplate,
            ObjectMapper objectMapper,
            TransactionTemplate transactionTemplate,
            TelemetryService telemetryService,
            Clock clock
    ) {
        this.itemRepository = itemRepository;
        this.escrowOrderRepository = escrowOrderRepository;
        this.stringRedisTemplate = stringRedisTemplate;
        this.objectMapper = objectMapper;
        this.transactionTemplate = transactionTemplate;
        this.telemetryService = telemetryService;
        this.clock = clock;
    }

    /**
     * Acquires a 60-second escrow lock on an item, honoring Redis-backed idempotency keys.
     */
    public EscrowOrderResponse lockItem(Long itemId, String buyerId, String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new InvalidRequestException("Idempotency-Key header is required");
        }
        if (itemId == null) {
            throw new InvalidRequestException("itemId is required");
        }

        String normalizedKey = idempotencyKey.trim();
        String effectiveBuyerId = (buyerId == null || buyerId.isBlank()) ? DEFAULT_BUYER_ID : buyerId.trim();
        String redisKey = IDEMPOTENCY_KEY_PREFIX + normalizedKey;

        Optional<EscrowOrderResponse> cached = readFromRedis(redisKey);
        if (cached.isPresent()) {
            telemetryService.recordIdempotencyHit();
            EscrowOrderResponse hit = cached.get().withReplayed(true);
            log.info("event=IDEMPOTENCY_CACHE_HIT source=REDIS key={} orderId={} itemId={} status={}",
                    normalizedKey, hit.id(), hit.itemId(), hit.status());
            return hit;
        }

        EscrowOrderResponse created;
        long lockStartNanos = System.nanoTime();
        try {
            created = transactionTemplate.execute(status -> executeLockTransaction(itemId, effectiveBuyerId, normalizedKey));
        } catch (DataIntegrityViolationException ex) {
            // Two concurrent requests with the same key raced past Redis before commit.
            EscrowOrder existing = escrowOrderRepository.findByIdempotencyKey(normalizedKey)
                    .orElseThrow(() -> ex);
            EscrowOrderResponse response = EscrowOrderResponse.from(existing, true);
            writeToRedis(redisKey, EscrowOrderResponse.from(existing, false));
            telemetryService.recordIdempotencyHit();
            log.info("event=IDEMPOTENCY_CACHE_HIT source=DB_UNIQUE_CONFLICT key={} orderId={} itemId={} status={}",
                    normalizedKey, existing.getId(), existing.getItemId(), existing.getStatus());
            return response;
        } finally {
            telemetryService.recordLockLatencyNanos(System.nanoTime() - lockStartNanos);
        }

        if (created == null) {
            throw new IllegalStateException("Escrow lock transaction returned null unexpectedly");
        }

        if (created.replayed()) {
            telemetryService.recordIdempotencyHit();
            writeToRedis(redisKey, created.withReplayed(false));
            log.info("event=IDEMPOTENCY_CACHE_HIT source=DB_LOOKUP key={} orderId={} itemId={} status={}",
                    normalizedKey, created.id(), created.itemId(), created.status());
            return created;
        }

        telemetryService.recordEscrowLocked();
        writeToRedis(redisKey, created);
        log.info("event=ESCROW_TRANSITION from=NONE to=ESCROW_LOCKED orderId={} itemId={} buyerId={} key={} expiresAt={}",
                created.id(), created.itemId(), created.buyerId(), created.idempotencyKey(), created.expiresAt());
        return created;
    }

    /**
     * Cancels an active escrow hold before expiration and restores item stock atomically.
     */
    @Transactional
    public EscrowOrderResponse cancelEscrow(Long orderId) {
        EscrowOrder order = escrowOrderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Escrow order not found: " + orderId));

        Instant now = clock.instant();
        if (order.getStatus() != EscrowStatus.ESCROW_LOCKED) {
            log.warn("event=ESCROW_CONFLICT action=CANCEL reason=INVALID_STATUS orderId={} currentStatus={}",
                    orderId, order.getStatus());
            throw new EscrowConflictException(
                    "Order " + orderId + " cannot be cancelled in status " + order.getStatus()
            );
        }
        if (!now.isBefore(order.getExpiresAt())) {
            log.warn("event=ESCROW_CONFLICT action=CANCEL reason=WINDOW_EXPIRED orderId={} expiresAt={} now={}",
                    orderId, order.getExpiresAt(), now);
            throw new EscrowConflictException("Escrow window for order " + orderId + " has already expired");
        }

        Item item = itemRepository.findByIdForUpdate(order.getItemId())
                .orElseThrow(() -> new ResourceNotFoundException("Item not found: " + order.getItemId()));

        item.setStockCount(item.getStockCount() + 1);
        itemRepository.save(item);

        order.setStatus(EscrowStatus.ROLLED_BACK);
        EscrowOrder saved = escrowOrderRepository.save(order);
        telemetryService.recordEscrowRolledBack();

        log.info("event=ESCROW_TRANSITION from=ESCROW_LOCKED to=ROLLED_BACK orderId={} itemId={} restoredStock={}",
                saved.getId(), item.getId(), item.getStockCount());
        return EscrowOrderResponse.from(saved, false);
    }

    /**
     * Fetches the current state of an escrow order from PostgreSQL.
     */
    @Transactional(readOnly = true)
    public EscrowOrderResponse getOrder(Long orderId) {
        EscrowOrder order = escrowOrderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Escrow order not found: " + orderId));
        return EscrowOrderResponse.from(order, false);
    }

    private EscrowOrderResponse executeLockTransaction(Long itemId, String buyerId, String idempotencyKey) {
        Optional<EscrowOrder> existing = escrowOrderRepository.findByIdempotencyKey(idempotencyKey);
        if (existing.isPresent()) {
            return EscrowOrderResponse.from(existing.get(), true);
        }

        Item item = itemRepository.findByIdForUpdate(itemId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found: " + itemId));

        if (item.getStockCount() <= 0) {
            log.warn("event=ESCROW_CONFLICT action=LOCK reason=OUT_OF_STOCK itemId={} stockCount={} key={}",
                    itemId, item.getStockCount(), idempotencyKey);
            throw new EscrowConflictException("Item " + itemId + " is out of stock");
        }

        item.setStockCount(item.getStockCount() - 1);
        itemRepository.save(item);

        Instant now = clock.instant();
        EscrowOrder order = new EscrowOrder(
                itemId,
                buyerId,
                idempotencyKey,
                EscrowStatus.ESCROW_LOCKED,
                now.plus(ESCROW_WINDOW),
                now
        );
        EscrowOrder saved = escrowOrderRepository.save(order);
        return EscrowOrderResponse.from(saved, false);
    }

    private Optional<EscrowOrderResponse> readFromRedis(String redisKey) {
        try {
            String json = stringRedisTemplate.opsForValue().get(redisKey);
            if (json == null) {
                return Optional.empty();
            }
            return Optional.of(objectMapper.readValue(json, EscrowOrderResponse.class));
        } catch (Exception ex) {
            log.warn("Redis read failed for key={}: {}", redisKey, ex.getMessage());
            return Optional.empty();
        }
    }

    private void writeToRedis(String redisKey, EscrowOrderResponse response) {
        try {
            String json = objectMapper.writeValueAsString(response);
            stringRedisTemplate.opsForValue().set(redisKey, json, IDEMPOTENCY_TTL);
        } catch (JsonProcessingException ex) {
            log.warn("Failed to serialize idempotency response for key={}: {}", redisKey, ex.getMessage());
        } catch (Exception ex) {
            log.warn("Redis write failed for key={}: {}", redisKey, ex.getMessage());
        }
    }
}
