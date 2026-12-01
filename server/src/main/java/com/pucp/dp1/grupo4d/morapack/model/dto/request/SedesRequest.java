/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       SedesRequest.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto.request;

import lombok.Data;
import java.util.List;

@Data
public class SedesRequest {
    // Reemplaza todas las sedes (uso antiguo)
    private List<String> codigos;
    // Cambia solo un aeropuerto (lo que el administrador tocó): no pisa lo que otro haya cambiado mientras tanto
    private String codigo;
    private Boolean esSede;
}
