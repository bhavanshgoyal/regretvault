package com.regretvault.controller;

import com.regretvault.dto.EscrowOrderResponse;
import com.regretvault.entity.EscrowStatus;
import com.regretvault.exception.EscrowConflictException;
import com.regretvault.exception.InvalidRequestException;
import com.regretvault.exception.ResourceNotFoundException;
import com.regretvault.service.EscrowService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(EscrowController.class)
class EscrowControllerTest {

    private static final Instant CREATED_AT = Instant.parse("2026-12-01T18:10:00Z");
    private static final Instant EXPIRES_AT = Instant.parse("2026-12-01T18:11:00Z");

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private EscrowService escrowService;

    @Test
    void lockItem_newRequest_returns201CreatedWithCacheMissHeader() throws Exception {
        EscrowOrderResponse created = new EscrowOrderResponse(
                10L, 1L, "buyer-1", "key-1", EscrowStatus.ESCROW_LOCKED, EXPIRES_AT, CREATED_AT, false
        );
        when(escrowService.lockItem(1L, "buyer-1", "key-1")).thenReturn(created);

        mockMvc.perform(post("/api/orders/escrow")
                        .header("Idempotency-Key", "key-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId": 1, "buyerId": "buyer-1"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(header().string("X-Idempotency-Cache", "MISS"))
                .andExpect(jsonPath("$.id").value(10))
                .andExpect(jsonPath("$.status").value("ESCROW_LOCKED"))
                .andExpect(jsonPath("$.replayed").value(false));
    }

    @Test
    void lockItem_replayedRequest_returns200OkWithCacheHitHeader() throws Exception {
        EscrowOrderResponse replayed = new EscrowOrderResponse(
                10L, 1L, "buyer-1", "key-1", EscrowStatus.ESCROW_LOCKED, EXPIRES_AT, CREATED_AT, true
        );
        when(escrowService.lockItem(1L, "buyer-1", "key-1")).thenReturn(replayed);

        mockMvc.perform(post("/api/orders/escrow")
                        .header("Idempotency-Key", "key-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId": 1, "buyerId": "buyer-1"}
                                """))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Idempotency-Cache", "HIT"))
                .andExpect(jsonPath("$.id").value(10))
                .andExpect(jsonPath("$.replayed").value(true));
    }

    @Test
    void lockItem_outOfStock_returns409Conflict() throws Exception {
        when(escrowService.lockItem(2L, "buyer-2", "key-oos"))
                .thenThrow(new EscrowConflictException("Item 2 is out of stock"));

        mockMvc.perform(post("/api/orders/escrow")
                        .header("Idempotency-Key", "key-oos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId": 2, "buyerId": "buyer-2"}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.message").value("Item 2 is out of stock"));
    }

    @Test
    void lockItem_missingIdempotencyKey_returns400BadRequest() throws Exception {
        when(escrowService.lockItem(1L, "buyer-1", null))
                .thenThrow(new InvalidRequestException("Idempotency-Key header is required"));

        mockMvc.perform(post("/api/orders/escrow")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId": 1, "buyerId": "buyer-1"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Idempotency-Key header is required"));
    }

    @Test
    void cancelEscrow_activeOrder_returns200RolledBack() throws Exception {
        EscrowOrderResponse cancelled = new EscrowOrderResponse(
                10L, 1L, "buyer-1", "key-1", EscrowStatus.ROLLED_BACK, EXPIRES_AT, CREATED_AT, false
        );
        when(escrowService.cancelEscrow(10L)).thenReturn(cancelled);

        mockMvc.perform(post("/api/orders/10/cancel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(10))
                .andExpect(jsonPath("$.status").value("ROLLED_BACK"));
    }

    @Test
    void cancelEscrow_finalizedOrder_returns409Conflict() throws Exception {
        when(escrowService.cancelEscrow(10L))
                .thenThrow(new EscrowConflictException("Order 10 cannot be cancelled in status FINALIZED"));

        mockMvc.perform(post("/api/orders/10/cancel"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.message").value("Order 10 cannot be cancelled in status FINALIZED"));
    }

    @Test
    void getOrder_unknownId_returns404NotFound() throws Exception {
        when(escrowService.getOrder(999L))
                .thenThrow(new ResourceNotFoundException("Escrow order not found: 999"));

        mockMvc.perform(get("/api/orders/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}
