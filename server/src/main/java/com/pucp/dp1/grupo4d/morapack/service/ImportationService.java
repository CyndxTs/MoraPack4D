/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ImportationService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.adapter.*;
import com.pucp.dp1.grupo4d.morapack.model.algorithm.*;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.ProgressPayload;
import com.pucp.dp1.grupo4d.morapack.model.entity.*;
import com.pucp.dp1.grupo4d.morapack.service.model.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.lang.reflect.Method;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ImportationService {

    @PersistenceContext
    private EntityManager em;

    // Reintentos de un lote cuando la BD lo cancela por deadlock (dos importaciones bloqueando las mismas filas
    // de AEROPUERTO al verificar llaves foráneas). La BD pide justamente eso: "try restarting transaction".
    private static final int MAX_INTENTOS = 4;
    private static final long ESPERA_BASE_MS = 300L;

    private final CommunicationService communicationService;
    private final ObjectProvider<ImportationService> self;

    public ImportationService(CommunicationService communicationService, ObjectProvider<ImportationService> self) {
        this.communicationService = communicationService;
        this.self = self;
    }

    public <K, V> Map<K, V> getNewLimitedPool(int maxSize) {
        return new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                return size() > maxSize;
            }
        };
    }

    // Guarda un lote en su propia transacción y la repite si la BD la cancela por deadlock o conflicto de escritura.
    // Si ya hay una transacción abierta (quien llama es @Transactional) no se puede reintentar aquí: se guarda una vez.
    public <T> void batchSave(List<T> entities, String progressDestination, String type) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            self.getObject().guardarLote(entities, progressDestination, type);
            return;
        }
        for (int intento = 1; ; intento++) {
            try {
                self.getObject().guardarLote(entities, progressDestination, type);
                return;
            } catch (RuntimeException e) {
                if (intento >= MAX_INTENTOS || !esReintentable(e)) throw e;
                System.out.printf("[*] LOTE DE %s CANCELADO POR LA BD (deadlock): reintento %d de %d..%n", type.toUpperCase(), intento, MAX_INTENTOS - 1);
                // Los insert que alcanzaron a correr dejaron su id en la entidad: se limpia para volver a insertarla
                entities.forEach(ImportationService::limpiarId);
                try {
                    Thread.sleep(ESPERA_BASE_MS * intento + (long) (Math.random() * ESPERA_BASE_MS));
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw e;
                }
            }
        }
    }

    // 1213 = deadlock (MySQL/TiDB), 1205 = espera de bloqueo agotada, 9007 = conflicto de escritura (TiDB),
    // SQLState 40001 = transacción a reintentar
    private static boolean esReintentable(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof SQLException sql) {
                int codigo = sql.getErrorCode();
                if (codigo == 1213 || codigo == 1205 || codigo == 9007 || "40001".equals(sql.getSQLState())) return true;
            }
            String nombre = t.getClass().getSimpleName();
            if (nombre.contains("LockAcquisition") || nombre.contains("CannotAcquireLock") || nombre.contains("Deadlock")) return true;
            if (t.getCause() == t) break;
        }
        return false;
    }

    private static void limpiarId(Object entidad) {
        for (Class<?> tipo : new Class<?>[]{ Long.class, Integer.class }) {
            try {
                Method setId = entidad.getClass().getMethod("setId", tipo);
                setId.invoke(entidad, (Object) null);
                return;
            } catch (ReflectiveOperationException ignored) { /* probar con el otro tipo */ }
        }
    }

    // ---------- Avance general de una importación de archivo ----------
    // Se estima con las líneas del archivo: cada lote guarda hasta 500 registros, así que el avance general es lo
    // guardado sobre el total de líneas (2 lotes y el primero al 5% -> 2.5%). Si el archivo se lee entero antes de
    // guardar (aeropuertos, eventos), la lectura es la mitad del avance y el guardado la otra mitad.
    // El general viaja en cada mensaje: al volver a iniciar sesión el panel lo retoma tal cual.
    public static final int TAMANIO_LOTE = 500;
    private static class Seguimiento {
        volatile int totalLineas;
        volatile int leidas;
        volatile int guardados;
        volatile int lote;
        volatile String tipoPrincipal;
        volatile boolean alFinal;
    }
    private final java.util.Map<String, Seguimiento> seguimientos = new java.util.concurrent.ConcurrentHashMap<>();

    // "Se importaron 4780 pedidos y se omitieron 20."
    public static String resultado(int importados, String tipo, int omitidos) {
        return omitidos > 0 ? String.format("Se importaron %d %s y se omitieron %d.", importados, tipo, omitidos) : String.format("Se importaron %d %s.", importados, tipo);
    }

    public ProgressPayload lectura(String progressDestination, int leidas, int totalLineas) {
        Seguimiento s = seguimientos.computeIfAbsent(progressDestination, k -> new Seguimiento());
        s.totalLineas = Math.max(1, totalLineas);
        s.leidas = leidas;
        ProgressPayload p = new ProgressPayload("Leyendo archivo", leidas, totalLineas);
        completar(p, s, 0, 0);
        return p;
    }

    public void terminarSeguimiento(String progressDestination) {
        if (progressDestination != null) seguimientos.remove(progressDestination);
    }

    private void completar(ProgressPayload p, Seguimiento s, int guardadosLote, int tamanioLote) {
        double general;
        if (s.alFinal) {
            double guardado = (tamanioLote > 0) ? (double) guardadosLote / tamanioLote : 0.0;
            general = 50.0 * s.leidas / s.totalLineas + 50.0 * guardado;
        } else {
            general = 100.0 * (s.guardados + guardadosLote) / s.totalLineas;
        }
        p.setGeneral((int) Math.max(0, Math.min(99, Math.floor(general))));
        p.setLote(Math.max(1, s.lote));
        p.setLotes(s.alFinal ? 1 : Math.max(Math.max(1, s.lote), (int) Math.ceil((double) s.totalLineas / TAMANIO_LOTE)));
    }

    @Transactional
    public <T> void guardarLote(List<T> entities, String progressDestination, String type) {
        Seguimiento s = seguimientos.get(progressDestination);
        // Solo el tipo principal (el primero que se guarda) cuenta para el avance; segmentaciones, lotes y registros
        // de las entregas directas en sede no
        boolean principal = s != null && (s.tipoPrincipal == null || s.tipoPrincipal.equals(type));
        if (principal && s.tipoPrincipal == null) {
            s.tipoPrincipal = type;
            s.alFinal = s.leidas >= s.totalLineas && s.totalLineas > TAMANIO_LOTE;
        }
        if (principal) s.lote++;
        for (int i = 0; i < entities.size(); i++) {
            // Se avisa cada 25 registros (y el último) para no saturar el WebSocket
            if (i % 25 == 0 || i == entities.size() - 1) {
                ProgressPayload p = new ProgressPayload(String.format("Guardando %s", type), i + 1, entities.size());
                if (principal) completar(p, s, i + 1, entities.size());
                communicationService.enviar(progressDestination, p);
            }
            em.persist(entities.get(i));
        }
        em.flush();
        em.clear();
        if (principal) s.guardados += entities.size();
    }
}
