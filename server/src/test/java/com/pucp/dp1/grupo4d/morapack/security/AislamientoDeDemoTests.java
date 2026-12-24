package com.pucp.dp1.grupo4d.morapack.security;

import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoUsuario;
import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

// Una demo no puede tocar los datos reales ni escuchar a otros. No usa BD ni levanta el server.
class AislamientoDeDemoTests {
    private static final String DEMO = "DEMO-ABCDEFGHJK", OTRA = "DEMO-ZZZZZZZZZZ";

    @Test
    void ningunRolDemoPuedeModificarElSistema() {
        List<String> prohibidas = List.of("/api/usuarios/crear", "/api/usuarios/cambiar-rol", "/api/usuarios/cambiar-estado", "/api/operation-purge", "/api/exportation-send",
                "/api/planes/deshabilitar", "/api/planes/reactivar", "/api/planes/eliminar", "/api/paises/deshabilitar", "/api/paises/eliminar", "/api/aeropuertos/eliminar",
                "/api/auth/mi-cuenta/perfil", "/api/auth/mi-cuenta/contrasenia", "/api/auth/mi-cuenta/eliminar", "/api/una-ruta-nueva");
        for (TipoUsuario rol : TipoUsuario.values()) {
            for (String ruta : prohibidas) assertFalse(DemoFilter.permitido(rol, ruta), rol + " no debería poder usar " + ruta);
        }
    }

    @Test
    void elAdministradorDemoSoloMira() {
        assertTrue(DemoFilter.permitido(TipoUsuario.ADMINISTRADOR, "/api/parametros"));
        assertFalse(DemoFilter.permitido(TipoUsuario.ADMINISTRADOR, "/api/importation-init"));
        assertFalse(DemoFilter.permitido(TipoUsuario.ADMINISTRADOR, "/api/eventos-aeropuerto/registrar"));
        assertFalse(DemoFilter.permitido(TipoUsuario.ADMINISTRADOR, "/api/eventos-aeropuerto/anular"));
        assertFalse(DemoFilter.permitido(TipoUsuario.ADMINISTRADOR, "/api/aeropuertos/eliminar"));
    }

    @Test
    void elTrabajadorDemoGuardaPedidosYEventos() {
        assertTrue(DemoFilter.permitido(TipoUsuario.TRABAJADOR, "/api/importation-init"));
        assertTrue(DemoFilter.permitido(TipoUsuario.TRABAJADOR, "/api/importation-init-file"));
        assertFalse(DemoFilter.permitido(TipoUsuario.TRABAJADOR, "/api/eventos-aeropuerto/registrar"));
        assertTrue(DemoFilter.permitido(TipoUsuario.TRABAJADOR, "/api/eventos"));
        assertFalse(DemoFilter.permitido(TipoUsuario.TRABAJADOR, "/api/cliente/pedidos/registrar"));
    }

    @Test
    void cadaDemoEscuchaSoloLoSuyo() {
        UsuarioPrincipal demo = new UsuarioPrincipal(1, "TRA0001", TipoUsuario.TRABAJADOR, 1L, DEMO);
        UsuarioPrincipal real = new UsuarioPrincipal(2, "TRA0002", TipoUsuario.TRABAJADOR, 2L, Espacio.REAL);
        assertTrue(StompAuthInterceptor.puedeSuscribirse(demo, Espacio.topico(DEMO, "/topic/operation")));
        assertFalse(StompAuthInterceptor.puedeSuscribirse(demo, Espacio.topico(OTRA, "/topic/operation")));
        assertFalse(StompAuthInterceptor.puedeSuscribirse(demo, "/topic/operation"));
        assertTrue(StompAuthInterceptor.puedeSuscribirse(real, "/topic/operation"));
        assertFalse(StompAuthInterceptor.puedeSuscribirse(real, Espacio.topico(DEMO, "/topic/operation")));
    }

    @Test
    void elCodigoDeDemoNoSePuedeInventarConOtroFormato() {
        for (int i = 0; i < 50; i++) assertTrue(Espacio.esCodigoValido(Espacio.nuevoCodigo()));
        for (String malo : new String[]{null, "", "REAL", "DEMO-", "DEMO-abcdefghjk", "DEMO-ABCDEFGHJK' OR 1=1"}) assertFalse(Espacio.esCodigoValido(malo));
        assertEquals("TRA0001@" + DEMO, Espacio.duenio("TRA0001", DEMO));
        assertEquals("TRA0002", Espacio.duenio("TRA0002", Espacio.REAL));
    }
}
