package com.br.usecase.financeiro;

import com.br.core.domain.enums.BaseDataFinanceira;
import com.br.core.domain.enums.CategoriaReceita;
import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.enums.TipoDeCusto;
import com.br.core.domain.enums.TipoLancamentoFinanceiro;
import com.br.core.domain.model.FiltroLancamentoFinanceiro;
import com.br.core.domain.model.LancamentoFinanceiro;
import com.br.core.domain.model.Pagina;
import com.br.core.domain.model.PeriodoFinanceiro;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ConsultarPendenciasFinanceirasUseCaseTest {
    @ParameterizedTest
    @CsvSource({"2025-02-01T02:59:59Z,2025-01-31", "2025-02-01T03:00:00Z,2025-02-01"})
    @DisplayName("@spec:AC-709 Usa o dia civil de Bahia e encaminha os filtros da consulta")
    void usaDiaCivilDeBahia(Instant instante, LocalDate hoje) {
        var repository = mock(LancamentoFinanceiroRepository.class);
        var relogio = Clock.fixed(instante, ZoneOffset.UTC);
        var centro = UUID.randomUUID();
        var filtro = new FiltroLancamentoFinanceiro(PeriodoFinanceiro.de(2025, 1), BaseDataFinanceira.REFERENCIA,
                TipoLancamentoFinanceiro.RECEITA, SituacaoFinanceira.PENDENTE, CategoriaReceita.VENDA_LEITE,
                TipoDeCusto.LOTE, centro);
        var resultado = new Pagina<LancamentoFinanceiro>(List.of(), 1, 10, 0, 0);
        when(repository.consultarPendencias(1, 10, filtro, hoje, true)).thenReturn(resultado);

        assertThat(new ConsultarPendenciasFinanceirasUseCase(repository, relogio)
                .executar(1, 10, null, 2025, 1, true, "VENDA_LEITE", TipoDeCusto.LOTE, centro))
                .isSameAs(resultado);
        verify(repository).consultarPendencias(1, 10, filtro, hoje, true);
    }

    @Test
    void preservaAusenciaDePeriodoEDeFiltroDeVencimento() {
        var repository = mock(LancamentoFinanceiroRepository.class);
        var relogio = Clock.fixed(Instant.parse("2025-02-01T03:00:00Z"), ZoneOffset.UTC);
        new ConsultarPendenciasFinanceirasUseCase(repository, relogio)
                .executar(0, 20, null, null, null, null, null, null, null);
        verify(repository).consultarPendencias(0, 20, new FiltroLancamentoFinanceiro(null,
                BaseDataFinanceira.REFERENCIA, null, SituacaoFinanceira.PENDENTE, null, null, null),
                LocalDate.of(2025, 2, 1), null);
    }

    @ParameterizedTest
    @CsvSource({"-1,20,,,,,false", "0,101,,,,,false", "0,20,2,,,,false",
            "0,20,,RECEITA,NUTRICAO,,false", "0,20,,,,GERAL,true", "0,20,,,,,true"})
    void rejeitaFiltrosInvalidosAntesDoRepositorio(int pagina, int tamanho, Integer mes,
            TipoLancamentoFinanceiro tipo, String categoria, TipoDeCusto centro, boolean comReferencia) {
        var repository = mock(LancamentoFinanceiroRepository.class);
        var relogio = mock(Clock.class);
        var consulta = new ConsultarPendenciasFinanceirasUseCase(repository, relogio);
        assertThatIllegalArgumentException().isThrownBy(() -> consulta.executar(pagina, tamanho, tipo, null, mes,
                false, categoria, centro, comReferencia ? UUID.randomUUID() : null));
        verifyNoInteractions(repository, relogio);
    }
}
