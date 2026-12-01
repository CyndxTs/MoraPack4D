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
    // Repetidos (contra la BD y dentro del archivo): true = se omiten; false = la importación se cancela con error.
    //  AEROPUERTOS: mismo código | PLANES: mismo origen, destino y hora de salida | PEDIDOS (simulación): mismo código
    private Boolean omitirRepetidos;

    public boolean debeOmitirRepetidos() {
        return omitirRepetidos == null || omitirRepetidos;
    }
}
