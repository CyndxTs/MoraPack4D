import { Client } from "@stomp/stompjs";
import { WS_URL } from "../config";
import { leerSesion } from "../auth/session";
import { obtenerTokenAcceso, refrescar } from "../auth/tokens";
import { escuchar } from "../auth/eventos";
import { codigoDemoDeSesion } from "../auth/demo";

// UN solo cliente STOMP para toda la pestaña. Las suscripciones se registran aquí y se
// re-suscriben solas cuando la conexión se recupera (antes cada servicio abría su propio socket).
// Autenticación: el token de acceso va en el CONNECT (el server lo valida solo ahí). Una vez conectado,
// la conexión sigue aunque el token venza o la sesión expire: las simulaciones en curso no se cortan.
// Se desconecta al cerrar sesión o al entrar con otra cuenta (el server autoriza las suscripciones por rol).

let client = null;
let conectado = false;
let cuentaConectada = null; // código del usuario con el que se abrió la conexión
let secuencia = 0;
const suscripciones = new Map(); // id -> { destino, handler, stomp }
const oyentesDeConexion = new Set();

// WebSocket "perdido": varios intentos seguidos de (re)conexión sin éxito. Mismo criterio que las tareas: 3 intentos.
const MAX_FALLOS_WS = 3;
let fallosWs = 0;
let perdida = false;
const oyentesDePerdida = new Set();
// estado: "perdida" | "reintentando" | "recuperada"
const avisarPerdida = (estado) => oyentesDePerdida.forEach((fn) => fn(estado));

// Los tópicos de la operación son de cada espacio: una demo escucha los suyos y nunca los de la operación real
const DE_OPERACION = /^\/topic\/operation/;
function destinoReal(destino) {
  const demo = codigoDemoDeSesion();
  return demo && DE_OPERACION.test(destino) ? `/topic/espacio/${demo}/${destino.substring("/topic/".length)}` : destino;
}

function avisarConexion() {
  oyentesDeConexion.forEach((fn) => fn(conectado));
}

function asegurarCliente() {
  if (client) return;
  client = new Client({
    brokerURL: WS_URL,
    reconnectDelay: 3000,
    connectionTimeout: 10000, // un intento colgado cuenta como fallido
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    debug: () => {},
    beforeConnect: async () => {
      // Tras una caída el server pudo reiniciarse: se renueva para saber si la sesión sigue (la demo se cierra)
      const token = fallosWs > 0 ? await refrescar().catch(() => leerSesion()?.tokenAcceso ?? null) : await obtenerTokenAcceso();
      cuentaConectada = leerSesion()?.usuario?.codigo ?? null;
      client.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
      if (!token) await client.deactivate(); // sin sesión no se conecta (se reactiva al iniciar sesión)
    },
    onConnect: () => {
      conectado = true;
      fallosWs = 0;
      if (perdida) { perdida = false; avisarPerdida("recuperada"); }
      suscripciones.forEach((s) => {
        s.stomp = client.subscribe(destinoReal(s.destino), s.handler);
      });
      avisarConexion();
    },
    onWebSocketClose: () => {
      if (conectado) {
        conectado = false;
        suscripciones.forEach((s) => (s.stomp = null));
        avisarConexion();
      }
      // Cierre voluntario (logout) o sin sesión: no es una caída
      if (!client?.active || !leerSesion()) return;
      fallosWs += 1;
      if (fallosWs >= MAX_FALLOS_WS && !perdida) { perdida = true; avisarPerdida("perdida"); }
    },
    onStompError: (frame) => {
      console.error("[STOMP]", frame.headers?.message, frame.body);
    },
  });
  if (leerSesion()) client.activate();

  // Login / logout / cambio de cuenta (también desde otra pestaña)
  escuchar("sesion", reconciliar);
  escuchar("sesion-externa", reconciliar);
  escuchar("logout", () => { cuentaConectada = null; client?.deactivate(); });
}

function reconciliar() {
  if (!client) return;
  const codigo = leerSesion()?.usuario?.codigo ?? null;
  if (!codigo) return; // sesión expirada: la conexión abierta se mantiene
  if (!client.active) {
    client.activate();
  } else if (cuentaConectada && cuentaConectada !== codigo) {
    // Otra cuenta (o código nuevo tras cambio de rol): reconectar con su token
    client.deactivate().then(() => client.activate());
  }
}

/**
 * Se suscribe a un tópico. 'callback(cuerpo, destinoReal)'; el destino real sirve con comodines
 * (p. ej. "/topic/importation-status-*" recibe "/topic/importation-status-<id>").
 * Devuelve la función para desuscribirse.
 */
export function suscribir(destino, callback) {
  asegurarCliente();
  const id = ++secuencia;
  const handler = (mensaje) => {
    let cuerpo = mensaje.body;
    try { cuerpo = JSON.parse(mensaje.body); } catch { /* texto */ }
    callback(cuerpo, mensaje.headers?.destination ?? destino);
  };
  const entrada = { destino, handler, stomp: conectado ? client.subscribe(destinoReal(destino), handler) : null };
  suscripciones.set(id, entrada);
  return () => {
    const e = suscripciones.get(id);
    if (!e) return;
    suscripciones.delete(id);
    try { e.stomp?.unsubscribe(); } catch { /* socket ya cerrado */ }
  };
}

export const estaConectado = () => conectado;

export function alCambiarConexion(fn) {
  oyentesDeConexion.add(fn);
  return () => oyentesDeConexion.delete(fn);
}

export const conexionPerdida = () => perdida;

// Avisa cuando el WebSocket no logra reconectar ("perdida"), se reintenta a mano ("reintentando") o vuelve ("recuperada")
export function alPerderConexion(fn) {
  oyentesDePerdida.add(fn);
  return () => oyentesDePerdida.delete(fn);
}

// "Reintentar" tras perder la conexión: reinicia el cliente con intentos nuevos
export async function reconectar() {
  asegurarCliente();
  fallosWs = 0;
  perdida = false;
  avisarPerdida("reintentando");
  try { await client.deactivate(); } catch { /* ya estaba cerrado */ }
  if (leerSesion()) client.activate();
}

// Espera la conexión (máx. 'timeoutMs'); no falla si no llega: la app sigue y se re-suscribe luego
export function esperarConexion(timeoutMs = 4000) {
  asegurarCliente();
  if (conectado) return Promise.resolve(true);
  return new Promise((resolve) => {
    const t = setTimeout(() => { quitar(); resolve(false); }, timeoutMs);
    const quitar = alCambiarConexion((ok) => {
      if (ok) { clearTimeout(t); quitar(); resolve(true); }
    });
  });
}

// El estado de ejecución llega como objeto { estadoEjecucion, estadoFinalizacion } o como string suelto
export const normalizarEstado = (status) =>
  typeof status === "string"
    ? { estadoEjecucion: status, estadoFinalizacion: null }
    : { estadoEjecucion: status?.estadoEjecucion ?? null, estadoFinalizacion: status?.estadoFinalizacion ?? null, mensaje: status?.mensaje ?? null };
