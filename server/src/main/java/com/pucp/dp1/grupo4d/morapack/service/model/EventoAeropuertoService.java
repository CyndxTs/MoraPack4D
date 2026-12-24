/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       EventoAeropuertoService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service.model;

import com.pucp.dp1.grupo4d.morapack.algorithm.Problematica.CambioDeSede;
import com.pucp.dp1.grupo4d.morapack.model.algorithm.VentanaCierre;
import com.pucp.dp1.grupo4d.morapack.model.dto.AeropuertoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.DTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.EventoAeropuertoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.BusquedaRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.AeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.EventoAeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.PaisEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoCatalogo;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoEvento;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEventoAeropuerto;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.repository.EventoAeropuertoRepository;
import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Eventos de aeropuerto: cierre, reapertura, designación y retiro de sede.
 *
 * Registrar un evento nunca cambia el aeropuerto al instante. Desde su fecha el algoritmo lo respeta para lo nuevo, y el
 * server lo APLICA (entre replanificaciones) cuando ya no afecta a envíos aceptados. En el espacio REAL el resultado se
 * guarda en AEROPUERTO; una demo parte de ese estado y encima aplica sus propios eventos, que nadie más ve.
 * En SIMULACION los eventos se quedan PROGRAMADO: cada simulación los aplica con su propio reloj.
 */
@Service
public class EventoAeropuertoService {
    private static final int HORAS_MINIMAS_ABIERTO = 8;   // horario abierto mínimo para aceptar un pedido
    private final EventoAeropuertoRepository repository;
    private final AeropuertoService aeropuertoService;
    private final ParametrosService parametrosService;

    public EventoAeropuertoService(EventoAeropuertoRepository repository, AeropuertoService aeropuertoService, ParametrosService parametrosService) {
        this.repository = repository;
        this.aeropuertoService = aeropuertoService;
        this.parametrosService = parametrosService;
    }

    // ---------- Estado por espacio ----------
    private static boolean porAplicar(EventoAeropuertoEntity e) {
        return e.getEstado() == EstadoEvento.PROGRAMADO || e.getEstado() == EstadoEvento.EN_PROCESO;
    }

    private static void aplicarA(EstadoAeropuerto estado, TipoEventoAeropuerto tipo) {
        switch (tipo) {
            case CIERRE -> estado.setAbierto(false);
            case REAPERTURA -> estado.setAbierto(true);
            case DESIGNACION_SEDE -> estado.setEsSede(true);
            case RETIRO_SEDE -> estado.setEsSede(false);
        }
    }

    // Situación de todos los aeropuertos. Una simulación parte de cómo está la operación de su espacio en este momento.
    @Transactional(readOnly = true)
    public Map<String, EstadoAeropuerto> estados(String espacio, TipoEscenario escenario) {
        Map<String, EstadoAeropuerto> estados = new HashMap<>();
        for (AeropuertoEntity a : aeropuertoService.findAll()) {
            estados.put(a.getCodigo(), new EstadoAeropuerto(a.getCodigo(), Boolean.TRUE.equals(a.getAbierto()), Boolean.TRUE.equals(a.getEsSede())));
        }
        List<EventoAeropuertoEntity> deOperacion = repository.findVigentes(espacio, TipoEscenario.OPERACION.toString());
        // En el espacio REAL los aplicados ya están en AEROPUERTO; en una demo se aplican aquí, sobre el estado real
        if (Espacio.esDemo(espacio)) {
            deOperacion.stream().filter(e -> e.getEstado() == EstadoEvento.APLICADO)
                    .sorted(Comparator.comparing(EventoAeropuertoEntity::getFechaHoraAplicacion).thenComparing(EventoAeropuertoEntity::getId))
                    .forEach(e -> { EstadoAeropuerto s = estados.get(e.getAeropuerto().getCodigo()); if (s != null) aplicarA(s, e.getTipo()); });
        }
        List<EventoAeropuertoEntity> pendientes = (escenario == TipoEscenario.OPERACION) ? deOperacion.stream().filter(EventoAeropuertoService::porAplicar).toList()
                : repository.findVigentes(espacio, TipoEscenario.SIMULACION.toString());
        for (EventoAeropuertoEntity e : pendientes) {
            EstadoAeropuerto s = estados.get(e.getAeropuerto().getCodigo());
            if (s != null) s.getPendientes().add(e);
        }
        estados.values().forEach(s -> completarHorarios(s, escenario));
        return estados;
    }

