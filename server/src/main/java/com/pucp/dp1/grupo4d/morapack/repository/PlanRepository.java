/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PlanRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import com.pucp.dp1.grupo4d.morapack.model.entity.PlanEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface PlanRepository extends JpaRepository<PlanEntity, Integer> {
    // [codOrigen, codDestino, horaSalida (UTC)] de todos los planes: para detectar planes repetidos al importar
    @Query("SELECT o.codigo, d.codigo, p.horaSalida FROM PlanEntity p JOIN p.origen o JOIN p.destino d WHERE p.habilitado = true")
    List<Object[]> findAllClavesDeRuta();

    Optional<PlanEntity> findByCodigoAndHabilitadoTrue(String codigo);
    List<PlanEntity> findAllByHabilitadoTrue();
    Page<PlanEntity> findAllByHabilitadoTrue(Pageable pageable);

    // ¿Lo usa la operación? Vuelos suyos de ahora en adelante dentro de rutas con lotes vigentes
    @Query(
        value = """
        SELECT COUNT(*) FROM VUELO v
          INNER JOIN RUTA_POR_VUELO rv ON rv.id_vuelo = v.id
          INNER JOIN LOTE l ON l.id_ruta = rv.id_ruta
          INNER JOIN SEGMENTACION s ON s.id = l.id_segmentacion AND s.fh_sustitucion IS NULL
          INNER JOIN PEDIDO pe ON pe.id = s.id_pedido AND pe.estado = 'ACTIVO' AND pe.tipo_escenario = 'OPERACION'
        WHERE v.id_plan = :idPlan AND v.fh_llegada > :ahora
        """,
        nativeQuery = true
    )
    long contarUsoEnOperacion(@Param("idPlan") Integer idPlan, @Param("ahora") java.time.LocalDateTime ahora);

    Optional<PlanEntity> findByCodigo(String codigo);

    // Catálogo completo para el algoritmo en UNA consulta: planes + aeropuertos + eventos
    @Query("SELECT DISTINCT p FROM PlanEntity p JOIN FETCH p.origen JOIN FETCH p.destino LEFT JOIN FETCH p.eventos WHERE p.habilitado = true")
    List<PlanEntity> findAllConEventos();

    @Query(value = """
        SELECT p.*
        FROM `PLAN` p
        JOIN AEROPUERTO o ON o.id = p.id_aeropuerto_origen
        JOIN AEROPUERTO d ON d.id = p.id_aeropuerto_destino
        WHERE p.habilitado = 1
          AND (:texto IS NULL OR UPPER(p.codigo) LIKE CONCAT('%', :texto, '%') OR CONCAT(o.codigo, '-', d.codigo) LIKE CONCAT('%', :texto, '%'))
          AND (:codOrigen IS NULL OR o.codigo = :codOrigen)
          AND (:codDestino IS NULL OR d.codigo = :codDestino)
        ORDER BY p.h_salida ASC, p.h_llegada ASC, p.id ASC
        """, countQuery = """
        SELECT COUNT(*)
        FROM `PLAN` p
        JOIN AEROPUERTO o ON o.id = p.id_aeropuerto_origen
        JOIN AEROPUERTO d ON d.id = p.id_aeropuerto_destino
        WHERE p.habilitado = 1
          AND (:texto IS NULL OR UPPER(p.codigo) LIKE CONCAT('%', :texto, '%') OR CONCAT(o.codigo, '-', d.codigo) LIKE CONCAT('%', :texto, '%'))
          AND (:codOrigen IS NULL OR o.codigo = :codOrigen)
          AND (:codDestino IS NULL OR d.codigo = :codDestino)
        """, nativeQuery = true)
    Page<PlanEntity> buscarAsc(@Param("texto") String texto, @Param("codOrigen") String codOrigen, @Param("codDestino") String codDestino, Pageable pageable);

    @Query(value = """
        SELECT p.*
        FROM `PLAN` p
        JOIN AEROPUERTO o ON o.id = p.id_aeropuerto_origen
        JOIN AEROPUERTO d ON d.id = p.id_aeropuerto_destino
        WHERE p.habilitado = 1
          AND (:texto IS NULL OR UPPER(p.codigo) LIKE CONCAT('%', :texto, '%') OR CONCAT(o.codigo, '-', d.codigo) LIKE CONCAT('%', :texto, '%'))
          AND (:codOrigen IS NULL OR o.codigo = :codOrigen)
          AND (:codDestino IS NULL OR d.codigo = :codDestino)
        ORDER BY p.h_salida DESC, p.h_llegada DESC, p.id DESC
        """, countQuery = """
        SELECT COUNT(*)
        FROM `PLAN` p
        JOIN AEROPUERTO o ON o.id = p.id_aeropuerto_origen
        JOIN AEROPUERTO d ON d.id = p.id_aeropuerto_destino
        WHERE p.habilitado = 1
          AND (:texto IS NULL OR UPPER(p.codigo) LIKE CONCAT('%', :texto, '%') OR CONCAT(o.codigo, '-', d.codigo) LIKE CONCAT('%', :texto, '%'))
          AND (:codOrigen IS NULL OR o.codigo = :codOrigen)
          AND (:codDestino IS NULL OR d.codigo = :codDestino)
        """, nativeQuery = true)
    Page<PlanEntity> buscarDesc(@Param("texto") String texto, @Param("codOrigen") String codOrigen, @Param("codDestino") String codDestino, Pageable pageable);
}
