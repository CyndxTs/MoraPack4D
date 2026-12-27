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
export async function conReintentos(fn, { onIntento, onAceptada } = {}) {
  let aceptada = false;
  const ctx = { aceptada: () => { aceptada = true; onAceptada?.(); } };
  for (let intento = 1; ; intento += 1) {
    onIntento?.(intento);
    try {
      return await fn(ctx);
    } catch (e) {
      if (aceptada || intento >= INTENTOS_MAX || !esTransitorio(e)) throw e;
      await new Promise((res) => setTimeout(res, PAUSA_REINTENTO_MS));
    }
  }
}

const MOTIVO = { SIN_RESPUESTA: "no hay conexión con el servidor", TIMEOUT: "el servidor tardó demasiado en responder" };

// Detalle de un error. 'frase' (p. ej. "El pedido X no se canceló") se completa con el motivo si el server no respondió;
// si respondió, su mensaje ya dice qué pasó.
export function textoDeError(e, frase) {
  // 502, 503 y 504: contesta el hosting porque el server está apagado o encendiéndose
  const motivo = MOTIVO[e?.codigo] ?? (ESTADOS_TRANSITORIOS.includes(e?.status) ? "el servidor no está disponible" : null);
  if (motivo) return frase ? `${frase} porque ${motivo}.` : `${motivo.replace(/^./, (c) => c.toUpperCase())}.`;
  return e?.message || "Ocurrió un error.";
}

// Algo falló fuera de una actividad del panel (cargar una tabla, descargar un archivo...). El mismo aviso no se apila.
export function avisarError(titulo, e, reintentar) {
  const sinPermiso = e?.status === 403;
  const id = `aviso:${sinPermiso ? "permiso" : titulo}`;
  ponerTarea(id, {
    titulo: sinPermiso ? "Acción no permitida" : titulo, detalle: textoDeError(e), estado: "error",
    reintentar: reintentar ? () => { quitarTarea(id); reintentar(); } : null,
  });
}

const valor = (v, r) => (typeof v === "function" ? v(r) : v);

/**
 * Ejecuta 'fn' mostrando la tarea: en curso → terminada → o con error (queda con "Reintentar" y la X).
 *  - titulo / detalle: mientras corre (el panel agrega los puntos suspensivos al título).
 *  - tituloOk / detalleOk: al terminar bien; texto o función del resultado (por defecto el mensaje del server).
 *  - tituloError / fallo: título del error y frase que se completa con el motivo (ver textoDeError).
 *  - despues(resultado): al terminar bien, también tras "Reintentar".
 *  - reintentar: qué hacer al reintentar si quien llama necesita el resultado en su propio flujo (por defecto, repetir 'fn').
 * Devuelve lo que devuelva 'fn' (y relanza el error).
 */
export async function conTarea(opciones, fn) {
  // 'tipo' (p. ej. "exportacion") sirve para contarla entre las tareas en curso al cerrar sesión
  const { id = nuevaClave("accion"), titulo, detalle, tituloOk, detalleOk, tituloError, fallo, despues, tipo } = opciones;
  const reintentar = opciones.reintentar
    ? () => { quitarTarea(id); opciones.reintentar(); }
    : () => { conTarea({ ...opciones, id }, fn).catch(() => {}); };
  ponerTarea(id, { titulo, detalle, tipo, estado: "cargando", intento: 1, reintentar: null });
  try {
    const r = await conReintentos(fn, { onIntento: (n) => { if (n > 1) ponerTarea(id, { estado: "cargando", intento: n }); } });
    ponerTarea(id, { titulo: valor(tituloOk, r) ?? titulo, detalle: valor(detalleOk, r) ?? r?.mensaje ?? detalle ?? null, estado: "ok", intento: null });
    try { await despues?.(r); } catch { /* el refresco posterior no debe tumbar la tarea */ }
    return r;
  } catch (e) {
    ponerTarea(id, { titulo: tituloError ?? titulo, detalle: textoDeError(e, fallo), estado: "error", intento: null, reintentar });
    throw e;
  }
}

// La respuesta del server cuando una acción espera a que termine la planificación o la replanificación en curso
export const esPendiente = (r) => /(en cuanto|cuando) termine/i.test(r?.mensaje ?? "");

// Textos de cancelar un pedido (los mismos para el cliente y el trabajador)
export const cancelacionDe = (codigo) => ({
  titulo: "Cancelando pedido", detalle: `Se está cancelando el pedido ${codigo}.`, tituloOk: (r) => (esPendiente(r) ? "Cancelación registrada" : "Pedido cancelado"),
  tituloError: "No se pudo cancelar el pedido", fallo: `El pedido ${codigo} no se canceló`,
});

// Tras pedir una baja o un evento: el panel consulta al server qué quedó en proceso
export const revisarProcesos = () => emitir("procesos");
// Se deshizo: deja de mostrarse sin anunciarla como terminada
export const olvidarProceso = (clave) => emitir("proceso-olvidar", clave);
