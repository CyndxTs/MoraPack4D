/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ResumenPlanDTO.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto;

import lombok.Data;

// Medidas de un plan (operación) o de un bloque (simulación) para el Dashboard de Estado
@Data
public class ResumenPlanDTO {
    private String fechaHora;
    private Double utilizacionTemporal;
    private Double desviacionEspacial;
    private Double disposicionOperacional;
    private Integer pedidosAtendidos;
    private Integer pedidosNoAtendidos;
}
