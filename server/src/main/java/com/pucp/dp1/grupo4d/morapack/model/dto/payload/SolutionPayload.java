/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       SolutionPayload.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto.payload;

import com.pucp.dp1.grupo4d.morapack.model.dto.*;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Solución enviada al front. En operación también lleva:
 *  - estado: CARGANDO (se reconstruye desde la BD) | LISTA | SIN_DATOS (no hay plan vigente) | ERROR
 *  - version: crece con cada solución publicada; el front descarta las que sean más viejas que la que ya tiene
 *  - replanificando: hay una replanificación en curso (lanzada por cualquier trabajador)
 */
@Data
@NoArgsConstructor
public class SolutionPayload {
    private SolucionDTO solucion;
    private String estado;
    private Long version;
    private Boolean replanificando;

    public SolutionPayload(SolucionDTO solucion) {
        this.solucion = solucion;
    }

    public SolutionPayload(SolucionDTO solucion, String estado, Long version, Boolean replanificando) {
        this.solucion = solucion;
        this.estado = estado;
        this.version = version;
        this.replanificando = replanificando;
    }
}
