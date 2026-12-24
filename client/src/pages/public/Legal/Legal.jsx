import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import FondoEstelas from "../../../components/FondoEstelas/FondoEstelas";
import { CONTENIDO } from "./contenido";
import "./legal.scss";

const ACTUALIZADO = "diciembre de 2026";

// Sección que se está leyendo, para marcarla en el índice
function useSeccionActual(ids) {
  const [actual, setActual] = useState(ids[0]);
  useEffect(() => {
    setActual(ids[0]);
    const medir = () => {
      const alFinal = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const pasadas = ids.filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 180);
      setActual(alFinal && window.scrollY > 0 ? ids[ids.length - 1] : pasadas[pasadas.length - 1] ?? ids[0]);
    };
    window.addEventListener("scroll", medir, { passive: true });
    return () => window.removeEventListener("scroll", medir);
  }, [ids]);
  return actual;
}

function Bloque({ b }) {
  if (typeof b === "string") return <p>{b}</p>;
  if (b.lista) return <ul>{b.lista.map((t) => <li key={t}>{t}</li>)}</ul>;
  if (b.plazos) return <dl className="legal__plazos">{b.plazos.map(([valor, texto]) => <div key={texto}><dt>{texto}</dt><dd>{valor}</dd></div>)}</dl>;
  return (
    <div className="legal__tabla">
      <table>
        <thead><tr>{b.tabla.cabecera.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{b.tabla.filas.map((f) => <tr key={f[0]}>{f.map((c, i) => (i === 0 ? <th key={c} scope="row">{c}</th> : <td key={c} data-columna={b.tabla.cabecera[i]}>{c}</td>))}</tr>)}</tbody>
      </table>
    </div>
  );
}

// Términos y privacidad: resumen arriba, índice fijo a la izquierda y secciones con tablas y plazos donde ayudan
export default function Legal({ tipo }) {
  const { titulo, entrada, resumen, secciones, ids } = CONTENIDO[tipo] ?? CONTENIDO.terminos;
  const actual = useSeccionActual(ids);
  useEffect(() => { window.scrollTo(0, 0); }, [tipo]);

  return (
    <article className="legal">
      <FondoEstelas intensidad={0.6} />
      <header className="legal__cabecera">
        <div className="container">
          <nav className="legal__pestanas" aria-label="Documentos legales">
            <NavLink to="/terminos">Términos</NavLink>
            <NavLink to="/privacidad">Privacidad</NavLink>
          </nav>
          <h1>{titulo}</h1>
          <p className="legal__entrada">{entrada}</p>
          <p className="legal__fecha">Actualizado en {ACTUALIZADO}</p>
          <ul className="legal__resumen" aria-label="En resumen">
            {resumen.map(([t, d]) => <li key={t}><strong>{t}</strong><span>{d}</span></li>)}
          </ul>
        </div>
      </header>
      <div className="container legal__cuerpo">
        <nav className="legal__indice" aria-label="Contenido">
          <ol>
            {secciones.map((s) => <li key={s.id}><a href={`#${s.id}`} aria-current={actual === s.id ? "true" : undefined}>{s.titulo}</a></li>)}
          </ol>
        </nav>
        <div className="legal__secciones">
          {secciones.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-t`}>
              <h2 id={`${s.id}-t`}>{s.titulo}</h2>
              {s.bloques.map((b, i) => <Bloque key={i} b={b} />)}
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}
