import React, { useEffect, useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { COLOR_NIVEL, useAlertas } from "../../../scenario/alertas";
import { formatFecha, formatHora } from "../../../utils/fechas";
import { zonaCorta } from "../../../utils/zona";
import { cargaPorHora, evolucionDeMedidas, llenadoDeVuelos, observaciones, pedidosPorEstado, registradosYEntregados } from "./datosDashboard";
import "./dashboard.scss";

const MEDIDAS = [
  { clave: "ocupacion", nombre: "Ocupación de rutas", ayuda: "Espacio usado en los vuelos del plan. Más es mejor.", mejor: 1, color: "#3B8EEA" },
  { clave: "plazo", nombre: "Plazo utilizado", ayuda: "Parte del plazo de entrega que se consume. Menos es mejor.", mejor: -1, color: "#D98A1F" },
  { clave: "desviacion", nombre: "Desviación espacial", ayuda: "Distancia de más frente a la línea recta. Menos es mejor.", mejor: -1, color: "#9B7BEA" },
];
const RECALCULO_MS = 60000; // los gráficos se rehacen cada minuto del reloj (simulado o real) y no en cada tic
const EJE = { fontSize: 11, fill: "#7487B3" };
const pct = (v) => (v == null ? "—" : `${v.toFixed(1)} %`);
const entero = (v) => Number(v).toLocaleString("es-PE");
const diaHora = (ms) => formatFecha(ms).replace(/\/\d{4}/, "");

function Globo({ active, payload, label, titulo = formatFecha, formato = entero }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="dash-globo">
      <strong>{titulo(label)}</strong>
      {payload.map((p) => <span key={p.dataKey}><i style={{ background: p.color ?? p.fill }} />{p.name}<b>{formato(p.value)}</b></span>)}
    </div>
  );
}

const Leyenda = ({ series }) => <ul className="dash-leyenda">{series.map((s) => <li key={s.nombre}><i style={{ background: s.color }} />{s.nombre}</li>)}</ul>;

function Tarjeta({ titulo, nota, vacio, ancha, children }) {
  return (
    <section className={`dash-card${ancha ? " dash-card--ancha" : ""}`}>
      <h4>{titulo}</h4>
      {nota && <p className="dash-note">{nota}</p>}
      {vacio ? <p className="dash-empty">{vacio}</p> : children}
    </section>
  );
}

