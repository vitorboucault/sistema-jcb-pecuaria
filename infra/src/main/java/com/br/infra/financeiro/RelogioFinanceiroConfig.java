package com.br.infra.financeiro;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration(proxyBeanMethods = false)
class RelogioFinanceiroConfig {
    @Bean
    Clock relogioFinanceiro() {
        return Clock.systemUTC();
    }
}
