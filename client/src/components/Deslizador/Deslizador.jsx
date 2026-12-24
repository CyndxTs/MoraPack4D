import React from "react";
import "./deslizador.scss";

const decimalesDe = (n) => (String(n).split(".")[1] ?? "").length;

/**
 * Deslizador continuo con el valor al costado y los extremos bajo el riel.
 *  - min/max/step, u 'opciones' (valores sueltos, p. ej. [7, 14, 21, 28]) repartidas por igual
 *  - unidad: texto junto al valor ("min", "h", "%")
 */
export default function Deslizador({ min, max, step = 1, opciones = null, value, onChange, unidad = "", disabled = false, etiqueta, id }) {
  const decimales = opciones ? 0 : Math.max(decimalesDe(step), decimalesDe(min));
  const texto = (v) => `${Number(v).toLocaleString("es-PE", { minimumFractionDigits: decimales, maximumFractionDigits: decimales })}${unidad ? ` ${unidad === "días" && Number(v) === 1 ? "día" : unidad}` : ""}`;
  const desde = opciones ? 0 : min;
  const hasta = opciones ? opciones.length - 1 : max;
  const numero = Number(value);
  const actual = opciones ? Math.max(0, opciones.indexOf(numero)) : Math.min(max, Math.max(min, Number.isFinite(numero) ? numero : min));
  const valor = opciones ? opciones[actual] : actual;
  const avance = hasta > desde ? ((actual - desde) / (hasta - desde)) * 100 : 0;
  const cambiar = (e) => {
    const n = Number(e.target.value);
    onChange(opciones ? opciones[n] : Number(n.toFixed(decimales)));
  };
  return (
    <div className={`deslizador${disabled ? " is-deshabilitado" : ""}`}>
      <div className="deslizador__control">
        <input id={id} type="range" min={desde} max={hasta} step={opciones ? 1 : step} value={actual} disabled={disabled}
          aria-label={etiqueta} aria-valuetext={texto(valor)} style={{ "--avance": `${avance}%` }} onChange={cambiar} />
        <div className="deslizador__extremos" aria-hidden="true">
          <span>{texto(opciones ? opciones[0] : min)}</span>
          <span>{texto(opciones ? opciones[opciones.length - 1] : max)}</span>
        </div>
      </div>
      <output className="deslizador__valor">{texto(valor)}</output>
    </div>
  );
}
