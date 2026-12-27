import { parseServerDateTime } from "../../utils/fechas";

const HORA = 3600000;

// Su destino ya era una sede: se entregó al registrarse, sin ningún vuelo (el server lo marca con vencimiento = generación)
export const esEntregaDirecta = (p) => !!p.fueAtendido && !!p.fechaHoraGeneracion && p.fechaHoraGeneracion === p.fechaHoraExpiracion;

/**
 * Estado de un pedido tal como lo entiende el cliente, según la hora (real o simulada).
 * horasLimite: hasta cuántas horas antes del primer vuelo se puede cancelar (Parámetros). Después se prepara para salir.
 */
export function estadoDePedido(p, nowMs, horasLimite = 1) {
  if (p.estado === "CANCELADO") return { clave: "cancelado", texto: "Cancelado", tono: "neutro" };
  if (p.estado === "CANCELADO_POR_ERROR") return { clave: "fallido", texto: "No atendido", tono: "alerta" };
  if (p.cancelacionSolicitada) return { clave: "cancelando", texto: "Cancelación en proceso", tono: "aviso" };
  if (esEntregaDirecta(p)) return { clave: "llego", texto: "Entregado en sede", tono: "ok" };
  const salida = p.salidaMs ?? parseServerDateTime(p.fechaHoraPrimeraSalida);
  const llegada = p.llegadaMs ?? parseServerDateTime(p.fechaHoraUltimaLlegada);
  if (!p.fueAtendido || salida == null) return { clave: "espera", texto: "Planificando ruta", tono: "aviso" };
  if (nowMs >= llegada) return { clave: "llego", texto: "Llegó al destino", tono: "ok", salida, llegada };
  if (nowMs >= salida) return { clave: "camino", texto: "En curso", tono: "ambar", salida, llegada };
  if (nowMs >= salida - horasLimite * HORA) return { clave: "preparando", texto: "Preparando para el despegue", tono: "info", salida, llegada };
  return { clave: "planificado", texto: "Listo para despegar", tono: "info", salida, llegada };
}

// El server decide si se puede cancelar; aquí solo se oculta el botón en cuanto pasa el límite, sin volver a consultar
export const puedeCancelarse = (p, est) => !!p.cancelable && (est.clave === "espera" || est.clave === "planificado");