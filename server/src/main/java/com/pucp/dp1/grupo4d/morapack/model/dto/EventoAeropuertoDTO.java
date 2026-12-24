/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       EventoAeropuertoDTO.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto;

import lombok.Data;

@Data
public class EventoAeropuertoDTO implements DTO {
    private String codigo;
    private String tipo;
    private String estado;
    private String fechaHoraInicio;
    private String fechaHoraAplicacion;
    private String tipoEscenario;
    private String codAeropuerto;
    private String ciudad;
    private String codUsuario;
    private String detalle;   // qué espera para aplicarse
}
