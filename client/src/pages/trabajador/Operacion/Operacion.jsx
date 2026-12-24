import React, { useCallback, useEffect, useRef, useState } from "react";
import { marcarReplanificando, useDatosOperacion } from "../../../operacion/datosOperacion";
import ScenarioWorkspace from "../../../scenario/ScenarioWorkspace";
import { AccionesControles, ControlsDropdown, TablaTiempos } from "../../../scenario/MapOverlays";
import { aeropuertosDesdeCatalogo, aplicarSolucion, crearEscenarioVacio } from "../../../scenario/buildScenario";
import { useClock } from "../../../scenario/useClock";
import { useAeropuertos } from "../../../api/catalogos";
import {
  CARPETA_EXPORTACION, eliminarReporte, esReplanificacionEnCurso, iniciarExportacion, nombreDeReporte,
  replanificarOperacion,
} from "../../../api/escenarios";
import { useTareas } from "../../../tareas/TareasContext";
import { esperarExportacion, prepararSeguimientoDeExportaciones } from "../../../realtime/exportaciones";
import { useProgramacion } from "../../../operacion/useProgramacion";
import { useNotify } from "../../../notifications/NotificationContext";
import { formatCountdown, formatFecha } from "../../../utils/fechas";
import { zonaCorta } from "../../../utils/zona";
import DashboardModal from "./DashboardModal";
import ReporteModal from "../../../components/Reporte/ReporteModal";
import { conTarea } from "../../../tareas/bus";
import { SimulationLoadingOverlay } from "../../../components/UI/ui";

const KEY_DASHBOARD_VISTO = "morapack.dashboardVisto";

// Estado de carga de la operación -> tarea del panel global (el mapa sigue usable mientras tanto)
const TAREA_CARGA = {
  CARGANDO: { titulo: "Cargando operación", detalle: "Se está reconstruyendo el plan vigente. Puedes seguir usando la aplicación.", estado: "cargando" },
  LISTA: { titulo: "Cargando operación", detalle: "Los vuelos y pedidos ya están en el mapa.", estado: "ok" },
  SIN_DATOS: { titulo: "Cargando operación", detalle: "No hay un plan vigente: usa «Replanificar Operación» para generarlo.", estado: "aviso" },
  ERROR: { titulo: "No se pudo cargar la operación", detalle: "El server no respondió. Recarga la página para reintentar.", estado: "error" },
};

// Genera el reporte (txt + pdf) de la operación como tarea del panel; devuelve el archivo
async function generarReporteOperacion() {
  const idTransaccion = `OP${Date.now()}`;
  await conTarea({ titulo: "Generando reporte de la operación", tituloOk: "Reporte de la operación listo", reintentable: false, tipo: "exportacion" }, async ({ aceptada }) => {
    await prepararSeguimientoDeExportaciones();
    const idExportacion = await iniciarExportacion(idTransaccion, "OPERACION");
    aceptada(); // el server ya empezó: sin timeout ni reintentos, el final llega por WebSocket
    const fin = await esperarExportacion(idExportacion);
    if (fin.estadoFinalizacion === "ERRONEO") throw new Error("El server no pudo generar el reporte.");
    return { mensaje: "Se abrió la vista previa." };
  });
  return { nombre: nombreDeReporte("OPERACION", idTransaccion), ruta: CARPETA_EXPORTACION };
}

const KEY_AVISO_CERRADO = "morapack.avisoSinAtenderCerrado";

