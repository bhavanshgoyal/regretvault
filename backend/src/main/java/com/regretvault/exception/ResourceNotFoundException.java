package com.regretvault.exception;

/**
 * Thrown when a requested item or escrow order does not exist.
 */
public class ResourceNotFoundException extends RuntimeException {

    public ResourceNotFoundException(String message) {
        super(message);
    }
}
