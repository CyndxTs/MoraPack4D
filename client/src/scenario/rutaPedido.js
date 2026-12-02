/**
 * Ruta de un pedido a partir del escenario (segmentación vigente → lotes → cadena de vuelos).
 * Sirve para la barra con nodos (origen → escalas → destino), el resaltado en el mapa y el detalle por lote.
 */

// Segmentación vigente: la que no fue sustituida (o la última)
export function segmentacionVigente(order) {
  const segs = order?.segmentaciones ?? [];
  return segs.find((s) => !s.fechaHoraSustitucion) ?? segs[segs.length - 1] ?? null;
}

function tramosDeLote(lote, vuelosPorCodigo) {
  const tramos = (lote.vuelos ?? [])
    .map((c) => vuelosPorCodigo.get(c))
    .filter(Boolean)
    .map((f) => ({ codigo: f.code, origen: f.origin?.code, destino: f.destination?.code, inicio: f.startMs, fin: f.endMs }))
    .sort((a, b) => a.inicio - b.inicio);
  if (tramos.length) return tramos;
  return lote.origenCode && lote.destinoCode ? [{ codigo: null, origen: lote.origenCode, destino: lote.destinoCode, inicio: null, fin: null }] : [];
}

// Avance (0..1) sobre nodos repartidos por igual: cada tramo ocupa 1/n de la barra
function avanceDe(tramos, nowMs) {
  const n = tramos.length;
  if (!n) return 0;
  for (let i = 0; i < n; i++) {
    const t = tramos[i];
    if (t.inicio == null || t.fin == null) return 0;
    if (nowMs < t.inicio) return i / n;
    if (nowMs < t.fin) return (i + (nowMs - t.inicio) / Math.max(1, t.fin - t.inicio)) / n;
  }
  return 1;
}

// Dónde está el lote ahora: volando (código del vuelo) o esperando en un aeropuerto (código)
function ubicacionDe(tramos, nowMs) {
  for (let i = 0; i < tramos.length; i++) {
    const t = tramos[i];
    if (t.inicio == null) return {};
    if (nowMs < t.inicio) return i === 0 ? { esperaEn: t.origen, enOrigen: true } : { esperaEn: t.origen };
    if (nowMs < t.fin) return { vuelo: t.codigo };
  }
  return { entregadoEn: tramos[tramos.length - 1]?.destino };
}

export function rutaDePedido(order, escenario, nowMs) {
  const seg = segmentacionVigente(order);
  if (!seg) return null;
  const vuelosPorCodigo = new Map(escenario.flights.map((f) => [f.code, f]));
  const lotes = seg.lotes.map((l) => {
    const tramos = tramosDeLote(l, vuelosPorCodigo);
    const nodos = tramos.length ? [tramos[0].origen, ...tramos.map((t) => t.destino)] : [];
    return { codigo: l.loteCodigo, tamanio: l.loteTamanio, tramos, nodos, avance: avanceDe(tramos, nowMs), ...ubicacionDe(tramos, nowMs), fin: tramos.length ? tramos[tramos.length - 1].fin : null };
  }).filter((l) => l.tramos.length);
  if (!lotes.length) return null;

  // La barra principal sigue al lote que llega último (el que define la entrega)
  const principal = lotes.reduce((a, b) => ((b.fin ?? 0) > (a.fin ?? 0) ? b : a));
  const todos = lotes.flatMap((l) => l.tramos);
  const salidas = todos.map((t) => t.inicio).filter((t) => t != null && t <= nowMs);
  const llegadas = todos.map((t) => t.fin).filter((t) => t != null && t > nowMs);
  const entregado = lotes.every((l) => l.fin != null && l.fin <= nowMs);
  return {
    nodos: principal.nodos,
    avance: principal.avance,
    lotes,
    ultimaSalida: salidas.length ? Math.max(...salidas) : null,
    proximaLlegada: llegadas.length ? Math.min(...llegadas) : null,
    entregado,
    vuelos: [...new Set(todos.map((t) => t.codigo).filter(Boolean))],
    // Escalas donde alguna parte del pedido espera ahora (no el origen)
    esperas: [...new Set(lotes.filter((l) => l.esperaEn && !l.enOrigen).map((l) => l.esperaEn))],
    destino: principal.nodos[principal.nodos.length - 1],
  };
}

// Qué resaltar en el mapa al elegir un pedido
export function resaltadoDePedido(ruta, codDestino) {
  if (!ruta) return { vuelos: [], aeropuerto: codDestino ?? null };
  if (ruta.entregado) return { vuelos: [], aeropuerto: ruta.destino ?? codDestino };
  return { vuelos: ruta.vuelos, aeropuerto: ruta.esperas[0] ?? null };
}
