/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       Plan.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.algorithm;

import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;
import com.pucp.dp1.grupo4d.morapack.algorithm.Problematica;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEvento;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;

public class Plan {
    private String codigo;
    private Integer capacidad;
    private Double duracion;
    private Double distancia;
    private LocalTime horaSalida;
    private LocalTime horaLlegada;
    private Aeropuerto origen;
    private Aeropuerto destino;
    private List<Evento> eventos;

    public Plan() {
        this.codigo = G4DUtility.Generator.getUniqueString("PLA");
        this.capacidad = 0;
        this.duracion = 0.0;
        this.distancia = 0.0;
        this.eventos = new ArrayList<>();
    }

    public Plan(Plan plan) {
        this.reasignar(plan);
        this.codigo = G4DUtility.Generator.getUniqueString("PLA");
    }

    public void reasignar(Plan plan) {
        this.codigo = plan.codigo;
        this.capacidad = plan.capacidad;
        this.duracion = plan.duracion;
        this.distancia = plan.distancia;
        this.horaSalida = plan.horaSalida;
        this.horaLlegada = plan.horaLlegada;
        this.origen = plan.origen;
        this.destino = plan.destino;
        this.eventos = new ArrayList<>(plan.eventos);
    }

    public Plan replicar(Map<String,Aeropuerto> poolAeropuertos, Map<String, Lote> poolLotes) {
        Plan plan = new Plan();
        plan.codigo = this.codigo;
        plan.capacidad = this.capacidad;
        plan.duracion = this.duracion;
        plan.distancia = this.distancia;
        plan.horaSalida = this.horaSalida;
        plan.horaLlegada = this.horaLlegada;
        plan.origen = (this.origen != null) ? poolAeropuertos.computeIfAbsent(this.origen.getCodigo(), codigo -> this.origen.replicar(poolLotes)) : null;
        plan.destino = (this.destino != null) ? poolAeropuertos.computeIfAbsent(this.destino.getCodigo(), codigo -> this.destino.replicar(poolLotes)) : null;
        this.eventos.forEach(e -> plan.eventos.add(e.replicar()));
        return plan;
    }

    // Instancia concreta de un vuelo del plan (salida, llegada y capacidad con eventos aplicados)
    public record Instancia(LocalDateTime salida, LocalDateTime llegada, int capacidad, boolean cancelada) {}

    // Último evento que afecta al vuelo que originalmente sale en 'salidaOriginal' (null si no hay)
    public Evento obtenerEventoDe(LocalDateTime salidaOriginal) {
        Evento ultimo = null;
        for (Evento evento : this.eventos) {
            if (evento.afectaA(salidaOriginal)) ultimo = evento;
        }
        return ultimo;
    }

    // Próximo vuelo del plan a partir de 'instanteDeReferencia', aplicando el evento que le corresponda.
    // Los vuelos duran como máximo 24 h, así que el rango se resuelve con toDateTimeRange.
    public Instancia obtenerInstancia(LocalDateTime instanteDeReferencia) {
        LocalDateTime[] dtr = G4DUtility.Convertor.toDateTimeRange(this.horaSalida, this.horaLlegada, instanteDeReferencia);
        Evento evento = this.obtenerEventoDe(dtr[0]);
        if (evento == null) return new Instancia(dtr[0], dtr[1], this.capacidad, false);
        return switch (evento.getTipo()) {
            case CANCELACION -> new Instancia(dtr[0], dtr[1], 0, true);
            case REPROGRAMACION -> new Instancia(evento.getFechaHoraSalida(), evento.getFechaHoraLlegada(), this.capacidad, false);
            case REAJUSTE_CAPACIDAD -> new Instancia(dtr[0], dtr[1], evento.getNuevaCapacidad(), false);
        };
    }

    public Double obtenerLejania(LocalDateTime instanteDeReferencia, Aeropuerto destino, double factorDeLejania) {
        Instancia instancia = this.obtenerInstancia(instanteDeReferencia);
        double tTranscurrido = G4DUtility.Calculator.getElapsedHours(instanteDeReferencia, instancia.llegada());
        double dFinal = this.destino.obtenerDistanciaHasta(destino);
        return tTranscurrido + factorDeLejania * dFinal;
    }

    public Vuelo obtenerVueloActivo(LocalDateTime instanteDeReferencia, Set<Vuelo> vuelosActivos) {
        Instancia instancia = this.obtenerInstancia(instanteDeReferencia);
        return vuelosActivos.stream().filter(v -> this.esEquivalente(v.getPlan()))
                                     .filter(v -> instancia.salida().equals(v.getFechaHoraSalida()) && instancia.llegada().equals(v.getFechaHoraLlegada()))
                                     .findFirst().orElse(null);
    }

