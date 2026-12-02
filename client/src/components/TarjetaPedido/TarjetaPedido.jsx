import React, { useState } from "react";
import { formatFecha } from "../../utils/fechas";
import "./tarjetaPedido.scss";

const fecha = (ms) => (ms != null ? formatFecha(ms) : "—");

/**
 * Barra de avance con nodos: círculos con el código del aeropuerto encima (origen → escalas → destino).
 * avance 0..1 sobre tramos repartidos por igual.
 */
export function BarraNodos({ nodos = [], avance = 0, compacta = false }) {
  if (!nodos.length) return null;
  const n = Math.max(1, nodos.length - 1);
  return (
    <div className={`barra-nodos${compacta ? " barra-nodos--compacta" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(avance * 100)}
      aria-label={`Ruta ${nodos.join(" → ")}`}>
      <div className="barra-nodos__riel"><span style={{ transform: `scaleX(${avance})` }} /></div>
      {nodos.map((c, i) => {
        const pos = nodos.length === 1 ? 100 : (i / n) * 100;
        const alcanzado = avance >= i / n - 1e-6;
        return (
          <span key={`${c}-${i}`} className={`barra-nodos__nodo${alcanzado ? " is-alcanzado" : ""}`} style={{ left: `${pos}%` }}>
            <em>{c}</em>
          </span>
        );
      })}
    </div>
  );
}

/**
 * Tarjeta de pedido (cliente y trabajador):
 *   Pedido <código>  <estado>
 *   Generación | Procesamiento
 *   barra con nodos
 *   Última salida | Próxima llegada
 *   [Ver distribución por lote] [acción]
 */
export default function TarjetaPedido({ codigo, estado, subtitulo, generacionMs, procesamientoMs, ruta, seleccionado, nuevo, onClick, accion }) {
  const [detalle, setDetalle] = useState(false);
  return (
    <li className={`tarjeta-pedido${seleccionado ? " is-seleccionado" : ""}${nuevo ? " is-nuevo" : ""}`}>
      <button type="button" className="tarjeta-pedido__cuerpo" onClick={onClick} aria-pressed={!!seleccionado}>
        <div className="tarjeta-pedido__cabecera">
          <span className="tarjeta-pedido__codigo">Pedido {codigo}</span>
          {estado}
        </div>
        {subtitulo && <span className="tarjeta-pedido__sub">{subtitulo}</span>}
        <dl className="tarjeta-pedido__dos">
          <div><dt>Generación</dt><dd>{fecha(generacionMs)}</dd></div>
          <div><dt>Procesamiento</dt><dd>{procesamientoMs != null ? fecha(procesamientoMs) : "Pendiente"}</dd></div>
        </dl>
        {ruta?.nodos?.length > 0 && <BarraNodos nodos={ruta.nodos} avance={ruta.avance} />}
        {ruta && (
          <dl className="tarjeta-pedido__dos">
            <div><dt>Última salida</dt><dd>{fecha(ruta.ultimaSalida)}</dd></div>
            <div><dt>Próxima llegada</dt><dd>{fecha(ruta.proximaLlegada)}</dd></div>
          </dl>
        )}
      </button>
      {(ruta?.lotes?.length > 0 || accion) && (
        <div className="tarjeta-pedido__pie">
          {ruta?.lotes?.length > 0 && (
            <button type="button" className="tarjeta-pedido__ver" aria-expanded={detalle} onClick={() => setDetalle((v) => !v)}>
              {detalle ? "Ocultar distribución" : `Ver distribución (${ruta.lotes.length} ${ruta.lotes.length === 1 ? "lote" : "lotes"})`}
            </button>
          )}
          {accion}
        </div>
      )}
      {detalle && ruta && (
        <ul className="tarjeta-pedido__lotes">
          {ruta.lotes.map((l, i) => (
            <li key={l.codigo ?? i}>
              <div className="tarjeta-pedido__lote-cab">
                <span>Lote {i + 1}{l.codigo ? ` · ${l.codigo}` : ""}</span>
                <strong>{l.tamanio} {l.tamanio === 1 ? "producto" : "productos"}</strong>
              </div>
              <BarraNodos nodos={l.nodos} avance={l.avance} compacta />
              <span className="tarjeta-pedido__lote-estado">
                {l.vuelo ? `Volando en ${l.vuelo}` : l.entregadoEn ? `Llegó a ${l.entregadoEn}` : l.esperaEn ? `Esperando en ${l.esperaEn}` : "Planificado"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
