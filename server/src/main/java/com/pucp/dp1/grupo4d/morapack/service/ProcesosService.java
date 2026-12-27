/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ProcesosService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.model.dto.EventoAeropuertoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.AeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.EventoAeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.PaisEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.PlanEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.UsuarioEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoCatalogo;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoUsuario;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEventoAeropuerto;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoUsuario;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.security.SesionActual;
import com.pucp.dp1.grupo4d.morapack.security.SesionService;
import com.pucp.dp1.grupo4d.morapack.security.UsuarioPrincipal;
import com.pucp.dp1.grupo4d.morapack.service.model.*;
import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Bajas y cambios que no pueden ser instantáneos. El botón solo deja la solicitud guardada en la BD:
 *  - desde ese momento no se acepta nada nuevo para lo que está en baja;
 *  - lo que ya estaba aceptado termina con normalidad;
 *  - este proceso (cada minuto, al registrar una solicitud y al terminar cada replanificación) la completa cuando nada lo usa.
 * Nunca corre a la vez que el algoritmo del mismo espacio. Si el server se duerme, sigue al despertar.
 * El borrado físico lo hace después PurgaService, por lotes.
 */
@Service
public class ProcesosService {
    private final PlanService planService;
    private final PaisService paisService;
    private final AeropuertoService aeropuertoService;
    private final EventoService eventoService;
    private final EventoAeropuertoService eventoAeropuertoService;
    private final PedidoService pedidoService;
    private final UsuarioService usuarioService;
    private final SesionService sesionService;
    private final ParametrosService parametrosService;
    private final DemoService demoService;
    private final ObjectProvider<G4DService> g4dService;
    private final ObjectProvider<ProcesosService> self;

    public ProcesosService(PlanService planService, PaisService paisService, AeropuertoService aeropuertoService, EventoService eventoService, EventoAeropuertoService eventoAeropuertoService,
                           PedidoService pedidoService, UsuarioService usuarioService, SesionService sesionService, ParametrosService parametrosService, DemoService demoService,
                           ObjectProvider<G4DService> g4dService, ObjectProvider<ProcesosService> self) {
        this.planService = planService;
        this.paisService = paisService;
        this.aeropuertoService = aeropuertoService;
        this.eventoService = eventoService;
        this.eventoAeropuertoService = eventoAeropuertoService;
        this.pedidoService = pedidoService;
        this.usuarioService = usuarioService;
        this.sesionService = sesionService;
        this.parametrosService = parametrosService;
        this.demoService = demoService;
        this.g4dService = g4dService;
        this.self = self;
    }

    // ---------- Proceso ----------
    // Lanza una pasada en segundo plano (si ya hay una esperando, no hace falta otra)
    public void lanzar() {
        try {
            self.getObject().procesarEnSegundoPlano();
        } catch (RuntimeException ignored) { /* cola llena: la siguiente pasada programada lo hará */ }
    }

    @Async("procesosExecutor")
    public void procesarEnSegundoPlano() {
        this.procesar();
    }

    @Scheduled(fixedDelay = 60000, initialDelay = 45000)
    public synchronized void procesar() {
        try {
            Set<String> espacios = new LinkedHashSet<>();
            espacios.add(Espacio.REAL);
            espacios.addAll(eventoAeropuertoService.espaciosConPendientes());
            espacios.addAll(pedidoService.espaciosConCancelaciones());
            espacios.addAll(eventoService.espaciosConAnulaciones());
            for (String espacio : espacios) g4dService.getObject().ejecutarSiLibre(espacio, () -> this.procesarEspacio(espacio));
            this.procesarUsuarios();
        } catch (Exception e) {
            System.out.printf("[*] PROCESO DE BAJAS OMITIDO: %s%n", e.getMessage());
        }
    }

