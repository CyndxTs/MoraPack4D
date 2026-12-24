/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       Aeropuerto.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.algorithm;

import java.time.LocalDateTime;
import java.util.*;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;

public class Aeropuerto {
    private String codigo;
    private String continente;
    private String pais;
    private String ciudad;
    private String alias;
    private Integer husoHorario;
    private Integer capacidad;
    private Double latitud;
    private Double longitud;
    private Boolean esSede;
    private List<Registro> registros;
    private List<VentanaCierre> cierres;            // horarios cerrados (eventos de aeropuerto)
    private LocalDateTime finDeDespacho;            // retiro de sede: desde aquí no salen pedidos nuevos (null = sin retiro)
    private LocalDateTime inicioDeDesignacion;      // será sede desde aquí: no se usa como escala (null = no aplica)

    public Aeropuerto() {
        this.codigo = G4DUtility.Generator.getUniqueString("AER");
        this.capacidad = 0;
        this.esSede = false;
        this.registros = new ArrayList<>();
        this.cierres = new ArrayList<>();
    }

    public Aeropuerto replicar(Map<String, Lote> poolLotes) {
        Aeropuerto aeropuerto = new Aeropuerto();
        aeropuerto.codigo = this.codigo;
        aeropuerto.continente = this.continente;
        aeropuerto.pais = this.pais;
        aeropuerto.ciudad = this.ciudad;
        aeropuerto.alias = this.alias;
        aeropuerto.husoHorario = this.husoHorario;
        aeropuerto.capacidad = this.capacidad;
        aeropuerto.latitud = this.latitud;
        aeropuerto.longitud = this.longitud;
        aeropuerto.esSede = this.esSede;
        aeropuerto.cierres = this.cierres;
        aeropuerto.finDeDespacho = this.finDeDespacho;
        aeropuerto.inicioDeDesignacion = this.inicioDeDesignacion;
        this.registros.forEach(r -> aeropuerto.registros.add(r.replicar(poolLotes)));
        return aeropuerto;
    }

    // ---------- Horarios (eventos de aeropuerto) ----------
    // ¿Puede salir un pedido nuevo de esta sede en 'salida'?
    public boolean puedeDespacharEn(LocalDateTime salida) {
        if (this.finDeDespacho != null && !salida.isBefore(this.finDeDespacho)) return false;
        return this.cierres.stream().noneMatch(c -> c.seCruzaCon(salida, salida.plusSeconds(1)));
    }

    // ¿Puede hacer escala aquí un lote entre esos instantes?
    public boolean admiteEscala(LocalDateTime ingreso, LocalDateTime egreso) {
        if (this.inicioDeDesignacion != null && egreso.isAfter(this.inicioDeDesignacion)) return false;
        return this.cierres.stream().noneMatch(c -> c.seCruzaCon(ingreso, egreso));
    }

    // ¿Puede recibir como destino final un pedido generado en 'generacion'?
    public boolean admiteEntrega(LocalDateTime ingreso, LocalDateTime egreso, LocalDateTime generacion) {
        return this.cierres.stream().noneMatch(c -> c.afectaAPedidoDe(generacion) && c.seCruzaCon(ingreso, egreso));
    }

    public Lote generarLoteDeProductos(int cantProd) {
        if(this.esSede) {
            Lote lote = new Lote();
            lote.setTamanio(cantProd);
            return lote;
        } else return null;
    }

    public Integer obtenerCapacidadDisponible(LocalDateTime inicio, LocalDateTime fin) {
        Map<LocalDateTime, Integer> movimientos = new TreeMap<>();
        List<Registro> registrosVigentes = this.registros.stream().filter(Registro::getSigueVigente).sorted(Comparator.comparing(Registro::getFechaHoraIngreso).thenComparing(Registro::getFechaHoraEgreso)).toList();
        registrosVigentes.forEach(r -> {
            LocalDateTime rInstanteIngreso = r.getFechaHoraIngreso(), rInstanteEgreso = r.getFechaHoraEgreso();
            if(rInstanteIngreso.isBefore(fin) && rInstanteEgreso.isAfter(inicio)) {
                movimientos.merge(rInstanteIngreso, -r.getLote().getTamanio(), Integer::sum);
                movimientos.merge(rInstanteEgreso, +r.getLote().getTamanio(), Integer::sum);
            }
        });
        int capDisp = this.capacidad, minCapDisp = this.capacidad;
        for(int cantProd : movimientos.values()) {
            capDisp += cantProd;
            minCapDisp = Math.min(minCapDisp, capDisp);
        }
        return minCapDisp;
    }

