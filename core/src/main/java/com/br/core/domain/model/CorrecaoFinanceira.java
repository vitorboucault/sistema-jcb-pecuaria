package com.br.core.domain.model;

import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.enums.TipoDeCusto;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record CorrecaoFinanceira(CampoAtualizacao<String> descricao, CampoAtualizacao<BigDecimal> valor,
        CampoAtualizacao<String> categoria, CampoAtualizacao<LocalDate> dataReferencia,
        CampoAtualizacao<LocalDate> dataVencimento, CampoAtualizacao<SituacaoFinanceira> situacao,
        CampoAtualizacao<LocalDate> dataEfetivacao, CampoAtualizacao<TipoDeCusto> tipoDeCusto,
        CampoAtualizacao<UUID> referenciaId) {}
