import React, { useEffect, useState } from "react";
import { formatCompactNumber } from "../utils/format";
import { estadoDeFlota } from "./vista";
import { useAlertas } from "./alertas";

// Leyenda y estado de flota empiezan minimizados en todas las vistas
function Card({ icon, iconStyle, title, collapsedArrow = "▲", expandedArrow = "▼", defaultCollapsed = true, children }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  return (
    <div className={`legend-card ${collapsed ? "legend-card--collapsed" : ""}`}>
      <button type="button" className="legend-card-header" onClick={() => setCollapsed((c) => !c)}>
        <span className="legend-card-info-icon" style={iconStyle}>{icon}</span>
        <span className="legend-card-title">{title}</span>
        <span className="legend-card-toggle">{collapsed ? collapsedArrow : expandedArrow}</span>
      </button>
      {!collapsed && <div className="legend-card-body">{children}</div>}
    </div>
  );
}

export function LegendOverlay() {
  const { almacen, vuelo } = useAlertas();
  const iguales = almacen[0] === vuelo[0] && almacen[1] === vuelo[1];
  const texto = (v, a) => (iguales ? v : `Aviones: ${v} · Aeropuertos: ${a}`);
  return (
    <div className="legend-overlay">
      <Card icon="i" title="Leyenda">
        <div className="legend-item"><span className="legend-dot legend-dot--green" /><span>{texto(`menos del ${vuelo[0]}%`, `menos del ${almacen[0]}%`)}</span></div>
        <div className="legend-item"><span className="legend-dot legend-dot--yellow" /><span>{texto(`${vuelo[0]}% a ${vuelo[1]}%`, `${almacen[0]}% a ${almacen[1]}%`)}</span></div>
        <div className="legend-item"><span className="legend-dot legend-dot--red" /><span>{texto(`${vuelo[1]}% o más`, `${almacen[1]}% o más`)}</span></div>
        <div className="legend-item"><span className="legend-dot legend-dot--cerrado" /><span>Aeropuerto cerrado</span></div>
        <p className="legend-footnote">Las sedes tienen capacidad ilimitada.</p>
      </Card>
    </div>
  );
}

export function FleetOverlay({ activos, fleet }) {
  const { color, label } = estadoDeFlota(fleet.percentage);
  return (
    <div className="fleet-overlay">
      <Card icon="%" iconStyle={{ backgroundColor: color, color: "#fff" }} title="Estado de flota" collapsedArrow="▼" expandedArrow="▲">
        <div className="fleet-body">
          <div className="fleet-status">
            <span className="fleet-dot" style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}` }} />
            <span className="fleet-status-label">{label}</span>
          </div>
          <div className="fleet-row fleet-row--divider"><span>Vuelos en tránsito:</span><strong>{activos}</strong></div>
          <div className="fleet-row"><span>Ocupación total:</span><strong>{fleet.percentage.toFixed(1)}%</strong></div>
          <div className="fleet-bar"><div style={{ width: `${Math.min(100, fleet.percentage)}%`, background: color }} /></div>
          <div className="fleet-total" title={`Exacto: ${fleet.totalOccupied.toLocaleString()} / ${fleet.totalMax.toLocaleString()}`}>
            Carga: <strong>{formatCompactNumber(fleet.totalOccupied)}</strong> / {formatCompactNumber(fleet.totalMax)} u.
          </div>
        </div>
      </Card>
    </div>
  );
}

// Panel de controles colapsable (arriba a la izquierda del mapa). abrirCon: al volverse cierto, se abre solo
export function ControlsDropdown({ children, defaultOpen = false, abrirCon = false }) {
  const [open, setOpen] = useState(defaultOpen || abrirCon);
  useEffect(() => { if (abrirCon) setOpen(true); }, [abrirCon]);
  return (
    <div className={`controls-dropdown ${open ? "open" : ""}`}>
      <button className="controls-toggle" onClick={() => setOpen((o) => !o)}>
        {open ? "Ocultar controles ▲" : "Mostrar controles ▼"}
      </button>
      {open && <div className="control-bar">{children}</div>}
    </div>
  );
}

export function ControlRow({ label, value, color }) {
  return (
    <div className="control-row">
      <span className="info-label" style={color ? { color } : undefined}>{label}</span>
      <span className="value">{value}</span>
    </div>
  );
}

export const ControlDivider = () => <hr className="control-divider" />;

// Mini tabla de tiempos del panel de controles (horas en la zona de la sesión)
export function TablaTiempos({ filas }) {
  return (
    <table className="tabla-tiempos">
      <tbody>
        {filas.map(([etiqueta, valor, tono]) => (
          <tr key={etiqueta}><th scope="row">{etiqueta}</th><td className={tono ? `is-${tono}` : undefined}>{valor}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

// Botones del panel de controles, uno por fila y en el orden pedido
export function AccionesControles({ children }) {
  return <div className="acciones-controles">{children}</div>;
}
