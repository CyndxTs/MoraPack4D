import React, { useMemo, useState } from "react";
import { BotonServidor } from "../../../servidor/Servidor";
import {
  BarraFiltros, Campo, Confirmacion, ConfirmarBaja, EstadoBaja, Etiqueta, IconoMas, Modal, ModoRegistro, OmitirErrores, PaginaGestion, Paginador, Segmentado, Selector, Tabla, ZonaArchivo, capaLimiteImportaciones,
} from "../../../components/Gestion/Gestion";
import { buscarPlanesPagina, desactivarPlan, eliminarPlan, reactivarPlan, useAeropuertos } from "../../../api/catalogos";
import { useTareas } from "../../../tareas/TareasContext";
import { invalidarPaginado } from "../../../paginacion/usePaginado";
import { useTablaServidor } from "../../../paginacion/useTablaServidor";
import { useImportaciones } from "../../../importaciones/ImportacionesContext";
import { registrarPlan, TIPO_ARCHIVO } from "../../../api/importacion";
import { useNotify } from "../../../notifications/NotificationContext";
import { horaUTCALocal } from "../../../utils/fechas";
import { zonaCorta } from "../../../utils/zona";
import { conTarea, olvidarProceso, revisarProcesos } from "../../../tareas/bus";
import { useAuth } from "../../../auth/AuthContext";
import Eventos from "./Eventos";

const pad = (n) => String(n).padStart(2, "0");

