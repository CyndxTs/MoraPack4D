/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       EventoRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import java.util.List;
import com.pucp.dp1.grupo4d.morapack.model.entity.EventoEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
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
        FROM EVENTO_VUELO e
        INNER JOIN `PLAN` p ON p.id = e.id_plan
        INNER JOIN AEROPUERTO o ON o.id = p.id_aeropuerto_origen
        INNER JOIN AEROPUERTO d ON d.id = p.id_aeropuerto_destino
        WHERE e.habilitado = 1 AND e.espacio = :espacio
          AND (:texto IS NULL OR UPPER(e.codigo) LIKE CONCAT('%', :texto, '%') OR UPPER(p.codigo) LIKE CONCAT('%', :texto, '%')
               OR CONCAT(o.codigo, '-', d.codigo) LIKE CONCAT('%', :texto, '%'))
          AND (:escenario IS NULL OR e.tipo_escenario = :escenario)
          AND (:tipo IS NULL OR e.tipo = :tipo)
        ORDER BY e.fh_inicio DESC
        """,
        countQuery = """
        SELECT COUNT(*)
        FROM EVENTO_VUELO e
        INNER JOIN `PLAN` p ON p.id = e.id_plan
        INNER JOIN AEROPUERTO o ON o.id = p.id_aeropuerto_origen
        INNER JOIN AEROPUERTO d ON d.id = p.id_aeropuerto_destino
        WHERE e.habilitado = 1 AND e.espacio = :espacio
          AND (:texto IS NULL OR UPPER(e.codigo) LIKE CONCAT('%', :texto, '%') OR UPPER(p.codigo) LIKE CONCAT('%', :texto, '%')
               OR CONCAT(o.codigo, '-', d.codigo) LIKE CONCAT('%', :texto, '%'))
          AND (:escenario IS NULL OR e.tipo_escenario = :escenario)
          AND (:tipo IS NULL OR e.tipo = :tipo)
        """,
        nativeQuery = true
    )
    Page<EventoEntity> buscar(@org.springframework.data.repository.query.Param("espacio") String espacio,
                              @org.springframework.data.repository.query.Param("texto") String texto,
                              @org.springframework.data.repository.query.Param("escenario") String escenario,
                              @org.springframework.data.repository.query.Param("tipo") String tipo, Pageable pageable);

    Page<EventoEntity> findAllByEspacioAndHabilitadoTrue(String espacio, Pageable pageable);

    Optional<EventoEntity> findByCodigoAndEspacioAndHabilitadoTrue(String codigo, String espacio);

    long countByEspacioAndTipoEscenarioAndHabilitadoTrue(String espacio, TipoEscenario tipoEscenario);

    // Eventos anulados mientras corría el algoritmo: se quitan al terminar
    List<EventoEntity> findAllByEspacioAndAnulacionSolicitadaTrueAndHabilitadoTrue(String espacio);

    @org.springframework.data.jpa.repository.Query("SELECT e FROM EventoEntity e JOIN FETCH e.plan WHERE e.habilitado = true AND e.anulacionSolicitada = false AND e.tipoEscenario = :tipoEscenario AND e.espacio = :espacio ORDER BY e.fechaHoraInicio ASC, e.id ASC")
    List<EventoEntity> findVigentes(@org.springframework.data.repository.query.Param("tipoEscenario") com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario tipoEscenario,
                                    @org.springframework.data.repository.query.Param("espacio") String espacio);

    @org.springframework.data.jpa.repository.Query(value = "SELECT DISTINCT e.espacio FROM EVENTO_VUELO e WHERE e.habilitado = 1 AND e.anulacion_solicitada = 1", nativeQuery = true)
    List<String> findEspaciosConAnulaciones();
}
