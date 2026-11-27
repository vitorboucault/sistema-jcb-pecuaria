package com.br.application.rest;

import com.br.application.dto.LancamentoFinanceiroResponse;
import com.br.application.dto.RegistrarLancamentoFinanceiroRequest;
import com.br.application.dto.ConfirmarLancamentoFinanceiroRequest;
import com.br.usecase.financeiro.ConfirmarPagamentoUseCase;
import com.br.usecase.financeiro.ConfirmarRecebimentoUseCase;
import com.br.usecase.financeiro.ConsultarLancamentoFinanceiroUseCase;
import com.br.usecase.financeiro.RegistrarLancamentoFinanceiroUseCase;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestParam;
import com.br.core.domain.enums.TipoLancamentoFinanceiro;
import com.br.core.domain.enums.BaseDataFinanceira;
import com.br.core.domain.enums.TipoDeCusto;
import com.br.core.domain.enums.SituacaoFinanceira;
import com.br.core.domain.model.Pagina;
import com.br.usecase.financeiro.ListarLancamentosFinanceirosUseCase;

import com.br.application.dto.CorrigirLancamentoFinanceiroRequest;
import com.br.application.dto.ExcluirLancamentoFinanceiroRequest;
import com.br.usecase.financeiro.CorrigirLancamentoFinanceiroUseCase;
import com.br.usecase.financeiro.ExcluirLancamentoFinanceiroUseCase;
import com.br.usecase.financeiro.ConsultarHistoricoFinanceiroUseCase;
import com.br.core.domain.model.EventoFinanceiro;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import java.util.List;
import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/financeiro/lancamentos")
public class FinanceiroController {
    private final RegistrarLancamentoFinanceiroUseCase registrar;
    private final ConsultarLancamentoFinanceiroUseCase consultar;
    private final ConfirmarPagamentoUseCase confirmarPagamento;
    private final ConfirmarRecebimentoUseCase confirmarRecebimento;
    private final CorrigirLancamentoFinanceiroUseCase corrigir;
    private final ExcluirLancamentoFinanceiroUseCase excluir;
    private final ConsultarHistoricoFinanceiroUseCase historico;
    private final ListarLancamentosFinanceirosUseCase listar;

    public FinanceiroController(RegistrarLancamentoFinanceiroUseCase registrar,
                                ConsultarLancamentoFinanceiroUseCase consultar,
                                ConfirmarPagamentoUseCase confirmarPagamento,
                                ConfirmarRecebimentoUseCase confirmarRecebimento,
                                CorrigirLancamentoFinanceiroUseCase corrigir, ExcluirLancamentoFinanceiroUseCase excluir,
                                ConsultarHistoricoFinanceiroUseCase historico, ListarLancamentosFinanceirosUseCase listar) {
        this.registrar = registrar;
        this.consultar = consultar;
        this.confirmarPagamento = confirmarPagamento;
        this.confirmarRecebimento = confirmarRecebimento;
        this.corrigir = corrigir; this.excluir = excluir; this.historico = historico;
        this.listar = listar;
    }

    @GetMapping("/por-chave/{chaveOperacao}")
    public ResponseEntity<LancamentoFinanceiroResponse> buscarPorChave(@PathVariable UUID chaveOperacao) {
        return ResponseEntity.ok(LancamentoFinanceiroResponse.from(consultar.executarPorChave(chaveOperacao)));
    }

    @GetMapping
    public ResponseEntity<Pagina<LancamentoFinanceiroResponse>> listar(
            @RequestParam(defaultValue = "0") int pagina,
            @RequestParam(defaultValue = "20") int tamanho,
            @RequestParam(required = false) TipoLancamentoFinanceiro tipo,
            @RequestParam(required = false) SituacaoFinanceira situacao,
            @RequestParam(required = false) String ano,
            @RequestParam(required = false) String mes,
            @RequestParam(required = false) String baseData,
            @RequestParam(required = false) String categoria,
            @RequestParam(required = false) String tipoDeCusto,
            @RequestParam(required = false) String referenciaId) {
        Integer anoConsulta = inteiroOpcional(ano, "ano");
        Integer mesConsulta = inteiroOpcional(mes, "mês");
        BaseDataFinanceira baseConsulta = baseDataOpcional(baseData);
        var resultado = listar.executar(pagina, tamanho, tipo, situacao, anoConsulta, mesConsulta, baseConsulta,
                categoria, tipoDeCustoOpcional(tipoDeCusto), referenciaOpcional(referenciaId));
        return ResponseEntity.ok(new Pagina<>(resultado.conteudo().stream()
                .map(LancamentoFinanceiroResponse::from).toList(), resultado.numeroPagina(),
                resultado.tamanhoPagina(), resultado.totalElementos(), resultado.totalPaginas()));
    }

