package com.regretvault.dto;

import com.regretvault.entity.EscrowOrder;
import com.regretvault.entity.EscrowStatus;

import java.time.Instant;

/**
 * API representation of an escrow order.
 */
public record EscrowOrderResponse(
        Long id,
        Long itemId,
        String buyerId,
        String idempotencyKey,
        EscrowStatus status,
        Instant expiresAt,
        Instant createdAt,
        boolean replayed
) {
    public static EscrowOrderResponse from(EscrowOrder order, boolean replayed) {
        return new EscrowOrderResponse(
                order.getId(),
                order.getItemId(),
                order.getBuyerId(),
                order.getIdempotencyKey(),
                order.getStatus(),
                order.getExpiresAt(),
                order.getCreatedAt(),
                replayed
        );
    }

    public EscrowOrderResponse withReplayed(boolean value) {
        return new EscrowOrderResponse(id, itemId, buyerId, idempotencyKey, status, expiresAt, createdAt, value);
    }
}
