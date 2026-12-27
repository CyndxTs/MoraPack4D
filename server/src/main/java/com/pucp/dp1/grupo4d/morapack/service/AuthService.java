/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       AuthService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.model.dto.request.AccountDeletionRequest;
import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import com.pucp.dp1.grupo4d.morapack.service.model.PedidoService;
import com.pucp.dp1.grupo4d.morapack.service.model.ParametrosService;
import com.pucp.dp1.grupo4d.morapack.model.entity.ParametrosEntity;
import java.time.LocalDateTime;
import java.time.Duration;
import com.pucp.dp1.grupo4d.morapack.mapper.UsuarioMapper;
import com.pucp.dp1.grupo4d.morapack.model.dto.UsuarioDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.*;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.AuthenticationResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.PaisEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.SesionEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.UsuarioEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.VerificacionCorreoEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoUsuario;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.PropositoVerificacion;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoUsuario;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.security.*;
import com.pucp.dp1.grupo4d.morapack.service.model.PaisService;
import com.pucp.dp1.grupo4d.morapack.service.model.UsuarioService;
import com.pucp.dp1.grupo4d.morapack.util.G4DSecurity;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Flujos de autenticación:
 *  - Correo + contraseña, Google (ID token), registro de CLIENTE con código de 6 dígitos, recuperación de contraseña.
 *  - Cada inicio de sesión crea una SESION (12 h, por dispositivo) y devuelve un token de acceso de 10 min + token de refresco.
 */
@Service
public class AuthService {
    private final UsuarioService usuarioService;
    private final PaisService paisService;
    private final SesionService sesionService;
    private final JwtService jwtService;
    private final VerificacionService verificacionService;
    private final GoogleService googleService;
    private final UsuarioMapper usuarioMapper;
    private final ParametrosService parametrosService;
    private final DemoService demoService;
    private final PedidoService pedidoService;
    public static final int DIAS_PARA_REACTIVAR = 7;

    public AuthService(UsuarioService usuarioService, PaisService paisService, SesionService sesionService, JwtService jwtService,
                       VerificacionService verificacionService, GoogleService googleService, UsuarioMapper usuarioMapper,
                       ParametrosService parametrosService, DemoService demoService, PedidoService pedidoService) {
        this.usuarioService = usuarioService;
        this.paisService = paisService;
        this.sesionService = sesionService;
        this.jwtService = jwtService;
        this.verificacionService = verificacionService;
        this.googleService = googleService;
        this.usuarioMapper = usuarioMapper;
        this.parametrosService = parametrosService;
        this.demoService = demoService;
        this.pedidoService = pedidoService;
    }

    // ---------- Sesión ----------
    private AuthenticationResponse abrirSesion(UsuarioEntity usuario, String dispositivo, String mensaje) {
        if (usuario.getEstado() == EstadoUsuario.DISABLED) throw new G4DException("La cuenta está deshabilitada. Contacta a un administrador.");
        return this.abrirSesion(usuario, dispositivo, Espacio.REAL, mensaje);
    }

    private AuthenticationResponse abrirSesion(UsuarioEntity usuario, String dispositivo, String espacio, String mensaje) {
        SesionService.SesionIniciada iniciada = sesionService.iniciar(usuario, dispositivo, espacio);
        AuthenticationResponse response = this.respuestaConTokens(usuario, iniciada.sesion(), mensaje);
        response.setTokenRefresco(iniciada.tokenRefresco());
        return response;
    }

    private AuthenticationResponse respuestaConTokens(UsuarioEntity usuario, SesionEntity sesion, String mensaje) {
        long expiraSesion = SesionService.epochMs(sesion.getFechaHoraExpiracion());
        long expiraAcceso = Math.min(System.currentTimeMillis() + JwtService.DURACION_ACCESO_MS, expiraSesion);
        AuthenticationResponse response = new AuthenticationResponse(true, mensaje, usuarioMapper.toDTO(usuario));
        response.setTokenAcceso(jwtService.emitir(usuario, sesion.getId(), sesion.getEspacio(), expiraAcceso));
        response.setExpiraAcceso(expiraAcceso);
        response.setExpiraSesion(expiraSesion);
        if (Espacio.esDemo(sesion.getEspacio())) response.setCodigoDemo(sesion.getEspacio());
        ParametrosEntity parametros = parametrosService.vigentes();
        response.setVerificarSalud(parametros == null || !Boolean.FALSE.equals(parametros.getVerificarSalud()));
        return response;
    }

