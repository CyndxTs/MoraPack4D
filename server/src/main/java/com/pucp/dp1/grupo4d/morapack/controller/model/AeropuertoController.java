/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       AeropuertoController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller.model;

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

    public AeropuertoController(AeropuertoService aeropuertoService) {
        this.aeropuertoService = aeropuertoService;
    }

    @GetMapping
    public ResponseEntity<ListResponse> listar() {
        ListRequest request = new ListRequest(0, 30);
        ListResponse response = aeropuertoService.listar(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/listar")
    public ResponseEntity<ListResponse> listar(@RequestBody ListRequest request) {
        ListResponse response = aeropuertoService.listar(request);
        return ResponseEntity.ok(response);
    }

    // Solo ADMINISTRADOR (ver SecurityConfig)
    @PostMapping("/sedes")
    public ResponseEntity<com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse> actualizarSedes(@RequestBody com.pucp.dp1.grupo4d.morapack.model.dto.request.SedesRequest request) {
        if (request.getCodigo() != null && request.getEsSede() != null) {
            return ResponseEntity.ok(aeropuertoService.cambiarSede(request.getCodigo(), request.getEsSede()));
        }
        return ResponseEntity.ok(aeropuertoService.actualizarSedes(request.getCodigos()));
    }

    @PostMapping("/filtrar")
    public ResponseEntity<ListResponse> filtrar(@RequestBody FilterRequest<AeropuertoDTO> request) {
        ListResponse response = aeropuertoService.filtrar(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/buscar")
    public ResponseEntity<ListResponse> buscar(@RequestBody com.pucp.dp1.grupo4d.morapack.model.dto.request.BusquedaRequest request) {
        return ResponseEntity.ok(aeropuertoService.buscar(request));
    }

    // Solo ADMINISTRADOR (ver SecurityConfig)
    @PostMapping("/deshabilitar")
    public ResponseEntity<com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse> deshabilitar(@RequestBody com.pucp.dp1.grupo4d.morapack.model.dto.request.UserCodeRequest request) {
        return ResponseEntity.ok(aeropuertoService.deshabilitar(request.getCodigo()));
    }
}
