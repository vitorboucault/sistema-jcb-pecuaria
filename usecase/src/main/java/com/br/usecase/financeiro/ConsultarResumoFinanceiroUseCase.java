package com.br.usecase.financeiro;

import com.br.core.domain.model.PeriodoFinanceiro;
import com.br.core.domain.model.ResumoFinanceiro;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import jakarta.inject.Named;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

@Named
public class ConsultarResumoFinanceiroUseCase {
    private static final ZoneId FUSO_FAZENDA = ZoneId.of("America/Bahia");
    private final LancamentoFinanceiroRepository repository;
    private final Clock relogio;

    public ConsultarResumoFinanceiroUseCase(LancamentoFinanceiroRepository repository, Clock relogio) {
        this.repository = repository;
        this.relogio = relogio;
    }

    public ResumoFinanceiro executar(Integer ano, Integer mes) {
        if (ano == null) {
            throw new IllegalArgumentException("Informe o ano do resumo financeiro.");
        }

        var periodo = PeriodoFinanceiro.de(ano, mes);
        var hoje = LocalDate.ofInstant(relogio.instant(), FUSO_FAZENDA);
        var indicadores = repository.consolidarResumo(periodo, hoje);
        var resultado = indicadores.receitasRecebidas().subtract(indicadores.despesasPagas());
        return new ResumoFinanceiro(periodo, indicadores, resultado);
    }
}
