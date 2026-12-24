import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { lanzarImportacionDeArchivo, seguirImportacion } from "../api/importacion";
import { listarTareas, obtenerEstadoSimulacion, detenerSimulacion, eliminarReporte, olvidarSimulacion } from "../api/escenarios";
import { consultarSalud } from "../api/salud";
import { invalidarPaginado } from "../paginacion/usePaginado";
import { invalidarCatalogo } from "../paginacion/useCatalogo";
import { escuchar } from "../auth/eventos";
import { useAuth } from "../auth/AuthContext";
import { ROLES } from "../auth/session";
import { normalizarEstado, suscribir, alCambiarConexion, alPerderConexion, reconectar } from "../realtime/stompClient";
import { conReintentos } from "./bus";
import { listarProcesos } from "../api/catalogos";
import {
  actualizarMetaGuardada, ahoraSimulado, anotarUltimoVuelo, borrarSimulacion, borrarTodasLasSimulaciones, estadoDeSimulacion, guardarMeta, leerMeta,
  listarSimulaciones, metaDesdeServer,
} from "../pages/trabajador/Simulacion/simulacionStorage";

/**
 * Panel global de tareas (abajo a la derecha, sobre todas las pantallas), al estilo de las subidas de Google Drive.
 * Muestra lo que corre en segundo plano para el usuario:
 *  - Importaciones de archivos (hasta 3 a la vez por usuario).
 *  - Simulaciones (hasta 3 abiertas por usuario): avance según el tiempo simulado; no se quitan solas.
 *  - Tareas del sistema: salud del server/BD al entrar, cargar/actualizar la operación, preparar la simulación...
 * Reglas (PanelTareas): una tarea exitosa se va sola a los 3 s con el panel maximizado; minimizado, cuando todo termina
 * empieza una cuenta de 3 s y se van solo las exitosas. Las tareas con error se quedan hasta cancelarlas (X) o
 * reintentarlas. Las simulaciones nunca se van solas (X al terminar o cerrar su Dashboard).
 * Cada llamada al server: timeout de 30 s y 3 intentos (bus.js). Las tareas asíncronas dejan de contar timeout y
 * reintentos con el 200 inicial: desde ahí manda el estado del WebSocket (stompClient.js).
 * Las tareas son del usuario: al cerrar sesión siguen en el server y vuelven al iniciar sesión (/task-list).
 */
const TareasContext = createContext(null);

const STORAGE_IMPORTACIONES = "morapack.importaciones";
const STORAGE_VERIFICAR_SALUD = "morapack.verificarSalud";
// Topes por cuenta hasta que /task-list traiga los de Parámetros (en una demo son 1). El server los valida igual.
export const MAX_IMPORTACIONES = 3;
export const MAX_SIMULACIONES = 3;
export const ETIQUETA_TIPO = { PEDIDOS: "Pedidos", PLANES: "Planes de vuelo", EVENTOS: "Eventos", AEROPUERTOS: "Aeropuertos" };
// Tablas que cambian al completarse cada tipo de proceso
const RECURSOS_DE_PROCESO = { PLAN: ["planes"], PAIS: ["paises", "aeropuertos"], USUARIO: ["usuarios"], EVENTO_AEROPUERTO: ["eventos-aeropuerto", "aeropuertos", "paises"] };
// Simulaciones de este navegador que el server ya no tiene: se reinició y se canceló lo que corría
function cancelarPerdidas(codUsuario, enServer = new Set()) {
  listarSimulaciones().filter((s) => (!s.codUsuario || s.codUsuario === codUsuario) && !s.terminada && !enServer.has(s.id)).forEach((s) => {
    obtenerEstadoSimulacion(s.id).then((e) => {
      const meta = leerMeta(s.id);
      if (e?.existe === false && meta && !meta.terminada) actualizarMetaGuardada(s.id, { terminada: "REINICIO", congeladoEn: ahoraSimulado(meta), mensajeColapso: "El servidor se reinició y la simulación se canceló. Sus pedidos siguen guardados: puedes volver a iniciarla." });
    }).catch(() => {});
  });
}
const RECURSO_TIPO = { PEDIDOS: "pedidos", PLANES: "planes", EVENTOS: "eventos", AEROPUERTOS: "aeropuertos" };
// Una importación en cola puede pasar un buen rato sin noticias del server
const SILENCIO_IMPORTACION_MS = 10 * 60 * 1000;