    public AuthenticationResponse iniciarSesion(SignInRequest request, String dispositivo) {
        String correo = UsuarioService.normalizarCorreo(request.getCorreo());
        String contrasenia = request.getContrasenia();
        if (correo == null || contrasenia == null || contrasenia.isEmpty()) throw new G4DException("Ingresa tu correo y tu contraseña.");
        UsuarioEntity usuario = usuarioService.findByCorreo(correo).orElse(null);
        if (usuario != null && !usuario.tieneContrasenia()) {
            throw new G4DException("Esta cuenta se creó con Google. Ingresa con Google o usa \"¿Olvidaste tu contraseña?\" para crear una.");
        }
        if (usuario == null) throw new G4DException("Correo o contraseña incorrectos.");
        boolean esDemo = Boolean.TRUE.equals(usuario.getEsDemo());
        if (!esDemo) validarBloqueo(usuario);
        if (!G4DSecurity.verificar(contrasenia, usuario.getContrasenia())) {
            // La contraseña de las cuentas demo es pública: bloquearlas solo perjudicaría a los demás visitantes
            if (!esDemo) this.registrarFallo(usuario);
            throw new G4DException("Correo o contraseña incorrectos.");
        }
        if (usuario.getIntentosFallidos() != 0 || usuario.getFechaHoraBloqueo() != null) {
            usuario.setIntentosFallidos(0);
            usuario.setFechaHoraBloqueo(null);
            usuarioService.save(usuario);
        }
        if (!esDemo) return this.abrirSesion(usuario, dispositivo, "Sesión iniciada!");
        if (usuario.getEstado() == EstadoUsuario.DISABLED) throw new G4DException("Esta cuenta demo no está disponible.");
        String espacio = demoService.entrar(usuario, request.getCodigoDemo(), dispositivo);
        return this.abrirSesion(usuario, dispositivo, espacio, "Bienvenido a la demo!");
    }

    // ---------- Intentos fallidos (límite y espera en PARAMETROS) ----------
    private static void validarBloqueo(UsuarioEntity usuario) {
        LocalDateTime hasta = usuario.getFechaHoraBloqueo();
        if (hasta == null || !hasta.isAfter(LocalDateTime.now())) return;
        long minutos = Math.max(1, (Duration.between(LocalDateTime.now(), hasta).getSeconds() + 59) / 60);
        throw new G4DException(String.format("Demasiados intentos fallidos. Vuelve a intentar en %d minuto(s).", minutos));
    }

    private void registrarFallo(UsuarioEntity usuario) {
        ParametrosEntity p = parametrosService.vigentes();
        int maximo = (p != null) ? p.getMaxFallosSesion() : 5, espera = (p != null) ? p.getMinutosBloqueoSesion() : 15;
        int fallos = usuario.getIntentosFallidos() + 1;
        boolean bloquear = fallos >= maximo;
        usuario.setIntentosFallidos(bloquear ? 0 : fallos);
        usuario.setFechaHoraBloqueo(bloquear ? LocalDateTime.now().plusMinutes(espera) : null);
        usuarioService.save(usuario);
        if (bloquear) throw new G4DException(String.format("Demasiados intentos fallidos. Vuelve a intentar en %d minuto(s).", espera));
    }

    // Cuentas iniciales del seed (demo y del equipo): sus correos no se verificaron, así que nadie puede tomarlas
    // recuperando la contraseña o entrando con Google
    private static final java.util.List<String> DOMINIOS_SIN_RECUPERACION = java.util.List.of("@morapack4d.com", "@cdx.com");

    private static boolean sinRecuperacion(String correo) {
        return correo != null && DOMINIOS_SIN_RECUPERACION.stream().anyMatch(correo::endsWith);
    }

    // Token de acceso nuevo para la misma sesión (no extiende las 12 h). Lee rol y código actuales de la BD.
    public AuthenticationResponse refrescar(RefreshRequest request) {
        SesionEntity sesion = sesionService.validarRefresco(request.getTokenRefresco());
        AuthenticationResponse response = this.respuestaConTokens(sesion.getUsuario(), sesion, "Acceso renovado!");
        response.setTokenRefresco(request.getTokenRefresco());
        return response;
    }

