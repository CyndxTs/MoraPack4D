/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ResumenPlanRepository.java
 [**/

package com.pucp.dp1.grupo4d.morapack.repository;

import com.pucp.dp1.grupo4d.morapack.model.entity.ResumenPlanEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface ResumenPlanRepository extends JpaRepository<ResumenPlanEntity, Long> {
    List<ResumenPlanEntity> findTop40ByEspacioOrderByFechaHoraPlanificacionDescIdDesc(String espacio);
}
