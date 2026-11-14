package com.br.infra.persistence.adapter;

import com.br.core.domain.model.Despesa;
import com.br.core.domain.model.Pagina;
import com.br.core.domain.repository.DespesaRepository;
import com.br.infra.persistence.entity.DespesaEntity;
import com.br.infra.persistence.mapper.DespesaMapper;
import com.br.infra.persistence.repository.SpringDataDespesaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class DespesaRepositoryImpl implements DespesaRepository {

    private final SpringDataDespesaRepository springDataRepository;
    private final DespesaMapper mapper;
    private final AuditoriaFinanceira auditoria;
    private final com.br.infra.persistence.mapper.LancamentoFinanceiroMapper financeiroMapper;
    private final com.br.core.domain.repository.LancamentoFinanceiroRepository financeiro;

    public DespesaRepositoryImpl(SpringDataDespesaRepository springDataRepository, DespesaMapper mapper,
                                 AuditoriaFinanceira auditoria, com.br.infra.persistence.mapper.LancamentoFinanceiroMapper financeiroMapper,
                                 com.br.core.domain.repository.LancamentoFinanceiroRepository financeiro) {
        this.springDataRepository = springDataRepository;
        this.mapper = mapper;
        this.auditoria = auditoria; this.financeiroMapper = financeiroMapper; this.financeiro = financeiro;
    }

    @Override
    @Transactional
    public void salvar(Despesa despesa) {
        var existenteAntes = springDataRepository.buscarPorIdParaAtualizacao(despesa.getId());
        var antes = existenteAntes.map(financeiroMapper::toDomain).orElse(null);
        if (antes != null) antes.exigirAtivo();
        DespesaEntity entity = existenteAntes.map(existente -> {
            if (!"DESPESA".equals(existente.getTipo())) {
                throw new IllegalArgumentException("Receita não pode ser salva pela visão Despesa.");
            }
            existente.atualizarDadosDespesa(despesa.getDataOcorrencia(), despesa.getValor(),
                    despesa.getCategoria().name(), despesa.getReferenciaId(), despesa.getTipoCentroCusto().name());
            return existente;
        }).orElseGet(() -> mapper.toEntity(despesa));
        financeiroMapper.toDomain(entity); // Valida o estado completo também nas operações internas.
        auditoria.registrar(entity, antes == null ? "CADASTRO" : "CORRECAO_INTERNA",
                antes == null ? null : "Atualização pela operação interna de despesa",
                antes == null ? null : com.br.core.domain.model.ConteudoFinanceiro.from(antes));
        springDataRepository.saveAndFlush(entity);
    }

    @Override
    @Transactional
    public void excluirPorId(UUID id) { excluirPorId(id, "Exclusão interna de despesa"); }

    @Override
    @Transactional
    public void excluirPorId(UUID id, String motivo) {
        springDataRepository.buscarPorIdParaAtualizacao(id)
                .filter(entity -> "DESPESA".equals(entity.getTipo()))
                .ifPresent(entity -> financeiro.excluirLogicamente(financeiroMapper.toDomain(entity), motivo));
    }

    @Override
    public List<Despesa> buscarPorLote(UUID loteId) {
        return springDataRepository.findByTipoAndCentroCustoIdAndTipoCentroCustoAndExcluidoEmIsNull("DESPESA", loteId, "LOTE").stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public List<Despesa> buscarPorAnimal(UUID animalId) {
        return springDataRepository.findByTipoAndCentroCustoIdAndTipoCentroCustoAndExcluidoEmIsNull("DESPESA", animalId, "ANIMAL").stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public List<Despesa> buscarPorPeriodo(LocalDate inicio, LocalDate fim) {
        return springDataRepository.findByTipoAndDataTransacaoBetweenAndExcluidoEmIsNull("DESPESA", inicio, fim).stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public BigDecimal somarDespesasNoPeriodo(LocalDate inicio, LocalDate fim) {
        return springDataRepository.somarDespesasNoPeriodo(inicio, fim);
    }
    @Override
    public Pagina<Despesa> buscarTodosPaginado(int pagina, int tamanho) {
        PageRequest pageRequest = PageRequest.of(pagina, tamanho);
        Page<DespesaEntity> pageResult = springDataRepository.findByTipoAndExcluidoEmIsNull("DESPESA", pageRequest);

        List<Despesa> despesas = pageResult.getContent().stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());

        return new Pagina<>(despesas, pageResult.getNumber(), pageResult.getSize(), pageResult.getTotalElements(), pageResult.getTotalPages());
    }

    @Override
    public boolean existePorAnimalId(UUID animalId) {
        return springDataRepository.existsByTipoAndCentroCustoIdAndTipoCentroCustoAndExcluidoEmIsNull("DESPESA", animalId, "ANIMAL");
    }
}
