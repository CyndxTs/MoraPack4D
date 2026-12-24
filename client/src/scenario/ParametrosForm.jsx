import React from "react";
import { Dropdown2 } from "../components/UI/ui";
import FactorBar from "../components/FactorBar/FactorBar";
import CampoParametro from "../parametros/CampoParametro";
import { AYUDA_FACTORES, ETIQUETAS_FACTORES, FACTORES, GVNS_MEJORA, GVNS_SIEMPRE, NOTA_GVNS } from "../parametros/definiciones";

const SERVICIO = ["maxDiasEntregaIntracontinental", "maxDiasEntregaIntercontinental", "minHorasEstancia", "maxHorasEstancia", "maxHorasRecojo"];
// Parejas que nunca se cruzan: al mover uno, el otro lo acompaña
const PAREJAS = { eleMin: ["eleMax", 1], eleMax: ["eleMin", -1], kMin: ["kMax", 1], kMax: ["kMin", -1] };

// Claves que valida la configuración de la simulación
export const CLAVES_DE_SIMULACION = [...SERVICIO, ...GVNS_SIEMPRE, ...GVNS_MEJORA];

/**
 * Parámetros de una simulación: parten de los guardados por el administrador y solo valen para ella.
 * 'value' es el ParametrosDTO completo; 'onChange' recibe el DTO actualizado. 'errores' por campo.
 */
export default function ParametrosForm({ value, onChange, aeropuertos = [], errores = {} }) {
  if (!value) return <p className="sidebar-subtitle">Cargando parámetros...</p>;
  const sedes = value.codOrigenes || [];
  const cambiar = (k) => (v) => {
    const cambios = { [k]: v };
    const pareja = PAREJAS[k];
    if (pareja && v !== "" && (Number(value[pareja[0]]) - v) * pareja[1] < 0) cambios[pareja[0]] = v;
    onChange({ ...value, ...cambios });
  };
  const campo = (k) => <CampoParametro key={k} clave={k} valor={value[k]} onChange={cambiar(k)} error={errores[k]} />;

  return (
    <>
      <span className="sidebar-subtitle">Ciudades sede</span>
      <div className="selected-codes">
        {sedes.map((cod) => (
          <div key={cod} className="chip">
            <span>{cod}</span>
            <button type="button" className="chip-remove" aria-label={`Quitar ${cod}`} onClick={() => onChange({ ...value, codOrigenes: sedes.filter((c) => c !== cod) })}>×</button>
          </div>
        ))}
      </div>
      <Dropdown2
        placeholder="Elegir sedes..."
        multiple
        value={sedes}
        onChange={(codOrigenes) => onChange({ ...value, codOrigenes })}
        options={aeropuertos.map((a) => ({ label: `${a.codigo} - ${a.ciudad} - ${a.pais}`, value: a.codigo }))}
      />

      <span className="sidebar-subtitle">Entregas</span>
      <div className="campos campos--param">{SERVICIO.map(campo)}</div>

      <span className="sidebar-subtitle">Motor de Planificación (GVNS)</span>
      <div className="campos campos--param">
        {GVNS_SIEMPRE.map(campo)}
        <div className="campo campo--completo">
          <label>Pesos de la función objetivo</label>
          <FactorBar etiquetas={ETIQUETAS_FACTORES} valores={FACTORES.map((k) => Number(value[k]))}
            onChange={([a, b, c]) => onChange({ ...value, [FACTORES[0]]: a, [FACTORES[1]]: b, [FACTORES[2]]: c })} />
          <small>{AYUDA_FACTORES}</small>
        </div>
        <p className="campos__nota">{NOTA_GVNS}</p>
        {GVNS_MEJORA.map(campo)}
      </div>
    </>
  );
}
