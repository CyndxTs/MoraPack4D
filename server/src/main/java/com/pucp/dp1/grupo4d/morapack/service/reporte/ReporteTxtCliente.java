/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ReporteTxtCliente.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service.reporte;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

// Reporte de texto de la simulación de un cliente
public final class ReporteTxtCliente {
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final String LINEA = "=".repeat(100);

    private ReporteTxtCliente() {}

    public static String zona(Integer huso) {
        return (huso == null || huso == 0) ? "UTC" : String.format("UTC%s%d", huso > 0 ? "+" : "-", Math.abs(huso));
    }

    private static String fecha(LocalDateTime f, Integer huso) {
        return f == null ? "-" : (huso == null ? f : f.plusHours(huso)).format(FMT);
    }

    // 30.5 h -> "1 d 6 h"
    public static String duracion(Double horas) {
        if (horas == null) return "-";
        long total = Math.round(horas);
        return total >= 24 ? String.format("%d d %d h", total / 24, total % 24) : String.format("%d h", total);
    }

    public static String porcentaje(Double v) {
        return v == null ? "-" : String.format(Locale.ROOT, "%.0f %%", 100 * v);
    }

    public static String generar(String titulo, String codCliente, Integer huso, List<FilaCliente> filas) {
        FilaCliente.Metricas m = FilaCliente.metricasDe(filas);
        StringBuilder s = new StringBuilder();
        s.append(LINEA).append("\nMORAPACK - ").append(titulo.toUpperCase(Locale.ROOT)).append('\n');
        s.append(String.format("Cliente %s | Generado %s | Horas en %s%n", codCliente, fecha(LocalDateTime.now(), huso), zona(huso))).append(LINEA).append("\n\n");
        s.append(String.format("%-24s%d%n", "Pedidos", m.pedidos())).append(String.format("%-24s%d%n", "Productos", m.productos()));
        s.append(String.format("%-24s%d de %d%n", "Entregados a tiempo", m.aTiempo(), m.entregados()));
        s.append(String.format("%-24s%s%n", "Entrega promedio", duracion(m.horasPromedio()))).append(String.format("%-24s%s%n%n", "Plazo utilizado", porcentaje(m.plazoUtilizado())));
        for (FilaCliente f : filas) {
            s.append("-".repeat(100)).append('\n');
            s.append(String.format("PEDIDO %s | %s %s | %d productos | %s%n", f.codigo(), f.codDestino(), f.ciudadDestino(), f.cantidad(), f.estado()));
            s.append(String.format("  Registrado: %s   Plazo: %s   Salida: %s   Entrega: %s%n", fecha(f.registrado(), huso), fecha(f.plazo(), huso), fecha(f.salida(), huso), fecha(f.entrega(), huso)));
            if (f.motivo() != null) s.append("  Motivo: ").append(f.motivo()).append('\n');
            f.rutas().forEach(r -> s.append("  Ruta: ").append(r).append('\n'));
        }
        return s.append(LINEA).append('\n').toString();
    }
}
