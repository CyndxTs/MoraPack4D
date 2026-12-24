/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       RegistroRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.List;
import com.pucp.dp1.grupo4d.morapack.model.entity.RegistroEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Optional;

@Repository
public interface RegistroRepository extends JpaRepository<RegistroEntity, Long> {
    Optional<RegistroEntity> findByCodigo(String codigo);

    // Contenido de los almacenes de la operación de un espacio: registros vigentes que terminan después de 'desde'
    @Query("""
        SELECT r FROM RegistroEntity r
          JOIN FETCH r.aeropuerto a
          JOIN FETCH r.lote l
          JOIN l.segmentacion s
          JOIN s.pedido p
        WHERE r.sigueVigente = true
          AND r.fechaHoraEgreso >= :desde
          AND p.espacio = :espacio
          AND p.tipoEscenario = com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario.OPERACION
          AND p.estado = com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoPedido.ACTIVO
        ORDER BY r.fechaHoraIngreso ASC, r.fechaHoraEgreso DESC
        """)
    List<RegistroEntity> findVigentesDeOperacion(@Param("espacio") String espacio, @Param("desde") LocalDateTime desde);
}