    private static void completarHorarios(EstadoAeropuerto s, TipoEscenario escenario) {
        LocalDateTime cerradoDesde = s.isAbierto() ? null : LocalDateTime.of(2000, 1, 1, 0, 0);
        LocalDateTime anunciadoEn = cerradoDesde;
        for (EventoAeropuertoEntity e : s.getPendientes()) {
            switch (e.getTipo()) {
                case CIERRE -> {
                    if (cerradoDesde == null) {
                        cerradoDesde = e.getFechaHoraInicio();
                        // Operación: lo aceptado antes de registrar el cierre se entrega. Simulación: lo generado antes del cierre.
                        anunciadoEn = (escenario == TipoEscenario.OPERACION) ? e.getFechaHoraRegistro() : e.getFechaHoraInicio();
                    }
                }
                case REAPERTURA -> {
                    if (cerradoDesde != null) s.getCierres().add(new VentanaCierre(cerradoDesde, e.getFechaHoraInicio(), anunciadoEn));
                    cerradoDesde = null;
                }
                case DESIGNACION_SEDE -> s.getCambiosDeSede().add(new CambioDeSede(s.getCodigo(), e.getFechaHoraInicio(), true));
                case RETIRO_SEDE -> s.getCambiosDeSede().add(new CambioDeSede(s.getCodigo(), e.getFechaHoraInicio(), false));
            }
        }
        if (cerradoDesde != null) s.getCierres().add(new VentanaCierre(cerradoDesde, null, anunciadoEn));
    }

    public List<String> sedesDe(String espacio) {
        if (!Espacio.esDemo(espacio)) return aeropuertoService.findAllByEsSede(true).stream().map(AeropuertoEntity::getCodigo).toList();
        return this.estados(espacio, TipoEscenario.OPERACION).values().stream().filter(EstadoAeropuerto::isEsSede).map(EstadoAeropuerto::getCodigo).toList();
    }

    // Completa los aeropuertos de un listado con su situación en el espacio de quien consulta
    public void completar(List<? extends DTO> dtos, String espacio) {
        if (dtos == null || dtos.isEmpty()) return;
        Map<String, EstadoAeropuerto> estados = this.estados(espacio, TipoEscenario.OPERACION);
        for (DTO d : dtos) {
            if (!(d instanceof AeropuertoDTO dto)) continue;
            EstadoAeropuerto s = estados.get(dto.getCodigo());
            if (s == null) continue;
            dto.setAbierto(s.isAbierto());
            dto.setEsSede(s.isEsSede());
            if (!s.getPendientes().isEmpty()) {
                dto.setEventoPendiente(s.getPendientes().get(0).getTipo().toString());
                dto.setCodEventoPendiente(s.getPendientes().get(0).getCodigo());
                dto.setEstadoPendiente(s.getPendientes().get(0).getEstado().toString());
            }
        }
    }

    // ---------- Pedidos nuevos ----------
    // Un pedido se acepta si su destino estará abierto un rato dentro del plazo de entrega
    public void validarDestinoAbierto(String espacio, AeropuertoEntity destino, LocalDateTime generacion) {
        EstadoAeropuerto s = this.estados(espacio, TipoEscenario.OPERACION).get(destino.getCodigo());
        if (s == null || s.getCierres().isEmpty() || s.isEsSede()) return;
        var p = parametrosService.vigentes();
        int dias = (p != null) ? Math.max(p.getMaxDiasEntregaIntracontinental(), p.getMaxDiasEntregaIntercontinental()) : 3;
        if (!s.tieneHorarioAbierto(generacion, generacion.plusDays(dias), HORAS_MINIMAS_ABIERTO)) {
            throw new G4DException(String.format("El aeropuerto de %s estará cerrado durante el plazo de entrega. Elige otro destino o inténtalo más adelante.", destino.getCiudad()));
        }
    }

    public boolean esSede(String espacio, AeropuertoEntity aeropuerto) {
        return Espacio.esDemo(espacio) ? this.sedesDe(espacio).contains(aeropuerto.getCodigo()) : Boolean.TRUE.equals(aeropuerto.getEsSede());
    }

