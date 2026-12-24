/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       SimulacionClienteService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.model.dto.SolucionDTO;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.security.UsuarioPrincipal;
import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * "Simular entrega" del cliente: una por cliente a la vez. Se planifica una sola vez y el recorrido completo se entrega al
 * front, que maneja el reloj (velocidad, pausa) por su cuenta. No guarda nada en la BD.
 */
@Service
public class SimulacionClienteService {
    private static final long SEGUNDOS_PARA_PLANIFICAR = 60L;  // primer instante en que el algoritmo puede usar un vuelo
    private static final long VIGENCIA_MS = 2L * 3600_000L;

    private static class Simulacion {
        final String id = G4DUtility.Generator.getUniqueString("SIM").substring(4);
        volatile long ultimoUsoMs = System.currentTimeMillis();
        volatile String estado = "CARGANDO";   // CARGANDO | LISTA | ERROR
        volatile String mensaje;
        volatile SolucionDTO solucion;
        volatile LocalDateTime inicio;
    }

    private final Map<String, Simulacion> simulaciones = new ConcurrentHashMap<>();
    private final ObjectProvider<G4DService> g4dService;
    private final ObjectProvider<SimulacionClienteService> self;

    public SimulacionClienteService(ObjectProvider<G4DService> g4dService, ObjectProvider<SimulacionClienteService> self) {
        this.g4dService = g4dService;
        this.self = self;
    }

    private static Map<String, Object> vista(Simulacion s) {
        return vista(s, true);
    }

    private static Map<String, Object> vista(Simulacion s, boolean conSolucion) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("existe", s != null);
        if (s == null) return r;
        r.put("id", s.id);
        r.put("estado", s.estado);
        r.put("mensaje", s.mensaje);
        if (conSolucion) r.put("solucion", s.solucion);
        r.put("inicio", s.inicio != null ? G4DUtility.Convertor.toDisplayString(s.inicio) : null);
        return r;
    }

    public Map<String, Object> iniciar(UsuarioPrincipal cliente) {
        Simulacion nueva = new Simulacion();
        Simulacion vigente = simulaciones.compute(cliente.duenio(), (k, actual) -> (actual != null && "CARGANDO".equals(actual.estado)) ? actual : nueva);
        if (vigente != nueva) throw new G4DException("Ya se está preparando tu simulación.");
        try {
            self.getObject().planificar(nueva.id, cliente.duenio(), cliente.codigo(), cliente.espacio());
        } catch (RuntimeException e) {
            simulaciones.remove(cliente.duenio(), nueva);
            throw new G4DException("Hay muchas simulaciones en espera. Intenta en unos minutos.");
        }
        return vista(nueva);
    }

    @Async("simulacionClienteExecutor")
    public void planificar(String id, String duenio, String codCliente, String espacio) {
        Simulacion s = simulaciones.get(duenio);
        if (s == null || !s.id.equals(id)) return; // la detuvo antes de empezar
        try {
            LocalDateTime inicio = LocalDateTime.now().withNano(0).plusSeconds(SEGUNDOS_PARA_PLANIFICAR);
            s.solucion = g4dService.getObject().simularEntregas("CLIENTE-" + id, espacio, codCliente, inicio);
            // Se ve desde el inicio de sus pedidos (el más antiguo en curso): lo que ya volaba se repite desde el principio
            s.inicio = com.pucp.dp1.grupo4d.morapack.util.FiltroSolucionCliente.inicioDe(s.solucion, LocalDateTime.now().withNano(0));
            s.estado = "LISTA";
        } catch (Exception e) {
            s.mensaje = (e instanceof G4DException && e.getMessage() != null) ? e.getMessage() : "No se pudo preparar la simulación. Intenta de nuevo.";
            s.estado = "ERROR";
            if (!(e instanceof G4DException)) System.out.printf("[X] SIMULACIÓN DE CLIENTE FALLIDA: %s%n", e);
        }
    }

    // 'resumen': sin el recorrido. El front lo consulta mientras la muestra, para saber si el server se reinició
    public Map<String, Object> estado(UsuarioPrincipal cliente, boolean resumen) {
        Simulacion s = simulaciones.get(cliente.duenio());
        if (s != null) s.ultimoUsoMs = System.currentTimeMillis();
        return vista(s, !resumen);
    }

    public Map<String, Object> detener(UsuarioPrincipal cliente) {
        simulaciones.remove(cliente.duenio());
        return vista(null);
    }

    public boolean tieneEnEspacio(String espacio) {
        return Espacio.esDemo(espacio) && simulaciones.entrySet().stream().anyMatch(e -> e.getKey().endsWith("@" + espacio) && "CARGANDO".equals(e.getValue().estado));
    }

    @Scheduled(fixedDelay = 1800000, initialDelay = 1800000)
    public void olvidarAntiguas() {
        long limite = System.currentTimeMillis() - VIGENCIA_MS;
        simulaciones.values().removeIf(s -> s.ultimoUsoMs < limite);
    }
}
