import React, { useEffect, useMemo, useState } from "react";
import { BotonServidor } from "../../../servidor/Servidor";
import {
  BarraFiltros, Campo, Confirmacion, Etiqueta, IconoMas, Modal, ModoRegistro, OmitirErrores, PaginaGestion, Paginador, Segmentado, Selector, Tabla, ZonaArchivo, capaLimiteImportaciones,
} from "../../../components/Gestion/Gestion";
import { useTablaServidor } from "../../../paginacion/useTablaServidor";
import { conTarea, cancelacionDe } from "../../../tareas/bus";
import { cancelarPedido, filtrarPedidosPagina, listarClientes, obtenerParametros, useAeropuertos } from "../../../api/catalogos";
import { useTareas } from "../../../tareas/TareasContext";
import { invalidarPaginado } from "../../../paginacion/usePaginado";
import { useImportaciones } from "../../../importaciones/ImportacionesContext";
import { registrarPedido, TIPO_ARCHIVO } from "../../../api/importacion";
import { useNotify } from "../../../notifications/NotificationContext";
import { fechaServerALocal, formatFecha, fromInputs, toInputDate, toInputTime, toServerDateTime } from "../../../utils/fechas";
import { zonaCorta } from "../../../utils/zona";
import { TAMANIO_CATALOGO } from "../../../config";
import { useAuth } from "../../../auth/AuthContext";

const VACIOS = { tipoEscenario: "", codCliente: "", codDestino: "", fueAtendido: "", fecha: "", hora: "" };
const ESCENARIOS = [{ value: "", label: "Todos" }, { value: "OPERACION", label: "Operación" }, { value: "SIMULACION", label: "Simulación" }];
const PLANIFICADO = [{ value: "", label: "Todos" }, { value: "SI", label: "Sí" }, { value: "NO", label: "No" }];
const ETIQUETA_ESTADO = { ACTIVO: ["info", "Activo"], CANCELADO: ["neutro", "Cancelado"], CANCELADO_POR_ERROR: ["alerta", "No atendido"] };

// El server busca el código con LIKE, filtra cliente con "=", destino con "empieza por" y fecha con ">="
const aModelo = (f) => ({
  codigo: f.texto?.trim() || null,
  tipoEscenario: f.tipoEscenario || null,
  codCliente: f.codCliente.trim() || null,
  codDestino: f.codDestino.trim().toUpperCase() || null,
  fueAtendido: f.fueAtendido === "" ? null : f.fueAtendido === "SI",
  fechaHoraGeneracion: f.fecha ? toServerDateTime(fromInputs(f.fecha, f.hora || "00:00")) : null,
  fechaHoraExpiracion: null,
});

function chips(f) {
  const c = [];
  if (f.tipoEscenario) c.push({ clave: "tipoEscenario", texto: f.tipoEscenario === "OPERACION" ? "Operación" : "Simulación" });
  if (f.codCliente.trim()) c.push({ clave: "codCliente", texto: `Cliente ${f.codCliente.trim()}` });
  if (f.codDestino.trim()) c.push({ clave: "codDestino", texto: `Destino ${f.codDestino.trim().toUpperCase()}` });
  if (f.fueAtendido) c.push({ clave: "fueAtendido", texto: f.fueAtendido === "SI" ? "Planificados" : "Sin planificar" });
  if (f.fecha) c.push({ clave: "fecha", texto: `Desde ${f.fecha.split("-").reverse().join("/")} ${f.hora || "00:00"}` });
  return c;
}

