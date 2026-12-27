import React, { useEffect, useMemo, useState } from "react";
import { BotonServidor } from "../../../servidor/Servidor";
import {
  BarraFiltros, Campo, ConfirmarBaja, Etiqueta, IconoMas, Modal, ModoRegistro, OmitirErrores, Paginador, Segmentado, Selector, Tabla, ZonaArchivo, capaLimiteImportaciones,
} from "../../../components/Gestion/Gestion";
import { buscarEventosPagina, buscarPlanesPagina, anularEvento, useAeropuertos } from "../../../api/catalogos";
import { useTareas } from "../../../tareas/TareasContext";
import { invalidarPaginado } from "../../../paginacion/usePaginado";
import { useTablaServidor } from "../../../paginacion/useTablaServidor";
import { useImportaciones } from "../../../importaciones/ImportacionesContext";
import { registrarEvento, TIPO_ARCHIVO } from "../../../api/importacion";
import { useNotify } from "../../../notifications/NotificationContext";
import { fechaServerALocal, fromInputs, horaUTCALocal, parseServerDateTime, toInputDate, toServerDateTime } from "../../../utils/fechas";
import { zonaCorta, zonaLarga } from "../../../utils/zona";
import { conTarea, esPendiente } from "../../../tareas/bus";
import { useAuth } from "../../../auth/AuthContext";

const TIPOS_EVENTO = { CANCELACION: ["alerta", "Cancelación"], REPROGRAMACION: ["aviso", "Reprogramación"], REAJUSTE_CAPACIDAD: ["info", "Reajuste de capacidad"] };
const ESCENARIOS = [{ value: "OPERACION", label: "Operación" }, { value: "SIMULACION", label: "Simulación" }];
const DIA = 86400000;

const VACIOS = { filtro: "", tipo: "" };
const FILTRO_ESCENARIO = [{ value: "", label: "Todos" }, ...ESCENARIOS];
const FILTRO_TIPO = [{ value: "", label: "Todos" }, { value: "CANCELACION", label: "Cancelación" }, { value: "REPROGRAMACION", label: "Reprogramación" }, { value: "REAJUSTE_CAPACIDAD", label: "Reajuste" }];
// Solo se anula si el vuelo aún no despegó
const yaDespego = (ev) => { const t = parseServerDateTime(ev.fechaHoraInicio); return t != null && t <= Date.now(); };

