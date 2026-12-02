/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       G4DService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.model.dto.PaisDTO;
import com.pucp.dp1.grupo4d.morapack.security.SesionActual;
import com.pucp.dp1.grupo4d.morapack.security.UsuarioPrincipal;
import com.pucp.dp1.grupo4d.morapack.model.algorithm.Ruta;
import com.pucp.dp1.grupo4d.morapack.model.algorithm.Vuelo;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoRuta;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoUsuario;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import com.pucp.dp1.grupo4d.morapack.service.model.PaisService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pucp.dp1.grupo4d.morapack.adapter.*;
import com.pucp.dp1.grupo4d.morapack.algorithm.GVNS;
import com.pucp.dp1.grupo4d.morapack.algorithm.Problematica;
import com.pucp.dp1.grupo4d.morapack.algorithm.Solucion;
import com.pucp.dp1.grupo4d.morapack.model.algorithm.Pedido;
import com.pucp.dp1.grupo4d.morapack.model.entity.ParametrosEntity;
import com.pucp.dp1.grupo4d.morapack.mapper.*;
import com.pucp.dp1.grupo4d.morapack.model.dto.*;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.ExportationPayload;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.StatusPayload;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.*;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.SolutionPayload;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoEjecucion;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoFinalizacion;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DExceptionHandlerAsync;
import com.pucp.dp1.grupo4d.morapack.service.model.*;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import com.pucp.dp1.grupo4d.morapack.util.FiltroSolucionCliente;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Set;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Future;

@Service
public class G4DService {
    private static class G4DContext {
        public volatile boolean running = true;
        public String id;
        public Future<?> task;
        public Problematica problematic;
        public Solucion solution;
        // Simulación: reporte parcial con los pedidos ya desalojados de la RAM
        public String archivoParcial;
        public int cantidadDesalojada = 0;
        // Operación: última solución enviada (para que un cliente que recién abre la vista no la vea vacía)
        // Simulación: idem, para retomarla al volver a su pestaña
        public SolucionDTO solutionDTO;
        // Simulación: fin del rango (la foto de pedidos se toma hasta aquí) y huso del usuario para el PDF
        public LocalDateTime finDeSimulacion;
        public Integer husoHorario;
        // Dueño y datos para el panel de tareas del front (se recupera tras cerrar e iniciar sesión)
        public String codUsuario;
        public String nombre;
        public String subtipo;
        public boolean esArchivo = false;
        public long inicioMs = System.currentTimeMillis();
        // Simulación: fechas, multiplicador y salto pedidos + realInicioMs (cuando llegó el primer bloque)
        public final Map<String, Object> meta = Collections.synchronizedMap(new LinkedHashMap<>());

        public G4DContext(String id) {
            this.id = id;
        }
    }

    private final AeropuertoService aeropuertoService;
    private final AeropuertoAdapter aeropuertoAdapter;
    private final AeropuertoMapper aeropuertoMapper;
    private final LoteAdapter loteAdapter;
    private final ParametrosService parametrosService;
    private final ParametrosMapper parametrosMapper;
    private final PedidoService pedidoService;
    private final PedidoAdapter pedidoAdapter;
    private final PedidoMapper pedidoMapper;
    private final PlanService planService;
    private final PlanAdapter planAdapter;
    private final RegistroAdapter registroAdapter;
    private final RutaAdapter rutaAdapter;
    private final RutaMapper rutaMapper;
    private final SegmentacionAdapter segmentacionAdapter;
    private final PaisService paisService;
    private final EventoService eventoService;
    private final UsuarioAdapter usuarioAdapter;
    private final VueloAdapter vueloAdapter;
    private final VueloMapper vueloMapper;
    private final ObjectProvider<G4DService> self;
    private final CommunicationService communicationService;
    private final ContextService contextService;
    private final ObjectMapper objectMapper;
    private final G4DExceptionHandlerAsync asyncExceptionHandler;
    private final PurgaService purgaService;
    private final ImportationService importationService;
    private volatile boolean purgando = false;
    // Replanificación automática de la operación (programada por el server; null = ninguna)
    private volatile LocalDateTime replanificacionProgramadaPara = null;
    private final Object lockProgramacion = new Object();
    private final G4DContext operationContext = new G4DContext("OPERATION");
    private final Map<String, G4DContext> simulationContexts = new ConcurrentHashMap<>();
    private final Map<String, G4DContext> importationContexts = new ConcurrentHashMap<>();
    private final Map<String, G4DContext> exportationContexts = new ConcurrentHashMap<>();
    // Simulaciones terminadas: estado final, reporte y última solución (para quien vuelve a su pestaña después)
    private final Map<String, ResultadoSimulacion> resultadosSimulacion = new ConcurrentHashMap<>();
    // Simulaciones que el usuario quitó de su panel (aunque terminen después, ya no se le devuelven en task-list)
    private final Map<String, LocalDateTime> simulacionesOlvidadas = new ConcurrentHashMap<>();

    // Límites por usuario: vienen de PARAMETROS (el límite global son los hilos de AsyncConfig)
    private int limite(java.util.function.Function<ParametrosEntity, Integer> campo, int porDefecto) {
        try {
            ParametrosEntity p = parametrosService.findById(1);
            Integer v = (p != null) ? campo.apply(p) : null;
            return (v != null) ? v : porDefecto;
        } catch (RuntimeException e) {
            return porDefecto;
        }
    }
    @Value("${morapack.seed.enabled:false}")
    private boolean modoSeed = false;

    // Operación: su solución vive en RAM y se pierde si el server se reinicia (Render free lo duerme). Se reconstruye
    // desde la BD (el plan vigente ya está guardado) sin correr el algoritmo.
    // SIN_CARGAR -> CARGANDO -> LISTA | SIN_DATOS | ERROR
    private volatile String estadoOperacion = "SIN_CARGAR";
    private volatile boolean cargandoOperacion = false;
    private volatile long versionOperacion = 0L;
    private volatile long ultimoIntentoDeCarga = 0L;
    private static final long ESPERA_REINTENTO_CARGA_MS = 30000L;

    public static class ResultadoSimulacion {
        public volatile EstadoFinalizacion estadoFinalizacion;
        public volatile String mensaje;
        public volatile ExportationPayload reporte;
        public volatile SolucionDTO solucion;
        public volatile LocalDateTime terminadaEn = LocalDateTime.now();
        public volatile String codUsuario;
        public volatile Map<String, Object> meta;
        // Contexto de la simulación terminada: el reporte se genera bajo demanda desde su Dashboard de Estado
        public volatile G4DContext contexto;
    }

    private void registrarFinDeSimulacion(G4DContext context, EstadoFinalizacion estado, String mensaje) {
        ResultadoSimulacion r = resultadosSimulacion.computeIfAbsent(context.id, k -> new ResultadoSimulacion());
        r.estadoFinalizacion = estado;
        r.mensaje = mensaje;
        r.solucion = context.solutionDTO;
        r.terminadaEn = LocalDateTime.now();
        r.codUsuario = context.codUsuario;
        r.meta = context.meta;
        r.contexto = context;
    }

    // Borra los parciales (txt y pdf) de una simulación que ya no se va a exportar
    private void borrarParciales(G4DContext context) {
        if (context == null || context.archivoParcial == null) return;
        try {
            Files.deleteIfExists(Paths.get(context.archivoParcial));
            Files.deleteIfExists(Paths.get(ContextService.rutaParcialPdf(context.archivoParcial)));
        } catch (IOException ignored) { }
    }

    // Estado de una simulación para retomarla (cambio de pestaña, F5): en curso o su resultado final
    public Map<String, Object> obtenerEstadoSimulacion(String idTransaccion) {
        Map<String, Object> estado = new java.util.LinkedHashMap<>();
        G4DContext context = (idTransaccion != null) ? simulationContexts.get(idTransaccion) : null;
        ResultadoSimulacion resultado = (idTransaccion != null) ? resultadosSimulacion.get(idTransaccion) : null;
        if (context != null) validarDuenio(context.codUsuario);
        else if (resultado != null) validarDuenio(resultado.codUsuario);
        if (context != null && resultado == null) {
            estado.put("enCurso", true);
            estado.put("solucion", context.solutionDTO);
            Object colapso;
            synchronized (context.meta) { colapso = context.meta.get("colapso"); }
            if (colapso != null) estado.put("colapso", colapso);
        } else if (resultado != null) {
            estado.put("enCurso", false);
            estado.put("estadoFinalizacion", resultado.estadoFinalizacion);
            estado.put("mensaje", resultado.mensaje);
            estado.put("reporte", resultado.reporte);
            estado.put("solucion", resultado.solucion);
        } else {
            estado.put("enCurso", false);
            estado.put("existe", false);
        }
        return estado;
    }

