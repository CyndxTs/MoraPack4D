/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       CierreDTO.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

// Horario cerrado de un aeropuerto (UTC); 'hasta' null = sin reapertura programada
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CierreDTO {
    private String desde;
    private String hasta;
}
