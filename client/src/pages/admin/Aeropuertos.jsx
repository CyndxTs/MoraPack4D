import React, { useMemo, useState } from "react";
import { useImportaciones } from "../../importaciones/ImportacionesContext";
import { useTareas } from "../../tareas/TareasContext";
import {
  BarraFiltros, Campo, Confirmacion, ConfirmarDeshabilitar, Etiqueta, IconoMas, Modal, ModoRegistro, OmitirErrores, PaginaGestion, Paginador, Selector, Tabla, ZonaArchivo,
} from "../../components/Gestion/Gestion";
import { buscarAeropuertosPagina, CATALOGO_AEROPUERTOS, cambiarSede as cambiarSedeApi, deshabilitarAeropuerto, invalidarCatalogo, usePaises } from "../../api/catalogos";
import { registrarAeropuerto, TIPO_ARCHIVO } from "../../api/importacion";
import { useNotify } from "../../notifications/NotificationContext";
import { useTablaServidor } from "../../paginacion/useTablaServidor";
import { invalidarPaginado } from "../../paginacion/usePaginado";
import { conTarea } from "../../tareas/bus";

const husoTexto = (h) => (h == null ? "—" : `UTC${h >= 0 ? "+" : "−"}${Math.abs(h)}`);
const VACIOS = { filtro: "" };
const ETIQUETA_FILTRO = { SEDE: "Solo sedes", DESTINO: "Solo destinos" };
export const MIN_CAPACIDAD = 100;
export const MAX_CAPACIDAD = 999;

