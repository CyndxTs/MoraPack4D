/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       VisitaDemoRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import com.pucp.dp1.grupo4d.morapack.model.entity.VisitaDemoEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface VisitaDemoRepository extends JpaRepository<VisitaDemoEntity, Long> {
    Optional<VisitaDemoEntity> findByCodigo(String codigo);

    // Demos activas: sus datos todavía no se borran
    List<VisitaDemoEntity> findAllByFechaHoraEliminacionIsNull();

    long countByFechaHoraEliminacionIsNull();

    // El server se reinició: ninguna demo anterior sigue abierta
    @Modifying
    @Transactional
    @Query(value = "UPDATE VISITA_DEMO v SET v.fh_liberacion = COALESCE(v.fh_liberacion, :ahora), v.fh_eliminacion = :ahora WHERE v.fh_eliminacion IS NULL", nativeQuery = true)
    int cerrarTodas(@Param("ahora") LocalDateTime ahora);

    Page<VisitaDemoEntity> findAllByOrderByFechaHoraUltimoAccesoDesc(Pageable pageable);
}
