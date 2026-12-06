import React, { useEffect, useMemo, useState } from "react";
import { Campo, Interruptor, PaginaGestion } from "../../components/Gestion/Gestion";
import { RangeSelector } from "../../components/UI/ui";
import FactorBar from "../../components/FactorBar/FactorBar";
import { obtenerParametros } from "../../api/catalogos";
import { guardarParametros } from "../../api/importacion";
import { useNotify } from "../../notifications/NotificationContext";
import { conTarea } from "../../tareas/bus";
import { escuchar } from "../../auth/eventos";

// Se piden solo al recargar la página o iniciar sesión (primera vez que se abre la pantalla), al guardar y al
// descartar. Cambiar de pantalla y volver reutiliza lo cargado (y lo que se estaba editando).
let cache = null; // { original, p }
escuchar("logout", () => { cache = null; });
escuchar("sesion-expirada", () => { cache = null; });

// Rangos válidos (mismas reglas que el server). 'rango': se elige con el selector de puntos (pocos valores)
const R = {
  minutosEsperaReplanificacion: { min: 10, max: 60, paso: 5, rango: true },
  minutosEsperaPurga: { min: 60, max: 180, paso: 15, rango: true },
  minutosUmbralReplanificacion: { min: 5, max: 10, paso: 1, rango: true },
  maxSimulacionesUsuario: { min: 1, max: 5, paso: 1, rango: true },
  maxImportacionesUsuario: { min: 1, max: 5, paso: 1, rango: true },
  maxExportacionesUsuario: { min: 1, max: 5, paso: 1, rango: true },
  maxDiasEntregaIntracontinental: { min: 1, max: 7, paso: 1, rango: true },
  maxDiasEntregaIntercontinental: { min: 1, max: 7, paso: 1, rango: true },
  minHorasEstancia: { min: 1, max: 24, paso: 1 },
  maxHorasEstancia: { min: 1, max: 24, paso: 1 },
  maxHorasRecojo: { min: 1, max: 12, paso: 1 },
  precioProducto: { min: 0.01, max: 99999999.99, paso: 0.01 },
  maxPedidosEnCursoCliente: { min: 5, max: 15, paso: 1, rango: true },
  probabilidadReplanificacion: { min: 0.05, max: 0.5, paso: 0.05, rango: true },
  dMin: { min: 0.005, max: 0.05, paso: 0.005, rango: true },
  iMax: { min: 1, max: 5, paso: 1, rango: true },
  eleMin: { min: 1, max: 3, paso: 1, rango: true },
  eleMax: { min: 1, max: 3, paso: 1, rango: true },
  kMin: { min: 3, max: 7, paso: 1, rango: true },
  kMax: { min: 3, max: 7, paso: 1, rango: true },
  nMax: { min: 5, max: 10, paso: 1, rango: true },
  tMax: { min: 5, max: 30, paso: 5, rango: true },
  factorDeUmbralDeAberracion: { min: 1.005, max: 1.05, paso: 0.005, rango: true },
};
const FACTORES = ["factorDeUtilizacionTemporal", "factorDeDesviacionEspacial", "factorDeDisposicionOperacional"];

// Errores por campo (se muestran bajo cada campo); vacío = válido
function validar(p) {
  const e = {};
  Object.entries(R).forEach(([k, r]) => {
    const v = Number(p[k]);
    if (p[k] === "" || p[k] == null || !Number.isFinite(v)) e[k] = "Escribe un valor.";
    else if (v < r.min - 1e-9 || v > r.max + 1e-9) e[k] = `Debe estar entre ${r.min} y ${r.max}.`;
    else if (r.paso === 1 && !Number.isInteger(v)) e[k] = "Debe ser un número entero.";
  });
  if (!e.minHorasEstancia && !e.maxHorasEstancia && Number(p.minHorasEstancia) >= Number(p.maxHorasEstancia)) {
    e.minHorasEstancia = "Debe ser menor que la estancia máxima.";
    e.maxHorasEstancia = "Debe ser mayor que la estancia mínima.";
  }
  if (Number(p.eleMin) > Number(p.eleMax)) e.eleMin = "El mínimo no puede superar al máximo.";
  if (Number(p.kMin) > Number(p.kMax)) e.kMin = "El mínimo no puede superar al máximo.";
  if (Math.abs(FACTORES.reduce((s, k) => s + Number(p[k] || 0), 0) - 10000) > 0.5) e.factores = "Los tres factores deben sumar 10 000.";
  return e;
}

