/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       VentanaCierre.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.algorithm;

import java.time.LocalDateTime;

/**
 * Intervalo [desde, hasta) en que un aeropuerto está cerrado ('hasta' null = sin reapertura programada).
 * 'anunciadoEn': los pedidos generados antes ya estaban aceptados, así que el cierre no les impide llegar a su destino
 * (el cierre espera por ellos); para escalas y pedidos posteriores el horario se respeta siempre.
 */
public record VentanaCierre(LocalDateTime desde, LocalDateTime hasta, LocalDateTime anunciadoEn) {

    public boolean seCruzaCon(LocalDateTime inicio, LocalDateTime fin) {
        return desde.isBefore(fin) && (hasta == null || hasta.isAfter(inicio));
    }

    public boolean afectaAPedidoDe(LocalDateTime generacion) {
        return generacion == null || !generacion.isBefore(anunciadoEn);
    }
}
