package com.pucp.dp1.grupo4d.morapack.service.model;

import com.pucp.dp1.grupo4d.morapack.model.algorithm.VentanaCierre;
import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import static org.junit.jupiter.api.Assertions.*;

// Cierres y reaperturas: qué pedidos se aceptan y a cuáles afecta un cierre
class HorarioDeAeropuertoTests {
    private static final LocalDateTime T = LocalDateTime.of(2026, 1, 10, 0, 0);

    private static EstadoAeropuerto con(VentanaCierre... cierres) {
        EstadoAeropuerto s = new EstadoAeropuerto("SKBO", true, false);
        s.getCierres().addAll(java.util.List.of(cierres));
        return s;
    }

    @Test
    void sinCierresSiempreHayHorario() {
        assertTrue(con().tieneHorarioAbierto(T, T.plusDays(3), 6));
    }

    @Test
    void cerradoDuranteTodoElPlazoSeRechaza() {
        assertFalse(con(new VentanaCierre(T.minusDays(1), null, T.minusDays(1))).tieneHorarioAbierto(T, T.plusDays(3), 6));
        assertFalse(con(new VentanaCierre(T.minusDays(1), T.plusDays(5), T.minusDays(1))).tieneHorarioAbierto(T, T.plusDays(3), 6));
    }

    @Test
    void seAceptaSiReabreDentroDelPlazo() {
        assertTrue(con(new VentanaCierre(T.minusDays(1), T.plusDays(1), T.minusDays(1))).tieneHorarioAbierto(T, T.plusDays(3), 6));
        assertTrue(con(new VentanaCierre(T.plusDays(2), null, T)).tieneHorarioAbierto(T, T.plusDays(3), 6));
    }

    @Test
    void elCierreNoAfectaLoAceptadoAntes() {
        VentanaCierre cierre = new VentanaCierre(T.plusHours(5), T.plusHours(10), T);
        assertFalse(cierre.afectaAPedidoDe(T.minusMinutes(1)));
        assertTrue(cierre.afectaAPedidoDe(T.plusMinutes(1)));
        assertTrue(cierre.seCruzaCon(T.plusHours(9), T.plusHours(12)));
        assertFalse(cierre.seCruzaCon(T.plusHours(10), T.plusHours(12)));
    }
}
