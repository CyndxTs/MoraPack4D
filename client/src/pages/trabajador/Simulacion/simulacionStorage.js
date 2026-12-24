import { emitir } from "../../../auth/eventos";
import { parseServerDateTime } from "../../../utils/fechas";

// Persistencia de una simulación en curso:
//  - meta (pequeña) en localStorage: la misma simulación se puede abrir en otra pestaña con su URL
//  - última solución en sessionStorage: al recargar (F5) el mapa no queda vacío hasta el siguiente bloque
// Cada cambio de meta emite "simulaciones" en el bus: el panel de tareas se actualiza al instante.

const KEY_META = (id) => `morapack.simulacion.${id}`;
const KEY_SOL = (id) => `morapack.simulacion.${id}.solucion`;
const DOS_DIAS_MS = 2 * 24 * 3600 * 1000;

export function leerMeta(id) {
  if (!id) return null;
  try { return JSON.parse(localStorage.getItem(KEY_META(id)) || "null"); } catch { return null; }
}

export function guardarMeta(id, meta) {
  try { localStorage.setItem(KEY_META(id), JSON.stringify(meta)); } catch { /* storage lleno */ }
  emitir("simulaciones");
  return meta;
}

// Mezcla cambios con lo guardado (lo usa el panel, que no tiene la meta en su estado)
export function actualizarMetaGuardada(id, cambios) {
  const actual = leerMeta(id);
  if (!actual) return null;
  return guardarMeta(id, { ...actual, ...cambios });
}

export function borrarSimulacion(id) {
  localStorage.removeItem(KEY_META(id));
  sessionStorage.removeItem(KEY_SOL(id));
  emitir("simulaciones");
}

const esClaveMeta = (k) => /^morapack\.simulacion\.[^.]+$/.test(k);

// Todas las simulaciones de este navegador: [{ id, ...meta }] (más antigua primero)
export function listarSimulaciones() {
  const lista = [];
  Object.keys(localStorage).filter(esClaveMeta).forEach((k) => {
    try {
      const meta = JSON.parse(localStorage.getItem(k));
      if (meta) lista.push({ id: k.split(".")[2], ...meta });
    } catch { /* ignorar */ }
  });
  return lista.sort((a, b) => (a.creadaEn ?? 0) - (b.creadaEn ?? 0));
}

// Al cerrar sesión: el server es quien las devuelve al volver a entrar (task-list)
export function borrarTodasLasSimulaciones() {
  Object.keys(localStorage).filter(esClaveMeta).forEach((k) => {
    localStorage.removeItem(k);
    sessionStorage.removeItem(`${k}.solucion`);
  });
  emitir("simulaciones");
}

// Meta rearmada con lo que guarda el server (otra pestaña/equipo o tras volver a iniciar sesión)
export function metaDesdeServer(tarea, codUsuario) {
  const m = tarea.meta ?? {};
  const inicioMs = parseServerDateTime(m.fechaHoraInicio);
  const finMs = parseServerDateTime(m.fechaHoraFin);
  if (inicioMs == null || finMs == null) return null;
  const terminada = tarea.estado && tarea.estado !== "EN_CURSO" ? tarea.estado : undefined;
  return {
    inicioMs,
    finMs,
    multiplicador: Number(m.multiplicadorTemporal) || 120,
    salto: Number(m.saltoDeAlgoritmo) || 2,
    realInicioMs: m.realInicioMs ?? null,
    creadaEn: m.creadaEnMs ?? Date.now(),
    codUsuario,
    ...(terminada ? { terminada } : {}),
    ...(tarea.mensaje && terminada === "COLAPSO" ? { mensajeColapso: tarea.mensaje } : {}),
    ...(m.colapso ? { colapso: m.colapso } : terminada === "COLAPSO" ? { colapso: tarea.mensaje || true } : {}),
    ...(tarea.reporte?.nombre ? { reporte: { nombre: tarea.reporte.nombre, ruta: tarea.reporte.ruta } } : {}),
  };
}

// Tiempo simulado actual de una simulación (mismo cálculo que el reloj de la pantalla)
export function ahoraSimulado(meta, ahora = Date.now()) {
  if (meta.congeladoEn) return meta.congeladoEn;
  if (!meta.realInicioMs) return meta.inicioMs;
  return meta.inicioMs + (ahora - meta.realInicioMs) * meta.multiplicador;
}

