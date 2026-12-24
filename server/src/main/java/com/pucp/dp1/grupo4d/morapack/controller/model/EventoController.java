/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       EventoController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller.model;

import com.pucp.dp1.grupo4d.morapack.service.ProcesosService;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.UserCodeRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ListRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.service.model.EventoService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/eventos")
public class EventoController {
    private final EventoService eventoService;
    private final ProcesosService procesosService;

    public EventoController(EventoService eventoService, ProcesosService procesosService) {
        this.procesosService = procesosService;
        this.eventoService = eventoService;
    }

    @GetMapping
    public ResponseEntity<ListResponse> listar() {
        ListRequest request = new ListRequest(0, 30);
        ListResponse response = eventoService.listar(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/listar")
    public ResponseEntity<ListResponse> listar(@RequestBody ListRequest request) {
        ListResponse response = eventoService.listar(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/buscar")
    public ResponseEntity<ListResponse> buscar(@RequestBody com.pucp.dp1.grupo4d.morapack.model.dto.request.BusquedaRequest request) {
        return ResponseEntity.ok(eventoService.buscar(request));
    }

    @PostMapping("/deshabilitar")
    public ResponseEntity<GenericResponse> anular(@RequestBody UserCodeRequest request) {
        return ResponseEntity.ok(procesosService.anularEventoDeVuelo(request.getCodigo()));
    }
}
