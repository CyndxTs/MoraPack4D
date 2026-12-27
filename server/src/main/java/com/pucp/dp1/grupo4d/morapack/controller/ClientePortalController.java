/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ClientePortalController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller;

import com.pucp.dp1.grupo4d.morapack.service.SimulacionClienteService;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.SolutionPayload;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.CancelationRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ClientOrderRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ClientReportRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ListRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.security.SesionActual;
import com.pucp.dp1.grupo4d.morapack.service.ClientePortalService;
import com.pucp.dp1.grupo4d.morapack.service.ReporteClienteService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.nio.charset.StandardCharsets;
import java.util.Map;

// Espacio del cliente (rol CLIENTE). El código del cliente siempre sale de la sesión, nunca del cuerpo.
@RestController
@RequestMapping("/api/cliente")
public class ClientePortalController {
    private final ClientePortalService clientePortalService;
    private final SimulacionClienteService simulacionClienteService;
    private final ReporteClienteService reporteClienteService;

    public ClientePortalController(ClientePortalService clientePortalService, SimulacionClienteService simulacionClienteService, ReporteClienteService reporteClienteService) {
        this.clientePortalService = clientePortalService;
        this.simulacionClienteService = simulacionClienteService;
        this.reporteClienteService = reporteClienteService;
    }

    private String codigoSesion() {
        return SesionActual.requerir().codigo();
    }

    @PostMapping("/aeropuertos")
    public ResponseEntity<ListResponse> aeropuertos() {
        return ResponseEntity.ok(clientePortalService.aeropuertos());
    }

    @PostMapping("/condiciones")
    public ResponseEntity<Map<String, Object>> condiciones() {
        return ResponseEntity.ok(clientePortalService.condiciones());
    }

    @PostMapping("/operacion")
    public ResponseEntity<SolutionPayload> operacion() {
        return ResponseEntity.ok(clientePortalService.operacion(codigoSesion()));
    }

    @PostMapping("/pedidos")
    public ResponseEntity<ListResponse> pedidos(@RequestBody(required = false) ListRequest request) {
        return ResponseEntity.ok(clientePortalService.pedidos(codigoSesion(), request));
    }

    @PostMapping("/pedidos/registrar")
    public ResponseEntity<GenericResponse> registrar(@RequestBody ClientOrderRequest request) {
        return ResponseEntity.ok(clientePortalService.registrar(codigoSesion(), request));
    }

    @PostMapping("/pedidos/cancelar")
    public ResponseEntity<GenericResponse> cancelar(@RequestBody CancelationRequest request) {
        return ResponseEntity.ok(clientePortalService.cancelar(codigoSesion(), request.getCodigo()));
    }

    // ---------- "Simular entrega": muestra los pedidos que elija (los activos se planifican en RAM); el front maneja la velocidad ----------
    @PostMapping("/simulacion/iniciar")
    public ResponseEntity<Map<String, Object>> iniciarSimulacion(@RequestBody(required = false) ClientReportRequest request) {
        return ResponseEntity.ok(simulacionClienteService.iniciar(SesionActual.requerir(), request != null ? request.getCodigos() : null));
    }

    @PostMapping("/simulacion/estado")
    public ResponseEntity<Map<String, Object>> estadoDeSimulacion(@RequestParam(defaultValue = "false") boolean resumen) {
        return ResponseEntity.ok(simulacionClienteService.estado(SesionActual.requerir(), resumen));
    }

    @PostMapping("/simulacion/detener")
    public ResponseEntity<Map<String, Object>> detenerSimulacion() {
        return ResponseEntity.ok(simulacionClienteService.detener(SesionActual.requerir()));
    }

    // ---------- Métricas y reportes ----------
    @PostMapping("/resumen")
    public ResponseEntity<Map<String, Object>> resumen() {
        return ResponseEntity.ok(reporteClienteService.resumen(SesionActual.requerir()));
    }

    @PostMapping("/reporte")
    public ResponseEntity<byte[]> reporte(@RequestBody ClientReportRequest request) {
        ReporteClienteService.Archivo archivo = reporteClienteService.generar(SesionActual.requerir(), request);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + archivo.nombre() + "\"")
                .contentType(archivo.esPdf() ? MediaType.APPLICATION_PDF : new MediaType(MediaType.TEXT_PLAIN, StandardCharsets.UTF_8))
                .body(archivo.contenido());
    }

    // Solo al correo de la propia cuenta
    @PostMapping("/reporte/enviar")
    public ResponseEntity<GenericResponse> enviarReporte(@RequestBody ClientReportRequest request) {
        return ResponseEntity.ok(reporteClienteService.enviar(SesionActual.requerir(), request));
    }
}