    public GenericResponse cerrarSesion(SignOutRequest request) {
        sesionService.revocar(request.getTokenRefresco());
        return new GenericResponse(true, "Sesión cerrada!");
    }

    // ---------- Registro (solo CLIENTE) ----------
    public AuthenticationResponse registrar(SignUpRequest request) {
        String nombres = UsuarioService.validarNombre(request.getNombres(), "nombres");
        String apellidos = UsuarioService.validarNombreOpcional(request.getApellidos(), "apellidos");
        String correo = UsuarioService.validarCorreo(request.getCorreo());
        UsuarioService.validarContrasenia(request.getContrasenia(), request.getConfirmacion());
        if (G4DUtility.Convertor.toAdmissible(request.getPais()) == null) throw new G4DException("Selecciona tu país.");
        if (!Boolean.TRUE.equals(request.getAceptaTerminos())) throw new G4DException("Debes aceptar los términos y la política de privacidad.");
        PaisEntity pais = paisService.obtenerParaUsuario(request.getPais());
        if (sinRecuperacion(correo)) throw new G4DException("Ese correo no se puede registrar. Usa otro.");
        if (usuarioService.existsByCorreo(correo)) throw new G4DException("Ese correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña.");
        String hash = G4DSecurity.hashear(request.getContrasenia());
        int segundos = verificacionService.solicitar(correo, PropositoVerificacion.REGISTRO, v -> {
            v.setNombres(nombres);
            v.setApellidos(apellidos);
            v.setContrasenia(hash);
            v.setPais(pais);
        });
        AuthenticationResponse response = new AuthenticationResponse(true, String.format("Te enviamos un código de 6 dígitos a %s.", correo));
        response.setCorreo(correo);
        response.setSegundosParaReenvio(segundos);
        return response;
    }

    // Código correcto: recién aquí se crea el USUARIO (CLIENTE) y se inicia sesión
    public AuthenticationResponse verificarRegistro(CodeVerificationRequest request, String dispositivo) {
        String correo = UsuarioService.validarCorreo(request.getCorreo());
        VerificacionCorreoEntity v = verificacionService.verificar(correo, PropositoVerificacion.REGISTRO, request.getCodigo());
        if (usuarioService.existsByCorreo(correo)) {
            verificacionService.consumir(v);
            throw new G4DException("Ese correo ya tiene una cuenta. Inicia sesión.");
        }
        UsuarioEntity usuario = usuarioService.crear(v.getNombres(), v.getApellidos(), correo, v.getContrasenia(), v.getPais(), TipoUsuario.CLIENTE);
        verificacionService.consumir(v);
        return this.abrirSesion(usuario, dispositivo, "¡Cuenta creada! Bienvenido a MoraPack4D.");
    }

    public AuthenticationResponse reenviarCodigo(CodeResendRequest request) {
        String correo = UsuarioService.validarCorreo(request.getCorreo());
        PropositoVerificacion proposito = G4DUtility.Convertor.toAdmissible(request.getProposito(), PropositoVerificacion.class);
        if (proposito == null) throw new G4DException("Propósito de verificación inválido.");
        if (proposito == PropositoVerificacion.RECUPERACION && (sinRecuperacion(correo) || !usuarioService.existsByCorreo(correo))) {
            AuthenticationResponse r = new AuthenticationResponse(true, "Si el correo está registrado, te enviamos un código nuevo.");
            r.setCorreo(correo);
            r.setSegundosParaReenvio(VerificacionService.SEGUNDOS_REENVIO);
            return r;
        }
        int segundos = verificacionService.reenviar(correo, proposito);
        AuthenticationResponse response = new AuthenticationResponse(true, "Te enviamos un código nuevo.");
        response.setCorreo(correo);
        response.setSegundosParaReenvio(segundos);
        return response;
    }

    // ---------- Recuperación de contraseña ----------
    public AuthenticationResponse olvideContrasenia(PasswordForgotRequest request) {
        String correo = UsuarioService.validarCorreo(request.getCorreo());
        int segundos = VerificacionService.SEGUNDOS_REENVIO;
        if (!sinRecuperacion(correo) && usuarioService.existsByCorreo(correo)) {
            segundos = verificacionService.solicitar(correo, PropositoVerificacion.RECUPERACION, null);
        } else {
            System.out.printf("[*] RECUPERACIÓN PEDIDA PARA UN CORREO NO REGISTRADO ('%s')%n", correo);
        }
        AuthenticationResponse response = new AuthenticationResponse(true, "Si el correo está registrado, te enviamos un código de 6 dígitos.");
        response.setCorreo(correo);
        response.setSegundosParaReenvio(segundos);
        return response;
    }

