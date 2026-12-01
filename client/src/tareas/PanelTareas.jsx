import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTareas, ETIQUETA_TIPO } from "./TareasContext";
import { detenerSimulacion, eliminarReporte, olvidarSimulacion } from "../api/escenarios";
import { borrarSimulacion } from "../pages/trabajador/Simulacion/simulacionStorage";
import { formatFecha } from "../utils/fechas";
import "./tareas.scss";

const BASE_SIMULACION = "/trabajador/simulacion";
const fmt = (n) => Number(n || 0).toLocaleString("es-PE");
const RESULTADO_SIM = { EXITOSO: "Finalizada", COLAPSO: "Colapso logístico", FORZADO: "Detenida", ERRONEO: "Error en el server" };

function textoImportacion(t) {
  if (t.estado === "ok") return t.mensaje || "Importación terminada";
  if (t.estado === "error") return t.mensaje || "La importación falló";
  if (t.estado === "desconocido") return "Sin confirmación del server";
  if (/^Leyendo/i.test(t.proceso)) return `Leyendo el archivo · ${fmt(t.completado)} de ${fmt(t.total)} líneas`;
  if (/^Guardando/i.test(t.proceso)) return `${t.proceso}${t.lote > 1 || !["AEROPUERTOS", "EVENTOS"].includes(t.tipo) ? ` · lote ${Math.max(1, t.lote)}` : ""} · ${fmt(t.completado)} de ${fmt(t.total)}`;
  if (/^Cargando recursos/i.test(t.proceso)) return "Preparando la importación";
  return t.proceso || "En cola";
}

// Icono de estado. Terminada: al pasar el mouse (o con foco) el check se vuelve una X para quitarla
function Icono({ estado, onQuitar, etiqueta }) {
  if (estado === "cargando") return <span className="imp-icono imp-icono--girando" aria-hidden="true" />;
  const clase = estado === "ok" ? "ok" : estado === "aviso" ? "aviso" : "error";
  const simbolo = estado === "ok" ? "✓" : "!";
  if (!onQuitar) return <span className={`imp-icono imp-icono--${clase}`} aria-hidden="true">{simbolo}</span>;
  return (
    <button type="button" className={`imp-icono imp-icono--${clase} imp-icono--quitable`} onClick={onQuitar} aria-label={`Quitar ${etiqueta} del panel`} title="Quitar del panel">
      <span className="imp-icono__simbolo" aria-hidden="true">{simbolo}</span>
      <span className="imp-icono__x" aria-hidden="true">✕</span>
    </button>
  );
}

