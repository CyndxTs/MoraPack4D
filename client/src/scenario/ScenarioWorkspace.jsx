import React, { useCallback, useMemo, useRef, useState } from "react";
import ScenarioSidebar from "./ScenarioSidebar";
import ScenarioMap from "./ScenarioMap";
import { FleetOverlay, LegendOverlay } from "./MapOverlays";
import { calcularVista, vuelosDeAeropuerto } from "./vista";
import { mapaDeColoresDeSedes } from "./mapIcons";
import { lotesEnAeropuerto, resaltadoDePedido, rutaDePedido } from "./rutaPedido";
import "./scenario.scss";

const FILTROS_INICIALES = {
  vueloCodigo: "", vueloOrigen: "", vueloDestino: "",
  pedidoCodigo: "", pedidoDestino: "", pedidoEstado: "PENDIENTES",
  aeropuertoTexto: "", soloSedes: false,
};

/**
 * Mapa + panel lateral + overlays, común a Operación y Simulación.
 * La página solo aporta el escenario, el instante actual y sus controles.
 *
 *  - controles : contenido del panel "Mostrar controles"
 *  - overlays  : elementos extra sobre el mapa (alertas, reporte, botones)
 *  - mostrarVuelos : false antes de que empiece la simulación
 *  - bloqueo   : pantalla de carga solo sobre el mapa (los controles y la barra de herramientas se siguen usando)
 *  - children : modales de la página (quedan dentro de .scenario-root para tomar sus estilos)
 */
