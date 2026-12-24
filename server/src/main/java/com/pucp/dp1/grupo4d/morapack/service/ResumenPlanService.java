/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ResumenPlanService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.model.dto.ResumenPlanDTO;
import com.pucp.dp1.grupo4d.morapack.model.entity.ResumenPlanEntity;
import com.pucp.dp1.grupo4d.morapack.repository.ResumenPlanRepository;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

// Historial de replanificaciones de la operación (en BD: el server de Render pierde la RAM cada vez que se duerme)
@Service
public class ResumenPlanService {
    private final ResumenPlanRepository repository;

    public ResumenPlanService(ResumenPlanRepository repository) {
        this.repository = repository;
    }

    // Un fallo aquí no debe tumbar la replanificación: solo falta un punto en el gráfico
    public void guardar(String espacio, ResumenPlanDTO resumen, LocalDateTime instante) {
        if (resumen.getPedidosAtendidos() == 0) return; // sin pedidos atendidos las medidas no significan nada
        try {
            ResumenPlanEntity e = new ResumenPlanEntity();
            e.setEspacio(espacio);
            e.setFechaHoraPlanificacion(instante);
            e.setUtilizacionTemporal(resumen.getUtilizacionTemporal());
            e.setDesviacionEspacial(resumen.getDesviacionEspacial());
            e.setDisposicionOperacional(resumen.getDisposicionOperacional());
            e.setPedidosAtendidos(resumen.getPedidosAtendidos());
            e.setPedidosNoAtendidos(resumen.getPedidosNoAtendidos());
            repository.save(e);
        } catch (RuntimeException ex) {
            System.out.printf("[*] RESUMEN DEL PLAN NO GUARDADO: %s%n", ex.getMessage());
        }
    }

    // Del más antiguo al más reciente
    public List<ResumenPlanDTO> ultimos(String espacio) {
        List<ResumenPlanDTO> dtos = new ArrayList<>();
        repository.findTop40ByEspacioOrderByFechaHoraPlanificacionDescIdDesc(espacio).forEach(e -> {
            ResumenPlanDTO dto = new ResumenPlanDTO();
            dto.setFechaHora(G4DUtility.Convertor.toDisplayString(e.getFechaHoraPlanificacion()));
            dto.setUtilizacionTemporal(e.getUtilizacionTemporal());
            dto.setDesviacionEspacial(e.getDesviacionEspacial());
            dto.setDisposicionOperacional(e.getDisposicionOperacional());
            dto.setPedidosAtendidos(e.getPedidosAtendidos());
            dto.setPedidosNoAtendidos(e.getPedidosNoAtendidos());
            dtos.add(dto);
        });
        Collections.reverse(dtos);
        return dtos;
    }
}
