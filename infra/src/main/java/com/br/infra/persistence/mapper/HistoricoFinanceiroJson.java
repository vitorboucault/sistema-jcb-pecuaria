package com.br.infra.persistence.mapper;

import com.br.core.domain.model.EventoFinanceiro;
import tools.jackson.databind.json.JsonMapper;
import java.util.List;

public final class HistoricoFinanceiroJson {
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private HistoricoFinanceiroJson() {}
    public static List<EventoFinanceiro> ler(String json) {
        return List.of(JSON.readValue(json, EventoFinanceiro[].class));
    }
    public static String escrever(List<EventoFinanceiro> eventos) { return JSON.writeValueAsString(eventos); }
}
