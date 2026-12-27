import React, { useEffect, useRef, useState } from "react";
import { BotonServidor } from "../servidor/Servidor";
import { useLocation, useNavigate } from "react-router-dom";
import { useTareas, esPersistente } from "./TareasContext";
import { avisarError, INTENTOS_MAX } from "./bus";
import { formatFecha } from "../utils/fechas";
import "./tareas.scss";

const BASE_SIMULACION = "/trabajador/simulacion";
const fmt = (n) => Number(n || 0).toLocaleString("es-PE");
// [estado, detalle] de una simulación terminada
const RESULTADO_SIM = {
  EXITOSO: ["Completada", "Simulación finalizada exitosamente."],
  COLAPSO: ["Completada con colapso", "Simulación completada en colapso logístico."],
  FORZADO: ["Detenida", "La simulación se detuvo antes de terminar."],
  ERRONEO: ["Error", "Ocurrió un error durante la simulación."],
  REINICIO: ["Cancelada", "El servidor se reinició durante la simulación."],
};

// Título de algo que corre: recortado para que siempre se vean los puntos suspensivos
const enCurso = (titulo = "", max = 40) => `${titulo.length + 3 > max ? titulo.slice(0, max - 3).trimEnd() : titulo}...`;

function textoImportacion(t) {
  if (t.estado === "ok") return t.mensaje || "Se importó el archivo completo.";
  if (t.estado === "error") return t.mensaje || "Ocurrió un error al importar el archivo.";
  if (t.estado === "desconocido") return "El servidor no confirmó el resultado.";
  if (/^Leyendo/i.test(t.proceso)) return `Se está leyendo el archivo: ${fmt(t.completado)} de ${fmt(t.total)} líneas.`;
  if (/^Guardando/i.test(t.proceso)) return `Se están guardando los ${COSA[t.tipo] ?? "datos"}: ${fmt(t.completado)} de ${fmt(t.total)}.`;
  if (/^Cargando recursos/i.test(t.proceso)) return "Se está preparando la importación.";
  return "La importación está en cola.";
}
const COSA = { PEDIDOS: "pedidos", PLANES: "planes de vuelo", EVENTOS: "eventos", AEROPUERTOS: "aeropuertos" };

function Icono({ estado }) {
  if (estado === "cargando") return <span className="imp-icono imp-icono--girando" aria-hidden="true" />;
  return <span className={`imp-icono imp-icono--${estado}`} aria-hidden="true">{estado === "ok" ? "✓" : "!"}</span>;
}

const TRAZOS = {
  ver: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></>,
  reintentar: <><path d="M20 11.5a8 8 0 1 0-2.4 6.2" /><path d="M20.5 5.5v6h-6" /></>,
  quitar: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
};
// Botones de cada actividad: ver, reintentar y quitar. Con el servidor caído, reintentar se bloquea salvo donde sirve para volver
function BotonIcono({ icono, etiqueta, titulo, onClick, conServidor = false }) {
  const Boton = conServidor ? BotonServidor : "button";
  return (
    <Boton type="button" className={`imp-item__icono imp-item__icono--${icono}`} onClick={onClick} aria-label={etiqueta} title={titulo}>
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{TRAZOS[icono]}</svg>
    </Boton>
  );
}

