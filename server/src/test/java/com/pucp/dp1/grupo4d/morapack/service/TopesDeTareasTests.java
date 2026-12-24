package com.pucp.dp1.grupo4d.morapack.service;

import org.junit.jupiter.api.Test;
import java.util.concurrent.atomic.AtomicBoolean;
import static org.junit.jupiter.api.Assertions.*;

class TopesDeTareasTests {

    @Test
    void siempreEntraUnaSimulacionYLaSiguienteEsperaSiNoCabe() throws Exception {
        // Presupuesto para una sola: la segunda espera hasta que se libere la primera
        long maximoMb = Runtime.getRuntime().maxMemory() / (1024 * 1024);
        PresupuestoDeMemoria p = new PresupuestoDeMemoria(maximoMb - 50, 50);
        assertTrue(p.reservarSimulacion(() -> true));
        AtomicBoolean entro = new AtomicBoolean(false);
        Thread otra = new Thread(() -> { try { entro.set(p.reservarSimulacion(() -> true)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } });
        otra.start();
        Thread.sleep(300);
        assertFalse(entro.get());
        p.liberarSimulacion();
        otra.join(3000);
        assertTrue(entro.get());
        assertEquals(1, p.simulacionesEnCurso());
    }

    @Test
    void unaSimulacionDetenidaMientrasEsperaNoEntra() throws Exception {
        long maximoMb = Runtime.getRuntime().maxMemory() / (1024 * 1024);
        PresupuestoDeMemoria p = new PresupuestoDeMemoria(maximoMb - 50, 50);
        assertTrue(p.reservarSimulacion(() -> true));
        assertFalse(p.reservarSimulacion(() -> false));
        assertEquals(1, p.simulacionesEnCurso());
    }

    @Test
    void elPoolDeConexionesSaleDeLosHilos() {
        assertEquals(22, com.pucp.dp1.grupo4d.morapack.PoolDeConexionesConfigAcceso.tamanioPara(81));
        assertEquals(10, com.pucp.dp1.grupo4d.morapack.PoolDeConexionesConfigAcceso.tamanioPara(8));
    }
}
