/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PoolDeConexionesConfig.java
 [**/

package com.pucp.dp1.grupo4d.morapack;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

/**
 * Tamaño del pool de conexiones a la BD a partir de los hilos de tareas, para no cuadrarlo a mano.
 * Una tarea solo toma una conexión mientras corre una consulta, así que no hace falta una por hilo:
 * con 1 por cada 4 hilos + 2 de margen (mínimo 10) las tareas se turnan sin esperar segundos.
 * Con los valores por defecto (81 hilos) da 22. DB_POOL_SIZE, si está, manda.
 */
@Configuration
public class PoolDeConexionesConfig {

    static int tamanioPara(int hilos) {
        return Math.max(10, Math.round(hilos / 4f) + 2);
    }

    @Bean
    static BeanPostProcessor tamanioDelPool(Environment env) {
        return new BeanPostProcessor() {
            @Override
            public Object postProcessBeforeInitialization(Object bean, String nombre) {
                if (!(bean instanceof HikariDataSource ds)) return bean;
                String fijo = env.getProperty("DB_POOL_SIZE");
                int tamanio;
                if (fijo != null && !fijo.isBlank()) {
                    tamanio = Integer.parseInt(fijo.trim());
                } else {
                    int hilos = env.getProperty("morapack.tareas.hilos-importacion", Integer.class, 36)
                            + env.getProperty("morapack.tareas.hilos-simulacion", Integer.class, 18)
                            + env.getProperty("morapack.tareas.hilos-operacion", Integer.class, 4)
                            + env.getProperty("morapack.tareas.hilos-exportacion", Integer.class, 18)
                            + env.getProperty("morapack.tareas.hilos-simulacion-cliente", Integer.class, 5);
                    tamanio = tamanioPara(hilos);
                }
                ds.setMaximumPoolSize(tamanio);
                System.out.printf(">> Pool de BD: hasta %d conexiones%n", tamanio);
                return bean;
            }

            @Override
            public Object postProcessAfterInitialization(Object bean, String nombre) {
                return bean;
            }
        };
    }
}
