import React, { useMemo, useState } from "react";
import { BotonServidor } from "../../servidor/Servidor";
import { Etiqueta, Modal } from "../../components/Gestion/Gestion";
import { useAuth } from "../../auth/AuthContext";
import { formatFecha, parseServerDateTime } from "../../utils/fechas";
import { zonaCorta } from "../../utils/zona";
import { esEntregaDirecta } from "./estadoPedido";
import { MAX_SIMULAR } from "./simulacionEntrega";

const MODOS = {
  simular: { titulo: "Simular envíos", ayuda: "Los activos muestran una ruta estimada y los entregados repiten su recorrido real.", accion: "Simular", max: MAX_SIMULAR },
  reporte: { titulo: "Generar reporte", ayuda: "El reporte incluye las métricas de los pedidos que elijas.", accion: "Generar reporte", max: 100 },
};
const Casilla = ({ marcada }) => (
  <span className={`tarjeta-pedido__casilla${marcada ? " is-marcada" : ""}`} aria-hidden="true">
    {marcada && <svg viewBox="0 0 16 16" width="12" height="12"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
  </span>
);

/**
 * Modal para elegir pedidos, activos y entregados en una misma lista, para simularlos o para su reporte.
 *  - modo: "simular" | "reporte"
 *  - activos, entregados: las listas que ya tiene la pantalla (aquí no se pide nada al server)
 *  - estadoDe(pedido): { texto, tono } de un pedido activo
 *  - onConfirmar(pedidos)
 */
export default function ElegirPedidos({ modo, activos, entregados, estadoDe, onCerrar, onConfirmar }) {
  const { titulo, ayuda, accion, max } = MODOS[modo];
  const { codigoDemo } = useAuth();
  const [busqueda, setBusqueda] = useState("");
  const [marcados, setMarcados] = useState(() => new Set());

  const todos = useMemo(() => [...activos, ...entregados], [activos, entregados]);
  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const coincide = (p) => !q || `${p.codigo} ${p.ciudadDestino ?? ""} ${p.codDestino}`.toLowerCase().includes(q);
    return { activos: activos.filter(coincide), entregados: entregados.filter(coincide) };
  }, [activos, entregados, busqueda]);
  const lleno = marcados.size >= max;
  // Una entrega directa no voló: no hay nada que simular (en el reporte sí entra)
  const sinRecorrido = (p) => modo === "simular" && esEntregaDirecta(p);

  const alternar = (codigo) => setMarcados((prev) => {
    const sig = new Set(prev);
    if (!sig.delete(codigo) && sig.size < max) sig.add(codigo);
    return sig;
  });
  // Marca los del grupo hasta el máximo; si ya están todos (o no cabe ninguno más), los quita
  const alternarGrupo = (lista, quitar) => setMarcados((prev) => {
    const sig = new Set(prev);
    lista.forEach((p) => { if (quitar) sig.delete(p.codigo); else if (sig.size < max) sig.add(p.codigo); });
    return sig;
  });

  const grupo = (nombre, lista, esEntregado) => {
    if (!lista.length) return null;
    const elegibles = lista.filter((p) => !sinRecorrido(p));
    const puestos = elegibles.filter((p) => marcados.has(p.codigo)).length;
    const quitar = (puestos > 0 && puestos === elegibles.length) || (lleno && puestos > 0);
    return (
      <section aria-label={nombre}>
        <header className="elegir__grupo">
          <strong>{nombre} <span>({lista.length})</span></strong>
          <button type="button" className="enlace-boton" onClick={() => alternarGrupo(elegibles, quitar)} disabled={!elegibles.length || (lleno && !quitar)}>{quitar ? "Quitar todos" : "Elegir todos"}</button>
        </header>
        <ul className="elegir__lista">
          {lista.map((p) => {
            const marcado = marcados.has(p.codigo);
            const noVolo = sinRecorrido(p);
            const est = esEntregado ? { texto: esEntregaDirecta(p) ? "Entregado en sede" : "Entregado", tono: "ok" } : estadoDe(p);
            const fecha = esEntregado && p.fechaHoraUltimaLlegada ? `Entregado el ${formatFecha(parseServerDateTime(p.fechaHoraUltimaLlegada))}` : `Registrado el ${formatFecha(parseServerDateTime(p.fechaHoraGeneracion))}`;
            return (
              <li key={p.codigo}>
                <button type="button" role="checkbox" aria-checked={marcado} className={`elegir__pedido${marcado ? " is-marcado" : ""}${noVolo ? " is-directo" : ""}`} onClick={() => alternar(p.codigo)} disabled={noVolo || (lleno && !marcado)}>
                  <Casilla marcada={marcado} />
                  <span className="elegir__datos">
                    <strong>Pedido {p.codigo}</strong>
                    <span>{p.cantidadSolicitada} {p.cantidadSolicitada === 1 ? "producto" : "productos"} · {p.ciudadDestino ?? p.codDestino} ({p.codDestino})</span>
                    <small>{fecha}</small>
                    {noVolo && <small className="elegir__motivo">Se entregó directo en la sede, sin vuelos: no se puede simular.</small>}
                  </span>
                  <Etiqueta tono={est.tono}>{est.texto}</Etiqueta>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };

  const nada = !visibles.activos.length && !visibles.entregados.length;
  return (
    <Modal titulo={titulo} descripcion={`${ayuda} Horas en ${zonaCorta()}.`} onCerrar={onCerrar}
      pie={<>
        <span className="elegir__cuenta" aria-live="polite">{marcados.size} de {max}</span>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar}>Cancelar</button>
        <BotonServidor type="button" className="boton boton--primario" onClick={() => onConfirmar(todos.filter((p) => marcados.has(p.codigo)))} disabled={marcados.size === 0}>{accion}</BotonServidor>
      </>}>
      <input type="search" className="elegir__buscar" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por código o destino" aria-label="Buscar pedidos" />
      {modo === "simular" && codigoDemo && <p className="modal2__nota">Es una simulación de la demo: tus pedidos no se envían de verdad.</p>}
      <div className="elegir">
        {grupo("Activos", visibles.activos, false)}
        {grupo("Entregados", visibles.entregados, true)}
        {nada && <p className="elegir__aviso">{todos.length ? "Ningún pedido coincide con la búsqueda." : "Aún no tienes pedidos activos ni entregados."}</p>}
      </div>
    </Modal>
  );
}