package com.br.application.rest;

import com.br.application.dto.ResumoFinanceiroResponse;
import com.br.usecase.financeiro.ConsultarResumoFinanceiroUseCase;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import static com.br.application.rest.ParametrosConsultaFinanceira.inteiroOpcional;

@RestController
@RequestMapping("/api/v1/financeiro/resumo")
public class ResumoFinanceiroController {
    private final ConsultarResumoFinanceiroUseCase consultar;

    public ResumoFinanceiroController(ConsultarResumoFinanceiroUseCase consultar) {
        this.consultar = consultar;
    }

    @GetMapping
    public ResumoFinanceiroResponse consultar(@RequestParam String ano, @RequestParam(required = false) String mes) {
        return ResumoFinanceiroResponse.from(consultar.executar(inteiroOpcional(ano, "ano"), inteiroOpcional(mes, "mês")));
    }
}
