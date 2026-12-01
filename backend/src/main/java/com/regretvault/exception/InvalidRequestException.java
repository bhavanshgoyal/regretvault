package com.regretvault.exception;

/**
 * Thrown when client request headers or payload fail domain validation (HTTP 400).
 */
public class InvalidRequestException extends RuntimeException {

    public InvalidRequestException(String message) {
        super(message);
    }
}