    // Nueva contraseña: cierra todas las sesiones anteriores e inicia una nueva en este dispositivo
    public AuthenticationResponse restablecerContrasenia(PasswordResetRequest request, String dispositivo) {
        String correo = UsuarioService.validarCorreo(request.getCorreo());
        UsuarioService.validarContrasenia(request.getContrasenia(), request.getConfirmacion());
        VerificacionCorreoEntity v = verificacionService.verificar(correo, PropositoVerificacion.RECUPERACION, request.getCodigo());
        UsuarioEntity usuario = usuarioService.findByCorreo(correo).orElseThrow(() -> new G4DException("El código no es válido o ya expiró. Solicita uno nuevo."));
        usuario.setContrasenia(G4DSecurity.hashear(request.getContrasenia()));
        usuarioService.save(usuario);
        verificacionService.consumir(v);
        sesionService.revocarTodas(usuario, null);
        return this.abrirSesion(usuario, dispositivo, "Contraseña actualizada. Sesión iniciada!");
    }

    // ---------- Google ----------
    // Correo existente: entra sin contraseña. Correo nuevo: se crea un CLIENTE (Google no da el país: se pide la primera vez).
    public AuthenticationResponse google(GoogleSignInRequest request, String dispositivo) {
        GoogleService.CuentaGoogle cuenta = googleService.verificar(request.getCredencial());
        String correo = UsuarioService.normalizarCorreo(cuenta.correo());
        if (sinRecuperacion(correo)) throw new G4DException("Esta cuenta solo puede ingresar con su correo y contraseña.");
        UsuarioEntity existente = usuarioService.findByCorreo(correo).orElse(null);
        if (existente != null) return this.abrirSesion(existente, dispositivo, "Sesión iniciada con Google!");
        // Cuenta nueva: Google da nombres (y quizá apellidos). Solo se pide país + aceptar términos; la cuenta se crea al confirmar.
        String nombres = G4DUtility.Convertor.toAdmissible(cuenta.nombres(), correo.substring(0, correo.indexOf('@')));
        String apellidos = cuenta.apellidos();
        String pais = G4DUtility.Convertor.toAdmissible(request.getPais());
        if (pais == null || !Boolean.TRUE.equals(request.getAceptaTerminos())) {
            UsuarioDTO parcial = new UsuarioDTO();
            parcial.setCorreo(correo);
            parcial.setNombres(nombres);
            parcial.setApellidos(apellidos);
            AuthenticationResponse response = new AuthenticationResponse(true, "Elige tu país para crear tu cuenta.", parcial);
            response.setRequiereDatos(true);
            response.setCorreo(correo);
            return response;
        }
        String n = (nombres.length() > 60) ? nombres.substring(0, 60) : nombres;
        String a = (apellidos != null && apellidos.length() > 60) ? apellidos.substring(0, 60) : apellidos;
        UsuarioEntity usuario = usuarioService.crear(n, a, correo, null, paisService.obtenerParaUsuario(pais), TipoUsuario.CLIENTE);
        return this.abrirSesion(usuario, dispositivo, "¡Cuenta creada con Google! Bienvenido a MoraPack4D.");
    }

    // ---------- Mi cuenta ----------
    private UsuarioEntity usuarioActual() {
        UsuarioPrincipal principal = SesionActual.requerir();
        return usuarioService.findById(principal.id()).orElseThrow(() -> new G4DException("La cuenta ya no existe."));
    }

    public AuthenticationResponse miCuenta() {
        return new AuthenticationResponse(true, "Cuenta obtenida!", usuarioMapper.toDTO(this.usuarioActual()));
    }

    @Transactional
    public AuthenticationResponse actualizarPerfil(ProfileUpdateRequest request) {
        UsuarioEntity usuario = this.usuarioActual();
        usuario.setNombres(UsuarioService.validarNombre(request.getNombres(), "nombres"));
        usuario.setApellidos(UsuarioService.validarNombreOpcional(request.getApellidos(), "apellidos"));
        if (G4DUtility.Convertor.toAdmissible(request.getPais()) == null) throw new G4DException("Selecciona tu país.");
        usuario.setPais(paisService.obtenerParaUsuario(request.getPais()));
        usuarioService.save(usuario);
        return new AuthenticationResponse(true, "Tus datos se actualizaron correctamente.", usuarioMapper.toDTO(usuario));
    }

