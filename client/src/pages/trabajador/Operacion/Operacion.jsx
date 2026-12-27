import React, { useCallback, useEffect, useState } from "react";
import { BotonServidor } from "../../../servidor/Servidor";
import { replanificar, useDatosOperacion } from "../../../operacion/datosOperacion";
import ScenarioWorkspace from "../../../scenario/ScenarioWorkspace";
import { AccionesControles, ControlsDropdown, TablaTiempos } from "../../../scenario/MapOverlays";
import { aeropuertosDesdeCatalogo, aplicarSolucion, crearEscenarioVacio } from "../../../scenario/buildScenario";
import { useClock } from "../../../scenario/useClock";
import { useAeropuertos } from "../../../api/catalogos";
import {
  CARPETA_EXPORTACION, eliminarReporte, esReplanificacionEnCurso, iniciarExportacion, nombreDeReporte,
} from "../../../api/escenarios";
import { esperarExportacion, prepararSeguimientoDeExportaciones } from "../../../realtime/exportaciones";
import { useProgramacion } from "../../../operacion/useProgramacion";
import { formatCountdown, formatFecha } from "../../../utils/fechas";
import { zonaCorta } from "../../../utils/zona";
import DashboardModal from "./DashboardModal";
import ReporteModal from "../../../components/Reporte/ReporteModal";
import { avisarError, conTarea } from "../../../tareas/bus";
import { SimulationLoadingOverlay } from "../../../components/UI/ui";

const KEY_DASHBOARD_VISTO = "morapack.dashboardVisto";

// Genera el reporte (txt + pdf) de la operación como tarea del panel; devuelve el archivo
async function generarReporteOperacion(reintentar) {
  const idTransaccion = `OP${Date.now()}`;
  await conTarea({ titulo: "Generando reporte de la operación", detalle: "Se está generando el reporte de la operación.", tituloOk: "Reporte de la operación generado", detalleOk: "Reporte generado.", tituloError: "No se pudo generar el reporte", fallo: "El reporte de la operación no se generó", reintentar, tipo: "exportacion" }, async ({ aceptada }) => {
    await prepararSeguimientoDeExportaciones();
    const idExportacion = await iniciarExportacion(idTransaccion, "OPERACION");
    aceptada(); // el server ya empezó: sin timeout ni reintentos, el final llega por WebSocket
    const fin = await esperarExportacion(idExportacion);
    if (fin.estadoFinalizacion === "ERRONEO") throw new Error("Ocurrió un error al generar el reporte.");
  });
  return { nombre: nombreDeReporte("OPERACION", idTransaccion), ruta: CARPETA_EXPORTACION };
}

const KEY_AVISO_CERRADO = "morapack.avisoSinAtenderCerrado";

// Vista principal del trabajador: la operación en tiempo real (reloj real, mostrado en la zona de la sesión)
export default function Operacion() {
  // Datos compartidos: entrar y salir de esta pantalla no vuelve a pedir la operación ni los aeropuertos
  const { operacion, estadoCarga, replanificando } = useDatosOperacion();
  const { datos: aeropuertos } = useAeropuertos();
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

  const onReplanificar = async () => {
    setEnviando(true);
    try {
      await replanificar();
    } catch (e) {
      if (!esReplanificacionEnCurso(e)) avisarError("No se pudo actualizar la operación", e, onReplanificar);
    } finally {
      setTimeout(() => setEnviando(false), 3000);
    }
  };

  // El reporte se genera solo para su modal: al cerrarlo se borra del server
  const onGenerarReporte = async () => {
    if (generando) return;
    setGenerando(true);
    try { setReporte(await generarReporteOperacion(onGenerarReporte)); } catch { /* el error queda en la tarea del panel */ } finally { setGenerando(false); }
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
        <BotonServidor type="button" className="boton boton--fantasma" onClick={onGenerarReporte} disabled={generando || sinPlan}>{generando ? "Generando reporte..." : "Generar Reporte"}</BotonServidor>
        <BotonServidor type="button" className="boton boton--primario" onClick={onReplanificar} disabled={enviando || replanificando || estadoCarga === "CARGANDO"}>
          {replanificando ? "Replanificando..." : estadoCarga === "CARGANDO" ? "Cargando..." : enviando ? "Espere..." : "Replanificar Operación"}
        </BotonServidor>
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
          acciones={<BotonServidor type="button" className="boton boton--primario" onClick={onGenerarReporte} disabled={generando || sinPlan}>{generando ? "Generando reporte..." : "Generar Reporte"}</BotonServidor>} />
      )}
      {reporte && (
        <ReporteModal titulo="Reporte de la operación" descripcion={`Estado de la operación al ${formatFecha(Date.now())} (${zonaCorta()}). Al cerrar, el reporte se elimina del server.`}
          archivo={reporte} onCerrar={cerrarReporte} onReintentar={onGenerarReporte} />
      )}
    </ScenarioWorkspace>
  );
}
