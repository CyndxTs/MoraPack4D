/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PaisRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import com.pucp.dp1.grupo4d.morapack.model.entity.PaisEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface PaisRepository extends JpaRepository<PaisEntity, Integer> {
    // Solo habilitados
    Optional<PaisEntity> findByNombreAndHabilitadoTrue(String nombre);
    boolean existsByNombreAndHabilitadoTrue(String nombre);
    List<PaisEntity> findAllByHabilitadoTrue();
    Page<PaisEntity> findAllByHabilitadoTrue(Pageable pageable);

    // Búsqueda paginada por nombre (LIKE) y continente exacto
    @Query(
        value = """
        SELECT p.*
        FROM PAIS p
        INNER JOIN CONTINENTE c ON c.id = p.id_continente
        WHERE p.habilitado = 1
          AND (:texto IS NULL OR LOWER(p.nombre) LIKE LOWER(CONCAT('%', :texto, '%')))
          AND (:continente IS NULL OR c.nombre = :continente)
          AND (:estado IS NULL OR p.estado = :estado)
        ORDER BY p.nombre ASC
        """,
        countQuery = """
        SELECT COUNT(*)
        FROM PAIS p
        INNER JOIN CONTINENTE c ON c.id = p.id_continente
        WHERE p.habilitado = 1
          AND (:texto IS NULL OR LOWER(p.nombre) LIKE LOWER(CONCAT('%', :texto, '%')))
          AND (:continente IS NULL OR c.nombre = :continente)
          AND (:estado IS NULL OR p.estado = :estado)
        """,
        nativeQuery = true
    )
    Page<PaisEntity> buscar(@Param("texto") String texto, @Param("continente") String continente, @Param("estado") String estado, Pageable pageable);

    // Listar pagina de países por sus atributos (propios + nombre del continente)
    @Query(
        value = """
        SELECT p.*
        FROM PAIS p
        INNER JOIN CONTINENTE c ON c.id = p.id_continente
        WHERE p.habilitado = 1
          AND (:nombre IS NULL OR LOWER(p.nombre) LIKE LOWER(CONCAT('%', :nombre, '%')))
          AND (:husoHorario IS NULL OR p.huso_horario = :husoHorario)
          AND (:continente IS NULL OR LOWER(c.nombre) LIKE LOWER(CONCAT('%', :continente, '%')))
        """,
        countQuery = """
        SELECT COUNT(*)
        FROM PAIS p
        INNER JOIN CONTINENTE c ON c.id = p.id_continente
        WHERE p.habilitado = 1
          AND (:nombre IS NULL OR LOWER(p.nombre) LIKE LOWER(CONCAT('%', :nombre, '%')))
          AND (:husoHorario IS NULL OR p.huso_horario = :husoHorario)
          AND (:continente IS NULL OR LOWER(c.nombre) LIKE LOWER(CONCAT('%', :continente, '%')))
        """,
        nativeQuery = true
    )
    Page<PaisEntity> findAllByAttributes(
        @Param("nombre") String nombre,
        @Param("husoHorario") Integer husoHorario,
        @Param("continente") String continente,
        Pageable pageable
    );
}
