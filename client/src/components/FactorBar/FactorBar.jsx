import React, { useEffect, useRef, useState } from "react";
import "./factorBar.scss";

/**
 * Reparto de los 3 factores de la función objetivo (utilización temporal, desviación espacial, disposición
 * operacional): cada uno entre MIN y MAX y siempre suman TOTAL. Barra de 3 tramos con 2 divisores arrastrables
 * (también con flechas del teclado) + valores numéricos editables.
 */
export const TOTAL_FACTORES = 10000;
const MIN = 1000;
const MAX = 5000;
const PASO = 50;
const COLORES = ["#78C6FF", "#39D98A", "#FFB547"];
const redondear = (v) => Math.round(v / PASO) * PASO;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

// Cambia el factor i y compensa con los otros dos (primero el siguiente, luego el restante), respetando los límites
export function reequilibrar(valores, i, nuevo) {
  const v = [...valores];
  v[i] = limitar(redondear(nuevo), MIN, MAX);
  const j = (i + 1) % 3;
  const k = (i + 2) % 3;
  const resto = TOTAL_FACTORES - v[i];
  v[j] = limitar(resto - v[k], MIN, MAX);
  v[k] = resto - v[j];
  if (v[k] < MIN || v[k] > MAX) {
    v[k] = limitar(v[k], MIN, MAX);
    v[j] = resto - v[k];
  }
  return v;
}

export default function FactorBar({ etiquetas, valores, onChange, disabled = false }) {
  const riel = useRef(null);
  const [a, b, c] = valores.map((x) => Number(x) || 0);
  const cortes = [a, a + b]; // posiciones de los divisores sobre 0..TOTAL

  // Divisor 0 mueve el límite entre factor 0 y 1; divisor 1, entre 1 y 2 (el factor del otro lado no cambia)
  const moverDivisor = (d, pos) => {
    if (d === 0) {
      const nuevoA = limitar(redondear(pos), Math.max(MIN, a + b - MAX), Math.min(MAX, a + b - MIN));
      onChange([nuevoA, a + b - nuevoA, c]);
    } else {
      const fin = limitar(redondear(pos), Math.max(a + MIN, TOTAL_FACTORES - MAX), Math.min(a + MAX, TOTAL_FACTORES - MIN));
      onChange([a, fin - a, TOTAL_FACTORES - fin]);
    }
  };

  const arrastrar = (d) => (e) => {
    if (disabled) return;
    e.preventDefault();
    const rect = riel.current.getBoundingClientRect();
    const mover = (ev) => moverDivisor(d, ((ev.clientX - rect.left) / rect.width) * TOTAL_FACTORES);
    const soltar = () => { window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar); };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  };
  const teclado = (d) => (e) => {
    if (disabled) return;
    const delta = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -PASO * (e.shiftKey ? 10 : 2) : e.key === "ArrowRight" || e.key === "ArrowUp" ? PASO * (e.shiftKey ? 10 : 2) : 0;
    if (!delta) return;
    e.preventDefault();
    moverDivisor(d, cortes[d] + delta);
  };

  return (
    <div className={`factor-bar${disabled ? " is-deshabilitado" : ""}`}>
      <div className="factor-bar__riel" ref={riel}>
        {[a, b, c].map((v, i) => (
          <span key={i} className="factor-bar__tramo" style={{ width: `${(v / TOTAL_FACTORES) * 100}%`, background: COLORES[i] }}>
            <span className="factor-bar__pct">{Math.round(v / 100)}%</span>
          </span>
        ))}
        {cortes.map((pos, d) => (
          <button key={d} type="button" className="factor-bar__divisor" style={{ left: `${(pos / TOTAL_FACTORES) * 100}%` }}
            onPointerDown={arrastrar(d)} onKeyDown={teclado(d)} disabled={disabled}
            role="slider" aria-valuemin={0} aria-valuemax={TOTAL_FACTORES} aria-valuenow={pos}
            aria-label={`Límite entre ${etiquetas[d]} y ${etiquetas[d + 1]}`} />
        ))}
      </div>
      <div className="factor-bar__valores">
        {[a, b, c].map((v, i) => (
          <label key={i} className="factor-bar__valor">
            <span><i style={{ background: COLORES[i] }} aria-hidden="true" />{etiquetas[i]}</span>
            <EntradaFactor value={v} disabled={disabled} onCommit={(n) => onChange(reequilibrar([a, b, c], i, n))} />
          </label>
        ))}
      </div>
      <small className="factor-bar__ayuda">Cada factor entre {MIN.toLocaleString("es-PE")} y {MAX.toLocaleString("es-PE")}; siempre suman {TOTAL_FACTORES.toLocaleString("es-PE")}. Arrastra los divisores o escribe un valor.</small>
    </div>
  );
}

// Se aplica al salir del campo o con Enter (escribir "2500" no debe reequilibrar con "2", "25"...)
function EntradaFactor({ value, onCommit, disabled }) {
  const [texto, setTexto] = useState(String(value));
  useEffect(() => setTexto(String(value)), [value]);
  const aplicar = () => {
    const n = Number(texto);
    if (texto === "" || !Number.isFinite(n)) setTexto(String(value));
    else if (n !== value) onCommit(n);
    else setTexto(String(value));
  };
  return (
    <input type="text" inputMode="numeric" value={texto} disabled={disabled}
      onChange={(e) => /^\d*$/.test(e.target.value) && setTexto(e.target.value)}
      onBlur={aplicar} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); aplicar(); } }} />
  );
}
