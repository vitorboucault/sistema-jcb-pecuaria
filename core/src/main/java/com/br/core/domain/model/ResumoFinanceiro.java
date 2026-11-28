package com.br.core.domain.model;

import java.math.BigDecimal;

public record ResumoFinanceiro(PeriodoFinanceiro periodo, Indicadores indicadores, BigDecimal resultado) {
    public record Indicadores(BigDecimal receitasRecebidas, BigDecimal despesasPagas,
                             BigDecimal receitasPendentes, BigDecimal despesasPendentes,
                             BigDecimal receitasVencidas, BigDecimal despesasVencidas) {}
}
