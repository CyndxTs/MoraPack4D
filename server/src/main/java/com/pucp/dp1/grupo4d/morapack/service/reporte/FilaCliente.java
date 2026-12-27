/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       FilaCliente.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service.reporte;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Un pedido tal como sale en los reportes del cliente. Fechas en UTC (el reporte las pasa a la hora del usuario).
 * 'entregado' = ya llegó (o llega dentro de la simulación); 'motivo' = por qué no se entregó.
 */
public record FilaCliente(String codigo, String codDestino, String ciudadDestino, int cantidad, LocalDateTime registrado, LocalDateTime plazo,
                          LocalDateTime salida, LocalDateTime entrega, boolean entregado, String estado, String motivo, List<String> rutas) {

    public boolean aTiempo() {
        return entregado && entrega != null && (plazo == null || !entrega.isAfter(plazo));
    }

    // Qué parte del tiempo máximo se usó (null: no aplica, p. ej. entrega directa en una sede)
    public Double plazoUtilizado() {
        if (!entregado || entrega == null || plazo == null || registrado == null || !plazo.isAfter(registrado)) return null;
        return (double) Duration.between(registrado, entrega).toMinutes() / Duration.between(registrado, plazo).toMinutes();
    }

    // ---------- Métricas de un grupo de pedidos (las mismas en pantalla y en los reportes) ----------
    public record Metricas(int pedidos, int productos, int entregados, int aTiempo, int noEntregados, Double horasPromedio, Double plazoUtilizado) {}

    public static Metricas metricasDe(List<FilaCliente> filas) {
        List<FilaCliente> entregados = filas.stream().filter(FilaCliente::entregado).toList();
        var horas = entregados.stream().filter(f -> f.entrega() != null && f.registrado() != null)
                .mapToDouble(f -> Duration.between(f.registrado(), f.entrega()).toMinutes() / 60.0).average();
        var plazo = entregados.stream().map(FilaCliente::plazoUtilizado).filter(java.util.Objects::nonNull).mapToDouble(Double::doubleValue).average();
        return new Metricas(filas.size(), filas.stream().mapToInt(FilaCliente::cantidad).sum(), entregados.size(),
                (int) entregados.stream().filter(FilaCliente::aTiempo).count(), (int) filas.stream().filter(f -> f.motivo() != null).count(),
                horas.isPresent() ? horas.getAsDouble() : null, plazo.isPresent() ? plazo.getAsDouble() : null);
    }
}
