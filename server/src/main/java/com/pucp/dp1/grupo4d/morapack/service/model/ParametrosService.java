/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ParametrosService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service.model;

import com.pucp.dp1.grupo4d.morapack.mapper.ParametrosMapper;
import com.pucp.dp1.grupo4d.morapack.model.dto.DTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.ParametrosDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.ProgressPayload;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.StatusPayload;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.AeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.ParametrosEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoEjecucion;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoFinalizacion;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.repository.ParametrosRepository;
import com.pucp.dp1.grupo4d.morapack.service.CommunicationService;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class ParametrosService {
    // Sedes por defecto: se marcan al importar los aeropuertos si aún no hay ninguna sede registrada
    public static final List<String> COD_SEDES_POR_DEFECTO = List.of("SPIM", "EBCI", "UBBB");
    public static final int MIN_SEGUNDOS_UMBRAL = 120;
    public static final int MAX_SEGUNDOS_UMBRAL = 240;

    private final ParametrosRepository parametrosRepository;
    private final ParametrosMapper parametrosMapper;
    private final AeropuertoService aeropuertoService;
    private final CommunicationService communicationService;

    public ParametrosService(ParametrosRepository parametrosRepository, ParametrosMapper parametrosMapper, AeropuertoService aeropuertoService, CommunicationService communicationService) {
        this.parametrosRepository = parametrosRepository;
        this.parametrosMapper = parametrosMapper;
        this.aeropuertoService = aeropuertoService;
        this.communicationService = communicationService;
    }

    // Las sedes no se tocan aquí: las administra el administrador desde "Aeropuertos y sedes"
    public ParametrosEntity save(ParametrosEntity parametros) {
        parametros.setId(1);
        return parametrosRepository.save(parametros);
    }

    public List<ParametrosEntity> findAll() {
        List<ParametrosEntity> result = new ArrayList<>();
        ParametrosEntity parametros = this.findById(1);
        if (parametros != null) {
            result.add(parametros);
        }
        return result;
    }

    public ParametrosEntity findById(Integer id) {
        ParametrosEntity result = parametrosRepository.findById(id).orElse(null);
        if (result != null) {
            List<String> codOrigenes =  new ArrayList<>();
            List<AeropuertoEntity> origenes = aeropuertoService.findAllByEsSede(true);
            origenes.forEach(a -> codOrigenes.add(a.getCodigo()));
            result.setCodOrigenes(codOrigenes);
        }
        return result;
    }

    public boolean existsById(Integer id) {
        return parametrosRepository.existsById(id);
    }

    public void deleteById(Integer id) {
        parametrosRepository.deleteById(id);
    }

    public ListResponse listar() {
        List<DTO> dtos = new ArrayList<>();
        List<ParametrosEntity> entities = this.findAll();
        entities.forEach(entity -> dtos.add(parametrosMapper.toDTO(entity)));
        return new ListResponse(true, "Parametros listados correctamente!", dtos);
    }

    @Transactional
    public void importar(String idTransaccion, ParametrosDTO dto) {
        String progressDestination = String.format("/topic/importation-%s", idTransaccion), statusDestination = String.format("/topic/importation-status-%s", idTransaccion);
        try {
            System.out.println("Importando parametros..");
            // Se guarda solo lo que el administrador cambió (el front envía el diff): lo que no viene se conserva tal
            // como está en la BD, aunque otro administrador lo haya cambiado mientras tanto.
            ParametrosEntity parametros = new ParametrosEntity();
            ParametrosEntity actuales = parametrosRepository.findById(1).orElseGet(ParametrosEntity::new);
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.INICIADO));
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando parametros", 0, 1));
            parametros.setMaxDiasEntregaIntracontinental(dto.getMaxDiasEntregaIntracontinental() != null ? dto.getMaxDiasEntregaIntracontinental() : (actuales.getMaxDiasEntregaIntracontinental() != null ? actuales.getMaxDiasEntregaIntracontinental() : 2));
            parametros.setMaxDiasEntregaIntercontinental(dto.getMaxDiasEntregaIntercontinental() != null ? dto.getMaxDiasEntregaIntercontinental() : (actuales.getMaxDiasEntregaIntercontinental() != null ? actuales.getMaxDiasEntregaIntercontinental() : 3));
            parametros.setMaxHorasRecojo(dto.getMaxHorasRecojo() != null ? dto.getMaxHorasRecojo() : (actuales.getMaxHorasRecojo() != null ? actuales.getMaxHorasRecojo() : 2.0));
            parametros.setMaxHorasEstancia(dto.getMaxHorasEstancia() != null ? dto.getMaxHorasEstancia() : (actuales.getMaxHorasEstancia() != null ? actuales.getMaxHorasEstancia() : 12.0));
            parametros.setMinHorasEstancia(dto.getMinHorasEstancia() != null ? dto.getMinHorasEstancia() : (actuales.getMinHorasEstancia() != null ? actuales.getMinHorasEstancia() : 1.0));
            parametros.setProbabilidadReplanificacion(dto.getProbabilidadReplanificacion() != null ? dto.getProbabilidadReplanificacion() : (actuales.getProbabilidadReplanificacion() != null ? actuales.getProbabilidadReplanificacion() : 0.350));
            parametros.setCodOrigenes(G4DUtility.Convertor.toAdmissible(dto.getCodOrigenes(), () -> COD_SEDES_POR_DEFECTO));
            parametros.setDMin(dto.getDMin() != null ? dto.getDMin() : (actuales.getDMin() != null ? actuales.getDMin() : 0.005));
            parametros.setIMax(dto.getIMax() != null ? dto.getIMax() : (actuales.getIMax() != null ? actuales.getIMax() : 3));
            parametros.setEleMin(dto.getEleMin() != null ? dto.getEleMin() : (actuales.getEleMin() != null ? actuales.getEleMin() : 1));
            parametros.setEleMax(dto.getEleMax() != null ? dto.getEleMax() : (actuales.getEleMax() != null ? actuales.getEleMax() : 2));
            parametros.setKMin(dto.getKMin() != null ? dto.getKMin() : (actuales.getKMin() != null ? actuales.getKMin() : 3));
            parametros.setKMax(dto.getKMax() != null ? dto.getKMax() : (actuales.getKMax() != null ? actuales.getKMax() : 5));
            parametros.setNMax(dto.getNMax() != null ? dto.getNMax() : (actuales.getNMax() != null ? actuales.getNMax() : 6));
            parametros.setTMax(dto.getTMax() != null ? dto.getTMax() : (actuales.getTMax() != null ? actuales.getTMax() : 7));
            parametros.setFactorDeUmbralDeAberracion(dto.getFactorDeUmbralDeAberracion() != null ? dto.getFactorDeUmbralDeAberracion() : (actuales.getFactorDeUmbralDeAberracion() != null ? actuales.getFactorDeUmbralDeAberracion() : 1.015));
            parametros.setFactorDeUtilizacionTemporal(dto.getFactorDeUtilizacionTemporal() != null ? dto.getFactorDeUtilizacionTemporal() : (actuales.getFactorDeUtilizacionTemporal() != null ? actuales.getFactorDeUtilizacionTemporal() : 5000.0));
            parametros.setFactorDeDesviacionEspacial(dto.getFactorDeDesviacionEspacial() != null ? dto.getFactorDeDesviacionEspacial() : (actuales.getFactorDeDesviacionEspacial() != null ? actuales.getFactorDeDesviacionEspacial() : 2000.0));
            parametros.setFactorDeDisposicionOperacional(dto.getFactorDeDisposicionOperacional() != null ? dto.getFactorDeDisposicionOperacional() : (actuales.getFactorDeDisposicionOperacional() != null ? actuales.getFactorDeDisposicionOperacional() : 3000.0));
            parametros.setFactorDeLejania(dto.getFactorDeLejania() != null ? dto.getFactorDeLejania() : (actuales.getFactorDeLejania() != null ? actuales.getFactorDeLejania() : 0.0085));
            // Opciones de operación: si no vienen se conservan las actuales
            parametros.setReplanificacionAutomatica(dto.getReplanificacionAutomatica() != null ? dto.getReplanificacionAutomatica() : actuales.getReplanificacionAutomatica());
            parametros.setReplanificarAlRegistrarEvento(dto.getReplanificarAlRegistrarEvento() != null ? dto.getReplanificarAlRegistrarEvento() : actuales.getReplanificarAlRegistrarEvento());
            parametros.setPurgaAutomatica(dto.getPurgaAutomatica() != null ? dto.getPurgaAutomatica() : actuales.getPurgaAutomatica());
            parametros.setVerificarSalud(dto.getVerificarSalud() != null ? dto.getVerificarSalud() : actuales.getVerificarSalud());
            int espera = (dto.getMinutosEsperaReplanificacion() != null) ? dto.getMinutosEsperaReplanificacion() : actuales.getMinutosEsperaReplanificacion();
            if (espera < 0 || espera > 1440) throw new G4DException("Los minutos de espera para replanificar deben estar entre 0 y 1440.");
            parametros.setMinutosEsperaReplanificacion(espera);
            int umbral = (dto.getSegundosUmbralReplanificacion() != null) ? dto.getSegundosUmbralReplanificacion() : actuales.getSegundosUmbralReplanificacion();
            if (umbral < MIN_SEGUNDOS_UMBRAL || umbral > MAX_SEGUNDOS_UMBRAL) throw new G4DException(String.format("El umbral de replanificación debe estar entre %d y %d segundos.", MIN_SEGUNDOS_UMBRAL, MAX_SEGUNDOS_UMBRAL));
            parametros.setSegundosUmbralReplanificacion(umbral);
            this.save(parametros);
            System.out.println("[<] PARAMETROS IMPORTADOS!");
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando parametros", 1, 1));
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO, EstadoFinalizacion.EXITOSO));
        } catch (Exception e) {
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO, EstadoFinalizacion.ERRONEO, e.getMessage()));
            throw (e instanceof G4DException g4dEx) ? g4dEx : new RuntimeException(e);
        }
    }
}
