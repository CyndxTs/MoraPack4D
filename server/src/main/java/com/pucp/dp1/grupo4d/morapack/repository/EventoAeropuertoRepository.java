/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       EventoAeropuertoRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import com.pucp.dp1.grupo4d.morapack.model.entity.EventoAeropuertoEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface EventoAeropuertoRepository extends JpaRepository<EventoAeropuertoEntity, Integer> {
    Optional<EventoAeropuertoEntity> findByCodigoAndEspacio(String codigo, String espacio);

    // Eventos no anulados de un espacio y escenario, en orden de ocurrencia
    @Query(value = """
        SELECT e.* FROM EVENTO_AEROPUERTO e
        WHERE e.espacio = :espacio AND e.tipo_escenario = :tipoEscenario AND e.estado <> 'ANULADO'
        ORDER BY e.fh_inicio ASC, e.id ASC
        """, nativeQuery = true)
    List<EventoAeropuertoEntity> findVigentes(@Param("espacio") String espacio, @Param("tipoEscenario") String tipoEscenario);

    @Query(value = "SELECT COUNT(*) FROM EVENTO_AEROPUERTO e WHERE e.espacio = :espacio AND e.tipo_escenario = 'SIMULACION' AND e.estado <> 'ANULADO'", nativeQuery = true)
    long countVigentesDeSimulacion(@Param("espacio") String espacio);

    // Espacios con eventos de operación por aplicar
    @Query(value = "SELECT DISTINCT e.espacio FROM EVENTO_AEROPUERTO e WHERE e.tipo_escenario = 'OPERACION' AND e.estado IN ('PROGRAMADO', 'EN_PROCESO')", nativeQuery = true)
    List<String> findEspaciosConPendientes();

    // Escalas y entregas aceptadas que el aeropuerto todavía debe recibir o tiene en su almacén
    @Query(value = """
        SELECT COUNT(*) FROM REGISTRO r
          INNER JOIN LOTE l ON l.id = r.id_lote
          INNER JOIN SEGMENTACION s ON s.id = l.id_segmentacion
          INNER JOIN PEDIDO p ON p.id = s.id_pedido
        WHERE r.id_aeropuerto = :idAeropuerto AND r.sigue_vigente = 1 AND r.fh_egreso > :ahora
          AND p.espacio = :espacio AND p.tipo_escenario = 'OPERACION' AND p.estado = 'ACTIVO'
        """, nativeQuery = true)
    long contarEnviosPorRecibir(@Param("espacio") String espacio, @Param("idAeropuerto") Integer idAeropuerto, @Param("ahora") LocalDateTime ahora);

    // Pedidos aceptados antes del evento hacia ese aeropuerto que aún no tienen ruta
    @Query(value = """
        SELECT COUNT(*) FROM PEDIDO p
        WHERE p.id_aeropuerto_destino = :idAeropuerto AND p.espacio = :espacio AND p.tipo_escenario = 'OPERACION'
          AND p.estado = 'ACTIVO' AND p.fue_atendido = 0 AND p.fh_generacion < :anunciadoEn
        """, nativeQuery = true)
    long contarPedidosSinRuta(@Param("espacio") String espacio, @Param("idAeropuerto") Integer idAeropuerto, @Param("anunciadoEn") LocalDateTime anunciadoEn);

    // Lotes que salieron (o saldrán) de esa sede y aún no llegan a su destino
    @Query(value = """
        SELECT COUNT(*) FROM LOTE l
          INNER JOIN RUTA r ON r.id = l.id_ruta
          INNER JOIN SEGMENTACION s ON s.id = l.id_segmentacion AND s.fh_sustitucion IS NULL
          INNER JOIN PEDIDO p ON p.id = s.id_pedido
        WHERE r.id_aeropuerto_origen = :idAeropuerto AND r.fh_llegada > :ahora
          AND p.espacio = :espacio AND p.tipo_escenario = 'OPERACION' AND p.estado = 'ACTIVO'
        """, nativeQuery = true)
    long contarLotesDespachados(@Param("espacio") String espacio, @Param("idAeropuerto") Integer idAeropuerto, @Param("ahora") LocalDateTime ahora);

    @Query(value = """
        SELECT e.* FROM EVENTO_AEROPUERTO e
          INNER JOIN AEROPUERTO a ON a.id = e.id_aeropuerto
        WHERE e.espacio = :espacio AND e.estado <> 'ANULADO'
          AND (:texto IS NULL OR UPPER(e.codigo) LIKE CONCAT('%', :texto, '%') OR UPPER(a.codigo) LIKE CONCAT('%', :texto, '%') OR UPPER(a.ciudad) LIKE CONCAT('%', :texto, '%'))
          AND (:escenario IS NULL OR e.tipo_escenario = :escenario)
          AND (:tipo IS NULL OR e.tipo = :tipo)
          AND (:estado IS NULL OR e.estado = :estado)
        ORDER BY e.fh_inicio DESC, e.id DESC
        """, countQuery = """
        SELECT COUNT(*) FROM EVENTO_AEROPUERTO e
          INNER JOIN AEROPUERTO a ON a.id = e.id_aeropuerto
        WHERE e.espacio = :espacio AND e.estado <> 'ANULADO'
          AND (:texto IS NULL OR UPPER(e.codigo) LIKE CONCAT('%', :texto, '%') OR UPPER(a.codigo) LIKE CONCAT('%', :texto, '%') OR UPPER(a.ciudad) LIKE CONCAT('%', :texto, '%'))
          AND (:escenario IS NULL OR e.tipo_escenario = :escenario)
          AND (:tipo IS NULL OR e.tipo = :tipo)
          AND (:estado IS NULL OR e.estado = :estado)
        """, nativeQuery = true)
    Page<EventoAeropuertoEntity> buscar(@Param("espacio") String espacio, @Param("texto") String texto, @Param("escenario") String escenario,
                                        @Param("tipo") String tipo, @Param("estado") String estado, Pageable pageable);
}
