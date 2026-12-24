/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PlanController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller.model;

import com.pucp.dp1.grupo4d.morapack.service.ProcesosService;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.UserCodeRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.PlanDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ImportRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ListRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.PlanSearchRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.service.model.PlanService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/planes")
public class PlanController {
    private final PlanService planService;
    private final ProcesosService procesosService;

    public PlanController(PlanService planService, ProcesosService procesosService) {
        this.procesosService = procesosService;
        this.planService = planService;
    }

    @GetMapping
    public ResponseEntity<ListResponse> listar() {
        ListRequest request = new ListRequest(0, 30);
        ListResponse response = planService.listar(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/buscar")
    public ResponseEntity<ListResponse> buscar(@RequestBody PlanSearchRequest request) {
        return ResponseEntity.ok(planService.buscar(request));
    }

    @PostMapping("/listar")
    public ResponseEntity<ListResponse> listar(@RequestBody ListRequest request) {
        ListResponse response = planService.listar(request);
        return ResponseEntity.ok(response);
    }

    // Bajas: solo dejan la solicitud, las completa ProcesosService
    @PostMapping("/deshabilitar")
    public ResponseEntity<GenericResponse> desactivar(@RequestBody UserCodeRequest request) {
        return ResponseEntity.ok(procesosService.desactivarPlan(request.getCodigo()));
    }

    @PostMapping("/reactivar")
    public ResponseEntity<GenericResponse> reactivar(@RequestBody UserCodeRequest request) {
        return ResponseEntity.ok(procesosService.reactivarPlan(request.getCodigo()));
    }

    @PostMapping("/eliminar")
    public ResponseEntity<GenericResponse> eliminar(@RequestBody UserCodeRequest request) {
        return ResponseEntity.ok(procesosService.eliminarPlan(request.getCodigo()));
    }
}
