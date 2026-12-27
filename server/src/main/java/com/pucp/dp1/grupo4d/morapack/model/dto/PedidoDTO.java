/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PedidoDTO.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto;

import lombok.Data;
import lombok.EqualsAndHashCode;

@Data
@EqualsAndHashCode(onlyExplicitlyIncluded = true)
public class PedidoDTO implements DTO {

    @EqualsAndHashCode.Include
    private String codigo;

    private String codCliente;
    private Integer cantidadSolicitada;
    private Boolean fueAtendido;
    private String estado;
    private String fechaHoraGeneracion;
    private String fechaHoraProcesamiento;
    private String fechaHoraExpiracion;
    private String codDestino;
    private String tipoEscenario;
    private SegmentacionDTO segmentacionVigente;
    // Solo en la vista del cliente: primer despegue y última llegada del plan vigente, y si aún puede cancelarse
    private String fechaHoraPrimeraSalida;
    private String fechaHoraUltimaLlegada;
    private Boolean cancelable;
    private Boolean cancelacionSolicitada;
    private String ciudadDestino;
    private String fechaHoraCancelacion;
}
