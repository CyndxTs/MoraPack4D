/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       SaludController.java
 [**/

package com.pucp.dp1.grupo4d.morapack.controller;

import com.pucp.dp1.grupo4d.morapack.model.entity.ParametrosEntity;
import com.pucp.dp1.grupo4d.morapack.repository.ParametrosRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import javax.sql.DataSource;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Salud del server y de la BD (público). Con los planes gratuitos el server de Render se duerme y TiDB tarda en
 * responder la primera consulta: el front lo llama al entrar y cada 5 min con sesión (servidor/estado.js), y cron-job.org
 * lo llama durante el día para mantenerlos despiertos.
 *   200 { bd: "ACTIVA", latenciaMs, verificarSalud }
 *   503 { bd: "ERROR", mensaje, verificarSalud }
 */
@RestController
public class SaludController {
    private static final int TIMEOUT_CONSULTA_S = 20;
    private final JdbcTemplate jdbc;
    private final ParametrosRepository parametrosRepository;
    // Último valor leído del parámetro: si la BD falla se sigue respetando lo que eligió el administrador
    private volatile boolean verificarSalud = true;

    public SaludController(DataSource dataSource, ParametrosRepository parametrosRepository) {
        this.jdbc = new JdbcTemplate(dataSource);
        this.jdbc.setQueryTimeout(TIMEOUT_CONSULTA_S);
        this.parametrosRepository = parametrosRepository;
    }

    @GetMapping("/api/health")
    public ResponseEntity<Map<String, Object>> salud() {
        Map<String, Object> respuesta = new LinkedHashMap<>();
        long inicio = System.currentTimeMillis();
        try {
            jdbc.queryForObject("SELECT 1", Integer.class);
            respuesta.put("bd", "ACTIVA");
            respuesta.put("latenciaMs", System.currentTimeMillis() - inicio);
            try {
                verificarSalud = parametrosRepository.findById(1).map(ParametrosEntity::getVerificarSalud).map(Boolean.TRUE::equals).orElse(true);
            } catch (RuntimeException ignored) { /* tabla sin la columna nueva: se asume activo */ }
            respuesta.put("verificarSalud", verificarSalud);
            return ResponseEntity.ok(respuesta);
        } catch (RuntimeException e) {
            System.out.printf("[!] SALUD: la BD no responde (%s)%n", e.getMessage());
            respuesta.put("bd", "ERROR");
            respuesta.put("mensaje", "La base de datos no responde.");
            respuesta.put("verificarSalud", verificarSalud);
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(respuesta);
        }
    }
}