    // ---------- Registro y anulación ----------
    // Recorre los eventos por aplicar en orden y exige que cada uno tenga sentido y que siempre quede una sede
    private void validarSecuencia(Map<String, EstadoAeropuerto> estados, EventoAeropuertoEntity nuevo, EventoAeropuertoEntity quitado) {
        Map<String, EstadoAeropuerto> copia = new HashMap<>();
        List<EventoAeropuertoEntity> eventos = new ArrayList<>();
        estados.forEach((cod, s) -> {
            copia.put(cod, new EstadoAeropuerto(cod, s.isAbierto(), s.isEsSede()));
            s.getPendientes().stream().filter(e -> !e.equals(quitado)).forEach(eventos::add);
        });
        if (nuevo != null) eventos.add(nuevo);
        eventos.sort(Comparator.comparing(EventoAeropuertoEntity::getFechaHoraInicio)); // estable: el nuevo queda al final de su instante
        for (EventoAeropuertoEntity e : eventos) {
            EstadoAeropuerto s = copia.get(e.getAeropuerto().getCodigo());
            if (s == null) continue;
            String cod = s.getCodigo(), cuando = G4DUtility.Convertor.toDisplayString(e.getFechaHoraInicio());
            String error = switch (e.getTipo()) {
                case CIERRE -> !s.isAbierto() ? "ya estará cerrado" : s.isEsSede() ? "es sede: primero retírale la sede" : null;
                case REAPERTURA -> s.isAbierto() ? "ya estará abierto" : null;
                case DESIGNACION_SEDE -> s.isEsSede() ? "ya será sede" : !s.isAbierto() ? "estará cerrado: primero reábrelo" : null;
                case RETIRO_SEDE -> !s.isEsSede() ? "no será sede" : null;
            };
            if (error != null) {
                throw new G4DException(e == nuevo ? String.format("No se puede registrar: en esa fecha %s %s.", cod, error)
                        : String.format("Ese cambio deja sin sentido el evento %s de %s del %s (UTC). Anúlalo primero.", nombre(e.getTipo()), cod, cuando));
            }
            aplicarA(s, e.getTipo());
            if (copia.values().stream().noneMatch(x -> x.isEsSede() && x.isAbierto()) && e.getTipo() == TipoEventoAeropuerto.RETIRO_SEDE) {
                throw new G4DException(String.format("No se puede retirar la sede de %s: siempre debe quedar al menos una sede.", cod));
            }
        }
    }

    public static String nombre(TipoEventoAeropuerto tipo) {
        return switch (tipo) {
            case CIERRE -> "Cierre";
            case REAPERTURA -> "Reapertura";
            case DESIGNACION_SEDE -> "Designación de sede";
            case RETIRO_SEDE -> "Retiro de sede";
        };
    }

    @Transactional
    public EventoAeropuertoEntity registrar(EventoAeropuertoDTO dto, String espacio, String codUsuario) {
        TipoEventoAeropuerto tipo = G4DUtility.Convertor.toAdmissible(dto.getTipo(), TipoEventoAeropuerto.class);
        if (tipo == null) throw new G4DException("Elige el tipo de evento del aeropuerto.");
        TipoEscenario escenario = G4DUtility.Convertor.toAdmissible(dto.getTipoEscenario(), TipoEscenario.class);
        if (escenario == null) throw new G4DException("Elige si el evento es de operación o de simulación.");
        String cod = G4DUtility.Convertor.toAdmissible(dto.getCodAeropuerto());
        if (cod == null) throw new G4DException("Elige el aeropuerto del evento.");
        AeropuertoEntity aeropuerto = aeropuertoService.findByCodigo(cod.trim().toUpperCase()).orElseThrow(() -> new G4DException(String.format("El aeropuerto ('%s') no existe.", cod)));
        LocalDateTime ahora = LocalDateTime.now().withNano(0);
        LocalDateTime inicio = G4DUtility.Convertor.toAdmissible(dto.getFechaHoraInicio(), (LocalDateTime) null);
        if (escenario == TipoEscenario.SIMULACION && inicio == null) throw new G4DException("Indica la fecha y hora simulada del evento.");
        if (escenario == TipoEscenario.OPERACION && (inicio == null || inicio.isBefore(ahora))) inicio = ahora;
        if (tipo == TipoEventoAeropuerto.REAPERTURA && escenario == TipoEscenario.OPERACION && aeropuerto.getPais().getEstado() != EstadoCatalogo.ACTIVO) {
            throw new G4DException(String.format("%s está desactivado: reactiva el país antes de reabrir sus aeropuertos.", aeropuerto.getNombrePais()));
        }
        return this.guardar(aeropuerto, tipo, escenario, espacio, inicio, ahora, codUsuario);
    }

    private EventoAeropuertoEntity guardar(AeropuertoEntity aeropuerto, TipoEventoAeropuerto tipo, TipoEscenario escenario, String espacio, LocalDateTime inicio, LocalDateTime ahora, String codUsuario) {
        EventoAeropuertoEntity evento = new EventoAeropuertoEntity();
        evento.setCodigo(G4DUtility.Generator.getUniqueString("EVA"));
        evento.setAeropuerto(aeropuerto);
        evento.setTipo(tipo);
        evento.setTipoEscenario(escenario);
        evento.setEspacio(espacio);
        evento.setFechaHoraInicio(inicio);
        evento.setFechaHoraRegistro(ahora);
        evento.setCodUsuario(codUsuario);
        this.validarSecuencia(this.estados(espacio, escenario), evento, null);
        return repository.save(evento);
    }

