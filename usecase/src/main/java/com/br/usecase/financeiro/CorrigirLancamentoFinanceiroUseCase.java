package com.br.usecase.financeiro;

import com.br.core.domain.model.*;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import com.br.usecase.exception.LancamentoFinanceiroNaoEncontradoException;
import jakarta.inject.Named;
import jakarta.transaction.Transactional;
import java.util.UUID;

@Named
public class CorrigirLancamentoFinanceiroUseCase {
    private final LancamentoFinanceiroRepository repository;
    private final RegistrarLancamentoFinanceiroUseCase cadastro;
    public CorrigirLancamentoFinanceiroUseCase(LancamentoFinanceiroRepository repository, RegistrarLancamentoFinanceiroUseCase cadastro) {
        this.repository = repository; this.cadastro = cadastro;
    }
    @Transactional
    public LancamentoFinanceiro executar(UUID id, long versao, String motivo, CorrecaoFinanceira correcao) {
        motivo = LancamentoFinanceiro.validarMotivo(motivo);
        var atual = repository.buscarPorIdParaAtualizacao(id).orElseThrow(LancamentoFinanceiroNaoEncontradoException::new);
        atual.exigirAtivo(); atual.exigirVersao(versao);
        var corrigido = atual.corrigir(correcao);
        cadastro.validarCentro(corrigido);
        return repository.salvarAuditado(corrigido, "CORRECAO", motivo);
    }
}