// Una tarea con error (o sin confirmación) nunca se quita sola: solo con la X o al reintentarla
export const esPersistente = (t) => t.estado === "error" || t.estado === "desconocido";

const leerGuardadas = () => {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_IMPORTACIONES) || "[]"); } catch { return []; }
};
const guardarImportaciones = (lista) => {
  try {
    const vivas = lista.filter((t) => t.estado === "cargando").map(({ id, nombre, tipo, inicio, general }) => ({ id, nombre, tipo, inicio, general }));
    sessionStorage.setItem(STORAGE_IMPORTACIONES, JSON.stringify(vivas));
  } catch { /* sin almacenamiento: solo se pierde el seguimiento tras un F5 */ }
};

// Avance general: el server lo calcula con las líneas del archivo (lo guardado sobre el total) y lo manda en cada
// mensaje junto al lote actual, así general y detalle se mueven a la vez y se retoman igual tras volver a entrar.
function avanzar(tarea, p) {
  const proceso = p?.proceso ?? "";
  const c = Number(p?.completado) || 0;
  const total = Number(p?.total) || 0;
  let general = tarea.general;
  if (typeof p?.general === "number") general = Math.max(general, p.general);
  else if (/^Cargando recursos/i.test(proceso)) general = Math.max(general, 0);
  return {
    ...tarea,
    general: Math.min(99, general),
    lote: Number(p?.lote) || tarea.lote,
    lotes: Number(p?.lotes) || tarea.lotes,
    proceso,
    completado: c,
    total,
  };
}

const nuevaImportacion = ({ id, nombre, tipo, inicio, general = 0, proceso = "En cola" }) => ({
  id, nombre, tipo, inicio: inicio ?? Date.now(), estado: "cargando", general, lote: 0, lotes: 0, proceso, completado: 0, total: 0,
});

