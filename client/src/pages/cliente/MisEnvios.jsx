import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import ScenarioWorkspace from "../../scenario/ScenarioWorkspace";
import { ControlRow, ControlsDropdown } from "../../scenario/MapOverlays";
import { aeropuertosDesdeCatalogo, aplicarSolucion, crearEscenarioVacio } from "../../scenario/buildScenario";
import { resaltadoDePedido, rutaDePedido } from "../../scenario/rutaPedido";
import { useClock } from "../../scenario/useClock";
import { BotonRecargar, Confirmacion, Etiqueta, Paginador, Segmentado } from "../../components/Gestion/Gestion";
import TarjetaPedido from "../../components/TarjetaPedido/TarjetaPedido";
import { useNotify } from "../../notifications/NotificationContext";
import { cancelarMiPedido, listarMisPedidos } from "../../api/cliente";
import { cargarAeropuertos, RECURSO_ENTREGADOS, recargarTodo, refrescarPedidosEnCurso, useDatosCliente } from "./datosCliente";
import { usePaginado } from "../../paginacion/usePaginado";
import { conTarea } from "../../tareas/bus";
import { formatFecha, parseServerDateTime } from "../../utils/fechas";
import { zonaCorta } from "../../utils/zona";
import { estadoDePedido, puedeCancelarse } from "./estadoPedido";
import { ahoraDeEntrega, useSimulacionEntrega } from "./simulacionEntrega";
import SimularEntrega, { ControlesEntrega } from "./SimularEntrega";
import { useAuth } from "../../auth/AuthContext";
import "./cliente.scss";

const VISTAS = [{ value: "curso", label: "Activos" }, { value: "entregados", label: "Entregados" }];

