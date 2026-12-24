/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       EventoAeropuertoController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller.model;

import com.pucp.dp1.grupo4d.morapack.model.dto.EventoAeropuertoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.BusquedaRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.UserCodeRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.security.SesionActual;
import com.pucp.dp1.grupo4d.morapack.service.ProcesosService;
import com.pucp.dp1.grupo4d.morapack.service.model.EventoAeropuertoService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/eventos-aeropuerto")
public class EventoAeropuertoController {
    private final EventoAeropuertoService eventoAeropuertoService;
    private final ProcesosService procesosService;

    public EventoAeropuertoController(EventoAeropuertoService eventoAeropuertoService, ProcesosService procesosService) {
        this.eventoAeropuertoService = eventoAeropuertoService;
        this.procesosService = procesosService;
    }

    @PostMapping("/buscar")
    public ResponseEntity<ListResponse> buscar(@RequestBody BusquedaRequest request) {
        return ResponseEntity.ok(eventoAeropuertoService.buscar(request, SesionActual.espacio()));
    }

    @PostMapping("/registrar")
    public ResponseEntity<GenericResponse> registrar(@RequestBody EventoAeropuertoDTO dto) {
        return ResponseEntity.ok(procesosService.registrarEventoDeAeropuerto(dto));
    }

    @PostMapping("/anular")
    public ResponseEntity<GenericResponse> anular(@RequestBody UserCodeRequest request) {
        return ResponseEntity.ok(procesosService.anularEventoDeAeropuerto(request.getCodigo()));
    }
}
