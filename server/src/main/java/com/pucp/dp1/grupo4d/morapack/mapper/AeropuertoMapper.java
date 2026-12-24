/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       AeropuertoMapper.java
 [**/

package com.pucp.dp1.grupo4d.morapack.mapper;

import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import com.pucp.dp1.grupo4d.morapack.model.dto.CierreDTO;
import com.pucp.dp1.grupo4d.morapack.model.algorithm.Aeropuerto;
import com.pucp.dp1.grupo4d.morapack.model.algorithm.Registro;
import com.pucp.dp1.grupo4d.morapack.model.dto.AeropuertoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.RegistroDTO;
import com.pucp.dp1.grupo4d.morapack.model.entity.AeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.RegistroEntity;
import org.springframework.stereotype.Component;
import java.util.ArrayList;
import java.util.List;

@Component
public class AeropuertoMapper {
    private final RegistroMapper registroMapper;

    public AeropuertoMapper(RegistroMapper registroMapper) {
        this.registroMapper = registroMapper;
    }

    public AeropuertoDTO toDTO(Aeropuerto algorithm) {
        AeropuertoDTO dto = new AeropuertoDTO();
        dto.setCodigo(algorithm.getCodigo());
        dto.setCiudad(algorithm.getCiudad());
        dto.setPais(algorithm.getPais());
        dto.setContinente(algorithm.getContinente());
        dto.setAlias(algorithm.getAlias());
        dto.setHusoHorario(algorithm.getHusoHorario());
        dto.setCapacidad(algorithm.getCapacidad());
        dto.setEsSede(algorithm.getEsSede());
        algorithm.getCierres().forEach(c -> dto.getCierres().add(new CierreDTO(G4DUtility.Convertor.toDisplayString(c.desde()), c.hasta() != null ? G4DUtility.Convertor.toDisplayString(c.hasta()) : null)));
        dto.setLatitud(algorithm.getLatitud());
        dto.setLongitud(algorithm.getLongitud());
        List<RegistroDTO> registrosDTO = new ArrayList<>();
        List<Registro> registros = algorithm.getRegistros();
        for (Registro registro : registros) {
            RegistroDTO registroDTO = registroMapper.toDTO(registro);
            registrosDTO.add(registroDTO);
        }
        dto.setRegistros(registrosDTO);
        return dto;
    }

    public AeropuertoDTO toDTO(AeropuertoEntity entity) {
        AeropuertoDTO dto = new AeropuertoDTO();
        dto.setCodigo(entity.getCodigo());
        dto.setCiudad(entity.getCiudad());
        dto.setPais(entity.getNombrePais());
        dto.setContinente(entity.getNombreContinente());
        dto.setAlias(entity.getAlias());
        dto.setHusoHorario(entity.getHusoHorario());
        dto.setCapacidad(entity.getCapacidad());
        dto.setEsSede(entity.getEsSede());
        dto.setLatitud(entity.getLatitudDEC());
        dto.setLongitud(entity.getLongitudDEC());
        dto.setAbierto(entity.getAbierto());
        // Sin registros: el contenido de los almacenes depende del espacio y viaja con cada solución
        return dto;
    }
}
