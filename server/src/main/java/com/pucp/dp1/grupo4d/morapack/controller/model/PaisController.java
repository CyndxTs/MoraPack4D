/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PaisController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller.model;

import com.pucp.dp1.grupo4d.morapack.service.ProcesosService;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.UserCodeRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.PaisDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.*;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.service.model.PaisService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/paises")
public class PaisController {
    private final PaisService paisService;
    private final ProcesosService procesosService;
    private final com.pucp.dp1.grupo4d.morapack.service.model.AeropuertoService aeropuertoService;

    public PaisController(PaisService paisService, com.pucp.dp1.grupo4d.morapack.service.model.AeropuertoService aeropuertoService, ProcesosService procesosService) {
        this.procesosService = procesosService;
        this.paisService = paisService;
        this.aeropuertoService = aeropuertoService;
    }

    @GetMapping
    public ResponseEntity<ListResponse> listar() {
        ListRequest request = new ListRequest(0, 30);
        ListResponse response = paisService.listar(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/listar")
    public ResponseEntity<ListResponse> listar(@RequestBody ListRequest request) {
        ListResponse response = paisService.listar(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/filtrar")
    public ResponseEntity<ListResponse> filtrar(@RequestBody FilterRequest<PaisDTO> request) {
        ListResponse response = paisService.filtrar(request);
        return ResponseEntity.ok(response);
    }

    // Pantalla Países: búsqueda paginada (texto + continente) con la cantidad de aeropuertos habilitados de cada uno
    @PostMapping("/buscar")
    public ResponseEntity<ListResponse> buscar(@RequestBody com.pucp.dp1.grupo4d.morapack.model.dto.request.BusquedaRequest request) {
        return ResponseEntity.ok(paisService.buscar(request, aeropuertoService::contarHabilitadosDePais));
    }

    @PostMapping("/continentes")
    public ResponseEntity<java.util.List<String>> continentes() {
        return ResponseEntity.ok(paisService.nombresDeContinentes());
    }

    // Solo ADMINISTRADOR (ver SecurityConfig). 'codigo' = nombre del país
    @PostMapping("/deshabilitar")
    public ResponseEntity<GenericResponse> desactivar(@RequestBody UserCodeRequest request) {
        return ResponseEntity.ok(procesosService.desactivarPais(request.getCodigo()));
    }

    @PostMapping("/reactivar")
    public ResponseEntity<GenericResponse> reactivar(@RequestBody UserCodeRequest request) {
        return ResponseEntity.ok(procesosService.reactivarPais(request.getCodigo()));
    }

    @PostMapping("/eliminar")
    public ResponseEntity<GenericResponse> eliminar(@RequestBody UserCodeRequest request) {
        return ResponseEntity.ok(procesosService.eliminarPais(request.getCodigo()));
    }
}