    private void procesarEspacio(String espacio) {
        boolean cambioPorEvento = eventoService.aplicarAnulaciones(espacio) > 0;
        int cancelados = pedidoService.aplicarCancelaciones(espacio);
        for (EventoAeropuertoEntity evento : eventoAeropuertoService.aplicarPendientes(espacio)) {
            cambioPorEvento = true;
            if (evento.getTipo() == TipoEventoAeropuerto.DESIGNACION_SEDE) {
                int entregados = pedidoService.entregarEnSedeNueva(espacio, evento.getAeropuerto());
                if (entregados > 0) System.out.printf("[*] '%d' PEDIDOS ENTREGADOS EN LA NUEVA SEDE '%s'%n", entregados, evento.getAeropuerto().getCodigo());
            }
        }
        if (Espacio.REAL.equals(espacio)) this.procesarCatalogo();
        if (cambioPorEvento) {
            parametrosService.invalidar(); // las sedes pueden haber cambiado
            g4dService.getObject().programarReplanificacion(true, espacio);
        }
        if (cancelados > 0) g4dService.getObject().programarReplanificacion(false, espacio);
    }

    private void procesarCatalogo() {
        for (PlanEntity plan : planService.enBaja()) {
            if (planService.contarUsoEnOperacion(plan) > 0) continue;
            plan.setEstado(EstadoCatalogo.INACTIVO);
            planService.save(plan);
            System.out.printf("[*] PLAN DESACTIVADO! ('%s')%n", plan.getCodigo());
        }
        for (PaisEntity pais : paisService.enBaja()) {
            if (this.aeropuertosAbiertosDe(pais) > 0) continue;
            pais.setEstado(EstadoCatalogo.INACTIVO);
            paisService.save(pais);
            System.out.printf("[*] PAÍS DESACTIVADO! ('%s')%n", pais.getNombre());
        }
    }

    private long aeropuertosAbiertosDe(PaisEntity pais) {
        return aeropuertoService.findAll().stream().filter(a -> a.getPais().equals(pais) && Boolean.TRUE.equals(a.getAbierto())).count();
    }

    // Qué le falta a la baja de un usuario (null = ya se puede completar)
    private String pendienteDe(UsuarioEntity usuario) {
        if (usuario.getRol() == TipoUsuario.CLIENTE) {
            long enCurso = pedidoService.contarEnCursoDeCliente(usuario.getId());
            return enCurso > 0 ? "Espera que lleguen " + cantidad(enCurso, "pedido", "pedidos") + "." : null;
        }
        return g4dService.getObject().tieneTareasEnCurso(usuario.getCodigo()) ? "Espera que terminen sus tareas en proceso." : null;
    }

    private void procesarUsuarios() {
        LocalDateTime ahora = LocalDateTime.now();
        for (UsuarioEntity usuario : usuarioService.enBaja()) {
            boolean loPidioElCliente = usuario.getFechaHoraEliminacion() != null;
            if (loPidioElCliente && usuario.getFechaHoraEliminacion().isAfter(ahora)) continue; // aún puede reactivarla
            if (this.pendienteDe(usuario) != null) continue;
            sesionService.revocarTodas(usuario, null);
            if (loPidioElCliente) this.eliminar(usuario); else {
                usuario.setEnBaja(false);
                usuario.setEstado(EstadoUsuario.DISABLED);
                usuarioService.save(usuario);
                System.out.printf("[*] USUARIO DESHABILITADO! ('%s')%n", usuario.getCodigo());
            }
        }
    }

    // Sin pedidos, la cuenta se borra. Con pedidos se borran sus datos personales y los pedidos quedan como historial
    private void eliminar(UsuarioEntity usuario) {
        String codigo = usuario.getCodigo();
        if (usuarioService.contarPedidos(usuario) == 0) {
            usuarioService.delete(usuario);
        } else {
            usuario.setNombres("Cuenta eliminada");
            usuario.setApellidos(null);
            usuario.setCorreo(String.format("eliminada-%d@cuenta.invalid", usuario.getId()));
            usuario.setContrasenia(null);
            usuario.setEstado(EstadoUsuario.DISABLED);
            usuario.setEnBaja(false);
            usuario.setFechaHoraEliminacion(null);
            usuario.setEliminado(true);
            usuarioService.save(usuario);
        }
        System.out.printf("[*] CUENTA ELIMINADA! ('%s')%n", codigo);
    }

