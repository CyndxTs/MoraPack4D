import React, { useRef } from "react";
import "./deslizador.scss";

const SEPARACION = 10; // puntos de amarillo que siempre quedan entre verde y rojo
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Niveles de ocupación en una sola barra de tres colores: el primer puntero es donde termina el verde y el segundo donde
 * empieza el rojo. Límites (los mismos del server): verde hasta 30-70 %, rojo desde minRojo-95 %.
 */
export default function BarraAlerta({ amarillo, rojo, minRojo = 60, onChange, disabled = false, etiqueta }) {
  const riel = useRef(null);
  const a = Number(amarillo), r = Number(rojo);
  const mover = (i, v) => {
    const n = Math.round(v);
    if (i === 0) onChange([limitar(n, 30, Math.min(70, r - SEPARACION)), r]);
    else onChange([a, limitar(n, Math.max(minRojo, a + SEPARACION), 95)]);
  };
  const arrastrar = (i) => (e) => {
    if (disabled) return;
    const caja = riel.current.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    const boton = e.currentTarget;
    const alMover = (ev) => mover(i, ((ev.clientX - caja.left) / caja.width) * 100);
    const soltar = () => { boton.removeEventListener("pointermove", alMover); boton.removeEventListener("pointerup", soltar); boton.removeEventListener("pointercancel", soltar); };
    boton.addEventListener("pointermove", alMover);
    boton.addEventListener("pointerup", soltar);
    boton.addEventListener("pointercancel", soltar);
  };
  const teclado = (i) => (e) => {
    const paso = e.shiftKey ? 5 : 1;
    const d = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -paso : e.key === "ArrowRight" || e.key === "ArrowUp" ? paso : 0;
    if (!d) return;
    e.preventDefault();
    mover(i, (i === 0 ? a : r) + d);
  };
  const puntero = (i, v, nombre) => (
    <button type="button" className="barra-alerta__puntero" style={{ left: `${v}%` }} disabled={disabled} onPointerDown={arrastrar(i)} onKeyDown={teclado(i)}
      role="slider" aria-label={`${etiqueta}: ${nombre}`} aria-valuemin={i === 0 ? 30 : minRojo} aria-valuemax={i === 0 ? 70 : 95} aria-valuenow={v} aria-valuetext={`${v} %`} />
  );
  return (
    <div className="barra-alerta">
      <div className="barra-alerta__riel" ref={riel} style={{ "--a": `${a}%`, "--r": `${r}%` }}>
        {puntero(0, a, "fin del verde")}
        {puntero(1, r, "inicio del rojo")}
      </div>
      <div className="barra-alerta__valores">
        <span><i style={{ background: "var(--ok)" }} />Menos de {a} %</span>
        <span><i style={{ background: "var(--aviso)" }} />De {a} % a {r} %</span>
        <span><i style={{ background: "var(--alerta)" }} />{r} % o más</span>
      </div>
    </div>
  );
}
