/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       AeropuertoController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller.model;

import com.pucp.dp1.grupo4d.morapack.security.SesionActual;
import com.pucp.dp1.grupo4d.morapack.service.model.EventoAeropuertoService;
import com.pucp.dp1.grupo4d.morapack.service.ProcesosService;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.UserCodeRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.AeropuertoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.FilterRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ListRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.service.model.AeropuertoService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/aeropuertos")
public class AeropuertoController {
    private final AeropuertoService aeropuertoService;
    private final EventoAeropuertoService eventoAeropuertoService;
    private final ProcesosService procesosService;

    public AeropuertoController(AeropuertoService aeropuertoService, EventoAeropuertoService eventoAeropuertoService, ProcesosService procesosService) {
        this.aeropuertoService = aeropuertoService;
        this.eventoAeropuertoService = eventoAeropuertoService;
        this.procesosService = procesosService;
    }

    @GetMapping
    public ResponseEntity<ListResponse> listar() {
        ListRequest request = new ListRequest(0, 30);
        ListResponse response = aeropuertoService.listar(request);
        return this.conEstado(response);
    }

    @PostMapping("/listar")
    public ResponseEntity<ListResponse> listar(@RequestBody ListRequest request) {
        ListResponse response = aeropuertoService.listar(request);
        return this.conEstado(response);
    }

    @PostMapping("/filtrar")
    public ResponseEntity<ListResponse> filtrar(@RequestBody FilterRequest<AeropuertoDTO> request) {
        ListResponse response = aeropuertoService.filtrar(request);
        return this.conEstado(response);
    }

    @PostMapping("/buscar")
    public ResponseEntity<ListResponse> buscar(@RequestBody com.pucp.dp1.grupo4d.morapack.model.dto.request.BusquedaRequest request) {
        return this.conEstado(aeropuertoService.buscar(request));
    }

    // Solo ADMINISTRADOR (ver SecurityConfig). Para cerrarlo, reabrirlo o cambiar su sede: /api/eventos-aeropuerto
    @PostMapping("/eliminar")
    public ResponseEntity<GenericResponse> eliminar(@RequestBody UserCodeRequest request) {
        return ResponseEntity.ok(procesosService.eliminarAeropuerto(request.getCodigo()));
    }

    // Abierto o cerrado y sede o no dependen del espacio de quien consulta (una demo tiene sus propios eventos)
    private ResponseEntity<ListResponse> conEstado(ListResponse response) {
        eventoAeropuertoService.completar(response.getDtos(), SesionActual.espacio());
        return ResponseEntity.ok(response);
    }
}
