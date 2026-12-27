import React, { useEffect, useMemo, useState } from "react";
import { BotonServidor } from "../../servidor/Servidor";
import { useImportaciones } from "../../importaciones/ImportacionesContext";
import { useTareas } from "../../tareas/TareasContext";
import {
  BarraFiltros, Campo, Confirmacion, Etiqueta, IconoMas, Modal, ModoRegistro, OmitirErrores, PaginaGestion, Paginador, Segmentado, Selector, Tabla, ZonaArchivo, capaLimiteImportaciones,
} from "../../components/Gestion/Gestion";
import { buscarAeropuertosPagina, CATALOGO_AEROPUERTOS, eliminarAeropuerto, invalidarCatalogo, listarContinentes, usePaises } from "../../api/catalogos";
import { registrarAeropuerto, TIPO_ARCHIVO } from "../../api/importacion";
import { useNotify } from "../../notifications/NotificationContext";
import { useTablaServidor } from "../../paginacion/useTablaServidor";
import { invalidarPaginado } from "../../paginacion/usePaginado";
import { conTarea } from "../../tareas/bus";
import { useAuth } from "../../auth/AuthContext";
import { esSoloLectura } from "../../auth/demo";
import EventosAeropuerto from "../../eventosAeropuerto/EventosAeropuerto";
import RegistrarEventoAeropuerto, { useAeropuertosActualizando } from "../../eventosAeropuerto/RegistrarEventoAeropuerto";
import { TIPOS_AEROPUERTO } from "../../eventosAeropuerto/tipos";

const husoTexto = (h) => (h == null ? "—" : `UTC${h >= 0 ? "+" : "−"}${Math.abs(h)}`);
const VACIOS = { filtro: "", estado: "", continente: "" };
const TIPOS = [{ value: "", label: "Todos" }, { value: "SEDE", label: "Sedes" }, { value: "DESTINO", label: "Destinos" }];
const ESTADOS = [{ value: "", label: "Todos" }, { value: "ABIERTO", label: "Abiertos" }, { value: "CERRADO", label: "Cerrados" }];
export const MIN_CAPACIDAD = 100;
export const MAX_CAPACIDAD = 999;

