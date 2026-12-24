import React, { useState } from "react";
import { Modal, Segmentado } from "../../components/Gestion/Gestion";
import { useAuth } from "../../auth/AuthContext";
import { alternarPausa, cambiarVelocidad, detenerEntrega, simularEntregas, useSimulacionEntrega, VELOCIDADES } from "./simulacionEntrega";

const OPCIONES = VELOCIDADES.map((v) => ({ value: v, label: `x${v}` }));

// Controles de la simulación, dentro de "Mostrar controles" (solo mientras corre): avance, velocidad, pausa y terminar
export function ControlesEntrega({ nowMs }) {
  const { inicioMs, finMs, velocidad, pausada } = useSimulacionEntrega();
  const pct = Math.max(0, Math.min(1, (nowMs - inicioMs) / Math.max(1, finMs - inicioMs)));
  return (
    <div className="sim-entrega" role="group" aria-label="Simulación de entregas">
      <div className="sim-entrega__fila"><strong>Avance</strong><span>{Math.floor(pct * 100)}%</span></div>
      <div className="sim-entrega__avance" role="progressbar" aria-label="Avance de la simulación" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(pct * 100)}><span style={{ transform: `scaleX(${pct})` }} /></div>
      <Segmentado completo nombre="Velocidad de la simulación" opciones={OPCIONES} value={velocidad} onChange={cambiarVelocidad} />
      <div className="sim-entrega__acciones">
        <button type="button" className="boton boton--primario" onClick={alternarPausa}>{pausada ? "Continuar" : "Pausar"}</button>
        <button type="button" className="boton boton--fantasma" onClick={detenerEntrega}>Terminar</button>
      </div>
    </div>
  );
}

// Botón "Simular entrega" sobre el mapa (mientras corre, sus controles están en ControlesEntrega)
export default function SimularEntrega({ hayActivos }) {
  const { codigoDemo } = useAuth();
  const { fase } = useSimulacionEntrega();
  const [confirmar, setConfirmar] = useState(false);

  if (fase === "corriendo") return null;
  return (
    <>
      <button type="button" className="boton boton--primario sim-entrega__boton" disabled={!hayActivos || fase === "planificando"}
        title={hayActivos ? undefined : "Necesitas al menos un pedido activo"} onClick={() => setConfirmar(true)}>
        {fase === "planificando" ? "Preparando simulación..." : "Simular entrega"}
      </button>
      {confirmar && (
        <Modal titulo="Simular entrega" ancho="angosto" onCerrar={() => setConfirmar(false)}
          pie={<>
            <button type="button" className="boton boton--fantasma" onClick={() => setConfirmar(false)}>Cancelar</button>
            <button type="button" className="boton boton--primario" onClick={() => { setConfirmar(false); simularEntregas(); }}>Simular</button>
          </>}>
          <p className="modal2__texto">Verás en el mapa, a velocidad rápida, cómo llegarían tus pedidos activos según la operación de este momento. Puedes pausarla o cambiar su velocidad desde los controles del mapa.</p>
          <p className="modal2__nota">{codigoDemo
            ? "Es una simulación de la demo: tus pedidos no se enviarán de verdad. Para enviarlos, crea tu propia cuenta."
            : "Es una estimación: la ruta final puede cambiar."}</p>
        </Modal>
      )}
    </>
  );
}
