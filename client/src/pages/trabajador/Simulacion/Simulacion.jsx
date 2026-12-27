import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServidorBloqueado } from "../../../servidor/estado";
import { BotonServidor } from "../../../servidor/Servidor";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import ScenarioWorkspace from "../../../scenario/ScenarioWorkspace";
import { AccionesControles, ControlsDropdown, TablaTiempos } from "../../../scenario/MapOverlays";
import { aeropuertosDesdeCatalogo, aplicarSolucion, crearEscenarioVacio, limpiarEscenario } from "../../../scenario/buildScenario";
import { useClock } from "../../../scenario/useClock";
import { SimulationLoadingOverlay } from "../../../components/UI/ui";
import DashboardModal from "../Operacion/DashboardModal";
import { conTarea } from "../../../tareas/bus";
import { useAeropuertos } from "../../../api/catalogos";
import { CARPETA_EXPORTACION, detenerSimulacion, iniciarExportacion, iniciarSimulacion, nombreDeReporte, obtenerEstadoSimulacion, olvidarSimulacion } from "../../../api/escenarios";
import { esperarExportacion, prepararSeguimientoDeExportaciones } from "../../../realtime/exportaciones";
import { Confirmacion } from "../../../components/Gestion/Gestion";
import { escuchar } from "../../../auth/eventos";
import { useAuth } from "../../../auth/AuthContext";
import { useTareas } from "../../../tareas/TareasContext";
import ReporteModal from "../../../components/Reporte/ReporteModal";
import { normalizarEstado, suscribir } from "../../../realtime/stompClient";
import { useNotify } from "../../../notifications/NotificationContext";
import { formatDuration, formatFecha, toServerDateTime } from "../../../utils/fechas";
import { zonaCorta } from "../../../utils/zona";
import ConfigurarSimulacionModal from "./ConfigurarSimulacionModal";
import { anotarUltimoVuelo, borrarSimulacion, guardarMeta, guardarSolucion, leerMeta, leerSolucion, limpiarSimulacionesViejas, simulacionActiva } from "./simulacionStorage";

const BASE = "/trabajador/simulacion";

const ESTADO_TEXTO = {
  EXITOSO: "Completada", COLAPSO: "Completada con colapso", FORZADO: "Detenida", ERRONEO: "Error", REINICIO: "Cancelada",
};

/**
 * Simulación de una semana. El id de transacción va en la URL (/trabajador/simulacion/:id), así cada
 * pestaña sigue su propia simulación y un F5 la retoma: el reloj se reconstruye con la meta guardada
 * (inicio simulado + tiempo real transcurrido × multiplicador).
 */
