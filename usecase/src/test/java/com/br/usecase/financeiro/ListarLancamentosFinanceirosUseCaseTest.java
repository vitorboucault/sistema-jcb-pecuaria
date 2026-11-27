package com.br.usecase.financeiro;

import com.br.core.domain.enums.BaseDataFinanceira;
import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.model.FiltroLancamentoFinanceiro;
import com.br.core.domain.model.PeriodoFinanceiro;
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
        var filtro = new FiltroLancamentoFinanceiro(null, BaseDataFinanceira.REFERENCIA,
                TipoLancamentoFinanceiro.RECEITA, SituacaoFinanceira.PENDENTE);
        when(repository.listar(pagina, tamanho, filtro)).thenReturn(resultado);
        assertThat(new ListarLancamentosFinanceirosUseCase(repository).executar(pagina, tamanho,
                TipoLancamentoFinanceiro.RECEITA, SituacaoFinanceira.PENDENTE, null, null, null)).isSameAs(resultado);
        verify(repository).listar(pagina, tamanho, filtro);
        verifyNoMoreInteractions(repository);
    }

    @Test
    @DisplayName("@spec:AC-718 Filtros ausentes permitem consulta geral")
    void filtrosOpcionais() {
        var repository = mock(LancamentoFinanceiroRepository.class);
        new ListarLancamentosFinanceirosUseCase(repository).executar(0, 20, null, null, null, null, null);
        verify(repository).listar(0, 20, new FiltroLancamentoFinanceiro(null, BaseDataFinanceira.REFERENCIA, null, null));
        verifyNoMoreInteractions(repository);
    }

    @ParameterizedTest
    @CsvSource({"-1,20", "0,0", "0,-1", "0,101"})
    @DisplayName("@spec:AC-718 Paginação inválida é rejeitada antes de consultar a porta")
    void rejeitaLimites(int pagina, int tamanho) {
        var repository = mock(LancamentoFinanceiroRepository.class);
        assertThatThrownBy(() -> new ListarLancamentosFinanceirosUseCase(repository).executar(pagina, tamanho, null, null, null, null, null))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(repository);
    }

    @ParameterizedTest
    @CsvSource({"2,,REFERENCIA", ",EFETIVACAO,EFETIVACAO"})
    void encaminhaPeriodoEBase(Integer mes, BaseDataFinanceira solicitada, BaseDataFinanceira esperada) {
        var repository = mock(LancamentoFinanceiroRepository.class);
        new ListarLancamentosFinanceirosUseCase(repository).executar(1, 10,
                TipoLancamentoFinanceiro.DESPESA, SituacaoFinanceira.EFETIVADO, 2028, mes, solicitada);
        verify(repository).listar(1, 10, new FiltroLancamentoFinanceiro(PeriodoFinanceiro.de(2028, mes),
                esperada, TipoLancamentoFinanceiro.DESPESA, SituacaoFinanceira.EFETIVADO));
        verifyNoMoreInteractions(repository);
    }

    @ParameterizedTest
    @CsvSource({",2,", ",,REFERENCIA", ",,EFETIVACAO", "0,,", "10000,,", "2028,13,"})
    void rejeitaParametrosTemporaisAntesDeConsultar(Integer ano, Integer mes, BaseDataFinanceira base) {
        var repository = mock(LancamentoFinanceiroRepository.class);
        assertThatIllegalArgumentException().isThrownBy(() -> new ListarLancamentosFinanceirosUseCase(repository)
                .executar(0, 20, null, null, ano, mes, base));
        verifyNoInteractions(repository);
    }
}
