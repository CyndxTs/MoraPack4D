import React, { useEffect, useState } from "react";
import { BotonServidor } from "../../servidor/Servidor";
import { BarraFiltros, Campo, Confirmacion, ConfirmarBaja, EstadoBaja, Etiqueta, IconoMas, Modal, PaginaGestion, Paginador, Segmentado, Tabla } from "../../components/Gestion/Gestion";
import { buscarPaisesPagina, CATALOGO_PAISES, desactivarPais, eliminarPais, invalidarCatalogo, listarContinentes, reactivarPais } from "../../api/catalogos";
import { registrarPais } from "../../api/importacion";
import { useNotify } from "../../notifications/NotificationContext";
import { useTablaServidor } from "../../paginacion/useTablaServidor";
import { invalidarPaginado } from "../../paginacion/usePaginado";
import { conTarea, olvidarProceso, revisarProcesos } from "../../tareas/bus";
import { useTareas } from "../../tareas/TareasContext";
import { useAuth } from "../../auth/AuthContext";
import { esSoloLectura } from "../../auth/demo";

const husoTexto = (h) => `UTC${h >= 0 ? "+" : "−"}${Math.abs(h)}`;
const VACIOS = { filtro: "", estado: "" };
const ESTADOS = [{ value: "", label: "Todos" }, { value: "ACTIVO", label: "Activos" }, { value: "EN_BAJA", label: "En proceso" }, { value: "INACTIVO", label: "Desactivados" }];

// Países soportados (cada usuario y cada aeropuerto pertenecen a uno). Búsqueda y paginación en la BD.
export default function Ubicaciones() {
  const [continentes, setContinentes] = useState([]);
  const [borrador, setBorrador] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { desactivar } | { eliminar }

  useEffect(() => { listarContinentes().then((r) => setContinentes(Array.isArray(r) ? r : [])).catch(() => {}); }, []);

  const tabla = useTablaServidor({
    recurso: "paises",
    etiqueta: "países",
    filtrosIniciales: VACIOS,
    cargar: buscarPaisesPagina,
  });
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };
  const activos = [
    tabla.filtros.filtro && { clave: "filtro", texto: tabla.filtros.filtro },
    tabla.filtros.estado && { clave: "estado", texto: ESTADOS.find((e) => e.value === tabla.filtros.estado).label },
  ].filter(Boolean);
  const refrescar = () => { ["paises", "aeropuertos", "eventos-aeropuerto"].forEach(invalidarPaginado); invalidarCatalogo(CATALOGO_PAISES); revisarProcesos(); };
  const { usuario } = useAuth();
  const { procesos } = useTareas();
  const soloLectura = esSoloLectura(usuario);
  const faltaDe = (p) => procesos.find((x) => x.clave === `pais:${p.nombre}`)?.detalle;
  const reactivar = (p) => conTarea({ titulo: "Reactivando país", detalle: `Se está reactivando ${p.nombre}.`, tituloOk: "País reactivado", tituloError: "No se pudo reactivar el país", fallo: `${p.nombre} no se reactivó`, despues: () => { olvidarProceso(`pais:${p.nombre}`); refrescar(); } }, () => reactivarPais(p.nombre)).catch(() => {});

  const columnas = [
    { label: "País", key: "nombre", render: (p) => <span className="codigo">{p.nombre}</span> },
    { label: "Continente", key: "continente" },
    { label: "Huso horario", key: "husoHorario", render: (p) => husoTexto(p.husoHorario) },
    { label: "Aeropuertos", key: "cantidadAeropuertos", alinear: "derecha", render: (p) => (p.cantidadAeropuertos ? <Etiqueta tono="info">{p.cantidadAeropuertos}</Etiqueta> : <span className="tenue">0</span>) },
    { label: "Estado", key: "estado", render: (p) => <EstadoBaja estado={p.estado} detalle={faltaDe(p)} /> },
    ...(soloLectura ? [] : [{
      label: "", key: "acciones", alinear: "derecha",
      render: (p) => (p.estado === "EN_BAJA" ? <BotonServidor type="button" className="accion-tabla" onClick={() => reactivar(p)}>Deshacer</BotonServidor>
        : p.estado === "INACTIVO" ? (
          <>
            <BotonServidor type="button" className="accion-tabla" onClick={() => reactivar(p)}>Reactivar</BotonServidor>
            <BotonServidor type="button" className="accion-tabla accion-tabla--peligro" disabled={p.cantidadAeropuertos > 0} title={p.cantidadAeropuertos > 0 ? "Elimina antes sus aeropuertos" : undefined} onClick={() => setModal({ eliminar: p })}>Eliminar</BotonServidor>
          </>
        ) : <BotonServidor type="button" className="accion-tabla accion-tabla--peligro" onClick={() => setModal({ desactivar: p })}>Desactivar</BotonServidor>),
    }]),
  ];

  return (
    <PaginaGestion
      titulo="Países"
      descripcion="Países soportados por el sistema. Cada usuario y cada aeropuerto pertenece a uno; su huso horario define la hora que ve el usuario."
      acciones={soloLectura ? null : <BotonServidor type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar país</BotonServidor>}
    >
      <BarraFiltros
        onRecargar={tabla.recargar} recargando={tabla.recargando}
        busqueda={tabla.texto} onBusqueda={tabla.cambiarTexto} onBuscar={tabla.aplicarTexto} onLimpiarBusqueda={tabla.limpiarTexto}
        placeholder="Buscar país"
        abierto={panel} onAlternar={() => { setBorrador(tabla.filtros); setPanel((v) => !v); }}
        activos={activos} onQuitar={(k) => aplicar({ ...tabla.filtros, [k]: "" })} onLimpiar={() => aplicar(VACIOS)} onAplicar={() => aplicar()}
      >
        <Campo label="Continente">
          <select value={borrador.filtro} onChange={(e) => setBorrador({ ...borrador, filtro: e.target.value })}>
            <option value="">Todos</option>
            {continentes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Campo>
        <Campo label="Estado" ancho="seg"><Segmentado nombre="Estado" opciones={ESTADOS} value={borrador.estado} onChange={(v) => setBorrador({ ...borrador, estado: v })} /></Campo>
      </BarraFiltros>
      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} clave="nombre" vacio="No hay países con estos filtros." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />

      {modal === "registrar" && <RegistrarPais continentes={continentes} onCerrar={() => setModal(null)} onListo={() => { setModal(null); refrescar(); }} />}
      {modal?.desactivar && (
        <ConfirmarBaja
          titulo={`Desactivar ${modal.desactivar.nombre}`}
          descripcion={modal.desactivar.cantidadAeropuertos > 0
            ? "Se registra el cierre de todos sus aeropuertos. Cada uno se cierra cuando terminan los envíos ya aceptados, y con el último el país queda desactivado. Puedes deshacerlo mientras tanto."
            : "Ya no se podrá elegir para usuarios ni aeropuertos nuevos. Los usuarios que ya lo tienen lo conservan. Puedes reactivarlo cuando quieras."}
          cambios={[
            { campo: "País", antes: modal.desactivar.nombre, despues: "Desactivado" },
            ...(modal.desactivar.cantidadAeropuertos > 0 ? [{ campo: "Aeropuertos", antes: `${modal.desactivar.cantidadAeropuertos} abiertos o por cerrar`, despues: "Cerrados" }] : []),
          ]}
          onCerrar={() => setModal(null)}
          onConfirmar={() => {
            const p = modal.desactivar;
            setModal(null);
            conTarea({ titulo: "Desactivando país", detalle: `Se está desactivando ${p.nombre}.`, tituloOk: "Baja del país registrada", tituloError: "No se pudo desactivar el país", fallo: `${p.nombre} no se desactivó`, despues: refrescar }, () => desactivarPais(p.nombre)).catch(() => {});
          }} />
      )}
      {modal?.eliminar && (
        <Confirmacion titulo={`Eliminar ${modal.eliminar.nombre}`} accion="Eliminar país" peligro
          mensaje="Sale de la lista, su nombre queda libre y no se puede deshacer. Sus datos se borran cuando ningún usuario ni aeropuerto lo mencione."
          onCerrar={() => setModal(null)}
          onConfirmar={() => { const p = modal.eliminar; setModal(null); conTarea({ titulo: "Eliminando país", detalle: `Se está eliminando ${p.nombre}.`, tituloOk: "País eliminado", tituloError: "No se pudo eliminar el país", fallo: `${p.nombre} no se eliminó`, despues: refrescar }, () => eliminarPais(p.nombre)).catch(() => {}); }} />
      )}
    </PaginaGestion>
  );
}