    // ---------- Solicitudes ----------
    // Un trabajador o administrador en baja termina lo suyo, pero no inicia nada nuevo
    public void validarCuentaActiva() {
        UsuarioPrincipal p = SesionActual.obtener().orElse(null);
        if (p == null) return;
        UsuarioEntity usuario = usuarioService.findById(p.id()).orElse(null);
        if (usuario == null || usuario.getEstado() == EstadoUsuario.DISABLED || Boolean.TRUE.equals(usuario.getEnBaja())) {
            throw new G4DException("Tu cuenta está en proceso de baja: no puedes iniciar tareas nuevas.");
        }
    }

    private static String quien() {
        return SesionActual.obtener().map(UsuarioPrincipal::codigo).orElse(null);
    }

    public GenericResponse cancelarPedido(String codigo) {
        String espacio = SesionActual.espacio();
        GenericResponse r = pedidoService.cancelar(codigo, espacio, g4dService.getObject().estaReplanificando(espacio));
        g4dService.getObject().programarReplanificacion(false, espacio);
        return r;
    }

    public GenericResponse cancelarPedidoDeCliente(String codigo, String codCliente) {
        String espacio = SesionActual.espacio();
        GenericResponse r = pedidoService.cancelarDeCliente(codigo, codCliente, espacio, g4dService.getObject().estaReplanificando(espacio));
        g4dService.getObject().programarReplanificacion(false, espacio);
        return r;
    }

    public GenericResponse anularEventoDeVuelo(String codigo) {
        String espacio = SesionActual.espacio();
        GenericResponse r = eventoService.anular(codigo, espacio, g4dService.getObject().estaReplanificando(espacio));
        g4dService.getObject().programarReplanificacion(true, espacio);
        return r;
    }

    public GenericResponse registrarEventoDeAeropuerto(EventoAeropuertoDTO dto) {
        String espacio = SesionActual.espacio();
        this.validarCuentaActiva();
        demoService.validarCupoDeEventos(espacio, G4DUtility.Convertor.toAdmissible(dto.getTipoEscenario(), TipoEscenario.class), 1);
        EventoAeropuertoEntity evento = eventoAeropuertoService.registrar(dto, espacio, quien());
        String nombre = EventoAeropuertoService.nombre(evento.getTipo()), cod = evento.getAeropuerto().getCodigo();
        if (evento.getTipoEscenario() == TipoEscenario.SIMULACION) {
            return new GenericResponse(true, String.format("%s de %s registrado para las próximas simulaciones.", nombre, cod));
        }
        boolean yaToca = !evento.getFechaHoraInicio().isAfter(LocalDateTime.now());
        if (yaToca) this.lanzar();
        g4dService.getObject().programarReplanificacion(true, espacio);
        return new GenericResponse(true, String.format(yaToca ? "%s de %s: en proceso." : "%s de %s: programado.", nombre, cod));
    }

    public GenericResponse anularEventoDeAeropuerto(String codigo) {
        String espacio = SesionActual.espacio();
        // Con el candado del espacio: así no se anula justo mientras se está aplicando
        EventoAeropuertoEntity[] anulado = new EventoAeropuertoEntity[1];
        if (!g4dService.getObject().ejecutarSiLibre(espacio, () -> anulado[0] = eventoAeropuertoService.anular(codigo, espacio))) {
            throw new G4DException("Hay una planificación en curso.");
        }
        if (anulado[0].getTipoEscenario() == TipoEscenario.OPERACION) g4dService.getObject().programarReplanificacion(true, espacio);
        return new GenericResponse(true, String.format("%s de %s: anulado.", EventoAeropuertoService.nombre(anulado[0].getTipo()), anulado[0].getAeropuerto().getCodigo()));
    }

