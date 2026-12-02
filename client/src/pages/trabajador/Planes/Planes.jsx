import React, { useMemo, useState } from "react";
import {
  BarraFiltros, Campo, ConfirmarDeshabilitar, Etiqueta, IconoMas, Modal, ModoRegistro, OmitirErrores, PaginaGestion, Paginador, Segmentado, Selector, Tabla, ZonaArchivo,
} from "../../../components/Gestion/Gestion";
import { buscarPlanesPagina, deshabilitarPlan, useAeropuertos } from "../../../api/catalogos";
import { useTareas } from "../../../tareas/TareasContext";
import { invalidarPaginado } from "../../../paginacion/usePaginado";
import { useTablaServidor } from "../../../paginacion/useTablaServidor";
import { useImportaciones } from "../../../importaciones/ImportacionesContext";
import { registrarPlan, TIPO_ARCHIVO } from "../../../api/importacion";
import { useNotify } from "../../../notifications/NotificationContext";
import { horaUTCALocal } from "../../../utils/fechas";
import { zonaCorta } from "../../../utils/zona";
import { conTarea } from "../../../tareas/bus";

const pad = (n) => String(n).padStart(2, "0");

// "HH:mm" local del aeropuerto (huso en horas) -> "HH:mm" UTC
function localAUtc(hhmm, huso) {
  const [h, m] = hhmm.split(":").map(Number);
  let min = h * 60 + m - Math.round(huso * 60);
  min = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

const VACIOS = { origen: "", destino: "", orden: "asc" };

// Planes de vuelo (paginados y buscados en la BD)
export default function Planes() {
  const notify = useNotify();
  const { iniciar } = useImportaciones();
  const { datos: aeropuertos } = useAeropuertos();
  const [borrador, setBorrador] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { deshabilitar }

  const tabla = useTablaServidor({
    recurso: "planes",
    etiqueta: "planes de vuelo",
    filtrosIniciales: VACIOS,
    cargar: ({ texto, origen, destino, orden }, pag, tam) => buscarPlanesPagina({ texto: texto ? texto.toUpperCase() : null, codOrigen: origen || null, codDestino: destino || null, orden }, pag, tam),
    onError: (e) => notify("danger", e.message),
  });
  const aplicados = tabla.filtros;
  const codigos = useMemo(() => [...aeropuertos.map((a) => a.codigo)].sort(), [aeropuertos]);
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };

  const activos = [];
  if (aplicados.origen) activos.push({ clave: "origen", texto: `Origen ${aplicados.origen}` });
  if (aplicados.destino) activos.push({ clave: "destino", texto: `Destino ${aplicados.destino}` });
  if (aplicados.orden === "desc") activos.push({ clave: "orden", texto: "Salida descendente" });

  const columnas = [
    { label: "Código", key: "codigo", render: (p) => <span className="codigo">{p.codigo}</span> },
    { label: "Ruta", key: "ruta", render: (p) => `${p.codOrigen} → ${p.codDestino}` },
    { label: `Salida (${zonaCorta()})`, key: "horaSalida", render: (p) => horaUTCALocal(p.horaSalida) },
    { label: `Llegada (${zonaCorta()})`, key: "horaLlegada", render: (p) => horaUTCALocal(p.horaLlegada) },
    { label: "Duración", key: "duracion", alinear: "derecha", render: (p) => (typeof p.duracion === "number" ? `${p.duracion.toFixed(2)} h` : "—") },
    { label: "Capacidad", key: "capacidad", alinear: "derecha" },
    { label: "Eventos", key: "eventos", alinear: "derecha", render: (p) => (p.eventos?.length ? <Etiqueta tono="aviso">{p.eventos.length}</Etiqueta> : <span className="tenue">0</span>) },
    { label: "", key: "acciones", alinear: "derecha", render: (p) => <button type="button" className="accion-tabla accion-tabla--peligro" onClick={() => setModal({ deshabilitar: p })}>Deshabilitar</button> },
  ];

  return (
    <PaginaGestion
      titulo="Planes de vuelo"
      descripcion="Vuelos diarios de Aerolínea PACK entre aeropuertos de la red."
      acciones={<button type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar planes</button>}
    >
      <BarraFiltros
        onRecargar={tabla.recargar} recargando={tabla.recargando}
        busqueda={tabla.texto} onBusqueda={tabla.cambiarTexto} onBuscar={tabla.aplicarTexto} onLimpiarBusqueda={tabla.limpiarTexto}
        placeholder="Buscar código o ruta (SPIM-SKBO)"
        abierto={panel}
        onAlternar={() => { setBorrador(aplicados); setPanel((v) => !v); }}
        activos={activos}
        onQuitar={(k) => aplicar({ ...aplicados, [k]: VACIOS[k] })}
        onLimpiar={() => aplicar(VACIOS)}
        onAplicar={() => aplicar()}
        resumen={tabla.total != null ? `${tabla.total.toLocaleString("es-PE")} planes` : null}
      >
        <Campo label="Origen">
          <select value={borrador.origen} onChange={(e) => setBorrador({ ...borrador, origen: e.target.value })}>
            <option value="">Todos</option>{codigos.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Campo>
        <Campo label="Destino">
          <select value={borrador.destino} onChange={(e) => setBorrador({ ...borrador, destino: e.target.value })}>
            <option value="">Todos</option>{codigos.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Campo>
        <Campo label="Orden por salida">
          <Segmentado nombre="Orden" opciones={[{ value: "asc", label: "Ascendente" }, { value: "desc", label: "Descendente" }]} value={borrador.orden} onChange={(v) => setBorrador({ ...borrador, orden: v })} />
        </Campo>
      </BarraFiltros>

      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} vacio="No hay planes con estos filtros." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />

      {modal === "registrar" && (
        <RegistrarPlanesModal
          onCerrar={() => setModal(null)}
          onListo={() => { setModal(null); invalidarPaginado("planes"); }}
          onImportar={(archivos, omitirErrores) => {
            setModal(null);
            archivos.forEach((archivo) => iniciar({ archivo, request: { tipoArchivo: TIPO_ARCHIVO.PLANES, omitirErrores }, tipo: "PLANES" }).catch((e) => notify("danger", e.message)));
          }}
        />
      )}
      {modal?.deshabilitar && (
        <ConfirmarDeshabilitar
          titulo={`Deshabilitar el plan ${modal.deshabilitar.codigo}`}
          descripcion="El plan deja de usarse en las próximas planificaciones y desaparece de la tabla. No se permite si la operación lo está usando ahora. No se puede deshacer."
          cambios={[
            { campo: "Ruta", antes: `${modal.deshabilitar.codOrigen} → ${modal.deshabilitar.codDestino}`, despues: "Deshabilitada" },
            { campo: `Salida (${zonaCorta()})`, antes: horaUTCALocal(modal.deshabilitar.horaSalida), despues: "—" },
          ]}
          onCerrar={() => setModal(null)}
          onConfirmar={() => {
            const p = modal.deshabilitar;
            setModal(null);
            conTarea({ titulo: `Deshabilitando el plan ${p.codigo}` }, () => deshabilitarPlan(p.codigo)).then(() => invalidarPaginado("planes")).catch(() => {});
          }} />
      )}
    </PaginaGestion>
  );
}

function RegistrarPlanesModal({ onCerrar, onListo, onImportar }) {
  const notify = useNotify();
  const [modo, setModo] = useState("manual");
  const { datos: aeropuertos } = useAeropuertos({ onError: (e) => notify("danger", e.message) });
  const { cupoImportaciones } = useTareas();
  const [omitirErrores, setOmitirErrores] = useState(false);
  const [origen, setOrigen] = useState(null);
  const [destino, setDestino] = useState(null);
  const [salida, setSalida] = useState("");
  const [llegada, setLlegada] = useState("");
  const [capacidad, setCapacidad] = useState("");
  const [archivos, setArchivos] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  const opciones = useMemo(() => aeropuertos.map((a) => ({ value: a.codigo, label: `${a.codigo} · ${a.ciudad}`, detalle: a.pais })), [aeropuertos]);
  const ao = aeropuertos.find((a) => a.codigo === origen);
  const ad = aeropuertos.find((a) => a.codigo === destino);
  const huso = (a) => (a?.husoHorario != null ? ` (UTC${a.husoHorario >= 0 ? "+" : "−"}${Math.abs(a.husoHorario)})` : "");

  const registrar = async () => {
    const cap = Number(capacidad);
    if (!origen || !destino) return setError("Elige el origen y el destino.");
    if (origen === destino) return setError("El origen y el destino deben ser distintos.");
    if (!salida || !llegada) return setError("Indica la hora de salida y la de llegada.");
    if (!Number.isInteger(cap) || cap < 1) return setError("La capacidad debe ser un entero mayor que 0.");
    setEnviando(true);
    setError(null);
    try {
      await registrarPlan({ codOrigen: origen, codDestino: destino, horaSalida: localAUtc(salida, ao.husoHorario), horaLlegada: localAUtc(llegada, ad.husoHorario), capacidad: cap });
      notify("success", "Plan de vuelo registrado.");
      onListo();
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  return (
    <Modal titulo="Registrar planes de vuelo" descripcion="Un plan a la vez o un archivo completo." onCerrar={onCerrar} bloqueado={enviando} ancho="ancho"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <button type="button" className="boton boton--primario" disabled={enviando} onClick={() => (modo === "manual" ? registrar() : (archivos.length ? onImportar(archivos, omitirErrores) : setError("Elige al menos un archivo.")))}>
          {modo === "manual" ? (enviando ? "Registrando..." : "Registrar plan") : archivos.length > 1 ? `Importar ${archivos.length} archivos` : "Importar archivo"}
        </button>
      </>}>
      <ModoRegistro value={modo} onChange={(v) => { setModo(v); setError(null); }} />
      {modo === "manual" ? (
        <div className="campos">
          <Campo req label="Origen"><Selector opciones={opciones} value={origen} onChange={setOrigen} placeholder="Busca el aeropuerto de salida" /></Campo>
          <Campo req label="Destino"><Selector opciones={opciones} value={destino} onChange={setDestino} placeholder="Busca el aeropuerto de llegada" /></Campo>
          <Campo req label={`Salida, hora local del origen${huso(ao)}`}><input type="time" value={salida} onChange={(e) => setSalida(e.target.value)} /></Campo>
          <Campo req label={`Llegada, hora local del destino${huso(ad)}`}><input type="time" value={llegada} onChange={(e) => setLlegada(e.target.value)} /></Campo>
          <Campo req label="Capacidad (paquetes)"><input inputMode="numeric" value={capacidad} onChange={(e) => /^\d*$/.test(e.target.value) && setCapacidad(e.target.value)} /></Campo>
        </div>
      ) : (
        <>
          <ZonaArchivo archivos={archivos} onArchivos={setArchivos} max={cupoImportaciones} ayuda="Una línea por plan: ORIG-DEST-HH:MM-HH:MM-CAPACIDAD (horas locales de cada aeropuerto)." />
          <OmitirErrores activo={omitirErrores} onChange={setOmitirErrores} />
        </>
      )}
      {error && <p className="modal2__error" role="alert">{error}</p>}
    </Modal>
  );
}

