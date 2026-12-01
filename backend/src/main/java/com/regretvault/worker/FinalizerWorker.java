package com.regretvault.worker;

import com.regretvault.entity.EscrowOrder;
import com.regretvault.entity.EscrowStatus;
import com.regretvault.repository.EscrowOrderRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

/**
 * Periodically finalizes expired ESCROW_LOCKED orders without blocking active cancellations.
 */
@Component
public class FinalizerWorker {

    private static final Logger log = LoggerFactory.getLogger(FinalizerWorker.class);

    private final EscrowOrderRepository escrowOrderRepository;
    private final Clock clock;

    public FinalizerWorker(EscrowOrderRepository escrowOrderRepository, Clock clock) {
        this.escrowOrderRepository = escrowOrderRepository;
        this.clock = clock;
    }

    @Scheduled(fixedRate = 1000)
    @Transactional
    public void finalizeExpiredOrders() {
        Instant now = clock.instant();
        List<EscrowOrder> expiredOrders =
                escrowOrderRepository.findExpiredLockedOrdersForUpdateSkipLocked(now);

        if (expiredOrders.isEmpty()) {
            return;
        }

        for (EscrowOrder order : expiredOrders) {
            order.setStatus(EscrowStatus.FINALIZED);
        }
        escrowOrderRepository.saveAll(expiredOrders);

        List<Long> finalizedIds = expiredOrders.stream().map(EscrowOrder::getId).toList();
        log.info("FinalizerWorker transitioned {} expired escrow order(s) to FINALIZED: {}",
                expiredOrders.size(), finalizedIds);
    }
}