// Mis envíos: la operación en el mapa recortada a los pedidos del cliente + su lista (Activos | Entregados).
// Al elegir un pedido se resaltan sus vuelos y la escala donde espera (entregado: el destino).
export default function MisEnvios() {
  const notify = useNotify();
  const { usuario } = useAuth();
  const { aeropuertos, operacion, pedidos: enCursoCargados, errorPedidos, recargando, condiciones } = useDatosCliente();
  const sim = useSimulacionEntrega();
  const simulando = sim.fase === "corriendo";
  const { state } = useLocation();
  const [escenarioReal, setEscenario] = useState(() => crearEscenarioVacio());
  const [vista, setVista] = useState("curso");
  const [elegido, setElegido] = useState(null);
  const [porCancelar, setPorCancelar] = useState(null);
  const [nuevo, setNuevo] = useState(state?.nuevo ?? null);
  const ahora = useCallback(() => (simulando ? ahoraDeEntrega() : Date.now()), [simulando]);
  const nowMs = useClock(ahora, true, simulando ? 200 : 1000);
  const horasLimite = condiciones?.horasLimiteCancelacion ?? 1;
  const enCurso = enCursoCargados ?? [];

  // Entregados: paginados desde el server (10 por página, bloques de 30)
  const entregados = usePaginado({
    recurso: RECURSO_ENTREGADOS,
    filtros: {},
    cargarBloque: async (pag, tam) => { const r = await listarMisPedidos(pag, tam, "ENTREGADOS"); return { filas: r.pedidos, total: r.total }; },
    onError: (e) => notify("danger", e.message),
  });

  // Solo el catálogo de aeropuertos (si faltara); la operación y los pedidos llegan al iniciar sesión o con ⟳
  useEffect(() => { cargarAeropuertos().catch((e) => notify("danger", e.message)); }, [notify]);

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

  // Durante la simulación el mapa y la lista muestran el plan simulado; al terminar vuelven solos a la operación real
  const escenario = useMemo(() => (simulando
    ? aplicarSolucion(crearEscenarioVacio(aeropuertos ? aeropuertosDesdeCatalogo(aeropuertos) : {}), sim.solucion, sim.inicioMs)
    : escenarioReal), [simulando, sim.solucion, sim.inicioMs, aeropuertos, escenarioReal]);
  useEffect(() => { if (simulando) { setVista("curso"); setElegido(null); } }, [simulando]);

  const ordenes = useMemo(() => new Map(escenario.orders.map((o) => [o.codigo, o])), [escenario.orders]);
  const lista = vista === "curso" ? enCurso : entregados.filas;
  const conRuta = useMemo(() => lista.map((p) => {
    const order = ordenes.get(p.codigo);
    const ruta = order ? rutaDePedido(order, escenario, nowMs) : null;
    // Salida y llegada del plan simulado
    const tramos = simulando && ruta ? ruta.lotes.flatMap((l) => l.tramos).filter((t) => t.inicio != null) : [];
    const visto = tramos.length ? { ...p, fueAtendido: true, salidaMs: Math.min(...tramos.map((t) => t.inicio)), llegadaMs: Math.max(...tramos.map((t) => t.fin)) } : p;
    return { ...p, est: estadoDePedido(visto, nowMs, horasLimite), ruta };
  }), [lista, ordenes, escenario, nowMs, horasLimite, simulando]);
  const falloLista = vista === "curso" && enCursoCargados === null && !!errorPedidos;
  const cargandoLista = vista === "curso" ? enCursoCargados === null && !falloLista : entregados.cargando;
  const porPlanificar = enCurso.some((p) => !p.fueAtendido);

  const seleccion = conRuta.find((p) => p.codigo === elegido) ?? null;
  const resaltado = useMemo(() => (seleccion ? resaltadoDePedido(seleccion.ruta, seleccion.codDestino) : null), [seleccion]);

  const onRecargar = () => {
    const peticion = recargarTodo();
    if (peticion) peticion.catch(() => { /* el error queda en la tarea del panel */ });
  };

  const cancelar = () => {
    const p = porCancelar;
    setPorCancelar(null);
    if (elegido === p.codigo) setElegido(null);
    conTarea({ titulo: `Cancelando el pedido ${p.codigo}`, despues: () => refrescarPedidosEnCurso() }, () => cancelarMiPedido(p.codigo))
      .catch(() => {});
  };

  return (
    <div className="mis-envios">
      <aside className="mis-envios__panel" aria-label="Mis pedidos">
        <header className="mis-envios__cabecera">
          <BotonRecargar onClick={onRecargar} cargando={recargando} etiqueta="Recargar mis envíos" />
          <div>
            <h1>Mis envíos</h1>
            <p>Horas en {zonaCorta()}. Elige un pedido para verlo en el mapa.</p>
          </div>
        </header>

        {usuario?.fechaHoraEliminacion && (
          <p className="mis-envios__nota">Tu cuenta se eliminará el {formatFecha(parseServerDateTime(usuario.fechaHoraEliminacion))}. <Link to="/cliente/cuenta">Reactivar</Link></p>
        )}
        {simulando && <p className="mis-envios__nota">Estás viendo una simulación, no tus envíos reales.</p>}
        <Segmentado completo nombre="Mostrar" disabled={simulando} opciones={VISTAS} value={vista} onChange={(v) => { setVista(v); setElegido(null); }} />

        <ul className="mis-envios__lista">
          {cargandoLista && [0, 1, 2].map((i) => <li key={i} className="envio envio--esqueleto" aria-hidden="true" />)}
          {falloLista && (
            <li className="mis-envios__vacio">
              <strong>No se pudieron cargar tus pedidos</strong>
              <span>{errorPedidos}</span>
              <button type="button" className="boton boton--fantasma" onClick={onRecargar} disabled={recargando}>Reintentar</button>
            </li>
          )}
          {!cargandoLista && !falloLista && conRuta.length === 0 && (
            <li className="mis-envios__vacio">
              {vista === "curso" ? (
                <>
                  <strong>No tienes pedidos activos</strong>
                  <span>Crea un pedido: eliges el destino y la cantidad, MoraPack planifica la ruta.</span>
                  <Link to="/cliente/pedidos/nuevo" className="boton boton--fantasma">Hacer un pedido</Link>
                </>
              ) : (
                <>
                  <strong>Aún no hay pedidos entregados</strong>
                  <span>Cuando un pedido llegue a su destino aparecerá aquí.</span>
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
              generacionMs={parseServerDateTime(p.fechaHoraGeneracion)}
              vencimientoMs={parseServerDateTime(p.fechaHoraExpiracion)}
              progreso={p.ruta ? p.ruta.progreso : (vista === "entregados" || p.est.clave === "llego" ? 1 : 0)}
              ruta={p.ruta}
              seleccionado={elegido === p.codigo}
              nuevo={nuevo === p.codigo}
              onClick={() => setElegido((c) => (c === p.codigo ? null : p.codigo))}
              accion={!simulando && puedeCancelarse(p, p.est) ? <button type="button" className="envio__cancelar" onClick={() => setPorCancelar(p)}>Cancelar pedido</button> : null}
            />
          ))}
        </ul>
        {vista === "entregados" && (entregados.totalPaginas ?? 1) > 1 && (
          <Paginador pagina={entregados.pagina} total={entregados.totalPaginas} hayMas={entregados.hayMas} onCambiar={entregados.setPagina} />
        )}
      </aside>

      <section className="mis-envios__mapa" aria-label="Mapa de mis envíos">
        <ScenarioWorkspace escenario={escenario} nowMs={nowMs} mostrarFlota={false} mostrarPanel={false} resaltado={resaltado}
          controles={(
            <ControlsDropdown abrirCon={simulando}>
              <ControlRow label={`${simulando ? "Hora simulada" : "Hora actual"} (${zonaCorta()}):`} value={formatFecha(nowMs, true)} color="var(--tinta-3)" />
              <ControlRow label={`Última planificación (${zonaCorta()}):`} value={escenario.recibidoEn ? formatFecha(simulando ? sim.planificadaMs : escenario.recibidoEn, true) : "—"} />
              {simulando && <ControlesEntrega nowMs={nowMs} />}
            </ControlsDropdown>
          )}
          overlays={(
            <>
              {escenario.flights.length === 0 && !recargando && !sim.fase && <div className="scenario-banner mis-envios__aviso">{porPlanificar ? "Tus pedidos se están planificando" : "Ningún paquete tuyo vuela en este momento"}</div>}
              <SimularEntrega hayActivos={enCurso.length > 0} />
            </>
          )} />
      </section>

      {porCancelar && (
        <Confirmacion titulo={`Cancelar ${porCancelar.codigo}`} accion="Sí, cancelar" peligro
          mensaje={`Se cancelará el pedido de ${porCancelar.cantidadSolicitada} productos a ${porCancelar.ciudadDestino ?? porCancelar.codDestino}. Si se está planificando en este momento, se cancela en cuanto termine.`}
          onConfirmar={cancelar} onCerrar={() => setPorCancelar(null)} />
      )}
    </div>
  );
}
