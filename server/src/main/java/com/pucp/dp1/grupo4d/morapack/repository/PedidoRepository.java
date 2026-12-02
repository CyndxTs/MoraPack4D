/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PedidoRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import com.pucp.dp1.grupo4d.morapack.model.entity.AeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.PedidoEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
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
public interface PedidoRepository extends JpaRepository<PedidoEntity, Long> {
    List<PedidoEntity> findAllByDestino(AeropuertoEntity destino);

    // Encontrar pedido por sus atributos únicos (codigo + tipo_escenario)
    Optional<PedidoEntity> findByCodigoAndTipoEscenario(String codigo, TipoEscenario tipoEscenario);

    // Listar pagina de pedidos por sus atributos (el cliente puede ser real (OPERACION) o simulado (SIMULACION))
    @Query(
        value = """
        SELECT p.*
        FROM PEDIDO p
        LEFT JOIN USUARIO c ON p.id_cliente = c.id
        INNER JOIN AEROPUERTO a ON p.id_aeropuerto_destino = a.id
        WHERE p.estado <> 'CANCELADO'
          AND (:tipoEscenario IS NULL OR p.tipo_escenario = :tipoEscenario)
          AND (:codCliente IS NULL OR COALESCE(c.codigo, p.cod_cliente_simulado) = :codCliente)
          AND (:codigoPedido IS NULL OR UPPER(p.codigo) LIKE CONCAT('%', UPPER(:codigoPedido), '%'))
          AND (:fueAtendido IS NULL OR p.fue_atendido = :fueAtendido)
          AND (:fechaHoraGeneracion IS NULL OR p.fh_generacion >= :fechaHoraGeneracion)
          AND (:fechaHoraExpiracion IS NULL OR (p.fh_expiracion IS NOT NULL AND p.fh_expiracion >= :fechaHoraExpiracion))
          AND (:codDestino IS NULL OR UPPER(a.codigo) LIKE CONCAT(UPPER(:codDestino), '%'))
        """,
        countQuery = """
        SELECT COUNT(*)
        FROM PEDIDO p
        LEFT JOIN USUARIO c ON p.id_cliente = c.id
        INNER JOIN AEROPUERTO a ON p.id_aeropuerto_destino = a.id
        WHERE p.estado <> 'CANCELADO'
          AND (:tipoEscenario IS NULL OR p.tipo_escenario = :tipoEscenario)
          AND (:codCliente IS NULL OR COALESCE(c.codigo, p.cod_cliente_simulado) = :codCliente)
          AND (:codigoPedido IS NULL OR UPPER(p.codigo) LIKE CONCAT('%', UPPER(:codigoPedido), '%'))
          AND (:fueAtendido IS NULL OR p.fue_atendido = :fueAtendido)
          AND (:fechaHoraGeneracion IS NULL OR p.fh_generacion >= :fechaHoraGeneracion)
          AND (:fechaHoraExpiracion IS NULL OR (p.fh_expiracion IS NOT NULL AND p.fh_expiracion >= :fechaHoraExpiracion))
          AND (:codDestino IS NULL OR UPPER(a.codigo) LIKE CONCAT(UPPER(:codDestino), '%'))
        """,
        nativeQuery = true
    )
    Page<PedidoEntity> findAllByAttributes(
            @Param("tipoEscenario") String tipoEscenario,
            @Param("codCliente") String codCliente,
            @Param("codigoPedido") String codigoPedido,
            @Param("fueAtendido") Boolean fueAtendido,
            @Param("fechaHoraGeneracion") String fechaHoraGeneracion,
            @Param("fechaHoraExpiracion") String fechaHoraExpiracion,
            @Param("codDestino") String codDestino,
            Pageable pageable
    );

    // Listar todos los pedidos de un escenario dentro de cierto rango temporal (excluye destinos sede: se atienden al instante)
    @Query(
        value = """
        SELECT p.*
        FROM PEDIDO p
        JOIN AEROPUERTO a ON a.id = p.id_aeropuerto_destino
        WHERE (p.fh_generacion BETWEEN :fechaHoraInicio AND :fechaHoraFin)
          AND (p.tipo_escenario = :tipoEscenario)
          AND (p.estado = 'ACTIVO')
          AND (a.codigo NOT IN (:codOrigenes))
        """,
        nativeQuery = true
    )
    List<PedidoEntity> findAllInRangeByScenario(
            @Param("fechaHoraInicio") LocalDateTime fechaHoraInicio,
            @Param("fechaHoraFin") LocalDateTime fechaHoraFin,
            @Param("tipoEscenario") String tipoEscenario,
            @Param("codOrigenes") List<String> codOrigenes
    );

    // Listar los máximos códigos asignados por cada destino a partir del tipo de escenario
    @Query(
        value = """
        SELECT
          LEFT(codigo, 4) AS clave,
          MAX(CAST(SUBSTRING(codigo, 5) AS UNSIGNED)) AS max_numero
        FROM PEDIDO
        WHERE tipo_escenario = :tipoEscenario
        GROUP BY LEFT(codigo, 4)
        """,
        nativeQuery = true
    )
    List<Object[]> findAllMaxCodesByScenario(
        @Param("tipoEscenario") String tipoEscenario
    );

    // Encontrar el máximo número de código para un destino a partir del tipo de escenario
    @Query(
        value = """
        SELECT MAX(CAST(SUBSTRING(codigo, 5) AS UNSIGNED))
        FROM PEDIDO
        WHERE tipo_escenario = :tipoEscenario
          AND LEFT(codigo, 4) = :codDestino
        """,
        nativeQuery = true
    )
    Integer findMaxCodeOfDestinationByScenario(
        @Param("codDestino") String codDestino,
        @Param("tipoEscenario") String tipoEscenario
    );

    // Códigos que ya existen en el escenario (para omitir pedidos repetidos al importar un lote)
    @Query(
        value = "SELECT codigo FROM PEDIDO WHERE tipo_escenario = :tipoEscenario AND codigo IN (:codigos)",
        nativeQuery = true
    )
    List<String> findCodigosExistentes(
        @Param("tipoEscenario") String tipoEscenario,
        @Param("codigos") java.util.Collection<String> codigos
    );

    // Pedidos de operación del cliente que siguen en curso: activos y sin planificar o con algún lote que aún no llega
    @Query(
        value = """
        SELECT COUNT(*) FROM PEDIDO pe
        WHERE pe.id_cliente = :idCliente AND pe.tipo_escenario = 'OPERACION' AND pe.estado = 'ACTIVO'
          AND (pe.fue_atendido = 0 OR EXISTS (
                SELECT 1 FROM SEGMENTACION s
                  INNER JOIN LOTE l ON l.id_segmentacion = s.id
                  INNER JOIN RUTA r ON r.id = l.id_ruta
                WHERE s.id_pedido = pe.id AND s.fh_sustitucion IS NULL AND r.fh_llegada > :ahora))
        """,
        nativeQuery = true
    )
    long contarEnCursoDeCliente(@Param("idCliente") Integer idCliente, @Param("ahora") LocalDateTime ahora);
}
