package com.br.infra.persistence.adapter;

import com.br.core.domain.model.ConteudoFinanceiro;
import com.br.core.domain.model.EventoFinanceiro;
import com.br.infra.persistence.entity.DespesaEntity;
import com.br.infra.persistence.mapper.HistoricoFinanceiroJson;
import com.br.infra.persistence.mapper.LancamentoFinanceiroMapper;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.ArrayList;

@Component
public class AuditoriaFinanceira {
    private final LancamentoFinanceiroMapper mapper;
    public AuditoriaFinanceira(LancamentoFinanceiroMapper mapper) { this.mapper = mapper; }

    public void registrar(DespesaEntity entity, String acao, String motivo, ConteudoFinanceiro antes) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        String autor = auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken)
                ? "USUARIO:" + auth.getName() : "INTERNO:SISTEMA";
        var instante = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        var eventos = new ArrayList<>(HistoricoFinanceiroJson.ler(entity.getHistoricoAlteracoes()));
        eventos.add(new EventoFinanceiro(acao, autor, instante, motivo, antes,
                ConteudoFinanceiro.from(mapper.toDomain(entity)), entity.getVersao() == null ? 0 : entity.getVersao() + 1,
                entity.getOrigemTipo(), entity.getOrigemId(), entity.getExcluidoEm()));
        entity.registrarAuditoria(HistoricoFinanceiroJson.escrever(eventos), instante, autor, acao.equals("CADASTRO"));
    }
}
