package com.br.core.domain.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Conteúdo normalizado da operação, independente de identidade e metadados. */
public record ConteudoFinanceiro(String tipo, String descricao, BigDecimal valor, String categoria,
        LocalDate dataReferencia, LocalDate dataVencimento, String situacao, LocalDate dataEfetivacao,
        String tipoDeCusto, UUID referenciaId) {
    public static ConteudoFinanceiro from(LancamentoFinanceiro l) {
        return new ConteudoFinanceiro(l.getTipo().name(), l.getDescricao(), l.getValor(),
                ((Enum<?>) l.getCategoria()).name(), l.getDataReferencia(), l.getDataVencimento(),
                l.getSituacao().name(), l.getDataEfetivacao(), l.getTipoDeCusto().name(), l.getReferenciaId());
    }
}
