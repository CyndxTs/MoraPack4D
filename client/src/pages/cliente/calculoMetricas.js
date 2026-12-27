import { parseServerDateTime } from "../../utils/fechas";
import { esEntregaDirecta } from "./estadoPedido";

const HORA = 3600000;
const promedio = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);

/**
 * Métricas de un grupo de pedidos (todos los del cliente o los de una simulación), iguales a las de los reportes.
 * 'pedidos': { cantidad, registroMs, plazoMs, entregaMs }
 */
export function metricasDe(pedidos) {
  const entregados = pedidos.filter((p) => p.entregaMs != null);
  return {
    pedidos: pedidos.length,
    productos: pedidos.reduce((s, p) => s + (p.cantidad ?? 0), 0),
    entregados: entregados.length,
    aTiempo: entregados.filter((p) => p.plazoMs == null || p.entregaMs <= p.plazoMs).length,
    horasPromedio: promedio(entregados.filter((p) => p.registroMs != null).map((p) => (p.entregaMs - p.registroMs) / HORA)),
    plazoUtilizado: promedio(entregados.filter((p) => p.plazoMs > p.registroMs).map((p) => (p.entregaMs - p.registroMs) / (p.plazoMs - p.registroMs))),
  };
}

// Pedidos de la solución simulada: cada uno llega cuando aterriza su último vuelo. Si uno ya entregado no trae
// recorrido (entrega directa o detalle borrado) vale su entrega real; los demás sin ruta quedan sin entrega.
export function pedidosDeSolucion(solucion, elegidos = [], reales = []) {
  const llegada = new Map((solucion?.vuelosEnTransito ?? []).map((v) => [v.codigo, parseServerDateTime(v.fechaHoraLlegada)]));
  const conRuta = new Map((solucion?.pedidosAtendidos ?? []).map((p) => [p.codigo, p]));
  return elegidos.map((e) => {
    const p = conRuta.get(e.codigo);
    const llegadas = (p?.segmentacionVigente?.lotesPorRuta ?? []).flatMap((l) => l.codVuelos ?? []).map((c) => llegada.get(c)).filter((t) => t != null);
    const yaLlego = esEntregaDirecta(e) ? parseServerDateTime(e.fechaHoraGeneracion) : e.fueAtendido ? parseServerDateTime(e.fechaHoraUltimaLlegada) : null;
    const sinRecorrido = !llegadas.length && yaLlego != null && yaLlego <= Date.now();
    return {
      codigo: e.codigo, cantidad: e.cantidadSolicitada, destino: e.ciudadDestino ?? e.codDestino, codDestino: e.codDestino,
      registroMs: parseServerDateTime(e.fechaHoraGeneracion), plazoMs: parseServerDateTime(p?.fechaHoraExpiracion ?? e.fechaHoraExpiracion),
      entregaMs: llegadas.length ? Math.max(...llegadas) : sinRecorrido ? yaLlego : null, real: sinRecorrido || reales.includes(e.codigo),
    };
  });
}

export const textoDuracion = (horas) => {
  if (horas == null) return "—";
  const h = Math.round(horas);
  return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${h} h`;
};
export const textoPorcentaje = (v) => (v == null ? "—" : `${Math.round(v * 100)} %`);