/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       EstadoAeropuerto.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service.model;

import com.pucp.dp1.grupo4d.morapack.algorithm.Problematica.CambioDeSede;
import com.pucp.dp1.grupo4d.morapack.model.algorithm.VentanaCierre;
import com.pucp.dp1.grupo4d.morapack.model.entity.EventoAeropuertoEntity;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Situación de un aeropuerto en un espacio y escenario: el estado vigente más los eventos que aún no se aplican.
 */
public class EstadoAeropuerto {
    private final String codigo;
    private boolean abierto;
    private boolean esSede;
    private final List<EventoAeropuertoEntity> pendientes = new ArrayList<>();
    private final List<VentanaCierre> cierres = new ArrayList<>();
    private final List<CambioDeSede> cambiosDeSede = new ArrayList<>();

    public EstadoAeropuerto(String codigo, boolean abierto, boolean esSede) {
        this.codigo = codigo;
        this.abierto = abierto;
        this.esSede = esSede;
    }

    // ¿Permanece abierto al menos 'horas' seguidas dentro de [inicio, fin]?
    public boolean tieneHorarioAbierto(LocalDateTime inicio, LocalDateTime fin, int horas) {
        LocalDateTime cursor = inicio;
        for (VentanaCierre cierre : cierres) { // ordenadas por inicio
            if (cierre.hasta() != null && !cierre.hasta().isAfter(cursor)) continue;
            if (!cierre.desde().isBefore(cursor.plusHours(horas))) return true;
            if (cierre.hasta() == null) return false;
            cursor = cierre.hasta();
        }
        return !cursor.plusHours(horas).isAfter(fin);
    }

    public String getCodigo() { return codigo; }
    public boolean isAbierto() { return abierto; }
    public void setAbierto(boolean abierto) { this.abierto = abierto; }
    public boolean isEsSede() { return esSede; }
    public void setEsSede(boolean esSede) { this.esSede = esSede; }
    public List<EventoAeropuertoEntity> getPendientes() { return pendientes; }
    public List<VentanaCierre> getCierres() { return cierres; }
    public List<CambioDeSede> getCambiosDeSede() { return cambiosDeSede; }
}
