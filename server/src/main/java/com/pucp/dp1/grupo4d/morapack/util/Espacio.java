/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       Espacio.java
 [**/

package com.pucp.dp1.grupo4d.morapack.util;

import java.security.SecureRandom;
import java.util.regex.Pattern;

/**
 * Espacio de datos de una sesión: 'REAL' (cuentas de verdad) o el código de un visitante demo ('DEMO-XXXXXXXXXX').
 * Pedidos y eventos se guardan con su espacio; el resto (aeropuertos, planes, países, parámetros) es común.
 * El espacio sale SIEMPRE de la sesión, nunca de un dato enviado por el navegador en una petición.
 */
public final class Espacio {
    public static final String REAL = "REAL";
    private static final String PREFIJO = "DEMO-";
    private static final String ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin caracteres que se confundan
    private static final int LARGO = 10;
    private static final Pattern PATRON = Pattern.compile("^DEMO-[A-Z2-9]{10}$");
    private static final SecureRandom RANDOM = new SecureRandom();

    private Espacio() {}

    public static boolean esDemo(String espacio) {
        return espacio != null && espacio.startsWith(PREFIJO);
    }

    public static boolean esCodigoValido(String codigo) {
        return codigo != null && PATRON.matcher(codigo).matches();
    }

    public static String nuevoCodigo() {
        StringBuilder sb = new StringBuilder(PREFIJO);
        for (int i = 0; i < LARGO; i++) sb.append(ALFABETO.charAt(RANDOM.nextInt(ALFABETO.length())));
        return sb.toString();
    }

    // Tópico STOMP de un espacio: el real usa el de siempre; cada demo, el suyo
    public static String topico(String espacio, String topico) {
        return esDemo(espacio) ? "/topic/espacio/" + espacio + topico.substring("/topic".length()) : topico;
    }

    // Dueño de una tarea: en cuentas reales, el usuario (quien comparte la cuenta comparte sus tareas);
    // en demo, el visitante (dos navegadores con la misma cuenta no se ven entre sí)
    public static String duenio(String codUsuario, String espacio) {
        return (codUsuario != null && esDemo(espacio)) ? codUsuario + "@" + espacio : codUsuario;
    }
}
