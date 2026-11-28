package com.br.application.rest;

import com.br.application.dto.LancamentoFinanceiroResponse;
import com.br.core.domain.enums.TipoLancamentoFinanceiro;
import com.br.core.domain.model.Pagina;
import com.br.usecase.financeiro.ConsultarPendenciasFinanceirasUseCase;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import static com.br.application.rest.ParametrosConsultaFinanceira.inteiroOpcional;
import static com.br.application.rest.ParametrosConsultaFinanceira.referenciaOpcional;
import static com.br.application.rest.ParametrosConsultaFinanceira.tipoDeCustoOpcional;

@RestController
@RequestMapping("/api/v1/financeiro/pendencias")
public class PendenciasFinanceirasController {
    private final ConsultarPendenciasFinanceirasUseCase consultar;

    public PendenciasFinanceirasController(ConsultarPendenciasFinanceirasUseCase consultar) {
        this.consultar = consultar;
    }

    @GetMapping
    public Pagina<LancamentoFinanceiroResponse> listar(
            @RequestParam(defaultValue = "0") int pagina,
            @RequestParam(defaultValue = "20") int tamanho,
            @RequestParam(required = false) TipoLancamentoFinanceiro tipo,
            @RequestParam(required = false) String ano,
            @RequestParam(required = false) String mes,
            @RequestParam(required = false) String vencidas,
            @RequestParam(required = false) String categoria,
            @RequestParam(required = false) String tipoDeCusto,
            @RequestParam(required = false) String referenciaId) {
        var resultado = consultar.executar(pagina, tamanho, tipo, inteiroOpcional(ano, "ano"),
                inteiroOpcional(mes, "mês"), vencidasOpcional(vencidas), categoria,
                tipoDeCustoOpcional(tipoDeCusto), referenciaOpcional(referenciaId));
        return new Pagina<>(resultado.conteudo().stream().map(LancamentoFinanceiroResponse::from).toList(),
                resultado.numeroPagina(), resultado.tamanhoPagina(), resultado.totalElementos(), resultado.totalPaginas());
    }

    private static Boolean vencidasOpcional(String valor) {
        if (valor == null) return null;
        if ("true".equalsIgnoreCase(valor)) return true;
        if ("false".equalsIgnoreCase(valor)) return false;
        throw new IllegalArgumentException("Informe true ou false para vencidas.");
    }
}
