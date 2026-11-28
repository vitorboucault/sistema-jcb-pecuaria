package com.br.infra.persistence.adapter;

import com.br.core.domain.model.*;
import com.br.core.domain.repository.LancamentoFinanceiroRepository;
import com.br.infra.persistence.entity.DespesaEntity;
import com.br.infra.persistence.mapper.LancamentoFinanceiroMapper;
import com.br.infra.persistence.repository.SpringDataDespesaRepository;
import com.br.usecase.exception.LancamentoFinanceiroNaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.jdbc.core.JdbcTemplate;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import com.br.core.domain.enums.BaseDataFinanceira;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

@Service
public class LancamentoFinanceiroRepositoryImpl implements LancamentoFinanceiroRepository {
    private final SpringDataDespesaRepository repository;
    private final LancamentoFinanceiroMapper mapper;
    private final AuditoriaFinanceira auditoria;
    private final JdbcTemplate jdbc;

    public LancamentoFinanceiroRepositoryImpl(SpringDataDespesaRepository repository, LancamentoFinanceiroMapper mapper,
                                              AuditoriaFinanceira auditoria, JdbcTemplate jdbc) {
        this.repository = repository; this.mapper = mapper; this.auditoria = auditoria; this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<LancamentoFinanceiro> listar(int pagina, int tamanho, FiltroLancamentoFinanceiro filtro) {
        var periodo = filtro.periodo();
        var porEfetivacao = periodo != null && filtro.baseData() == BaseDataFinanceira.EFETIVACAO;
        var ordenacao = Sort.by(Sort.Order.desc(porEfetivacao ? "dataEfetivacao" : "dataTransacao"),
                Sort.Order.asc("id"));
        var paginacao = PageRequest.of(pagina, tamanho, ordenacao);
        var tipo = filtro.tipo() == null ? null : filtro.tipo().name();
        var situacao = filtro.situacao() == null ? null : filtro.situacao().name();

        var categoria = filtro.categoria() == null ? null : ((Enum<?>) filtro.categoria()).name();
        var tipoDeCusto = filtro.tipoDeCusto() == null ? null : filtro.tipoDeCusto().name();
        var referenciaId = filtro.referenciaId();

        Page<DespesaEntity> resultado;
        if (periodo == null) {
            resultado = repository.listarLancamentosAtivos(tipo, situacao, categoria, tipoDeCusto, referenciaId, paginacao);
        } else if (porEfetivacao) {
            resultado = repository.listarAtivosPorEfetivacao(periodo.inicio(), periodo.fim(), tipo, situacao, categoria, tipoDeCusto, referenciaId, paginacao);
        } else {
            resultado = repository.listarAtivosPorReferencia(periodo.inicio(), periodo.fim(), tipo, situacao, categoria, tipoDeCusto, referenciaId, paginacao);
        }
        return mapearPagina(resultado);
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<LancamentoFinanceiro> consultarPendencias(int pagina, int tamanho,
            FiltroLancamentoFinanceiro filtro, LocalDate hoje, Boolean vencidas) {
        var paginacao = PageRequest.of(pagina, tamanho);
        var periodo = filtro.periodo();
        var tipo = filtro.tipo() == null ? null : filtro.tipo().name();
        var categoria = filtro.categoria() == null ? null : ((Enum<?>) filtro.categoria()).name();
        var tipoDeCusto = filtro.tipoDeCusto() == null ? null : filtro.tipoDeCusto().name();
        var referencia = filtro.referenciaId();

        var resultado = periodo == null
                ? repository.consultarPendencias(tipo, categoria, tipoDeCusto, referencia, hoje, vencidas, paginacao)
                : repository.consultarPendenciasPorReferencia(periodo.inicio(), periodo.fim(), tipo, categoria,
                        tipoDeCusto, referencia, hoje, vencidas, paginacao);
        return mapearPagina(resultado);
    }

    @Override
    @Transactional(readOnly = true)
    public ResumoFinanceiro.Indicadores consolidarResumo(PeriodoFinanceiro periodo, LocalDate hoje) {
        var totais = repository.consolidarResumo(periodo.inicio(), periodo.fim(), hoje);
        return new ResumoFinanceiro.Indicadores(totais.getReceitasRecebidas(), totais.getDespesasPagas(),
                totais.getReceitasPendentes(), totais.getDespesasPendentes(),
                totais.getReceitasVencidas(), totais.getDespesasVencidas());
    }

    private Pagina<LancamentoFinanceiro> mapearPagina(Page<DespesaEntity> resultado) {
        return new Pagina<>(resultado.getContent().stream().map(mapper::toDomain).toList(),
                resultado.getNumber(), resultado.getSize(), resultado.getTotalElements(), resultado.getTotalPages());
    }

    @Override
    @Transactional
    public void salvar(LancamentoFinanceiro lancamento) { gravar(lancamento, null, null); }

    @Override
    @Transactional
    public LancamentoFinanceiro salvarAuditado(LancamentoFinanceiro lancamento, String acao, String motivo) {
        return gravar(lancamento, acao, motivo);
    }

    private LancamentoFinanceiro gravar(LancamentoFinanceiro l, String acao, String motivo) {
        var existente = repository.buscarPorIdParaAtualizacao(l.getId());
        DespesaEntity entity;
        ConteudoFinanceiro antes = null;
        if (existente.isPresent()) {
            entity = existente.get();
            var anterior = mapper.toDomain(entity);
            anterior.exigirAtivo();
            anterior.exigirVersao(l.getMetadados().versao());
            if (anterior.getTipo() != l.getTipo()) throw new IllegalStateException("O tipo do lançamento é imutável.");
            antes = ConteudoFinanceiro.from(anterior);
            if (acao == null) acao = anterior.getSituacao() != l.getSituacao() && l.getDataEfetivacao() != null
                    ? (l.getTipo().name().equals("DESPESA") ? "PAGAMENTO" : "RECEBIMENTO") : "ATUALIZACAO_INTERNA";
            entity.atualizarDadosDespesa(l.getDataReferencia(), l.getValor(), ((Enum<?>) l.getCategoria()).name(),
                    l.getReferenciaId(), l.getTipoDeCusto().name());
            entity.definirDadosFinanceiros(l.getDescricao(), l.getSituacao().name(), l.getDataVencimento(), l.getDataEfetivacao());
        } else {
            entity = mapper.toEntity(l);
            acao = "CADASTRO";
        }
        auditoria.registrar(entity, acao, motivo, antes);
        return mapper.toDomain(repository.saveAndFlush(entity));
    }

    @Override
    public Optional<LancamentoFinanceiro> buscarPorId(UUID id) {
        return repository.findById(id).filter(e -> e.getExcluidoEm() == null).map(mapper::toDomain);
    }

    @Override
    public Optional<LancamentoFinanceiro> buscarIncluindoExcluido(UUID id) {
        return repository.findById(id).map(mapper::toDomain);
    }

    @Override
    public Optional<LancamentoFinanceiro> buscarPorChaveOperacao(UUID chave) {
        return repository.findByChaveOperacao(chave).map(mapper::toDomain);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<LancamentoFinanceiro> buscarPorIdParaAtualizacao(UUID id) {
        return repository.buscarPorIdParaAtualizacao(id).map(mapper::toDomain);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public ResultadoCadastroFinanceiro cadastrarIdempotente(LancamentoFinanceiro l, UUID chave) {
        int inseridos = jdbc.update("""
                insert into transacao_financeira
                (id,tipo,data_transacao,valor,categoria,centro_custo_id,tipo_centro_custo,descricao,situacao,data_vencimento,data_efetivacao,chave_operacao)
                values (?,?,?,?,?,?,?,?,?,?,?,?) on conflict do nothing
                """, l.getId(), l.getTipo().name(), l.getDataReferencia(), l.getValor(), ((Enum<?>) l.getCategoria()).name(),
                l.getReferenciaId(), l.getTipoDeCusto().name(), l.getDescricao(), l.getSituacao().name(),
                l.getDataVencimento(), l.getDataEfetivacao(), chave);
        var entity = repository.findByChaveOperacao(chave).orElseThrow();
        if (inseridos == 0) {
            var atual = mapper.toDomain(entity);
            atual.exigirMesmoCadastro(l);
            return new ResultadoCadastroFinanceiro(atual, false);
        }
        auditoria.registrar(entity, "CADASTRO", null, null);
        return new ResultadoCadastroFinanceiro(mapper.toDomain(repository.saveAndFlush(entity)), true);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void excluirLogicamente(LancamentoFinanceiro l, String motivo) {
        var entity = repository.buscarPorIdParaAtualizacao(l.getId()).orElseThrow(LancamentoFinanceiroNaoEncontradoException::new);
        if (entity.getExcluidoEm() != null) return;
        var anterior = mapper.toDomain(entity);
        anterior.exigirVersao(l.getMetadados().versao());
        entity.excluir(Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS));
        auditoria.registrar(entity, "EXCLUSAO", LancamentoFinanceiro.validarMotivo(motivo), ConteudoFinanceiro.from(anterior));
        repository.saveAndFlush(entity);
    }
}
