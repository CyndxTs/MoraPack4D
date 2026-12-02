/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ImportFileRequest.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto.request;

import lombok.Data;

@Data
public class ImportFileRequest {
    private String tipoArchivo;
    private String tipoEscenario;
    private String fechaHoraInicio;
    private String fechaHoraFin;
    // Solo para EVENTOS: el archivo trae el día; el mes y el año vienen aquí
    private Integer mes;
    private Integer anio;
    // Líneas con error (formato, datos inválidos o repetidos): true = se saltan; false (por defecto) = se cancela con error.
    // Repetidos: AEROPUERTOS mismo código | PLANES mismo origen, destino y hora de salida | PEDIDOS mismo código
    private Boolean omitirErrores;

    public boolean debeOmitirErrores() {
        return Boolean.TRUE.equals(omitirErrores);
    }
}
