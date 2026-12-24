/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       AeropuertoRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import com.pucp.dp1.grupo4d.morapack.model.entity.AeropuertoEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.List;
import java.util.Optional;

@Repository
public interface AeropuertoRepository extends JpaRepository<AeropuertoEntity, Integer> {
    // Solo habilitados (los deshabilitados desaparecen de las vistas y de la planificación)
    Optional<AeropuertoEntity> findByCodigoAndHabilitadoTrue(String codigo);
    Optional<AeropuertoEntity> findByAliasAndHabilitadoTrue(String alias);
    List<AeropuertoEntity> findAllByEsSedeAndHabilitadoTrue(Boolean esSede);
    List<AeropuertoEntity> findAllByHabilitadoTrue();
    Page<AeropuertoEntity> findAllByHabilitadoTrue(Pageable pageable);
    long countByPaisIdAndHabilitadoTrue(Integer idPais);

    // Búsqueda paginada (texto en código, ciudad, país o continente) + filtro sede/destino
    @Query(
        value = """
        SELECT a.*
        FROM AEROPUERTO a
        INNER JOIN PAIS p ON p.id = a.id_pais
        INNER JOIN CONTINENTE c ON c.id = p.id_continente
        WHERE a.habilitado = 1
          AND (:texto IS NULL OR LOWER(a.codigo) LIKE LOWER(CONCAT('%', :texto, '%')) OR LOWER(a.ciudad) LIKE LOWER(CONCAT('%', :texto, '%'))
               OR LOWER(p.nombre) LIKE LOWER(CONCAT('%', :texto, '%')) OR LOWER(c.nombre) LIKE LOWER(CONCAT('%', :texto, '%')))
          AND (:esSede IS NULL OR a.es_sede = :esSede)
          AND (:continente IS NULL OR c.nombre = :continente)
          AND (:abierto IS NULL OR a.abierto = :abierto)
        ORDER BY a.es_sede DESC, a.codigo ASC
        """,
        countQuery = """
        SELECT COUNT(*)
        FROM AEROPUERTO a
        INNER JOIN PAIS p ON p.id = a.id_pais
        INNER JOIN CONTINENTE c ON c.id = p.id_continente
        WHERE a.habilitado = 1
          AND (:texto IS NULL OR LOWER(a.codigo) LIKE LOWER(CONCAT('%', :texto, '%')) OR LOWER(a.ciudad) LIKE LOWER(CONCAT('%', :texto, '%'))
               OR LOWER(p.nombre) LIKE LOWER(CONCAT('%', :texto, '%')) OR LOWER(c.nombre) LIKE LOWER(CONCAT('%', :texto, '%')))
          AND (:esSede IS NULL OR a.es_sede = :esSede)
          AND (:continente IS NULL OR c.nombre = :continente)
          AND (:abierto IS NULL OR a.abierto = :abierto)
        """,
        nativeQuery = true
    )
    Page<AeropuertoEntity> buscar(@Param("texto") String texto, @Param("esSede") Boolean esSede, @Param("continente") String continente, @Param("abierto") Boolean abierto, Pageable pageable);

    // ¿Está en uso por la operación ahora? Lotes vigentes en vuelos en curso desde/hacia él, o registros vigentes
    // que lo ocupan en este momento
    @Query(
        value = """
        SELECT
          (SELECT COUNT(*) FROM VUELO v
             INNER JOIN `PLAN` pl ON pl.id = v.id_plan
             INNER JOIN RUTA_POR_VUELO rv ON rv.id_vuelo = v.id
             INNER JOIN LOTE l ON l.id_ruta = rv.id_ruta
             INNER JOIN SEGMENTACION s ON s.id = l.id_segmentacion AND s.fh_sustitucion IS NULL
             INNER JOIN PEDIDO pe ON pe.id = s.id_pedido AND pe.estado = 'ACTIVO' AND pe.tipo_escenario = 'OPERACION'
           WHERE (pl.id_aeropuerto_origen = :idAeropuerto OR pl.id_aeropuerto_destino = :idAeropuerto)
             AND v.fh_salida <= :ahora AND v.fh_llegada > :ahora)
        + (SELECT COUNT(*) FROM REGISTRO r
           WHERE r.id_aeropuerto = :idAeropuerto AND r.sigue_vigente = 1
             AND r.fh_ingreso <= :ahora AND r.fh_egreso > :ahora)
        """,
        nativeQuery = true
    )
    long contarUsoEnOperacion(@Param("idAeropuerto") Integer idAeropuerto, @Param("ahora") java.time.LocalDateTime ahora);

    @Modifying
    @Query(
        value = """
        UPDATE AEROPUERTO
        SET es_sede = false
        WHERE es_sede = true
        """,
        nativeQuery = true
    )
    int unsetAllOriginFlags();

    @Modifying
    @Query(
        value = """
        UPDATE AEROPUERTO
        SET es_sede = true
        WHERE codigo IN (:codOrigenes)
        """,
        nativeQuery = true
    )
    int setOriginFlagsByList(@Param("codOrigenes") List<String> codOrigenes);

    // Listar pagina de aeropuertos por sus atributos
    @Query(
        value = """
        SELECT a.*
        FROM AEROPUERTO a
        INNER JOIN PAIS p ON p.id = a.id_pais
        INNER JOIN CONTINENTE c ON c.id = p.id_continente
        WHERE a.habilitado = 1
          AND (:codigo IS NULL OR LOWER(a.codigo) LIKE LOWER(CONCAT('%', :codigo, '%')))
          AND (:alias IS NULL OR LOWER(a.alias) LIKE LOWER(CONCAT('%', :alias, '%')))
          AND (:continente IS NULL OR LOWER(c.nombre) LIKE LOWER(CONCAT('%', :continente, '%')))
          AND (:pais IS NULL OR LOWER(p.nombre) LIKE LOWER(CONCAT('%', :pais, '%')))
          AND (:ciudad IS NULL OR LOWER(a.ciudad) LIKE LOWER(CONCAT('%', :ciudad, '%')))
          AND (:esSede IS NULL OR a.es_sede = :esSede)
        """,
        countQuery = """
        SELECT COUNT(*)
        FROM AEROPUERTO a
        INNER JOIN PAIS p ON p.id = a.id_pais
        INNER JOIN CONTINENTE c ON c.id = p.id_continente
        WHERE a.habilitado = 1
          AND (:codigo IS NULL OR LOWER(a.codigo) LIKE LOWER(CONCAT('%', :codigo, '%')))
          AND (:alias IS NULL OR LOWER(a.alias) LIKE LOWER(CONCAT('%', :alias, '%')))
          AND (:continente IS NULL OR LOWER(c.nombre) LIKE LOWER(CONCAT('%', :continente, '%')))
          AND (:pais IS NULL OR LOWER(p.nombre) LIKE LOWER(CONCAT('%', :pais, '%')))
          AND (:ciudad IS NULL OR LOWER(a.ciudad) LIKE LOWER(CONCAT('%', :ciudad, '%')))
          AND (:esSede IS NULL OR a.es_sede = :esSede)
        """,
        nativeQuery = true
    )
    Page<AeropuertoEntity> findAllByAttributes(
        @Param("codigo") String codigo,
        @Param("alias") String alias,
        @Param("continente") String continente,
        @Param("pais") String pais,
        @Param("ciudad") String ciudad,
        @Param("esSede") Boolean esSede,
        Pageable pageable
    );
}