// Hasta dónde se ve la simulación en el mapa: su fecha fin o el aterrizaje del último vuelo, lo que pase después
const finVisual = (meta) => Math.max(meta.finMs, meta.ultimoVueloMs ?? 0);

// Guarda la llegada más lejana de las soluciones recibidas (con ella se mide el avance)
export function anotarUltimoVuelo(id, solucion) {
  const meta = leerMeta(id);
  if (!meta) return;
  let ultimo = meta.ultimoVueloMs ?? 0;
  (solucion?.vuelosEnTransito ?? []).forEach((v) => { const t = parseServerDateTime(v.fechaHoraLlegada); if (t != null && t > ultimo) ultimo = t; });
  if (ultimo > (meta.ultimoVueloMs ?? 0)) guardarMeta(id, { ...meta, ultimoVueloMs: ultimo });
}

// Estado para el panel: { fase, resultado?, pct }. El avance es el de lo que se ve, no el del server (que planifica por
// adelantado y termina antes): solo llega a 100% cuando el reloj simulado pasó el final y aterrizó el último vuelo.
//  - iniciando: aún no llega el primer bloque
//  - curso:     el reloj simulado sigue corriendo (aunque el server ya haya terminado)
//  - cierre:    la visualización terminó, pero el server sigue cerrando la semana. Ya se puede ver o quitar.
//  - fin:       terminó en la pantalla y en el server (EXITOSO o COLAPSO), o se cortó (FORZADO, ERRONEO o REINICIO del server)
//  - colapso:   (además de la fase) la simulación detectó un colapso y sigue hasta su plazo
export function estadoDeSimulacion(meta, ahora = Date.now()) {
  const fin = finVisual(meta);
  const simulado = Math.min(fin, ahoraSimulado(meta, ahora));
  const pct = Math.max(0, Math.min(100, ((simulado - meta.inicioMs) / Math.max(1, fin - meta.inicioMs)) * 100));
  const colapso = !!meta.colapso || meta.terminada === "COLAPSO";
  if (["FORZADO", "ERRONEO", "REINICIO"].includes(meta.terminada)) return { fase: "fin", resultado: meta.terminada, pct, colapso };
  if (!meta.realInicioMs && !meta.terminada) return { fase: "iniciando", pct: 0, colapso };
  if (meta.congeladoEn || (meta.terminada && simulado >= fin)) {
    return meta.terminada ? { fase: "fin", resultado: meta.terminada, pct: 100, colapso } : { fase: "cierre", pct: 100, colapso };
  }
  return { fase: "curso", pct: Math.min(99, pct), colapso };
}

export function leerSolucion(id) {
  try { return JSON.parse(sessionStorage.getItem(KEY_SOL(id)) || "null"); } catch { return null; }
}

export function guardarSolucion(id, solucion) {
  try { sessionStorage.setItem(KEY_SOL(id), JSON.stringify(solucion)); } catch { /* demasiado grande: se omite */ }
}

// Limpia metas de simulaciones viejas que nunca se cerraron
export function limpiarSimulacionesViejas() {
  const ahora = Date.now();
  Object.keys(localStorage)
    .filter((k) => /^morapack\.simulacion\.[^.]+$/.test(k))
    .forEach((k) => {
      try {
        const meta = JSON.parse(localStorage.getItem(k));
        if (!meta?.creadaEn || ahora - meta.creadaEn > DOS_DIAS_MS) localStorage.removeItem(k);
      } catch { localStorage.removeItem(k); }
    });
}

// La simulación abierta más reciente de este navegador (para volver a ella al entrar a "Simulación")
export function simulacionActiva() {
  let mejor = null;
  Object.keys(localStorage)
    .filter((k) => /^morapack\.simulacion\.[^.]+$/.test(k))
    .forEach((k) => {
      try {
        const meta = JSON.parse(localStorage.getItem(k));
        if (meta?.creadaEn && (!mejor || meta.creadaEn > mejor.creadaEn)) mejor = { id: k.split(".")[2], creadaEn: meta.creadaEn };
      } catch { /* ignorar */ }
    });
  return mejor?.id ?? null;
}
