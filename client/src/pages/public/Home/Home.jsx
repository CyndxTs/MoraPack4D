import React, { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../../auth/AuthContext";
import { RUTA_INICIO_POR_ROL } from "../../../auth/session";
import { SEDES } from "../../../data/redMoraPack";
import FondoEstelas from "../../../components/FondoEstelas/FondoEstelas";
import { Avion } from "../../../components/FondoEstelas/avion";
import { useEnVista } from "../../../utils/useEnVista";
import "./home.scss";

import limaMora from "../../../assets/images/limaMora.webp";
import bruselasMora from "../../../assets/images/bruselasMora.webp";
import arzeMora from "../../../assets/images/arzeMora.webp";
import empresa from "../../../assets/images/empresaMora.webp";

const Globo = lazy(() => import("../../../components/Globo/Globo"));

const CTA_POR_ROL = { CLIENTE: "Ver mis pedidos", TRABAJADOR: "Ir a la operación", ADMINISTRADOR: "Ir a parámetros" };
const FOTO_SEDE = { SPIM: limaMora, EBCI: bruselasMora, UBBB: arzeMora };
const PAIS_SEDE = { SPIM: "Perú", EBCI: "Bélgica", UBBB: "Azerbaiyán" };
const CIUDAD_SEDE = { SPIM: "Lima", EBCI: "Bruselas", UBBB: "Bakú" };

const PASOS = [
  ["Registras tu pedido", "Indicas el destino y la cantidad de paquetes. El pedido queda registrado al instante."],
  ["Planificamos la ruta", "El planificador elige vuelos y escalas desde la sede más conveniente, dentro del plazo de entrega."],
  ["Lo sigues en el mapa", "Ves cada vuelo en tiempo real y sabes cuándo tu carga llega a destino."],
];

const DESARROLLADORES = [["CN", "César Napurí"], ["JS", "Josué Sivincha"], ["JM", "José Moncada"]];

// Iniciales con un avión que las orbita, como en el logo
function Emblema({ iniciales }) {
  return (
    <span className="emblema" aria-hidden="true">
      <span className="emblema__orbita"><Avion size={15} /></span>
      <span className="emblema__inicial">{iniciales}</span>
    </span>
  );
}

export default function Home() {
  const { usuario, abrirAuth } = useAuth();
  const [refProceso, procesoEnVista] = useEnVista();
  const [refEmpresa, empresaVista] = useEnVista({ unaVez: true });
  const [refEquipo, equipoEnVista] = useEnVista();

  return (
    <div className="portada">
      <FondoEstelas />
      <section className="hero" aria-labelledby="hero-titulo">
        <div className="hero__globo">
          <Suspense fallback={null}><Globo /></Suspense>
        </div>
        <div className="hero__contenido container">
          <h1 id="hero-titulo" className="hero__titulo">Tu carga cruza continentes. Tú la ves volar.</h1>
          <p className="hero__texto">
            MoraPack lleva tus paquetes por vía aérea desde Lima, Bruselas y Bakú hacia 30 ciudades de América,
            Europa y Asia, y te muestra cada vuelo en tiempo real.
          </p>
          <div className="hero__acciones">
            {usuario ? (
              <>
                <Link to={RUTA_INICIO_POR_ROL[usuario.tipoUsuario]} className="boton boton--primario boton--grande">{CTA_POR_ROL[usuario.tipoUsuario] ?? "Continuar"}</Link>
                {usuario.tipoUsuario === "CLIENTE" && <Link to="/cliente/pedidos/nuevo" className="boton boton--fantasma boton--grande">Nuevo pedido</Link>}
              </>
            ) : (
              <>
                <button type="button" className="boton boton--primario boton--grande" onClick={() => abrirAuth("registro")}>Crear cuenta</button>
                <button type="button" className="boton boton--fantasma boton--grande" onClick={() => abrirAuth("login")}>Iniciar sesión</button>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="seccion sedes" id="sedes" aria-labelledby="sedes-titulo">
        <div className="container">
          <div className="seccion__cabecera">
            <h2 id="sedes-titulo">Tres sedes, una sola red</h2>
            <p>Cada sede despacha hacia su continente y conecta con las otras dos para llegar al resto del mundo.</p>
          </div>
          <div className="sedes__grilla">
            {SEDES.map((s, i) => (
              <figure key={s.codigo} className={`sede${i === 0 ? " sede--principal" : ""}`}>
                <img src={FOTO_SEDE[s.codigo]} alt={`Sede de MoraPack en ${CIUDAD_SEDE[s.codigo]}`} loading="lazy" />
                <figcaption>
                  <strong>{CIUDAD_SEDE[s.codigo]}</strong>
                  <span>{PAIS_SEDE[s.codigo]}</span>
                  <span className="sede__codigo">{s.codigo}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="seccion proceso" aria-labelledby="proceso-titulo">
        <div className="container">
          <div className="seccion__cabecera">
            <h2 id="proceso-titulo">De tu pedido al aterrizaje</h2>
          </div>
          {/* En bucle: se enciende el 1, el avión vuela al 2, se enciende, y vuela al 3 */}
          <ol ref={refProceso} className={`proceso__ruta${procesoEnVista ? " en-vista" : ""}`}>
            {PASOS.map(([titulo, texto], i) => (
              <li key={titulo} className={`proceso__paso proceso__paso--${i + 1}`}>
                <span className="proceso__nodo" aria-hidden="true">{i + 1}</span>
                {i < PASOS.length - 1 && (
                  <span className="proceso__tramo" aria-hidden="true">
                    <span className="proceso__estela" />
                    <span className="proceso__vuelo"><Avion size={24} /></span>
                  </span>
                )}
                <h3>{titulo}</h3>
                <p>{texto}</p>
              </li>
            ))}
          </ol>
          {!usuario && (
            <button type="button" className="boton boton--primario boton--grande proceso__cta" onClick={() => abrirAuth("registro")}>Registrar mi primer pedido</button>
          )}
        </div>
      </section>

      <section className="seccion empresa" id="nosotros" aria-labelledby="empresa-titulo">
        <div ref={refEmpresa} className={`container empresa__fila${empresaVista ? " en-vista" : ""}`}>
          <div className="empresa__texto">
            <h2 id="empresa-titulo">Nuestra empresa</h2>
            <p className="empresa__lead">
              En MoraPack brindamos soluciones logísticas confiables a través de nuestro producto estrella, el MPE. La puntualidad,
              la transparencia y la confianza son la base de cada entrega.
            </p>
            <dl className="empresa__puntos">
              <div>
                <dt>Cómo trabajamos</dt>
                <dd>
                  Gestionamos envíos hacia las principales ciudades de América, Asia y Europa. Un planificador inteligente optimiza las
                  rutas y cuida los plazos, y nuestra alianza con Aerolínea PACK asegura vuelos regulares entre continentes.
                </dd>
              </div>
              <div>
                <dt>De dónde venimos</dt>
                <dd>
                  Empezamos con operaciones locales, priorizando la eficiencia en los plazos de entrega, y crecimos hasta convertirnos en
                  un socio estratégico en tres continentes.
                </dd>
              </div>
            </dl>
          </div>
          <figure className="empresa__foto">
            <img src={empresa} width="1200" height="900" alt="Trabajador de MoraPack junto a una furgoneta cargada de paquetes" loading="lazy" />
          </figure>
        </div>
      </section>

      <section className="seccion equipo" aria-labelledby="equipo-titulo">
        <div ref={refEquipo} className={`container${equipoEnVista ? " en-vista" : ""}`}>
          <h2 id="equipo-titulo">Nuestro equipo</h2>
          <div className="equipo__tarjeta equipo__tarjeta--inversor">
            <Emblema iniciales="EV" />
            <span className="equipo__rol">Inversionista principal</span>
            <strong>Eduardo Valladares</strong>
            <p>Hizo posible MoraPack.</p>
          </div>
          {/* Rutas del inversionista a cada desarrollador, con un pulso que las recorre */}
          <svg className="equipo__rutas" viewBox="0 0 808 72" aria-hidden="true">
            {["M404 0 C404 44 124 24 124 72", "M404 0 V72", "M404 0 C404 44 684 24 684 72"].map((d) => (
              <g key={d}><path d={d} className="equipo__ruta" /><path d={d} pathLength="100" className="equipo__pulso" /></g>
            ))}
          </svg>
          <ul className="equipo__lista">
            {DESARROLLADORES.map(([ini, nombre]) => (
              <li key={nombre} className="equipo__tarjeta">
                <Emblema iniciales={ini} />
                <span className="equipo__rol">Desarrollador</span>
                <strong>{nombre}</strong>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}