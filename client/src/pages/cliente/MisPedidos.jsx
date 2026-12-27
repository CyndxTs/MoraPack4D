import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BotonServidor } from "../../servidor/Servidor";
import { Link, useLocation } from "react-router-dom";
import ScenarioWorkspace from "../../scenario/ScenarioWorkspace";
import { ControlRow, ControlsDropdown } from "../../scenario/MapOverlays";
import { aeropuertosDesdeCatalogo, aplicarSolucion, crearEscenarioVacio } from "../../scenario/buildScenario";
import { resaltadoDePedido, rutaDePedido } from "../../scenario/rutaPedido";
import { useClock } from "../../scenario/useClock";
import { BotonRecargar, Confirmacion, Etiqueta, Paginador, Segmentado } from "../../components/Gestion/Gestion";
import { SimulationLoadingOverlay } from "../../components/UI/ui";
import TarjetaPedido from "../../components/TarjetaPedido/TarjetaPedido";
import { cancelarMiPedido } from "../../api/cliente";
import { cargarAeropuertos, recargarTodo, refrescarPedidosEnCurso, useDatosCliente } from "./datosCliente";
import { TAMANIO_PAGINA } from "../../config";
import { avisarError, cancelacionDe, conTarea } from "../../tareas/bus";
import { formatFecha, parseServerDateTime } from "../../utils/fechas";
import { zonaCorta } from "../../utils/zona";
import { esEntregaDirecta, estadoDePedido, puedeCancelarse } from "./estadoPedido";
import { ahoraDeEntrega, cancelarEntrega, simularEntregas, useSimulacionEntrega } from "./simulacionEntrega";
import { ControlesEntrega, ResumenSimulacion } from "./SimularEntrega";
import ReporteCliente, { useReporteCliente } from "./ReporteCliente";
import ElegirPedidos from "./ElegirPedidos";
import Metricas from "./Metricas";
import { metricasDe, pedidosDeSolucion } from "./calculoMetricas";
import { useAuth } from "../../auth/AuthContext";
import "./cliente.scss";

const VISTAS = [{ value: "curso", label: "Activos" }, { value: "entregados", label: "Entregados" }, { value: "noEntregados", label: "No entregados" }];
const VACIO = {
  entregados: ["Aún no hay pedidos entregados", "Cuando un pedido llegue a su destino aparecerá aquí."],
  noEntregados: ["No hay pedidos sin entregar", "Aquí quedan los que se cancelaron o no se pudieron atender."],
};
const KEY_MAPA = "morapack.mapaOculto";
const leerMapaOculto = () => { try { return localStorage.getItem(KEY_MAPA) === "1"; } catch { return false; } };

const IconoMapa = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M2.5 5l5-2 5 2 5-2v12l-5 2-5-2-5 2zM7.5 3v12M12.5 5v12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
);

function notaDe(p, vista) {
  if (vista === "entregados" && esEntregaDirecta(p)) return "Se entregó al registrarse, sin vuelos";
  if (vista === "entregados" && p.fechaHoraUltimaLlegada) return `Entregado el ${formatFecha(parseServerDateTime(p.fechaHoraUltimaLlegada))}`;
  if (vista !== "noEntregados") return null;
  const fecha = p.fechaHoraCancelacion ? formatFecha(parseServerDateTime(p.fechaHoraCancelacion)) : null;
  if (p.estado === "CANCELADO_POR_ERROR") return `No se encontró una ruta dentro del plazo${fecha ? ` · ${fecha}` : ""}`;
  return fecha ? `Cancelado el ${fecha}` : null;
}

/**
 * Mis pedidos: métricas y lista (Activos | Entregados | No entregados) junto al mapa de la operación, recortado a los
 * pedidos del cliente. El mapa se puede ocultar mientras no haya una simulación.
 * Elegir un pedido resalta sus vuelos y la escala donde espera (entregado: el destino). "Simular envíos" y "Generar reporte"
 * abren un modal para elegir entre los activos y los entregados (ElegirPedidos).
 */
