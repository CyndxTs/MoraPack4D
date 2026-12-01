import React, { useEffect, useMemo, useState } from "react";
import {
  BarraFiltros, Campo, Confirmacion, Etiqueta, IconoMas, Interruptor, Modal, PaginaGestion, Paginador, Segmentado, Selector, Tabla, ZonaArchivo,
} from "../../../components/Gestion/Gestion";
import { cancelarPedido, filtrarPedidosPagina, listarClientes, useAeropuertos } from "../../../api/catalogos";
import { useTareas } from "../../../tareas/TareasContext";
import { invalidarPaginado, usePaginado } from "../../../paginacion/usePaginado";
import { useImportaciones } from "../../../importaciones/ImportacionesContext";
import { registrarPedido, TIPO_ARCHIVO } from "../../../api/importacion";
import { useNotify } from "../../../notifications/NotificationContext";
import { fechaServerALocal, formatFecha, fromInputs, toInputDate, toInputTime, toServerDateTime } from "../../../utils/fechas";
import { zonaCorta, zonaLarga } from "../../../utils/zona";
import { TAMANIO_CATALOGO } from "../../../config";

const VACIOS = { codigo: "", tipoEscenario: "", codCliente: "", codDestino: "", fueAtendido: "", fecha: "", hora: "" };
const ESCENARIOS = [{ value: "", label: "Todos" }, { value: "OPERACION", label: "Operación" }, { value: "SIMULACION", label: "Simulación" }];
const ETIQUETA_ESTADO = { ACTIVO: ["info", "Activo"], CANCELADO: ["neutro", "Cancelado"], CANCELADO_POR_ERROR: ["alerta", "Cancelado por error"] };

// El server filtra con "=" (código, cliente), "empieza por" (destino) y ">=" (fecha de generación)
const aModelo = (f) => ({
  codigo: f.codigo.trim() || null,
  tipoEscenario: f.tipoEscenario || null,
  codCliente: f.codCliente.trim() || null,
  codDestino: f.codDestino.trim().toUpperCase() || null,
  fueAtendido: f.fueAtendido === "" ? null : f.fueAtendido === "SI",
  fechaHoraGeneracion: f.fecha ? toServerDateTime(fromInputs(f.fecha, f.hora || "00:00")) : null,
  fechaHoraExpiracion: null,
});

function chips(f) {
  const c = [];
  if (f.codigo.trim()) c.push({ clave: "codigo", texto: `Código ${f.codigo.trim()}` });
  if (f.tipoEscenario) c.push({ clave: "tipoEscenario", texto: f.tipoEscenario === "OPERACION" ? "Operación" : "Simulación" });
  if (f.codCliente.trim()) c.push({ clave: "codCliente", texto: `Cliente ${f.codCliente.trim()}` });
  if (f.codDestino.trim()) c.push({ clave: "codDestino", texto: `Destino ${f.codDestino.trim().toUpperCase()}` });
  if (f.fueAtendido) c.push({ clave: "fueAtendido", texto: f.fueAtendido === "SI" ? "Planificados" : "Sin planificar" });
  if (f.fecha) c.push({ clave: "fecha", texto: `Desde ${f.fecha.split("-").reverse().join("/")} ${f.hora || "00:00"}` });
  return c;
}

