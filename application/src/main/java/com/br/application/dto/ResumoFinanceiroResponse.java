package com.br.application.dto;

import com.br.core.domain.model.ResumoFinanceiro;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ResumoFinanceiroResponse(LocalDate inicio, LocalDate fim, BigDecimal receitasRecebidas,
                                       BigDecimal despesasPagas, BigDecimal resultado,
                                       BigDecimal receitasPendentes, BigDecimal despesasPendentes,
                                       BigDecimal receitasVencidas, BigDecimal despesasVencidas) {
    public static ResumoFinanceiroResponse from(ResumoFinanceiro resumo) {
        var periodo = resumo.periodo();
        var indicadores = resumo.indicadores();
        return new ResumoFinanceiroResponse(periodo.inicio(), periodo.fim(), indicadores.receitasRecebidas(),
                indicadores.despesasPagas(), resumo.resultado(), indicadores.receitasPendentes(),
                indicadores.despesasPendentes(), indicadores.receitasVencidas(), indicadores.despesasVencidas());
    }
}
