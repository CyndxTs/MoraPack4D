/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ProcesosController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller;

import com.pucp.dp1.grupo4d.morapack.service.ProcesosService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

// Bajas y eventos que el server todavía está completando (panel global)
@RestController
@RequestMapping("/api/procesos")
public class ProcesosController {
    private final ProcesosService procesosService;

    public ProcesosController(ProcesosService procesosService) {
        this.procesosService = procesosService;
    }

    @PostMapping("/listar")
    public ResponseEntity<Map<String, Object>> listar() {
        return ResponseEntity.ok(procesosService.listar());
    }
}
