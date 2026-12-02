/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ProgressPayload.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto.payload;

import lombok.Data;
import lombok.AllArgsConstructor;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ProgressPayload {
    private String proceso;
    private Integer completado;
    private Integer total;
    // Importaciones de archivo: avance general (0-100) proporcional al archivo y lote actual / lotes estimados
    private Integer general;
    private Integer lote;
    private Integer lotes;

    public ProgressPayload(String proceso, Integer completado, Integer total) {
        this.proceso = proceso;
        this.completado = completado;
        this.total = total;
    }
}
