package com.br.core.domain.model;

import com.br.core.domain.enums.BaseDataFinanceira;
import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.enums.TipoLancamentoFinanceiro;

public record FiltroLancamentoFinanceiro(PeriodoFinanceiro periodo, BaseDataFinanceira baseData,
                                       TipoLancamentoFinanceiro tipo, SituacaoFinanceira situacao) {
}
