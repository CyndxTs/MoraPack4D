/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       DemoService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.model.dto.DTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.VisitaDemoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ListRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.ParametrosEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.UsuarioEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.VisitaDemoEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.repository.EventoAeropuertoRepository;
import com.pucp.dp1.grupo4d.morapack.repository.EventoRepository;
import com.pucp.dp1.grupo4d.morapack.repository.PedidoRepository;
import com.pucp.dp1.grupo4d.morapack.repository.SesionRepository;
import com.pucp.dp1.grupo4d.morapack.repository.VisitaDemoRepository;
import com.pucp.dp1.grupo4d.morapack.security.SesionService;
import com.pucp.dp1.grupo4d.morapack.service.model.ParametrosService;
import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Cuentas demo: cada navegador que entra recibe un código y ese código es el espacio de sus pedidos y eventos
 * (los tres roles demo del mismo navegador comparten espacio). Una demo se borra completa cuando no tiene sesiones
 * ni procesos y pasó el tiempo configurado en PARAMETROS; solo queda la fila de VISITA_DEMO como rastro.
 * Si el server se reinicia, todas las demos se cierran: sus tareas vivían en la RAM y quedarían a medias.
 */
@Service
public class DemoService {
    private final VisitaDemoRepository visitaDemoRepository;
    private final SesionRepository sesionRepository;
    private final PedidoRepository pedidoRepository;
    private final EventoRepository eventoRepository;
    private final EventoAeropuertoRepository eventoAeropuertoRepository;
    private final ParametrosService parametrosService;
    private final PurgaService purgaService;
    private final ObjectProvider<G4DService> g4dService;
    private final SimulacionClienteService simulacionClienteService;
    private final SesionService sesionService;
    @Value("${morapack.seed.enabled:false}")
    private boolean modoSeed = false;
    private boolean cierreHecho = false; // demos de antes del reinicio ya cerradas (con el candado de 'this')

    public DemoService(VisitaDemoRepository visitaDemoRepository, SesionRepository sesionRepository, PedidoRepository pedidoRepository, EventoRepository eventoRepository,
                       EventoAeropuertoRepository eventoAeropuertoRepository, ParametrosService parametrosService, PurgaService purgaService, ObjectProvider<G4DService> g4dService, SimulacionClienteService simulacionClienteService, SesionService sesionService) {
        this.visitaDemoRepository = visitaDemoRepository;
        this.sesionRepository = sesionRepository;
        this.pedidoRepository = pedidoRepository;
        this.eventoRepository = eventoRepository;
        this.eventoAeropuertoRepository = eventoAeropuertoRepository;
        this.parametrosService = parametrosService;
        this.purgaService = purgaService;
        this.g4dService = g4dService;
        this.simulacionClienteService = simulacionClienteService;
        this.sesionService = sesionService;
    }

    // ---------- Reinicio del server ----------
    // Si la BD aún despierta y falla, se reintenta al entrar a una demo o en la siguiente revisión
    @EventListener(ApplicationReadyEvent.class)
    public void alIniciarServer() {
        if (modoSeed) return;
        try {
            this.cerrarDemosAnteriores();
        } catch (Exception e) {
            System.out.printf("[*] CIERRE DE DEMOS POSTERGADO: %s%n", e.getMessage());
        }
    }

    // Una sola vez por arranque y siempre antes de abrir demos nuevas. Es inmediato: los datos se borran después, por lotes
    private synchronized void cerrarDemosAnteriores() {
        if (cierreHecho) return;
        int sesiones = sesionService.cerrarDemos();
        int demos = visitaDemoRepository.cerrarTodas(LocalDateTime.now());
        cierreHecho = true;
        if (demos > 0) System.out.printf("[~] DEMOS CERRADAS POR REINICIO! ('%d' demos, '%d' sesiones)%n", demos, sesiones);
    }

