package com.regretvault.controller;

import com.regretvault.dto.TelemetryResponse;
import com.regretvault.service.TelemetryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes live concurrency and escrow outcome metrics.
 */
@RestController
@RequestMapping("/api/telemetry")
public class TelemetryController {

    private final TelemetryService telemetryService;

    public TelemetryController(TelemetryService telemetryService) {
        this.telemetryService = telemetryService;
    }

    @GetMapping
    public TelemetryResponse getTelemetry() {
        return telemetryService.getTelemetry();
    }
}