    @Transactional
    public EventoAeropuertoEntity anular(String codigo, String espacio) {
        EventoAeropuertoEntity evento = repository.findByCodigoAndEspacio(codigo == null ? "" : codigo.trim(), espacio)
                .orElseThrow(() -> new G4DException(String.format("El evento ('%s') no existe.", codigo)));
        if (!porAplicar(evento)) throw new G4DException("El evento ya se aplicó o se anuló: registra el evento contrario.");
        this.validarSecuencia(this.estados(espacio, evento.getTipoEscenario()), null, evento);
        evento.setEstado(EstadoEvento.ANULADO);
        return repository.save(evento);
    }

    // País en baja: un cierre por cada aeropuerto abierto (si es sede, antes se le retira)
    @Transactional
    public int cerrarAeropuertosDe(PaisEntity pais, String codUsuario) {
        LocalDateTime ahora = LocalDateTime.now().withNano(0);
        int eventos = 0;
        for (AeropuertoEntity a : aeropuertoService.findAll().stream().filter(x -> x.getPais().equals(pais)).toList()) {
            EstadoAeropuerto s = this.estados(Espacio.REAL, TipoEscenario.OPERACION).get(a.getCodigo());
            for (EventoAeropuertoEntity e : s.getPendientes()) { e.setEstado(EstadoEvento.ANULADO); repository.save(e); }
            if (!s.isAbierto()) continue;
            if (s.isEsSede()) {
                this.guardar(a, TipoEventoAeropuerto.RETIRO_SEDE, TipoEscenario.OPERACION, Espacio.REAL, ahora, ahora, codUsuario);
                eventos++;
            }
            this.guardar(a, TipoEventoAeropuerto.CIERRE, TipoEscenario.OPERACION, Espacio.REAL, ahora.plusSeconds(1), ahora, codUsuario);
            eventos++;
        }
        return eventos;
    }

    @Transactional
    public void anularCierresDe(PaisEntity pais) {
        for (EventoAeropuertoEntity e : repository.findVigentes(Espacio.REAL, TipoEscenario.OPERACION.toString())) {
            if (porAplicar(e) && e.getAeropuerto().getPais().equals(pais) && (e.getTipo() == TipoEventoAeropuerto.CIERRE || e.getTipo() == TipoEventoAeropuerto.RETIRO_SEDE)) {
                e.setEstado(EstadoEvento.ANULADO);
                repository.save(e);
            }
        }
    }

    // ---------- Aplicación (proceso del server, nunca durante una replanificación del mismo espacio) ----------
    // Cuántos envíos aceptados impiden aplicar el evento todavía
    private long enviosQueEsperar(EventoAeropuertoEntity e, LocalDateTime ahora) {
        Integer id = e.getAeropuerto().getId();
        return switch (e.getTipo()) {
            case REAPERTURA -> 0L;
            case RETIRO_SEDE -> repository.contarLotesDespachados(e.getEspacio(), id, ahora);
            case CIERRE, DESIGNACION_SEDE -> repository.contarEnviosPorRecibir(e.getEspacio(), id, ahora) + repository.contarPedidosSinRuta(e.getEspacio(), id, e.getFechaHoraRegistro());
        };
    }

    public List<String> espaciosConPendientes() {
        return repository.findEspaciosConPendientes();
    }