    public Boolean esAlcanzable(Problematica problematica, Vuelo vueloReplanificado, LocalDateTime instanteDeReferenciaActual, LocalDateTime origInstanteDeIngreso, LocalDateTime origInstanteMinimoDeEgreso, LocalDateTime origInstanteMaximoDeEgreso, LocalDateTime instanteLimite, Aeropuerto destino, Set<Vuelo> vuelosActivos) {
        Instancia instancia = this.obtenerInstancia(instanteDeReferenciaActual);
        if(instancia.cancelada() || instancia.capacidad() <= 0) return false;
        LocalDateTime vInstanteDeSalida = instancia.salida(), vInstanteDeLLegada = instancia.llegada();
        if(vInstanteDeSalida.isBefore(origInstanteMinimoDeEgreso) || (!this.origen.getEsSede() && vInstanteDeSalida.isAfter(origInstanteMaximoDeEgreso)) || vInstanteDeLLegada.isAfter(instanteLimite)) return false;
        // Horarios de los aeropuertos: la sede despacha, la escala admite al lote todo lo que podría quedarse y el destino está abierto
        if(this.origen.getEsSede() && !this.origen.puedeDespacharEn(vInstanteDeSalida)) return false;
        boolean esDestinoFinal = this.destino.equals(destino);
        LocalDateTime finEnDestino = vInstanteDeLLegada.plusMinutes((long)(60*(esDestinoFinal ? problematica.maxHorasDeRecojo : problematica.maxHorasDeEstancia)));
        if(esDestinoFinal ? !this.destino.admiteEntrega(vInstanteDeLLegada, finEnDestino, problematica.generacionEnCurso) : !this.destino.admiteEscala(vInstanteDeLLegada, finEnDestino)) return false;
        // Las sedes tienen capacidad infinita: solo se valida la capacidad del origen si es un aeropuerto intermedio
        int origCapDisp = (this.origen.getEsSede()) ? Integer.MAX_VALUE : this.origen.obtenerCapacidadDisponible(origInstanteDeIngreso, vInstanteDeSalida);
        int destCapDisp = this.destino.obtenerCapacidadDisponible(vInstanteDeLLegada, finEnDestino);
        Vuelo vuelo = obtenerVueloActivo(instanteDeReferenciaActual, vuelosActivos);
        return origCapDisp > 0 && destCapDisp > 0 && (vuelo == null || (!vuelo.equals(vueloReplanificado) && vuelo.getCapacidadDisponible() > 0));
    }

    public Boolean esEquivalente(Plan plan) {
        return Objects.equals(origen, plan.origen) &&
               Objects.equals(destino, plan.destino) &&
               Objects.equals(horaSalida, plan.horaSalida) &&
               Objects.equals(horaLlegada, plan.horaLlegada);
    }

    @Override
    public String toString() {
        return this.codigo;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Plan that = (Plan) o;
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

    public Integer getCapacidad() {
        return capacidad;
    }

    public void setCapacidad(int capacidad) {
        this.capacidad = capacidad;
    }

    public Double getDistancia() {
        return distancia;
    }

    public void setDistancia() {
        this.distancia = this.origen.obtenerDistanciaHasta(this.destino);
    }

    public void setDistancia(double distancia) {
        this.distancia = distancia;
    }

    public Double getDuracion() {
        return duracion;
    }

    public void setDuracion() {
        LocalDateTime[] rango = G4DUtility.Convertor.toDateTimeRange(this.horaSalida, this.horaLlegada, LocalDateTime.now());
        this.duracion = G4DUtility.Calculator.getElapsedHours(rango[0], rango[1]);
    }

    public void setDuracion(double duracion) {
        this.duracion = duracion;
    }

    public LocalTime getHoraSalida() {
        return horaSalida;
    }

    public void setHoraSalida(LocalTime horaSalida) {
        this.horaSalida = horaSalida;
    }

    public LocalTime getHoraLlegada() {
        return horaLlegada;
    }

    public void setHoraLlegada(LocalTime horaLlegada) {
        this.horaLlegada = horaLlegada;
    }

    public Aeropuerto getOrigen() {
        return origen;
    }

    public void setOrigen(Aeropuerto origen) {
        this.origen = origen;
    }

    public Aeropuerto getDestino() {
        return destino;
    }

    public void setDestino(Aeropuerto destino) {
        this.destino = destino;
    }

    public List<Evento> getEventos() {
        return eventos;
    }

    public void setEventos(List<Evento> eventos) {
        this.eventos = eventos;
    }
}