// "HH:mm" local del aeropuerto (huso en horas) -> "HH:mm" UTC
function localAUtc(hhmm, huso) {
  const [h, m] = hhmm.split(":").map(Number);
  let min = h * 60 + m - Math.round(huso * 60);
  min = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

const VACIOS = { origen: "", destino: "", estado: "", orden: "asc" };
const ESTADOS = [{ value: "", label: "Todos" }, { value: "ACTIVO", label: "Activos" }, { value: "EN_BAJA", label: "En proceso" }, { value: "INACTIVO", label: "Desactivados" }];

// Pantalla "Planes": arriba los planes de vuelo y abajo sus eventos (paginados y buscados en la BD)
export default function Planes() {
  const { iniciar } = useImportaciones();
  const { datos: aeropuertos } = useAeropuertos();
  const [borrador, setBorrador] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { desactivar } | { eliminar }
  const { usuario } = useAuth();
  const { procesos } = useTareas();
  const soloLectura = !!usuario?.esDemo; // en la demo los planes son los de la operación real
  const faltaDe = (p) => procesos.find((x) => x.clave === `plan:${p.codigo}`)?.detalle;
  const refrescar = () => { invalidarPaginado("planes"); revisarProcesos(); };
  const reactivar = (p) => conTarea({ titulo: "Reactivando plan", detalle: `Se está reactivando el plan ${p.codigo}.`, tituloOk: "Plan reactivado", tituloError: "No se pudo reactivar el plan", fallo: `El plan ${p.codigo} no se reactivó`, despues: () => { olvidarProceso(`plan:${p.codigo}`); refrescar(); } }, () => reactivarPlan(p.codigo)).catch(() => {});

  const tabla = useTablaServidor({
    recurso: "planes",
    etiqueta: "planes de vuelo",
    filtrosIniciales: VACIOS,
    cargar: ({ texto, origen, destino, estado, orden }, pag, tam) => buscarPlanesPagina({ texto: texto ? texto.toUpperCase() : null, codOrigen: origen || null, codDestino: destino || null, estado: estado || null, orden }, pag, tam),
  });
  const aplicados = tabla.filtros;
  const codigos = useMemo(() => [...aeropuertos.map((a) => a.codigo)].sort(), [aeropuertos]);
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };

  const activos = [];
  if (aplicados.origen) activos.push({ clave: "origen", texto: `Origen ${aplicados.origen}` });
  if (aplicados.destino) activos.push({ clave: "destino", texto: `Destino ${aplicados.destino}` });
  if (aplicados.estado) activos.push({ clave: "estado", texto: ESTADOS.find((e) => e.value === aplicados.estado).label });
  if (aplicados.orden === "desc") activos.push({ clave: "orden", texto: "Salida descendente" });

  const columnas = [
    { label: "Código", key: "codigo", render: (p) => <span className="codigo">{p.codigo}</span> },
    { label: "Ruta", key: "ruta", render: (p) => `${p.codOrigen} → ${p.codDestino}` },
    { label: `Salida (${zonaCorta()})`, key: "horaSalida", render: (p) => horaUTCALocal(p.horaSalida) },
    { label: `Llegada (${zonaCorta()})`, key: "horaLlegada", render: (p) => horaUTCALocal(p.horaLlegada) },
    { label: "Duración", key: "duracion", alinear: "derecha", render: (p) => (typeof p.duracion === "number" ? `${p.duracion.toFixed(2)} h` : "—") },
    { label: "Capacidad", key: "capacidad", alinear: "derecha" },
    { label: "Eventos", key: "eventos", alinear: "derecha", render: (p) => (p.eventos?.length ? <Etiqueta tono="aviso">{p.eventos.length}</Etiqueta> : <span className="tenue">0</span>) },
    { label: "Estado", key: "estado", render: (p) => <EstadoBaja estado={p.estado} detalle={faltaDe(p)} /> },
    ...(soloLectura ? [] : [{
      label: "", key: "acciones", alinear: "derecha",
      render: (p) => (p.estado === "EN_BAJA" ? <BotonServidor type="button" className="accion-tabla" onClick={() => reactivar(p)}>Deshacer</BotonServidor>
        : p.estado === "INACTIVO" ? (
          <>
            <BotonServidor type="button" className="accion-tabla" onClick={() => reactivar(p)}>Reactivar</BotonServidor>
            <BotonServidor type="button" className="accion-tabla accion-tabla--peligro" onClick={() => setModal({ eliminar: p })}>Eliminar</BotonServidor>
          </>
        ) : <BotonServidor type="button" className="accion-tabla accion-tabla--peligro" onClick={() => setModal({ desactivar: p })}>Desactivar</BotonServidor>),
    }]),
  ];

  return (
    <PaginaGestion
      titulo="Planes de vuelo"
      descripcion="Vuelos diarios de Aerolínea PACK entre aeropuertos de la red. Más abajo, los eventos que los afectan."
      acciones={soloLectura ? null : <BotonServidor type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar planes</BotonServidor>}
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
        <Campo label="Estado" ancho="seg"><Segmentado nombre="Estado" opciones={ESTADOS} value={borrador.estado} onChange={(v) => setBorrador({ ...borrador, estado: v })} /></Campo>
        <Campo label="Orden por salida" ancho="seg">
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
            archivos.forEach((archivo) => iniciar({ archivo, request: { tipoArchivo: TIPO_ARCHIVO.PLANES, omitirErrores }, tipo: "PLANES" }));
          }}
        />
      )}
      {modal?.desactivar && (
        <ConfirmarBaja
          titulo={`Desactivar el plan ${modal.desactivar.codigo}`}
          descripcion="Desde ahora no recibe envíos nuevos. Los vuelos que ya llevan carga salen y aterrizan con normalidad; después el plan queda desactivado. Puedes deshacerlo o reactivarlo cuando quieras."
          cambios={[
            { campo: "Ruta", antes: `${modal.desactivar.codOrigen} → ${modal.desactivar.codDestino}`, despues: "Sin envíos nuevos" },
            { campo: `Salida (${zonaCorta()})`, antes: horaUTCALocal(modal.desactivar.horaSalida), despues: "—" },
          ]}
          onCerrar={() => setModal(null)}
          onConfirmar={() => {
            const p = modal.desactivar;
            setModal(null);
            conTarea({ titulo: "Desactivando plan", detalle: `Se está desactivando el plan ${p.codigo}.`, tituloOk: "Baja del plan registrada", tituloError: "No se pudo desactivar el plan", fallo: `El plan ${p.codigo} no se desactivó`, despues: refrescar }, () => desactivarPlan(p.codigo)).catch(() => {});
          }} />
      )}
      {modal?.eliminar && (
        <Confirmacion titulo={`Eliminar el plan ${modal.eliminar.codigo}`} accion="Eliminar plan" peligro
          mensaje="Sale de la lista y no se puede deshacer. Sus datos se borran cuando ningún vuelo o evento lo mencione."
          onCerrar={() => setModal(null)}
          onConfirmar={() => { const p = modal.eliminar; setModal(null); conTarea({ titulo: "Eliminando plan", detalle: `Se está eliminando el plan ${p.codigo}.`, tituloOk: "Plan eliminado", tituloError: "No se pudo eliminar el plan", fallo: `El plan ${p.codigo} no se eliminó`, despues: refrescar }, () => eliminarPlan(p.codigo)).catch(() => {}); }} />
      )}

      <Eventos />
    </PaginaGestion>
  );
}

function RegistrarPlanesModal({ onCerrar, onListo, onImportar }) {
  const notify = useNotify();
  const [modo, setModo] = useState("manual");
  const { datos: aeropuertos } = useAeropuertos();
  const { cupoImportaciones, maxImportaciones } = useTareas();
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
      notify("success", "Plan de vuelo registrado", `El plan de ${origen} a ${destino} se registró correctamente.`);
      onListo();
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  return (
    <Modal titulo="Registrar planes de vuelo" capa={capaLimiteImportaciones(cupoImportaciones, maxImportaciones)}  descripcion="Un plan a la vez o un archivo completo." onCerrar={onCerrar} bloqueado={enviando} ancho="ancho"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <BotonServidor type="button" className="boton boton--primario" disabled={enviando} onClick={() => (modo === "manual" ? registrar() : (archivos.length ? onImportar(archivos, omitirErrores) : setError("Elige al menos un archivo.")))}>
          {modo === "manual" ? (enviando ? "Registrando..." : "Registrar plan") : archivos.length > 1 ? `Importar ${archivos.length} archivos` : "Importar archivo"}
        </BotonServidor>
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

