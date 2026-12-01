import { useSyncExternalStore } from "react";
import { obtenerOperacionActual } from "../api/escenarios";
import { alCambiarConexion, normalizarEstado, suscribir } from "../realtime/stompClient";
import { escuchar } from "../auth/eventos";

/**
 * Operación vista por el trabajador, compartida entre pantallas (fuera de React). Se actualiza SOLO:
 *  - al iniciar sesión o recargar la página (se pide una vez),
 *  - cuando cualquier trabajador replanifica (llega por WebSocket a todos, con versión),
 *  - al recuperar la conexión del WebSocket (por si una replanificación llegó mientras no había conexión).
 * Entrar y salir de la pantalla de Operación no vuelve a pedir nada.
 */
const inicial = () => ({
  codUsuario: null,
  operacion: null,          // { solucion, version, recibidaEn }
  estadoCarga: "CARGANDO",  // CARGANDO | LISTA | SIN_DATOS | ERROR
  replanificando: false,
});

let estado = inicial();
const oyentes = new Set();
let quitarSuscripciones = [];
let enCurso = null;

function set(cambios) {
  estado = { ...estado, ...cambios };
  oyentes.forEach((fn) => fn());
}

function aplicarSolucion(solucion, version) {
  if (!solucion) return;
  const actual = estado.operacion;
  if (actual && version != null && actual.version != null && version < actual.version) return;
  set({ operacion: { solucion, version: version ?? actual?.version ?? 0, recibidaEn: Date.now() }, estadoCarga: "LISTA" });
}

function consultar() {
  if (enCurso) return enCurso;
  enCurso = obtenerOperacionActual()
    .then((r) => {
      if (r.solucion) aplicarSolucion(r.solucion, r.version);
      else if (!estado.operacion) set({ estadoCarga: r.estado });
      if (r.replanificando) set({ replanificando: true });
      return r;
    })
    .catch((e) => { if (!estado.operacion) set({ estadoCarga: "ERROR" }); throw e; })
    .finally(() => { enCurso = null; });
  return enCurso;
}

function reiniciar() {
  quitarSuscripciones.forEach((q) => q());
  quitarSuscripciones = [];
  enCurso = null;
  estado = inicial();
  oyentes.forEach((fn) => fn());
}
escuchar("logout", reiniciar);

// Al iniciar sesión (o recargar) como trabajador
export function iniciarDatosOperacion(codUsuario) {
  if (!codUsuario || estado.codUsuario === codUsuario) return;
  reiniciar();
  set({ codUsuario });
  quitarSuscripciones = [
    suscribir("/topic/operation", (payload) => aplicarSolucion(payload?.solucion ?? payload, payload?.version ?? null)),
    suscribir("/topic/operation-load", (payload) => {
      const e = payload?.estado;
      if (e && e !== "LISTA" && !estado.operacion) set({ estadoCarga: e });
    }),
    suscribir("/topic/operation-status", (status) => {
      const { estadoEjecucion } = normalizarEstado(status);
      set({ replanificando: estadoEjecucion === "INICIADO" || estadoEjecucion === "POR_INICIAR" });
    }),
    // Solo al RE-conectar (la primera conexión no cuenta: la carga inicial ya la pidió)
    (() => {
      let primera = true;
      return alCambiarConexion((ok) => {
        if (!ok) return;
        if (primera) { primera = false; return; }
        consultar().catch(() => {});
      });
    })(),
  ];
  consultar().catch(() => {});
}

// Tras pulsar Replanificar: el estado pasa a "replanificando" hasta que llegue la nueva versión
export const marcarReplanificando = () => set({ replanificando: true });

const suscribirse = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const leer = () => estado;
export const useDatosOperacion = () => useSyncExternalStore(suscribirse, leer);
