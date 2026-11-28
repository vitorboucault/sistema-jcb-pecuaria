package com.br.usecase.financeiro;

import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.enums.TipoDeCusto;
import com.br.core.domain.enums.TipoLancamentoFinanceiro;
import com.br.core.domain.model.LancamentoFinanceiro;
import com.br.core.domain.model.Pagina;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import jakarta.inject.Named;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;

@Named
public class ConsultarPendenciasFinanceirasUseCase {
    private static final ZoneId FUSO_FAZENDA = ZoneId.of("America/Bahia");
    private final LancamentoFinanceiroRepository repository;
    private final Clock relogio;

    public ConsultarPendenciasFinanceirasUseCase(LancamentoFinanceiroRepository repository, Clock relogio) {
        this.repository = repository;
        this.relogio = relogio;
    }

    public Pagina<LancamentoFinanceiro> executar(int pagina, int tamanho, TipoLancamentoFinanceiro tipo,
            Integer ano, Integer mes, Boolean vencidas, String categoria, TipoDeCusto tipoDeCusto, UUID referenciaId) {
        var filtro = FiltrosConsultaFinanceira.validar(pagina, tamanho, tipo, SituacaoFinanceira.PENDENTE,
                ano, mes, null, categoria, tipoDeCusto, referenciaId);
        var hoje = LocalDate.ofInstant(relogio.instant(), FUSO_FAZENDA);
        return repository.consultarPendencias(pagina, tamanho, filtro, hoje, vencidas);
    }
}
