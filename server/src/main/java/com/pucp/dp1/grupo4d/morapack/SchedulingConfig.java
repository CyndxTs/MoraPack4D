/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       SchedulingConfig.java
 [**/

package com.pucp.dp1.grupo4d.morapack;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Tareas programadas (vigilar replanificación, purga, limpieza de simulaciones).
 * En modo seed (--seed) no se activan: el seed borra y recrea las tablas y una tarea que consulte
 * PARAMETROS en ese momento solo llenaría la consola de errores.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "morapack.seed.enabled", havingValue = "false", matchIfMissing = true)
public class SchedulingConfig {
}