function Barra({ pct, indeterminada = false, etiqueta }) {
  if (indeterminada) return <div className="imp-barra imp-barra--indeterminada" role="progressbar" aria-label={etiqueta}><span /></div>;
  return (
    <div className="imp-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={etiqueta}>
      <span style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}

function ItemImportacion({ t, onQuitar }) {
  const [detalle, setDetalle] = useState(false);
  const pct = Math.round(t.general ?? 0);
  const pctTarea = t.total > 0 ? Math.min(100, Math.round((t.completado / t.total) * 100)) : 0;
  const estado = t.estado === "desconocido" ? "aviso" : t.estado;
  return (
    <li className={`imp-item imp-item--${estado}`}>
      <div className="imp-item__fila">
        <Icono estado={estado} onQuitar={t.estado !== "cargando" ? onQuitar : null} etiqueta={t.nombre} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={t.nombre}>{t.nombre}</span>
          <span className="imp-item__tipo">{ETIQUETA_TIPO[t.tipo] ?? t.tipo ?? "Importación"} · {t.estado === "error" ? "con error" : t.proceso === "En cola" && t.estado === "cargando" ? "en cola" : `${pct}%`}</span>
        </div>
      </div>
      <Barra pct={pct} etiqueta={`Avance de ${t.nombre}`} />
      <button type="button" className="imp-item__ver" aria-expanded={detalle} onClick={() => setDetalle((v) => !v)}>
        {detalle ? "Ocultar detalle" : "Ver detalle"}
      </button>
      {detalle && (
        <div className="imp-item__detalle">
          <span>{textoImportacion(t)}</span>
          {t.estado === "cargando" && t.total > 0 && (
            <div className="imp-barra imp-barra--tarea"><span style={{ transform: `scaleX(${pctTarea / 100})` }} /></div>
          )}
        </div>
      )}
    </li>
  );
}

function ItemSistema({ t, onQuitar }) {
  return (
    <li className={`imp-item imp-item--${t.estado} imp-item--sistema${t.aviso ? " imp-item--aviso-app" : ""}${t.saliendo ? " is-saliendo" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={t.estado} onQuitar={t.estado !== "cargando" ? onQuitar : null} etiqueta={t.titulo} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre">{t.titulo}</span>
          {t.detalle && <span className="imp-item__tipo imp-item__tipo--multilinea">{t.detalle}</span>}
        </div>
      </div>
      {t.estado === "cargando" && <Barra indeterminada etiqueta={t.titulo} />}
    </li>
  );
}

function ItemSimulacion({ t, onAbrir, onQuitar, abierta }) {
  const nombre = `Simulación · ${formatFecha(t.meta.inicioMs)}`;
  const pct = Math.round(t.pct ?? 0);
  const sub = t.fase === "iniciando" ? "Preparando el primer bloque…"
    : t.fase === "curso" ? `En curso · ${pct}% del tiempo simulado`
      : t.fase === "cierre" ? (t.meta.reporte ? "Completada · reporte listo" : "Completada · el server está cerrando la semana…")
        : RESULTADO_SIM[t.resultado] ?? "Terminada";
  const terminada = t.fase === "fin" || t.fase === "cierre";
  return (
    <li className={`imp-item imp-item--${t.estado} imp-item--simulacion${abierta ? " is-abierta" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={t.estado} onQuitar={terminada ? onQuitar : null} etiqueta={nombre} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={nombre}>{nombre}</span>
          <span className="imp-item__tipo">{sub}</span>
        </div>
        {!abierta && <button type="button" className="imp-item__abrir" onClick={onAbrir}>Ver</button>}
        {terminada && (
          <button type="button" className="imp-item__abrir imp-item__abrir--quitar" onClick={onQuitar}
            title={t.fase === "cierre" && !t.meta.reporte ? "Detiene la simulación en el server; su reporte ya no se generará" : "Quitar del panel y borrar su reporte"}>
            Quitar
          </button>
        )}
      </div>
      {t.fase === "iniciando" || (t.fase === "cierre" && !t.meta.reporte)
        ? <Barra indeterminada etiqueta={nombre} />
        : <Barra pct={pct} etiqueta={`Avance de ${nombre}`} />}
    </li>
  );
}

function ModalSalida({ activas, onResolver }) {
  const nImp = activas.importaciones.length;
  const nSim = activas.simulaciones.length;
  const partes = [];
  if (nImp) partes.push(`${nImp} ${nImp === 1 ? "importación" : "importaciones"}`);
  if (nSim) partes.push(`${nSim} ${nSim === 1 ? "simulación" : "simulaciones"}`);
  const cerrarRef = useRef(null);
  useEffect(() => {
    cerrarRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onResolver("cancelar"); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onResolver]);
  return (
    <div className="tareas-salida" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onResolver("cancelar"); }}>
      <div className="tareas-salida__caja" role="dialog" aria-modal="true" aria-labelledby="tareas-salida-titulo">
        <h2 id="tareas-salida-titulo">Tienes {partes.join(" y ")} en curso</h2>
        <p>Si las dejas corriendo, seguirán en el servidor y volverán a aparecer en tu panel cuando inicies sesión de nuevo.</p>
        {nImp > 0 && <p className="tareas-salida__nota">Las importaciones no se pueden detener a mitad (dejarían datos incompletos): siempre terminan en el servidor.</p>}
        <div className="tareas-salida__acciones">
          <button type="button" ref={cerrarRef} className="boton boton--fantasma" onClick={() => onResolver("cancelar")}>Volver</button>
          {nSim > 0 && <button type="button" className="boton boton--peligro" onClick={() => onResolver("detener")}>Detener simulaciones y salir</button>}
          <button type="button" className="boton boton--primario" onClick={() => onResolver("dejar")}>Dejarlas corriendo y salir</button>
        </div>
      </div>
    </div>
  );
}

// Panel flotante abajo a la derecha. Vive dentro del router (RootLayout) para poder navegar a una simulación.
export default function PanelTareas() {
  const { tareas, quitarImportacion, quitarTarea, vaciarTerminadas, salida, tareasActivas, resolverSalida } = useTareas();
  const navigate = useNavigate();
  const location = useLocation();
  const [minimizado, setMinimizado] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const enCurso = tareas.filter((t) => t.estado === "cargando").length;
  const haySimulaciones = tareas.some((t) => t.clase === "simulacion");
  // Un aviso con su propio tiempo (p. ej. "El servidor está desactivado") se queda hasta que se quite solo
  const hayTemporizadas = tareas.some((t) => t.temporizada);
  const cantidad = useRef(tareas.length);

  // Una tarea nueva vuelve a mostrar el panel abierto
  useEffect(() => {
    if (tareas.length > cantidad.current) { setMinimizado(false); setSaliendo(false); }
    cantidad.current = tareas.length;
  }, [tareas.length]);

  // Todo terminó: espera, se minimiza solo y sale. Con simulaciones abiertas el panel se queda (no se van solas).
  useEffect(() => {
    if (tareas.length === 0 || enCurso > 0) return undefined;
    if (haySimulaciones || hayTemporizadas) {
      const t = setTimeout(vaciarTerminadas, 3300);
      return () => clearTimeout(t);
    }
    const t1 = setTimeout(() => setMinimizado(true), 1800);
    const t2 = setTimeout(() => setSaliendo(true), 2900);
    const t3 = setTimeout(() => { vaciarTerminadas(); setSaliendo(false); setMinimizado(false); }, 3300);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [tareas.length, enCurso, haySimulaciones, hayTemporizadas, vaciarTerminadas]);

  const cerrarSimulacion = async (t) => {
    const ruta = `${BASE_SIMULACION}/${t.id}`;
    if (location.pathname === ruta) navigate(BASE_SIMULACION, { replace: true, state: { nueva: true } });
    // Completada pero el server aún la cierra: se detiene (el reporte que faltaba ya no se genera)
    if (!t.meta?.terminada) detenerSimulacion(t.id).catch(() => {});
    borrarSimulacion(t.id);
    olvidarSimulacion(t.id).catch(() => {});
    if (t.meta?.reporte) eliminarReporte(t.meta.reporte).catch(() => {});
  };

  const modal = salida ? <ModalSalida activas={tareasActivas} onResolver={resolverSalida} /> : null;
  if (tareas.length === 0) return modal;

  const conAvance = tareas.filter((t) => t.clase !== "sistema");
  const promedio = conAvance.length
    ? Math.round(conAvance.reduce((s, t) => s + (t.estado === "cargando" ? (t.clase === "simulacion" ? t.pct ?? 0 : t.general ?? 0) : 100), 0) / conAvance.length)
    : null;
  const titulo = enCurso > 0
    ? `${enCurso} ${enCurso === 1 ? "tarea en curso" : "tareas en curso"}`
    : tareas.some((t) => t.estado === "error") ? "Tareas con errores" : haySimulaciones ? "Simulaciones" : "Tareas terminadas";

  return (
    <>
      <section className={`imp-panel${minimizado ? " is-minimizado" : ""}${saliendo || tareas.every((t) => t.saliendo) ? " is-saliendo" : ""}`} aria-live="polite" aria-label="Tareas en segundo plano">
        <header className="imp-panel__cabecera">
          <span className="imp-panel__titulo">{titulo}</span>
          {enCurso > 0 && promedio != null && <span className="imp-panel__pct">{promedio}%</span>}
          <button type="button" className="imp-panel__min" onClick={() => setMinimizado((v) => !v)} aria-label={minimizado ? "Mostrar tareas" : "Minimizar tareas"} aria-expanded={!minimizado}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </header>
        {minimizado && enCurso > 0 && (promedio != null
          ? <div className="imp-barra imp-barra--mini"><span style={{ transform: `scaleX(${promedio / 100})` }} /></div>
          : <div className="imp-barra imp-barra--mini imp-barra--indeterminada"><span /></div>)}
        <div className="imp-panel__cuerpo">
          <ul className="imp-lista">
            {tareas.map((t) => {
              if (t.clase === "importacion") return <ItemImportacion key={`i-${t.id}`} t={t} onQuitar={() => quitarImportacion(t.id)} />;
              if (t.clase === "simulacion") {
                const ruta = `${BASE_SIMULACION}/${t.id}`;
                return <ItemSimulacion key={`s-${t.id}`} t={t} abierta={location.pathname === ruta} onAbrir={() => navigate(ruta)} onQuitar={() => cerrarSimulacion(t)} />;
              }
              return <ItemSistema key={`t-${t.id}`} t={t} onQuitar={() => quitarTarea(t.id)} />;
            })}
          </ul>
        </div>
      </section>
      {modal}
    </>
  );
}