    public Double obtenerDistanciaHasta(Aeropuerto destino) {
        return G4DUtility.Calculator.getGeodesicDistance(this.latitud, this.longitud, destino.latitud, destino.longitud);
    }

    public Registro obtenerRegistroDeLoteDeProductos(Lote lote) {
        return this.registros.stream().filter(Registro::getSigueVigente).filter(r -> r.getLote().equals(lote)).findFirst().orElse(null);
    }

    public void agregarRegistroDeLoteDeProductos(Lote lote, LocalDateTime fechaHoraIngreso, LocalDateTime fechaHoraEgreso, boolean softInsert) {
        Registro registro = new Registro();
        registro.setFechaHoraIngreso(fechaHoraIngreso);
        registro.setFechaHoraEgreso(fechaHoraEgreso);
        registro.setLote(lote);
        if(softInsert) {
            Registro rLoteNoVigente = this.registros.stream().filter(r -> !r.getSigueVigente() && r.esEquivalente(registro)).findFirst().orElse(null);
            if(rLoteNoVigente != null) {
                rLoteNoVigente.setSigueVigente(true);
            } else this.registros.add(registro);
        } else this.registros.add(registro);
    }

    // Devuelve true solo si había un registro vigente del lote (evita liberar capacidad dos veces)
    public boolean eliminarRegistroDeLoteDeProductos(Lote lote, boolean softDelete) {
        Registro rLoteVigente = this.registros.stream().filter(r -> r.getSigueVigente() && r.getLote().equals(lote)).findFirst().orElse(null);
        if(rLoteVigente != null) {
            if(softDelete) {
                rLoteVigente.setSigueVigente(false);
            } else this.registros.remove(rLoteVigente);
            return true;
        }
        return false;
    }

    // Libera de RAM los registros de lotes ya desalojados y los no vigentes que terminaron antes del corte
    public int desalojarRegistros(Set<Lote> lotesDesalojados, LocalDateTime instanteDeCorte) {
        int antes = this.registros.size();
        this.registros.removeIf(r -> lotesDesalojados.contains(r.getLote()) || (!r.getSigueVigente() && !r.getFechaHoraEgreso().isAfter(instanteDeCorte)));
        return antes - this.registros.size();
    }

    @Override
    public String toString() {
        return this.codigo;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Aeropuerto that = (Aeropuerto) o;
        return codigo != null && codigo.equals(that.codigo);
    }

    @Override
    public int hashCode() {
        return codigo != null ? codigo.hashCode() : 0;
    }

    public String getCodigo() {
        return codigo;
    }

    public void setCodigo(String codigo) {
        this.codigo = codigo;
    }

    public String getCiudad() {
        return ciudad;
    }

    public void setCiudad(String ciudad) {
        this.ciudad = ciudad;
    }

    public String getPais() {
        return pais;
    }

    public void setPais(String pais) {
        this.pais = pais;
    }

    public String getContinente() {
        return continente;
    }

    public void setContinente(String continente) {
        this.continente = continente;
    }

    public String getAlias() {
        return alias;
    }

    public void setAlias(String alias) {
        this.alias = alias;
    }

    public Integer getHusoHorario() {
        return husoHorario;
    }

    public void setHusoHorario(int husoHorario) {
        this.husoHorario = husoHorario;
    }

    public Integer getCapacidad() {
        return capacidad;
    }

    public void setCapacidad(int capacidad) {
        this.capacidad = capacidad;
    }

    public Double getLatitud() {
        return latitud;
    }

    public void setLatitud(double latitud) {
        this.latitud = latitud;
    }

    public Double getLongitud() {
        return longitud;
    }

    public void setLongitud(double longitud) {
        this.longitud = longitud;
    }

    public Boolean getEsSede() {
        return esSede;
    }

    public void setEsSede(boolean esSede) {
        this.esSede = esSede;
    }

    public List<Registro> getRegistros() {
        return registros;
    }

    public void setRegistros(List<Registro> registros) {
        this.registros = registros;
    }

    public List<VentanaCierre> getCierres() { return cierres; }
    public void setCierres(List<VentanaCierre> cierres) { this.cierres = cierres; }
    public LocalDateTime getFinDeDespacho() { return finDeDespacho; }
    public void setFinDeDespacho(LocalDateTime finDeDespacho) { this.finDeDespacho = finDeDespacho; }
    public LocalDateTime getInicioDeDesignacion() { return inicioDeDesignacion; }
    public void setInicioDeDesignacion(LocalDateTime inicioDeDesignacion) { this.inicioDeDesignacion = inicioDeDesignacion; }
}
