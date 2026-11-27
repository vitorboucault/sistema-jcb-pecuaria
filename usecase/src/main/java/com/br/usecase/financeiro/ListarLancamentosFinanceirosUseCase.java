package com.br.usecase.financeiro;

import com.br.core.domain.enums.BaseDataFinanceira;
import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.model.FiltroLancamentoFinanceiro;
import com.br.core.domain.model.PeriodoFinanceiro;
import com.br.core.domain.enums.TipoLancamentoFinanceiro;
import com.br.core.domain.model.LancamentoFinanceiro;
import com.br.core.domain.model.Pagina;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import jakarta.inject.Named;

@Named
public class ListarLancamentosFinanceirosUseCase {
    private final LancamentoFinanceiroRepository repository;

    public ListarLancamentosFinanceirosUseCase(LancamentoFinanceiroRepository repository) {
        this.repository = repository;
    }

    public Pagina<LancamentoFinanceiro> executar(int pagina, int tamanho,
            TipoLancamentoFinanceiro tipo, SituacaoFinanceira situacao,
            Integer ano, Integer mes, BaseDataFinanceira baseData) {
        if (pagina < 0) {
            throw new IllegalArgumentException("A página não pode ser negativa.");
        }
        if (tamanho < 1 || tamanho > 100) {
            throw new IllegalArgumentException("O tamanho da página deve estar entre 1 e 100.");
        }
        if (ano == null && (mes != null || baseData != null)) {
            throw new IllegalArgumentException("Informe o ano para consultar por mês ou base temporal.");
        }

        var periodo = ano == null ? null : PeriodoFinanceiro.de(ano, mes);
        var base = baseData == null ? BaseDataFinanceira.REFERENCIA : baseData;
        return repository.listar(pagina, tamanho, new FiltroLancamentoFinanceiro(periodo, base, tipo, situacao));
    }
}
