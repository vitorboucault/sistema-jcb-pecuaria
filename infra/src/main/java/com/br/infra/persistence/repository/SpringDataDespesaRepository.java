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
            """)
    Page<DespesaEntity> listarLancamentosAtivos(@Param("tipo") String tipo,
            @Param("situacao") String situacao, Pageable pageable);

    @Query("""
            SELECT d FROM DespesaEntity d
            WHERE d.excluidoEm IS NULL
              AND d.dataTransacao BETWEEN :inicio AND :fim
              AND (:tipo IS NULL OR d.tipo = :tipo)
              AND (:situacao IS NULL OR d.situacao = :situacao)
            """)
    Page<DespesaEntity> listarAtivosPorReferencia(@Param("inicio") LocalDate inicio, @Param("fim") LocalDate fim,
            @Param("tipo") String tipo, @Param("situacao") String situacao, Pageable pageable);

    @Query("""
            SELECT d FROM DespesaEntity d
            WHERE d.excluidoEm IS NULL
              AND d.dataEfetivacao BETWEEN :inicio AND :fim
              AND d.situacao = 'EFETIVADO'
              AND (:tipo IS NULL OR d.tipo = :tipo)
              AND (:situacao IS NULL OR d.situacao = :situacao)
            """)
    Page<DespesaEntity> listarAtivosPorEfetivacao(@Param("inicio") LocalDate inicio, @Param("fim") LocalDate fim,
            @Param("tipo") String tipo, @Param("situacao") String situacao, Pageable pageable);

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
