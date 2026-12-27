import { useEffect, useSyncExternalStore } from "react";
import { obtenerOperacionActual, replanificarOperacion } from "../api/escenarios";
import { alCambiarConexion, normalizarEstado, suscribir } from "../realtime/stompClient";
import { escuchar } from "../auth/eventos";
import { ponerTarea, quitarTarea } from "../tareas/bus";

/**
 * Operación vista por el trabajador, compartida entre pantallas (fuera de React).
 * El server solo avisa por WebSocket que hay un plan nuevo (su versión). El plan se pide:
 *  - al entrar a la pantalla Operación, si aún no se tiene o si hubo uno nuevo mientras se estaba en otra,
 *  - al momento, si llega un plan nuevo con la pantalla abierta.
 * En las demás pantallas no se pide ni se muestra nada en el panel. Volver sin que haya cambiado nada tampoco pide nada.
 */
const inicial = () => ({
  codUsuario: null,
  operacion: null,          // { solucion, version, recibidaEn }
  estadoCarga: "CARGANDO",  // CARGANDO | LISTA | SIN_DATOS | ERROR
  replanificando: false,
});
const CARGA = "operacion";
const REPLAN = "operacion-replan";
const RESULTADO = {
  LISTA: { titulo: "Operación cargada", detalle: "Plan vigente cargado.", estado: "ok" },
  SIN_DATOS: { titulo: "Operación sin plan", detalle: "No existe un plan vigente.", estado: "aviso" },
  ERROR: { titulo: "No se pudo cargar la operación", detalle: "El plan vigente no se cargó porque el servidor no respondió.", estado: "error" },
};

let estado = inicial();
const oyentes = new Set();
let quitarSuscripciones = [];
let enCurso = null;
let enPantalla = false;     // la pantalla Operación está abierta
let pendiente = true;       // hay un plan que todavía no se pidió
let avisada = null;         // última versión avisada por el server
let cargaVisible = false;   // "Cargando operación" en el panel

function set(cambios) {
  estado = { ...estado, ...cambios };
  oyentes.forEach((fn) => fn());
}

function mostrarCarga() {
  cargaVisible = true;
  ponerTarea(CARGA, { titulo: "Cargando operación", detalle: "Se está cargando el plan vigente.", estado: "cargando", reintentar: null });
}
// Mientras el server la reconstruye (CARGANDO) la actividad sigue: termina cuando avisa que ya está
function cerrarCarga(resultado) {
  if (!cargaVisible || !RESULTADO[resultado]) return;
  cargaVisible = false;
  ponerTarea(CARGA, { ...RESULTADO[resultado], reintentar: resultado === "ERROR" ? () => { mostrarCarga(); consultar().catch(() => {}); } : null });
}

function consultar() {
  if (enCurso) return enCurso;
  pendiente = false;
  const cuenta = estado.codUsuario;
  const p = obtenerOperacionActual()
    .then((r) => {
      if (cuenta !== estado.codUsuario) return r;
      if (r.solucion) set({ operacion: { solucion: r.solucion, version: r.version, recibidaEn: Date.now() }, estadoCarga: "LISTA" });
      else if (!estado.operacion) set({ estadoCarga: r.estado });
      if (r.replanificando) set({ replanificando: true });
      cerrarCarga(estado.estadoCarga);
      return r;
    })
    .catch((e) => {
      pendiente = true;
      if (!estado.operacion) set({ estadoCarga: "ERROR" });
      cerrarCarga("ERROR");
      throw e;
    })
    .finally(() => {
      if (enCurso === p) enCurso = null;
      // Llegó otro plan mientras se pedía este
      if (enPantalla && avisada != null && estado.operacion && avisada > estado.operacion.version) { avisada = null; consultar().catch(() => {}); }
    });
  enCurso = p;
  return p;
}

const mostrarReplan = () => ponerTarea(REPLAN, { titulo: "Actualizando operación", detalle: "Se está replanificando la operación.", estado: "cargando", reintentar: null });