export default function Pedidos() {
  const notify = useNotify();
  const { iniciar } = useImportaciones();
  const [filtros, setFiltros] = useState(VACIOS);
  const [aplicados, setAplicados] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { cancelar }

  const set = (k, v) => setFiltros((f) => ({ ...f, [k]: v }));

  // Paginación desde el servidor por bloques de 3 páginas, con memoria en la sesión
  const { filas: pedidos, pagina, setPagina, hayMas, totalPaginas, total, cargando, recargar } = usePaginado({
    recurso: "pedidos",
    filtros: aplicados,
    cargarBloque: (pag, tam) => filtrarPedidosPagina(aModelo(aplicados), pag, tam),
    onError: (e) => notify("danger", e.message),
  });

  const aplicar = (f = filtros) => { setAplicados(f); setFiltros(f); setPanel(false); };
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
    { label: "Estado", key: "estado", render: (p) => { const [t, l] = ETIQUETA_ESTADO[p.estado] ?? ["neutro", p.estado]; return <Etiqueta tono={t}>{l}</Etiqueta>; } },
    {
      label: "", key: "acciones", alinear: "derecha",
      render: (p) => (p.tipoEscenario === "OPERACION" && p.estado === "ACTIVO"
        ? <button type="button" className="accion-tabla accion-tabla--peligro" onClick={() => setModal({ cancelar: p })}>Cancelar</button>
        : null),
    },
  ];

  return (
    <PaginaGestion
      titulo="Pedidos"
      descripcion="Pedidos de operación y de simulación. Los de operación activos se pueden cancelar mientras ningún vuelo haya despegado."
      onRecargar={recargar}
      recargando={cargando}
      acciones={<button type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar pedidos</button>}
    >
      <BarraFiltros
        busqueda={filtros.codigo}
        onBusqueda={(v) => set("codigo", v)}
        placeholder="Buscar por código exacto (Enter)"
        abierto={panel}
        onAlternar={() => setPanel((v) => !v)}
        activos={chips(aplicados)}
        onQuitar={quitar}
        onLimpiar={limpiar}
        onAplicar={() => aplicar()}
        resumen={total != null ? `${total.toLocaleString("es-PE")} pedidos` : null}
      >
        <Campo label="Escenario"><Segmentado nombre="Escenario" opciones={ESCENARIOS} value={filtros.tipoEscenario} onChange={(v) => set("tipoEscenario", v)} /></Campo>
        <Campo label="Cliente"><input placeholder="Código exacto" value={filtros.codCliente} onChange={(e) => set("codCliente", e.target.value)} /></Campo>
        <Campo label="Destino"><input placeholder="Empieza por, p. ej. SK" value={filtros.codDestino} onChange={(e) => set("codDestino", e.target.value)} /></Campo>
        <Campo label="Planificado">
          <select value={filtros.fueAtendido} onChange={(e) => set("fueAtendido", e.target.value)}>
            <option value="">Todos</option><option value="SI">Sí</option><option value="NO">No</option>
          </select>
        </Campo>
        <Campo label={`Generado desde (${zonaCorta()})`}><input type="date" value={filtros.fecha} onChange={(e) => set("fecha", e.target.value)} /></Campo>
        <Campo label="Hora"><input type="time" value={filtros.hora} onChange={(e) => set("hora", e.target.value)} disabled={!filtros.fecha} /></Campo>
      </BarraFiltros>

      <Tabla columnas={columnas} filas={pedidos} cargando={cargando} vacio="No hay pedidos con estos filtros." />
      <Paginador pagina={pagina} total={totalPaginas} hayMas={hayMas} onCambiar={setPagina} />

      {modal === "registrar" && (
        <RegistrarPedidosModal
          onCerrar={() => setModal(null)}
          onListo={() => { setModal(null); invalidarPaginado("pedidos"); }}
          onImportar={(archivos, request) => {
            setModal(null);
            archivos.forEach((archivo) => iniciar({ archivo, request, tipo: "PEDIDOS" }).catch((e) => notify("danger", e.message)));
          }}
        />
      )}

      {modal?.cancelar && (
        <CancelarPedido pedido={modal.cancelar} onCerrar={() => setModal(null)} onListo={() => { setModal(null); recargar(); }} />
      )}
    </PaginaGestion>
  );
}

function CancelarPedido({ pedido, onCerrar, onListo }) {
  const notify = useNotify();
  const [enviando, setEnviando] = useState(false);
  return (
    <Confirmacion
      titulo={`Cancelar el pedido ${pedido.codigo}`}
      mensaje="Solo se puede cancelar si ningún vuelo de su plan ha despegado. Se libera la capacidad reservada en vuelos y aeropuertos. Esta acción no se puede deshacer."
      accion="Cancelar pedido"
      peligro
      enviando={enviando}
      onCerrar={onCerrar}
      onConfirmar={async () => {
        setEnviando(true);
        try {
          await cancelarPedido(pedido.codigo);
          notify("success", `Pedido ${pedido.codigo} cancelado.`);
          onListo();
        } catch (e) {
          notify("danger", e.message);
          setEnviando(false);
        }
      }}
    />
  );
}