    // Resultados de simulaciones de hace más de un día: nadie volverá a pedirlos
    @Scheduled(fixedDelay = 3600000, initialDelay = 3600000)
    public void olvidarSimulacionesAntiguas() {
        LocalDateTime limite = LocalDateTime.now().minusDays(1);
        resultadosSimulacion.entrySet().removeIf(e -> {
            boolean vieja = e.getValue().terminadaEn.isBefore(limite);
            if (vieja) borrarParciales(e.getValue().contexto);
            return vieja;
        });
        simulacionesOlvidadas.entrySet().removeIf(e -> e.getValue().isBefore(limite));
    }

    // Los reportes de una simulación se borraron (al cerrar su vista previa o tras enviarlos por correo): se
    // olvida el archivo, pero la simulación sigue disponible para volver a generar el reporte desde su Dashboard
    public void olvidarSimulacion(String idTransaccion) {
        if (idTransaccion == null) return;
        ResultadoSimulacion r = resultadosSimulacion.get(idTransaccion);
        if (r != null) r.reporte = null;
    }

    // El usuario quitó la simulación de su panel: ya no se recupera al volver a iniciar sesión
    public GenericResponse olvidarSimulacionDeUsuario(String idTransaccion) {
        if (idTransaccion == null) return new GenericResponse(true, "Simulación quitada.");
        G4DContext context = simulationContexts.get(idTransaccion);
        ResultadoSimulacion resultado = resultadosSimulacion.get(idTransaccion);
        if (context != null) validarDuenio(context.codUsuario);
        else if (resultado != null) validarDuenio(resultado.codUsuario);
        simulacionesOlvidadas.put(idTransaccion, LocalDateTime.now());
        if (context == null) {
            ResultadoSimulacion r = resultadosSimulacion.remove(idTransaccion);
            if (r != null) borrarParciales(r.contexto);
        }
        return new GenericResponse(true, "Simulación quitada.");
    }

    // ---------- Tareas por usuario ----------

    private static String codigoDeSesion() {
        return SesionActual.obtener().map(UsuarioPrincipal::codigo).orElse(null);
    }

    // Solo el dueño (o un administrador) puede ver o detener una tarea. Sin petición HTTP (tareas internas) no se valida.
    private static void validarDuenio(String codUsuario) {
        UsuarioPrincipal principal = SesionActual.obtener().orElse(null);
        if (principal == null || codUsuario == null || principal.rol() == TipoUsuario.ADMINISTRADOR) return;
        if (!codUsuario.equals(principal.codigo())) {
            throw new G4DException("Esta tarea pertenece a otro usuario.");
        }
    }

    // ¿El usuario tiene importaciones, simulaciones o reportes en proceso? (no se le puede deshabilitar ni cambiar el rol)
    public boolean tieneTareasEnCurso(String codUsuario) {
        if (codUsuario == null) return false;
        return importationContexts.values().stream().anyMatch(c -> codUsuario.equals(c.codUsuario))
            || simulationContexts.values().stream().anyMatch(c -> c.running && codUsuario.equals(c.codUsuario))
            || exportationContexts.values().stream().anyMatch(c -> codUsuario.equals(c.codUsuario));
    }

    private long contarImportacionesDe(String codUsuario) {
        if (codUsuario == null) return 0;
        return importationContexts.values().stream().filter(c -> c.esArchivo && codUsuario.equals(c.codUsuario)).count();
    }

    private long contarSimulacionesDe(String codUsuario) {
        if (codUsuario == null) return 0;
        return simulationContexts.values().stream().filter(c -> c.running && codUsuario.equals(c.codUsuario)).count();
    }

    // Tareas del usuario de la sesión: importaciones por archivo en curso y simulaciones (en curso o terminadas que
    // aún no quitó de su panel). Con esto el front rearma su panel al volver a iniciar sesión (en cualquier equipo).
    public Map<String, Object> listarTareas() {
        String codUsuario = codigoDeSesion();
        List<Map<String, Object>> tareas = new ArrayList<>();
        if (codUsuario != null) {
            importationContexts.forEach((id, c) -> {
                if (!c.esArchivo || !codUsuario.equals(c.codUsuario)) return;
                Map<String, Object> t = new LinkedHashMap<>();
                t.put("id", id);
                t.put("tipo", "IMPORTACION");
                t.put("nombre", c.nombre);
                t.put("subtipo", c.subtipo);
                t.put("inicioMs", c.inicioMs);
                t.put("estado", "EN_CURSO");
                tareas.add(t);
            });
            simulationContexts.forEach((id, c) -> {
                if (!codUsuario.equals(c.codUsuario) || resultadosSimulacion.containsKey(id) || simulacionesOlvidadas.containsKey(id)) return;
                Map<String, Object> t = new LinkedHashMap<>();
                t.put("id", id);
                t.put("tipo", "SIMULACION");
                t.put("inicioMs", c.inicioMs);
                t.put("estado", "EN_CURSO");
                synchronized (c.meta) { t.put("meta", new LinkedHashMap<>(c.meta)); }
                tareas.add(t);
            });
            resultadosSimulacion.forEach((id, r) -> {
                if (!codUsuario.equals(r.codUsuario) || simulacionesOlvidadas.containsKey(id)) return;
                Map<String, Object> t = new LinkedHashMap<>();
                t.put("id", id);
                t.put("tipo", "SIMULACION");
                t.put("estado", (r.estadoFinalizacion != null) ? r.estadoFinalizacion.toString() : "EXITOSO");
                t.put("mensaje", r.mensaje);
                if (r.meta != null) synchronized (r.meta) { t.put("meta", new LinkedHashMap<>(r.meta)); }
                if (r.reporte != null) t.put("reporte", r.reporte);
                tareas.add(t);
            });
        }
        Map<String, Object> respuesta = new LinkedHashMap<>();
        respuesta.put("tareas", tareas);
        respuesta.put("maxImportaciones", limite(ParametrosEntity::getMaxImportacionesUsuario, 5));
        respuesta.put("maxSimulaciones", limite(ParametrosEntity::getMaxSimulacionesUsuario, 3));
        respuesta.put("maxExportaciones", limite(ParametrosEntity::getMaxExportacionesUsuario, 5));
        return respuesta;
    }

    public G4DService(AeropuertoService aeropuertoService, AeropuertoAdapter aeropuertoAdapter, AeropuertoMapper aeropuertoMapper,
                      LoteAdapter loteAdapter, ParametrosService parametrosService, ParametrosMapper parametrosMapper,
                      PedidoService pedidoService, PedidoAdapter pedidoAdapter, PedidoMapper pedidoMapper, PlanService planService, PlanAdapter planAdapter,
                      RegistroAdapter registroAdapter, RutaAdapter rutaAdapter, RutaMapper rutaMapper,
                      SegmentacionAdapter segmentacionAdapter, PaisService paisService, EventoService eventoService, UsuarioAdapter usuarioAdapter,
                      VueloAdapter vueloAdapter, VueloMapper vueloMapper, ObjectProvider<G4DService> self,
                      CommunicationService communicationService, ContextService contextService, ObjectMapper objectMapper, G4DExceptionHandlerAsync asyncExceptionHandler, PurgaService purgaService,
                      ImportationService importationService) {
        this.aeropuertoService = aeropuertoService;
        this.aeropuertoAdapter = aeropuertoAdapter;
        this.aeropuertoMapper = aeropuertoMapper;
        this.loteAdapter = loteAdapter;
        this.parametrosService = parametrosService;
        this.parametrosMapper = parametrosMapper;
        this.pedidoService = pedidoService;
        this.pedidoAdapter = pedidoAdapter;
        this.pedidoMapper = pedidoMapper;
        this.planService = planService;
        this.planAdapter = planAdapter;
        this.registroAdapter = registroAdapter;
        this.rutaAdapter = rutaAdapter;
        this.rutaMapper = rutaMapper;
        this.segmentacionAdapter = segmentacionAdapter;
        this.paisService = paisService;
        this.eventoService = eventoService;
        this.usuarioAdapter = usuarioAdapter;
        this.vueloAdapter = vueloAdapter;
        this.vueloMapper = vueloMapper;
        this.self = self;
        this.communicationService = communicationService;
        this.contextService = contextService;
        this.objectMapper = objectMapper;
        this.asyncExceptionHandler = asyncExceptionHandler;
        this.purgaService = purgaService;
        this.importationService = importationService;
    }

