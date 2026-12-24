import React, { useEffect } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, Tooltip, useMap, useMapEvent } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { AirportTooltipContent, PlaneTooltipContent } from "./MapTooltips";
import { airportIcon, planeIcon } from "./mapIcons";
import Basemap from "./Basemap";

// Clic "de salida" sobre el mapa. Arrastrar no dispara click en Leaflet; el doble clic (zoom) dispara dos
// clicks y luego dblclick, así que se espera un momento y se cancela si llega el dblclick.
function ClickHandler({ onMapClick }) {
  const pendiente = React.useRef(null);
  useMapEvent("click", () => {
    clearTimeout(pendiente.current);
    pendiente.current = setTimeout(() => onMapClick(), 280);
  });
  useMapEvent("dblclick", () => clearTimeout(pendiente.current));
  useMapEvent("zoomstart", () => clearTimeout(pendiente.current));
  React.useEffect(() => () => clearTimeout(pendiente.current), []);
  return null;
}

// Recuadro de hover: visible solo mientras el mouse esté sobre el marcador o sobre el propio recuadro.
// Se escucha a nivel del contenedor del mapa porque Leaflet reemplaza el ícono del avión al rotar y en ese
// caso el marcador nunca emite mouseout. Solo hay un objetivo a la vez: el elemento de más arriba bajo el
// mouse (recuadros > aviones > aeropuertos) es el que recibe el evento.
const GRACIA_MS = 180; // tiempo para cruzar el hueco entre marcador y recuadro
function HoverController({ abierto, setOpenTooltip }) {
  const map = useMap();
  const timer = React.useRef(null);
  const hayAbierto = React.useRef(false);
  hayAbierto.current = !!abierto;

  useEffect(() => {
    const el = map.getContainer();
    const cancelar = () => clearTimeout(timer.current);
    const programar = () => {
      if (!hayAbierto.current) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setOpenTooltip(null), GRACIA_MS);
    };
    const onOver = (e) => {
      const t = e.target;
      if (t.closest?.(".airport-tooltip, .plane-tooltip, .leaflet-marker-icon")) cancelar();
      else programar();
    };
    el.addEventListener("mouseover", onOver);
    el.addEventListener("mouseleave", programar);
    return () => {
      el.removeEventListener("mouseover", onOver);
      el.removeEventListener("mouseleave", programar);
      clearTimeout(timer.current);
    };
  }, [map, setOpenTooltip]);

  // Cambiar a otro marcador anula un cierre pendiente del anterior
  useEffect(() => () => clearTimeout(timer.current), [abierto?.type, abierto?.code]);
  return null;
}

// Los tooltips son interactivos: sin esto, un clic dentro del tooltip también "limpia" el mapa
function useTooltipSinPropagacion(selector, dependencia) {
  useEffect(() => {
    const t = setTimeout(() => {
      document.querySelectorAll(selector).forEach((el) => {
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.disableScrollPropagation(el);
        el.style.pointerEvents = "auto";
      });
    }, 50);
    return () => clearTimeout(t);
  }, [selector, dependencia]);
}

export default function ScenarioMap({
  mapRef,
  airports, activeFlights, mostrarVuelos = true,
  hubColorMap, highlightedFlights, highlightedAirportCode,
  openTooltip, setOpenTooltip,
  vuelosDeAeropuerto, getOrdersForFlight, lotesDeAeropuerto,
  onAirportClick, onFlightClick, onMapClick,
}) {
  useTooltipSinPropagacion(".airport-tooltip", openTooltip?.code);
  useTooltipSinPropagacion(".plane-tooltip", openTooltip?.code);

  const hayResaltados = highlightedFlights.length > 0;

  return (
    <MapContainer
      id="map"
      ref={mapRef}
      center={[20, 0]}
      zoom={3}
      minZoom={2}
      maxBounds={[[-90, -180], [90, 180]]}
      worldCopyJump={false}
      maxBoundsViscosity={0.8}
      attributionControl={false}
    >
      <Basemap />

      {airports.map((ap) => {
        const atenuado = (highlightedAirportCode && highlightedAirportCode !== ap.code) || hayResaltados;
        const abierto = openTooltip?.type === "airport" && openTooltip.code === ap.code;
        const vuelos = abierto ? vuelosDeAeropuerto(ap.code) : null;
        return (
          <Marker
            key={ap.code}
            position={[ap.lat, ap.lng]}
            icon={airportIcon(ap.esSede, ap.esSede ? 0 : ap.ocupacion, ap.abierto !== false)}
            opacity={atenuado ? 0.3 : 1}
            eventHandlers={{
              mouseover: () => setOpenTooltip({ type: "airport", code: ap.code }),
              click: () => onAirportClick(ap),
            }}
          >
            {abierto && (
              <Tooltip direction="top" opacity={0.95} interactive permanent className="airport-tooltip">
                <AirportTooltipContent
                  airport={ap}
                  vuelosQueSalen={vuelos.salen}
                  vuelosQueLlegan={vuelos.llegan}
                  getOrdersForFlight={getOrdersForFlight}
                  lotesEnEspera={lotesDeAeropuerto ? lotesDeAeropuerto(ap.code) : []}
                  onOpenPanel={() => onAirportClick(ap)}
                />
              </Tooltip>
            )}
          </Marker>
        );
      })}

      {mostrarVuelos && activeFlights.map((flight) => {
        if (!flight.position) return null;
        const resaltado = highlightedFlights.includes(flight.code);
        const colorNormal = (flight.origin?.esSede && hubColorMap[flight.origin.code]) || "#FF8FA3";
        const abierto = openTooltip?.type === "flight" && openTooltip.code === flight.code;
        return (
          <React.Fragment key={flight.code}>
            <Polyline
              positions={flight.remaining}
              interactive={false}
              pathOptions={{
                color: !hayResaltados ? colorNormal : resaltado ? "#FF6B7A" : "#3A4A70",
                weight: resaltado ? 4 : 2,
                opacity: !hayResaltados ? 0.8 : resaltado ? 1 : 0.03,
                dashArray: "6, 10",
              }}
            />
            <Marker
              position={flight.position}
              opacity={!hayResaltados || resaltado ? 1 : 0.25}
              zIndexOffset={1000}
              icon={planeIcon(flight.capacity, flight.planeCapacity, flight.rotation)}
              riseOnHover
              eventHandlers={{
                mouseover: () => setOpenTooltip({ type: "flight", code: flight.code }),
                click: () => onFlightClick(flight),
              }}
            >
              {abierto && (
                <Tooltip direction="top" opacity={0.95} permanent interactive className="plane-tooltip">
                  <PlaneTooltipContent flight={flight} getOrdersForFlight={getOrdersForFlight} onOpenPanel={() => onFlightClick(flight)} />
                </Tooltip>
              )}
            </Marker>
          </React.Fragment>
        );
      })}

      <ClickHandler onMapClick={onMapClick} />
      <HoverController abierto={openTooltip} setOpenTooltip={setOpenTooltip} />
    </MapContainer>
  );
}