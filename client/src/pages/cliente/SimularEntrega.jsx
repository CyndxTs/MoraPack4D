import React, { useMemo, useState } from "react";
import { BotonServidor } from "../../servidor/Servidor";
import { Etiqueta, Modal, Segmentado } from "../../components/Gestion/Gestion";
import { formatFecha } from "../../utils/fechas";
import { zonaCorta } from "../../utils/zona";
import Metricas from "./Metricas";
import { metricasDe, pedidosDeSolucion } from "./calculoMetricas";
import ReporteCliente, { useReporteCliente } from "./ReporteCliente";
import { alternarPausa, cambiarVelocidad, cerrarResumen, terminarEntrega, useSimulacionEntrega, VELOCIDADES } from "./simulacionEntrega";

const OPCIONES = VELOCIDADES.map((v) => ({ value: v, label: `x${v}` }));

// Controles de la simulación, dentro de "Mostrar controles" (solo mientras corre): velocidad, pausa y terminar.
// El avance se ve en el panel de actividades
export function ControlesEntrega() {
  const { velocidad, pausada } = useSimulacionEntrega();
  return (
    <div className="sim-entrega" role="group" aria-label="Simulación de entregas">
      <Segmentado completo nombre="Velocidad de la simulación" opciones={OPCIONES} value={velocidad} onChange={cambiarVelocidad} />
      <div className="sim-entrega__acciones">
        <button type="button" className="boton boton--primario" onClick={alternarPausa}>{pausada ? "Continuar" : "Pausar"}</button>
        <button type="button" className="boton boton--fantasma" onClick={terminarEntrega}>Terminar</button>
      </div>
    </div>
  );
}

// Al terminar: métricas de lo simulado, cuándo llega cada pedido y su reporte (PDF o texto)
export function ResumenSimulacion() {
  const { resumen } = useSimulacionEntrega();
  const [viendo, setViendo] = useState(null);
  const { generar, generando } = useReporteCliente(setViendo);
  const filas = useMemo(() => (resumen ? pedidosDeSolucion(resumen.solucion, resumen.pedidos, resumen.reales) : []), [resumen]);
  const metricas = useMemo(() => metricasDe(filas), [filas]);
  if (!resumen) return null;
  if (viendo) return <ReporteCliente titulo="Reporte de la simulación" formatos pedido={viendo.pedido} inicial={viendo.archivo} onCerrar={() => setViendo(null)} />;
  return (
    <Modal titulo="Resumen de la simulación" descripcion={`Horas en ${zonaCorta()}. Los pedidos activos son un estimado: su ruta puede cambiar.`} onCerrar={cerrarResumen}
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={cerrarResumen}>Cerrar</button>
        <BotonServidor type="button" className="boton boton--primario" onClick={() => generar({ origen: "SIMULACION" })} disabled={generando}>{generando ? "Generando reporte..." : "Generar reporte"}</BotonServidor>
      </>}>
      <Metricas datos={metricas} etiqueta="Métricas de la simulación" />
      <ul className="resumen-sim">
        {filas.map((p) => (
          <li key={p.codigo}>
            <div><strong>Pedido {p.codigo}</strong><span>{p.destino} ({p.codDestino}) · {p.cantidad} {p.cantidad === 1 ? "producto" : "productos"}</span></div>
            <div>
              <Etiqueta tono={p.entregaMs == null ? "alerta" : p.real ? "ok" : "info"}>{p.entregaMs == null ? "Sin ruta" : p.real ? "Real" : "Estimado"}</Etiqueta>
              <span>{p.entregaMs == null ? "No llega dentro del plazo" : `${p.real ? "Llegó" : "Llegaría"} ${formatFecha(p.entregaMs)}`}</span>
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}