    // Datos maestros que solo el administrador puede modificar
    private static void validarPermisoDeImportacion(String tipo) {
        String t = (tipo != null) ? tipo.toUpperCase() : "";
        boolean soloAdmin = switch (t) {
            case "PARAMETROS", "PAIS", "AEROPUERTO", "AEROPUERTOS" -> true;
            default -> false;
        };
        if (soloAdmin && !SesionActual.esAdministrador()) {
            throw new G4DException("Solo un administrador puede modificar estos datos.");
        }
    }

    public GenericResponse iniciarImportacion(ImportRequest request) throws JsonProcessingException {
        validarPermisoDeImportacion(request.getTipoDto());
        GenericResponse response = new GenericResponse(true, "Importación iniciada!");
        String idTransaccion = response.getToken().substring(4);
        G4DContext context = new G4DContext(idTransaccion);
        context.codUsuario = codigoDeSesion();
        importationContexts.put(idTransaccion, context);
        context.task = self.getObject().importar(idTransaccion, request)
                                       .whenComplete((r, ex) -> {
                                           context.running = false;
                                           context.task = null;
                                           importationContexts.remove(idTransaccion);
                                       })
                                       .exceptionally(ex -> {
                                           asyncExceptionHandler.handleException("Importation-" + idTransaccion, ex);
                                           return null;
                                       });
        communicationService.enviar(String.format("/topic/importation-status-%s", idTransaccion), new StatusPayload(EstadoEjecucion.POR_INICIAR));
        return response;
    }

    @Async("importationExecutor")
    public CompletableFuture<Void> importar(String idTransaccion, ImportRequest request) throws JsonProcessingException {
        try {
            JsonNode dto = request.getDto();
            switch (request.getTipoDto().toUpperCase()) {
                case "AEROPUERTO" -> aeropuertoService.importar(idTransaccion, objectMapper.treeToValue(dto, AeropuertoDTO.class));
                case "PLAN" -> planService.importar(idTransaccion, objectMapper.treeToValue(dto, PlanDTO.class));
                case "PEDIDO" -> {
                    var pedido = pedidoService.importar(idTransaccion, objectMapper.treeToValue(dto, PedidoDTO.class));
                    if (pedido != null && pedido.getTipoEscenario() == TipoEscenario.OPERACION) this.programarReplanificacion(false);
                }
                case "PARAMETROS" -> parametrosService.importar(idTransaccion, objectMapper.treeToValue(dto, ParametrosDTO.class));
                case "PAIS" -> paisService.importar(idTransaccion, objectMapper.treeToValue(dto, PaisDTO.class));
                case "EVENTO" -> {
                    EventoDTO eventoDTO = objectMapper.treeToValue(dto, EventoDTO.class);
                    eventoService.importar(idTransaccion, eventoDTO);
                    if (G4DUtility.Convertor.toAdmissible(eventoDTO.getTipoEscenario(), TipoEscenario.class) == TipoEscenario.OPERACION) this.programarReplanificacion(true);
                }
                default -> throw new G4DException("Tipo de dato inválido!");
            }
        } catch (RuntimeException | JsonProcessingException e) {
            this.reportarErrorDeImportacion(idTransaccion, e);
            throw e;
        }
        return CompletableFuture.completedFuture(null);
    }

    public GenericResponse iniciarImportacion(MultipartFile file, ImportFileRequest request) throws IOException {
        validarPermisoDeImportacion(request.getTipoArchivo());
        String codUsuario = codigoDeSesion();
        int maxImportaciones = limite(ParametrosEntity::getMaxImportacionesUsuario, 5);
        if (contarImportacionesDe(codUsuario) >= maxImportaciones) {
            throw new G4DException(String.format("Ya tienes %d importaciones en curso. Espera a que termine una para subir otro archivo.", maxImportaciones));
        }
        GenericResponse response = new GenericResponse(true, "Importación iniciada!");
        String idTransaccion = response.getToken().substring(4);
        Path archivo = Files.createTempFile("import-" + idTransaccion + "-", "-" + file.getOriginalFilename());
        file.transferTo(archivo.toFile());
        G4DContext context = new G4DContext(idTransaccion);
        context.codUsuario = codUsuario;
        context.esArchivo = true;
        context.nombre = file.getOriginalFilename();
        context.subtipo = (request.getTipoArchivo() != null) ? request.getTipoArchivo().toUpperCase() : null;
        importationContexts.put(idTransaccion, context);
        context.task = self.getObject().importar(idTransaccion, archivo, request)
                                       .whenComplete((r, ex) -> {
                                           context.running = false;
                                           context.task = null;
                                           importationContexts.remove(idTransaccion);
                                       })
                                       .exceptionally(ex -> {
                                           asyncExceptionHandler.handleException("Importation-" + idTransaccion, ex);
                                           return null;
                                       });
        communicationService.enviar(String.format("/topic/importation-status-%s", idTransaccion), new StatusPayload(EstadoEjecucion.POR_INICIAR));
        return response;
    }

    @Async("importationExecutor")
    public CompletableFuture<Void> importar(String idTransaccion, Path archivo, ImportFileRequest request) {
        try {
            // Los usuarios ya no se importan por archivo: se crean uno a uno (registro o administrador)
            boolean esOperacion = G4DUtility.Convertor.toAdmissible(request.getTipoEscenario(), TipoEscenario.class) == TipoEscenario.OPERACION;
            switch (request.getTipoArchivo().toUpperCase()) {
                case "AEROPUERTOS" -> aeropuertoService.importar(idTransaccion, archivo, request.debeOmitirErrores());
                case "PLANES" -> planService.importar(idTransaccion, archivo, request.debeOmitirErrores());
                case "PEDIDOS" -> {
                    int importados = pedidoService.importar(idTransaccion, archivo, request);
                    if (esOperacion && importados > 0) this.programarReplanificacion(false);
                }
                case "EVENTOS" -> {
                    eventoService.importar(idTransaccion, archivo, request);
                    if (esOperacion) this.programarReplanificacion(true);
                }
                default -> throw new G4DException("Tipo de archivo inválido!");
            }
        } catch (RuntimeException e) {
            this.reportarErrorDeImportacion(idTransaccion, e);
            throw e;
        } finally {
            try { Files.deleteIfExists(archivo); } catch (IOException ignored) { }
            importationService.terminarSeguimiento(String.format("/topic/importation-%s", idTransaccion));
        }
        return CompletableFuture.completedFuture(null);
    }

    // El error de una importación llega al front con su motivo (línea, país inexistente, formato...)
    private void reportarErrorDeImportacion(String idTransaccion, Exception e) {
        String mensaje = (e instanceof G4DException && e.getMessage() != null) ? e.getMessage() : "El archivo no se pudo importar. Revisa el formato o los datos.";
        communicationService.enviar(String.format("/topic/importation-status-%s", idTransaccion), new StatusPayload(EstadoEjecucion.DETENIDO, EstadoFinalizacion.ERRONEO, mensaje));
    }

    public GenericResponse iniciarSimulacion(SimulationRequest request) {
        String codUsuario = codigoDeSesion();
        int maxSimulaciones = limite(ParametrosEntity::getMaxSimulacionesUsuario, 3);
        if (contarSimulacionesDe(codUsuario) >= maxSimulaciones) {
            throw new G4DException(String.format("Ya tienes %d simulaciones en curso. Cierra una para iniciar otra.", maxSimulaciones));
        }
        GenericResponse response  = new GenericResponse(true, "Simulacion iniciada!");
        String idTransaccion = response.getToken().substring(4);
        G4DContext context = new G4DContext(idTransaccion);
        context.codUsuario = codUsuario;
        context.meta.put("fechaHoraInicio", request.getFechaHoraInicio());
        context.meta.put("fechaHoraFin", request.getFechaHoraFin());
        context.meta.put("multiplicadorTemporal", request.getMultiplicadorTemporal());
        context.meta.put("saltoDeAlgoritmo", request.getSaltoDeAlgoritmo());
        context.meta.put("creadaEnMs", context.inicioMs);
        simulationContexts.put(idTransaccion, context);
        // El reporte ya no se genera solo al terminar: se pide desde el Dashboard de Estado (exportation-init)
        context.task = self.getObject().simular(idTransaccion, request)
                                       .whenComplete((r, ex) -> {
                                           context.running = false;
                                           context.task = null;
                                           simulationContexts.remove(idTransaccion);
                                       })
                                       .exceptionally(ex -> {
                                           asyncExceptionHandler.handleException("Simulation-" + idTransaccion, ex);
                                           return null;
                                       });
        communicationService.enviar(String.format("/topic/simulation-status-%s", idTransaccion), EstadoEjecucion.POR_INICIAR);
        return response;
    }