    private static Integer inteiroOpcional(String valor, String nome) {
        if (valor == null) return null;
        try {
            return Integer.valueOf(valor);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Informe um número inteiro para " + nome + ".");
        }
    }

    private static BaseDataFinanceira baseDataOpcional(String valor) {
        if (valor == null) return null;
        try {
            return BaseDataFinanceira.valueOf(valor);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Base temporal inválida. Use REFERENCIA ou EFETIVACAO.");
        }
    }

    private static TipoDeCusto tipoDeCustoOpcional(String valor) {
        if (valor == null) return null;
        try {
            return TipoDeCusto.valueOf(valor);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Tipo de centro de custo inválido.");
        }
    }

    private static UUID referenciaOpcional(String valor) {
        if (valor == null) return null;
        try {
            var uuid = UUID.fromString(valor);
            // O parser Java também aceita alguns grupos abreviados.
            if (!uuid.toString().equalsIgnoreCase(valor)) throw new IllegalArgumentException();
            return uuid;
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("UUID da referência do centro de custo inválido.");
        }
    }

    @PostMapping
    public ResponseEntity<LancamentoFinanceiroResponse> cadastrar(@Valid @RequestBody RegistrarLancamentoFinanceiroRequest request) {
        var resultado = registrar.executar(request.toCommand(), request.chaveOperacao());
        var resposta = LancamentoFinanceiroResponse.from(resultado.lancamento());
        return ResponseEntity.status(resultado.criado() ? 201 : 200)
                .location(URI.create("/api/v1/financeiro/lancamentos/" + resposta.id())).body(resposta);
    }

    @GetMapping("/{id}")
    public ResponseEntity<LancamentoFinanceiroResponse> buscarPorId(@PathVariable UUID id) {
        return ResponseEntity.ok(LancamentoFinanceiroResponse.from(consultar.executar(id)));
    }

    @PostMapping("/{id}/pagar")
    public ResponseEntity<LancamentoFinanceiroResponse> pagar(@PathVariable UUID id,
            @Valid @RequestBody ConfirmarLancamentoFinanceiroRequest request) {
        return ResponseEntity.ok(LancamentoFinanceiroResponse.from(confirmarPagamento.executar(id, request.dataEfetivacao(), request.versao())));
    }

    @PostMapping("/{id}/receber")
    public ResponseEntity<LancamentoFinanceiroResponse> receber(@PathVariable UUID id,
            @Valid @RequestBody ConfirmarLancamentoFinanceiroRequest request) {
        return ResponseEntity.ok(LancamentoFinanceiroResponse.from(confirmarRecebimento.executar(id, request.dataEfetivacao(), request.versao())));
    }
    @PatchMapping("/{id}")
    public ResponseEntity<LancamentoFinanceiroResponse> corrigir(@PathVariable UUID id,
            @Valid @RequestBody CorrigirLancamentoFinanceiroRequest request) {
        return ResponseEntity.ok(LancamentoFinanceiroResponse.from(corrigir.executar(id, request.getVersao(), request.getMotivo(), request.toCommand())));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> excluir(@PathVariable UUID id, @Valid @RequestBody ExcluirLancamentoFinanceiroRequest request) {
        excluir.executar(id, request.versao(), request.motivo());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/historico")
    public ResponseEntity<List<EventoFinanceiro>> historico(@PathVariable UUID id) {
        return ResponseEntity.ok(historico.executar(id));
    }
}
