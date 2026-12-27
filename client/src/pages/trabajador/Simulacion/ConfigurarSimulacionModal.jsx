import React, { useCallback, useEffect, useState } from "react";
import { AvisoServidor, BotonServidor } from "../../../servidor/Servidor";
import { DateTimeInline } from "../../../components/UI/ui";
import Deslizador from "../../../components/Deslizador/Deslizador";
import { obtenerParametros } from "../../../api/catalogos";
import { validarParametros } from "../../../parametros/definiciones";
import ParametrosForm, { CLAVES_DE_SIMULACION } from "../../../scenario/ParametrosForm";
import { fromInputs, toInputDate, toInputTime } from "../../../utils/fechas";
import { zonaLarga } from "../../../utils/zona";

const SEMANA_MS = 7 * 24 * 3600 * 1000;

// El multiplicador y el salto del algoritmo van ligados (más velocidad -> bloques más cortos), como antes
const saltoPara = (multiplicador) => 1.5 + 0.25 * (2 - (multiplicador - 120) / 30);
const multiplicadorPara = (salto) => 120 + 30 * (2 - (salto - 1.5) / 0.25);

export default function ConfigurarSimulacionModal({ errorDeInicio, aeropuertos, onCancelar, onIniciar, iniciando }) {
  const [fechaI, setFechaI] = useState("");
  const [horaI, setHoraI] = useState("");
  const [multiplicador, setMultiplicador] = useState(120);
  const [salto, setSalto] = useState(2);
  const [parametros, setParametros] = useState(null);
  const [error, setError] = useState(null);

  // Los parámetros se piden al abrir: así la simulación siempre parte de los vigentes
  const [errorParametros, setErrorParametros] = useState(null);
  const pedirParametros = useCallback(() => {
    setErrorParametros(null);
    obtenerParametros().then(setParametros).catch((e) => setErrorParametros(e.message));
  }, []);
  useEffect(() => { pedirParametros(); }, [pedirParametros]);

  const inicioMs = fromInputs(fechaI, horaI);
  const finMs = inicioMs != null ? inicioMs + SEMANA_MS : null;

  const errores = parametros ? validarParametros(parametros, CLAVES_DE_SIMULACION) : {};

  const iniciar = () => {
    if (inicioMs == null) return setError("Elige la fecha y hora de inicio.");
    if (!parametros) return setError("Aún no se cargan los parámetros.");
    if (!parametros.codOrigenes?.length) return setError("Elige al menos una sede.");
    if (Object.keys(errores).length) return setError("Hay parámetros por corregir.");
    setError(null);
    onIniciar({ inicioMs, finMs, multiplicador, salto, parametros });
  };

  return (
    <div className="modal" onClick={onCancelar}>
      <div className="modal-content modal-content--wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">Planificar simulación</h3>
        </div>
        <div className="modal-body">
          <span className="sidebar-subtitle">Rango de simulación (una semana)</span>
          <label>Fecha y hora de inicio ({zonaLarga()})</label>
          <DateTimeInline dateValue={fechaI} timeValue={horaI} onDateChange={(e) => setFechaI(e.target.value)} onTimeChange={(e) => setHoraI(e.target.value)} />
          <label>Fecha y hora de fin ({zonaLarga()})</label>
          <DateTimeInline
            dateValue={finMs != null ? toInputDate(finMs) : ""}
            timeValue={finMs != null ? toInputTime(finMs) : ""}
            onDateChange={() => {}} onTimeChange={() => {}}
            disabled
          />

          <span className="sidebar-subtitle">Configuración temporal</span>
          <label>Multiplicador temporal (segundos simulados por segundo real)</label>
          <Deslizador etiqueta="Multiplicador temporal" min={120} max={180} step={30} value={multiplicador} onChange={(v) => { setMultiplicador(v); setSalto(saltoPara(v)); }} />
          <label>Salto del algoritmo (minutos reales por bloque)</label>
          <Deslizador etiqueta="Salto del algoritmo" min={1.5} max={2} step={0.25} unidad="min" value={salto} onChange={(v) => { setSalto(v); setMultiplicador(multiplicadorPara(v)); }} />

          {!parametros && (errorParametros ? (
            <p className="form-error" role="alert">No se pudieron cargar los parámetros. {errorParametros} <button type="button" className="enlace-boton" onClick={pedirParametros}>Reintentar</button></p>
          ) : <p className="modal-cargando" role="status">Cargando parámetros...</p>)}
          {parametros && <ParametrosForm value={parametros} onChange={setParametros} aeropuertos={aeropuertos} errores={errores} />}

          {(error || errorDeInicio) && <p className="form-error" role="alert">{error || errorDeInicio}</p>}
        </div>
        <AvisoServidor className="modal-servidor" />
        <div className="modal-footer">
          <button className="btn red" onClick={onCancelar} disabled={iniciando}>Cancelar</button>
          <BotonServidor className="btn green" onClick={iniciar} disabled={iniciando || !parametros}>{iniciando ? "Iniciando..." : "Planear"}</BotonServidor>
        </div>
      </div>
    </div>
  );
}
