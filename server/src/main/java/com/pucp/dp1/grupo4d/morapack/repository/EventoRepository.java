/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       EventoRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import com.pucp.dp1.grupo4d.morapack.model.entity.EventoEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Optional;

@Repository
public interface EventoRepository extends JpaRepository<EventoEntity, Integer> {
    Optional<EventoEntity> findByCodigoAndHabilitadoTrue(String codigo);
    java.util.List<EventoEntity> findAllByHabilitadoTrue();
    Page<EventoEntity> findAllByHabilitadoTrue(Pageable pageable);

    // Búsqueda paginada: texto en código, plan o ruta (ORIG-DEST) + escenario
    @org.springframework.data.jpa.repository.Query(
        value = """
        SELECT e.*
        FROM EVENTO e
        INNER JOIN `PLAN` p ON p.id = e.id_plan
        INNER JOIN AEROPUERTO o ON o.id = p.id_aeropuerto_origen
        INNER JOIN AEROPUERTO d ON d.id = p.id_aeropuerto_destino
        WHERE e.habilitado = 1
          AND (:texto IS NULL OR UPPER(e.codigo) LIKE CONCAT('%', :texto, '%') OR UPPER(p.codigo) LIKE CONCAT('%', :texto, '%')
               OR CONCAT(o.codigo, '-', d.codigo) LIKE CONCAT('%', :texto, '%'))
          AND (:escenario IS NULL OR e.tipo_escenario = :escenario)
        ORDER BY e.fh_inicio DESC
        """,
        countQuery = """
        SELECT COUNT(*)
        FROM EVENTO e
        INNER JOIN `PLAN` p ON p.id = e.id_plan
        INNER JOIN AEROPUERTO o ON o.id = p.id_aeropuerto_origen
        INNER JOIN AEROPUERTO d ON d.id = p.id_aeropuerto_destino
        WHERE e.habilitado = 1
          AND (:texto IS NULL OR UPPER(e.codigo) LIKE CONCAT('%', :texto, '%') OR UPPER(p.codigo) LIKE CONCAT('%', :texto, '%')
               OR CONCAT(o.codigo, '-', d.codigo) LIKE CONCAT('%', :texto, '%'))
          AND (:escenario IS NULL OR e.tipo_escenario = :escenario)
        """,
        nativeQuery = true
    )
    Page<EventoEntity> buscar(@org.springframework.data.repository.query.Param("texto") String texto,
                              @org.springframework.data.repository.query.Param("escenario") String escenario, Pageable pageable);
}