export function TareasProvider({ children }) {
  const { usuario } = useAuth();
  const codUsuario = usuario?.codigo ?? null;
  const esTrabajador = usuario?.tipoUsuario === ROLES.TRABAJADOR;
  const puedeImportar = esTrabajador || usuario?.tipoUsuario === ROLES.ADMINISTRADOR;

  // ---------------- Importaciones ----------------
  const [importaciones, setImportaciones] = useState([]);
  const [limites, setLimites] = useState({ importaciones: MAX_IMPORTACIONES, simulaciones: MAX_SIMULACIONES });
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
      .catch((e) => {
        // El server la aceptó (200), pero el WebSocket se perdió y no reconecta: queda con error y "Reintentar"
        actualizarImportacion(tarea.id, (t) => ({
          ...t, estado: "error", mensaje: e?.message ?? "Se perdió la conexión con el servidor.", reintentable: e?.codigo === "CONEXION_PERDIDA", finEn: Date.now(),
        }));
      })
      .finally(() => seguidas.current.delete(tarea.id));
  }, [actualizarImportacion]);

  // "Reintentar" de una importación cuyo seguimiento se cortó: reconecta el WebSocket y vuelve a seguirla
  const reintentarImportacion = useCallback(async (tarea) => {
    actualizarImportacion(tarea.id, (t) => ({ ...t, estado: "cargando", proceso: "Reconectando...", mensaje: null, reintentable: false, finEn: null }));
    await reconectar();
    seguir(tarea);
  }, [actualizarImportacion, seguir]);

  // Retomar las que seguían en curso antes de un F5
  useEffect(() => {
    const previas = leerGuardadas().map((t) => nuevaImportacion({ ...t, proceso: "Reconectando..." }));
    if (previas.length) { setImportaciones(previas); previas.forEach(seguir); }
  }, [seguir]);

  const iniciar = useCallback(async ({ archivo, request, tipo }) => {
    const enCurso = importaciones.filter((t) => t.estado === "cargando").length;
    if (enCurso >= limites.importaciones) {
      throw new Error(`Ya tienes ${limites.importaciones} ${limites.importaciones === 1 ? "importación" : "importaciones"} en curso. Espera a que termine para subir otro archivo.`);
    }
    // La subida es una llamada al server: 30 s por intento y 3 intentos. Con el 200 el seguimiento pasa al WebSocket.
    const id = await conReintentos(() => lanzarImportacionDeArchivo(archivo, request));
    const tarea = nuevaImportacion({ id, nombre: archivo.name, tipo });
    setImportaciones((prev) => { const sig = [...prev, tarea]; guardarImportaciones(sig); return sig; });
    seguir(tarea);
    return id;
  }, [importaciones, seguir, limites.importaciones]);

  const alTerminar = useCallback((fn) => {
    oyentes.current.add(fn);
    return () => oyentes.current.delete(fn);
  }, []);

  // ---------------- Tareas del sistema (salud, operación, entorno...) ----------------
  // { id, titulo, detalle, estado: cargando | ok | error | aviso, orden }
  const [sistema, setSistema] = useState({});

  const quitarTarea = useCallback((id) => {
    setSistema((prev) => {
      if (!prev[id]) return prev;
      const sig = { ...prev };
      delete sig[id];
      return sig;
    });
  }, []);

  // Crea o actualiza una tarea del sistema. Cuándo se quita una terminada lo deciden las reglas del panel
  // (maximizado: al toque; minimizado: cuando todo termina). 'pct' opcional: avance medible (0-100).
  const ponerTarea = useCallback((id, datos) => {
    setSistema((prev) => ({
      ...prev,
      [id]: { orden: prev[id]?.orden ?? Date.now(), ...prev[id], ...datos, id, finEn: datos.estado && datos.estado !== "cargando" ? Date.now() : null },
    }));
  }, []);

  // Cualquier módulo (stores fuera de React, páginas) puede levantar o quitar tareas por el bus
  useEffect(() => {
    const a = escuchar("tarea", ({ id, ...datos }) => ponerTarea(id, datos));
    const b = escuchar("tarea-quitar", (id) => quitarTarea(id));
    return () => { a(); b(); };
  }, [ponerTarea, quitarTarea]);

  // WebSocket sin poder reconectar: aviso global con "Reintentar" (afecta a simulaciones, importaciones y reportes)
  useEffect(() => alPerderConexion((estado) => {
    if (estado === "perdida") {
      ponerTarea("ws", { titulo: "Se perdió la conexión en tiempo real", detalle: "No se pudo reconectar con el servidor. Las tareas siguen en el server; reintenta para volver a recibir su avance.", estado: "error", reintentar: () => reconectar() });
    } else if (estado === "reintentando") {
      ponerTarea("ws", { titulo: "Reconectando…", detalle: "Restableciendo la conexión en tiempo real.", estado: "cargando", reintentar: null });
    } else {
      ponerTarea("ws", { titulo: "Conexión restablecida", detalle: "Vuelves a recibir el avance en tiempo real.", estado: "ok", reintentar: null });
    }
  }), [ponerTarea]);

  // Avisos de la app (antes snackbars): una tarea ya terminada. El mismo aviso repetido no se apila.
  useEffect(() => escuchar("aviso", ({ type, message }) => {
    const estado = type === "danger" ? "error" : type === "warning" ? "aviso" : "ok";
    ponerTarea(`aviso:${type}:${message}`, { titulo: message, estado, aviso: true });
  }), [ponerTarea]);

  // ---------------- Salud del server y de la BD (al entrar, para todos) ----------------
  useEffect(() => {
    let vivo = true;
    let mostrar = true;
    try { mostrar = localStorage.getItem(STORAGE_VERIFICAR_SALUD) !== "0"; } catch { /* nada */ }
    const AVISO = "No se podrán realizar conexiones mientras se analiza el estado del servidor.";
    if (mostrar) ponerTarea("salud", { titulo: "Comprobando el servidor…", detalle: AVISO, estado: "cargando", orden: 0 });
    // Render tarda en despertar: si no responde rápido se avisa que puede demorar
    const lento = setTimeout(() => {
      if (vivo && mostrar) ponerTarea("salud", { titulo: "Iniciando el servidor y la base de datos…", detalle: AVISO });
    }, 5000);
    consultarSalud().then(({ ok, verificarSalud }) => {
      clearTimeout(lento);
      if (!vivo) return;
      if (verificarSalud !== undefined) {
        try { localStorage.setItem(STORAGE_VERIFICAR_SALUD, verificarSalud ? "1" : "0"); } catch { /* nada */ }
      }
      if (!mostrar) return;
      if (ok) ponerTarea("salud", { titulo: "Servidor listo", detalle: "La base de datos está activa.", estado: "ok" });
      else ponerTarea("salud", { titulo: "El servidor está desactivado", detalle: "El servidor no respondió a tiempo: está desactivado o reiniciándose. Intenta de nuevo en unos minutos.", estado: "error" });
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
        if (estadoFinalizacion === "ERRONEO") ponerTarea("operacion-replan", { titulo: "No se pudo actualizar la operación", detalle: "Error en el server al replanificar.", estado: "error" });
        else if (estadoFinalizacion === "COLAPSO") ponerTarea("operacion-replan", { titulo: "Operación actualizada", detalle: "Hay pedidos sin atender (ver panel de pedidos).", estado: "aviso" });
        else ponerTarea("operacion-replan", { titulo: "Operación actualizada", detalle: "La operación ya tiene el nuevo plan.", estado: "ok" });
      }
    });
  }, [esTrabajador, ponerTarea]);

  // ---------------- Bajas y eventos que el server todavía está completando ----------------
  const [procesos, setProcesos] = useState([]);
  const procesosRef = useRef(new Map());
  const ocultos = useRef(new Set());
  useEffect(() => {
    if (!puedeImportar) return undefined;
    let vivo = true;
    let timer = null;
    const consultar = async () => {
      clearTimeout(timer);
      let lista = null;
      if (document.visibilityState !== "hidden") {
        try { lista = await listarProcesos(); } catch { /* se reintenta en la siguiente vuelta */ }
      }
      if (!vivo) return;
      if (lista) {
        const ahoraVan = new Map(lista.map((p) => [p.clave, p]));
        procesosRef.current.forEach((p, clave) => {
          if (ahoraVan.has(clave)) return;
          (RECURSOS_DE_PROCESO[p.tipo] ?? []).forEach((r) => { invalidarPaginado(r); invalidarCatalogo(r); });
          if (!ocultos.current.delete(clave)) ponerTarea(`proceso:${clave}`, { titulo: p.titulo, detalle: "El proceso terminó.", estado: "ok", cancelar: null });
        });
        procesosRef.current = ahoraVan;
        setProcesos(lista);
        lista.filter((p) => !ocultos.current.has(p.clave)).forEach((p) => ponerTarea(`proceso:${p.clave}`, {
          titulo: p.titulo, subtitulo: p.detalle, detalle: "Se completa solo en el servidor. Puedes seguir trabajando o cerrar sesión.", estado: "cargando", textoCancelar: "Ocultar del panel (el proceso sigue)",
          cancelar: () => { ocultos.current.add(p.clave); quitarTarea(`proceso:${p.clave}`); },
        }));
      }
      timer = setTimeout(consultar, procesosRef.current.size ? 15000 : 90000);
    };
    consultar();
    const quitar = [
      escuchar("procesos", consultar),
      escuchar("proceso-olvidar", (clave) => {
        procesosRef.current.delete(clave);
        setProcesos((prev) => prev.filter((p) => p.clave !== clave));
        quitarTarea(`proceso:${clave}`);
      }),
    ];
    return () => { vivo = false; clearTimeout(timer); quitar.forEach((q) => q()); procesosRef.current = new Map(); ocultos.current.clear(); setProcesos([]); };
  }, [codUsuario, puedeImportar, ponerTarea, quitarTarea]);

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
        if (estadoEjecucion === "INICIADO" && estadoFinalizacion === "COLAPSO") {
          // Colapso: la simulación sigue corriendo hasta su plazo
          if (!meta.colapso) actualizarMetaGuardada(id, { colapso: mensaje || true, ...(meta.realInicioMs ? {} : { realInicioMs: Date.now() }) });
        } else if (estadoEjecucion === "INICIADO" && !meta.realInicioMs) actualizarMetaGuardada(id, { realInicioMs: Date.now() });
        else if (estadoEjecucion === "DETENIDO" && !meta.terminada) {
          actualizarMetaGuardada(id, { terminada: estadoFinalizacion ?? "EXITOSO", ...(mensaje ? { mensajeColapso: mensaje } : {}), ...(estadoFinalizacion === "COLAPSO" ? { colapso: mensaje || meta.colapso || true } : {}) });
        }
      }));
      quitar.push(suscribir(`/topic/exportation-${id}`, (archivo) => {
        if (archivo?.nombre && leerMeta(id) && !leerMeta(id).reporte) actualizarMetaGuardada(id, { reporte: { nombre: archivo.nombre, ruta: archivo.ruta } });
      }));
    });
    return () => quitar.forEach((q) => q());
  }, [idsVivos]);

  // La conexión volvió tras una caída: si fue un reinicio, lo que estaba en curso se cancela al momento
  useEffect(() => {
    if (!esTrabajador) return undefined;
    let cayo = false;
    return alCambiarConexion((ok) => {
      if (!ok) cayo = true;
      else if (cayo) { cayo = false; cancelarPerdidas(codUsuario); }
    });
  }, [esTrabajador, codUsuario]);

  // El server terminó antes que la pantalla: se pide el último plan para saber cuándo aterriza el último vuelo (si la
  // simulación no está abierta, sus bloques no llegaron a este panel)
  const porMedir = misSimulaciones.filter((s) => ["EXITOSO", "COLAPSO"].includes(s.terminada) && !s.congeladoEn && !s.medida).map((s) => s.id).join(",");
  useEffect(() => {
    if (!porMedir) return;
    porMedir.split(",").forEach((id) => {
      actualizarMetaGuardada(id, { medida: true });
      obtenerEstadoSimulacion(id).then((e) => anotarUltimoVuelo(id, e?.solucion)).catch(() => {});
    });
  }, [porMedir]);

  // El avance nunca retrocede, aunque un bloque nuevo traiga vuelos que aterrizan más tarde
  const pctMax = useRef(new Map());

  // ---------------- Al iniciar sesión: rearmar el panel con lo que el server tiene del usuario ----------------
  useEffect(() => {
    if (!puedeImportar) return undefined;
    let vivo = true;
    listarTareas().then((r) => {
      if (!vivo) return;
      setLimites({ importaciones: r?.maxImportaciones ?? MAX_IMPORTACIONES, simulaciones: r?.maxSimulaciones ?? MAX_SIMULACIONES });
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
        cancelarPerdidas(codUsuario, ids);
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
      if (e.fase === "curso") { e.pct = Math.max(e.pct, pctMax.current.get(s.id) ?? 0); pctMax.current.set(s.id, e.pct); }
      // "cierre" ya cuenta como completada para el usuario (check + X), aunque el server siga generando el reporte
      const estado = e.fase === "cierre" ? "ok"
        : e.fase === "fin" ? (e.resultado === "EXITOSO" ? "ok" : e.resultado === "ERRONEO" ? "error" : "aviso")
          : "cargando";
      lista.push({ id: s.id, clase: "simulacion", meta: s, ...e, estado });
    });
    return lista;
  }, [sistema, importaciones, misSimulaciones, ahora]);

  const quitarImportacion = useCallback((id) => {
    setImportaciones((prev) => { const sig = prev.filter((t) => t.id !== id); guardarImportaciones(sig); return sig; });
  }, []);

  // Todo terminó: se vacían solo las exitosas (no las simulaciones ni las que tienen error; el panel anima la salida)
  const vaciarTerminadas = useCallback(() => {
    const queda = (t) => t.estado === "cargando" || esPersistente(t);
    setImportaciones((prev) => { const sig = prev.filter(queda); guardarImportaciones(sig); return sig; });
    setSistema((prev) => Object.fromEntries(Object.entries(prev).filter(([, t]) => queda(t))));
  }, []);

  // Quitar = cancelar: una tarea de sistema con 'cancelar' (conTarea) deja de esperar su resultado
  const quitar = useCallback((t) => {
    if (t.clase === "importacion") quitarImportacion(t.id);
    else if (t.clase === "sistema") { if (t.cancelar) t.cancelar(); else quitarTarea(t.id); }
  }, [quitarImportacion, quitarTarea]);

  const reintentar = useCallback((t) => {
    if (t.clase === "importacion") reintentarImportacion(t);
    else if (t.clase === "sistema") t.reintentar?.();
  }, [reintentarImportacion]);

  // Una simulación termina para el usuario al descartarla (X del panel) o al cerrar su Dashboard de Estado final
  const descartarSimulacion = useCallback((id) => {
    const meta = leerMeta(id);
    if (meta && !meta.terminada) detenerSimulacion(id).catch(() => {});
    borrarSimulacion(id);
    olvidarSimulacion(id).catch(() => {});
    if (meta?.reporte) eliminarReporte(meta.reporte).catch(() => {});
  }, []);

  // ---------------- Cierre de sesión con tareas en curso ----------------
  const [salida, setSalida] = useState(null); // { salir } mientras se muestra el modal
  const tareasActivas = useMemo(() => ({
    importaciones: importaciones.filter((t) => t.estado === "cargando"),
    simulaciones: tareas.filter((t) => t.clase === "simulacion" && t.estado === "cargando"),
    exportaciones: tareas.filter((t) => t.clase === "sistema" && t.tipo === "exportacion" && t.estado === "cargando"),
    entregas: tareas.filter((t) => t.clase === "sistema" && t.tipo === "simulacion-entrega" && t.estado === "cargando"),
  }), [importaciones, tareas]);

  const pedirSalida = useCallback(async (salir) => {
    if (!Object.values(tareasActivas).some((l) => l.length)) return salir();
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
    tareas, quitar, reintentar, vaciarTerminadas, descartarSimulacion, procesos,
    cupoImportaciones: Math.max(0, limites.importaciones - importaciones.filter((t) => t.estado === "cargando").length),
    maxImportaciones: limites.importaciones,
    maxSimulaciones: limites.simulaciones,
    simulacionesAbiertas: misSimulaciones.length,
    // salida
    pedirSalida, salida, tareasActivas, resolverSalida,
  }), [iniciar, alTerminar, ponerTarea, quitarTarea, tareas, quitar, reintentar, vaciarTerminadas, descartarSimulacion, procesos, importaciones, misSimulaciones.length, pedirSalida, salida, tareasActivas, resolverSalida, limites]);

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
