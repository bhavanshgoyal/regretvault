package com.regretvault.dto;

import java.util.List;

/**
 * Live concurrency and escrow telemetry returned by GET /api/telemetry.
 */
public record TelemetryResponse(
        long locked,
        long finalized,
        long rolledBack,
        long idempotencyHits,
        double avgLockLatencyMs,
        List<Double> recentLockLatenciesMs
) {
}
