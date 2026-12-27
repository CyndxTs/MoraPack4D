/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PurgaService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

/**
 * Borra físicamente de la BD lo que ya está cerrado y nadie usa, de hijos a padres y en lotes pequeños: cada lote es una
 * transacción corta. Antes de cada uno se pide permiso ('ejecutar'): si el algoritmo está corriendo, se deja para la
 * siguiente limpieza. Los pedidos reales nunca se borran: al pasar el tiempo de conservación se quita solo su detalle.
 *
 * Se hace en Java y no con procedimientos/eventos SQL porque TiDB Cloud no los soporta.
 */
@Service
public class PurgaService {
    private static final int LOTE = 500;
    private static final long PAUSA_MS = 100L;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaccion;

    public PurgaService(JdbcTemplate jdbc, PlatformTransactionManager transactionManager) {
        this.jdbc = jdbc;
        this.transaccion = new TransactionTemplate(transactionManager);
        this.transaccion.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    // El algoritmo empezó a correr: se abandona la limpieza actual
    private static class Ocupado extends RuntimeException {
        Ocupado() { super(null, null, false, false); }
    }

    // Con los ids de un lote en el lugar de ':ids'
    private int conIds(String sql, List<Long> ids) {
        return jdbc.update(sql.replace(":ids", String.join(",", Collections.nCopies(ids.size(), "?"))), ids.toArray());
    }

    // Repite: elige hasta 500 ids con 'seleccion' y ejecuta 'sentencias' sobre ellos, en una transacción por lote
    private int porLotes(Predicate<Runnable> ejecutar, String seleccion, Object[] args, String... sentencias) {
        int total = 0;
        while (true) {
            int[] elegidos = new int[1];
            boolean libre = ejecutar.test(() -> transaccion.execute(status -> {
                List<Long> ids = jdbc.queryForList(seleccion + " LIMIT " + LOTE, Long.class, args);
                if (ids.isEmpty()) return null;
                for (String sentencia : sentencias) this.conIds(sentencia, ids);
                elegidos[0] = ids.size();
                return null;
            }));
            if (!libre) throw new Ocupado();
            total += elegidos[0];
            if (elegidos[0] < LOTE) return total;
            try {
                Thread.sleep(PAUSA_MS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new Ocupado();
            }
        }
    }

    private static final String SEGMENTACIONES_DE_PEDIDOS = "(SELECT s.`id` FROM `SEGMENTACION` s WHERE s.`id_pedido` IN (:ids))";
    private static final String BORRAR_REGISTROS_DE_PEDIDOS = "DELETE FROM `REGISTRO` WHERE `id_lote` IN (SELECT l.`id` FROM `LOTE` l WHERE l.`id_segmentacion` IN " + SEGMENTACIONES_DE_PEDIDOS + ")";
    private static final String BORRAR_LOTES_DE_PEDIDOS = "DELETE FROM `LOTE` WHERE `id_segmentacion` IN " + SEGMENTACIONES_DE_PEDIDOS;
    private static final String BORRAR_SEGMENTACIONES_DE_PEDIDOS = "DELETE FROM `SEGMENTACION` WHERE `id_pedido` IN (:ids)";

    // Recorrido de los pedidos entregados, antes de borrar su detalle
    private static final String GUARDAR_RECORRIDO_DE_PEDIDOS = """
            INSERT INTO `PEDIDO_TRAMO` (`cod_lote`, `cantidad`, `cod_vuelo`, `capacidad_vuelo`, `cod_origen`, `cod_destino`, `fh_salida`, `fh_llegada`, `id_pedido`)
            SELECT l.`codigo`, l.`tamanio`, v.`codigo`, v.`capacidad`, o.`codigo`, d.`codigo`, v.`fh_salida`, v.`fh_llegada`, s.`id_pedido`
            FROM `SEGMENTACION` s
              INNER JOIN `LOTE` l ON l.`id_segmentacion` = s.`id`
              INNER JOIN `RUTA_POR_VUELO` rv ON rv.`id_ruta` = l.`id_ruta`
              INNER JOIN `VUELO` v ON v.`id` = rv.`id_vuelo`
              INNER JOIN `PLAN` p ON p.`id` = v.`id_plan`
              INNER JOIN `AEROPUERTO` o ON o.`id` = p.`id_aeropuerto_origen`
              INNER JOIN `AEROPUERTO` d ON d.`id` = p.`id_aeropuerto_destino`
            WHERE s.`fh_sustitucion` IS NULL AND s.`id_pedido` IN (:ids)
            """;

    // Rutas que ningún lote usa y vuelos que ninguna ruta usa (sin carga, o ya terminados)
    private void borrarRutasYVuelosSinUso(Predicate<Runnable> ejecutar, Map<String, Integer> eliminados, Timestamp corte) {
        eliminados.merge("rutas", this.porLotes(ejecutar,
                "SELECT ru.`id` FROM `RUTA` ru WHERE NOT EXISTS (SELECT 1 FROM `LOTE` l WHERE l.`id_ruta` = ru.`id`)", new Object[0],
                "DELETE FROM `RUTA_POR_VUELO` WHERE `id_ruta` IN (:ids)", "DELETE FROM `RUTA` WHERE `id` IN (:ids)"), Integer::sum);
        eliminados.merge("vuelos", this.porLotes(ejecutar,
                "SELECT v.`id` FROM `VUELO` v WHERE (v.`capacidad_disponible` = v.`capacidad` OR v.`fh_llegada` < ?) AND NOT EXISTS (SELECT 1 FROM `RUTA_POR_VUELO` rv WHERE rv.`id_vuelo` = v.`id`)", new Object[]{corte},
                "DELETE FROM `VUELO` WHERE `id` IN (:ids)"), Integer::sum);
    }

    /**
     * @param corteDeOperacion lo que terminó antes ya no entra en ninguna ventana de replanificación
     * @param corteDeConservacion lo que terminó antes ya cumplió su tiempo de conservación (PARAMETROS)
     * @param ejecutar corre un lote si nada está usando los datos; false = ocupado
     */
    public Map<String, Integer> purgar(LocalDateTime corteDeOperacion, LocalDateTime corteDeConservacion, Predicate<Runnable> ejecutar) {
        Timestamp operacion = Timestamp.valueOf(corteDeOperacion), conservacion = Timestamp.valueOf(corteDeConservacion);
        Object[] nada = new Object[0];
        Map<String, Integer> eliminados = new LinkedHashMap<>();
        try {
            // 1. Registros que una replanificación o una cancelación dio de baja
            eliminados.put("registros", this.porLotes(ejecutar, "SELECT r.`id` FROM `REGISTRO` r WHERE r.`sigue_vigente` = 0", nada, "DELETE FROM `REGISTRO` WHERE `id` IN (:ids)"));
            // 2. Planificación de pedidos cancelados o vencidos (el pedido se conserva)
            eliminados.put("planes de pedidos cancelados", this.porLotes(ejecutar,
                    "SELECT DISTINCT p.`id` FROM `PEDIDO` p INNER JOIN `SEGMENTACION` s ON s.`id_pedido` = p.`id` WHERE p.`tipo_escenario` = 'OPERACION' AND p.`estado` <> 'ACTIVO'", nada,
                    BORRAR_REGISTROS_DE_PEDIDOS, BORRAR_LOTES_DE_PEDIDOS, BORRAR_SEGMENTACIONES_DE_PEDIDOS));
            // 3. Detalle de pedidos entregados hace más del tiempo de conservación: se copian su salida, su llegada y su recorrido
            eliminados.put("detalles de pedidos entregados", this.porLotes(ejecutar, """
                    SELECT p.`id` FROM `PEDIDO` p
                      INNER JOIN `SEGMENTACION` s ON s.`id_pedido` = p.`id`
                      LEFT JOIN `LOTE` l ON l.`id_segmentacion` = s.`id`
                      LEFT JOIN `RUTA` r ON r.`id` = l.`id_ruta`
                    WHERE p.`tipo_escenario` = 'OPERACION' AND p.`estado` = 'ACTIVO' AND p.`fue_atendido` = 1
                    GROUP BY p.`id`, p.`fh_generacion`
                    HAVING COALESCE(MAX(r.`fh_llegada`), p.`fh_generacion`) < ?
                    """, new Object[]{conservacion}, """
                    UPDATE `PEDIDO` p SET
                      p.`fh_salida` = COALESCE((SELECT MIN(r.`fh_salida`) FROM `SEGMENTACION` s INNER JOIN `LOTE` l ON l.`id_segmentacion` = s.`id` INNER JOIN `RUTA` r ON r.`id` = l.`id_ruta` WHERE s.`id_pedido` = p.`id` AND s.`fh_sustitucion` IS NULL), p.`fh_generacion`),
                      p.`fh_llegada` = COALESCE((SELECT MAX(r.`fh_llegada`) FROM `SEGMENTACION` s INNER JOIN `LOTE` l ON l.`id_segmentacion` = s.`id` INNER JOIN `RUTA` r ON r.`id` = l.`id_ruta` WHERE s.`id_pedido` = p.`id` AND s.`fh_sustitucion` IS NULL), p.`fh_generacion`)
                    WHERE p.`id` IN (:ids)
                    """, GUARDAR_RECORRIDO_DE_PEDIDOS, BORRAR_REGISTROS_DE_PEDIDOS, BORRAR_LOTES_DE_PEDIDOS, BORRAR_SEGMENTACIONES_DE_PEDIDOS));
            // 4. Lotes reemplazados por una replanificación que ya no tienen registros, y sus segmentaciones
            eliminados.put("lotes", this.porLotes(ejecutar,
                    "SELECT l.`id` FROM `LOTE` l WHERE l.`estado` = 'REPLANIFICADO' AND NOT EXISTS (SELECT 1 FROM `REGISTRO` r WHERE r.`id_lote` = l.`id`)", nada, "DELETE FROM `LOTE` WHERE `id` IN (:ids)"));
            eliminados.put("segmentaciones", this.porLotes(ejecutar,
                    "SELECT s.`id` FROM `SEGMENTACION` s WHERE s.`fh_sustitucion` IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `LOTE` l WHERE l.`id_segmentacion` = s.`id`)", nada, "DELETE FROM `SEGMENTACION` WHERE `id` IN (:ids)"));
            // 5. Rutas y vuelos
            this.borrarRutasYVuelosSinUso(ejecutar, eliminados, operacion);
            // 6. Eventos anulados o que ya cumplieron su efecto
            eliminados.put("eventos de vuelo", this.porLotes(ejecutar,
                    "SELECT e.`id` FROM `EVENTO_VUELO` e WHERE e.`habilitado` = 0 OR (e.`tipo_escenario` = 'OPERACION' AND GREATEST(e.`fh_fin`, COALESCE(e.`fh_nueva_llegada`, e.`fh_fin`)) < ?)", new Object[]{operacion},
                    "DELETE FROM `EVENTO_VUELO` WHERE `id` IN (:ids)"));
            // Los aplicados de una demo definen el estado de sus aeropuertos: se borran con la demo
            eliminados.put("eventos de aeropuerto", this.porLotes(ejecutar,
                    "SELECT e.`id` FROM `EVENTO_AEROPUERTO` e WHERE e.`estado` = 'ANULADO' OR (e.`estado` = 'APLICADO' AND e.`espacio` = 'REAL' AND e.`fh_aplicacion` < ?)", new Object[]{conservacion},
                    "DELETE FROM `EVENTO_AEROPUERTO` WHERE `id` IN (:ids)"));
            eliminados.put("resúmenes de planes", this.porLotes(ejecutar, "SELECT r.`id` FROM `RESUMEN_PLAN` r WHERE r.`fh_planificacion` < ?", new Object[]{conservacion}, "DELETE FROM `RESUMEN_PLAN` WHERE `id` IN (:ids)"));
            // 7. Catálogo eliminado que ya nadie menciona
            eliminados.put("planes", this.porLotes(ejecutar, """
                    SELECT p.`id` FROM `PLAN` p WHERE p.`habilitado` = 0
                      AND NOT EXISTS (SELECT 1 FROM `VUELO` v WHERE v.`id_plan` = p.`id`) AND NOT EXISTS (SELECT 1 FROM `EVENTO_VUELO` e WHERE e.`id_plan` = p.`id`)
                    """, nada, "DELETE FROM `PLAN` WHERE `id` IN (:ids)"));
            eliminados.put("aeropuertos", this.porLotes(ejecutar, """
                    SELECT a.`id` FROM `AEROPUERTO` a WHERE a.`habilitado` = 0
                      AND NOT EXISTS (SELECT 1 FROM `PLAN` p WHERE p.`id_aeropuerto_origen` = a.`id` OR p.`id_aeropuerto_destino` = a.`id`)
                      AND NOT EXISTS (SELECT 1 FROM `PEDIDO` pe WHERE pe.`id_aeropuerto_destino` = a.`id`)
                      AND NOT EXISTS (SELECT 1 FROM `RUTA` r WHERE r.`id_aeropuerto_origen` = a.`id` OR r.`id_aeropuerto_destino` = a.`id`)
                      AND NOT EXISTS (SELECT 1 FROM `REGISTRO` re WHERE re.`id_aeropuerto` = a.`id`)
                      AND NOT EXISTS (SELECT 1 FROM `EVENTO_AEROPUERTO` e WHERE e.`id_aeropuerto` = a.`id`)
                    """, nada, "DELETE FROM `AEROPUERTO` WHERE `id` IN (:ids)"));
            eliminados.put("países", this.porLotes(ejecutar, """
                    SELECT p.`id` FROM `PAIS` p WHERE p.`habilitado` = 0
                      AND NOT EXISTS (SELECT 1 FROM `AEROPUERTO` a WHERE a.`id_pais` = p.`id`)
                      AND NOT EXISTS (SELECT 1 FROM `USUARIO` u WHERE u.`id_pais` = p.`id`)
                      AND NOT EXISTS (SELECT 1 FROM `VERIFICACION_CORREO` v WHERE v.`id_pais` = p.`id`)
                    """, nada, "DELETE FROM `PAIS` WHERE `id` IN (:ids)"));
        } catch (Ocupado e) {
            System.out.println("[*] LIMPIEZA EN PAUSA: hay una planificación en curso, sigue en la próxima.");
        }
        return eliminados;
    }

    // Todo lo guardado por una demo (quien llama ya verificó que nadie la usa). Sus rutas y vuelos quedan sin lotes y los
    // quita la siguiente limpieza.
    public int borrarEspacio(String espacio) {
        Predicate<Runnable> directo = lote -> { lote.run(); return true; };
        Object[] args = new Object[]{espacio};
        int total = this.porLotes(directo, "SELECT p.`id` FROM `PEDIDO` p WHERE p.`espacio` = ?", args,
                BORRAR_REGISTROS_DE_PEDIDOS, BORRAR_LOTES_DE_PEDIDOS, BORRAR_SEGMENTACIONES_DE_PEDIDOS, "DELETE FROM `PEDIDO_TRAMO` WHERE `id_pedido` IN (:ids)", "DELETE FROM `PEDIDO` WHERE `id` IN (:ids)");
        for (String tabla : List.of("EVENTO_VUELO", "EVENTO_AEROPUERTO", "RESUMEN_PLAN")) {
            total += this.porLotes(directo, "SELECT t.`id` FROM `" + tabla + "` t WHERE t.`espacio` = ?", args, "DELETE FROM `" + tabla + "` WHERE `id` IN (:ids)");
        }
        return total;
    }

    // Demos ya cerradas que todavía tienen datos (el server se reinició, o se apagó mientras los borraba)
    public List<String> demosCerradasConDatos() {
        return jdbc.queryForList("""
                SELECT d.`espacio` FROM (
                    SELECT DISTINCT `espacio` FROM `PEDIDO` UNION SELECT DISTINCT `espacio` FROM `EVENTO_VUELO`
                    UNION SELECT DISTINCT `espacio` FROM `EVENTO_AEROPUERTO` UNION SELECT DISTINCT `espacio` FROM `RESUMEN_PLAN`
                ) d
                WHERE d.`espacio` <> 'REAL' AND NOT EXISTS (SELECT 1 FROM `VISITA_DEMO` v WHERE v.`codigo` = d.`espacio` AND v.`fh_eliminacion` IS NULL)
                """, String.class);
    }
}