export default function Pedidos() {
  const { iniciar } = useImportaciones();
  const [filtros, setFiltros] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { cancelar }

  const set = (k, v) => setFiltros((f) => ({ ...f, [k]: v }));

  // Paginación desde el servidor (10 por página, bloques de 30) con búsqueda del código en la BD
  const tabla = useTablaServidor({
    recurso: "pedidos",
    etiqueta: "pedidos",
    filtrosIniciales: VACIOS,
    cargar: (consulta, pag, tam) => filtrarPedidosPagina(aModelo(consulta), pag, tam),
  });
  const aplicados = tabla.filtros;

  const aplicar = (f = filtros) => { tabla.setFiltros(f); setFiltros(f); setPanel(false); };
  const limpiar = () => aplicar(VACIOS);
  const quitar = (clave) => aplicar({ ...aplicados, [clave]: VACIOS[clave], ...(clave === "fecha" ? { hora: "" } : {}) });

  const columnas = [
    { label: "Código", key: "codigo", render: (p) => <span className="codigo">{p.codigo}</span> },
    { label: "Escenario", key: "tipoEscenario", render: (p) => <Etiqueta tono={p.tipoEscenario === "OPERACION" ? "ambar" : "neutro"}>{p.tipoEscenario === "OPERACION" ? "Operación" : "Simulación"}</Etiqueta> },
    { label: "Cliente", key: "codCliente" },
    { label: "Destino", key: "codDestino" },
    { label: "Cantidad", key: "cantidadSolicitada", alinear: "derecha" },
    { label: `Generado (${zonaCorta()})`, key: "fechaHoraGeneracion", render: (p) => fechaServerALocal(p.fechaHoraGeneracion) },
    { label: `Plazo (${zonaCorta()})`, key: "fechaHoraExpiracion", render: (p) => (p.fechaHoraExpiracion ? fechaServerALocal(p.fechaHoraExpiracion) : <span className="tenue">—</span>) },
    { label: "Planificado", key: "fueAtendido", render: (p) => (p.fueAtendido ? <Etiqueta tono="ok">Sí</Etiqueta> : <Etiqueta tono="aviso">No</Etiqueta>) },
    { label: "Estado", key: "estado", render: (p) => { if (p.cancelacionSolicitada) return <Etiqueta tono="aviso">Cancelación en proceso</Etiqueta>; const [t, l] = ETIQUETA_ESTADO[p.estado] ?? ["neutro", p.estado]; return <Etiqueta tono={t}>{l}</Etiqueta>; } },
    {
      label: "", key: "acciones", alinear: "derecha",
      // Lo decide el server: hasta X horas antes de su primer vuelo (Parámetros)
      render: (p) => (p.cancelable
        ? <BotonServidor type="button" className="accion-tabla accion-tabla--peligro" onClick={() => setModal({ cancelar: p })}>Cancelar</BotonServidor>
        : null),
    },
  ];

  return (
    <PaginaGestion
      titulo="Pedidos"
      descripcion="Pedidos de operación y de simulación. Los de operación se pueden cancelar hasta poco antes de su primer vuelo."
      acciones={<BotonServidor type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar pedidos</BotonServidor>}
    >
      <BarraFiltros
        onRecargar={tabla.recargar} recargando={tabla.recargando}
        busqueda={tabla.texto} onBusqueda={tabla.cambiarTexto} onBuscar={tabla.aplicarTexto} onLimpiarBusqueda={tabla.limpiarTexto}
        placeholder="Buscar por código"
        abierto={panel}
        onAlternar={() => { setFiltros(aplicados); setPanel((v) => !v); }}
        activos={chips(aplicados)}
        onQuitar={quitar}
        onLimpiar={limpiar}
        onAplicar={() => aplicar()}
      >
        <Campo label="Escenario" ancho="seg"><Segmentado nombre="Escenario" opciones={ESCENARIOS} value={filtros.tipoEscenario} onChange={(v) => set("tipoEscenario", v)} /></Campo>
        <Campo label="Cliente"><input placeholder="Código exacto" value={filtros.codCliente} onChange={(e) => set("codCliente", e.target.value)} /></Campo>
        <Campo label="Destino"><input placeholder="Empieza por, p. ej. SK" value={filtros.codDestino} onChange={(e) => set("codDestino", e.target.value)} /></Campo>
        <Campo label="Planificado" ancho="seg"><Segmentado nombre="Planificado" opciones={PLANIFICADO} value={filtros.fueAtendido} onChange={(v) => set("fueAtendido", v)} /></Campo>
        <Campo label={`Generado desde (${zonaCorta()})`} ancho="par">
          <div className="campo__par">
            <input type="date" aria-label="Fecha" value={filtros.fecha} onChange={(e) => set("fecha", e.target.value)} />
            <input type="time" aria-label="Hora" value={filtros.hora} onChange={(e) => set("hora", e.target.value)} disabled={!filtros.fecha} />
          </div>
        </Campo>
      </BarraFiltros>

      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} vacio="No hay pedidos con estos filtros." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />

      {modal === "registrar" && (
        <RegistrarPedidosModal
          onCerrar={() => setModal(null)}
          onListo={() => { setModal(null); invalidarPaginado("pedidos"); }}
          onImportar={(archivos, request) => {
            setModal(null);
            archivos.forEach((archivo) => iniciar({ archivo, request, tipo: "PEDIDOS" }));
          }}
        />
      )}

      {modal?.cancelar && (
        <Confirmacion
          titulo={`Cancelar el pedido ${modal.cancelar.codigo}`}
          mensaje="El espacio que tenía en los vuelos queda libre y el pedido deja de aparecer en la tabla. Si la operación se está replanificando, se cancela en cuanto termine. No se puede deshacer."
          accion="Cancelar pedido"
          peligro
          onCerrar={() => setModal(null)}
          onConfirmar={() => {
            const p = modal.cancelar;
            setModal(null);
            conTarea({ ...cancelacionDe(p.codigo), despues: () => invalidarPaginado("pedidos") }, () => cancelarPedido(p.codigo)).catch(() => {});
          }}
        />
      )}
    </PaginaGestion>
  );
}

