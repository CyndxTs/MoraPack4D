import React, { useEffect, useId, useRef, useState } from "react";
import { AvisoServidor, BotonServidor } from "../../servidor/Servidor";
import "./gestion.scss";

/**
 * Piezas comunes de las pantallas de gestión (tablas): cabecera, barra de búsqueda y filtros plegables,
 * selector segmentado, modal con pie de acciones, zona para soltar archivos y confirmación.
 */

// El botón de recargar va en la barra de búsqueda (BarraFiltros), siempre a la izquierda
export function PaginaGestion({ titulo, descripcion, acciones, pestanas, children }) {
  return (
    <div className="gestion-scroll"><div className="gestion">
      <header className="gestion__cabecera">
        <div className="gestion__titulos">
          {pestanas}
          <h1>{titulo}</h1>
          {descripcion && <p>{descripcion}</p>}
        </div>
        {acciones && <div className="gestion__acciones">{acciones}</div>}
      </header>
      {children}
    </div></div>
  );
}

const IconoBuscar = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);
const IconoFiltro = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3 5h14M6 10h8M8.5 15h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);
export const IconoRecargar = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M16 10a6 6 0 1 1-1.76-4.24M16 4v3.5h-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

// Botón redondo para recargar una tabla o vista. Mientras carga se deshabilita: varios clics seguidos son una sola petición.
export function BotonRecargar({ onClick, cargando = false, etiqueta = "Recargar", className = "" }) {
  return (
    <button type="button" className={`boton-recargar${cargando ? " is-cargando" : ""} ${className}`.trim()} onClick={onClick} disabled={cargando}
      aria-label={etiqueta} title={etiqueta}>
      <IconoRecargar />
    </button>
  );
}

export const IconoMas = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
);

/**
 * Barra de búsqueda + botón "Filtros" (panel plegado por defecto) + chips de filtros activos.
 * 'activos': [{ clave, texto }] ; onQuitar(clave)
 */
