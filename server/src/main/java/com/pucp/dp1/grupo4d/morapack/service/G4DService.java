/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       G4DService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.util.Espacio;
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
    // Tope global de simulaciones según la RAM (ver PresupuestoDeMemoria)
    private final PresupuestoDeMemoria presupuestoDeMemoria;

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
        public final List<ResumenPlanDTO> historial = Collections.synchronizedList(new ArrayList<>());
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
    private final EventoAeropuertoService eventoAeropuertoService;
    private final ResumenPlanService resumenPlanService;
    private final ObjectProvider<ProcesosService> procesosService;
    // ---------- Operación: una por espacio (la real y la de cada demo) ----------
    // Su solución vive en RAM y se pierde si el server se reinicia (Render free lo duerme). Se reconstruye desde la BD
    // (el plan vigente ya está guardado) sin correr el algoritmo.
    private static class Operacion extends G4DContext {
        final String espacio;
        // SIN_CARGAR -> CARGANDO -> LISTA | SIN_DATOS | ERROR
        volatile String estado = "SIN_CARGAR";
        volatile boolean cargando = false;
        volatile long version = 0L;
        volatile long ultimoIntentoDeCarga = 0L;
        volatile boolean ocupada = false;                       // un proceso de bajas está modificando sus datos
        volatile LocalDateTime programadaPara = null;           // replanificación automática (null = ninguna)
        volatile boolean pendientesRevisados = false;           // al cargarla ya se vio si quedaron pedidos sin ruta
        volatile long ultimoUsoMs = System.currentTimeMillis();

        Operacion(String espacio) {
            super("OPERATION-" + espacio);
            this.espacio = espacio;
            this.running = false;
        }
    }

    private final Map<String, Operacion> operaciones = new ConcurrentHashMap<>();
    // Quien planifica o carga datos toma el candado de lectura; el borrado por lotes, el de escritura: así nunca borra una
    // fila que el algoritmo tiene en uso y, si hay algo corriendo, simplemente lo deja para después
    private final java.util.concurrent.locks.ReentrantReadWriteLock candadoDeDatos = new java.util.concurrent.locks.ReentrantReadWriteLock();

    private Operacion operacion(String espacio) {
        Operacion op = operaciones.computeIfAbsent(espacio, Operacion::new);
        op.ultimoUsoMs = System.currentTimeMillis();
        return op;
    }

    private final Map<String, G4DContext> simulationContexts = new ConcurrentHashMap<>();
    private final Map<String, G4DContext> importationContexts = new ConcurrentHashMap<>();
    private final Map<String, G4DContext> exportationContexts = new ConcurrentHashMap<>();
    // Simulaciones terminadas: estado final, reporte y última solución (para quien vuelve a su pestaña después)
    private final Map<String, ResultadoSimulacion> resultadosSimulacion = new ConcurrentHashMap<>();
    // Simulaciones que el usuario quitó de su panel (aunque terminen después, ya no se le devuelven en task-list)
    private final Map<String, LocalDateTime> simulacionesOlvidadas = new ConcurrentHashMap<>();

    // Límites por usuario: vienen de PARAMETROS (el límite global son los hilos de AsyncConfig)
    // Tareas simultáneas por cuenta. Las cuentas demo tienen 1 de cada una, fijo.
    private static final int LIMITE_DEMO = 1;

    private int limite(java.util.function.Function<ParametrosEntity, Integer> campo, int porDefecto) {
        if (SesionActual.esDemo()) return LIMITE_DEMO;
        try {
            ParametrosEntity p = parametrosService.vigentes();
            Integer v = (p != null) ? campo.apply(p) : null;
            return (v != null) ? v : porDefecto;
        } catch (RuntimeException e) {
            return porDefecto;
        }
    }
    @Value("${morapack.seed.enabled:false}")
    private boolean modoSeed = false;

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

    // Dueño de las tareas de la sesión: el usuario o, en demo, el visitante (ver Espacio.duenio)
    private static String codigoDeSesion() {
        return SesionActual.obtener().map(UsuarioPrincipal::duenio).orElse(null);
    }

    // Solo el dueño (o un administrador) puede ver o detener una tarea. Sin petición HTTP (tareas internas) no se valida.
    private static void validarDuenio(String codUsuario) {
        UsuarioPrincipal principal = SesionActual.obtener().orElse(null);
        if (principal == null || codUsuario == null || (principal.rol() == TipoUsuario.ADMINISTRADOR && !principal.esDemo())) return;
        if (!codUsuario.equals(principal.duenio())) {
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

    // ¿Hay algo corriendo en una demo? (mientras lo haya no se borra)
    public boolean tieneProcesosEnEspacio(String espacio) {
        String sufijo = "@" + espacio;
        Operacion op = operaciones.get(espacio);
        return (op != null && (op.task != null || op.ocupada))
            || java.util.stream.Stream.of(importationContexts, simulationContexts, exportationContexts).flatMap(m -> m.values().stream())
                   .anyMatch(c -> c.codUsuario != null && c.codUsuario.endsWith(sufijo));
    }

    // La demo se borró: se suelta todo lo suyo de la RAM
    public void olvidarEspacio(String espacio) {
        String sufijo = "@" + espacio;
        operaciones.remove(espacio);
        resultadosSimulacion.entrySet().removeIf(e -> {
            boolean suya = e.getValue().codUsuario != null && e.getValue().codUsuario.endsWith(sufijo);
            if (suya) borrarParciales(e.getValue().contexto);
            return suya;
        });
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
        respuesta.put("maxImportaciones", limite(ParametrosEntity::getMaxImportacionesUsuario, 3));
        respuesta.put("maxSimulaciones", limite(ParametrosEntity::getMaxSimulacionesUsuario, 3));
        respuesta.put("maxExportaciones", limite(ParametrosEntity::getMaxExportacionesUsuario, 3));
        return respuesta;
    }

    public G4DService(AeropuertoService aeropuertoService, AeropuertoAdapter aeropuertoAdapter, AeropuertoMapper aeropuertoMapper,
                      LoteAdapter loteAdapter, ParametrosService parametrosService, ParametrosMapper parametrosMapper,
                      PedidoService pedidoService, PedidoAdapter pedidoAdapter, PedidoMapper pedidoMapper, PlanService planService, PlanAdapter planAdapter,
                      RegistroAdapter registroAdapter, RutaAdapter rutaAdapter, RutaMapper rutaMapper,
                      SegmentacionAdapter segmentacionAdapter, PaisService paisService, EventoService eventoService, UsuarioAdapter usuarioAdapter,
                      VueloAdapter vueloAdapter, VueloMapper vueloMapper, ObjectProvider<G4DService> self,
                      CommunicationService communicationService, ContextService contextService, ObjectMapper objectMapper, G4DExceptionHandlerAsync asyncExceptionHandler, PurgaService purgaService,
                      ImportationService importationService, EventoAeropuertoService eventoAeropuertoService, ResumenPlanService resumenPlanService, ObjectProvider<ProcesosService> procesosService,
                      PresupuestoDeMemoria presupuestoDeMemoria) {
        this.presupuestoDeMemoria = presupuestoDeMemoria;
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
        this.eventoAeropuertoService = eventoAeropuertoService;
        this.resumenPlanService = resumenPlanService;
        this.procesosService = procesosService;
    }

    private static final Set<String> TIPOS_DE_DEMO = Set.of("PEDIDO", "PEDIDOS", "EVENTO", "EVENTOS");
    private static final long MAX_ARCHIVO_DEMO = 1024L * 1024L;

    // Datos maestros que solo el administrador puede modificar
    private void validarPermisoDeImportacion(String tipo) {
        String t = (tipo != null) ? tipo.toUpperCase() : "";
        boolean soloAdmin = switch (t) {
            case "PARAMETROS", "PAIS", "AEROPUERTO", "AEROPUERTOS" -> true;
            default -> false;
        };
        if (soloAdmin && !SesionActual.esAdministrador()) {
            throw new G4DException("Solo un administrador puede modificar estos datos.");
        }
        // El administrador solo importa lo suyo (aeropuertos); planes, pedidos y eventos de vuelo son del trabajador
        if (!soloAdmin && SesionActual.esAdministrador()) {
            throw new G4DException("Estos datos los registra un trabajador.");
        }
        // Una demo solo guarda pedidos y eventos (en su espacio); el administrador demo, nada
        if (SesionActual.esDemo() && (SesionActual.esAdministrador() || !TIPOS_DE_DEMO.contains(t))) {
            throw new G4DException("Esta es una cuenta demo: aquí no se puede modificar esta información.");
        }
        procesosService.getObject().validarCuentaActiva();
    }

    public GenericResponse iniciarImportacion(ImportRequest request) throws JsonProcessingException {
        validarPermisoDeImportacion(request.getTipoDto());
        GenericResponse response = new GenericResponse(true, "Importación iniciada!");
        String idTransaccion = response.getToken().substring(4);
        G4DContext context = new G4DContext(idTransaccion);
        context.codUsuario = codigoDeSesion();
        importationContexts.put(idTransaccion, context);
        context.task = self.getObject().importar(idTransaccion, request, SesionActual.espacio())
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
    public CompletableFuture<Void> importar(String idTransaccion, ImportRequest request, String espacio) throws JsonProcessingException {
        try {
            JsonNode dto = request.getDto();
            switch (request.getTipoDto().toUpperCase()) {
                case "AEROPUERTO" -> aeropuertoService.importar(idTransaccion, objectMapper.treeToValue(dto, AeropuertoDTO.class));
                case "PLAN" -> planService.importar(idTransaccion, objectMapper.treeToValue(dto, PlanDTO.class));
                case "PEDIDO" -> {
                    var pedido = pedidoService.importar(idTransaccion, objectMapper.treeToValue(dto, PedidoDTO.class), espacio);
                    if (pedido != null && pedido.getTipoEscenario() == TipoEscenario.OPERACION) this.programarReplanificacion(false, espacio);
                }
                case "PARAMETROS" -> {
                    parametrosService.importar(idTransaccion, objectMapper.treeToValue(dto, ParametrosDTO.class));
                    parametrosService.invalidar();
                }
                case "PAIS" -> paisService.importar(idTransaccion, objectMapper.treeToValue(dto, PaisDTO.class));
                case "EVENTO" -> {
                    EventoDTO eventoDTO = objectMapper.treeToValue(dto, EventoDTO.class);
                    eventoService.importar(idTransaccion, eventoDTO, espacio);
                    if (G4DUtility.Convertor.toAdmissible(eventoDTO.getTipoEscenario(), TipoEscenario.class) == TipoEscenario.OPERACION) this.programarReplanificacion(true, espacio);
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
        int maxImportaciones = limite(ParametrosEntity::getMaxImportacionesUsuario, 3);
        if (contarImportacionesDe(codUsuario) >= maxImportaciones) {
            throw new G4DException(String.format("Ya tienes %d importaciones en curso. Espera a que termine una para subir otro archivo.", maxImportaciones));
        }
        if (SesionActual.esDemo() && file.getSize() > MAX_ARCHIVO_DEMO) throw new G4DException("En la demo los archivos pueden pesar hasta 1 MB.");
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
        context.task = self.getObject().importar(idTransaccion, archivo, request, SesionActual.espacio())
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
    public CompletableFuture<Void> importar(String idTransaccion, Path archivo, ImportFileRequest request, String espacio) {
        try {
            // Los usuarios ya no se importan por archivo: se crean uno a uno (registro o administrador)
            boolean esOperacion = G4DUtility.Convertor.toAdmissible(request.getTipoEscenario(), TipoEscenario.class) == TipoEscenario.OPERACION;
            switch (request.getTipoArchivo().toUpperCase()) {
                case "AEROPUERTOS" -> {
                    aeropuertoService.importar(idTransaccion, archivo, request.debeOmitirErrores());
                    parametrosService.invalidar(); // el archivo puede traer sedes
                }
                case "PLANES" -> planService.importar(idTransaccion, archivo, request.debeOmitirErrores());
                case "PEDIDOS" -> {
                    int importados = pedidoService.importar(idTransaccion, archivo, request, espacio);
                    if (esOperacion && importados > 0) this.programarReplanificacion(false, espacio);
                }
                case "EVENTOS" -> {
                    eventoService.importar(idTransaccion, archivo, request, espacio);
                    if (esOperacion) this.programarReplanificacion(true, espacio);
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
        procesosService.getObject().validarCuentaActiva();
        String codUsuario = codigoDeSesion();
        int maxSimulaciones = limite(ParametrosEntity::getMaxSimulacionesUsuario, 3);
        if (contarSimulacionesDe(codUsuario) >= maxSimulaciones) {
            throw new G4DException(String.format("Ya tienes %d simulaciones en curso.", maxSimulaciones));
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
        context.task = self.getObject().simular(idTransaccion, request, SesionActual.espacio())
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
    public CompletableFuture<Boolean> simular(String idTransaccion, SimulationRequest request, String espacio) {
        CompletableFuture<Boolean> future = new CompletableFuture<>();
        G4DContext context = simulationContexts.get(idTransaccion);
        String solutionDestination = String.format("/topic/simulation-%s", context.id), statusDestination = String.format("/topic/simulation-status-%s", context.id);
        boolean conMemoria = false;
        try {
            // Tope por RAM: si ya no cabe otra simulación, espera aquí (sigue "en cola") hasta que termine una
            conMemoria = presupuestoDeMemoria.reservarSimulacion(() -> context.running);
            if (!conMemoria) throw new InterruptedException("Detenida mientras esperaba memoria");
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
                SolucionDTO solucion = planificar(context, espacio, parametros, TipoEscenario.SIMULACION, inicioDePlanificacion, finDePlanificacion, umbralDeReplanificacion, null);
                // Evolución de las medidas bloque a bloque (Dashboard de Estado)
                // (al final solo se vacía la ventana de plazos: esos bloques ya no son planes nuevos)
                ResumenPlanDTO resumen = resumenDe(solucion, finDePlanificacion);
                if (context.historial.isEmpty() || !context.historial.get(context.historial.size() - 1).getFechaHora().equals(resumen.getFechaHora())) context.historial.add(resumen);
                solucion.setHistorial(new ArrayList<>(context.historial));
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
            if (conMemoria) presupuestoDeMemoria.liberarSimulacion();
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

    // ---------- Operación ----------
    // Última solución de la operación del espacio. Si no hay (el server se reinició) se reconstruye desde la BD en segundo
    // plano y se responde CARGANDO: la solución llega luego por su tópico a todos los que la estén viendo.
    public SolutionPayload obtenerOperacionActual() {
        Operacion op = this.operacion(SesionActual.espacio());
        SolucionDTO solucion = op.solutionDTO;
        if (solucion == null) this.asegurarOperacionCargada(op);
        return new SolutionPayload(solucion, estadoVisible(op), op.version, replanificando(op));
    }

    // La operación vista por un cliente: solo sus pedidos, vuelos y paquetes
    public SolutionPayload obtenerOperacionDeCliente(String codCliente) {
        Operacion op = this.operacion(SesionActual.espacio());
        SolucionDTO solucion = op.solutionDTO;
        if (solucion == null) this.asegurarOperacionCargada(op);
        SolucionDTO filtrada = (solucion != null) ? FiltroSolucionCliente.filtrar(solucion, codCliente) : null;
        return new SolutionPayload(filtrada, estadoVisible(op), op.version, replanificando(op));
    }

    private static String estadoVisible(Operacion op) {
        if (op.solutionDTO != null) return "LISTA";
        if (op.cargando || "SIN_CARGAR".equals(op.estado)) return "CARGANDO";
        return op.estado;
    }

    private static boolean replanificando(Operacion op) {
        return op.task != null && op.running && !op.cargando;
    }

    // ¿El algoritmo está corriendo en ese espacio? (cancelar o anular entonces espera a que termine)
    public boolean estaReplanificando(String espacio) {
        Operacion op = operaciones.get(espacio);
        return op != null && op.task != null;
    }

    // Ejecuta cambios sobre los datos de un espacio solo si nada los está usando, y mientras tanto no deja replanificar.
    // Devuelve false si estaba ocupado (quien llama lo intenta en el siguiente ciclo).
    public boolean ejecutarSiLibre(String espacio, Runnable cambios) {
        Operacion op = operaciones.computeIfAbsent(espacio, Operacion::new);
        synchronized (op) {
            if (op.task != null || op.ocupada) return false;
            op.ocupada = true;
        }
        try {
            cambios.run();
            return true;
        } finally {
            op.ocupada = false;
        }
    }

    // Al arrancar el server se reconstruye la operación real (si la BD aún despierta y falla, se reintenta con la
    // primera petición que la necesite). Las demos se cargan cuando alguien las abre.
    @EventListener(ApplicationReadyEvent.class)
    public void alIniciarServer() {
        if (modoSeed) return;
        try {
            this.asegurarOperacionCargada(this.operacion(Espacio.REAL));
        } catch (Exception e) {
            System.out.printf("[*] CARGA INICIAL DE OPERACIÓN OMITIDA: %s%n", e.getMessage());
        }
    }

    // Lanza la reconstrucción una sola vez aunque la pidan varios usuarios a la vez (candado en la operación)
    private void asegurarOperacionCargada(Operacion op) {
        synchronized (op) {
            if (op.solutionDTO != null || op.task != null || op.ocupada) return;
            boolean fallo = "SIN_DATOS".equals(op.estado) || "ERROR".equals(op.estado);
            if (fallo && System.currentTimeMillis() - op.ultimoIntentoDeCarga < ESPERA_REINTENTO_CARGA_MS) return;
            op.ultimoIntentoDeCarga = System.currentTimeMillis();
            op.estado = "CARGANDO";
            op.cargando = true;
            op.running = true;
            try {
                CompletableFuture<Void> carga = self.getObject().reconstruirOperacion(op.espacio)
                        .whenComplete((r, ex) -> {
                            synchronized (op) {
                                op.running = false;
                                op.problematic = null;
                                op.task = null;
                                op.cargando = false;
                            }
                            this.publicarCarga(op);
                            this.publicarProgramacion(op);
                        })
                        .exceptionally(ex -> {
                            asyncExceptionHandler.handleException("Operation-Load", ex);
                            return null;
                        });
                // Si ya terminó (los callbacks corrieron en este hilo y limpiaron el estado) no se deja colgada
                if (!carga.isDone()) op.task = carga;
            } catch (RuntimeException e) {
                // Executor lleno o caído: se deja para el siguiente intento
                op.running = false;
                op.task = null;
                op.cargando = false;
                op.estado = "ERROR";
                throw e;
            }
        }
        this.publicarCarga(op);
    }

    // { estado, version }: para que los trabajadores que esperan sepan si terminó sin datos o con error
    private void publicarCarga(Operacion op) {
        Map<String, Object> payload = new java.util.HashMap<>();
        payload.put("estado", estadoVisible(op));
        payload.put("version", op.version);
        communicationService.enviar(Espacio.topico(op.espacio, "/topic/operation-load"), payload);
    }

    // Publica la solución vigente a todos los del espacio (trabajadores y cada cliente con su parte) con una versión nueva
    private void publicarSolucionDeOperacion(Operacion op, SolucionDTO solucion) {
        this.completarParaDashboard(op.espacio, solucion);
        long version;
        synchronized (op) {
            op.solutionDTO = solucion;
            op.estado = "LISTA";
            version = ++op.version;
        }
        // A los trabajadores solo se les avisa que hay un plan nuevo: cada uno lo pide cuando está en la pantalla Operación
        communicationService.enviar(Espacio.topico(op.espacio, "/topic/operation"), new SolutionPayload(null, "LISTA", version, false));
        for (String codCliente : FiltroSolucionCliente.clientesDe(solucion)) {
            communicationService.enviar(Espacio.topico(op.espacio, String.format("/topic/cliente/%s/operacion", codCliente)),
                    new SolutionPayload(FiltroSolucionCliente.filtrar(solucion, codCliente), "LISTA", version, false));
        }
    }

    // Historial de planes y pedidos cancelados o vencidos de los últimos días (Dashboard de Estado)
    private void completarParaDashboard(String espacio, SolucionDTO solucion) {
        try {
            solucion.setHistorial(resumenPlanService.ultimos(espacio));
            List<PedidoNoAtendidoDTO> cancelados = new ArrayList<>();
            pedidoService.canceladosDesde(espacio, LocalDateTime.now().minusDays(3)).forEach(p -> {
                PedidoNoAtendidoDTO dto = new PedidoNoAtendidoDTO();
                dto.setCodigo(p.getCodigo());
                dto.setCodCliente(p.getCodCliente());
                dto.setCodDestino(p.getDestino().getCodigo());
                dto.setCantidadSolicitada(p.getCantidadSolicitada());
                dto.setFechaHoraGeneracion(G4DUtility.Convertor.toDisplayString(p.getFechaHoraGeneracion()));
                dto.setMotivo(p.getEstado() == com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoPedido.CANCELADO ? "CANCELADO" : "COLAPSO");
                cancelados.add(dto);
            });
            solucion.setPedidosCancelados(cancelados);
        } catch (RuntimeException e) {
            System.out.printf("[*] DATOS DEL DASHBOARD INCOMPLETOS: %s%n", e.getMessage());
        }
    }

    private static ResumenPlanDTO resumenDe(SolucionDTO solucion, LocalDateTime instante) {
        ResumenPlanDTO r = new ResumenPlanDTO();
        r.setFechaHora(G4DUtility.Convertor.toDisplayString(instante));
        r.setUtilizacionTemporal(solucion.getRatioPromedioDeUtilizacionTemporal());
        r.setDesviacionEspacial(solucion.getRatioPromedioDeDesviacionEspacial());
        r.setDisposicionOperacional(solucion.getRatioPromedioDeDisposicionOperacional());
        r.setPedidosAtendidos(solucion.getPedidosAtendidos().size());
        r.setPedidosNoAtendidos(solucion.getPedidosNoAtendidos().size());
        return r;
    }

    // Reconstruye la solución vigente con lo que ya está guardado (pedidos, segmentaciones, lotes, rutas y vuelos).
    // No corre el algoritmo: el plan es exactamente el de la última replanificación.
    @Async("operationExecutor")
    public CompletableFuture<Void> reconstruirOperacion(String espacio) {
        CompletableFuture<Void> future = new CompletableFuture<>();
        Operacion op = this.operacion(espacio);
        candadoDeDatos.readLock().lock();
        try {
            System.out.printf(">> Cargando operación vigente desde la BD.. ('%s')%n", espacio);
            ParametrosDTO parametros = this.parametrosDeOperacion(espacio);
            this.entregarEnSedes(espacio, parametros.getCodOrigenes());
            LocalDateTime ahora = LocalDateTime.now();
            long desfaseTemporal = 1440L * Math.max(parametros.getMaxDiasEntregaIntracontinental(), parametros.getMaxDiasEntregaIntercontinental());
            long segundosDeUmbral = this.segundosDeUmbral();
            Problematica problematica = contextService.getUpdatedProblematic(op.id, espacio, null, false, parametros,
                    ahora.minusMinutes(desfaseTemporal), ahora, ahora.plusSeconds(segundosDeUmbral), ahora.plusSeconds(segundosDeUmbral / 2), TipoEscenario.OPERACION, null);
            // Atendidos cuyo detalle ya purgó la limpieza: no hay plan que reconstruir para ellos
            problematica.pedidos.removeIf(p -> Boolean.TRUE.equals(p.getFueAtendido()) && p.obtenerSegementacionVigente() == null);
            op.problematic = problematica;
            if (problematica.pedidos.stream().noneMatch(Pedido::getFueAtendido)) {
                op.estado = "SIN_DATOS";
                System.out.println("[~] NO HAY PLAN VIGENTE EN LA BD (replanifica para generar uno).");
            } else {
                Solucion vigente = this.armarSolucionVigente(problematica, parametros);
                op.solution = vigente; // la usa el reporte de la operación
                this.publicarSolucionDeOperacion(op, devolverSolucion(vigente, "OPERACION"));
                System.out.println("[>] OPERACION CARGADA DESDE LA BD!");
            }
            this.retomarPendientes(op, problematica, ahora);
            future.complete(null);
        } catch (Exception e) {
            op.estado = "ERROR";
            System.out.printf("[X] NO SE PUDO CARGAR LA OPERACIÓN: %s%n", e.getMessage());
            future.completeExceptionally(e);
        } finally {
            candadoDeDatos.readLock().unlock();
            limpiarPools(op.id);
        }
        return future;
    }

    // La replanificación programada vive en la RAM: si el server se reinició antes de correrla, los pedidos quedarían sin
    // ruta hasta que se registre otro. Se lanza una sola vez por arranque y solo si la automática está activada.
    private void retomarPendientes(Operacion op, Problematica problematica, LocalDateTime ahora) {
        if (op.pendientesRevisados) return;
        op.pendientesRevisados = true;
        ParametrosEntity parametros = parametrosService.vigentes();
        if (parametros == null || !Boolean.TRUE.equals(parametros.getReplanificacionAutomatica())) return;
        long pendientes = problematica.pedidos.stream()
                .filter(p -> !Boolean.TRUE.equals(p.getFueAtendido()) && (p.getFechaHoraExpiracion() == null || p.getFechaHoraExpiracion().isAfter(ahora))).count();
        if (pendientes == 0) return;
        synchronized (op) {
            if (op.programadaPara == null) op.programadaPara = LocalDateTime.now(); // la toma el vigilante al terminar la carga
        }
        System.out.printf("[*] PEDIDOS SIN RUTA ENCONTRADOS AL CARGAR: SE PLANIFICARÁN AHORA! ('%s', '%d')%n", op.espacio, pendientes);
    }

    private void entregarEnSedes(String espacio, List<String> sedes) {
        int entregados = pedidoService.entregarEnSedes(espacio, sedes);
        if (entregados > 0) System.out.printf("[*] '%d' PEDIDOS ENTREGADOS: SU DESTINO YA ES SEDE ('%s')%n", entregados, espacio);
    }

    // Parámetros guardados por el administrador con las sedes del espacio (una demo puede tener las suyas)
    private ParametrosDTO parametrosDeOperacion(String espacio) {
        ParametrosEntity entity = parametrosService.findById(1);
        if (entity == null) throw new G4DException("No hay parámetros registrados para la operación.");
        ParametrosDTO parametros = parametrosMapper.toDTO(entity);
        parametros.setCodOrigenes(new ArrayList<>(eventoAeropuertoService.sedesDe(espacio)));
        return parametros;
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
                // Atendido pero sin plan guardado (la purga ya borró su detalle): ya no tiene nada que mostrar en el mapa
                if (pedido.obtenerSegementacionVigente() == null) continue;
                solucion.getPedidosAtendidos().add(pedido);
                pedido.getSegmentaciones().forEach(sg -> rutasEnUso.addAll(sg.getLotesPorRuta().keySet()));
            } else {
                solucion.getPedidosNoAtendidos().put(pedido, "PENDIENTE");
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
        return this.replanificarOperacion(request, SesionActual.espacio());
    }

    public GenericResponse replanificarOperacion(ReplanificationRequest request, String espacio) {
        Operacion op = this.operacion(espacio);
        synchronized (op) {
            if(op.cargando) {
                throw new G4DException("La operación todavía se está cargando, intenta en unos segundos.");
            }
            if(op.task != null) {
                throw new G4DException("Ya hay una replanificación en proceso!");
            }
            if(op.ocupada) {
                throw new G4DException("Se están aplicando cambios en los datos, intenta en unos segundos.");
            }
            op.running = true;
            // La replanificación manual (o la automática que vence) cierra el batch programado: en modo periódico la
            // siguiente queda a N minutos desde ahora; por registros, el próximo pedido/evento abre un batch nuevo
            op.programadaPara = null;
            try {
                CompletableFuture<Void> tarea = self.getObject().replanificar(request, espacio)
                        .whenComplete((r, ex) -> {
                            synchronized (op) {
                                op.running = false;
                                op.problematic = null;
                                op.task = null;
                            }
                            this.publicarProgramacion(op);
                            // Lo que esperaba a que terminara el algoritmo (cancelaciones, anulaciones, eventos de aeropuerto)
                            procesosService.getObject().lanzar();
                        })
                        .exceptionally(ex -> {
                            asyncExceptionHandler.handleException("Operation", ex);
                            return null;
                        });
                if (!tarea.isDone()) op.task = tarea;
            } catch (RuntimeException e) {
                op.running = false;
                op.task = null;
                throw new G4DException("El server está ocupado planificando otras operaciones, intenta en unos segundos.");
            }
        }
        communicationService.enviar(Espacio.topico(espacio, "/topic/operation-status"), EstadoEjecucion.INICIADO);
        this.publicarProgramacion(op);
        return new GenericResponse(true, "Replanificación Iniciada!");
    }

    // ---------- Limpieza por lotes ----------
    // Cada 'minutos_espera_purga' si 'purga_automatica' está activa. Se revisa cada minuto; la primera, N minutos después
    // de arrancar el server.
    private volatile LocalDateTime ultimaPurga = LocalDateTime.now();

    @Scheduled(fixedDelay = 60000, initialDelay = 60000)
    public void purgarOperacionProgramada() {
        try {
            ParametrosEntity parametros = parametrosService.vigentes();
            if (parametros == null || !Boolean.TRUE.equals(parametros.getPurgaAutomatica())) return;
            int espera = (parametros.getMinutosEsperaPurga() != null) ? parametros.getMinutosEsperaPurga() : 60;
            if (LocalDateTime.now().isBefore(ultimaPurga.plusMinutes(espera))) return;
            ultimaPurga = LocalDateTime.now();
            this.purgarOperacion();
        } catch (Exception e) {
            System.out.printf("[*] LIMPIEZA OMITIDA: %s%n", e.getMessage());
        }
    }

    // Ejecuta un lote de borrado solo si nadie está planificando ni cargando datos (false = ocupado)
    private boolean ejecutarLote(Runnable lote) {
        if (!candadoDeDatos.writeLock().tryLock()) return false;
        try {
            lote.run();
            return true;
        } finally {
            candadoDeDatos.writeLock().unlock();
        }
    }

    public GenericResponse purgarOperacion() {
        ParametrosEntity parametros = parametrosService.vigentes();
        int maxDias = (parametros != null) ? Math.max(parametros.getMaxDiasEntregaIntracontinental(), parametros.getMaxDiasEntregaIntercontinental()) : 3;
        int conservacion = (parametros != null) ? parametros.getDiasConservacion() : 7;
        LocalDateTime ahora = LocalDateTime.now();
        System.out.println(">> Limpiando datos que ya no se usan..");
        Map<String, Integer> eliminados = purgaService.purgar(ahora.minusDays(maxDias + 1L), ahora.minusDays(conservacion), this::ejecutarLote);
        int total = eliminados.values().stream().mapToInt(Integer::intValue).sum();
        eliminados.forEach((k, v) -> { if (v > 0) System.out.printf("[-] %s: '%d'%n", k, v); });
        System.out.printf("[~] LIMPIEZA REALIZADA! ('%d' filas eliminadas)%n", total);
        return new GenericResponse(true, String.format("Limpieza realizada! ('%d' filas eliminadas)", total));
    }

    // Margen que se reserva la replanificación para terminar: lo que despega dentro de él ya no se toca
    private long segundosDeUmbral() {
        ParametrosEntity parametros = parametrosService.vigentes();
        int minutos = (parametros != null && parametros.getMinutosUmbralReplanificacion() != null) ? parametros.getMinutosUmbralReplanificacion() : ParametrosService.MIN_MINUTOS_UMBRAL;
        return 60L * Math.max(ParametrosService.MIN_MINUTOS_UMBRAL, Math.min(ParametrosService.MAX_MINUTOS_UMBRAL, minutos));
    }

    // ---------- Replanificación automática (server) ----------
    // Interruptor general 'replanificacion_automatica'. Debajo:
    //  - "al registrar pedidos" y/o "al registrar eventos": el primer registro programa la replanificación para dentro de
    //    'minutos_espera_replanificacion'; lo que llegue mientras tanto entra en esa misma.
    //  - Ambos apagados: se replanifica sola cada 'minutos_espera_replanificacion' (lo programa el vigilante).
    // Cada espacio lleva su propia programación; la periódica solo existe en el real (una demo sin uso no debe gastar CPU).
    private static boolean replanificaPorRegistro(ParametrosEntity p) {
        return Boolean.TRUE.equals(p.getReplanificarAlRegistrarPedido()) || Boolean.TRUE.equals(p.getReplanificarAlRegistrarEvento());
    }

    public void programarReplanificacion(boolean porEvento, String espacio) {
        ParametrosEntity parametros = parametrosService.vigentes();
        if (parametros == null || !Boolean.TRUE.equals(parametros.getReplanificacionAutomatica())) return;
        boolean activo = porEvento ? Boolean.TRUE.equals(parametros.getReplanificarAlRegistrarEvento()) : Boolean.TRUE.equals(parametros.getReplanificarAlRegistrarPedido());
        if (!activo) return;
        // Batch: si ya hay una programada, este registro entra en ella (no se posterga ni se programa otra)
        LocalDateTime propuesta = LocalDateTime.now().plusMinutes(Math.max(0, parametros.getMinutosEsperaReplanificacion()));
        Operacion op = this.operacion(espacio);
        synchronized (op) {
            if (op.programadaPara != null) return;
            op.programadaPara = propuesta;
        }
        System.out.printf("[*] REPLANIFICACIÓN PROGRAMADA! ('%s', '%s')%n", espacio, G4DUtility.Convertor.toDisplayString(propuesta));
        this.publicarProgramacion(op);
    }

    public void cancelarProgramacion() {
        this.cancelarProgramacion(this.operacion(SesionActual.espacio()));
    }

    private void cancelarProgramacion(Operacion op) {
        synchronized (op) {
            if (op.programadaPara == null) return;
            op.programadaPara = null;
        }
        this.publicarProgramacion(op);
    }

    // { programadaPara: "yyyy-MM-dd HH:mm:ss" (UTC) | null }
    public Map<String, Object> obtenerProgramacion() {
        return programacionDe(this.operacion(SesionActual.espacio()));
    }

    private static Map<String, Object> programacionDe(Operacion op) {
        LocalDateTime programada = op.programadaPara;
        Map<String, Object> payload = new java.util.HashMap<>();
        payload.put("programadaPara", (programada != null) ? G4DUtility.Convertor.toSqlString(programada) : null);
        payload.put("enProceso", replanificando(op));
        payload.put("cargando", op.cargando);
        return payload;
    }

    private void publicarProgramacion(Operacion op) {
        communicationService.enviar(Espacio.topico(op.espacio, "/topic/operation-schedule"), programacionDe(op));
    }

    // Vigilante: lanza la replanificación programada cuando vence. Si hay una en curso, reintenta en el siguiente ciclo.
    // Solo mira la RAM: los parámetros vigentes se releen de la BD como mucho una vez por minuto.
    @Scheduled(fixedDelayString = "${morapack.replanificacion.vigilancia-ms:5000}", initialDelay = 15000)
    public void vigilarReplanificacion() {
        ParametrosEntity parametros;
        try {
            parametros = parametrosService.vigentes();
        } catch (Exception e) {
            return; // BD aún despertando
        }
        for (Operacion op : operaciones.values()) this.vigilar(op, parametros);
        // Demos sin uso hace rato: se suelta su solución de la RAM (se reconstruye desde la BD si vuelven)
        long limite = System.currentTimeMillis() - 30L * 60_000L;
        operaciones.values().removeIf(op -> Espacio.esDemo(op.espacio) && op.ultimoUsoMs < limite && op.task == null && !op.ocupada && op.programadaPara == null);
    }

    private void vigilar(Operacion op, ParametrosEntity parametros) {
        boolean automatica = parametros != null && Boolean.TRUE.equals(parametros.getReplanificacionAutomatica());
        // Se apagó la replanificación automática: lo programado se descarta
        if (!automatica && op.programadaPara != null) { this.cancelarProgramacion(op); return; }
        // Modo periódico (sin "al registrar pedidos/eventos"): siempre hay una programada para dentro de N minutos
        if (automatica && !Espacio.esDemo(op.espacio) && !replanificaPorRegistro(parametros) && op.programadaPara == null && !op.cargando) {
            synchronized (op) {
                if (op.programadaPara == null) op.programadaPara = LocalDateTime.now().plusMinutes(Math.max(1, parametros.getMinutosEsperaReplanificacion()));
            }
            this.publicarProgramacion(op);
            return;
        }
        LocalDateTime programada = op.programadaPara;
        if (programada == null || LocalDateTime.now().isBefore(programada)) return;
        if (op.task != null || op.ocupada) return;
        try {
            ReplanificationRequest request = new ReplanificationRequest();
            request.setFechaHoraActual(G4DUtility.Convertor.toSqlString(LocalDateTime.now()));
            request.setAlmacenarParametrizacion(false);
            this.replanificarOperacion(request, op.espacio);
            System.out.printf("[>] REPLANIFICACIÓN AUTOMÁTICA LANZADA! ('%s')%n", op.espacio);
        } catch (G4DException e) {
            op.programadaPara = programada; // se reintenta en el siguiente ciclo
            System.out.printf("[*] REPLANIFICACIÓN AUTOMÁTICA POSTERGADA: %s%n", e.getMessage());
        }
    }

    @Async("operationExecutor")
    public CompletableFuture<Void> replanificar(ReplanificationRequest request, String espacio) {
        CompletableFuture<Void> future = new CompletableFuture<>();
        Operacion op = this.operacion(espacio);
        String statusDestination = Espacio.topico(espacio, "/topic/operation-status");
        candadoDeDatos.readLock().lock();
        try {
            System.out.printf(">> Actualizando operacion.. ('%s')%n", espacio);
            TipoEscenario escenario = TipoEscenario.OPERACION;
            // La operación usa los parámetros guardados por el administrador, salvo que la petición traiga otros
            ParametrosDTO parametros = this.parametrosDeOperacion(espacio);
            this.entregarEnSedes(espacio, parametros.getCodOrigenes());
            if(request.getParametros() != null) {
                List<String> sedes = parametros.getCodOrigenes();
                parametros = request.getParametros();
                parametros.setCodOrigenes(sedes);
            }
            long desfaseTemporal = 1440L*(Math.max(parametros.getMaxDiasEntregaIntracontinental(), parametros.getMaxDiasEntregaIntercontinental()));
            LocalDateTime fechaHoraActual = G4DUtility.Convertor.toAdmissible(request.getFechaHoraActual(), (LocalDateTime) null);
            if(fechaHoraActual == null) fechaHoraActual = LocalDateTime.now();
            LocalDateTime inicioPlanificacion = fechaHoraActual.minusMinutes(desfaseTemporal);
            long segundosDeUmbral = this.segundosDeUmbral();
            LocalDateTime umbralDeReplanificacion = fechaHoraActual.plusSeconds(segundosDeUmbral); // Predicción por tiempo maximo de replanificacion
            LocalDateTime instanteDeProcesamiento = fechaHoraActual.plusSeconds(segundosDeUmbral / 2); // Predicción por tiempo maximo de carga
            SolucionDTO solucion = planificar(op, espacio, parametros, escenario, inicioPlanificacion, fechaHoraActual, umbralDeReplanificacion, instanteDeProcesamiento);
            resumenPlanService.guardar(espacio, resumenDe(solucion, fechaHoraActual), fechaHoraActual);
            // Todos (trabajadores y cada cliente con su parte) reciben la nueva versión
            this.publicarSolucionDeOperacion(op, solucion);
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
            candadoDeDatos.readLock().unlock();
            limpiarPools(op.id);
        }
        return future;
    }

    // ---------- Simulación de entregas de un cliente ----------
    // Parte de la operación tal como está (los envíos de todos ocupan su espacio), agrega los pedidos pendientes del cliente
    // y planifica una vez, todo en RAM. 'inicio' es la hora desde la que se puede planificar. Devuelve solo lo del cliente.
    // - Parámetros propios de la simulación: los de la operación, pero sin replanificar nada (probabilidad 0): lo que ya
    //   tiene ruta se queda con ella y solo se planifican los pedidos del cliente que aún no la tienen.
    // - Misma ventana temporal con la que se carga la operación.
    // - 'codigos': los pedidos que eligió (null = todos los que tiene en curso).
    // - Al cliente se le devuelven sus pedidos en curso (los que ya llegaron a destino no).
    public SolucionDTO simularEntregas(String idTransaccion, String espacio, String codCliente, LocalDateTime inicio, Set<String> codigos) {
        candadoDeDatos.readLock().lock();
        try {
            ParametrosDTO parametros = this.parametrosDeOperacion(espacio);
            // Sin sede o sin planes no hay de dónde salir ni en qué volar: se dice eso en vez de culpar a los pedidos
            if (parametros.getCodOrigenes().isEmpty()) throw new G4DException("Todavía no hay sedes desde donde despachar. Se podrá simular cuando el administrador designe al menos una.");
            parametros.setProbabilidadReplanificacion(0.0);
            long desfaseTemporal = 1440L*(Math.max(parametros.getMaxDiasEntregaIntracontinental(), parametros.getMaxDiasEntregaIntercontinental()));
            LocalDateTime ahora = LocalDateTime.now();
            Problematica problematica = contextService.getUpdatedProblematic(idTransaccion, espacio, null, false, parametros,
                    ahora.minusMinutes(desfaseTemporal), ahora, inicio, inicio, TipoEscenario.OPERACION, null);
            // Los vuelos y almacenes ya descuentan lo de los demás clientes: solo se enrutan los pedidos de este
            problematica.pedidos.removeIf(p -> p.getCliente() == null || !codCliente.equals(p.getCliente().getCodigo()) || (codigos != null && !codigos.contains(p.getCodigo())));
            problematica.probabilidadDeReplanificacion = 0.0;
            if (problematica.pedidos.isEmpty()) throw new G4DException("No tienes pedidos en curso para simular.");
            if (problematica.planes.isEmpty()) throw new G4DException("Todavía no hay planes de vuelo cargados, así que no se puede planificar la entrega.");
            GVNS gvns = new GVNS();
            parametrosMapper.toAlgorithm(gvns, parametros);
            gvns.planificar(problematica);
            SolucionDTO propia = FiltroSolucionCliente.filtrarEnCurso(devolverSolucion(gvns.solucion, "OPERACION"), codCliente, ahora);
            if (propia.getPedidosAtendidos().isEmpty()) {
                throw new G4DException(gvns.solucion.getPedidosNoAtendidos().isEmpty() ? "Tus pedidos ya llegaron a su destino: no queda nada por simular."
                        : "No se encontró una ruta que entregue tus pedidos a tiempo con los vuelos y almacenes disponibles.");
            }
            return propia;
        } finally {
            candadoDeDatos.readLock().unlock();
            limpiarPools(idTransaccion);
        }
    }

    // Cada reporte es de quien lo generó: nadie más puede verlo, enviarlo ni borrarlo
    private final Map<String, String> duenioDeReporte = new ConcurrentHashMap<>();

    public void validarDuenioDeReporte(String nombre) {
        String base = (nombre != null) ? nombre.replaceAll("\\.(txt|pdf)$", "") : "";
        int i = base.lastIndexOf("__");
        String duenio = (i >= 0) ? duenioDeReporte.get(base.substring(i + 2)) : null;
        if (duenio == null || !duenio.equals(codigoDeSesion())) throw new G4DException("El reporte ya no existe en el server. Vuelve a generarlo.");
    }

    public GenericResponse iniciarExportacion(ExportationRequest request) {
        procesosService.getObject().validarCuentaActiva();
        String codUsuario = codigoDeSesion();
        int maxExportaciones = limite(ParametrosEntity::getMaxExportacionesUsuario, 3);
        long enCurso = (codUsuario == null) ? 0 : exportationContexts.values().stream().filter(c -> codUsuario.equals(c.codUsuario)).count();
        if (enCurso >= maxExportaciones) {
            throw new G4DException(String.format("Ya tienes %d reportes generándose. Espera a que termine uno.", maxExportaciones));
        }
        GenericResponse response  = new GenericResponse(true, "Exportación iniciada!");
        String idTransaccion = response.getToken().substring(4);
        G4DContext context = new G4DContext(idTransaccion);
        context.codUsuario = codUsuario;
        exportationContexts.put(idTransaccion, context);
        context.task = self.getObject().exportar(idTransaccion, request, SesionActual.espacio(), codUsuario)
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
    public CompletableFuture<Void> exportar(String idTransaccion, ExportationRequest request, String espacio, String codUsuario) {
        CompletableFuture<Void> future = new CompletableFuture<>();
        G4DContext context = exportationContexts.get(idTransaccion);
        String linkDestination = String.format("/topic/exportation-%s", context.id), statusDestination = String.format("/topic/exportation-status-%s", context.id);
        try {
            System.out.println(">> Exportando solución..");
            String prefijo = G4DUtility.Convertor.toAdmissible(request.getPrefijo());
            String idTransaccionDeContextoDeSolucion = G4DUtility.Convertor.toAdmissible(request.getIdTransaccion(), G4DUtility.Generator.getUniqueString("TOK").substring(4));
            G4DContext enCurso = simulationContexts.get(idTransaccionDeContextoDeSolucion);
            ResultadoSimulacion terminada = resultadosSimulacion.get(idTransaccionDeContextoDeSolucion);
            Operacion operacion = this.operacion(espacio);
            G4DContext contextoDeSolucion = (enCurso != null) ? enCurso : (terminada != null && terminada.contexto != null) ? terminada.contexto : operacion;
            if (contextoDeSolucion != operacion && contextoDeSolucion.codUsuario != null && !contextoDeSolucion.codUsuario.equals(codUsuario)) throw new G4DException("Esta simulación pertenece a otro usuario.");
            context.solution = contextoDeSolucion.solution;
            if (context.solution == null) throw new G4DException("Todavía no hay un plan para generar el reporte.");
            duenioDeReporte.put(idTransaccionDeContextoDeSolucion, codUsuario != null ? codUsuario : "");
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
            boolean esSimulacion = contextoDeSolucion != operacion;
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

    private SolucionDTO planificar(G4DContext context, String espacio, ParametrosDTO parametros, TipoEscenario tipoEscenario, LocalDateTime inicioDePlanificacion, LocalDateTime finDePlanificacion, LocalDateTime umbralDeReplanificacion, LocalDateTime instanteDeProcesamiento) {
        boolean esSimulacion = tipoEscenario.equals(TipoEscenario.SIMULACION);
        if(parametros.getCodOrigenes() != null && parametros.getCodOrigenes().isEmpty()) {
            throw new G4DException("No hay sedes registradas: el administrador debe marcar al menos una sede.");
        }
        context.problematic = contextService.getUpdatedProblematic(context.id, espacio, context.problematic, esSimulacion, parametros, inicioDePlanificacion, finDePlanificacion, umbralDeReplanificacion, instanteDeProcesamiento, tipoEscenario, context.finDeSimulacion);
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
