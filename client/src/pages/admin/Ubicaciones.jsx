import React, { useEffect, useState } from "react";
import { BarraFiltros, Campo, ConfirmarDeshabilitar, Etiqueta, IconoMas, Modal, PaginaGestion, Paginador, Tabla } from "../../components/Gestion/Gestion";
import { buscarPaisesPagina, CATALOGO_PAISES, deshabilitarPais, invalidarCatalogo, listarContinentes } from "../../api/catalogos";
import { registrarPais } from "../../api/importacion";
import { useNotify } from "../../notifications/NotificationContext";
import { useTablaServidor } from "../../paginacion/useTablaServidor";
import { invalidarPaginado } from "../../paginacion/usePaginado";
import { conTarea } from "../../tareas/bus";

const husoTexto = (h) => `UTC${h >= 0 ? "+" : "−"}${Math.abs(h)}`;
const VACIOS = { filtro: "" };

// Países soportados (cada usuario y cada aeropuerto pertenecen a uno). Búsqueda y paginación en la BD.
export default function Ubicaciones() {
  const notify = useNotify();
  const [continentes, setContinentes] = useState([]);
  const [borrador, setBorrador] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { deshabilitar }

  useEffect(() => { listarContinentes().then((r) => setContinentes(Array.isArray(r) ? r : [])).catch(() => {}); }, []);

  const tabla = useTablaServidor({
    recurso: "paises",
    etiqueta: "países",
    filtrosIniciales: VACIOS,
    cargar: buscarPaisesPagina,
    onError: (e) => notify("danger", e.message),
  });
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };
  const activos = tabla.filtros.filtro ? [{ clave: "filtro", texto: tabla.filtros.filtro }] : [];
  const refrescar = () => { invalidarPaginado("paises"); invalidarCatalogo(CATALOGO_PAISES); };

  const columnas = [
    { label: "País", key: "nombre", render: (p) => <span className="codigo">{p.nombre}</span> },
    { label: "Continente", key: "continente" },
    { label: "Huso horario", key: "husoHorario", render: (p) => husoTexto(p.husoHorario) },
    { label: "Aeropuertos", key: "cantidadAeropuertos", alinear: "derecha", render: (p) => (p.cantidadAeropuertos ? <Etiqueta tono="info">{p.cantidadAeropuertos}</Etiqueta> : <span className="tenue">0</span>) },
    {
      label: "", key: "acciones", alinear: "derecha",
      render: (p) => (
        <button type="button" className="accion-tabla accion-tabla--peligro" disabled={p.cantidadAeropuertos > 0}
          title={p.cantidadAeropuertos > 0 ? "Tiene aeropuertos habilitados: deshabilítalos primero" : undefined}
          onClick={() => setModal({ deshabilitar: p })}>Deshabilitar</button>
      ),
    },
  ];

  return (
    <PaginaGestion
      titulo="Países"
      descripcion="Países soportados por el sistema. Cada usuario y cada aeropuerto pertenece a uno; su huso horario define la hora que ve el usuario."
      acciones={<button type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar país</button>}
    >
      <BarraFiltros
        onRecargar={tabla.recargar} recargando={tabla.recargando}
        busqueda={tabla.texto} onBusqueda={tabla.cambiarTexto} onBuscar={tabla.aplicarTexto} onLimpiarBusqueda={tabla.limpiarTexto}
        placeholder="Buscar país"
        abierto={panel} onAlternar={() => { setBorrador(tabla.filtros); setPanel((v) => !v); }}
        activos={activos} onQuitar={() => aplicar(VACIOS)} onLimpiar={() => aplicar(VACIOS)} onAplicar={() => aplicar()}
      >
        <Campo label="Continente">
          <select value={borrador.filtro} onChange={(e) => setBorrador({ filtro: e.target.value })}>
            <option value="">Todos</option>
            {continentes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Campo>
      </BarraFiltros>
      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} clave="nombre" vacio="No hay países con estos filtros." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />

      {modal === "registrar" && <RegistrarPais continentes={continentes} onCerrar={() => setModal(null)} onListo={() => { setModal(null); refrescar(); }} />}
      {modal?.deshabilitar && (
        <ConfirmarDeshabilitar
          titulo={`Deshabilitar ${modal.deshabilitar.nombre}`}
          descripcion="El país deja de aparecer y ya no se podrá elegir para usuarios ni aeropuertos. No se puede deshacer; su nombre queda libre para registrar otro."
          cambios={[
            { campo: "País", antes: modal.deshabilitar.nombre, despues: "Deshabilitado" },
            { campo: "Continente", antes: modal.deshabilitar.continente, despues: "—" },
          ]}
          onCerrar={() => setModal(null)}
          onConfirmar={() => {
            const p = modal.deshabilitar;
            setModal(null);
            conTarea({ titulo: `Deshabilitando ${p.nombre}`, despues: refrescar }, () => deshabilitarPais(p.nombre)).catch(() => {});
          }} />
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
      notify("success", `País ${nombre.trim()} registrado.`);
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
        <button type="button" className="boton boton--primario" onClick={registrar} disabled={enviando}>{enviando ? "Registrando..." : "Registrar país"}</button>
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
