package com.regretvault.controller;

import com.regretvault.dto.TelemetryResponse;
import com.regretvault.service.TelemetryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(TelemetryController.class)
class TelemetryControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private TelemetryService telemetryService;

    @Test
    void getTelemetry_returnsLiveEscrowMetricsJson() throws Exception {
        when(telemetryService.getTelemetry())
                .thenReturn(new TelemetryResponse(2L, 4L, 1L, 3L, 8.45, List.of(7.2, 9.7)));

        mockMvc.perform(get("/api/telemetry"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locked").value(2))
                .andExpect(jsonPath("$.finalized").value(4))
                .andExpect(jsonPath("$.rolledBack").value(1))
                .andExpect(jsonPath("$.idempotencyHits").value(3))
                .andExpect(jsonPath("$.avgLockLatencyMs").value(8.45))
                .andExpect(jsonPath("$.recentLockLatenciesMs[0]").value(7.2));
    }
}
