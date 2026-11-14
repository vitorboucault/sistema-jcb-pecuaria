package com.br.application.dto;

import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonAnySetter;

public record ExcluirLancamentoFinanceiroRequest(@NotBlank String motivo, @NotNull @PositiveOrZero Long versao) {
    @JsonAnySetter
    public void rejeitarCampo(String campo, Object valor) { throw new IllegalArgumentException("Campo não permitido na exclusão."); }
}
