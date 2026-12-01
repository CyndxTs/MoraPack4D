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

    @Transactional
    public <T> void guardarLote(List<T> entities, String progressDestination, String type) {
        for (int i = 0; i < entities.size(); i++) {
            // Se avisa cada 25 registros (y el último) para no saturar el WebSocket
            if (i % 25 == 0 || i == entities.size() - 1) {
                communicationService.enviar(progressDestination, new ProgressPayload(String.format("Guardando %s", type), i + 1, entities.size()));
            }
            em.persist(entities.get(i));
        }
        em.flush();
        em.clear();
    }
}