export default function Aeropuertos() {
  const notify = useNotify();
  const { iniciar } = useImportaciones();
  const [borrador, setBorrador] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { sede, activar } | { deshabilitar }

  const tabla = useTablaServidor({
    recurso: "aeropuertos",
    etiqueta: "aeropuertos",
    filtrosIniciales: VACIOS,
    cargar: buscarAeropuertosPagina,
    onError: (e) => notify("danger", e.message),
  });
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };
  const activos = tabla.filtros.filtro ? [{ clave: "filtro", texto: ETIQUETA_FILTRO[tabla.filtros.filtro] }] : [];
  const refrescar = () => { invalidarPaginado("aeropuertos"); invalidarCatalogo(CATALOGO_AEROPUERTOS); };

  // Solo se envía el aeropuerto tocado: si otro administrador cambió otra sede mientras tanto, no se pisa.
  // Corre como tarea del panel; el server rechaza si la operación lo está usando ahora.
  const cambiarSede = () => {
    const { sede, activar } = modal;
    setModal(null);
    conTarea({ titulo: activar ? `Haciendo sede a ${sede.codigo}` : `Quitando la sede de ${sede.codigo}` }, () => cambiarSedeApi(sede.codigo, activar))
      .then(refrescar).catch(() => {});
  };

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
      label: "", key: "acciones", alinear: "derecha",
      render: (a) => (
        <>
          {a.esSede
            ? <button type="button" className="accion-tabla" onClick={() => setModal({ sede: a, activar: false })}>Quitar sede</button>
            : <button type="button" className="accion-tabla" onClick={() => setModal({ sede: a, activar: true })}>Hacer sede</button>}
          <button type="button" className="accion-tabla accion-tabla--peligro" onClick={() => setModal({ deshabilitar: a })}>Deshabilitar</button>
        </>
      ),
    },
  ];

  return (
    <PaginaGestion
      titulo="Aeropuertos"
      descripcion="Las sedes son el origen de todos los envíos. Cambiarlas afecta a la próxima planificación de la operación."
      acciones={<button type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar aeropuertos</button>}
    >
      <BarraFiltros
        onRecargar={tabla.recargar} recargando={tabla.recargando}
        busqueda={tabla.texto} onBusqueda={tabla.cambiarTexto} onBuscar={tabla.aplicarTexto} onLimpiarBusqueda={tabla.limpiarTexto}
        placeholder="Buscar código, ciudad, país o continente"
        abierto={panel} onAlternar={() => { setBorrador(tabla.filtros); setPanel((v) => !v); }}
        activos={activos} onQuitar={() => aplicar(VACIOS)} onLimpiar={() => aplicar(VACIOS)} onAplicar={() => aplicar()}
        resumen={tabla.total != null && !tabla.cargando ? `${tabla.total} aeropuertos` : null}
      >
        <Campo label="Tipo">
          <select value={borrador.filtro} onChange={(e) => setBorrador({ filtro: e.target.value })}>
            <option value="">Sedes y destinos</option><option value="SEDE">Solo sedes</option><option value="DESTINO">Solo destinos</option>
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
            archivos.forEach((archivo) => iniciar({ archivo, request: { tipoArchivo: TIPO_ARCHIVO.AEROPUERTOS, omitirErrores }, tipo: "AEROPUERTOS" }).catch((e) => notify("danger", e.message)));
          }}
        />
      )}
      {modal?.sede && (
        <Confirmacion
          titulo={modal.activar ? `Hacer sede a ${modal.sede.ciudad}` : `Quitar la sede de ${modal.sede.ciudad}`}
          mensaje={modal.activar
            ? `${modal.sede.codigo} pasará a despachar envíos desde la próxima planificación. No se permite si la operación lo está usando ahora.`
            : `${modal.sede.codigo} dejará de despachar envíos desde la próxima planificación. Debe quedar al menos una sede y no se permite si la operación lo está usando ahora.`}
          accion={modal.activar ? "Hacer sede" : "Quitar sede"}
          peligro={!modal.activar}
          onCerrar={() => setModal(null)}
          onConfirmar={cambiarSede}
        />
      )}
      {modal?.deshabilitar && (
        <ConfirmarDeshabilitar
          titulo={`Deshabilitar ${modal.deshabilitar.codigo}`}
          descripcion="El aeropuerto deja de aparecer y ya no se usará en nuevas planificaciones. No se permite si la operación lo está usando ahora ni si es la única sede. No se puede deshacer; su código queda libre."
          cambios={[
            { campo: "Aeropuerto", antes: `${modal.deshabilitar.codigo} · ${modal.deshabilitar.ciudad}`, despues: "Deshabilitado" },
            ...(modal.deshabilitar.esSede ? [{ campo: "Tipo", antes: "Sede", despues: "—" }] : []),
          ]}
          onCerrar={() => setModal(null)}
          onConfirmar={() => {
            const a = modal.deshabilitar;
            setModal(null);
            conTarea({ titulo: `Deshabilitando ${a.codigo}` }, () => deshabilitarAeropuerto(a.codigo)).then(refrescar).catch(() => {});
          }} />
      )}
    </PaginaGestion>
  );
}

function RegistrarAeropuertos({ onCerrar, onListo, onImportar }) {
  const notify = useNotify();
  const [modo, setModo] = useState("manual");
  const { datos: paises } = usePaises();
  const { cupoImportaciones } = useTareas();
  const [omitirErrores, setOmitirErrores] = useState(false);
  const [f, setF] = useState({ codigo: "", ciudad: "", pais: null, alias: "", capacidad: "", latitud: "", longitud: "" });
  const [archivos, setArchivos] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });

  const opcionesPaises = useMemo(() => [...paises].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((p) => ({ value: p.nombre, label: p.nombre, detalle: `${p.continente} · ${husoTexto(p.husoHorario)}` })), [paises]);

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
      notify("success", `Aeropuerto ${codigo} registrado.`);
      onListo();
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  return (
    <Modal titulo="Registrar aeropuertos" descripcion="Uno a la vez o el archivo de aeropuertos del curso." onCerrar={onCerrar} bloqueado={enviando} ancho="ancho"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <button type="button" className="boton boton--primario" disabled={enviando} onClick={() => (modo === "manual" ? registrar() : (archivos.length ? onImportar(archivos, omitirErrores) : setError("Elige al menos un archivo.")))}>
          {modo === "manual" ? (enviando ? "Registrando..." : "Registrar aeropuerto") : archivos.length > 1 ? `Importar ${archivos.length} archivos` : "Importar archivo"}
        </button>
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