// Eventos de vuelo (cancelación, reprogramación, reajuste): sección "Eventos" de la pantalla Planes. Búsqueda y paginación en la BD.
export default function Eventos() {
  const { iniciar } = useImportaciones();
  const [borrador, setBorrador] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { anular }
  const tabla = useTablaServidor({
    recurso: "eventos",
    etiqueta: "eventos",
    filtrosIniciales: VACIOS,
    cargar: buscarEventosPagina,
  });
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };
  const activos = [
    tabla.filtros.filtro && { clave: "filtro", texto: tabla.filtros.filtro === "OPERACION" ? "Operación" : "Simulación" },
    tabla.filtros.tipo && { clave: "tipo", texto: TIPOS_EVENTO[tabla.filtros.tipo][1] },
  ].filter(Boolean);

  const columnas = [
    { label: "Código", key: "codigo", render: (ev) => <span className="codigo">{ev.codigo}</span> },
    { label: "Plan", key: "codPlan" },
    { label: "Tipo", key: "tipo", render: (ev) => { const [t, l] = TIPOS_EVENTO[ev.tipo] ?? ["neutro", ev.tipo]; return <Etiqueta tono={t}>{l}</Etiqueta>; } },
    { label: "Escenario", key: "tipoEscenario", render: (ev) => <Etiqueta tono={ev.tipoEscenario === "OPERACION" ? "ambar" : "neutro"}>{ev.tipoEscenario === "OPERACION" ? "Operación" : "Simulación"}</Etiqueta> },
    { label: `Salida del vuelo (${zonaCorta()})`, key: "fechaHoraInicio", render: (ev) => fechaServerALocal(ev.fechaHoraInicio) },
    { label: "Llegada del vuelo", key: "fechaHoraFin", render: (ev) => fechaServerALocal(ev.fechaHoraFin) },
    { label: "Nueva salida", key: "fechaHoraNuevaSalida", render: (ev) => (ev.fechaHoraNuevaSalida ? fechaServerALocal(ev.fechaHoraNuevaSalida) : <span className="tenue">—</span>) },
    { label: "Nueva llegada", key: "fechaHoraNuevaLlegada", render: (ev) => (ev.fechaHoraNuevaLlegada ? fechaServerALocal(ev.fechaHoraNuevaLlegada) : <span className="tenue">—</span>) },
    { label: "Nueva capacidad", key: "nuevaCapacidad", alinear: "derecha", render: (ev) => ev.nuevaCapacidad ?? <span className="tenue">—</span> },
    {
      label: "", key: "acciones", alinear: "derecha",
      render: (ev) => (
        ev.anulacionSolicitada ? <Etiqueta tono="aviso">Anulación en proceso</Etiqueta> : (
          <BotonServidor type="button" className="accion-tabla accion-tabla--peligro" disabled={ev.tipoEscenario === "OPERACION" && yaDespego(ev)} title={ev.tipoEscenario === "OPERACION" && yaDespego(ev) ? "El vuelo ya despegó" : undefined}
            onClick={() => setModal({ anular: ev })}>Anular</BotonServidor>
        )
      ),
    },
  ];

  const refrescar = () => { invalidarPaginado("eventos"); invalidarPaginado("planes"); };

  return (
    <section className="gestion__seccion" aria-labelledby="eventos-vuelo">
      <header>
        <div>
          <h2 id="eventos-vuelo">Eventos</h2>
          <p>Cancelaciones, reprogramaciones y reajustes de capacidad de vuelos concretos.</p>
        </div>
        <BotonServidor type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar eventos</BotonServidor>
      </header>
      <BarraFiltros
        onRecargar={tabla.recargar} recargando={tabla.recargando}
        busqueda={tabla.texto} onBusqueda={tabla.cambiarTexto} onBuscar={tabla.aplicarTexto} onLimpiarBusqueda={tabla.limpiarTexto}
        placeholder="Buscar código de evento o plan"
        abierto={panel} onAlternar={() => { setBorrador(tabla.filtros); setPanel((v) => !v); }}
        activos={activos} onQuitar={(k) => aplicar({ ...tabla.filtros, [k]: "" })} onLimpiar={() => aplicar(VACIOS)} onAplicar={() => aplicar()}
      >
        <Campo label="Escenario" ancho="seg"><Segmentado nombre="Escenario" opciones={FILTRO_ESCENARIO} value={borrador.filtro} onChange={(v) => setBorrador({ ...borrador, filtro: v })} /></Campo>
        <Campo label="Tipo de evento" ancho="seg"><Segmentado nombre="Tipo de evento" opciones={FILTRO_TIPO} value={borrador.tipo} onChange={(v) => setBorrador({ ...borrador, tipo: v })} /></Campo>
      </BarraFiltros>
      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} vacio="No hay eventos con estos filtros." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />

      {modal === "registrar" && (
        <RegistrarEventosModal
          onCerrar={() => setModal(null)}
          onListo={() => { setModal(null); refrescar(); }}
          onImportar={(archivos, extra) => {
            setModal(null);
            archivos.forEach((archivo) => iniciar({ archivo, request: { tipoArchivo: TIPO_ARCHIVO.EVENTOS, ...extra }, tipo: "EVENTOS" }));
          }}
        />
      )}
      {modal?.anular && (
        <ConfirmarBaja accion="Anular evento"
          titulo={`Anular el evento ${modal.anular.codigo}`}
          descripcion="El evento deja de aplicarse al vuelo y sale de la tabla. Si la operación se está replanificando, se anula en cuanto termine. No se puede deshacer, pero puedes registrar otro."
          cambios={[
            { campo: "Tipo", antes: TIPOS_EVENTO[modal.anular.tipo]?.[1] ?? modal.anular.tipo, despues: "Sin efecto" },
            { campo: "Plan", antes: modal.anular.codPlan, despues: "Sin cambios" },
          ]}
          onCerrar={() => setModal(null)}
          onConfirmar={() => {
            const ev = modal.anular;
            setModal(null);
            conTarea({ titulo: "Anulando evento", detalle: `Se está anulando el evento ${ev.codigo}.`, tituloOk: (r) => (esPendiente(r) ? "Anulación registrada" : "Evento anulado"), tituloError: "No se pudo anular el evento", fallo: `El evento ${ev.codigo} no se anuló`, despues: refrescar }, () => anularEvento(ev.codigo)).catch(() => {});
          }} />
      )}
    </section>
  );
}

