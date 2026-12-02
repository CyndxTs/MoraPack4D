import React from "react";
import { Dropdown2, RangeSelector } from "../components/UI/ui";
import FactorBar from "../components/FactorBar/FactorBar";
import { parseNumber } from "../utils/format";

/**
 * Editor de ParametrosDTO (se reutiliza en la simulación y, más adelante, en el administrador).
 * 'value' es el DTO completo; 'onChange' recibe el DTO actualizado. Mantiene las reglas min < max.
 */
export default function ParametrosForm({ value, onChange, aeropuertos = [], mostrarSedes = true, mostrarAvanzados = true }) {
  if (!value) return <p className="sidebar-subtitle">Cargando parámetros...</p>;
  const set = (cambios) => onChange({ ...value, ...cambios });
  const num = (k) => (n) => set({ [k]: parseNumber(n) });
  const sedes = value.codOrigenes || [];

  return (
    <>
      {mostrarSedes && (
        <>
          <span className="sidebar-subtitle">Ciudades sede</span>
          <div className="selected-codes">
            {sedes.map((cod) => (
              <div key={cod} className="chip">
                <span>{cod}</span>
                <button className="chip-remove" onClick={() => set({ codOrigenes: sedes.filter((c) => c !== cod) })}>×</button>
              </div>
            ))}
          </div>
          <Dropdown2
            placeholder="Elegir sedes..."
            multiple
            value={sedes}
            onChange={(codOrigenes) => set({ codOrigenes })}
            options={aeropuertos.map((a) => ({ label: `${a.codigo} - ${a.ciudad} - ${a.pais}`, value: a.codigo }))}
          />
        </>
      )}

      <span className="sidebar-subtitle">Reglas del servicio</span>
      <label>Entrega entre continentes (días)</label>
      <RangeSelector min={1} max={7} step={1} value={value.maxDiasEntregaIntercontinental} onChange={num("maxDiasEntregaIntercontinental")} />
      <label>Entrega en el mismo continente (días)</label>
      <RangeSelector min={1} max={7} step={1} value={value.maxDiasEntregaIntracontinental} onChange={num("maxDiasEntregaIntracontinental")} />
      <label>Tiempo para recoger en destino (h)</label>
      <RangeSelector min={1} max={12} step={1} value={value.maxHorasRecojo} onChange={num("maxHorasRecojo")} />
      <label>Estancia mínima en escala (h)</label>
      <RangeSelector
        min={1} max={23} step={1} value={value.minHorasEstancia}
        onChange={(n) => {
          const v = parseNumber(n);
          set({ minHorasEstancia: v, ...(v >= value.maxHorasEstancia ? { maxHorasEstancia: Math.min(24, v + 1) } : {}) });
        }}
      />
      <label>Estancia máxima en escala (h)</label>
      <RangeSelector
        min={2} max={24} step={1} value={value.maxHorasEstancia}
        onChange={(n) => {
          const v = parseNumber(n);
          set({ maxHorasEstancia: v, ...(v <= value.minHorasEstancia ? { minHorasEstancia: Math.max(1, v - 1) } : {}) });
        }}
      />

      {mostrarAvanzados && (
        <>
          <span className="sidebar-subtitle">Algoritmo de planificación (GVNS)</span>
          <label>Probabilidad de replanificación aleatoria</label>
          <RangeSelector min={0.05} max={0.5} step={0.05} value={value.probabilidadReplanificacion} onChange={num("probabilidadReplanificacion")} />
          <label>Diferencia mínima considerable (dMin)</label>
          <RangeSelector min={0.005} max={0.05} step={0.005} value={value.dMin} onChange={num("dMin")} />
          <label>Intentos máximos de exploración inicial (iMax)</label>
          <RangeSelector min={1} max={5} step={1} value={value.iMax} onChange={num("iMax")} />
          <label>Nivel mínimo de búsqueda local (ℓ mín.)</label>
          <RangeSelector
            min={1} max={3} step={1} value={value.eleMin}
            onChange={(n) => { const v = parseNumber(n); set({ eleMin: v, ...(v > value.eleMax ? { eleMax: v } : {}) }); }}
          />
          <label>Nivel máximo de búsqueda local (ℓ máx.)</label>
          <RangeSelector
            min={1} max={3} step={1} value={value.eleMax}
            onChange={(n) => { const v = parseNumber(n); set({ eleMax: v, ...(v < value.eleMin ? { eleMin: v } : {}) }); }}
          />
          <label>Nivel mínimo de perturbación (k mín.)</label>
          <RangeSelector
            min={3} max={7} step={1} value={value.kMin}
            onChange={(n) => { const v = parseNumber(n); set({ kMin: v, ...(v > value.kMax ? { kMax: v } : {}) }); }}
          />
          <label>Nivel máximo de perturbación (k máx.)</label>
          <RangeSelector
            min={3} max={7} step={1} value={value.kMax}
            onChange={(n) => { const v = parseNumber(n); set({ kMax: v, ...(v < value.kMin ? { kMin: v } : {}) }); }}
          />
          <label>Intentos por nivel de perturbación (nMax)</label>
          <RangeSelector min={5} max={10} step={1} value={value.nMax} onChange={num("nMax")} />
          <label>Tiempo máximo de exploración global (tMax, s)</label>
          <RangeSelector min={5} max={30} step={5} value={value.tMax} onChange={num("tMax")} />
          <label>Factor de umbral de aberración</label>
          <RangeSelector min={1.005} max={1.05} step={0.005} value={value.factorDeUmbralDeAberracion} onChange={num("factorDeUmbralDeAberracion")} />
          <label>Pesos de la función objetivo</label>
          <FactorBar
            etiquetas={["Utilización temporal", "Desviación espacial", "Disposición operacional"]}
            valores={[value.factorDeUtilizacionTemporal, value.factorDeDesviacionEspacial, value.factorDeDisposicionOperacional]}
            onChange={([a, b, c]) => set({ factorDeUtilizacionTemporal: a, factorDeDesviacionEspacial: b, factorDeDisposicionOperacional: c })}
          />
        </>
      )}
    </>
  );
}