export default function MisPedidos() {
  const { usuario } = useAuth();
  const { aeropuertos, operacion, listas, errorPedidos, recargando, condiciones, resumen } = useDatosCliente();
  const sim = useSimulacionEntrega();
  const simulando = sim.fase === "corriendo";
  const { state } = useLocation();
  const [escenarioReal, setEscenario] = useState(() => crearEscenarioVacio());
  const [vista, setVista] = useState("curso");
  const [elegido, setElegido] = useState(null);
  const [porCancelar, setPorCancelar] = useState(null);
  const [nuevo, setNuevo] = useState(state?.nuevo ?? null);
  const [mapaOculto, setMapaOculto] = useState(leerMapaOculto);
  const [modo, setModo] = useState(null);       // modal para elegir pedidos: null | "simular" | "reporte"
  const [reporte, setReporte] = useState(null); // { pedido, archivo }
  const { generar, generando } = useReporteCliente(setReporte);
  const hayMapa = !mapaOculto || !!sim.fase;
  const ahora = useCallback(() => (simulando ? ahoraDeEntrega() : Date.now()), [simulando]);
  const nowMs = useClock(ahora, true, simulando ? 200 : 1000);
  const horasLimite = condiciones?.horasLimiteCancelacion ?? 1;
  const enCurso = listas?.curso ?? [];

  // Las tres listas ya están en memoria: aquí solo se muestran por páginas
  const [pagina, setPagina] = useState(1);
  const deVista = listas?.[vista] ?? [];
  const totalPaginas = Math.max(1, Math.ceil(deVista.length / TAMANIO_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);

  // Solo el catálogo de aeropuertos (si faltara); la operación y los pedidos llegan al iniciar sesión o con ⟳
  useEffect(() => {
    const pedir = () => cargarAeropuertos().catch((e) => avisarError("No se pudieron cargar los aeropuertos", e, pedir));
    pedir();
  }, []);

  useEffect(() => {
    if (aeropuertos) setEscenario((prev) => ({ ...prev, airports: { ...aeropuertosDesdeCatalogo(aeropuertos), ...prev.airports } }));
  }, [aeropuertos]);
  useEffect(() => {
    if (operacion?.solucion) setEscenario((prev) => aplicarSolucion(prev, operacion.solucion, operacion.recibidaEn ?? Date.now()));
  }, [operacion]);

  useEffect(() => {
    if (!nuevo) return undefined;
    const t = setTimeout(() => setNuevo(null), 8000);
    return () => clearTimeout(t);
  }, [nuevo]);

  // Durante la simulación el mapa y la lista muestran solo lo elegido; al terminar vuelven solos a la operación real
  const escenario = useMemo(() => (simulando
    ? aplicarSolucion(crearEscenarioVacio(aeropuertos ? aeropuertosDesdeCatalogo(aeropuertos) : {}), sim.solucion, sim.inicioMs)
    : escenarioReal), [simulando, sim.solucion, sim.inicioMs, aeropuertos, escenarioReal]);
  useEffect(() => { setElegido(null); }, [simulando]);
  // Las métricas avanzan con la simulación: cuentan lo que ya llegó a la hora simulada
  const simulados = useMemo(() => (simulando ? pedidosDeSolucion(sim.solucion, sim.pedidos, sim.reales) : []), [simulando, sim.solucion, sim.pedidos, sim.reales]);
  const metricasSim = simulando ? metricasDe(simulados.map((p) => (p.entregaMs != null && p.entregaMs <= nowMs ? p : { ...p, entregaMs: null }))) : null;

  const ordenes = useMemo(() => new Map(escenario.orders.map((o) => [o.codigo, o])), [escenario.orders]);
  const lista = useMemo(() => (simulando ? sim.pedidos : (listas?.[vista] ?? []).slice((paginaActual - 1) * TAMANIO_PAGINA, paginaActual * TAMANIO_PAGINA)),
    [simulando, sim.pedidos, listas, vista, paginaActual]);
  const conRuta = useMemo(() => lista.map((p) => {
    const order = ordenes.get(p.codigo);
    const ruta = order ? rutaDePedido(order, escenario, nowMs) : null;
    // Salida y llegada del recorrido simulado
    const tramos = simulando && ruta ? ruta.lotes.flatMap((l) => l.tramos).filter((t) => t.inicio != null) : [];
    const visto = tramos.length ? { ...p, fueAtendido: true, salidaMs: Math.min(...tramos.map((t) => t.inicio)), llegadaMs: Math.max(...tramos.map((t) => t.fin)) } : p;
    return { ...p, est: estadoDePedido(visto, nowMs, horasLimite), ruta };
  }), [lista, ordenes, escenario, nowMs, horasLimite, simulando]);
  const falloLista = !simulando && listas === null && !!errorPedidos;
  const cargandoLista = !simulando && listas === null && !falloLista;
  const porPlanificar = enCurso.some((p) => !p.fueAtendido);

  const seleccion = conRuta.find((p) => p.codigo === elegido) ?? null;
  const resaltado = useMemo(() => (seleccion ? resaltadoDePedido(seleccion.ruta, seleccion.codDestino) : null), [seleccion]);

  const onRecargar = () => {
    const peticion = recargarTodo();
    if (peticion) peticion.catch(() => { /* el error queda en el panel */ });
  };
  const alternarMapa = () => {
    const oculto = !mapaOculto;
    setMapaOculto(oculto);
    try { localStorage.setItem(KEY_MAPA, oculto ? "1" : "0"); } catch { /* sin almacenamiento: solo en esta vista */ }
  };

  const cancelar = () => {
    const p = porCancelar;
    setPorCancelar(null);
    if (elegido === p.codigo) setElegido(null);
    conTarea({ ...cancelacionDe(p.codigo), despues: () => refrescarPedidosEnCurso() }, () => cancelarMiPedido(p.codigo)).catch(() => {});
  };

  // ---------------- Simular o generar el reporte de los pedidos elegidos en el modal ----------------
  const confirmarSeleccion = (pedidos) => {
    const eleccion = modo;
    setModo(null);
    if (eleccion === "simular") simularEntregas(pedidos);
    else generar({ origen: "PEDIDOS", codigos: pedidos.map((p) => p.codigo) });
  };

  const vacio = VACIO[vista];

  return (
    <div className={`mis-pedidos${hayMapa ? "" : " mis-pedidos--sin-mapa"}`}>
      <aside className="mis-pedidos__panel" aria-label="Mis pedidos">
        <header className="mis-pedidos__cabecera">
          <BotonRecargar onClick={onRecargar} cargando={recargando} etiqueta="Recargar mis pedidos" />
          <div>
            <h1>Mis pedidos</h1>
            <p>Horas en {zonaCorta()}</p>
          </div>
          {!simulando && (
            <div className="mis-pedidos__acciones">
              <BotonServidor type="button" className="boton boton--fantasma" onClick={() => setModo("simular")} disabled={!!sim.fase || !listas}>{sim.fase ? "Preparando simulación..." : "Simular envíos"}</BotonServidor>
              <BotonServidor type="button" className="boton boton--fantasma" onClick={() => setModo("reporte")} disabled={generando || !listas}>{generando ? "Generando reporte..." : "Generar reporte"}</BotonServidor>
            </div>
          )}
          <button type="button" className="boton boton--fantasma mis-pedidos__alternar" onClick={alternarMapa} disabled={!!sim.fase} aria-pressed={!hayMapa}
            title={sim.fase ? "El mapa se muestra mientras hay una simulación" : undefined}>
            <IconoMapa />{hayMapa ? "Ocultar mapa" : "Mostrar mapa"}
          </button>
        </header>

        {usuario?.fechaHoraEliminacion && (
          <p className="mis-pedidos__nota">Tu cuenta se eliminará el {formatFecha(parseServerDateTime(usuario.fechaHoraEliminacion))}. <Link to="/cliente/cuenta">Reactivar</Link></p>
        )}
        {simulando && <p className="mis-pedidos__nota">Estás viendo una simulación, no la operación en vivo.{sim.aviso ? ` ${sim.aviso}` : ""}</p>}

        <Metricas datos={simulando ? metricasSim : resumen} etiqueta={simulando ? "Métricas de la simulación" : "Métricas de tus pedidos"} />

        {!simulando && <Segmentado completo nombre="Mostrar" opciones={VISTAS} value={vista} onChange={(v) => { setVista(v); setPagina(1); setElegido(null); }} />}

        <ul className="mis-pedidos__lista">
          {cargandoLista && [0, 1, 2].map((i) => <li key={i} className="envio envio--esqueleto" aria-hidden="true" />)}
          {falloLista && (
            <li className="mis-pedidos__vacio">
              <strong>No se pudieron cargar tus pedidos</strong>
              <span>{errorPedidos}</span>
              <button type="button" className="boton boton--fantasma" onClick={onRecargar} disabled={recargando}>Reintentar</button>
            </li>
          )}
          {!cargandoLista && !falloLista && conRuta.length === 0 && (
            <li className="mis-pedidos__vacio">
              {vista === "curso" ? (
                <>
                  <strong>No tienes pedidos activos</strong>
                  <span>Crea un pedido: eliges el destino y la cantidad, MoraPack planifica la ruta.</span>
                  <Link to="/cliente/pedidos/nuevo" className="boton boton--fantasma">Hacer un pedido</Link>
                </>
              ) : (
                <>
                  <strong>{vacio[0]}</strong>
                  <span>{vacio[1]}</span>
                </>
              )}
            </li>
          )}
          {!cargandoLista && conRuta.map((p) => (
            <TarjetaPedido
              key={p.codigo}
              codigo={p.codigo}
              estado={<Etiqueta tono={p.est.tono}>{p.est.texto}</Etiqueta>}
              subtitulo={`${p.cantidadSolicitada} ${p.cantidadSolicitada === 1 ? "producto" : "productos"} · Destino: ${p.ciudadDestino ?? p.codDestino} (${p.codDestino})`}
              nota={simulando ? (!p.ruta ? "Sin ruta dentro del plazo" : sim.reales.includes(p.codigo) ? "Recorrido real" : "Ruta estimada") : notaDe(p, vista)}
              generacionMs={parseServerDateTime(p.fechaHoraGeneracion)}
              vencimientoMs={parseServerDateTime(p.fechaHoraExpiracion)}
              progreso={!simulando && vista === "noEntregados" ? null : p.ruta ? p.ruta.progreso : (!simulando && (vista === "entregados" || p.est.clave === "llego") ? 1 : 0)}
              ruta={p.ruta}
              seleccionado={elegido === p.codigo}
              nuevo={nuevo === p.codigo}
              onClick={() => setElegido((c) => (c === p.codigo ? null : p.codigo))}
              accion={!simulando && puedeCancelarse(p, p.est) ? <BotonServidor type="button" className="envio__cancelar" onClick={() => setPorCancelar(p)}>Cancelar pedido</BotonServidor> : null}
            />
          ))}
        </ul>
        {!simulando && totalPaginas > 1 && (
          <Paginador pagina={paginaActual} total={totalPaginas} hayMas={paginaActual < totalPaginas} onCambiar={setPagina} />
        )}
      </aside>

      {hayMapa && (
        <section className="mis-pedidos__mapa" aria-label="Mapa de mis pedidos">
          <ScenarioWorkspace escenario={escenario} nowMs={nowMs} mostrarFlota={false} mostrarPanel={false} resaltado={resaltado}
            bloqueo={sim.fase === "planificando" ? <SimulationLoadingOverlay text="Planificando las rutas de tus pedidos..." onCancelar={cancelarEntrega} /> : null}
            controles={(
              <ControlsDropdown abrirCon={simulando}>
                <ControlRow label={`${simulando ? "Hora simulada" : "Hora actual"} (${zonaCorta()}):`} value={formatFecha(nowMs, true)} color="var(--tinta-3)" />
                <ControlRow label={`Última planificación (${zonaCorta()}):`} value={escenario.recibidoEn ? formatFecha(simulando ? sim.planificadaMs : escenario.recibidoEn, true) : "—"} />
                {simulando && <ControlesEntrega />}
              </ControlsDropdown>
            )}
            overlays={escenario.flights.length === 0 && !recargando && !sim.fase
              ? <div className="scenario-banner mis-pedidos__aviso">{porPlanificar ? "Tus pedidos se están planificando" : "Ningún paquete tuyo vuela en este momento"}</div>
              : null} />
        </section>
      )}

      {porCancelar && (
        <Confirmacion titulo={`Cancelar ${porCancelar.codigo}`} accion="Sí, cancelar" peligro
          mensaje={`Se cancelará el pedido de ${porCancelar.cantidadSolicitada} productos a ${porCancelar.ciudadDestino ?? porCancelar.codDestino}. Si se está planificando en este momento, se cancela en cuanto termine.`}
          onConfirmar={cancelar} onCerrar={() => setPorCancelar(null)} />
      )}
      {modo && (
        <ElegirPedidos modo={modo} activos={enCurso} entregados={listas?.entregados ?? []} estadoDe={(p) => estadoDePedido(p, Date.now(), horasLimite)}
          onCerrar={() => setModo(null)} onConfirmar={confirmarSeleccion} />
      )}
      {reporte && (
        <ReporteCliente titulo="Reporte de pedidos" descripcion={`${reporte.pedido.codigos.length} ${reporte.pedido.codigos.length === 1 ? "pedido" : "pedidos"} · Horas en ${zonaCorta()}.`}
          pedido={reporte.pedido} inicial={reporte.archivo} onCerrar={() => setReporte(null)} />
      )}
      <ResumenSimulacion />
    </div>
  );
}