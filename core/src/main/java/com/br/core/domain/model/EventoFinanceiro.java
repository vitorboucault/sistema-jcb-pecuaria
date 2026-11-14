package com.br.core.domain.model;

import java.time.Instant;
import java.util.UUID;

public record EventoFinanceiro(String acao, String autor, Instant instante, String motivo,
        ConteudoFinanceiro antes, ConteudoFinanceiro depois, long versao,
        String origemTipo, UUID origemId, Instant excluidoEm) {}