function Seccion({ titulo, descripcion, children }) {
  const [abierta, setAbierta] = useState(true);
  return (
    <section className={`tarjeta seccion-param${abierta ? " is-abierta" : ""}`}>
      <button type="button" className="seccion-param__cabecera" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)}>
        <span><h2>{titulo}</h2>{descripcion && <p>{descripcion}</p>}</span>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <div className="seccion-param__cuerpo"><div>{children}</div></div>
    </section>
  );
}

export default function Parametros() {
  const notify = useNotify();
  const [original, setOriginal] = useState(() => cache?.original ?? null);
  const [p, setP] = useState(() => cache?.p ?? null);
  const [guardando, setGuardando] = useState(false);
  const [intento, setIntento] = useState(false);

  useEffect(() => {
    if (cache) return;
    obtenerParametros().then((r) => { cache = { original: r, p: r }; setOriginal(r); setP(r); }).catch((e) => notify("danger", e.message));
  }, [notify]);
  // Lo que se edita se recuerda al cambiar de pantalla
  useEffect(() => { if (original && p) cache = { original, p }; }, [original, p]);

  // Descartar: vuelve a pedir los parámetros al server (como tarea del panel)
  const descartar = async () => {
    setGuardando(true);
    setIntento(false);
    try {
      const r = await conTarea({ titulo: "Recargando parámetros", tituloOk: "Cambios descartados", reintentable: false }, async () => {
        const nuevos = await obtenerParametros();
        return { ...nuevos, mensaje: "Se cargaron los valores guardados." };
      });
      const { mensaje, ...nuevos } = r;
      setOriginal(nuevos); setP(nuevos);
    } catch { /* el error queda en la tarea del panel */ } finally { setGuardando(false); }
  };

  const errores = useMemo(() => (p ? validar(p) : {}), [p]);
  const hayErrores = Object.keys(errores).length > 0;
  // Diff contra lo que este administrador cargó: lo demás lo conserva el server aunque otro admin lo cambie
  const diff = useMemo(() => {
    if (!p || !original) return {};
    const d = {};
    Object.keys(p).forEach((k) => { if (k !== "codOrigenes" && JSON.stringify(p[k]) !== JSON.stringify(original[k])) d[k] = p[k]; });
    return d;
  }, [p, original]);
  const cambios = Object.keys(diff).length > 0;

  const set = (k) => (v) => setP((x) => ({ ...x, [k]: v }));
  const err = (k) => (intento || (p && original && p[k] !== original[k]) ? errores[k] : null);

  const rango = (k, label, hint) => (
    <div className="campo">
      <label>{label}</label>
      <RangeSelector min={R[k].min} max={R[k].max} step={R[k].paso} value={Number(p[k])} onChange={(v) => set(k)(Number(v))} />
      {err(k) ? <small className="campo__error">{err(k)}</small> : hint && <small>{hint}</small>}
    </div>
  );
  const numero = (k, label, hint, unidad) => (
    <Campo req label={label} hint={err(k) ? undefined : hint}>
      <span className={`entrada-unidad${err(k) ? " is-error" : ""}`}>
        <input type="number" min={R[k].min} max={R[k].max} step={R[k].paso} value={p[k] ?? ""} aria-invalid={!!err(k)}
          onChange={(e) => set(k)(e.target.value === "" ? "" : Number(e.target.value))} />
        {unidad && <em>{unidad}</em>}
      </span>
      {err(k) && <small className="campo__error">{err(k)}</small>}
    </Campo>
  );

  const guardar = async () => {
    setIntento(true);
    if (hayErrores || !cambios) return;
    const envio = { ...diff };
    // Jackson puede leer dMin/iMax/... como dmin/imax/...: se mandan ambos nombres
    ["dMin", "iMax", "kMin", "kMax", "nMax", "tMax"].forEach((k) => { if (k in envio) envio[k.toLowerCase()] = envio[k]; });
    setGuardando(true);
    try {
      const r = await conTarea({ titulo: "Guardando parámetros", tituloOk: "Parámetros guardados", tituloError: "No se pudieron guardar los parámetros", reintentable: false }, async () => {
        await guardarParametros(envio);
        const nuevos = await obtenerParametros();
        return { ...nuevos, mensaje: `${Object.keys(diff).length} ${Object.keys(diff).length === 1 ? "valor actualizado" : "valores actualizados"}.` };
      }).then(({ mensaje, ...nuevos }) => nuevos);
      setOriginal(r); setP(r); setIntento(false);
      // El panel de salud lee esta preferencia antes de poder consultar la BD
      try { localStorage.setItem("morapack.verificarSalud", r?.verificarSalud === false ? "0" : "1"); } catch { /* nada */ }
    } catch { /* el error queda en la tarea del panel */ } finally {
      setGuardando(false);
    }
  };

  const autoReplan = !!p?.replanificacionAutomatica;
  const porRegistro = !!(p?.replanificarAlRegistrarPedido || p?.replanificarAlRegistrarEvento);

  return (
    <PaginaGestion titulo="Parámetros" descripcion="Valores con los que el server planifica la operación. Cada simulación parte de estos valores y puede ajustarlos.">
      {!p ? <EsqueletoParametros /> : (
        <>
          <Seccion titulo="Automatización y Sistema" descripcion="Lo que el server hace solo y los límites por usuario.">
            <Interruptor etiqueta="Replanificación automática" descripcion="El server replanifica la operación sin que un trabajador lo lance." activo={autoReplan} onChange={set("replanificacionAutomatica")} />
            {autoReplan && (
              <div className="sub-param">
                <Interruptor etiqueta="Al registrar pedidos" descripcion="El primer pedido de operación registrado programa una replanificación." activo={!!p.replanificarAlRegistrarPedido} onChange={set("replanificarAlRegistrarPedido")} />
                <Interruptor etiqueta="Al registrar eventos" descripcion="El primer evento de operación registrado programa una replanificación." activo={!!p.replanificarAlRegistrarEvento} onChange={set("replanificarAlRegistrarEvento")} />
                {rango("minutosEsperaReplanificacion", "Minutos de espera", porRegistro
                  ? `Se replanifica ${p.minutosEsperaReplanificacion} min después del primer registro.`
                  : `Sin registros activados: se replanifica cada ${p.minutosEsperaReplanificacion} min.`)}
              </div>
            )}
            <Interruptor etiqueta="Purga automática" descripcion="Borra los datos de operación que ya no se usan." activo={!!p.purgaAutomatica} onChange={set("purgaAutomatica")} />
            {p.purgaAutomatica && (
              <div className="sub-param">{rango("minutosEsperaPurga", "Minutos de espera entre purgas")}</div>
            )}
            <Interruptor etiqueta="Verificar salud del servidor" descripcion="Al abrir la web, el panel de tareas avisa mientras el servidor y la base de datos despiertan." activo={p.verificarSalud ?? true} onChange={set("verificarSalud")} />
            <div className="campos campos--param">
              {rango("minutosUmbralReplanificacion", "Umbral de replanificación (min)", "Margen para lo que despega mientras se calcula el plan.")}
              {rango("maxSimulacionesUsuario", "Máximo de simulaciones por usuario")}
              {rango("maxImportacionesUsuario", "Máximo de importaciones por usuario", "Archivos subiéndose a la vez.")}
              {rango("maxExportacionesUsuario", "Máximo de exportaciones por usuario", "Reportes generándose a la vez.")}
            </div>
          </Seccion>

          <Seccion titulo="Reglas del Servicio" descripcion="Plazos, almacenes y condiciones para los clientes.">
            <div className="campos campos--param">
              {rango("maxDiasEntregaIntracontinental", "Entrega en el mismo continente (días)")}
              {rango("maxDiasEntregaIntercontinental", "Entrega entre continentes (días)")}
              {numero("minHorasEstancia", "Estancia mínima en escala", "Entre 1 y 24 h.", "h")}
              {numero("maxHorasEstancia", "Estancia máxima en escala", "Entre 1 y 24 h.", "h")}
              {numero("maxHorasRecojo", "Tiempo para recoger en destino", "Entre 1 y 12 h.", "h")}
              {numero("precioProducto", "Precio por producto", "Lo que paga el cliente por cada producto.", "USD")}
              {rango("maxPedidosEnCursoCliente", "Máximo de pedidos en curso por cliente")}
            </div>
          </Seccion>

          <Seccion titulo="Algoritmo de Planificación (GVNS)" descripcion="Ajustes de la metaheurística. Cambian la calidad y el tiempo de cada plan.">
            <div className="campos campos--param">
              {rango("probabilidadReplanificacion", "Probabilidad de replanificación aleatoria")}
              {rango("dMin", "Diferencia mínima considerable (dMin)")}
              {rango("iMax", "Intentos máximos de exploración inicial (iMax)")}
              {rango("nMax", "Intentos por nivel de perturbación (nMax)")}
              {rango("eleMin", "Nivel mínimo de búsqueda local (ℓ mín.)")}
              {rango("eleMax", "Nivel máximo de búsqueda local (ℓ máx.)")}
              {rango("kMin", "Nivel mínimo de perturbación (k mín.)")}
              {rango("kMax", "Nivel máximo de perturbación (k máx.)")}
              {rango("tMax", "Tiempo máximo de exploración global (tMax, s)")}
              {rango("factorDeUmbralDeAberracion", "Factor de umbral de aberración")}
              <div className="campo campo--completo">
                <label>Pesos de la función objetivo</label>
                <FactorBar etiquetas={["Utilización temporal", "Desviación espacial", "Disposición operacional"]}
                  valores={FACTORES.map((k) => Number(p[k]))}
                  onChange={([a, b, c]) => setP((x) => ({ ...x, [FACTORES[0]]: a, [FACTORES[1]]: b, [FACTORES[2]]: c }))} />
                {errores.factores && <small className="campo__error">{errores.factores}</small>}
              </div>
            </div>
          </Seccion>

          <div className="barra-guardar">
            {intento && hayErrores && <span className="barra-guardar__error">Hay campos por corregir.</span>}
            <button type="button" className="boton boton--fantasma" disabled={!cambios || guardando} onClick={descartar}>Descartar</button>
            <button type="button" className="boton boton--primario" disabled={!cambios || guardando} onClick={guardar}>{guardando ? "Guardando..." : "Guardar cambios"}</button>
          </div>
        </>
      )}
    </PaginaGestion>
  );
}

// Vista de carga: las mismas secciones con bloques grises, sin interacción
function EsqueletoParametros() {
  const bloque = (k) => <div key={k} className="esq-campo"><span className="esq esq--etiqueta" /><span className="esq esq--control" /></div>;
  return (
    <div className="esq-parametros" aria-busy="true" aria-label="Cargando parámetros">
      {["Automatización y Sistema", "Reglas del Servicio", "Algoritmo de Planificación (GVNS)"].map((t, i) => (
        <section key={t} className="tarjeta seccion-param is-abierta">
          <div className="seccion-param__cabecera"><span><h2>{t}</h2><p><span className="esq esq--texto" /></p></span></div>
          <div className="campos campos--param">{Array.from({ length: i === 2 ? 8 : 6 }, (_, k) => bloque(k))}</div>
        </section>
      ))}
    </div>
  );
}