    // --- Planes
    public GenericResponse desactivarPlan(String codigo) {
        PlanEntity plan = planService.requerir(codigo);
        if (plan.getEstado() != EstadoCatalogo.ACTIVO) throw new G4DException(String.format("El plan %s ya no está activo.", plan.getCodigo()));
        plan.setEstado(EstadoCatalogo.EN_BAJA);
        planService.save(plan);
        this.lanzar();
        return new GenericResponse(true, String.format("El plan %s se desactivará cuando aterricen sus vuelos con envíos.", plan.getCodigo()));
    }

    // Deshace una baja en proceso o vuelve a activar un plan desactivado
    public GenericResponse reactivarPlan(String codigo) {
        PlanEntity plan = planService.requerir(codigo);
        if (plan.getEstado() == EstadoCatalogo.ACTIVO) throw new G4DException(String.format("El plan %s ya está activo.", plan.getCodigo()));
        plan.setEstado(EstadoCatalogo.ACTIVO);
        planService.save(plan);
        return new GenericResponse(true, String.format("El plan %s se reactivó correctamente.", plan.getCodigo()));
    }

    // Eliminar solo lo quita de las vistas y libera su código: la limpieza lo borra cuando nada lo mencione
    public GenericResponse eliminarPlan(String codigo) {
        PlanEntity plan = planService.requerir(codigo);
        if (plan.getEstado() != EstadoCatalogo.INACTIVO) throw new G4DException(String.format("El plan %s todavía está activo.", plan.getCodigo()));
        plan.setHabilitado(false);
        planService.save(plan);
        return new GenericResponse(true, String.format("El plan %s se eliminó correctamente.", plan.getCodigo()));
    }

    // --- Aeropuertos
    public GenericResponse eliminarAeropuerto(String codigo) {
        AeropuertoEntity aeropuerto = aeropuertoService.requerir(codigo);
        if (Boolean.TRUE.equals(aeropuerto.getAbierto()) || Boolean.TRUE.equals(aeropuerto.getEsSede())) throw new G4DException(String.format("El aeropuerto %s todavía está abierto.", aeropuerto.getCodigo()));
        long planes = planService.findAll().stream().filter(p -> p.getOrigen().equals(aeropuerto) || p.getDestino().equals(aeropuerto)).count();
        if (planes > 0) throw new G4DException(String.format("El aeropuerto %s todavía tiene %s.", aeropuerto.getCodigo(), cantidad(planes, "plan de vuelo", "planes de vuelo")));
        aeropuerto.setHabilitado(false);
        aeropuertoService.save(aeropuerto);
        return new GenericResponse(true, String.format("El aeropuerto %s se eliminó correctamente.", aeropuerto.getCodigo()));
    }

    // --- Países
    public GenericResponse desactivarPais(String nombre) {
        PaisEntity pais = paisService.requerir(nombre);
        if (pais.getEstado() != EstadoCatalogo.ACTIVO) throw new G4DException(String.format("%s ya no está activo.", pais.getNombre()));
        int eventos = eventoAeropuertoService.cerrarAeropuertosDe(pais, quien()); // valida que quede una sede
        pais.setEstado(EstadoCatalogo.EN_BAJA);
        paisService.save(pais);
        this.lanzar();
        if (eventos > 0) g4dService.getObject().programarReplanificacion(true, Espacio.REAL);
        return new GenericResponse(true, eventos > 0 ? String.format("%s se desactivará cuando cierren sus aeropuertos.", pais.getNombre()) : String.format("%s se está desactivando.", pais.getNombre()));
    }

    public GenericResponse reactivarPais(String nombre) {
        PaisEntity pais = paisService.requerir(nombre);
        if (pais.getEstado() == EstadoCatalogo.ACTIVO) throw new G4DException(String.format("%s ya está activo.", pais.getNombre()));
        if (pais.getEstado() == EstadoCatalogo.EN_BAJA) eventoAeropuertoService.anularCierresDe(pais);
        pais.setEstado(EstadoCatalogo.ACTIVO);
        paisService.save(pais);
        return new GenericResponse(true, String.format("%s se reactivó correctamente.", pais.getNombre()));
    }

