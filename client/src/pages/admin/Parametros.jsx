import React, { useEffect, useMemo, useState } from "react";
import { Interruptor, PaginaGestion } from "../../components/Gestion/Gestion";
import BarraAlerta from "../../components/Deslizador/BarraAlerta";
import FactorBar from "../../components/FactorBar/FactorBar";
import CampoParametro from "../../parametros/CampoParametro";
import { AYUDA_FACTORES, ETIQUETAS_FACTORES, FACTORES, GVNS_MEJORA, GVNS_SIEMPRE, NOTA_GVNS, validarParametros } from "../../parametros/definiciones";
import { obtenerParametros } from "../../api/catalogos";
import { guardarParametros } from "../../api/importacion";
import { useAuth } from "../../auth/AuthContext";
import { esSoloLectura } from "../../auth/demo";
import { useNotify } from "../../notifications/NotificationContext";
import { aplicarAlertas } from "../../scenario/alertas";
import { conTarea } from "../../tareas/bus";
import { escuchar } from "../../auth/eventos";

// Se piden solo al recargar la página o iniciar sesión (primera vez que se abre la pantalla), al guardar y al
// descartar. Cambiar de pantalla y volver reutiliza lo cargado (y lo que se estaba editando).
let cache = null; // { original, p }
escuchar("logout", () => { cache = null; });
escuchar("sesion-expirada", () => { cache = null; });