    @Async("simulationExecutor")
    public CompletableFuture<Boolean> simular(String idTransaccion, SimulationRequest request) {
        CompletableFuture<Boolean> future = new CompletableFuture<>();
        G4DContext context = simulationContexts.get(idTransaccion);
        String solutionDestination = String.format("/topic/simulation-%s", context.id), statusDestination = String.format("/topic/simulation-status-%s", context.id);
        try {
            System.out.println(">> Simulando..");
            boolean huboColapso = false;
            context.archivoParcial = Paths.get("exports", String.format(".parcial__%s.txt", context.id)).toString();
            Files.createDirectories(Paths.get("exports"));
            Files.deleteIfExists(Paths.get(context.archivoParcial));
            Files.deleteIfExists(Paths.get(ContextService.rutaParcialPdf(context.archivoParcial)));
            LocalDateTime inicioDeSimulacion = G4DUtility.Convertor.toDateTime(request.getFechaHoraInicio());
            LocalDateTime finDeSimulacion = G4DUtility.Convertor.toAdmissible(request.getFechaHoraFin(), LocalDateTime.MAX);
            context.finDeSimulacion = finDeSimulacion;
            context.husoHorario = request.getHusoHorario();
            ParametrosDTO parametros = request.getParametros();
            int multiplicadorTemporal = G4DUtility.Convertor.toAdmissible(request.getMultiplicadorTemporal(), 120);
            double saltoDeAlgoritmoEnMinutos = G4DUtility.Convertor.toAdmissible(request.getSaltoDeAlgoritmo(), 2.0);
            long saltoDeAlgoritmoEnMilisegundos = (long)(60000*saltoDeAlgoritmoEnMinutos);
            long saltoDeConsumoEnMinutos= (long)(multiplicadorTemporal * saltoDeAlgoritmoEnMinutos);
            long limiteDeDesfaseTemporalEnMinutos = 1440L*Math.max(G4DUtility.Convertor.toAdmissible(parametros.getMaxDiasEntregaIntracontinental(), 2), G4DUtility.Convertor.toAdmissible(parametros.getMaxDiasEntregaIntercontinental(), 3));
            LocalDateTime umbralDeReplanificacion = inicioDeSimulacion;
            LocalDateTime inicioDePlanificacion = inicioDeSimulacion;
            LocalDateTime finDePlanificacion = (LocalDateTime) G4DUtility.Calculator.getMin(inicioDeSimulacion.plusMinutes(saltoDeConsumoEnMinutos),finDeSimulacion);
            long minutosPlanificados = 0L;
            boolean esPrimeraIteracion = true;
            while(context.running && !Thread.currentThread().isInterrupted()) {
                finDePlanificacion = (LocalDateTime) G4DUtility.Calculator.getMin(finDePlanificacion.plusMinutes(saltoDeConsumoEnMinutos),finDeSimulacion);
                Instant start = Instant.now();
                SolucionDTO solucion = planificar(context, parametros, TipoEscenario.SIMULACION, inicioDePlanificacion, finDePlanificacion, umbralDeReplanificacion, null);
                context.solutionDTO = solucion;
                System.out.println("[>] SOLUCIÓN ENVIADA!");
                communicationService.enviar(solutionDestination, new SolutionPayload(solucion));
                if(esPrimeraIteracion) {
                    // El reloj del front arranca con el primer bloque: se guarda para rearmarlo en otro equipo
                    context.meta.put("realInicioMs", System.currentTimeMillis());
                    communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.INICIADO));
                    esPrimeraIteracion = false;
                }
                Instant end = Instant.now();
                long milisegundosRealesTranscurridos = Duration.between(start, end).toMillis();
                long segundosSimuladosTranscurridos = (long)(multiplicadorTemporal*milisegundosRealesTranscurridos/500.0); // pongo el doble para aprovechar de manera exacta respecto de la duración de la ultima ejecución en lugar de fijarlo en 30s
                umbralDeReplanificacion = finDePlanificacion.plusSeconds(segundosSimuladosTranscurridos);
                // Colapso: solo cuando un pedido sin atender ya no llega a tiempo. Mientras su plazo siga abierto,
                // se reintenta en el siguiente bloque (un fallo puntual por capacidad no detiene la simulación).
                if(!context.solution.getPedidosNoAtendidos().isEmpty()) {
                    final LocalDateTime umbral = umbralDeReplanificacion;
                    List<Pedido> vencidos = context.solution.getPedidosNoAtendidos().keySet().stream()
                            .filter(p -> !context.problematic.obtenerPlazoMaximo(p).isAfter(umbral)).toList();
                    context.solution.getPedidosNoAtendidos().forEach((p, motivo) -> System.out.printf("[!] SIN ATENDER: '%s' -> '%s' (%d u., generado %s): %s%n",
                            p.getCodigo(), p.getDestino().getCodigo(), p.getCantidadSolicitada(), G4DUtility.Convertor.toDisplayString(p.getFechaHoraGeneracion()), motivo));
                    if(!vencidos.isEmpty()) {
                        // Colapso: se avisa una vez y la simulación sigue hasta el fin de su plazo (los pedidos no
                        // atendidos se siguen acumulando en sus métricas)
                        String mensaje = String.format("%d pedido(s) ya no pueden entregarse dentro de su plazo.", vencidos.size());
                        if(!huboColapso) {
                            System.out.printf("[*] COLAPSO LOGÍSTICO! ('%d' pedidos ya no llegan a tiempo): la simulación continúa%n", vencidos.size());
                            huboColapso = true;
                            synchronized (context.meta) { context.meta.put("colapso", mensaje); }
                            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.INICIADO, EstadoFinalizacion.COLAPSO, mensaje));
                        } else {
                            synchronized (context.meta) { context.meta.put("colapso", mensaje); }
                        }
                    }
                    System.out.printf("[~] '%d' pedidos sin atender en este bloque: se reintentan en el siguiente.%n", context.solution.getPedidosNoAtendidos().size());
                }
                minutosPlanificados += saltoDeConsumoEnMinutos;
                long desfaseTemporal = Math.min(minutosPlanificados, limiteDeDesfaseTemporalEnMinutos);
                if(minutosPlanificados > desfaseTemporal || finDePlanificacion.equals(finDeSimulacion)) {
                    inicioDePlanificacion = inicioDePlanificacion.plusMinutes(saltoDeConsumoEnMinutos);
                    // La ventana avanzó: lo que terminó antes de su nuevo inicio se escribe al reporte y sale de la RAM
                    List<Pedido> desalojados = context.problematic.desalojar(inicioDePlanificacion);
                    contextService.exportarPedidosDesalojados(desalojados, context.archivoParcial, context.cantidadDesalojada);
                    context.cantidadDesalojada += desalojados.size();
                }
                if(!inicioDePlanificacion.isBefore(finDeSimulacion)) {
                    break;
                }
                // El ritmo (dormir entre bloques) solo sirve para ir a la par de la visualización. Cuando la
                // planificación ya llegó al fin, lo que queda es vaciar la ventana de plazos: se hace sin esperar para
                // que el reporte salga enseguida (antes tardaba varios minutos con la barra al 100%). No cambia qué se planifica.
                boolean planificacionCompleta = finDePlanificacion.equals(finDeSimulacion);
                if(!planificacionCompleta && G4DUtility.Calculator.isProximatelyFewer(milisegundosRealesTranscurridos, saltoDeAlgoritmoEnMilisegundos, 0.125)) {
                    Thread.sleep(saltoDeAlgoritmoEnMilisegundos - milisegundosRealesTranscurridos);
                }
            }
            if(context.running && !Thread.currentThread().isInterrupted()) {
                System.out.println("[>] SIMULACION CONLCUIDA!");
                EstadoFinalizacion fin = huboColapso ? EstadoFinalizacion.COLAPSO : EstadoFinalizacion.EXITOSO;
                String mensajeFin;
                synchronized (context.meta) { mensajeFin = huboColapso ? (String) context.meta.get("colapso") : null; }
                registrarFinDeSimulacion(context, fin, mensajeFin);
                if(!finDeSimulacion.equals(LocalDateTime.MAX)) {
                    communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO, fin, mensajeFin));
                }
                future.complete(true);
            } else {
                System.out.println("[X] SIMULACION DETENIDA FORZOSAMENTE!");
                registrarFinDeSimulacion(context, EstadoFinalizacion.FORZADO, null);
                communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO,  EstadoFinalizacion.FORZADO));
                future.complete(false);
            }
        } catch (InterruptedException e) {
            System.out.println("[X] SIMULACION DETENIDA FORZOSAMENTE!");
            registrarFinDeSimulacion(context, EstadoFinalizacion.FORZADO, null);
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO,  EstadoFinalizacion.FORZADO));
            future.complete(false);
        } catch (Exception e) {
            String mensaje = (e instanceof G4DException && e.getMessage() != null) ? e.getMessage() : null;
            registrarFinDeSimulacion(context, EstadoFinalizacion.ERRONEO, mensaje);
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO,  EstadoFinalizacion.ERRONEO, mensaje));
            future.completeExceptionally(e);
        } finally {
            limpiarPools(idTransaccion);
        }
        return future;
    }

    public GenericResponse detenerSimulacion(TransactionRequest request) {
        String idTransaccion = request.getIdTransaccion();
        G4DContext context = simulationContexts.get(idTransaccion);
        if(context == null || !context.running) {
            throw new G4DException(String.format("No hay ninguna simulación con el id '%s' en proceso!", idTransaccion));
        }
        validarDuenio(context.codUsuario);
        context.running = false;
        context.task.cancel(true);
        communicationService.enviar(String.format("/topic/simulation-status-%s", idTransaccion), new StatusPayload(EstadoEjecucion.POR_DETENER));
        return new GenericResponse(true, "Simulación en detenimiento!");
    }

    // Última solución de la operación. Si no hay (el server se reinició) se reconstruye desde la BD en segundo plano
    // y se responde CARGANDO: la solución llega luego por /topic/operation a todos los que la estén viendo.
    public SolutionPayload obtenerOperacionActual() {
        SolucionDTO solucion = operationContext.solutionDTO;
        if (solucion == null) this.asegurarOperacionCargada();
        return new SolutionPayload(solucion, this.estadoVisibleDeOperacion(), versionOperacion, this.replanificandoOperacion());
    }

    // La operación vista por un cliente: solo sus pedidos, vuelos y paquetes
    public SolutionPayload obtenerOperacionDeCliente(String codCliente) {
        SolucionDTO solucion = operationContext.solutionDTO;
        if (solucion == null) this.asegurarOperacionCargada();
        SolucionDTO filtrada = (solucion != null) ? FiltroSolucionCliente.filtrar(solucion, codCliente) : null;
        return new SolutionPayload(filtrada, this.estadoVisibleDeOperacion(), versionOperacion, this.replanificandoOperacion());
    }

    private String estadoVisibleDeOperacion() {
        if (operationContext.solutionDTO != null) return "LISTA";
        if (cargandoOperacion || "SIN_CARGAR".equals(estadoOperacion)) return "CARGANDO";
        return estadoOperacion;
    }

    private boolean replanificandoOperacion() {
        return operationContext.task != null && operationContext.running && !cargandoOperacion;
    }

    // Al arrancar el server se reconstruye la operación (si la BD aún despierta y falla, se reintenta con la
    // primera petición que la necesite)
    @EventListener(ApplicationReadyEvent.class)
    public void alIniciarServer() {
        if (modoSeed) return;
        try {
            this.asegurarOperacionCargada();
        } catch (Exception e) {
            System.out.printf("[*] CARGA INICIAL DE OPERACIÓN OMITIDA: %s%n", e.getMessage());
        }
    }

    // Lanza la reconstrucción una sola vez aunque la pidan varios usuarios a la vez (candado en operationContext)
    public void asegurarOperacionCargada() {
        synchronized (operationContext) {
            if (operationContext.solutionDTO != null || operationContext.task != null || purgando) return;
            boolean fallo = "SIN_DATOS".equals(estadoOperacion) || "ERROR".equals(estadoOperacion);
            if (fallo && System.currentTimeMillis() - ultimoIntentoDeCarga < ESPERA_REINTENTO_CARGA_MS) return;
            ultimoIntentoDeCarga = System.currentTimeMillis();
            estadoOperacion = "CARGANDO";
            cargandoOperacion = true;
            operationContext.running = true;
            try {
                CompletableFuture<Void> carga = self.getObject().reconstruirOperacion()
                        .whenComplete((r, ex) -> {
                            synchronized (operationContext) {
                                operationContext.running = false;
                                operationContext.problematic = null;
                                operationContext.task = null;
                                cargandoOperacion = false;
                            }
                            this.publicarCargaDeOperacion();
                            this.publicarProgramacion();
                        })
                        .exceptionally(ex -> {
                            asyncExceptionHandler.handleException("Operation-Load", ex);
                            return null;
                        });
                // Si ya terminó (los callbacks corrieron en este hilo y limpiaron el estado) no se deja colgada
                if (!carga.isDone()) operationContext.task = carga;
            } catch (RuntimeException e) {
                // Executor lleno o caído: se deja para el siguiente intento
                operationContext.running = false;
                operationContext.task = null;
                cargandoOperacion = false;
                estadoOperacion = "ERROR";
                throw e;
            }
        }
        this.publicarCargaDeOperacion();
    }

    // { estado, version }: para que los trabajadores que esperan sepan si terminó sin datos o con error
    private void publicarCargaDeOperacion() {
        Map<String, Object> payload = new java.util.HashMap<>();
        payload.put("estado", this.estadoVisibleDeOperacion());
        payload.put("version", versionOperacion);
        communicationService.enviar("/topic/operation-load", payload);
    }

    // Publica la solución vigente a todos (trabajadores y cada cliente con su parte) con una versión nueva
    private void publicarSolucionDeOperacion(SolucionDTO solucion) {
        long version;
        synchronized (operationContext) {
            operationContext.solutionDTO = solucion;
            estadoOperacion = "LISTA";
            version = ++versionOperacion;
        }
        communicationService.enviar("/topic/operation", new SolutionPayload(solucion, "LISTA", version, false));
        for (String codCliente : FiltroSolucionCliente.clientesDe(solucion)) {
            communicationService.enviar(String.format("/topic/cliente/%s/operacion", codCliente),
                    new SolutionPayload(FiltroSolucionCliente.filtrar(solucion, codCliente), "LISTA", version, false));
        }
    }

    // Reconstruye la solución vigente con lo que ya está guardado (pedidos, segmentaciones, lotes, rutas y vuelos).
    // No corre el algoritmo: el plan es exactamente el de la última replanificación.
    @Async("operationExecutor")
    public CompletableFuture<Void> reconstruirOperacion() {
        CompletableFuture<Void> future = new CompletableFuture<>();
        try {
            System.out.println(">> Cargando operación vigente desde la BD..");
            ParametrosEntity parametrosEntity = parametrosService.findById(1);
            if (parametrosEntity == null) throw new G4DException("No hay parámetros registrados para la operación.");
            ParametrosDTO parametros = parametrosMapper.toDTO(parametrosEntity);
            LocalDateTime ahora = LocalDateTime.now();
            long desfaseTemporal = 1440L * Math.max(parametros.getMaxDiasEntregaIntracontinental(), parametros.getMaxDiasEntregaIntercontinental());
            long segundosDeUmbral = this.segundosDeUmbral();
            Problematica problematica = contextService.getUpdatedProblematic(operationContext.id, null, false, parametros,
                    ahora.minusMinutes(desfaseTemporal), ahora, ahora.plusSeconds(segundosDeUmbral), ahora.plusSeconds(segundosDeUmbral / 2), TipoEscenario.OPERACION);
            operationContext.problematic = problematica;
            if (problematica.pedidos.stream().noneMatch(Pedido::getFueAtendido)) {
                estadoOperacion = "SIN_DATOS";
                System.out.println("[~] NO HAY PLAN VIGENTE EN LA BD (replanifica para generar uno).");
            } else {
                SolucionDTO solucion = devolverSolucion(this.armarSolucionVigente(problematica, parametros), "OPERACION");
                this.publicarSolucionDeOperacion(solucion);
                System.out.println("[>] OPERACION CARGADA DESDE LA BD!");
            }
            future.complete(null);
        } catch (Exception e) {
            estadoOperacion = "ERROR";
            System.out.printf("[X] NO SE PUDO CARGAR LA OPERACIÓN: %s%n", e.getMessage());
            future.completeExceptionally(e);
        } finally {
            limpiarPools(operationContext.id);
        }
        return future;
    }

    // Arma la Solucion con el plan cargado (mismo criterio que GVNS.limpiezaFinal para rutas y vuelos en uso)
    private Solucion armarSolucionVigente(Problematica problematica, ParametrosDTO parametros) {
        GVNS plantilla = new GVNS();
        parametrosMapper.toAlgorithm(plantilla, parametros);
        Solucion solucion = new Solucion();
        solucion.copiarFactores(plantilla.solucion);
        // cargarRutas marca las OPERATIVAS como REVISION_PENDIENTE para que el algoritmo las revise: aquí no se revisa nada
        problematica.rutas.stream().filter(r -> r.getEstado() == EstadoRuta.REVISION_PENDIENTE).forEach(r -> r.setEstado(EstadoRuta.OPERATIVA));
        Set<Ruta> rutasEnUso = new HashSet<>();
        for (Pedido pedido : problematica.pedidos) {
            if (Boolean.TRUE.equals(pedido.getFueAtendido())) {
                solucion.getPedidosAtendidos().add(pedido);
                pedido.getSegmentaciones().forEach(sg -> rutasEnUso.addAll(sg.getLotesPorRuta().keySet()));
            } else {
                solucion.getPedidosNoAtendidos().put(pedido, "Pendiente: se planificará en la próxima replanificación.");
            }
        }
        problematica.puntosDeReplanificacion.forEach(pdr -> rutasEnUso.add(pdr.getRutaInicial()));
        Set<Vuelo> vuelosEnUso = new HashSet<>();
        rutasEnUso.forEach(r -> vuelosEnUso.addAll(r.getVuelos()));
        problematica.vuelos.stream()
                .filter(v -> !java.util.Objects.equals(v.getCapacidadDisponible(), v.getCapacidad()))
                .forEach(vuelosEnUso::add);
        solucion.getRutasEnOperacion().addAll(rutasEnUso);
        solucion.getVuelosEnTransito().addAll(vuelosEnUso);
        solucion.getAeropuertosTransitados().addAll(problematica.origenes.values());
        solucion.getAeropuertosTransitados().addAll(problematica.destinos);
        try {
            solucion.setFitness(problematica);
        } catch (RuntimeException e) {
            System.out.printf("[*] MÉTRICAS DE LA OPERACIÓN NO CALCULADAS: %s%n", e.getMessage());
        }
        return solucion;
    }

    public GenericResponse replanificarOperacion(ReplanificationRequest request) {
        synchronized (operationContext) {
            if(cargandoOperacion) {
                throw new G4DException("La operación todavía se está cargando, intenta en unos segundos.");
            }
            if(operationContext.task != null && operationContext.running) {
                throw new G4DException("Ya hay una replanificación en proceso!");
            }
            if(purgando) {
                throw new G4DException("Hay una purga de datos en proceso, intente en unos segundos.");
            }
            operationContext.running = true;
            // La replanificación manual (o la automática que vence) cierra el batch programado: en modo periódico la
            // siguiente queda a N minutos desde ahora; por registros, el próximo pedido/evento abre un batch nuevo
            synchronized (lockProgramacion) { replanificacionProgramadaPara = null; }
            operationContext.task = self.getObject().replanificar(request)
                                                      .whenComplete((r, ex) -> {
                                                          operationContext.running = false;
                                                          operationContext.problematic = null;
                                                          operationContext.task = null;
                                                          this.publicarProgramacion();
                                                      })
                                                      .exceptionally(ex -> {
                                                          asyncExceptionHandler.handleException("Operation", ex);
                                                          return null;
                                                      });
        }
        communicationService.enviar("/topic/operation-status", EstadoEjecucion.INICIADO);
        this.publicarProgramacion();
        return new GenericResponse(true, "Replanificación Iniciada!");
    }

    // Purga periódica de datos de operación que ya no se usan: cada 'minutos_espera_purga' (60 a 180) si
    // 'purga_automatica' está activa. Se revisa cada minuto; la primera, N minutos después de arrancar el server.
    private volatile LocalDateTime ultimaPurga = LocalDateTime.now();

    @Scheduled(fixedDelay = 60000, initialDelay = 60000)
    public void purgarOperacionProgramada() {
        try {
            ParametrosEntity parametros = parametrosService.findById(1);
            if (parametros == null || !Boolean.TRUE.equals(parametros.getPurgaAutomatica())) return;
            int espera = (parametros.getMinutosEsperaPurga() != null) ? parametros.getMinutosEsperaPurga() : 60;
            if (LocalDateTime.now().isBefore(ultimaPurga.plusMinutes(espera))) return;
            ultimaPurga = LocalDateTime.now();
            this.purgarOperacion();
        } catch (Exception e) {
            System.out.printf("[*] PURGA OMITIDA: %s%n", e.getMessage());
        }
    }

    // Corte: lo que terminó antes de (ahora - plazo máximo de entrega - 1 día) ya no entra en ninguna ventana de operación
    public GenericResponse purgarOperacion() {
        synchronized (operationContext) {
            if(operationContext.task != null) {
                throw new G4DException("Hay una replanificación en proceso; la purga se omitió.");
            }
            purgando = true;
        }
        try {
            ParametrosEntity parametros = parametrosService.findById(1);
            int maxDias = (parametros != null) ? Math.max(parametros.getMaxDiasEntregaIntracontinental(), parametros.getMaxDiasEntregaIntercontinental()) : 3;
            LocalDateTime instanteDeCorte = LocalDateTime.now().minusDays(maxDias + 1L);
            System.out.printf(">> Purgando datos de operación (corte: '%s')..%n", G4DUtility.Convertor.toDisplayString(instanteDeCorte));
            Map<String, Integer> eliminados = purgaService.purgar(instanteDeCorte);
            int total = eliminados.values().stream().mapToInt(Integer::intValue).sum();
            eliminados.forEach((k, v) -> { if (v > 0) System.out.printf("[-] %s: '%d'%n", k, v); });
            System.out.printf("[~] PURGA REALIZADA! ('%d' filas eliminadas)%n", total);
            return new GenericResponse(true, String.format("Purga realizada! ('%d' filas eliminadas)", total));
        } finally {
            purgando = false;
        }
    }

    // Margen que se reserva la replanificación para terminar: lo que despega dentro de él ya no se toca
    private long segundosDeUmbral() {
        ParametrosEntity parametros = parametrosService.findById(1);
        int minutos = (parametros != null && parametros.getMinutosUmbralReplanificacion() != null) ? parametros.getMinutosUmbralReplanificacion() : ParametrosService.MIN_MINUTOS_UMBRAL;
        return 60L * Math.max(ParametrosService.MIN_MINUTOS_UMBRAL, Math.min(ParametrosService.MAX_MINUTOS_UMBRAL, minutos));
    }

    // ---------- Replanificación automática (server) ----------
    // Interruptor general 'replanificacion_automatica'. Debajo:
    //  - "al registrar pedidos" y/o "al registrar eventos": el primer registro programa la replanificación para dentro de
    //    'minutos_espera_replanificacion'; lo que llegue mientras tanto entra en esa misma.
    //  - Ambos apagados: se replanifica sola cada 'minutos_espera_replanificacion' (lo programa el vigilante).
    private static boolean replanificaPorRegistro(ParametrosEntity p) {
        return Boolean.TRUE.equals(p.getReplanificarAlRegistrarPedido()) || Boolean.TRUE.equals(p.getReplanificarAlRegistrarEvento());
    }

    public void programarReplanificacion(boolean porEvento) {
        ParametrosEntity parametros = parametrosService.findById(1);
        if (parametros == null || !Boolean.TRUE.equals(parametros.getReplanificacionAutomatica())) return;
        boolean activo = porEvento ? Boolean.TRUE.equals(parametros.getReplanificarAlRegistrarEvento()) : Boolean.TRUE.equals(parametros.getReplanificarAlRegistrarPedido());
        if (!activo) return;
        // Batch: si ya hay una programada, este registro entra en ella (no se posterga ni se programa otra)
        LocalDateTime propuesta = LocalDateTime.now().plusMinutes(Math.max(0, parametros.getMinutosEsperaReplanificacion()));
        boolean nueva = false;
        synchronized (lockProgramacion) {
            if (replanificacionProgramadaPara == null) { replanificacionProgramadaPara = propuesta; nueva = true; }
        }
        if (!nueva) return;
        System.out.printf("[*] REPLANIFICACIÓN PROGRAMADA! ('%s')%n", G4DUtility.Convertor.toDisplayString(propuesta));
        this.publicarProgramacion();
    }

    public void cancelarProgramacion() {
        synchronized (lockProgramacion) {
            if (replanificacionProgramadaPara == null) return;
            replanificacionProgramadaPara = null;
        }
        this.publicarProgramacion();
    }

    // { programadaPara: "yyyy-MM-dd HH:mm:ss" (UTC) | null }
    public Map<String, Object> obtenerProgramacion() {
        LocalDateTime programada = replanificacionProgramadaPara;
        Map<String, Object> payload = new java.util.HashMap<>();
        payload.put("programadaPara", (programada != null) ? G4DUtility.Convertor.toSqlString(programada) : null);
        payload.put("enProceso", this.replanificandoOperacion());
        payload.put("cargando", cargandoOperacion);
        return payload;
    }

    private void publicarProgramacion() {
        communicationService.enviar("/topic/operation-schedule", this.obtenerProgramacion());
    }

    // Vigilante: lanza la replanificación programada cuando vence. Si hay una en curso, reintenta en el siguiente ciclo.
    @Scheduled(fixedDelayString = "${morapack.replanificacion.vigilancia-ms:5000}", initialDelay = 15000)
    public void vigilarReplanificacion() {
        ParametrosEntity parametros;
        try {
            parametros = parametrosService.findById(1);
        } catch (Exception e) {
            return; // BD aún despertando
        }
        boolean automatica = parametros != null && Boolean.TRUE.equals(parametros.getReplanificacionAutomatica());
        // Se apagó la replanificación automática: lo programado se descarta
        if (!automatica && replanificacionProgramadaPara != null) { this.cancelarProgramacion(); return; }
        // Modo periódico (sin "al registrar pedidos/eventos"): siempre hay una programada para dentro de N minutos
        if (automatica && !replanificaPorRegistro(parametros) && replanificacionProgramadaPara == null && !cargandoOperacion) {
            synchronized (lockProgramacion) {
                if (replanificacionProgramadaPara == null) replanificacionProgramadaPara = LocalDateTime.now().plusMinutes(Math.max(1, parametros.getMinutosEsperaReplanificacion()));
            }
            this.publicarProgramacion();
            return;
        }
        LocalDateTime programada = replanificacionProgramadaPara;
        if (programada == null || LocalDateTime.now().isBefore(programada)) return;
        if ((operationContext.task != null && operationContext.running) || purgando) return;
        try {
            ReplanificationRequest request = new ReplanificationRequest();
            request.setFechaHoraActual(G4DUtility.Convertor.toSqlString(LocalDateTime.now()));
            request.setAlmacenarParametrizacion(false);
            this.replanificarOperacion(request);
            System.out.println("[>] REPLANIFICACIÓN AUTOMÁTICA LANZADA!");
        } catch (G4DException e) {
            System.out.printf("[*] REPLANIFICACIÓN AUTOMÁTICA POSTERGADA: %s%n", e.getMessage());
        }
    }

    @Async("operationExecutor")
    public CompletableFuture<Void> replanificar(ReplanificationRequest request) {
        CompletableFuture<Void> future = new CompletableFuture<>();
        String solutionDestination = "/topic/operation", statusDestination = "/topic/operation-status";
        try {
            System.out.println(">> Actualizando operacion..");
            TipoEscenario escenario = TipoEscenario.OPERACION;
            ParametrosDTO parametros = request.getParametros();
            if(parametros == null) {
                // La operación usa los parámetros por defecto guardados por el administrador
                ParametrosEntity parametrosEntity = parametrosService.findById(1);
                if(parametrosEntity == null) throw new G4DException("No hay parámetros registrados para la operación.");
                parametros = parametrosMapper.toDTO(parametrosEntity);
            }
            long desfaseTemporal = 1440L*(Math.max(parametros.getMaxDiasEntregaIntracontinental(), parametros.getMaxDiasEntregaIntercontinental()));
            LocalDateTime fechaHoraActual = G4DUtility.Convertor.toAdmissible(request.getFechaHoraActual(), (LocalDateTime) null);
            if(fechaHoraActual == null) fechaHoraActual = LocalDateTime.now();
            LocalDateTime inicioPlanificacion = fechaHoraActual.minusMinutes(desfaseTemporal);
            long segundosDeUmbral = this.segundosDeUmbral();
            LocalDateTime umbralDeReplanificacion = fechaHoraActual.plusSeconds(segundosDeUmbral); // Predicción por tiempo maximo de replanificacion
            LocalDateTime instanteDeProcesamiento = fechaHoraActual.plusSeconds(segundosDeUmbral / 2); // Predicción por tiempo maximo de carga
            SolucionDTO solucion = planificar(operationContext, parametros, escenario, inicioPlanificacion, fechaHoraActual, umbralDeReplanificacion, instanteDeProcesamiento);
            // Todos (trabajadores y cada cliente con su parte) reciben la nueva versión
            this.publicarSolucionDeOperacion(solucion);
            System.out.println("[>] OPERACION ACTUALIZADA!");
            if(!solucion.getPedidosNoAtendidos().isEmpty()) {
                // En operación no se detiene nada: solo se avisa (el front muestra los pedidos no atendidos)
                System.out.printf("[*] COLAPSO LOGÍSTICO EN OPERACIÓN! ('%d' pedidos no atendidos)%n", solucion.getPedidosNoAtendidos().size());
                communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO, EstadoFinalizacion.COLAPSO));
            } else communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO, EstadoFinalizacion.EXITOSO));
            future.complete(null);
        } catch (Exception e) {
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO,  EstadoFinalizacion.ERRONEO));
            future.completeExceptionally(e);
        } finally {
            limpiarPools(operationContext.id);
        }
        return future;
    }

    public GenericResponse iniciarExportacion(ExportationRequest request) {
        String codUsuario = codigoDeSesion();
        int maxExportaciones = limite(ParametrosEntity::getMaxExportacionesUsuario, 5);
        long enCurso = (codUsuario == null) ? 0 : exportationContexts.values().stream().filter(c -> codUsuario.equals(c.codUsuario)).count();
        if (enCurso >= maxExportaciones) {
            throw new G4DException(String.format("Ya tienes %d reportes generándose. Espera a que termine uno.", maxExportaciones));
        }
        GenericResponse response  = new GenericResponse(true, "Exportación iniciada!");
        String idTransaccion = response.getToken().substring(4);
        G4DContext context = new G4DContext(idTransaccion);
        context.codUsuario = codUsuario;
        exportationContexts.put(idTransaccion, context);
        context.task = self.getObject().exportar(idTransaccion, request)
                .whenComplete((r, ex) -> {
                    context.running = false;
                    context.task = null;
                    exportationContexts.remove(idTransaccion);
                })
                .exceptionally(ex -> {
                    asyncExceptionHandler.handleException("Exportation-" + idTransaccion, ex);
                    return null;
                });
        communicationService.enviar(String.format("/topic/exportation-status-%s", idTransaccion), EstadoEjecucion.INICIADO);
        return response;
    }

    @Async("exportationExecutor")
    public CompletableFuture<Void> exportar(String idTransaccion, ExportationRequest request) {
        CompletableFuture<Void> future = new CompletableFuture<>();
        G4DContext context = exportationContexts.get(idTransaccion);
        String linkDestination = String.format("/topic/exportation-%s", context.id), statusDestination = String.format("/topic/exportation-status-%s", context.id);
        try {
            System.out.println(">> Exportando solución..");
            String prefijo = G4DUtility.Convertor.toAdmissible(request.getPrefijo());
            String idTransaccionDeContextoDeSolucion = G4DUtility.Convertor.toAdmissible(request.getIdTransaccion(), G4DUtility.Generator.getUniqueString("TOK").substring(4));
            G4DContext enCurso = simulationContexts.get(idTransaccionDeContextoDeSolucion);
            ResultadoSimulacion terminada = resultadosSimulacion.get(idTransaccionDeContextoDeSolucion);
            G4DContext contextoDeSolucion = (enCurso != null) ? enCurso : (terminada != null && terminada.contexto != null) ? terminada.contexto : operationContext;
            context.solution = contextoDeSolucion.solution;
            String nombreDelArchivo = String.format("%s__%s.txt", prefijo, idTransaccionDeContextoDeSolucion);
            String nombreDelPdf = String.format("%s__%s.pdf", prefijo, idTransaccionDeContextoDeSolucion);
            String rutaDeLdirectorio = "exports" + File.separator;
            Files.createDirectories(Paths.get("exports"));
            // Simulación ya terminada y su reporte ya existe (mismo nombre por id): se reutiliza, no se regenera
            boolean simulacionTerminada = enCurso == null && terminada != null;
            if (simulacionTerminada && Files.exists(Paths.get(rutaDeLdirectorio, nombreDelArchivo)) && Files.exists(Paths.get(rutaDeLdirectorio, nombreDelPdf))) {
                ExportationPayload existente = new ExportationPayload(nombreDelArchivo, rutaDeLdirectorio, nombreDelPdf);
                terminada.reporte = existente;
                System.out.printf("[+] REPORTE REUTILIZADO! ('%s')%n", nombreDelArchivo);
                communicationService.enviar(linkDestination, existente);
                communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO,  EstadoFinalizacion.EXITOSO));
                future.complete(null);
                return future;
            }
            contextService.exportSolutionAsTxt(context.solution, Paths.get(rutaDeLdirectorio, nombreDelArchivo).toString(), contextoDeSolucion.archivoParcial, contextoDeSolucion.cantidadDesalojada);
            boolean esSimulacion = contextoDeSolucion != operationContext;
            Integer huso = (request.getHusoHorario() != null) ? request.getHusoHorario() : contextoDeSolucion.husoHorario;
            contextService.exportSolutionAsPdf(context.solution, Paths.get(rutaDeLdirectorio, nombreDelPdf).toString(), contextoDeSolucion.archivoParcial,
                    esSimulacion ? "Reporte de simulación" : "Reporte de operación", idTransaccionDeContextoDeSolucion, huso);
            // Los parciales de una simulación se conservan (el reporte se puede volver a pedir); se borran al
            // finalizarla (olvidarSimulacion) o al día siguiente
            System.out.printf("[+] SOLUCION EXPORTADA! ('%s' y '%s')%n", nombreDelArchivo, nombreDelPdf);
            ExportationPayload payload = new ExportationPayload(nombreDelArchivo, rutaDeLdirectorio, nombreDelPdf);
            ResultadoSimulacion resultado = resultadosSimulacion.get(idTransaccionDeContextoDeSolucion);
            if (resultado != null) resultado.reporte = payload;
            communicationService.enviar(linkDestination, payload);
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO,  EstadoFinalizacion.EXITOSO));
            future.complete(null);
        } catch (Exception e) {
            communicationService.enviar(statusDestination, new StatusPayload(EstadoEjecucion.DETENIDO,  EstadoFinalizacion.ERRONEO));
            future.completeExceptionally(e);
        }
        return future;
    }

    private SolucionDTO planificar(G4DContext context, ParametrosDTO parametros, TipoEscenario tipoEscenario, LocalDateTime inicioDePlanificacion, LocalDateTime finDePlanificacion, LocalDateTime umbralDeReplanificacion, LocalDateTime instanteDeProcesamiento) {
        boolean esSimulacion = tipoEscenario.equals(TipoEscenario.SIMULACION);
        if(parametros.getCodOrigenes() != null && parametros.getCodOrigenes().isEmpty()) {
            throw new G4DException("No hay sedes registradas: el administrador debe marcar al menos una sede.");
        }
        context.problematic = contextService.getUpdatedProblematic(context.id, context.problematic, esSimulacion, parametros, inicioDePlanificacion, finDePlanificacion, umbralDeReplanificacion, instanteDeProcesamiento, tipoEscenario, context.finDeSimulacion);
        if(esSimulacion) {
            System.out.printf("[*] SIMULANDO BLOQUE TEMPORAL! ['%s' - '%s']%n", G4DUtility.Convertor.toDisplayString(inicioDePlanificacion), G4DUtility.Convertor.toDisplayString(finDePlanificacion));
        } else System.out.printf("[*] OPERANDO BLOQUE TEMPORAL! ['%s' - '%s']%n", G4DUtility.Convertor.toDisplayString(inicioDePlanificacion), G4DUtility.Convertor.toDisplayString(finDePlanificacion));
        GVNS gvns = new GVNS();
        parametrosMapper.toAlgorithm(gvns, parametros);
        gvns.planificar(context.problematic);
        Solucion solucion = gvns.solucion;
        if(solucion != null) {
            context.solution = solucion;
        } else return null;
        System.out.printf("[*] BLOQUE TEMPORAL PLANIFICADO! ['%s' - '%s']%n", G4DUtility.Convertor.toDisplayString(inicioDePlanificacion), G4DUtility.Convertor.toDisplayString(finDePlanificacion));
        if(!esSimulacion) {
            contextService.importSolution(context.id, solucion, context.problematic);
        }
        return devolverSolucion(solucion, tipoEscenario.toString().toUpperCase());
    }

    private SolucionDTO devolverSolucion(Solucion solucion, String tipoEscenario) {
        System.out.println(">> Encapsulando solución..");
        SolucionDTO solucionDTO = new SolucionDTO();
        solucionDTO.setRatioPromedioDeUtilizacionTemporal(solucion.getRatioPromedioDeUtilizacionTemporal());
        solucionDTO.setRatioPromedioDeDesviacionEspacial(solucion.getRatioPromedioDeDesviacionEspacial());
        solucionDTO.setRatioPromedioDeDisposicionOperacional(solucion.getRatioPromedioDeDisposicionOperacional());
        List<PedidoDTO> pedidosAtendidos = new ArrayList<>();
        solucion.getPedidosAtendidos().forEach(p -> pedidosAtendidos.add(pedidoMapper.toDTO(p, tipoEscenario)));
        solucionDTO.setPedidosAtendidos(pedidosAtendidos);
        List<AeropuertoDTO> aeropuertosTransitados = new ArrayList<>();
        solucion.getAeropuertosTransitados().forEach(a ->  aeropuertosTransitados.add(aeropuertoMapper.toDTO(a)));
        solucionDTO.setAeropuertosTransitados(aeropuertosTransitados);
        List<VueloDTO> vuelosEnTransito = new ArrayList<>();
        solucion.getVuelosEnTransito().forEach(v -> vuelosEnTransito.add(vueloMapper.toDTO(v)));
        solucionDTO.setVuelosEnTransito(vuelosEnTransito);
        List<RutaDTO> rutasEnOperacion = new ArrayList<>();
        solucion.getRutasEnOperacion().forEach(r -> rutasEnOperacion.add(rutaMapper.toDTO(r)));
        solucionDTO.setRutasEnOperacion(rutasEnOperacion);
        List<PedidoNoAtendidoDTO> pedidosNoAtendidos = new ArrayList<>();
        solucion.getPedidosNoAtendidos().forEach((p, motivo) -> {
            PedidoNoAtendidoDTO dto = new PedidoNoAtendidoDTO();
            dto.setCodigo(p.getCodigo());
            dto.setCodCliente(p.getCliente() != null ? p.getCliente().getCodigo() : null);
            dto.setCodDestino(p.getDestino().getCodigo());
            dto.setCantidadSolicitada(p.getCantidadSolicitada());
            dto.setFechaHoraGeneracion(G4DUtility.Convertor.toDisplayString(p.getFechaHoraGeneracion()));
            dto.setMotivo(motivo);
            pedidosNoAtendidos.add(dto);
        });
        solucionDTO.setPedidosNoAtendidos(pedidosNoAtendidos);
        System.out.println("[~] SOLUCIÓN ENCAPSULADA!");
        return solucionDTO;
    }

    private void limpiarPools(String idTransaccion) {
        aeropuertoAdapter.clearPools(idTransaccion);
        loteAdapter.clearPools(idTransaccion);
        pedidoAdapter.clearPools(idTransaccion);
        planAdapter.clearPools(idTransaccion);
        registroAdapter.clearPools(idTransaccion);
        rutaAdapter.clearPools(idTransaccion);
        segmentacionAdapter.clearPools(idTransaccion);
        usuarioAdapter.clearPools(idTransaccion);
        vueloAdapter.clearPools(idTransaccion);
    }
}