// resaltado: { vuelos, aeropuerto } controlado desde afuera (p. ej. el pedido elegido en "Mis pedidos")
export default function ScenarioWorkspace({ escenario, nowMs, controles, overlays, mostrarVuelos = true, mostrarFlota = true, mostrarPanel = true, resaltado = null, bloqueo = null, children }) {
  const mapRef = useRef(null);
  const [collapsed, setCollapsed] = useState(true);
  const [tab, setTab] = useState("flights");
  const [selected, setSelected] = useState(null); // { type, code }
  const [highlightedFlights, setHighlightedFlights] = useState([]);
  const [highlightedAirportCode, setHighlightedAirportCode] = useState(null);
  const [openTooltip, setOpenTooltip] = useState(null);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);

  const vista = useMemo(() => calcularVista(escenario, nowMs), [escenario, nowMs]);
  const hubColorMap = useMemo(() => mapaDeColoresDeSedes(escenario.airports), [escenario.airports]);

  // Los resaltados de vuelos que ya aterrizaron desaparecen solos
  const activos = useMemo(() => new Set(vista.activeFlights.map((f) => f.code)), [vista.activeFlights]);
  const vuelosResaltados = resaltado?.vuelos ?? highlightedFlights;
  const resaltadosVigentes = useMemo(() => vuelosResaltados.filter((c) => activos.has(c)), [vuelosResaltados, activos]);
  const aeropuertoResaltado = resaltado ? resaltado.aeropuerto ?? null : highlightedAirportCode;

  const setFiltro = useCallback((k, v) => setFiltros((f) => ({ ...f, [k]: v })), []);

  const getAirportLabel = useCallback((code) => {
    const ap = escenario.airports[code];
    return ap ? `${code} - ${ap.city}` : code || "";
  }, [escenario.airports]);

  const getOrdersForFlight = useCallback((code) => escenario.lotesPorVuelo.get(code) ?? [], [escenario.lotesPorVuelo]);
  const vuelosDe = useCallback((code) => vuelosDeAeropuerto(escenario, code, nowMs), [escenario, nowMs]);

  const centrar = (lat, lng, zoom) => mapRef.current?.setView([lat, lng], zoom, { animate: true });

  const limpiar = () => {
    setSelected(null);
    setHighlightedFlights([]);
    setHighlightedAirportCode(null);
    setFiltro("vueloCodigo", "");
  };

  // Tocar el mapa (no arrastrar ni hacer zoom) minimiza la barra de herramientas
  const ultimaSeleccion = useRef(0);
  const onMapClick = () => {
    // Un clic en un aeropuerto, avión o su recuadro no cuenta como "salir"
    if (Date.now() - ultimaSeleccion.current < 600) return;
    limpiar();
    setOpenTooltip(null);
    setCollapsed(true);
  };

  // Desde el mapa: siempre abre el detalle
  const seleccionarEnMapa = (type, code) => {
    ultimaSeleccion.current = Date.now();
    setCollapsed(false);
    setSelected({ type, code });
  };

  // Desde el panel: resalta en el mapa y abre su detalle en el mismo panel (no se cierra)
  const seleccionarEnPanel = (type, code) => {
    setCollapsed(false);
    setSelected({ type, code });
  };

  const vuelosDePedido = (pedido) => [...new Set(pedido.segmentaciones.flatMap((s) => s.lotes.flatMap((l) => l.vuelos || [])))];

  const handlers = {
    flightFromMap: (f) => {
      seleccionarEnMapa("flight", f.code);
      setFiltro("vueloCodigo", f.code);
      setHighlightedFlights([f.code]);
      setHighlightedAirportCode(null);
      const p = f.position || f.origin;
      if (p) centrar(p.lat, p.lng, 5);
    },
    airportFromMap: (ap) => {
      seleccionarEnMapa("airport", ap.code);
      setHighlightedAirportCode(ap.code);
      setHighlightedFlights([]);
      centrar(ap.lat, ap.lng, 6);
    },
    flightFromPanel: (f) => {
      seleccionarEnPanel("flight", f.code);
      setFiltro("vueloCodigo", f.code);
      setHighlightedFlights([f.code]);
      setHighlightedAirportCode(null);
      const p = f.position || f.origin;
      if (p) centrar(p.lat, p.lng, 5);
    },
    airportFromPanel: (ap) => {
      seleccionarEnPanel("airport", ap.code);
      setHighlightedAirportCode(ap.code);
      setHighlightedFlights([]);
      centrar(ap.lat, ap.lng, 6);
    },
    orderFromPanel: (pedido) => {
      seleccionarEnPanel("order", pedido.codigo);
      // Sus vuelos y la escala donde espera; entregado: el destino
      const r = resaltadoDePedido(rutaDePedido(pedido, escenario, nowMs), pedido.codDestino);
      setHighlightedFlights(r.vuelos.length ? r.vuelos : vuelosDePedido(pedido));
      setHighlightedAirportCode(r.aeropuerto);
    },
    routeFromPanel: (ruta) => {
      seleccionarEnPanel("route", ruta.codigo);
      setHighlightedAirportCode(null);
      setHighlightedFlights(ruta.codVuelos || []);
      const o = escenario.airports[ruta.codOrigen];
      if (o) centrar(o.lat, o.lng, 4);
    },
  };

  // Objeto a mostrar en el detalle (se recalcula con cada tick para que el progreso/stock esté al día)
  const seleccionDetalle = useMemo(() => {
    if (!selected) return null;
    switch (selected.type) {
      case "airport": {
        const airport = vista.airports.find((a) => a.code === selected.code);
        return airport ? { airport, ...vuelosDe(selected.code) } : null;
      }
      case "flight":
        return vista.activeFlights.find((f) => f.code === selected.code) ?? escenario.flights.find((f) => f.code === selected.code) ?? null;
      case "order":
        return escenario.orders.find((o) => o.codigo === selected.code) ?? null;
      case "route":
        return escenario.routes.find((r) => r.codigo === selected.code) ?? null;
      default:
        return null;
    }
  }, [selected, vista, escenario, vuelosDe]);

  return (
    <div className="scenario-root">
    <div className="page">
      {mostrarPanel && (
      <ScenarioSidebar
        collapsed={collapsed} setCollapsed={setCollapsed}
        tab={tab} setTab={setTab}
        nowMs={nowMs} escenario={escenario} vista={vista}
        selected={selected} onClearSelection={limpiar} seleccionDetalle={seleccionDetalle}
        filtros={filtros} setFiltro={setFiltro}
        onFlightClick={handlers.flightFromPanel}
        onOrderClick={handlers.orderFromPanel}
        onAirportClick={handlers.airportFromPanel}
        onRouteClick={handlers.routeFromPanel}
        getAirportLabel={getAirportLabel}
        getOrdersForFlight={getOrdersForFlight}
      />
      )}

      <section className="contenido">
        <div className="map-and-info">
          <div className="map-wrapper">
            <ScenarioMap
              mapRef={mapRef}
              airports={vista.airports}
              activeFlights={vista.activeFlights}
              mostrarVuelos={mostrarVuelos}
              hubColorMap={hubColorMap}
              highlightedFlights={resaltadosVigentes}
              highlightedAirportCode={aeropuertoResaltado}
              openTooltip={openTooltip}
              setOpenTooltip={setOpenTooltip}
              vuelosDeAeropuerto={vuelosDe}
              lotesDeAeropuerto={(code) => lotesEnAeropuerto(escenario, code, nowMs)}
              getOrdersForFlight={getOrdersForFlight}
              onAirportClick={handlers.airportFromMap}
              onFlightClick={handlers.flightFromMap}
              onMapClick={onMapClick}
            />
            <LegendOverlay />
            {mostrarFlota && <FleetOverlay activos={vista.activeFlights.length} fleet={vista.fleet} />}
            {overlays}
          </div>
          {/* El orden importa: la carga tapa el mapa y los controles van sobre ella */}
          {bloqueo}
          {controles}
        </div>
      </section>
    </div>
    {children}
    </div>
  );
}