// Solo con error: reintentar y quitar. Lo que está corriendo no se cancela desde aquí
function Acciones({ t, nombre, onQuitar, onReintentar }) {
  if (!esPersistente(t)) return null;
  return (
    <>
      {t.estado === "error" && (t.clase === "importacion" || t.reintentar) && (
        <BotonIcono icono="reintentar" etiqueta={`Reintentar: ${nombre}`} titulo="Reintentar" onClick={onReintentar} conServidor={t.id !== "salud" && t.id !== "ws"} />
      )}
      <BotonIcono icono="quitar" etiqueta={`Quitar: ${nombre}`} titulo="Quitar" onClick={onQuitar} />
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

const ESTADO_TEXTO = { ok: "Completada", error: "Error", aviso: "Completada con avisos", desconocido: "Sin confirmación" };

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
  const enCola = !/^(Leyendo|Guardando|Cargando recursos)/i.test(t.proceso ?? "") && pct === 0;
  const sub = t.estado === "cargando" ? (enCola ? "En cola" : `En curso · ${pct}%`) : ESTADO_TEXTO[t.estado];
  const nombre = `'${t.nombre}'`;
  const titulo = t.estado === "cargando" ? enCurso(`Importando ${nombre}`) : t.estado === "ok" ? `${nombre} importado`
    : t.estado === "error" ? `No se pudo importar ${nombre}` : `${nombre} sin confirmar`;
  return (
    <li className={`imp-item imp-item--${estado}${saliendo ? " is-saliendo" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={estado} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={t.nombre}>{titulo}</span>
          <span className="imp-item__tipo">{sub}</span>
        </div>
        <Acciones t={t} nombre={t.nombre} onQuitar={onQuitar} onReintentar={onReintentar} />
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
  const sub = t.estado === "cargando" ? (t.intento > 1 ? `Reintentando · intento ${t.intento} de ${INTENTOS_MAX}` : medible ? `En curso · ${pct}%` : "En curso") : ESTADO_TEXTO[t.estado] ?? "Completada";
  return (
    <li className={`imp-item imp-item--${t.estado} imp-item--sistema${saliendo ? " is-saliendo" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={t.estado} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={t.titulo}>{t.estado === "cargando" ? enCurso(t.titulo, onVer ? 35 : 40) : t.titulo}</span>
          <span className="imp-item__tipo">{sub}</span>
        </div>
        {onVer && <BotonIcono icono="ver" etiqueta={`Ver: ${t.titulo}`} titulo="Ver" onClick={onVer} />}
        <Acciones t={t} nombre={t.titulo} onQuitar={onQuitar} onReintentar={onReintentar} />
      </div>
      {t.estado === "cargando"
        ? (medible ? <Barra pct={pct} etiqueta={t.titulo} /> : <Barra indeterminada etiqueta={t.titulo} />)
        : <Barra pct={100} etiqueta={t.titulo} />}
      <Detalle abierto={detalle} onToggle={() => setDetalle((v) => !v)}>
        <span>{t.detalle || `${t.titulo}.`}</span>
      </Detalle>
    </li>
  );
}

function ItemSimulacion({ t, onVer, onReintentar, onDescartar, abierta }) {
  const [detalle, setDetalle] = useState(false);
  const nombre = `Simulación · ${formatFecha(t.meta.inicioMs)}`;
  const terminada = t.fase === "fin" || t.fase === "cierre";
  const pct = terminada ? 100 : Math.floor(t.pct ?? 0);
  const [fin, detalleFin] = RESULTADO_SIM[t.fase === "cierre" ? "EXITOSO" : t.resultado] ?? RESULTADO_SIM.EXITOSO;
  const sub = t.fase === "iniciando" ? "Preparando..." : t.fase === "curso" ? `${t.colapso ? "En colapso" : "En curso"} · ${pct}%` : fin;
  const texto = t.fase === "iniciando" ? "Se está preparando la simulación." : t.fase === "curso" ? `${pct}% del tiempo simulado recorrido.` : detalleFin;
  return (
    <li className={`imp-item imp-item--${t.estado} imp-item--simulacion${abierta ? " is-abierta" : ""}${t.colapso && t.estado === "cargando" ? " imp-item--colapso" : ""}`}>
      <div className="imp-item__fila">
        <Icono estado={t.estado} />
        <div className="imp-item__textos">
          <span className="imp-item__nombre" title={nombre}>{nombre}</span>
          <span className="imp-item__tipo">{sub}</span>
        </div>
        {!abierta && <BotonIcono icono="ver" etiqueta={`Ver: ${nombre}`} titulo="Ver" onClick={onVer} />}
        {t.estado === "error" && <BotonIcono icono="reintentar" etiqueta={`Reintentar: ${nombre}`} titulo="Reintentar" onClick={onReintentar} conServidor />}
        {terminada && <BotonIcono icono="quitar" etiqueta={`Quitar: ${nombre}`} titulo="Quitar" onClick={onDescartar} conServidor />}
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
        <h2 id="tareas-salida-titulo">Tienes actividades en curso</h2>
        <ul className="tareas-salida__lista">{lista.map((t) => <li key={t}>{t}</li>)}</ul>
        {enServidor && <p>Si las dejas corriendo, siguen en el servidor y vuelven a tu panel cuando inicies sesión de nuevo.</p>}
        <div className="tareas-salida__acciones">
          <button type="button" ref={cerrarRef} className="boton boton--fantasma" onClick={() => onResolver("cancelar")}>Volver</button>
          {nSim > 0 && <BotonServidor type="button" className="boton boton--peligro" onClick={() => onResolver("detener")}>Detener simulaciones y salir</BotonServidor>}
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
  const { tareas, quitar, reintentar, vaciarTerminadas, descartarSimulacion, repetirSimulacion, salida, tareasActivas, resolverSalida } = useTareas();
  const navigate = useNavigate();
  const location = useLocation();
  const [minimizado, setMinimizado] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [itemsSaliendo, setItemsSaliendo] = useState(() => new Set());
  const timers = useRef(new Map());
  const corriendo = tareas.filter((t) => t.estado === "cargando").length;
  const huboTareas = useRef(false);
  const clave = (t) => `${t.clase}:${t.id}`;

  // El panel aparece (o reaparece) con una tarea nueva: abre maximizado. Si ya tenía tareas, conserva su estado.
  // Excepción: la comprobación de cada 5 min (discreta) no lo abre si lo dejaron minimizado, salvo que falle.
  const soloDiscretas = tareas.every((t) => t.discreta);
  const saludFallo = tareas.some((t) => t.id === "salud" && t.estado === "error");
  useEffect(() => { if (saludFallo) setMinimizado(false); }, [saludFallo]);
  useEffect(() => {
    if (tareas.length > 0 && !huboTareas.current) { if (!soloDiscretas) setMinimizado(false); setSaliendo(false); }
    if (tareas.length > 0 && saliendo && corriendo > 0) setSaliendo(false);
    huboTareas.current = tareas.length > 0;
  }, [tareas.length, corriendo, saliendo, soloDiscretas]);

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
    if (!minimizado || tareas.length === 0 || corriendo > 0 || quitables.length === 0) return undefined;
    const sale = tareas.length === quitables.length;
    const t1 = setTimeout(() => { if (sale) setSaliendo(true); }, AUTO_QUITAR_MS);
    const t2 = setTimeout(() => { vaciarTerminadas(); setSaliendo(false); }, AUTO_QUITAR_MS + (sale ? 340 : 0));
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimizado, tareas.length, corriendo, firmaQuitables, vaciarTerminadas]);

  const rutaDe = (t) => `${BASE_SIMULACION}/${t.id}`;
  // "Ver" muestra la simulación tal como está (si tenía su Dashboard abierto, se abre actualizado)
  const verSimulacion = (t) => navigate(rutaDe(t));
  const descartar = (t) => {
    if (location.pathname === rutaDe(t)) navigate(BASE_SIMULACION, { replace: true, state: { nueva: true } });
    descartarSimulacion(t.id);
  };

  // Otra simulación igual en lugar de la que falló (o la configuración, si no se sabe cómo era)
  const repetir = async (t) => {
    try {
      const id = await repetirSimulacion(t.id);
      if (id) navigate(`${BASE_SIMULACION}/${id}`);
      else navigate(BASE_SIMULACION, { state: { nueva: true, configurar: true } });
      descartarSimulacion(t.id);
    } catch (e) { avisarError("No se pudo iniciar la simulación", e, () => repetir(t)); }
  };

  const modal = salida ? <ModalSalida activas={tareasActivas} onResolver={resolverSalida} /> : null;
  if (tareas.length === 0) return modal;

  const pct = Math.round(tareas.reduce((s, t) => s + avanceDe(t), 0) / tareas.length);

  return (
    <>
      <section className={`imp-panel${minimizado ? " is-minimizado" : ""}${saliendo ? " is-saliendo" : ""}`} aria-live="polite" aria-label="Actividades en curso">
        <header className="imp-panel__cabecera">
          <span className="imp-panel__titulo">Actividades en curso...</span>
          <span className="imp-panel__pct">{pct}%</span>
          <button type="button" className="imp-panel__min" onClick={() => setMinimizado((v) => !v)} aria-label={minimizado ? "Mostrar actividades" : "Minimizar actividades"} aria-expanded={!minimizado}>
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
                return <ItemSimulacion key={k} t={t} abierta={location.pathname === rutaDe(t)} onVer={() => verSimulacion(t)} onReintentar={() => repetir(t)} onDescartar={() => descartar(t)} />;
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
