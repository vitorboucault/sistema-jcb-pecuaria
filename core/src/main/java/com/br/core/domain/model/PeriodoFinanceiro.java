package com.br.core.domain.model;

import java.time.LocalDate;
import java.time.YearMonth;

public record PeriodoFinanceiro(LocalDate inicio, LocalDate fim) {
    public PeriodoFinanceiro {
        if (inicio == null || fim == null) {
            throw new IllegalArgumentException("Os limites do período financeiro são obrigatórios.");
        }
        validarAno(inicio.getYear());
        validarAno(fim.getYear());
        if (inicio.isAfter(fim)) {
            throw new IllegalArgumentException("O início do período não pode ser posterior ao fim.");
        }
    }

    public static PeriodoFinanceiro de(int ano, Integer mes) {
        validarAno(ano);
        if (mes == null) {
            return new PeriodoFinanceiro(LocalDate.of(ano, 1, 1), LocalDate.of(ano, 12, 31));
        }
        if (mes < 1 || mes > 12) {
            throw new IllegalArgumentException("O mês deve estar entre 1 e 12.");
        }
        var anoMes = YearMonth.of(ano, mes);
        return new PeriodoFinanceiro(anoMes.atDay(1), anoMes.atEndOfMonth());
    }

    private static void validarAno(int ano) {
        if (ano < 1 || ano > 9999) {
            throw new IllegalArgumentException("O ano deve estar entre 1 e 9999.");
        }
    }
}