const SECCIONES = ["Sistema", "Automatización de la Operación", "Entregas y Pedidos", "Motor de Planificación (GVNS)"];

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
  const { usuario } = useAuth();
  const soloLectura = esSoloLectura(usuario);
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

  const errores = useMemo(() => (p ? validarParametros(p) : {}), [p]);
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
  const campo = (k, ayuda) => <CampoParametro key={k} clave={k} valor={p[k]} onChange={set(k)} error={err(k)} ayuda={ayuda} disabled={soloLectura} />;
  const interruptor = (k, etiqueta, descripcion) => <Interruptor etiqueta={etiqueta} descripcion={descripcion} activo={!!p[k]} onChange={set(k)} disabled={soloLectura} />;
  const alerta = (etiqueta, a, r, minRojo, ayuda) => (
    <div className="campo">
      <label>{etiqueta}</label>
      <BarraAlerta etiqueta={etiqueta} amarillo={p[a]} rojo={p[r]} minRojo={minRojo} disabled={soloLectura} onChange={([x, y]) => setP((q) => ({ ...q, [a]: x, [r]: y }))} />
      <small>{ayuda}</small>
    </div>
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
      aplicarAlertas(r);
      // El panel de salud lee esta preferencia antes de poder consultar la BD
      try { localStorage.setItem("morapack.verificarSalud", r?.verificarSalud === false ? "0" : "1"); } catch { /* nada */ }
    } catch { /* el error queda en la tarea del panel */ } finally {
      setGuardando(false);
    }
  };

  const porRegistro = !!(p?.replanificarAlRegistrarPedido || p?.replanificarAlRegistrarEvento);

  return (
    <PaginaGestion titulo="Parámetros" descripcion={soloLectura
      ? "Valores con los que trabaja el sistema. En la demo solo puedes verlos."
      : "Valores con los que trabaja el sistema. Cada simulación parte de ellos y puede ajustar los suyos."}>
      {!p ? <EsqueletoParametros /> : (
        <>
          <Seccion titulo={SECCIONES[0]} descripcion="Límites por persona, acceso, demo y estado del servidor.">
            <div className="campos campos--param">
              {["maxSimulacionesUsuario", "maxImportacionesUsuario", "maxExportacionesUsuario", "maxFallosSesion", "minutosBloqueoSesion"].map((k) => campo(k))}
            </div>
            {interruptor("demoActiva", "Activar demo", "Permite entrar con las cuentas demo. Al apagarla, las demos abiertas siguen hasta que termine su sesión.")}
            {p.demoActiva && (
              <div className="sub-param campos campos--param">{["maxDemos", "horasBorrarDemo", "maxPedidosDemo", "maxEventosDemo"].map((k) => campo(k))}</div>
            )}
            {interruptor("verificarSalud", "Verificar salud del servidor", "Al abrir la web, el panel de tareas avisa mientras el servidor y la base de datos despiertan.")}
          </Seccion>

          <Seccion titulo={SECCIONES[1]} descripcion="Lo que el server hace solo con la operación real y cuándo se avisa.">
            {interruptor("replanificacionAutomatica", "Replanificar automáticamente", "El server actualiza el plan sin que un trabajador lo pida.")}
            {p.replanificacionAutomatica && (
              <div className="sub-param">
                {interruptor("replanificarAlRegistrarPedido", "Cuando llega un pedido", "El primer pedido registrado programa una replanificación; los siguientes entran en la misma.")}
                {interruptor("replanificarAlRegistrarEvento", "Cuando se registra un evento", "Igual que con los pedidos, con eventos de vuelo y de aeropuerto.")}
                {campo("minutosEsperaReplanificacion", porRegistro
                  ? `Se replanifica ${p.minutosEsperaReplanificacion} min después del primer registro.`
                  : `Sin ninguna de las dos opciones, se replanifica cada ${p.minutosEsperaReplanificacion} min.`)}
              </div>
            )}
            <div className="campos campos--param">{campo("minutosUmbralReplanificacion")}</div>
            {interruptor("purgaAutomatica", "Limpiar datos antiguos automáticamente", "Borra por partes lo que ya terminó y nadie usa. Se detiene mientras se replanifica.")}
            {p.purgaAutomatica && <div className="sub-param campos campos--param">{["minutosEsperaPurga", "diasConservacion"].map((k) => campo(k))}</div>}
            <div className="campos campos--param">
              {alerta("Alerta de ocupación de almacenes", "alertaAlmacenAmarillo", "alertaAlmacenRojo", 60, "Color de cada aeropuerto en el mapa según lo lleno que está su almacén.")}
              {alerta("Alerta de ocupación de vuelos", "alertaVueloAmarillo", "alertaVueloRojo", 70, "Color de cada avión en el mapa según su carga.")}
            </div>
          </Seccion>

          <Seccion titulo={SECCIONES[2]} descripcion="Plazos, escalas y condiciones para los clientes.">
            <div className="campos campos--param">
              {["maxDiasEntregaIntracontinental", "maxDiasEntregaIntercontinental", "minHorasEstancia", "maxHorasEstancia", "maxHorasRecojo", "precioProducto", "maxPedidosEnCursoCliente", "horasLimiteCancelacion", "maxProductosPedido"].map((k) => campo(k))}
            </div>
          </Seccion>

          <Seccion titulo={SECCIONES[3]} descripcion="Cómo se busca el mejor plan. Cambian su calidad y lo que tarda.">
            <div className="campos campos--param">
              {GVNS_SIEMPRE.map((k) => campo(k))}
              <div className="campo campo--completo">
                <label>Pesos de la función objetivo</label>
                <FactorBar etiquetas={ETIQUETAS_FACTORES} valores={FACTORES.map((k) => Number(p[k]))} disabled={soloLectura}
                  onChange={([a, b, c]) => setP((x) => ({ ...x, [FACTORES[0]]: a, [FACTORES[1]]: b, [FACTORES[2]]: c }))} />
                {errores.factores ? <small className="campo__error">{errores.factores}</small> : <small>{AYUDA_FACTORES}</small>}
              </div>
              <p className="campos__nota">{NOTA_GVNS}</p>
              {GVNS_MEJORA.map((k) => campo(k))}
            </div>
          </Seccion>

          {!soloLectura && (
            <div className="barra-guardar">
              {intento && hayErrores && <span className="barra-guardar__error">Hay campos por corregir.</span>}
              <button type="button" className="boton boton--fantasma" disabled={!cambios || guardando} onClick={descartar}>Descartar</button>
              <button type="button" className="boton boton--primario" disabled={!cambios || guardando} onClick={guardar}>{guardando ? "Guardando..." : "Guardar cambios"}</button>
            </div>
          )}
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
      {SECCIONES.map((t, i) => (
        <section key={t} className="tarjeta seccion-param is-abierta">
          <div className="seccion-param__cabecera"><span><h2>{t}</h2><p><span className="esq esq--texto" /></p></span></div>
          <div className="campos campos--param">{Array.from({ length: i === 3 ? 8 : 6 }, (_, k) => bloque(k))}</div>
        </section>
      ))}
    </div>
  );
}
