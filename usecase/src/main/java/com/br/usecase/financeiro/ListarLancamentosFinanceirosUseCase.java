package com.br.usecase.financeiro;

import com.br.core.domain.enums.SituacaoFinanceira;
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
            TipoLancamentoFinanceiro tipo, SituacaoFinanceira situacao) {
        if (pagina < 0) {
            throw new IllegalArgumentException("A página não pode ser negativa.");
        }
        if (tamanho < 1 || tamanho > 100) {
            throw new IllegalArgumentException("O tamanho da página deve estar entre 1 e 100.");
        }
        return repository.listar(pagina, tamanho, tipo, situacao);
    }
}
