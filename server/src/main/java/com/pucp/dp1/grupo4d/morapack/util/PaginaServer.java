/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       PaginaServer.java
 [**/

package com.pucp.dp1.grupo4d.morapack.util;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * Página HTML que ve una persona al abrir el server en el navegador (raíz o una dirección que no existe).
 * Un solo archivo (resources/paginas/server.html), sin frontend ni consultas a la BD: si carga, el server está encendido.
 */
@Component
public class PaginaServer {
    private static final String PLANTILLA = "/paginas/server.html";
    private final String inicio;
    private final String noEncontrada;

    // La web es el primer origen de CORS_ORIGINS; la versión sale del pom.xml (application.properties)
    public PaginaServer(@Value("${morapack.cors.origenes:http://localhost:5173}") String origenes, @Value("${morapack.version:}") String version) {
        String plantilla = leer().replace("{{WEB}}", escapar(primerOrigen(origenes))).replace("{{VERSION}}", bloqueDeVersion(version));
        this.inicio = plantilla.replace("{{TITULO}}", "Servidor en línea")
                .replace("{{CONTENIDO}}", "<h1>Servidor de MoraPack4D</h1>\n  <p class=\"estado\">En línea</p>");
        this.noEncontrada = plantilla.replace("{{TITULO}}", "Dirección no encontrada")
                .replace("{{CONTENIDO}}", "<h1>Esta dirección no existe</h1>\n  <p class=\"texto\">El servidor está en línea, pero aquí no hay nada que mostrar.</p>");
    }

    public String inicio() { return inicio; }

    public String noEncontrada() { return noEncontrada; }

    private static String leer() {
        try (InputStream entrada = PaginaServer.class.getResourceAsStream(PLANTILLA)) {
            if (entrada == null) throw new IllegalStateException("Falta el recurso " + PLANTILLA);
            return new String(entrada.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String primerOrigen(String origenes) {
        return Arrays.stream(origenes.split(",")).map(String::trim)
                .filter(o -> o.matches("https?://[^\\s*]+")).findFirst().orElse("http://localhost:5173");
    }

    // Si el IDE no reemplazó @project.version@, no se muestra
    private static String bloqueDeVersion(String version) {
        if (version == null || version.isBlank() || version.startsWith("@")) return "";
        return "<p class=\"version\">Versión " + escapar(version.trim()) + "</p>";
    }

    private static String escapar(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
}