// Medida principal: valor, cambio frente al plan anterior y su tendencia
function Medida({ m, puntos }) {
  const validos = puntos.filter((p) => p[m.clave] != null);
  const ultimo = puntos.length ? puntos[puntos.length - 1][m.clave] : null;
  const anterior = ultimo != null && validos.length > 1 ? validos[validos.length - 2][m.clave] : null;
  const cambio = anterior != null ? ultimo - anterior : null;
  const igual = cambio != null && Math.abs(cambio) < 0.05;
  const mejora = cambio != null && cambio * m.mejor > 0;
  return (
    <section className="dash-medida">
      <h4>{m.nombre}</h4>
      <div className="dash-medida__fila">
        <strong>{pct(ultimo)}</strong>
        {validos.length > 1 && (
          <div className="dash-medida__tendencia" aria-hidden="true">
            <ResponsiveContainer width="100%" height={40}>
              <LineChart data={validos} margin={{ top: 4, right: 4, left: 4, bottom: 4 }}>
                <YAxis hide domain={["dataMin", "dataMax"]} />
                <Line dataKey={m.clave} stroke={m.color} strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      <p className={`dash-medida__cambio${cambio == null || igual ? "" : mejora ? " is-mejor" : " is-peor"}`}>
        {cambio == null ? "Sin un plan anterior para comparar" : igual ? "Igual que el plan anterior"
          : `${cambio > 0 ? "▲ +" : "▼ −"}${Math.abs(cambio).toFixed(1)} puntos, ${mejora ? "mejor" : "peor"} que el plan anterior`}
      </p>
      <p className="dash-note">{m.ayuda}</p>
    </section>
  );
}

/**
 * Dashboard de Estado (operación o simulación): las tres medidas del plan, cómo se mueve la carga y las observaciones
 * (cuántos pedidos tuvieron problemas, por motivo), más la alerta de colapso (si la hay) y las acciones del reporte.
 *  - subtitulo: texto bajo el título · alerta: { titulo, mensaje } del colapso · acciones: botones del pie
 */
export default function DashboardModal({ escenario, nowMs, onClose, subtitulo, alerta, acciones, textoCerrar = "Cerrar" }) {
  useEffect(() => {
    // Con un modal encima (reporte, confirmación) Escape es de ese modal
    const onKey = (e) => { if (e.key === "Escape" && !document.querySelector(".modal2")) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const alertas = useAlertas();
  const ahora = Math.floor(nowMs / RECALCULO_MS) * RECALCULO_MS;
  const hora = Math.floor(nowMs / 3600000) * 3600000;

  const medidas = useMemo(() => evolucionDeMedidas(escenario), [escenario]);
  const estados = useMemo(() => pedidosPorEstado(escenario, ahora, alertas.horasLimite), [escenario, ahora, alertas.horasLimite]);
  const acumulado = useMemo(() => registradosYEntregados(escenario, hora), [escenario, hora]);
  const carga = useMemo(() => cargaPorHora(escenario, hora), [escenario, hora, alertas]); // eslint-disable-line react-hooks/exhaustive-deps
  const llenado = useMemo(() => llenadoDeVuelos(escenario, ahora), [escenario, ahora]);
  const obs = useMemo(() => observaciones(escenario), [escenario]);

  const totalPedidos = estados.reduce((s, e) => s + e.valor, 0);
  const hayMedidas = medidas.some((p) => p.plazo != null);
  const ejeTiempo = <XAxis dataKey="ms" type="number" domain={["dataMin", "dataMax"]} tickFormatter={diaHora} tick={EJE} tickLine={false} axisLine={{ stroke: "#22356A" }} minTickGap={36} />;
  const ejeHora = <XAxis dataKey="ms" tickFormatter={formatHora} tick={EJE} tickLine={false} axisLine={{ stroke: "#22356A" }} minTickGap={28} />;
  const ejeY = (extra) => <YAxis tick={EJE} tickLine={false} axisLine={false} width={44} {...extra} />;
  const rejilla = <CartesianGrid vertical={false} stroke="rgba(120, 150, 220, 0.14)" />;
  const marcaAhora = <ReferenceLine x={hora} stroke="#A7B6DA" strokeDasharray="4 4" label={{ value: "Ahora", position: "insideTopRight", fill: "#A7B6DA", fontSize: 11 }} />;
  const margen = { top: 10, right: 12, left: 0, bottom: 0 };

  return (
    <div className="dash-overlay" onClick={onClose}>
      <div className="dash-content" role="dialog" aria-modal="true" aria-label="Dashboard de Estado" onClick={(e) => e.stopPropagation()}>
        <header className="dash-header">
          <div>
            <h3>Dashboard de Estado</h3>
            <span className="dash-subtitle">
              {subtitulo ?? (escenario.recibidoEn
                ? `Última planificación recibida: ${formatFecha(escenario.recibidoEn, true)} (${zonaCorta()})`
                : "Aún no hay una planificación desde que el server arrancó.")}
            </span>
          </div>
          <button type="button" className="dash-close" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>

        {alerta && (
          <section className="dash-alerta" role="alert">
            <strong>{alerta.titulo}</strong>
            <span>{alerta.mensaje}</span>
          </section>
        )}

        <div className="dash-medidas">{MEDIDAS.map((m) => <Medida key={m.clave} m={m} puntos={medidas} />)}</div>

        <div className="dash-grid">
          <Tarjeta titulo="Evolución de las medidas" nota="Una marca por cada planificación." vacio={hayMedidas ? null : "Aparecerá cuando haya un plan con pedidos."}>
            <Leyenda series={MEDIDAS} />
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={medidas} margin={margen}>
                {rejilla}{ejeTiempo}{ejeY({ unit: " %", width: 52 })}
                <Tooltip content={<Globo formato={pct} />} />
                {MEDIDAS.map((m) => <Line key={m.clave} dataKey={m.clave} name={m.nombre} stroke={m.color} strokeWidth={2} dot={medidas.length < 12 ? { r: 4, fill: m.color, stroke: "#0C1631", strokeWidth: 2 } : false} activeDot={{ r: 5 }} isAnimationActive={false} />)}
              </LineChart>
            </ResponsiveContainer>
          </Tarjeta>

          <Tarjeta titulo="Pedidos por estado" vacio={totalPedidos ? null : "No hay pedidos en este momento."}>
            <div className="dash-pie">
              <div className="dash-pie__dona">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={estados} dataKey="valor" nameKey="nombre" innerRadius={62} outerRadius={88} paddingAngle={estados.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
                      {estados.map((p) => <Cell key={p.nombre} fill={p.color} />)}
                    </Pie>
                    <Tooltip content={<Globo titulo={() => "Pedidos"} />} />
                  </PieChart>
                </ResponsiveContainer>
                <span className="dash-pie__total"><strong>{entero(totalPedidos)}</strong>pedidos</span>
              </div>
              <ul className="dash-legend">
                {estados.map((p) => <li key={p.nombre}><span style={{ background: p.color }} />{p.nombre}<strong>{entero(p.valor)}</strong></li>)}
              </ul>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Pedidos registrados y entregados" nota="Total acumulado. La distancia entre ambas líneas es lo que falta entregar." vacio={acumulado.length > 1 ? null : "Aparecerá cuando haya pedidos de al menos una hora."}>
            <Leyenda series={[{ nombre: "Registrados", color: "#3B8EEA" }, { nombre: "Entregados", color: "#D98A1F" }]} />
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={acumulado} margin={margen}>
                {rejilla}{ejeTiempo}{ejeY({ allowDecimals: false })}
                <Tooltip content={<Globo />} />
                <Line type="stepAfter" dataKey="registrados" name="Registrados" stroke="#3B8EEA" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="stepAfter" dataKey="entregados" name="Entregados" stroke="#D98A1F" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </Tarjeta>

          <Tarjeta titulo="Dónde está la carga" nota="Productos volando o en almacén, hora a hora. A la derecha de «Ahora», lo planificado." vacio={carga.some((c) => c.volando + c.almacen > 0) ? null : "No hay carga en estas horas."}>
            <Leyenda series={[{ nombre: "En almacén", color: "#3B8EEA" }, { nombre: "Volando", color: "#D98A1F" }]} />
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={carga} margin={margen}>
                {rejilla}{ejeHora}{ejeY({ allowDecimals: false })}
                <Tooltip content={<Globo />} />
                <Area type="stepAfter" stackId="c" dataKey="almacen" name="En almacén" stroke="#0C1631" strokeWidth={1} fill="#3B8EEA" fillOpacity={1} isAnimationActive={false} />
                <Area type="stepAfter" stackId="c" dataKey="volando" name="Volando" stroke="#0C1631" strokeWidth={1} fill="#D98A1F" fillOpacity={1} isAnimationActive={false} />
                {marcaAhora}
              </AreaChart>
            </ResponsiveContainer>
          </Tarjeta>

          <Tarjeta titulo="Nivel de los almacenes" nota="Aeropuertos con carga en cada nivel, hora a hora. Las sedes no cuentan: no tienen límite." vacio={carga.some((c) => c.verde + c.amarillo + c.rojo > 0) ? null : "Ningún almacén tiene carga en estas horas."}>
            <Leyenda series={[
              { nombre: `Menos de ${alertas.almacen[0]} %`, color: COLOR_NIVEL.verde },
              { nombre: `De ${alertas.almacen[0]} % a ${alertas.almacen[1]} %`, color: COLOR_NIVEL.amarillo },
              { nombre: `${alertas.almacen[1]} % o más`, color: COLOR_NIVEL.rojo },
            ]} />
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={carga} margin={margen} barCategoryGap={2}>
                {rejilla}{ejeHora}{ejeY({ allowDecimals: false })}
                <Tooltip content={<Globo />} cursor={{ fill: "rgba(120, 198, 255, 0.08)" }} />
                <Bar stackId="n" dataKey="verde" name="Bajo" fill={COLOR_NIVEL.verde} isAnimationActive={false} />
                <Bar stackId="n" dataKey="amarillo" name="Medio" fill={COLOR_NIVEL.amarillo} isAnimationActive={false} />
                <Bar stackId="n" dataKey="rojo" name="Alto" fill={COLOR_NIVEL.rojo} isAnimationActive={false} />
                {marcaAhora}
              </BarChart>
            </ResponsiveContainer>
          </Tarjeta>

          <Tarjeta titulo="Llenado de los vuelos" nota="Vuelos con carga, en el aire o por salir, según cuánto de su capacidad usan." vacio={llenado.some((r) => r.vuelos > 0) ? null : "No hay vuelos con carga por delante."}>
            <ResponsiveContainer width="100%" height={244}>
              <BarChart data={llenado} margin={{ ...margen, top: 22 }}>
                {rejilla}
                <XAxis dataKey="rango" tick={EJE} tickLine={false} axisLine={{ stroke: "#22356A" }} interval={0} />
                {ejeY({ allowDecimals: false })}
                <Tooltip content={<Globo titulo={(r) => `Llenos del ${r}`} />} cursor={{ fill: "rgba(120, 198, 255, 0.08)" }} />
                <Bar dataKey="vuelos" name="Vuelos" fill="#3B8EEA" radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false}>
                  <LabelList dataKey="vuelos" position="top" fill="#A7B6DA" fontSize={12} formatter={(v) => (v ? entero(v) : "")} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Tarjeta>

          <Tarjeta ancha titulo="Observaciones" nota={obs.length ? "El detalle de cada pedido está en el reporte." : null}>
            {obs.length === 0 ? (
              <p className="dash-obs-ok"><span aria-hidden="true">✓</span>Sin observaciones: todos los pedidos van dentro del plazo de la operación.</p>
            ) : (
              <ul className="dash-obs">
                {obs.map((o) => (
                  <li key={o.clave} className={`dash-obs__item dash-obs__item--${o.tono}`}>
                    <strong>{entero(o.valor)}</strong>
                    <span><b>{o.titulo}</b>{o.detalle}</span>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
        </div>

        <footer className="dash-footer">
          <div className="dash-acciones">{acciones}</div>
          {textoCerrar && <button type="button" className="boton boton--fantasma" onClick={onClose}>{textoCerrar}</button>}
        </footer>
      </div>
    </div>
  );
}
