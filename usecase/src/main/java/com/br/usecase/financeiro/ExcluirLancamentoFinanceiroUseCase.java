package com.br.usecase.financeiro;

import com.br.core.domain.model.LancamentoFinanceiro;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import com.br.usecase.exception.LancamentoFinanceiroNaoEncontradoException;
import jakarta.inject.Named;
import jakarta.transaction.Transactional;
import java.util.UUID;

@Named
public class ExcluirLancamentoFinanceiroUseCase {
    private final LancamentoFinanceiroRepository repository;
    public ExcluirLancamentoFinanceiroUseCase(LancamentoFinanceiroRepository repository) { this.repository = repository; }
    @Transactional
    public void executar(UUID id, long versao, String motivo) {
        motivo = LancamentoFinanceiro.validarMotivo(motivo);
        var atual = repository.buscarPorIdParaAtualizacao(id).orElseThrow(LancamentoFinanceiroNaoEncontradoException::new);
        if (atual.getMetadados().excluidoEm() != null) return;
        atual.exigirVersao(versao);
        repository.excluirLogicamente(atual, motivo);
    }
}
