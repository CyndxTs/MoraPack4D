import { emitir } from "../auth/eventos";

/**
 * Tareas del panel global desde cualquier parte (stores fuera de React, páginas, modales).
 * El panel decide cuándo se quita una terminada; aquí solo se informa su estado.
 */
let secuencia = 0;
export const nuevaClave = (prefijo) => `${prefijo}:${Date.now()}:${++secuencia}`;

export function ponerTarea(id, datos) { emitir("tarea", { id, ...datos }); }
export function quitarTarea(id) { emitir("tarea-quitar", id); }

// Cada llamada al server: 30 s de timeout (lo aplica axios en api/http.js) y 3 intentos en total (2 reintentos)
export const INTENTOS_MAX = 3;
const PAUSA_REINTENTO_MS = 1500;
const ESTADOS_TRANSITORIOS = [502, 503, 504];

// Solo se reintenta lo que pudo ser pasajero: sin respuesta, timeout o server caído/saturado. Un 4xx o un
// exito=false es una respuesta real del server y reintentar no lo cambia.
export const esTransitorio = (e) => e?.codigo === "SIN_RESPUESTA" || e?.codigo === "TIMEOUT" || ESTADOS_TRANSITORIOS.includes(e?.status);

/**
 * Ejecuta 'fn(ctx)' hasta 3 veces. Si 'fn' es una tarea asíncrona (el server la acepta y avisa el final por WebSocket)
 * debe llamar 'ctx.aceptada()' apenas el server responda 200: desde ahí ya no hay reintentos ni timeout, la tarea
 * queda a cargo del estado del WebSocket.
 */
export async function conReintentos(fn, { onIntento, onAceptada, cancelada } = {}) {
  let aceptada = false;
  const ctx = { aceptada: () => { aceptada = true; onAceptada?.(); } };
  for (let intento = 1; ; intento += 1) {
    onIntento?.(intento);
    try {
      return await fn(ctx);
    } catch (e) {
      if (aceptada || intento >= INTENTOS_MAX || !esTransitorio(e) || cancelada?.()) throw e;
      await new Promise((res) => setTimeout(res, PAUSA_REINTENTO_MS));
      if (cancelada?.()) throw e;
    }
  }
}

// Ejecuta 'fn' mostrando la tarea: en curso → completada (con el mensaje del server) o con error.
// Opciones: tituloOk / tituloError, 'despues(resultado)' (se ejecuta al terminar bien, también tras "Reintentar"),
// 'reintentable: false' si quien llama necesita el resultado en su propio flujo.
// Con error queda en el panel con "Reintentar" y la X (cancelar). Devuelve lo que devuelva 'fn' (y relanza el error).
export async function conTarea(opciones, fn) {
  // 'tipo' (p. ej. "exportacion") sirve para contarla entre las tareas en curso al cerrar sesión
  const { id = nuevaClave("accion"), titulo, detalle, tituloOk, tituloError, despues, reintentable = true, tipo } = opciones;
  let cancelada = false;
  const cancelar = () => { cancelada = true; quitarTarea(id); };
  const reintentar = reintentable ? () => { conTarea({ ...opciones, id }, fn).catch(() => {}); } : null;
  ponerTarea(id, { titulo, detalle, tipo, estado: "cargando", intento: 1, cancelar, reintentar: null });
  try {
    const r = await conReintentos(fn, {
      cancelada: () => cancelada,
      onIntento: (n) => {
        if (n > 1 && !cancelada) ponerTarea(id, { titulo, detalle: "El servidor no respondió a tiempo. Reintentando…", estado: "cargando", intento: n, cancelar, reintentar: null });
      },
    });
    if (!cancelada) {
      ponerTarea(id, { titulo: tituloOk ?? titulo, detalle: r?.mensaje ?? detalle ?? null, estado: "ok", intento: null, cancelar: null, reintentar: null });
      try { await despues?.(r); } catch { /* el refresco posterior no debe tumbar la tarea */ }
    }
    return r;
  } catch (e) {
    if (!cancelada) ponerTarea(id, { titulo: tituloError ?? titulo, detalle: e?.message ?? "Ocurrió un error.", estado: "error", intento: null, cancelar, reintentar });
    throw e;
  }
}

// Tras pedir una baja o un evento: el panel consulta al server qué quedó en proceso
export const revisarProcesos = () => emitir("procesos");
// Se deshizo: deja de mostrarse sin anunciarla como terminada
export const olvidarProceso = (clave) => emitir("proceso-olvidar", clave);
