import { stockEn } from "../../../scenario/vista";
import { nivelDe } from "../../../scenario/alertas";
import { parseServerDateTime } from "../../../utils/fechas";

// Cálculos del Dashboard de Estado a partir del escenario (operación o simulación). 'ahora' va redondeado para no
// recalcular todo en cada tic del reloj.
const HORA = 3600000;
const HORAS_ANTES = 24;
const HORAS_DESPUES = 24;

/**
 * Las tres medidas de cada plan, en porcentaje. Sin pedidos atendidos no hay nada que medir (null).
 *  - ocupacion: espacio usado en los vuelos del plan (más es mejor)
 *  - plazo: parte del plazo de entrega que se consume (menos es mejor)
 *  - desviacion: distancia de más frente a la línea recta (menos es mejor)
 */
const medir = (util, desv, disp, atendidos) => (atendidos > 0 && [util, desv, disp].every(Number.isFinite)
  ? { ocupacion: (1 - disp) * 100, plazo: util * 100, desviacion: desv * 100 }
  : { ocupacion: null, plazo: null, desviacion: null });

export function evolucionDeMedidas(escenario) {
  const puntos = escenario.historial.map((h) => ({ ms: h.ms, ...medir(h.utilizacionTemporal, h.desviacionEspacial, h.disposicionOperacional, h.pedidosAtendidos) }));
  if (puntos.length || !escenario.metricas) return puntos;
  const m = escenario.metricas;
  return [{ ms: escenario.recibidoEn, ...medir(m.utilizacionTemporal, m.desviacionEspacial, m.disposicionOperacional, escenario.orders.length) }];
}

export function pedidosPorEstado(escenario, ahora, horasLimite) {
  const salidas = new Map(escenario.flights.map((f) => [f.code, f.startMs]));
  const n = { ruta: escenario.pendientes.length, listo: 0, preparando: 0, curso: 0, llego: 0 };
  escenario.orders.forEach((p) => {
    if (p.generacionMs != null && p.generacionMs > ahora) return;
    if (p.entregaMs != null && ahora >= p.entregaMs) { n.llego += 1; return; }
    const inicios = p.segmentaciones.flatMap((s) => s.lotes.flatMap((l) => l.vuelos.map((v) => salidas.get(v)))).filter((t) => t != null);
    if (!inicios.length) n.ruta += 1;
    else {
      const salida = Math.min(...inicios);
      if (ahora >= salida) n.curso += 1;
      else if (ahora >= salida - horasLimite * HORA) n.preparando += 1;
      else n.listo += 1;
    }
  });
  return [
    { nombre: "Planificando ruta", valor: n.ruta, color: "#5F76B3" },
    { nombre: "Listo para despegar", valor: n.listo, color: "#3B8EEA" },
    { nombre: "Preparando para el despegue", valor: n.preparando, color: "#9B7BEA" },
    { nombre: "En curso", valor: n.curso, color: "#D98A1F" },
    { nombre: "Llegó al destino", valor: n.llego, color: "#39D98A" },
    { nombre: "No atendido", valor: escenario.noAtendidos.length, color: "#FF6B7A" },
  ].filter((e) => e.valor > 0);
}

// Acumulado de pedidos registrados y entregados desde el más antiguo que sigue a la vista
export function registradosYEntregados(escenario, ahora) {
  const gen = [...escenario.orders.map((p) => p.generacionMs), ...[...escenario.noAtendidos, ...escenario.pendientes].map((p) => parseServerDateTime(p.fechaHoraGeneracion))].filter((t) => t != null && t <= ahora).sort((a, b) => a - b);
  if (!gen.length) return [];
  const ent = escenario.orders.map((p) => p.entregaMs).filter((t) => t != null && t <= ahora).sort((a, b) => a - b);
  const desde = Math.floor(gen[0] / HORA) * HORA;
  const paso = Math.max(HORA, Math.ceil((ahora - desde) / HORA / 60) * HORA);
  const serie = [];
  let g = 0, e = 0;
  for (let t = desde; ; t += paso) {
    const corte = Math.min(t, ahora);
    while (g < gen.length && gen[g] <= corte) g += 1;
    while (e < ent.length && ent[e] <= corte) e += 1;
    serie.push({ ms: corte, registrados: g, entregados: e });
    if (t >= ahora) return serie;
  }
}

// Hora a hora, de 24 h antes a 24 h después: carga volando o en almacén, y cuántos almacenes están en cada nivel
export function cargaPorHora(escenario, ahora) {
  const base = Math.floor(ahora / HORA) * HORA;
  const aeropuertos = Object.values(escenario.airports);
  const conLimite = aeropuertos.filter((a) => !a.esSede && a.capacidad > 0);
  return Array.from({ length: HORAS_ANTES + HORAS_DESPUES + 1 }, (_, i) => {
    const ms = base + (i - HORAS_ANTES) * HORA;
    const volando = escenario.flights.reduce((s, f) => s + (ms >= f.startMs && ms < f.endMs ? f.capacity : 0), 0);
    const almacen = aeropuertos.reduce((s, a) => s + stockEn(a, ms), 0);
    const niveles = { verde: 0, amarillo: 0, rojo: 0 };
    conLimite.forEach((a) => { const stock = stockEn(a, ms); if (stock > 0) niveles[nivelDe("almacen", (stock / a.capacidad) * 100)] += 1; });
    return { ms, volando, almacen, ...niveles };
  });
}

// Vuelos en el aire o por salir, según qué tan llenos van
export function llenadoDeVuelos(escenario, ahora) {
  const rangos = ["0 a 20 %", "20 a 40 %", "40 a 60 %", "60 a 80 %", "80 a 100 %"].map((rango) => ({ rango, vuelos: 0 }));
  escenario.flights.forEach((f) => {
    if (f.endMs <= ahora || !(f.planeCapacity > 0) || !(f.capacity > 0)) return;
    rangos[Math.min(4, Math.floor((f.capacity / f.planeCapacity) * 5))].vuelos += 1;
  });
  return rangos;
}

// Observaciones del plan: cuántos pedidos tuvieron algún problema, por motivo. Los pedidos uno a uno van en el reporte.
//  - Sin ruta a tiempo (colapso) o afectados por un evento: los no atendidos del último plan
//  - Cancelados por el cliente y vencidos sin entregar: los de los últimos días
export function observaciones(escenario) {
  const vistos = new Map();
  escenario.noAtendidos.forEach((p) => vistos.set(p.codigo, p.motivo === "EVENTO" ? "evento" : "colapso"));
  escenario.cancelados.forEach((p) => { if (!vistos.has(p.codigo)) vistos.set(p.codigo, p.motivo === "CANCELADO" ? "cancelado" : "vencido"); });
  const cuenta = (m) => [...vistos.values()].filter((v) => v === m).length;
  return [
    { clave: "colapso", tono: "alerta", titulo: "Sin atender por colapso", detalle: "No encontraron ruta dentro de su plazo en el último plan.", valor: cuenta("colapso") },
    { clave: "evento", tono: "aviso", titulo: "Afectados por un evento", detalle: "Un cierre, cancelación o reajuste los dejó sin ruta.", valor: cuenta("evento") },
    { clave: "vencido", tono: "alerta", titulo: "Vencidos sin entregar", detalle: "Se pasó su plazo máximo sin llegar a destino (últimos 3 días).", valor: cuenta("vencido") },
    { clave: "cancelado", tono: "neutro", titulo: "Cancelados por el cliente", detalle: "Los cancelaron antes de salir (últimos 3 días).", valor: cuenta("cancelado") },
  ].filter((o) => o.valor > 0);
}
