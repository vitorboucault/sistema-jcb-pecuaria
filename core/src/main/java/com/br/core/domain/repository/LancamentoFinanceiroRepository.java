package com.br.core.domain.repository;

import com.br.core.domain.model.LancamentoFinanceiro;
import com.br.core.domain.model.ResultadoCadastroFinanceiro;
import com.br.core.domain.model.Pagina;
import com.br.core.domain.model.FiltroLancamentoFinanceiro;
import com.br.core.domain.model.PeriodoFinanceiro;
import com.br.core.domain.model.ResumoFinanceiro;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

public interface LancamentoFinanceiroRepository {
    /** Somente ativos, por data da base decrescente e UUID crescente. Sem período, usa referência. */
    Pagina<LancamentoFinanceiro> listar(int pagina, int tamanho, FiltroLancamentoFinanceiro filtro);

    /** Pendências ativas por vencimento crescente, nulos ao final e UUID crescente. */
    Pagina<LancamentoFinanceiro> consultarPendencias(int pagina, int tamanho,
            FiltroLancamentoFinanceiro filtro, LocalDate hoje, Boolean vencidas);

    ResumoFinanceiro.Indicadores consolidarResumo(PeriodoFinanceiro periodo, LocalDate hoje);

    void salvar(LancamentoFinanceiro lancamento);

    Optional<LancamentoFinanceiro> buscarPorId(UUID id);

    /** Requer transação ativa; mantém bloqueio exclusivo até o fim da transação. */
    Optional<LancamentoFinanceiro> buscarPorIdParaAtualizacao(UUID id);

    Optional<LancamentoFinanceiro> buscarIncluindoExcluido(UUID id);
    Optional<LancamentoFinanceiro> buscarPorChaveOperacao(UUID chave);
    ResultadoCadastroFinanceiro cadastrarIdempotente(LancamentoFinanceiro lancamento, UUID chave);
    LancamentoFinanceiro salvarAuditado(LancamentoFinanceiro lancamento, String acao, String motivo);
    void excluirLogicamente(LancamentoFinanceiro lancamento, String motivo);
}
