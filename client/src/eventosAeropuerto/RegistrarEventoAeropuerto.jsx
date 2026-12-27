import React, { useEffect, useMemo, useState } from "react";
import { BotonServidor } from "../servidor/Servidor";
import { Campo, Modal, Segmentado, Selector } from "../components/Gestion/Gestion";
import { invalidarCatalogo, CATALOGO_AEROPUERTOS, registrarEventoAeropuerto, useAeropuertos } from "../api/catalogos";
import { invalidarPaginado } from "../paginacion/usePaginado";
import { conTarea, revisarProcesos } from "../tareas/bus";
import { fromInputs, toInputDate, toInputTime, toServerDateTime } from "../utils/fechas";
import { zonaCorta } from "../utils/zona";
import { TIPOS_AEROPUERTO } from "./tipos";

// Aeropuertos con un evento enviándose: su botón queda en "En cambio" hasta que la tabla trae el estado nuevo
const actualizando = new Map(); // código -> tipo de evento
const oyentes = new Set();
const avisar = () => oyentes.forEach((fn) => fn(new Map(actualizando)));
export async function conAeropuertoActualizando(codigo, tipo, fn) {
  actualizando.set(codigo, tipo);
  avisar();
  try {
    return await fn();
  } finally {
    // Margen para que la tabla vuelva a cargar antes de soltar el botón
    setTimeout(() => { actualizando.delete(codigo); avisar(); }, 800);
  }
}
export function useAeropuertosActualizando() {
  const [codigos, setCodigos] = useState(() => new Map(actualizando));
  useEffect(() => { oyentes.add(setCodigos); return () => { oyentes.delete(setCodigos); }; }, []);
  return codigos;
}

// Tras registrar o anular: tablas, catálogo y panel al día
export function refrescarEventosAeropuerto() {
  ["eventos-aeropuerto", "aeropuertos", "paises"].forEach(invalidarPaginado);
  invalidarCatalogo(CATALOGO_AEROPUERTOS);
  revisarProcesos();
}

/**
 * Evento de un aeropuerto. 'fijo': { tipo, aeropuerto } cuando se abre desde la fila de un aeropuerto;
 * 'soloOperacion': solo la operación real (desde la fila de un aeropuerto siempre es así).
 */
export default function RegistrarEventoAeropuerto({ fijo = null, soloOperacion = false, onCerrar }) {
  const { datos: aeropuertos } = useAeropuertos();
  const [escenario, setEscenario] = useState("OPERACION");
  const [tipo, setTipo] = useState(fijo?.tipo ?? "CIERRE");
  const [codigo, setCodigo] = useState(fijo?.aeropuerto?.codigo ?? null);
  const [cuando, setCuando] = useState("ahora");
  const [fecha, setFecha] = useState(toInputDate(Date.now()));
  const [hora, setHora] = useState(toInputTime(Date.now()));
  const [error, setError] = useState(null);
  const opciones = useMemo(() => aeropuertos.map((a) => ({ value: a.codigo, label: `${a.codigo} · ${a.ciudad}`, detalle: a.abierto === false ? "Cerrado" : a.esSede ? "Sede" : a.pais })), [aeropuertos]);
  const esOperacion = escenario === "OPERACION";
  const conFecha = !esOperacion || cuando === "fecha";
  const { texto, ayuda, genero } = TIPOS_AEROPUERTO[tipo];
  const sujeto = `${TIPOS_AEROPUERTO[tipo].sujeto} de ${codigo}`;

  const registrar = () => {
    if (!codigo) return setError("Elige el aeropuerto.");
    const ms = conFecha ? fromInputs(fecha, hora) : null;
    if (conFecha && ms == null) return setError("Indica la fecha y la hora.");
    if (conFecha && esOperacion && ms < Date.now() - 60000) return setError("La fecha ya pasó. Elige «Ahora» o una fecha futura.");
    onCerrar();
    conAeropuertoActualizando(codigo, tipo, () => conTarea({
      titulo: "Registrando evento de aeropuerto", detalle: `Se está registrando ${sujeto.replace(/^./, (c) => c.toLowerCase())}.`, tituloOk: "Evento de aeropuerto registrado",
      detalleOk: (r) => (/en proceso/i.test(r?.mensaje ?? "") ? `${sujeto} está en proceso.` : `${sujeto} quedó ${genero === "a" ? "programada" : "programado"}.`),
      tituloError: "No se pudo registrar el evento", fallo: `${sujeto} no se registró`, despues: refrescarEventosAeropuerto },
      () => registrarEventoAeropuerto({ tipo, tipoEscenario: escenario, codAeropuerto: codigo, fechaHoraInicio: ms != null ? toServerDateTime(ms) : null }))).catch(() => {});
  };

  return (
    <Modal titulo={fijo ? `${texto}: ${fijo.aeropuerto.ciudad} (${codigo})` : "Registrar evento de aeropuerto"} onCerrar={onCerrar}
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar}>Cancelar</button>
        <BotonServidor type="button" className={`boton ${fijo && ["CIERRE", "RETIRO_SEDE"].includes(tipo) ? "boton--peligro" : "boton--primario"}`} onClick={registrar}>Registrar evento</BotonServidor>
      </>}>
      {!soloOperacion && !fijo && (
        <Segmentado completo nombre="Escenario" opciones={[{ value: "OPERACION", label: "Operación" }, { value: "SIMULACION", label: "Simulación" }]} value={escenario} onChange={(v) => { setEscenario(v); setError(null); }} />
      )}
      {!fijo && (
        <div className="campos">
          <Campo req label="Tipo de evento">
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {Object.entries(TIPOS_AEROPUERTO).map(([k, t]) => <option key={k} value={k}>{t.texto}</option>)}
            </select>
          </Campo>
          <Campo req label="Aeropuerto"><Selector opciones={opciones} value={codigo} onChange={setCodigo} placeholder="Busca por código o ciudad" /></Campo>
        </div>
      )}
      <p className="modal2__texto">{ayuda}</p>
      {esOperacion && (
        <Segmentado completo nombre="Cuándo" opciones={[{ value: "ahora", label: "Ahora" }, { value: "fecha", label: "En una fecha" }]} value={cuando} onChange={setCuando} />
      )}
      {conFecha && (
        <div className="campos">
          <Campo req label={`${esOperacion ? "Fecha" : "Fecha simulada"} (${zonaCorta()})`}><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></Campo>
          <Campo req label="Hora"><input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></Campo>
        </div>
      )}
      {!esOperacion && <p className="modal2__nota">Lo tendrán en cuenta las simulaciones que inicies desde ahora.</p>}
      {error && <p className="modal2__error" role="alert">{error}</p>}
    </Modal>
  );
}