export default function Aeropuertos() {
  const { iniciar } = useImportaciones();
  const [borrador, setBorrador] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { evento: { tipo, aeropuerto } } | { eliminar }
  const { usuario } = useAuth();
  // El administrador demo solo mira: ni aeropuertos ni sus eventos
  const soloLectura = esSoloLectura(usuario);
  const enviando = useAeropuertosActualizando();

  const tabla = useTablaServidor({
    recurso: "aeropuertos",
    etiqueta: "aeropuertos",
    filtrosIniciales: VACIOS,
    cargar: buscarAeropuertosPagina,
  });
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };
  const [continentes, setContinentes] = useState([]);
  useEffect(() => { listarContinentes().then((r) => setContinentes(Array.isArray(r) ? r : [])).catch(() => {}); }, []);
  const activos = [
    tabla.filtros.filtro && { clave: "filtro", texto: TIPOS.find((t) => t.value === tabla.filtros.filtro).label },
    tabla.filtros.estado && { clave: "estado", texto: ESTADOS.find((t) => t.value === tabla.filtros.estado).label },
    tabla.filtros.continente && { clave: "continente", texto: tabla.filtros.continente },
  ].filter(Boolean);
  const refrescar = () => { invalidarPaginado("aeropuertos"); invalidarCatalogo(CATALOGO_AEROPUERTOS); };

  const columnas = [
    { label: "Código", key: "codigo", render: (a) => <span className="codigo">{a.codigo}</span> },
    { label: "Ciudad", key: "ciudad" },
    { label: "País", key: "pais" },
    { label: "Continente", key: "continente" },
    { label: "Huso", key: "husoHorario", render: (a) => husoTexto(a.husoHorario) },
    { label: "Capacidad", key: "capacidad", alinear: "derecha" },
    { label: "Coordenadas", key: "coords", render: (a) => <span className="tenue">{a.latitud?.toFixed(3)}, {a.longitud?.toFixed(3)}</span> },
    { label: "Tipo", key: "esSede", render: (a) => (a.esSede ? <Etiqueta tono="info">Sede</Etiqueta> : <Etiqueta tono="neutro">Destino</Etiqueta>) },
    {
      label: "Estado", key: "abierto",
      render: (a) => <Etiqueta tono={a.abierto === false ? "neutro" : "ok"}>{a.abierto === false ? "Cerrado" : "Abierto"}</Etiqueta>,
    },
    ...(soloLectura ? [] : [{
      label: "", key: "acciones", alinear: "derecha",
      // Nada cambia al instante: cada botón registra un evento de aeropuerto. Mientras se envía o espera a aplicarse, ese
      // mismo botón queda en su sitio como "En cambio", sin acción (se deshace en la tabla Eventos).
      render: (a) => {
        const pendiente = enviando.get(a.codigo) ?? a.eventoPendiente;
        const programado = !enviando.has(a.codigo) && a.estadoPendiente === "PROGRAMADO";
        const boton = (tipo, texto, peligro) => {
          const suyo = pendiente === tipo;
          return (
            <BotonServidor type="button" className={`accion-tabla accion-tabla--fija${suyo ? " accion-tabla--en-cambio" : peligro ? " accion-tabla--peligro" : ""}`} disabled={!!pendiente}
              title={suyo ? `${TIPOS_AEROPUERTO[tipo]?.texto} ${programado ? "programado" : "en proceso"}. Puedes deshacerlo en Eventos.` : undefined}
              onClick={() => setModal({ evento: { tipo, aeropuerto: a } })}>{suyo ? (programado ? "Programado" : "En cambio") : texto}</BotonServidor>
          );
        };
        if (a.abierto === false) return <>{boton("REAPERTURA", "Reabrir")}<BotonServidor type="button" className="accion-tabla accion-tabla--fija accion-tabla--peligro" disabled={!!pendiente} onClick={() => setModal({ eliminar: a })}>Eliminar</BotonServidor></>;
        return a.esSede ? boton("RETIRO_SEDE", "Quitar sede") : <>{boton("DESIGNACION_SEDE", "Hacer sede")}{boton("CIERRE", "Cerrar", true)}</>;
      },
    }]),
  ];

  return (
    <PaginaGestion
      titulo="Aeropuertos"
      descripcion="Las sedes son el origen de todos los envíos. Cerrar un aeropuerto o cambiar una sede respeta los envíos ya aceptados."
      acciones={soloLectura ? null : <BotonServidor type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar aeropuertos</BotonServidor>}
    >
      <BarraFiltros
        onRecargar={tabla.recargar} recargando={tabla.recargando}
        busqueda={tabla.texto} onBusqueda={tabla.cambiarTexto} onBuscar={tabla.aplicarTexto} onLimpiarBusqueda={tabla.limpiarTexto}
        placeholder="Buscar código, ciudad, país o continente"
        abierto={panel} onAlternar={() => { setBorrador(tabla.filtros); setPanel((v) => !v); }}
        activos={activos} onQuitar={(k) => aplicar({ ...tabla.filtros, [k]: "" })} onLimpiar={() => aplicar(VACIOS)} onAplicar={() => aplicar()}
      >
        <Campo label="Tipo" ancho="seg"><Segmentado nombre="Tipo" opciones={TIPOS} value={borrador.filtro} onChange={(v) => setBorrador({ ...borrador, filtro: v })} /></Campo>
        <Campo label="Estado" ancho="seg"><Segmentado nombre="Estado" opciones={ESTADOS} value={borrador.estado} onChange={(v) => setBorrador({ ...borrador, estado: v })} /></Campo>
        <Campo label="Continente">
          <select value={borrador.continente} onChange={(e) => setBorrador({ ...borrador, continente: e.target.value })}>
            <option value="">Todos</option>{continentes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Campo>
      </BarraFiltros>
      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} vacio="No hay aeropuertos con estos filtros." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />

      {modal === "registrar" && (
        <RegistrarAeropuertos
          onCerrar={() => setModal(null)}
          onListo={() => { setModal(null); refrescar(); }}
          onImportar={(archivos, omitirErrores) => {
            setModal(null);
            archivos.forEach((archivo) => iniciar({ archivo, request: { tipoArchivo: TIPO_ARCHIVO.AEROPUERTOS, omitirErrores }, tipo: "AEROPUERTOS" }));
          }}
        />
      )}
      {modal?.evento && <RegistrarEventoAeropuerto fijo={modal.evento} soloOperacion onCerrar={() => setModal(null)} />}
      {modal?.eliminar && (
        <Confirmacion titulo={`Eliminar ${modal.eliminar.codigo}`} accion="Eliminar aeropuerto" peligro
          mensaje={`${modal.eliminar.codigo} · ${modal.eliminar.ciudad} sale de la lista, su código queda libre y no se puede deshacer. Antes debes eliminar sus planes de vuelo. Sus datos se borran cuando ningún pedido o vuelo lo mencione.`}
          onCerrar={() => setModal(null)}
          onConfirmar={() => { const a = modal.eliminar; setModal(null); conTarea({ titulo: "Eliminando aeropuerto", detalle: `Se está eliminando el aeropuerto ${a.codigo}.`, tituloOk: "Aeropuerto eliminado", tituloError: "No se pudo eliminar el aeropuerto", fallo: `El aeropuerto ${a.codigo} no se eliminó`, despues: refrescar }, () => eliminarAeropuerto(a.codigo)).catch(() => {}); }} />
      )}

      <EventosAeropuerto soloLectura={soloLectura} />
    </PaginaGestion>
  );
}

