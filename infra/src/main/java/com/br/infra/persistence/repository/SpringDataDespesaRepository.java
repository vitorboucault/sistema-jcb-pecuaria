package com.br.infra.persistence.repository;

import com.br.infra.persistence.entity.DespesaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;


import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SpringDataDespesaRepository extends JpaRepository<DespesaEntity, UUID> {
    Optional<DespesaEntity> findByChaveOperacao(UUID chaveOperacao);

    @Query("""
            SELECT d FROM DespesaEntity d
            WHERE d.excluidoEm IS NULL
              AND (:tipo IS NULL OR d.tipo = :tipo)
              AND (:situacao IS NULL OR d.situacao = :situacao)
              AND (:categoria IS NULL OR d.categoria = :categoria)
              AND (:tipoDeCusto IS NULL OR d.tipoCentroCusto = :tipoDeCusto)
              AND (:referenciaId IS NULL OR d.centroCustoId = :referenciaId)
            """)
    Page<DespesaEntity> listarLancamentosAtivos(@Param("tipo") String tipo, @Param("situacao") String situacao,
            @Param("categoria") String categoria, @Param("tipoDeCusto") String tipoDeCusto,
            @Param("referenciaId") UUID referenciaId, Pageable pageable);

    @Query("""
            SELECT d FROM DespesaEntity d
            WHERE d.excluidoEm IS NULL
              AND (:tipo IS NULL OR d.tipo = :tipo)
              AND (:situacao IS NULL OR d.situacao = :situacao)
              AND (:categoria IS NULL OR d.categoria = :categoria)
              AND (:tipoDeCusto IS NULL OR d.tipoCentroCusto = :tipoDeCusto)
              AND (:referenciaId IS NULL OR d.centroCustoId = :referenciaId)
              AND d.dataTransacao BETWEEN :inicio AND :fim
            """)
    Page<DespesaEntity> listarAtivosPorReferencia(@Param("inicio") LocalDate inicio, @Param("fim") LocalDate fim,
            @Param("tipo") String tipo, @Param("situacao") String situacao, @Param("categoria") String categoria,
            @Param("tipoDeCusto") String tipoDeCusto, @Param("referenciaId") UUID referenciaId, Pageable pageable);

    @Query("""
            SELECT d FROM DespesaEntity d
            WHERE d.excluidoEm IS NULL
              AND (:tipo IS NULL OR d.tipo = :tipo)
              AND (:situacao IS NULL OR d.situacao = :situacao)
              AND (:categoria IS NULL OR d.categoria = :categoria)
              AND (:tipoDeCusto IS NULL OR d.tipoCentroCusto = :tipoDeCusto)
              AND (:referenciaId IS NULL OR d.centroCustoId = :referenciaId)
              AND d.dataEfetivacao BETWEEN :inicio AND :fim
              AND d.situacao = 'EFETIVADO'
            """)
    Page<DespesaEntity> listarAtivosPorEfetivacao(@Param("inicio") LocalDate inicio, @Param("fim") LocalDate fim,
            @Param("tipo") String tipo, @Param("situacao") String situacao, @Param("categoria") String categoria,
            @Param("tipoDeCusto") String tipoDeCusto, @Param("referenciaId") UUID referenciaId, Pageable pageable);

    @Query("""
            SELECT d FROM DespesaEntity d
            WHERE d.excluidoEm IS NULL
              AND d.situacao = 'PENDENTE'
              AND (:tipo IS NULL OR d.tipo = :tipo)
              AND (:categoria IS NULL OR d.categoria = :categoria)
              AND (:tipoDeCusto IS NULL OR d.tipoCentroCusto = :tipoDeCusto)
              AND (:referenciaId IS NULL OR d.centroCustoId = :referenciaId)
              AND (:vencidas IS NULL
                OR (:vencidas = TRUE AND d.dataVencimento < :hoje)
                OR (:vencidas = FALSE AND (d.dataVencimento IS NULL OR d.dataVencimento >= :hoje)))
            ORDER BY d.dataVencimento ASC NULLS LAST, d.id ASC
            """)
    Page<DespesaEntity> consultarPendencias(
            @Param("tipo") String tipo, @Param("categoria") String categoria, @Param("tipoDeCusto") String tipoDeCusto,
            @Param("referenciaId") UUID referenciaId, @Param("hoje") LocalDate hoje,
            @Param("vencidas") Boolean vencidas, Pageable pageable);

    @Query("""
            SELECT d FROM DespesaEntity d
            WHERE d.excluidoEm IS NULL
              AND d.situacao = 'PENDENTE'
              AND (:tipo IS NULL OR d.tipo = :tipo)
              AND (:categoria IS NULL OR d.categoria = :categoria)
              AND (:tipoDeCusto IS NULL OR d.tipoCentroCusto = :tipoDeCusto)
              AND (:referenciaId IS NULL OR d.centroCustoId = :referenciaId)
              AND (:vencidas IS NULL
                OR (:vencidas = TRUE AND d.dataVencimento < :hoje)
                OR (:vencidas = FALSE AND (d.dataVencimento IS NULL OR d.dataVencimento >= :hoje)))
              AND d.dataTransacao BETWEEN :inicio AND :fim
            ORDER BY d.dataVencimento ASC NULLS LAST, d.id ASC
            """)
    Page<DespesaEntity> consultarPendenciasPorReferencia(
            @Param("inicio") LocalDate inicio, @Param("fim") LocalDate fim,
            @Param("tipo") String tipo, @Param("categoria") String categoria, @Param("tipoDeCusto") String tipoDeCusto,
            @Param("referenciaId") UUID referenciaId, @Param("hoje") LocalDate hoje,
            @Param("vencidas") Boolean vencidas, Pageable pageable);

    @Query("""
            SELECT
              COALESCE(SUM(CASE WHEN d.tipo = 'RECEITA' AND d.situacao = 'EFETIVADO' THEN d.valor ELSE 0 END), 0) AS receitasRecebidas,
              COALESCE(SUM(CASE WHEN d.tipo = 'DESPESA' AND d.situacao = 'EFETIVADO' THEN d.valor ELSE 0 END), 0) AS despesasPagas,
              COALESCE(SUM(CASE WHEN d.tipo = 'RECEITA' AND d.situacao = 'PENDENTE' THEN d.valor ELSE 0 END), 0) AS receitasPendentes,
              COALESCE(SUM(CASE WHEN d.tipo = 'DESPESA' AND d.situacao = 'PENDENTE' THEN d.valor ELSE 0 END), 0) AS despesasPendentes,
              COALESCE(SUM(CASE WHEN d.tipo = 'RECEITA' AND d.situacao = 'PENDENTE' AND d.dataVencimento < :hoje
                THEN d.valor ELSE 0 END), 0) AS receitasVencidas,
              COALESCE(SUM(CASE WHEN d.tipo = 'DESPESA' AND d.situacao = 'PENDENTE' AND d.dataVencimento < :hoje
                THEN d.valor ELSE 0 END), 0) AS despesasVencidas
            FROM DespesaEntity d
            WHERE d.excluidoEm IS NULL
              AND ((d.situacao = 'EFETIVADO' AND d.dataEfetivacao BETWEEN :inicio AND :fim)
                OR (d.situacao = 'PENDENTE' AND d.dataTransacao BETWEEN :inicio AND :fim))
            """)
    TotaisFinanceiros consolidarResumo(@Param("inicio") LocalDate inicio, @Param("fim") LocalDate fim,
            @Param("hoje") LocalDate hoje);

    interface TotaisFinanceiros {
        BigDecimal getReceitasRecebidas();
        BigDecimal getDespesasPagas();
        BigDecimal getReceitasPendentes();
        BigDecimal getDespesasPendentes();
        BigDecimal getReceitasVencidas();
        BigDecimal getDespesasVencidas();
    }

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM DespesaEntity d WHERE d.id = :id")
    Optional<DespesaEntity> buscarPorIdParaAtualizacao(@Param("id") UUID id);

    Page<DespesaEntity> findByTipoAndExcluidoEmIsNull(String tipo, Pageable pageable);
    List<DespesaEntity> findByTipoAndCentroCustoIdAndTipoCentroCustoAndExcluidoEmIsNull(String tipo, UUID centroCustoId, String tipoCentroCusto);
    List<DespesaEntity> findByTipoAndDataTransacaoBetweenAndExcluidoEmIsNull(String tipo, LocalDate inicio, LocalDate fim);
    boolean existsByTipoAndCentroCustoIdAndTipoCentroCustoAndExcluidoEmIsNull(String tipo, UUID centroCustoId, String tipoCentroCusto);

    @Query("SELECT COALESCE(SUM(d.valor), 0.0) FROM DespesaEntity d WHERE d.excluidoEm IS NULL AND d.tipo = 'DESPESA' AND d.dataTransacao BETWEEN :inicio AND :fim")
    BigDecimal somarDespesasNoPeriodo(@Param("inicio") LocalDate inicio, @Param("fim") LocalDate fim);
}
