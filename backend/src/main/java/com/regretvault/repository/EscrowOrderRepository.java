package com.regretvault.repository;

import com.regretvault.entity.EscrowOrder;
import com.regretvault.entity.EscrowStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface EscrowOrderRepository extends JpaRepository<EscrowOrder, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM EscrowOrder o WHERE o.id = :id")
    Optional<EscrowOrder> findByIdForUpdate(@Param("id") Long id);

    Optional<EscrowOrder> findByIdempotencyKey(String idempotencyKey);

    long countByStatus(EscrowStatus status);

    @Query(value = """
            SELECT * FROM escrow_orders
            WHERE status = 'ESCROW_LOCKED' AND expires_at <= :now
            ORDER BY expires_at ASC
            LIMIT 100
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    List<EscrowOrder> findExpiredLockedOrdersForUpdateSkipLocked(@Param("now") Instant now);
}