function alCambiarReplanificacion(status) {
  const { estadoEjecucion, estadoFinalizacion } = normalizarEstado(status);
  const corriendo = estadoEjecucion === "INICIADO" || estadoEjecucion === "POR_INICIAR";
  const corria = estado.replanificando;
  set({ replanificando: corriendo });
  if (!enPantalla) return;
  if (corriendo) { mostrarReplan(); return; }
  if (estadoEjecucion !== "DETENIDO") return;
  if (estadoFinalizacion === "ERRONEO") {
    ponerTarea(REPLAN, { titulo: "No se pudo actualizar la operación", detalle: "Ocurrió un error en el servidor durante la replanificación.", estado: "error",
      reintentar: () => { quitarTarea(REPLAN); replanificar().catch(() => {}); } });
    return;
  }
  if (!corria) return;
  // Termina cuando el plan nuevo ya está en el mapa
  Promise.resolve(enCurso ?? (pendiente ? consultar() : null)).then(() => ponerTarea(REPLAN, estadoFinalizacion === "COLAPSO"
    ? { titulo: "Operación actualizada", detalle: "Hay pedidos sin atender.", estado: "aviso" }
    : { titulo: "Operación actualizada", detalle: "Nuevo plan cargado.", estado: "ok" }))
    .catch(() => ponerTarea(REPLAN, { titulo: "No se pudo actualizar la operación", detalle: "El plan nuevo no se cargó porque el servidor no respondió.", estado: "error",
      reintentar: () => { quitarTarea(REPLAN); mostrarCarga(); consultar().catch(() => {}); } }));
}

// Pide una replanificación. Lo que sigue llega por WebSocket (alCambiarReplanificacion)
export async function replanificar() {
  await replanificarOperacion();
  set({ replanificando: true });
  if (enPantalla) mostrarReplan();
}

function entrar() {
  enPantalla = true;
  if (!estado.codUsuario) return; // la sesión aún no se registra: iniciarDatosOperacion vuelve a llamar
  if (estado.replanificando) mostrarReplan();
  if (!pendiente && (estado.operacion || estado.estadoCarga === "SIN_DATOS")) return;
  mostrarCarga();
  if (!estado.operacion) set({ estadoCarga: "CARGANDO" });
  consultar().catch(() => {});
}
function salir() {
  enPantalla = false;
  if (estado.replanificando) quitarTarea(REPLAN);
}

function reiniciar() {
  quitarSuscripciones.forEach((q) => q());
  quitarSuscripciones = [];
  enCurso = null;
  pendiente = true;
  avisada = null;
  cargaVisible = false;
  estado = inicial();
  oyentes.forEach((fn) => fn());
}
escuchar("logout", reiniciar);

// Al iniciar sesión (o recargar) como trabajador: solo se escuchan los avisos
export function iniciarDatosOperacion(codUsuario) {
  if (!codUsuario || estado.codUsuario === codUsuario) return;
  reiniciar();
  set({ codUsuario });
  quitarSuscripciones = [
    suscribir("/topic/operation", (payload) => {
      avisada = payload?.version ?? null;
      pendiente = true;
      if (enPantalla && !enCurso) consultar().catch(() => {});
    }),
    suscribir("/topic/operation-load", (payload) => {
      const e = payload?.estado;
      if (!e || e === "LISTA" || estado.operacion) return;
      set({ estadoCarga: e });
      cerrarCarga(e);
    }),
    suscribir("/topic/operation-status", alCambiarReplanificacion),
    // Solo al RE-conectar: pudo salir un plan nuevo mientras no había conexión
    (() => {
      let primera = true;
      return alCambiarConexion((ok) => {
        if (!ok) return;
        if (primera) { primera = false; return; }
        pendiente = true;
        if (enPantalla) consultar().catch(() => {});
      });
    })(),
  ];
  if (enPantalla) entrar();
}

const suscribirse = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const leer = () => estado;
// Para la pantalla Operación: mientras está montada, los planes nuevos se cargan solos
export function useDatosOperacion() {
  useEffect(() => { entrar(); return salir; }, []);
  return useSyncExternalStore(suscribirse, leer);
}
