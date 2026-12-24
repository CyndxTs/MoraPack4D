import React from "react";
import { Campo } from "../components/Gestion/Gestion";
import Deslizador from "../components/Deslizador/Deslizador";
import { PARAMETROS } from "./definiciones";

// Un parámetro con el control que le toca (deslizador o campo numérico), su ayuda y su error
export default function CampoParametro({ clave, valor, onChange, error, ayuda, disabled = false }) {
  const d = PARAMETROS[clave];
  const nota = ayuda ?? d.ayuda;
  if (d.campo) {
    return (
      <Campo req label={d.etiqueta} hint={error ? undefined : nota ?? (d.max < 1e6 ? `Entre ${d.min} y ${d.max}${d.unidad ? ` ${d.unidad}` : ""}.` : undefined)}>
        <span className={`entrada-unidad${error ? " is-error" : ""}`}>
          <input type="number" min={d.min} max={d.max} step={d.paso} value={valor ?? ""} aria-label={d.etiqueta} aria-invalid={!!error} disabled={disabled}
            onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
          {d.unidad && <em>{d.unidad}</em>}
        </span>
        {error && <small className="campo__error">{error}</small>}
      </Campo>
    );
  }
  return (
    <div className="campo">
      <label>{d.etiqueta}</label>
      <Deslizador min={d.min} max={d.max} step={d.paso} opciones={d.opciones} unidad={d.unidad} value={valor} onChange={onChange} etiqueta={d.etiqueta} disabled={disabled} />
      {error ? <small className="campo__error">{error}</small> : nota && <small>{nota}</small>}
    </div>
  );
}
