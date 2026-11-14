package com.br.usecase.financeiro;

import com.br.core.domain.model.EventoFinanceiro;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import com.br.usecase.exception.LancamentoFinanceiroNaoEncontradoException;
import jakarta.inject.Named;
import java.util.List;
import java.util.UUID;

@Named
public class ConsultarHistoricoFinanceiroUseCase {
    private final LancamentoFinanceiroRepository repository;
    public ConsultarHistoricoFinanceiroUseCase(LancamentoFinanceiroRepository repository) { this.repository = repository; }
    public List<EventoFinanceiro> executar(UUID id) {
        return repository.buscarIncluindoExcluido(id).orElseThrow(LancamentoFinanceiroNaoEncontradoException::new)
                .getMetadados().historico();
    }
}
