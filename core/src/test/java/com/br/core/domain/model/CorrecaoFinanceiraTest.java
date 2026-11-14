package com.br.core.domain.model;

import com.br.core.domain.enums.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import static com.br.core.domain.model.CampoAtualizacao.*;
import static org.assertj.core.api.Assertions.*;

class CorrecaoFinanceiraTest {
    private LancamentoFinanceiro original() {
        return new LancamentoFinanceiro(TipoLancamentoFinanceiro.DESPESA, "Energia", BigDecimal.TEN,
                CategoriaDespesa.ENERGIA, LocalDate.of(2025, 1, 10), LocalDate.of(2025, 1, 20),
                SituacaoFinanceira.EFETIVADO, LocalDate.of(2025, 1, 11), TipoDeCusto.GERAL, null);
    }

    @Test
    @DisplayName("@spec:AC-711 Correção imutável preserva identidade, campos ausentes e limpa opcionais explícitos")
    void corrigePreservando() {
        var original = original();
        var correcao = new CorrecaoFinanceira(de("  Energia corrigida  "), de(new BigDecimal("20.00")),
                ausente(), ausente(), de(null), de(SituacaoFinanceira.PENDENTE), de(null), ausente(), ausente());
        var corrigido = original.corrigir(correcao);
        assertThat(corrigido.getId()).isEqualTo(original.getId());
        assertThat(corrigido.getTipo()).isEqualTo(original.getTipo());
        assertThat(corrigido.getCategoria()).isEqualTo(original.getCategoria());
        assertThat(corrigido.getDescricao()).isEqualTo("Energia corrigida");
        assertThat(corrigido.getValor()).isEqualByComparingTo("20");
        assertThat(corrigido.getDataVencimento()).isNull();
        assertThat(corrigido.getDataEfetivacao()).isNull();
        assertThat(corrigido.getDataReferencia()).isEqualTo(original.getDataReferencia());
        assertThat(original.getSituacao()).isEqualTo(SituacaoFinanceira.EFETIVADO);
        assertThat(original.getDataEfetivacao()).isNotNull();
    }

    @Test
    @DisplayName("@spec:AC-711 Correção não permite limpar campo obrigatório nem categoria incompatível")
    void validaEstadoFinal() {
        var original = original();
        assertThatThrownBy(() -> original.corrigir(new CorrecaoFinanceira(de(null), ausente(), ausente(), ausente(),
                ausente(), ausente(), ausente(), ausente(), ausente()))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> original.corrigir(new CorrecaoFinanceira(ausente(), ausente(), de("VENDA_LEITE"), ausente(),
                ausente(), ausente(), ausente(), ausente(), ausente()))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> original.corrigir(new CorrecaoFinanceira(ausente(), ausente(), ausente(), ausente(),
                ausente(), de(SituacaoFinanceira.PENDENTE), ausente(), ausente(), ausente()))).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("@spec:AC-704 @spec:AC-711 Lançamento excluído rejeita correção e confirmação")
    void bloqueiaExcluidoEVersao() {
        var excluido = original().comMetadados(new MetadadosFinanceiros(3, null, Instant.now(),
                null, null, null, null, null, null, List.of()));
        assertThatThrownBy(() -> excluido.exigirAtivo()).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> excluido.confirmarPagamento(LocalDate.of(2025, 1, 11))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> excluido.exigirVersao(2)).isInstanceOf(IllegalStateException.class);
        excluido.exigirVersao(3);
        assertThatThrownBy(() -> LancamentoFinanceiro.validarMotivo(" ")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("@spec:AC-702 Comparação idempotente usa conteúdo original mesmo após correção")
    void usaOriginal() {
        var original = original();
        var evento = new EventoFinanceiro("CADASTRO", "USUARIO:dono", Instant.now(), null,
                null, ConteudoFinanceiro.from(original), 0, null, null, null);
        var registrado = original.comMetadados(new MetadadosFinanceiros(1, UUID.randomUUID(), null,
                null, null, null, null, null, null, List.of(evento)));
        var corrigido = registrado.corrigir(new CorrecaoFinanceira(de("Nova descrição"), ausente(), ausente(),
                ausente(), ausente(), ausente(), ausente(), ausente(), ausente()));
        corrigido.exigirMesmoCadastro(original);
        assertThatThrownBy(() -> corrigido.exigirMesmoCadastro(corrigido)).isInstanceOf(IllegalStateException.class);
        assertThat(corrigido.getMetadados().historico()).containsExactly(evento);
    }
}
