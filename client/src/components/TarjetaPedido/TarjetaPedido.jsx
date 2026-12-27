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

// Progreso del pedido en %: productos ponderados por lo que ya volaron de su ruta
export function BarraProgreso({ valor = 0 }) {
  const pct = Math.round(Math.max(0, Math.min(1, valor)) * 100);
  return (
    <div className="tarjeta-pedido__progreso">
      <div className="tarjeta-pedido__progreso-fila"><span>Progreso</span><strong>{pct}%</strong></div>
      <div className="tarjeta-pedido__progreso-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
    </div>
  );
}

const estadoLote = (l) => (l.vuelo ? `Volando en ${l.vuelo}` : l.entregadoEn ? `Llegó a ${l.entregadoEn}`
  : l.esperaEn ? `${l.enOrigen ? "Por salir de" : "Esperando en"} ${l.esperaEn}${l.siguiente?.inicio != null ? ` · sale ${formatFecha(l.siguiente.inicio)}` : ""}` : "Planificado");

/**
 * Tarjeta de pedido (cliente y trabajador):
 *   Pedido <código>  <estado>
 *   productos → destino
 *   Generación | Vencimiento
 *   Progreso (%)
 *   [Ver distribución]: por lote, su ruta con nodos y Última salida | Próxima llegada
 * progreso null = sin barra. marcable: se está eligiendo (casilla en la cabecera y el clic marca o desmarca).
 */
export default function TarjetaPedido({ codigo, estado, subtitulo, generacionMs, vencimientoMs, progreso = 0, ruta, seleccionado, nuevo, onClick, accion, nota, marcable = false, marcado = false, bloqueado = false }) {
  const [detalle, setDetalle] = useState(false);
  const lotes = ruta?.lotes ?? [];
  return (
    <li className={`tarjeta-pedido${marcable ? " is-marcable" : ""}${bloqueado ? " is-bloqueado" : ""}${seleccionado || marcado ? " is-seleccionado" : ""}${nuevo ? " is-nuevo" : ""}`}>
      <button type="button" className="tarjeta-pedido__cuerpo" onClick={onClick} aria-pressed={marcable ? marcado : !!seleccionado} disabled={bloqueado}>
        <div className="tarjeta-pedido__cabecera">
          <span className="tarjeta-pedido__codigo">
            {marcable && <span className={`tarjeta-pedido__casilla${marcado ? " is-marcada" : ""}`} aria-hidden="true">{marcado && <svg viewBox="0 0 16 16" width="12" height="12"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span>}
            Pedido {codigo}
          </span>
          {estado}
        </div>
        {subtitulo && <span className="tarjeta-pedido__sub">{subtitulo}</span>}
        {nota && <span className="tarjeta-pedido__nota">{nota}</span>}
        <dl className="tarjeta-pedido__dos">
          <div><dt>Generación</dt><dd>{fecha(generacionMs)}</dd></div>
          <div><dt>Vencimiento</dt><dd>{vencimientoMs != null ? fecha(vencimientoMs) : "Pendiente"}</dd></div>
        </dl>
        {progreso != null && <BarraProgreso valor={progreso} />}
      </button>
      {(lotes.length > 0 || accion) && (
        <div className="tarjeta-pedido__pie">
          {lotes.length > 0 && (
            <button type="button" className="tarjeta-pedido__ver" aria-expanded={detalle} onClick={() => setDetalle((v) => !v)}>
              {detalle ? "Ocultar distribución" : `Ver distribución (${lotes.length} ${lotes.length === 1 ? "lote" : "lotes"})`}
            </button>
          )}
          {accion}
        </div>
      )}
      {detalle && lotes.length > 0 && (
        <ul className="tarjeta-pedido__lotes">
          {lotes.map((l, i) => (
            <li key={l.codigo ?? i}>
              <div className="tarjeta-pedido__lote-cab">
                <span>Lote {i + 1}{l.codigo ? ` · ${l.codigo}` : ""}</span>
                <strong>{l.tamanio} {l.tamanio === 1 ? "producto" : "productos"}</strong>
              </div>
              <BarraNodos nodos={l.nodos} avance={l.avance} compacta />
              <dl className="tarjeta-pedido__dos">
                <div><dt>Última salida</dt><dd>{fecha(l.ultimaSalida)}</dd></div>
                <div><dt>Próxima llegada</dt><dd>{fecha(l.proximaLlegada)}</dd></div>
              </dl>
              <span className="tarjeta-pedido__lote-estado">{estadoLote(l)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
