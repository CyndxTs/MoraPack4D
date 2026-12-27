/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ReporteClienteService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.model.dto.request.ClientReportRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.AeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.security.UsuarioPrincipal;
import com.pucp.dp1.grupo4d.morapack.service.model.AeropuertoService;
import com.pucp.dp1.grupo4d.morapack.service.model.UsuarioService;
import com.pucp.dp1.grupo4d.morapack.service.reporte.FilaCliente;
import com.pucp.dp1.grupo4d.morapack.service.reporte.ReportePdfService;
import com.pucp.dp1.grupo4d.morapack.service.reporte.ReporteTxtCliente;
import org.springframework.stereotype.Service;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Métricas y reportes del cliente. Se arman en memoria (nada queda en el disco del server):
 *  - De los pedidos que elija: siempre PDF.
 *  - De su última simulación: PDF o TXT.
 * El envío va solo al correo de la propia cuenta; las demos solo descargan.
 */
@Service
public class ReporteClienteService {
    public static final int MAX_PEDIDOS = 100;
    private static final long PAUSA_ENTRE_CORREOS_MS = 60_000L;

    public record Archivo(String nombre, byte[] contenido, boolean esPdf) {}

    private final HistorialClienteService historialClienteService;
    private final SimulacionClienteService simulacionClienteService;
    private final ReportePdfService reportePdfService;
    private final AeropuertoService aeropuertoService;
    private final UsuarioService usuarioService;
    private final CorreoService correoService;
    private final Map<String, Long> ultimoCorreo = new ConcurrentHashMap<>();

    public ReporteClienteService(HistorialClienteService historialClienteService, SimulacionClienteService simulacionClienteService, ReportePdfService reportePdfService,
                                 AeropuertoService aeropuertoService, UsuarioService usuarioService, CorreoService correoService) {
        this.historialClienteService = historialClienteService;
        this.simulacionClienteService = simulacionClienteService;
        this.reportePdfService = reportePdfService;
        this.aeropuertoService = aeropuertoService;
        this.usuarioService = usuarioService;
        this.correoService = correoService;
    }

    // Métricas de todos los pedidos del cliente
    public Map<String, Object> resumen(UsuarioPrincipal cliente) {
        List<HistorialClienteService.Ficha> fichas = historialClienteService.fichas(cliente.codigo(), cliente.espacio(), null, false);
        Map<String, Object> r = metricas(FilaCliente.metricasDe(fichas.stream().map(HistorialClienteService.Ficha::fila).toList()));
        r.put("activos", fichas.stream().filter(f -> "EN_CURSO".equals(f.vista())).count());
        return r;
    }

    private static Map<String, Object> metricas(FilaCliente.Metricas m) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("pedidos", m.pedidos());
        r.put("productos", m.productos());
        r.put("entregados", m.entregados());
        r.put("aTiempo", m.aTiempo());
        r.put("noEntregados", m.noEntregados());
        r.put("horasPromedio", m.horasPromedio());
        r.put("plazoUtilizado", m.plazoUtilizado());
        return r;
    }

    public Archivo generar(UsuarioPrincipal cliente, ClientReportRequest request) {
        if (request == null) throw new G4DException("Elige los pedidos del reporte.");
        boolean deSimulacion = "SIMULACION".equalsIgnoreCase(request.getOrigen());
        boolean esPdf = !deSimulacion || !"txt".equalsIgnoreCase(request.getFormato());
        List<FilaCliente> filas = deSimulacion ? this.filasDeSimulacion(cliente) : this.filasDePedidos(cliente, request.getCodigos());
        String titulo = deSimulacion ? "Reporte de simulación" : "Reporte de pedidos";
        String nombre = deSimulacion ? "MoraPack-simulacion" : "MoraPack-pedidos";
        try {
            if (!esPdf) return new Archivo(nombre + ".txt", ReporteTxtCliente.generar(titulo, cliente.codigo(), request.getHusoHorario(), filas).getBytes(StandardCharsets.UTF_8), false);
            ByteArrayOutputStream salida = new ByteArrayOutputStream();
            reportePdfService.generarDeCliente(salida, titulo, cliente.codigo(), request.getHusoHorario(), filas);
            return new Archivo(nombre + ".pdf", salida.toByteArray(), true);
        } catch (IOException e) {
            System.out.printf("[X] REPORTE DE CLIENTE FALLIDO: %s%n", e.getMessage());
            throw new G4DException("Ocurrió un error al generar el reporte.");
        }
    }

    private List<FilaCliente> filasDePedidos(UsuarioPrincipal cliente, List<String> codigos) {
        if (codigos == null || codigos.isEmpty()) throw new G4DException("Elige los pedidos del reporte.");
        if (codigos.size() > MAX_PEDIDOS) throw new G4DException(String.format("El reporte admite hasta %d pedidos.", MAX_PEDIDOS));
        List<FilaCliente> filas = historialClienteService.fichas(cliente.codigo(), cliente.espacio(), new HashSet<>(codigos), true).stream().map(HistorialClienteService.Ficha::fila).toList();
        if (filas.isEmpty()) throw new G4DException("Los pedidos elegidos ya no existen.");
        return filas;
    }

    private List<FilaCliente> filasDeSimulacion(UsuarioPrincipal cliente) {
        Map<String, String> ciudades = new HashMap<>();
        for (AeropuertoEntity a : aeropuertoService.findAll()) ciudades.put(a.getCodigo(), a.getCiudad());
        return simulacionClienteService.filas(cliente, ciudades);
    }

    public GenericResponse enviar(UsuarioPrincipal cliente, ClientReportRequest request) {
        if (cliente.esDemo()) throw new G4DException("Las cuentas demo no envían correos.");
        if (!correoService.estaConfigurado()) throw new G4DException("El envío de correos no está disponible.");
        String correo = usuarioService.findByCodigo(cliente.codigo()).orElseThrow(() -> new G4DException("Tu cuenta no existe.")).getCorreo();
        long ahora = System.currentTimeMillis();
        Long anterior = ultimoCorreo.put(cliente.codigo(), ahora);
        if (anterior != null && ahora - anterior < PAUSA_ENTRE_CORREOS_MS) {
            ultimoCorreo.put(cliente.codigo(), anterior);
            throw new G4DException("Acabas de enviar un reporte. Espera un minuto para enviar otro.");
        }
        try {
            Archivo archivo = this.generar(cliente, request);
            String titulo = archivo.nombre().contains("simulacion") ? "Reporte de simulación" : "Reporte de pedidos";
            String html = CorreoService.plantilla(titulo, """
                  <p style="margin:0;color:#c9d5f0">Adjuntamos el reporte que pediste desde MoraPack.</p>
                """);
            correoService.enviar(correo, "MoraPack · " + titulo, html, "Adjuntamos el reporte que pediste desde MoraPack.", List.of(new CorreoService.Adjunto(archivo.nombre(), archivo.contenido())));
        } catch (RuntimeException e) {
            ultimoCorreo.remove(cliente.codigo()); // no salió: puede reintentar enseguida
            throw e;
        }
        return new GenericResponse(true, String.format("El reporte se envió a %s.", correo));
    }
}
