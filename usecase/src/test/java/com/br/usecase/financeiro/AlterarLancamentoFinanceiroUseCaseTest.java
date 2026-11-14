package com.br.usecase.financeiro;

import com.br.core.domain.enums.*;
import com.br.core.domain.model.*;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import com.br.usecase.exception.LancamentoFinanceiroNaoEncontradoException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import static com.br.core.domain.model.CampoAtualizacao.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class AlterarLancamentoFinanceiroUseCaseTest {
    private LancamentoFinanceiro lancamento() {
        return new LancamentoFinanceiro(TipoLancamentoFinanceiro.DESPESA, "Energia", BigDecimal.TEN,
                CategoriaDespesa.ENERGIA, LocalDate.of(2025, 1, 10), null,
                SituacaoFinanceira.PENDENTE, null, TipoDeCusto.GERAL, null);
    }
    private CorrecaoFinanceira correcao() {
        return new CorrecaoFinanceira(de("Corrigida"), ausente(), ausente(), ausente(), ausente(),
                ausente(), ausente(), ausente(), ausente());
    }

    @Test
    @DisplayName("@spec:AC-711 Correção valida centro e salva com ação e motivo após adquirir bloqueio")
    void corrige() {
        var repo = mock(LancamentoFinanceiroRepository.class);
        var cadastro = mock(RegistrarLancamentoFinanceiroUseCase.class);
        var l = lancamento();
        when(repo.buscarPorIdParaAtualizacao(l.getId())).thenReturn(Optional.of(l));
        when(repo.salvarAuditado(any(), eq("CORRECAO"), eq("Ajuste"))).thenAnswer(i -> i.getArgument(0));
        var resultado = new CorrigirLancamentoFinanceiroUseCase(repo, cadastro).executar(l.getId(), 0, " Ajuste ", correcao());
        var ordem = inOrder(repo, cadastro);
        ordem.verify(repo).buscarPorIdParaAtualizacao(l.getId());
        ordem.verify(cadastro).validarCentro(resultado);
        ordem.verify(repo).salvarAuditado(resultado, "CORRECAO", "Ajuste");
        assertThat(resultado.getDescricao()).isEqualTo("Corrigida");
    }

    @Test
    @DisplayName("@spec:AC-711 Versão antiga e centro inexistente impedem gravação auditada")
    void falhasNaoSalvam() {
        var repo = mock(LancamentoFinanceiroRepository.class);
        var cadastro = mock(RegistrarLancamentoFinanceiroUseCase.class);
        var l = lancamento();
        when(repo.buscarPorIdParaAtualizacao(l.getId())).thenReturn(Optional.of(l));
        var useCase = new CorrigirLancamentoFinanceiroUseCase(repo, cadastro);
        assertThatThrownBy(() -> useCase.executar(l.getId(), 2, "Ajuste", correcao())).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(cadastro);
        doThrow(new IllegalArgumentException("Centro inexistente")).when(cadastro).validarCentro(any());
        assertThatThrownBy(() -> useCase.executar(l.getId(), 0, "Ajuste", correcao())).isInstanceOf(IllegalArgumentException.class);
        verify(repo, never()).salvarAuditado(any(), any(), any());
    }

    @Test
    @DisplayName("@spec:AC-711 Exclusão exige versão e repetições não geram nova escrita")
    void excluiUmaVez() {
        var repo = mock(LancamentoFinanceiroRepository.class);
        var l = lancamento();
        when(repo.buscarPorIdParaAtualizacao(l.getId())).thenReturn(Optional.of(l));
        var useCase = new ExcluirLancamentoFinanceiroUseCase(repo);
        useCase.executar(l.getId(), 0, "Duplicado");
        verify(repo).excluirLogicamente(l, "Duplicado");
        var excluido = l.comMetadados(new MetadadosFinanceiros(3, null, Instant.now(), null, null, null, null, null, null, List.of()));
        when(repo.buscarPorIdParaAtualizacao(l.getId())).thenReturn(Optional.of(excluido));
        useCase.executar(l.getId(), 0, "Duplicado");
        verify(repo, times(1)).excluirLogicamente(any(), any());
        assertThatThrownBy(() -> useCase.executar(l.getId(), 0, " ")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("@spec:AC-711 Histórico inclui excluídos; recurso ausente mantém erro específico")
    void historicoEInexistencia() {
        var repo = mock(LancamentoFinanceiroRepository.class);
        var l = lancamento();
        when(repo.buscarIncluindoExcluido(l.getId())).thenReturn(Optional.of(l));
        assertThat(new ConsultarHistoricoFinanceiroUseCase(repo).executar(l.getId())).isEmpty();
        assertThatThrownBy(() -> new ConsultarHistoricoFinanceiroUseCase(repo).executar(UUID.randomUUID()))
                .isInstanceOf(LancamentoFinanceiroNaoEncontradoException.class);
        assertThatThrownBy(() -> new ExcluirLancamentoFinanceiroUseCase(repo).executar(l.getId(), 0, "Motivo"))
                .isInstanceOf(LancamentoFinanceiroNaoEncontradoException.class);
    }
}
