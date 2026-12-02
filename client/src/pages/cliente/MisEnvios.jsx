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
import { estadoDePedido } from "./estadoPedido";
import "./cliente.scss";

const VISTAS = [{ value: "curso", label: "En curso" }, { value: "entregados", label: "Entregados" }];

// Mis envíos: la operación en el mapa recortada a los pedidos del cliente + su lista (En curso | Entregados).
// Al elegir un pedido se resaltan sus vuelos y la escala donde espera (entregado: el destino).
export default function MisEnvios() {
  const notify = useNotify();
  const { aeropuertos, operacion, pedidos: enCursoCargados, recargando } = useDatosCliente();
  const { state } = useLocation();
  const [escenario, setEscenario] = useState(() => crearEscenarioVacio());
  const [vista, setVista] = useState("curso");
  const [elegido, setElegido] = useState(null);
  const [porCancelar, setPorCancelar] = useState(null);
  const [nuevo, setNuevo] = useState(state?.nuevo ?? null);
  const ahoraReal = useCallback(() => Date.now(), []);
  const nowMs = useClock(ahoraReal, true, 1000);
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

  const ordenes = useMemo(() => new Map(escenario.orders.map((o) => [o.codigo, o])), [escenario.orders]);
  const lista = vista === "curso" ? enCurso : entregados.filas;
  const conRuta = useMemo(() => lista.map((p) => {
    const order = ordenes.get(p.codigo);
    return { ...p, est: estadoDePedido(p, nowMs), ruta: order ? rutaDePedido(order, escenario, nowMs) : null };
  }), [lista, ordenes, escenario, nowMs]);
  const cargandoLista = vista === "curso" ? enCursoCargados === null : entregados.cargando;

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
    conTarea({ titulo: `Cancelando el pedido ${p.codigo}` }, () => cancelarMiPedido(p.codigo))
      .then(() => refrescarPedidosEnCurso())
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

        <Segmentado completo nombre="Mostrar" opciones={VISTAS} value={vista} onChange={(v) => { setVista(v); setElegido(null); }} />

        <ul className="mis-envios__lista">
          {cargandoLista && [0, 1, 2].map((i) => <li key={i} className="envio envio--esqueleto" aria-hidden="true" />)}
          {!cargandoLista && conRuta.length === 0 && (
            <li className="mis-envios__vacio">
              {vista === "curso" ? (
                <>
                  <strong>Nada en curso</strong>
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
              progreso={p.ruta ? p.ruta.progreso : (vista === "entregados" || ["entregado", "llego"].includes(p.est.clave) ? 1 : 0)}
              ruta={p.ruta}
              seleccionado={elegido === p.codigo}
              nuevo={nuevo === p.codigo}
              onClick={() => setElegido((c) => (c === p.codigo ? null : p.codigo))}
              accion={p.cancelable ? <button type="button" className="envio__cancelar" onClick={() => setPorCancelar(p)}>Cancelar pedido</button> : null}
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
            <ControlsDropdown>
              <ControlRow label={`Hora actual (${zonaCorta()}):`} value={formatFecha(nowMs, true)} color="var(--tinta-3)" />
              <ControlRow label={`Última planificación (${zonaCorta()}):`} value={escenario.recibidoEn ? formatFecha(escenario.recibidoEn, true) : "—"} />
            </ControlsDropdown>
          )}
          overlays={escenario.flights.length === 0 && !recargando ? <div className="scenario-banner mis-envios__aviso">Ningún paquete tuyo vuela en este momento</div> : null} />
      </section>

      {porCancelar && (
        <Confirmacion titulo={`Cancelar ${porCancelar.codigo}`} accion="Sí, cancelar" peligro
          mensaje={`Se cancelará el pedido de ${porCancelar.cantidadSolicitada} productos a ${porCancelar.ciudadDestino ?? porCancelar.codDestino}. Solo es posible mientras aún no esté planificado.`}
          onConfirmar={cancelar} onCerrar={() => setPorCancelar(null)} />
      )}
    </div>
  );
}
