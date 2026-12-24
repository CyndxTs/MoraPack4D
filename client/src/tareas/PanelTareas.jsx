import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTareas, ETIQUETA_TIPO, esPersistente } from "./TareasContext";
import { INTENTOS_MAX } from "./bus";
import { formatFecha } from "../utils/fechas";
import "./tareas.scss";

const BASE_SIMULACION = "/trabajador/simulacion";
const fmt = (n) => Number(n || 0).toLocaleString("es-PE");
const RESULTADO_SIM = { EXITOSO: "Completada", COLAPSO: "Completada con colapso", FORZADO: "Detenida", ERRONEO: "Error en el server", REINICIO: "Cancelada por reinicio" };

function textoImportacion(t) {
  if (t.estado === "ok") return t.mensaje || "Importación terminada";
  if (t.estado === "error") return t.mensaje || "La importación falló";
  if (t.estado === "desconocido") return "Sin confirmación del server";
  if (/^Leyendo/i.test(t.proceso)) return `Leyendo el archivo · ${fmt(t.completado)} de ${fmt(t.total)} líneas`;
  if (/^Guardando/i.test(t.proceso)) return `${t.proceso} · ${fmt(t.completado)} de ${fmt(t.total)}`;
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

// Reintentar (solo con error) y X: cancela la tarea en curso o la quita si ya falló
function Acciones({ t, onQuitar, onReintentar }) {
  const reintentable = t.estado === "error" && (!!t.reintentar || !!t.reintentable);
  const quitable = esPersistente(t) || (t.estado === "cargando" && !!t.cancelar);
  if (!reintentable && !quitable) return null;
  return (
    <>
      {reintentable && <button type="button" className="imp-item__abrir" onClick={onReintentar}>Reintentar</button>}
      {quitable && (
        <button type="button" className="imp-item__abrir imp-item__abrir--quitar" onClick={onQuitar} aria-label={`${t.textoCancelar ?? "Cancelar"}: ${t.nombre ?? t.titulo}`} title={t.estado === "cargando" ? t.textoCancelar ?? "Cancelar tarea" : "Quitar del panel"}>✕</button>
      )}
    </>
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

function ItemImportacion({ t, saliendo, onQuitar, onReintentar }) {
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
        <Acciones t={t} onQuitar={onQuitar} onReintentar={onReintentar} />
      </div>
      <Barra pct={t.estado === "error" ? pct : t.estado === "cargando" ? pct : 100} etiqueta={`Avance de ${t.nombre}`} />
      <Detalle abierto={detalle} onToggle={() => setDetalle((v) => !v)}>
        <span>{textoImportacion(t)}</span>
        {t.estado === "cargando" && t.total > 0 && (
          <>
            <span className="imp-item__lote">{/^Guardando/i.test(t.proceso) ? `Lote ${Math.max(1, t.lote)}${t.lotes > 1 ? ` de ${t.lotes}` : ""}` : "Lectura del archivo"} · {pctTarea}%</span>
            <div className="imp-barra imp-barra--tarea"><span style={{ transform: `scaleX(${pctTarea / 100})` }} /></div>
          </>
        )}
      </Detalle>
    </li>
  );
}

// t.ver: ruta donde se sigue la tarea (p. ej. la simulación de entregas del cliente)
function ItemSistema({ t, saliendo, onQuitar, onReintentar, onVer }) {
  const [detalle, setDetalle] = useState(false);
  const medible = typeof t.pct === "number";
  const pct = Math.floor(t.pct ?? 0);
  const sub = t.subtitulo && t.estado === "cargando" ? t.subtitulo : t.estado === "cargando" ? (t.intento > 1 ? `Reintentando · intento ${t.intento} de ${INTENTOS_MAX}` : medible ? `${pct}%` : "En curso") : ESTADO_TEXTO[t.estado] ?? "Completada";
  return (
    <li className={`imp-item imp-item--${t.estado} imp-item--sistema${saliendo ? " is-saliendo" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={t.estado} etiqueta={t.titulo} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={t.titulo}>{t.titulo}</span>
          <span className="imp-item__tipo">{sub}</span>
        </div>
        {onVer && <button type="button" className="imp-item__abrir" onClick={onVer}>Ver</button>}
        <Acciones t={t} onQuitar={onQuitar} onReintentar={onReintentar} />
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
  const pct = terminada ? 100 : Math.floor(t.pct ?? 0);
  const sub = t.fase === "iniciando" ? "Preparando…"
    : t.fase === "curso" ? (t.colapso ? `En colapso · ${pct}%` : `${pct}%`)
      : t.fase === "cierre" ? "Completada" : RESULTADO_SIM[t.resultado] ?? "Completada";
  const texto = t.fase === "iniciando" ? "Preparando el primer bloque de la simulación."
    : t.fase === "curso" ? `${pct}% del tiempo simulado recorrido.${t.colapso ? " Se detectó un colapso logístico: la simulación sigue hasta su plazo." : ""}${t.meta.terminada ? " El servidor ya calculó toda la semana; falta que termine de verse en el mapa." : ""}`
      : t.fase === "cierre" ? "Completada. El server está cerrando la semana."
        : `${RESULTADO_SIM[t.resultado] ?? "Terminada"}. Ábrela con «Ver» para revisar su Dashboard de Estado.`;
  return (
    <li className={`imp-item imp-item--${t.estado} imp-item--simulacion${abierta ? " is-abierta" : ""}${t.colapso && t.estado === "cargando" ? " imp-item--colapso" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={t.estado} onQuitar={terminada ? onDescartar : null} etiqueta={nombre} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={nombre}>{nombre}</span>
          <span className="imp-item__tipo">{sub}</span>
        </div>
        {(terminada || !abierta) && <button type="button" className="imp-item__abrir" onClick={onVer}>Ver</button>}
      </div>
      {t.fase === "iniciando"
        ? <Barra indeterminada etiqueta={nombre} />
        : <Barra pct={pct} etiqueta={`Avance de ${nombre}`} />}
      <Detalle abierto={detalle} onToggle={() => setDetalle((v) => !v)}><span>{texto}</span></Detalle>
    </li>
  );
}

function ModalSalida({ activas, onResolver }) {
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const nSim = activas.simulaciones.length;
  const lista = [
    activas.simulaciones.length && plural(activas.simulaciones.length, "simulación", "simulaciones"),
    activas.importaciones.length && plural(activas.importaciones.length, "importación", "importaciones"),
    activas.exportaciones.length && plural(activas.exportaciones.length, "reporte generándose", "reportes generándose"),
    activas.entregas.length && "La simulación de tus entregas (se detiene al salir)",
  ].filter(Boolean);
  const enServidor = activas.simulaciones.length + activas.importaciones.length + activas.exportaciones.length > 0;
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
        <h2 id="tareas-salida-titulo">Tienes tareas en curso</h2>
        <ul className="tareas-salida__lista">{lista.map((t) => <li key={t}>{t}</li>)}</ul>
        {enServidor && <p>Si las dejas corriendo, siguen en el servidor y vuelven a tu panel cuando inicies sesión de nuevo.</p>}
        <div className="tareas-salida__acciones">
          <button type="button" ref={cerrarRef} className="boton boton--fantasma" onClick={() => onResolver("cancelar")}>Volver</button>
          {nSim > 0 && <button type="button" className="boton boton--peligro" onClick={() => onResolver("detener")}>Detener simulaciones y salir</button>}
          <button type="button" className="boton boton--primario" onClick={() => onResolver("dejar")}>{enServidor ? "Dejarlas corriendo y salir" : "Salir"}</button>
        </div>
      </div>
    </div>
  );
}

// Una tarea exitosa se ve 3 s antes de irse sola. Las que tienen error no se van: solo con la X o "Reintentar".
const AUTO_QUITAR_MS = 3000;
const SALIDA_ITEM_MS = 320;
const avanceDe = (t) => {
  if (t.estado !== "cargando") return 100;
  if (t.clase === "simulacion") return t.pct ?? 0;
  if (t.clase === "importacion") return t.general ?? 0;
  return t.pct ?? 0;
};

// Panel flotante abajo a la derecha (estilo Drive). Vive dentro del router (RootLayout) para poder navegar a una simulación.
export default function PanelTareas() {
  const { tareas, quitar, reintentar, vaciarTerminadas, descartarSimulacion, salida, tareasActivas, resolverSalida } = useTareas();
  const navigate = useNavigate();
  const location = useLocation();
  const [minimizado, setMinimizado] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [itemsSaliendo, setItemsSaliendo] = useState(() => new Set());
  const timers = useRef(new Map());
  const enCurso = tareas.filter((t) => t.estado === "cargando").length;
  const huboTareas = useRef(false);
  const clave = (t) => `${t.clase}:${t.id}`;

  // El panel aparece (o reaparece) con una tarea nueva: abre maximizado. Si ya tenía tareas, conserva su estado.
  useEffect(() => {
    if (tareas.length > 0 && !huboTareas.current) { setMinimizado(false); setSaliendo(false); }
    if (tareas.length > 0 && saliendo && enCurso > 0) setSaliendo(false);
    huboTareas.current = tareas.length > 0;
  }, [tareas.length, enCurso, saliendo]);

  // Exitosas (las simulaciones y las que tienen error no se quitan solas)
  const quitables = tareas.filter((t) => t.clase !== "simulacion" && t.estado !== "cargando" && !esPersistente(t));
  const firmaQuitables = quitables.map((t) => `${clave(t)}|${t.estado}`).join(",");

  // Panel maximizado: cada tarea exitosa se va sola a los 3 s (con animación), haya otras corriendo o no
  useEffect(() => {
    const vivas = new Set(quitables.map(clave));
    timers.current.forEach((t, k) => { if (!vivas.has(k) || minimizado) { clearTimeout(t); timers.current.delete(k); } });
    if (minimizado) return;
    quitables.forEach((t) => {
      const k = clave(t);
      if (timers.current.has(k)) return;
      timers.current.set(k, setTimeout(() => {
        setItemsSaliendo((prev) => new Set(prev).add(k));
        timers.current.set(k, setTimeout(() => {
          timers.current.delete(k);
          quitar(t);
          setItemsSaliendo((prev) => { const sig = new Set(prev); sig.delete(k); return sig; });
        }, SALIDA_ITEM_MS));
      }, AUTO_QUITAR_MS));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaQuitables, minimizado, quitar]);
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  // Panel minimizado y todas las tareas terminadas: empieza la cuenta de 3 s y se van solo las exitosas.
  // Si no queda nada más que mostrar, el panel sale con animación.
  useEffect(() => {
    if (!minimizado || tareas.length === 0 || enCurso > 0 || quitables.length === 0) return undefined;
    const sale = tareas.length === quitables.length;
    const t1 = setTimeout(() => { if (sale) setSaliendo(true); }, AUTO_QUITAR_MS);
    const t2 = setTimeout(() => { vaciarTerminadas(); setSaliendo(false); }, AUTO_QUITAR_MS + (sale ? 340 : 0));
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimizado, tareas.length, enCurso, firmaQuitables, vaciarTerminadas]);

  const rutaDe = (t) => `${BASE_SIMULACION}/${t.id}`;
  // "Ver" muestra la simulación tal como está (si tenía su Dashboard abierto, se abre actualizado)
  const verSimulacion = (t) => navigate(rutaDe(t));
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
              if (t.clase === "importacion") return <ItemImportacion key={k} t={t} saliendo={itemsSaliendo.has(k)} onQuitar={() => quitar(t)} onReintentar={() => reintentar(t)} />;
              if (t.clase === "simulacion") {
                return <ItemSimulacion key={k} t={t} abierta={location.pathname === rutaDe(t)} onVer={() => verSimulacion(t)} onDescartar={() => descartar(t)} />;
              }
              return <ItemSistema key={k} t={t} onVer={t.ver && location.pathname !== t.ver ? () => navigate(t.ver) : null} saliendo={itemsSaliendo.has(k)} onQuitar={() => quitar(t)} onReintentar={() => reintentar(t)} />;
            })}
          </ul>
        </div>
      </section>
      {modal}
    </>
  );
}
