package com.regretvault.controller;

import com.regretvault.dto.EscrowLockRequest;
import com.regretvault.dto.EscrowOrderResponse;
import com.regretvault.service.EscrowService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST endpoints for locking items in 60-second escrow, cancelling active holds, and inspecting orders.
 */
@RestController
@RequestMapping("/api/orders")
public class EscrowController {

    private final EscrowService escrowService;

    public EscrowController(EscrowService escrowService) {
        this.escrowService = escrowService;
    }

    @PostMapping("/escrow")
    public ResponseEntity<EscrowOrderResponse> lockItem(
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestBody(required = false) EscrowLockRequest request
    ) {
        Long itemId = request == null ? null : request.itemId();
        String buyerId = request == null ? null : request.buyerId();

        EscrowOrderResponse response = escrowService.lockItem(itemId, buyerId, idempotencyKey);
        HttpStatus status = response.replayed() ? HttpStatus.OK : HttpStatus.CREATED;
        String cacheHeader = response.replayed() ? "HIT" : "MISS";

        return ResponseEntity.status(status)
                .header("X-Idempotency-Cache", cacheHeader)
                .body(response);
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<EscrowOrderResponse> cancelEscrow(@PathVariable Long id) {
        return ResponseEntity.ok(escrowService.cancelEscrow(id));
    }

    @GetMapping("/{id}")
    public ResponseEntity<EscrowOrderResponse> getOrder(@PathVariable Long id) {
        return ResponseEntity.ok(escrowService.getOrder(id));
    }
}
