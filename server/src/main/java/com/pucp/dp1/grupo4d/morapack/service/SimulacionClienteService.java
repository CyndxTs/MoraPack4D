/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       SimulacionClienteService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.model.dto.SolucionDTO;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.security.UsuarioPrincipal;
import com.pucp.dp1.grupo4d.morapack.service.reporte.FilaCliente;
import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * "Simular entrega" del cliente: una por cliente a la vez. Se planifica una sola vez y el recorrido completo se entrega al
 * front, que maneja el reloj (velocidad, pausa) por su cuenta. No guarda nada en la BD.
 * El cliente elige qué pedidos ver: los activos se planifican (un estimado) y los entregados repiten su recorrido real.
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
        volatile Set<String> reales = Set.of(); // ya entregados: su recorrido no es un estimado
    }

    private final Map<String, Simulacion> simulaciones = new ConcurrentHashMap<>();
    public static final int MAX_PEDIDOS = 10;
    private final ObjectProvider<G4DService> g4dService;
    private final HistorialClienteService historialClienteService;
    private final ObjectProvider<SimulacionClienteService> self;

    public SimulacionClienteService(ObjectProvider<G4DService> g4dService, HistorialClienteService historialClienteService, ObjectProvider<SimulacionClienteService> self) {
        this.g4dService = g4dService;
        this.historialClienteService = historialClienteService;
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
        r.put("reales", s.reales);
        if (conSolucion) r.put("solucion", s.solucion);
        r.put("inicio", s.inicio != null ? G4DUtility.Convertor.toDisplayString(s.inicio) : null);
        return r;
    }

    // 'codigos' vacío = todos sus pedidos activos
    public Map<String, Object> iniciar(UsuarioPrincipal cliente, List<String> codigos) {
        if (codigos != null && codigos.size() > MAX_PEDIDOS) throw new G4DException(String.format("Puedes simular hasta %d pedidos a la vez.", MAX_PEDIDOS));
        Simulacion nueva = new Simulacion();
        Simulacion vigente = simulaciones.compute(cliente.duenio(), (k, actual) -> (actual != null && "CARGANDO".equals(actual.estado)) ? actual : nueva);
        if (vigente != nueva) throw new G4DException("Ya se está preparando tu simulación.");
        try {
            self.getObject().planificar(nueva.id, cliente.duenio(), cliente.codigo(), cliente.espacio(), codigos);
        } catch (RuntimeException e) {
            simulaciones.remove(cliente.duenio(), nueva);
            throw new G4DException("Hay muchas simulaciones en espera. Intenta en unos minutos.");
        }
        return vista(nueva);
    }

    @Async("simulacionClienteExecutor")
    public void planificar(String id, String duenio, String codCliente, String espacio, List<String> codigos) {
        Simulacion s = simulaciones.get(duenio);
        if (s == null || !s.id.equals(id)) return; // la detuvo antes de empezar
        try {
            LocalDateTime inicio = LocalDateTime.now().withNano(0).plusSeconds(SEGUNDOS_PARA_PLANIFICAR);
            boolean todos = codigos == null || codigos.isEmpty();
            List<HistorialClienteService.Ficha> elegidos = todos ? List.of() : historialClienteService.fichas(codCliente, espacio, new HashSet<>(codigos), true);
            Set<String> activos = new HashSet<>();
            List<HistorialClienteService.Ficha> entregados = new ArrayList<>();
            for (HistorialClienteService.Ficha f : elegidos) {
                if ("EN_CURSO".equals(f.vista())) activos.add(f.fila().codigo());
                else if (!f.tramos().isEmpty()) entregados.add(f);
            }
            if (!todos && activos.isEmpty() && entregados.isEmpty()) throw new G4DException("Los pedidos elegidos no tienen un recorrido para mostrar.");
            SolucionDTO solucion = new SolucionDTO();
            if (todos || !activos.isEmpty()) {
                try {
                    solucion = g4dService.getObject().simularEntregas("CLIENTE-" + id, espacio, codCliente, inicio, todos ? null : activos);
                } catch (G4DException e) {
                    if (entregados.isEmpty()) throw e;
                    s.mensaje = e.getMessage(); // se muestran al menos los entregados
                }
            }
            HistorialClienteService.agregarRecorridos(solucion, codCliente, entregados);
            Set<String> reales = new HashSet<>();
            entregados.forEach(f -> reales.add(f.fila().codigo()));
            s.reales = reales;
            s.solucion = solucion;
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

    // Pedidos de la última simulación, para su reporte
    public List<FilaCliente> filas(UsuarioPrincipal cliente, Map<String, String> ciudades) {
        Simulacion s = simulaciones.get(cliente.duenio());
        if (s == null || s.solucion == null) throw new G4DException("La simulación ya no está disponible. Vuelve a simular para generar su reporte.");
        s.ultimoUsoMs = System.currentTimeMillis();
        return HistorialClienteService.filasDe(s.solucion, s.reales, ciudades);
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