// Primera salida del plan (hora UTC diaria) dentro del día elegido en la zona de la sesión
function salidaEnElDia(fechaLocal, horaSalidaUTC) {
  const inicioDia = fromInputs(fechaLocal, "00:00");
  if (inicioDia == null) return null;
  const [h, m] = horaSalidaUTC.split(":").map(Number);
  const medianocheUTC = Math.floor(inicioDia / DIA) * DIA;
  for (let k = 0; k < 3; k++) {
    const t = medianocheUTC + k * DIA + (h * 60 + m) * 60000;
    if (t >= inicioDia && t < inicioDia + DIA) return t;
  }
  return null;
}

function RegistrarEventosModal({ onCerrar, onListo, onImportar }) {
  const notify = useNotify();
  const hoy = new Date();
  const [modo, setModo] = useState("manual");
  const [escenario, setEscenario] = useState("OPERACION");
  const [omitirErrores, setOmitirErrores] = useState(false);
  const [planes, setPlanes] = useState([]);
  const [codPlan, setCodPlan] = useState(null);
  const [tipo, setTipo] = useState("CANCELACION");
  const [fecha, setFecha] = useState(toInputDate(Date.now()));
  const [nueva, setNueva] = useState({ fs: "", hs: "", fl: "", hl: "" });
  const [capacidad, setCapacidad] = useState("");
  const [archivos, setArchivos] = useState([]);
  const { cupoImportaciones, maxImportaciones } = useTareas();
  const { usuario } = useAuth();
  const [mes, setMes] = useState(hoy.getMonth() + 1);
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  // Se elige la ruta y solo se piden al server los planes de esa ruta (no todo el catálogo)
  const { datos: aeropuertos } = useAeropuertos();
  const [origen, setOrigen] = useState(null);
  const [destino, setDestino] = useState(null);
  useEffect(() => {
    setCodPlan(null);
    if (!origen || !destino) { setPlanes([]); return undefined; }
    let vivo = true;
    buscarPlanesPagina({ codOrigen: origen, codDestino: destino, orden: "asc" }, 0, 200)
      .then(({ filas }) => { if (vivo) setPlanes(filas); })
      .catch((e) => { if (vivo) setError(e.message); });
    return () => { vivo = false; };
  }, [origen, destino]);
  const opcionesAeropuertos = useMemo(() => aeropuertos.map((a) => ({ value: a.codigo, label: `${a.codigo} · ${a.ciudad}`, detalle: a.pais })), [aeropuertos]);
  const opciones = useMemo(() => planes.map((p) => ({ value: p.codigo, label: `${p.codOrigen} → ${p.codDestino} · ${horaUTCALocal(p.horaSalida)}`, detalle: p.codigo })), [planes]);
  const plan = planes.find((p) => p.codigo === codPlan);
  const salida = plan && fecha ? salidaEnElDia(fecha, plan.horaSalida) : null;
  const llegada = salida != null && plan ? salida + Math.round((plan.duracion ?? 0) * 3600000) : null;

  const registrar = async () => {
    if (!plan) return setError("Elige el plan de vuelo.");
    if (salida == null) return setError("Elige el día del vuelo.");
    const dto = { codPlan, tipo, tipoEscenario: escenario, fechaHoraInicio: toServerDateTime(salida), fechaHoraFin: toServerDateTime(llegada) };
    if (tipo === "REPROGRAMACION") {
      const ns = fromInputs(nueva.fs, nueva.hs), nl = fromInputs(nueva.fl, nueva.hl);
      if (ns == null || nl == null) return setError("Indica la nueva salida y la nueva llegada.");
      if (nl <= ns) return setError("La nueva llegada debe ser posterior a la nueva salida.");
      dto.fechaHoraNuevaSalida = toServerDateTime(ns);
      dto.fechaHoraNuevaLlegada = toServerDateTime(nl);
    }
    if (tipo === "REAJUSTE_CAPACIDAD") {
      const c = Number(capacidad);
      if (!Number.isInteger(c) || c < 0) return setError("La nueva capacidad debe ser un entero mayor o igual a 0.");
      dto.nuevaCapacidad = c;
    }
    setEnviando(true);
    setError(null);
    try {
      await registrarEvento(dto);
      notify("success", "Evento registrado", `El evento del plan ${codPlan} se registró correctamente.`);
      onListo();
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  const importar = () => {
    if (!archivos.length) return setError("Elige al menos un archivo.");
    if (!(mes >= 1 && mes <= 12) || !(anio >= 2000 && anio <= 2100)) return setError("Mes o año inválido.");
    // Por archivo solo se registran eventos de simulación (los de operación van uno a uno)
    onImportar(archivos, { mes: Number(mes), anio: Number(anio), tipoEscenario: "SIMULACION", omitirErrores });
  };

  return (
    <Modal titulo="Registrar eventos de vuelo" capa={capaLimiteImportaciones(cupoImportaciones, maxImportaciones)}  descripcion="Afectan a un vuelo concreto de un plan." onCerrar={onCerrar} bloqueado={enviando} ancho="ancho"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <BotonServidor type="button" className="boton boton--primario" disabled={enviando} onClick={() => (modo === "manual" ? registrar() : importar())}>
          {modo === "manual" ? (enviando ? "Registrando..." : "Registrar evento") : "Importar archivo"}
        </BotonServidor>
      </>}>
      {/* Igual que pedidos: primero el escenario; operación solo a mano, simulación a mano o por archivo */}
      <Segmentado completo nombre="Escenario" opciones={ESCENARIOS} value={escenario}
        onChange={(v) => { setEscenario(v); setError(null); if (v === "OPERACION") setModo("manual"); }} />
      {escenario === "SIMULACION" && <ModoRegistro value={modo} onChange={(v) => { setModo(v); setError(null); }} />}
      {modo === "manual" ? (
        <div className="campos">
          <Campo req label="Origen"><Selector opciones={opcionesAeropuertos} value={origen} onChange={setOrigen} placeholder="Aeropuerto de salida" /></Campo>
          <Campo req label="Destino"><Selector opciones={opcionesAeropuertos} value={destino} onChange={setDestino} placeholder="Aeropuerto de llegada" /></Campo>
          <Campo req label="Plan de vuelo" ancho="completo" hint={origen && destino && planes.length === 0 ? "No hay planes en esta ruta." : undefined}>
            <Selector opciones={opciones} value={codPlan} onChange={setCodPlan} disabled={!origen || !destino} placeholder={origen && destino ? "Elige la hora de salida" : "Primero elige origen y destino"} />
          </Campo>
          <Campo req label={`Día del vuelo (${zonaCorta()})`} hint={salida != null ? `Sale ${fechaServerALocal(toServerDateTime(salida))} y llega ${fechaServerALocal(toServerDateTime(llegada))}` : undefined}>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Campo>
          <Campo req label="Tipo de evento">
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="CANCELACION">Cancelación</option>
              <option value="REPROGRAMACION">Reprogramación</option>
              <option value="REAJUSTE_CAPACIDAD">Reajuste de capacidad</option>
            </select>
          </Campo>
          {tipo === "REPROGRAMACION" && (
            <>
              <Campo req label={`Nueva salida (${zonaCorta()})`}><input type="date" value={nueva.fs} onChange={(e) => setNueva({ ...nueva, fs: e.target.value })} /></Campo>
              <Campo req label="Hora"><input type="time" value={nueva.hs} onChange={(e) => setNueva({ ...nueva, hs: e.target.value })} /></Campo>
              <Campo req label={`Nueva llegada (${zonaCorta()})`}><input type="date" value={nueva.fl} onChange={(e) => setNueva({ ...nueva, fl: e.target.value })} /></Campo>
              <Campo req label="Hora"><input type="time" value={nueva.hl} onChange={(e) => setNueva({ ...nueva, hl: e.target.value })} /></Campo>
            </>
          )}
          {tipo === "REAJUSTE_CAPACIDAD" && (
            <Campo req label="Nueva capacidad" hint={plan ? `Capacidad actual: ${plan.capacidad}` : undefined}>
              <input inputMode="numeric" value={capacidad} onChange={(e) => /^\d*$/.test(e.target.value) && setCapacidad(e.target.value)} />
            </Campo>
          )}
        </div>
      ) : (
        <>
          <ZonaArchivo maxMb={usuario?.esDemo ? 1 : undefined} archivos={archivos} onArchivos={setArchivos} max={cupoImportaciones}
            ayuda="Eventos de simulación. Una línea por evento: DD-ORIG-DEST-HH:MM-HH:MM-TIPO[-HH:MM-HH:MM | -CAPACIDAD] (horas locales)." />
          <OmitirErrores activo={omitirErrores} onChange={setOmitirErrores} />
          <div className="campos">
            <Campo req label="Mes de los días del archivo"><input type="number" min={1} max={12} value={mes} onChange={(e) => setMes(e.target.value)} /></Campo>
            <Campo req label="Año"><input type="number" min={2000} max={2100} value={anio} onChange={(e) => setAnio(e.target.value)} /></Campo>
          </div>
          <p className="modal2__nota">Las horas del archivo son locales de cada aeropuerto; en la tabla se muestran en {zonaLarga()}.</p>
        </>
      )}
      {error && <p className="modal2__error" role="alert">{error}</p>}
    </Modal>
  );
}
