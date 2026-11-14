package com.br.usecase.financeiro;

import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.enums.TipoLancamentoFinanceiro;
import com.br.core.domain.model.Pagina;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import java.util.List;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class ListarLancamentosFinanceirosUseCaseTest {
    @ParameterizedTest
    @CsvSource({"0,1", "2,20", "0,100"})
    @DisplayName("@spec:AC-718 Listagem encaminha limites e filtros sem buscar todas as páginas")
    void encaminhaPaginaEFiltros(int pagina, int tamanho) {
        var repository = mock(LancamentoFinanceiroRepository.class);
        var resultado = new Pagina<com.br.core.domain.model.LancamentoFinanceiro>(List.of(), pagina, tamanho, 0, 0);
        when(repository.listar(pagina, tamanho, TipoLancamentoFinanceiro.RECEITA, SituacaoFinanceira.PENDENTE)).thenReturn(resultado);
        assertThat(new ListarLancamentosFinanceirosUseCase(repository).executar(pagina, tamanho,
                TipoLancamentoFinanceiro.RECEITA, SituacaoFinanceira.PENDENTE)).isSameAs(resultado);
        verify(repository).listar(pagina, tamanho, TipoLancamentoFinanceiro.RECEITA, SituacaoFinanceira.PENDENTE);
        verifyNoMoreInteractions(repository);
    }

    @Test
    @DisplayName("@spec:AC-718 Filtros ausentes permitem consulta geral")
    void filtrosOpcionais() {
        var repository = mock(LancamentoFinanceiroRepository.class);
        new ListarLancamentosFinanceirosUseCase(repository).executar(0, 20, null, null);
        verify(repository).listar(0, 20, null, null);
        verifyNoMoreInteractions(repository);
    }

    @ParameterizedTest
    @CsvSource({"-1,20", "0,0", "0,-1", "0,101"})
    @DisplayName("@spec:AC-718 Paginação inválida é rejeitada antes de consultar a porta")
    void rejeitaLimites(int pagina, int tamanho) {
        var repository = mock(LancamentoFinanceiroRepository.class);
        assertThatThrownBy(() -> new ListarLancamentosFinanceirosUseCase(repository).executar(pagina, tamanho, null, null))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(repository);
    }
}