    private void borrarDatosDeCerradas() {
        for (String codigo : purgaService.demosCerradasConDatos()) {
            int filas = purgaService.borrarEspacio(codigo);
            g4dService.getObject().olvidarEspacio(codigo);
            System.out.printf("[~] DATOS DE DEMO CERRADA BORRADOS! ('%s', '%d' filas)%n", codigo, filas);
        }
    }

    // Espacio del visitante: retoma el de su navegador si sigue activo; si no, abre uno nuevo
    public synchronized String entrar(UsuarioEntity usuario, String codigoDelNavegador, String dispositivo) {
        this.cerrarDemosAnteriores();
        ParametrosEntity parametros = parametrosService.vigentes();
        if (parametros != null && !Boolean.TRUE.equals(parametros.getDemoActiva())) {
            throw new G4DException("La demo no está disponible por ahora. Puedes crear tu propia cuenta.");
        }
        LocalDateTime ahora = LocalDateTime.now();
        VisitaDemoEntity visita = Espacio.esCodigoValido(codigoDelNavegador)
                ? visitaDemoRepository.findByCodigo(codigoDelNavegador).filter(v -> v.getFechaHoraEliminacion() == null).orElse(null) : null;
        if (visita == null) {
            int maximo = (parametros != null) ? parametros.getMaxDemos() : 20;
            if (visitaDemoRepository.countByFechaHoraEliminacionIsNull() >= maximo) {
                throw new G4DException("Todas las demos están en uso. Intenta más tarde o crea tu propia cuenta.");
            }
            visita = new VisitaDemoEntity();
            visita.setCodigo(Espacio.nuevoCodigo());
            visita.setRoles(usuario.getRol().toString());
            visita.setFechaHoraInicio(ahora);
        } else if (!visita.getRoles().contains(usuario.getRol().toString())) {
            visita.setRoles(visita.getRoles() + "," + usuario.getRol());
        }
        visita.setDispositivo((dispositivo != null && dispositivo.length() > 255) ? dispositivo.substring(0, 255) : dispositivo);
        visita.setFechaHoraUltimoAcceso(ahora);
        visita.setFechaHoraLiberacion(null);
        visitaDemoRepository.save(visita);
        return visita.getCodigo();
    }

    // ---------- Límites por demo: solo lo de simulación ----------
    // Lo de operación se registra uno a uno y sigue las reglas de siempre (p. ej. los pedidos en curso por cliente)
    public int pedidosDisponibles(String espacio) {
        if (!Espacio.esDemo(espacio)) return Integer.MAX_VALUE;
        ParametrosEntity p = parametrosService.vigentes();
        return (int) Math.max(0, ((p != null) ? p.getMaxPedidosDemo() : 1000) - pedidoRepository.countByEspacioAndTipoEscenario(espacio, TipoEscenario.SIMULACION));
    }

    public int eventosDisponibles(String espacio) {
        if (!Espacio.esDemo(espacio)) return Integer.MAX_VALUE;
        ParametrosEntity p = parametrosService.vigentes();
        long usados = eventoRepository.countByEspacioAndTipoEscenarioAndHabilitadoTrue(espacio, TipoEscenario.SIMULACION) + eventoAeropuertoRepository.countVigentesDeSimulacion(espacio);
        return (int) Math.max(0, ((p != null) ? p.getMaxEventosDemo() : 100) - usados);
    }

    public void validarCupoDePedidos(String espacio, TipoEscenario escenario, int nuevos) {
        if (escenario != TipoEscenario.SIMULACION) return;
        int disponibles = this.pedidosDisponibles(espacio);
        if (nuevos > disponibles) throw new G4DException(String.format("Esta demo puede guardar %d pedido(s) de simulación más y se intentó agregar %d.", disponibles, nuevos));
    }

    public void validarCupoDeEventos(String espacio, TipoEscenario escenario, int nuevos) {
        if (escenario != TipoEscenario.SIMULACION) return;
        int disponibles = this.eventosDisponibles(espacio);
        if (nuevos > disponibles) throw new G4DException(String.format("Esta demo puede guardar %d evento(s) de simulación más y se intentó agregar %d.", disponibles, nuevos));
    }

