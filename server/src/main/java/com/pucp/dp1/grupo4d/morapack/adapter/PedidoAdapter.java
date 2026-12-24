/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PedidoAdapter.java
 [**/

package com.pucp.dp1.grupo4d.morapack.adapter;

import com.pucp.dp1.grupo4d.morapack.model.algorithm.*;
import com.pucp.dp1.grupo4d.morapack.model.entity.*;
import com.pucp.dp1.grupo4d.morapack.service.model.PedidoService;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.stereotype.Component;
import java.util.concurrent.ConcurrentHashMap;
import java.util.*;

@Component
public class PedidoAdapter {
    private final PedidoService pedidoService;
    private final UsuarioAdapter usuarioAdapter;
    private final AeropuertoAdapter aeropuertoAdapter;
    private final RutaAdapter rutaAdapter;
    private final LoteAdapter loteAdapter;
    private final SegmentacionAdapter segmentacionAdapter;
    private final Map<String, Map<String, Pedido>> poolAlgorithm = new ConcurrentHashMap<>();
    private final Map<String, Map<String, PedidoEntity>> poolEntity = new ConcurrentHashMap<>();

    public PedidoAdapter(UsuarioAdapter usuarioAdapter, AeropuertoAdapter aeropuertoAdapter, RutaAdapter rutaAdapter, LoteAdapter loteAdapter, PedidoService pedidoService, SegmentacionAdapter segmentacionAdapter) {
        this.usuarioAdapter = usuarioAdapter;
        this.aeropuertoAdapter = aeropuertoAdapter;
        this.rutaAdapter = rutaAdapter;
        this.loteAdapter = loteAdapter;
        this.pedidoService = pedidoService;
        this.segmentacionAdapter = segmentacionAdapter;
    }

    public Pedido toAlgorithm(String idTransaccion, PedidoEntity entity) {
        if (poolAlgorithm.containsKey(idTransaccion) && poolAlgorithm.get(idTransaccion).containsKey(entity.getCodigo())) {
            return poolAlgorithm.get(idTransaccion).get(entity.getCodigo());
        }
        Pedido algorithm = new Pedido();
        algorithm.setCodigo(entity.getCodigo());
        algorithm.setCantidadSolicitada(entity.getCantidadSolicitada());
        algorithm.setFechaHoraGeneracion(entity.getFechaHoraGeneracion());
        algorithm.setFechaHoraProcesamiento(entity.getFechaHoraProcesamiento());
        algorithm.setFechaHoraExpiracion(entity.getFechaHoraExpiracion());
        algorithm.setFueAtendido(entity.getFueAtendido());
        algorithm.setCliente((entity.getCliente() != null)
                ? usuarioAdapter.toAlgorithm(idTransaccion, entity.getCliente())
                : usuarioAdapter.toAlgorithm(idTransaccion, entity.getCodClienteSimulado()));
        algorithm.setDestino(aeropuertoAdapter.toAlgorithm(idTransaccion, entity.getDestino()));
        List<Segmentacion> segmentaciones = new ArrayList<>();
        List<SegmentacionEntity> segmentacionesEntity = entity.getSegmentaciones();
        segmentacionesEntity.forEach(e -> segmentaciones.add(segmentacionAdapter.toAlgorithm(idTransaccion, e)));
        algorithm.setSegmentaciones(segmentaciones);
        if(!poolAlgorithm.containsKey(idTransaccion)) {
            poolAlgorithm.put(idTransaccion, new HashMap<>());
        }
        poolAlgorithm.get(idTransaccion).put(algorithm.getCodigo(), algorithm);
        return algorithm;
    }

    public PedidoEntity toEntity(String idTransaccion, Pedido algorithm, String tipoEscenario, String espacio) {
        if(poolEntity.containsKey(idTransaccion) && poolEntity.get(idTransaccion).containsKey(algorithm.getCodigo())) {
            return poolEntity.get(idTransaccion).get(algorithm.getCodigo());
        }
        PedidoEntity entity = pedidoService.findByUniqueAttributes(algorithm.getCodigo(), tipoEscenario, espacio).orElse(null);
        if (entity != null) {
            entity.setFechaHoraProcesamiento(algorithm.getFechaHoraProcesamiento());
            entity.setFechaHoraExpiracion(algorithm.getFechaHoraExpiracion());
            entity.setFueAtendido(algorithm.getFueAtendido());
            if(!poolEntity.containsKey(idTransaccion)) {
                poolEntity.put(idTransaccion, new HashMap<>());
            }
            poolEntity.get(idTransaccion).put(entity.getCodigo(), entity);
        }
        return entity;
    }

    // Suelta solo los pedidos cacheados de la transacción (simulación: permite liberar los desalojados de la RAM)
    public void liberarPool(String idTransaccion) {
        poolAlgorithm.remove(idTransaccion);
        poolEntity.remove(idTransaccion);
    }

    public void clearPools(String idTransaccion) {
        poolAlgorithm.remove(idTransaccion);
        poolEntity.remove(idTransaccion);
        usuarioAdapter.clearPools(idTransaccion);
        aeropuertoAdapter.clearPools(idTransaccion);
        rutaAdapter.clearPools(idTransaccion);
        loteAdapter.clearPools(idTransaccion);
    }
}
