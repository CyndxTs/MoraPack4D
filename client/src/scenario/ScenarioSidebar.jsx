import { formatFecha } from "../utils/fechas";
import React, { useState } from "react";
import hideIcon from "../assets/icons/hide-sidebar.png";
import { AirportInfoPanel, FlightInfoPanel, OrderInfoPanel, RouteInfoPanel } from "./InfoPanels";
import { lotesEnAeropuerto, rutaDePedido } from "./rutaPedido";
import TarjetaPedido from "../components/TarjetaPedido/TarjetaPedido";
import { Interruptor, Segmentado } from "../components/Gestion/Gestion";
import { nivelDe } from "./alertas";
import "./barraHerramientas.scss";

const vacio = (texto) => <div style={{ padding: "20px", textAlign: "center", color: "var(--tinta-3)" }}>{texto}</div>;

// Búsqueda de una pestaña con X para limpiarla (los selectores de la sección no se tocan)
function Busqueda({ value, onChange, placeholder }) {
  return (
    <label className="sidebar-busqueda">
      <input type="text" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape" && value) { e.stopPropagation(); onChange(""); } }} />
      {value && <button type="button" aria-label="Limpiar búsqueda" onClick={() => onChange("")}>×</button>}
    </label>
  );
}

// Panel lateral común a Operación y Simulación (antes había dos copias casi idénticas)
export default function ScenarioSidebar({
  collapsed, setCollapsed,
  tab, setTab,
  nowMs, escenario, vista,
  selected, onClearSelection, seleccionDetalle,
  filtros, setFiltro,
  onFlightClick, onOrderClick, onAirportClick, onRouteClick,
  getAirportLabel, getOrdersForFlight,
}) {
  const [flightViewMode, setFlightViewMode] = useState("ACTIVE");
  const isDetailView = !!selected;

  // ---------- Vuelos ----------
  const flightsToShow = flightViewMode === "ACTIVE" ? vista.activeFlights : vista.upcomingFlights;
  const filteredFlights = flightsToShow.filter((f) =>
    (!filtros.vueloCodigo || f.code.toUpperCase().includes(filtros.vueloCodigo.toUpperCase()))
    && (!filtros.vueloOrigen || f.origin?.code === filtros.vueloOrigen)
    && (!filtros.vueloDestino || f.destination?.code === filtros.vueloDestino));

  // ---------- Pedidos ----------
  const baseOrders = filtros.pedidoEstado === "ENTREGADOS" ? vista.orders.entregados
    : filtros.pedidoEstado === "TODOS" ? vista.orders.generados
    : vista.orders.enProceso;
  const filteredOrders = baseOrders.filter((p) =>
    (!filtros.pedidoCodigo || p.codigo.toUpperCase().includes(filtros.pedidoCodigo.toUpperCase()))
    && (!filtros.pedidoDestino || p.codDestino === filtros.pedidoDestino));
  const noAtendidos = escenario.noAtendidos.filter((p) =>
    (!filtros.pedidoCodigo || p.codigo.toUpperCase().includes(filtros.pedidoCodigo.toUpperCase()))
    && (!filtros.pedidoDestino || p.codDestino === filtros.pedidoDestino));

  // ---------- Aeropuertos ----------
  const texto = filtros.aeropuertoTexto.toLowerCase();
  const visibleAirports = vista.airports.filter((ap) =>
    (!filtros.soloSedes || ap.esSede)
    && (!texto || (ap.code || "").toLowerCase().includes(texto) || (ap.city || "").toLowerCase().includes(texto)));

  const renderDetail = () => {
    if (!seleccionDetalle) return null;
    switch (selected.type) {
      case "airport":
        return <AirportInfoPanel airport={seleccionDetalle.airport} vuelosSaliendo={seleccionDetalle.salen} vuelosLlegando={seleccionDetalle.llegan} getOrdersForFlight={getOrdersForFlight} nowMs={nowMs}
          lotesEnEspera={lotesEnAeropuerto(escenario, seleccionDetalle.airport.code, nowMs)} />;
      case "flight":
        return <FlightInfoPanel flight={seleccionDetalle} getOrdersForFlight={getOrdersForFlight} nowMs={nowMs} />;
      case "order":
        return <OrderInfoPanel order={seleccionDetalle} flights={escenario.flights} simNowMs={nowMs} />;
      case "route":
        return <RouteInfoPanel route={seleccionDetalle} flights={escenario.flights} />;
      default:
        return null;
    }
  };

  const Tab = ({ id, label, count }) => (
    <button type="button" role="tab" aria-selected={tab === id} className={`tb-tab${tab === id ? " is-activo" : ""}`} onClick={() => setTab(id)}>
      <span>{label}</span>
      <em>{count}</em>
    </button>
  );
  const Selector = ({ value, onChange, children, etiqueta }) => (
    <label className="tb-select">
      <span className="sr-only">{etiqueta}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
    </label>
  );
  const ocupacionPct = (ap) => (ap.esSede ? null : Math.min(100, Math.round(((ap.stockActual ?? 0) / Math.max(1, ap.capacidad ?? 1)) * 100)));
  const nivel = (pct, tipo = "almacen") => (pct == null ? "sede" : { verde: "bajo", amarillo: "medio", rojo: "alto" }[nivelDe(tipo, pct)]);

  return (
    <aside className={`sidebar tb ${collapsed ? "collapsed" : ""}`} aria-label="Barra de herramientas">
      <div className="sidebar-header tb-cabecera">
        <span className="sidebar-title">{isDetailView ? "Detalle" : "Barra de herramientas"}</span>
        <button type="button" className="tb-ocultar" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Mostrar la barra" : "Ocultar la barra"}>
          <img src={hideIcon} alt="" className="hide-icon" />
        </button>
      </div>

      {!collapsed && (
        <div className="sidebar-content tb-contenido">
          {isDetailView ? (
            <div className="sidebar-detail-view">
              <button className="detail-back-btn" onClick={onClearSelection}>← Volver a listas</button>
              {renderDetail() ?? vacio("El elemento ya no está en el escenario.")}
            </div>
          ) : (
            <>
              <div className="tb-tabs" role="tablist">
                <Tab id="flights" label="Vuelos" count={vista.activeFlights.length + vista.upcomingFlights.length} />
                <Tab id="orders" label="Pedidos" count={vista.orders.enProceso.length} />
                <Tab id="airports" label="Aeropuertos" count={visibleAirports.length} />
              </div>

              {tab === "flights" && (
                <>
                  <div className="tb-filtros">
                    <Segmentado completo nombre="Vuelos" value={flightViewMode} onChange={setFlightViewMode}
                      opciones={[{ value: "ACTIVE", label: `Activos (${vista.activeFlights.length})` }, { value: "UPCOMING", label: `Próximos (${vista.upcomingFlights.length})` }]} />
                    <Busqueda value={filtros.vueloCodigo} onChange={(v) => setFiltro("vueloCodigo", v)} placeholder="Buscar vuelo..." />
                    <div className="tb-filtros__par">
                      <Selector etiqueta="Origen" value={filtros.vueloOrigen} onChange={(v) => setFiltro("vueloOrigen", v)}>
                        <option value="">Todo origen</option>
                        {[...new Set(flightsToShow.map((f) => f.origin?.code).filter(Boolean))].sort().map((c) => <option key={c} value={c}>{getAirportLabel(c)}</option>)}
                      </Selector>
                      <Selector etiqueta="Destino" value={filtros.vueloDestino} onChange={(v) => setFiltro("vueloDestino", v)}>
                        <option value="">Todo destino</option>
                        {[...new Set(flightsToShow.map((f) => f.destination?.code).filter(Boolean))].sort().map((c) => <option key={c} value={c}>{getAirportLabel(c)}</option>)}
                      </Selector>
                    </div>
                  </div>
                  <ul className="tb-lista">
                    {filteredFlights.length === 0
                      ? <li>{vacio(flightViewMode === "ACTIVE" ? "No hay vuelos activos" : "No hay vuelos próximos")}</li>
                      : filteredFlights.slice(0, 200).map((flight) => {
                        const carga = Math.min(100, Math.round(((flight.capacity ?? 0) / Math.max(1, flight.planeCapacity ?? 1)) * 100));
                        const activo = flightViewMode === "ACTIVE";
                        return (
                          <li key={flight.code}>
                            <button type="button" className="tb-tarjeta" onClick={() => onFlightClick(flight)}>
                              <div className="tb-tarjeta__cab">
                                <strong>{flight.origin.city} <span aria-hidden="true">→</span> {flight.destination.city}</strong>
                                <code>{flight.code}</code>
                              </div>
                              <dl className="tb-tarjeta__dos">
                                <div><dt>Salida</dt><dd>{formatFecha(flight.startMs)}</dd></div>
                                <div><dt>Llegada</dt><dd>{formatFecha(flight.endMs)}</dd></div>
                              </dl>
                              <div className="tb-medidor">
                                <div className="tb-medidor__fila"><span>{activo ? "Recorrido" : "Carga"}</span><strong>{activo ? `${Math.round((flight.progress || 0) * 100)}%` : `${flight.capacity} / ${flight.planeCapacity}`}</strong></div>
                                <div className={`tb-medidor__barra${activo ? "" : ` tb-medidor__barra--${nivel(carga, "vuelo")}`}`}><span style={{ transform: `scaleX(${activo ? (flight.progress || 0) : carga / 100})` }} /></div>
                                {activo && <div className="tb-medidor__nota">Carga {flight.capacity} / {flight.planeCapacity}</div>}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                  </ul>
                </>
              )}

              {tab === "orders" && (
                <>
                  <div className="tb-filtros">
                    <Busqueda value={filtros.pedidoCodigo} onChange={(v) => setFiltro("pedidoCodigo", v)} placeholder="Buscar pedido..." />
                    <div className="tb-filtros__par">
                      <Selector etiqueta="Destino" value={filtros.pedidoDestino} onChange={(v) => setFiltro("pedidoDestino", v)}>
                        <option value="">Todo destino</option>
                        {[...new Set([...vista.orders.generados, ...escenario.noAtendidos].map((o) => o.codDestino))].sort().map((c) => <option key={c} value={c}>{getAirportLabel(c)}</option>)}
                      </Selector>
                      <Selector etiqueta="Estado" value={filtros.pedidoEstado} onChange={(v) => setFiltro("pedidoEstado", v)}>
                        <option value="PENDIENTES">En proceso</option>
                        <option value="ENTREGADOS">Entregados</option>
                        <option value="TODOS">Todos</option>
                        <option value="NO_ATENDIDOS">No atendidos ({escenario.noAtendidos.length})</option>
                      </Selector>
                    </div>
                  </div>
                  {filtros.pedidoEstado === "NO_ATENDIDOS" ? (
                    <ul className="tb-lista">
                      {noAtendidos.length === 0 ? <li>{vacio("Todos los pedidos fueron atendidos")}</li> : noAtendidos.map((p) => (
                        <li key={p.codigo}>
                          <div className="tb-tarjeta tb-tarjeta--fallo">
                            <div className="tb-tarjeta__cab"><strong>Pedido {p.codigo}</strong><code>{p.codDestino}</code></div>
                            <dl className="tb-tarjeta__dos">
                              <div><dt>Motivo</dt><dd>{p.motivo === "EVENTO" ? "Evento" : "Colapso"}</dd></div>
                              <div><dt>Cantidad</dt><dd>{p.cantidadSolicitada} u.</dd></div>
                            </dl>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : filteredOrders.length === 0 ? vacio("No hay pedidos") : (
                    <ul className="sidebar-tarjetas">
                      {filteredOrders.slice(0, 150).map((pedido) => (
                        <TarjetaPedido
                          key={pedido.codigo}
                          codigo={pedido.codigo}
                          estado={<span className="sidebar-destino">{pedido.codDestino}</span>}
                          subtitulo={`${pedido.cantidadSolicitada} u. · Cliente ${pedido.codCliente ?? "—"} · Destino: ${getAirportLabel(pedido.codDestino)}`}
                          generacionMs={pedido.generacionMs}
                          vencimientoMs={pedido.vencimientoMs}
                          {...(() => { const r = rutaDePedido(pedido, escenario, nowMs); return { ruta: r, progreso: r?.progreso ?? 0 }; })()}
                          onClick={() => onOrderClick(pedido)}
                        />
                      ))}
                    </ul>
                  )}
                </>
              )}

              {tab === "airports" && (
                <>
                  <div className="tb-filtros">
                    <div className="tb-filtros__busqueda">
                      <Busqueda value={filtros.aeropuertoTexto} onChange={(v) => setFiltro("aeropuertoTexto", v)} placeholder="Buscar código o ciudad..." />
                      <Interruptor etiqueta="Solo sedes" activo={filtros.soloSedes} onChange={(v) => setFiltro("soloSedes", v)} />
                    </div>
                  </div>
                  <ul className="tb-lista">
                    {visibleAirports.length === 0 ? <li>{vacio("No hay aeropuertos con este filtro")}</li> : visibleAirports.map((ap) => {
                      const pct = ocupacionPct(ap);
                      return (
                        <li key={ap.code}>
                          <button type="button" className="tb-tarjeta" onClick={() => onAirportClick(ap)}>
                            <div className="tb-tarjeta__cab">
                              <strong>{ap.city}</strong>
                              <span className={`tb-etiqueta${ap.esSede ? " tb-etiqueta--sede" : ""}`}>{ap.abierto === false ? "Cerrado" : ap.esSede ? "Sede" : "Destino"}</span>
                            </div>
                            <span className="tb-tarjeta__sub">{ap.code}{ap.country ? ` · ${ap.country}` : ""}</span>
                            <div className="tb-medidor">
                              <div className="tb-medidor__fila"><span>Almacén</span><strong>{ap.esSede ? "Sin límite" : `${ap.stockActual} / ${ap.capacidad} · ${pct}%`}</strong></div>
                              {!ap.esSede && <div className={`tb-medidor__barra tb-medidor__barra--${nivel(pct)}`}><span style={{ transform: `scaleX(${pct / 100})` }} /></div>}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  );
}
