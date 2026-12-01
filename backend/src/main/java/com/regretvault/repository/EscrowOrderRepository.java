package com.regretvault.repository;

import com.regretvault.entity.EscrowOrder;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EscrowOrderRepository extends JpaRepository<EscrowOrder, Long> {
}
