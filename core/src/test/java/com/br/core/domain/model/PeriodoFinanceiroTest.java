package com.br.core.domain.model;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.*;

class PeriodoFinanceiroTest {
    @ParameterizedTest
    @CsvSource({
            "2027,,2027-01-01,2027-12-31",
            "2027,2,2027-02-01,2027-02-28",
            "2028,2,2028-02-01,2028-02-29",
            "2027,4,2027-04-01,2027-04-30",
            "2027,12,2027-12-01,2027-12-31",
            "2028,1,2028-01-01,2028-01-31",
            "9999,,9999-01-01,9999-12-31"
    })
    void calculaLimitesInclusivos(int ano, Integer mes, LocalDate inicio, LocalDate fim) {
        assertThat(PeriodoFinanceiro.de(ano, mes)).isEqualTo(new PeriodoFinanceiro(inicio, fim));
    }

    @ParameterizedTest
    @CsvSource({"0,", "-1,", "10000,", "2027,0", "2027,-1", "2027,13"})
    void rejeitaAnoOuMesInvalido(int ano, Integer mes) {
        assertThatIllegalArgumentException().isThrownBy(() -> PeriodoFinanceiro.de(ano, mes));
    }

    @Test
    void rejeitaLimitesAusentesOuInvertidos() {
        var inicio = LocalDate.of(2027, 12, 31);
        var fim = inicio.plusDays(1);
        assertThatIllegalArgumentException().isThrownBy(() -> new PeriodoFinanceiro(fim, inicio));
        assertThatIllegalArgumentException().isThrownBy(() -> new PeriodoFinanceiro(null, fim));
        assertThatIllegalArgumentException().isThrownBy(() -> new PeriodoFinanceiro(inicio, null));
    }
}
