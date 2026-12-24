/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PedidoMapper.java
 [**/

package com.pucp.dp1.grupo4d.morapack.mapper;

import com.pucp.dp1.grupo4d.morapack.model.algorithm.*;
import com.pucp.dp1.grupo4d.morapack.model.dto.PedidoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.SegmentacionDTO;
import com.pucp.dp1.grupo4d.morapack.model.entity.*;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.stereotype.Component;

@Component
public class PedidoMapper {
    private final SegmentacionMapper segmentacionMapper;

    public PedidoMapper(SegmentacionMapper segmentacionMapper) {
        this.segmentacionMapper = segmentacionMapper;
    }

    public PedidoDTO toDTO(Pedido algorithm, String tipoEscenario) {
        PedidoDTO dto = new PedidoDTO();
        dto.setCodigo(algorithm.getCodigo());
        dto.setFueAtendido(algorithm.getFueAtendido());
        dto.setCantidadSolicitada(algorithm.getCantidadSolicitada());
        dto.setFechaHoraGeneracion(G4DUtility.Convertor.toDisplayString(algorithm.getFechaHoraGeneracion()));
        dto.setFechaHoraProcesamiento(G4DUtility.Convertor.toDisplayString(algorithm.getFechaHoraProcesamiento()));
        dto.setFechaHoraExpiracion(G4DUtility.Convertor.toDisplayString(algorithm.getFechaHoraExpiracion()));
        Cliente cliente = algorithm.getCliente();
        dto.setCodCliente(cliente.getCodigo());
        dto.setTipoEscenario(tipoEscenario);
        dto.setEstado("ACTIVO");
        Aeropuerto destino = algorithm.getDestino();
        dto.setCodDestino(destino.getCodigo());
        Segmentacion sVigente = algorithm.obtenerSegementacionVigente();
        dto.setSegmentacionVigente(sVigente != null ? segmentacionMapper.toDTO(sVigente) : null);
        return dto;
    }

    public PedidoDTO toDTO(PedidoEntity entity) {
        PedidoDTO dto = new PedidoDTO();
        dto.setCodigo(entity.getCodigo());
        dto.setCantidadSolicitada(entity.getCantidadSolicitada());
        dto.setFueAtendido(entity.getFueAtendido());
        dto.setFechaHoraGeneracion(G4DUtility.Convertor.toDisplayString(entity.getFechaHoraGeneracion()));
        dto.setFechaHoraProcesamiento(G4DUtility.Convertor.toDisplayString(entity.getFechaHoraProcesamiento()));
        dto.setFechaHoraExpiracion(G4DUtility.Convertor.toDisplayString(entity.getFechaHoraExpiracion()));
        dto.setCodCliente(entity.getCodCliente());
        dto.setEstado(entity.getEstado().toString());
        AeropuertoEntity destinoEntity = entity.getDestino();
        dto.setCodDestino(destinoEntity.getCodigo());
        dto.setTipoEscenario(entity.getTipoEscenario().toString());
        SegmentacionEntity sVigente = entity.getSegmentaciones().stream().filter(s -> s.getFechaHoraSustitucion() == null).findFirst().orElse(null);
        if(sVigente != null) {
            SegmentacionDTO sVigenteDTO = segmentacionMapper.toDTO(sVigente);
            dto.setSegmentacionVigente(sVigenteDTO);
        }
        dto.setCancelacionSolicitada(entity.getCancelacionSolicitada());
        return dto;
    }
}