// Vista principal del trabajador: la operación en tiempo real (reloj real, mostrado en la zona de la sesión)
export default function Operacion() {
  const notify = useNotify();
  const { ponerTarea } = useTareas();
  // Datos compartidos: entrar y salir de esta pantalla no vuelve a pedir la operación ni los aeropuertos
  const { operacion, estadoCarga, replanificando } = useDatosOperacion();
  const { datos: aeropuertos } = useAeropuertos({ onError: (e) => notify("danger", e.message) });
  const [escenario, setEscenario] = useState(() => crearEscenarioVacio());
  const [enviando, setEnviando] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [reporte, setReporte] = useState(null);
  // Se muestra solo al iniciar sesión (una vez por sesión del navegador)
  const [dashboardAbierto, setDashboardAbierto] = useState(() => sessionStorage.getItem(KEY_DASHBOARD_VISTO) !== "1");
  const programada = useProgramacion();
  // El aviso de "pedidos sin atender" se puede ocultar; vuelve a salir cuando la operación recibe otro plan
  const [avisoCerradoEn, setAvisoCerradoEn] = useState(() => { try { return Number(sessionStorage.getItem(KEY_AVISO_CERRADO)) || null; } catch { return null; } });
  const cerrarAviso = () => {
    setAvisoCerradoEn(escenario.recibidoEn);
    try { sessionStorage.setItem(KEY_AVISO_CERRADO, String(escenario.recibidoEn ?? "")); } catch { /* sin almacenamiento: solo en esta vista */ }
  };
  const ahoraReal = useCallback(() => Date.now(), []);
  const nowMs = useClock(ahoraReal, true, 1000);

  // Catálogo y solución -> escenario del mapa
  useEffect(() => {
    if (aeropuertos.length) setEscenario((prev) => ({ ...prev, airports: { ...aeropuertosDesdeCatalogo(aeropuertos), ...prev.airports } }));
  }, [aeropuertos]);
  useEffect(() => {
    if (operacion?.solucion) setEscenario((prev) => aplicarSolucion(prev, operacion.solucion, operacion.recibidaEn ?? Date.now()));
  }, [operacion]);

  // La carga real (al iniciar sesión o recargar) se muestra en el panel; volver a esta pantalla no levanta otra
  const yaVisto = useRef(!!operacion && estadoCarga !== "CARGANDO");
  useEffect(() => {
    if (yaVisto.current) return;
    ponerTarea("operacion", TAREA_CARGA[estadoCarga] ?? TAREA_CARGA.CARGANDO);
    if (estadoCarga !== "CARGANDO") yaVisto.current = true;
  }, [estadoCarga, ponerTarea]);

  const onReplanificar = async () => {
    setEnviando(true);
    try {
      await replanificarOperacion();
      marcarReplanificando();
    } catch (e) {
      notify(esReplanificacionEnCurso(e) ? "info" : "danger", e.message);
    } finally {
      setTimeout(() => setEnviando(false), 3000);
    }
  };

  // El reporte se genera solo para su modal: al cerrarlo se borra del server
  const onGenerarReporte = async () => {
    if (generando) return;
    setGenerando(true);
    try { setReporte(await generarReporteOperacion()); } catch { /* el error queda en la tarea del panel */ } finally { setGenerando(false); }
  };

  const cerrarReporte = async ({ enviado }) => {
    const archivo = reporte;
    setReporte(null);
    if (!enviado && archivo) await eliminarReporte(archivo).catch(() => {});
  };

  const cerrarDashboard = () => {
    sessionStorage.setItem(KEY_DASHBOARD_VISTO, "1");
    setDashboardAbierto(false);
  };

  const sinPlan = !escenario.recibidoEn;
  const controles = (
    <ControlsDropdown>
      <AccionesControles>
        <button type="button" className="boton boton--fantasma" onClick={() => setDashboardAbierto(true)}>Mostrar Dashboard de Estado</button>
        <button type="button" className="boton boton--fantasma" onClick={onGenerarReporte} disabled={generando || sinPlan}>{generando ? "Generando reporte..." : "Generar Reporte"}</button>
        <button type="button" className="boton boton--primario" onClick={onReplanificar} disabled={enviando || replanificando || estadoCarga === "CARGANDO"}>
          {replanificando ? "Replanificando..." : estadoCarga === "CARGANDO" ? "Cargando..." : enviando ? "Espere..." : "Replanificar Operación"}
        </button>
      </AccionesControles>
      <TablaTiempos filas={[
        [`Hora actual (${zonaCorta()})`, formatFecha(nowMs, true), "cielo"],
        [`Última planificación (${zonaCorta()})`, escenario.recibidoEn ? formatFecha(escenario.recibidoEn, true) : "—"],
        ["Próxima replanificación", programada ? `en ${formatCountdown(Math.max(0, programada - nowMs))}` : "No programada", programada ? null : "tenue"],
      ]} />
    </ControlsDropdown>
  );

  const overlays = (
    <>
      {replanificando && <div className="scenario-banner">Replanificando la operación...</div>}
      {!replanificando && escenario.noAtendidos.length > 0 && avisoCerradoEn !== escenario.recibidoEn && (
        <div className="scenario-banner scenario-banner--warn scenario-banner--cerrable" role="status">
          <span>⚠ {escenario.noAtendidos.length} {escenario.noAtendidos.length === 1 ? "pedido" : "pedidos"} sin atender</span>
          <button type="button" className="scenario-banner__cerrar" aria-label="Ocultar aviso" title="Ocultar hasta el próximo plan" onClick={cerrarAviso}>×</button>
        </div>
      )}
    </>
  );

  return (
    <ScenarioWorkspace escenario={escenario} nowMs={nowMs} controles={controles} overlays={overlays}
      bloqueo={estadoCarga === "CARGANDO" ? <SimulationLoadingOverlay text="Cargando operación..." /> : null}>
      {dashboardAbierto && (
        <DashboardModal escenario={escenario} nowMs={nowMs} onClose={cerrarDashboard}
          alerta={escenario.noAtendidos.length > 0 ? { titulo: "Pedidos sin atender", mensaje: `${escenario.noAtendidos.length} ${escenario.noAtendidos.length === 1 ? "pedido no pudo" : "pedidos no pudieron"} planificarse a tiempo en el último plan.` } : null}
          acciones={<button type="button" className="boton boton--primario" onClick={onGenerarReporte} disabled={generando || sinPlan}>{generando ? "Generando reporte..." : "Generar Reporte"}</button>} />
      )}
      {reporte && (
        <ReporteModal titulo="Reporte de la operación" descripcion={`Estado de la operación al ${formatFecha(Date.now())} (${zonaCorta()}). Al cerrar, el reporte se elimina del server.`}
          archivo={reporte} onCerrar={cerrarReporte} />
      )}
    </ScenarioWorkspace>
  );
}
