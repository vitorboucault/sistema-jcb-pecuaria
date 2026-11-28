package com.br.usecase.financeiro;

import com.br.core.domain.enums.BaseDataFinanceira;
import com.br.core.domain.enums.TipoDeCusto;
import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.enums.TipoLancamentoFinanceiro;
import com.br.core.domain.model.LancamentoFinanceiro;
import com.br.core.domain.model.Pagina;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import jakarta.inject.Named;

import java.util.UUID;

@Named
public class ListarLancamentosFinanceirosUseCase {
    private final LancamentoFinanceiroRepository repository;

    public ListarLancamentosFinanceirosUseCase(LancamentoFinanceiroRepository repository) {
        this.repository = repository;
    }

    public Pagina<LancamentoFinanceiro> executar(int pagina, int tamanho,
            TipoLancamentoFinanceiro tipo, SituacaoFinanceira situacao,
            Integer ano, Integer mes, BaseDataFinanceira baseData,
            String categoria, TipoDeCusto tipoDeCusto, UUID referenciaId) {
        var filtro = FiltrosConsultaFinanceira.validar(pagina, tamanho, tipo, situacao,
                ano, mes, baseData, categoria, tipoDeCusto, referenciaId);
        return repository.listar(pagina, tamanho, filtro);
    }
}
