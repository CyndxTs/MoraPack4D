import React, { useCallback, useEffect, useRef, useState } from "react";
import { marcarReplanificando, useDatosOperacion } from "../../../operacion/datosOperacion";
import ScenarioWorkspace from "../../../scenario/ScenarioWorkspace";
import { ControlDivider, ControlRow, ControlsDropdown } from "../../../scenario/MapOverlays";
import { aeropuertosDesdeCatalogo, aplicarSolucion, crearEscenarioVacio } from "../../../scenario/buildScenario";
import { useClock } from "../../../scenario/useClock";
import { ButtonAdd, LoadingOverlay } from "../../../components/UI/ui";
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
import runIcon from "../../../assets/icons/run.svg";
import downloadIcon from "../../../assets/icons/download.svg";
import configIcon from "../../../assets/icons/config.svg";

const KEY_DASHBOARD_VISTO = "morapack.dashboardVisto";

// Estado de carga de la operación -> tarea del panel global (el mapa sigue usable mientras tanto)
const TAREA_CARGA = {
  CARGANDO: [{ titulo: "Cargando operación…", detalle: "Se está reconstruyendo el plan vigente. Puedes seguir usando la aplicación.", estado: "cargando" }, null],
  LISTA: [{ titulo: "Operación cargada", detalle: "Los vuelos y pedidos ya están en el mapa.", estado: "ok" }, 1500],
  SIN_DATOS: [{ titulo: "No hay un plan vigente", detalle: "Usa Replanificar para generar la operación.", estado: "aviso" }, 6000],
  ERROR: [{ titulo: "No se pudo cargar la operación", detalle: "El server no respondió. Recarga la página para reintentar.", estado: "error" }, 6000],
};

// Vista principal del trabajador: la operación en tiempo real (reloj real, mostrado en la zona de la sesión)
export default function Operacion() {
  const notify = useNotify();
  const { ponerTarea, quitarTarea } = useTareas();
  // Datos compartidos: entrar y salir de esta pantalla no vuelve a pedir la operación ni los aeropuertos
  const { operacion, estadoCarga, replanificando } = useDatosOperacion();
  const { datos: aeropuertos } = useAeropuertos({ onError: (e) => notify("danger", e.message) });
  const [escenario, setEscenario] = useState(() => crearEscenarioVacio());
  const [enviando, setEnviando] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [reporte, setReporte] = useState(null);
  const [dashboardAbierto, setDashboardAbierto] = useState(() => sessionStorage.getItem(KEY_DASHBOARD_VISTO) !== "1");
  const programada = useProgramacion();
  const ahoraReal = useCallback(() => Date.now(), []);
  const nowMs = useClock(ahoraReal, true, 1000);

  // Catálogo y solución -> escenario del mapa
  useEffect(() => {
    if (aeropuertos.length) setEscenario((prev) => ({ ...prev, airports: { ...aeropuertosDesdeCatalogo(aeropuertos), ...prev.airports } }));
  }, [aeropuertos]);
  useEffect(() => {
    if (operacion?.solucion) setEscenario((prev) => aplicarSolucion(prev, operacion.solucion, operacion.recibidaEn ?? Date.now()));
  }, [operacion]);

  // La carga se muestra en el panel global de tareas (solo mientras se espera la primera solución)
  const yaVisto = useRef(!!operacion);
  useEffect(() => {
    if (yaVisto.current && estadoCarga === "LISTA") return;
    const [datos, quitarEnMs] = TAREA_CARGA[estadoCarga] ?? TAREA_CARGA.CARGANDO;
    ponerTarea("operacion", datos, quitarEnMs);
  }, [estadoCarga, ponerTarea]);
  useEffect(() => () => quitarTarea("operacion"), [quitarTarea]);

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

  // El reporte (txt + pdf) se genera solo para este modal: al cerrarlo se borra del server
  const onDescargarReporte = async () => {
    setDescargando(true);
    try {
      const idTransaccion = `OP${Date.now()}`;
      await prepararSeguimientoDeExportaciones();
      const idExportacion = await iniciarExportacion(idTransaccion, "OPERACION");
      const fin = await esperarExportacion(idExportacion);
      if (fin.estadoFinalizacion === "ERRONEO") throw new Error("El server no pudo generar el reporte.");
      setReporte({ nombre: nombreDeReporte("OPERACION", idTransaccion), ruta: CARPETA_EXPORTACION });
    } catch (e) {
      notify("danger", e.message);
    } finally {
      setDescargando(false);
    }
  };

  const cerrarReporte = async ({ enviado }) => {
    const archivo = reporte;
    setReporte(null);
    if (!enviado && archivo) await eliminarReporte(archivo);
  };

  const cerrarDashboard = () => {
    sessionStorage.setItem(KEY_DASHBOARD_VISTO, "1");
    setDashboardAbierto(false);
  };

  const controles = (
    <ControlsDropdown>
      <div className="control-row control-row-main">
        <span className="control-label">Controles:</span>
        <div className="control-label-buttons">
          <ButtonAdd icon={runIcon} label={replanificando ? "Replanificando..." : estadoCarga === "CARGANDO" ? "Cargando..." : enviando ? "Espere..." : "Replanificar"} onClick={onReplanificar} disabled={enviando || replanificando || estadoCarga === "CARGANDO"} />
          <ButtonAdd icon={configIcon} label="Dashboard" onClick={() => setDashboardAbierto(true)} />
          <ButtonAdd icon={downloadIcon} label={descargando ? "Generando..." : "Reporte"} onClick={onDescargarReporte} disabled={descargando || !escenario.recibidoEn} />
        </div>
      </div>
      <ControlDivider />
      <ControlRow label={`Hora actual (${zonaCorta()}):`} value={formatFecha(nowMs, true)} color="var(--tinta-3)" />
      <ControlRow label="Última planificación:" value={escenario.recibidoEn ? formatFecha(escenario.recibidoEn, true) : "—"} />
      <ControlRow label="Próxima replanificación:" value={programada ? `en ${formatCountdown(programada - nowMs)}` : "no programada"} />
    </ControlsDropdown>
  );

  const overlays = (
    <>
      {replanificando && <div className="scenario-banner">Replanificando la operación...</div>}
      {!replanificando && escenario.noAtendidos.length > 0 && (
        <div className="scenario-banner scenario-banner--warn">⚠ {escenario.noAtendidos.length} {escenario.noAtendidos.length === 1 ? "pedido" : "pedidos"} sin atender</div>
      )}
      {!dashboardAbierto && <button className="dashboard-fab" onClick={() => setDashboardAbierto(true)}>📊 Dashboard</button>}
    </>
  );

  return (
    <ScenarioWorkspace escenario={escenario} nowMs={nowMs} controles={controles} overlays={overlays}>
      {descargando && <LoadingOverlay text="Generando reporte de la operación..." />}
      {dashboardAbierto && <DashboardModal escenario={escenario} nowMs={nowMs} onClose={cerrarDashboard} />}
      {reporte && (
        <ReporteModal titulo="Reporte de la operación" descripcion={`Estado de la operación al ${formatFecha(Date.now())} (${zonaCorta()}). Al cerrar, el reporte se elimina del server.`}
          archivo={reporte} onCerrar={cerrarReporte} />
      )}
    </ScenarioWorkspace>
  );
}
