import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTareas, ETIQUETA_TIPO } from "./TareasContext";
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

// Icono de estado. Solo las simulaciones terminadas se descartan: al pasar el mouse el check se vuelve una X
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

const ESTADO_TEXTO = { ok: "Completada", error: "Con error", aviso: "Completada con avisos", desconocido: "Sin confirmación" };

// "Ver detalles": texto breve para tareas sin avance medible; avance (y el del lote actual) para las demás
function Detalle({ abierto, onToggle, children }) {
  return (
    <>
      <button type="button" className="imp-item__ver" aria-expanded={abierto} onClick={onToggle}>
        {abierto ? "Ocultar detalles" : "Ver detalles"}
      </button>
      {abierto && <div className="imp-item__detalle">{children}</div>}
    </>
  );
}

function ItemImportacion({ t, saliendo }) {
  const [detalle, setDetalle] = useState(false);
  const pct = Math.round(t.general ?? 0);
  const pctTarea = t.total > 0 ? Math.min(100, Math.round((t.completado / t.total) * 100)) : 0;
  const estado = t.estado === "desconocido" ? "aviso" : t.estado;
  const sub = t.estado === "cargando" ? (t.proceso === "En cola" ? "En cola" : `${pct}%`) : ESTADO_TEXTO[t.estado];
  return (
    <li className={`imp-item imp-item--${estado}${saliendo ? " is-saliendo" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={estado} etiqueta={t.nombre} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={t.nombre}>{t.nombre}</span>
          <span className="imp-item__tipo">Importando {(ETIQUETA_TIPO[t.tipo] ?? t.tipo ?? "archivo").toLowerCase()} · {sub}</span>
        </div>
      </div>
      <Barra pct={t.estado === "error" ? pct : t.estado === "cargando" ? pct : 100} etiqueta={`Avance de ${t.nombre}`} />
      <Detalle abierto={detalle} onToggle={() => setDetalle((v) => !v)}>
        <span>{textoImportacion(t)}</span>
        {t.estado === "cargando" && t.total > 0 && (
          <>
            <span className="imp-item__lote">{/^Guardando/i.test(t.proceso) ? `Lote ${Math.max(1, t.lote)}` : "Etapa actual"} · {pctTarea}%</span>
            <div className="imp-barra imp-barra--tarea"><span style={{ transform: `scaleX(${pctTarea / 100})` }} /></div>
          </>
        )}
      </Detalle>
    </li>
  );
}

function ItemSistema({ t, saliendo }) {
  const [detalle, setDetalle] = useState(false);
  const medible = typeof t.pct === "number";
  const pct = Math.round(t.pct ?? 0);
  const sub = t.estado === "cargando" ? (medible ? `${pct}%` : "En curso") : ESTADO_TEXTO[t.estado] ?? "Completada";
  return (
    <li className={`imp-item imp-item--${t.estado} imp-item--sistema${saliendo ? " is-saliendo" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={t.estado} etiqueta={t.titulo} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={t.titulo}>{t.titulo}</span>
          <span className="imp-item__tipo">{sub}</span>
        </div>
      </div>
      {t.estado === "cargando"
        ? (medible ? <Barra pct={pct} etiqueta={t.titulo} /> : <Barra indeterminada etiqueta={t.titulo} />)
        : <Barra pct={100} etiqueta={t.titulo} />}
      <Detalle abierto={detalle} onToggle={() => setDetalle((v) => !v)}>
        <span>{t.detalle || (t.aviso ? t.titulo : t.estado === "cargando" ? "Se está procesando en segundo plano." : "La tarea terminó.")}</span>
        {t.sub && (
          <>
            <span className="imp-item__lote">{t.sub.texto} · {Math.round(t.sub.pct ?? 0)}%</span>
            <div className="imp-barra imp-barra--tarea"><span style={{ transform: `scaleX(${(t.sub.pct ?? 0) / 100})` }} /></div>
          </>
        )}
      </Detalle>
    </li>
  );
}

function ItemSimulacion({ t, onVer, onDescartar, abierta }) {
  const [detalle, setDetalle] = useState(false);
  const nombre = `Simulación · ${formatFecha(t.meta.inicioMs)}`;
  const terminada = t.fase === "fin" || t.fase === "cierre";
  const pct = terminada ? 100 : Math.round(t.pct ?? 0);
  const sub = t.fase === "iniciando" ? "Preparando…" : t.fase === "curso" ? `${pct}%` : RESULTADO_SIM[t.resultado] ?? "Completada";
  const texto = t.fase === "iniciando" ? "Preparando el primer bloque de la simulación."
    : t.fase === "curso" ? `${pct}% del tiempo simulado recorrido.`
      : t.fase === "cierre" ? (t.meta.reporte ? "Completada. El reporte final está listo en su Dashboard de Estado." : "Completada. El server está cerrando la semana y generando el reporte.")
        : `${RESULTADO_SIM[t.resultado] ?? "Terminada"}.${t.meta.mensajeColapso ? ` ${t.meta.mensajeColapso}` : ""} Ábrela con «Ver» para revisar su Dashboard de Estado.`;
  return (
    <li className={`imp-item imp-item--${t.estado} imp-item--simulacion${abierta ? " is-abierta" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={t.estado} onQuitar={terminada ? onDescartar : null} etiqueta={nombre} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={nombre}>{nombre}</span>
          <span className="imp-item__tipo">{sub}</span>
        </div>
        {(terminada || !abierta) && <button type="button" className="imp-item__abrir" onClick={onVer}>Ver</button>}
      </div>
      {t.fase === "iniciando" || (t.fase === "cierre" && !t.meta.reporte)
        ? <Barra indeterminada etiqueta={nombre} />
        : <Barra pct={pct} etiqueta={`Avance de ${nombre}`} />}
      <Detalle abierto={detalle} onToggle={() => setDetalle((v) => !v)}><span>{texto}</span></Detalle>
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

// Cuánto se ve una tarea terminada (panel maximizado) antes de irse sola; los errores un poco más para leerlos
const VISIBLE_OK_MS = 1400;
const VISIBLE_ERROR_MS = 3500;
const SALIDA_ITEM_MS = 320;
const avanceDe = (t) => {
  if (t.estado !== "cargando") return 100;
  if (t.clase === "simulacion") return t.pct ?? 0;
  if (t.clase === "importacion") return t.general ?? 0;
  return t.pct ?? 0;
};

// Panel flotante abajo a la derecha (estilo Drive). Vive dentro del router (RootLayout) para poder navegar a una simulación.
export default function PanelTareas() {
  const { tareas, quitar, vaciarTerminadas, descartarSimulacion, salida, tareasActivas, resolverSalida } = useTareas();
  const navigate = useNavigate();
  const location = useLocation();
  const [minimizado, setMinimizado] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [itemsSaliendo, setItemsSaliendo] = useState(() => new Set());
  const timers = useRef(new Map());
  const enCurso = tareas.filter((t) => t.estado === "cargando").length;
  const haySimulaciones = tareas.some((t) => t.clase === "simulacion");
  const huboTareas = useRef(false);
  const clave = (t) => `${t.clase}:${t.id}`;

  // El panel aparece (o reaparece) con una tarea nueva: abre maximizado. Si ya tenía tareas, conserva su estado.
  useEffect(() => {
    if (tareas.length > 0 && !huboTareas.current) { setMinimizado(false); setSaliendo(false); }
    if (tareas.length > 0 && saliendo && enCurso > 0) setSaliendo(false);
    huboTareas.current = tareas.length > 0;
  }, [tareas.length, enCurso, saliendo]);

  // Maximizado y con otras tareas aún en el panel: cada terminada se va sola al toque (con animación)
  const terminadas = tareas.filter((t) => t.clase !== "simulacion" && t.estado !== "cargando");
  const firmaTerminadas = terminadas.map((t) => `${clave(t)}|${t.estado}`).join(",");
  useEffect(() => {
    const individual = !minimizado && (enCurso > 0 || haySimulaciones);
    const vivas = new Set(terminadas.map(clave));
    timers.current.forEach((t, k) => { if (!vivas.has(k) || !individual) { clearTimeout(t); timers.current.delete(k); } });
    if (!individual) return;
    terminadas.forEach((t) => {
      const k = clave(t);
      if (timers.current.has(k)) return;
      const espera = t.estado === "ok" ? VISIBLE_OK_MS : VISIBLE_ERROR_MS;
      timers.current.set(k, setTimeout(() => {
        setItemsSaliendo((prev) => new Set(prev).add(k));
        timers.current.set(k, setTimeout(() => {
          timers.current.delete(k);
          quitar(t);
          setItemsSaliendo((prev) => { const sig = new Set(prev); sig.delete(k); return sig; });
        }, SALIDA_ITEM_MS));
      }, espera));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaTerminadas, minimizado, enCurso, haySimulaciones, quitar]);
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  // Todo terminó. Maximizado: se cierra rápido y sale. Minimizado: sale. Con simulaciones el panel se queda.
  const hayError = terminadas.some((t) => t.estado !== "ok");
  useEffect(() => {
    if (tareas.length === 0 || enCurso > 0 || !terminadas.length) return undefined;
    if (haySimulaciones) {
      if (!minimizado) return undefined; // maximizado: las quita la regla individual
      const t = setTimeout(vaciarTerminadas, 900);
      return () => clearTimeout(t);
    }
    const espera = minimizado ? 700 : (hayError ? VISIBLE_ERROR_MS : VISIBLE_OK_MS);
    const t1 = setTimeout(() => setMinimizado(true), espera);
    const t2 = setTimeout(() => setSaliendo(true), espera + (minimizado ? 0 : 300));
    const t3 = setTimeout(() => { vaciarTerminadas(); setSaliendo(false); }, espera + (minimizado ? 0 : 300) + 340);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tareas.length, enCurso, haySimulaciones, hayError, firmaTerminadas, vaciarTerminadas]);

  const rutaDe = (t) => `${BASE_SIMULACION}/${t.id}`;
  const verSimulacion = (t) => {
    const terminada = t.fase === "fin" || t.fase === "cierre";
    // Terminada: abre su Dashboard de Estado final (la tarea acaba al cerrarlo)
    navigate(rutaDe(t), terminada ? { state: { dashboard: Date.now() } } : undefined);
  };
  const descartar = (t) => {
    if (location.pathname === rutaDe(t)) navigate(BASE_SIMULACION, { replace: true, state: { nueva: true } });
    descartarSimulacion(t.id);
  };

  const modal = salida ? <ModalSalida activas={tareasActivas} onResolver={resolverSalida} /> : null;
  if (tareas.length === 0) return modal;

  const pct = Math.round(tareas.reduce((s, t) => s + avanceDe(t), 0) / tareas.length);

  return (
    <>
      <section className={`imp-panel${minimizado ? " is-minimizado" : ""}${saliendo ? " is-saliendo" : ""}`} aria-live="polite" aria-label="Tareas en curso">
        <header className="imp-panel__cabecera">
          <span className="imp-panel__titulo">Tareas en curso</span>
          <span className="imp-panel__pct">{pct}%</span>
          <button type="button" className="imp-panel__min" onClick={() => setMinimizado((v) => !v)} aria-label={minimizado ? "Mostrar tareas" : "Minimizar tareas"} aria-expanded={!minimizado}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </header>
        {minimizado && <div className="imp-barra imp-barra--mini"><span style={{ transform: `scaleX(${pct / 100})` }} /></div>}
        <div className="imp-panel__cuerpo">
          <ul className="imp-lista">
            {tareas.map((t) => {
              const k = clave(t);
              if (t.clase === "importacion") return <ItemImportacion key={k} t={t} saliendo={itemsSaliendo.has(k)} />;
              if (t.clase === "simulacion") {
                return <ItemSimulacion key={k} t={t} abierta={location.pathname === rutaDe(t)} onVer={() => verSimulacion(t)} onDescartar={() => descartar(t)} />;
              }
              return <ItemSistema key={k} t={t} saliendo={itemsSaliendo.has(k)} />;
            })}
          </ul>
        </div>
      </section>
      {modal}
    </>
  );
}