export default function Simulacion() {
  const { idTransaccion } = useParams();
  const navigate = useNavigate();
  const { state: estadoRuta } = useLocation();
  const notify = useNotify();
  const { usuario } = useAuth();
  const { simulacionesAbiertas, maxSimulaciones, descartarSimulacion } = useTareas();

  // Entrar a "Simulación" lleva a la simulación abierta (sigue corriendo en el server aunque se cambie de pestaña)
  useEffect(() => {
    if (idTransaccion || estadoRuta?.nueva) return;
    const activa = simulacionActiva();
    if (activa) navigate(`${BASE}/${activa}`, { replace: true });
  }, [idTransaccion, estadoRuta, navigate]);

  const [escenario, setEscenario] = useState(() => crearEscenarioVacio());
  const [meta, setMeta] = useState(() => leerMeta(idTransaccion));
  const [configAbierta, setConfigAbierta] = useState(false);
  const [iniciando, setIniciando] = useState(false);
  const [errorInicio, setErrorInicio] = useState(null);
  const [reporteAbierto, setReporteAbierto] = useState(false);
  const metaRef = useRef(meta);
  metaRef.current = meta;

  // Se mezcla con lo guardado (el panel global también escribe la meta, p. ej. al detectar un colapso)
  const actualizarMeta = useCallback((cambios) => {
    const id = idTransaccion;
    setMeta((prev) => {
      const base = leerMeta(id) ?? prev;
      return base ? guardarMeta(id, { ...base, ...(typeof cambios === "function" ? cambios(base) : cambios) }) : prev;
    });
  }, [idTransaccion]);
  useEffect(() => escuchar("simulaciones", () => {
    const m = leerMeta(idTransaccion);
    if (m) setMeta((prev) => (JSON.stringify(prev) === JSON.stringify(m) ? prev : m));
  }), [idTransaccion]);

  // ---------------- Reloj simulado ----------------
  const calcularAhora = useCallback(() => {
    if (!meta) return Date.now();
    if (meta.congeladoEn) return meta.congeladoEn;
    if (!meta.realInicioMs) return meta.inicioMs;
    return meta.inicioMs + (Date.now() - meta.realInicioMs) * meta.multiplicador;
  }, [meta]);
  const corriendo = !!meta?.realInicioMs && !meta?.congeladoEn;
  const nowMs = useClock(calcularAhora, corriendo);

  // ---------------- Mapa base ----------------
  // Los aeropuertos salen del mismo catálogo que la operación (ya en memoria), en un escenario propio de esta pantalla.
  // El entorno de la simulación se prepara en el server recién al iniciarla.
  const { datos: catalogo } = useAeropuertos();
  useEffect(() => { limpiarSimulacionesViejas(); }, []);
  useEffect(() => {
    if (catalogo.length) setEscenario((prev) => ({ ...prev, airports: { ...aeropuertosDesdeCatalogo(catalogo), ...(idTransaccion ? prev.airports : {}) } }));
  }, [catalogo, idTransaccion]);

  // Máximo de simulaciones abiertas (en curso o terminadas sin quitar del panel)
  const abrirConfiguracion = useCallback(() => {
    if (simulacionesAbiertas >= maxSimulaciones) {
      notify("warning", "Límite de simulaciones", `Ya tienes ${maxSimulaciones} ${maxSimulaciones === 1 ? "simulación abierta" : "simulaciones abiertas"}.`);
      return false;
    }
    setErrorInicio(null);
    setConfigAbierta(true);
    return true;
  }, [simulacionesAbiertas, maxSimulaciones, notify]);

  // "Nueva simulación" llega aquí con { nueva, configurar }: se abre la configuración directamente
  useEffect(() => {
    if (!idTransaccion && estadoRuta?.configurar) abrirConfiguracion();
  }, [idTransaccion, estadoRuta]); // eslint-disable-line react-hooks/exhaustive-deps

  const nuevaSimulacion = () => {
    if (simulacionesAbiertas >= maxSimulaciones) { abrirConfiguracion(); return; }
    navigate(BASE, { state: { nueva: true, configurar: true } });
  };

  // ---------------- Suscripción a la simulación de la URL ----------------
  useEffect(() => {
    const m = leerMeta(idTransaccion);
    setMeta(m);
    setEscenario((prev) => limpiarEscenario(prev));
    setReporteAbierto(false);
    if (!idTransaccion) return undefined;
    if (!m) {
      notify("warning", "Simulación no encontrada", "No hay datos de esa simulación en este navegador.");
      navigate(BASE, { replace: true });
      return undefined;
    }
    const ahora = () => {
      const mm = metaRef.current;
      if (!mm?.realInicioMs) return mm?.inicioMs ?? Date.now();
      return mm.inicioMs + (Date.now() - mm.realInicioMs) * mm.multiplicador;
    };
    const respaldo = leerSolucion(idTransaccion);
    if (respaldo) setEscenario((prev) => aplicarSolucion(prev, respaldo, ahora(), { acumular: true }));

    const offSol = suscribir(`/topic/simulation-${idTransaccion}`, (payload) => {
      const solucion = payload?.solucion ?? payload;
      if (!solucion) return;
      // El reloj arranca con el primer bloque planificado
      if (!metaRef.current?.realInicioMs) actualizarMeta({ realInicioMs: Date.now() });
      setEscenario((prev) => aplicarSolucion(prev, solucion, ahora(), { acumular: true }));
      guardarSolucion(idTransaccion, solucion);
      anotarUltimoVuelo(idTransaccion, solucion);
    });
    const offEst = suscribir(`/topic/simulation-status-${idTransaccion}`, (status) => {
      const { estadoEjecucion, estadoFinalizacion, mensaje } = normalizarEstado(status);
      if (estadoEjecucion === "INICIADO") {
        const cambios = {};
        if (!metaRef.current?.realInicioMs) cambios.realInicioMs = Date.now();
        // Colapso: la simulación sigue hasta su plazo; el Dashboard se abre solo la primera vez
        if (estadoFinalizacion === "COLAPSO") cambios.colapso = mensaje || metaRef.current?.colapso || true;
        if (Object.keys(cambios).length) actualizarMeta(cambios);
      } else if (estadoEjecucion === "DETENIDO") {
        actualizarMeta({ terminada: estadoFinalizacion ?? "EXITOSO", ...(estadoFinalizacion === "COLAPSO" ? { colapso: mensaje || metaRef.current?.colapso || true } : {}) });
      }
    });
    const offRep = suscribir(`/topic/exportation-${idTransaccion}`, (archivo) => {
      if (archivo?.nombre) {
        actualizarMeta({ reporte: { nombre: archivo.nombre, ruta: archivo.ruta } });
      }
    });
    // Al volver a la pestaña (o tras un F5) se pregunta al server cómo va: pudo avanzar o terminar mientras no se veía
    let vivo = true;
    obtenerEstadoSimulacion(idTransaccion).then((estado) => {
      if (!vivo || !estado) return;
      if (estado.solucion) {
        if (!metaRef.current?.realInicioMs) actualizarMeta({ realInicioMs: Date.now() });
        setEscenario((prev) => aplicarSolucion(prev, estado.solucion, ahora(), { acumular: true }));
        anotarUltimoVuelo(idTransaccion, estado.solucion);
      }
      if (estado.colapso && !metaRef.current?.colapso) actualizarMeta({ colapso: estado.colapso });
      if (estado.enCurso === false && estado.existe !== false && !metaRef.current?.terminada) {
        actualizarMeta({
          terminada: estado.estadoFinalizacion ?? "EXITOSO",
          ...(estado.estadoFinalizacion === "COLAPSO" ? { colapso: estado.mensaje || true } : {}),
          ...(estado.reporte?.nombre ? { reporte: { nombre: estado.reporte.nombre, ruta: estado.reporte.ruta } } : {}),
        });
      } else if (estado.reporte?.nombre && !metaRef.current?.reporte) {
        actualizarMeta({ reporte: { nombre: estado.reporte.nombre, ruta: estado.reporte.ruta } });
      }
    }).catch(() => { /* sin conexión: se sigue con lo guardado */ });

    return () => { vivo = false; offSol(); offEst(); offRep(); };
  }, [idTransaccion, navigate, notify, actualizarMeta]);

  // ---------------- Fin visual: pasó la fecha fin y ya no hay vuelos -> se congela el reloj ----------------
  // Se usa el reloj recién calculado con la meta actual: justo al cambiar de simulación, 'nowMs' todavía puede ser
  // la hora real (y daría por terminada una simulación que sigue corriendo)
  const hayVuelosPendientes = useMemo(() => escenario.flights.some((f) => nowMs < f.endMs), [escenario.flights, nowMs]);
  useEffect(() => {
    if (!meta || meta.congeladoEn || !meta.realInicioMs || meta.terminada === "FORZADO") return;
    const ahoraSim = calcularAhora();
    if (ahoraSim >= meta.finMs && !escenario.flights.some((f) => ahoraSim < f.endMs)) {
      actualizarMeta({ congeladoEn: Math.min(ahoraSim, Math.max(meta.finMs, ahoraSim)) });
    }
  }, [meta, nowMs, hayVuelosPendientes, escenario.flights, calcularAhora, actualizarMeta]);

  // ---------------- Dashboard de Estado ----------------
  //  vivo:    en curso sin colapso. Cerrarlo es "seguir viendo".
  //  colapso: en curso con colapso. Se abre solo la primera vez; cerrarlo (X/afuera) o "Finalizar" pide confirmar.
  //  final:   terminó su plazo. Se abre solo; cerrarlo o "Finalizar" pide confirmar y termina la simulación.
  // Si estaba abierto, sigue abierto al volver a esta simulación (se guarda en su meta).
  const terminadaVisual = !!meta && (!!meta.congeladoEn || ["ERRONEO", "REINICIO"].includes(meta.terminada));
  const enColapso = !!meta?.colapso || meta?.terminada === "COLAPSO";
  const modoDashboard = terminadaVisual ? "final" : enColapso ? "colapso" : "vivo";
  const dashboardAbierto = !!meta?.dashboard && (!!meta?.realInicioMs || !!meta?.terminada);
  useEffect(() => {
    if (!meta || !meta.realInicioMs) return;
    if (terminadaVisual && !meta.finalVisto) actualizarMeta({ finalVisto: true, dashboard: true });
    else if (enColapso && !terminadaVisual && !meta.colapsoVisto) actualizarMeta({ colapsoVisto: true, dashboard: true });
  }, [meta, terminadaVisual, enColapso, actualizarMeta]);
  const abrirDashboard = () => actualizarMeta({ dashboard: true });
  const cerrarDashboardSinFinalizar = () => actualizarMeta({ dashboard: false });
  const [confirmarFin, setConfirmarFin] = useState(false);
  const intentarCerrarDashboard = () => {
    if (modoDashboard === "vivo") cerrarDashboardSinFinalizar();
    else setConfirmarFin(true);
  };

  // ---------------- Acciones ----------------
  const onIniciar = async ({ inicioMs, finMs, multiplicador, salto, parametros }) => {
    setIniciando(true);
    setErrorInicio(null);
    try {
      const id = await iniciarSimulacion({
        fechaHoraInicio: toServerDateTime(inicioMs),
        fechaHoraFin: toServerDateTime(finMs),
        parametros,
        multiplicadorTemporal: multiplicador,
        saltoDeAlgoritmo: salto,
      });
      guardarMeta(id, { inicioMs, finMs, multiplicador, salto, parametros, realInicioMs: null, creadaEn: Date.now(), codUsuario: usuario?.codigo ?? null });
      setConfigAbierta(false);
      navigate(`${BASE}/${id}`);
    } catch (e) {
      setErrorInicio(e.message);
    } finally {
      setIniciando(false);
    }
  };

  // Cancelar mientras el primer bloque no llega (p. ej. el server se quedó planificando): se pide detenerla
  // y se olvida en este navegador, así la pantalla de carga no bloquea nada
  const [cancelando, setCancelando] = useState(false);
  const cancelarInicio = async () => {
    const id = idTransaccion;
    setCancelando(true);
    try { if (id) await detenerSimulacion(id); } catch { /* el server ya no la tenía */ }
    if (id) { borrarSimulacion(id); olvidarSimulacion(id).catch(() => {}); }
    setCancelando(false);
    setMeta(null);
    navigate(BASE, { replace: true, state: { nueva: true } });
  };

  // Finalizar: termina la tarea (se detiene en el server si sigue corriendo y se borra su reporte)
  const finalizar = () => {
    setConfirmarFin(false);
    setConfirmarDetener(false);
    setReporteAbierto(false);
    if (idTransaccion) descartarSimulacion(idTransaccion);
    navigate(BASE, { replace: true, state: { nueva: true } });
  };
  // "Detener Simulación Actual": confirma y la finaliza (sin abrir el Dashboard)
  const [confirmarDetener, setConfirmarDetener] = useState(false);

  // Reporte bajo demanda desde el Dashboard. Terminada y ya generado: se reutiliza (el server tampoco lo regenera).
  const [generando, setGenerando] = useState(false);
  const generarReporte = async () => {
    const id = idTransaccion;
    if (!id || generando) return;
    if (metaRef.current?.reporte && metaRef.current?.terminada) { setReporteAbierto(true); return; }
    setGenerando(true);
    try {
      await conTarea({ titulo: "Generando reporte de la simulación", detalle: "Se está generando el reporte de la simulación.", tituloOk: "Reporte de la simulación generado", detalleOk: "Reporte generado.", tituloError: "No se pudo generar el reporte", fallo: "El reporte de la simulación no se generó", reintentar: generarReporte, tipo: "exportacion" }, async ({ aceptada }) => {
        await prepararSeguimientoDeExportaciones();
        const idExportacion = await iniciarExportacion(id, "SIMULACION");
        aceptada(); // el server ya empezó: sin timeout ni reintentos, el final llega por WebSocket
        const fin = await esperarExportacion(idExportacion);
        if (fin.estadoFinalizacion === "ERRONEO") throw new Error("Ocurrió un error al generar el reporte.");
      });
      actualizarMeta({ reporte: { nombre: nombreDeReporte("SIMULACION", id), ruta: CARPETA_EXPORTACION } });
      setReporteAbierto(true);
    } catch { /* el error queda en la tarea del panel */ } finally { setGenerando(false); }
  };

  // Enviado por correo: el server ya borró los archivos. Si no, se borran al finalizar la simulación.
  const cerrarReporte = ({ enviado }) => {
    setReporteAbierto(false);
    if (enviado) actualizarMeta({ reporte: null });
  };

  // ---------------- UI ----------------
  const sinServidor = useServidorBloqueado();
  const esperandoPrimerBloque = !!meta && !meta.realInicioMs && !meta.terminada;

  const controles = (
    <ControlsDropdown defaultOpen>
      <AccionesControles>
        <BotonServidor type="button" className="boton boton--primario" onClick={meta ? nuevaSimulacion : abrirConfiguracion}>Iniciar Nueva Simulación</BotonServidor>
        {meta && <button type="button" className="boton boton--fantasma" onClick={abrirDashboard} disabled={!meta.realInicioMs && !meta.terminada}>Mostrar Dashboard de Estado</button>}
        {meta && <BotonServidor type="button" className="boton boton--peligro" onClick={() => setConfirmarDetener(true)}>Detener Simulación Actual</BotonServidor>}
      </AccionesControles>
      <TablaTiempos filas={[
        [`Simulación (${zonaCorta()})`, meta ? formatFecha(nowMs, true) : "—", "cielo"],
        ["Transcurrido (simulado)", meta ? formatDuration((nowMs - meta.inicioMs) / 1000) : "—"],
        ["Estado", !meta ? "Sin simulación" : terminadaVisual ? (ESTADO_TEXTO[meta.terminada] ?? "Completada") : meta.realInicioMs ? (enColapso ? "En curso · colapso" : "En curso") : "Iniciando..."],
        [`Hora actual (${zonaCorta()})`, formatFecha(Date.now(), true), "tenue"],
        ["Cronómetro (real)", meta?.realInicioMs ? formatDuration((nowMs - meta.inicioMs) / meta.multiplicador / 1000) : "—"],
      ]} />
    </ControlsDropdown>
  );

  const overlays = (
    <>
      {enColapso && !dashboardAbierto && <div className="system-collapse-alert"><span>⚠️ SISTEMA EN ESTADO DE COLAPSO</span></div>}
      {/* Sin respuesta no significa cancelada: solo se cancela si el server vuelve y dice que ya no la tiene */}
      {sinServidor && meta && !meta.terminada && <div className="scenario-banner scenario-banner--warn" role="status">Sin conexión con el servidor. La simulación no se cancela.</div>}
    </>
  );

  const textoColapso = typeof meta?.colapso === "string" ? meta.colapso : "Hay pedidos que ya no pueden entregarse dentro de su plazo.";
  const alertaColapso = meta?.terminada === "REINICIO" ? { titulo: "Simulación cancelada", mensaje: meta.mensajeColapso }
    : meta?.terminada === "ERRONEO" ? { titulo: "La simulación terminó con error", mensaje: meta?.mensajeColapso || "El server no pudo completar la simulación." }
    : enColapso ? {
      titulo: terminadaVisual ? "La simulación terminó en estado de colapso" : "Sistema en estado de colapso",
      mensaje: `${textoColapso} ${terminadaVisual ? "" : "La simulación sigue hasta el fin de su plazo. "}(${escenario.noAtendidos.length} sin atender en el último bloque)`,
    } : null;
  const subtituloDashboard = !meta ? null
    : modoDashboard === "final"
      ? `Simulación ${(ESTADO_TEXTO[meta.terminada] ?? "completada").toLowerCase()} · ${formatFecha(meta.inicioMs)} → ${formatFecha(meta.finMs)} (${zonaCorta()}).`
      : `Simulación en curso · ${formatFecha(nowMs, true)} (${zonaCorta()}).`;
  const botonReporte = (
    <BotonServidor type="button" className="boton boton--primario" onClick={generarReporte} disabled={generando}>{generando ? "Generando reporte..." : "Generar Reporte"}</BotonServidor>
  );
  const accionesDashboard = (
    <>
      {botonReporte}
      {modoDashboard === "colapso" && <button type="button" className="boton boton--fantasma" onClick={cerrarDashboardSinFinalizar}>Seguir viendo</button>}
      {modoDashboard !== "vivo" && <BotonServidor type="button" className="boton boton--peligro" onClick={() => setConfirmarFin(true)}>Finalizar simulación</BotonServidor>}
    </>
  );

  return (
    <ScenarioWorkspace escenario={escenario} nowMs={nowMs} controles={controles} overlays={overlays} mostrarVuelos={!!meta?.realInicioMs}
      bloqueo={esperandoPrimerBloque ? <SimulationLoadingOverlay text="Preparando entorno de simulación..." onCancelar={sinServidor ? null : cancelarInicio} cancelando={cancelando} /> : null}>

      {configAbierta && (
        <ConfigurarSimulacionModal
          errorDeInicio={errorInicio}
          aeropuertos={catalogo}
          iniciando={iniciando}
          onCancelar={() => setConfigAbierta(false)}
          onIniciar={onIniciar}
        />
      )}

      {dashboardAbierto && meta && (
        <DashboardModal escenario={escenario} nowMs={nowMs} onClose={intentarCerrarDashboard}
          subtitulo={subtituloDashboard} alerta={alertaColapso} acciones={accionesDashboard}
          textoCerrar={modoDashboard === "vivo" ? "Seguir viendo" : null} />
      )}
      {confirmarFin && (
        <Confirmacion titulo="¿Finalizar la simulación?" accion="Finalizar simulación" peligro
          mensaje={modoDashboard === "final"
            ? "Al cerrar el Dashboard de Estado la simulación finalizará: se quita de tus actividades y su reporte se borra del servidor."
            : "La simulación se detendrá en el servidor, se quitará de tus actividades y su reporte se borrará. Si quieres seguir viéndola, elige «Seguir viendo»."}
          onConfirmar={finalizar} onCerrar={() => setConfirmarFin(false)} />
      )}
      {confirmarDetener && (
        <Confirmacion titulo="¿Detener la simulación actual?" accion="Detener simulación" peligro
          mensaje="La simulación se detendrá en el servidor, se quitará de tus actividades y su reporte se borrará. No se puede deshacer."
          onConfirmar={finalizar} onCerrar={() => setConfirmarDetener(false)} />
      )}

      {reporteAbierto && meta?.reporte && (
        <ReporteModal
          titulo="Reporte de la simulación"
          descripcion={`${enColapso ? "Incluye el estado de colapso. " : ""}El reporte se borra del server al finalizar la simulación.`}
          archivo={meta.reporte}
          onCerrar={cerrarReporte}
          onReintentar={generarReporte}
        />
      )}

    </ScenarioWorkspace>
  );
}