    // ---------- Borrado de demos sin uso ----------
    private boolean enUso(String espacio) {
        return sesionRepository.countVigentesByEspacio(espacio, LocalDateTime.now()) > 0 || g4dService.getObject().tieneProcesosEnEspacio(espacio) || simulacionClienteService.tieneEnEspacio(espacio);
    }

    @Scheduled(fixedDelay = 300000, initialDelay = 20000)
    public void revisarDemos() {
        if (modoSeed) return;
        try {
            this.cerrarDemosAnteriores();
            this.borrarDatosDeCerradas();
            ParametrosEntity parametros = parametrosService.vigentes();
            if (parametros == null) return;
            for (VisitaDemoEntity visita : visitaDemoRepository.findAllByFechaHoraEliminacionIsNull()) {
                this.revisar(visita.getCodigo(), parametros.getHorasBorrarDemo());
            }
        } catch (Exception e) {
            System.out.printf("[*] REVISIÓN DE DEMOS OMITIDA: %s%n", e.getMessage());
        }
    }

    // Mismo candado que 'entrar': nadie puede retomar una demo mientras se está borrando
    private synchronized void revisar(String codigo, int horas) {
        VisitaDemoEntity visita = visitaDemoRepository.findByCodigo(codigo).orElse(null);
        if (visita == null || visita.getFechaHoraEliminacion() != null) return;
        LocalDateTime ahora = LocalDateTime.now();
        if (this.enUso(codigo)) {
            if (visita.getFechaHoraLiberacion() != null) {
                visita.setFechaHoraLiberacion(null);
                visitaDemoRepository.save(visita);
            }
            return;
        }
        if (visita.getFechaHoraLiberacion() == null) {
            visita.setFechaHoraLiberacion(ahora);
            visitaDemoRepository.save(visita);
            return;
        }
        if (ahora.isBefore(visita.getFechaHoraLiberacion().plusHours(horas))) return;
        int filas = purgaService.borrarEspacio(codigo);
        g4dService.getObject().olvidarEspacio(codigo);
        visita.setFechaHoraEliminacion(LocalDateTime.now());
        visitaDemoRepository.save(visita);
        System.out.printf("[~] DEMO BORRADA! ('%s', '%d' filas)%n", codigo, filas);
    }

    public ListResponse listar(ListRequest request) {
        int pagina = (request != null && request.getPagina() != null && request.getPagina() >= 0) ? request.getPagina() : 0;
        int tamanio = (request != null && request.getTamanio() != null && request.getTamanio() > 0) ? Math.min(request.getTamanio(), 200) : 30;
        Page<VisitaDemoEntity> resultado = visitaDemoRepository.findAllByOrderByFechaHoraUltimoAccesoDesc(PageRequest.of(pagina, tamanio));
        List<DTO> dtos = new ArrayList<>();
        resultado.getContent().forEach(v -> {
            VisitaDemoDTO dto = new VisitaDemoDTO();
            dto.setCodigo(v.getCodigo());
            dto.setRoles(v.getRoles());
            dto.setDispositivo(v.getDispositivo());
            dto.setFechaHoraInicio(G4DUtility.Convertor.toDisplayString(v.getFechaHoraInicio()));
            dto.setFechaHoraUltimoAcceso(G4DUtility.Convertor.toDisplayString(v.getFechaHoraUltimoAcceso()));
            dto.setFechaHoraLiberacion(v.getFechaHoraLiberacion() != null ? G4DUtility.Convertor.toDisplayString(v.getFechaHoraLiberacion()) : null);
            dto.setFechaHoraEliminacion(v.getFechaHoraEliminacion() != null ? G4DUtility.Convertor.toDisplayString(v.getFechaHoraEliminacion()) : null);
            dto.setEnUso(v.getFechaHoraEliminacion() == null && v.getFechaHoraLiberacion() == null);
            dtos.add(dto);
        });
        ListResponse response = new ListResponse(true, "Demos listadas correctamente!", dtos);
        response.setTotal(resultado.getTotalElements());
        return response;
    }
}
