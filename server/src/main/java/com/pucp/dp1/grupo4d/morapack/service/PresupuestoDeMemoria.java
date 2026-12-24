/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PresupuestoDeMemoria.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.util.function.BooleanSupplier;

/**
 * Tope global de las tareas pesadas (simulaciones) según la RAM de la máquina, no un número fijo.
 *  - La JVM tiene 'maxMemory'. De ahí se aparta lo que usa el server solo (operación, cachés, Tomcat): 'reservaBaseMb'.
 *  - Cada simulación reserva 'mbPorSimulacion' al empezar y lo libera al terminar.
 *  - Si no cabe, espera "en cola" hasta que otra termine. Siempre entra al menos una.
 * En Render free (~384 MB para la JVM) caben pocas a la vez; en una máquina mayor caben más, sin tocar nada.
 */
@Component
public class PresupuestoDeMemoria {
    private static final long MB = 1024L * 1024L;
    private final long presupuestoMb;
    private final long mbPorSimulacion;
    private long reservadoMb = 0;
    private int enCurso = 0;

    public PresupuestoDeMemoria(@Value("${morapack.tareas.memoria-base-mb:192}") long reservaBaseMb,
                                @Value("${morapack.tareas.memoria-simulacion-mb:48}") long mbPorSimulacion) {
        long maximoMb = Runtime.getRuntime().maxMemory() / MB;
        this.presupuestoMb = Math.max(mbPorSimulacion, maximoMb - reservaBaseMb);
        this.mbPorSimulacion = mbPorSimulacion;
        System.out.printf(">> Memoria: %d MB para la JVM, %d MB para simulaciones (%d MB cada una, hasta %d a la vez)%n",
                maximoMb, presupuestoMb, mbPorSimulacion, Math.max(1, presupuestoMb / mbPorSimulacion));
    }

    /** Espera a que haya memoria para una simulación. Devuelve false si 'seguir' dejó de ser cierto mientras esperaba. */
    public synchronized boolean reservarSimulacion(BooleanSupplier seguir) throws InterruptedException {
        while (enCurso > 0 && reservadoMb + mbPorSimulacion > presupuestoMb) {
            if (!seguir.getAsBoolean()) return false;
            wait(2000); // se despierta al liberarse una o cada 2 s para ver si la detuvieron
        }
        if (!seguir.getAsBoolean()) return false;
        reservadoMb += mbPorSimulacion;
        enCurso++;
        return true;
    }

    public synchronized void liberarSimulacion() {
        if (enCurso == 0) return;
        reservadoMb = Math.max(0, reservadoMb - mbPorSimulacion);
        enCurso--;
        notifyAll();
    }

    public synchronized int simulacionesEnCurso() { return enCurso; }
}
