/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PaginaController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller;

import com.pucp.dp1.grupo4d.morapack.util.PaginaServer;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.nio.charset.StandardCharsets;

// Raíz del server: página para quien la abre en el navegador (la API vive en /api)
@RestController
public class PaginaController {
    public static final MediaType HTML = new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8);
    private final PaginaServer paginaServer;

    public PaginaController(PaginaServer paginaServer) {
        this.paginaServer = paginaServer;
    }

    @GetMapping("/")
    public ResponseEntity<String> inicio() {
        return ResponseEntity.ok().contentType(HTML).body(paginaServer.inicio());
    }
}
