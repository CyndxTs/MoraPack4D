/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       VisitaDemoDTO.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto;

import lombok.Data;

@Data
public class VisitaDemoDTO implements DTO {
    private String codigo;
    private String roles;
    private String dispositivo;
    private String fechaHoraInicio;
    private String fechaHoraUltimoAcceso;
    private String fechaHoraLiberacion;
    private String fechaHoraEliminacion;
    private Boolean enUso;
}
