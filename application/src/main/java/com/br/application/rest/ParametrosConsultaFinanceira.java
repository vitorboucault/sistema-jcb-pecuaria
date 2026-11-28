package com.br.application.rest;

import com.br.core.domain.enums.TipoDeCusto;

import java.util.UUID;

final class ParametrosConsultaFinanceira {
    private ParametrosConsultaFinanceira() {}

    static Integer inteiroOpcional(String valor, String nome) {
        if (valor == null) return null;
        try {
            return Integer.valueOf(valor);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Informe um número inteiro para " + nome + ".");
        }
    }

    static TipoDeCusto tipoDeCustoOpcional(String valor) {
        if (valor == null) return null;
        try {
            return TipoDeCusto.valueOf(valor);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Tipo de centro de custo inválido.");
        }
    }

    static UUID referenciaOpcional(String valor) {
        if (valor == null) return null;
        try {
            var uuid = UUID.fromString(valor);
            // O parser Java também aceita alguns grupos abreviados.
            if (!uuid.toString().equalsIgnoreCase(valor)) throw new IllegalArgumentException();
            return uuid;
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("UUID da referência do centro de custo inválido.");
        }
    }
}
