import { emitir } from "../auth/eventos";

/**
 * Tareas del panel global desde cualquier parte (stores fuera de React, páginas, modales).
 * El panel decide cuándo se quita una terminada; aquí solo se informa su estado.
 */
let secuencia = 0;
export const nuevaClave = (prefijo) => `${prefijo}:${Date.now()}:${++secuencia}`;

export function ponerTarea(id, datos) { emitir("tarea", { id, ...datos }); }
export function quitarTarea(id) { emitir("tarea-quitar", id); }

// Ejecuta 'fn' mostrando la tarea: en curso → completada (con el mensaje del server) o con error.
// tituloOk / tituloError opcionales. Devuelve lo que devuelva 'fn' (y relanza el error).
export async function conTarea({ id = nuevaClave("accion"), titulo, detalle, tituloOk, tituloError }, fn) {
  ponerTarea(id, { titulo, detalle, estado: "cargando" });
  try {
    const r = await fn();
    ponerTarea(id, { titulo: tituloOk ?? titulo, detalle: r?.mensaje ?? detalle ?? null, estado: "ok" });
    return r;
  } catch (e) {
    ponerTarea(id, { titulo: tituloError ?? titulo, detalle: e?.message ?? "Ocurrió un error.", estado: "error" });
    throw e;
  }
}