// ---------- Un pedido o un archivo, de operación o de simulación ----------
function RegistrarPedidosModal({ onCerrar, onListo, onImportar }) {
  const notify = useNotify();
  const [modo, setModo] = useState("uno");
  const [escenario, setEscenario] = useState("OPERACION");
  const { datos: aeropuertos } = useAeropuertos({ onError: (e) => notify("danger", e.message) });
  const { cupoImportaciones } = useTareas();
  const [omitirRepetidos, setOmitirRepetidos] = useState(true);
  const [clientes, setClientes] = useState([]);
  const [codCliente, setCodCliente] = useState(null);
  const [codClienteSim, setCodClienteSim] = useState("");
  const [codDestino, setCodDestino] = useState(null);
  const [cantidad, setCantidad] = useState("");
  const ahora = Date.now();
  const [fecha, setFecha] = useState(toInputDate(ahora));
  const [hora, setHora] = useState(toInputTime(ahora));
  const [archivos, setArchivos] = useState([]);
  const [desde, setDesde] = useState({ fecha: "", hora: "" });
  const [hasta, setHasta] = useState({ fecha: "", hora: "" });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    listarClientes(0, TAMANIO_CATALOGO).then(setClientes).catch(() => {});
  }, []);

  const opcionesAeropuertos = useMemo(() => aeropuertos.map((a) => ({ value: a.codigo, label: `${a.codigo} · ${a.ciudad}`, detalle: a.esSede ? "Sede" : a.pais })), [aeropuertos]);
  const opcionesClientes = useMemo(() => clientes.map((c) => ({ value: c.codigo, label: `${c.codigo} · ${c.nombres} ${c.apellidos ?? ""}`.trim(), detalle: c.correo })), [clientes]);
  const destino = aeropuertos.find((a) => a.codigo === codDestino);
  const esOperacion = escenario === "OPERACION";

  const registrarUno = async () => {
    const n = Number(cantidad);
    const cliente = esOperacion ? codCliente : codClienteSim.trim();
    if (!cliente) return setError(esOperacion ? "Elige el cliente." : "Escribe el código del cliente simulado.");
    if (!esOperacion && !/^\d{7}$/.test(cliente)) return setError("El cliente simulado es un código de 7 dígitos, p. ej. 0000102.");
    if (!codDestino) return setError("Elige el destino.");
    if (!Number.isInteger(n) || n < 1 || n > 999) return setError("La cantidad debe estar entre 1 y 999.");
    const generacion = esOperacion ? Date.now() : fromInputs(fecha, hora);
    if (generacion == null) return setError("Indica la fecha y hora de generación.");
    setEnviando(true);
    setError(null);
    try {
      await registrarPedido({ codCliente: cliente, codDestino, cantidadSolicitada: n, fechaHoraGeneracion: toServerDateTime(generacion), tipoEscenario: escenario });
      notify("success", destino?.esSede && esOperacion ? "Pedido registrado y entregado en sede." : "Pedido registrado.");
      if (esOperacion) notify("info", "La operación se replanificará automáticamente según los parámetros.");
      onListo();
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  const importar = () => {
    if (!archivos.length) return setError("Elige al menos un archivo.");
    const inicio = desde.fecha ? fromInputs(desde.fecha, desde.hora || "00:00") : null;
    const fin = hasta.fecha ? fromInputs(hasta.fecha, hasta.hora || "23:59") : null;
    if (inicio && fin && fin < inicio) return setError("El fin del rango es anterior al inicio.");
    onImportar(archivos, {
      tipoArchivo: TIPO_ARCHIVO.PEDIDOS,
      tipoEscenario: "SIMULACION",
      omitirRepetidos,
      fechaHoraInicio: inicio ? toServerDateTime(inicio) : null,
      fechaHoraFin: fin ? toServerDateTime(fin) : null,
    });
  };

  return (
    <Modal
      titulo="Registrar pedidos"
      descripcion="Elige el escenario y si cargarás un pedido o un archivo."
      onCerrar={onCerrar}
      bloqueado={enviando}
      ancho="ancho"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <button type="button" className="boton boton--primario" disabled={enviando} onClick={() => (modo === "uno" ? registrarUno() : importar())}>
          {modo === "uno" ? (enviando ? "Registrando..." : "Registrar pedido") : archivos.length > 1 ? `Importar ${archivos.length} archivos` : "Importar archivo"}
        </button>
      </>}
    >
      <div className="modal2__fila">
        <Segmentado nombre="Escenario" opciones={[{ value: "OPERACION", label: "Operación" }, { value: "SIMULACION", label: "Simulación" }]} value={escenario}
          onChange={(v) => { setEscenario(v); setError(null); if (v === "OPERACION") setModo("uno"); }} />
        {/* Por archivo solo se cargan pedidos de simulación; los de operación se registran uno a uno */}
        {!esOperacion && <Segmentado nombre="Modo" opciones={[{ value: "uno", label: "Un pedido" }, { value: "archivo", label: "Archivo" }]} value={modo} onChange={(v) => { setModo(v); setError(null); }} />}
      </div>

      {modo === "uno" ? (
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
          <Campo req label="Cantidad de paquetes" hint="Entre 1 y 999">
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
            archivos={archivos}
            onArchivos={setArchivos}
            max={cupoImportaciones}
            ayuda="Pedidos de simulación. Una línea por pedido: NNNNNNNNN-AAAAMMDD-HH-MM-DEST-CANT-CLIENTE (hora local del destino). El cliente es un código de 7 dígitos."
          />
          <Interruptor etiqueta="Omitir repetidos" descripcion="Salta los pedidos cuyo código ya existe en simulación (o se repite en el archivo). Si lo apagas, un repetido cancela la importación." activo={omitirRepetidos} onChange={setOmitirRepetidos} />
          <span className="modal2__subtitulo">Solo pedidos generados en este rango ({zonaLarga()})</span>
          <div className="campos">
            <Campo opc label="Desde"><input type="date" value={desde.fecha} onChange={(e) => setDesde({ ...desde, fecha: e.target.value })} /></Campo>
            <Campo label="Hora"><input type="time" value={desde.hora} onChange={(e) => setDesde({ ...desde, hora: e.target.value })} disabled={!desde.fecha} /></Campo>
            <Campo opc label="Hasta"><input type="date" value={hasta.fecha} onChange={(e) => setHasta({ ...hasta, fecha: e.target.value })} /></Campo>
            <Campo label="Hora"><input type="time" value={hasta.hora} onChange={(e) => setHasta({ ...hasta, hora: e.target.value })} disabled={!hasta.fecha} /></Campo>
          </div>
        </>
      )}
      {error && <p className="modal2__error" role="alert">{error}</p>}
    </Modal>
  );
}
