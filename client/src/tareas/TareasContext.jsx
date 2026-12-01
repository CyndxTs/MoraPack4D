import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { lanzarImportacionDeArchivo, seguirImportacion } from "../api/importacion";
import { listarTareas, obtenerEstadoSimulacion, detenerSimulacion } from "../api/escenarios";
import { consultarSalud } from "../api/salud";
import { invalidarPaginado } from "../paginacion/usePaginado";
import { invalidarCatalogo } from "../paginacion/useCatalogo";
import { escuchar } from "../auth/eventos";
import { useAuth } from "../auth/AuthContext";
import { ROLES } from "../auth/session";
import { normalizarEstado, suscribir } from "../realtime/stompClient";
import {
  actualizarMetaGuardada, borrarTodasLasSimulaciones, estadoDeSimulacion, guardarMeta, leerMeta,
  listarSimulaciones, metaDesdeServer,
} from "../pages/trabajador/Simulacion/simulacionStorage";

/**
 * Panel global de tareas (abajo a la derecha, sobre todas las pantallas), al estilo de las subidas de Google Drive.
 * Muestra lo que corre en segundo plano para el usuario:
 *  - Importaciones de archivos (hasta 5 a la vez por usuario).
 *  - Simulaciones (hasta 3 abiertas por usuario): avance según el tiempo simulado; no se quitan solas.
 *  - Tareas del sistema: salud del server/BD al entrar, cargar/actualizar la operación, preparar la simulación...
 * Una tarea terminada se puede quitar con la X (sobre su check). Si terminó y aún hay otras en curso, se quita sola
 * para darles espacio. Cuando todo termina, el panel se minimiza y desaparece solo (salvo simulaciones abiertas).
 * Las tareas son del usuario: al cerrar sesión siguen en el server y vuelven al iniciar sesión (/task-list).
 */
const TareasContext = createContext(null);

const STORAGE_IMPORTACIONES = "morapack.importaciones";
const STORAGE_VERIFICAR_SALUD = "morapack.verificarSalud";
export const MAX_IMPORTACIONES = 5;
export const MAX_SIMULACIONES = 3;
export const ETIQUETA_TIPO = { PEDIDOS: "Pedidos", PLANES: "Planes de vuelo", EVENTOS: "Eventos", AEROPUERTOS: "Aeropuertos" };
const RECURSO_TIPO = { PEDIDOS: "pedidos", PLANES: "planes", EVENTOS: "eventos", AEROPUERTOS: "aeropuertos" };
// Tipos que guardan todo al final (leer y guardar son etapas separadas)
const GUARDA_AL_FINAL = new Set(["AEROPUERTOS", "EVENTOS"]);
// Una importación en cola puede pasar un buen rato sin noticias del server
const SILENCIO_IMPORTACION_MS = 10 * 60 * 1000;
// Una tarea terminada se quita sola si todavía hay otras en curso
const QUITAR_TERMINADA_MS = 2500;

const leerGuardadas = () => {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_IMPORTACIONES) || "[]"); } catch { return []; }
};
const guardarImportaciones = (lista) => {
  try {
    const vivas = lista.filter((t) => t.estado === "cargando").map(({ id, nombre, tipo, inicio, general }) => ({ id, nombre, tipo, inicio, general }));
    sessionStorage.setItem(STORAGE_IMPORTACIONES, JSON.stringify(vivas));
  } catch { /* sin almacenamiento: solo se pierde el seguimiento tras un F5 */ }
};

