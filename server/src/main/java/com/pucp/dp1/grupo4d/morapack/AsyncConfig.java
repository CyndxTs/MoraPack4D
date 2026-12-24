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
    // Valores por defecto dimensionados para: 5 trabajadores + 5 administradores + 5 clientes + 3 demos, todos al máximo
    // (3 tareas de cada tipo por cuenta; el admin solo importa; cada cuenta demo, 1). Ver application.properties.
    @Value("${morapack.tareas.hilos-importacion:36}")
    private int hilosImportacion;

    @Value("${morapack.tareas.hilos-simulacion:18}")
    private int hilosSimulacion;

    // Operaciones (la real y las de las demos) planificándose o cargándose a la vez
    @Value("${morapack.tareas.hilos-operacion:4}")
    private int hilosOperacion;

    @Value("${morapack.tareas.hilos-exportacion:18}")
    private int hilosExportacion;

    @Value("${morapack.tareas.hilos-simulacion-cliente:5}")
    private int hilosSimulacionCliente;

    @Bean("importationExecutor")
    public Executor importationExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(hilosImportacion);
        executor.setMaxPoolSize(hilosImportacion);
        executor.setQueueCapacity(100);
        executor.setThreadNamePrefix("importation-");
        executor.setAllowCoreThreadTimeOut(true); // sin uso, los hilos se apagan y no ocupan memoria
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
        executor.setAllowCoreThreadTimeOut(true);
        executor.initialize();
        return executor;
    }

    @Bean("operationExecutor")
    public Executor operationExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(hilosOperacion);
        executor.setMaxPoolSize(hilosOperacion);
        executor.setQueueCapacity(50);
        executor.setThreadNamePrefix("operation-");
        executor.initialize();
        return executor;
    }

    @Bean("exportationExecutor")
    public Executor exportationExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(hilosExportacion);
        executor.setMaxPoolSize(hilosExportacion);
        executor.setQueueCapacity(50);
        executor.setThreadNamePrefix("exportation-");
        executor.setAllowCoreThreadTimeOut(true);
        executor.initialize();
        return executor;
    }

    // "Simular entrega" de los clientes: cola propia para no esperar detrás de una simulación larga de un trabajador
    @Bean("simulacionClienteExecutor")
    public Executor simulacionClienteExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(hilosSimulacionCliente);
        executor.setMaxPoolSize(hilosSimulacionCliente);
        executor.setQueueCapacity(30);
        executor.setThreadNamePrefix("sim-cliente-");
        executor.setAllowCoreThreadTimeOut(true);
        executor.initialize();
        return executor;
    }

    // Proceso de bajas: con una pasada en espera basta, las demás sobran
    @Bean("procesosExecutor")
    public Executor procesosExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setQueueCapacity(1);
        executor.setRejectedExecutionHandler(new java.util.concurrent.ThreadPoolExecutor.DiscardPolicy());
        executor.setThreadNamePrefix("procesos-");
        executor.initialize();
        return executor;
    }
}