// onRecargar/recargando: botón de recargar a la izquierda de la búsqueda (bloqueado mientras recarga).
// onBuscar: Enter en la búsqueda (si no, aplica los filtros). onLimpiarBusqueda: X dentro de la búsqueda.
// extra: controles junto a la búsqueda (p. ej. el interruptor "Solo sedes").
export function BarraFiltros({ busqueda, onBusqueda, onBuscar, onLimpiarBusqueda, placeholder = "Buscar...", abierto, onAlternar, activos = [], onQuitar, onLimpiar, onAplicar, children, resumen, onRecargar, recargando = false, extra }) {
  return (
    <div className="filtros">
      <div className="filtros__fila">
        {onRecargar && <BotonRecargar onClick={onRecargar} cargando={recargando} />}
        {onBusqueda && (
          <label className="filtros__busqueda">
            <IconoBuscar />
            <input
              type="text"
              value={busqueda}
              placeholder={placeholder}
              onChange={(e) => onBusqueda(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") (onBuscar ?? onAplicar)?.(); if (e.key === "Escape" && busqueda) { e.stopPropagation(); (onLimpiarBusqueda ?? (() => onBusqueda("")))(); } }}
            />
            {busqueda && (
              <button type="button" className="filtros__x" aria-label="Limpiar búsqueda" onClick={() => (onLimpiarBusqueda ?? (() => onBusqueda("")))()}>×</button>
            )}
          </label>
        )}
        {extra}
        {children && (
          <button type="button" className={`filtros__boton${abierto ? " is-abierto" : ""}`} aria-expanded={abierto} onClick={onAlternar}>
            <IconoFiltro /> Filtros{activos.length > 0 && <span className="filtros__cuenta">{activos.length}</span>}
          </button>
        )}
        {activos.length > 0 && (
          <div className="filtros__chips">
            {activos.map((a) => (
              <span key={a.clave} className="chip">
                {a.texto}
                <button type="button" aria-label={`Quitar filtro ${a.texto}`} onClick={() => onQuitar(a.clave)}>×</button>
              </span>
            ))}
            <button type="button" className="filtros__limpiar" onClick={onLimpiar}>Limpiar</button>
          </div>
        )}
        {resumen && <span className="filtros__resumen">{resumen}</span>}
      </div>
      {children && abierto && (
        <div className="filtros__panel">
          <div className="filtros__campos">{children}</div>
          <div className="filtros__pie">
            <button type="button" className="boton boton--fantasma" onClick={onLimpiar}>Limpiar</button>
            <button type="button" className="boton boton--primario" onClick={onAplicar}>Aplicar filtros</button>
          </div>
        </div>
      )}
    </div>
  );
}

// req: obligatorio (asterisco rojo) · opc: opcional (etiqueta tenue)
export function Campo({ label, hint, children, ancho, req, opc }) {
  const id = useId();
  return (
    <div className={`campo${ancho ? ` campo--${ancho}` : ""}`}>
      <label htmlFor={id}>{label}{req && <span className="campo__req" aria-hidden="true"> *</span>}{opc && <span className="campo__opc"> opcional</span>}</label>
      {React.isValidElement(children) && !children.props.id ? React.cloneElement(children, { id }) : children}
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Segmentado({ opciones, value, onChange, nombre, completo = false, disabled = false }) {
  return (
    <div className={`segmentado${completo ? " segmentado--completo" : ""}`} role="radiogroup" aria-label={nombre} aria-disabled={disabled || undefined}>
      {opciones.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} disabled={disabled || o.disabled} title={o.title} className={value === o.value ? "is-activo" : ""} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// 'capa': aviso que tapa el modal sin cerrarlo (p. ej. límite de importaciones). Se quita sola cuando deja de aplicar.
export function Modal({ titulo, descripcion, onCerrar, children, pie, ancho = "normal", bloqueado = false, capa = null }) {
  const panel = useRef(null);
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  const bloqueadoRef = useRef(bloqueado);
  bloqueadoRef.current = bloqueado;
  // El foco inicial se pone una sola vez al abrir (antes se repetía en cada render y le quitaba el foco
  // a lo que se estaba escribiendo, p. ej. el correo del reporte)
  useEffect(() => {
    panel.current?.querySelector("input, select, textarea, button:not(.modal2__cerrar)")?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !bloqueadoRef.current) cerrarRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="modal2" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !bloqueado) onCerrar(); }}>
      <div className={`modal2__panel modal2__panel--${ancho}`} role="dialog" aria-modal="true" aria-label={titulo} ref={panel}>
        <header className="modal2__cabecera">
          <div>
            <h2>{titulo}</h2>
            {descripcion && <p>{descripcion}</p>}
          </div>
          <button type="button" className="modal2__cerrar" onClick={onCerrar} aria-label="Cerrar" disabled={bloqueado}>×</button>
        </header>
        <div className="modal2__cuerpo" inert={capa ? "" : undefined}>{children}</div>
        {pie && !capa && <AvisoServidor className="modal2__servidor" />}
        {pie && <footer className="modal2__pie" inert={capa ? "" : undefined}>{pie}</footer>}
        {capa && (
          <div className="modal2__capa" role="alertdialog" aria-label={capa.titulo}>
            <div>
              <h3>{capa.titulo}</h3>
              <p>{capa.mensaje}</p>
              <button type="button" className="boton boton--fantasma" onClick={onCerrar}>Cerrar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Capa de los modales de importación cuando la cuenta ya tiene todas sus importaciones en curso
export function capaLimiteImportaciones(cupo, max) {
  if (cupo > 0) return null;
  return {
    titulo: "Estás en el límite de importaciones",
    mensaje: `Tienes ${max} ${max === 1 ? "importación" : "importaciones"} en curso. Espera a que termine una antes de registrar otra; esta ventana se libera sola.`,
  };
}

// Selector de modo de todos los modales de registro: [ Manual | Archivo ] a todo el ancho
export const MODOS_REGISTRO = [{ value: "manual", label: "Manual" }, { value: "archivo", label: "Archivo" }];
export function ModoRegistro({ value, onChange, soloManual = false, motivoSoloManual }) {
  const opciones = soloManual ? MODOS_REGISTRO.map((o) => (o.value === "archivo" ? { ...o, disabled: true, title: motivoSoloManual } : o)) : MODOS_REGISTRO;
  return <Segmentado completo nombre="Modo de registro" opciones={opciones} value={value} onChange={onChange} />;
}

// "Omitir errores" (solo con Archivo; apagado por defecto): salta las líneas con error en vez de cancelar todo
export function OmitirErrores({ activo, onChange }) {
  return (
    <Interruptor etiqueta="Omitir errores" activo={activo} onChange={onChange}
      descripcion="Salta las líneas con errores (repetidas, mal escritas o fuera de rango) y guarda el resto. Si está apagado, una línea con error cancela la importación." />
  );
}

/**
 * Dar de baja un registro (por fila): muestra lo que cambia y, al confirmar, la acción corre como tarea del panel.
 * cambios: [{ campo, antes, despues }]
 */
export function ConfirmarBaja({ titulo, descripcion, cambios = [], accion = "Desactivar", onConfirmar, onCerrar }) {
  return (
    <Modal titulo={titulo} onCerrar={onCerrar} ancho="angosto"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar}>Cancelar</button>
        <BotonServidor type="button" className="boton boton--peligro" onClick={onConfirmar}>{accion}</BotonServidor>
      </>}>
      {descripcion && <p className="modal2__texto">{descripcion}</p>}
      {cambios.length > 0 && (
        <dl className="diff">
          {cambios.map((c) => (
            <div key={c.campo} className="diff__fila">
              <dt>{c.campo}</dt>
              <dd><span className="diff__antes">{c.antes}</span><span aria-hidden="true">→</span><span className="diff__despues">{c.despues}</span></dd>
            </div>
          ))}
        </dl>
      )}
    </Modal>
  );
}

export const MAX_MB_ARCHIVO = 200;
const fmtTamanio = (b) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${(b / 1024).toFixed(1)} KB`);

// Zona para soltar archivos. 'max' = cuántos se pueden elegir (las importaciones que aún caben en el panel
// de tareas). Cada archivo pesa como máximo MAX_MB_ARCHIVO.
// maxMb: tope por archivo (las demos admiten menos)
export function ZonaArchivo({ archivos = [], onArchivos, ayuda, accept = ".txt", max = 1, maxMb = MAX_MB_ARCHIVO }) {
  const id = useId();
  const [aviso, setAviso] = useState(null);
  const agregar = (lista) => {
    const nuevos = [...lista];
    const grandes = nuevos.filter((f) => f.size > maxMb * 1024 * 1024);
    const validos = nuevos.filter((f) => f.size <= maxMb * 1024 * 1024 && !archivos.some((a) => a.name === f.name && a.size === f.size));
    const caben = Math.max(0, max - archivos.length);
    const mensajes = [];
    if (grandes.length) mensajes.push(`${grandes.map((f) => f.name).join(", ")} supera${grandes.length > 1 ? "n" : ""} los ${maxMb} MB.`);
    if (validos.length > caben) mensajes.push(max <= 0 ? "Ya tienes el máximo de importaciones en curso: espera a que termine una." : `Solo puedes agregar ${max} ${max === 1 ? "archivo" : "archivos"} ahora.`);
    setAviso(mensajes.length ? mensajes.join(" ") : null);
    if (validos.length && caben) onArchivos([...archivos, ...validos.slice(0, caben)]);
  };
  const soltar = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) agregar(e.dataTransfer.files);
  };
  const quitar = (i) => { setAviso(null); onArchivos(archivos.filter((_, j) => j !== i)); };
  const lleno = archivos.length >= max;
  return (
    <>
      <div className={`zona-archivo${archivos.length ? " tiene-archivo" : ""}`} onDragOver={(e) => e.preventDefault()} onDrop={soltar}>
        <input id={id} type="file" accept={accept} multiple={max > 1} disabled={lleno}
          onChange={(e) => { agregar(e.target.files ?? []); e.target.value = ""; }} />
        {archivos.map((archivo, i) => (
          <div key={`${archivo.name}-${i}`} className="zona-archivo__elegido">
            <strong title={archivo.name}>{archivo.name}</strong>
            <span>{fmtTamanio(archivo.size)}</span>
            <button type="button" className="boton boton--fantasma" onClick={() => quitar(i)}>Quitar</button>
          </div>
        ))}
        {!lleno && (
          <label htmlFor={id} className={`zona-archivo__vacia${archivos.length ? " zona-archivo__vacia--compacta" : ""}`}>
            <strong>{archivos.length ? "Agregar otro archivo" : max > 1 ? "Arrastra los archivos aquí o haz clic para elegirlos" : "Arrastra el archivo aquí o haz clic para elegirlo"}</strong>
            {!archivos.length && ayuda && <span>{ayuda}</span>}
            <span>{max > 1 ? `Hasta ${max} archivos · ` : ""}Máximo {maxMb} MB por archivo</span>
          </label>
        )}
      </div>
      {aviso && <p className="modal2__error" role="alert">{aviso}</p>}
    </>
  );
}

export function Confirmacion({ titulo, mensaje, accion, peligro = false, enviando = false, onConfirmar, onCerrar }) {
  return (
    <Modal titulo={titulo} onCerrar={onCerrar} ancho="angosto" bloqueado={enviando}
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Volver</button>
        <BotonServidor type="button" className={`boton ${peligro ? "boton--peligro" : "boton--primario"}`} onClick={onConfirmar} disabled={enviando}>{enviando ? "Procesando..." : accion}</BotonServidor>
      </>}>
      <p className="modal2__texto">{mensaje}</p>
    </Modal>
  );
}

// Tabla de gestión: columnas [{ label, key, render?, alinear? }]
export function Tabla({ columnas, filas, cargando, vacio = "No hay registros.", clave = "codigo" }) {
  return (
    <div className="tabla">
      <table>
        <thead>
          <tr>{columnas.map((c) => <th key={c.key} className={c.alinear ? `a-${c.alinear}` : ""}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {cargando ? (
            Array.from({ length: 6 }, (_, i) => (
              <tr key={i} className="tabla__esqueleto">{columnas.map((c) => <td key={c.key}><span /></td>)}</tr>
            ))
          ) : filas.length === 0 ? (
            <tr><td colSpan={columnas.length} className="tabla__vacia">{vacio}</td></tr>
          ) : (
            filas.map((f, i) => (
              <tr key={f[clave] ?? i}>
                {columnas.map((c) => <td key={c.key} className={c.alinear ? `a-${c.alinear}` : ""}>{c.render ? c.render(f) : (f[c.key] ?? "—")}</td>)}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Paginador({ pagina, hayMas, onCambiar, total }) {
  return (
    <div className="paginador">
      <button type="button" className="boton boton--fantasma" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}>Anterior</button>
      <span>Página {pagina}{total ? ` de ${total}` : ""}</span>
      <button type="button" className="boton boton--fantasma" disabled={!hayMas} onClick={() => onCambiar(pagina + 1)}>Siguiente</button>
    </div>
  );
}

// Etiqueta de estado con tono semántico: ok | aviso | alerta | info | neutro | ambar
export function Etiqueta({ tono = "neutro", children }) {
  return <span className={`etiqueta etiqueta--${tono}`}>{children}</span>;
}

/**
 * Selector con búsqueda. opciones: [{ value, label, detalle? }]. Navegable con teclado.
 */
export function Selector({ opciones, value, onChange, placeholder = "Buscar...", vacio = "Sin resultados", id, disabled }) {
  const [abierto, setAbierto] = React.useState(false);
  const [texto, setTexto] = React.useState("");
  const [activo, setActivo] = React.useState(0);
  const ref = useRef(null);
  const elegido = opciones.find((o) => o.value === value);

  React.useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (!ref.current?.contains(e.target)) setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto]);

  const t = texto.trim().toLowerCase();
  const filtradas = React.useMemo(
    () => (t ? opciones.filter((o) => `${o.label} ${o.detalle ?? ""}`.toLowerCase().includes(t)) : opciones).slice(0, 80),
    [opciones, t],
  );

  const elegir = (o) => { onChange(o.value); setAbierto(false); setTexto(""); };
  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAbierto(true); setActivo((a) => Math.min(a + 1, filtradas.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter" && abierto && filtradas[activo]) { e.preventDefault(); elegir(filtradas[activo]); }
    else if (e.key === "Escape" && abierto) { e.stopPropagation(); setAbierto(false); }
  };

  return (
    <div className={`selector${abierto ? " is-abierto" : ""}`} ref={ref}>
      <input
        id={id}
        role="combobox"
        aria-expanded={abierto}
        autoComplete="off"
        disabled={disabled}
        value={abierto ? texto : (elegido?.label ?? "")}
        placeholder={elegido ? elegido.label : placeholder}
        onFocus={() => { setAbierto(true); setActivo(0); }}
        onChange={(e) => { setTexto(e.target.value); setActivo(0); setAbierto(true); }}
        onKeyDown={onKey}
      />
      <svg className="selector__flecha" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {abierto && (
        <ul className="selector__lista" role="listbox">
          {filtradas.length === 0 && <li className="selector__vacio">{vacio}</li>}
          {filtradas.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              className={`${i === activo ? "is-activo" : ""}${o.value === value ? " is-elegido" : ""}`}
              onMouseDown={(e) => { e.preventDefault(); elegir(o); }}
              onMouseEnter={() => setActivo(i)}
            >
              <span>{o.label}</span>
              {o.detalle && <small>{o.detalle}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Interruptor encendido/apagado
export function Interruptor({ activo, onChange, etiqueta, descripcion, disabled }) {
  return (
    <label className={`interruptor${disabled ? " is-deshabilitado" : ""}`}>
      <span className="interruptor__texto">
        <strong>{etiqueta}</strong>
        {descripcion && <small>{descripcion}</small>}
      </span>
      <button type="button" role="switch" aria-checked={!!activo} disabled={disabled} className={`interruptor__control${activo ? " is-activo" : ""}`} onClick={() => onChange(!activo)}>
        <span />
      </button>
    </label>
  );
}

// Estado de algo que se puede desactivar (planes, países). detalle: qué falta para completar la baja
export function EstadoBaja({ estado, detalle }) {
  if (estado === "EN_BAJA") return <span className="estado-baja"><Etiqueta tono="aviso">En proceso</Etiqueta>{detalle && <small>{detalle}</small>}</span>;
  if (estado === "INACTIVO") return <Etiqueta tono="neutro">Desactivado</Etiqueta>;
  return <Etiqueta tono="ok">Activo</Etiqueta>;
}
