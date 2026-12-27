/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ListRequest.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto.request;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ListRequest {
    private Integer pagina;
    private Integer tamanio;
    // Opcional, según la pantalla (p. ej. la vista del cliente: EN_CURSO | ENTREGADOS | NO_ENTREGADOS)
    private String filtro;

    public ListRequest(Integer pagina, Integer tamanio) {
        this.pagina = pagina;
        this.tamanio = tamanio;
    }
}