// Avance general siempre creciente, aunque el server reinicie el contador en cada lote de 500
function avanzar(tarea, p) {
  const proceso = p?.proceso ?? "";
  const c = Number(p?.completado) || 0;
  const t = Math.max(1, Number(p?.total) || 1);
  const f = Math.min(1, c / t);
  const alFinal = GUARDA_AL_FINAL.has(tarea.tipo);
  let general = tarea.general;
  let leido = tarea.leido;
  let lote = tarea.lote;
  if (/^Cargando recursos/i.test(proceso)) general = Math.max(general, 1 + 3 * f);
  else if (/^Leyendo/i.test(proceso)) {
    leido = Math.max(leido, f);
    general = Math.max(general, 4 + (alFinal ? 61 : 91) * leido);
  } else if (/^Guardando/i.test(proceso)) {
    const nuevoLote = tarea.proceso !== proceso || c < (tarea.completado ?? 0);
    if (nuevoLote) lote += 1;
    if (alFinal) general = Math.max(general, 65 + 34 * f);
    else if (leido >= 1) general = Math.max(general, 95 + 4 * f);
  }
  return { ...tarea, general: Math.min(99, general), leido, lote, proceso, completado: c, total: Number(p?.total) || 0 };
}

const nuevaImportacion = ({ id, nombre, tipo, inicio, general = 0, proceso = "En cola" }) => ({
  id, nombre, tipo, inicio: inicio ?? Date.now(), estado: "cargando", general, leido: 0, lote: 0, proceso, completado: 0, total: 0,
});