// ---------- Un pedido o un archivo, de operación o de simulación ----------
function RegistrarPedidosModal({ onCerrar, onListo, onImportar }) {
  const notify = useNotify();
  const [modo, setModo] = useState("manual");
  const [escenario, setEscenario] = useState("OPERACION");
  const { datos: aeropuertos } = useAeropuertos();
  const { cupoImportaciones, maxImportaciones } = useTareas();
  const { usuario } = useAuth();
  const [omitirErrores, setOmitirErrores] = useState(false);
  const [clientes, setClientes] = useState([]);
  const [maximo, setMaximo] = useState(999);
  const [codCliente, setCodCliente] = useState(null);
  const [codClienteSim, setCodClienteSim] = useState("");
  const [codDestino, setCodDestino] = useState(null);
  const [cantidad, setCantidad] = useState("");
  const ahora = Date.now();
  const [fecha, setFecha] = useState(toInputDate(ahora));
  const [hora, setHora] = useState(toInputTime(ahora));
  const [archivos, setArchivos] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    listarClientes(0, TAMANIO_CATALOGO).then((lista) => {
      setClientes(lista);
      if (lista.length === 1) setCodCliente(lista[0].codigo); // en la demo solo hay un cliente
    }).catch(() => {});
    obtenerParametros().then((p) => setMaximo(p?.maxProductosPedido ?? 999)).catch(() => {});
  }, []);

  const opcionesAeropuertos = useMemo(() => aeropuertos.map((a) => ({ value: a.codigo, label: `${a.codigo} · ${a.ciudad}`, detalle: a.esSede ? "Sede" : a.pais })), [aeropuertos]);
  const opcionesClientes = useMemo(() => clientes.map((c) => ({ value: c.codigo, label: `${c.codigo} · ${c.nombres} ${c.apellidos ?? ""}`.trim(), detalle: c.correo })), [clientes]);
  const destino = aeropuertos.find((a) => a.codigo === codDestino);
  const esOperacion = modo === "manual" && escenario === "OPERACION";

  const registrarUno = async () => {
    const n = Number(cantidad);
    const cliente = esOperacion ? codCliente : codClienteSim.trim();
    if (!cliente) return setError(esOperacion ? "Elige el cliente." : "Escribe el código del cliente simulado.");
    if (!esOperacion && !/^\d{7}$/.test(cliente)) return setError("El cliente simulado es un código de 7 dígitos, p. ej. 0000102.");
    if (!codDestino) return setError("Elige el destino.");
    if (!Number.isInteger(n) || n < 1 || n > maximo) return setError(`La cantidad debe estar entre 1 y ${maximo}.`);
    const generacion = esOperacion ? Date.now() : fromInputs(fecha, hora);
    if (generacion == null) return setError("Indica la fecha y hora de generación.");
    setEnviando(true);
    setError(null);
    try {
      await registrarPedido({ codCliente: cliente, codDestino, cantidadSolicitada: n, fechaHoraGeneracion: toServerDateTime(generacion), tipoEscenario: escenario });
      notify("success", "Pedido registrado", destino?.esSede && esOperacion ? `El pedido a ${codDestino} se registró y se entregó en la sede.` : `El pedido a ${codDestino} se registró correctamente.`);
      onListo();
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  const importar = () => {
    if (!archivos.length) return setError("Elige al menos un archivo.");
    // Por archivo solo se cargan pedidos de simulación (los de operación se registran uno a uno)
    onImportar(archivos, { tipoArchivo: TIPO_ARCHIVO.PEDIDOS, tipoEscenario: "SIMULACION", omitirErrores });
  };

  return (
    <Modal
      capa={capaLimiteImportaciones(cupoImportaciones, maxImportaciones)}
      titulo="Registrar pedidos"
      descripcion="Operación: uno a uno. Simulación: uno a uno o por archivo."
      onCerrar={onCerrar}
      bloqueado={enviando}
      ancho="ancho"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <BotonServidor type="button" className="boton boton--primario" disabled={enviando} onClick={() => (modo === "manual" ? registrarUno() : importar())}>
          {modo === "manual" ? (enviando ? "Registrando..." : "Registrar pedido") : archivos.length > 1 ? `Importar ${archivos.length} archivos` : "Importar archivo"}
        </BotonServidor>
      </>}
    >
      {/* Primero el escenario: operación solo se registra a mano; simulación permite Manual o Archivo */}
      <Segmentado completo nombre="Escenario" opciones={[{ value: "OPERACION", label: "Operación" }, { value: "SIMULACION", label: "Simulación" }]} value={escenario}
        onChange={(v) => { setEscenario(v); setError(null); if (v === "OPERACION") setModo("manual"); }} />
      {escenario === "SIMULACION" && <ModoRegistro value={modo} onChange={(v) => { setModo(v); setError(null); }} />}

      {modo === "manual" ? (
        <div className="campos">
          {esOperacion ? (
            <Campo req label="Cliente" ancho="completo">
              <Selector opciones={opcionesClientes} value={codCliente} onChange={setCodCliente} placeholder="Busca por código, nombre o correo" />
            </Campo>
          ) : (
            <Campo req label="Cliente simulado" hint="No existe en la base: se crea en memoria durante la simulación.">
              <input inputMode="numeric" maxLength={7} placeholder="7 dígitos, p. ej. 0000102" value={codClienteSim} onChange={(e) => /^\d*$/.test(e.target.value) && setCodClienteSim(e.target.value)} />
            </Campo>
          )}
          <Campo req label="Destino">
            <Selector opciones={opcionesAeropuertos} value={codDestino} onChange={setCodDestino} placeholder="Busca un aeropuerto" />
          </Campo>
          <Campo req label="Cantidad de paquetes" hint={`Entre 1 y ${maximo}`}>
            <input inputMode="numeric" maxLength={3} value={cantidad} onChange={(e) => /^\d*$/.test(e.target.value) && setCantidad(e.target.value)} />
          </Campo>
          {esOperacion ? (
            <Campo label="Fecha de generación" hint={`Se registra con la hora actual (${zonaCorta()}).`}>
              <input value={formatFecha(ahora)} disabled />
            </Campo>
          ) : (
            <>
              <Campo req label={`Fecha de generación (${zonaCorta()})`}><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></Campo>
              <Campo req label="Hora"><input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></Campo>
            </>
          )}
          {esOperacion && destino?.esSede && <p className="modal2__nota campo--completo">El destino es una sede: el pedido se entrega al instante.</p>}
        </div>
      ) : (
        <>
          <ZonaArchivo
            maxMb={usuario?.esDemo ? 1 : undefined}
            archivos={archivos}
            onArchivos={setArchivos}
            max={cupoImportaciones}
            ayuda="Pedidos de simulación. Una línea por pedido: NNNNNNNNN-AAAAMMDD-HH-MM-DEST-CANT-CLIENTE (hora local del destino). El cliente es un código de 7 dígitos."
          />
          <OmitirErrores activo={omitirErrores} onChange={setOmitirErrores} />
        </>
      )}
      {error && <p className="modal2__error" role="alert">{error}</p>}
    </Modal>
  );
}
