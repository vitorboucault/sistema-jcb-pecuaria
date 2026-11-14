package com.br.core.domain.model;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record MetadadosFinanceiros(long versao, UUID chaveOperacao, Instant excluidoEm,
        Instant criadoEm, String criadoPor, Instant atualizadoEm, String atualizadoPor,
        String origemTipo, UUID origemId, List<EventoFinanceiro> historico) {
    public MetadadosFinanceiros {
        if (versao < 0) throw new IllegalArgumentException("Versão inválida.");
        historico = List.copyOf(historico);
    }
    public static MetadadosFinanceiros inicial() {
        return new MetadadosFinanceiros(0, null, null, null, null, null, null, null, null, List.of());
    }
}
