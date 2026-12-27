/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ClientReportRequest.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto.request;

import java.util.List;
import lombok.Data;

// Pedidos que eligió el cliente, para simularlos o para su reporte
@Data
public class ClientReportRequest {
    private List<String> codigos;
    private String origen;         // PEDIDOS | SIMULACION (de dónde sale el reporte)
    private String formato;        // pdf | txt (los de pedidos siempre son PDF)
    private Integer husoHorario;
}
