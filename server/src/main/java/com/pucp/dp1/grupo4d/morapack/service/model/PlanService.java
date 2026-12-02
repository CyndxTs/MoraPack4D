/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PlanService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service.model;

import com.pucp.dp1.grupo4d.morapack.mapper.PlanMapper;
import com.pucp.dp1.grupo4d.morapack.model.dto.DTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.PlanDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.ProgressPayload;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.StatusPayload;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ListRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.PlanSearchRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.AeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.PlanEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoEjecucion;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoFinalizacion;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.repository.PlanRepository;
import com.pucp.dp1.grupo4d.morapack.service.CommunicationService;
import com.pucp.dp1.grupo4d.morapack.service.ImportationService;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class PlanService {
    private final PlanRepository planRepository;
    private final PlanMapper planMapper;
    private final AeropuertoService aeropuertoService;
    private final CommunicationService communicationService;
    private final ImportationService importationService;

    public PlanService(PlanRepository planRepository, PlanMapper planMapper, AeropuertoService aeropuertoService, CommunicationService communicationService, ImportationService importationService) {
        this.planRepository = planRepository;
        this.planMapper = planMapper;
        this.aeropuertoService = aeropuertoService;
        this.communicationService = communicationService;
        this.importationService = importationService;
    }

    public PlanEntity save(PlanEntity plan) {
        return planRepository.save(plan);
    }

    public List<PlanEntity> findAll() {
        return planRepository.findAllByHabilitadoTrue();
    }

    public List<PlanEntity> findAllConEventos() {
        return planRepository.findAllConEventos();
    }

    public List<PlanEntity> findAll(Pageable pageable) {
        return planRepository.findAllByHabilitadoTrue(pageable).getContent();
    }

    public Optional<PlanEntity> findById(Integer id) {
        return planRepository.findById(id);
    }

    public boolean existsById(Integer id) {
        return planRepository.existsById(id);
    }

    public void deleteById(Integer id) {
        planRepository.deleteById(id);
    }

    public Optional<PlanEntity> findByCodigo(String codigo) {
        return planRepository.findByCodigoAndHabilitadoTrue(codigo);
    }

    public boolean existsByCodigo(String codigo) {
        return planRepository.findByCodigoAndHabilitadoTrue(codigo).isPresent();
    }

    public ListResponse listar(ListRequest request) {
        Pageable pageable = G4DUtility.Convertor.toAdmissible(request.getPagina(), request.getTamanio(), Sort.Order.asc("horaSalida"), Sort.Order.asc("horaLlegada"));
        List<DTO> dtos = new ArrayList<>();
        List<PlanEntity> entities = this.findAll(pageable);
        entities.forEach(entity -> dtos.add(planMapper.toDTO(entity)));
        return new ListResponse(true, String.format("Planes listados correctamente! ('%d')", dtos.size()), dtos);
    }

    // Búsqueda paginada desde el servidor (la tabla de planes ya no descarga todo)
    @Transactional(readOnly = true)
    public ListResponse buscar(PlanSearchRequest request) {
        int pagina = (request.getPagina() != null && request.getPagina() >= 0) ? request.getPagina() : 0;
        int tamanio = (request.getTamanio() != null && request.getTamanio() > 0) ? Math.min(request.getTamanio(), 500) : 30;
        String texto = G4DUtility.Convertor.toAdmissible(request.getTexto() != null ? request.getTexto().trim().toUpperCase() : null);
        String codOrigen = G4DUtility.Convertor.toAdmissible(request.getCodOrigen());
        String codDestino = G4DUtility.Convertor.toAdmissible(request.getCodDestino());
        Pageable pageable = org.springframework.data.domain.PageRequest.of(pagina, tamanio);
        org.springframework.data.domain.Page<PlanEntity> resultado = "desc".equalsIgnoreCase(request.getOrden())
                ? planRepository.buscarDesc(texto, codOrigen, codDestino, pageable)
                : planRepository.buscarAsc(texto, codOrigen, codDestino, pageable);
        List<DTO> dtos = new ArrayList<>();
        resultado.getContent().forEach(entity -> dtos.add(planMapper.toDTO(entity)));
        ListResponse response = new ListResponse(true, String.format("Planes encontrados: %d", resultado.getTotalElements()), dtos);
        response.setTotal(resultado.getTotalElements());
        return response;
    }

    @Transactional
    public void importar(String idTransaccion, PlanDTO dto) {
        String progressDestination = String.format("/topic/importation-%s", idTransaccion), statusDestination = String.format("/topic/importation-status-%s", idTransaccion);
        try {
            System.out.println("Importando plan..");
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando recursos de importación", 0, 1));
            Map<String, AeropuertoEntity> poolAeropuertos = aeropuertoService.findAll().stream().collect(Collectors.toMap(AeropuertoEntity::getCodigo, a -> a));
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando recursos de importación", 1, 1));
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.INICIADO));
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando plan", 0, 1));
            PlanEntity plan =  new PlanEntity();
            plan.setCodigo(G4DUtility.Convertor.toAdmissible(dto.getCodigo(), G4DUtility.Generator.getUniqueString("PLA")));
            plan.setCapacidad(dto.getCapacidad());
            String codOrigen = dto.getCodOrigen();
            AeropuertoEntity origen = poolAeropuertos.getOrDefault(codOrigen, null);
            if(origen != null) {
                String codDestino = dto.getCodDestino();
                AeropuertoEntity destino = poolAeropuertos.getOrDefault(codDestino, null);
                if(destino != null) {
                    plan.setOrigen(origen);
                    plan.setDestino(destino);
                    plan.setHoraSalida(G4DUtility.Convertor.toTime(dto.getHoraSalida()));
                    plan.setHoraLlegada(G4DUtility.Convertor.toTime(dto.getHoraLlegada()));
                    plan.setDistancia(G4DUtility.Convertor.toAdmissible(dto.getDistancia(), G4DUtility.Calculator.getGeodesicDistance(origen.getLatitudDEC(), origen.getLongitudDEC(), destino.getLatitudDEC(), destino.getLongitudDEC())));
                    plan.setDuracion(G4DUtility.Convertor.toAdmissible(dto.getDuracion(), G4DUtility.Calculator.getElapsedHours(plan.getHoraSalida(), plan.getHoraLlegada())));
                    this.save(plan);
                } else throw new G4DException(String.format("El destino ('%s') del plan es inválido.", codDestino));
            } else throw new G4DException(String.format("El origen ('%s') del plan es inválido.", codOrigen));
            System.out.println("[<] PLAN DE VUELO IMPORTADO!");
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando plan", 1, 1));
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO, EstadoFinalizacion.EXITOSO));
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    public void importar(String idTransaccion, Path archivo) {
        this.importar(idTransaccion, archivo, false);
    }

    // Un plan es repetido si ya hay otro con el mismo origen, destino y hora de salida (la capacidad no cuenta)
    private static String claveDePlan(String codOrigen, String codDestino, Object horaSalida) {
        return codOrigen + "|" + codDestino + "|" + horaSalida;
    }

    public void importar(String idTransaccion, Path archivo, boolean omitirErrores) {
        String progressDestination = String.format("/topic/importation-%s", idTransaccion), statusDestination = String.format("/topic/importation-status-%s", idTransaccion);
        try {
            System.out.printf(">> Importando planes de vuelo desde '%s'..%n", archivo.getFileName());
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando recursos de importación", 0, 3));
            BufferedReader br = Files.newBufferedReader(archivo, G4DUtility.Reader.getFileCharset(archivo));
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando recursos de importación", 1, 3));
            Map<String, AeropuertoEntity> poolAeropuertos = aeropuertoService.findAll().stream().collect(Collectors.toMap(AeropuertoEntity::getCodigo, a -> a));
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando recursos de importación", 2, 3));
            int lTotales = (int) G4DUtility.Reader.getLineCount(archivo);
            int lProcesadas = 0;
            communicationService.enviar(progressDestination, new ProgressPayload("Cargando recursos de importación", 3, 3));
            List<PlanEntity> planes = new ArrayList<>();
            java.util.Set<String> clavesExistentes = new java.util.HashSet<>();
            planRepository.findAllClavesDeRuta().forEach(f -> clavesExistentes.add(claveDePlan((String) f[0], (String) f[1], f[2])));
            int omitidos = 0, importados = 0;
            String linea;
            if (lProcesadas % 20 == 0 || lProcesadas >= lTotales) communicationService.enviar(progressDestination, importationService.lectura(progressDestination, lProcesadas, lTotales));
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.INICIADO));
            while ((linea = br.readLine()) != null) {
                linea = linea.trim();
                if(!linea.isBlank()) {
                    final int numLinea = lProcesadas + 1;
                    try {
                        String[] partes = linea.split("-");
                        String codOrigen = partes[0];
                        String codDestino = partes[1];
                        AeropuertoEntity origen = poolAeropuertos.get(codOrigen);
                        if (origen == null) throw new G4DException(String.format("Origen '%s' inválido en la línea #%d.", codOrigen, numLinea));
                        AeropuertoEntity destino = poolAeropuertos.get(codDestino);
                        if (destino == null) throw new G4DException(String.format("Destino '%s' inválido en la línea #%d.", codDestino, numLinea));
                        LocalTime horaSalidaLocal = G4DUtility.Convertor.toTime(partes[2]);
                        LocalTime horaLlegadaLocal = G4DUtility.Convertor.toTime(partes[3]);
                        int capacidad = Integer.parseInt(partes[4]);
                        PlanEntity plan = new PlanEntity();
                        plan.setCodigo(G4DUtility.Generator.getUniqueString("PLA"));
                        plan.setOrigen(origen);
                        plan.setDestino(destino);
                        plan.setDistancia(G4DUtility.Calculator.getGeodesicDistance(origen.getLatitudDEC(), origen.getLongitudDEC(), destino.getLatitudDEC(), destino.getLongitudDEC()));
                        plan.setHoraSalida(G4DUtility.Convertor.toUTC(horaSalidaLocal, origen.getHusoHorario()));
                        plan.setHoraLlegada(G4DUtility.Convertor.toUTC(horaLlegadaLocal, destino.getHusoHorario()));
                        plan.setDuracion(G4DUtility.Calculator.getElapsedHours(plan.getHoraSalida(), plan.getHoraLlegada()));
                        plan.setCapacidad(capacidad);
                        // La clave incluye lo ya leído del archivo: así también se detectan repetidos dentro de él
                        if (!clavesExistentes.add(claveDePlan(codOrigen, codDestino, plan.getHoraSalida()))) {
                            throw new G4DException(String.format("El plan %s → %s de las %s ya existe (línea #%d).", codOrigen, codDestino, partes[2], numLinea));
                        }
                        planes.add(plan);
                        importados++;
                    } catch (RuntimeException e) {
                        // "Omitir errores": la línea con error se salta; si no, se cancela la importación
                        if (!omitirErrores) {
                            String motivo = (e instanceof G4DException) ? e.getMessage() : String.format("La línea #%d no sigue el formato esperado.", numLinea);
                            throw new G4DException(motivo + " Activa \"Omitir errores\" para saltar las líneas con error.");
                        }
                        omitidos++;
                    }
                }
                lProcesadas++;
                if (lProcesadas % 20 == 0 || lProcesadas >= lTotales) communicationService.enviar(progressDestination, importationService.lectura(progressDestination, lProcesadas, lTotales));
                if(planes.size() >= 500) {
                    importationService.batchSave(planes, progressDestination, "planes de vuelo");
                    System.out.printf("[<] PLANES IMPORTADOS! ('%d')%n", planes.size());
                    planes.clear();
                }
            }
            if(!planes.isEmpty()) {
                importationService.batchSave(planes, progressDestination, "planes de vuelo");
                System.out.printf("[<] PLANES IMPORTADOS! ('%d')%n", planes.size());
                planes.clear();
            }
            poolAeropuertos.clear();
            br.close();
            if (omitidos > 0) System.out.printf("[*] LÍNEAS DE PLANES OMITIDAS POR ERROR: '%d'%n", omitidos);
            String detalle = (omitidos > 0) ? String.format("Se importaron %d planes. Se omitieron %d líneas con error.", importados, omitidos) : String.format("Se importaron %d planes.", importados);
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO, EstadoFinalizacion.EXITOSO, detalle));
        } catch (ArrayIndexOutOfBoundsException | NoSuchElementException e) {
            throw new G4DException(String.format("El archivo '%s' no sigue el formato esperado.", archivo.getFileName()));
        } catch (IOException e) {
            throw new G4DException(String.format("No se pudo cargar el archivo '%s'.", archivo.getFileName()));
        }
    }

    // Deshabilitar: no si la operación lo usa (vuelos suyos de ahora en adelante con carga vigente)
    @Transactional
    public com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse deshabilitar(String codigo) {
        PlanEntity plan = this.findByCodigo(codigo == null ? "" : codigo.trim()).orElseThrow(() -> new G4DException(String.format("El plan ('%s') no existe.", codigo)));
        long uso = planRepository.contarUsoEnOperacion(plan.getId(), java.time.LocalDateTime.now());
        if (uso > 0) throw new G4DException(String.format("El plan %s lleva carga de la operación en sus próximos vuelos: no se puede deshabilitar.", plan.getCodigo()));
        plan.setHabilitado(false);
        this.save(plan);
        return new com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse(true, String.format("Plan %s deshabilitado.", plan.getCodigo()));
    }
}