    public GenericResponse eliminarPais(String nombre) {
        PaisEntity pais = paisService.requerir(nombre);
        if (pais.getEstado() != EstadoCatalogo.INACTIVO) throw new G4DException(String.format("%s todavía está activo.", pais.getNombre()));
        long aeropuertos = aeropuertoService.contarHabilitadosDePais(pais.getId());
        if (aeropuertos > 0) throw new G4DException(String.format("%s todavía tiene %s.", pais.getNombre(), cantidad(aeropuertos, "aeropuerto", "aeropuertos")));
        pais.setHabilitado(false);
        paisService.save(pais);
        return new GenericResponse(true, String.format("%s se eliminó correctamente.", pais.getNombre()));
    }

    // --- Usuarios (lo valida GestionUsuarioService)
    public void darDeBaja(UsuarioEntity usuario) {
        usuario.setEnBaja(true);
        usuario.setFechaHoraEliminacion(null);
        usuarioService.save(usuario);
        this.lanzar();
    }

    // "1 envío" | "3 envíos"
    private static String cantidad(long n, String uno, String varios) {
        return n + " " + (n == 1 ? uno : varios);
    }

    // ---------- Panel global: lo que sigue en proceso ----------
    // 'titulo' es de qué se trata ("El plan X") y 'detalle' lo que espera: el panel los une en una frase
    private static String sujetoDe(TipoEventoAeropuerto tipo) {
        return switch (tipo) {
            case CIERRE -> "El cierre";
            case REAPERTURA -> "La reapertura";
            case DESIGNACION_SEDE -> "La designación de sede";
            case RETIRO_SEDE -> "El retiro de sede";
        };
    }

    private static Map<String, Object> fila(String clave, String tipo, String codigo, String titulo, String detalle) {
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("clave", clave);
        f.put("tipo", tipo);
        f.put("codigo", codigo);
        f.put("titulo", titulo);
        f.put("detalle", detalle);
        return f;
    }

    public String detalleDe(PlanEntity plan) {
        long uso = planService.contarUsoEnOperacion(plan);
        return uso > 0 ? "Espera que aterricen " + cantidad(uso, "envío", "envíos") + "." : "Terminará en un momento.";
    }

    public String detalleDe(UsuarioEntity usuario) {
        String pendiente = this.pendienteDe(usuario);
        return pendiente != null ? pendiente : "Terminará en un momento.";
    }

    public Map<String, Object> listar() {
        UsuarioPrincipal p = SesionActual.requerir();
        List<Map<String, Object>> procesos = new ArrayList<>();
        if (p.esTrabajador()) {
            for (EventoAeropuertoDTO e : eventoAeropuertoService.enProceso(p.espacio())) {
                TipoEventoAeropuerto tipo = TipoEventoAeropuerto.valueOf(e.getTipo());
                procesos.add(fila("evento-aeropuerto:" + e.getCodigo(), "EVENTO_AEROPUERTO", e.getCodigo(), sujetoDe(tipo) + " de " + e.getCodAeropuerto(),
                        e.getDetalle() != null ? e.getDetalle() : "Se aplicará en un momento."));
            }
            if (!p.esDemo()) planService.enBaja().forEach(x -> procesos.add(fila("plan:" + x.getCodigo(), "PLAN", x.getCodigo(), "El plan " + x.getCodigo(), this.detalleDe(x))));
        }
        if (p.rol() == TipoUsuario.ADMINISTRADOR && !p.esDemo()) {
            paisService.enBaja().forEach(x -> procesos.add(fila("pais:" + x.getNombre(), "PAIS", x.getNombre(), x.getNombre(),
                    "Espera que cierren " + cantidad(this.aeropuertosAbiertosDe(x), "aeropuerto", "aeropuertos") + ".")));
            usuarioService.enBaja().stream().filter(x -> x.getFechaHoraEliminacion() == null)
                    .forEach(x -> procesos.add(fila("usuario:" + x.getCodigo(), "USUARIO", x.getCodigo(), "La cuenta de " + x.getNombres(), this.detalleDe(x))));
        }
        Map<String, Object> respuesta = new LinkedHashMap<>();
        respuesta.put("procesos", procesos);
        return respuesta;
    }
}