function RegistrarPais({ continentes, onCerrar, onListo }) {
  const notify = useNotify();
  const [nombre, setNombre] = useState("");
  const [huso, setHuso] = useState("-5");
  const [continente, setContinente] = useState(continentes[0] ?? "");
  useEffect(() => { if (!continente && continentes[0]) setContinente(continentes[0]); }, [continentes, continente]);
  const [nuevoContinente, setNuevoContinente] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const esNuevo = continente === "__nuevo";

  const registrar = async () => {
    const cont = esNuevo ? nuevoContinente.trim() : continente;
    if (!nombre.trim()) return setError("Escribe el nombre del país.");
    if (!cont) return setError("Elige o escribe el continente.");
    setEnviando(true);
    setError(null);
    try {
      await registrarPais({ nombre: nombre.trim(), husoHorario: Number(huso), continente: cont });
      notify("success", "País registrado", `${nombre.trim()} se registró correctamente.`);
      onListo();
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  return (
    <Modal titulo="Registrar país" onCerrar={onCerrar} bloqueado={enviando}
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <BotonServidor type="button" className="boton boton--primario" onClick={registrar} disabled={enviando}>{enviando ? "Registrando..." : "Registrar país"}</BotonServidor>
      </>}>
      <div className="campos">
        <Campo req label="Nombre" ancho="completo"><input value={nombre} maxLength={30} onChange={(e) => setNombre(e.target.value)} placeholder="p. ej. Ecuador" /></Campo>
        <Campo req label="Huso horario">
          <select value={huso} onChange={(e) => setHuso(e.target.value)}>
            {Array.from({ length: 27 }, (_, i) => i - 12).map((h) => <option key={h} value={h}>{husoTexto(h)}</option>)}
          </select>
        </Campo>
        <Campo req label="Continente">
          <select value={continente} onChange={(e) => setContinente(e.target.value)}>
            {continentes.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="__nuevo">Otro continente...</option>
          </select>
        </Campo>
        {esNuevo && <Campo req label="Nombre del continente nuevo" ancho="completo"><input value={nuevoContinente} maxLength={30} onChange={(e) => setNuevoContinente(e.target.value)} /></Campo>}
      </div>
      {error && <p className="modal2__error" role="alert">{error}</p>}
    </Modal>
  );
}
