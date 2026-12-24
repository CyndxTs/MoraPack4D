/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PaisDTO.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto;

import lombok.Data;
import lombok.EqualsAndHashCode;

@Data
@EqualsAndHashCode(onlyExplicitlyIncluded = true)
public class PaisDTO implements DTO {
    @EqualsAndHashCode.Include
    private String nombre;
    private Integer husoHorario;
    private String continente;
    // Solo en la búsqueda de gestión: aeropuertos habilitados del país (con alguno no se puede deshabilitar)
    private Long cantidadAeropuertos;
    private String estado;          // ACTIVO | EN_BAJA | INACTIVO
}
