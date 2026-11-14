package com.br.application.dto;

import com.br.core.domain.model.*;
import com.br.core.domain.enums.*;
import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonSetter;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public class CorrigirLancamentoFinanceiroRequest {
    @NotNull @PositiveOrZero private Long versao;
    @NotBlank private String motivo;
    public Long getVersao() { return versao; }
    public void setVersao(Long versao) { this.versao = versao; }
    public String getMotivo() { return motivo; }
    public void setMotivo(String motivo) { this.motivo = motivo; }
    private CampoAtualizacao<String> descricao = CampoAtualizacao.ausente();
    @JsonSetter("descricao")
    public void setDescricao(String valor) { this.descricao = CampoAtualizacao.de(valor); }
    private CampoAtualizacao<BigDecimal> valor = CampoAtualizacao.ausente();
    @JsonSetter("valor")
    public void setValor(BigDecimal valor) { this.valor = CampoAtualizacao.de(valor); }
    private CampoAtualizacao<String> categoria = CampoAtualizacao.ausente();
    @JsonSetter("categoria")
    public void setCategoria(String valor) { this.categoria = CampoAtualizacao.de(valor); }
    private CampoAtualizacao<LocalDate> dataReferencia = CampoAtualizacao.ausente();
    @JsonSetter("dataReferencia")
    public void setDataReferencia(LocalDate valor) { this.dataReferencia = CampoAtualizacao.de(valor); }
    private CampoAtualizacao<LocalDate> dataVencimento = CampoAtualizacao.ausente();
    @JsonSetter("dataVencimento")
    public void setDataVencimento(LocalDate valor) { this.dataVencimento = CampoAtualizacao.de(valor); }
    private CampoAtualizacao<SituacaoFinanceira> situacao = CampoAtualizacao.ausente();
    @JsonSetter("situacao")
    public void setSituacao(SituacaoFinanceira valor) { this.situacao = CampoAtualizacao.de(valor); }
    private CampoAtualizacao<LocalDate> dataEfetivacao = CampoAtualizacao.ausente();
    @JsonSetter("dataEfetivacao")
    public void setDataEfetivacao(LocalDate valor) { this.dataEfetivacao = CampoAtualizacao.de(valor); }
    private CampoAtualizacao<TipoDeCusto> tipoDeCusto = CampoAtualizacao.ausente();
    @JsonSetter("tipoDeCusto")
    public void setTipoDeCusto(TipoDeCusto valor) { this.tipoDeCusto = CampoAtualizacao.de(valor); }
    private CampoAtualizacao<UUID> referenciaId = CampoAtualizacao.ausente();
    @JsonSetter("referenciaId")
    public void setReferenciaId(UUID valor) { this.referenciaId = CampoAtualizacao.de(valor); }
    @JsonAnySetter
    public void rejeitarCampo(String campo, Object valor) { throw new IllegalArgumentException("Campo não corrigível."); }
    public CorrecaoFinanceira toCommand() {
        return new CorrecaoFinanceira(descricao, valor, categoria, dataReferencia, dataVencimento, situacao, dataEfetivacao, tipoDeCusto, referenciaId);
    }
}