    // Devuelve los eventos aplicados (quien llama entrega los pedidos que esperaban a una sede nueva)
    @Transactional
    public List<EventoAeropuertoEntity> aplicarPendientes(String espacio) {
        LocalDateTime ahora = LocalDateTime.now();
        List<EventoAeropuertoEntity> aplicados = new ArrayList<>();
        Map<Integer, List<EventoAeropuertoEntity>> porAeropuerto = new LinkedHashMap<>();
        repository.findVigentes(espacio, TipoEscenario.OPERACION.toString()).stream().filter(EventoAeropuertoService::porAplicar)
                .filter(e -> !e.getFechaHoraInicio().isAfter(ahora)).forEach(e -> porAeropuerto.computeIfAbsent(e.getAeropuerto().getId(), k -> new ArrayList<>()).add(e));
        for (List<EventoAeropuertoEntity> eventos : porAeropuerto.values()) {
            for (int i = 0; i < eventos.size(); i++) {
                EventoAeropuertoEntity e = eventos.get(i);
                // Un cierre que seguía esperando cuando llegó la hora de reabrir: ambos se dan por cumplidos
                boolean seReabre = e.getTipo() == TipoEventoAeropuerto.CIERRE && i + 1 < eventos.size() && eventos.get(i + 1).getTipo() == TipoEventoAeropuerto.REAPERTURA;
                if (!seReabre && this.enviosQueEsperar(e, ahora) > 0) {
                    if (e.getEstado() != EstadoEvento.EN_PROCESO) { e.setEstado(EstadoEvento.EN_PROCESO); repository.save(e); }
                    break; // los siguientes del mismo aeropuerto esperan su turno
                }
                e.setEstado(EstadoEvento.APLICADO);
                e.setFechaHoraAplicacion(ahora);
                repository.save(e);
                if (!Espacio.esDemo(espacio)) {
                    EstadoAeropuerto s = new EstadoAeropuerto(e.getAeropuerto().getCodigo(), Boolean.TRUE.equals(e.getAeropuerto().getAbierto()), Boolean.TRUE.equals(e.getAeropuerto().getEsSede()));
                    aplicarA(s, e.getTipo());
                    e.getAeropuerto().setAbierto(s.isAbierto());
                    e.getAeropuerto().setEsSede(s.isEsSede());
                    aeropuertoService.save(e.getAeropuerto());
                }
                aplicados.add(e);
                System.out.printf("[*] EVENTO DE AEROPUERTO APLICADO! ('%s' en '%s', espacio '%s')%n", nombre(e.getTipo()), e.getAeropuerto().getCodigo(), espacio);
            }
        }
        return aplicados;
    }

    // ---------- Listados ----------
    public EventoAeropuertoDTO toDTO(EventoAeropuertoEntity e) {
        EventoAeropuertoDTO dto = new EventoAeropuertoDTO();
        dto.setCodigo(e.getCodigo());
        dto.setTipo(e.getTipo().toString());
        dto.setEstado(e.getEstado().toString());
        dto.setFechaHoraInicio(G4DUtility.Convertor.toDisplayString(e.getFechaHoraInicio()));
        dto.setFechaHoraAplicacion(e.getFechaHoraAplicacion() != null ? G4DUtility.Convertor.toDisplayString(e.getFechaHoraAplicacion()) : null);
        dto.setTipoEscenario(e.getTipoEscenario().toString());
        dto.setCodAeropuerto(e.getAeropuerto().getCodigo());
        dto.setCiudad(e.getAeropuerto().getCiudad());
        dto.setCodUsuario(e.getCodUsuario());
        if (e.getEstado() == EstadoEvento.EN_PROCESO) {
            long faltan = this.enviosQueEsperar(e, LocalDateTime.now());
            dto.setDetalle(faltan > 0 ? String.format("Espera %d envío(s) ya aceptado(s).", faltan) : "Se aplicará en un momento.");
        }
        return dto;
    }

    // Eventos de operación por aplicar del espacio (panel global)
    @Transactional(readOnly = true)
    public List<EventoAeropuertoDTO> enProceso(String espacio) {
        return repository.findVigentes(espacio, TipoEscenario.OPERACION.toString()).stream()
                .filter(e -> e.getEstado() == EstadoEvento.EN_PROCESO || (e.getEstado() == EstadoEvento.PROGRAMADO && !e.getFechaHoraInicio().isAfter(LocalDateTime.now())))
                .map(this::toDTO).toList();
    }

    @Transactional(readOnly = true)
    public ListResponse buscar(BusquedaRequest request, String espacio) {
        int pagina = (request.getPagina() != null && request.getPagina() >= 0) ? request.getPagina() : 0;
        int tamanio = (request.getTamanio() != null && request.getTamanio() > 0) ? Math.min(request.getTamanio(), 200) : 30;
        String texto = G4DUtility.Convertor.toAdmissible(request.getTexto());
        Page<EventoAeropuertoEntity> resultado = repository.buscar(espacio, texto != null ? texto.toUpperCase() : null, G4DUtility.Convertor.toAdmissible(request.getFiltro()),
                G4DUtility.Convertor.toAdmissible(request.getTipo()), G4DUtility.Convertor.toAdmissible(request.getEstado()), PageRequest.of(pagina, tamanio));
        List<DTO> dtos = new ArrayList<>();
        resultado.getContent().forEach(e -> dtos.add(this.toDTO(e)));
        ListResponse response = new ListResponse(true, "Eventos de aeropuerto encontrados", dtos);
        response.setTotal(resultado.getTotalElements());
        return response;
    }
}
