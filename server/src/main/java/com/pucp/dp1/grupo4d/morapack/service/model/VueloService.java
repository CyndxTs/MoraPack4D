/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       VueloService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service.model;

import com.pucp.dp1.grupo4d.morapack.mapper.VueloMapper;
import com.pucp.dp1.grupo4d.morapack.model.dto.DTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ListRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.VueloEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
import com.pucp.dp1.grupo4d.morapack.repository.VueloRepository;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
public class VueloService {
    private final VueloRepository vueloRepository;
    private final VueloMapper vueloMapper;

    public VueloService(VueloRepository vueloRepository, VueloMapper vueloMapper) {
        this.vueloRepository = vueloRepository;
        this.vueloMapper = vueloMapper;
    }

    public VueloEntity save(VueloEntity vuelo) {
        return vueloRepository.save(vuelo);
    }

    public List<VueloEntity> findAll() {
        return vueloRepository.findAll();
    }

    public List<VueloEntity> findAll(Pageable pageable) {
        return vueloRepository.findAll(pageable).getContent();
    }

    public List<VueloEntity> findAllInRangeByScenario(String espacio, LocalDateTime fechaHoraInicio, LocalDateTime fechaHoraFin, String tipoEscenario, List<String> codOrigenes) {
        return vueloRepository.findAllInRangeByScenario(espacio, fechaHoraInicio, fechaHoraFin, tipoEscenario, codOrigenes);
    }

    public Optional<VueloEntity> findById(Long id) {
        return vueloRepository.findById(id);
    }

    public boolean existsById(Long id) {
        return vueloRepository.existsById(id);
    }

    public void deleteById(Long id) {
        vueloRepository.deleteById(id);
    }

    public Optional<VueloEntity> findByCodigo(String codigo) {
        return vueloRepository.findByCodigo(codigo);
    }

    public boolean existsByCodigo(String codigo) {
        return vueloRepository.findByCodigo(codigo).isPresent();
    }

    public ListResponse listar(ListRequest request) {
        Pageable pageable = G4DUtility.Convertor.toAdmissible(request.getPagina(), request.getTamanio(), Sort.Order.asc("fechaHoraSalida"), Sort.Order.asc("fechaHoraLlegada"));
        List<DTO> dtos = new ArrayList<>();
        List<VueloEntity> entities = this.findAll(pageable);
        entities.forEach(entity -> dtos.add(vueloMapper.toDTO(entity)));
        return new ListResponse(true, String.format("Vuelos listados correctamente! ('%d')", dtos.size()), dtos);
    }
}
