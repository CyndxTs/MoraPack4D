/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       RutaRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import com.pucp.dp1.grupo4d.morapack.model.entity.RutaEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoRuta;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface RutaRepository extends JpaRepository<RutaEntity, Long> {
    Optional<RutaEntity> findByCodigo(String codigo);

    // Listar todas las rutas pertenecientes a pedidos de un escenario dentro de cierto rango temporal
    @Query(
        value = """
        SELECT DISTINCT r.*
        FROM RUTA r
        JOIN LOTE l ON l.id_ruta = r.id
        JOIN SEGMENTACION s ON s.id = l.id_segmentacion
        JOIN PEDIDO p ON p.id = s.id_pedido
        JOIN AEROPUERTO a ON a.id = p.id_aeropuerto_destino
        WHERE p.fh_generacion BETWEEN :fechaHoraInicio AND :fechaHoraFin
          AND p.espacio = :espacio
          AND p.tipo_escenario = :tipoEscenario
          AND p.estado = 'ACTIVO'
          AND (p.tipo_escenario = 'OPERACION' OR a.codigo NOT IN (:codOrigenes))
          AND NOT (p.fue_atendido = 1 AND p.fh_expiracion = p.fh_generacion)
        """,
        nativeQuery = true
    )
    List<RutaEntity> findAllInRangeByScenario(
            @Param("espacio") String espacio,
            @Param("fechaHoraInicio") LocalDateTime fechaHoraInicio,
            @Param("fechaHoraFin") LocalDateTime fechaHoraFin,
            @Param("tipoEscenario") String tipoEscenario,
            @Param("codOrigenes") List<String> codOrigenes
    );
}
