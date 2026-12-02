/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PaisController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller.model;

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
    private final com.pucp.dp1.grupo4d.morapack.service.model.AeropuertoService aeropuertoService;

    public PaisController(PaisService paisService, com.pucp.dp1.grupo4d.morapack.service.model.AeropuertoService aeropuertoService) {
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

    // Solo ADMINISTRADOR (ver SecurityConfig). codigo = nombre del país
    @PostMapping("/deshabilitar")
    public ResponseEntity<com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse> deshabilitar(@RequestBody com.pucp.dp1.grupo4d.morapack.model.dto.request.UserCodeRequest request) {
        var pais = paisService.findByNombre(request.getCodigo() == null ? "" : request.getCodigo().trim())
                .orElseThrow(() -> new com.pucp.dp1.grupo4d.morapack.model.exception.G4DException(String.format("El país ('%s') no existe.", request.getCodigo())));
        return ResponseEntity.ok(paisService.deshabilitar(pais.getNombre(), aeropuertoService.contarHabilitadosDePais(pais.getId())));
    }
}
