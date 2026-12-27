/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       GestionUsuarioService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.mapper.UsuarioMapper;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.RoleChangeRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.UserCodeRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.UserCreateRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.UserStateRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.AuthenticationResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.UsuarioEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoUsuario;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoUsuario;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.security.SesionActual;
import com.pucp.dp1.grupo4d.morapack.security.SesionService;
import com.pucp.dp1.grupo4d.morapack.security.UsuarioPrincipal;
import com.pucp.dp1.grupo4d.morapack.service.model.PaisService;
import com.pucp.dp1.grupo4d.morapack.service.model.UsuarioService;
import com.pucp.dp1.grupo4d.morapack.util.G4DSecurity;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Gestión de usuarios por el administrador (uno a la vez; ya no hay importación por archivo).
 * El administrador no puede cambiar su propio rol, deshabilitarse ni eliminarse (evita quedarse sin acceso).
 */
@Service
public class GestionUsuarioService {
    private final UsuarioService usuarioService;
    private final PaisService paisService;
    private final SesionService sesionService;
    private final UsuarioMapper usuarioMapper;
    private final ProcesosService procesosService;
    private final com.pucp.dp1.grupo4d.morapack.service.model.PedidoService pedidoService;
    private final org.springframework.beans.factory.ObjectProvider<G4DService> g4dService;

    public GestionUsuarioService(ProcesosService procesosService, UsuarioService usuarioService, PaisService paisService, SesionService sesionService, UsuarioMapper usuarioMapper,
                                 com.pucp.dp1.grupo4d.morapack.service.model.PedidoService pedidoService, org.springframework.beans.factory.ObjectProvider<G4DService> g4dService) {
        this.procesosService = procesosService;
        this.usuarioService = usuarioService;
        this.paisService = paisService;
        this.sesionService = sesionService;
        this.usuarioMapper = usuarioMapper;
        this.pedidoService = pedidoService;
        this.g4dService = g4dService;
    }

    // Reglas: nadie con tareas en proceso (importaciones, simulaciones, reportes) se deshabilita ni cambia de rol;
    // un cliente con pedidos en curso tampoco (dejaría de ser dueño de pedidos que aún viajan)
    private void validarSinTareas(UsuarioEntity usuario, String accion) {
        if (g4dService.getObject().tieneTareasEnCurso(usuario.getCodigo())) {
            throw new G4DException(String.format("No se puede %s '%s': tiene tareas en proceso. Espera a que terminen.", accion, usuario.getCodigo()));
        }
    }

    private void validarSinPedidosEnCurso(UsuarioEntity usuario, String accion) {
        if (usuario.getRol() != TipoUsuario.CLIENTE) return;
        long enCurso = pedidoService.contarEnCursoDeCliente(usuario.getId());
        if (enCurso > 0) {
            throw new G4DException(String.format("No se puede %s '%s': tiene %d pedido(s) en curso.", accion, usuario.getCodigo(), enCurso));
        }
    }

    private UsuarioEntity buscar(String codigo) {
        String c = G4DUtility.Convertor.toAdmissible(codigo);
        if (c == null) throw new G4DException("Indica el código del usuario.");
        return usuarioService.findByCodigo(c.trim()).orElseThrow(() -> new G4DException(String.format("El usuario ('%s') no existe.", codigo)));
    }

    private static void noSobreSiMismo(UsuarioEntity usuario, String accion) {
        UsuarioPrincipal yo = SesionActual.requerir();
        if (yo.id().equals(usuario.getId())) throw new G4DException(String.format("No puedes %s tu propia cuenta.", accion));
    }

    private static void noSobreDemo(UsuarioEntity usuario) {
        if (Boolean.TRUE.equals(usuario.getEsDemo())) throw new G4DException("Las cuentas demo no se modifican: se activan o desactivan con \"Activar demo\" en Parámetros.");
    }

    private static TipoUsuario rol(String valor) {
        TipoUsuario rol = G4DUtility.Convertor.toAdmissible(valor, TipoUsuario.class);
        if (rol == null) throw new G4DException("Selecciona un rol válido.");
        return rol;
    }

