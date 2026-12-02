/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       BusquedaRequest.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto.request;

import lombok.Data;

// Búsqueda paginada de las pantallas de gestión: texto libre (LIKE en BD) + un filtro propio de cada pantalla
@Data
public class BusquedaRequest {
    private String texto;
    private String filtro;     // p. ej. continente (países) | SEDE / DESTINO (aeropuertos)
    private Integer pagina;
    private Integer tamanio;
}
