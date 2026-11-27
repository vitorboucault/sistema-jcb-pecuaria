package com.br.usecase.financeiro;

import com.br.core.domain.enums.BaseDataFinanceira;
import com.br.core.domain.enums.CategoriaDespesa;
import com.br.core.domain.enums.CategoriaReceita;
import com.br.core.domain.enums.TipoDeCusto;
import com.br.core.domain.enums.interfaces.CategoriaFinanceira;
import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.model.FiltroLancamentoFinanceiro;
import com.br.core.domain.model.PeriodoFinanceiro;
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
        if (pagina < 0) {
            throw new IllegalArgumentException("A página não pode ser negativa.");
        }
        if (tamanho < 1 || tamanho > 100) {
            throw new IllegalArgumentException("O tamanho da página deve estar entre 1 e 100.");
        }
        if (ano == null && (mes != null || baseData != null)) {
            throw new IllegalArgumentException("Informe o ano para consultar por mês ou base temporal.");
        }

        var periodo = ano == null ? null : PeriodoFinanceiro.de(ano, mes);
        var base = baseData == null ? BaseDataFinanceira.REFERENCIA : baseData;
        if (referenciaId != null && (tipoDeCusto == null || tipoDeCusto == TipoDeCusto.GERAL)) {
            throw new IllegalArgumentException("Informe ANIMAL, LOTE ou PASTO ao filtrar pela referência do centro de custo.");
        }

        var categoriaResolvida = resolverCategoria(categoria);
        if (categoriaResolvida != null) {
            var tipoDaCategoria = categoriaResolvida instanceof CategoriaDespesa
                    ? TipoLancamentoFinanceiro.DESPESA : TipoLancamentoFinanceiro.RECEITA;
            if (tipo != null && tipo != tipoDaCategoria) {
                throw new IllegalArgumentException("Categoria incompatível com o tipo financeiro.");
            }
            tipo = tipoDaCategoria;
        }
        var filtro = new FiltroLancamentoFinanceiro(periodo, base, tipo, situacao, categoriaResolvida,
                tipoDeCusto, referenciaId);
        return repository.listar(pagina, tamanho, filtro);
    }

    private static CategoriaFinanceira resolverCategoria(String nome) {
        if (nome == null) return null;
        for (var categoria : CategoriaDespesa.values()) {
            if (categoria.name().equals(nome)) return categoria;
        }
        for (var categoria : CategoriaReceita.values()) {
            if (categoria.name().equals(nome)) return categoria;
        }
        throw new IllegalArgumentException("Categoria financeira inválida.");
    }
}
