/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       DemoFilter.java
 [**/

package com.pucp.dp1.grupo4d.morapack.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ErrorResponse;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoUsuario;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.util.Set;

/**
 * Cuentas demo: todo lo que no esté en estas listas se rechaza (también lo que se agregue después a la API).
 *  - Administrador demo: solo consulta (ni aeropuertos ni sus eventos).
 *  - Trabajador demo: además guarda pedidos y eventos de vuelo en su espacio, replanifica, simula y genera reportes.
 *  - Cliente demo: sus pedidos y su simulación de entrega.
 * Que los datos guardados caigan en el espacio del visitante lo garantizan los servicios: lo toman de la sesión.
 */
public class DemoFilter extends OncePerRequestFilter {
    private static final Set<String> CONSULTA = Set.of(
            "/api", "/api/health", "/api/task-list",
            "/api/auth/mi-cuenta", "/api/auth/refrescar", "/api/auth/cerrar-sesion", "/api/auth/iniciar-sesion",
            "/api/paises", "/api/paises/listar", "/api/paises/filtrar", "/api/paises/buscar", "/api/paises/continentes",
            "/api/aeropuertos", "/api/aeropuertos/listar", "/api/aeropuertos/filtrar", "/api/aeropuertos/buscar",
            "/api/parametros", "/api/procesos/listar");
    private static final Set<String> ADMINISTRADOR = Set.of(
            "/api/usuarios/listar", "/api/usuarios/filtrar", "/api/demos/listar",
            "/api/eventos-aeropuerto/buscar");
    private static final Set<String> TRABAJADOR = Set.of(
            "/api/importation-init", "/api/importation-init-file",
            "/api/simulation-init", "/api/simulation-stop", "/api/simulation-state", "/api/simulation-forget",
            "/api/operation-current", "/api/operation-replanificate", "/api/operation-schedule", "/api/operation-schedule-cancel",
            "/api/exportation-init", "/api/exportation-preview", "/api/exportation-download", "/api/exportation-delete",
            "/api/pedidos", "/api/pedidos/listar", "/api/pedidos/filtrar", "/api/pedidos/cancelar",
            "/api/planes", "/api/planes/listar", "/api/planes/buscar",
            "/api/eventos", "/api/eventos/listar", "/api/eventos/buscar", "/api/eventos/deshabilitar",
            "/api/eventos-aeropuerto/buscar",
            "/api/clientes", "/api/clientes/listar", "/api/clientes/filtrar");

    private final ObjectMapper objectMapper;

    public DemoFilter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    static boolean permitido(TipoUsuario rol, String ruta) {
        if (!ruta.startsWith("/api") || CONSULTA.contains(ruta)) return true;
        return switch (rol) {
            case ADMINISTRADOR -> ADMINISTRADOR.contains(ruta);
            case TRABAJADOR -> TRABAJADOR.contains(ruta);
            case CLIENTE -> ruta.startsWith("/api/cliente/");
        };
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        UsuarioPrincipal principal = SesionActual.obtener().orElse(null);
        String ruta = request.getRequestURI().substring(request.getContextPath().length());
        if (principal != null && principal.esDemo() && !"OPTIONS".equals(request.getMethod()) && !permitido(principal.rol(), ruta)) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setCharacterEncoding("UTF-8");
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            objectMapper.writeValue(response.getWriter(), new ErrorResponse("Esta es una cuenta demo: aquí no se puede modificar esta información.", "SOLO_DEMO"));
            return;
        }
        chain.doFilter(request, response);
    }
}
