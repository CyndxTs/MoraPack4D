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
    public static final int MIN_MINUTOS_UMBRAL = 5;
    public static final int MAX_MINUTOS_UMBRAL = 10;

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
            ParametrosEntity parametros = parametrosRepository.findById(1).orElseGet(ParametrosEntity::new);
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.INICIADO));
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando parametros", 0, 1));
            // Reglas del servicio
            parametros.setMaxDiasEntregaIntracontinental(v(dto.getMaxDiasEntregaIntracontinental(), parametros.getMaxDiasEntregaIntracontinental()));
            parametros.setMaxDiasEntregaIntercontinental(v(dto.getMaxDiasEntregaIntercontinental(), parametros.getMaxDiasEntregaIntercontinental()));
            parametros.setMaxHorasRecojo(v(dto.getMaxHorasRecojo(), parametros.getMaxHorasRecojo()));
            parametros.setMinHorasEstancia(v(dto.getMinHorasEstancia(), parametros.getMinHorasEstancia()));
            parametros.setMaxHorasEstancia(v(dto.getMaxHorasEstancia(), parametros.getMaxHorasEstancia()));
            parametros.setPrecioProducto(v(dto.getPrecioProducto(), parametros.getPrecioProducto()));
            parametros.setMaxPedidosEnCursoCliente(v(dto.getMaxPedidosEnCursoCliente(), parametros.getMaxPedidosEnCursoCliente()));
            // Algoritmo de planificación (GVNS)
            parametros.setProbabilidadReplanificacion(v(dto.getProbabilidadReplanificacion(), parametros.getProbabilidadReplanificacion()));
            parametros.setDMin(v(dto.getDMin(), parametros.getDMin()));
            parametros.setIMax(v(dto.getIMax(), parametros.getIMax()));
            parametros.setEleMin(v(dto.getEleMin(), parametros.getEleMin()));
            parametros.setEleMax(v(dto.getEleMax(), parametros.getEleMax()));
            parametros.setKMin(v(dto.getKMin(), parametros.getKMin()));
            parametros.setKMax(v(dto.getKMax(), parametros.getKMax()));
            parametros.setNMax(v(dto.getNMax(), parametros.getNMax()));
            parametros.setTMax(v(dto.getTMax(), parametros.getTMax()));
            parametros.setFactorDeUmbralDeAberracion(v(dto.getFactorDeUmbralDeAberracion(), parametros.getFactorDeUmbralDeAberracion()));
            parametros.setFactorDeUtilizacionTemporal(v(dto.getFactorDeUtilizacionTemporal(), parametros.getFactorDeUtilizacionTemporal()));
            parametros.setFactorDeDesviacionEspacial(v(dto.getFactorDeDesviacionEspacial(), parametros.getFactorDeDesviacionEspacial()));
            parametros.setFactorDeDisposicionOperacional(v(dto.getFactorDeDisposicionOperacional(), parametros.getFactorDeDisposicionOperacional()));
            parametros.setFactorDeLejania(v(dto.getFactorDeLejania(), parametros.getFactorDeLejania()));
            // Automatización y sistema
            parametros.setReplanificacionAutomatica(v(dto.getReplanificacionAutomatica(), parametros.getReplanificacionAutomatica()));
            parametros.setReplanificarAlRegistrarPedido(v(dto.getReplanificarAlRegistrarPedido(), parametros.getReplanificarAlRegistrarPedido()));
            parametros.setReplanificarAlRegistrarEvento(v(dto.getReplanificarAlRegistrarEvento(), parametros.getReplanificarAlRegistrarEvento()));
            parametros.setMinutosEsperaReplanificacion(v(dto.getMinutosEsperaReplanificacion(), parametros.getMinutosEsperaReplanificacion()));
            parametros.setMinutosUmbralReplanificacion(v(dto.getMinutosUmbralReplanificacion(), parametros.getMinutosUmbralReplanificacion()));
            parametros.setPurgaAutomatica(v(dto.getPurgaAutomatica(), parametros.getPurgaAutomatica()));
            parametros.setMinutosEsperaPurga(v(dto.getMinutosEsperaPurga(), parametros.getMinutosEsperaPurga()));
            parametros.setVerificarSalud(v(dto.getVerificarSalud(), parametros.getVerificarSalud()));
            parametros.setMaxSimulacionesUsuario(v(dto.getMaxSimulacionesUsuario(), parametros.getMaxSimulacionesUsuario()));
            parametros.setMaxImportacionesUsuario(v(dto.getMaxImportacionesUsuario(), parametros.getMaxImportacionesUsuario()));
            parametros.setMaxExportacionesUsuario(v(dto.getMaxExportacionesUsuario(), parametros.getMaxExportacionesUsuario()));
            validar(parametros);
            this.save(parametros);
            System.out.println("[<] PARAMETROS IMPORTADOS!");
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando parametros", 1, 1));
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO, EstadoFinalizacion.EXITOSO));
        } catch (Exception e) {
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO, EstadoFinalizacion.ERRONEO, e.getMessage()));
            throw (e instanceof G4DException g4dEx) ? g4dEx : new RuntimeException(e);
        }
    }

    // Valor nuevo si vino en el diff; si no, el actual de la BD
    private static <T> T v(T nuevo, T actual) {
        return (nuevo != null) ? nuevo : actual;
    }

    private static void rango(Number valor, double min, double max, String nombre, String unidad) {
        if (valor == null || valor.doubleValue() < min - 1e-9 || valor.doubleValue() > max + 1e-9) {
            throw new G4DException(String.format("%s debe estar entre %s y %s%s.", nombre, fmt(min), fmt(max), unidad));
        }
    }

    private static String fmt(double x) {
        return (x == Math.rint(x)) ? String.valueOf((long) x) : String.valueOf(x);
    }

    // Rangos y reglas de los parámetros (los mismos que muestra la pantalla del administrador)
    public static void validar(ParametrosEntity p) {
        rango(p.getMaxDiasEntregaIntracontinental(), 1, 7, "La entrega en el mismo continente", " días");
        rango(p.getMaxDiasEntregaIntercontinental(), 1, 7, "La entrega entre continentes", " días");
        rango(p.getMaxHorasRecojo(), 1, 12, "El tiempo de recojo", " h");
        rango(p.getMinHorasEstancia(), 1, 24, "La estancia mínima", " h");
        rango(p.getMaxHorasEstancia(), 1, 24, "La estancia máxima", " h");
        if (p.getMinHorasEstancia() >= p.getMaxHorasEstancia()) throw new G4DException("La estancia mínima debe ser menor que la estancia máxima.");
        rango(p.getPrecioProducto(), 0.01, 99999999.99, "El precio del producto", " USD");
        rango(p.getMaxPedidosEnCursoCliente(), 5, 15, "El máximo de pedidos en curso por cliente", "");
        rango(p.getProbabilidadReplanificacion(), 0.05, 0.50, "La probabilidad de replanificación aleatoria", "");
        rango(p.getDMin(), 0.005, 0.050, "La diferencia mínima considerable", "");
        rango(p.getIMax(), 1, 5, "Los intentos de exploración inicial", "");
        rango(p.getEleMin(), 1, 3, "El nivel mínimo de búsqueda local", "");
        rango(p.getEleMax(), 1, 3, "El nivel máximo de búsqueda local", "");
        if (p.getEleMin() > p.getEleMax()) throw new G4DException("El nivel mínimo de búsqueda local no puede ser mayor que el máximo.");
        rango(p.getKMin(), 3, 7, "El nivel mínimo de perturbación", "");
        rango(p.getKMax(), 3, 7, "El nivel máximo de perturbación", "");
        if (p.getKMin() > p.getKMax()) throw new G4DException("El nivel mínimo de perturbación no puede ser mayor que el máximo.");
        rango(p.getNMax(), 5, 10, "Los intentos por nivel de perturbación", "");
        rango(p.getTMax(), 5, 30, "El tiempo máximo de exploración global", " s");
        rango(p.getFactorDeUmbralDeAberracion(), 1.005, 1.050, "El factor de umbral de aberración", "");
        rango(p.getFactorDeUtilizacionTemporal(), 1000, 5000, "El factor de utilización temporal", "");
        rango(p.getFactorDeDesviacionEspacial(), 1000, 5000, "El factor de desviación espacial", "");
        rango(p.getFactorDeDisposicionOperacional(), 1000, 5000, "El factor de disposición operacional", "");
        double suma = p.getFactorDeUtilizacionTemporal() + p.getFactorDeDesviacionEspacial() + p.getFactorDeDisposicionOperacional();
        if (Math.abs(suma - 10000) > 0.5) throw new G4DException("Los factores de utilización temporal, desviación espacial y disposición operacional deben sumar 10 000.");
        rango(p.getMinutosEsperaReplanificacion(), 10, 60, "La espera para replanificar", " min");
        rango(p.getMinutosUmbralReplanificacion(), MIN_MINUTOS_UMBRAL, MAX_MINUTOS_UMBRAL, "El umbral de replanificación", " min");
        rango(p.getMinutosEsperaPurga(), 60, 180, "La espera entre purgas", " min");
        rango(p.getMaxSimulacionesUsuario(), 1, 5, "El máximo de simulaciones por usuario", "");
        rango(p.getMaxImportacionesUsuario(), 1, 5, "El máximo de importaciones por usuario", "");
        rango(p.getMaxExportacionesUsuario(), 1, 5, "El máximo de exportaciones por usuario", "");
    }
}
