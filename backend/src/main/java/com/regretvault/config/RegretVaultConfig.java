package com.regretvault.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.time.Clock;

/**
 * Configures background scheduling and a centralized UTC clock for deterministic time checks.
 */
@Configuration
@EnableScheduling
public class RegretVaultConfig {

    @Bean
    public Clock systemClock() {
        return Clock.systemUTC();
    }
}
