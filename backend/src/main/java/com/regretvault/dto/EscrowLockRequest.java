package com.regretvault.dto;

/**
 * Request body for acquiring a 60-second escrow lock on an item.
 */
public record EscrowLockRequest(
        Long itemId,
        String buyerId
) {
}