    public AuthenticationResponse crear(UserCreateRequest request) {
        String nombres = UsuarioService.validarNombre(request.getNombres(), "nombres");
        String apellidos = UsuarioService.validarNombreOpcional(request.getApellidos(), "apellidos");
        String correo = UsuarioService.validarCorreo(request.getCorreo());
        UsuarioService.validarContrasenia(request.getContrasenia(), request.getConfirmacion());
        if (G4DUtility.Convertor.toAdmissible(request.getPais()) == null) throw new G4DException("Selecciona el país.");
        UsuarioEntity usuario = usuarioService.crear(nombres, apellidos, correo, G4DSecurity.hashear(request.getContrasenia()),
                paisService.obtenerParaUsuario(request.getPais()), rol(request.getRol()));
        return new AuthenticationResponse(true, String.format("El usuario %s se creó correctamente.", usuario.getCodigo()), usuarioMapper.toDTO(usuario));
    }

    // El código se reasigna con el siguiente libre del rol destino (misma transacción). Sus tokens se renuevan con el rol nuevo.
    public AuthenticationResponse cambiarRol(RoleChangeRequest request) {
        UsuarioEntity usuario = this.buscar(request.getCodigo());
        noSobreSiMismo(usuario, "cambiar el rol de");
        noSobreDemo(usuario);
        if (Boolean.TRUE.equals(usuario.getEnBaja()) || usuario.getEstado() == EstadoUsuario.DISABLED) throw new G4DException(String.format("La cuenta de %s está en baja.", usuario.getNombres()));
        validarSinTareas(usuario, "cambiar el rol de");
        if (rol(request.getRol()) != usuario.getRol()) validarSinPedidosEnCurso(usuario, "cambiar el rol de");
        UsuarioEntity actualizado = usuarioService.cambiarRol(usuario.getId(), rol(request.getRol()), sesionService::invalidarTokens);
        return new AuthenticationResponse(true, String.format("%s ahora es %s, con el código %s.", actualizado.getNombres(), actualizado.getRol().name().toLowerCase(), actualizado.getCodigo()), usuarioMapper.toDTO(actualizado));
    }

    // DISABLED solicita la baja: la cuenta termina lo que tiene en curso y el proceso de bajas la deshabilita y cierra sus
    // sesiones. Cualquier otro valor la reactiva (o deshace la baja en proceso).
    public AuthenticationResponse cambiarEstado(UserStateRequest request) {
        UsuarioEntity usuario = this.buscar(request.getCodigo());
        noSobreDemo(usuario);
        boolean deshabilitar = EstadoUsuario.DISABLED.toString().equalsIgnoreCase(String.valueOf(request.getEstado()).trim());
        if (deshabilitar) {
            noSobreSiMismo(usuario, "deshabilitar");
            if (usuario.getEstado() == EstadoUsuario.DISABLED || Boolean.TRUE.equals(usuario.getEnBaja())) throw new G4DException(String.format("El usuario '%s' ya está en baja.", usuario.getCodigo()));
            if (usuario.getRol() == TipoUsuario.ADMINISTRADOR && !usuarioService.hayOtroAdministrador(usuario.getId())) throw new G4DException("Debe quedar al menos un administrador.");
            procesosService.darDeBaja(usuario);
            return new AuthenticationResponse(true, String.format("La cuenta de %s se deshabilitará cuando termine lo que tiene en curso.", usuario.getNombres()), usuarioMapper.toDTO(usuario));
        }
        if (usuario.getFechaHoraEliminacion() != null) throw new G4DException(String.format("%s pidió eliminar su cuenta.", usuario.getNombres()));
        usuario.setEnBaja(false);
        if (usuario.getEstado() == EstadoUsuario.DISABLED) usuario.setEstado(EstadoUsuario.OFFLINE);
        usuarioService.save(usuario);
        return new AuthenticationResponse(true, String.format("La cuenta de %s se habilitó correctamente.", usuario.getNombres()), usuarioMapper.toDTO(usuario));
    }
}
