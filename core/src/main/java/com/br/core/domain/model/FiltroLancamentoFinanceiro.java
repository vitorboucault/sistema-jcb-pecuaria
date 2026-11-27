package com.br.core.domain.model;

import com.br.core.domain.enums.BaseDataFinanceira;
import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.enums.TipoLancamentoFinanceiro;
import com.br.core.domain.enums.TipoDeCusto;
import com.br.core.domain.enums.interfaces.CategoriaFinanceira;

import java.util.UUID;

public record FiltroLancamentoFinanceiro(PeriodoFinanceiro periodo, BaseDataFinanceira baseData,
                                       TipoLancamentoFinanceiro tipo, SituacaoFinanceira situacao,
                                       CategoriaFinanceira categoria, TipoDeCusto tipoDeCusto, UUID referenciaId) {
}