export function TareasProvider({ children }) {
  const { usuario } = useAuth();
  const codUsuario = usuario?.codigo ?? null;
  const esTrabajador = usuario?.tipoUsuario === ROLES.TRABAJADOR;
  const puedeImportar = esTrabajador || usuario?.tipoUsuario === ROLES.ADMINISTRADOR;

  // ---------------- Importaciones ----------------
  const [importaciones, setImportaciones] = useState([]);
  const oyentes = useRef(new Set());
  const seguidas = useRef(new Set());

  const actualizarImportacion = useCallback((id, fn) => {
    setImportaciones((prev) => {
      const sig = prev.map((t) => (t.id === id ? fn(t) : t));
      guardarImportaciones(sig);
      return sig;
    });
  }, []);

  const seguir = useCallback((tarea) => {
    if (seguidas.current.has(tarea.id)) return;
    seguidas.current.add(tarea.id);
    seguirImportacion(tarea.id, (p) => actualizarImportacion(tarea.id, (t) => avanzar(t, p)), SILENCIO_IMPORTACION_MS)
      .then((fin) => {
        const error = fin.estadoFinalizacion === "ERRONEO";
        const desconocido = fin.estadoFinalizacion === "DESCONOCIDO";
        actualizarImportacion(tarea.id, (t) => ({
          ...t,
          estado: error ? "error" : desconocido ? "desconocido" : "ok",
          general: error ? t.general : 100,
          mensaje: fin.mensaje ?? null,
          finEn: Date.now(),
        }));
        // El resultado (error, repetidos omitidos...) se ve en el propio ítem del panel
        invalidarPaginado(RECURSO_TIPO[tarea.tipo]);
        invalidarCatalogo(RECURSO_TIPO[tarea.tipo]);
        oyentes.current.forEach((fn) => fn(tarea.tipo, fin));
      })
      .finally(() => seguidas.current.delete(tarea.id));
  }, [actualizarImportacion]);

  // Retomar las que seguían en curso antes de un F5
  useEffect(() => {
    const previas = leerGuardadas().map((t) => nuevaImportacion({ ...t, proceso: "Reconectando..." }));
    if (previas.length) { setImportaciones(previas); previas.forEach(seguir); }
  }, [seguir]);

  const iniciar = useCallback(async ({ archivo, request, tipo }) => {
    const enCurso = importaciones.filter((t) => t.estado === "cargando").length;
    if (enCurso >= MAX_IMPORTACIONES) {
      throw new Error(`Ya tienes ${MAX_IMPORTACIONES} importaciones en curso. Espera a que termine una para subir otro archivo.`);
    }
    const id = await lanzarImportacionDeArchivo(archivo, request);
    const tarea = nuevaImportacion({ id, nombre: archivo.name, tipo });
    setImportaciones((prev) => { const sig = [...prev, tarea]; guardarImportaciones(sig); return sig; });
    seguir(tarea);
    return id;
  }, [importaciones, seguir]);

  const alTerminar = useCallback((fn) => {
    oyentes.current.add(fn);
    return () => oyentes.current.delete(fn);
  }, []);

  // ---------------- Tareas del sistema (salud, operación, entorno...) ----------------
  // { id, titulo, detalle, estado: cargando | ok | error | aviso, orden }
  const [sistema, setSistema] = useState({});
  const timersSistema = useRef(new Map());

  const limpiarTimers = (id) => {
    (timersSistema.current.get(id) ?? []).forEach((t) => clearTimeout(t));
    timersSistema.current.delete(id);
  };

  const quitarTarea = useCallback((id) => {
    limpiarTimers(id);
    setSistema((prev) => {
      if (!prev[id]) return prev;
      const sig = { ...prev };
      delete sig[id];
      return sig;
    });
  }, []);

  // Crea o actualiza una tarea. 'quitarEnMs' la quita sola después (p. ej. el error de salud se queda 6 s)
  const ponerTarea = useCallback((id, datos, quitarEnMs = null) => {
    limpiarTimers(id);
    // 'temporizada': la tarea decide cuánto se queda (p. ej. un error); no la quitan las reglas generales del panel
    setSistema((prev) => ({ ...prev, [id]: { orden: prev[id]?.orden ?? Date.now(), ...prev[id], ...datos, id, saliendo: false, temporizada: quitarEnMs != null, finEn: datos.estado && datos.estado !== "cargando" ? Date.now() : null } }));
    if (quitarEnMs != null) {
      // Se desvanece un momento antes de quitarse (si es la última, el panel sale con ella)
      const marcar = setTimeout(() => setSistema((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], saliendo: true } } : prev)), Math.max(0, quitarEnMs - 380));
      timersSistema.current.set(id, [marcar, setTimeout(() => quitarTarea(id), quitarEnMs)]);
    }
  }, [quitarTarea]);

  useEffect(() => () => timersSistema.current.forEach((lista) => lista.forEach((t) => clearTimeout(t))), []);

  // Avisos de la app (antes snackbars): una tarea corta en el panel. El mismo aviso repetido no se apila.
  useEffect(() => escuchar("aviso", ({ type, message }) => {
    const estado = type === "danger" ? "error" : type === "warning" ? "aviso" : "ok";
    const duracion = type === "danger" ? 6000 : type === "warning" ? 5000 : type === "info" ? 3500 : 2500;
    ponerTarea(`aviso:${type}:${message}`, { titulo: message, estado, aviso: true }, duracion);
  }), [ponerTarea]);

  // ---------------- Salud del server y de la BD (al entrar, para todos) ----------------
  useEffect(() => {
    let vivo = true;
    let mostrar = true;
    try { mostrar = localStorage.getItem(STORAGE_VERIFICAR_SALUD) !== "0"; } catch { /* nada */ }
    const AVISO = "No se podrán realizar conexiones mientras se comprueba la salud del servidor.";
    if (mostrar) ponerTarea("salud", { titulo: "Comprobando el servidor…", detalle: AVISO, estado: "cargando", orden: 0 });
    // Render tarda en despertar: si no responde rápido se avisa que puede demorar
    const lento = setTimeout(() => {
      if (vivo && mostrar) ponerTarea("salud", { titulo: "Iniciando el servidor y la base de datos…", detalle: `Puede tardar hasta un minuto. ${AVISO}` });
    }, 5000);
    consultarSalud().then(({ ok, verificarSalud }) => {
      clearTimeout(lento);
      if (!vivo) return;
      if (verificarSalud !== undefined) {
        try { localStorage.setItem(STORAGE_VERIFICAR_SALUD, verificarSalud ? "1" : "0"); } catch { /* nada */ }
      }
      if (!mostrar) return;
      if (ok) ponerTarea("salud", { titulo: "Servidor listo", detalle: "La base de datos está activa.", estado: "ok" }, 1500);
      else ponerTarea("salud", { titulo: "El servidor está desactivado", detalle: "El servidor está desactivado y debe reiniciarse. Intenta de nuevo en unos minutos.", estado: "error" }, 6000);
    });
    return () => { vivo = false; clearTimeout(lento); };
  }, [ponerTarea]);

  // ---------------- Operación: "Actualizando operación..." para todos los trabajadores ----------------
  useEffect(() => {
    if (!esTrabajador) return undefined;
    return suscribir("/topic/operation-status", (status) => {
      const { estadoEjecucion, estadoFinalizacion } = normalizarEstado(status);
      if (estadoEjecucion === "INICIADO" || estadoEjecucion === "POR_INICIAR") {
        ponerTarea("operacion-replan", { titulo: "Actualizando operación…", detalle: "Se está replanificando la operación. Se actualizará sola para todos.", estado: "cargando" });
      } else if (estadoEjecucion === "DETENIDO") {
        if (estadoFinalizacion === "ERRONEO") ponerTarea("operacion-replan", { titulo: "No se pudo actualizar la operación", detalle: "Error en el server al replanificar.", estado: "error" }, 6000);
        else if (estadoFinalizacion === "COLAPSO") ponerTarea("operacion-replan", { titulo: "Operación actualizada", detalle: "Hay pedidos sin atender (ver panel de pedidos).", estado: "aviso" }, 5000);
        else ponerTarea("operacion-replan", { titulo: "Operación actualizada", detalle: "La operación ya tiene el nuevo plan.", estado: "ok" }, 2500);
      }
    });
  }, [esTrabajador, ponerTarea]);

  // ---------------- Simulaciones (meta en localStorage; el server es quien las recuerda por usuario) ----------------
  const [simulaciones, setSimulaciones] = useState(() => listarSimulaciones());
  const [ahora, setAhora] = useState(Date.now());

  useEffect(() => {
    const refrescar = () => setSimulaciones(listarSimulaciones());
    const quitar = escuchar("simulaciones", refrescar);
    const onStorage = (e) => { if (e.key === null || e.key?.startsWith("morapack.simulacion.")) refrescar(); };
    window.addEventListener("storage", onStorage);
    return () => { quitar(); window.removeEventListener("storage", onStorage); };
  }, []);

  const misSimulaciones = useMemo(
    () => (esTrabajador ? simulaciones.filter((s) => !s.codUsuario || s.codUsuario === codUsuario) : []),
    [simulaciones, esTrabajador, codUsuario],
  );

  // Reloj del panel (avance por tiempo simulado) solo mientras haya simulaciones
  useEffect(() => {
    if (!misSimulaciones.length) return undefined;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [misSimulaciones.length]);

  // Estado final y reporte aunque la pantalla de la simulación no esté abierta
  const idsVivos = misSimulaciones.filter((s) => !s.terminada || !s.reporte).map((s) => s.id).join(",");
  useEffect(() => {
    if (!idsVivos) return undefined;
    const quitar = [];
    idsVivos.split(",").forEach((id) => {
      quitar.push(suscribir(`/topic/simulation-status-${id}`, (status) => {
        const { estadoEjecucion, estadoFinalizacion, mensaje } = normalizarEstado(status);
        const meta = leerMeta(id);
        if (!meta) return;
        if (estadoEjecucion === "INICIADO" && !meta.realInicioMs) actualizarMetaGuardada(id, { realInicioMs: Date.now() });
        else if (estadoEjecucion === "DETENIDO" && !meta.terminada) {
          actualizarMetaGuardada(id, { terminada: estadoFinalizacion ?? "EXITOSO", ...(mensaje ? { mensajeColapso: mensaje } : {}) });
        }
      }));
      quitar.push(suscribir(`/topic/exportation-${id}`, (archivo) => {
        if (archivo?.nombre && leerMeta(id) && !leerMeta(id).reporte) actualizarMetaGuardada(id, { reporte: { nombre: archivo.nombre, ruta: archivo.ruta } });
      }));
    });
    return () => quitar.forEach((q) => q());
  }, [idsVivos]);

  // ---------------- Al iniciar sesión: rearmar el panel con lo que el server tiene del usuario ----------------
  useEffect(() => {
    if (!puedeImportar) return undefined;
    let vivo = true;
    listarTareas().then((r) => {
      if (!vivo) return;
      (r?.tareas ?? []).forEach((t) => {
        if (t.tipo === "IMPORTACION") {
          const tarea = nuevaImportacion({ id: t.id, nombre: t.nombre ?? "Archivo", tipo: t.subtipo, inicio: t.inicioMs, proceso: "Reconectando..." });
          setImportaciones((prev) => {
            if (prev.some((p) => p.id === t.id)) return prev;
            const sig = [...prev, tarea];
            guardarImportaciones(sig);
            return sig;
          });
          seguir(tarea);
        } else if (t.tipo === "SIMULACION" && esTrabajador && !leerMeta(t.id)) {
          const meta = metaDesdeServer(t, codUsuario);
          if (meta) guardarMeta(t.id, meta);
        }
      });
      // Simulaciones guardadas en este navegador que el server ya no tiene (se reinició): se marcan terminadas
      if (esTrabajador) {
        const ids = new Set((r?.tareas ?? []).filter((t) => t.tipo === "SIMULACION").map((t) => t.id));
        listarSimulaciones().filter((s) => s.codUsuario === codUsuario && !s.terminada && !ids.has(s.id)).forEach((s) => {
          obtenerEstadoSimulacion(s.id).then((e) => {
            if (e?.existe === false) actualizarMetaGuardada(s.id, { terminada: "ERRONEO", mensajeColapso: "El server se reinició y la simulación se perdió." });
          }).catch(() => {});
        });
      }
    }).catch(() => { /* sin server: el panel sigue con lo local */ });
    return () => { vivo = false; };
  }, [codUsuario, puedeImportar, esTrabajador, seguir]);

  // Al cerrar sesión las tareas siguen en el server; aquí se limpia lo local (vuelven con /task-list)
  useEffect(() => escuchar("logout", () => {
    setImportaciones([]);
    guardarImportaciones([]);
    seguidas.current.clear();
    setSistema((prev) => (prev.salud ? { salud: prev.salud } : {}));
    borrarTodasLasSimulaciones();
  }), []);

  // ---------------- Lista unificada para el panel ----------------
  const tareas = useMemo(() => {
    const lista = [];
    Object.values(sistema).sort((a, b) => a.orden - b.orden).forEach((t) => lista.push({ ...t, clase: "sistema" }));
    importaciones.forEach((t) => lista.push({ ...t, clase: "importacion" }));
    misSimulaciones.forEach((s) => {
      const e = estadoDeSimulacion(s, ahora);
      // "cierre" ya cuenta como completada para el usuario (check + X), aunque el server siga generando el reporte
      const estado = e.fase === "cierre" ? "ok"
        : e.fase === "fin" ? (e.resultado === "EXITOSO" ? "ok" : e.resultado === "FORZADO" ? "aviso" : "error")
          : "cargando";
      lista.push({ id: s.id, clase: "simulacion", meta: s, ...e, estado });
    });
    return lista;
  }, [sistema, importaciones, misSimulaciones, ahora]);

  const quitarImportacion = useCallback((id) => {
    setImportaciones((prev) => { const sig = prev.filter((t) => t.id !== id); guardarImportaciones(sig); return sig; });
  }, []);

  // Terminadas que se quitan solas: si aún hay otras tareas en curso, le dan su lugar a las que siguen
  const hayEnCurso = tareas.some((t) => t.estado === "cargando");
  const terminadasNoSim = tareas.filter((t) => t.clase !== "simulacion" && t.estado !== "cargando" && t.finEn && !t.temporizada).map((t) => `${t.clase}:${t.id}`).join(",");
  useEffect(() => {
    if (!hayEnCurso || !terminadasNoSim) return undefined;
    const t = setTimeout(() => {
      terminadasNoSim.split(",").forEach((clave) => {
        const [clase, id] = clave.split(/:(.+)/);
        if (clase === "importacion") quitarImportacion(id);
        else quitarTarea(id);
      });
    }, QUITAR_TERMINADA_MS);
    return () => clearTimeout(t);
  }, [hayEnCurso, terminadasNoSim, quitarImportacion, quitarTarea]);

  // Todo terminó: se vacía lo que no sea simulación (el panel se encarga de la animación de salida)
  const vaciarTerminadas = useCallback(() => {
    setImportaciones((prev) => { const sig = prev.filter((t) => t.estado === "cargando"); guardarImportaciones(sig); return sig; });
    setSistema((prev) => Object.fromEntries(Object.entries(prev).filter(([, t]) => t.estado === "cargando" || t.temporizada)));
  }, []);

  // ---------------- Cierre de sesión con tareas en curso ----------------
  const [salida, setSalida] = useState(null); // { salir } mientras se muestra el modal
  const tareasActivas = useMemo(() => ({
    importaciones: importaciones.filter((t) => t.estado === "cargando"),
    simulaciones: tareas.filter((t) => t.clase === "simulacion" && t.estado === "cargando"),
  }), [importaciones, tareas]);

  const pedirSalida = useCallback(async (salir) => {
    if (!tareasActivas.importaciones.length && !tareasActivas.simulaciones.length) return salir();
    setSalida({ salir });
    return undefined;
  }, [tareasActivas]);

  const resolverSalida = useCallback(async (accion) => {
    const actual = salida;
    setSalida(null);
    if (!actual || accion === "cancelar") return;
    if (accion === "detener") {
      await Promise.all(tareasActivas.simulaciones.map((s) => detenerSimulacion(s.id).catch(() => {})));
    }
    await actual.salir();
  }, [salida, tareasActivas]);

  const value = useMemo(() => ({
    // importaciones
    iniciar, alTerminar,
    // sistema
    ponerTarea, quitarTarea,
    // panel
    tareas, quitarImportacion, vaciarTerminadas,
    cupoImportaciones: Math.max(0, MAX_IMPORTACIONES - importaciones.filter((t) => t.estado === "cargando").length),
    simulacionesAbiertas: misSimulaciones.length,
    // salida
    pedirSalida, salida, tareasActivas, resolverSalida,
  }), [iniciar, alTerminar, ponerTarea, quitarTarea, tareas, quitarImportacion, vaciarTerminadas, importaciones, misSimulaciones.length, pedirSalida, salida, tareasActivas, resolverSalida]);

  return <TareasContext.Provider value={value}>{children}</TareasContext.Provider>;
}

export function useTareas() {
  const ctx = useContext(TareasContext);
  if (!ctx) throw new Error("useTareas debe usarse dentro de <TareasProvider>");
  return ctx;
}

// Registra una tarea del sistema mientras 'activa' sea verdadero (p. ej. "Preparando entorno de simulación")
export function useTareaMientras(id, activa, datos) {
  const { ponerTarea, quitarTarea } = useTareas();
  const { titulo, detalle } = datos;
  useEffect(() => {
    if (activa) ponerTarea(id, { titulo, detalle, estado: "cargando" });
    else quitarTarea(id);
  }, [id, activa, titulo, detalle, ponerTarea, quitarTarea]);
  useEffect(() => () => quitarTarea(id), [id, quitarTarea]);
}
