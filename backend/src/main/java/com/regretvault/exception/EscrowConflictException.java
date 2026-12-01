package com.regretvault.exception;

/**
 * Thrown on inventory exhaustion or invalid escrow state transitions (HTTP 409 Conflict).
 */
public class EscrowConflictException extends RuntimeException {

    public EscrowConflictException(String message) {
        super(message);
    }
}