function RegistrarAeropuertos({ onCerrar, onListo, onImportar }) {
  const notify = useNotify();
  const [modo, setModo] = useState("manual");
  const { datos: paises } = usePaises();
  const { cupoImportaciones, maxImportaciones } = useTareas();
  const [omitirErrores, setOmitirErrores] = useState(false);
  const [f, setF] = useState({ codigo: "", ciudad: "", pais: null, alias: "", capacidad: "", latitud: "", longitud: "" });
  const [archivos, setArchivos] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });

  const opcionesPaises = useMemo(() => paises.filter((p) => !p.estado || p.estado === "ACTIVO").sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((p) => ({ value: p.nombre, label: p.nombre, detalle: `${p.continente} · ${husoTexto(p.husoHorario)}` })), [paises]);

  const registrar = async () => {
    const codigo = f.codigo.trim().toUpperCase();
    const cap = Number(f.capacidad), lat = Number(f.latitud), lon = Number(f.longitud);
    if (!/^[A-Z]{4}$/.test(codigo)) return setError("El código OACI tiene 4 letras, p. ej. SPIM.");
    if (!f.ciudad.trim()) return setError("Escribe la ciudad.");
    if (!f.pais) return setError("Elige el país (regístralo antes si no aparece).");
    if (!Number.isInteger(cap) || cap < MIN_CAPACIDAD || cap > MAX_CAPACIDAD) return setError(`La capacidad del almacén debe ser un entero entre ${MIN_CAPACIDAD} y ${MAX_CAPACIDAD}.`);
    if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180) || f.latitud === "" || f.longitud === "") return setError("Revisa las coordenadas (latitud -90 a 90, longitud -180 a 180).");
    setEnviando(true);
    setError(null);
    try {
      await registrarAeropuerto({ codigo, ciudad: f.ciudad.trim(), pais: f.pais, alias: f.alias.trim() || f.ciudad.trim().slice(0, 4).toLowerCase(), capacidad: cap, latitud: lat, longitud: lon, esSede: false });
      notify("success", "Aeropuerto registrado", `El aeropuerto ${codigo} se registró correctamente.`);
      onListo();
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  return (
    <Modal titulo="Registrar aeropuertos" capa={capaLimiteImportaciones(cupoImportaciones, maxImportaciones)}  descripcion="Uno a la vez o el archivo de aeropuertos del curso." onCerrar={onCerrar} bloqueado={enviando} ancho="ancho"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <BotonServidor type="button" className="boton boton--primario" disabled={enviando} onClick={() => (modo === "manual" ? registrar() : (archivos.length ? onImportar(archivos, omitirErrores) : setError("Elige al menos un archivo.")))}>
          {modo === "manual" ? (enviando ? "Registrando..." : "Registrar aeropuerto") : archivos.length > 1 ? `Importar ${archivos.length} archivos` : "Importar archivo"}
        </BotonServidor>
      </>}>
      <ModoRegistro value={modo} onChange={(v) => { setModo(v); setError(null); }} />
      {modo === "manual" ? (
        <div className="campos">
          <Campo req label="Código OACI"><input value={f.codigo} maxLength={4} onChange={set("codigo")} placeholder="SPIM" style={{ textTransform: "uppercase" }} /></Campo>
          <Campo req label="Ciudad"><input value={f.ciudad} onChange={set("ciudad")} placeholder="Lima" /></Campo>
          <Campo req label="País" hint="El huso horario sale del país."><Selector opciones={opcionesPaises} value={f.pais} onChange={set("pais")} placeholder="Busca el país" /></Campo>
          <Campo opc label="Alias"><input value={f.alias} maxLength={10} onChange={set("alias")} placeholder="lima" /></Campo>
          <Campo req label="Capacidad del almacén (paquetes)" hint={`Entre ${MIN_CAPACIDAD} y ${MAX_CAPACIDAD}.`}><input inputMode="numeric" value={f.capacidad} onChange={(e) => /^\d*$/.test(e.target.value) && set("capacidad")(e)} /></Campo>
          <div />
          <Campo req label="Latitud (decimal)" hint="Sur negativa, p. ej. -12.022"><input inputMode="decimal" value={f.latitud} onChange={set("latitud")} /></Campo>
          <Campo req label="Longitud (decimal)" hint="Oeste negativa, p. ej. -77.114"><input inputMode="decimal" value={f.longitud} onChange={set("longitud")} /></Campo>
        </div>
      ) : (
        <>
          <ZonaArchivo archivos={archivos} onArchivos={setArchivos} max={cupoImportaciones} ayuda="El archivo de aeropuertos del curso (agrupado por continente, con coordenadas en grados, minutos y segundos). El país de cada aeropuerto debe existir. Capacidad entre 100 y 999. Solo quedan como sede las líneas que terminen con la palabra SEDE." />
          <OmitirErrores activo={omitirErrores} onChange={setOmitirErrores} />
        </>
      )}
      {error && <p className="modal2__error" role="alert">{error}</p>}
    </Modal>
  );
}
