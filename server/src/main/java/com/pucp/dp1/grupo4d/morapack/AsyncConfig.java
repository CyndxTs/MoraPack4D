/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       AsyncConfig.java
 [**/

package com.pucp.dp1.grupo4d.morapack;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.AsyncConfigurer;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import java.util.concurrent.Executor;

@Configuration
@EnableAsync
public class AsyncConfig implements AsyncConfigurer {
    // Hilos fijos (core = max): lo que pasa del límite espera en cola. Con core < max, ThreadPoolTaskExecutor solo
    // crea hilos extra cuando la cola se llena, así que el límite real era el core.
    @Value("${morapack.tareas.hilos-importacion:5}")
    private int hilosImportacion;

    @Value("${morapack.tareas.hilos-simulacion:6}")
    private int hilosSimulacion;

    @Bean("importationExecutor")
    public Executor importationExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(hilosImportacion);
        executor.setMaxPoolSize(hilosImportacion);
        executor.setQueueCapacity(100);
        executor.setThreadNamePrefix("importation-");
        executor.initialize();
        return executor;
    }

    @Bean("simulationExecutor")
    public Executor simulationExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(hilosSimulacion);
        executor.setMaxPoolSize(hilosSimulacion);
        executor.setQueueCapacity(30);
        executor.setThreadNamePrefix("simulation-");
        executor.initialize();
        return executor;
    }

    @Bean("operationExecutor")
    public Executor operationExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setQueueCapacity(1);
        executor.setThreadNamePrefix("operation-");
        executor.initialize();
        return executor;
    }

    @Bean("exportationExecutor")
    public Executor exportationExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(5);
        executor.setMaxPoolSize(20);
        executor.setQueueCapacity(20);
        executor.setThreadNamePrefix("exportation-");
        executor.initialize();
        return executor;
    }
}