    // Con contraseña: exige la actual. Sin contraseña (cuenta de Google): la define sin pedir la actual.
    // Las demás sesiones del usuario se cierran; la de este dispositivo sigue.
    public AuthenticationResponse cambiarContrasenia(PasswordChangeRequest request) {
        UsuarioPrincipal principal = SesionActual.requerir();
        UsuarioEntity usuario = this.usuarioActual();
        boolean teniaContrasenia = usuario.tieneContrasenia();
        if (teniaContrasenia && !G4DSecurity.verificar(request.getContraseniaActual(), usuario.getContrasenia())) {
            throw new G4DException("La contraseña actual no es correcta.");
        }
        UsuarioService.validarContrasenia(request.getContrasenia(), request.getConfirmacion());
        if (teniaContrasenia && G4DSecurity.verificar(request.getContrasenia(), usuario.getContrasenia())) {
            throw new G4DException("La nueva contraseña debe ser distinta de la actual.");
        }
        usuario.setContrasenia(G4DSecurity.hashear(request.getContrasenia()));
        usuarioService.save(usuario);
        sesionService.revocarTodas(usuario, principal.idSesion());
        return new AuthenticationResponse(true, teniaContrasenia ? "Tu contraseña se actualizó correctamente." : "Tu contraseña se creó correctamente.", usuarioMapper.toDTO(usuario));
    }

    // ---------- Eliminar mi cuenta (solo CLIENTE): 7 días para reactivarla y luego se elimina en lote ----------
    private UsuarioEntity clienteActual() {
        UsuarioEntity usuario = this.usuarioActual();
        if (usuario.getRol() != TipoUsuario.CLIENTE) throw new G4DException("Solo las cuentas de cliente se pueden eliminar desde aquí.");
        return usuario;
    }

    // Cuenta de Google sin contraseña: se confirma con un código enviado a su correo
    public AuthenticationResponse solicitarCodigoDeEliminacion() {
        UsuarioEntity usuario = this.clienteActual();
        int segundos = verificacionService.solicitar(usuario.getCorreo(), PropositoVerificacion.ELIMINACION, null);
        AuthenticationResponse response = new AuthenticationResponse(true, String.format("Te enviamos un código de 6 dígitos a %s.", usuario.getCorreo()));
        response.setCorreo(usuario.getCorreo());
        response.setSegundosParaReenvio(segundos);
        return response;
    }

    public AuthenticationResponse eliminarCuenta(AccountDeletionRequest request) {
        UsuarioEntity usuario = this.clienteActual();
        if (usuario.getFechaHoraEliminacion() != null) throw new G4DException("Ya solicitaste eliminar tu cuenta.");
        if (usuario.tieneContrasenia()) {
            if (request.getContrasenia() == null || !G4DSecurity.verificar(request.getContrasenia(), usuario.getContrasenia())) throw new G4DException("La contraseña no es correcta.");
        } else {
            verificacionService.consumir(verificacionService.verificar(usuario.getCorreo(), PropositoVerificacion.ELIMINACION, request.getCodigo()));
        }
        usuario.setEnBaja(true);
        usuario.setFechaHoraEliminacion(LocalDateTime.now().plusDays(DIAS_PARA_REACTIVAR));
        usuarioService.save(usuario);
        long enCurso = pedidoService.contarEnCursoDeCliente(usuario.getId());
        return new AuthenticationResponse(true, String.format("Tu cuenta se eliminará en %d días. Puedes reactivarla hasta entonces.%s", DIAS_PARA_REACTIVAR,
                enCurso > 0 ? " Tus pedidos en curso se entregarán con normalidad." : ""), usuarioMapper.toDTO(usuario));
    }

    public AuthenticationResponse reactivarCuenta() {
        UsuarioEntity usuario = this.clienteActual();
        if (usuario.getFechaHoraEliminacion() == null) throw new G4DException("Tu cuenta no está en proceso de eliminación.");
        usuario.setEnBaja(false);
        usuario.setFechaHoraEliminacion(null);
        usuarioService.save(usuario);
        return new AuthenticationResponse(true, "Tu cuenta sigue activa!", usuarioMapper.toDTO(usuario));
    }
}
