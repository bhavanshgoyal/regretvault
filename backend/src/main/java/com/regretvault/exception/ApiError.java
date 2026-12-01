package com.regretvault.exception;

import java.time.Instant;

/**
 * Standard error response payload returned by the API.
 */
public record ApiError(
        int status,
        String error,
        String message,
        Instant timestamp
) {
}
