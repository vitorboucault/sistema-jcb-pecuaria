package com.br.usecase.financeiro;

import com.br.core.domain.model.PeriodoFinanceiro;
import com.br.core.domain.model.ResumoFinanceiro;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ConsultarResumoFinanceiroUseCaseTest {
    @ParameterizedTest
    @CsvSource({
            "2027-02-01T02:59:59Z,2027-01-31,1,0.30,0.10,0.20",
            "2027-02-01T03:00:00Z,2027-02-01,,0.10,0.30,-0.20",
            "2027-02-01T03:00:00Z,2027-02-01,1,0.30,0.30,0.00"
    })
    @DisplayName("@spec:AC-708 Usa o dia civil de Bahia e calcula o resultado exclusivamente sobre o caixa")
    void calculaResultado(Instant instante, LocalDate hoje, Integer mes, BigDecimal receitas,
            BigDecimal despesas, BigDecimal resultado) {
        var repository = mock(LancamentoFinanceiroRepository.class);
        var relogio = Clock.fixed(instante, ZoneOffset.UTC);
        var periodo = PeriodoFinanceiro.de(2027, mes);
        var indicadores = new ResumoFinanceiro.Indicadores(receitas, despesas, new BigDecimal("200"),
                new BigDecimal("500"), BigDecimal.TEN, BigDecimal.ONE);
        when(repository.consolidarResumo(periodo, hoje)).thenReturn(indicadores);

        assertThat(new ConsultarResumoFinanceiroUseCase(repository, relogio).executar(2027, mes))
                .isEqualTo(new ResumoFinanceiro(periodo, indicadores, resultado));
    }

    @ParameterizedTest
    @CsvSource({",", ",1", "0,", "-1,", "10000,", "2027,0", "2027,13"})
    void rejeitaPeriodoInvalidoAntesDeConsultar(Integer ano, Integer mes) {
        var repository = mock(LancamentoFinanceiroRepository.class);
        var relogio = mock(Clock.class);
        var consultar = new ConsultarResumoFinanceiroUseCase(repository, relogio);

        assertThatIllegalArgumentException().isThrownBy(() -> consultar.executar(ano, mes));
        verifyNoInteractions(repository, relogio);
    }
}
